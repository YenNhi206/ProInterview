/**
 * CP-09b (A-06): Admin huỷ gói, hoàn tiền, xử lý vòng gắn cờ Q17, huỷ hàng loạt khi công ty bị khoá (Q20).
 *
 * Hoàn tiền dùng đường ray như lộ trình (LP-15): cộng dồn `Payment.refundAmount`, Payment → `refund_pending`;
 * Admin chuyển khoản hoàn rồi xác nhận (`confirmCompanyPracticeRefund`) → `refunded` / `partial_refund`.
 *
 *   - Huỷ gói `active`: hoàn = T − tổng share các vòng đã `done` − phần đã hoàn trước đó; vòng chưa xong → `cancelled`.
 *     Gói `pending_payment` (chưa thu tiền): chỉ huỷ, không hoàn.
 *   - Q17 vòng bị gắn cờ: (1) `reopen` — coi là công ty vắng, mở lại vòng (công ty không nhận thêm tiền);
 *     (2) `cancel_round` — huỷ vòng, hoàn `shareAmount` vòng đó, mở vòng sau; công ty không nhận tiền vòng huỷ.
 *   - Q20: công ty `suspended` → huỷ mọi gói `pending_payment` / `active` của công ty.
 */
import mongoose from "mongoose";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { Payment } from "../models/Payment.js";
import { Company } from "../models/Company.js";
import { User } from "../models/User.js";
import { httpError } from "../utils/apiErrors.js";
import { notifyCompanyPractice } from "./companyPracticeNotify.js";
import { actorNameOf, logRoundEvent, logRoundsEvent } from "./companyPracticeRoundEvents.js";
import { reopenRoundAsCompanyNoShow } from "./companyPracticeOutcomeService.js";
import { companyNetFromRound } from "./companyPracticeEarningsService.js";
import { PRACTICE_STATUS_LABEL, roundDTO } from "./companyPracticeService.js";

const PAYMENT_TYPE = "company_practice";
const REFUNDABLE_PAYMENT_STATUSES = ["success", "partial_refund", "refund_pending"];

function assertId(value, label) {
  if (!mongoose.isValidObjectId(value)) throw httpError(400, `${label} không hợp lệ.`);
}

function cleanReason(reason) {
  const text = String(reason ?? "").trim();
  if (text.length < 5) throw httpError(400, "Nhập lý do (ít nhất 5 ký tự).");
  return text.slice(0, 1000);
}

async function paidPaymentOf(practiceId) {
  return Payment.findOne({ type: PAYMENT_TYPE, provider: "transfer", referenceId: practiceId, status: { $in: REFUNDABLE_PAYMENT_STATUSES } }).lean();
}

/** T − tổng share vòng `done` − phần đã hoàn (kẹp ≥ 0). Hàm thuần. */
export function computePracticeRefund(totalAmount, rounds = [], alreadyRefunded = 0) {
  const consumed = rounds.filter((r) => r.status === "done").reduce((s, r) => s + Math.round(Number(r.shareAmount) || 0), 0);
  const refundAmount = Math.max(0, Math.round(Number(totalAmount) || 0) - consumed - Math.round(Number(alreadyRefunded) || 0));
  return { consumedAmount: Math.min(consumed, totalAmount), refundAmount };
}

/** Cộng dồn tiền hoàn vào Payment, chuyển `refund_pending`. */
async function addRefund(practiceId, amount, meta) {
  if (!(amount > 0)) return null;
  return Payment.findOneAndUpdate(
    { type: PAYMENT_TYPE, provider: "transfer", referenceId: practiceId, status: { $in: REFUNDABLE_PAYMENT_STATUSES } },
    {
      $set: { status: "refund_pending", "providerResponse.lastRefundRequestedAt": new Date(), "providerResponse.lastRefundReason": meta.reason },
      $inc: { refundAmount: amount },
      $push: { "providerResponse.refundRequests": { amount, at: new Date(), by: meta.adminUserId ? String(meta.adminUserId) : "", reason: meta.reason, kind: meta.kind } },
    },
    { new: true },
  ).lean();
}

function adminPracticeDTO(practice, rounds, { candidate, company, payment } = {}) {
  const sorted = [...rounds].sort((a, b) => a.order - b.order);
  const preview = computePracticeRefund(practice.totalAmount, sorted, payment?.refundAmount ?? 0);
  return {
    id: String(practice._id),
    status: practice.status,
    statusLabel: PRACTICE_STATUS_LABEL[practice.status] ?? practice.status,
    jobTitle: practice.jobTitle || "",
    totalAmount: practice.totalAmount,
    platformFeeRate: practice.platformFeeRate,
    candidate: candidate ? { id: String(candidate._id), name: candidate.name || "", email: candidate.email || "" } : null,
    company: company ? { id: String(company._id), name: company.name || "", status: company.status } : null,
    payment: payment
      ? { id: String(payment._id), status: payment.status, amount: payment.amount, refundAmount: payment.refundAmount ?? 0, paidAt: payment.paidAt ?? null, orderRef: payment.providerRef || "" }
      : null,
    cancelPreview: practice.status === "active" ? preview : null,
    flaggedRounds: sorted.filter((r) => r.status === "scheduled" && r.staleFlaggedAt).map((r) => String(r._id)),
    paidAt: practice.paidAt ?? null,
    cancelledAt: practice.cancelledAt ?? null,
    cancelReason: practice.cancelReason || "",
    createdAt: practice.createdAt,
    rounds: sorted.map((r) => ({ ...roundDTO(r), platformFee: r.platformFee, companyNet: companyNetFromRound(r), noShowBy: r.noShowBy ?? null })),
  };
}

async function hydrate(practices) {
  const ids = practices.map((p) => p._id);
  const [rounds, users, companies, payments] = await Promise.all([
    CompanyPracticeRound.find({ practiceId: { $in: ids } }).lean(),
    User.find({ _id: { $in: practices.map((p) => p.candidateId) } }).select("name email").lean(),
    Company.find({ _id: { $in: practices.map((p) => p.companyId) } }).select("name status").lean(),
    Payment.find({ type: PAYMENT_TYPE, referenceId: { $in: ids } }).lean(),
  ]);
  const group = (rows, key) => {
    const m = new Map();
    for (const r of rows) {
      const k = String(r[key]);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return m;
  };
  const roundsBy = group(rounds, "practiceId");
  const userBy = new Map(users.map((u) => [String(u._id), u]));
  const companyBy = new Map(companies.map((c) => [String(c._id), c]));
  const paymentBy = new Map(payments.map((p) => [String(p.referenceId), p]));
  return practices.map((p) => adminPracticeDTO(p, roundsBy.get(String(p._id)) ?? [], {
    candidate: userBy.get(String(p.candidateId)),
    company: companyBy.get(String(p.companyId)),
    payment: paymentBy.get(String(p._id)),
  }));
}

/** `GET /api/admin/company-practices?status=&flagged=1&companyId=` */
export async function listPracticesForAdmin(query = {}) {
  const filter = {};
  if (["pending_payment", "active", "completed", "cancelled"].includes(query.status)) filter.status = query.status;
  if (query.companyId && mongoose.isValidObjectId(query.companyId)) filter.companyId = query.companyId;
  if (String(query.flagged) === "1") {
    const flagged = await CompanyPracticeRound.find({ status: "scheduled", staleFlaggedAt: { $ne: null } }).distinct("practiceId");
    filter._id = { $in: flagged };
  }
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 100));
  const practices = await CompanyPractice.find(filter).sort({ updatedAt: -1 }).limit(limit).lean();
  const [items, flaggedCount] = await Promise.all([
    hydrate(practices),
    CompanyPracticeRound.countDocuments({ status: "scheduled", staleFlaggedAt: { $ne: null } }),
  ]);
  return { practices: items, stats: { flaggedRoundCount: flaggedCount } };
}

export async function getPracticeForAdmin(practiceId) {
  assertId(practiceId, "Mã gói luyện");
  const practice = await CompanyPractice.findById(practiceId).lean();
  if (!practice) throw httpError(404, "Không tìm thấy gói luyện.");
  return (await hydrate([practice]))[0];
}

/** Huỷ một gói (dùng cho Admin và Q20). Trả `{ practice, refundAmount }`. */
async function cancelPractice(practice, { adminUserId, reason, kind = "admin_cancel" }) {
  const now = new Date();
  const claimed = await CompanyPractice.findOneAndUpdate(
    { _id: practice._id, status: practice.status },
    { $set: { status: "cancelled", cancelledAt: now, cancelReason: reason, cancelledBy: adminUserId ?? null } },
    { new: true },
  ).lean();
  if (!claimed) throw httpError(409, "Gói vừa được cập nhật bởi thao tác khác. Vui lòng tải lại.");
  await logRoundsEvent({ practiceId: practice._id }, {
    type: "practice_cancelled", actorRole: adminUserId ? "admin" : "system", actorId: adminUserId ?? null,
    actorName: await actorNameOf(adminUserId), detail: reason,
  });
  await CompanyPracticeRound.updateMany(
    { practiceId: practice._id, status: { $in: ["locked", "open", "proposed", "scheduled"] } },
    { $set: { status: "cancelled", cancelledAt: now, cancelReason: reason, guestLink: {} } },
  );
  let refundAmount = 0;
  if (practice.status === "active") {
    const payment = await paidPaymentOf(practice._id);
    const rounds = await CompanyPracticeRound.find({ practiceId: practice._id }).lean();
    refundAmount = computePracticeRefund(practice.totalAmount, rounds, payment?.refundAmount ?? 0).refundAmount;
    await addRefund(practice._id, refundAmount, { adminUserId, reason, kind });
  } else {
    await Payment.updateMany(
      { type: PAYMENT_TYPE, provider: "transfer", referenceId: practice._id, status: "pending" },
      { $set: { status: "cancelled", failureReason: "practice_cancelled" } },
    );
  }
  await notifyCompanyPractice("cancelled", { practice: claimed, refundAmount, note: reason }).catch(() => {});
  return { practice: claimed, refundAmount };
}

export async function cancelPracticeByAdmin(practiceId, { adminUserId, reason } = {}) {
  const text = cleanReason(reason);
  assertId(practiceId, "Mã gói luyện");
  const practice = await CompanyPractice.findById(practiceId).lean();
  if (!practice) throw httpError(404, "Không tìm thấy gói luyện.");
  if (!["pending_payment", "active"].includes(practice.status)) throw httpError(409, "Gói đã kết thúc hoặc đã huỷ.");
  const { refundAmount } = await cancelPractice(practice, { adminUserId, reason: text });
  return { practice: await getPracticeForAdmin(practiceId), refundAmount };
}

/**
 * Q17: Admin xử lý vòng bị gắn cờ.
 * @param {{ action: "reopen" | "cancel_round", reason: string, adminUserId?: unknown }} body
 */
export async function resolveFlaggedRound(practiceId, roundId, { action, reason, adminUserId } = {}) {
  const text = cleanReason(reason);
  assertId(practiceId, "Mã gói luyện");
  assertId(roundId, "Mã vòng");
  const practice = await CompanyPractice.findById(practiceId).lean();
  if (!practice) throw httpError(404, "Không tìm thấy gói luyện.");
  if (practice.status !== "active") throw httpError(409, "Gói luyện không còn hoạt động.");
  const round = await CompanyPracticeRound.findOne({ _id: roundId, practiceId: practice._id }).lean();
  if (!round) throw httpError(404, "Không tìm thấy vòng luyện.");
  if (round.status !== "scheduled" || !round.staleFlaggedAt) throw httpError(409, "Chỉ xử lý vòng đã đặt lịch và đang bị gắn cờ quá hạn.");

  if (action === "reopen") {
    await reopenRoundAsCompanyNoShow(practice, round, { by: "admin", actorId: adminUserId, detail: text });
    return { practice: await getPracticeForAdmin(practiceId), refundAmount: 0 };
  }
  if (action !== "cancel_round") throw httpError(400, "Chọn cách xử lý: mở lại vòng hoặc huỷ vòng và hoàn tiền.");

  const now = new Date();
  const cancelled = await CompanyPracticeRound.findOneAndUpdate(
    { _id: round._id, status: "scheduled" },
    { $set: { status: "cancelled", cancelledAt: now, cancelReason: text, guestLink: {} } },
    { new: true },
  ).lean();
  if (!cancelled) throw httpError(409, "Vòng vừa đổi trạng thái. Vui lòng tải lại trang.");
  const refundAmount = Math.round(Number(round.shareAmount) || 0);
  await logRoundEvent(round._id, {
    type: "admin_cancel_round", actorRole: "admin", actorId: adminUserId, actorName: await actorNameOf(adminUserId),
    date: round.date, timeSlot: round.timeSlot, detail: `${text} · Hoàn ${refundAmount.toLocaleString("vi-VN")}₫`,
  });
  await addRefund(practice._id, refundAmount, { adminUserId, reason: text, kind: "round_cancel" });
  // Mở vòng sau; không còn vòng nào chưa xong thì gói hoàn thành.
  const next = await CompanyPracticeRound.findOneAndUpdate(
    { practiceId: practice._id, order: round.order + 1, status: "locked" },
    { $set: { status: "open" } },
  );
  if (!next) {
    const remaining = await CompanyPracticeRound.countDocuments({ practiceId: practice._id, status: { $in: ["locked", "open", "proposed", "scheduled"] } });
    if (remaining === 0) await CompanyPractice.updateOne({ _id: practice._id, status: "active" }, { $set: { status: "completed", completedAt: now } });
  }
  await notifyCompanyPractice("round_cancelled", { practice, round: cancelled, refundAmount, note: text }).catch(() => {});
  return { practice: await getPracticeForAdmin(practiceId), refundAmount };
}

/** Q20: công ty bị khoá → huỷ mọi gói đang chạy của công ty. Trả số gói đã huỷ. */
export async function cancelPracticesOfSuspendedCompany(companyId, { adminUserId } = {}) {
  const practices = await CompanyPractice.find({ companyId, status: { $in: ["pending_payment", "active"] } }).lean();
  let cancelled = 0;
  let refundTotal = 0;
  for (const p of practices) {
    try {
      const { refundAmount } = await cancelPractice(p, { adminUserId, reason: "Công ty bị tạm khoá trên nền tảng (Q20).", kind: "company_suspended" });
      cancelled += 1;
      refundTotal += refundAmount;
    } catch (err) {
      if (err?.status !== 409) throw err;
    }
  }
  return { cancelled, refundTotal };
}

/** Admin xác nhận đã chuyển khoản hoàn. `refund_pending` → `refunded` (hoàn đủ) / `partial_refund`. */
export async function confirmCompanyPracticeRefund(paymentId, { adminUserId, transferRef } = {}) {
  assertId(paymentId, "Mã giao dịch");
  const ref = String(transferRef ?? "").trim();
  if (ref.length < 3) throw httpError(400, "Nhập mã chuyển khoản hoàn (ít nhất 3 ký tự).");
  const current = await Payment.findOne({ _id: paymentId, type: PAYMENT_TYPE }).lean();
  if (!current) throw httpError(404, "Không tìm thấy giao dịch gói luyện.");
  if (current.status !== "refund_pending") throw httpError(409, "Giao dịch không ở trạng thái chờ hoàn tiền.");
  const fullRefund = Number(current.refundAmount) >= Number(current.amount);
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "refund_pending" },
    {
      $set: {
        status: fullRefund ? "refunded" : "partial_refund",
        refundedAt: new Date(),
        "providerResponse.refundTransferRef": ref,
        "providerResponse.refundConfirmedBy": adminUserId ? String(adminUserId) : "",
      },
    },
    { new: true },
  ).lean();
  if (!payment) throw httpError(409, "Giao dịch vừa được cập nhật. Vui lòng tải lại.");
  return payment;
}
