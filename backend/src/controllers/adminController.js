import mongoose from "mongoose";
import { MODERATOR_REPORT_TARGET_TYPES } from "../models/Report.js";
import * as bookingsService from "../services/bookingsService.js";
import * as paymentsService from "../services/paymentsService.js";
import { tryCreditMentorForPaidEnrollment, tryCreditMentorForCompletedBooking } from "../services/mentorEarningsService.js";
import { normalizeTransferRefs } from "../services/normalizeTransferRefsService.js";

import { PayoutRequest } from "../models/PayoutRequest.js";
import { Enrollment } from "../models/Enrollment.js";
import { InterviewSession, EXCLUDE_ABANDONED_SESSIONS } from "../models/InterviewSession.js";
import { Notification } from "../models/index.js";
import { deliverNotification } from "../services/notificationDeliveryService.js";
import { activateMentorCommissionPolicy } from "../services/mentorCommissionService.js";
import { serializeCourseForApi, resolveStoredUploadUrl } from "../utils/resolveStoredUploadUrl.js";
import {
  applyPaidEnrollmentCountsToAdminCourses,
  countPaidEnrollmentsByCourseIds,
} from "../services/courseStatsService.js";
import { isUserOnline } from "../utils/userPresence.js";
import { adminUserRoleStats } from "../services/adminUserRoleStats.js";
import { parseBookingEndMs } from "../utils/bookingSchedule.js";
import { getPlatformBehavior, getUserJourney } from "../services/analyticsService.js";
import { CVAnalysis, CV_ANALYSIS_DONE_FILTER } from "../models/CVAnalysis.js";
import { EXCLUDE_LEARNING_PATH_BOOKINGS } from "../utils/learningPathBookingMoney.js";
import { sessionTypesForHourly } from "../utils/mentorPricing.js";
import { VISIBLE_OVERALL_SCORE_EXPR, visibleOverallScoreFilter } from "../utils/sessionEvaluation.js";
import { closePrescreenItem, prescreenContentHash, prescreenTarget } from "../services/coursePrescreenService.js";
import { removeArchivedCourseFromCarts, voidPendingPurchasesForCourse } from "../services/courseArchivePolicy.js";
import {
  bookingRevenueRow,
  courseRevenueRow,
  learningPathRevenueRows,
  LEARNING_PATH_PAID_FILTER,
  companyPracticeRevenueRows,
  COMPANY_PRACTICE_PAID_FILTER,
} from "../services/revenueAnalyticsService.js";
const User = mongoose.model("User");
const Mentor = mongoose.model("Mentor");
const Booking = mongoose.model("Booking");
import { LearningPath } from "../models/LearningPath.js";
const Course = mongoose.model("Course");
const Report = mongoose.model("Report");
// Report AI (interview_*) thuộc hàng đợi moderator — không đếm vào báo cáo mở của admin.
const Payment = mongoose.model("Payment");

function normalizeRateInput(raw) {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 1) return NaN;
  return n;
}

function serializeSubscriptionPayment(p) {
  const pr = p.providerResponse && typeof p.providerResponse === "object" ? p.providerResponse : {};
  const u = p.userId && typeof p.userId === "object" ? p.userId : null;
  // providerResponse.plan có thể thiếu (vd. Payment tạo qua script seed cũ không ghi
  // providerResponse) — khi đó dùng plan THẬT hiện tại của user thay vì mặc định
  // cứng starter_pro, tránh đếm nhầm user elite_pro thành starter_pro ở trang thống
  // kê (lệch số với /admin/analytics vốn đếm thẳng từ User.plan).
  const plan =
    pr.plan === "elite_pro" || pr.plan === "starter_pro"
      ? pr.plan
      : u?.plan === "elite_pro"
        ? "elite_pro"
        : "starter_pro";
  return {
    id: String(p._id),
    amount: p.amount,
    providerRef: p.providerRef || "",
    plan,
    status: p.status,
    createdAt: p.createdAt,
    paidAt: p.paidAt || null,
    paymentRef: pr.paymentRef || "",
    user: u
      ? {
          id: String(u._id),
          name: u.name || "",
          email: u.email || "",
          plan: u.plan || "free",
        }
      : null,
  };
}

function parseMonthRange(rawMonth) {
  const month = String(rawMonth || "").trim();
  if (!month) return null;
  const m = month.match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const monthIndex = Number(m[2]) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex) || monthIndex < 0 || monthIndex > 11) return null;
  const start = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const end = new Date(year, monthIndex + 1, 1, 0, 0, 0, 0);
  return { month, start, end };
}

function planCountsFromAgg(rows = []) {
  const out = { free: 0, starter_pro: 0, elite_pro: 0 };
  for (const row of rows) {
    const key = String(row._id || "free");
    if (Object.prototype.hasOwnProperty.call(out, key)) out[key] += Number(row.count) || 0;
    else out.free += Number(row.count) || 0;
  }
  return out;
}

function statusCountsFromAgg(rows = []) {
  const out = {};
  for (const row of rows) {
    out[String(row._id || "unknown")] = Number(row.count) || 0;
  }
  return out;
}

function serializeRecentBookingForAdmin(booking) {
  const mentorUser = booking?.mentorId?.userId;
  return {
    _id: booking._id,
    date: booking.date,
    timeSlot: booking.timeSlot,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    totalAmount: booking.totalAmount,
    createdAt: booking.createdAt,
    studentName: booking.userId?.name || booking.userId?.email || "—",
    mentorName:
      (typeof mentorUser === "object" && mentorUser?.name) ||
      booking.mentorId?.title ||
      "—",
  };
}

const MENTOR_LOCK_REASON_MAX = 500;
const OPEN_BOOKING_STATUSES = ["pending", "confirmed", "in_progress"];

/**
 * Số buổi chưa kết thúc (chờ, đã xác nhận, đang diễn ra) của từng cố vấn, theo `mentorId`.
 * Admin cần biết trước khi khóa: khóa cố vấn không tự hủy hay hoàn tiền các buổi này.
 */
async function countUpcomingBookingsByMentor(mentorIds = null) {
  const match = { status: { $in: OPEN_BOOKING_STATUSES } };
  if (mentorIds) match.mentorId = { $in: mentorIds };
  const rows = await Booking.find(match).select("mentorId date timeSlot durationMinutes").lean();
  const now = Date.now();
  const counts = new Map();
  for (const b of rows) {
    const end = parseBookingEndMs(b);
    if (Number.isFinite(end) && end <= now) continue;
    const key = String(b.mentorId);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

/** Người dùng cho admin: công ty của HR, trạng thái cố vấn, gói còn hạn, online. */
function adminUserView(u, m, now) {
  const { companyId, ...rest } = u;
  return {
    ...rest,
    company: companyId?._id ? { _id: companyId._id, name: companyId.name, status: companyId.status } : null,
    mentor: m
      ? {
          _id: m._id,
          status: m.status || "active",
          isVerified: Boolean(m.isVerified),
          isActive: m.isActive !== false,
          lockPending: Boolean(m.lockPending?.requestedAt),
        }
      : null,
    // Gói trả phí đã quá hạn nhưng chưa bị hạ về free (job chưa chạy): admin cần thấy là hết hạn.
    planActive: u.plan && u.plan !== "free" ? !u.planExpiresAt || new Date(u.planExpiresAt).getTime() > now : false,
    isOnline: isUserOnline(u.lastSeenAt),
  };
}

export const AdminController = {
  // Lấy danh sách mentor (có cả ứng viên chờ duyệt role customer) — admin UI lọc theo ngữ cảnh.
  getAllMentors: async (req, res, next) => {
    try {
      // Ép hệ thống kiểm tra và tạo hồ sơ mới nếu bạn vừa sửa ở Compass
      const { ensureMentorProfilesForAllMentorUsers } = await import("../services/mentorProfileService.js");
      await ensureMentorProfilesForAllMentorUsers();

      const mentors = await Mentor.find()
        .populate(
          "userId",
          "name email avatar role isActive lastSeenAt profileWorkExperience profileEducation profileExtracurricular profileAwards desiredPosition currentCompany experience school",
        )
        .sort({ createdAt: -1 })
        .lean();
      
      // Có userId: gồm cố vấn đã duyệt (role mentor) và ứng viên đang chờ (role customer).
      const [upcoming, pathCounts] = await Promise.all([
        countUpcomingBookingsByMentor(),
        LearningPath.aggregate([
          { $match: { status: { $in: ["active", "pending_payment"] } } },
          { $group: { _id: "$mentorId", n: { $sum: 1 } } },
        ]),
      ]);
      const openPaths = new Map(pathCounts.map((r) => [String(r._id), r.n]));
      const filtered = mentors
        .filter((m) => m.userId)
        .map((m) => ({
          ...m,
          lastSeenAt: m.userId?.lastSeenAt ?? null,
          isOnline: isUserOnline(m.userId?.lastSeenAt),
          upcomingBookings: upcoming.get(String(m._id)) || 0,
          openLearningPaths: openPaths.get(String(m._id)) || 0,
        }));
      
      res.json({ success: true, mentors: filtered });
    } catch (error) {
      next(error);
    }
  },

  getMentorById: async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ success: false, error: "mentorId không hợp lệ." });
      }
      const mentor = await Mentor.findById(id)
        .populate("userId", "name email avatar role isActive plan lastSeenAt")
        .lean();
      if (!mentor) return res.status(404).json({ success: false, error: "Không tìm thấy cố vấn." });

      const [sessionsCount, upcoming, openLearningPaths] = await Promise.all([
        Booking.countDocuments({ mentorId: mentor._id }),
        countUpcomingBookingsByMentor([mentor._id]),
        LearningPath.countDocuments({ mentorId: mentor._id, status: { $in: ["active", "pending_payment"] } }),
      ]);
      res.json({
        success: true,
        mentor: {
          ...mentor,
          lastSeenAt: mentor.userId?.lastSeenAt ?? null,
          isOnline: isUserOnline(mentor.userId?.lastSeenAt),
          upcomingBookings: upcoming.get(String(mentor._id)) || 0,
          openLearningPaths,
          stats: { ...(mentor.stats || {}), sessionsCount },
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // Duyệt/Kích hoạt mentor
  toggleMentorStatus: async (req, res, next) => {
    try {
      const { id } = req.params;
      const { isActive } = req.body;
      if (typeof isActive !== "boolean") {
        return res.status(400).json({ success: false, error: "isActive phải là boolean." });
      }

      const reason = String(req.body?.reason ?? "").trim();
      if (!isActive && !reason) {
        return res.status(400).json({ success: false, error: "Vui lòng nhập lý do khóa cố vấn." });
      }
      if (reason.length > MENTOR_LOCK_REASON_MAX) {
        return res.status(400).json({ success: false, error: `Lý do tối đa ${MENTOR_LOCK_REASON_MAX} ký tự.` });
      }

      if (!isActive) {
        // Khóa: admin chọn "Khóa ngay" (`immediate`) hoặc "Ngừng nhận học viên mới" (`after_obligations`).
        const { requestMentorLock, describeObligations } = await import("../services/mentorLockService.js");
        const mode = String(req.body?.mode || "immediate");
        let result;
        try {
          result = await requestMentorLock(id, { mode, reason, adminUserId: req.userId || null });
        } catch (err) {
          if (err?.expose) return res.status(err.status).json({ success: false, error: err.message });
          throw err;
        }
        const c = result.cancelledBookings;
        const parts = [result.locked ? "Đã khóa cố vấn" : `Ngừng nhận học viên mới; tự khóa sau khi dạy nốt ${describeObligations(result.obligations)}`];
        if (c?.cancelled) parts.push(`hủy ${c.cancelled} lịch hẹn`);
        if (c?.refundPending) parts.push(`${c.refundPending} khoản chờ hoàn (${c.refundTotalVnd.toLocaleString("vi-VN")}₫)`);
        if (result.pipeline.requestsReleased) parts.push(`mở lại ${result.pipeline.requestsReleased} yêu cầu mentor`);
        if (result.locked && result.obligations.openBookings) parts.push(`còn ${result.obligations.openBookings} lịch cần xử lý tay`);
        res.locals.auditSummary = parts.join("; ");
        return res.json({
          success: true,
          mentor: result.mentor,
          locked: result.locked,
          mode: result.mode,
          obligations: result.obligations,
          upcomingBookings: result.obligations.openBookings,
          cancelledBookings: c,
          releasedRequests: result.pipeline.requestsReleased,
        });
      }

      const currentMentor = await Mentor.findById(id).select("status isVerified lockPending").lean();
      if (currentMentor?.status === "closed") return res.status(409).json({ success: false, error: "Hồ sơ đã đóng, không thể mở lại." });
      // Mở lại cố vấn đã từng được duyệt (bị khóa) khác với duyệt hồ sơ mới: thông báo khác nhau.
      const isReopen = isActive && currentMentor?.status === "suspended" && currentMentor?.isVerified === true;
      // Hủy lệnh chờ khóa (cố vấn vẫn đang hoạt động).
      const isCancelPending = isActive && Boolean(currentMentor?.lockPending?.requestedAt) && (currentMentor?.status ?? "active") === "active";

      const update = isActive
        ? {
            isActive: true,
            available: true,
            isVerified: true,
            verifiedAt: new Date(),
            "adminReview.status": "approved",
            "adminReview.reason": "",
            "adminReview.reviewedAt": new Date(),
            "adminReview.reviewedBy": req.userId || null,
            lockPending: null,
          }
        : { isActive: false, available: false };

      const mentor = await Mentor.findOneAndUpdate({ _id: id, status: { $ne: "closed" } }, { ...update, status: isActive ? "active" : "suspended" }, { new: true });

      if (!mentor) return res.status(404).json({ success: false, error: "Không tìm thấy mentor" });

      if (mentor.userId && isActive) {
        await User.updateOne(
          { _id: mentor.userId },
          {
            $set: {
              role: "mentor",
              desiredPosition: mentor.title || "",
              currentCompany: mentor.company || "",
              experience: mentor.experienceYears ?? 0,
              skills: Array.isArray(mentor.specialties) ? mentor.specialties : [],
              bio: mentor.bio || "",
            },
          },
        );
        await activateMentorCommissionPolicy(mentor._id).catch((err) => {
          console.error("[Admin] activateMentorCommissionPolicy:", err?.message || err);
        });
        try {
          const { markMentorPendingNotificationsRead } = await import(
            "../services/mentorMeService.js"
          );
          await markMentorPendingNotificationsRead(mentor.userId);
          await Notification.create({
            userId: mentor.userId,
            type: "system",
            title: isCancelPending
              ? "Đã hủy lệnh khóa tài khoản cố vấn"
              : isReopen ? "Tài khoản cố vấn đã được mở lại" : "Hồ sơ mentor đã được duyệt",
            body: isCancelPending
              ? "Bạn nhận học viên mới trở lại như bình thường."
              : isReopen
                ? "Bạn có thể nhận lịch hẹn và truy cập khu vực Mentor trở lại."
                : "Chúc mừng! Bạn có thể truy cập khu vực Mentor trên ProInterview.",
            metadata: { actionUrl: "/mentor/dashboard" },
          });
        } catch (notifErr) {
          console.error("[Admin] mentor approved notification:", notifErr);
        }
      }

      if (isCancelPending) res.locals.auditSummary = "Hủy lệnh chờ khóa cố vấn";
      res.json({ success: true, mentor });
    } catch (error) {
      next(error);
    }
  },

  rejectMentorApplication: async (req, res, next) => {
    try {
      const { id } = req.params;
      const reason = String(req.body?.reason || "").trim();
      if (!reason) {
        return res.status(400).json({ success: false, error: "Vui lòng nhập lý do từ chối hồ sơ." });
      }

      const mentor = await Mentor.findByIdAndUpdate(
        id,
        {
          isActive: false,
          available: false,
          isVerified: false,
          verifiedAt: null,
          "adminReview.status": "rejected",
          "adminReview.reason": reason,
          "adminReview.reviewedAt": new Date(),
          "adminReview.reviewedBy": req.userId || null,
        },
        { new: true },
      );

      if (!mentor) return res.status(404).json({ success: false, error: "Không tìm thấy cố vấn." });

      if (mentor.userId) {
        await User.updateOne({ _id: mentor.userId }, { $set: { role: "customer" } });
        try {
          const { markMentorPendingNotificationsRead } = await import(
            "../services/mentorMeService.js"
          );
          await markMentorPendingNotificationsRead(mentor.userId);
          const reasonShort =
            reason.length > 220 ? `${reason.slice(0, 217)}…` : reason;
          await Notification.create({
            userId: mentor.userId,
            type: "feedback",
            title: "Hồ sơ mentor bị từ chối",
            body: `Admin từ chối hồ sơ của bạn. Lý do: ${reasonShort}. Vui lòng cập nhật hồ sơ và đăng ký lại.`,
            metadata: {
              mentorId: mentor._id,
              actionUrl: "/profile",
            },
          });
        } catch (notifErr) {
          console.error("[Admin] rejectMentorApplication notification:", notifErr);
        }
      }

      res.json({ success: true, mentor });
    } catch (error) {
      next(error);
    }
  },

  /** Cập nhật mức phí riêng theo hợp đồng cho mentor (override). */
  updateMentorCommission: async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ success: false, error: "mentorId không hợp lệ." });
      }

      const hasBookingRate = Object.prototype.hasOwnProperty.call(req.body ?? {}, "bookingPlatformFeeRate");
      const hasCourseRate = Object.prototype.hasOwnProperty.call(req.body ?? {}, "coursePlatformFeeRate");
      if (!hasBookingRate && !hasCourseRate) {
        return res.status(400).json({
          success: false,
          error: "Thiếu dữ liệu cập nhật phí mentor.",
        });
      }

      const bookingRate = hasBookingRate ? normalizeRateInput(req.body?.bookingPlatformFeeRate) : undefined;
      const courseRate = hasCourseRate ? normalizeRateInput(req.body?.coursePlatformFeeRate) : undefined;
      if (Number.isNaN(bookingRate) || Number.isNaN(courseRate)) {
        return res.status(400).json({
          success: false,
          error: "Mức phí phải là số trong khoảng 0–1 (ví dụ 0.3 = 30%), hoặc để trống để bỏ override.",
        });
      }

      const update = {};
      if (hasBookingRate) update["pricing.platformFeeRate"] = bookingRate;
      if (hasCourseRate) update["pricing.coursePlatformFeeRate"] = courseRate;

      const mentor = await Mentor.findByIdAndUpdate(id, { $set: update }, { new: true }).lean();
      if (!mentor) {
        return res.status(404).json({ success: false, error: "Không tìm thấy mentor." });
      }
      res.json({ success: true, mentor });
    } catch (error) {
      next(error);
    }
  },

  approveMentorPrice: async (req, res, next) => {
    try {
      const { id } = req.params;
      const mentor = await Mentor.findById(id);
      if (!mentor) return res.status(404).json({ success: false, error: "Không tìm thấy mentor." });
      if (!mentor.pendingPricePerHour) {
        return res.status(400).json({ success: false, error: "Không có yêu cầu đổi giá nào." });
      }

      mentor.pricePerHour = mentor.pendingPricePerHour;
      // Booking tính tiền theo sessionTypes[].price trước pricePerHour: đổi cả hai, nếu không
      // trang mentor hiện giá mới mà ứng viên vẫn bị thu giá cũ.
      mentor.sessionTypes = sessionTypesForHourly(mentor.sessionTypes, mentor.pricePerHour);
      mentor.pendingPricePerHour = null;
      await mentor.save();

      // Send notification to the mentor
      if (mentor.userId) {
        await Notification.create({
          userId: mentor.userId,
          type: "system",
          title: "Yêu cầu đổi giá đã được duyệt",
          body: `Admin đã chấp thuận mức giá mới của bạn là ${mentor.pricePerHour} VND/giờ.`,
        });
      }

      res.json({ success: true, mentor });
    } catch (error) {
      next(error);
    }
  },

  rejectMentorPrice: async (req, res, next) => {
    try {
      const { id } = req.params;
      const mentor = await Mentor.findById(id);
      if (!mentor) return res.status(404).json({ success: false, error: "Không tìm thấy mentor." });
      if (!mentor.pendingPricePerHour) {
        return res.status(400).json({ success: false, error: "Không có yêu cầu đổi giá nào." });
      }

      mentor.pendingPricePerHour = null;
      await mentor.save();

      // Send notification to the mentor
      if (mentor.userId) {
        await Notification.create({
          userId: mentor.userId,
          type: "system",
          title: "Yêu cầu đổi giá bị từ chối",
          body: `Admin đã từ chối mức giá mới bạn đề xuất. Mức giá hiện tại vẫn được giữ nguyên.`,
        });
      }

      res.json({ success: true, mentor });
    } catch (error) {
      next(error);
    }
  },

  // Lấy danh sách toàn bộ User
  getAllUsers: async (req, res, next) => {

    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 1000);
      const [users, total] = await Promise.all([
        User.find()
          .select("name email avatar role plan planExpiresAt isActive adminLock accountClosedAt companyId lastSeenAt lastLoginAt createdAt")
          .populate("companyId", "name status")
          .sort({ createdAt: -1 })
          .limit(limit)
          .lean(),
        User.countDocuments(),
      ]);
      // Cố vấn: trạng thái hồ sơ cố vấn để trang Người dùng dẫn sang trang Cố vấn khi cần khóa.
      const mentorIds = users.filter((u) => u.role === "mentor").map((u) => u._id);
      const mentors = mentorIds.length
        ? await Mentor.find({ userId: { $in: mentorIds } }).select("userId isVerified isActive status lockPending").lean()
        : [];
      const mentorByUser = new Map(mentors.map((m) => [String(m.userId), m]));
      const now = Date.now();
      const rows = users.map((u) => adminUserView(u, mentorByUser.get(String(u._id)), now));
      res.json({ success: true, users: rows, total });
    } catch (error) {
      next(error);
    }
  },

  getUserById: async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ success: false, error: "userId không hợp lệ." });
      }
      const user = await User.findById(id)
        .select("-passwordHash -authSessions -integrations.googleCalendar.accessToken -integrations.googleCalendar.refreshToken")
        .populate("companyId", "name status")
        .lean();
      if (!user) return res.status(404).json({ success: false, error: "Không tìm thấy người dùng." });

      const [bookingsCount, enrollmentsCount, roleStats, mentor] = await Promise.all([
        Booking.countDocuments({ userId: user._id }),
        Enrollment.countDocuments({ userId: user._id }),
        adminUserRoleStats(user),
        user.role === "mentor"
          ? Mentor.findOne({ userId: user._id }).select("userId isVerified isActive status lockPending").lean()
          : null,
      ]);

      res.json({
        success: true,
        user: {
          ...adminUserView(user, mentor, Date.now()),
          hasGoogleLogin: Boolean(user.googleId),
          stats: { bookingsCount, enrollmentsCount },
          roleStats,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // Khóa/Mở khóa User — khóa: vô hiệu JWT + xóa refresh (tokenVersion++, authSessions [])
  toggleUserStatus: async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, error: "userId không hợp lệ." });
      const { isActive } = req.body;
      const currentUser = await User.findById(id).select("accountClosedAt role name email companyId isActive").lean();
      if (!currentUser) return res.status(404).json({ success: false, error: "Không tìm thấy người dùng" });
      if (currentUser.accountClosedAt) return res.status(409).json({ success: false, error: "Tài khoản đã đóng vĩnh viễn." });
      const shouldBeActive = isActive === true || isActive === "true";
      if (!shouldBeActive) {
        // Tự khóa mình thì mất quyền admin ngay; tài khoản admin chỉ cấp / thu hồi qua script (A-04).
        if (String(id) === String(req.userId)) {
          return res.status(400).json({ success: false, error: "Không thể tự khóa tài khoản của chính mình." });
        }
        if (currentUser.role === "admin") {
          return res.status(409).json({ success: false, error: "Không khóa tài khoản quản trị ở đây." });
        }
      }
      const reason = String(req.body?.reason ?? "").trim();
      if (!shouldBeActive && !reason) {
        return res.status(400).json({ success: false, error: "Nhập lý do khóa tài khoản." });
      }
      if (reason.length > MENTOR_LOCK_REASON_MAX) {
        return res.status(400).json({ success: false, error: `Lý do tối đa ${MENTOR_LOCK_REASON_MAX} ký tự.` });
      }
      // Cố vấn đang dạy: khóa tài khoản ở đây sẽ bỏ qua hủy lịch, hoàn tiền và lộ trình đang học.
      // Phải khóa ở trang Cố vấn trước (chọn "Ngừng nhận học viên mới" hoặc "Khóa ngay"); khi cố vấn đã khóa
      // thì mới khóa được cả tài khoản đăng nhập.
      const mentorDoc = await Mentor.findOne({ userId: id }).select("_id isVerified isActive status").lean();
      const activeMentor = mentorDoc && mentorDoc.isVerified && mentorDoc.isActive !== false && (mentorDoc.status ?? "active") === "active";
      if (!shouldBeActive && activeMentor) {
        return res.status(409).json({
          success: false,
          error: "Tài khoản này là cố vấn đang hoạt động. Khóa ở trang Cố vấn trước để xử lý lịch hẹn, hoàn tiền và lộ trình đang học.",
          mentorId: String(mentorDoc._id),
        });
      }
      let user;
      if (!shouldBeActive) {
        user = await User.findByIdAndUpdate(
          id,
          {
            $set: { isActive: false, authSessions: [], adminLock: { reason, lockedAt: new Date(), lockedBy: req.userId } },
            $inc: { tokenVersion: 1 },
          },
          { new: true },
        );
      } else {
        user = await User.findByIdAndUpdate(id, { $set: { isActive: true, adminLock: null } }, { new: true });
      }
      if (!user) return res.status(404).json({ success: false, error: "Không tìm thấy người dùng" });
      // Cố vấn đã duyệt bị khóa qua trang Cố vấn: mở tài khoản đăng nhập không tự mở lại cố vấn (mở ở trang Cố vấn,
      // có thông báo). Hồ sơ cố vấn chưa duyệt đi theo trạng thái tài khoản như trước.
      if (!shouldBeActive || !mentorDoc?.isVerified) {
        await Mentor.updateOne({ userId: id, status: { $ne: "closed" } },
          { $set: { isActive: shouldBeActive, available: shouldBeActive, status: shouldBeActive ? "active" : "suspended" } });
      }
      const who = currentUser.email || currentUser.name || id;
      res.locals.auditSummary = shouldBeActive ? `Mở khóa tài khoản ${who}` : `Khóa tài khoản ${who}. Lý do: ${reason}`;
      res.json({ success: true, user });
    } catch (error) {
      next(error);
    }
  },

  // Lấy danh sách toàn bộ Booking
  getAllBookings: async (req, res, next) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 1000);
      const bookings = await Booking.find()
        .populate("mentorId", "name email")
        .populate("userId", "name email")
        .sort({ createdAt: -1 })
        .limit(limit);
      res.json({ success: true, bookings });
    } catch (error) {
      next(error);
    }
  },

  getBookingById: async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ success: false, error: "bookingId không hợp lệ." });
      }
      const booking = await Booking.findById(id)
        .populate({ path: "mentorId", select: "name email userId", populate: { path: "userId", select: "name email" } })
        .populate("userId", "name email avatar phone")
        .lean();
      if (!booking) return res.status(404).json({ success: false, error: "Không tìm thấy lịch hẹn." });
      res.json({ success: true, booking });
    } catch (error) {
      next(error);
    }
  },

  updateBookingStatus: async (req, res, next) => {
    try {
      const { id } = req.params;
      const nextStatus = String(req.body?.status || "").trim();
      const reason = String(req.body?.reason || "").trim();
      const ALLOWED = new Set(["pending", "confirmed", "in_progress", "completed", "cancelled", "no_show"]);

      if (!ALLOWED.has(nextStatus)) {
        return res.status(400).json({ success: false, error: "Trạng thái booking không hợp lệ." });
      }

      if (nextStatus === "no_show") {
        const result = await bookingsService.processBookingNoShow(id, { note: reason }, {
          markedBy: "admin",
          actorUserId: req.userId,
        });
        if (!result.ok) {
          return res.status(result.status).json({ success: false, error: result.error });
        }
        return res.json({ success: true, booking: result.booking, refundAmountVnd: result.refundAmountVnd });
      }

      const booking = await Booking.findById(id);
      if (!booking) return res.status(404).json({ success: false, error: "Không tìm thấy lịch hẹn." });

      // Trạng thái cuối (completed/cancelled/no_show) không được chuyển tiếp qua route generic này —
      // đặc biệt completed → cancelled từng cho phép tạo booking "đã hủy" nhưng vẫn giữ paymentStatus
      // "paid" và mentor đã được cộng tiền, không có hoàn tiền nào được ghi nhận. Dùng luồng hoàn tiền
      // riêng (confirm-refund) nếu cần đảo ngược một booking đã hoàn tất/hủy.
      const TERMINAL_STATUSES = new Set(["completed", "cancelled", "no_show"]);
      if (TERMINAL_STATUSES.has(booking.status) && booking.status !== nextStatus) {
        return res.status(400).json({
          success: false,
          error: `Booking đã ở trạng thái cuối "${booking.status}", không thể đổi sang "${nextStatus}" qua thao tác này.`,
        });
      }

      const payGate = bookingsService.assertBookingPaidBeforeActiveStatus(booking, nextStatus);
      if (!payGate.ok) {
        return res.status(payGate.status).json({ success: false, error: payGate.error });
      }

      booking.status = nextStatus;

      if (nextStatus === "completed") {
        booking.completedAt = new Date();
      }
      if (nextStatus === "cancelled") {
        booking.cancelledAt = new Date();
        booking.cancelledBy = "system";
        booking.cancelReason = reason || booking.cancelReason || "Admin cập nhật trạng thái.";
      }

      await booking.save();

      if (nextStatus === "completed") {
        const credit = await tryCreditMentorForCompletedBooking(booking._id);
        if (!credit.ok) {
          console.error("[updateBookingStatus] mentor earnings:", credit.error || credit);
        }
      }

      res.json({ success: true, booking });
    } catch (error) {
      next(error);
    }
  },

  /** Xác nhận đã nhận tiền chuyển khoản (booking paymentMethod = transfer, paymentStatus = pending). */
  confirmBookingTransferPayment: async (req, res, next) => {
    try {
      const { id } = req.params;
      const force = Boolean(req.body?.force || req.body?.override);
      const forceNote = String(req.body?.forceNote || req.body?.note || "").trim();
      const result = await bookingsService.confirmBankTransferPaymentByAdmin(id, {
        force,
        forceNote,
        adminUserId: req.userId || "",
      });
      if (!result.ok) {
        return res.status(result.status).json({ success: false, error: result.error });
      }
      res.json({ success: true, booking: result.booking });
    } catch (error) {
      next(error);
    }
  },

  /** Admin xác nhận đã CK hoàn cho HV (booking paymentStatus = refund_pending). */
  confirmBookingRefund: async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await bookingsService.confirmBankRefundByAdmin(id, {
        adminUserId: req.userId || "",
      });
      if (!result.ok) {
        return res.status(result.status).json({ success: false, error: result.error });
      }
      res.json({ success: true, booking: result.booking });
    } catch (error) {
      next(error);
    }
  },

  /** Danh sách ghi danh có học phí (CK) — chờ + đã xác nhận, cho màn admin Học phí khóa học */
  getCoursePaymentEnrollments: async (_req, res, next) => {
    try {
      const enrollments = await Enrollment.find({
        pricePaid: { $gt: 0 },
        paymentMethod: "transfer",
      })
        .populate("userId", "name email")
        .populate({
          path: "courseId",
          select: "title price mentorId",
          populate: { path: "mentorId", select: "name" },
        })
        .populate("cartOrderId", "orderRef totalAmount items status")
        .sort({ updatedAt: -1 })
        .limit(200)
        .lean();
      res.json({ success: true, enrollments });
    } catch (error) {
      next(error);
    }
  },

  /** Tổng quan học phí khóa học (CK) cho admin Tài chính / Giao dịch */
  getCourseFinanceSummary: async (_req, res, next) => {
    try {
      const pendAgg = await Enrollment.aggregate([
        { $match: { paymentMethod: "transfer", paymentStatus: "pending", pricePaid: { $gt: 0 } } },
        { $group: { _id: null, total: { $sum: "$pricePaid" }, count: { $sum: 1 } } },
      ]);
      const paidAgg = await Enrollment.aggregate([
        { $match: { paymentStatus: "paid", pricePaid: { $gt: 0 } } },
        { $group: { _id: null, total: { $sum: "$pricePaid" }, count: { $sum: 1 } } },
      ]);

      const pendingList = await Enrollment.find({
        paymentMethod: "transfer",
        paymentStatus: "pending",
        pricePaid: { $gt: 0 },
      })
        .populate("userId", "name email")
        .populate("courseId", "title price")
        .sort({ updatedAt: -1 })
        .limit(40)
        .lean();

      const recentPaidRows = await Enrollment.find({ paymentStatus: "paid", pricePaid: { $gt: 0 } })
        .populate("userId", "name email")
        .populate("courseId", "title")
        .sort({ paidAt: -1, updatedAt: -1 })
        .limit(50)
        .lean();

      res.json({
        success: true,
        courseFinance: {
          pendingTransferCount: pendAgg[0]?.count || 0,
          pendingTransferAmount: pendAgg[0]?.total || 0,
          paidCollectedCount: paidAgg[0]?.count || 0,
          paidCollectedAmount: paidAgg[0]?.total || 0,
          pendingList,
          recentPaidRows,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  /** Tổng quan doanh thu gói Pro/Elite (CK qua SePay) cho admin Tài chính */
  getSubscriptionFinanceSummary: async (_req, res, next) => {
    try {
      // Loại Payment demo/mock (seedFinanceDemoData.js — providerRef bắt đầu
      // "UIMOCK-", tự xóa sau demo) — không phải giao dịch thật, không tính vào
      // thống kê doanh thu/số lượng gói đã kích hoạt.
      const NOT_DEMO_PAYMENT = { providerRef: { $not: /^UIMOCK-/i } };

      const pendAgg = await Payment.aggregate([
        { $match: { type: "subscription", provider: "transfer", status: "pending", ...NOT_DEMO_PAYMENT } },
        { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
      ]);
      const paidAgg = await Payment.aggregate([
        { $match: { type: "subscription", status: "success", ...NOT_DEMO_PAYMENT } },
        { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
      ]);

      const pendingList = await Payment.find({
        type: "subscription",
        provider: "transfer",
        status: "pending",
        ...NOT_DEMO_PAYMENT,
      })
        .populate("userId", "name email plan")
        .sort({ createdAt: -1 })
        .limit(40)
        .lean();

      const recentPaidRows = await Payment.find({
        type: "subscription",
        status: "success",
        ...NOT_DEMO_PAYMENT,
      })
        .populate("userId", "name email plan")
        .sort({ paidAt: -1, createdAt: -1 })
        .limit(200)
        .lean();

      res.json({
        success: true,
        subscriptionFinance: {
          pendingTransferCount: pendAgg[0]?.count || 0,
          pendingTransferAmount: pendAgg[0]?.total || 0,
          paidCollectedCount: paidAgg[0]?.count || 0,
          paidCollectedAmount: paidAgg[0]?.total || 0,
          pendingList: pendingList.map(serializeSubscriptionPayment),
          recentPaidRows: recentPaidRows.map(serializeSubscriptionPayment),
        },
      });
    } catch (error) {
      next(error);
    }
  },

  /** Tổng quan lợi nhuận nền tảng sau chia mentor (booking + khóa học + gói Pro/Elite). */
  getPlatformFinanceSummary: async (req, res, next) => {
    try {
      const monthRange = parseMonthRange(req.query?.month);
      if (String(req.query?.month || "").trim() && !monthRange) {
        return res.status(400).json({
          success: false,
          error: "month phải theo định dạng YYYY-MM (ví dụ 2026-06).",
        });
      }
      if (monthRange) {
        const currentMonthStart = new Date();
        currentMonthStart.setDate(1);
        currentMonthStart.setHours(0, 0, 0, 0);
        if (monthRange.start.getTime() > currentMonthStart.getTime()) {
          return res.status(400).json({
            success: false,
            error: "Không thể xem doanh thu tương lai.",
          });
        }
      }

      const bookingRows = await Booking.find({
        paymentStatus: { $in: ["paid", "partial_refund"] },
        // LP-04: buổi lộ trình đã thu trong Payment trọn gói, buổi 0đ không thu tiền → không cộng trùng.
        ...EXCLUDE_LEARNING_PATH_BOOKINGS,
      })
        .select("userId price platformFee platformFeeRate totalAmount status paidAt createdAt cancelRefundAmountVnd")
        .lean();
      const bookingRowsFiltered = monthRange
        ? bookingRows.filter((row) => {
            const t = row.paidAt ? new Date(row.paidAt) : new Date(row.createdAt);
            const ms = t.getTime();
            return ms >= monthRange.start.getTime() && ms < monthRange.end.getTime();
          })
        : bookingRows;
      const booking = bookingRowsFiltered.reduce(
        (acc, row) => {
          // partial_refund: chỉ tính phần tiền THỰC SỰ còn giữ lại; fee kẹp trong [0, gross].
          // Dùng chung công thức với analytics doanh thu theo nguồn (N-08) để hai trang ra cùng một số.
          const { gross, fee } = bookingRevenueRow(row);
          acc.grossCollected += gross;
          acc.platformRevenue += fee;
          acc.mentorNet += gross - fee;
          acc.count += 1;
          return acc;
        },
        { grossCollected: 0, platformRevenue: 0, mentorNet: 0, count: 0 },
      );

      const enrollmentRows = await Enrollment.find({ paymentStatus: "paid", pricePaid: { $gt: 0 } })
        .select("userId pricePaid platformFee platformFeeRate paidAt updatedAt createdAt")
        .lean();
      const enrollmentRowsFiltered = monthRange
        ? enrollmentRows.filter((row) => {
            const t = row.paidAt ? new Date(row.paidAt) : new Date(row.updatedAt || row.createdAt);
            const ms = t.getTime();
            return ms >= monthRange.start.getTime() && ms < monthRange.end.getTime();
          })
        : enrollmentRows;
      const course = enrollmentRowsFiltered.reduce(
        (acc, row) => {
          // Enrollment cũ chưa ghi platformFee (mặc định null) tính theo tỉ lệ, không coi là phí 0 (N-08).
          const { gross, fee } = courseRevenueRow(row);
          acc.grossCollected += gross;
          acc.platformRevenue += fee;
          acc.mentorNet += gross - fee;
          acc.count += 1;
          return acc;
        },
        { grossCollected: 0, platformRevenue: 0, mentorNet: 0, count: 0 },
      );

      const subscriptionRows = await Payment.find({ type: "subscription", status: "success" })
        .select("userId amount paidAt createdAt")
        .lean();
      const subscriptionRowsFiltered = monthRange
        ? subscriptionRows.filter((row) => {
            const t = row.paidAt ? new Date(row.paidAt) : new Date(row.createdAt);
            const ms = t.getTime();
            return ms >= monthRange.start.getTime() && ms < monthRange.end.getTime();
          })
        : subscriptionRows;
      // Gói Pro/Elite không chia % mentor → toàn bộ tiền thu về là lợi nhuận nền tảng.
      const subscription = subscriptionRowsFiltered.reduce(
        (acc, row) => {
          const gross = Math.round(Number(row.amount || 0));
          acc.grossCollected += gross;
          acc.platformRevenue += gross;
          acc.mentorNet += 0;
          acc.count += 1;
          return acc;
        },
        { grossCollected: 0, platformRevenue: 0, mentorNet: 0, count: 0 },
      );

      // LP-16: lộ trình thu trọn gói qua Payment `learning_path`; booking lộ trình đã bị loại ở trên nên không cộng trùng.
      // Cùng công thức với analytics doanh thu theo nguồn (N-08): gross = tiền giữ lại, phí = phí các buổi gốc.
      const lpPaymentRows = await Payment.find(LEARNING_PATH_PAID_FILTER)
        .select("userId amount refundAmount referenceId referenceModel paidAt createdAt")
        .lean();
      const lpPaymentRowsFiltered = monthRange
        ? lpPaymentRows.filter((row) => {
            const t = row.paidAt ? new Date(row.paidAt) : new Date(row.createdAt);
            const ms = t.getTime();
            return ms >= monthRange.start.getTime() && ms < monthRange.end.getTime();
          })
        : lpPaymentRows;
      // `mentorPending`: phần của mentor cho buổi chưa dạy (đã thu trọn gói, chưa ghi thu nhập mentor), không tính vào `mentorNet`.
      const learningPath = (await learningPathRevenueRows(lpPaymentRowsFiltered)).reduce(
        (acc, { gross, fee, unearned }) => {
          const pending = Math.max(0, Math.min(gross - fee, unearned || 0));
          acc.grossCollected += gross;
          acc.platformRevenue += fee;
          acc.mentorNet += gross - fee - pending;
          acc.mentorPending += pending;
          acc.count += 1;
          return acc;
        },
        { grossCollected: 0, platformRevenue: 0, mentorNet: 0, mentorPending: 0, count: 0 },
      );

      // CP-06: gói luyện công ty thu trọn gói qua Payment `company_practice`; phần sau phí là của công ty (`companyNet`), không cộng vào `mentorNet`.
      const practicePaymentRows = await Payment.find(COMPANY_PRACTICE_PAID_FILTER)
        .select("userId amount refundAmount referenceId referenceModel paidAt createdAt")
        .lean();
      const practicePaymentRowsFiltered = monthRange
        ? practicePaymentRows.filter((row) => {
            const ms = (row.paidAt ? new Date(row.paidAt) : new Date(row.createdAt)).getTime();
            return ms >= monthRange.start.getTime() && ms < monthRange.end.getTime();
          })
        : practicePaymentRows;
      const companyPractice = (await companyPracticeRevenueRows(practicePaymentRowsFiltered)).reduce(
        (acc, { gross, fee }) => {
          acc.grossCollected += gross;
          acc.platformRevenue += fee;
          acc.companyNet += gross - fee;
          acc.count += 1;
          return acc;
        },
        { grossCollected: 0, platformRevenue: 0, mentorNet: 0, companyNet: 0, count: 0 },
      );

      const paidCustomerIds = new Set();
      for (const row of bookingRowsFiltered) if (row.userId) paidCustomerIds.add(String(row.userId));
      for (const row of enrollmentRowsFiltered) if (row.userId) paidCustomerIds.add(String(row.userId));
      for (const row of subscriptionRowsFiltered) if (row.userId) paidCustomerIds.add(String(row.userId));
      for (const row of lpPaymentRowsFiltered) if (row.userId) paidCustomerIds.add(String(row.userId));
      for (const row of practicePaymentRowsFiltered) if (row.userId) paidCustomerIds.add(String(row.userId));

      const totals = {
        grossCollected: booking.grossCollected + course.grossCollected + subscription.grossCollected + learningPath.grossCollected + companyPractice.grossCollected,
        platformRevenue: booking.platformRevenue + course.platformRevenue + subscription.platformRevenue + learningPath.platformRevenue + companyPractice.platformRevenue,
        mentorNet: booking.mentorNet + course.mentorNet + subscription.mentorNet + learningPath.mentorNet,
        mentorPending: learningPath.mentorPending,
        companyNet: companyPractice.companyNet,
        paidCustomerCount: paidCustomerIds.size,
      };

      res.json({
        success: true,
        platformFinance: {
          period: monthRange
            ? {
                month: monthRange.month,
                startAt: monthRange.start.toISOString(),
                endAt: monthRange.end.toISOString(),
              }
            : null,
          totals,
          booking,
          course,
          subscription,
          learningPath,
          companyPractice,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  confirmEnrollmentTransferPayment: async (req, res, next) => {
    try {
      const { id } = req.params;
      const force = Boolean(req.body?.force || req.body?.override);
      const forceNote = String(req.body?.forceNote || req.body?.note || "").trim();
      const result = await paymentsService.confirmEnrollmentTransferByAdmin(id, {
        adminUserId: req.userId,
        force,
        forceNote,
      });
      if (!result.ok) {
        return res.status(result.status || 400).json({ success: false, error: result.error });
      }

      const credit = await tryCreditMentorForPaidEnrollment(id);
      if (!credit.ok) {
        console.error("[confirmEnrollmentTransferPayment] mentor earnings:", credit.error || credit);
      }

      const populated = await Enrollment.findById(id)
        .populate("userId", "name email")
        .populate("courseId", "title price");
      res.json({ success: true, enrollment: populated });
    } catch (error) {
      next(error);
    }
  },

  getPendingSubscriptionPayments: async (_req, res) => {
    try {
      const result = await paymentsService.listPendingSubscriptionTransfers();
      if (!result.ok) {
        return res.status(result.status || 500).json({ success: false, error: result.error });
      }
      res.json({
        success: true,
        payments: result.payments,
        stats: result.stats || { paidCount: 0, paidTotalAmount: 0 },
      });
    } catch (error) {
      next(error);
    }
  },

  confirmSubscriptionTransferPayment: async (req, res, next) => {
    try {
      const { id } = req.params;
      const force = Boolean(req.body?.force || req.body?.override);
      const forceNote = String(req.body?.forceNote || req.body?.note || "").trim();
      const result = await paymentsService.confirmSubscriptionTransferByAdmin(id, {
        adminUserId: req.userId,
        force,
        forceNote,
      });
      if (!result.ok) {
        return res.status(result.status || 400).json({ success: false, error: result.error });
      }
      res.json({ success: true, payment: result.payment });
    } catch (error) {
      next(error);
    }
  },

  normalizeTransferReferences: async (req, res, next) => {
    try {
      const dryRun = Boolean(req.body?.dryRun);
      const result = await normalizeTransferRefs({ dryRun });
      res.json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  },

  getContentStats: async (_req, res, next) => {
    try {
      const CVAnalysis = mongoose.model("CVAnalysis");
      const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const [
        interviews,
        cvAnalyses,
        publishedCourses,
        completedInterviews,
        sessions7d,
        completed7d,
        scoreAgg7d,
        fewShotReadyCount,
        freeInterviewUserIds,
      ] = await Promise.all([
        // N-07: buổi bỏ dở (abandoned) không tính; N-11: không đếm lần phân tích CV đang chạy / lỗi.
        InterviewSession.countDocuments(EXCLUDE_ABANDONED_SESSIONS),
        CVAnalysis.countDocuments(CV_ANALYSIS_DONE_FILTER),
        Course.countDocuments({ status: "published" }),
        InterviewSession.countDocuments({ status: "completed" }),
        InterviewSession.countDocuments({ ...EXCLUDE_ABANDONED_SESSIONS, createdAt: { $gte: since7d } }),
        InterviewSession.countDocuments({ status: "completed", createdAt: { $gte: since7d } }),
        InterviewSession.aggregate([
          {
            $match: {
              status: "completed",
              ...visibleOverallScoreFilter({ $gt: 0 }),
              createdAt: { $gte: since7d },
            },
          },
          { $group: { _id: null, avgScore: { $avg: VISIBLE_OVERALL_SCORE_EXPR }, count: { $sum: 1 } } },
        ]),
        // IV-11: buổi theo kịch bản chỉ tính khi moderator đã chốt (`finalEvaluation`).
        InterviewSession.countDocuments({
          status: "completed",
          ...visibleOverallScoreFilter({ $gte: 80 }),
        }),
        // planAtTime lưu đúng gói của user LÚC tạo phiên — dùng để đếm số tài khoản
        // free (chưa nâng cấp) đã từng dùng thử phỏng vấn AI, không cần field mới.
        InterviewSession.distinct("userId", { planAtTime: "free" }),
      ]);
      const scoreRow = scoreAgg7d[0] ?? null;
      res.json({
        success: true,
        content: {
          interviewSessions: interviews,
          completedInterviews,
          cvAnalyses,
          publishedCourses,
          freeInterviewUsers: freeInterviewUserIds.length,
          interviewOps: {
            periodDays: 7,
            sessions7d,
            completed7d,
            avgScore7d: scoreRow?.avgScore != null ? Math.round(scoreRow.avgScore * 10) / 10 : null,
            scoredSessions7d: scoreRow?.count ?? 0,
            fewShotReadyCount,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  },

  getSystemOverview: async (_req, res, next) => {
    try {
      let mongo = null;
      try {
        const hello = await mongoose.connection.db.admin().command({ hello: 1 });
        const setName = String(hello?.setName || "").trim();
        const msg = String(hello?.msg || "").trim();
        mongo = {
          transactionSupported: Boolean(setName) || msg === "isdbgrid",
          topology: msg === "isdbgrid" ? "sharded-cluster" : setName ? "replica-set" : "standalone",
          setName: setName || null,
        };
      } catch {
        mongo = { transactionSupported: false, topology: "unknown", setName: null };
      }

      res.json({
        success: true,
        overview: {
          auth: {
            accessTokenTtl: process.env.JWT_ACCESS_EXPIRES_IN || process.env.JWT_EXPIRES_IN || "15m",
            refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS) || 30,
            jtiBlacklistOnLogout: true,
            jtiBlacklistOnRefresh: true,
            sessionFingerprintEnforced: process.env.AUTH_STRICT_SESSION_FINGERPRINT === "true",
          },
          plans: [
            { key: "free", label: "Miễn phí", cvAnalysisLimit: 3, interviewLimit: 1 },
            { key: "starter_pro", label: "Pro", cvAnalysisLimit: 10, interviewLimit: 3 },
            { key: "elite_pro", label: "Elite", cvAnalysisLimit: 30, interviewLimit: 8 },
          ],
          payments: {
            primaryChannel: "bank_transfer",
            note: "Khách CK theo STK trên checkout (VITE_BANK_TRANSFER_*). Admin xác nhận qua payments ledger.",
          },
          mongo,
          services: {
            cvAnalyzer: process.env.CV_ANALYZER_URL ? "configured" : "missing CV_ANALYZER_URL",
            llm: process.env.LLM_API_KEY ? "configured" : "missing LLM_API_KEY",
          },
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // Danh sách khóa học chờ duyệt
  getPendingCourses: async (_req, res, next) => {
    try {
      const courses = await Course.find({ status: { $in: ["pending_review", "pending_update"] } })
        .populate({
          path: "mentorId",
          select: "userId title company",
          populate: { path: "userId", select: "name email avatar" },
        })
        .sort({ updatedAt: -1 });

      const items = courses.map((c) => serializePendingCourseForAdmin(c));
      const countMap = await countPaidEnrollmentsByCourseIds(items.map((i) => i._id));
      const enriched = applyPaidEnrollmentCountsToAdminCourses(items, countMap);
      const counts = {
        total: enriched.length,
        pendingReview: enriched.filter((x) => x.status === "pending_review").length,
        pendingUpdate: enriched.filter((x) => x.status === "pending_update").length,
      };
      res.json({ success: true, courses: enriched, counts });
    } catch (error) {
      next(error);
    }
  },

  /** GET /api/admin/courses/published — khóa đã duyệt / đang public */
  getPublishedCourses: async (req, res, next) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
      const courses = await Course.find({ status: "published" })
        .populate({
          path: "mentorId",
          select: "userId title company",
          populate: { path: "userId", select: "name email avatar" },
        })
        .sort({ publishedAt: -1, updatedAt: -1 })
        .limit(limit);

      const items = courses.map((c) => serializePendingCourseForAdmin(c));
      const countMap = await countPaidEnrollmentsByCourseIds(items.map((i) => i._id));
      res.json({
        success: true,
        courses: applyPaidEnrollmentCountsToAdminCourses(items, countMap),
      });
    } catch (error) {
      next(error);
    }
  },

  // Duyệt khóa học
  approveCourse: async (req, res, next) => {
    try {
      const { id } = req.params;
      const course = await Course.findById(id).populate({
        path: "mentorId",
        select: "userId",
        populate: { path: "userId", select: "name email" },
      });
      if (!course) return res.status(404).json({ success: false, error: "Không tìm thấy khóa học" });
      // Chỉ duyệt khóa mentor đã gửi duyệt: bản nháp chưa gửi, khóa đã gỡ, khóa đang hiển thị không đi qua đây.
      if (!["pending_review", "pending_update"].includes(course.status)) {
        return res.status(400).json({
          success: false,
          error: "Chỉ duyệt được khóa đang chờ duyệt hoặc bản cập nhật chờ duyệt.",
        });
      }
      // Kiểm duyệt viên duyệt đúng bản đã xem: mentor gửi bản cập nhật mới / sửa khóa đang chờ duyệt trong lúc
      // kiểm duyệt viên đang đọc thì trước đây bản mới được duyệt luôn. Giao diện gửi `reviewVersion` của bản đang xem.
      const expectedVersion = typeof req.body?.reviewVersion === "string" ? req.body.reviewVersion.trim() : "";
      if (expectedVersion && expectedVersion !== courseReviewVersion(course)) {
        return res.status(409).json({
          success: false,
          error: "Mentor vừa thay đổi nội dung khóa học. Vui lòng tải lại trang và xem bản mới trước khi duyệt.",
        });
      }

      const wasUpdate = course.status === "pending_update";
      if (wasUpdate && course.pendingUpdate) {
        const next = course.pendingUpdate;
        course.title = next.title ?? course.title;
        course.description = next.description ?? course.description;
        course.thumbnail = next.thumbnail ?? course.thumbnail;
        course.level = next.level ?? course.level;
        course.price = Number.isFinite(Number(next.price)) ? Number(next.price) : course.price;
        course.isFree = typeof next.isFree === "boolean" ? next.isFree : course.isFree;
        course.tags = Array.isArray(next.tags) ? next.tags : course.tags;
        course.topics = Array.isArray(next.topics) ? next.topics : course.topics;
        course.whatYoullLearn = Array.isArray(next.whatYoullLearn) ? next.whatYoullLearn : course.whatYoullLearn;
        course.modules = Array.isArray(next.modules) ? next.modules : course.modules;
      }
      course.pendingUpdate = null;
      course.status = "published";
      course.publishedAt = new Date();
      course.adminReview = { reason: "", reviewedAt: null, reviewedBy: null, lastAction: "" };
      await course.save();
      await closePrescreenItem(course._id, { decision: "approve", moderatorId: req.userId });

      const mentorUserId = course.mentorId?.userId?._id || course.mentorId?.userId;
      if (mentorUserId) {
        await Notification.create({
          userId: mentorUserId,
          type: "system",
          title: wasUpdate ? "Bản cập nhật khóa học đã được duyệt" : "Khóa học đã được duyệt",
          body: wasUpdate
            ? `Bản cập nhật khóa "${course.title}" đã được duyệt và hiển thị cho học viên.`
            : `Khóa "${course.title}" đã được duyệt và đang hiển thị trên marketplace.`,
          metadata: { courseId: course._id, actionUrl: "/mentor/courses" },
        }).catch((notifErr) => console.error("[Moderator] approveCourse notification:", notifErr));
      }
      res.json({ success: true, course: serializePendingCourseForAdmin(course) });
    } catch (error) {
      next(error);
    }
  },

  // Từ chối khóa học: trả lại nháp để mentor sửa
  rejectCourse: async (req, res, next) => {
    try {
      const { id } = req.params;
      const reason = String(req.body?.reason || "").trim();
      if (!reason) {
        return res.status(400).json({ success: false, error: "Vui lòng nhập lý do từ chối." });
      }

      const course = await Course.findById(id).populate({
        path: "mentorId",
        select: "userId",
        populate: { path: "userId", select: "name email" },
      });
      if (!course) return res.status(404).json({ success: false, error: "Không tìm thấy khóa học" });

      const wasUpdate = course.status === "pending_update";
      if (wasUpdate) {
        course.pendingUpdate = null;
        course.status = "published";
      } else if (course.status === "pending_review") {
        course.status = "draft";
      } else {
        return res.status(400).json({
          success: false,
          error: "Chỉ từ chối được khóa đang chờ duyệt hoặc bản cập nhật chờ duyệt.",
        });
      }

      course.adminReview = {
        reason,
        reviewedAt: new Date(),
        reviewedBy: req.userId || null,
        lastAction: "reject",
      };
      await course.save();
      await closePrescreenItem(course._id, { decision: "reject", moderatorId: req.userId, note: reason });

      const mentorUserId = course.mentorId?.userId?._id || course.mentorId?.userId;
      if (mentorUserId) {
        try {
          const title = wasUpdate ? "Bản cập nhật khóa học bị từ chối" : "Khóa học bị từ chối";
          const reasonShort = reason.length > 200 ? `${reason.slice(0, 197)}…` : reason;
          const body = wasUpdate
            ? `Kiểm duyệt viên không duyệt bản cập nhật "${course.title}". Lý do: ${reasonShort}`
            : `Kiểm duyệt viên từ chối khóa "${course.title}". Lý do: ${reasonShort}. Vui lòng chỉnh sửa và gửi duyệt lại.`;
          await Notification.create({
            userId: mentorUserId,
            type: "feedback",
            title,
            body,
            metadata: {
              courseId: course._id,
              actionUrl: "/mentor/courses",
            },
          });
        } catch (notifErr) {
          console.error("[Admin] rejectCourse notification:", notifErr);
        }
      }

      res.json({ success: true, course: serializePendingCourseForAdmin(course) });
    } catch (error) {
      next(error);
    }
  },

  /** Gỡ khóa khỏi marketplace (archived). */
  archiveCourse: async (req, res, next) => {
    try {
      const { id } = req.params;
      const reason =
        String(req.body?.reason || "").trim() ||
        "Khóa học đã được gỡ khỏi marketplace bởi quản trị viên.";

      const course = await Course.findById(id).populate({
        path: "mentorId",
        select: "userId",
        populate: { path: "userId", select: "name email" },
      });
      if (!course) return res.status(404).json({ success: false, error: "Không tìm thấy khóa học" });

      if (!["published", "pending_update"].includes(course.status)) {
        return res.status(400).json({
          success: false,
          error: "Chỉ gỡ được khóa đang hiển thị trên marketplace.",
        });
      }

      course.pendingUpdate = null;
      course.status = "archived";
      course.adminReview = {
        reason,
        reviewedAt: new Date(),
        reviewedBy: req.userId || null,
        lastAction: "archive",
      };
      await course.save();
      // Gỡ là gỡ ngay: khóa ra khỏi giỏ hàng, đơn đang chờ thanh toán bị hủy (tiền về sau → Admin đối soát),
      // mục sàng lọc AI của bản cập nhật đang chờ đóng theo. Mentor tự gỡ thì bị chặn khi còn giao dịch chờ.
      await removeArchivedCourseFromCarts(course._id);
      const voided = await voidPendingPurchasesForCourse(course);
      await closePrescreenItem(course._id, { decision: "archive", moderatorId: req.userId, note: reason });

      const mentorUserId = course.mentorId?.userId?._id || course.mentorId?.userId;
      if (mentorUserId) {
        try {
          const reasonShort = reason.length > 200 ? `${reason.slice(0, 197)}…` : reason;
          await Notification.create({
            userId: mentorUserId,
            type: "system",
            title: "Khóa học đã bị gỡ khỏi marketplace",
            body: `Khóa "${course.title}" không còn hiển thị cho học viên. Lý do: ${reasonShort}`,
            metadata: {
              courseId: course._id,
              actionUrl: "/mentor/courses",
            },
          });
        } catch (notifErr) {
          console.error("[Admin] archiveCourse notification:", notifErr);
        }
      }

      res.json({ success: true, course: serializePendingCourseForAdmin(course), voidedPurchases: voided });
    } catch (error) {
      next(error);
    }
  },

  getReports: async (req, res, next) => {
    try {
      const { listReportsForAdmin } = await import("../services/reportsService.js");
      const result = await listReportsForAdmin(req.query ?? {});
      if (!result.ok) return res.status(result.status || 500).json({ success: false, error: result.error });
      res.json({
        success: true,
        reports: result.reports,
        counts: result.counts,
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  },

  getReviews: async (req, res, next) => {
    try {
      const { listReviewsForAdmin } = await import("../services/reviewsService.js");
      const result = await listReviewsForAdmin(req.query ?? {});
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({
        success: true,
        reviews: result.reviews,
        counts: result.counts,
        summary: result.summary,
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  },

  setReviewVisibility: async (req, res, next) => {
    try {
      const { setReviewVisibilityForAdmin } = await import("../services/reviewsService.js");
      const isVisible = req.body?.isVisible !== false;
      const result = await setReviewVisibilityForAdmin(req.params.id, isVisible);
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, review: result.review });
    } catch (error) {
      next(error);
    }
  },

  updateReport: async (req, res, next) => {
    try {
      const { updateReportStatusForAdmin } = await import("../services/reportsService.js");
      const result = await updateReportStatusForAdmin(req.userId, req.params.id, req.body ?? {});
      if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
      res.json({ success: true, report: result.report });
    } catch (error) {
      next(error);
    }
  },

  // Thống kê nhanh cho Dashboard & Phân tích admin
  getStats: async (req, res, next) => {
    try {
      // Tài khoản demo/mock dùng để thuyết trình (seedFinanceDemoData.js — email
      // "*.uimock@demo.local", tự xóa sau demo) không phải khách hàng thật, không
      // tính vào thống kê nền tảng — không thì "Khách hàng"/"Gói Elite"... bị cộng
      // nhầm cả data demo vào số liệu thật.
      const REAL_CUSTOMER_FILTER = {
        role: "customer",
        email: { $not: /\.uimock@demo\.local$/i },
      };
      const [
        userCount,
        mentorCount,
        bookingCount,
        recentBookingsRaw,
        planAgg,
        enrollmentsPaid,
        publishedCourses,
        pendingCourses,
        reportsOpen,
        bookingStatusAgg,
      ] = await Promise.all([
        User.countDocuments(REAL_CUSTOMER_FILTER),
        Mentor.countDocuments(),
        Booking.countDocuments(),
        Booking.find()
          .sort({ createdAt: -1 })
          .limit(8)
          .populate({ path: "userId", select: "name email" })
          .populate({
            path: "mentorId",
            select: "title",
            populate: { path: "userId", select: "name" },
          })
          .select("date timeSlot status paymentStatus totalAmount createdAt userId mentorId")
          .lean(),
        User.aggregate([
          { $match: REAL_CUSTOMER_FILTER },
          { $group: { _id: { $ifNull: ["$plan", "free"] }, count: { $sum: 1 } } },
        ]),
        Enrollment.countDocuments({ paymentStatus: "paid" }),
        Course.countDocuments({ status: "published" }),
        Course.countDocuments({ status: { $in: ["pending_review", "pending_update"] } }),
        Report.countDocuments({ status: { $in: ["pending", "reviewing"] }, targetType: { $nin: MODERATOR_REPORT_TARGET_TYPES } }),
        Booking.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      ]);

      res.json({
        success: true,
        stats: {
          users: userCount,
          mentors: mentorCount,
          bookings: bookingCount,
          recentBookings: recentBookingsRaw.map(serializeRecentBookingForAdmin),
          plans: planCountsFromAgg(planAgg),
          enrollmentsPaid,
          courses: { published: publishedCourses, pendingReview: pendingCourses },
          reportsOpen,
          bookingsByStatus: statusCountsFromAgg(bookingStatusAgg),
        },
      });
    } catch (error) {
      next(error);
    }
  },

  getPayoutRequests: async (_req, res, next) => {
    try {
      const payouts = await PayoutRequest.find()
        .populate({
          path: "mentorId",
          select: "name userId",
          populate: { path: "userId", select: "name email" },
        })
        .populate({ path: "companyId", select: "name slug" })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();
      // CP-09a: `recipientType` để FE phân biệt rút tiền của mentor và của công ty (gói luyện).
      res.json({ success: true, payouts: payouts.map((p) => ({ ...p, recipientType: p.companyId ? "company" : "mentor" })) });
    } catch (error) {
      next(error);
    }
  },

  approvePayoutRequest: async (req, res, next) => {
    try {
      const { id } = req.params;
      const payout = await PayoutRequest.findById(id);
      if (!payout) return res.status(404).json({ success: false, error: "Không tìm thấy yêu cầu rút tiền." });
      if (payout.status !== "pending") {
        return res.status(400).json({ success: false, error: "Yêu cầu đã được xử lý trước đó." });
      }

      payout.status = "approved";
      payout.reviewedAt = new Date();
      payout.reviewedBy = req.userId || null;
      payout.note = String(req.body?.note || "").trim();
      await payout.save();

      const mentorApproved = await Mentor.findById(payout.mentorId).select("userId").lean();
      if (mentorApproved?.userId) {
        await deliverNotification(mentorApproved.userId, {
          mentorPrefKey: "payout_update",
          type: "payment_success",
          title: "Yêu cầu rút tiền đã được duyệt",
          body: `Admin đã duyệt rút ${Math.round(Number(payout.amount || 0)).toLocaleString("vi-VN")}₫ — chờ chuyển khoản.`,
          metadata: { actionUrl: "/mentor/finance" },
        });
      }

      res.json({ success: true, payout });
    } catch (error) {
      next(error);
    }
  },

  /** Sau khi admin chuyển khoản thủ công cho mentor — chỉ từ trạng thái `approved`. */
  markPayoutPaid: async (req, res, next) => {
    try {
      const { id } = req.params;
      const transferRef = String(req.body?.transferRef || "").trim().slice(0, 500);
      const noteExtra = String(req.body?.note || "").trim().slice(0, 2000);

      const existing = await PayoutRequest.findById(id).select("note").lean();
      if (!existing) return res.status(404).json({ success: false, error: "Không tìm thấy yêu cầu rút tiền." });
      const prevNote = String(existing.note || "").trim();
      const nextNote = noteExtra ? (prevNote ? `${prevNote}\n${noteExtra}` : noteExtra) : existing.note;

      // Chuyển trạng thái + điều kiện lọc "approved" trong CÙNG một update nguyên tử — nếu 2 request
      // đến gần như đồng thời (double-click, 2 tab admin), chỉ đúng 1 lệnh khớp filter và được phép
      // trừ pendingBalance; lệnh còn lại nhận về null và không đụng tới số dư mentor.
      const payout = await PayoutRequest.findOneAndUpdate(
        { _id: id, status: "approved" },
        { $set: { status: "paid", paidAt: new Date(), transferRef, note: nextNote } },
        { new: true },
      );
      if (!payout) {
        return res.status(400).json({
          success: false,
          error: "Chỉ xác nhận đã chuyển khoản khi yêu cầu đã được duyệt (chưa ghi nhận chi).",
        });
      }

      await Mentor.updateOne(
        { _id: payout.mentorId },
        { $inc: { "finance.pendingBalance": -Number(payout.amount || 0) } },
      );

      const mentorPaid = await Mentor.findById(payout.mentorId).select("userId").lean();
      if (mentorPaid?.userId) {
        await deliverNotification(mentorPaid.userId, {
          mentorPrefKey: "payout_update",
          type: "payment_success",
          title: "Đã chuyển tiền rút về tài khoản",
          body: `Số tiền ${Math.round(Number(payout.amount || 0)).toLocaleString("vi-VN")}₫ đã được ghi nhận chi.`,
          metadata: { actionUrl: "/mentor/finance" },
        });
      }

      res.json({ success: true, payout });
    } catch (error) {
      next(error);
    }
  },

  rejectPayoutRequest: async (req, res, next) => {
    try {
      const { id } = req.params;
      const reason = String(req.body?.reason || "").trim();

      // Cùng lý do atomic như markPayoutPaid — tránh 2 lệnh reject đồng thời cùng hoàn lại
      // availableBalance cho mentor (cộng khống số dư có thể rút).
      const payout = await PayoutRequest.findOneAndUpdate(
        { _id: id, status: "pending" },
        { $set: { status: "rejected", reviewedAt: new Date(), reviewedBy: req.userId || null, rejectReason: reason } },
        { new: true },
      );
      if (!payout) {
        const exists = await PayoutRequest.exists({ _id: id });
        return res.status(exists ? 400 : 404).json({
          success: false,
          error: exists ? "Yêu cầu đã được xử lý trước đó." : "Không tìm thấy yêu cầu rút tiền.",
        });
      }

      await Mentor.updateOne(
        { _id: payout.mentorId },
        {
          $inc: {
            "finance.availableBalance": Number(payout.amount || 0),
            "finance.pendingBalance": -Number(payout.amount || 0),
          },
        },
      );

      res.json({ success: true, payout });
    } catch (error) {
      next(error);
    }
  },

  getUserJourney: async (req, res, next) => {
    try {
      const { id } = req.params;
      const days = req.query.days;
      const limit = req.query.limit;
      const result = await getUserJourney(id, { days, limit });
      if (!result.ok) {
        return res.status(result.status).json({ success: false, error: result.error });
      }
      res.json({ success: true, journey: result.journey });
    } catch (error) {
      next(error);
    }
  },

  getPlatformBehavior: async (req, res, next) => {
    try {
      const result = await getPlatformBehavior({ days: req.query.days });
      if (!result.ok) {
        return res.status(result.status).json({ success: false, error: result.error });
      }
      res.json({ success: true, behavior: result.behavior });
    } catch (error) {
      next(error);
    }
  },
};

function summarizeModules(modules = []) {
  let lessonCount = 0;
  let videoCount = 0;
  let previewCount = 0;
  let durationMinutes = 0;
  const chapters = (Array.isArray(modules) ? modules : []).map((mod, idx) => {
    const lessons = (mod.lessons || []).map((lesson) => {
      lessonCount += 1;
      const videoUrl = String(lesson.videoUrl || lesson.contentUrl || "").trim();
      const hasVideo = Boolean(videoUrl);
      if (hasVideo) videoCount += 1;
      if (lesson.isFree) previewCount += 1;
      durationMinutes += Number(lesson.durationMinutes) || 0;
      return {
        title: lesson.title || "Bài học",
        durationMinutes: Number(lesson.durationMinutes) || 0,
        hasVideo,
        isPreview: Boolean(lesson.isFree),
        videoUrl: videoUrl ? resolveStoredUploadUrl(videoUrl) : "",
      };
    });
    return {
      title: mod.title || `Chương ${idx + 1}`,
      lessonCount: lessons.length,
      lessons,
    };
  });
  return {
    chapterCount: chapters.length,
    lessonCount,
    videoCount,
    previewCount,
    durationMinutes,
    chapters,
  };
}

function pickReviewFields(src = {}) {
  return {
    title: src.title || "",
    description: src.description || "",
    thumbnail: src.thumbnail ? resolveStoredUploadUrl(src.thumbnail) : "",
    level: src.level || "",
    price: Number(src.price) || 0,
    isFree: Boolean(src.isFree),
    topics: Array.isArray(src.topics) ? src.topics : [],
    tags: Array.isArray(src.tags) ? src.tags : [],
    whatYoullLearn: Array.isArray(src.whatYoullLearn) ? src.whatYoullLearn.filter(Boolean) : [],
  };
}

function detectPendingChanges(current, pending) {
  const changes = [];
  const pairs = [
    ["Tiêu đề", "title"],
    ["Mô tả", "description"],
    ["Cấp độ", "level"],
    ["Giá (VND)", "price", (v) => Number(v || 0).toLocaleString("vi-VN")],
  ];
  for (const [label, key, fmt] of pairs) {
    const a = current[key];
    const b = pending[key];
    const left = fmt ? fmt(a) : a;
    const right = fmt ? fmt(b) : b;
    if (b != null && String(left) !== String(right)) {
      changes.push({ label, from: left || "—", to: right || "—" });
    }
  }
  const curMod = current.modules?.length ?? 0;
  const nextMod = pending.modules?.length;
  if (Number.isFinite(nextMod) && nextMod !== curMod) {
    changes.push({ label: "Số chương", from: String(curMod), to: String(nextMod) });
  }
  const curLessons = summarizeModules(current.modules).lessonCount;
  const nextLessons = summarizeModules(pending.modules).lessonCount;
  if (pending.modules && nextLessons !== curLessons) {
    changes.push({ label: "Số bài học", from: String(curLessons), to: String(nextLessons) });
  }
  if (pending.thumbnail && pending.thumbnail !== current.thumbnail) {
    changes.push({ label: "Ảnh bìa", from: "Đã có", to: "Đã đổi" });
  }
  return changes;
}

/** Khóa học chờ admin — nội dung review + thống kê chương/bài. */
/** Mã băm nội dung kiểm duyệt viên đang duyệt (bản cập nhật chờ duyệt, hoặc chính khóa) — cùng cách băm của AI-08. */
function courseReviewVersion(course) {
  const plain = typeof course?.toObject === "function" ? course.toObject() : course;
  return prescreenContentHash(prescreenTarget(plain).content);
}

export function serializePendingCourseForAdmin(course) {
  const doc = serializeCourseForApi(course);
  const isUpdate = doc.status === "pending_update";
  const pending = doc.pendingUpdate && typeof doc.pendingUpdate === "object" ? doc.pendingUpdate : null;
  const reviewSource = isUpdate && pending ? { ...doc, ...pending } : doc;
  const content = summarizeModules(reviewSource.modules);
  const review = pickReviewFields(reviewSource);
  const mentor = doc.mentorId && typeof doc.mentorId === "object" ? doc.mentorId : null;
  const mentorUser = mentor?.userId && typeof mentor.userId === "object" ? mentor.userId : null;

  return {
    _id: doc._id,
    status: doc.status,
    reviewVersion: courseReviewVersion(course),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    publishedAt: doc.publishedAt,
    mentor: mentor
      ? {
          name: mentorUser?.name || "Cố vấn",
          email: mentorUser?.email || "",
          avatar: mentorUser?.avatar ? resolveStoredUploadUrl(mentorUser.avatar) : "",
          title: mentor.title || "",
          company: mentor.company || "",
        }
      : { name: "Cố vấn", email: "", avatar: "", title: "", company: "" },
    review: {
      ...review,
      ...content,
      priceLabel: review.isFree || review.price <= 0 ? "Miễn phí" : `${review.price.toLocaleString("vi-VN")} ₫`,
    },
    pendingChanges:
      isUpdate && pending
        ? detectPendingChanges(
            { ...pickReviewFields(doc), modules: doc.modules },
            { ...pickReviewFields(pending), modules: pending.modules },
          )
        : [],
    publishedSnapshot: isUpdate ? pickReviewFields(doc) : null,
    stats: {
      enrollmentCount: Number(doc.stats?.enrollmentCount || 0),
      rating: Number(doc.stats?.rating || 0),
      reviewCount: Number(doc.stats?.reviewCount || 0),
    },
    adminReview: doc.adminReview?.reason
      ? {
          reason: doc.adminReview.reason,
          reviewedAt: doc.adminReview.reviewedAt,
          lastAction: doc.adminReview.lastAction || "",
        }
      : null,
    aiPrescreen: publicPrescreen(doc.aiPrescreen),
  };
}

/** AI-08: kết quả sàng lọc cho Platform Moderator (bỏ `contentHash` nội bộ). */
export function publicPrescreen(p) {
  if (!p) return null;
  return {
    status: p.status,
    score: p.score ?? null,
    summary: p.summary || "",
    flags: p.flags ?? [],
    target: p.target || "course",
    model: p.model || "",
    promptVersion: p.promptVersion || "",
    error: p.error || "",
    at: p.at ?? null,
  };
}
