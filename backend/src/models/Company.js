import mongoose from "mongoose";

const { Schema } = mongoose;

const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    logo: { type: String, default: "" },
    website: { type: String, default: "", trim: true },
    industry: { type: String, default: "", trim: true },
    size: { type: String, default: "" },
    description: { type: String, default: "" },
    address: { type: String, default: "" },
    taxCode: { type: String, default: "" },
    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
      index: true,
    },
    /**
     * CO-02: công ty đã đồng ý điều khoản dùng rubric ẩn danh (lần đồng ý đầu tiên, qua lời mời).
     * Miner AI-18 chỉ lấy rubric của công ty có `acceptedAt`. Chi tiết từng lần đồng ý: `CompanyInvite`.
     */
    rubricSharingConsent: {
      acceptedAt: { type: Date, default: null },
      acceptedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
      termsVersion: { type: String, default: "" },
    },
    /** CP-02 (Q6): phí nền tảng trên mỗi vòng luyện, mặc định 30% như booking; Admin chỉnh được. */
    practiceFeeRate: { type: Number, default: 0.3, min: 0, max: 1 },
    /** CP-02: tài khoản nhận tiền khi rút (CP-09a), cùng dạng `Mentor.finance.bankAccount`. */
    payoutAccount: {
      bankName: { type: String, trim: true, default: "" },
      accountNumber: { type: String, trim: true, default: "" },
      accountName: { type: String, trim: true, default: "" },
    },
    /**
     * CP-02: số dư từ gói luyện, cùng ý nghĩa `Mentor.finance`:
     * clearingBalance (sau khi vòng có kết quả) → availableBalance (sau 3 ngày) → pendingBalance (đang rút).
     */
    finance: {
      availableBalance: { type: Number, default: 0 },
      clearingBalance: { type: Number, default: 0 },
      pendingBalance: { type: Number, default: 0 },
      totalEarned: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

companySchema.index({ name: 1 });

export const Company = mongoose.models.Company ?? mongoose.model("Company", companySchema);
