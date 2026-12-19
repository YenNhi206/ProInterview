/**
 * A-04: trang admin «Xác nhận chuyển khoản · Gói Pro/Elite» (`GET /api/admin/payments/subscription-transfers`).
 *
 * Ba danh sách, cùng điều kiện Payment `type: subscription`, `provider: transfer`, bỏ Payment demo `UIMOCK-`:
 * - `pending`: còn hạn chờ tiền (SePay sẽ tự khớp; admin xác nhận khi SePay không khớp).
 * - `expired`: hết hạn trong `EXPIRED_WINDOW_DAYS` ngày gần nhất (còn `pending` hoặc đã hủy `payment_timeout`)
 *   và ứng viên chưa mua gói thành công sau đó. Dùng khi tiền tới muộn: admin xác nhận kèm lý do.
 * - `paid`: đã nhận, kèm kênh xác nhận (SePay hay admin) và ghi chú.
 */
import mongoose from "mongoose";
import { isTransferPaymentExpired, resolvePaymentExpiresAt } from "../utils/transferPaymentExpiry.js";
import { paymentConfirmation } from "../utils/transferConfirmedVia.js";

export const SUBSCRIPTION_TRANSFER_FILTERS = Object.freeze(["pending", "expired", "paid"]);
const EXPIRED_WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;
const BASE = Object.freeze({ type: "subscription", provider: "transfer", providerRef: { $not: /^UIMOCK-/i } });

function planOf(pr, user) {
  if (pr.plan === "elite_pro" || pr.plan === "starter_pro") return pr.plan;
  return user?.plan === "elite_pro" ? "elite_pro" : "starter_pro";
}

function serialize(p, now) {
  const pr = p.providerResponse && typeof p.providerResponse === "object" ? p.providerResponse : {};
  const u = p.userId && typeof p.userId === "object" ? p.userId : null;
  const expired = p.status === "cancelled" || (p.status === "pending" && isTransferPaymentExpired(p, now));
  return {
    id: String(p._id),
    amount: Math.round(Number(p.amount) || 0),
    providerRef: p.providerRef || pr.paymentRef || "",
    plan: planOf(pr, u),
    billing: pr.billing === "yearly" ? "yearly" : "monthly",
    couponCode: pr.couponCode || "",
    couponDiscountAmount: Math.round(Number(pr.couponDiscountAmount) || 0),
    status: p.status === "success" ? "paid" : expired ? "expired" : "pending",
    createdAt: p.createdAt,
    paymentExpiresAt: resolvePaymentExpiresAt(p),
    submittedAt: pr.submittedAt || null,
    paidAt: p.paidAt || null,
    /** `sepay` khi webhook tự khớp, `admin` khi admin xác nhận tay (`utils/transferConfirmedVia.js`). */
    confirmedVia: paymentConfirmation(p).confirmedVia,
    forceNote: paymentConfirmation(p).note,
    user: u
      ? {
          id: String(u._id),
          name: u.name || "",
          email: u.email || "",
          plan: u.plan || "free",
          planExpiresAt: u.planExpiresAt || null,
          queued: (u.planQueue ?? []).length,
        }
      : null,
  };
}

/** Giao dịch chờ (còn hạn) và hết hạn gần đây; hết hạn mà ứng viên đã mua gói sau đó thì bỏ. */
async function openRows(now) {
  const Payment = mongoose.model("Payment");
  const since = new Date(now.getTime() - EXPIRED_WINDOW_DAYS * DAY_MS);
  const rows = await Payment.find({
    ...BASE,
    $or: [
      { status: "pending" },
      { status: "cancelled", failureReason: "payment_timeout", createdAt: { $gte: since } },
    ],
  })
    .populate("userId", "name email plan planExpiresAt planQueue")
    .sort({ createdAt: -1, _id: -1 })
    .limit(500)
    .lean();

  const userIds = [...new Set(rows.map((r) => String(r.userId?._id ?? r.userId)))];
  const laterPaid = await Payment.find({ type: "subscription", status: "success", userId: { $in: userIds } })
    .select("userId createdAt")
    .lean();
  const lastPaidAt = new Map();
  for (const p of laterPaid) {
    const k = String(p.userId);
    if (!lastPaidAt.has(k) || p.createdAt > lastPaidAt.get(k)) lastPaidAt.set(k, p.createdAt);
  }

  const pending = [];
  const expired = [];
  for (const r of rows) {
    const row = serialize(r, now);
    if (row.status === "pending") pending.push(row);
    else {
      const paidAfter = lastPaidAt.get(String(r.userId?._id ?? r.userId));
      if (paidAfter && paidAfter > r.createdAt) continue;
      if (new Date(r.createdAt) < since) continue;
      expired.push(row);
    }
  }
  return { pending, expired };
}

export async function listSubscriptionTransfersForAdmin({ status = "pending", now = new Date() } = {}) {
  const Payment = mongoose.model("Payment");
  const filter = SUBSCRIPTION_TRANSFER_FILTERS.includes(status) ? status : "pending";
  const [{ pending, expired }, paidAgg] = await Promise.all([
    openRows(now),
    Payment.aggregate([
      { $match: { ...BASE, status: "success" } },
      { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$amount" } } },
    ]),
  ]);

  let payments;
  if (filter === "paid") {
    const rows = await Payment.find({ ...BASE, status: "success" })
      .populate("userId", "name email plan planExpiresAt planQueue")
      .sort({ paidAt: -1, _id: -1 })
      .limit(200)
      .lean();
    payments = rows.map((r) => serialize(r, now));
  } else {
    payments = filter === "expired" ? expired : pending;
  }

  const sum = (list) => list.reduce((s, r) => s + r.amount, 0);
  return {
    payments,
    stats: {
      pending: { count: pending.length, amount: sum(pending), submitted: pending.filter((r) => r.submittedAt).length },
      expired: { count: expired.length, amount: sum(expired), windowDays: EXPIRED_WINDOW_DAYS },
      paid: { count: paidAgg[0]?.count || 0, amount: paidAgg[0]?.amount || 0 },
    },
  };
}
