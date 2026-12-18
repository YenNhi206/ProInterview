import mongoose from "mongoose";
import { readOwnedDocument } from "./mentorshipDocumentsService.js";
import Joi from "joi";
import { MentorshipRequest, REQUEST_MENTOR_CHOSEN_STATUSES, REQUEST_KINDS, OFFER_WITHDRAW_REASONS, requestKindOf } from "../models/MentorshipRequest.js";
import { Mentor } from "../models/Mentor.js";
import { User } from "../models/User.js";
import { Booking } from "../models/Booking.js";
import { httpError } from "../utils/apiErrors.js";
import { assessmentBookingMoney } from "../utils/learningPathBookingMoney.js";
import { checkAssessmentLimit, ASSESSMENT_WINDOW_DAYS, ASSESSMENT_MAX_PER_WINDOW } from "../utils/assessmentLimits.js";
import { isBookingSlotInFuture, parseBookingStartMs } from "../utils/bookingSchedule.js";
import { getScheduleSlotsForDate, hasExplicitSchedule } from "../utils/availability.js";
import { getMentorBookedSlots } from "./bookingsService.js";
import { MENTEE_BUSY_MESSAGE, findCandidateBookingConflict } from "./bookingConflictService.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { LearningPath } from "../models/LearningPath.js";
import { Payment } from "../models/Payment.js";
import { isTransferPaymentExpired, resolvePaymentExpiresAt } from "../utils/transferPaymentExpiry.js";
import { findPublicJob, jobPostSummary } from "./publicJobsService.js";

const text = max => Joi.string().trim().max(max).required();
const requestInput = Joi.object({ title: Joi.string().trim().min(5).max(160).allow(""), position: text(160), description: text(4000).min(20), sessionType: Joi.string().valid("mock_interview", "cv_review", "career_consulting").required(), requestKind: Joi.string().valid(...REQUEST_KINDS).default("learning_path"), availability: Joi.string().trim().max(500).allow("").default(""), budget: Joi.number().integer().min(0).max(100000000).empty("").allow(null).default(null), cvSource: Joi.string().max(80).allow(""), jdSource: Joi.string().max(80).allow(""), jobPostId: Joi.string().hex().length(24).empty("").allow(null).default(null) });
/** LP-05: mentor được chọn tạo buổi đánh giá 0đ. Ngày theo định dạng booking hiện có (DD/MM/YYYY). */
const assessmentInput = Joi.object({
  date: Joi.string().trim().pattern(/^\d{2}\/\d{2}\/\d{4}$/).required(),
  timeSlot: Joi.string().trim().pattern(/^([01]\d|2[0-3]):[0-5]\d$/).required(),
  durationMinutes: Joi.number().integer().min(30).max(120).default(60),
  note: Joi.string().trim().max(1000).allow("").default(""),
});
/** Booking buổi 0đ còn hiệu lực: chưa cho tạo buổi mới trên cùng yêu cầu. */
const ACTIVE_ASSESSMENT_STATUSES = ["pending", "confirmed", "in_progress", "rescheduled"];
const offerInput = Joi.object({
  message: text(3000).min(20),
  availability: Joi.string().trim().max(500).allow("").default(""),
  prepNote: Joi.string().trim().max(2000).allow("").default(""),
  proposedSlots: Joi.array().items(Joi.object({ date: Joi.string().pattern(/^\d{2}\/\d{2}\/\d{4}$/).required(), timeSlot: Joi.string().pattern(/^\d{2}:\d{2}$/).required() })).max(3).default([]),
});
/** Số ngày tới mà mentor được đề xuất giờ cho nhu cầu một buổi. */
export const OFFER_SLOT_WINDOW_DAYS = 14;
/** Rút đề nghị: bắt buộc chọn lý do; "Lý do khác" phải ghi ngắn (kiểm trong `withdrawOffer`). */
const withdrawInput = Joi.object({
  reason: Joi.string().valid(...OFFER_WITHDRAW_REASONS).required(),
  note: Joi.string().trim().max(300).allow("").default(""),
});
function validate(schema, value) {
  const result = schema.validate(value, { abortEarly: true });
  if (result.error) throw httpError(400, "Thông tin chưa hợp lệ. Kiểm tra độ dài nội dung, loại buổi và ngân sách.");
  return result.value;
}
function id(value) { if (!mongoose.isValidObjectId(value)) throw httpError(400, "Mã yêu cầu không hợp lệ."); return value; }
export async function requestActor(userId) {
  const user = await User.findById(userId).select("role isActive").lean();
  if (!user || user.isActive === false) throw httpError(403, "Tài khoản không khả dụng.");
  if (user.role === "customer") return { userId: String(userId), mentor: null };
  if (user.role === "mentor") {
    const mentor = await Mentor.findOne({ userId, isActive: true, isVerified: true }).lean();
    if (mentor) return { userId: String(userId), mentor };
  }
  throw httpError(403, "Tính năng dành cho mentee và Mentor đã được duyệt.");
}
function requireMentee(actor) { if (actor.mentor) throw httpError(403, "Chỉ mentee được đăng hoặc chọn đề nghị."); }
function requireMentor(actor) { if (!actor.mentor) throw httpError(403, "Chỉ Mentor đã được duyệt được gửi đề nghị."); }
/** Mentor đang chờ khóa (admin chọn "Ngừng nhận học viên mới") không nhận yêu cầu / buổi đánh giá mới. */
export function requireTakingNewStudents(actor) {
  if (actor?.mentor?.lockPending?.requestedAt) {
    throw httpError(409, "Tài khoản của bạn đang chờ khóa nên không nhận học viên mới. Bạn vẫn dạy nốt các buổi và lộ trình đã nhận.");
  }
}
export async function loadRequest(requestId) {
  const request = await MentorshipRequest.findById(id(requestId)).lean();
  if (!request) throw httpError(404, "Không tìm thấy yêu cầu.");
  return request;
}
/** Giá một buổi của mentor cho loại hỗ trợ này: giá theo loại buổi trước, rồi tới giá theo giờ (khớp utils/mentorPricing.js). */
function mentorSessionPrice(mentor, sessionType) {
  const session = mentor?.sessionTypes?.find(s => s.type === sessionType);
  return session?.price > 0 ? session.price : Number(mentor?.pricePerHour) || 0;
}
/**
 * Nhu cầu một buổi: mentee đặt giá cho buổi (`budget`), mentor thấy hợp lý thì gửi đề nghị, mentee trả đúng số này.
 * Nhu cầu cũ chưa có ngân sách thì dùng giá buổi của mentor như trước.
 */
export function requestSessionPrice(request, mentor) {
  if (requestKindOf(request) === "session" && Number(request.budget) > 0) return Number(request.budget);
  return mentorSessionPrice(mentor, request.sessionType);
}
function pad2(n) { return String(n).padStart(2, "0"); }
/**
 * Giờ trống của mentor trong OFFER_SLOT_WINDOW_DAYS ngày tới: nằm trong lịch đã mở, chưa qua, chưa có booking giữ chỗ.
 * Mentor chưa khai báo lịch thì không có giờ nào (đề xuất giờ cần lịch thật).
 * @returns {Promise<{date: string, timeSlot: string}[]>}
 */
export async function mentorOpenSlots(mentor, { now = new Date() } = {}) {
  if (!hasExplicitSchedule(mentor)) return [];
  const booked = await getMentorBookedSlots(String(mentor._id));
  const taken = booked.ok ? booked.booked : {};
  const out = [];
  // Ngày theo giờ Việt Nam (UTC+7), không theo múi giờ của server (Render chạy UTC).
  const vn = new Date(now.getTime() + 7 * 3600000);
  for (let i = 0; i < OFFER_SLOT_WINDOW_DAYS; i += 1) {
    const d = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate() + i));
    const date = `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
    const slots = getScheduleSlotsForDate(mentor, date);
    if (!Array.isArray(slots)) continue;
    const takenToday = new Set([...(taken[date] || []), ...(taken[date.slice(0, 5)] || [])]);
    for (const timeSlot of [...new Set(slots)].sort()) {
      if (!/^\d{2}:\d{2}$/.test(timeSlot) || takenToday.has(timeSlot)) continue;
      if (!isBookingSlotInFuture(date, timeSlot, now.getTime())) continue;
      out.push({ date, timeSlot });
    }
  }
  return out;
}
const slotKey = (s) => `${s.date} ${s.timeSlot}`;
/** "19/12/2026 09:00" → "20261219 09:00" để sắp xếp theo thời gian. */
const slotSortKey = (s) => `${s.date.split("/").reverse().join("")} ${s.timeSlot}`;
function own(request, actor) { return String(request.userId) === actor.userId; }
function canRead(request, actor) { return own(request, actor) || (actor.mentor && (request.status === "open" || request.offers.some(o => String(o.mentorId) === String(actor.mentor._id)))); }
export async function requestDTO(request, actor) {
  if (!canRead(request, actor)) throw httpError(404, "Không tìm thấy yêu cầu.");
  const owner = own(request, actor);
  const offers = owner ? request.offers : request.offers.filter(o => String(o.mentorId) === String(actor.mentor?._id));
  const mentors = await Mentor.find({ _id: { $in: offers.map(o => o.mentorId) } }).select("name publicId title pricePerHour availableSlots recurringSchedule blockedDates").lean();
  const byId = new Map(mentors.map(m => [String(m._id), m]));
  const canDownload = owner || String(request.selectedMentorId) === String(actor.mentor?._id);
  // Booking chờ chuyển khoản đã quá hạn không còn giữ chỗ: coi như chưa có lịch để mentee đặt lại.
  const bookings = owner || canDownload
    ? (await Booking.find({ mentorshipRequestId: request._id, sessionType: { $ne: "assessment" }, status: { $nin: ["cancelled", "no_show"] } }).select("_id status paymentStatus paymentMethod paymentExpiresAt createdAt").lean())
      .filter(b => !(b.status === "pending" && b.paymentStatus === "pending" && isTransferPaymentExpired(b)))
    : [];
  // Mentor được chọn thấy cả bản nháp; ứng viên chỉ thấy lộ trình đã gửi.
  const learningPath = owner || canDownload
    ? await LearningPath.findOne({ mentorshipRequestId: request._id, status: { $nin: owner && !actor.mentor ? ["cancelled", "draft"] : ["cancelled"] } }).select("_id status").lean()
    : null;
  const assessment = (owner || canDownload) && request.assessmentBookingId
    ? await Booking.findById(request.assessmentBookingId).select("_id status date timeSlot durationMinutes cancelledBy").lean()
    : null;
  // Một buổi, chưa có booking: giờ đề xuất nào còn trống (người khác có thể đã đặt mất giờ đó).
  const sessionPending = requestKindOf(request) === "session" && !bookings.length && ["open", "selected"].includes(request.status);
  const openByMentor = new Map();
  if (sessionPending) {
    for (const o of offers) {
      if (!o.proposedSlots?.length || o.status !== "pending" || openByMentor.has(String(o.mentorId))) continue;
      const m = byId.get(String(o.mentorId));
      openByMentor.set(String(o.mentorId), new Set(m ? (await mentorOpenSlots(m)).map(slotKey) : []));
    }
  }
  const myOpenSlots = actor.mentor && !owner && requestKindOf(request) === "session" && request.status === "open"
    ? await mentorOpenSlots(actor.mentor)
    : undefined;
  return {
    myOpenSlots,
    id: String(request._id), title: request.title, position: request.position, description: request.description,
    sessionType: request.sessionType, requestKind: requestKindOf(request), availability: request.availability, budget: request.budget,
    status: request.status, createdAt: request.createdAt, offerCount: owner ? request.offers.filter(o => o.status === "pending").length : undefined,
    selectedOfferId: request.selectedOfferId ? String(request.selectedOfferId) : "", canDownload,
    cvName: canDownload ? request.cvName : "", jdName: canDownload ? request.jdName : "",
    bookingId: bookings[0]?._id ? String(bookings[0]._id) : "",
    /** Booking của nhu cầu đã thanh toán chưa (false = đang chờ chuyển khoản, chưa phải lịch đã xác nhận). */
    bookingPaid: bookings[0] ? bookings[0].paymentStatus === "paid" : false,
    bookingPaymentExpiresAt: bookings[0] && bookings[0].paymentStatus === "pending" ? bookings[0].paymentExpiresAt || null : null,
    jobPostId: request.jobPostId ? String(request.jobPostId) : "",
    /** Quyết định 5: job gắn kèm (tiêu đề, công ty, năng lực yêu cầu) để mentor soạn lộ trình theo khung của job. */
    jobPost: request.jobPostId ? await jobPostSummary(request.jobPostId) : null,
    /** LP-20: lộ trình chưa hủy của yêu cầu (Mentor mở trình soạn; ứng viên chỉ dùng khi không còn là bản nháp). */
    learningPath: learningPath ? { id: String(learningPath._id), status: learningPath.status } : null,
    assessment: assessment ? { bookingId: String(assessment._id), status: assessment.status, date: assessment.date, timeSlot: assessment.timeSlot, durationMinutes: assessment.durationMinutes, cancelledBy: assessment.cancelledBy || "" } : null,
    offers: offers.map(o => { const m = byId.get(String(o.mentorId)); return { id: String(o._id), mentorId: String(o.mentorId), mentorPublicId: m?.publicId || String(o.mentorId), mentorName: m?.name || "Mentor", mentorTitle: m?.title || "", message: o.message, availability: o.availability, proposedSlots: (o.proposedSlots || []).map(sl => ({ date: sl.date, timeSlot: sl.timeSlot, available: openByMentor.get(String(o.mentorId))?.has(slotKey(sl)) ?? false })), prepNote: o.prepNote || "", priceEstimate: o.priceEstimate, status: o.status, createdAt: o.createdAt, resentAt: o.resentAt || null, withdrawReason: o.status === "withdrawn" ? o.withdrawReason || null : null, withdrawNote: o.status === "withdrawn" ? o.withdrawNote || "" : "" }; }),
  };
}
export async function listRequests(actor, scope) {
  let filter;
  if (actor.mentor) filter = scope === "mine" ? { "offers.mentorId": actor.mentor._id } : { status: "open" };
  else filter = { userId: actor.userId };
  // Yêu cầu đang mở của ứng viên bị khóa / đã đóng tài khoản: họ không đăng nhập được để chọn đề nghị,
  // nên không hiện cho cố vấn tìm việc mới.
  if (actor.mentor && scope !== "mine") {
    const inactive = await User.distinct("_id", { isActive: false });
    if (inactive.length) filter.userId = { $nin: inactive };
  }
  const rows = await MentorshipRequest.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  return Promise.all(rows.map(row => requestDTO(row, actor)));
}
export async function createRequest(actor, body, files) {
  requireMentee(actor);
  const { cvSource, jdSource, ...input } = validate(requestInput, body);
  if (input.requestKind === "session" && !(input.budget > 0)) throw httpError(400, "Vui lòng nhập ngân sách cho buổi.");
  if (!input.title) {
    const label = input.requestKind === "session"
      ? { mock_interview: "Phỏng vấn thử", cv_review: "Review CV", career_consulting: "Tư vấn nghề nghiệp" }[input.sessionType]
      : "Lộ trình";
    input.title = `${label} · ${input.position}`.slice(0, 160);
  }
  if ((cvSource && files?.cv?.[0]) || (jdSource && files?.jd?.[0])) throw httpError(400, "Mỗi tài liệu chỉ chọn một nguồn: tệp cũ hoặc tải mới.");
  if ((!cvSource && !files?.cv?.[0]) || (!jdSource && !files?.jd?.[0])) throw httpError(400, "Cần đính kèm cả CV và JD.");
  if (await MentorshipRequest.countDocuments({ userId: actor.userId, status: "open" }) >= 10) throw httpError(400, "Bạn có thể có tối đa 10 yêu cầu đang mở.");
  // JB-03: job gắn kèm phải đang mở (đã đăng, chưa hết hạn, công ty không bị khóa).
  if (input.jobPostId && !(await findPublicJob(input.jobPostId))) throw httpError(400, "Tin tuyển dụng không tồn tại hoặc đã đóng.");
  const [cv, jd] = await Promise.all([cvSource ? readOwnedDocument(actor.userId, cvSource, "cv") : files.cv[0], jdSource ? readOwnedDocument(actor.userId, jdSource, "jd") : files.jd[0]]);
  if ([cv, jd].some(file => !file.buffer?.length || file.buffer.length > 5 * 1024 * 1024)) throw httpError(400, "Tài liệu phải có nội dung và không vượt quá 5MB mỗi file.");
  const request = await MentorshipRequest.create({ ...input, userId: actor.userId, cvName: cv.originalname.slice(0, 240), jdName: jd.originalname.slice(0, 240), cvData: cv.buffer, jdData: jd.buffer });
  // Never pass file buffers to serialization.
  return loadRequest(String(request._id));
}
export async function sendOffer(actor, requestId, body) {
  requireMentor(actor);
  requireTakingNewStudents(actor);
  const input = validate(offerInput, body);
  const request = await loadRequest(requestId);
  if (own(request, actor)) throw httpError(403, "Không thể gửi đề nghị cho chính mình.");
  if (await User.exists({ _id: request.userId, isActive: false })) {
    throw httpError(409, "Ứng viên này hiện không hoạt động nên không nhận đề nghị mới.");
  }
  const priceEstimate = requestSessionPrice(request, actor.mentor);
  if (requestKindOf(request) === "session") {
    // Một buổi: mentor đề xuất 1–3 giờ cụ thể từ lịch trống; mentee chọn một giờ rồi thanh toán luôn.
    const picked = [...new Map(input.proposedSlots.map(s => [slotKey(s), s])).values()];
    if (!picked.length) throw httpError(400, "Chọn ít nhất 1 khung giờ bạn có thể nhận buổi.");
    const open = new Set((await mentorOpenSlots(actor.mentor)).map(slotKey));
    const closed = picked.find(s => !open.has(slotKey(s)));
    if (closed) throw httpError(400, `Khung giờ ${closed.timeSlot} ngày ${closed.date} không còn trống trong lịch của bạn. Chọn giờ khác.`);
    input.proposedSlots = picked.sort((x, y) => slotSortKey(x).localeCompare(slotSortKey(y)));
    input.availability = input.proposedSlots.map(s => `${s.timeSlot} ${s.date}`).join("; ");
  } else {
    if (input.availability.length < 3) throw httpError(400, "Vui lòng ghi thời gian bạn có thể nhận.");
    input.proposedSlots = [];
    input.prepNote = "";
  }
  // Mỗi mentor một đề nghị trên một nhu cầu. Đã rút thì được gửi lại đúng 1 lần, ghi đè lên đề nghị cũ (không thêm thẻ thứ hai).
  const existing = request.offers.find(o => String(o.mentorId) === String(actor.mentor._id));
  if (existing && existing.status !== "withdrawn") throw httpError(409, "Bạn đã gửi đề nghị cho nhu cầu này.");
  if (existing?.resentAt) throw httpError(409, "Bạn đã gửi lại đề nghị một lần cho nhu cầu này, không gửi lại được nữa.");
  const resent = Boolean(existing);
  const updated = resent
    ? await MentorshipRequest.findOneAndUpdate(
      { _id: request._id, status: "open", offers: { $elemMatch: { _id: existing._id, mentorId: actor.mentor._id, status: "withdrawn", resentAt: null } } },
      { $set: { "offers.$.status": "pending", "offers.$.message": input.message, "offers.$.availability": input.availability, "offers.$.proposedSlots": input.proposedSlots, "offers.$.prepNote": input.prepNote, "offers.$.priceEstimate": priceEstimate, "offers.$.resentAt": new Date(), "offers.$.withdrawReason": null, "offers.$.withdrawNote": "" } },
      { returnDocument: "after", runValidators: true },
    ).lean()
    : await MentorshipRequest.findOneAndUpdate({ _id: request._id, status: "open", "offers.mentorId": { $ne: actor.mentor._id }, "offers.49": { $exists: false } }, { $push: { offers: { mentorId: actor.mentor._id, ...input, priceEstimate } } }, { returnDocument: "after", runValidators: true }).lean();
  if (!updated) throw httpError(409, "Yêu cầu đã đóng, đã đủ đề nghị hoặc bạn đã gửi đề nghị trước đó.");

  // Báo mentee có đề nghị mới để vào xem và chọn mentor (trước đây mentee không biết, phải tự mở lại trang).
  const price = Number(priceEstimate) > 0 ? ` · ${requestKindOf(request) === "session" ? "phí" : "phí tham khảo"} ${Number(priceEstimate).toLocaleString("vi-VN")}đ` : "";
  await deliverNotification(request.userId, {
    type: "system",
    // Gửi lại sau khi rút cũng báo như đề nghị mới: mentee không cần biết đề nghị từng bị rút.
    title: "Có mentor gửi đề nghị cho bạn",
    body: `${actor.mentor.name || "Một mentor"} đã gửi đề nghị cho nhu cầu "${updated.position || updated.title || "của bạn"}"${price}. Vào xem và chọn mentor phù hợp.`,
    metadata: { mentorId: actor.mentor._id, actionUrl: `/mentor-requests/${updated._id}` },
  }).catch(() => {});

  return updated;
}
export async function selectOffer(actor, requestId, offerId) {
  requireMentee(actor); id(offerId);
  const original = await loadRequest(requestId);
  const selected = original.offers.find(o => String(o._id) === offerId);
  if (!selected) throw httpError(404, "Không tìm thấy đề nghị.");
  const mentor = await Mentor.findOne({ _id: selected.mentorId, isActive: true, isVerified: true, lockPending: null });
  if (!mentor) throw httpError(409, "Mentor không còn khả dụng.");
  const updated = await MentorshipRequest.findOneAndUpdate({ _id: id(requestId), userId: actor.userId, status: "open", offers: { $elemMatch: { _id: offerId, status: "pending" } } }, { $set: { status: "selected", selectedOfferId: offerId, selectedMentorId: selected.mentorId } }, { returnDocument: "after" }).lean();
  if (!updated) throw httpError(409, "Yêu cầu không còn mở hoặc đề nghị không khả dụng.");

  // Báo mentor bước tiếp theo (C-06, M-02): lộ trình thì mentor hẹn buổi 0đ; một buổi thì chờ mentee đặt lịch.
  const nextStep = requestKindOf(updated) === "session"
    ? "Mentee sẽ đặt lịch và chuyển khoản cho buổi phỏng vấn; bạn nhận thông báo khi có lịch."
    : "Hãy hẹn buổi đánh giá đầu vào 0đ trước khi soạn lộ trình.";
  await deliverNotification(mentor.userId, {
    type: "system",
    title: "Bạn được chọn làm mentor",
    body: `Mentee đã chọn đề nghị của bạn cho "${updated.title || updated.position || "nhu cầu mentor"}". ${nextStep}`,
    metadata: { mentorId: mentor._id, actionUrl: `/mentor/requests/${updated._id}` },
  }).catch(() => {});

  // Mentor khác đã gửi đề nghị (còn hiệu lực) được báo là mentee đã chọn người khác, không phải chờ vô hạn.
  const otherMentorIds = updated.offers
    .filter((o) => o.status === "pending" && String(o._id) !== offerId)
    .map((o) => o.mentorId);
  if (otherMentorIds.length) {
    const others = await Mentor.find({ _id: { $in: otherMentorIds } }).select("_id userId").lean();
    await Promise.all(others.filter((m) => m.userId).map((m) => deliverNotification(m.userId, {
      type: "system",
      title: "Mentee đã chọn mentor khác",
      body: `Nhu cầu "${updated.title || updated.position || "mentor"}" đã chọn đề nghị của mentor khác. Cảm ơn bạn đã gửi đề nghị.`,
      metadata: { mentorId: m._id, actionUrl: `/mentor/requests/${updated._id}` },
    }).catch(() => {})));
  }

  return loadRequest(requestId);
}
/** Yêu cầu ứng viên tự đóng được: mọi bước trước khi trả tiền lộ trình (V4 C-07 "Review and pay"). */
export const REQUEST_CLOSABLE_STATUSES = ["open", "selected", "assessing", "path_proposed"];
/** Lộ trình chưa thu tiền: đóng yêu cầu thì hủy theo. */
const UNPAID_PATH_STATUSES = ["draft", "proposed", "revision_requested", "pending_payment"];

/**
 * Ứng viên đóng yêu cầu mentor (C-06, C-07). Trước đây chỉ đóng được khi `open`; sau khi chọn mentor thì yêu cầu
 * treo mãi nếu mentor không hẹn buổi 0đ hoặc ứng viên không đồng ý lộ trình. Giờ đóng được tới trước khi trả tiền:
 * - lộ trình chưa thu tiền → `cancelled` (giao dịch CK đang chờ → `cancelled`);
 * - buổi 0đ chưa diễn ra → `cancelled`, `cancelledBy: "user"` (quyết định 13: tính vào lượt 0đ đã dùng).
 * Chặn (409): lộ trình đã trả tiền (hủy + hoàn qua Admin, LP-15), đã bấm "Tôi đã chuyển khoản" (chờ Admin đối soát),
 * buổi 0đ đang diễn ra.
 */
/** Booking của nhu cầu một buổi còn hiệu lực (bỏ buổi đã hủy / vắng và giờ giữ chờ chuyển khoản đã hết hạn). */
async function liveSessionBookings(requestId, now = new Date()) {
  return (await Booking.find({ mentorshipRequestId: requestId, sessionType: { $ne: "assessment" }, status: { $nin: ["cancelled", "no_show"] } })
    .select("status paymentStatus paymentExpiresAt createdAt").lean())
    .filter(b => !(b.status === "pending" && b.paymentStatus === "pending" && isTransferPaymentExpired(b, now)));
}

/**
 * Nhu cầu một buổi đã chọn mentor mà tới giờ đề xuất cuối cùng của mentor vẫn chưa đặt buổi: tự đóng,
 * báo mentee (đăng nhu cầu mới) và mentor (không phải chờ). Trước mốc đó mentee đặt giờ nào trong lịch mentor cũng được.
 * Đang giữ giờ chờ chuyển khoản thì chưa đóng; lần quét sau xét lại khi giờ giữ hết hạn. Chạy trong `bookingStaleSweepJob`.
 */
export async function expireUnbookedSessionRequests(now = new Date()) {
  const rows = await MentorshipRequest.find({ requestKind: "session", status: "selected" })
    .select("userId title position selectedOfferId selectedMentorId offers").lean();
  let closed = 0;
  for (const request of rows) {
    const offer = request.offers.find(o => String(o._id) === String(request.selectedOfferId));
    const starts = (offer?.proposedSlots || []).map(sl => parseBookingStartMs(sl.date, sl.timeSlot)).filter(Number.isFinite);
    if (!starts.length || Math.max(...starts) > now.getTime()) continue;
    if ((await liveSessionBookings(request._id, now)).length) continue;
    const row = await MentorshipRequest.findOneAndUpdate({ _id: request._id, status: "selected" }, { $set: { status: "closed" } }).lean();
    if (!row) continue;
    closed++;
    const name = request.title || request.position || "nhu cầu mentor";
    await deliverNotification(request.userId, {
      type: "system",
      title: "Nhu cầu đã đóng",
      body: `Các giờ mentor đề xuất cho "${name}" đã qua mà bạn chưa đặt buổi, nên nhu cầu đã đóng. Bạn có thể đăng nhu cầu mới.`,
      metadata: { actionUrl: `/mentor-requests/${request._id}` },
    }).catch(() => {});
    const mentor = request.selectedMentorId ? await Mentor.findById(request.selectedMentorId).select("userId").lean() : null;
    if (mentor?.userId) {
      await deliverNotification(mentor.userId, {
        type: "system",
        title: "Nhu cầu đã đóng",
        body: `Mentee không đặt buổi trước giờ bạn đề xuất cuối cùng cho "${name}", nên nhu cầu đã đóng. Bạn không cần chờ thêm.`,
        metadata: { mentorId: request.selectedMentorId, actionUrl: `/mentor/requests/${request._id}` },
      }).catch(() => {});
    }
  }
  return { closed };
}

export async function closeRequest(actor, requestId) {
  requireMentee(actor);
  const request = await MentorshipRequest.findOne({ _id: id(requestId), userId: actor.userId }).lean();
  if (!request) throw httpError(404, "Không tìm thấy yêu cầu.");
  if (!REQUEST_CLOSABLE_STATUSES.includes(request.status)) throw httpError(409, "Yêu cầu đã đóng.");

  const path = await LearningPath.findOne({ mentorshipRequestId: request._id, status: { $ne: "cancelled" } })
    .select("status paymentRef mentorId").lean();
  if (path && !UNPAID_PATH_STATUSES.includes(path.status)) {
    throw httpError(409, "Lộ trình đã thanh toán. Muốn dừng học và hoàn tiền phần chưa học, liên hệ Admin để hủy lộ trình.");
  }
  const pendingPayment = path?.status === "pending_payment"
    ? await Payment.findOne({ type: "learning_path", provider: "transfer", referenceId: path._id, status: "pending" }).lean()
    : null;
  if (pendingPayment?.providerResponse?.submittedAt) {
    throw httpError(409, "Bạn đã báo chuyển khoản cho lộ trình này. Chờ Admin đối soát; nếu chưa chuyển tiền thật, liên hệ Admin để hủy.");
  }
  // Đề xuất (ar): màn /checkout không có nút "Tôi đã chuyển khoản", nên mã CK còn hạn coi như có thể đang chuyển tiền.
  // Chặn đóng tới khi mã hết hạn, để tiền về đúng lúc không rơi vào lộ trình đã hủy.
  if (pendingPayment && !isTransferPaymentExpired(pendingPayment)) {
    const until = resolvePaymentExpiresAt(pendingPayment)?.toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
    throw httpError(409, `Mã chuyển khoản ${pendingPayment.providerRef} còn hạn${until ? ` tới ${until}` : ""}. Nếu bạn đã chuyển tiền, chờ hệ thống xác nhận; nếu chưa, đóng yêu cầu sau khi mã hết hạn.`);
  }
  // Nhu cầu một buổi: đã giữ giờ / đã trả tiền thì xử lý ở buổi hẹn, không đóng nhu cầu (đóng thì buổi vẫn còn mà nhu cầu báo đã đóng).
  if (requestKindOf(request) === "session") {
    const live = await liveSessionBookings(request._id);
    if (live.some(b => b.paymentStatus !== "pending")) {
      throw httpError(409, "Buổi của nhu cầu này đã thanh toán. Muốn hủy, hủy buổi ở mục Lịch hẹn của tôi.");
    }
    if (live.length) {
      throw httpError(409, "Bạn đang giữ một giờ chờ chuyển khoản. Nếu đã chuyển tiền, chờ hệ thống xác nhận; nếu chưa, đóng yêu cầu sau khi hết hạn thanh toán (15 phút).");
    }
  }
  const assessment = request.assessmentBookingId
    ? await Booking.findById(request.assessmentBookingId).select("status").lean()
    : null;
  if (assessment?.status === "in_progress") throw httpError(409, "Buổi đánh giá 0đ đang diễn ra, chưa đóng yêu cầu được.");

  const row = await MentorshipRequest.findOneAndUpdate(
    { _id: request._id, userId: actor.userId, status: request.status },
    { $set: { status: "closed" } },
    { returnDocument: "after" },
  ).lean();
  if (!row) throw httpError(409, "Yêu cầu vừa đổi trạng thái. Vui lòng tải lại trang.");

  const now = new Date();
  const reason = requestKindOf(request) === "session" ? "Ứng viên đóng yêu cầu mentor trước khi đặt buổi." : "Ứng viên đóng yêu cầu mentor trước khi thanh toán lộ trình.";
  if (path) {
    await LearningPath.updateOne(
      { _id: path._id, status: { $in: UNPAID_PATH_STATUSES } },
      { $set: { status: "cancelled", cancelledAt: now, cancelReason: reason } },
    );
    if (pendingPayment) {
      await Payment.updateOne(
        { _id: pendingPayment._id, status: "pending" },
        { $set: { status: "cancelled", failureReason: "candidate_closed_request" } },
      );
    }
  }
  if (assessment && ["pending", "confirmed", "rescheduled"].includes(assessment.status)) {
    await Booking.updateOne(
      { _id: request.assessmentBookingId, status: { $in: ["pending", "confirmed", "rescheduled"] } },
      { $set: { status: "cancelled", cancelledBy: "user", cancelReason: reason, cancelledAt: now } },
    );
  }

  if (request.selectedMentorId) {
    const mentor = await Mentor.findById(request.selectedMentorId).select("userId").lean();
    if (mentor?.userId) {
      await deliverNotification(mentor.userId, {
        type: "system",
        title: "Mentee đã đóng yêu cầu",
        body: `Mentee đã đóng yêu cầu "${request.title || request.position || "nhu cầu mentor"}"${path ? "; lộ trình chưa thanh toán đã được hủy" : ""}${assessment && ["pending", "confirmed", "rescheduled"].includes(assessment.status) ? "; buổi đánh giá 0đ đã hủy" : ""}.`,
        metadata: { mentorId: request.selectedMentorId, actionUrl: `/mentor/requests/${request._id}` },
      }).catch(() => {});
    }
  }
  return row;
}
export async function withdrawOffer(actor, requestId, offerId, body = {}) {
  requireMentor(actor); id(offerId);
  const { error, value } = withdrawInput.validate(body || {});
  if (error) throw httpError(400, "Vui lòng chọn lý do rút đề nghị.");
  const { reason, note } = value;
  if (reason === "other" && note.length < 3) throw httpError(400, "Vui lòng ghi lý do rút đề nghị.");
  const row = await MentorshipRequest.findOneAndUpdate({ _id: id(requestId), status: "open", offers: { $elemMatch: { _id: offerId, mentorId: actor.mentor._id, status: "pending" } } }, { $set: { "offers.$.status": "withdrawn", "offers.$.withdrawReason": reason, "offers.$.withdrawNote": reason === "other" ? note : "" } }, { returnDocument: "after" }).lean();
  if (!row) throw httpError(409, "Không thể rút đề nghị đã được chọn hoặc không thuộc về bạn.");
  return row;
}
export async function getRequestFile(actor, requestId, kind) {
  if (!["cv", "jd"].includes(kind)) throw httpError(404, "Không tìm thấy tài liệu.");
  const request = await loadRequest(requestId);
  const selected = request.offers.find(o => String(o._id) === String(request.selectedOfferId));
  if (!own(request, actor) && (!actor.mentor || String(selected?.mentorId) !== String(actor.mentor._id))) throw httpError(403, "CV/JD chỉ được chia sẻ với Mentor được chọn.");
  const file = await MentorshipRequest.findById(request._id).select(`+${kind}Data`);
  return { name: file[`${kind}Name`], data: file[`${kind}Data`] };
}
export async function resolveRequestBooking(userId, requestId, mentor) {
  const row = await loadRequest(requestId);
  const offer = row.offers.find(o => String(o._id) === String(row.selectedOfferId));
  if (String(row.userId) !== String(userId) || !REQUEST_MENTOR_CHOSEN_STATUSES.includes(row.status) || !offer || String(offer.mentorId) !== String(mentor._id)) throw httpError(403, "Yêu cầu chưa chọn Mentor này hoặc không thuộc về bạn.");
  // Nhu cầu lộ trình: buổi đầu là buổi đánh giá 0đ do mentor hẹn, các buổi sau nằm trong lộ trình trả trọn gói.
  if (requestKindOf(row) !== "session") throw httpError(409, "Nhu cầu này theo lộ trình: mentor sẽ hẹn buổi đánh giá 0đ rồi gửi lộ trình, không đặt buổi trả phí riêng.");
  return row;
}

/**
 * LP-05: Mentor được chọn tạo buổi đánh giá 0đ (Booking `sessionType: "assessment"`, mọi field tiền 0,
 * `paid`, `confirmed`) cho yêu cầu đã chọn mentor; yêu cầu chuyển sang `assessing`.
 * Tạo lại được khi buổi trước đã bị hủy / vắng mặt. Giới hạn số buổi 0đ của ứng viên làm ở LP-06.
 */
/**
 * LP-06 (quyết định 13): ứng viên tối đa 1 buổi 0đ chưa xong và 2 buổi 0đ trong 30 ngày (gộp mọi mentor).
 * `excludeBookingId`: bỏ qua buổi vừa tạo khi kiểm lại sau khi tạo.
 */
async function assertCandidateAssessmentLimit(candidateId, { excludeBookingId = null, now = new Date() } = {}) {
  const since = new Date(now.getTime() - ASSESSMENT_WINDOW_DAYS * 86_400_000);
  const rows = await Booking.find({
    userId: candidateId,
    sessionType: "assessment",
    ...(excludeBookingId ? { _id: { $ne: excludeBookingId } } : {}),
    $or: [{ createdAt: { $gt: since } }, { status: { $in: ACTIVE_ASSESSMENT_STATUSES } }],
  })
    .select("status cancelledBy createdAt")
    .lean();
  const verdict = checkAssessmentLimit(rows, now);
  if (verdict.ok) return;
  if (verdict.reason === "open") {
    throw httpError(409, "Ứng viên đang có một buổi đánh giá 0đ khác chưa diễn ra. Mỗi ứng viên chỉ có 1 buổi 0đ chưa xong cùng lúc.");
  }
  const reopens = verdict.reopensAt.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  throw httpError(409, `Ứng viên đã dùng ${ASSESSMENT_MAX_PER_WINDOW} buổi đánh giá 0đ trong ${ASSESSMENT_WINDOW_DAYS} ngày. Có thể hẹn buổi mới từ ngày ${reopens}.`);
}

export async function acceptAssessment(actor, requestId, body) {
  requireMentor(actor);
  requireTakingNewStudents(actor);
  const input = validate(assessmentInput, body ?? {});
  const request = await loadRequest(requestId);
  if (String(request.selectedMentorId || "") !== String(actor.mentor._id)) {
    throw httpError(403, "Chỉ Mentor được mentee chọn mới tạo được buổi đánh giá.");
  }
  if (requestKindOf(request) === "session") throw httpError(409, "Nhu cầu này là một buổi phỏng vấn: mentee tự đặt lịch, không có buổi đánh giá 0đ.");
  if (request.status === "path_proposed") throw httpError(409, "Yêu cầu đã có lộ trình đề xuất.");
  if (!["selected", "assessing"].includes(request.status)) throw httpError(409, "Yêu cầu chưa chọn Mentor hoặc đã đóng.");
  if (request.assessmentBookingId) {
    const previous = await Booking.findById(request.assessmentBookingId).select("status").lean();
    if (previous && ACTIVE_ASSESSMENT_STATUSES.includes(previous.status)) throw httpError(409, "Yêu cầu đang có buổi đánh giá chưa diễn ra.");
    if (previous?.status === "completed") throw httpError(409, "Buổi đánh giá đã hoàn thành. Bước tiếp theo là soạn lộ trình.");
  }
  if (!isBookingSlotInFuture(input.date, input.timeSlot)) throw httpError(400, "Chọn thời gian trong tương lai cho buổi đánh giá.");
  if (await findCandidateBookingConflict(request.userId, input)) throw httpError(409, MENTEE_BUSY_MESSAGE);
  await assertCandidateAssessmentLimit(request.userId);

  let booking;
  try {
    booking = await Booking.create({
      userId: request.userId,
      mentorId: actor.mentor._id,
      mentorshipRequestId: request._id,
      sessionType: "assessment",
      status: "confirmed",
      date: input.date,
      timeSlot: input.timeSlot,
      durationMinutes: input.durationMinutes,
      notes: [`Buổi đánh giá đầu vào 0đ · ${request.position}`, `Nhu cầu: ${request.title}`, input.note, `Tài liệu riêng tư: /mentor/requests/${request._id}`].filter(Boolean).join("\n"),
      // Ghi chú cho mentee lúc hẹn chính là lời dặn trước buổi (hiện ở trang buổi hẹn của mentee).
      ...(input.note ? { mentorPrepNote: String(input.note).slice(0, 2000), mentorPrepNoteUpdatedAt: new Date() } : {}),
      cvFileName: request.cvName,
      jdFileName: request.jdName,
      ...assessmentBookingMoney(),
    });
  } catch (error) {
    if (error?.code === 11000) throw httpError(409, "Khung giờ này đã có lịch hẹn. Vui lòng chọn giờ khác.");
    throw error;
  }
  // Hai mentor hẹn cùng lúc cho một ứng viên: kiểm lại sau khi tạo, vượt giới hạn thì gỡ buổi vừa tạo.
  try {
    await assertCandidateAssessmentLimit(request.userId, { excludeBookingId: booking._id });
  } catch (error) {
    await Booking.deleteOne({ _id: booking._id });
    throw error;
  }

  const updated = await MentorshipRequest.findOneAndUpdate(
    {
      _id: request._id,
      selectedMentorId: actor.mentor._id,
      status: { $in: ["selected", "assessing"] },
      assessmentBookingId: request.assessmentBookingId ?? null,
    },
    { $set: { status: "assessing", assessmentBookingId: booking._id } },
    { returnDocument: "after" },
  ).lean();
  if (!updated) {
    await Booking.deleteOne({ _id: booking._id });
    throw httpError(409, "Yêu cầu vừa thay đổi. Vui lòng tải lại trang.");
  }

  await deliverNotification(request.userId, {
    type: "booking_confirmed",
    customerPrefKey: "booking_confirmed",
    title: "Mentor đã hẹn buổi đánh giá 0đ",
    body: `${actor.mentor.name || "Mentor"} hẹn buổi đánh giá đầu vào miễn phí lúc ${input.timeSlot} ngày ${input.date}. Sau buổi này mentor sẽ đề xuất lộ trình cho bạn.`,
    metadata: { bookingId: booking._id, mentorId: actor.mentor._id, actionUrl: `/session/${booking._id}` },
  });

  return loadRequest(String(request._id));
}
