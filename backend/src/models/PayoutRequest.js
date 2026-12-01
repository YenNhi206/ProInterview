import mongoose from "mongoose";

const { Schema } = mongoose;

const payoutRequestSchema = new Schema(
  {
    /** Người nhận: đúng một trong `mentorId` hoặc `companyId` (CP-09a: công ty rút tiền gói luyện). */
    mentorId: { type: Schema.Types.ObjectId, ref: "Mentor", default: null, index: true },
    companyId: { type: Schema.Types.ObjectId, ref: "Company", default: null },
    /** Company Moderator gửi yêu cầu (CP-09a). */
    requestedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    amount: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "processing", "paid"],
      default: "pending",
      index: true,
    },
    payoutAccount: {
      bankName: { type: String, required: true },
      accountNumber: { type: String, required: true },
      accountName: { type: String, required: true },
    },
    requestedAt: { type: Date, default: Date.now, index: true },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    createdByAdmin: { type: Schema.Types.ObjectId, ref: "User" },
    adminReason: { type: String, default: "" },
    rejectReason: { type: String, default: "" },
    paidAt: { type: Date, default: null },
    transferRef: { type: String, default: "" },
    provider: { type: String, default: "manual" },
    providerRef: { type: String, default: "" },
    note: { type: String, default: "" },
  },
  { collection: "payout_requests", timestamps: true },
);

payoutRequestSchema.index({ mentorId: 1, status: 1, createdAt: -1 });
payoutRequestSchema.index({ companyId: 1, status: 1, createdAt: -1 }, { partialFilterExpression: { companyId: { $type: "objectId" } } });

payoutRequestSchema.pre("validate", function oneRecipient() {
  const hasMentor = Boolean(this.mentorId);
  const hasCompany = Boolean(this.companyId);
  if (hasMentor === hasCompany) this.invalidate("mentorId", "Yêu cầu rút tiền phải có đúng một người nhận: mentor hoặc công ty.");
});

export const PayoutRequest =
  mongoose.models.PayoutRequest ?? mongoose.model("PayoutRequest", payoutRequestSchema);

