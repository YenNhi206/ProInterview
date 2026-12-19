/**
 * Admin khóa cố vấn, hai cách (admin chọn mỗi lần):
 *
 * - `after_obligations` ("Ngừng nhận học viên mới"): ghi `Mentor.lockPending`, cố vấn ẩn khỏi trang công khai và không
 *   nhận gì mới (đặt lịch lẻ, đề nghị, lộ trình, buổi đánh giá 0đ, mua khóa học: `mentorTakesNewStudents`). Buổi đã đặt
 *   và lộ trình đang học vẫn diễn ra; `finalizePendingMentorLocks` (job `bookingStaleSweepJob`) khóa khi xong hết.
 * - `immediate` ("Khóa ngay"): hủy buổi chưa bắt đầu, buổi đã trả hoàn 100% (`cancelBookingsOfSuspendedMentor`).
 *   Không cho chọn khi còn lộ trình đang học hoặc đang thanh toán, vì không có cố vấn khác dạy tiếp.
 *
 * Cả hai cách đều trả các yêu cầu mentor chưa thu tiền về `open` (ứng viên chọn cố vấn khác) và rút đề nghị đang chờ.
 */
import mongoose from "mongoose";
import { Mentor } from "../models/Mentor.js";
import { Booking } from "../models/Booking.js";
import { LearningPath } from "../models/LearningPath.js";
import { MentorshipRequest, REQUEST_MENTOR_CHOSEN_STATUSES } from "../models/MentorshipRequest.js";
import { Payment } from "../models/Payment.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { cancelBookingsOfSuspendedMentor } from "./bookingsService.js";
import { parseBookingEndMs } from "../utils/bookingSchedule.js";
import { isTransferPaymentExpired } from "../utils/transferPaymentExpiry.js";

export const MENTOR_LOCK_MODES = ["immediate", "after_obligations"];
const OPEN_BOOKING_STATUSES = ["pending", "confirmed", "in_progress"];
const UNPAID_PATH_STATUSES = ["draft", "proposed", "revision_requested", "pending_payment"];

function lockError(status, error) {
  return Object.assign(new Error(error), { status, expose: true });
}

/** Giao dịch CK của lộ trình đang chờ: ứng viên đã báo chuyển hoặc mã còn hạn (tiền có thể đang về). */
async function pathPaymentInFlight(pathId) {
  const pay = await Payment.findOne({ type: "learning_path", provider: "transfer", referenceId: pathId, status: "pending" }).lean();
  if (!pay) return null;
  if (pay.providerResponse?.submittedAt || !isTransferPaymentExpired(pay)) return pay;
  return null;
}

/**
 * Việc cố vấn còn phải làm nốt trước khi khóa được:
 * lộ trình `active`, lộ trình `pending_payment` có tiền đang về, buổi hẹn chưa kết thúc (kể cả buổi lộ trình).
 */
export async function getMentorLockObligations(mentorId) {
  const [activePaths, payingCandidates, bookings] = await Promise.all([
    LearningPath.countDocuments({ mentorId, status: "active" }),
    LearningPath.find({ mentorId, status: "pending_payment" }).select("_id").lean(),
    Booking.find({ mentorId, status: { $in: OPEN_BOOKING_STATUSES } }).select("status date timeSlot durationMinutes").lean(),
  ]);
  let payingPaths = 0;
  for (const p of payingCandidates) if (await pathPaymentInFlight(p._id)) payingPaths += 1;
  const now = Date.now();
  const openBookings = bookings.filter((b) => {
    if (b.status === "in_progress") return true;
    const end = parseBookingEndMs(b);
    return Number.isFinite(end) && end > now;
  }).length;
  return { activePaths, payingPaths, openBookings, total: activePaths + payingPaths + openBookings };
}

/**
 * Trả các yêu cầu mentor đã chọn cố vấn này nhưng chưa thu tiền về `open`: hủy lộ trình chưa trả (và giao dịch CK
 * hết hạn), hủy buổi đánh giá 0đ chưa diễn ra (`cancelledBy: "mentor"`, không tính vào lượt 0đ của ứng viên), rút
 * đề nghị. Rút luôn các đề nghị đang chờ của cố vấn trên yêu cầu còn mở. Yêu cầu có tiền lộ trình đang về giữ nguyên.
 */
export async function releaseMentorPipeline(mentorId, { reason = "" } = {}) {
  const mid = new mongoose.Types.ObjectId(String(mentorId));
  const now = new Date();
  const note = reason ? `Cố vấn tạm ngừng nhận học viên mới. Lý do: ${reason}` : "Cố vấn tạm ngừng nhận học viên mới.";

  const withdrawn = await MentorshipRequest.updateMany(
    { status: "open", offers: { $elemMatch: { mentorId: mid, status: "pending" } } },
    { $set: { "offers.$[o].status": "withdrawn" } },
    { arrayFilters: [{ "o.mentorId": mid, "o.status": "pending" }] },
  );

  let requestsReleased = 0;
  let requestsKept = 0;
  const requests = await MentorshipRequest.find({ selectedMentorId: mid, status: { $in: REQUEST_MENTOR_CHOSEN_STATUSES } }).lean();
  for (const request of requests) {
    const path = await LearningPath.findOne({ mentorshipRequestId: request._id, status: { $ne: "cancelled" } }).select("status").lean();
    if (path && !UNPAID_PATH_STATUSES.includes(path.status)) {
      requestsKept += 1;
      continue;
    }
    // Nhu cầu của lộ trình đã thu tiền rồi bị hủy (dữ liệu trước khi hủy lộ trình tự đóng nhu cầu): đóng, không mở lại.
    if (!path && await LearningPath.exists({ mentorshipRequestId: request._id, paidAt: { $ne: null } })) {
      await MentorshipRequest.updateOne({ _id: request._id, status: request.status }, { $set: { status: "closed" } });
      requestsKept += 1;
      continue;
    }
    const inFlight = path?.status === "pending_payment" ? await pathPaymentInFlight(path._id) : null;
    if (inFlight) {
      requestsKept += 1;
      continue;
    }
    const assessment = request.assessmentBookingId
      ? await Booking.findById(request.assessmentBookingId).select("status").lean()
      : null;
    if (assessment?.status === "in_progress") {
      requestsKept += 1;
      continue;
    }

    const released = await MentorshipRequest.findOneAndUpdate(
      { _id: request._id, status: request.status, selectedMentorId: mid },
      {
        $set: { status: "open", "offers.$[o].status": "withdrawn" },
        $unset: { selectedMentorId: "", selectedOfferId: "", assessmentBookingId: "" },
      },
      { arrayFilters: [{ "o.mentorId": mid }], returnDocument: "after" },
    ).lean();
    if (!released) continue;
    requestsReleased += 1;

    if (path) {
      await LearningPath.updateOne(
        { _id: path._id, status: { $in: UNPAID_PATH_STATUSES } },
        { $set: { status: "cancelled", cancelledAt: now, cancelReason: note } },
      );
      await Payment.updateMany(
        { type: "learning_path", provider: "transfer", referenceId: path._id, status: "pending" },
        { $set: { status: "cancelled", failureReason: "mentor_lock" } },
      );
    }
    if (assessment && ["pending", "confirmed"].includes(assessment.status)) {
      await Booking.updateOne(
        { _id: request.assessmentBookingId, status: { $in: ["pending", "confirmed"] } },
        { $set: { status: "cancelled", cancelledBy: "mentor", cancelReason: note, cancelledAt: now, mentorCancelResolutionAt: now } },
      );
    }
    await deliverNotification(request.userId, {
      type: "system",
      title: "Cố vấn bạn chọn tạm ngừng nhận học viên",
      body: `Yêu cầu "${request.title || request.position || "nhu cầu mentor"}" đã mở lại để bạn chọn cố vấn khác${path ? "; lộ trình chưa thanh toán đã được hủy" : ""}. Bạn không mất phí nào.`,
      metadata: { actionUrl: "/mentor-requests" },
    }).catch(() => {});
  }
  return { offersWithdrawn: withdrawn.modifiedCount || 0, requestsReleased, requestsKept };
}

async function setLocked(mentorId) {
  return Mentor.findOneAndUpdate(
    { _id: mentorId, status: { $ne: "closed" } },
    { $set: { isActive: false, available: false, status: "suspended", lockPending: null } },
    { returnDocument: "after" },
  );
}

/**
 * Admin khóa cố vấn. Trả `{ mentor, mode, locked, obligations, cancelledBookings, pipeline }`;
 * `locked: false` khi đang chờ cố vấn dạy nốt (chỉ ở `after_obligations`).
 */
export async function requestMentorLock(mentorId, { mode = "immediate", reason, adminUserId = null }) {
  if (!MENTOR_LOCK_MODES.includes(mode)) throw lockError(400, "Cách khóa không hợp lệ.");
  const current = await Mentor.findById(mentorId).lean();
  if (!current) throw lockError(404, "Không tìm thấy mentor");
  if (current.status === "closed") throw lockError(409, "Hồ sơ đã đóng, không thể mở lại.");
  if (current.isActive === false) throw lockError(409, "Cố vấn đã bị khóa.");

  const before = await getMentorLockObligations(current._id);
  if (mode === "immediate" && before.activePaths + before.payingPaths > 0) {
    throw lockError(
      409,
      `Cố vấn còn ${before.activePaths + before.payingPaths} lộ trình đang học hoặc đang thanh toán nên không khóa ngay được. Chọn "Ngừng nhận học viên mới" để cố vấn dạy nốt rồi hệ thống tự khóa.`,
    );
  }

  const pipeline = await releaseMentorPipeline(current._id, { reason });

  if (mode === "immediate") {
    const cancelledBookings = await cancelBookingsOfSuspendedMentor(current._id, { reason });
    const mentor = await setLocked(current._id);
    const obligations = await getMentorLockObligations(current._id);
    await notifyMentorLocked(mentor, reason, cancelledBookings.cancelled);
    return { mentor, mode, locked: true, obligations, cancelledBookings, pipeline };
  }

  await Mentor.updateOne(
    { _id: current._id },
    { $set: { lockPending: { reason, requestedAt: new Date(), requestedBy: adminUserId } } },
  );
  const obligations = await getMentorLockObligations(current._id);
  if (obligations.total === 0) {
    const mentor = await setLocked(current._id);
    await notifyMentorLocked(mentor, reason, 0);
    return { mentor, mode, locked: true, obligations, cancelledBookings: null, pipeline };
  }
  const mentor = await Mentor.findById(current._id);
  if (mentor?.userId) {
    await deliverNotification(mentor.userId, {
      type: "system",
      title: "Tài khoản cố vấn sẽ bị khóa sau khi hoàn tất",
      body: `Lý do: ${reason}. Từ giờ bạn không nhận học viên mới. Hãy dạy nốt ${describeObligations(obligations)}; tài khoản tự khóa khi xong.`,
      metadata: { actionUrl: "/mentor/dashboard" },
    }).catch(() => {});
  }
  return { mentor, mode, locked: false, obligations, cancelledBookings: null, pipeline };
}

export function describeObligations(o) {
  const parts = [];
  if (o.openBookings) parts.push(`${o.openBookings} buổi hẹn`);
  if (o.activePaths) parts.push(`${o.activePaths} lộ trình đang học`);
  if (o.payingPaths) parts.push(`${o.payingPaths} lộ trình đang chờ thanh toán`);
  return parts.join(", ") || "các việc còn lại";
}

async function notifyMentorLocked(mentor, reason, cancelledCount) {
  if (!mentor?.userId) return;
  const cancelledNote = cancelledCount ? ` ${cancelledCount} lịch hẹn sắp tới đã được hủy và hoàn tiền cho ứng viên.` : "";
  await deliverNotification(mentor.userId, {
    type: "system",
    title: "Tài khoản cố vấn bị tạm khóa",
    body: `Lý do: ${reason || "theo quyết định của quản trị viên"}. Bạn tạm thời không vào được khu vực Mentor và không nhận lịch mới.${cancelledNote} Liên hệ hỗ trợ nếu cần giải thích thêm.`,
  }).catch((err) => console.error("[mentorLock] notify:", err?.message || err));
}

/** Job: khóa các cố vấn đang chờ khóa đã dạy xong hết. Trả số cố vấn vừa khóa. */
export async function finalizePendingMentorLocks() {
  if (mongoose.connection.readyState !== 1) return 0;
  const pending = await Mentor.find({ "lockPending.requestedAt": { $exists: true }, isActive: true }).select("_id lockPending").lean();
  let locked = 0;
  for (const m of pending) {
    if (!m.lockPending?.requestedAt) continue;
    const o = await getMentorLockObligations(m._id);
    if (o.total > 0) continue;
    const mentor = await setLocked(m._id);
    if (mentor) {
      locked += 1;
      await notifyMentorLocked(mentor, m.lockPending.reason, 0);
    }
  }
  return locked;
}
