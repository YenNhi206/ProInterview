/** Adapted from BookingMentorPlatform (9a5a8ed): flag overdue sessions for review. */
import mongoose from "mongoose";
import { Booking } from "../models/Booking.js";
import { Payment } from "../models/Payment.js";
import { User } from "../models/User.js";
import { deliverNotification } from "../services/notificationDeliveryService.js";
import { AUTO_COMPLETE_GRACE_MINUTES, parseBookingStartMs } from "../utils/bookingSchedule.js";
import { isLearningPathOrAssessmentBooking } from "../utils/learningPathBookingMoney.js";
import { closeExpiredJobPosts } from "../services/jobPostsService.js";
import { flagStalePracticeRounds } from "../services/companyPracticeOutcomeService.js";
import { expireUnansweredProposals } from "../services/companyPracticeRoundsService.js";
import { markAbandonedInterviewSessions } from "../services/interviewSessionCleanupService.js";
import { sweepExpiredCourseTransfers } from "../services/transferPaymentExpiryService.js";
import { finalizePendingMentorLocks } from "../services/mentorLockService.js";
import { expireUnbookedSessionRequests } from "../services/mentorshipRequestsService.js";
import { sweepWaitingLearningPaths } from "../services/learningPathExpiryService.js";
import { sweepLearningPathFollowUps } from "../services/learningPathFollowUpService.js";

export const STALE_GRACE_MS = 60 * 60 * 1000;
const INTERVAL_MS = 20 * 60 * 1000;
let timer;
let stopped = true;

export async function runStaleSweep(now = new Date()) {
  if (mongoose.connection.readyState !== 1) return { cancelled: 0, flagged: 0, completed: 0 };
  const result = { cancelled: 0, flagged: 0, completed: 0 };
  const { autoCompleteOverdueBooking } = await import("../services/bookingsService.js");
  const candidates = await Booking.find({ status: { $in: ["pending", "confirmed", "in_progress"] } })
    .populate("mentorId", "userId name").populate("userId", "name").lean();
  const admins = await User.find({ role: "admin", isActive: { $ne: false } }).select("_id").lean();
  for (const booking of candidates) {
    const startMs = parseBookingStartMs(booking.date, booking.timeSlot);
    if (!Number.isFinite(startMs)) continue;
    // A session may be rescheduled while this sweep is reading its candidates.
    const schedule = { date: booking.date, timeSlot: booking.timeSlot, durationMinutes: booking.durationMinutes ?? null };
    if (booking.status === "pending" && ["pending", "failed"].includes(booking.paymentStatus) && startMs <= now.getTime()) {
      // Conditional update protects a payment/confirmation arriving after the initial read.
      const changed = await Booking.updateOne({ _id: booking._id, ...schedule, status: "pending", paymentStatus: booking.paymentStatus },
        { $set: { status: "cancelled", paymentStatus: "failed", cancelledBy: "system", cancelledAt: now,
          cancelReason: "Tự động hủy — quá giờ hẹn mà chưa thanh toán." } });
      if (changed.modifiedCount) {
        result.cancelled++;
        await Payment.updateMany({ type: "booking", referenceId: booking._id, status: "pending" },
          { $set: { status: "cancelled", failureReason: "booking_past_start" } });
      }
      continue;
    }
    const endMs = startMs + (Number(booking.durationMinutes) || 60) * 60_000;
    // A-03: quá giờ kết thúc 24 giờ, đã trả, cố vấn đã check-in, không có báo vắng đang mở → tự chốt hoàn thành
    // (ghi tiền cho cố vấn, vẫn giữ 7 ngày). Thiếu check-in thì để admin xử lý như cũ.
    if (booking.paymentStatus === "paid" && booking.mentorCheckInAt && ["confirmed", "in_progress"].includes(booking.status)
      && !isLearningPathOrAssessmentBooking(booking) && now.getTime() >= endMs + AUTO_COMPLETE_GRACE_MINUTES * 60_000) {
      if (await autoCompleteOverdueBooking(booking._id)) {
        result.completed++;
        const slot = `${booking.date} ${booking.timeSlot}`;
        if (booking.mentorId?.userId) await deliverNotification(booking.mentorId.userId, {
          type: "system", title: "Buổi hẹn đã tự ghi hoàn thành", mentorPrefKey: "session_reminder",
          body: `Buổi ${slot} với ${booking.userId?.name || "học viên"} đã được hệ thống ghi hoàn thành sau 24 giờ. Thu nhập được giữ 7 ngày trước khi rút.`,
          metadata: { bookingId: booking._id, actionUrl: `/mentor/meeting-detail/${booking._id}` },
        });
        if (booking.userId?._id) await deliverNotification(booking.userId._id, {
          type: "system", title: "Buổi hẹn đã ghi hoàn thành", customerPrefKey: "booking_change",
          body: `Buổi ${slot} với ${booking.mentorId?.name || "mentor"} đã được ghi hoàn thành. Bạn có thể đánh giá buổi hẹn trên trang buổi hẹn.`,
          metadata: { bookingId: booking._id, actionUrl: `/session/${booking._id}` },
        });
        continue;
      }
    }
    if (booking.paymentStatus !== "paid" || booking.staleFlaggedAt || now.getTime() < endMs + STALE_GRACE_MS) continue;
    const changed = await Booking.updateOne({ _id: booking._id, ...schedule, paymentStatus: "paid",
      status: { $in: ["pending", "confirmed", "in_progress"] }, staleFlaggedAt: null },
    { $set: { staleFlaggedAt: now } });
    if (!changed.modifiedCount) continue;
    result.flagged++;
    const slotLabel = `${booking.date} ${booking.timeSlot}`;
    const common = { type: "system", title: "Buổi hẹn quá giờ chưa có kết quả" };
    if (booking.mentorId?.userId) await deliverNotification(booking.mentorId.userId, {
      ...common, mentorPrefKey: "session_reminder",
      body: `Buổi ${slotLabel} với ${booking.userId?.name || "học viên"} đã quá giờ kết thúc. Vui lòng kiểm tra và ghi nhận kết quả buổi hẹn.`,
      metadata: { bookingId: booking._id, actionUrl: `/mentor/meeting-detail/${booking._id}` },
    });
    if (booking.userId?._id) await deliverNotification(booking.userId._id, {
      ...common, customerPrefKey: "booking_change",
      body: booking.mentorCheckInAt && !isLearningPathOrAssessmentBooking(booking)
        ? `Buổi ${slotLabel} với ${booking.mentorId?.name || "mentor"} chưa ghi nhận hoàn thành. Nếu mentor không tham gia, hãy báo vắng mặt trên trang buổi hẹn; sau 24 giờ kể từ giờ kết thúc, buổi tự ghi hoàn thành.`
        : `Buổi ${slotLabel} với ${booking.mentorId?.name || "mentor"} chưa ghi nhận hoàn thành. Nếu mentor không tham gia, bạn có thể báo vắng mặt trên trang buổi hẹn.`,
      metadata: { bookingId: booking._id, actionUrl: `/session/${booking._id}` },
    });
    for (const admin of admins) await deliverNotification(admin._id, {
      ...common, adminPrefKey: "booking_stale", title: "Buổi hẹn quá giờ — cần rà soát",
      body: `Buổi ${slotLabel} giữa ${booking.mentorId?.name || "mentor"} và ${booking.userId?.name || "học viên"} đã quá giờ kết thúc hơn 60 phút.`,
      metadata: { bookingId: booking._id, actionUrl: `/admin/bookings/${booking._id}` },
    });
  }
  return result;
}

export function startBookingStaleSweepJob() {
  if (!stopped) return;
  stopped = false;
  const tick = async () => {
    try { await runStaleSweep(); }
    catch (error) { console.error("[bookingStaleSweepJob]", error.message); }
    // JB-02: cùng nhịp 20 phút, đóng tin tuyển dụng quá hạn nhận hồ sơ (lỗi bên này không chặn bên kia).
    try {
      if (mongoose.connection.readyState === 1) {
        const { closed } = await closeExpiredJobPosts();
        if (closed) console.log(`[bookingStaleSweepJob] Đã đóng ${closed} tin tuyển dụng quá hạn.`);
      }
    } catch (error) { console.error("[bookingStaleSweepJob] job posts:", error.message); }
    // CP-08 (Q17): cùng nhịp, gắn cờ vòng luyện công ty quá 48 giờ sau giờ kết thúc chưa có kết quả.
    try {
      if (mongoose.connection.readyState === 1) {
        const { flagged } = await flagStalePracticeRounds();
        if (flagged) console.log(`[bookingStaleSweepJob] Đã gắn cờ ${flagged} vòng luyện công ty quá hạn ghi kết quả.`);
        // Lịch HR xếp tới giờ mà ứng viên chưa xác nhận → vòng bị huỷ, không hoàn tiền (đề xuất (av)).
        const { expired, reopened } = await expireUnansweredProposals();
        if (expired) console.log(`[bookingStaleSweepJob] Đã huỷ ${expired} vòng luyện công ty ứng viên không xác nhận lịch.`);
        if (reopened) console.log(`[bookingStaleSweepJob] Đã mở lại ${reopened} vòng luyện công ty xếp sát giờ mà ứng viên chưa trả lời.`);
      }
    } catch (error) { console.error("[bookingStaleSweepJob] practice rounds:", error.message); }
    // N-07: cùng nhịp, đánh `abandoned` buổi phỏng vấn AI `in_progress` quá 24 giờ.
    try {
      if (mongoose.connection.readyState === 1) {
        const { abandoned, refunded } = await markAbandonedInterviewSessions();
        if (abandoned || refunded) console.log(`[bookingStaleSweepJob] Đã đánh dấu ${abandoned} buổi phỏng vấn AI bỏ dở, hoàn ${refunded} lượt (buổi chưa có câu trả lời).`);
      }
    } catch (error) { console.error("[bookingStaleSweepJob] interview sessions:", error.message); }
    // Cùng nhịp, đóng nhu cầu một buổi đã chọn mentor mà qua giờ đề xuất cuối cùng vẫn chưa đặt buổi.
    try {
      if (mongoose.connection.readyState === 1) {
        const { closed } = await expireUnbookedSessionRequests();
        if (closed) console.log(`[bookingStaleSweepJob] Đã đóng ${closed} nhu cầu một buổi quá giờ đề xuất mà chưa đặt buổi.`);
      }
    } catch (error) { console.error("[bookingStaleSweepJob] mentorship requests:", error.message); }
    // Cùng nhịp, nhắc mentee lộ trình chờ xác nhận / thanh toán sau 48 giờ, tự hủy sau 7 ngày.
    try {
      if (mongoose.connection.readyState === 1) {
        const { reminded, expired } = await sweepWaitingLearningPaths();
        if (reminded || expired) console.log(`[bookingStaleSweepJob] Đã nhắc ${reminded} và tự hủy ${expired} lộ trình chờ mentee.`);
      }
    } catch (error) { console.error("[bookingStaleSweepJob] learning paths:", error.message); }
    // Cùng nhịp, lộ trình đang học kẹt ở bước của mentor (chưa ghi kết quả / chưa đề xuất buổi bổ sung): nhắc rồi báo Admin.
    try {
      if (mongoose.connection.readyState === 1) {
        const { reminded, escalated } = await sweepLearningPathFollowUps();
        if (reminded || escalated) console.log(`[bookingStaleSweepJob] Lộ trình chờ mentor: nhắc ${reminded}, báo Admin ${escalated}.`);
      }
    } catch (error) { console.error("[bookingStaleSweepJob] learning path follow-ups:", error.message); }
    // Cùng nhịp, hủy đơn khóa học CK quá hạn (ghi danh lẻ + đơn giỏ hàng) để không treo "Chờ thanh toán".
    try {
      if (mongoose.connection.readyState === 1) {
        const { enrollments, cartOrders } = await sweepExpiredCourseTransfers();
        if (enrollments || cartOrders) console.log(`[bookingStaleSweepJob] Đã hủy ${enrollments} ghi danh + ${cartOrders} đơn giỏ hàng CK quá hạn.`);
      }
    } catch (error) { console.error("[bookingStaleSweepJob] course transfers:", error.message); }
    // Cố vấn đang chờ khóa (admin chọn "Ngừng nhận học viên mới") đã dạy xong hết: khóa hẳn.
    try {
      const lockedMentors = await finalizePendingMentorLocks();
      if (lockedMentors) console.log(`[bookingStaleSweepJob] Đã khóa ${lockedMentors} cố vấn chờ khóa đã hoàn tất lịch.`);
    } catch (error) { console.error("[bookingStaleSweepJob] mentor locks:", error.message); }
    if (!stopped) {
      timer = setTimeout(tick, INTERVAL_MS);
      timer.unref?.();
    }
  };
  void tick();
}

export function stopBookingStaleSweepJob() {
  stopped = true;
  clearTimeout(timer);
}
