import { User, Payment, CartOrder, Booking, Enrollment } from "../models/index.js";
import { runInTransaction } from "../helpers/dbHelper.js";

/** Preserve incoming money for an inactive payer instead of silently granting access. */
export async function holdIfPayerInactive(target, { sepayId, amount }) {
  const user = await User.findById(target.userId).select("isActive accountClosedAt").lean();
  if (user && user.isActive !== false && !user.accountClosedAt) return false;
  let filter;
  if (target.entityType === "cart") {
    const order = await CartOrder.findById(target.entityId).lean();
    filter = { type: "course", referenceId: { $in: order?.items.map((item) => item.enrollmentId) || [] } };
  } else if (target.entityType === "booking_group") filter = { type: "booking", referenceId: { $in: target.entityIds } };
  else if (target.entityType === "subscription") filter = { _id: target.entityId };
  else filter = { type: target.entityType === "enrollment" ? "course" : target.entityType, referenceId: target.entityId };
  await Payment.updateMany({ ...filter, provider: "transfer", status: "pending" }, { $set: {
    status: "held_inactive_account", heldAt: new Date(), heldReason: `SePay #${sepayId}: tài khoản ngừng hoạt động`,
    "providerResponse.heldReceipt": { sepayId, amount },
  } });
  return true;
}

/** Các khoản cùng một lần chuyển SePay bị giữ (giỏ hàng / nhóm buổi giữ nhiều Payment chung một biên nhận). */
async function heldGroupOf(payment) {
  const sepayId = payment?.providerResponse?.heldReceipt?.sepayId;
  if (sepayId == null) return [payment];
  return Payment.find({ status: "held_inactive_account", "providerResponse.heldReceipt.sepayId": sepayId }).sort({ _id: 1 }).lean();
}

/** Số tiền thật đã về của một nhóm tạm giữ: theo biên nhận SePay, thiếu thì cộng số trên sổ. */
export function heldReceivedAmount(group) {
  const receipt = Number(group[0]?.providerResponse?.heldReceipt?.amount);
  if (Number.isFinite(receipt) && receipt > 0) return Math.round(receipt);
  return group.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

/** Chia số tiền hoàn theo tỷ lệ từng khoản, phần lẻ vào khoản cuối, để tổng `refundAmount` đúng bằng tiền đã chuyển trả. */
function splitRefund(group, total) {
  const base = group.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) || 1;
  let left = total;
  return group.map((p, i) => {
    const part = i === group.length - 1 ? left : Math.floor((total * (Number(p.amount) || 0)) / base);
    left -= part;
    return part;
  });
}

/**
 * Admin ghi nhận đã chuyển trả tiền về khi tài khoản bị khóa. Hoàn cả lần chuyển (mọi khoản cùng biên nhận SePay),
 * số tiền phải đúng số thật đã nhận, không phải số trên đơn (người dùng có thể chuyển thiếu / dư).
 */
export async function refundHeldReceipt(paymentId, { amount, transferRef, reason, adminId }) {
  const first = await Payment.findOne({ _id: paymentId, status: "held_inactive_account" }).lean();
  if (!first) return { ok: false, status: 409, error: "Khoản này không còn ở trạng thái tạm giữ; vui lòng tải lại." };
  const group = await heldGroupOf(first);
  const received = heldReceivedAmount(group);
  if (Math.round(Number(amount)) !== received) {
    return { ok: false, status: 409, error: `Số tiền hoàn phải đúng số đã nhận: ${received.toLocaleString("vi-VN")}đ.` };
  }
  const parts = splitRefund(group, received);
  const now = new Date();
  const updated = await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const rows = [];
    for (const [i, p] of group.entries()) {
      const row = await Payment.findOneAndUpdate(
        { _id: p._id, status: "held_inactive_account" },
        { $set: {
          status: "refunded", refundedAt: now, refundAmount: parts[i],
          "providerResponse.refundTransferRef": transferRef, "providerResponse.refundReason": reason,
          "providerResponse.refundConfirmedBy": adminId ? String(adminId) : "",
        } },
        { ...opts, returnDocument: "after" },
      );
      if (!row) {
        if (session) throw Object.assign(new Error("held_race"), { code: "held_race" });
        continue;
      }
      rows.push(row);
    }
    return rows;
  }).catch((err) => {
    if (err?.code === "held_race") return [];
    throw err;
  });
  if (!updated.length) return { ok: false, status: 409, error: "Khoản này vừa được xử lý; vui lòng tải lại." };

  for (const pay of updated) {
    if (pay.type === "booking") {
      await Booking.updateOne({ _id: pay.referenceId, paymentStatus: { $ne: "paid" } }, { $set: { status: "cancelled", paymentStatus: "refunded" } });
    }
    if (pay.type === "course") {
      const enrollment = await Enrollment.findOne({ _id: pay.referenceId, paymentStatus: "pending" });
      if (enrollment?.cartOrderId) {
        await CartOrder.updateOne({ _id: enrollment.cartOrderId, status: "pending" }, { $set: { status: "expired", active: false } });
      }
      await Enrollment.deleteOne({ _id: pay.referenceId, paymentStatus: "pending" });
    }
  }
  return { ok: true, payments: updated, refundedAmount: updated.reduce((sum, p) => sum + (p.refundAmount || 0), 0) };
}

/** Gắn số tiền thật đã nhận và số khoản cùng lần chuyển vào danh sách tạm giữ cho admin. */
export async function decorateHeldPayments(payments) {
  const ids = [...new Set(payments.map((p) => p.providerResponse?.heldReceipt?.sepayId).filter((v) => v != null))];
  const groups = ids.length
    ? await Payment.aggregate([
      { $match: { status: "held_inactive_account", "providerResponse.heldReceipt.sepayId": { $in: ids } } },
      { $group: { _id: "$providerResponse.heldReceipt.sepayId", count: { $sum: 1 }, ledger: { $sum: "$amount" } } },
    ])
    : [];
  const bySepay = new Map(groups.map((g) => [String(g._id), g]));
  return payments.map((p) => {
    const sepayId = p.providerResponse?.heldReceipt?.sepayId;
    const g = sepayId != null ? bySepay.get(String(sepayId)) : null;
    const receipt = Number(p.providerResponse?.heldReceipt?.amount);
    return {
      _id: p._id, userId: p.userId, type: p.type, amount: p.amount, heldAt: p.heldAt, heldReason: p.heldReason,
      sepayId: sepayId ?? null,
      groupSize: g?.count || 1,
      receivedAmount: Number.isFinite(receipt) && receipt > 0 ? Math.round(receipt) : (g?.ledger ?? p.amount),
    };
  });
}
