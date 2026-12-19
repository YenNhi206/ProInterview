import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * Lộ trình học (Learning Path) mentor soạn cho ứng viên sau buổi đánh giá 0đ (LP-03).
 * Trả trọn gói `totalAmount` qua một `paymentRef` (quyết định 1); tiền chia cho từng buổi
 * nằm ở `LearningPathSession.shareAmount` (LP-09).
 *
 * State machine (docs/STATE_MACHINES.md):
 *   draft → proposed → revision_requested → proposed (version + 1)
 *   proposed → pending_payment (ứng viên chấp nhận) → active (SePay/admin xác nhận)
 *   active → completed (buổi cuối đạt) · active → cancelled (hoàn phần buổi chưa học)
 */
export const LEARNING_PATH_STATUSES = [
  "draft",
  "proposed",
  "revision_requested",
  "pending_payment",
  "active",
  "completed",
  "cancelled",
];

/** Lộ trình chưa bị hủy: mỗi yêu cầu mentor chỉ có tối đa 1 lộ trình như vậy. */
export const LEARNING_PATH_OPEN_STATUSES = LEARNING_PATH_STATUSES.filter((s) => s !== "cancelled");

const learningPathSchema = new Schema(
  {
    candidateId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    mentorId: { type: Schema.Types.ObjectId, ref: "Mentor", required: true },
    mentorshipRequestId: { type: Schema.Types.ObjectId, ref: "MentorshipRequest", required: true },
    /** Tùy chọn (quyết định 5): có job thì lấy requiredCompetencies làm khung. Model JobPost thêm ở JB-01. */
    jobPostId: { type: Schema.Types.ObjectId, ref: "JobPost", default: null },
    /**
     * BR-35 (đề xuất al): chụp tin tuyển dụng lúc mentor gửi đề xuất (cùng chỗ chụp `platformFeeRate`), để công ty sửa,
     * ẩn hoặc đóng tin sau đó thì lộ trình vẫn hiện đúng mục tiêu đã chốt. Gửi lại sau `revision_requested` thì chụp lại.
     * `null` khi không gắn job hoặc lộ trình chưa gửi lần nào.
     */
    jobSnapshot: {
      type: new Schema(
        {
          title: { type: String, default: "" },
          companyName: { type: String, default: "" },
          companySlug: { type: String, default: "" },
          roleCategory: { type: String, default: "" },
          level: { type: String, default: "" },
          /** `{ shrmKey, minLevel, name }` như `requiredCompetencyRows` (tên năng lực chụp lúc gửi). */
          requiredCompetencies: {
            type: [new Schema({ shrmKey: String, minLevel: Number, name: String }, { _id: false })],
            default: [],
          },
          requiredSkills: { type: [String], default: [] },
          capturedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    /** Booking buổi đánh giá 0đ (`sessionType: "assessment"`) dẫn tới lộ trình này. */
    assessmentBookingId: { type: Schema.Types.ObjectId, ref: "Booking", default: null },
    /**
     * M-02 / LP-21 (đề xuất b): đánh giá đầu vào mentor ghi sau buổi 0đ, theo bộ tiêu chí LP-01.
     * `score` 0–5, `null` = chưa đủ dữ liệu. `frameworkVersion` là `version` của `competencies.json` lúc ghi.
     * `null` khi mentor chưa ghi. Ghi qua `recordLearningPathAssessment`, không `$set` tay.
     */
    assessment: {
      type: new Schema(
        {
          scores: {
            type: [new Schema(
              {
                shrmKey: { type: String, trim: true, required: true },
                score: { type: Number, min: 0, max: 5, default: null },
                note: { type: String, trim: true, default: "", maxlength: 1000 },
              },
              { _id: false },
            )],
            default: [],
          },
          summary: { type: String, trim: true, default: "", maxlength: 2000 },
          frameworkVersion: { type: String, trim: true, default: "" },
          recordedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },

    goal: { type: String, trim: true, default: "", maxlength: 2000 },
    status: { type: String, enum: LEARNING_PATH_STATUSES, default: "draft" },
    /** Tăng mỗi lần mentor gửi lại sau `revision_requested` (LP-08). */
    version: { type: Number, default: 1, min: 1 },
    /** Ghi chú ứng viên gửi kèm yêu cầu sửa gần nhất. */
    revisionNote: { type: String, trim: true, default: "", maxlength: 2000 },

    /** Giá trọn gói T (VND, số nguyên). */
    totalAmount: { type: Number, default: 0, min: 0, validate: { validator: Number.isInteger, message: "totalAmount phải là số nguyên (VND)" } },
    /** Chụp lại `Mentor.pricing.platformFeeRate` lúc gửi đề xuất (quyết định 4). */
    platformFeeRate: { type: Number, default: 0, min: 0, max: 1 },
    /** Mã chuyển khoản sinh bằng `utils/orderRef.js` (mã PI…) ở LP-10. */
    paymentRef: { type: String, trim: true, default: "" },

    proposedAt: { type: Date },
    acceptedAt: { type: Date },
    paidAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, default: "", maxlength: 1000 },
    /**
     * Lúc nhắc mentee lộ trình đang chờ (48 giờ sau `proposedAt` / `acceptedAt`, `learningPathExpiryService`).
     * Xóa về null khi mentor gửi lại và khi mentee chấp nhận, để mỗi giai đoạn chờ nhắc đúng 1 lần.
     */
    reminderSentAt: { type: Date, default: null },
    /** Lúc mentee yêu cầu sửa gần nhất; mốc nhắc mentor (48 giờ) và tự hủy (7 ngày) khi mentor không gửi lại. */
    revisionRequestedAt: { type: Date, default: null },
    /**
     * Mentee xin dừng lộ trình đang học (`POST /api/learning-paths/:id/cancel-request`). Admin hủy qua LP-15 hoặc từ chối
     * kèm ghi chú (`rejectedAt`, `rejectNote`). `null` khi chưa xin lần nào.
     */
    cancelRequest: {
      type: new Schema(
        {
          reason: { type: String, trim: true, default: "", maxlength: 2000 },
          requestedAt: { type: Date, default: null },
          rejectedAt: { type: Date, default: null },
          rejectNote: { type: String, trim: true, default: "", maxlength: 1000 },
        },
        { _id: false },
      ),
      default: null,
    },
  },
  { collection: "learning_paths", timestamps: true },
);

learningPathSchema.index({ candidateId: 1, createdAt: -1 });
learningPathSchema.index({ mentorId: 1, status: 1, createdAt: -1 });
// Mỗi yêu cầu mentor chỉ có 1 lộ trình chưa hủy (mentor không tạo trùng bản nháp).
learningPathSchema.index(
  { mentorshipRequestId: 1 },
  {
    name: "mentorshipRequestId_open_unique",
    unique: true,
    partialFilterExpression: { status: { $in: LEARNING_PATH_OPEN_STATUSES } },
  },
);
// Giống Booking: chặn 2 lộ trình đang chờ CK trùng mã, tránh webhook SePay khớp nhầm.
learningPathSchema.index(
  { paymentRef: 1 },
  { unique: true, partialFilterExpression: { paymentRef: { $gt: "" }, status: "pending_payment" } },
);

export const LearningPath = mongoose.models.LearningPath ?? mongoose.model("LearningPath", learningPathSchema);
