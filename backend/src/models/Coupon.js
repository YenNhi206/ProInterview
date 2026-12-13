import mongoose from "mongoose";

const { Schema } = mongoose;

const couponUsageSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    usedAt: { type: Date, default: Date.now },
    referenceModel: { type: String, enum: ["Booking", "Enrollment", "Subscription", "CartOrder"] },
    referenceId: { type: Schema.Types.ObjectId },
    /**
     * `reserved`: mã đang giữ cho một đơn chờ thanh toán (hết hiệu lực sau `expiresAt`);
     * `used`: đơn đã thanh toán. Bản ghi cũ không có field này được coi là `used`.
     */
    status: { type: String, enum: ["reserved", "used"], default: "used" },
    expiresAt: { type: Date, default: null },
  },
  { _id: false },
);

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    discountType: { type: String, enum: ["percent", "fixed"], default: "percent" },
    discountValue: { type: Number, required: true, min: 0 },
    /** "all" hoặc danh sách loại đơn được áp dụng. */
    applicableTo: {
      type: [String],
      enum: ["all", "booking", "enrollment", "subscription"],
      default: ["all"],
    },
    expiresAt: { type: Date },
    isActive: { type: Boolean, default: true },
    /**
     * Mỗi user chỉ dùng được 1 lần — kiểm tra theo userId trong mảng này. Mỗi user có tối đa một phần tử:
     * giữ chỗ khi tạo đơn (`reserveCouponUsage`), chuyển `used` khi đơn thanh toán (`claimCouponUsage`).
     */
    usedBy: [couponUsageSchema],
  },
  { collection: "coupons", timestamps: true },
);

export const Coupon = mongoose.models.Coupon ?? mongoose.model("Coupon", couponSchema);
