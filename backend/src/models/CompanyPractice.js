import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * Gói luyện quy trình phỏng vấn của một công ty (CP-02, C-11). Ứng viên mua trọn gói mọi vòng của
 * `JobPost.practiceProgram` qua một `paymentRef` (Q3); từng vòng nằm ở `CompanyPracticeRound`.
 * Không dùng `Booking` (quyết định F1, DECISIONS.md 30/11/2026).
 *
 * State machine (docs/STATE_MACHINES.md mục 19):
 *   pending_payment → active (SePay/admin xác nhận, CP-06) → completed (vòng cuối có kết quả, CP-08)
 *   pending_payment | active → cancelled (Admin huỷ và hoàn, CP-09b)
 */
export const COMPANY_PRACTICE_STATUSES = ["pending_payment", "active", "completed", "cancelled"];
/** Gói đang chạy: mỗi ứng viên tối đa 1 gói như vậy cho mỗi job (Q14). */
export const COMPANY_PRACTICE_OPEN_STATUSES = ["pending_payment", "active"];
export const CANDIDATE_JOB_OPEN_UNIQUE_INDEX = "candidate_job_open_unique";

/** Phần dữ liệu ứng viên đồng ý chia sẻ cho công ty khi mua gói (Q11). */
export const COMPANY_PRACTICE_CONSENT_SCOPE = ["name", "email", "cv", "round_results"];
export const COMPANY_PRACTICE_CONSENT_VERSION = "v1";

export const PRACTICE_MAX_ROUNDS = 10;
export const PRACTICE_MIN_ROUND_MINUTES = 15;
export const PRACTICE_MAX_ROUND_MINUTES = 240;

const isInt = (message) => ({ validator: Number.isInteger, message });

/** Một vòng trong quy trình: dùng cho `JobPost.practiceProgram.rounds` và `CompanyPractice.roundsSnapshot`. */
export const practiceRoundDefinitionSchema = new Schema(
  {
    order: { type: Number, required: true, min: 1, validate: isInt("order phải là số nguyên") },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    durationMinutes: {
      type: Number,
      required: true,
      default: 60,
      min: PRACTICE_MIN_ROUND_MINUTES,
      max: PRACTICE_MAX_ROUND_MINUTES,
      validate: isInt("durationMinutes phải là số nguyên"),
    },
    description: { type: String, trim: true, default: "", maxlength: 2000 },
    /** Rubric `approved` của công ty dùng để chấm vòng này (Q9); `null` = chấm không theo rubric. */
    rubricId: { type: Schema.Types.ObjectId, ref: "CompanyRubric", default: null },
  },
  { _id: false },
);

/** Vòng có `order` 1..n, không trùng, không quá `PRACTICE_MAX_ROUNDS`. Dùng chung cho JobPost và gói. */
export function validatePracticeRounds(rounds) {
  if (!Array.isArray(rounds)) return false;
  if (rounds.length > PRACTICE_MAX_ROUNDS) return false;
  const orders = rounds.map((r) => r?.order).sort((a, b) => a - b);
  return orders.every((o, i) => o === i + 1);
}
export const PRACTICE_ROUNDS_MESSAGE = `Các vòng phải đánh số liên tục từ 1, không trùng, tối đa ${PRACTICE_MAX_ROUNDS} vòng`;

const consentSchema = new Schema(
  {
    given: { type: Boolean, required: true },
    at: { type: Date, required: true },
    scope: { type: [String], default: () => [...COMPANY_PRACTICE_CONSENT_SCOPE] },
    version: { type: String, default: COMPANY_PRACTICE_CONSENT_VERSION },
  },
  { _id: false },
);

/** Thông tin CV công ty xem được, giữ lại khi ứng viên xóa CV khỏi kho (`deleteCv`). `fileUrl` là link gốc, ký khi trả ra. */
const cvSnapshotSchema = new Schema(
  {
    title: { type: String, default: "" },
    targetRole: { type: String, default: "" },
    fileName: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    skills: { type: [String], default: [] },
    /** Nội dung soạn trên web, cùng shape `CVDocument.content`. */
    content: { type: Schema.Types.Mixed, default: null },
  },
  { _id: false },
);

const companyPracticeSchema = new Schema(
  {
    candidateId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    companyId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    jobPostId: { type: Schema.Types.ObjectId, ref: "JobPost", required: true },
    /** CV ứng viên chọn gửi công ty khi mua (Q11). */
    cvId: { type: Schema.Types.ObjectId, ref: "CVDocument", required: true },
    /** Chỉ có khi CV đã bị xóa khỏi kho; CV còn thì đọc theo `cvId`. */
    cvSnapshot: { type: cvSnapshotSchema, default: undefined },
    consent: { type: consentSchema, required: true },
    /** Tên job lúc mua (job có thể đổi tên / đóng sau đó). */
    jobTitle: { type: String, trim: true, default: "" },
    /** Các vòng chụp lúc mua: công ty sửa quy trình sau đó không đổi gói đã bán. */
    roundsSnapshot: {
      type: [practiceRoundDefinitionSchema],
      required: true,
      validate: [
        { validator: (rows) => Array.isArray(rows) && rows.length >= 1, message: "Gói phải có ít nhất 1 vòng" },
        { validator: validatePracticeRounds, message: PRACTICE_ROUNDS_MESSAGE },
      ],
    },

    /** Giá trọn gói T (VND, số nguyên). */
    totalAmount: { type: Number, required: true, min: 0, validate: isInt("totalAmount phải là số nguyên (VND)") },
    /** Phí nền tảng chụp lúc mua. Từ 17/12/2026 luôn 0 (công ty nhận 100%); gói mua trước đó có thể là 0.3. */
    platformFeeRate: { type: Number, default: 0, min: 0, max: 1 },
    /** Mã chuyển khoản PI… (`generatePiOrderRef()`, CP-06). */
    paymentRef: { type: String, trim: true, default: "" },

    status: { type: String, enum: COMPANY_PRACTICE_STATUSES, default: "pending_payment" },
    paidAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, default: "", maxlength: 1000 },
    cancelledBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "company_practices", timestamps: true },
);

// Q14: mỗi ứng viên 1 gói đang chạy cho mỗi job; gói đã xong hoặc đã huỷ thì mua lại được.
companyPracticeSchema.index(
  { candidateId: 1, jobPostId: 1 },
  {
    name: CANDIDATE_JOB_OPEN_UNIQUE_INDEX,
    unique: true,
    partialFilterExpression: { status: { $in: COMPANY_PRACTICE_OPEN_STATUSES } },
  },
);
// Danh sách gói của công ty (CP-12b) và "Gói luyện của tôi" (CP-13b).
companyPracticeSchema.index({ companyId: 1, status: 1, createdAt: -1 });
companyPracticeSchema.index({ candidateId: 1, createdAt: -1 });
// Giống LearningPath: chặn 2 gói đang chờ CK trùng mã, tránh webhook SePay khớp nhầm.
companyPracticeSchema.index(
  { paymentRef: 1 },
  { unique: true, partialFilterExpression: { paymentRef: { $gt: "" }, status: "pending_payment" } },
);

export const CompanyPractice =
  mongoose.models.CompanyPractice ?? mongoose.model("CompanyPractice", companyPracticeSchema);
