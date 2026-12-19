/**
 * A-04: buổi bổ sung có phí của lộ trình (LP-13, quyết định 2) — giới hạn, thanh toán, khiếu nại.
 *
 * Trước đây mentor tự chấm "chưa đạt" rồi tự đặt giá buổi bổ sung tới 100 triệu, không giới hạn số lần, ứng viên
 * không có cách thanh toán (FE ghi "đang phát triển") và không có nút khiếu nại, nên lộ trình kẹt ở bước này.
 *
 *   - Giá ≤ giá một buổi 60 phút của mentor (`supplementaryPriceCap`); mỗi lộ trình tối đa
 *     SUPPLEMENTARY_MAX_PER_PATH buổi bổ sung (tính cả đề xuất đã bị huỷ).
 *   - Thanh toán: đường ray CK + SePay như lộ trình (Payment `learning_path`, `referenceModel: LearningPathSession`,
 *     mã PI ở `LearningPathSession.paymentRef`) → buổi `pending_payment → planned`, đặt lịch như buổi thường.
 *     Tiền vào doanh thu lộ trình (LP-16); mentor nhận phần của buổi khi buổi hoàn thành (LP-14).
 *   - Khiếu nại: ứng viên gửi lý do → Report (`targetType: mentor`) cho Admin. Admin xử lý ở tab «Cần xử lý»
 *     (`resolveSupplementaryDispute`): miễn phí buổi bổ sung (buổi mở đặt lịch, giá 0đ) hoặc giữ đề xuất (mentee trả
 *     tiền hoặc xin dừng lộ trình); vẫn có thể huỷ cả lộ trình (LP-15, hoàn cả buổi bổ sung đã trả mà chưa học).
 */
import mongoose from "mongoose";
import { LearningPath } from "../models/LearningPath.js";
import { LearningPathSession } from "../models/LearningPathSession.js";
import { Mentor } from "../models/Mentor.js";
import { Payment } from "../models/Payment.js";
import { Report } from "../models/Report.js";
import { User } from "../models/User.js";
import { httpError } from "../utils/apiErrors.js";
import { assertPaidMeetingReady } from "./jaasService.js";
import { generatePiOrderRef } from "../utils/orderRef.js";
import { newPaymentExpiresAt, transferPaymentExpiryMeta } from "../utils/transferPaymentExpiry.js";
import { runInTransaction } from "../helpers/dbHelper.js";
import { recordAdminTransferSuccess, recordTransferPending, recordTransferSubmitted } from "./paymentsService.js";
import { expireLearningPathTransferIfNeeded } from "./transferPaymentExpiryService.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { learningPathDTO, loadPathForCandidate } from "./learningPathsService.js";

export const SUPPLEMENTARY_MAX_PER_PATH = 2;
const PAYMENT_TYPE = "learning_path";
const REFERENCE_MODEL = "LearningPathSession";
const LOCKED_PAYMENT_STATUSES = ["held_inactive_account", "refund_pending", "refunded", "partial_refund"];

const ledgerFilter = (sessionId) => ({ type: PAYMENT_TYPE, provider: "transfer", referenceId: sessionId });
const isSupplementary = (s) => Number(s?.attempt) >= 3;

/** Giá một buổi 60 phút của mentor (`sessionTypes` trước, rồi `pricePerHour`, như `createBooking`). */
export function mentorSessionPrice(mentor) {
  const types = Array.isArray(mentor?.sessionTypes) ? mentor.sessionTypes : [];
  const typed = types.find((t) => t?.type === "mock_interview" && Number(t.price) > 0) ?? types.find((t) => Number(t?.price) > 0);
  if (typed) return Math.round((Number(typed.price) * 60) / (Number(typed.durationMinutes) || 60));
  return Math.max(0, Math.round(Number(mentor?.pricePerHour) || 0));
}

/**
 * Trần giá buổi bổ sung: giá một buổi của mentor; mentor chưa có giá thì lấy phần tiền trung bình một buổi gốc
 * của lộ trình. Kẹp thêm bởi `hardMax` (trần cũ của Joi).
 */
export function supplementaryPriceCap(mentor, sessions, hardMax) {
  const mentorPrice = mentorSessionPrice(mentor);
  const originals = (sessions ?? []).filter((s) => Number(s.attempt) === 1);
  const avgShare = originals.length
    ? Math.round(originals.reduce((sum, s) => sum + (Number(s.shareAmount) || 0), 0) / originals.length)
    : 0;
  const cap = mentorPrice > 0 ? mentorPrice : avgShare;
  return Math.min(hardMax, cap);
}

/** Số buổi bổ sung đã đề xuất trong lộ trình (kể cả đã huỷ). */
export function supplementaryCount(sessions) {
  return (sessions ?? []).filter(isSupplementary).length;
}

function paymentDTO(payment) {
  const expiry = transferPaymentExpiryMeta(payment);
  const submittedAt = payment.providerResponse?.submittedAt ?? null;
  let status = "pending";
  if (payment.status === "success") status = "paid";
  else if (payment.status === "cancelled" || expiry.expired) status = "expired";
  else if (submittedAt) status = "submitted";
  return {
    paymentId: String(payment._id),
    orderRef: payment.providerRef,
    amount: payment.amount,
    status,
    submittedAt,
    paymentExpiresAt: expiry.paymentExpiresAt,
    expiresInMs: expiry.expiresInMs,
    timeoutMinutes: expiry.timeoutMinutes,
  };
}

async function loadSupplementaryForCandidate(actor, pathId, sessionId) {
  const path = await loadPathForCandidate(actor, pathId);
  if (!mongoose.isValidObjectId(sessionId)) throw httpError(400, "Mã buổi không hợp lệ.");
  const session = await LearningPathSession.findOne({ _id: sessionId, pathId: path._id }).lean();
  if (!session) throw httpError(404, "Không tìm thấy buổi này trong lộ trình.");
  if (!isSupplementary(session)) throw httpError(409, "Buổi này không phải buổi bổ sung có phí.");
  return { path, session };
}

/**
 * Ứng viên lấy mã CK cho buổi bổ sung `pending_payment` (`POST /api/learning-paths/:id/sessions/:sid/checkout`).
 * Giống `checkoutLearningPath`: giao dịch còn hạn thì trả lại đúng mã cũ; chưa có / hết hạn thì sinh mã PI mới
 * bằng compare-and-set trên `LearningPathSession.paymentRef`.
 */
export async function checkoutSupplementarySession(actor, pathId, sessionId, _retry = 0) {
  const { path, session } = await loadSupplementaryForCandidate(actor, pathId, sessionId);
  if (path.status !== "active") throw httpError(409, "Lộ trình không còn đang học nên không thanh toán buổi bổ sung được.");
  if (session.status !== "pending_payment") throw httpError(409, "Buổi bổ sung này đã được thanh toán hoặc đã huỷ.");
  const amount = Number(session.shareAmount);
  if (!Number.isInteger(amount) || amount <= 0) throw httpError(409, "Giá buổi bổ sung không hợp lệ. Liên hệ hỗ trợ.");
  assertPaidMeetingReady();

  let payment = await Payment.findOne(ledgerFilter(session._id));
  if (payment) {
    if (payment.status === "success") throw httpError(409, "Buổi bổ sung đã được ghi nhận thanh toán. Vui lòng tải lại trang.");
    if (LOCKED_PAYMENT_STATUSES.includes(payment.status)) throw httpError(409, "Giao dịch đang được đối soát. Vui lòng liên hệ hỗ trợ.");
    if (payment.status === "pending") {
      await expireLearningPathTransferIfNeeded(payment);
      if (payment.status === "pending" && payment.providerRef === session.paymentRef) {
        return { learningPath: await learningPathDTO(path), payment: paymentDTO(payment) };
      }
    }
  }

  const inFlight = Boolean(session.paymentRef) && (!payment || payment.providerRef !== session.paymentRef);
  let orderRef = session.paymentRef;
  if (!inFlight) {
    orderRef = generatePiOrderRef();
    const claimed = await LearningPathSession.updateOne(
      { _id: session._id, status: "pending_payment", paymentRef: session.paymentRef ? session.paymentRef : { $in: ["", null] } },
      { $set: { paymentRef: orderRef } },
    );
    if (claimed.modifiedCount === 0) {
      if (_retry >= 2) throw httpError(409, "Đang tạo giao dịch thanh toán. Vui lòng tải lại trang.");
      return checkoutSupplementarySession(actor, pathId, sessionId, _retry + 1);
    }
  }
  const paymentExpiresAt = newPaymentExpiresAt();
  if (payment) {
    await Payment.updateOne(
      {
        _id: payment._id,
        status: { $in: ["pending", "cancelled", "failed"] },
        $or: [{ providerRef: { $ne: orderRef } }, { status: { $ne: "pending" } }],
      },
      {
        $set: {
          status: "pending", amount, referenceModel: REFERENCE_MODEL, providerRef: orderRef, paymentExpiresAt,
          providerResponse: { channel: "bank_transfer", reopenedAt: new Date().toISOString(), learningPathId: String(path._id) },
        },
        $unset: { failureReason: "" },
      },
    );
  } else {
    const ledger = await recordTransferPending({
      userId: path.candidateId,
      type: PAYMENT_TYPE,
      referenceModel: REFERENCE_MODEL,
      referenceId: session._id,
      amount,
      providerRef: orderRef,
      paymentExpiresAt,
    });
    if (!ledger.ok) throw httpError(500, ledger.error || "Không tạo được giao dịch chuyển khoản.");
  }
  payment = await Payment.findOne(ledgerFilter(session._id));
  if (!payment || payment.status !== "pending" || payment.providerRef !== orderRef) {
    throw httpError(409, "Giao dịch vừa thay đổi trạng thái. Vui lòng tải lại trang.");
  }
  return { learningPath: await learningPathDTO(path), payment: paymentDTO(payment) };
}

/** Ứng viên báo "Tôi đã chuyển khoản" cho buổi bổ sung. */
export async function submitSupplementarySessionTransfer(actor, pathId, sessionId) {
  const { path, session } = await loadSupplementaryForCandidate(actor, pathId, sessionId);
  if (session.status !== "pending_payment") throw httpError(409, "Buổi bổ sung không ở trạng thái chờ thanh toán.");
  const payment = await Payment.findOne(ledgerFilter(session._id));
  if (!payment || payment.providerRef !== session.paymentRef) {
    throw httpError(404, "Chưa có giao dịch chuyển khoản. Bấm thanh toán để lấy mã chuyển khoản.");
  }
  await expireLearningPathTransferIfNeeded(payment);
  if (payment.status === "cancelled") throw httpError(409, "Mã chuyển khoản đã hết hạn. Bấm thanh toán lại để lấy mã mới.");
  const meta = await recordTransferSubmitted({
    userId: path.candidateId, type: PAYMENT_TYPE, referenceId: session._id, paymentRef: payment.providerRef, submittedAt: new Date(),
  });
  if (!meta.ok) throw httpError(400, meta.error || "Không lưu được thông tin chuyển khoản.");
  const updated = await Payment.findById(payment._id).lean();
  return { learningPath: await learningPathDTO(path), payment: paymentDTO(updated) };
}

/**
 * Xác nhận đã nhận tiền buổi bổ sung (SePay hoặc admin): Payment → `success`, buổi `pending_payment → planned`.
 * Idempotent như `confirmLearningPathTransfer`.
 */
export async function confirmSupplementarySessionTransfer(sessionId, options = {}) {
  if (!mongoose.isValidObjectId(sessionId)) return { ok: false, status: 400, error: "Mã buổi không hợp lệ." };
  const force = Boolean(options.force);
  const forceNote = String(options.forceNote || "").trim();
  if (force && forceNote.length < 3) return { ok: false, status: 400, error: "Xác nhận ngoại lệ cần lý do (ít nhất 3 ký tự)." };

  const session = await LearningPathSession.findById(sessionId).lean();
  if (!session || !isSupplementary(session)) return { ok: false, status: 404, error: "Không tìm thấy buổi bổ sung." };
  const path = await LearningPath.findById(session.pathId).lean();
  const payment = await Payment.findOne(ledgerFilter(session._id)).lean();
  if (session.status !== "pending_payment") {
    if (payment?.status === "success") return { ok: true, idempotent: true };
    return { ok: false, status: 409, error: "Buổi bổ sung không ở trạng thái chờ thanh toán." };
  }
  if (!path || path.status !== "active") return { ok: false, status: 409, error: "Lộ trình không còn đang học; cần đối soát tay khoản tiền này." };
  if (!payment) return { ok: false, status: 400, error: "Buổi bổ sung chưa có giao dịch chuyển khoản." };
  if (LOCKED_PAYMENT_STATUSES.includes(payment.status)) {
    return { ok: false, status: 409, error: "Giao dịch đang đối soát hoặc đã hoàn tiền; không xác nhận lại được." };
  }
  const lateTransfer = payment.status === "cancelled" && payment.failureReason === "payment_timeout";
  if (lateTransfer && !(options.allowExpired && force)) {
    return { ok: false, status: 409, error: "Mã chuyển khoản đã hết hạn. Nếu đã nhận tiền, admin xác nhận ngoại lệ kèm lý do đối soát." };
  }
  if (!lateTransfer && !["pending", "success"].includes(payment.status)) {
    return { ok: false, status: 409, error: "Giao dịch đã hết hạn hoặc bị hủy. Ứng viên cần tạo mã chuyển khoản mới." };
  }
  if (!force && !payment.providerResponse?.submittedAt) return { ok: false, status: 400, error: "Ứng viên chưa báo «Đã chuyển khoản»." };
  if (options.amount !== undefined && Math.round(Number(options.amount)) !== payment.amount) {
    return { ok: false, status: 400, error: "Số tiền nhận được không khớp giá buổi bổ sung." };
  }
  if (payment.amount !== session.shareAmount) return { ok: false, status: 409, error: "Số tiền giao dịch lệch giá buổi bổ sung, cần đối soát tay." };

  const paidAt = new Date();
  let opened = false;
  try {
    await runInTransaction(async (txn) => {
      const ledger = await recordAdminTransferSuccess({
        userId: path.candidateId,
        type: PAYMENT_TYPE,
        referenceModel: REFERENCE_MODEL,
        referenceId: session._id,
        amount: payment.amount,
        adminUserId: options.adminUserId || "",
        forceConfirm: force,
        forceNote,
        session: txn,
      });
      if (!ledger.ok && !ledger.idempotent) throw new Error(`ERR_LEDGER:${ledger.error || ""}`);
      const res = await LearningPathSession.updateOne(
        { _id: session._id, status: "pending_payment" },
        { $set: { status: "planned", paidAt } },
        txn ? { session: txn } : {},
      );
      opened = res.modifiedCount === 1;
    });
  } catch (error) {
    console.error("[confirmSupplementarySessionTransfer]", error?.message || error);
    return { ok: false, status: 500, error: "Không ghi nhận được thanh toán buổi bổ sung." };
  }
  if (!opened) return { ok: true, idempotent: true };

  const mentor = await Mentor.findById(path.mentorId).select("userId name").lean();
  const amount = `${session.shareAmount.toLocaleString("vi-VN")}₫`;
  await deliverNotification(path.candidateId, {
    type: "learning_path_paid",
    title: "Đã nhận thanh toán buổi bổ sung",
    body: `Buổi bổ sung "${session.title}" (${amount}) đã mở. Bạn có thể đặt lịch với ${mentor?.name || "mentor"}.`,
    metadata: { learningPathId: path._id, learningPathSessionId: session._id, actionUrl: `/learning-paths/${path._id}` },
  }).catch(() => {});
  if (mentor?.userId) {
    await deliverNotification(mentor.userId, {
      type: "learning_path_paid",
      title: "Mentee đã thanh toán buổi bổ sung",
      body: `Buổi bổ sung "${session.title}" (${amount}) đã được thanh toán.`,
      mentorPrefKey: "booking_request",
      metadata: { learningPathId: path._id, actionUrl: `/mentor/learning-paths/${path._id}/edit` },
    }).catch(() => {});
  }
  return { ok: true };
}

/** SePay: giao dịch CK buổi bổ sung đang chờ có mã `orderRef` (xem `findPendingLearningPathTargets`). */
export async function findPendingSupplementaryTargets(orderRef) {
  if (!orderRef) return [];
  const payments = await Payment.find({
    type: PAYMENT_TYPE, referenceModel: REFERENCE_MODEL, provider: "transfer", status: "pending", providerRef: orderRef,
  })
    .select("_id userId referenceId amount providerRef providerResponse paymentExpiresAt createdAt")
    .lean();
  const targets = [];
  for (const p of payments) {
    if (transferPaymentExpiryMeta(p).expired) continue;
    const session = await LearningPathSession.findOne({ _id: p.referenceId, status: "pending_payment", paymentRef: p.providerRef })
      .select("_id")
      .lean();
    if (!session) continue;
    targets.push({
      entityType: PAYMENT_TYPE,
      supplementary: true,
      entityId: String(session._id),
      paymentId: String(p._id),
      userId: String(p.userId),
      expectedAmount: Math.round(Number(p.amount ?? 0)),
      transferSubmittedAt: p.providerResponse?.submittedAt ?? null,
    });
  }
  return targets;
}

/**
 * Ứng viên khiếu nại đề xuất buổi bổ sung (`POST /api/learning-paths/:id/sessions/:sid/supplementary/dispute`):
 * tạo Report cho Admin (một buổi một khiếu nại), báo mentor. Buổi vẫn chờ thanh toán; Admin quyết định.
 */
export async function disputeSupplementarySession(actor, pathId, sessionId, body = {}) {
  const { path, session } = await loadSupplementaryForCandidate(actor, pathId, sessionId);
  if (session.status !== "pending_payment") throw httpError(409, "Chỉ khiếu nại được buổi bổ sung đang chờ thanh toán.");
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 2000) : "";
  if (reason.length < 10) throw httpError(400, "Nhập lý do khiếu nại (ít nhất 10 ký tự).");
  if (session.disputeReportId) throw httpError(409, "Bạn đã gửi khiếu nại cho buổi bổ sung này. Admin đang xem xét.");

  const sessions = await LearningPathSession.find({ pathId: path._id }).select("attempt").lean();
  const report = await Report.create({
    reportedBy: path.candidateId,
    targetType: "mentor",
    targetId: path.mentorId,
    reason: "other",
    description:
      `[Khiếu nại buổi bổ sung lộ trình] Lộ trình ${path._id}, buổi ${session.order} lần ${session.attempt} ` +
      `(${supplementaryCount(sessions)}/${SUPPLEMENTARY_MAX_PER_PATH} buổi bổ sung), giá ${Number(session.shareAmount).toLocaleString("vi-VN")}₫. ` +
      `Lý do: ${reason}`,
  });
  const claimed = await LearningPathSession.updateOne(
    { _id: session._id, disputeReportId: null },
    { $set: { disputeReportId: report._id } },
  );
  if (claimed.modifiedCount !== 1) {
    await Report.deleteOne({ _id: report._id });
    throw httpError(409, "Bạn đã gửi khiếu nại cho buổi bổ sung này. Admin đang xem xét.");
  }
  const mentor = await Mentor.findById(path.mentorId).select("userId").lean();
  const candidate = await User.findById(path.candidateId).select("name").lean();
  if (mentor?.userId) {
    await deliverNotification(mentor.userId, {
      type: "learning_path_session_result",
      title: "Mentee khiếu nại buổi bổ sung",
      body: `${candidate?.name || "Mentee"} đã gửi khiếu nại về buổi bổ sung của buổi ${session.order}. Admin sẽ xem xét.`,
      metadata: { learningPathId: path._id, actionUrl: `/mentor/learning-paths/${path._id}/edit` },
    }).catch(() => {});
  }
  return { learningPath: await learningPathDTO(path), reportId: String(report._id) };
}

/**
 * Admin xử lý khiếu nại buổi bổ sung (`POST /api/admin/learning-paths/:id/sessions/:sid/dispute/resolve`).
 * Trước đây khiếu nại không có thao tác xử lý: buổi nằm ở `pending_payment` mãi, các buổi sau bị khoá, Admin chỉ
 * huỷ được cả lộ trình.
 *   - `waive`: khiếu nại đúng. Buổi bổ sung miễn phí: `pending_payment → planned`, `shareAmount` 0 (mentor dạy không
 *     nhận thêm, như buổi học lại miễn phí), giao dịch CK đang chờ bị huỷ.
 *   - `keep`: giữ đề xuất. Buổi vẫn chờ thanh toán; mentee trả tiền hoặc xin dừng lộ trình.
 * Report khiếu nại chuyển `resolved` kèm ghi chú. Mỗi khiếu nại xử lý một lần.
 */
export const SUPPLEMENTARY_DISPUTE_DECISIONS = ["waive", "keep"];

export async function resolveSupplementaryDispute(pathId, sessionId, { decision, note, adminUserId } = {}) {
  if (!mongoose.isValidObjectId(pathId) || !mongoose.isValidObjectId(sessionId)) throw httpError(400, "Mã lộ trình hoặc mã buổi không hợp lệ.");
  if (!SUPPLEMENTARY_DISPUTE_DECISIONS.includes(decision)) throw httpError(400, "Chọn cách xử lý: miễn phí buổi bổ sung hoặc giữ đề xuất.");
  const text = String(note ?? "").trim().slice(0, 1000);
  if (text.length < 5) throw httpError(400, "Nhập ghi chú xử lý (ít nhất 5 ký tự) để mentee và mentor biết.");

  const path = await LearningPath.findById(pathId).lean();
  if (!path) throw httpError(404, "Không tìm thấy lộ trình.");
  if (path.status !== "active") throw httpError(409, "Lộ trình không còn đang học.");
  const session = await LearningPathSession.findOne({ _id: sessionId, pathId: path._id }).lean();
  if (!session || !isSupplementary(session)) throw httpError(404, "Không tìm thấy buổi bổ sung.");
  if (!session.disputeReportId) throw httpError(409, "Buổi bổ sung này không có khiếu nại.");
  if (session.disputeResolution) throw httpError(409, "Khiếu nại này đã được xử lý.");
  if (session.status !== "pending_payment") throw httpError(409, "Buổi bổ sung đã thanh toán hoặc đã huỷ; xử lý bằng cách huỷ lộ trình nếu cần hoàn tiền.");

  const now = new Date();
  const pending = await Payment.find({ ...ledgerFilter(session._id), status: "pending" }).select("providerRef providerResponse").lean();
  if (decision === "waive" && pending.some((p) => p.providerResponse?.submittedAt)) {
    throw httpError(409, "Mentee đã báo chuyển khoản buổi này. Đối soát giao dịch trước (đã nhận tiền thì buổi đã mở, không cần miễn phí).");
  }
  const set = decision === "waive"
    ? { status: "planned", shareAmount: 0, paymentRef: "", disputeResolution: "waived", disputeResolvedAt: now }
    : { disputeResolution: "kept", disputeResolvedAt: now };
  const claimed = await LearningPathSession.updateOne(
    { _id: session._id, status: "pending_payment", disputeResolution: "" },
    { $set: set },
  );
  if (claimed.modifiedCount !== 1) throw httpError(409, "Buổi vừa đổi trạng thái. Vui lòng tải lại trang.");
  if (decision === "waive" && pending.length) {
    await Payment.updateMany(
      { _id: { $in: pending.map((p) => p._id) }, status: "pending" },
      { $set: { status: "cancelled", failureReason: "supplementary_waived" } },
    );
  }
  await Report.updateOne(
    { _id: session.disputeReportId, status: { $in: ["pending", "reviewing"] } },
    {
      $set: {
        status: "resolved",
        resolution: `${decision === "waive" ? "Miễn phí buổi bổ sung" : "Giữ đề xuất buổi bổ sung"}. ${text}`,
        resolvedAt: now,
        ...(adminUserId && mongoose.isValidObjectId(String(adminUserId)) ? { resolvedBy: adminUserId } : {}),
      },
    },
  );

  const label = `buổi bổ sung của buổi ${session.order}`;
  await deliverNotification(path.candidateId, {
    type: "learning_path_session_result",
    title: decision === "waive" ? "Khiếu nại được chấp nhận" : "Admin giữ đề xuất buổi bổ sung",
    body: decision === "waive"
      ? `Admin miễn phí ${label}. Bạn đặt lịch như buổi thường. Ghi chú: ${text}`
      : `Admin giữ đề xuất ${label}. Thanh toán để học tiếp, hoặc gửi yêu cầu dừng lộ trình. Ghi chú: ${text}`,
    metadata: { learningPathId: path._id, learningPathSessionId: session._id, actionUrl: `/learning-paths/${path._id}` },
  }).catch(() => {});
  const mentor = await Mentor.findById(path.mentorId).select("userId").lean();
  if (mentor?.userId) {
    await deliverNotification(mentor.userId, {
      type: "learning_path_session_result",
      title: "Admin đã xử lý khiếu nại buổi bổ sung",
      body: decision === "waive"
        ? `Admin miễn phí ${label} (không thu thêm, bạn không nhận thêm thu nhập cho buổi này). Ghi chú: ${text}`
        : `Admin giữ đề xuất ${label}; mentee cần thanh toán trước khi đặt lịch. Ghi chú: ${text}`,
      mentorPrefKey: "booking_request",
      metadata: { learningPathId: path._id, actionUrl: `/mentor/learning-paths/${path._id}/edit` },
    }).catch(() => {});
  }
  return { learningPath: await learningPathDTO(path._id) };
}
