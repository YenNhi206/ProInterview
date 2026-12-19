import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * Một buổi trong lộ trình (LP-03). Buổi học lại là document riêng cùng `order`,
 * `attempt` + 1 và `retakeOf` trỏ về lần trước (LP-13).
 *
 * State machine (docs/STATE_MACHINES.md):
 *   planned → scheduled (tạo Booking, LP-12) → done (ghi outcome, LP-13)
 *   pending_payment (buổi bổ sung có phí mentor đề xuất, LP-13) → planned (ứng viên trả tiền)
 *   planned | scheduled | pending_payment → cancelled (lộ trình bị hủy, LP-15)
 * outcome: passed → mở buổi kế · not_passed → tạo buổi retakeOf (lần đầu 0đ, quyết định 2)
 */
export const LEARNING_PATH_SESSION_STATUSES = ["planned", "pending_payment", "scheduled", "done", "cancelled"];
export const LEARNING_PATH_SESSION_OUTCOMES = ["passed", "not_passed"];

/** Mức của một năng lực trong buổi theo thang 0–5 của LP-01 (`config/competencies.json`); null = chưa đủ dữ liệu. */
const competencyScoreSchema = new Schema(
  {
    shrmKey: { type: String, trim: true, required: true },
    score: { type: Number, min: 0, max: 5, default: null },
    note: { type: String, trim: true, default: "", maxlength: 1000 },
  },
  { _id: false },
);

const feedbackSchema = new Schema(
  {
    summary: { type: String, trim: true, default: "", maxlength: 4000 },
    strengths: [{ type: String, trim: true, maxlength: 1000 }],
    improvements: [{ type: String, trim: true, maxlength: 1000 }],
    /** LP-13: điểm từng key trong `shrmKeys` của buổi (đề xuất (a) từ LP-01). */
    scores: { type: [competencyScoreSchema], default: [] },
    /** `version` của `competencies.json` lúc mentor chấm, để đọc đúng thang khi bộ tiêu chí đổi. */
    frameworkVersion: { type: String, trim: true, default: "" },
    /** Gợi ý từ `suggestOutcome` lúc ghi (mentor vẫn là người quyết định `outcome`). */
    suggestedOutcome: { type: String, enum: [...LEARNING_PATH_SESSION_OUTCOMES, null], default: null },
  },
  { _id: false },
);

const learningPathSessionSchema = new Schema(
  {
    pathId: { type: Schema.Types.ObjectId, ref: "LearningPath", required: true },
    /** Thứ tự buổi trong lộ trình, bắt đầu từ 1. Buổi học lại giữ nguyên `order`. */
    order: { type: Number, required: true, min: 1, validate: { validator: Number.isInteger, message: "order phải là số nguyên" } },
    title: { type: String, trim: true, required: true, maxlength: 200 },
    objectives: [{ type: String, trim: true, maxlength: 500 }],
    /** Key năng lực SHRM/DDI theo bộ tiêu chí LP-01. */
    shrmKeys: { type: [String], default: [] },

    /** Phần tiền của buổi (VND, số nguyên) theo LP-09; buổi học lại miễn phí = 0. */
    shareAmount: { type: Number, default: 0, min: 0, validate: { validator: Number.isInteger, message: "shareAmount phải là số nguyên (VND)" } },

    status: { type: String, enum: LEARNING_PATH_SESSION_STATUSES, default: "planned" },
    /** Booking của buổi (gắn `learningPathId`, KHÔNG gắn `mentorshipRequestId`, xem LP-02). */
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", default: null },

    /** Lần học thứ mấy của buổi `order` này: 1 = lần đầu, 2 = học lại miễn phí, ≥ 3 = buổi bổ sung có phí. */
    attempt: { type: Number, default: 1, min: 1 },
    retakeOf: { type: Schema.Types.ObjectId, ref: "LearningPathSession", default: null },

    outcome: { type: String, enum: [...LEARNING_PATH_SESSION_OUTCOMES, null], default: null },
    feedback: { type: feedbackSchema, default: () => ({}) },
    doneAt: { type: Date },
    /** Buổi bổ sung có phí (attempt ≥ 3): ghi chú mentor gửi kèm đề xuất và mốc đề xuất. */
    supplementaryNote: { type: String, trim: true, default: "", maxlength: 2000 },
    proposedAt: { type: Date },
    /**
     * A-04: thanh toán buổi bổ sung bằng CK + SePay (Payment `learning_path`, `referenceModel: LearningPathSession`).
     * `paymentRef` = mã PI đang dùng (compare-and-set như `LearningPath.paymentRef`), `paidAt` lúc nhận tiền.
     */
    paymentRef: { type: String, trim: true, default: "" },
    paidAt: { type: Date },
    /** Ứng viên khiếu nại đề xuất buổi bổ sung (Report gửi Admin); một buổi chỉ một khiếu nại. */
    disputeReportId: { type: Schema.Types.ObjectId, ref: "Report", default: null },
    /**
     * Admin xử lý khiếu nại buổi bổ sung: `waived` = miễn phí (buổi mở, `shareAmount` 0), `kept` = giữ đề xuất, mentee
     * trả tiền hoặc xin dừng lộ trình. Rỗng khi chưa xử lý.
     */
    disputeResolution: { type: String, enum: ["", "waived", "kept"], default: "" },
    disputeResolvedAt: { type: Date, default: null },
    /** Mentor ghi kết quả "mentee vắng mặt": buổi tính chưa đạt, theo luật học lại như buổi trượt thường. */
    candidateAbsent: { type: Boolean, default: false },
    /**
     * Buổi chờ mentor (đã dạy mà chưa ghi kết quả, hoặc chưa đạt mà chưa đề xuất buổi bổ sung): mốc đã nhắc mentor
     * và đã báo Admin (`learningPathFollowUpService`), mỗi mốc một lần.
     */
    mentorReminderSentAt: { type: Date, default: null },
    adminEscalatedAt: { type: Date, default: null },
  },
  { collection: "learning_path_sessions", timestamps: true },
);

learningPathSessionSchema.path("shrmKeys").validate(
  (keys) => keys.every((k) => typeof k === "string" && k.trim().length > 0),
  "shrmKeys không được chứa giá trị rỗng",
);

// Mỗi (lộ trình, buổi, lần học) là duy nhất; cũng là index chính để liệt kê buổi theo thứ tự.
learningPathSessionSchema.index({ pathId: 1, order: 1, attempt: 1 }, { unique: true });
// Một booking chỉ thuộc một buổi.
learningPathSessionSchema.index(
  { bookingId: 1 },
  { unique: true, partialFilterExpression: { bookingId: { $type: "objectId" } } },
);
learningPathSessionSchema.index({ retakeOf: 1 }, { partialFilterExpression: { retakeOf: { $type: "objectId" } } });

export const LearningPathSession =
  mongoose.models.LearningPathSession ?? mongoose.model("LearningPathSession", learningPathSessionSchema);
