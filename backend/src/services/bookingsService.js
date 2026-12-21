import mongoose from "mongoose";
import { resolveRequestBooking, requestSessionPrice } from "./mentorshipRequestsService.js";
import {
  sendMentorFeedbackEmail,
  sendBookingConfirmedEmailToMentee,
  sendBookingConfirmedEmailToMentor,
} from "./emailService.js";
import fs from "fs";
import { Booking } from "../models/Booking.js";
import { Mentor } from "../models/Mentor.js";
import { MentorKnowledge } from "../models/MentorKnowledge.js";
import { Review } from "../models/Review.js";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { Report } from "../models/Report.js";
import { Payment } from "../models/Payment.js";
import { LearningPathSession } from "../models/LearningPathSession.js";
import { isLearningPathOrAssessmentBooking } from "../utils/learningPathBookingMoney.js";
import { ensureMentorProfilesForAllMentorUsers } from "./mentorProfileService.js";
import { recordAdminTransferSuccess, recordTransferPending, recordTransferSubmitted } from "./paymentsService.js";
import { EARNINGS_HOLD_DAYS, tryCreditMentorForCompletedBooking, tryCreditMentorForLateCancel } from "./mentorEarningsService.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { runInTransaction } from "../helpers/dbHelper.js";
import { isMeetingCheckInImageUrl, resolveStoredUploadUrl } from "../utils/resolveStoredUploadUrl.js";
import { cvAttachmentFileUrl } from "../utils/cloudinaryRawFile.js";
import {
  isBookingAtOrPastStart,
  isBookingInLiveWindow,
  isBookingPastAutoCompleteGrace,
  AUTO_COMPLETE_GRACE_MINUTES,
  isBookingSlotInFuture,
  parseBookingStartMs,
} from "../utils/bookingSchedule.js";
import { newPaymentExpiresAt, isTransferPaymentExpired, TRANSFER_PAYMENT_TIMEOUT_MS } from "../utils/transferPaymentExpiry.js";
import { expireBookingTransferIfNeeded } from "./transferPaymentExpiryService.js";
import { MENTEE_BUSY_MESSAGE, candidateConflictMessage, findCandidateBookingConflict } from "./bookingConflictService.js";
import { resolveBookingPlatformFeeRate } from "./mentorCommissionService.js";
import { buildJaasMeetingLaunch, isJaasConfigured } from "./jaasService.js";
import { isProduction } from "../utils/prodGuard.js";
import { getScheduleSlotsForDate, normalizeBookingDate, scheduleSlotClosedReason } from "../utils/availability.js";

export { normalizeBookingDate };
import { enforceExpiry } from "../utils/planGuard.js";
import { resolvePlanPerkDiscountRate } from "../constants/planCatalog.js";
import {
  validateCoupon,
  claimCouponUsage,
  claimCouponUsageByCode,
  reserveCouponUsage,
  releaseCouponReservation,
} from "./couponService.js";

/**
 * Chính sách hủy (User) — đồng bộ `frontend/src/app/constants/bookingPolicy.js`:
 * ≥24h → hoàn 100%; 12–<24h → hoàn 50%; <12h / không tham gia → không hoàn.
 */
function userCancellationFeePercent(hoursUntilStart) {
  if (!Number.isFinite(hoursUntilStart)) {
    throw new Error("Không thể xác định phí hủy: ngày giờ booking không hợp lệ.");
  }
  if (hoursUntilStart < 0) return 100;
  if (hoursUntilStart < 12) return 100;
  if (hoursUntilStart < 24) return 50;
  return 0;
}

const MONGO_ERR = "MongoDB chưa kết nối. Kiểm tra MONGO_URI trong .env.";
/** Buổi lộ trình: mentee hủy khi còn ít hơn số giờ này trước giờ bắt đầu thì bị chặn (xem `cancelMyBooking`). */
export const LEARNING_PATH_LATE_CANCEL_HOURS = 12;
/**
 * Ngưỡng mentor hủy (phân nhánh ≥24h vs <24h) — đồng bộ bookingPolicy MENTOR_CANCEL_POLICY_ROWS.
 * Mentor vẫn có thể hủy &lt;24h; HV được hoàn 100% ưu tiên (không chọn đổi lịch/đổi mentor).
 */
const MENTOR_CANCEL_MIN_HOURS = 24;
/** HV / mentor dời lịch: phải còn ≥ 24h trước giờ họp hiện tại của buổi. */
const RESCHEDULE_MIN_HOURS = 24;

function hoursUntilBookingStart(booking) {
  const sessionAt = parseBookingDateTime(booking?.date, booking?.timeSlot);
  if (!sessionAt || Number.isNaN(sessionAt.getTime())) return null;
  return (sessionAt.getTime() - Date.now()) / 3_600_000;
}

function assertRescheduleWindow(booking) {
  const hours = hoursUntilBookingStart(booking);
  if (hours != null && hours < RESCHEDULE_MIN_HOURS) {
    return {
      ok: false,
      status: 400,
      error: `Chỉ được đổi lịch khi còn ít nhất ${RESCHEDULE_MIN_HOURS} giờ trước giờ họp.`,
    };
  }
  return { ok: true };
}
function isMongoReady() {
  return mongoose.connection.readyState === 1;
}

const BOOKING_ACTIVE_STATUSES = new Set(["confirmed", "in_progress", "completed"]);

/** Buổi chỉ được duyệt / diễn ra sau khi thanh toán thành công (trừ đơn 0đ). */
export function assertBookingPaidBeforeActiveStatus(booking, nextStatus) {
  const next = String(nextStatus || "").toLowerCase();
  if (!BOOKING_ACTIVE_STATUSES.has(next)) return { ok: true };
  const pst = String(booking?.paymentStatus || "").toLowerCase();
  if (pst === "paid") return { ok: true };
  const amt = Math.round(Number(booking?.totalAmount ?? booking?.price ?? 0));
  if (amt <= 0) return { ok: true };
  return {
    ok: false,
    status: 400,
    error:
      "Chỉ duyệt buổi hẹn sau khi thanh toán thành công (SePay tự đối soát hoặc admin xác nhận chuyển khoản).",
  };
}

function parseRefundDestination(body) {
  const bank =
    typeof body?.refundReceiveBankName === "string" ? body.refundReceiveBankName.trim().slice(0, 80) : "";
  const raw = typeof body?.refundReceiveAccountNumber === "string" ? body.refundReceiveAccountNumber : "";
  const acct = String(raw).replace(/\D/g, "").slice(0, 24);
  const holder =
    typeof body?.refundReceiveAccountHolder === "string" ? body.refundReceiveAccountHolder.trim().slice(0, 120) : "";
  return { bank, acct, holder };
}

function isValidRefundDestination({ bank, acct, holder }) {
  return bank.length >= 2 && acct.length >= 6 && holder.length >= 2;
}

function parseFeeRate(envVal, fallback) {
  const n = Number(String(envVal ?? "").trim());
  if (!Number.isFinite(n) || n < 0 || n > 1) return fallback;
  return n;
}


function parseBookingDateTime(dateRaw, timeRaw) {
  const dateNorm = normalizeBookingDate(dateRaw);
  const parts = dateNorm.split("/").map((p) => Number(p));
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
  const day = parts[0];
  const month = parts[1];
  const year = parts.length >= 3 && Number.isFinite(parts[2]) ? parts[2] : new Date().getFullYear();
  const [hour, minute] = String(timeRaw || "00:00").split(":").map((p) => Number(p));
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

/** Lời dặn mentor gửi kèm đề nghị đã được chọn → lời dặn trước buổi của booking. */
function prepNoteFromRequest(request) {
  if (!request) return {};
  const offer = (request.offers || []).find((o) => String(o._id) === String(request.selectedOfferId || ""));
  const note = String(offer?.prepNote || "").trim();
  return note ? { mentorPrepNote: note.slice(0, 2000), mentorPrepNoteUpdatedAt: offer.updatedAt || new Date() } : {};
}

async function notifyBookingOwner(userId, payload) {
  if (!mongoose.isValidObjectId(String(userId || ""))) return;
  const customerPrefKey =
    payload.type === "feedback" ? "mentor_feedback" : "interview_reminder";
  await deliverNotification(userId, {
    customerPrefKey,
    type: payload.type || "system",
    title: payload.title || "Cập nhật lịch hẹn",
    body: payload.body || "",
    metadata: payload.metadata || {},
  });
}

async function notifyMentorBooking(mentorUserId, mentorPrefKey, payload) {
  if (!mongoose.isValidObjectId(String(mentorUserId || ""))) return;
  await deliverNotification(mentorUserId, {
    mentorPrefKey,
    type: payload.type || "system",
    title: payload.title || "Cập nhật lịch mentor",
    body: payload.body || "",
    metadata: payload.metadata || {},
  });
}

/** Mentor chỉ nhận thông báo buổi mới khi học viên đã thanh toán (CK/SePay/admin). */
async function notifyMentorPaidBooking(mentorUserId, { studentName, date, timeSlot, bookingId }) {
  if (!mongoose.isValidObjectId(String(mentorUserId || ""))) return;
  if (!mongoose.isValidObjectId(String(bookingId || ""))) return;
  const name = studentName || "Học viên";
  const when = [date, timeSlot].filter(Boolean).join(" ").trim() || "—";
  await notifyMentorBooking(mentorUserId, "booking_request", {
    type: "booking_confirmed",
    title: "Buổi mentor đã được thanh toán",
    body: `${name} — buổi ${when} đã xác nhận thanh toán.`,
    metadata: {
      bookingId,
      actionUrl: `/mentor/meeting-detail/${bookingId}`,
    },
  });
}

async function refundBookingPaymentIfNeeded(booking) {
  const ps = String(booking.paymentStatus || "").toLowerCase();
  if (ps !== "paid" && ps !== "partial_refund") {
    return { refunded: false, amount: 0 };
  }

  const pay = await Payment.findOne({
    type: "booking",
    referenceModel: "Booking",
    referenceId: booking._id,
    status: { $in: ["success", "partial_refund"] },
  }).sort({ createdAt: -1 });

  if (!pay) {
    booking.paymentStatus = "refunded";
    return { refunded: true, amount: Number(booking.totalAmount || booking.price || 0) };
  }

  const refundAmount = Math.round(Number(pay.amount || booking.totalAmount || booking.price || 0));
  pay.status = "refunded";
  pay.refundedAt = new Date();
  pay.refundAmount = refundAmount;
  const prev = pay.providerResponse && typeof pay.providerResponse === "object" ? pay.providerResponse : {};
  pay.providerResponse = { ...prev, mentorCancelFullRefund: true, at: new Date().toISOString() };
  await pay.save();

  booking.paymentStatus = "refunded";
  return { refunded: true, amount: refundAmount };
}

function refundRequestAlreadyOnBooking(booking) {
  const pst = String(booking?.paymentStatus || "").toLowerCase();
  if (pst === "refund_pending" || pst === "refunded" || pst === "partial_refund") return true;
  if (Number(booking?.cancelRefundAmountVnd || 0) > 0 && booking?.cancelledAt) return true;
  return false;
}

function settlementForExistingRefund(booking, pay) {
  const paidTotal = Math.round(Number(booking?.totalAmount ?? booking?.price ?? 0));
  const ledgerAmount = pay ? Math.round(Number(pay.amount) || paidTotal) : paidTotal;
  const refundAmountVnd = Math.round(
    Number(booking?.cancelRefundAmountVnd ?? pay?.refundAmount ?? 0),
  );
  const retainedAmountVnd = Math.max(0, ledgerAmount - refundAmountVnd);
  return {
    refundAmountVnd,
    retainedAmountVnd,
    paidTotalVnd: ledgerAmount,
    ledger: "refund_already_requested",
  };
}

/**
 * `trustPaidStatus`: chỉ xét `paymentStatus`, bỏ qua dấu `cancelRefundAmountVnd` + `cancelledAt`. Dùng cho lựa chọn
 * "hoàn tiền" sau khi mentor hủy ≥ 24h: `cancelMentorBooking` đã ghi sẵn hai field đó (số tiền sẽ hoàn) nên bước
 * kiểm mặc định luôn coi là "đã yêu cầu hoàn" và lựa chọn này không bao giờ chạy được. Ở đó việc chỉ gửi một lần
 * đã được bảo đảm bằng `claimMentorCancelChoice`.
 */
async function applyUserCancellationLedger(booking, refundPercent, { dryRun = false, trustPaidStatus = false } = {}) {
  const rp = Math.max(0, Math.min(100, Math.round(Number(refundPercent))));
  const payStatus = String(booking.paymentStatus || "").toLowerCase();
  if (!dryRun && !trustPaidStatus && refundRequestAlreadyOnBooking(booking)) {
    const payExisting = await Payment.findOne({
      type: "booking",
      referenceModel: "Booking",
      referenceId: booking._id,
      provider: "transfer",
    }).sort({ createdAt: -1 });
    return settlementForExistingRefund(booking, payExisting);
  }
  if (["refund_pending", "refunded", "partial_refund"].includes(payStatus)) {
    return settlementForExistingRefund(booking, null);
  }
  const paidBooking = payStatus === "paid";

  const pay = await Payment.findOne({
    type: "booking",
    referenceModel: "Booking",
    referenceId: booking._id,
    provider: "transfer",
  })
    .sort({ createdAt: -1 });

  if (pay) {
    const st = String(pay.status || "");
    if (st === "pending") {
      if (!dryRun) {
        pay.status = "cancelled";
        pay.failureReason = "user_cancel_before_capture";
        const prev = pay.providerResponse && typeof pay.providerResponse === "object" ? pay.providerResponse : {};
        pay.providerResponse = { ...prev, cancelledAt: new Date().toISOString() };
        await pay.save();
      }
      return { refundAmountVnd: 0, retainedAmountVnd: 0, paidTotalVnd: 0, ledger: "cancelled_pending_transfer" };
    }
  }

  const paidTotal = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
  let refundAmountVnd = Math.round((paidTotal * rp) / 100);
  if (refundAmountVnd > paidTotal) refundAmountVnd = paidTotal;
  let retainedAmountVnd = paidTotal - refundAmountVnd;

  if (!paidBooking || paidTotal <= 0) {
    return { refundAmountVnd: 0, retainedAmountVnd: 0, paidTotalVnd: paidTotal, ledger: "not_paid_no_settlement" };
  }

  if (!pay) {
    return { refundAmountVnd, retainedAmountVnd, paidTotalVnd: paidTotal, ledger: "no_payment_row" };
  }

  const st = String(pay.status || "");
  if (["refund_pending", "refunded", "partial_refund"].includes(st)) {
    return settlementForExistingRefund(booking, pay);
  }
  if (st !== "success") {
    return { refundAmountVnd, retainedAmountVnd, paidTotalVnd: paidTotal, ledger: `skip_payment_status_${st}` };
  }

  const ledgerAmount = Math.round(Number(pay.amount) || paidTotal);
  const refundToRecord = Math.min(refundAmountVnd, ledgerAmount);
  retainedAmountVnd = ledgerAmount - refundToRecord;

  if (refundToRecord <= 0) {
    if (!dryRun) {
      const prev = pay.providerResponse && typeof pay.providerResponse === "object" ? pay.providerResponse : {};
      pay.providerResponse = {
        ...prev,
        userCancelNoRefund: true,
        retainedAmountVnd,
        at: new Date().toISOString(),
      };
      await pay.save();
    }
    return { refundAmountVnd: 0, retainedAmountVnd, paidTotalVnd: ledgerAmount, ledger: "retained_all" };
  }

  const isFullRefund = refundToRecord >= ledgerAmount;
  if (!dryRun) {
    const prev = pay.providerResponse && typeof pay.providerResponse === "object" ? pay.providerResponse : {};
    const providerResponse = {
      ...prev,
      userCancelRefundPercent: rp,
      expectedBankRefundVnd: refundToRecord,
      retainedAmountVnd,
      settlementTarget: isFullRefund ? "refunded" : "partial_refund",
      note: "Chờ admin CK hoàn — xác nhận qua PATCH /api/admin/bookings/:id/confirm-refund",
      requestedAt: new Date().toISOString(),
    };
    const updatedPay = await Payment.findOneAndUpdate(
      { _id: pay._id, status: "success" },
      {
        $set: {
          refundAmount: refundToRecord,
          status: "refund_pending",
          refundedAt: null,
          providerResponse,
        },
      },
      { new: true },
    );
    if (!updatedPay) {
      const latest = await Payment.findById(pay._id).lean();
      if (latest && ["refund_pending", "refunded", "partial_refund"].includes(String(latest.status || ""))) {
        return settlementForExistingRefund(booking, latest);
      }
      return {
        refundAmountVnd: refundToRecord,
        retainedAmountVnd,
        paidTotalVnd: ledgerAmount,
        ledger: `skip_payment_status_${String(latest?.status || st)}`,
      };
    }
  }

  return {
    refundAmountVnd: refundToRecord,
    retainedAmountVnd,
    paidTotalVnd: ledgerAmount,
    ledger: "refund_pending",
  };
}

/** Hoàn phần chênh lẻch credit (mentor mới rẻ hơn số đã trả) — booking nguồn vẫn `paid` trên Payment success. */
async function applyPartialBankRefundPending(booking, refundAmountVnd, { reason = "rebook_credit_remainder" } = {}) {
  const refundToRecord = Math.round(Number(refundAmountVnd) || 0);
  if (refundToRecord <= 0) {
    return { refundAmountVnd: 0, retainedAmountVnd: 0, paidTotalVnd: 0, ledger: "no_remainder" };
  }
  const pay = await Payment.findOne({
    type: "booking",
    referenceModel: "Booking",
    referenceId: booking._id,
    provider: "transfer",
    status: "success",
  })
    .sort({ createdAt: -1 });
  if (!pay) {
    return { refundAmountVnd: refundToRecord, retainedAmountVnd: 0, paidTotalVnd: 0, ledger: "no_payment_row" };
  }
  const ledgerAmount = Math.round(Number(pay.amount) || Number(booking.totalAmount) || 0);
  const refund = Math.min(refundToRecord, ledgerAmount);
  const retainedAmountVnd = ledgerAmount - refund;
  const prev = pay.providerResponse && typeof pay.providerResponse === "object" ? pay.providerResponse : {};
  const updatedPay = await Payment.findOneAndUpdate(
    { _id: pay._id, status: "success" },
    {
      $set: {
        refundAmount: refund,
        status: "refund_pending",
        refundedAt: null,
        providerResponse: {
          ...prev,
          reason,
          expectedBankRefundVnd: refund,
          retainedAmountVnd,
          settlementTarget: refund >= ledgerAmount ? "refunded" : "partial_refund",
          note: "Hoàn phần credit thừa sau đổi mentor — admin CK qua confirm-refund",
          requestedAt: new Date().toISOString(),
        },
      },
    },
    { new: true },
  );
  if (!updatedPay) {
    return { refundAmountVnd: refund, retainedAmountVnd, paidTotalVnd: ledgerAmount, ledger: "skip_payment_update" };
  }
  booking.cancelRefundAmountVnd = refund;
  booking.cancelRetainedAmountVnd = retainedAmountVnd;
  booking.rebookCreditRemainderVnd = refund;
  booking.paymentStatus = refund >= ledgerAmount ? "refund_pending" : "partial_refund";
  return {
    refundAmountVnd: refund,
    retainedAmountVnd,
    paidTotalVnd: ledgerAmount,
    ledger: "refund_pending",
  };
}

function deriveBookingPaymentStatusAfterUserCancel(settlement, bookingBefore) {
  if (settlement.ledger === "cancelled_pending_transfer") return "failed";
  if (settlement.refundAmountVnd > 0) return "refund_pending";
  if (settlement.retainedAmountVnd > 0) return "paid";
  const wasPending = String(bookingBefore?.paymentStatus || "").toLowerCase() === "pending";
  if (wasPending || settlement.ledger === "not_paid_no_settlement") return "failed";
  return "paid";
}

/** Khung giờ mentor mở trong ngày (CP-03: logic chung ở `utils/availability.js`). */
function getMentorSlotsForDate(mentor, dateRaw) {
  return getScheduleSlotsForDate(mentor, dateRaw);
}

/**
 * Khung giờ có nằm trong lịch mentor mở không (cùng quy tắc với `createBooking`). Mentor chưa khai báo
 * lịch thì mọi giờ đều mở. Trả thông báo lỗi tiếng Việt, hoặc `""` nếu mở. Dùng lại ở LP-12.
 * @param {object} mentor - Mentor lean (cần `availableSlots`, `recurringSchedule`, `blockedDates`)
 * @param {string} date - DD/MM/YYYY
 * @param {string} timeSlot - HH:mm
 */
export function mentorSlotClosedReason(mentor, date, timeSlot) {
  return scheduleSlotClosedReason(mentor, date, timeSlot, { openWhenUndeclared: true, owner: "mentor" });
}

function buildNotes(body) {
  const direct = typeof body.notes === "string" ? body.notes.trim() : "";
  if (direct) return direct.slice(0, 8000);

  const parts = [];
  const position = typeof body.position === "string" ? body.position.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  const cvFile = typeof body.cvFile === "string" ? body.cvFile.trim() : "";
  const jdFile = typeof body.jdFile === "string" ? body.jdFile.trim() : "";

  if (position) parts.push(`Vị trí ứng tuyển: ${position}`);
  if (note) parts.push(`Ghi chú: ${note}`);
  if (cvFile) parts.push(`CV: ${cvFile}`);
  if (jdFile) parts.push(`JD: ${jdFile}`);
  return parts.join("\n").slice(0, 8000);
}

function mapPaymentMethod(method) {
  const m = String(method ?? "").toLowerCase();
  if (m === "momo") return "momo";
  if (m === "zalopay") return "zalopay";
  if (m === "vnpay") return "vnpay";
  if (m === "visa" || m === "card") return "card";
  if (m === "transfer" || m === "bank" || m === "bank_transfer" || m === "ck") return "transfer";
  return "card";
}

function extractOrderPart(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  return s.split("|")[0].trim().slice(0, 120);
}

const SESSION_TYPES = new Set(["mock_interview", "cv_review", "career_consulting", "custom"]);

/**
 * @param {string} userId - JWT sub (User _id)
 * @param {object} body - Khớp payload từ Booking.jsx / Checkout
 */
/** Thông tin credit đổi mentor (sau mentor hủy + HV chọn đổi mentor). */
export async function getRebookCreditForUser(userId, rawId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId).trim();
  const q = bookingQueryForUser(rawId);
  if (!q) return { ok: false, status: 400, error: "Thiếu id booking." };

  const booking = await Booking.findOne({ userId: uid, ...q }).select(
    "mentorId mentorCancelResolution rebookCreditVnd rebookCreditStatus totalAmount price paymentStatus status cancelledBy",
  );
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  const creditVnd = Math.round(Number(booking.rebookCreditVnd) || 0);
  const available =
    String(booking.rebookCreditStatus || "") === "available" &&
    String(booking.mentorCancelResolution || "") === "change_mentor" &&
    creditVnd > 0;

  const mentor = await Mentor.findById(booking.mentorId).select("publicId").lean();
  return {
    ok: true,
    credit: {
      sourceBookingId: String(booking._id),
      creditVnd,
      available,
      excludeMentorId: mentor?.publicId ? String(mentor.publicId) : String(booking.mentorId),
      excludeMentorObjectId: String(booking.mentorId),
    },
  };
}

async function validateRebookCreditApply(uid, sourceBookingId, newMentorObjectId, newTotalAmount) {
  if (!mongoose.isValidObjectId(sourceBookingId)) {
    return { ok: false, status: 400, error: "Mã booking credit không hợp lệ." };
  }
  const source = await Booking.findOne({ _id: sourceBookingId, userId: uid });
  if (!source) return { ok: false, status: 404, error: "Không tìm thấy booking nguồn credit." };
  if (String(source.mentorCancelResolution || "") !== "change_mentor") {
    return { ok: false, status: 400, error: "Booking nguồn chưa chọn đổi mentor." };
  }
  if (String(source.rebookCreditStatus || "") !== "available") {
    return { ok: false, status: 400, error: "Credit đổi mentor đã được dùng hoặc không còn hiệu lực." };
  }
  // Đã yêu cầu hoàn tiền cho booking nguồn thì số tiền đó không còn để làm credit (chặn vừa hoàn vừa đặt lịch).
  if (String(source.paymentStatus || "").toLowerCase() !== "paid") {
    return { ok: false, status: 400, error: "Booking nguồn đang hoàn tiền hoặc chưa thanh toán nên không dùng làm credit được." };
  }
  const creditVnd = Math.round(Number(source.rebookCreditVnd) || 0);
  if (creditVnd <= 0) {
    return { ok: false, status: 400, error: "Không có số tiền credit để áp dụng." };
  }
  if (String(source.mentorId) === String(newMentorObjectId)) {
    return {
      ok: false,
      status: 400,
      error:
        "Đổi mentor yêu cầu mentor khác. Muốn giữ mentor này, hãy chọn «Đổi lịch» (cùng mentor, giờ mới) trên trang buổi hẹn.",
    };
  }
  const total = Math.round(Number(newTotalAmount) || 0);
  if (total > creditVnd) {
    return {
      ok: false,
      status: 400,
      error: `Giá buổi mới (${total.toLocaleString("vi-VN")}₫) cao hơn số đã trả (${creditVnd.toLocaleString("vi-VN")}₫). Chọn mentor giá thấp hơn hoặc chọn hoàn tiền.`,
    };
  }
  const remainderVnd = creditVnd - total;
  return { ok: true, source, creditVnd, amountAppliedVnd: total, remainderVnd };
}

export async function createBooking(userId, body) {
  if (!isMongoReady()) {
    return { ok: false, status: 503, error: MONGO_ERR };
  }

  const uid = typeof userId === "string" ? userId.trim() : "";
  if (!uid || !mongoose.isValidObjectId(uid)) {
    return { ok: false, status: 401, error: "Phiên đăng nhập không hợp lệ." };
  }

  let user = await User.findById(uid).lean();
  if (!user) {
    return { ok: false, status: 401, error: "Không tìm thấy người dùng." };
  }
  user = await enforceExpiry(user);
  const discountRate = resolvePlanPerkDiscountRate(user.plan);

  const mentorKey = typeof body.mentorId === "string" ? body.mentorId.trim() : "";
  if (!mentorKey) {
    return { ok: false, status: 400, error: "Thiếu mentorId." };
  }

  if (process.env.NODE_ENV !== "production") {
    await ensureMentorProfilesForAllMentorUsers().catch((e) =>
      console.error("[createBooking] ensureMentorProfilesForAllMentorUsers:", e?.message || e),
    );
  }

  const or = [{ publicId: mentorKey }];
  if (mongoose.isValidObjectId(mentorKey)) or.push({ _id: mentorKey });

  let mentor = await Mentor.findOne({ $or: or }).lean();
  if (!mentor) {
    return { ok: false, status: 404, error: "Không tìm thấy mentor." };
  }
  if (!mentor.userId) {
    return { ok: false, status: 404, error: "Mentor chưa có tài khoản đăng nhập — không thể đặt lịch." };
  }
  if (String(mentor.userId) === uid) {
    return { ok: false, status: 400, error: "Không thể tự đặt lịch với chính mình." };
  }
  const mentorAccount = await User.findById(mentor.userId).select("role isActive email name").lean();
  if (!mentorAccount || mentorAccount.role !== "mentor" || mentorAccount.isActive === false) {
    return { ok: false, status: 404, error: "Mentor không khả dụng để đặt lịch." };
  }
  if (mentor.isActive === false) {
    return {
      ok: false,
      status: 400,
      error: "Mentor đang tạm ngưng. Liên hệ quản trị để kích hoạt.",
    };
  }
  if (mentor.isVerified === false) {
    return {
      ok: false,
      status: 400,
      error: "Mentor chưa được duyệt. Admin cần phê duyệt tại /admin/mentors/pending.",
    };
  }
  if (mentor.lockPending?.requestedAt) {
    return { ok: false, status: 409, error: "Cố vấn đang tạm ngừng nhận học viên mới." };
  }
  // Mentor đã duyệt nhưng còn available=false (đăng ký cũ / chưa sync) — tự bật lại.
  if (mentor.available === false) {
    await Mentor.updateOne({ _id: mentor._id }, { $set: { available: true } });
    mentor = { ...mentor, available: true };
  }

  let mentorshipRequest = null;
  if (body.mentorshipRequestId) {
    try {
      mentorshipRequest = await resolveRequestBooking(uid, body.mentorshipRequestId, mentor);
    } catch (error) {
      return { ok: false, status: error.status || 400, error: error.message };
    }
    // Booking cũ của nhu cầu đã quá hạn chuyển khoản thì hủy trước, để mentee đặt lại giờ khác
    // (không thì index một-booking-mỗi-nhu-cầu báo "Yêu cầu này đã có lịch hẹn").
    for (const stale of await Booking.find({ mentorshipRequestId: mentorshipRequest._id, status: "pending", paymentStatus: "pending" })) {
      await expireBookingTransferIfNeeded(stale);
    }
    body = { ...body, sessionType: mentorshipRequest.sessionType, durationMinutes: 60,
      position: mentorshipRequest.position,
      notes: `Vị trí ứng tuyển: ${mentorshipRequest.position}\nNhu cầu: ${mentorshipRequest.title}\n${mentorshipRequest.description}\nTài liệu riêng tư: /mentor/requests/${mentorshipRequest._id}`,
      cvFile: mentorshipRequest.cvName, jdFile: mentorshipRequest.jdName, cvFileUrl: "", jdFileUrl: "" };
  }

  const timeSlot = String(body.timeSlot ?? body.time ?? "").trim();
  if (!timeSlot || !/^\d{1,2}:\d{2}$/.test(timeSlot)) {
    return { ok: false, status: 400, error: "Thiếu hoặc sai định dạng timeSlot (vd. 09:00)." };
  }
  const [th, tm] = timeSlot.split(":").map(Number);
  const timeNormalized = `${String(th).padStart(2, "0")}:${String(tm || 0).padStart(2, "0")}`;

  const rawDate = typeof body.date === "string" ? body.date.trim() : "";
  if (!rawDate) {
    return { ok: false, status: 400, error: "Thiếu date." };
  }
  const dateNormalized = normalizeBookingDate(rawDate);
  if (!dateNormalized || !/^\d{2}\/\d{2}(\/\d{4})?$/.test(dateNormalized)) {
    return { ok: false, status: 400, error: "Ngày đặt lịch không hợp lệ (dùng DD/MM/YYYY)." };
  }
  const slotClosed = mentorSlotClosedReason(mentor, dateNormalized, timeNormalized);
  if (slotClosed) {
    return { ok: false, status: 400, error: slotClosed };
  }
  const requestedAt = parseBookingDateTime(dateNormalized, timeNormalized);
  if (!requestedAt || Number.isNaN(requestedAt.getTime())) {
    return { ok: false, status: 400, error: "Ngày/giờ đặt lịch không hợp lệ." };
  }
  if (!isBookingSlotInFuture(dateNormalized, timeNormalized)) {
    return { ok: false, status: 400, error: "Không thể đặt lịch trong quá khứ." };
  }

  let sessionType = typeof body.sessionType === "string" ? body.sessionType.trim() : "mock_interview";
  if (!SESSION_TYPES.has(sessionType)) sessionType = "mock_interview";

  let basePrice = Number(mentor.pricePerHour);
  const st = Array.isArray(mentor.sessionTypes)
    ? mentor.sessionTypes.find((x) => x && x.type === sessionType)
    : null;
  if (st && typeof st.price === "number" && st.price > 0) basePrice = st.price;
  // Nhu cầu một buổi: giá là ngân sách mentee đặt và mentor đã đồng ý khi gửi đề nghị (nhu cầu cũ không có ngân sách → giá mentor).
  if (mentorshipRequest) basePrice = requestSessionPrice(mentorshipRequest, mentor);

  // Giá là giá một buổi của loại buổi đó, nên thời lượng cũng lấy theo loại buổi mentor đã khai (mặc định 60 phút),
  // không lấy từ client: trước đây client gửi `durationMinutes` tới 480 phút mà vẫn trả giá một buổi.
  const typeDuration = Math.round(Number(st?.durationMinutes));
  const durationMinutes = Number.isFinite(typeDuration) && typeDuration >= 15 && typeDuration <= 480 ? typeDuration : 60;

  const { rate: platformRate } = resolveBookingPlatformFeeRate(mentor);
  /** VAT tách trong giá hiển thị (mentor.price), không cộng thêm lên số khách CK. */
  const vatRate = parseFeeRate(process.env.BOOKING_VAT_RATE, 0);

  const price = Math.round(basePrice);
  const standardPlatformFee = Math.round(price * platformRate);
  const discountAmount = discountRate > 0 ? Math.round(price * discountRate) : 0;
  const totalAmount = price - discountAmount;
  const vat = vatRate > 0 ? Math.round((price * vatRate) / (1 + vatRate)) : 0;

  let payableAmount = totalAmount;
  let couponDoc = null;
  let couponCode = "";
  let couponDiscountAmount = 0;
  const rawCouponCode = typeof body.couponCode === "string" ? body.couponCode.trim() : "";
  if (rawCouponCode) {
    const couponCheck = await validateCoupon({
      code: rawCouponCode,
      userId: uid,
      type: "booking",
      amount: totalAmount,
    });
    if (!couponCheck.ok) return couponCheck;
    couponDoc = couponCheck.coupon;
    couponCode = couponDoc.code;
    couponDiscountAmount = couponCheck.discountAmount;
    payableAmount = Math.max(0, totalAmount - couponDiscountAmount);
  }
  // Coupon cũng do nền tảng gánh (giống discountAmount của gói Pro/Elite) — trừ luôn vào
  // platformFee để mentorNet = totalAmount - platformFee không đổi bất kể có coupon hay không.
  const platformFee = Math.max(0, standardPlatformFee - discountAmount - couponDiscountAmount);

  // Thiếu JaaS → phòng họp rơi về meet.jit.si (giới hạn ~5 phút embed): không nhận tiền cho buổi
  // mentor 60 phút mà phòng họp không chạy được.
  if (isProduction() && payableAmount > 0 && !isJaasConfigured()) {
    console.warn("[createBooking] Chặn booking trả phí: JAAS_* chưa cấu hình ở production.");
    return {
      ok: false,
      status: 503,
      error: "Hệ thống phòng họp đang bảo trì nên tạm chưa nhận đặt lịch có phí. Vui lòng thử lại sau.",
    };
  }

  const dup = await Booking.findOne({
    mentorId: mentor._id,
    date: dateNormalized,
    timeSlot: timeNormalized,
    status: { $in: ["pending", "confirmed", "in_progress"] },
  });

  if (dup) {
    if (mentorshipRequest && String(dup.mentorshipRequestId || "") !== String(mentorshipRequest._id)) {
      return { ok: false, status: 409, error: "Bạn đã có một lịch hẹn khác ở khung giờ này. Chọn giờ khác hoặc xem Lịch hẹn của tôi." };
    }
    const isDupExpiredTransfer =
      dup.status === "pending" &&
      dup.paymentStatus === "pending" &&
      String(dup.paymentMethod || "").toLowerCase() === "transfer" &&
      isTransferPaymentExpired(dup);

    if (isDupExpiredTransfer) {
      // Booking cũ (của bất kỳ user nào) đã hết hạn thanh toán → expire và giải phóng slot.
      await expireBookingTransferIfNeeded(dup);
      // Tiếp tục tạo booking mới bên dưới.
    } else if (String(dup.userId) === uid && dup.status === "pending" && dup.paymentStatus === "pending") {
      // Chính user này đang đặt lại khung giờ của mình (reload trang Checkout).
      const expired = await expireBookingTransferIfNeeded(dup);
      if (!expired.expired) {
        const clientOrder = extractOrderPart(body.orderNum);
        const oldRef = extractOrderPart(dup.paymentRef);
        let dirty = false;
        if (clientOrder && oldRef !== clientOrder) {
          dup.paymentRef = clientOrder;
          dirty = true;
          // Sync all sibling bookings sharing the old ref so the whole multi-slot group
          // moves to the new orderNum together (C1: prevents paymentRef desync on retry).
          if (oldRef) {
            await Booking.updateMany(
              {
                _id: { $ne: dup._id },
                userId: uid,
                paymentRef: oldRef,
                paymentStatus: "pending",
                status: "pending",
              },
              { $set: { paymentRef: clientOrder } },
            );
          }
        }
        // Áp/đổi mã giảm giá khi user quay lại checkout với coupon mới (Thử lại / regenerate QR).
        if (couponCode && dup.couponCode !== couponCode) {
          // Giữ chỗ mã mới cho đơn này trước khi đổi giá; không giữ được (đang dùng cho đơn khác) thì giữ nguyên đơn.
          const reserved = await reserveCouponUsage(couponDoc._id, uid, {
            referenceModel: "Booking",
            referenceId: dup._id,
            expiresAt: dup.paymentExpiresAt || newPaymentExpiresAt(),
          });
          if (!reserved.ok) return reserved;
          if (dup.couponCode) await releaseCouponReservation(dup.couponCode, uid, dup._id);
          dup.couponCode = couponCode;
          dup.couponDiscountAmount = couponDiscountAmount;
          dup.totalAmount = payableAmount;
          // Coupon do nền tảng gánh — cập nhật lại platformFee cùng lúc, không để mentorNet
          // (totalAmount - platformFee) bị trừ oan phần coupon.
          dup.platformFee = platformFee;
          dirty = true;
        }
        if (dirty) {
          await dup.save();
          if (Number(dup.totalAmount) > 0) {
            const ledgerSync = await recordTransferPending({
              userId: dup.userId,
              type: "booking",
              referenceModel: "Booking",
              referenceId: dup._id,
              amount: dup.totalAmount,
              paymentExpiresAt: dup.paymentExpiresAt,
            });
            if (!ledgerSync.ok && !ledgerSync.idempotent) {
              console.error("[createBooking] ledger resync:", ledgerSync.error);
            }
          }
        }
        // Mã giảm giá chỉ được đánh dấu "đã dùng" khi thanh toán THÀNH CÔNG (xem
        // confirmBankTransferPaymentByAdmin) — không claim ở đây để tránh khóa mã oan
        // nếu đơn này cũng hết hạn sau đó mà chưa từng CK.
        return { ok: true, booking: toPublicBooking(dup, mentor) };
      }
      // Đơn cũ đã hết hạn — tiếp tục tạo booking mới (slot được giải phóng).
    } else {
      return { ok: false, status: 409, error: "Khung giờ này đã được đặt. Chọn giờ khác." };
    }
  }

  // Ứng viên không được có 2 buổi chồng giờ, kể cả với mentor khác (đặt lại đúng slot của mình đã trả về ở trên).
  const candidateConflict = await findCandidateBookingConflict(uid, {
    date: dateNormalized,
    timeSlot: timeNormalized,
    durationMinutes,
  });
  if (candidateConflict) {
    return { ok: false, status: 409, error: candidateConflictMessage(candidateConflict) };
  }

  const creditFromRaw =
    typeof body.applyRebookCreditFromBookingId === "string"
      ? body.applyRebookCreditFromBookingId.trim()
      : typeof body.rebookFromBookingId === "string"
        ? body.rebookFromBookingId.trim()
        : "";
  let rebookCreditSource = null;
  let rebookCreditVndApplied = 0;
  if (creditFromRaw) {
    const creditCheck = await validateRebookCreditApply(uid, creditFromRaw, mentor._id, payableAmount);
    if (!creditCheck.ok) return creditCheck;
    rebookCreditSource = creditCheck.source;
    rebookCreditVndApplied = creditCheck.creditVnd;
  }

  // paymentStatus KHÔNG bao giờ lấy từ body — chỉ rebookCreditSource mới được auto-paid
  // (credit đã được validate đầy đủ ở validateRebookCreditApply).
  let paymentStatus = rebookCreditSource ? "paid" : "pending";

  let status = "pending";
  if (paymentStatus === "paid") {
    status = "confirmed";
  }

  const meetingLink = typeof body.meetingLink === "string" ? body.meetingLink.trim().slice(0, 2000) : "";
  const timezone =
    typeof body.timezone === "string" && body.timezone.trim()
      ? body.timezone.trim()
      : "Asia/Ho_Chi_Minh";

  const paymentRefCandidate =
    typeof body.orderNum === "string"
      ? body.orderNum
      : typeof body.paymentRef === "string"
        ? body.paymentRef
        : "";
  const paymentRef = extractOrderPart(paymentRefCandidate);
  const transferPending =
    paymentStatus === "pending" && mapPaymentMethod(body.paymentMethod ?? body.method) === "transfer";
  const paymentExpiresAt = transferPending ? newPaymentExpiresAt() : undefined;

  // Prevent cross-user paymentRef squatting: reject if another active user already owns this ref.
  // Attacker knowing another user's orderNum could disrupt their SePay auto-confirm flow.
  if (paymentRef && transferPending) {
    const crossUserConflict = await Booking.findOne({
      paymentRef,
      userId: { $ne: uid },
      paymentStatus: "pending",
    })
      .select("_id")
      .lean();
    if (crossUserConflict) {
      return { ok: false, status: 409, error: "Mã đơn hàng không hợp lệ. Vui lòng thử lại với mã khác." };
    }
  }

  // Server-side enforcement of the per-order slot cap.
  const MAX_SLOTS_PER_ORDER = 5;
  if (paymentRef && transferPending) {
    const existingSlotCount = await Booking.countDocuments({
      userId: uid,
      paymentRef,
      paymentStatus: "pending",
      status: "pending",
    });
    if (existingSlotCount >= MAX_SLOTS_PER_ORDER) {
      return {
        ok: false,
        status: 400,
        error: `Tối đa ${MAX_SLOTS_PER_ORDER} buổi trên một đơn đặt lịch.`,
      };
    }
  }

  // `_id` sinh trước để giữ chỗ mã giảm giá / credit đổi mentor TRƯỚC khi tạo booking (atomic), rồi nhả ra
  // nếu tạo lỗi. Trước đây credit chỉ được đánh dấu `consumed` sau khi tạo xong, nên 2 request song song cùng
  // dùng được một credit; mã giảm giá thì không giữ chỗ nên một user mở nhiều đơn cùng mã đều được giảm.
  const bookingId = new mongoose.Types.ObjectId();
  if (couponDoc) {
    const reserved = await reserveCouponUsage(couponDoc._id, uid, {
      referenceModel: "Booking",
      referenceId: bookingId,
      expiresAt: paymentExpiresAt || newPaymentExpiresAt(),
    });
    if (!reserved.ok) return reserved;
  }
  const releaseHolds = async () => {
    if (couponDoc) await releaseCouponReservation(couponDoc.code, uid, bookingId);
    if (rebookCreditSource) {
      await Booking.updateOne(
        { _id: rebookCreditSource._id, rebookCreditStatus: "consumed", rebookCreditUsedOnBookingId: bookingId },
        { $set: { rebookCreditStatus: "available" }, $unset: { rebookCreditUsedOnBookingId: "" } },
      );
    }
  };
  if (rebookCreditSource) {
    const claimed = await Booking.updateOne(
      {
        _id: rebookCreditSource._id,
        userId: uid,
        rebookCreditStatus: "available",
        mentorCancelResolution: "change_mentor",
        paymentStatus: "paid",
      },
      { $set: { rebookCreditStatus: "consumed", rebookCreditUsedOnBookingId: bookingId } },
    );
    if (claimed.modifiedCount !== 1) {
      if (couponDoc) await releaseCouponReservation(couponDoc.code, uid, bookingId);
      return { ok: false, status: 400, error: "Credit đổi mentor đã được dùng hoặc không còn hiệu lực." };
    }
  }

  let doc;
  try {
    doc = await Booking.create({
      _id: bookingId,
      userId: uid,
      mentorId: mentor._id,
      mentorshipRequestId: mentorshipRequest?._id,
      ...prepNoteFromRequest(mentorshipRequest),
      date: dateNormalized,
      timeSlot: timeNormalized,
      durationMinutes,
      timezone,
      sessionType,
      notes: buildNotes(body),
      cvFileName: typeof body.cvFile === "string" ? body.cvFile.trim().slice(0, 500) : "",
      jdFileName: typeof body.jdFile === "string" ? body.jdFile.trim().slice(0, 500) : "",
      cvFileUrl: typeof body.cvFileUrl === "string" ? body.cvFileUrl.trim().slice(0, 2000) : "",
      jdFileUrl: typeof body.jdFileUrl === "string" ? body.jdFileUrl.trim().slice(0, 2000) : "",
      meetingLink,
      status,
      price,
      platformFeeRate: platformRate,
      platformFee,
      vat,
      totalAmount: payableAmount,
      discountRate,
      discountAmount,
      couponCode,
      couponDiscountAmount,
      paymentStatus,
      paymentMethod: rebookCreditSource ? "transfer" : mapPaymentMethod(body.paymentMethod ?? body.method),
      paymentRef,
      paymentExpiresAt,
      paidAt: paymentStatus === "paid" ? new Date() : undefined,
      creditSourceBookingId: rebookCreditSource?._id ?? undefined,
    });
  } catch (createErr) {
    await releaseHolds();
    if (createErr?.code === 11000) {
      const dupField = Object.keys(createErr?.keyPattern || {})[0];
      if (dupField === "mentorshipRequestId") return { ok: false, status: 409, error: "Yêu cầu này đã có lịch hẹn. Xem Lịch hẹn của tôi để tiếp tục thanh toán." };
      if (dupField === "paymentRef") {
        return {
          ok: false,
          status: 409,
          error: "Mã đơn hàng vừa bị trùng với một đơn khác đang chờ CK. Vui lòng thử lại.",
        };
      }
      return { ok: false, status: 409, error: "Khung giờ này vừa được đặt bởi người khác. Chọn giờ khác." };
    }
    throw createErr;
  }

  // Credit đổi mentor = thanh toán ngay (paymentStatus "paid" ngay khi tạo) → claim mã ngay.
  // CK thường: đơn còn "pending", chỉ claim khi thanh toán thành công thật (confirmBankTransferPaymentByAdmin).
  if (couponDoc && doc.paymentStatus === "paid") {
    await claimCouponUsage(couponDoc._id, uid, { referenceModel: "Booking", referenceId: doc._id });
  }

  if (rebookCreditSource) {
    const appliedVnd = Math.round(Number(doc.totalAmount ?? doc.price ?? 0));
    const remainderVnd = Math.max(0, rebookCreditVndApplied - appliedVnd);

    rebookCreditSource.rebookCreditStatus = "consumed";
    rebookCreditSource.rebookCreditUsedOnBookingId = doc._id;
    let remainderSettlement = null;
    if (remainderVnd > 0) {
      remainderSettlement = await applyPartialBankRefundPending(rebookCreditSource, remainderVnd);
    }
    await rebookCreditSource.save();

    const ledgerAmt = appliedVnd;
    if (ledgerAmt > 0) {
      try {
        const pay = new Payment({
          userId: doc.userId,
          type: "booking",
          referenceId: doc._id,
          referenceModel: "Booking",
          amount: ledgerAmt,
          currency: "VND",
          provider: "transfer",
          providerRef: `rebook-credit-${String(doc._id)}`,
          status: "success",
          paidAt: new Date(),
          providerResponse: {
            channel: "rebook_credit",
            sourceBookingId: String(rebookCreditSource._id),
            creditAppliedVnd: rebookCreditVndApplied,
            confirmedAt: new Date().toISOString(),
            note: "Thanh toán bằng credit đổi mentor — không CK thêm",
          },
        });
        await pay.save();
      } catch (e) {
        if (e?.code !== 11000) console.error("[createBooking] rebook credit payment:", e?.message || e);
      }
    }

    if (remainderVnd > 0) {
      await notifyBookingOwner(doc.userId, {
        type: "system",
        title: "Hoàn phần tiền thừa",
        body: `Mentor mới rẻ hơn số đã trả. Còn ${remainderVnd.toLocaleString("vi-VN")}₫ cần hoàn — vui lòng điền STK trên trang buổi cũ (đã hủy).`,
        metadata: {
          bookingId: rebookCreditSource._id,
          actionUrl: `/session/${rebookCreditSource._id}`,
          refundAmountVnd: remainderVnd,
        },
      });
    }

    await notifyMentorPaidBooking(mentor.userId, {
      studentName: user?.name || user?.email || "Học viên",
      date: dateNormalized,
      timeSlot: timeNormalized,
      bookingId: doc._id,
    });

    // Gửi email xác nhận cho mentee và mentor (rebook credit = thanh toán ngay)
    const menteeNameRebook = user?.name || user?.email || "Bạn";
    const menteeEmailRebook = user?.email || "";
    const mentorNameRebook = mentor?.name || "Mentor";
    const mentorEmailRebook = mentorAccount?.email || "";
    if (menteeEmailRebook) {
      sendBookingConfirmedEmailToMentee(menteeEmailRebook, {
        menteeName: menteeNameRebook,
        mentorName: mentorNameRebook,
        sessionType: doc.sessionType,
        date: doc.date,
        timeSlot: doc.timeSlot,
        bookingId: String(doc._id),
      }).catch((e) => console.error("[booking email mentee rebook]", e?.message || e));
    }
    if (mentorEmailRebook) {
      sendBookingConfirmedEmailToMentor(mentorEmailRebook, {
        mentorName: mentorNameRebook,
        menteeName: menteeNameRebook,
        sessionType: doc.sessionType,
        date: doc.date,
        timeSlot: doc.timeSlot,
        bookingId: String(doc._id),
      }).catch((e) => console.error("[booking email mentor rebook]", e?.message || e));
    }

    return {
      ok: true,
      booking: toPublicBooking(doc, mentor),
      rebookCreditApplied: true,
      creditSourceBookingId: String(rebookCreditSource._id),
      creditAppliedVnd: appliedVnd,
      creditRemainderVnd: remainderVnd,
      needRefundDestinationForRemainder: remainderVnd > 0,
    };
  }

  // Nếu user chọn CK, tạo ledger pending ngay (để admin/finance nhìn thấy và đồng bộ về sau)
  if (doc.paymentStatus === "pending" && doc.paymentMethod === "transfer") {
    const ledgerAmt = Math.round(Number(doc.totalAmount ?? doc.price ?? 0));
    if (ledgerAmt > 0) {
      const ledger = await recordTransferPending({
        userId: doc.userId,
        type: "booking",
        referenceModel: "Booking",
        referenceId: doc._id,
        amount: ledgerAmt,
        paymentExpiresAt: doc.paymentExpiresAt,
      });
      if (!ledger.ok && !ledger.idempotent) {
        console.error("[createBooking] ledger:", ledger.error);
      }
    }
  }

  if (doc.paymentStatus === "paid") {
    await notifyMentorPaidBooking(mentor.userId, {
      studentName: user?.name || user?.email || "Học viên",
      date: dateNormalized,
      timeSlot: timeNormalized,
      bookingId: doc._id,
    });
  }

  return {
    ok: true,
    booking: toPublicBooking(doc, mentor),
  };
}

/**
 * @param {object} doc - Mongoose doc hoặc plain (populate mentorId tuỳ chọn)
 * @param {object | null} mentorLean - mentor plain khi create (chưa populate)
 */
export function toPublicBooking(doc, mentorLean) {
  const b = doc.toObject ? doc.toObject() : { ...doc };
  
  // Mentor info extraction
  let m = mentorLean;
  if (!m && b.mentorId && typeof b.mentorId === "object" && ("name" in b.mentorId || "userId" in b.mentorId)) {
    m = b.mentorId;
  }

  const mentorPublicId = m?.publicId ?? (m?._id ? String(m._id) : (typeof b.mentorId === "string" ? b.mentorId : String(b.mentorId || "")));
  
  // Robust mentor email extraction
  let mentorEmail = "";
  if (m?.userId && typeof m.userId === "object" && m.userId.email) {
    mentorEmail = m.userId.email;
  } else if (m?.email) {
    mentorEmail = m.email;
  } else if (m?.userId && typeof m.userId === "string" && m.userId.includes("@")) {
    mentorEmail = m.userId;
  }

  const cust = b.userId && typeof b.userId === "object" && (b.userId.email || b.userId.name) ? b.userId : null;

  return {
    id: String(b._id),
    userId: cust?._id ? String(cust._id) : String(b.userId || ""),
    mentorshipRequestId: b.mentorshipRequestId ? String(b.mentorshipRequestId) : "",
    /** LP-21: buổi lộ trình — trang chấm của mentor đọc để hiện form đạt / chưa đạt. */
    learningPathId: b.learningPathId ? String(b.learningPathId?._id ?? b.learningPathId) : "",
    learningPathSessionId: b.learningPathSessionId ? String(b.learningPathSessionId?._id ?? b.learningPathSessionId) : "",
    customerName: cust?.name || "",
    customerEmail: cust?.email || "",
    customerAvatar: resolveStoredUploadUrl(cust?.avatar || ""),
    mentorId: mentorPublicId,
    mentorName: m?.name ?? "",
    mentorTitle: m?.title ?? "",
    mentorCompany: m?.company ?? "",
    mentorAvatar: resolveStoredUploadUrl(m?.avatar ?? ""),
    mentorEmail: mentorEmail,
    date: b.date,
    timeSlot: b.timeSlot,
    durationMinutes: b.durationMinutes,
    staleFlaggedAt: b.staleFlaggedAt || null,
    timezone: b.timezone,
    sessionType: b.sessionType,
    notes: b.notes,
    cvFileName: b.cvFileName ?? "",
    jdFileName: b.jdFileName ?? "",
    cvFileUrl: cvAttachmentFileUrl(b.cvFileUrl ?? ""),
    jdFileUrl: cvAttachmentFileUrl(b.jdFileUrl ?? ""),
    mentorNotes: b.mentorNotes ?? "",
    mentorPrepNote: b.mentorPrepNote ?? "",
    mentorPrepNoteUpdatedAt: b.mentorPrepNoteUpdatedAt || null,
    reviewId: b.reviewId ? String(b.reviewId) : "",
    meetingLink: b.meetingLink ?? "",
    status: b.status,
    price: b.price,
    platformFeeRate: b.platformFeeRate ?? null,
    platformFee: b.platformFee,
    vat: b.vat,
    totalAmount: b.totalAmount,
    discountRate: b.discountRate ?? 0,
    discountAmount: b.discountAmount ?? 0,
    paymentStatus: b.paymentStatus,
    paymentMethod: b.paymentMethod,
    paymentRef: b.paymentRef ?? "",
    paymentExpiresAt: b.paymentExpiresAt ?? null,
    transferSubmittedAt: b.transferSubmittedAt ?? null,
    transferConfirmedAt: b.transferConfirmedAt ?? null,
    transferConfirmedBy: b.transferConfirmedBy ? String(b.transferConfirmedBy) : "",
    transferForceConfirm: Boolean(b.transferForceConfirm),
    transferForceNote: b.transferForceNote ?? "",
    rescheduleHistory: Array.isArray(b.rescheduleHistory) ? b.rescheduleHistory : [],
    cancelReason: b.cancelReason ?? "",
    cancelledBy: b.cancelledBy ?? "",
    cancelledAt: b.cancelledAt,
    mentorCancelResolution: b.mentorCancelResolution ?? "",
    mentorCancelResolutionAt: b.mentorCancelResolutionAt ?? null,
    rebookCreditVnd: b.rebookCreditVnd ?? null,
    rebookCreditStatus: b.rebookCreditStatus ?? "",
    rebookCreditUsedOnBookingId: b.rebookCreditUsedOnBookingId ? String(b.rebookCreditUsedOnBookingId) : "",
    rebookCreditRemainderVnd: b.rebookCreditRemainderVnd ?? null,
    creditSourceBookingId: b.creditSourceBookingId ? String(b.creditSourceBookingId) : "",
    cancelRefundAmountVnd: b.cancelRefundAmountVnd ?? null,
    cancelRetainedAmountVnd: b.cancelRetainedAmountVnd ?? null,
    cancelRefundPercent: b.cancelRefundPercent ?? null,
    refundReceiveBankName: b.refundReceiveBankName ?? "",
    refundReceiveAccountNumber: b.refundReceiveAccountNumber ?? "",
    refundReceiveAccountHolder: b.refundReceiveAccountHolder ?? "",
    refundCompletedAt: b.refundCompletedAt ?? null,
    mentorCheckInAt: b.mentorCheckInAt ?? null,
    mentorCheckInImageUrl: resolveStoredUploadUrl(b.mentorCheckInImageUrl ?? ""),
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

/**
 * Admin xác nhận đã CK hoàn cho HV (sau khi user hủy → refund_pending).
 */
export async function confirmBankRefundByAdmin(bookingId, options = {}) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  if (!mongoose.isValidObjectId(bookingId)) {
    return { ok: false, status: 400, error: "id booking không hợp lệ." };
  }

  const existing = await Booking.findById(bookingId).lean();
  if (!existing) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  const pst0 = String(existing.paymentStatus || "").toLowerCase();
  if (pst0 === "refunded" || pst0 === "partial_refund" || existing.refundCompletedAt) {
    return { ok: false, status: 400, error: "Booking đã được đánh dấu hoàn tiền xong." };
  }
  if (pst0 !== "refund_pending") {
    return { ok: false, status: 400, error: "Booking không ở trạng thái chờ hoàn tiền." };
  }

  const refundVnd = Math.round(Number(existing.cancelRefundAmountVnd || 0));
  if (refundVnd <= 0) {
    return { ok: false, status: 400, error: "Không có số tiền hoàn trên booking." };
  }
  // A-03: admin chỉ ghi "đã hoàn" sau khi chuyển vào tài khoản học viên khai báo; chưa có thì chưa có chỗ để chuyển.
  if (!isValidRefundDestination({
    bank: String(existing.refundReceiveBankName || ""),
    acct: String(existing.refundReceiveAccountNumber || ""),
    holder: String(existing.refundReceiveAccountHolder || ""),
  })) {
    return { ok: false, status: 409, error: "Học viên chưa khai báo tài khoản nhận hoàn. Chờ học viên điền trên trang buổi hẹn rồi mới chuyển." };
  }

  const payRow = await Payment.findOne({
    type: "booking",
    referenceModel: "Booking",
    referenceId: existing._id,
    provider: "transfer",
  }).sort({ createdAt: -1 });

  if (!payRow) {
    return { ok: false, status: 400, error: "Không tìm thấy giao dịch thanh toán để đối soát hoàn." };
  }

  const paySt0 = String(payRow.status || "");
  if (paySt0 === "refunded" || paySt0 === "partial_refund") {
    return { ok: false, status: 400, error: "Giao dịch đã được đánh dấu hoàn tiền." };
  }
  if (paySt0 !== "refund_pending") {
    return { ok: false, status: 400, error: "Giao dịch không ở trạng thái chờ hoàn." };
  }

  const ledgerAmount = Math.round(Number(payRow.amount) || existing.totalAmount || existing.price || 0);
  const retained = Math.round(Number(existing.cancelRetainedAmountVnd || 0));
  const isFull = refundVnd >= ledgerAmount || retained <= 0;
  const nextBookingPayStatus = isFull ? "refunded" : "partial_refund";
  const nextPayStatus = isFull ? "refunded" : "partial_refund";
  const now = new Date();
  const adminId =
    options?.adminUserId && mongoose.isValidObjectId(String(options.adminUserId))
      ? options.adminUserId
      : undefined;

  const updatedPay = await Payment.findOneAndUpdate(
    { _id: payRow._id, status: "refund_pending" },
    {
      $set: {
        refundAmount: refundVnd,
        refundedAt: now,
        status: nextPayStatus,
        providerResponse: {
          ...(payRow.providerResponse && typeof payRow.providerResponse === "object"
            ? payRow.providerResponse
            : {}),
          adminRefundConfirmedAt: now.toISOString(),
          adminRefundConfirmedBy: String(options?.adminUserId || ""),
        },
      },
    },
    { new: true },
  );
  if (!updatedPay) {
    return { ok: false, status: 409, error: "Hoàn tiền đã được xác nhận hoặc giao dịch không còn chờ hoàn." };
  }

  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, paymentStatus: "refund_pending" },
    {
      $set: {
        paymentStatus: nextBookingPayStatus,
        refundCompletedAt: now,
        refundCompletedBy: adminId,
      },
    },
    { new: true },
  );
  if (!booking) {
    await Payment.updateOne(
      { _id: payRow._id },
      { $set: { status: "refund_pending", refundedAt: null } },
    );
    const again = await Booking.findById(bookingId).lean();
    if (
      again &&
      (again.refundCompletedAt ||
        ["refunded", "partial_refund"].includes(String(again.paymentStatus || "").toLowerCase()))
    ) {
      return { ok: false, status: 400, error: "Booking đã được đánh dấu hoàn tiền xong." };
    }
    return { ok: false, status: 409, error: "Hoàn tiền đã được xác nhận hoặc không thể cập nhật booking." };
  }

  await notifyBookingOwner(booking.userId, {
    type: "system",
    title: "Đã hoàn tiền",
    body: `Admin đã xác nhận chuyển khoản hoàn ${refundVnd.toLocaleString("vi-VN")}₫ cho lịch hẹn đã hủy.`,
    metadata: { bookingId: String(booking._id), refundAmountVnd: refundVnd },
  });

  const populated = await Booking.findById(bookingId)
    .populate({ path: "mentorId", select: "name title company avatar publicId" })
    .populate({ path: "userId", select: "name email avatar" });

  return { ok: true, booking: toPublicBooking(populated) };
}

function bookingQueryForUser(rawId) {
  const id = typeof rawId === "string" ? rawId.trim() : "";
  if (!id) return null;
  if (mongoose.isValidObjectId(id)) return { _id: id };
  return { paymentRef: id };
}

async function getMentorByUserId(userId) {
  const uid = String(userId ?? "").trim();
  if (!mongoose.isValidObjectId(uid)) return null;
  return Mentor.findOne({ userId: uid }).lean();
}

export async function listMyBookings(userId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId).trim();
  if (!mongoose.isValidObjectId(uid)) return { ok: false, status: 401, error: "Phiên đăng nhập không hợp lệ." };

  const rows = await Booking.find({ userId: uid })
    .sort({ createdAt: -1 })
    .populate({ path: "userId", select: "name email avatar" })
    .populate({ 
      path: "mentorId", 
      select: "name title company avatar publicId userId",
      populate: { path: "userId", select: "email" }
    })
    .lean();


  return { ok: true, bookings: rows.map((row) => toPublicBooking(row)) };
}

export async function listMentorBookings(mentorUserId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) {
    return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  }
  const rows = await Booking.find({ mentorId: mentor._id })
    .sort({ createdAt: -1 })
    .populate({ 
      path: "mentorId", 
      select: "name title company avatar publicId userId",
      populate: { path: "userId", select: "email" }
    })
    .populate({ path: "userId", select: "name email avatar" })
    .lean();

  const bookingIds = rows.map((r) => r._id).filter(Boolean);
  const reviewRows =
    bookingIds.length > 0
      ? await Review.find({
          bookingId: { $in: bookingIds },
          targetType: "mentor",
          isVisible: { $ne: false },
        })
          .select("bookingId rating comment")
          .lean()
      : [];
  const reviewByBookingId = new Map(
    reviewRows.map((r) => [String(r.bookingId), r]),
  );

  return {
    ok: true,
    bookings: rows.map((row) => {
      const booking = toPublicBooking(row);
      const rev = reviewByBookingId.get(String(row._id));
      if (rev) {
        booking.menteeRating = Number(rev.rating || 0);
        booking.reviewComment = String(rev.comment || "").trim();
      }
      return booking;
    }),
  };
}

const ACTIVE_SESSION_STATUSES = ["confirmed", "in_progress"];

/**
 * Đánh dấu buổi hoàn thành (ghi tiền mentor sau đó) chỉ khi không có báo vắng đang mở.
 * Kiểm tra báo vắng và đổi trạng thái trong cùng transaction; `openNoShowDispute` cũng ghi vào booking trong
 * transaction của nó, nên hai thao tác chạy cùng lúc va nhau ở booking: một bên thắng, bên kia chạy lại và thấy kết quả.
 * Trước đây kiểm tra rồi mới lưu: học viên báo vắng đúng lúc đó thì buổi vẫn "hoàn thành" kèm tranh chấp mở.
 * Mongo không hỗ trợ transaction (standalone, dev) thì chạy tuần tự như cũ.
 */
async function markBookingCompletedUnlessDisputed(bookingId) {
  const completedAt = new Date();
  return runInTransaction(async (session) => {
    const open = await Report.countDocuments({
      targetType: "booking",
      targetId: bookingId,
      reason: "no_show",
      status: { $in: OPEN_REPORT_STATUSES },
    }).session(session);
    if (open > 0) return { ok: false, reason: "disputed" };
    const res = await Booking.updateOne(
      { _id: bookingId, status: { $in: ACTIVE_SESSION_STATUSES } },
      { $set: { status: "completed", completedAt } },
      { session },
    );
    return res.modifiedCount === 1 ? { ok: true, completedAt } : { ok: false, reason: "changed" };
  });
}

/**
 * Tự đánh dấu completed nếu đã qua giờ kết thúc + grace (mặc định 24 giờ, A-03) và vẫn confirmed/in_progress.
 * Buổi lộ trình và buổi đánh giá 0đ không tự chốt: kết quả buổi do cố vấn ghi (`recordLearningPathSessionOutcome`).
 */
async function maybeAutoCompleteStaleBooking(bookingDoc, { graceMinutesAfterEnd = AUTO_COMPLETE_GRACE_MINUTES } = {}) {
  if (!bookingDoc) return false;
  if (!["confirmed", "in_progress"].includes(String(bookingDoc.status || ""))) return false;
  if (String(bookingDoc.paymentStatus || "").toLowerCase() !== "paid") return false;
  if (isLearningPathOrAssessmentBooking(bookingDoc)) return false;
  if (!isBookingPastAutoCompleteGrace(bookingDoc, { graceMinutesAfterEnd })) return false;
  // Tự hoàn thành = ghi tiền cho mentor, nên cần cùng bằng chứng như khi mentor tự bấm hoàn thành: đã check-in.
  // Trước đây chỉ cần ai đó mở trang buổi sau giờ kết thúc là mentor vắng mặt vẫn được ghi tiền. Không check-in
  // thì để nguyên: `bookingStaleSweepJob` gắn cờ cho Admin, học viên vẫn báo no-show được.
  if (!bookingDoc.mentorCheckInAt) return false;
  const marked = await markBookingCompletedUnlessDisputed(bookingDoc._id);
  if (!marked.ok) return false;
  bookingDoc.status = "completed";
  bookingDoc.completedAt = marked.completedAt;

  const credit = await tryCreditMentorForCompletedBooking(bookingDoc._id);
  if (!credit.ok) {
    console.error("[maybeAutoCompleteStaleBooking] mentor earnings:", credit.error || credit);
  }
  return true;
}

export async function getMyBooking(userId, rawId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId).trim();
  const q = bookingQueryForUser(rawId);
  if (!q) return { ok: false, status: 400, error: "Thiếu id booking." };

  const row = await Booking.findOne({ userId: uid, ...q })
    .populate({ path: "userId", select: "name email avatar" })
    .populate({
      path: "mentorId",
      select: "name title company avatar publicId userId",
      populate: { path: "userId", select: "email" },
    });

  if (!row) return { ok: false, status: 404, error: "Không tìm thấy booking." };
  await maybeAutoCompleteStaleBooking(row);
  return { ok: true, booking: toPublicBooking(row.toObject()) };
}

export async function getMentorBooking(mentorUserId, rawId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  const row = await Booking.findOne({ _id: rawId, mentorId: mentor._id })
    .populate({ path: "userId", select: "name email avatar" })
    .populate({
      path: "mentorId",
      select: "name title company avatar publicId userId",
      populate: { path: "userId", select: "email" },
    });

  if (!row) return { ok: false, status: 404, error: "Không tìm thấy booking." };
  await maybeAutoCompleteStaleBooking(row);
  const booking = toPublicBooking(row.toObject());
  const review = await Review.findOne({
    bookingId: row._id,
    targetType: "mentor",
    isVisible: { $ne: false },
  })
    .select("rating comment")
    .lean();
  if (review) {
    booking.menteeRating = Number(review.rating || 0);
    booking.reviewComment = String(review.comment || "").trim();
  }
  booking.mentorSessionCapture = sanitizeSessionCapture(row.mentorSessionCapture);
  return { ok: true, booking };
}

/**
 * Khách xác nhận đã chuyển khoản. `reference` tuỳ chọn (FT…); có thể gửi trùng mã đơn (nội dung QR) — không lưu trùng lặp trong paymentRef.
 */
export async function submitBankTransferReference(userId, rawId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId).trim();
  if (!mongoose.isValidObjectId(uid)) return { ok: false, status: 401, error: "Phiên đăng nhập không hợp lệ." };
  const q = bookingQueryForUser(rawId);
  if (!q) return { ok: false, status: 400, error: "Thiếu id booking." };

  const refRaw = String(body?.reference ?? body?.transferReference ?? "").trim();

  const booking = await Booking.findOne({ userId: uid, ...q });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };
  if (booking.paymentMethod !== "transfer") {
    return { ok: false, status: 400, error: "Booking này không dùng hình thức chuyển khoản." };
  }
  if (booking.paymentStatus !== "pending") {
    return { ok: false, status: 400, error: "Thanh toán đã được xử lý." };
  }

  // Chuẩn mới: mỗi giao dịch chỉ giữ một nội dung chuyển khoản duy nhất (mã đơn gốc).
  const orderPart = extractOrderPart(booking.paymentRef) || extractOrderPart(refRaw) || String(booking._id).slice(-8);
  booking.paymentRef = orderPart.slice(0, 120);
  booking.transferSubmittedAt = new Date();
  await booking.save();

  // Đồng bộ ledger (payments) để admin/finance không phải nhìn 2 nguồn.
  // Nếu chưa có pending vì data cũ, cố gắng tạo lại rồi mới cập nhật metadata.
  const ledgerAmt = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
  if (ledgerAmt > 0) {
    const ensure = await recordTransferPending({
      userId: booking.userId,
      type: "booking",
      referenceModel: "Booking",
      referenceId: booking._id,
      amount: ledgerAmt,
    });
    if (!ensure.ok && !ensure.idempotent) {
      console.error("[submitBankTransferReference] ensure ledger:", ensure.error);
    } else {
      const meta = await recordTransferSubmitted({
        userId: booking.userId,
        type: "booking",
        referenceId: booking._id,
        paymentRef: booking.paymentRef,
        submittedAt: booking.transferSubmittedAt,
      });
      if (!meta.ok) {
        console.error("[submitBankTransferReference] ledger meta:", meta.error);
      }
    }
  }

  await booking.populate({ path: "userId", select: "name email avatar" });
  const mentor = await Mentor.findById(booking.mentorId).select("name title company avatar publicId").lean();
  return { ok: true, booking: toPublicBooking(booking, mentor) };
}

/**
 * Admin xác nhận đã nhận tiền CK — giống thanh toán thành công qua cổng.
 */
export async function confirmBankTransferPaymentByAdmin(bookingId, options = {}) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  if (!mongoose.isValidObjectId(bookingId)) {
    return { ok: false, status: 400, error: "id booking không hợp lệ." };
  }
  const force = Boolean(options?.force);
  const forceNote = String(options?.forceNote || "").trim();
  if (force && forceNote.length < 3) {
    return { ok: false, status: 400, error: "Xác nhận ngoại lệ cần lý do rõ ràng (ít nhất 3 ký tự)." };
  }

  let claimInfo = null;
  try {
    await runInTransaction(async (session) => {
      const booking = await Booking.findById(bookingId).session(session);
      if (!booking) throw new Error("ERR_404");
      if (booking.paymentMethod !== "transfer") throw new Error("ERR_METHOD");
      if (booking.paymentStatus === "paid") throw new Error("ERR_ALREADY_PAID");
      if (booking.paymentStatus !== "pending") throw new Error("ERR_STATUS");
      if (!force && !booking.transferSubmittedAt) throw new Error("ERR_NO_SUBMIT");

      const ledgerAmt = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
      if (ledgerAmt > 0) {
        const ledger = await recordAdminTransferSuccess({
          userId: booking.userId,
          type: "booking",
          referenceModel: "Booking",
          referenceId: booking._id,
          amount: ledgerAmt,
          adminUserId: options?.adminUserId || "",
          forceConfirm: force,
          forceNote,
          session,
        });
        if (!ledger.ok && !ledger.idempotent) {
          throw new Error(`ERR_LEDGER:${ledger.error || "unknown"}`);
        }
      }

      booking.paymentStatus = "paid";
      booking.status = "confirmed";
      booking.paidAt = new Date();
      booking.transferConfirmedAt = booking.paidAt;
      booking.transferConfirmedBy =
        options?.adminUserId && mongoose.isValidObjectId(String(options.adminUserId)) ? options.adminUserId : undefined;
      booking.transferForceConfirm = force;
      booking.transferForceNote = force ? forceNote.slice(0, 500) : "";
      await booking.save({ session });

      if (booking.couponCode) {
        claimInfo = { code: booking.couponCode, userId: booking.userId, referenceId: booking._id };
      }
    });
    if (claimInfo) {
      await claimCouponUsageByCode(claimInfo.code, claimInfo.userId, {
        referenceModel: "Booking",
        referenceId: claimInfo.referenceId,
      });
    }
  } catch (error) {
    const msg = String(error?.message || "");
    if (msg === "ERR_404") return { ok: false, status: 404, error: "Không tìm thấy booking." };
    if (msg === "ERR_METHOD") return { ok: false, status: 400, error: "Chỉ áp dụng cho booking thanh toán chuyển khoản." };
    if (msg === "ERR_ALREADY_PAID") return { ok: false, status: 400, error: "Booking đã được đánh dấu đã thanh toán." };
    if (msg === "ERR_STATUS") return { ok: false, status: 400, error: "Trạng thái thanh toán không cho phép xác nhận." };
    if (msg === "ERR_NO_SUBMIT") {
      return {
        ok: false,
        status: 400,
        error:
          "Cần gửi force: true khi admin xác nhận thủ công (không bắt học viên bấm «đã chuyển khoản» trong app).",
      };
    }
    if (msg.startsWith("ERR_LEDGER:")) {
      console.error("[confirmBankTransferPaymentByAdmin]", msg);
      return { ok: false, status: 500, error: "Không thể ghi nhận giao dịch thanh toán. Vui lòng thử lại." };
    }
    console.error("[confirmBankTransferPaymentByAdmin]", error?.message || error);
    return { ok: false, status: 500, error: "Không thể xác nhận thanh toán lúc này." };
  }

  // Auto-confirm sibling bookings sharing the same paymentRef (multi-slot order).
  // _skipSiblingConfirm prevents infinite recursion when called for siblings.
  let confirmedSiblingCount = 0;
  if (!options?._skipSiblingConfirm) {
    const primary = await Booking.findById(bookingId).select("paymentRef userId mentorId").lean();
    const ref = String(primary?.paymentRef || "").trim();
    if (ref) {
      const siblings = await Booking.find({
        _id: { $ne: bookingId },
        userId: primary.userId,
        mentorId: primary.mentorId,
        paymentRef: ref,
        paymentStatus: "pending",
        paymentMethod: "transfer",
      }).select("_id").lean();

      for (const sib of siblings) {
        const sibResult = await confirmBankTransferPaymentByAdmin(String(sib._id), {
          ...options,
          force: true,
          forceNote: options?.forceNote || "Auto-confirmed: cùng đơn đặt nhiều slot",
          _skipSiblingConfirm: true,
        });
        if (sibResult.ok) {
          confirmedSiblingCount++;
        } else if (String(sibResult.error || "").includes("đã thanh toán")) {
          // Idempotent — already paid (concurrent confirm), count as success.
          confirmedSiblingCount++;
        } else {
          console.warn(`[confirmBankTransferPaymentByAdmin] sibling ${sib._id} failed:`, sibResult.error);
        }
      }
    }
  }

  const booking = await Booking.findById(bookingId)
    .populate({ 
      path: "mentorId", 
      select: "name title company avatar publicId userId",
      populate: { path: "userId", select: "email" }
    })
    .populate({ path: "userId", select: "name email avatar" });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  const mentorUid =
    booking.mentorId?.userId?._id || booking.mentorId?.userId;
  const studentName =
    booking.userId?.name || booking.userId?.email || "Học viên";
  if (mentorUid) {
    await notifyMentorPaidBooking(mentorUid, {
      studentName,
      date: booking.date,
      timeSlot: booking.timeSlot,
      bookingId: booking._id,
    });
  }

  // Sibling auto-confirms (called with _skipSiblingConfirm=true) skip individual emails —
  // the primary booking already sends a consolidated notification (E3).
  if (!options?._skipSiblingConfirm) {
    const menteeEmail = booking.userId?.email || "";
    const menteeName = booking.userId?.name || booking.userId?.email || "Bạn";
    const mentorName = booking.mentorId?.name || "Mentor";
    const mentorEmail = booking.mentorId?.userId?.email || "";
    const bookingIdStr = String(booking._id);

    if (menteeEmail) {
      sendBookingConfirmedEmailToMentee(menteeEmail, {
        menteeName,
        mentorName,
        sessionType: booking.sessionType,
        date: booking.date,
        timeSlot: booking.timeSlot,
        bookingId: bookingIdStr,
      }).catch((e) => console.error("[booking email mentee transfer]", e?.message || e));
    }
    if (mentorEmail) {
      sendBookingConfirmedEmailToMentor(mentorEmail, {
        mentorName,
        menteeName,
        sessionType: booking.sessionType,
        date: booking.date,
        timeSlot: booking.timeSlot,
        bookingId: bookingIdStr,
      }).catch((e) => console.error("[booking email mentor transfer]", e?.message || e));
    }
  }

  return { ok: true, booking: toPublicBooking(booking), confirmedCount: 1 + confirmedSiblingCount };
}

export async function confirmMentorBooking(mentorUserId, rawId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  const booking = await Booking.findOne({ _id: rawId, mentorId: mentor._id });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  if (["cancelled", "completed", "no_show"].includes(booking.status)) {
    return { ok: false, status: 400, error: "Không thể xác nhận booking ở trạng thái này." };
  }
  if (booking.status === "confirmed" || booking.status === "in_progress") {
    await booking.populate([
      { path: "userId", select: "name email avatar" },
      { path: "mentorId", select: "name title company avatar publicId userId", populate: { path: "userId", select: "email" } }
    ]);
    return { ok: true, booking: toPublicBooking(booking) };

  }
  if (booking.status !== "pending") {
    return { ok: false, status: 400, error: "Chỉ xác nhận khi booking đang chờ duyệt (pending)." };
  }

  const payGate = assertBookingPaidBeforeActiveStatus(booking, "confirmed");
  if (!payGate.ok) return payGate;

  booking.status = "confirmed";
  await booking.save();
  await booking.populate([
    { path: "userId", select: "name email avatar" },
    { path: "mentorId", select: "name title company avatar publicId userId", populate: { path: "userId", select: "email" } }
  ]);
  return { ok: true, booking: toPublicBooking(booking) };

}

export async function completeMentorBooking(mentorUserId, rawId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  const booking = await Booking.findOne({ _id: rawId, mentorId: mentor._id });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  if (["cancelled", "completed", "no_show"].includes(booking.status)) {
    return { ok: false, status: 400, error: "Không thể hoàn thành booking ở trạng thái này." };
  }
  if (!["confirmed", "in_progress"].includes(booking.status)) {
    return {
      ok: false,
      status: 400,
      error: "Chỉ đánh dấu hoàn thành khi booking đã xác nhận hoặc đang diễn ra.",
    };
  }
  if (!isBookingAtOrPastStart(booking)) {
    return {
      ok: false,
      status: 400,
      error: "Chưa tới giờ bắt đầu buổi học. Bạn có thể vào phòng trước nhưng chỉ kết thúc sau khi buổi đã bắt đầu.",
    };
  }
  // Cùng grace period với báo no-show của học viên (15') — tránh mentor "chốt" completed
  // trước khi học viên kịp báo no-show nếu mentor không thực sự tham gia.
  const startAt = parseBookingDateTime(booking.date, booking.timeSlot);
  const completeGraceMs = 15 * 60 * 1000;
  if (startAt && Number.isFinite(startAt.getTime()) && startAt.getTime() + completeGraceMs > Date.now()) {
    return {
      ok: false,
      status: 400,
      error: "Chỉ đánh dấu hoàn thành sau khi buổi đã bắt đầu tối thiểu 15 phút.",
    };
  }
  // Hoàn thành = mentor được ghi tiền: phải có check-in webcam (bằng chứng mentor có mặt). Phòng họp đã bắt check-in
  // trước khi vào, nhưng trang chi tiết buổi gọi thẳng API này nên trước đây hoàn thành được mà không check-in.
  if (!booking.mentorCheckInAt) {
    return {
      ok: false,
      status: 400,
      error: "Bạn chưa check-in cho buổi này. Vào phòng họp, chụp ảnh check-in rồi mới đánh dấu hoàn thành.",
    };
  }
  if (await hasOpenNoShowDispute(booking._id)) {
    return {
      ok: false,
      status: 409,
      error: "Học viên đã báo bạn vắng mặt ở buổi này. Admin đang xem xét nên chưa đánh dấu hoàn thành được.",
    };
  }

  const marked = await markBookingCompletedUnlessDisputed(booking._id);
  if (!marked.ok) {
    return marked.reason === "disputed"
      ? { ok: false, status: 409, error: "Học viên đã báo bạn vắng mặt ở buổi này. Admin đang xem xét nên chưa đánh dấu hoàn thành được." }
      : { ok: false, status: 409, error: "Lịch hẹn vừa đổi trạng thái. Vui lòng tải lại trang." };
  }
  booking.status = "completed";
  booking.completedAt = marked.completedAt;

  await promoteSessionCaptureToKnowledge(booking, mentor._id, mentorUserId);

  const credit = await tryCreditMentorForCompletedBooking(booking._id);
  if (!credit.ok) {
    console.error("[completeMentorBooking] mentor earnings:", credit.error || credit);
  } else if (credit.credited > 0) {
    await notifyMentorBooking(mentorUserId, "payout_update", {
      type: "payment_success",
      title: "Đã ghi nhận thu nhập buổi mentor",
      body: `+${Math.round(credit.credited).toLocaleString("vi-VN")}₫ vào số dư đang giữ, chuyển sang số dư khả dụng (rút được) sau ${EARNINGS_HOLD_DAYS} ngày nếu buổi không có khiếu nại.`,
      metadata: {
        bookingId: booking._id,
        actionUrl: "/mentor/finance",
      },
    });
  }

  await booking.populate([
    { path: "userId", select: "name email avatar" },
    { path: "mentorId", select: "name title company avatar publicId userId", populate: { path: "userId", select: "email" } }
  ]);
  return { ok: true, booking: toPublicBooking(booking) };
}

const SESSION_TYPE_LABELS = {
  mock_interview: "Phỏng vấn giả định",
  cv_review: "Review CV",
  career_consulting: "Tư vấn nghề nghiệp",
  custom: "Buổi coaching",
};

function cleanCaptureList(arr, max = 40) {
  return Array.isArray(arr) ? arr.map((s) => String(s).trim()).filter(Boolean).slice(0, max) : [];
}

function sanitizeSessionCapture(raw) {
  if (!raw || typeof raw !== "object") {
    return { transcript: "", questionsAsked: [], commonMistakes: [], keyInsights: [], updatedAt: null };
  }
  return {
    transcript: String(raw.transcript || "").trim().slice(0, 12000),
    questionsAsked: cleanCaptureList(raw.questionsAsked),
    commonMistakes: cleanCaptureList(raw.commonMistakes),
    keyInsights: cleanCaptureList(raw.keyInsights),
    updatedAt: raw.updatedAt ?? null,
  };
}

function extractQuestionsFromTranscript(transcript) {
  const text = String(transcript || "").trim();
  if (!text) return [];
  const sentences = text.split(/(?<=[.!?…])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const questions = sentences.filter((s) => s.includes("?") || /^(hãy|em|bạn|cho|kể|mô tả|nói|giải thích)/i.test(s));
  return [...new Set(questions.map((s) => s.slice(0, 500)))].slice(0, 20);
}

async function promoteSessionCaptureToKnowledge(booking, mentorId, mentorUserId) {
  const cap = sanitizeSessionCapture(booking.mentorSessionCapture);
  const transcript = cap.transcript;
  const questions = cap.questionsAsked.length ? cap.questionsAsked : extractQuestionsFromTranscript(transcript);
  const hasContent =
    transcript || questions.length || cap.commonMistakes.length || cap.keyInsights.length;
  if (!hasContent) return;

  await MentorKnowledge.findOneAndUpdate(
    { bookingId: booking._id },
    {
      $set: {
        bookingId: booking._id,
        mentorId,
        mentorUserId,
        menteeRole: SESSION_TYPE_LABELS[booking.sessionType] || String(booking.sessionType || ""),
        field: "",
        questionsAsked: questions,
        commonMistakes: cap.commonMistakes,
        keyInsights: cap.keyInsights,
        fullAdvice: transcript,
      },
    },
    { upsert: true, new: true },
  );
}

/** Lưu nháp ghi chú live trong buổi (không gửi email cho học viên). */
export async function saveMentorSessionCapture(mentorUserId, rawId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  const booking = await Booking.findOne({ _id: rawId, mentorId: mentor._id });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };
  if (!["confirmed", "in_progress"].includes(booking.status)) {
    return { ok: false, status: 400, error: "Chỉ lưu ghi chú khi buổi đang diễn ra." };
  }

  booking.mentorSessionCapture = {
    ...sanitizeSessionCapture(body),
    updatedAt: new Date(),
  };
  await booking.save();
  return { ok: true, capture: sanitizeSessionCapture(booking.mentorSessionCapture) };
}

function meetingEntryBlockedReason(booking, { asMentor = false } = {}) {
  const st = String(booking?.status || "").toLowerCase();
  const pst = String(booking?.paymentStatus || "").toLowerCase();
  if (["cancelled", "completed", "no_show"].includes(st)) {
    return "Buổi hẹn đã kết thúc hoặc đã bị hủy.";
  }
  if (!["confirmed", "in_progress"].includes(st)) {
    if (asMentor && st === "pending" && pst === "paid") return "";
    if (asMentor && st === "pending") {
      return "Học viên chưa hoàn tất thanh toán. Bạn có thể vào phòng sau khi đơn được thanh toán (admin xác nhận CK).";
    }
    if (asMentor) return "Buổi hẹn chưa sẵn sàng. Kiểm tra trạng thái trong Lịch mentor.";
    return pst === "paid"
      ? "Chờ mentor xác nhận buổi hẹn trước khi vào phòng."
      : "Buổi hẹn chưa được xác nhận. Hoàn tất thanh toán hoặc chờ mentor xác nhận.";
  }
  if (pst !== "paid") {
    return asMentor ? "Học viên chưa thanh toán buổi này." : "Buổi hẹn chưa được thanh toán.";
  }
  return "";
}

/** Mentor: tự xác nhận buổi pending (đã thanh toán) trước khi vào phòng / check-in. */
async function prepareBookingForMeetingEntry(booking, { asMentor = false } = {}) {
  if (!booking || !asMentor) return { ok: true };
  const st = String(booking.status || "").toLowerCase();
  if (["confirmed", "in_progress"].includes(st)) return { ok: true };
  if (st !== "pending") {
    const err = meetingEntryBlockedReason(booking, { asMentor: true });
    return err ? { ok: false, status: 400, error: err } : { ok: true };
  }
  const payGate = assertBookingPaidBeforeActiveStatus(booking, "confirmed");
  if (!payGate.ok) {
    return {
      ok: false,
      status: payGate.status || 400,
      error: "Học viên chưa hoàn tất thanh toán. Bạn có thể vào phòng sau khi đơn được thanh toán (admin xác nhận CK).",
    };
  }
  booking.status = "confirmed";
  await booking.save();
  return { ok: true };
}

/** Vào phòng Jitsi — đánh dấu `in_progress` (idempotent). */
export async function startBookingMeeting(userId, rawId, { asMentor = false } = {}) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  let booking;
  if (asMentor) {
    const mentor = await getMentorByUserId(userId);
    if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
    booking = await Booking.findOne({ _id: rawId, mentorId: mentor._id });
  } else {
    booking = await Booking.findOne({ _id: rawId, userId: String(userId).trim() });
  }

  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  const prepared = await prepareBookingForMeetingEntry(booking, { asMentor });
  if (!prepared.ok) return prepared;

  const block = meetingEntryBlockedReason(booking, { asMentor });
  if (block) return { ok: false, status: 400, error: block };

  if (asMentor && !booking.mentorCheckInAt) {
    return {
      ok: false,
      status: 403,
      error: "Hoàn tất check-in webcam trước khi vào phòng họp.",
    };
  }

  let started = false;
  if (booking.status === "in_progress" && !isBookingInLiveWindow(booking)) {
    booking.status = "confirmed";
    await booking.save();
  } else if (booking.status === "confirmed" && isBookingInLiveWindow(booking)) {
    booking.status = "in_progress";
    await booking.save();
    started = true;
  }

  await booking.populate([
    { path: "userId", select: "name email avatar" },
    {
      path: "mentorId",
      select: "name title company avatar publicId userId",
      populate: { path: "userId", select: "email" },
    },
  ]);

  const actor = await User.findById(userId).select("name email avatar role").lean();
  let meeting = { provider: "jitsi_public" };
  try {
    meeting =
      buildJaasMeetingLaunch({
        bookingId: booking._id,
        user: actor
          ? { id: actor._id, name: actor.name, email: actor.email, avatar: actor.avatar }
          : null,
        asMentor,
      }) || meeting;
  } catch (err) {
    console.error("[jaas] Không ký được JWT phòng họp:", err?.message || err);
  }

  return { ok: true, booking: toPublicBooking(booking), started, meeting };
}

/** Mentor chụp webcam check-in trước khi vào phòng họp. */
export async function recordMentorMeetingCheckIn(mentorUserId, rawId, body = {}) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  const imageUrl = String(body?.imageUrl ?? body?.checkInImageUrl ?? "").trim();
  if (!imageUrl) {
    return { ok: false, status: 400, error: "Thiếu ảnh check-in." };
  }
  // Chỉ nhận ảnh vừa tải qua /api/upload/meeting-checkin: gọi thẳng API kèm link ngoài không tính là check-in.
  if (!isMeetingCheckInImageUrl(imageUrl)) {
    return { ok: false, status: 400, error: "Ảnh check-in không hợp lệ. Vui lòng chụp lại bằng webcam trong phòng họp." };
  }

  const booking = await Booking.findOne({ _id: rawId, mentorId: mentor._id });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  if (["cancelled", "completed", "no_show"].includes(String(booking.status || ""))) {
    return { ok: false, status: 400, error: "Không thể check-in cho buổi đã kết thúc hoặc đã hủy." };
  }

  const prepared = await prepareBookingForMeetingEntry(booking, { asMentor: true });
  if (!prepared.ok) return prepared;

  const block = meetingEntryBlockedReason(booking, { asMentor: true });
  if (block) return { ok: false, status: 400, error: block };

  // Check-in là bằng chứng mentor có mặt (điều kiện hoàn thành buổi, chặn học viên báo no-show sai), nên chỉ
  // nhận trong khung giờ vào phòng: từ 15 phút trước giờ bắt đầu tới 60 phút sau giờ kết thúc.
  if (!isBookingInLiveWindow(booking)) {
    return {
      ok: false,
      status: 400,
      error: "Chỉ check-in được từ 15 phút trước giờ bắt đầu tới 60 phút sau giờ kết thúc buổi.",
    };
  }

  booking.mentorCheckInImageUrl = imageUrl.slice(0, 2048);
  booking.mentorCheckInAt = new Date();
  booking.mentorCheckInUserId = mentorUserId;
  await booking.save();

  await booking.populate([
    { path: "userId", select: "name email avatar" },
    {
      path: "mentorId",
      select: "name title company avatar publicId userId",
      populate: { path: "userId", select: "email" },
    },
  ]);
  return { ok: true, booking: toPublicBooking(booking) };
}

export async function updateMentorNotes(mentorUserId, rawId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 8000) : "";
  if (!notes) return { ok: false, status: 400, error: "Thiếu notes." };

  const booking = await Booking.findOne({ _id: rawId, mentorId: mentor._id });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  booking.mentorNotes = notes;
  await booking.save();
  await booking.populate([
    { path: "userId", select: "name email avatar" },
    { path: "mentorId", select: "name title company avatar publicId userId", populate: { path: "userId", select: "email" } }
  ]);

  // Gửi thông báo & email cho học viên
  const student = booking.userId;
  const mentorData = booking.mentorId;
  
  console.log(`[updateMentorNotes] Booking: ${booking._id}, Student: ${student ? student.email : "NULL"}`);

  if (student && student.email) {
    console.log(`Attempting to send email to ${student.email}`);
    // 1. Tạo thông báo trên Web
    try {
      await notifyBookingOwner(student._id, {
        type: "feedback",
        title: "Nhận xét mới từ Mentor",
        body: `Mentor ${mentorData?.name || "của bạn"} đã gửi nhận xét cho buổi học ${booking.sessionType === "mock_interview" ? "Phỏng vấn giả định" : "Tư vấn lộ trình"}.`,
        metadata: {
          bookingId: booking._id,
          mentorId: mentorData?._id,
          actionUrl: `/session/${booking._id}`,
        },
      });
      console.log(`Web notification created.`);
    } catch (err) {
      console.error(`Notification error: ${err.message}`);
    }

    // 2. Gửi Email (Cần await để server không ngắt kết nối trước khi gửi xong trên production)
    try {
      const emailRes = await sendMentorFeedbackEmail(
        student.email,
        student.name || "Bạn",
        mentorData?.name || "Mentor",
        booking.sessionType,
        notes
      );
      console.log(`Email send result: ${JSON.stringify(emailRes)}`);
    } catch (err) {
      console.error(`Email send error: ${err.message}`);
    }
  } else {
    console.log(`SKIP EMAIL: Student or Email is missing.`);
  }

  return { ok: true, booking: toPublicBooking(booking) };

}

/**
 * LP-22: hủy / no-show cho booking lộ trình và buổi đánh giá 0đ.
 * Tiền lộ trình đã thu trọn gói (LearningPath) nên KHÔNG hoàn tiền, KHÔNG sinh rebook credit từng buổi;
 * hoàn tiền chỉ đi qua hủy cả lộ trình (LP-15). Buổi lộ trình bị hủy / mentor vắng → buổi quay về
 * `planned` để ứng viên đặt lại đúng buổi đó. Buổi 0đ: chỉ ghi `cancelledBy` để LP-06 tính quota
 * (quyết định 13: ứng viên vắng tính đã dùng, mentor vắng không tính).
 * Cập nhật có điều kiện trạng thái → hai request hủy song song chỉ một cái thắng.
 * @returns {Promise<{ booking: object, sessionReopened: boolean } | null>} null nếu booking vừa đổi trạng thái.
 */
async function closeLearningPathOrAssessmentBooking(booking, { cancelledBy, reason, noShow = false }) {
  const now = new Date();
  const set = {
    status: noShow ? "no_show" : "cancelled",
    cancelledBy,
    cancelReason: reason,
    cancelledAt: booking.cancelledAt || now,
    mentorCancelResolution: "",
    cancelRefundPercent: 0,
    cancelRefundAmountVnd: 0,
    cancelRetainedAmountVnd: 0,
  };
  if (cancelledBy === "mentor") set.mentorCancelResolutionAt = now;
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: { $nin: ["cancelled", "completed", "no_show"] } },
    { $set: set },
    { returnDocument: "after" },
  );
  if (!updated) return null;

  let sessionReopened = false;
  if (updated.learningPathSessionId) {
    const reopened = await LearningPathSession.updateOne(
      { _id: updated.learningPathSessionId, bookingId: updated._id, status: "scheduled" },
      { $set: { status: "planned", bookingId: null } },
    );
    sessionReopened = reopened.modifiedCount === 1;
  }
  return { booking: updated, sessionReopened };
}

function learningPathCancelNotice(booking) {
  return booking.sessionType === "assessment"
    ? "Buổi đánh giá 0đ không thu phí nên không có khoản hoàn."
    : "Học phí lộ trình đã thanh toán trọn gói nên buổi này không hoàn tiền riêng — bạn đặt lại buổi này trên trang lộ trình.";
}

/** Trang đặt nhiều buổi hủy các buổi vừa tạo khi buổi sau lỗi (QR chưa hiện) — xem `cancelMyBooking`. */
const BOOKING_ROLLBACK_WINDOW_MS = 2 * 60 * 1000;

export async function cancelMyBooking(userId, rawId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId).trim();
  const q = bookingQueryForUser(rawId);
  if (!q) return { ok: false, status: 400, error: "Thiếu id booking." };

  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 2000) : "";

  const booking = await Booking.findOne({ userId: uid, ...q });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  if (["cancelled", "completed", "no_show"].includes(booking.status)) {
    return { ok: false, status: 400, error: "Không thể hủy booking ở trạng thái này." };
  }

  const payStatusNow = String(booking.paymentStatus || "").toLowerCase();
  if (payStatusNow === "refund_pending") {
    return {
      ok: false,
      status: 400,
      error: "Yêu cầu hoàn tiền đã được ghi nhận. Vui lòng chờ admin xử lý.",
    };
  }
  if (payStatusNow === "refunded" || payStatusNow === "partial_refund") {
    return { ok: false, status: 400, error: "Booking đã được xử lý hoàn tiền." };
  }
  if (Number(booking.cancelRefundAmountVnd || 0) > 0 && booking.cancelledAt) {
    return {
      ok: false,
      status: 400,
      error: "Yêu cầu hoàn tiền chỉ được gửi một lần cho mỗi lịch hẹn.",
    };
  }

  // Đề xuất (ar)/(as) áp cho booking: tiền về sau khi booking đã hủy thì SePay không khớp được (thành `unmatched`,
  // Admin đối soát tay). Chặn khi học viên đã báo chuyển, hoặc mã CK còn hạn (có thể đã quét QR).
  // Ngoại lệ `rollback`: trang đặt nhiều buổi tạo lỗi giữa chừng thì hủy các buổi vừa tạo, lúc đó QR chưa hiện.
  const createdMs = booking.createdAt ? new Date(booking.createdAt).getTime() : 0;
  const isCheckoutRollback =
    body?.rollback === true && !booking.transferSubmittedAt && Date.now() - createdMs <= BOOKING_ROLLBACK_WINDOW_MS;
  if (
    !isCheckoutRollback &&
    payStatusNow === "pending" &&
    booking.paymentRef &&
    String(booking.paymentMethod || "").toLowerCase() === "transfer"
  ) {
    if (booking.transferSubmittedAt) {
      return {
        ok: false,
        status: 409,
        error: "Bạn đã báo chuyển khoản cho buổi này. Chờ Admin đối soát; nếu chưa chuyển tiền thật, liên hệ hỗ trợ để hủy.",
      };
    }
    if (!isTransferPaymentExpired(booking)) {
      const until = booking.paymentExpiresAt
        ? new Date(booking.paymentExpiresAt).toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" })
        : "";
      return {
        ok: false,
        status: 409,
        error: `Mã chuyển khoản ${booking.paymentRef} còn hạn${until ? ` tới ${until}` : ""}. Nếu bạn đã chuyển tiền, chờ hệ thống xác nhận; nếu chưa, hủy sau khi mã hết hạn.`,
      };
    }
  }

  // Buổi đã trả tiền mà đã tới giờ bắt đầu (hoặc đang diễn ra) thì không hủy được nữa. Trước đây hủy được cả
  // khi đang học: mentor từng dời lịch → phí hủy 0% → học xong vẫn hoàn 100%; buổi lộ trình thì quay về
  // `planned` để học lại miễn phí. Mentor vắng thì đi luồng báo no-show (có kiểm bằng chứng), không đi luồng hủy.
  if (payStatusNow === "paid" && (booking.status === "in_progress" || isBookingAtOrPastStart(booking))) {
    return {
      ok: false,
      status: 400,
      error:
        "Buổi hẹn đã tới giờ bắt đầu nên không hủy được nữa. Nếu mentor không tham gia, dùng «Báo mentor vắng mặt» sau 15 phút kể từ giờ bắt đầu.",
    };
  }

  // Buổi lộ trình: hủy thì buổi mở lại để đặt giờ khác, không mất tiền (LP-22). Trước đây hủy sát giờ bao nhiêu lần
  // cũng được, mentor mất giờ đã giữ. Nay dưới LEARNING_PATH_LATE_CANCEL_HOURS thì không hủy được (như mức phí hủy
  // 100% của booking thường); mentee không tham gia thì mentor kết thúc buổi và ghi "mentee vắng mặt".
  // Ngoại lệ: lần dời lịch gần nhất do mentor (mentee không chọn giờ này).
  if (booking.learningPathSessionId) {
    const startAt = parseBookingDateTime(booking.date, booking.timeSlot);
    const hoursLeft = startAt instanceof Date ? (startAt.getTime() - Date.now()) / 3_600_000 : Number.POSITIVE_INFINITY;
    const history = Array.isArray(booking.rescheduleHistory) ? booking.rescheduleHistory : [];
    const movedByMentor = history.length > 0 && history[history.length - 1]?.changedBy === "mentor";
    if (hoursLeft < LEARNING_PATH_LATE_CANCEL_HOURS && !movedByMentor) {
      return {
        ok: false,
        status: 409,
        error:
          `Buổi lộ trình chỉ hủy được trước giờ bắt đầu ít nhất ${LEARNING_PATH_LATE_CANCEL_HOURS} giờ. ` +
          "Nếu bạn không tham gia, buổi tính là vắng mặt (chưa đạt) và đi theo luật học lại của lộ trình.",
      };
    }
  }

  if (isLearningPathOrAssessmentBooking(booking)) {
    const closed = await closeLearningPathOrAssessmentBooking(booking, {
      cancelledBy: "user",
      reason: reason || "Người dùng hủy",
    });
    if (!closed) return { ok: false, status: 409, error: "Lịch hẹn vừa đổi trạng thái. Vui lòng tải lại trang." };
    await notifyBookingOwner(closed.booking.userId, {
      type: "booking_cancelled",
      title: "Đã hủy lịch hẹn",
      body: learningPathCancelNotice(closed.booking),
      metadata: { bookingId: closed.booking._id },
    });
    const mentorLean = await Mentor.findById(closed.booking.mentorId).lean();
    if (mentorLean?.userId) {
      const student = await User.findById(closed.booking.userId).select("name").lean();
      await notifyMentorBooking(mentorLean.userId, "booking_change", {
        type: "booking_cancelled",
        title: "Học viên đã hủy buổi",
        body: `${student?.name || "Học viên"} hủy lịch ${closed.booking.date} ${closed.booking.timeSlot}.`,
        metadata: { bookingId: closed.booking._id, actionUrl: "/mentor/schedule" },
      });
    }
    return {
      ok: true,
      booking: toPublicBooking(closed.booking, mentorLean),
      learningPathSessionReopened: closed.sessionReopened,
      cancellationPolicy: {
        hoursUntilStart: null,
        feePercent: 0,
        refundPercent: 0,
        refundAmountVnd: 0,
        retainedAmountVnd: 0,
        paidTotalVnd: 0,
        ledger: "learning_path_no_refund",
      },
    };
  }

  const sessionAt = parseBookingDateTime(booking.date, booking.timeSlot);
  const hoursUntilStart = sessionAt instanceof Date ? (sessionAt.getTime() - Date.now()) / 3_600_000 : Number.POSITIVE_INFINITY;
  // Nếu lần dời lịch gần nhất là do mentor chủ động (khách không chọn giờ này) — miễn phí hủy
  // hoàn toàn, không áp bậc phí hủy muộn thông thường (khách không có lỗi).
  const lastReschedule = Array.isArray(booking.rescheduleHistory) && booking.rescheduleHistory.length
    ? booking.rescheduleHistory[booking.rescheduleHistory.length - 1]
    : null;
  const rescheduledByMentor = lastReschedule?.changedBy === "mentor";
  const feePercent = rescheduledByMentor ? 0 : userCancellationFeePercent(hoursUntilStart);
  const refundPercent = Math.max(0, 100 - feePercent);

  let settlement = await applyUserCancellationLedger(booking, refundPercent, { dryRun: true });

  if (
    settlement.ledger === "not_paid_no_settlement" &&
    String(booking.paymentMethod || "").toLowerCase() !== "transfer" &&
    String(booking.paymentStatus || "").toLowerCase() === "paid"
  ) {
    const paidTotal = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
    const refundAmountVnd = Math.min(Math.round((paidTotal * refundPercent) / 100), paidTotal);
    const retainedAmountVnd = paidTotal - refundAmountVnd;
    settlement = {
      refundAmountVnd,
      retainedAmountVnd,
      paidTotalVnd: paidTotal,
      ledger: "non_transfer_manual_reconcile",
    };
  }

  const dest = parseRefundDestination(body);
  if (settlement.refundAmountVnd > 0 && !isValidRefundDestination(dest)) {
    return {
      ok: false,
      status: 400,
      error:
        "Bạn được hoàn tiền theo chính sách. Vui lòng điền đầy đủ ngân hàng, số tài khoản (ít nhất 6 chữ số) và tên chủ tài khoản nhận hoàn.",
      needRefundDestination: true,
    };
  }

  settlement = await applyUserCancellationLedger(booking, refundPercent);

  if (settlement.ledger === "refund_already_requested") {
    return {
      ok: false,
      status: 400,
      error: "Yêu cầu hoàn tiền chỉ được gửi một lần. Vui lòng chờ admin xử lý hoặc kiểm tra trạng thái lịch hẹn.",
    };
  }

  if (
    settlement.ledger === "not_paid_no_settlement" &&
    String(booking.paymentMethod || "").toLowerCase() !== "transfer" &&
    String(booking.paymentStatus || "").toLowerCase() === "paid"
  ) {
    const paidTotal = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
    const refundAmountVnd = Math.min(Math.round((paidTotal * refundPercent) / 100), paidTotal);
    const retainedAmountVnd = paidTotal - refundAmountVnd;
    settlement = {
      refundAmountVnd,
      retainedAmountVnd,
      paidTotalVnd: paidTotal,
      ledger: "non_transfer_manual_reconcile",
    };
  }

  booking.cancelRefundPercent = refundPercent;
  booking.cancelRefundAmountVnd = settlement.refundAmountVnd;
  booking.cancelRetainedAmountVnd = settlement.retainedAmountVnd;

  if (settlement.refundAmountVnd > 0) {
    booking.refundReceiveBankName = dest.bank;
    booking.refundReceiveAccountNumber = dest.acct;
    booking.refundReceiveAccountHolder = dest.holder;
  }

  const payStatusBefore = String(booking.paymentStatus || "").toLowerCase();
  booking.paymentStatus = deriveBookingPaymentStatusAfterUserCancel(settlement, {
    paymentStatus: payStatusBefore,
  });

  booking.status = "cancelled";
  booking.cancelledBy = "user";
  booking.cancelReason = reason || "Người dùng hủy";
  booking.cancelledAt = new Date();
  await booking.save();

  // Đơn chưa thanh toán bị hủy: nhả mã giảm giá đang giữ để user dùng cho đơn khác ngay.
  if (booking.couponCode && booking.paymentStatus === "failed") {
    await releaseCouponReservation(booking.couponCode, booking.userId, booking._id);
  }
  // A-04: hủy muộn, nền tảng giữ một phần tiền → mentor nhận phần của mình như buổi thường.
  let mentorLateCancelVnd = 0;
  if (Number(settlement.retainedAmountVnd) > 0) {
    const credit = await tryCreditMentorForLateCancel(booking._id).catch((err) => {
      console.error("[cancelMyBooking] ghi có mentor phí hủy muộn:", err?.message || err);
      return null;
    });
    mentorLateCancelVnd = Number(credit?.credited) || 0;
  }

  await notifyBookingOwner(booking.userId, {
    type: "booking_cancelled",
    title: "Đã hủy lịch hẹn",
    body:
      settlement.refundAmountVnd > 0
        ? `Đã ghi nhận yêu cầu hoàn ${Math.round(settlement.refundAmountVnd).toLocaleString("vi-VN")}₫ (${refundPercent}%). Admin sẽ CK hoàn vào STK bạn đã khai báo; bạn sẽ được thông báo khi hoàn xong.`
        : settlement.ledger === "cancelled_pending_transfer"
          ? "Giao dịch chờ chuyển khoản đã được hủy — bạn chưa bị trừ tiền thành công."
          : "Theo chính sách hủy, bạn không được hoàn tiền cho buổi này.",
    metadata: { bookingId: String(booking._id), refundAmountVnd: settlement.refundAmountVnd },
  });

  const mentorLean = await Mentor.findById(booking.mentorId).select("userId").lean();
  if (mentorLean?.userId) {
    const student = await User.findById(booking.userId).select("name").lean();
    await notifyMentorBooking(mentorLean.userId, "booking_change", {
      type: "booking_cancelled",
      title: "Học viên đã hủy buổi",
      body: `${student?.name || "Học viên"} hủy lịch ${booking.date} ${booking.timeSlot}.${
        mentorLateCancelVnd > 0
          ? ` Hủy muộn nên bạn nhận ${mentorLateCancelVnd.toLocaleString("vi-VN")}₫ phí hủy (giữ ${EARNINGS_HOLD_DAYS} ngày như buổi thường).`
          : ""
      }`,
      metadata: {
        bookingId: booking._id,
        actionUrl: "/mentor/schedule",
      },
    });
  }

  const mentor = mentorLean || (await Mentor.findById(booking.mentorId).lean());
  return {
    ok: true,
    booking: toPublicBooking(booking, mentor),
    cancellationPolicy: {
      hoursUntilStart: Number.isFinite(hoursUntilStart) ? Number(hoursUntilStart.toFixed(2)) : null,
      feePercent,
      refundPercent,
      refundAmountVnd: settlement.refundAmountVnd,
      retainedAmountVnd: settlement.retainedAmountVnd,
      paidTotalVnd: settlement.paidTotalVnd,
      ledger: settlement.ledger,
    },
  };
}

/** HV: không đổi lịch trực tiếp — dùng cancelMyBooking + đặt mới; hoặc resolveMentorCancelBooking khi mentor hủy ≥24h. */
export async function rescheduleMyBooking(_userId, _rawId, _body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  return {
    ok: false,
    status: 400,
    error:
      "Theo chính sách, bạn hủy buổi (hoàn theo thời điểm hủy) rồi đặt lịch mới. Đổi lịch trên cùng buổi chỉ khi mentor đã hủy từ 24 giờ trở lên — chọn phương án trên trang buổi hẹn.",
  };
}

export async function cancelMentorBooking(mentorUserId, rawId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 2000) : "";
  if (!reason) {
    return { ok: false, status: 400, error: "Vui lòng nhập lý do hủy lịch." };
  }
  const booking = await Booking.findOne({ _id: rawId, mentorId: mentor._id });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  if (["cancelled", "completed", "no_show"].includes(booking.status)) {
    return { ok: false, status: 400, error: "Không thể hủy booking ở trạng thái này." };
  }

  const startAt = parseBookingDateTime(booking.date, booking.timeSlot);
  let hoursUntilStart = null;
  if (startAt && Number.isFinite(startAt.getTime())) {
    const diffMs = startAt.getTime() - Date.now();
    hoursUntilStart = diffMs / 3_600_000;
    if (diffMs <= 0) {
      return {
        ok: false,
        status: 400,
        error:
          "Buổi đã qua giờ bắt đầu. Nếu mentor không tham gia, học viên báo no-show hoặc admin xử lý.",
      };
    }
  }

  const payStatusBefore = String(booking.paymentStatus || "").toLowerCase();
  if (payStatusBefore === "refund_pending") {
    return {
      ok: false,
      status: 400,
      error: "Yêu cầu hoàn tiền đã được ghi nhận. Vui lòng chờ admin xử lý.",
    };
  }
  if (payStatusBefore === "refunded" || payStatusBefore === "partial_refund") {
    return { ok: false, status: 400, error: "Booking đã được xử lý hoàn tiền." };
  }

  if (isLearningPathOrAssessmentBooking(booking)) {
    const closed = await closeLearningPathOrAssessmentBooking(booking, { cancelledBy: "mentor", reason });
    if (!closed) return { ok: false, status: 409, error: "Lịch hẹn vừa đổi trạng thái. Vui lòng tải lại trang." };
    const rebookHint =
      closed.booking.sessionType === "assessment"
        ? "Bạn có thể đặt lại buổi đánh giá 0đ — lượt này không bị tính."
        : "Bạn đặt lại buổi này trên trang lộ trình, không mất phí.";
    await notifyBookingOwner(closed.booking.userId, {
      type: "booking_cancelled",
      title: "Mentor đã hủy lịch hẹn",
      body: `Buổi ${closed.booking.date} lúc ${closed.booking.timeSlot} đã bị mentor hủy. Lý do: ${reason}. ${rebookHint}`,
      metadata: { bookingId: closed.booking._id, mentorId: closed.booking.mentorId, actionUrl: `/session/${closed.booking._id}` },
    });
    return {
      ok: true,
      booking: toPublicBooking(closed.booking, mentor),
      lateCancel: false,
      refundPending: false,
      learningPathSessionReopened: closed.sessionReopened,
    };
  }

  // Booking chờ chuyển khoản: học viên đã báo chuyển, hoặc mã CK còn hạn (có thể đã quét QR) → không cho mentor
  // hủy. Trước đây hủy được, booking thành `failed` và tiền về sau đó không khớp đơn nào (`unmatched`, Admin đối
  // soát tay) — cùng lỗ hổng đã chặn ở phía học viên (`cancelMyBooking`).
  if (payStatusBefore === "pending" && String(booking.paymentMethod || "").toLowerCase() === "transfer") {
    if (booking.transferSubmittedAt) {
      return {
        ok: false,
        status: 409,
        error: "Học viên đã báo chuyển khoản cho buổi này, đang chờ Admin đối soát. Liên hệ hỗ trợ nếu cần hủy.",
      };
    }
    if (booking.paymentRef && !isTransferPaymentExpired(booking)) {
      const until = booking.paymentExpiresAt
        ? new Date(booking.paymentExpiresAt).toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" })
        : "";
      return {
        ok: false,
        status: 409,
        error: `Học viên có thể đang chuyển khoản (mã còn hạn${until ? ` tới ${until}` : ""}). Vui lòng hủy sau khi mã hết hạn.`,
      };
    }
  }

  const paidBooking = payStatusBefore === "paid";
  const paidTotal = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
  const isLateCancel =
    hoursUntilStart != null && hoursUntilStart > 0 && hoursUntilStart < MENTOR_CANCEL_MIN_HOURS;

  if (paidBooking && paidTotal > 0 && isLateCancel) {
    // Kiểm trước khi chuyển trạng thái (bước ghi tiền thật coi `cancelRefundAmountVnd > 0` là đã yêu cầu hoàn).
    const dry = await applyUserCancellationLedger(booking, 100, { dryRun: true });
    if (dry.ledger === "refund_already_requested" || Number(booking.cancelRefundAmountVnd || 0) > 0) {
      return { ok: false, status: 400, error: "Yêu cầu hoàn tiền chỉ được gửi một lần." };
    }
  }

  // Chuyển trạng thái có điều kiện trước khi ghi tiền: SePay / Admin xác nhận, hoặc học viên hủy cùng lúc thì chỉ
  // một bên thắng (trước đây `save()` ghi đè `paid` thành `failed` + `cancelled`).
  const cancelledAt = new Date();
  const claimed = await Booking.updateOne(
    { _id: booking._id, status: booking.status, paymentStatus: booking.paymentStatus },
    {
      $set: {
        status: "cancelled",
        cancelledBy: "mentor",
        cancelReason: reason,
        cancelledAt,
        mentorCancelResolutionAt: cancelledAt,
        ...(payStatusBefore === "pending" ? { paymentStatus: "failed" } : {}),
      },
    },
  );
  if (claimed.modifiedCount !== 1) {
    return { ok: false, status: 409, error: "Lịch hẹn vừa đổi trạng thái. Vui lòng tải lại trang." };
  }

  booking.status = "cancelled";
  booking.cancelledBy = "mentor";
  booking.cancelReason = reason;
  booking.cancelledAt = cancelledAt;
  booking.mentorCancelResolutionAt = cancelledAt;

  if (paidBooking && paidTotal > 0 && isLateCancel) {
    /** <24h: ưu tiên hoàn 100% — không chọn đổi lịch/đổi mentor. */
    let settlement = await applyUserCancellationLedger(booking, 100);
    if (settlement.ledger === "refund_already_requested") {
      return { ok: false, status: 400, error: "Yêu cầu hoàn tiền chỉ được gửi một lần." };
    }
    booking.mentorCancelResolution = "late_cancel_refund";
    booking.cancelRefundPercent = 100;
    booking.cancelRefundAmountVnd = settlement.refundAmountVnd;
    booking.cancelRetainedAmountVnd = settlement.retainedAmountVnd;
    booking.paymentStatus = deriveBookingPaymentStatusAfterUserCancel(settlement, {
      paymentStatus: payStatusBefore,
    });
  } else if (paidBooking && paidTotal > 0) {
    /** ≥24h: HV chọn đổi lịch / đổi mentor / hoàn 100%. */
    booking.mentorCancelResolution = "awaiting_user";
    booking.cancelRefundPercent = 100;
    booking.cancelRefundAmountVnd = paidTotal;
    booking.cancelRetainedAmountVnd = 0;
    booking.paymentStatus = "paid";
  } else {
    booking.mentorCancelResolution = "";
    booking.cancelRefundPercent = null;
    booking.cancelRefundAmountVnd = null;
    booking.cancelRetainedAmountVnd = null;
    if (payStatusBefore === "pending") {
      booking.paymentStatus = "failed";
      // Giao dịch CK chờ (mã đã hết hạn) đóng theo booking, không treo `pending` trên trang tài chính.
      await Payment.updateMany(
        { type: "booking", referenceId: booking._id, provider: "transfer", status: "pending" },
        { $set: { status: "cancelled", failureReason: "mentor_cancelled" } },
      );
    }
  }

  await booking.save();
  await booking.populate([
    { path: "userId", select: "name email avatar" },
    { path: "mentorId", select: "name title company avatar publicId userId", populate: { path: "userId", select: "email" } },
  ]);

  const notifyBody =
    paidBooking && paidTotal > 0 && isLateCancel
      ? `Mentor hủy khi còn dưới ${MENTOR_CANCEL_MIN_HOURS} giờ. Hoàn ưu tiên 100% (${paidTotal.toLocaleString("vi-VN")}₫) — vui lòng vào trang buổi hẹn để điền STK nhận hoàn.`
      : paidBooking && paidTotal > 0
        ? `Buổi ${booking.date} lúc ${booking.timeSlot} đã bị mentor hủy. Vui lòng vào trang buổi hẹn để chọn: đổi lịch, đổi mentor hoặc hoàn tiền 100% (${paidTotal.toLocaleString("vi-VN")}₫).`
        : `Buổi hẹn ngày ${booking.date} lúc ${booking.timeSlot} đã bị hủy. Lý do: ${reason}`;

  await notifyBookingOwner(booking.userId?._id || booking.userId, {
    type: "booking_cancelled",
    title: isLateCancel ? "Mentor hủy gấp — hoàn tiền ưu tiên" : "Mentor đã hủy lịch hẹn",
    body: notifyBody,
    metadata: {
      bookingId: booking._id,
      mentorId: booking.mentorId?._id || booking.mentorId,
      actionUrl: `/session/${booking._id}`,
      refundAmountVnd: paidBooking ? paidTotal : 0,
      lateCancel: isLateCancel,
    },
  });

  return {
    ok: true,
    booking: toPublicBooking(booking),
    lateCancel: isLateCancel,
    refundPending: String(booking.paymentStatus || "").toLowerCase() === "refund_pending",
  };
}

/**
 * Admin khóa cố vấn: hủy mọi buổi chưa bắt đầu của cố vấn đó.
 * - Đã thanh toán: hoàn 100% (Payment `refund_pending`, ứng viên điền STK, admin CK như hoàn thường),
 *   `mentorCancelResolution: "mentor_suspended_refund"`.
 * - Chưa thanh toán: hủy, `paymentStatus: "failed"`.
 * - Buổi lộ trình / đánh giá 0đ: đóng qua `closeLearningPathOrAssessmentBooking` (không hoàn riêng, buổi lộ trình mở lại).
 * Không tự xử lý (trả về để admin làm tay): buổi đang diễn ra hoặc đã qua giờ bắt đầu, và buổi ứng viên đã báo
 * chuyển khoản nhưng chưa xác nhận (hủy lúc này dễ lạc khoản tiền).
 */
export async function cancelBookingsOfSuspendedMentor(mentorObjectId, { reason = "" } = {}) {
  const summary = {
    cancelled: 0,
    refundPending: 0,
    refundTotalVnd: 0,
    learningPathClosed: 0,
    skippedStarted: 0,
    skippedAwaitingTransfer: 0,
  };
  if (!isMongoReady() || !mongoose.isValidObjectId(String(mentorObjectId))) return summary;
  const note = String(reason || "").trim().slice(0, 500);
  const cancelReason = note ? `Cố vấn tạm ngừng hoạt động. Lý do: ${note}` : "Cố vấn tạm ngừng hoạt động.";
  const now = Date.now();

  const bookings = await Booking.find({
    mentorId: mentorObjectId,
    status: { $in: ["pending", "confirmed", "in_progress"] },
  });

  for (const booking of bookings) {
    const startMs = parseBookingStartMs(booking.date, booking.timeSlot);
    if (booking.status === "in_progress" || !Number.isFinite(startMs) || startMs <= now) {
      summary.skippedStarted += 1;
      continue;
    }
    const payStatus = String(booking.paymentStatus || "").toLowerCase();
    if (payStatus === "pending" && booking.transferSubmittedAt) {
      summary.skippedAwaitingTransfer += 1;
      continue;
    }

    if (isLearningPathOrAssessmentBooking(booking)) {
      const closed = await closeLearningPathOrAssessmentBooking(booking, { cancelledBy: "mentor", reason: cancelReason });
      if (!closed) continue;
      summary.cancelled += 1;
      summary.learningPathClosed += 1;
      await notifyBookingOwner(closed.booking.userId, {
        type: "booking_cancelled",
        title: "Buổi hẹn bị hủy do cố vấn tạm ngừng hoạt động",
        body: `Buổi ${closed.booking.date} lúc ${closed.booking.timeSlot} đã bị hủy vì cố vấn tạm ngừng hoạt động. ${learningPathCancelNotice(closed.booking)}`,
        metadata: { bookingId: closed.booking._id, mentorId: closed.booking.mentorId, actionUrl: `/session/${closed.booking._id}` },
      });
      continue;
    }

    const paidTotal = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
    const paidBooking = payStatus === "paid" && paidTotal > 0;
    const settlement = await applyUserCancellationLedger(booking, 100);

    booking.status = "cancelled";
    booking.cancelledBy = "mentor";
    booking.cancelReason = cancelReason;
    booking.cancelledAt = new Date();
    booking.mentorCancelResolutionAt = new Date();
    if (paidBooking) {
      booking.mentorCancelResolution = "mentor_suspended_refund";
      booking.cancelRefundPercent = 100;
      booking.cancelRefundAmountVnd = settlement.refundAmountVnd;
      booking.cancelRetainedAmountVnd = settlement.retainedAmountVnd;
      booking.paymentStatus = deriveBookingPaymentStatusAfterUserCancel(settlement, { paymentStatus: payStatus });
    } else {
      booking.mentorCancelResolution = "";
      if (payStatus === "pending") booking.paymentStatus = "failed";
    }
    await booking.save();
    summary.cancelled += 1;

    const refundPending = String(booking.paymentStatus || "").toLowerCase() === "refund_pending";
    if (refundPending) {
      summary.refundPending += 1;
      summary.refundTotalVnd += Math.round(Number(booking.cancelRefundAmountVnd) || 0);
    }
    await notifyBookingOwner(booking.userId, {
      type: "booking_cancelled",
      title: "Buổi hẹn bị hủy do cố vấn tạm ngừng hoạt động",
      body: paidBooking
        ? `Buổi ${booking.date} lúc ${booking.timeSlot} đã bị hủy vì cố vấn tạm ngừng hoạt động. Bạn được hoàn 100% (${paidTotal.toLocaleString("vi-VN")}₫): vào trang buổi hẹn để điền tài khoản nhận hoàn.`
        : `Buổi ${booking.date} lúc ${booking.timeSlot} đã bị hủy vì cố vấn tạm ngừng hoạt động. Bạn chưa thanh toán nên không phát sinh chi phí.`,
      metadata: {
        bookingId: booking._id,
        mentorId: booking.mentorId,
        actionUrl: `/session/${booking._id}`,
        refundAmountVnd: paidBooking ? paidTotal : 0,
      },
    });
  }
  return summary;
}

const OPEN_REPORT_STATUSES = ["pending", "reviewing"];

/** Booking đang có báo cáo vắng mặt chờ Admin xử lý (không tự hoàn thành, mentor không chốt được). */
export async function hasOpenNoShowDispute(bookingId) {
  if (!mongoose.isValidObjectId(String(bookingId || ""))) return false;
  const count = await Report.countDocuments({
    targetType: "booking",
    targetId: bookingId,
    reason: "no_show",
    status: { $in: OPEN_REPORT_STATUSES },
  });
  return count > 0;
}

/** Mở (hoặc trả lại) tranh chấp vắng mặt do học viên báo cho một booking. Không tạo trùng khi bấm lại. */
async function openNoShowDispute(booking, actorUserId, note = "") {
  const existing = await Report.findOne({
    targetType: "booking",
    targetId: booking._id,
    reason: "no_show",
    status: { $in: OPEN_REPORT_STATUSES },
  })
    .select("_id")
    .lean();
  if (existing) return { reportId: String(existing._id), idempotent: true };

  const checkInAt = booking.mentorCheckInAt ? new Date(booking.mentorCheckInAt).toISOString() : "";
  // Cùng transaction: ghi vào booking (chỉ khi buổi còn đang diễn ra) rồi tạo báo cáo, để va với
  // `markBookingCompletedUnlessDisputed` khi mentor hoàn thành buổi đúng lúc này.
  const report = await runInTransaction(async (session) => {
    const touched = await Booking.updateOne(
      { _id: booking._id, status: { $in: ACTIVE_SESSION_STATUSES } },
      { $set: { updatedAt: new Date() } },
      { session },
    );
    if (touched.matchedCount !== 1) return null;
    const [row] = await Report.create([{
    reportedBy: actorUserId,
    targetType: "booking",
    targetId: booking._id,
    reason: "no_show",
    description: [
      `Học viên báo mentor không tham gia buổi ${booking.date} ${booking.timeSlot}.`,
      `Mentor đã check-in lúc ${checkInAt} nên hệ thống chuyển Admin xem xét thay vì tự hoàn tiền.`,
      note ? `Ghi chú của học viên: ${note}` : "",
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 8000),
    evidenceUrls: booking.mentorCheckInImageUrl ? [String(booking.mentorCheckInImageUrl)] : [],
    }], { session });
    return row;
  });
  if (!report) return { conflict: true };

  const mentorLean = await Mentor.findById(booking.mentorId).select("userId").lean();
  if (mentorLean?.userId) {
    await notifyMentorBooking(mentorLean.userId, "booking_change", {
      type: "system",
      title: "Học viên báo bạn vắng mặt",
      body: `Buổi ${booking.date} ${booking.timeSlot} có báo cáo vắng mặt đang chờ Admin xem xét. Thu nhập buổi này tạm giữ tới khi Admin xử lý xong.`,
      metadata: { bookingId: booking._id, actionUrl: `/mentor/meeting-detail/${booking._id}` },
    });
  }
  return { reportId: String(report._id), idempotent: false };
}

async function incrementMentorNoShowViolation(mentorObjectId, bookingId, note = "") {
  if (!mongoose.isValidObjectId(String(mentorObjectId || ""))) return;
  await Mentor.findByIdAndUpdate(mentorObjectId, {
    $inc: { "stats.noShowCount": 1 },
  });
  const mentorUser = await Mentor.findById(mentorObjectId).select("userId").lean();
  if (mentorUser?.userId) {
    await Notification.create({
      userId: mentorUser.userId,
      type: "system",
      title: "Ghi nhận no-show",
      body: note || "Buổi hẹn bị đánh dấu mentor không tham gia — vi phạm đã được ghi vào hồ sơ.",
      metadata: { bookingId, violation: "no_show" },
    });
  }
}

/**
 * Mentor no-show: hoàn 100% cho HV + tăng noShowCount trên hồ sơ mentor.
 * @param {"admin"|"user"|"system"} markedBy
 */
export async function processBookingNoShow(rawId, body = {}, { markedBy = "admin", actorUserId = null } = {}) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  if (!mongoose.isValidObjectId(rawId)) {
    return { ok: false, status: 400, error: "id booking không hợp lệ." };
  }

  const booking = await Booking.findById(rawId);
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  if (booking.status === "no_show") {
    const mentor = await Mentor.findById(booking.mentorId).lean();
    return { ok: true, booking: toPublicBooking(booking, mentor), idempotent: true };
  }

  if (["cancelled", "completed"].includes(booking.status)) {
    return {
      ok: false,
      status: 400,
      error: "Không thể đánh no-show cho booking đã hủy hoặc đã hoàn thành.",
    };
  }

  const startAt = parseBookingDateTime(booking.date, booking.timeSlot);
  const graceMs = 15 * 60 * 1000;
  if (startAt && Number.isFinite(startAt.getTime()) && startAt.getTime() + graceMs > Date.now()) {
    return {
      ok: false,
      status: 400,
      error: "Chỉ báo no-show sau khi buổi đã bắt đầu (tối thiểu 15 phút).",
    };
  }

  if (markedBy === "user") {
    const uid = String(actorUserId || "").trim();
    if (String(booking.userId) !== uid) {
      return { ok: false, status: 403, error: "Chỉ học viên của buổi hẹn mới được báo no-show." };
    }
    // Buổi chưa thanh toán / chưa xác nhận thì mentor chưa nhận buổi: trước đây học viên vẫn báo được, buổi thành
    // `no_show` và mentor bị ghi vi phạm dù không có buổi nào để vắng.
    const payNow = String(booking.paymentStatus || "").toLowerCase();
    if (payNow !== "paid" || !["confirmed", "in_progress"].includes(booking.status)) {
      return {
        ok: false,
        status: 409,
        error: "Chỉ báo mentor vắng mặt cho buổi đã thanh toán và đã được xác nhận.",
      };
    }
  }

  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 2000) : "";

  // Mentor đã check-in webcam trong khung giờ buổi (bằng chứng có mặt) thì lời báo vắng của học viên không tự
  // hoàn tiền: trước đây học viên học xong vẫn bấm "báo no-show" trước khi mentor kết thúc buổi để được hoàn
  // 100% và mentor bị ghi vi phạm. Chuyển thành tranh chấp cho Admin: Report `no_show` (giữ thu nhập mentor
  // qua `hasOpenReportBlocking`, chặn tự hoàn thành buổi); Admin xem và tự đánh no-show nếu đúng.
  if (markedBy === "user" && booking.mentorCheckInAt) {
    const dispute = await openNoShowDispute(booking, actorUserId, note);
    if (dispute.conflict) {
      return {
        ok: false,
        status: 409,
        error: "Buổi vừa được mentor đánh dấu hoàn thành. Nếu mentor thực sự vắng mặt, vui lòng liên hệ hỗ trợ để Admin xem xét.",
      };
    }
    const mentor = await Mentor.findById(booking.mentorId).lean();
    return {
      ok: true,
      disputed: true,
      reportId: dispute.reportId,
      message:
        "Mentor đã check-in cho buổi này nên hệ thống không tự hoàn tiền. Báo cáo của bạn đã chuyển Admin xem xét; " +
        "nếu mentor thực sự vắng, Admin sẽ ghi no-show và hoàn 100%.",
      booking: toPublicBooking(booking, mentor),
      refundAmountVnd: 0,
    };
  }

  if (isLearningPathOrAssessmentBooking(booking)) {
    const closed = await closeLearningPathOrAssessmentBooking(booking, {
      cancelledBy: "mentor",
      reason: note || "Mentor không tham gia buổi hẹn (no-show).",
      noShow: true,
    });
    if (!closed) {
      const fresh = await Booking.findById(booking._id);
      const mentorLean = await Mentor.findById(booking.mentorId).lean();
      if (fresh?.status === "no_show") return { ok: true, booking: toPublicBooking(fresh, mentorLean), idempotent: true };
      return { ok: false, status: 409, error: "Lịch hẹn vừa đổi trạng thái. Vui lòng tải lại trang." };
    }
    await incrementMentorNoShowViolation(
      closed.booking.mentorId,
      closed.booking._id,
      `No-show buổi ${closed.booking.date} ${closed.booking.timeSlot}${markedBy === "user" ? " (HV báo)" : ""}.`,
    );
    await notifyBookingOwner(closed.booking.userId, {
      type: "booking_cancelled",
      title: "Mentor không tham gia (no-show)",
      body:
        closed.booking.sessionType === "assessment"
          ? "Buổi đánh giá 0đ được ghi nhận mentor vắng mặt — lượt này không bị tính, bạn có thể đặt lại."
          : "Buổi lộ trình được ghi nhận mentor vắng mặt — bạn đặt lại buổi này trên trang lộ trình, không mất phí.",
      metadata: { bookingId: closed.booking._id, actionUrl: `/session/${closed.booking._id}` },
    });
    const mentor = await Mentor.findById(closed.booking.mentorId).select("stats.noShowCount").lean();
    return {
      ok: true,
      booking: toPublicBooking(closed.booking, mentor),
      refundAmountVnd: 0,
      mentorNoShowCount: mentor?.stats?.noShowCount ?? null,
      learningPathSessionReopened: closed.sessionReopened,
    };
  }

  const payStatusBefore = String(booking.paymentStatus || "").toLowerCase();
  const paidBooking = payStatusBefore === "paid";

  booking.status = "no_show";
  booking.cancelledBy = "mentor";
  booking.cancelReason = note || "Mentor không tham gia buổi hẹn (no-show).";
  booking.cancelledAt = booking.cancelledAt || new Date();
  booking.mentorCancelResolution = "no_show_refund";
  booking.mentorCancelResolutionAt = new Date();

  let settlement = { refundAmountVnd: 0, ledger: "not_paid_no_settlement" };
  if (paidBooking) {
    settlement = await applyUserCancellationLedger(booking, 100);
    if (settlement.ledger === "refund_already_requested") {
      return { ok: false, status: 400, error: "Yêu cầu hoàn tiền đã được ghi nhận." };
    }
    booking.cancelRefundPercent = 100;
    booking.cancelRefundAmountVnd = settlement.refundAmountVnd;
    booking.cancelRetainedAmountVnd = settlement.retainedAmountVnd;
    booking.paymentStatus = deriveBookingPaymentStatusAfterUserCancel(settlement, {
      paymentStatus: payStatusBefore,
    });
  }

  await booking.save();
  await incrementMentorNoShowViolation(
    booking.mentorId,
    booking._id,
    `No-show buổi ${booking.date} ${booking.timeSlot}${markedBy === "user" ? " (HV báo)" : ""}.`,
  );

  await notifyBookingOwner(booking.userId, {
    type: "booking_cancelled",
    title: "Mentor không tham gia (no-show)",
    body: paidBooking
      ? `Bạn được hoàn ưu tiên 100% (${Math.round(settlement.refundAmountVnd || 0).toLocaleString("vi-VN")}₫). Vui lòng điền STK nhận hoàn trên trang buổi hẹn.`
      : "Buổi được ghi nhận mentor no-show. Liên hệ support nếu cần hỗ trợ.",
    metadata: {
      bookingId: booking._id,
      actionUrl: `/session/${booking._id}`,
      refundAmountVnd: settlement.refundAmountVnd || 0,
    },
  });

  const mentor = await Mentor.findById(booking.mentorId).select("stats.noShowCount").lean();
  return {
    ok: true,
    booking: toPublicBooking(booking, mentor),
    refundAmountVnd: settlement.refundAmountVnd,
    mentorNoShowCount: mentor?.stats?.noShowCount ?? null,
  };
}

const MENTOR_CANCEL_RESOLUTION_CHOICES = new Set(["reschedule", "change_mentor", "refund"]);

/**
 * Chiếm phương án xử lý sau khi mentor hủy bằng cập nhật có điều kiện (`awaiting_user` → choice). Trước đây đọc
 * rồi `save()`: hai request song song "hoàn tiền" và "đổi mentor" cùng qua kiểm tra, học viên vừa được hoàn
 * 100% vừa còn credit đặt mentor khác. Trả false khi request khác đã chọn trước.
 */
async function claimMentorCancelChoice(bookingId, choice, at) {
  const res = await Booking.updateOne(
    {
      _id: bookingId,
      status: "cancelled",
      cancelledBy: "mentor",
      mentorCancelResolution: "awaiting_user",
      paymentStatus: "paid",
    },
    { $set: { mentorCancelResolution: choice, mentorCancelResolutionAt: at } },
  );
  return res.modifiedCount === 1;
}

async function releaseMentorCancelChoice(bookingId, choice) {
  await Booking.updateOne(
    { _id: bookingId, mentorCancelResolution: choice },
    { $set: { mentorCancelResolution: "awaiting_user" } },
  );
}

const MENTOR_CANCEL_CHOICE_TAKEN = { ok: false, status: 409, error: "Bạn đã chọn phương án xử lý cho lịch hẹn này." };

/** HV chọn phương án sau khi mentor hủy (đã thanh toán, ≥24h). */
export async function resolveMentorCancelBooking(userId, rawId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId).trim();
  const q = bookingQueryForUser(rawId);
  if (!q) return { ok: false, status: 400, error: "Thiếu id booking." };

  const choice = String(body?.choice || "").trim().toLowerCase();
  if (!MENTOR_CANCEL_RESOLUTION_CHOICES.has(choice)) {
    return {
      ok: false,
      status: 400,
      error: "choice phải là reschedule, change_mentor hoặc refund.",
    };
  }

  const booking = await Booking.findOne({ userId: uid, ...q });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  if (isLearningPathOrAssessmentBooking(booking)) {
    return {
      ok: false,
      status: 400,
      error: "Buổi lộ trình và buổi đánh giá 0đ không đổi mentor hay hoàn tiền theo từng buổi. Vui lòng đặt lại buổi trên trang lộ trình.",
    };
  }
  if (String(booking.cancelledBy || "") !== "mentor" || booking.status !== "cancelled") {
    return { ok: false, status: 400, error: "Booking không ở trạng thái chờ xử lý sau mentor hủy." };
  }
  if (String(booking.mentorCancelResolution || "") !== "awaiting_user") {
    return { ok: false, status: 400, error: "Bạn đã chọn phương án xử lý cho lịch hẹn này." };
  }
  if (String(booking.paymentStatus || "").toLowerCase() !== "paid") {
    return { ok: false, status: 400, error: "Chỉ áp dụng khi đã thanh toán." };
  }

  const now = new Date();
  booking.mentorCancelResolution = choice;
  booking.mentorCancelResolutionAt = now;

  if (choice === "change_mentor") {
    const creditVnd = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
    booking.rebookCreditVnd = creditVnd > 0 ? creditVnd : null;
    booking.rebookCreditStatus = creditVnd > 0 ? "available" : "";
    if (!(await claimMentorCancelChoice(booking._id, choice, now))) return MENTOR_CANCEL_CHOICE_TAKEN;
    await booking.save();
    const mentor = await Mentor.findById(booking.mentorId).lean();
    await notifyBookingOwner(booking.userId, {
      type: "system",
      title: "Đổi mentor — dùng số tiền đã trả",
      body:
        creditVnd > 0
          ? `Bạn có ${creditVnd.toLocaleString("vi-VN")}₫ để đặt mentor khác (không cần CK lại nếu giá buổi mới ≤ số này).`
          : "Hãy chọn mentor khác để đặt lịch mới.",
      metadata: { bookingId: booking._id, actionUrl: `/mentors?rebookFrom=${booking._id}` },
    });
    return {
      ok: true,
      booking: toPublicBooking(booking, mentor),
      resolution: choice,
      rebookCreditVnd: creditVnd,
    };
  }

  if (choice === "refund") {
    const dest = parseRefundDestination(body);
    if (!isValidRefundDestination(dest)) {
      return {
        ok: false,
        status: 400,
        error: "Vui lòng điền đầy đủ ngân hàng, số tài khoản (≥6 chữ số) và tên chủ tài khoản.",
        needRefundDestination: true,
      };
    }
    const refundPercent = 100;
    if (!(await claimMentorCancelChoice(booking._id, choice, now))) return MENTOR_CANCEL_CHOICE_TAKEN;
    let settlement = await applyUserCancellationLedger(booking, refundPercent, { trustPaidStatus: true });
    if (settlement.ledger === "refund_already_requested") {
      await releaseMentorCancelChoice(booking._id, choice);
      return { ok: false, status: 400, error: "Yêu cầu hoàn tiền chỉ được gửi một lần." };
    }
    booking.refundReceiveBankName = dest.bank;
    booking.refundReceiveAccountNumber = dest.acct;
    booking.refundReceiveAccountHolder = dest.holder;
    booking.cancelRefundPercent = refundPercent;
    booking.cancelRefundAmountVnd = settlement.refundAmountVnd;
    booking.cancelRetainedAmountVnd = settlement.retainedAmountVnd;
    booking.paymentStatus = deriveBookingPaymentStatusAfterUserCancel(settlement, {
      paymentStatus: "paid",
    });
    await booking.save();
    const mentor = await Mentor.findById(booking.mentorId).lean();
    return {
      ok: true,
      booking: toPublicBooking(booking, mentor),
      resolution: choice,
      refundAmountVnd: settlement.refundAmountVnd,
    };
  }

  /** reschedule — cùng mentor, slot mới */
  const newDateRaw = typeof body?.newDate === "string" ? body.newDate.trim() : "";
  const newTime = String(body?.newTimeSlot ?? body?.newTime ?? "").trim();
  if (!newDateRaw || !newTime || !/^\d{1,2}:\d{2}$/.test(newTime)) {
    return { ok: false, status: 400, error: "Thiếu newDate hoặc newTimeSlot (HH:mm) khi đổi lịch." };
  }

  const newDateNorm = normalizeBookingDate(newDateRaw);
  const [th, tm] = newTime.split(":").map(Number);
  const newSlot = `${String(th).padStart(2, "0")}:${String(tm || 0).padStart(2, "0")}`;
  const mentorDoc = await Mentor.findById(booking.mentorId).select("availableSlots recurringSchedule blockedDates").lean();
  const allowedSlots = getMentorSlotsForDate(mentorDoc, newDateNorm);
  if (Array.isArray(allowedSlots)) {
    if (allowedSlots.length === 0) return { ok: false, status: 400, error: "Mentor không mở lịch cho ngày này." };
    if (!allowedSlots.includes(newSlot)) {
      return { ok: false, status: 400, error: "Khung giờ mới không nằm trong lịch mentor mở." };
    }
  }
  const rescheduleAt = parseBookingDateTime(newDateNorm, newSlot);
  if (!rescheduleAt || Number.isNaN(rescheduleAt.getTime())) {
    return { ok: false, status: 400, error: "Ngày/giờ đổi lịch không hợp lệ." };
  }
  if (!isBookingSlotInFuture(newDateNorm, newSlot)) {
    return { ok: false, status: 400, error: "Không thể chọn khung giờ trong quá khứ." };
  }
  const dup = await Booking.findOne({
    mentorId: booking.mentorId,
    date: newDateNorm,
    timeSlot: newSlot,
    status: { $in: ["pending", "confirmed", "in_progress"] },
    _id: { $ne: booking._id },
  })
    .select("_id")
    .lean();
  if (dup) return { ok: false, status: 409, error: "Khung giờ mới đã có người đặt." };
  const userConflict = await findCandidateBookingConflict(booking.userId, {
    date: newDateNorm,
    timeSlot: newSlot,
    durationMinutes: booking.durationMinutes,
    excludeBookingId: booking._id,
  });
  if (userConflict) return { ok: false, status: 409, error: candidateConflictMessage(userConflict) };

  if (!(await claimMentorCancelChoice(booking._id, choice, now))) return MENTOR_CANCEL_CHOICE_TAKEN;

  const entry = {
    oldDate: booking.date,
    oldTimeSlot: booking.timeSlot,
    newDate: newDateNorm,
    newTimeSlot: newSlot,
    reason: "Học viên đổi lịch sau mentor hủy",
    changedBy: "user",
    changedAt: now,
  };
  booking.rescheduleHistory = [...(booking.rescheduleHistory || []), entry];
  booking.date = newDateNorm;
  booking.staleFlaggedAt = undefined;
  booking.timeSlot = newSlot;
  booking.status = "confirmed";
  booking.cancelledBy = "";
  booking.cancelReason = "";
  booking.cancelledAt = null;
  booking.cancelRefundPercent = null;
  booking.cancelRefundAmountVnd = null;
  booking.cancelRetainedAmountVnd = null;
  try {
    await booking.save();
  } catch (error) {
    await releaseMentorCancelChoice(booking._id, choice);
    if (error?.code === 11000) return { ok: false, status: 409, error: "Khung giờ mới vừa có người đặt. Chọn giờ khác." };
    throw error;
  }

  const mentor = await Mentor.findById(booking.mentorId).lean();
  await notifyBookingOwner(booking.userId, {
    type: "system",
    title: "Đã đổi lịch buổi hẹn",
    body: `Lịch mới: ${booking.date} lúc ${booking.timeSlot}. Buổi vẫn giữ nguyên thanh toán.`,
    metadata: { bookingId: booking._id, actionUrl: `/session/${booking._id}` },
  });
  return { ok: true, booking: toPublicBooking(booking, mentor), resolution: choice };
}

/** HV bổ sung STK nhận hoàn khi mentor hủy (chưa có TK lúc hủy). */
export async function updateMyBookingRefundDestination(userId, rawId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const uid = String(userId).trim();
  const q = bookingQueryForUser(rawId);
  if (!q) return { ok: false, status: 400, error: "Thiếu id booking." };

  const booking = await Booking.findOne({ userId: uid, ...q });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };

  if (String(booking.paymentStatus || "").toLowerCase() !== "refund_pending") {
    return {
      ok: false,
      status: 400,
      error: "Chỉ cập nhật STK khi lịch đang chờ hoàn tiền.",
    };
  }
  if (booking.refundCompletedAt) {
    return { ok: false, status: 400, error: "Admin đã xác nhận hoàn tiền — không thể đổi STK." };
  }

  const dest = parseRefundDestination(body);
  if (!isValidRefundDestination(dest)) {
    return {
      ok: false,
      status: 400,
      error: "Vui lòng điền đầy đủ ngân hàng, số tài khoản (≥6 chữ số) và tên chủ tài khoản.",
    };
  }

  booking.refundReceiveBankName = dest.bank;
  booking.refundReceiveAccountNumber = dest.acct;
  booking.refundReceiveAccountHolder = dest.holder;
  await booking.save();

  const mentor = await Mentor.findById(booking.mentorId).lean();
  return { ok: true, booking: toPublicBooking(booking, mentor) };
}

export async function rescheduleMentorBooking(mentorUserId, rawId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const mentor = await getMentorByUserId(mentorUserId);
  if (!mentor?._id) return { ok: false, status: 404, error: "Không tìm thấy hồ sơ mentor." };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };

  const newDateRaw = typeof body?.newDate === "string" ? body.newDate.trim() : "";
  const newTime = String(body?.newTimeSlot ?? body?.newTime ?? "").trim();
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 2000) : "";
  if (!newDateRaw || !newTime || !/^\d{1,2}:\d{2}$/.test(newTime)) {
    return { ok: false, status: 400, error: "Thiếu newDate hoặc newTimeSlot (HH:mm)." };
  }

  const booking = await Booking.findOne({ _id: rawId, mentorId: mentor._id });
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy booking." };
  if (Array.isArray(booking.rescheduleHistory) && booking.rescheduleHistory.length >= 1) {
    return { ok: false, status: 400, error: "Mỗi lịch hẹn chỉ được dời 1 lần." };
  }
  if (["cancelled", "completed", "no_show"].includes(booking.status)) {
    return { ok: false, status: 400, error: "Không thể đổi lịch booking ở trạng thái này." };
  }
  const windowCheck = assertRescheduleWindow(booking);
  if (!windowCheck.ok) return windowCheck;

  const newDateNorm = normalizeBookingDate(newDateRaw);
  const [th, tm] = newTime.split(":").map(Number);
  const newSlot = `${String(th).padStart(2, "0")}:${String(tm || 0).padStart(2, "0")}`;
  const mentorDoc = await Mentor.findById(booking.mentorId).select("availableSlots recurringSchedule blockedDates").lean();
  const allowedSlots = getMentorSlotsForDate(mentorDoc, newDateNorm);
  if (Array.isArray(allowedSlots)) {
    if (allowedSlots.length === 0) return { ok: false, status: 400, error: "Mentor không mở lịch cho ngày này." };
    if (!allowedSlots.includes(newSlot)) return { ok: false, status: 400, error: "Khung giờ mới không nằm trong lịch mentor mở." };
  }
  const rescheduleAt = parseBookingDateTime(newDateNorm, newSlot);
  if (!rescheduleAt || Number.isNaN(rescheduleAt.getTime())) {
    return { ok: false, status: 400, error: "Ngày/giờ đổi lịch không hợp lệ." };
  }
  if (!isBookingSlotInFuture(newDateNorm, newSlot)) {
    return { ok: false, status: 400, error: "Không thể chọn khung giờ trong quá khứ." };
  }
  const dup = await Booking.findOne({
    mentorId: booking.mentorId,
    date: newDateNorm,
    timeSlot: newSlot,
    status: { $in: ["pending", "confirmed", "in_progress"] },
    _id: { $ne: booking._id },
  }).select("_id").lean();
  if (dup) return { ok: false, status: 409, error: "Khung giờ mới đã có người đặt." };
  const menteeConflict = await findCandidateBookingConflict(booking.userId, {
    date: newDateNorm,
    timeSlot: newSlot,
    durationMinutes: booking.durationMinutes,
    excludeBookingId: booking._id,
  });
  if (menteeConflict) return { ok: false, status: 409, error: MENTEE_BUSY_MESSAGE };

  booking.rescheduleHistory = [
    ...(booking.rescheduleHistory || []),
    { oldDate: booking.date, oldTimeSlot: booking.timeSlot, newDate: newDateNorm, newTimeSlot: newSlot, reason, changedBy: "mentor", changedAt: new Date() },
  ];
  booking.date = newDateNorm;
  booking.staleFlaggedAt = undefined;
  booking.timeSlot = newSlot;
  if (booking.status !== "pending") booking.status = "confirmed";
  await booking.save();
  await booking.populate([
    { path: "userId", select: "name email avatar" },
    { path: "mentorId", select: "name title company avatar publicId userId", populate: { path: "userId", select: "email" } }
  ]);

  await notifyBookingOwner(booking.userId?._id || booking.userId, {
    type: "system",
    title: "Lịch hẹn đã được mentor dời",
    body: `Mentor đã dời lịch sang ${booking.date} lúc ${booking.timeSlot}.${reason ? ` Lý do: ${reason}` : ""}`,
    metadata: {
      bookingId: booking._id,
      mentorId: booking.mentorId?._id || booking.mentorId,
      actionUrl: `/session/${booking._id}`,
    },
  });
  return { ok: true, booking: toPublicBooking(booking) };
}

export async function getMentorBookedSlots(mentorKey) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };

  const or = [{ publicId: mentorKey }];
  if (mongoose.isValidObjectId(mentorKey)) or.push({ _id: mentorKey });

  const mentor = await Mentor.findOne({ $or: or }).select("_id").lean();
  if (!mentor) return { ok: false, status: 404, error: "Không tìm thấy mentor." };

  const now = new Date();

  // Không đếm slot là "đã đặt" khi booking đang chờ CK nhưng đã quá hạn thanh toán.
  // Trường hợp này xảy ra khi mentee đóng trình duyệt trước khi polling FE kịp expire booking.
  const rows = await Booking.find({
    mentorId: mentor._id,
    status: { $in: ["pending", "confirmed", "in_progress"] },
    $nor: [
      {
        status: "pending",
        paymentStatus: "pending",
        paymentMethod: "transfer",
        paymentExpiresAt: { $lte: now },
      },
      // Old-format bookings that lack paymentExpiresAt: expired when createdAt + timeout has passed.
      {
        status: "pending",
        paymentStatus: "pending",
        paymentMethod: "transfer",
        paymentExpiresAt: { $exists: false },
        createdAt: { $lte: new Date(now.getTime() - TRANSFER_PAYMENT_TIMEOUT_MS) },
      },
    ],
  })
    .select("date timeSlot")
    .lean();

  const booked = {};
  for (const r of rows) {
    if (!booked[r.date]) booked[r.date] = [];
    booked[r.date].push(r.timeSlot);
  }

  return { ok: true, booked };
}

/** A-03: trạng thái cuối, admin không đổi tiếp qua thao tác trạng thái. */
const ADMIN_TERMINAL_STATUSES = new Set(["completed", "cancelled", "no_show"]);

/**
 * Admin hủy một buổi (thay cho `booking.status = "cancelled"` trần ở route trạng thái cũ, vốn giữ `paid`,
 * không hoàn tiền và không trả buổi lộ trình về `planned`). Cùng quy tắc với `cancelBookingsOfSuspendedMentor`:
 * - buổi lộ trình / đánh giá 0đ → `closeLearningPathOrAssessmentBooking` (không hoàn riêng, buổi mở đặt lại);
 * - buổi đã trả → hoàn 100% (`refund_pending`, học viên điền tài khoản nhận hoàn);
 * - chưa trả → `failed`; học viên đã báo chuyển khoản mà tiền chưa khớp → chặn, đối soát trước.
 */
export async function cancelBookingByAdmin(rawId, { reason = "", adminUserId = null } = {}) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };
  const note = String(reason || "").trim().slice(0, 500);
  if (note.length < 5) return { ok: false, status: 400, error: "Cần lý do hủy (tối thiểu 5 ký tự) để gửi cho học viên và cố vấn." };

  const booking = await Booking.findById(rawId);
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy lịch hẹn." };
  if (ADMIN_TERMINAL_STATUSES.has(booking.status)) {
    return { ok: false, status: 409, error: "Lịch hẹn đã kết thúc (hoàn thành, đã hủy hoặc vắng mặt), không hủy được nữa." };
  }
  const payStatus = String(booking.paymentStatus || "").toLowerCase();
  if (payStatus === "pending" && booking.transferSubmittedAt) {
    return {
      ok: false,
      status: 409,
      error: "Học viên đã báo chuyển khoản cho buổi này. Đối soát sao kê (xác nhận hoặc chờ SePay) trước khi hủy.",
    };
  }
  const cancelReason = `Admin hủy buổi. Lý do: ${note}`;
  const mentorLean = await Mentor.findById(booking.mentorId).select("userId").lean();
  const notifyMentor = (body) => notifyMentorBooking(mentorLean?.userId, "booking_change", {
    type: "booking_cancelled",
    title: "Admin đã hủy một buổi hẹn",
    body,
    metadata: { bookingId: booking._id, actionUrl: `/mentor/meeting-detail/${booking._id}` },
  });

  if (isLearningPathOrAssessmentBooking(booking)) {
    const closed = await closeLearningPathOrAssessmentBooking(booking, { cancelledBy: "system", reason: cancelReason });
    if (!closed) return { ok: false, status: 409, error: "Lịch hẹn vừa đổi trạng thái. Vui lòng tải lại trang." };
    await notifyBookingOwner(closed.booking.userId, {
      type: "booking_cancelled",
      title: "Buổi hẹn đã bị hủy",
      body: `Buổi ${closed.booking.date} lúc ${closed.booking.timeSlot} đã bị Admin hủy. Lý do: ${note}. ${learningPathCancelNotice(closed.booking)}`,
      metadata: { bookingId: closed.booking._id, actionUrl: `/session/${closed.booking._id}` },
    });
    await notifyMentor(`Buổi ${closed.booking.date} lúc ${closed.booking.timeSlot} đã bị Admin hủy. Lý do: ${note}.`);
    return { ok: true, booking: closed.booking, refundAmountVnd: 0, learningPathSessionReopened: closed.sessionReopened };
  }

  const paidTotal = Math.round(Number(booking.totalAmount ?? booking.price ?? 0));
  const paidBooking = payStatus === "paid" && paidTotal > 0;
  const settlement = await applyUserCancellationLedger(booking, 100);
  if (settlement.ledger === "refund_already_requested") {
    return { ok: false, status: 409, error: "Buổi này đã có yêu cầu hoàn tiền." };
  }
  const set = { status: "cancelled", cancelledBy: "system", cancelReason, cancelledAt: new Date() };
  if (paidBooking) {
    Object.assign(set, {
      cancelRefundPercent: 100,
      cancelRefundAmountVnd: settlement.refundAmountVnd,
      cancelRetainedAmountVnd: settlement.retainedAmountVnd,
      paymentStatus: deriveBookingPaymentStatusAfterUserCancel(settlement, { paymentStatus: payStatus }),
    });
  } else if (payStatus === "pending") {
    set.paymentStatus = "failed";
  }
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: booking.status, paymentStatus: booking.paymentStatus },
    { $set: set },
    { returnDocument: "after" },
  );
  if (!updated) return { ok: false, status: 409, error: "Lịch hẹn vừa đổi trạng thái. Vui lòng tải lại trang." };

  const refundVnd = Math.round(Number(updated.cancelRefundAmountVnd) || 0);
  await notifyBookingOwner(updated.userId, {
    type: "booking_cancelled",
    title: "Buổi hẹn đã bị hủy",
    body: refundVnd > 0
      ? `Buổi ${updated.date} lúc ${updated.timeSlot} đã bị Admin hủy. Lý do: ${note}. Bạn được hoàn 100% (${refundVnd.toLocaleString("vi-VN")}₫): vào trang buổi hẹn để điền tài khoản nhận hoàn.`
      : `Buổi ${updated.date} lúc ${updated.timeSlot} đã bị Admin hủy. Lý do: ${note}. Bạn chưa thanh toán nên không phát sinh chi phí.`,
    metadata: { bookingId: updated._id, actionUrl: `/session/${updated._id}`, refundAmountVnd: refundVnd },
  });
  if (["confirmed", "in_progress"].includes(booking.status)) {
    await notifyMentor(`Buổi ${updated.date} lúc ${updated.timeSlot} đã bị Admin hủy. Lý do: ${note}.`);
  }
  return { ok: true, booking: updated, refundAmountVnd: refundVnd };
}

/**
 * Admin chốt "Hoàn thành" (ghi tiền mentor). Trước đây route trạng thái cho chốt cả buổi chưa diễn ra, buổi lộ trình
 * (không ghi kết quả LearningPathSession) và buổi đang có báo vắng.
 */
export async function completeBookingByAdmin(rawId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  if (!mongoose.isValidObjectId(rawId)) return { ok: false, status: 400, error: "id booking không hợp lệ." };
  const booking = await Booking.findById(rawId);
  if (!booking) return { ok: false, status: 404, error: "Không tìm thấy lịch hẹn." };
  if (!ACTIVE_SESSION_STATUSES.includes(booking.status)) {
    return { ok: false, status: 409, error: "Chỉ chốt hoàn thành buổi đã xác nhận hoặc đang diễn ra." };
  }
  if (isLearningPathOrAssessmentBooking(booking)) {
    return { ok: false, status: 409, error: "Buổi lộ trình và buổi đánh giá do cố vấn ghi kết quả trên trang lộ trình, Admin không chốt thay." };
  }
  const payGate = assertBookingPaidBeforeActiveStatus(booking, "completed");
  if (!payGate.ok) return payGate;
  if (!isBookingAtOrPastStart(booking)) {
    return { ok: false, status: 409, error: "Buổi chưa tới giờ bắt đầu, chưa chốt hoàn thành được." };
  }
  const marked = await markBookingCompletedUnlessDisputed(booking._id);
  if (!marked.ok) {
    return marked.reason === "disputed"
      ? { ok: false, status: 409, error: "Học viên đang báo cố vấn vắng mặt ở buổi này. Xử lý báo cáo ở trang Hỗ trợ trước." }
      : { ok: false, status: 409, error: "Lịch hẹn vừa đổi trạng thái. Vui lòng tải lại trang." };
  }
  const credit = await tryCreditMentorForCompletedBooking(booking._id);
  if (!credit.ok) console.error("[completeBookingByAdmin] mentor earnings:", credit.error || credit);
  return { ok: true, booking: await Booking.findById(booking._id) };
}

/**
 * Đóng tranh chấp vắng mặt khi Admin kết luận cố vấn CÓ mặt: chốt hoàn thành nếu buổi đã qua giờ tự hoàn thành
 * (cùng điều kiện `maybeAutoCompleteStaleBooking`); chưa qua thì để cố vấn tự kết thúc như thường.
 */
export async function settleBookingAfterNoShowDisputeDismissed(rawId) {
  if (!mongoose.isValidObjectId(String(rawId || ""))) return false;
  const booking = await Booking.findById(rawId);
  if (!booking || isLearningPathOrAssessmentBooking(booking)) return false;
  // Admin đã kết luận cố vấn có mặt: không cần chờ 24 giờ cho học viên báo vắng nữa.
  return maybeAutoCompleteStaleBooking(booking, { graceMinutesAfterEnd: 30 });
}

/** A-03: job quét tự chốt buổi quá giờ đủ điều kiện (cùng luật `maybeAutoCompleteStaleBooking`). */
export async function autoCompleteOverdueBooking(rawId) {
  if (!mongoose.isValidObjectId(String(rawId || ""))) return false;
  return maybeAutoCompleteStaleBooking(await Booking.findById(rawId));
}

/** Admin ghi vắng mặt ở trang Lịch hẹn: đóng luôn báo vắng đang mở của buổi, để không còn treo ở trang Hỗ trợ. */
export async function closeNoShowDisputes(bookingId, adminUserId, resolution) {
  if (!mongoose.isValidObjectId(String(bookingId || ""))) return 0;
  const res = await Report.updateMany(
    { targetType: "booking", targetId: bookingId, reason: "no_show", status: { $in: OPEN_REPORT_STATUSES } },
    { $set: { status: "resolved", resolution, resolvedAt: new Date(), ...(mongoose.isValidObjectId(String(adminUserId || "")) ? { resolvedBy: adminUserId } : {}) } },
  );
  return res.modifiedCount;
}
