import mongoose from "mongoose";
import {
  Report, AI_REPORT_TARGET_TYPES, MODERATOR_REPORT_TARGET_TYPES, JOB_POST_REPORT_TARGET_TYPE, CV_ANALYSIS_REPORT_TARGET_TYPE,
} from "../models/Report.js";
import { createCvAnalysisReport } from "./cvAnalysisReportService.js";
import { createJobPostReport } from "./jobPostModerationService.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { QuestionBank } from "../models/QuestionBank.js";
import { validateAiReport, formatJoiError } from "../dto/aiReport.dto.js";
import { createItemForReport } from "./moderationQueueService.js";
import { Mentor } from "../models/Mentor.js";
import { Booking } from "../models/Booking.js";
import { Review } from "../models/Review.js";
import { Course } from "../models/Course.js";
import { Notification } from "../models/Notification.js";
import { Enrollment } from "../models/Enrollment.js";
import { LearningPath } from "../models/LearningPath.js";
import { LearningPathSession } from "../models/LearningPathSession.js";
import { notifyActiveAdmins } from "./notificationDeliveryService.js";
import { visibleEvaluation } from "../utils/sessionEvaluation.js";

const MONGO_ERR = "MongoDB chưa kết nối. Kiểm tra MONGO_URI trong .env.";
function isMongoReady() {
  return mongoose.connection.readyState === 1;
}

export async function createReport(userId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId ?? "").trim();
  if (!mongoose.isValidObjectId(uid)) return { ok: false, status: 401, error: "Phiên đăng nhập không hợp lệ." };

  const targetType = String(body?.targetType ?? "mentor").trim();
  if (AI_REPORT_TARGET_TYPES.includes(targetType)) return createAiReport(uid, body);
  // Đề xuất bd: báo sai kết quả phân tích CV → hàng đợi moderator.
  if (targetType === CV_ANALYSIS_REPORT_TARGET_TYPE) return createCvAnalysisReport(uid, body);
  // JB-04: báo cáo tin tuyển dụng → ModerationItem `job_post_report` cho Platform Moderator.
  if (targetType === JOB_POST_REPORT_TARGET_TYPE) {
    try {
      return { ok: true, ...(await createJobPostReport(uid, body)) };
    } catch (error) {
      if (error?.status) return { ok: false, status: error.status, error: error.message };
      throw error;
    }
  }
  if (!["mentor", "booking", "review", "course"].includes(targetType)) {
    return { ok: false, status: 400, error: "targetType không hợp lệ." };
  }

  let targetIdRaw = String(body?.targetId ?? body?.mentorId ?? "").trim();
  if (!targetIdRaw) return { ok: false, status: 400, error: "Thiếu targetId." };

  // Resolve mentor publicId → _id
  if (targetType === "mentor" && !mongoose.isValidObjectId(targetIdRaw)) {
    const m = await Mentor.findOne({ publicId: targetIdRaw }).select("_id").lean();
    if (!m) return { ok: false, status: 404, error: "Không tìm thấy mentor." };
    targetIdRaw = String(m._id);
  }
  if (!mongoose.isValidObjectId(targetIdRaw)) return { ok: false, status: 400, error: "targetId không hợp lệ." };

  let reportedMentor = null;
  if (targetType === "mentor") {
    const eligibility = await mentorReportEligibility(uid, targetIdRaw);
    if (!eligibility.ok) return eligibility;
    if (!eligibility.canReport) {
      return { ok: false, status: eligibility.reason === "open_report" ? 409 : 403, error: MENTOR_REPORT_BLOCK_MESSAGES[eligibility.reason] };
    }
    reportedMentor = eligibility.mentor;
  } else if (targetType === "booking") {
    const b = await Booking.findById(targetIdRaw).select("userId mentorId").lean();
    if (!b) return { ok: false, status: 404, error: "Không tìm thấy booking." };
    const isCustomer = String(b.userId) === uid;
    let isTheirMentor = false;
    if (!isCustomer) {
      const mentorDoc = await Mentor.findOne({ userId: uid }).select("_id").lean();
      isTheirMentor = Boolean(mentorDoc && String(b.mentorId) === String(mentorDoc._id));
    }
    if (!isCustomer && !isTheirMentor) {
      return { ok: false, status: 403, error: "Chỉ báo cáo booking mà bạn tham gia (với tư cách khách hoặc mentor)." };
    }
  } else if (targetType === "review") {
    const rev = await Review.findById(targetIdRaw).select("userId").lean();
    if (!rev) return { ok: false, status: 404, error: "Không tìm thấy review." };
    if (String(rev.userId) === uid) {
      return { ok: false, status: 400, error: "Không báo cáo review do chính bạn viết." };
    }
  } else if (targetType === "course") {
    const c = await Course.findById(targetIdRaw).select("_id").lean();
    if (!c) return { ok: false, status: 404, error: "Không tìm thấy khóa học." };
  }

  const reason = String(body?.reason ?? body?.category ?? "").trim();
  const allow = new Set(["late", "unprofessional", "inappropriate", "no_show", "fraud", "other"]);
  if (!allow.has(reason)) {
    return { ok: false, status: 400, error: "reason không hợp lệ." };
  }

  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 120) : "";
  const descRaw = typeof body?.description === "string" ? body.description.trim() : "";
  if (!descRaw || descRaw.length < 10) {
    return { ok: false, status: 400, error: "description quá ngắn." };
  }
  const description = title ? `Tiêu đề: ${title}\n\n${descRaw}` : descRaw;
  const evidenceUrls = Array.isArray(body?.evidenceUrls)
    ? body.evidenceUrls.map((u) => String(u).trim()).filter(Boolean).slice(0, 10)
    : [];

  // Mỗi người 1 báo cáo đang mở cho mỗi mentor: chặn ở `mentorReportEligibility`, không dùng unique index vì
  // khiếu nại buổi bổ sung lộ trình (`learningPathSupplementaryService`) cũng ghi Report `mentor`, mỗi buổi một bản.
  const doc = await Report.create({
    reportedBy: uid,
    targetType,
    targetId: targetIdRaw,
    reason,
    description: description.slice(0, 8000),
    evidenceUrls,
  });

  if (reportedMentor) await notifyAdminsOfMentorReport(reportedMentor, reason);
  return { ok: true, reportId: String(doc._id) };
}

/** Booking cho thấy hai bên đã thật sự hẹn nhau: đã trả tiền (kể cả đã hoàn) hoặc mentor đã nhận / buổi đã diễn ra. */
const MENTOR_RELATION_PAYMENT_STATUSES = ["paid", "refund_pending", "refunded", "partial_refund"];
const MENTOR_RELATION_BOOKING_STATUSES = ["confirmed", "in_progress", "completed", "no_show"];
const OPEN_REPORT_STATUSES = ["pending", "reviewing"];

const MENTOR_REPORT_BLOCK_MESSAGES = {
  self: "Không báo cáo chính mình.",
  no_relationship: "Chỉ người đã có buổi hẹn, lộ trình hoặc khóa học với mentor này mới gửi được báo cáo.",
  open_report: "Bạn đã có một báo cáo về mentor này đang chờ xử lý.",
};

/**
 * Ai được báo cáo mentor: người từng có buổi hẹn thật, lộ trình đã gửi tới mình, hoặc đã ghi danh khóa của mentor;
 * mỗi người chỉ 1 báo cáo đang mở cho mỗi mentor. `mentorIdRaw` nhận `_id` hoặc `publicId`.
 * @returns {Promise<{ ok: true, canReport: boolean, reason: null|"self"|"no_relationship"|"open_report", mentor } | { ok: false, status: number, error: string }>}
 */
export async function mentorReportEligibility(userId, mentorIdRaw) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId ?? "").trim();
  if (!mongoose.isValidObjectId(uid)) return { ok: false, status: 401, error: "Phiên đăng nhập không hợp lệ." };
  const raw = String(mentorIdRaw ?? "").trim();
  if (!raw) return { ok: false, status: 400, error: "Thiếu mentor." };
  const mentor = await Mentor.findOne(mongoose.isValidObjectId(raw) ? { _id: raw } : { publicId: raw })
    .select("_id userId name").lean();
  if (!mentor) return { ok: false, status: 404, error: "Không tìm thấy mentor." };
  const result = (reason) => ({ ok: true, canReport: reason === null, reason, mentor });

  if (String(mentor.userId) === uid) return result("self");
  const mentorId = mentor._id;

  const [booking, path, courseIds] = await Promise.all([
    Booking.exists({
      userId: uid,
      mentorId,
      $or: [
        { paymentStatus: { $in: MENTOR_RELATION_PAYMENT_STATUSES } },
        { status: { $in: MENTOR_RELATION_BOOKING_STATUSES } },
      ],
    }),
    LearningPath.exists({ candidateId: uid, mentorId, status: { $ne: "draft" } }),
    Course.find({ mentorId }).distinct("_id"),
  ]);
  let related = Boolean(booking || path);
  if (!related && courseIds.length) {
    // Ghi danh cũ không có `paymentStatus` được coi như đã trả (xem model Enrollment).
    related = Boolean(await Enrollment.exists({ userId: uid, courseId: { $in: courseIds }, paymentStatus: { $ne: "pending" } }));
  }
  if (!related) return result("no_relationship");

  // Khiếu nại buổi bổ sung lộ trình cũng là Report `mentor` nhưng xử lý riêng (Admin miễn phí / giữ đề xuất): không
  // tính là "báo cáo đang mở", để mentee vẫn báo được chuyện khác về mentor.
  const pathIds = path ? await LearningPath.find({ candidateId: uid, mentorId }).distinct("_id") : [];
  const disputeReportIds = pathIds.length
    ? await LearningPathSession.find({ pathId: { $in: pathIds }, disputeReportId: { $ne: null } }).distinct("disputeReportId")
    : [];
  const open = await Report.exists({
    reportedBy: uid,
    targetType: "mentor",
    targetId: mentorId,
    status: { $in: OPEN_REPORT_STATUSES },
    ...(disputeReportIds.length ? { _id: { $nin: disputeReportIds } } : {}),
  });
  return result(open ? "open_report" : null);
}

const MENTOR_REPORT_REASON_LABELS = {
  late: "Đến muộn",
  unprofessional: "Thiếu chuyên nghiệp",
  inappropriate: "Hành vi không phù hợp",
  no_show: "Vắng mặt",
  fraud: "Gian lận",
  other: "Khác",
};

async function notifyAdminsOfMentorReport(mentor, reason) {
  const label = MENTOR_REPORT_REASON_LABELS[reason] ?? "Khác";
  const who = mentor.name ? `mentor ${mentor.name}` : "một mentor";
  await notifyActiveAdmins({
    type: "system",
    adminPrefKey: "mentor_report_submitted",
    title: "Báo cáo mentor mới",
    body: `Có báo cáo mới về ${who} (${label}). Vui lòng xem xét ở trang Hỗ trợ.`,
    metadata: { mentorId: mentor._id, actionUrl: "/admin/support" },
  });
}

/**
 * Báo sai câu hỏi / kết quả chấm AI từ trang Feedback (spec S1 §2.3).
 * Không hiện ở trang support admin — sinh ModerationItem cho moderator.
 */
async function createAiReport(uid, body) {
  const { error, value } = validateAiReport(body);
  if (error) return { ok: false, status: 400, error: formatJoiError(error) };
  const { targetType, targetId, questionIndex, reasonCode, note } = value;

  const session = await InterviewSession.findById(targetId).lean();
  if (!session) return { ok: false, status: 404, error: "Không tìm thấy phiên phỏng vấn." };
  if (String(session.userId) !== uid) {
    return { ok: false, status: 403, error: "Chỉ báo cáo phiên phỏng vấn của chính bạn." };
  }
  if (questionIndex >= (session.questions?.length ?? 0)) {
    return { ok: false, status: 400, error: "questionIndex không hợp lệ." };
  }
  if (targetType === "interview_evaluation") {
    // IV-11: buổi mới chỉ báo được kết quả đã chốt (ứng viên không thấy bản nháp AI).
    const evaluated = (visibleEvaluation(session)?.perQuestion ?? []).some((q) => q.questionIndex === questionIndex);
    if (!evaluated) return { ok: false, status: 400, error: "Câu này chưa có kết quả chấm điểm." };
  }

  let report;
  try {
    report = await Report.create({
      reportedBy: uid,
      targetType,
      targetId,
      questionIndex,
      reasonCode,
      description: note,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return { ok: false, status: 409, error: "Bạn đã báo cáo câu này rồi." };
    }
    throw err;
  }

  let item;
  try {
    item = await createItemForReport({ report, session });
  } catch (err) {
    // Không để report "mồ côi" (không có item → moderator không bao giờ thấy) — xoá để user gửi lại.
    await Report.deleteOne({ _id: report._id }).catch(() => {});
    throw err;
  }

  const questionBankId = session.questions[questionIndex]?.questionBankId;
  if (targetType === "interview_question" && questionBankId) {
    await QuestionBank.updateOne({ _id: questionBankId }, { $inc: { flagCount: 1 } });
  }

  return { ok: true, reportId: String(report._id), moderationItemId: String(item._id) };
}

async function notifyReporterOnReportClosed(report, status, resolution) {
  try {
    const reporterId = report.reportedBy?._id ?? report.reportedBy;
    if (!reporterId) return;
    const isResolved = status === "resolved";
    await Notification.create({
      userId: reporterId,
      type: "system",
      title: isResolved ? "Báo cáo đã được xử lý" : "Cập nhật báo cáo",
      body: isResolved
        ? resolution || "Đội ngũ ProInterview đã xem xét và xử lý báo cáo của bạn."
        : resolution || "Báo cáo của bạn đã được đóng sau khi xem xét.",
      metadata: report.targetType === "booking" && report.targetId
        ? { bookingId: report.targetId, actionUrl: `/session/${report.targetId}` }
        : { actionUrl: "/settings" },
    });
  } catch {
    /* không chặn luồng admin */
  }
}

export async function listReportsForAdmin(query = {}) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };

  const page = Math.max(Number(query?.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query?.limit) || 50, 1), 100);
  const skip = (page - 1) * limit;
  // Report AI (interview_*) thuộc hàng đợi moderator, không hiện ở trang support admin.
  // Report AI và báo cáo tin tuyển dụng (JB-04) do moderator xử lý, không hiện ở trang support admin.
  const filter = { targetType: { $nin: MODERATOR_REPORT_TARGET_TYPES } };
  // Thẻ số liệu đếm theo loại đối tượng, không theo bộ lọc trạng thái (trước đây lọc "Đã đóng" thì "Đang mở" thành 0).
  const countFilter = { targetType: filter.targetType };

  const status = String(query?.status ?? "").trim();
  const openOnly = ["true", "1", "yes"].includes(String(query?.open ?? "").trim().toLowerCase());
  const closedOnly = ["true", "1", "yes"].includes(String(query?.closed ?? "").trim().toLowerCase());
  if (openOnly) {
    filter.status = { $in: ["pending", "reviewing"] };
  } else if (closedOnly) {
    filter.status = { $in: ["resolved", "dismissed"] };
  } else if (status && ["pending", "reviewing", "resolved", "dismissed"].includes(status)) {
    filter.status = status;
  }
  const targetType = String(query?.targetType ?? "").trim();
  if (targetType && ["mentor", "booking", "review", "course"].includes(targetType)) {
    filter.targetType = targetType;
    countFilter.targetType = targetType;
  }

  const [rows, total, openCount, pendingCount] = await Promise.all([
    Report.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("reportedBy", "name email role")
      .lean(),
    Report.countDocuments(filter),
    Report.countDocuments({ ...countFilter, status: { $in: ["pending", "reviewing"] } }),
    Report.countDocuments({ ...countFilter, status: "pending" }),
  ]);

  const mentorIds = [
    ...new Set(rows.filter((r) => r.targetType === "mentor").map((r) => String(r.targetId))),
  ];
  const courseIds = [
    ...new Set(rows.filter((r) => r.targetType === "course").map((r) => String(r.targetId))),
  ];
  const bookingIds = [
    ...new Set(rows.filter((r) => r.targetType === "booking").map((r) => String(r.targetId))),
  ];

  const [mentors, courses, bookings] = await Promise.all([
    mentorIds.length
      ? Mentor.find({ _id: { $in: mentorIds } })
          .populate({ path: "userId", select: "name" })
          .select("userId title")
          .lean()
      : [],
    courseIds.length ? Course.find({ _id: { $in: courseIds } }).select("title").lean() : [],
    bookingIds.length
      ? Booking.find({ _id: { $in: bookingIds } })
          .select("date timeSlot status paymentStatus totalAmount price mentorId mentorCheckInAt mentorCheckInImageUrl sessionType paymentMethod")
          .populate({ path: "mentorId", select: "name" })
          .lean()
      : [],
  ]);

  const mentorMap = new Map(
    mentors.map((m) => [String(m._id), m.userId?.name || m.title || "Cố vấn"]),
  );
  const courseMap = new Map(courses.map((c) => [String(c._id), c.title || "Khóa học"]));
  // Booking không có `scheduledAt` (trước đây nhãn luôn rơi về "Booking xxxxxx"): giờ buổi nằm ở `date` + `timeSlot`.
  const bookingById = new Map(bookings.map((b) => [String(b._id), b]));
  const bookingMap = new Map(
    bookings.map((b) => [
      String(b._id),
      [`Buổi ${b.date || "—"} ${b.timeSlot || ""}`.trim(), b.mentorId?.name ? `với ${b.mentorId.name}` : ""].filter(Boolean).join(" "),
    ]),
  );

  const reports = rows.map((r) => ({
    ...r,
    ...(isNoShowDispute(r) ? { dispute: disputeView(bookingById.get(String(r.targetId))) } : {}),
    targetLabel:
      r.targetType === "mentor"
        ? mentorMap.get(String(r.targetId)) || "—"
        : r.targetType === "course"
          ? courseMap.get(String(r.targetId)) || "—"
          : r.targetType === "booking"
            ? bookingMap.get(String(r.targetId)) || "—"
            : `Review ${String(r.targetId).slice(-6)}`,
  }));

  const totalPages = total > 0 ? Math.ceil(total / limit) : 1;

  return {
    ok: true,
    reports,
    counts: { total, open: openCount, pending: pendingCount },
    pagination: { page, limit, total, totalPages, hasMore: skip + rows.length < total },
  };
}

/** Báo vắng do học viên mở khi mentor đã check-in (`openNoShowDispute`): thu nhập mentor bị giữ tới khi Admin kết luận. */
function isNoShowDispute(report) {
  return report?.targetType === "booking" && report?.reason === "no_show";
}

function disputeView(booking) {
  if (!booking) return null;
  return {
    bookingId: booking._id,
    date: booking.date,
    timeSlot: booking.timeSlot,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    amount: Math.round(Number(booking.totalAmount ?? booking.price ?? 0)),
    learningPath: ["learning_path"].includes(booking.paymentMethod) || booking.sessionType === "assessment",
    mentorName: booking.mentorId?.name || "",
    checkInAt: booking.mentorCheckInAt ?? null,
    checkInImageUrl: booking.mentorCheckInImageUrl || "",
  };
}

/** Chuyển trạng thái báo cáo được phép; đã đóng thì không mở lại, không gửi thông báo lần hai. */
const REPORT_TRANSITIONS = { pending: ["reviewing", "resolved", "dismissed"], reviewing: ["resolved", "dismissed"] };
const RESOLUTION_MIN = 5;

/**
 * Admin xử lý báo cáo. Đóng báo cáo (resolved / dismissed) bắt buộc ghi chú vì người báo nhận đúng nội dung này.
 * Báo vắng mặt của buổi hẹn (A-03) không chỉ đóng báo cáo mà phải kết luận buổi, nếu không buổi treo và thu nhập
 * mentor bị giữ mãi:
 * - `resolved` = cố vấn vắng thật → `processBookingNoShow` (hoàn 100% học viên, ghi vi phạm cố vấn);
 * - `dismissed` = cố vấn có mặt → đóng báo cáo rồi chốt hoàn thành nếu buổi đã qua giờ tự hoàn thành.
 */
export async function updateReportStatusForAdmin(adminUserId, reportId, body = {}) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  if (!mongoose.isValidObjectId(reportId)) {
    return { ok: false, status: 400, error: "reportId không hợp lệ." };
  }

  const status = String(body?.status || "").trim();
  if (!["reviewing", "resolved", "dismissed"].includes(status)) {
    return { ok: false, status: 400, error: "status phải là reviewing, resolved hoặc dismissed." };
  }
  const closing = status === "resolved" || status === "dismissed";
  const resolution = String(body?.resolution || "").trim().slice(0, 2000);

  const doc = await Report.findById(reportId).lean();
  if (!doc || MODERATOR_REPORT_TARGET_TYPES.includes(doc.targetType)) {
    return { ok: false, status: 404, error: "Không tìm thấy báo cáo." };
  }
  if (!(REPORT_TRANSITIONS[doc.status] || []).includes(status)) {
    return { ok: false, status: 409, error: "Báo cáo đã được xử lý hoặc không ở trạng thái cho phép thao tác này." };
  }
  if (closing && resolution.length < RESOLUTION_MIN) {
    return { ok: false, status: 400, error: `Cần ghi chú kết quả (tối thiểu ${RESOLUTION_MIN} ký tự): người báo cáo nhận nội dung này.` };
  }

  const dispute = closing && isNoShowDispute(doc);
  if (dispute && status === "resolved") {
    const { processBookingNoShow } = await import("./bookingsService.js");
    const outcome = await processBookingNoShow(String(doc.targetId), { note: `Admin kết luận cố vấn vắng mặt. ${resolution}` }, {
      markedBy: "admin",
      actorUserId: adminUserId,
    });
    if (!outcome.ok) return { ok: false, status: outcome.status || 409, error: outcome.error };
  }

  const set = closing
    ? { status, resolution, resolvedBy: adminUserId, resolvedAt: new Date() }
    : { status, ...(resolution ? { resolution } : {}) };
  const updated = await Report.findOneAndUpdate({ _id: doc._id, status: doc.status }, { $set: set }, { returnDocument: "after" });
  if (!updated) return { ok: false, status: 409, error: "Báo cáo vừa được người khác xử lý. Vui lòng tải lại trang." };

  if (dispute && status === "dismissed") {
    const { settleBookingAfterNoShowDisputeDismissed } = await import("./bookingsService.js");
    await settleBookingAfterNoShowDisputeDismissed(String(doc.targetId)).catch((err) => {
      console.error("[updateReportStatusForAdmin] settle booking:", err?.message || err);
    });
  }

  const report = await Report.findById(doc._id).populate("reportedBy", "name email role").lean();
  if (closing) await notifyReporterOnReportClosed(report, status, resolution);
  return { ok: true, report };
}

