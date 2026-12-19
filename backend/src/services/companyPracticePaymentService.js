/**
 * CP-06 (C-11, A-06): thanh toán gói luyện công ty bằng chuyển khoản, tái dùng đường ray CK + SePay
 * theo mẫu `learningPathPaymentService.js` (LP-10, LP-11):
 *
 *   gói `pending_payment` → POST /api/company-practices/:id/checkout: sinh mã PI (`generatePiOrderRef`),
 *   Payment `company_practice` pending (`recordTransferPending`), hết hạn sau TRANSFER_PAYMENT_TIMEOUT_MINUTES
 *   → (tùy chọn) PATCH /:id/submit-transfer
 *   → SePay webhook khớp mã PI + đúng số tiền (`sepayWebhookService.findPendingTargets`)
 *     hoặc admin xác nhận tay → `confirmCompanyPracticeTransfer` → gói `active`, vòng 1 `locked → open`.
 *
 * Một gói chỉ có 1 Payment CK (unique {provider, type, referenceId}). Hết hạn thì Payment `cancelled`, gói vẫn
 * `pending_payment`; thanh toán lại dùng lại bản ghi đó với mã PI mới.
 */
import mongoose from "mongoose";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { Payment } from "../models/Payment.js";
import { Company } from "../models/Company.js";
import { httpError } from "../utils/apiErrors.js";
import { generatePiOrderRef } from "../utils/orderRef.js";
import { newPaymentExpiresAt, transferPaymentExpiryMeta } from "../utils/transferPaymentExpiry.js";
import { runInTransaction } from "../helpers/dbHelper.js";
import { recordAdminTransferSuccess, recordTransferPending, recordTransferSubmitted } from "./paymentsService.js";
import { expireCompanyPracticeTransferIfNeeded } from "./transferPaymentExpiryService.js";
import { candidatePracticeDTO, loadPracticeForCandidate } from "./companyPracticeService.js";
import { notifyCompanyPractice } from "./companyPracticeNotify.js";
import { paymentConfirmation } from "../utils/transferConfirmedVia.js";

export const COMPANY_PRACTICE_PAYMENT_TYPE = "company_practice";
const PAID_STATUSES = ["active", "completed"];
const LOCKED_PAYMENT_STATUSES = ["held_inactive_account", "refund_pending", "refunded", "partial_refund"];

function ledgerFilter(practiceId) {
  return { type: COMPANY_PRACTICE_PAYMENT_TYPE, provider: "transfer", referenceId: practiceId };
}

/** Thông tin CK để FE hiện QR (cùng dạng `learningPathPaymentService.paymentDTO`). */
export function practicePaymentDTO(payment) {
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

async function practiceView(practiceId) {
  const [practice, rounds] = await Promise.all([
    CompanyPractice.findById(practiceId).lean(),
    CompanyPracticeRound.find({ practiceId }).lean(),
  ]);
  const company = practice ? await Company.findById(practice.companyId).select("name slug").lean() : null;
  return candidatePracticeDTO(practice, rounds, { company });
}

/**
 * Ứng viên bấm thanh toán: tạo (hoặc trả lại) giao dịch CK trọn gói `totalAmount`.
 * Còn hạn: trả đúng mã cũ. Chưa có / hết hạn: sinh mã mới bằng compare-and-set trên `CompanyPractice.paymentRef`.
 */
export async function checkoutCompanyPractice(userId, practiceId, _retry = 0) {
  const practice = await loadPracticeForCandidate(userId, practiceId);
  if (PAID_STATUSES.includes(practice.status)) throw httpError(409, "Gói luyện đã được thanh toán.");
  if (practice.status !== "pending_payment") throw httpError(409, "Gói luyện không ở trạng thái chờ thanh toán.");
  const amount = practice.totalAmount;
  if (!Number.isInteger(amount) || amount <= 0) throw httpError(409, "Giá gói không hợp lệ. Liên hệ hỗ trợ để được kiểm tra.");

  let payment = await Payment.findOne(ledgerFilter(practice._id));
  if (payment) {
    if (payment.status === "success") {
      throw httpError(409, "Gói đã được ghi nhận thanh toán, đang kích hoạt. Vui lòng tải lại trang sau ít phút.");
    }
    if (LOCKED_PAYMENT_STATUSES.includes(payment.status)) {
      throw httpError(409, "Giao dịch của gói đang được đối soát. Vui lòng liên hệ hỗ trợ.");
    }
    if (payment.status === "pending") {
      await expireCompanyPracticeTransferIfNeeded(payment);
      if (payment.status === "pending" && payment.providerRef === practice.paymentRef) {
        return { practice: await practiceView(practice._id), payment: practicePaymentDTO(payment) };
      }
    }
  }

  const inFlight = Boolean(practice.paymentRef) && (!payment || payment.providerRef !== practice.paymentRef);
  let orderRef = practice.paymentRef;
  if (!inFlight) {
    orderRef = generatePiOrderRef();
    const claimed = await CompanyPractice.updateOne(
      { _id: practice._id, status: "pending_payment", paymentRef: practice.paymentRef },
      { $set: { paymentRef: orderRef } },
    );
    if (claimed.modifiedCount === 0) {
      if (_retry >= 2) throw httpError(409, "Đang tạo giao dịch thanh toán. Vui lòng tải lại trang.");
      return checkoutCompanyPractice(userId, practiceId, _retry + 1);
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
          status: "pending",
          amount,
          referenceModel: "CompanyPractice",
          providerRef: orderRef,
          paymentExpiresAt,
          providerResponse: { channel: "bank_transfer", reopenedAt: new Date().toISOString() },
        },
        $unset: { failureReason: "" },
      },
    );
  } else {
    const ledger = await recordTransferPending({
      userId: practice.candidateId,
      type: COMPANY_PRACTICE_PAYMENT_TYPE,
      referenceModel: "CompanyPractice",
      referenceId: practice._id,
      amount,
      providerRef: orderRef,
      paymentExpiresAt,
    });
    if (!ledger.ok) throw httpError(500, ledger.error || "Không tạo được giao dịch chuyển khoản.");
  }
  payment = await Payment.findOne(ledgerFilter(practice._id));
  if (!payment || payment.status !== "pending" || payment.providerRef !== orderRef) {
    throw httpError(409, "Giao dịch vừa thay đổi trạng thái. Vui lòng tải lại trang.");
  }
  return { practice: await practiceView(practice._id), payment: practicePaymentDTO(payment) };
}

/** Ứng viên báo "Tôi đã chuyển khoản" (giúp admin đối soát tay). Không đổi trạng thái gói. */
export async function submitCompanyPracticeTransfer(userId, practiceId) {
  const practice = await loadPracticeForCandidate(userId, practiceId);
  if (practice.status !== "pending_payment") {
    throw httpError(409, PAID_STATUSES.includes(practice.status) ? "Gói luyện đã được thanh toán." : "Gói luyện không ở trạng thái chờ thanh toán.");
  }
  const payment = await Payment.findOne(ledgerFilter(practice._id));
  if (!payment || payment.providerRef !== practice.paymentRef) {
    throw httpError(404, "Chưa có giao dịch chuyển khoản. Bấm thanh toán để lấy mã chuyển khoản.");
  }
  await expireCompanyPracticeTransferIfNeeded(payment);
  if (payment.status === "cancelled") throw httpError(409, "Mã chuyển khoản đã hết hạn. Bấm thanh toán lại để lấy mã mới.");
  const meta = await recordTransferSubmitted({
    userId: practice.candidateId,
    type: COMPANY_PRACTICE_PAYMENT_TYPE,
    referenceId: practice._id,
    paymentRef: payment.providerRef,
    submittedAt: new Date(),
  });
  if (!meta.ok) throw httpError(400, meta.error || "Không lưu được thông tin chuyển khoản.");
  const updated = await Payment.findById(payment._id).lean();
  return { practice: await practiceView(practice._id), payment: practicePaymentDTO(updated) };
}

/**
 * Xác nhận đã nhận tiền: Payment → `success`, gói → `active`, vòng 1 → `open`.
 * Gọi từ SePay webhook (force + forceNote) hoặc admin. Idempotent.
 * @param {string} practiceId
 * @param {{ force?: boolean, forceNote?: string, adminUserId?: string, amount?: number, allowExpired?: boolean }} options
 */
export async function confirmCompanyPracticeTransfer(practiceId, options = {}) {
  if (!mongoose.isValidObjectId(practiceId)) return { ok: false, status: 400, error: "Mã gói luyện không hợp lệ." };
  const force = Boolean(options.force);
  const forceNote = String(options.forceNote || "").trim();
  if (force && forceNote.length < 3) return { ok: false, status: 400, error: "Xác nhận ngoại lệ cần lý do (ít nhất 3 ký tự)." };

  const practice = await CompanyPractice.findById(practiceId).lean();
  if (!practice) return { ok: false, status: 404, error: "Không tìm thấy gói luyện." };
  const payment = await Payment.findOne(ledgerFilter(practice._id)).lean();

  if (PAID_STATUSES.includes(practice.status) && payment?.status === "success") {
    return { ok: true, idempotent: true, practice: await practiceView(practice._id) };
  }
  if (practice.status !== "pending_payment") return { ok: false, status: 409, error: "Gói luyện không ở trạng thái chờ thanh toán." };
  if (!payment) return { ok: false, status: 400, error: "Gói luyện chưa có giao dịch chuyển khoản." };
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
    return { ok: false, status: 400, error: "Số tiền nhận được không khớp giá gói luyện." };
  }
  if (payment.amount !== practice.totalAmount) return { ok: false, status: 409, error: "Số tiền giao dịch lệch giá gói, cần đối soát tay." };

  const paidAt = new Date();
  let activated = false;
  try {
    await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const ledger = await recordAdminTransferSuccess({
        userId: practice.candidateId,
        type: COMPANY_PRACTICE_PAYMENT_TYPE,
        referenceModel: "CompanyPractice",
        referenceId: practice._id,
        amount: payment.amount,
        adminUserId: options.adminUserId || "",
        forceConfirm: force,
        forceNote,
        session,
      });
      if (!ledger.ok && !ledger.idempotent) throw new Error(`ERR_LEDGER:${ledger.error || ""}`);
      const res = await CompanyPractice.updateOne(
        { _id: practice._id, status: "pending_payment" },
        { $set: { status: "active", paidAt } },
        opts,
      );
      activated = res.modifiedCount === 1;
      if (activated) {
        // Q8: vòng 1 mở ngay khi gói active; các vòng sau mở khi vòng trước có kết quả (CP-08).
        await CompanyPracticeRound.updateOne({ practiceId: practice._id, order: 1, status: "locked" }, { $set: { status: "open" } }, opts);
      }
    });
  } catch (error) {
    console.error("[confirmCompanyPracticeTransfer]", String(error?.message || ""));
    return { ok: false, status: 500, error: "Không ghi nhận được thanh toán gói luyện." };
  }

  const after = await CompanyPractice.findById(practice._id).lean();
  if (!activated) {
    if (PAID_STATUSES.includes(after?.status)) return { ok: true, idempotent: true, practice: await practiceView(practice._id) };
    return { ok: false, status: 409, error: "Gói luyện vừa đổi trạng thái. Vui lòng tải lại trang." };
  }
  // Không có transaction (standalone): vòng 1 có thể chưa mở nếu tiến trình dừng giữa chừng → mở bù.
  await CompanyPracticeRound.updateOne({ practiceId: practice._id, order: 1, status: "locked" }, { $set: { status: "open" } });
  await notifyCompanyPractice("paid", { practice: after }).catch((e) => console.error("[confirmCompanyPracticeTransfer] notify:", e?.message || e));
  return { ok: true, practice: await practiceView(practice._id) };
}

/** SePay: giao dịch CK gói luyện đang chờ có mã `orderRef` (bỏ giao dịch hết hạn / gói đã đổi mã). */
export async function findPendingCompanyPracticeTargets(orderRef) {
  if (!orderRef) return [];
  const payments = await Payment.find({ type: COMPANY_PRACTICE_PAYMENT_TYPE, provider: "transfer", status: "pending", providerRef: orderRef })
    .select("_id userId referenceId amount providerRef providerResponse paymentExpiresAt createdAt")
    .lean();
  const targets = [];
  for (const p of payments) {
    if (transferPaymentExpiryMeta(p).expired) continue;
    const practice = await CompanyPractice.findOne({ _id: p.referenceId, status: "pending_payment", paymentRef: p.providerRef }).select("_id").lean();
    if (!practice) continue;
    targets.push({
      entityType: COMPANY_PRACTICE_PAYMENT_TYPE,
      entityId: String(practice._id),
      paymentId: String(p._id),
      userId: String(p.userId),
      expectedAmount: Math.round(Number(p.amount ?? 0)),
      transferSubmittedAt: p.providerResponse?.submittedAt ?? null,
    });
  }
  return targets;
}

/** `GET /api/payments/transfer-status`: trạng thái CK gói luyện theo mã PI (chỉ của user đăng nhập). */
export async function companyPracticeTransferStatusForUser(userId, orderRef) {
  const payment = await Payment.findOne({ userId, type: COMPANY_PRACTICE_PAYMENT_TYPE, provider: "transfer", providerRef: orderRef });
  if (!payment) return null;
  await expireCompanyPracticeTransferIfNeeded(payment);
  const dto = practicePaymentDTO(payment);
  const paid = dto.status === "paid";
  return {
    ok: true,
    orderRef,
    status: dto.status,
    entityType: COMPANY_PRACTICE_PAYMENT_TYPE,
    entityId: String(payment.referenceId),
    paymentExpiresAt: dto.paymentExpiresAt,
    expiresInMs: paid ? 0 : dto.expiresInMs,
    timeoutMinutes: dto.timeoutMinutes,
    redirectTo: paid ? `/company-practices/${payment.referenceId}` : null,
    sepayAuto: paid && Boolean(payment.providerResponse?.forceConfirm),
  };
}

// ---------------------------------------------------------------------------
// Admin đối soát tay (CP-06, A-06)
// ---------------------------------------------------------------------------

export const ADMIN_PRACTICE_TRANSFER_FILTERS = ["pending", "expired", "paid", "refund"];
const REFUND_PAYMENT_STATUSES = ["refund_pending", "partial_refund", "refunded"];

function adminRowStatus(payment) {
  if (payment.status === "success") return "paid";
  if (payment.status === "cancelled") return "expired";
  if (payment.status === "pending" && transferPaymentExpiryMeta(payment).expired) return "expired";
  if (payment.status === "pending") return payment.providerResponse?.submittedAt ? "submitted" : "pending";
  return payment.status;
}

/** Payment đã thu tiền (kể cả sau đó hủy gói và hoàn một phần / toàn bộ). */
const RECEIVED_PAYMENT_STATUSES = ["success", ...REFUND_PAYMENT_STATUSES];

/**
 * `GET /api/admin/payments/company-practice-transfers?status=pending|expired|paid|refund`.
 * - `paid`: mọi khoản đã thu (kể cả đã hủy gói và hoàn), `refundAmount` cho biết phần đã / sẽ hoàn.
 * - `refund`: khoản chờ hoàn lên đầu, sau đó khoản đã hoàn mới nhất.
 * - `expired`: chỉ khi gói vẫn chờ thanh toán (ứng viên chưa mua lại / chưa hủy).
 */
export async function listCompanyPracticeTransfersForAdmin({ status = "pending", limit = 100 } = {}) {
  const filterKey = ADMIN_PRACTICE_TRANSFER_FILTERS.includes(status) ? status : "pending";
  const base = { type: COMPANY_PRACTICE_PAYMENT_TYPE, provider: "transfer" };
  const now = new Date();
  const cap = Math.min(200, Math.max(1, Number(limit) || 100));
  let query;
  if (filterKey === "paid") query = { ...base, status: { $in: RECEIVED_PAYMENT_STATUSES } };
  else if (filterKey === "refund") query = { ...base, status: { $in: REFUND_PAYMENT_STATUSES } };
  else if (filterKey === "expired") {
    query = { ...base, $or: [{ status: "cancelled", failureReason: "payment_timeout" }, { status: "pending", paymentExpiresAt: { $lte: now } }] };
  } else query = { ...base, status: "pending", paymentExpiresAt: { $gt: now } };

  const rows = await Payment.find(query)
    .sort(filterKey === "paid" ? { paidAt: -1, _id: -1 } : filterKey === "refund" ? { updatedAt: -1, _id: -1 } : { createdAt: -1, _id: -1 })
    .limit(cap * (filterKey === "expired" ? 2 : 1))
    .populate("userId", "name email")
    .lean();
  const practices = await CompanyPractice.find({ _id: { $in: rows.map((r) => r.referenceId) } })
    .select("status totalAmount jobTitle companyId paymentRef paidAt cancelledAt cancelReason")
    .lean();
  const practiceById = new Map(practices.map((p) => [String(p._id), p]));
  const companies = await Company.find({ _id: { $in: practices.map((p) => p.companyId) } }).select("name slug").lean();
  const companyById = new Map(companies.map((c) => [String(c._id), c]));

  const items = [];
  for (const p of rows) {
    const practice = practiceById.get(String(p.referenceId));
    if (filterKey === "expired" && practice?.status !== "pending_payment") continue;
    const pr = p.providerResponse && typeof p.providerResponse === "object" ? p.providerResponse : {};
    const company = practice ? companyById.get(String(practice.companyId)) : null;
    const user = p.userId && typeof p.userId === "object" ? p.userId : null;
    items.push({
      paymentId: String(p._id),
      practiceId: String(p.referenceId),
      orderRef: p.providerRef || "",
      amount: p.amount,
      status: adminRowStatus(p),
      createdAt: p.createdAt,
      paymentExpiresAt: p.paymentExpiresAt ?? null,
      submittedAt: pr.submittedAt ?? null,
      paidAt: p.paidAt ?? null,
      /** `sepay` | `admin` | "" (`utils/transferConfirmedVia.js`); `forceNote` bỏ ghi chú tự sinh của webhook. */
      confirmedVia: paymentConfirmation(p).confirmedVia,
      forceConfirm: Boolean(pr.forceConfirm),
      forceNote: paymentConfirmation(p).note,
      candidate: user ? { id: String(user._id), name: user.name || "", email: user.email || "" } : null,
      company: company ? { id: String(company._id), name: company.name || "", slug: company.slug || "" } : null,
      practice: practice
        ? { status: practice.status, totalAmount: practice.totalAmount, jobTitle: practice.jobTitle || "", cancelledAt: practice.cancelledAt ?? null, cancelReason: practice.cancelReason || "" }
        : null,
      refundAmount: Number(p.refundAmount) || 0,
      refundedAt: p.refundedAt ?? null,
      refundTransferRef: pr.refundTransferRef || "",
    });
    if (items.length >= cap) break;
  }
  // Khoản chờ hoàn cần admin làm ngay: lên đầu (sort ổn định giữ thứ tự mới nhất trong mỗi nhóm).
  if (filterKey === "refund") items.sort((a, b) => Number(b.status === "refund_pending") - Number(a.status === "refund_pending"));

  const sumBy = (match, field = "$amount") => Payment.aggregate([{ $match: match }, { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: field } } }])
    .then((r) => ({ count: r[0]?.count || 0, amount: r[0]?.amount || 0 }));
  const openMatch = { ...base, status: "pending", paymentExpiresAt: { $gt: now } };
  const [paid, pending, submittedCount, refund, expired] = await Promise.all([
    sumBy({ ...base, status: { $in: RECEIVED_PAYMENT_STATUSES } }),
    sumBy(openMatch),
    Payment.countDocuments({ ...openMatch, "providerResponse.submittedAt": { $exists: true, $ne: null } }),
    sumBy({ ...base, status: "refund_pending" }, "$refundAmount"),
    expiredStats(base, now),
  ]);
  return {
    payments: items,
    stats: {
      pending: { ...pending, submitted: submittedCount },
      expired,
      paid,
      refund,
    },
  };
}

/** Khoản hết hạn mà gói vẫn chờ thanh toán: cùng điều kiện với tab `expired`. */
async function expiredStats(base, now) {
  const rows = await Payment.find({ ...base, $or: [{ status: "cancelled", failureReason: "payment_timeout" }, { status: "pending", paymentExpiresAt: { $lte: now } }] })
    .select("referenceId amount").lean();
  if (!rows.length) return { count: 0, amount: 0 };
  const waiting = new Set((await CompanyPractice.find({ _id: { $in: rows.map((r) => r.referenceId) }, status: "pending_payment" }).select("_id").lean()).map((p) => String(p._id)));
  const hits = rows.filter((r) => waiting.has(String(r.referenceId)));
  return { count: hits.length, amount: hits.reduce((sum, r) => sum + (Number(r.amount) || 0), 0) };
}

/** `PATCH /api/admin/payments/:id/confirm-company-practice-transfer` (force + forceNote cho tiền đến muộn). */
export async function adminConfirmCompanyPracticeTransfer(paymentId, { adminUserId, force, forceNote, amount } = {}) {
  if (!mongoose.isValidObjectId(paymentId)) return { ok: false, status: 400, error: "Mã giao dịch không hợp lệ." };
  const payment = await Payment.findOne({ _id: paymentId, type: COMPANY_PRACTICE_PAYMENT_TYPE, provider: "transfer" }).select("referenceId").lean();
  if (!payment) return { ok: false, status: 404, error: "Không tìm thấy giao dịch chuyển khoản gói luyện." };
  const hasAmount = !(amount === undefined || amount === null || amount === "");
  if (hasAmount && !Number.isFinite(Number(amount))) return { ok: false, status: 400, error: "Số tiền không hợp lệ." };
  const result = await confirmCompanyPracticeTransfer(String(payment.referenceId), {
    adminUserId: String(adminUserId || ""),
    force: Boolean(force),
    forceNote: String(forceNote || ""),
    allowExpired: Boolean(force),
    ...(hasAmount ? { amount: Number(amount) } : {}),
  });
  if (!result.ok) return result;
  return { ...result, payment: await Payment.findById(paymentId).lean() };
}
