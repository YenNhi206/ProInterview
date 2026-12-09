import mongoose from "mongoose";
import { Coupon } from "../models/Coupon.js";

export async function findCouponByCode(code) {
  const normalized = String(code || "").trim().toUpperCase();
  if (!normalized) return null;
  return Coupon.findOne({ code: normalized });
}

function isCouponExpired(coupon) {
  return Boolean(coupon.expiresAt) && new Date() > new Date(coupon.expiresAt);
}

function couponAppliesTo(coupon, type) {
  const list = Array.isArray(coupon.applicableTo) && coupon.applicableTo.length ? coupon.applicableTo : ["all"];
  return list.includes("all") || list.includes(type);
}

function toObjectId(value) {
  const raw = String(value ?? "");
  return mongoose.isValidObjectId(raw) ? new mongoose.Types.ObjectId(raw) : null;
}

/** Lượt dùng đã chốt (đơn đã thanh toán). Bản ghi cũ không có `status` cũng là đã dùng. */
function isUsedEntry(entry) {
  return String(entry?.status || "used") !== "reserved";
}

export const COUPON_RESERVED_ERROR =
  "Mã giảm giá đang được giữ cho một đơn khác của bạn đang chờ thanh toán. Hoàn tất hoặc chờ đơn đó hết hạn rồi thử lại.";
export const COUPON_USED_ERROR = "Bạn đã sử dụng mã giảm giá này rồi.";

export function computeCouponDiscount(coupon, amount) {
  const base = Math.max(0, Math.round(Number(amount) || 0));
  if (coupon.discountType === "fixed") return Math.min(base, Math.round(coupon.discountValue));
  return Math.min(base, Math.round((base * coupon.discountValue) / 100));
}

/**
 * Kiểm tra mã hợp lệ cho user/loại đơn/số tiền — KHÔNG đánh dấu đã dùng, KHÔNG giữ chỗ.
 * Chỉ chặn mã đã dùng xong; mã đang giữ cho đơn khác bị chặn ở `reserveCouponUsage` (atomic),
 * để tải lại trang checkout của chính đơn đang giữ mã vẫn qua được bước này.
 * type: "booking" | "enrollment" | "subscription"
 */
export async function validateCoupon({ code, userId, type, amount }) {
  const coupon = await findCouponByCode(code);
  if (!coupon) return { ok: false, status: 404, error: "Mã giảm giá không tồn tại." };
  if (!coupon.isActive) return { ok: false, status: 400, error: "Mã giảm giá đã bị vô hiệu hóa." };
  if (isCouponExpired(coupon)) return { ok: false, status: 400, error: "Mã giảm giá đã hết hạn." };
  if (!couponAppliesTo(coupon, type)) {
    return { ok: false, status: 400, error: "Mã giảm giá không áp dụng cho đơn hàng này." };
  }
  const alreadyUsed = (coupon.usedBy || []).some((u) => String(u.userId) === String(userId) && isUsedEntry(u));
  if (alreadyUsed) return { ok: false, status: 400, error: COUPON_USED_ERROR };

  const discountAmount = computeCouponDiscount(coupon, amount);
  return { ok: true, coupon, discountAmount };
}

/**
 * Giữ chỗ mã cho một đơn chờ thanh toán — gọi khi TẠO ĐƠN, trước khi trả QR cho user.
 * Trước đây mã chỉ được đánh dấu lúc thanh toán thành công và lúc đó không chặn đơn, nên một user mở nhiều đơn
 * chờ CK cùng lúc thì đơn nào cũng được giảm (mã "mỗi người 1 lần" dùng được nhiều lần).
 *
 * Mỗi user giữ tối đa một chỗ còn hạn (cập nhật có điều kiện, chặn hai request song song). Giữ lại cho cùng
 * `referenceId` (tải lại checkout) thì chỉ gia hạn. Chỗ giữ quá `expiresAt` (đơn hết hạn CK) được nhả ra.
 * @returns {Promise<{ ok: true } | { ok: false, status: number, error: string }>}
 */
export async function reserveCouponUsage(couponId, userId, { referenceModel, referenceId, expiresAt } = {}) {
  const uid = toObjectId(userId);
  const rid = toObjectId(referenceId);
  if (!uid || !rid) return { ok: false, status: 400, error: "Thiếu thông tin đơn để giữ mã giảm giá." };
  const now = new Date();
  const until = expiresAt ? new Date(expiresAt) : null;
  if (!until || Number.isNaN(until.getTime())) {
    return { ok: false, status: 400, error: "Thiếu hạn thanh toán để giữ mã giảm giá." };
  }

  const own = await Coupon.updateOne(
    { _id: couponId, usedBy: { $elemMatch: { userId: uid, status: "reserved", referenceId: rid } } },
    { $set: { "usedBy.$.expiresAt": until } },
  );
  if (own.matchedCount === 1) return { ok: true };

  await Coupon.updateOne(
    { _id: couponId },
    { $pull: { usedBy: { userId: uid, status: "reserved", expiresAt: { $lte: now } } } },
  );
  const pushed = await Coupon.updateOne(
    { _id: couponId, "usedBy.userId": { $ne: uid } },
    { $push: { usedBy: { userId: uid, status: "reserved", usedAt: now, referenceModel, referenceId: rid, expiresAt: until } } },
  );
  if (pushed.modifiedCount === 1) return { ok: true };

  const coupon = await Coupon.findById(couponId).select("usedBy").lean();
  const mine = (coupon?.usedBy || []).find((u) => String(u.userId) === String(uid));
  return { ok: false, status: 400, error: mine && isUsedEntry(mine) ? COUPON_USED_ERROR : COUPON_RESERVED_ERROR };
}

/** Giữ chỗ theo mã (khi chỉ có `couponCode`). */
export async function reserveCouponUsageByCode(code, userId, meta = {}) {
  const coupon = await findCouponByCode(code);
  if (!coupon) return { ok: false, status: 404, error: "Mã giảm giá không tồn tại." };
  return reserveCouponUsage(coupon._id, userId, meta);
}

/** Nhả chỗ giữ của một đơn (đơn hủy / tạo đơn lỗi) để user dùng mã cho đơn khác ngay. Không đụng lượt đã dùng. */
export async function releaseCouponReservation(code, userId, referenceId) {
  const uid = toObjectId(userId);
  const rid = toObjectId(referenceId);
  const normalized = String(code || "").trim().toUpperCase();
  if (!uid || !rid || !normalized) return false;
  const res = await Coupon.updateOne(
    { code: normalized },
    { $pull: { usedBy: { userId: uid, status: "reserved", referenceId: rid } } },
  );
  return res.modifiedCount === 1;
}

/**
 * Đánh dấu đã dùng — gọi khi ĐƠN ĐÃ THANH TOÁN THÀNH CÔNG. Chỗ giữ của đúng đơn này chuyển sang `used`;
 * không có (đơn cũ trước khi có giữ chỗ, hoặc giữ theo mã đơn khác như CartOrder) thì nhả mọi chỗ giữ của user
 * và ghi một lượt `used`. Trả false nếu user đã dùng mã này trước đó (đơn đã trả tiền nên không rollback ở đây).
 */
export async function claimCouponUsage(couponId, userId, { referenceModel, referenceId } = {}) {
  const uid = toObjectId(userId);
  if (!uid) return false;
  const rid = toObjectId(referenceId);
  const now = new Date();
  if (rid) {
    const converted = await Coupon.updateOne(
      { _id: couponId, usedBy: { $elemMatch: { userId: uid, status: "reserved", referenceId: rid } } },
      { $set: { "usedBy.$.status": "used", "usedBy.$.usedAt": now, "usedBy.$.expiresAt": null } },
    );
    if (converted.modifiedCount === 1) return true;
  }
  await Coupon.updateOne({ _id: couponId }, { $pull: { usedBy: { userId: uid, status: "reserved" } } });
  const pushed = await Coupon.updateOne(
    { _id: couponId, "usedBy.userId": { $ne: uid } },
    { $push: { usedBy: { userId: uid, status: "used", usedAt: now, referenceModel, referenceId: rid } } },
  );
  return pushed.modifiedCount === 1;
}

/** Tiện ích: claim theo code (khi chỉ có couponCode lưu trên Booking/Enrollment/Payment, không có couponId). */
export async function claimCouponUsageByCode(code, userId, meta = {}) {
  const coupon = await findCouponByCode(code);
  if (!coupon) return false;
  return claimCouponUsage(coupon._id, userId, meta);
}
