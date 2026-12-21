import mongoose from "mongoose";
import { PRACTICE_MAX_ROUND_MINUTES, PRACTICE_MIN_ROUND_MINUTES } from "./CompanyPractice.js";

const { Schema } = mongoose;

/**
 * Một vòng trong gói luyện (CP-02, C-11, CM-06). Giờ hẹn, trạng thái, kết quả và tiền của vòng nằm ở đây,
 * không tạo `Booking` (quyết định F1). Mọi vòng là buổi gặp live 1-1 với người của công ty (Q2).
 *
 * State machine (docs/STATE_MACHINES.md mục 20):
 *   locked → open (gói active và vòng trước có kết quả, Q8) → proposed (HR xếp lịch) → scheduled (ứng viên xác nhận, đề xuất (av));
 *   proposed → open (ứng viên báo không tham gia, kèm lý do) | done/not_passed (tới giờ mà chưa trả lời)
 *   scheduled → done (ghi kết quả; ứng viên vắng = done + not_passed, CP-08)
 *   scheduled → open (công ty vắng, Q13; hoặc Admin chọn phương án 1 của Q17, CP-09b)
 *   locked | open | scheduled → cancelled (huỷ gói, hoặc Admin chọn phương án 2 của Q17)
 */
/**
 * `open`: chờ Company Moderator xếp lịch · `proposed`: HR đã gửi giờ, chờ ứng viên xác nhận ·
 * `scheduled`: ứng viên đã xác nhận, lịch đã chốt (phòng họp, nhắc lịch, ghi kết quả chỉ dùng trạng thái này).
 */
export const COMPANY_PRACTICE_ROUND_STATUSES = ["locked", "open", "proposed", "scheduled", "done", "cancelled"];
export const COMPANY_PRACTICE_ROUND_OUTCOMES = ["passed", "not_passed"];
export const ROUND_SLOT_SCHEDULED_UNIQUE_INDEX = "slot_scheduled_unique";

const isInt = (message) => ({ validator: Number.isInteger, message });

/** Điểm một tiêu chí của rubric đã duyệt của job; cùng dạng `InterviewSession.answers[].rubricScores`. */
const rubricScoreSchema = new Schema(
  {
    /** `_id` của tiêu chí trong `CompanyRubric.criteria`. Tên / shrmKey / trọng số chụp lúc chấm. */
    criterionKey: { type: String, required: true },
    criterionName: { type: String, default: "" },
    shrmKey: { type: String, default: "" },
    weight: { type: Number, default: 0 },
    score: { type: Number, min: 0, max: 5, required: true },
    note: { type: String, trim: true, default: "", maxlength: 1000 },
  },
  { _id: false },
);

const feedbackSchema = new Schema(
  {
    summary: { type: String, trim: true, default: "", maxlength: 4000 },
    strengths: [{ type: String, trim: true, maxlength: 1000 }],
    improvements: [{ type: String, trim: true, maxlength: 1000 }],
  },
  { _id: false },
);

/** Link khách cho người nội bộ của công ty (Q19). Chỉ lưu hash; tạo lại thì ghi đè, link cũ mất hiệu lực. */
const guestLinkSchema = new Schema(
  {
    tokenHash: { type: String, default: "" },
    /** Token gốc mã hoá AES-256-GCM (`utils/secretBox.js`) để HR xem lại link sau khi tải lại trang; không lưu bản rõ. */
    tokenEnc: { type: String, default: "" },
    /** 2 giờ sau giờ kết thúc vòng. */
    expiresAt: { type: Date, default: null },
    issuedAt: { type: Date, default: null },
    issuedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false },
);

const companyPracticeRoundSchema = new Schema(
  {
    practiceId: { type: Schema.Types.ObjectId, ref: "CompanyPractice", required: true },
    /** Chép từ gói để CP-03 chống trùng lịch và index slot không phải join qua `CompanyPractice`. */
    candidateId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    companyId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    jobPostId: { type: Schema.Types.ObjectId, ref: "JobPost", required: true },

    order: { type: Number, required: true, min: 1, validate: isInt("order phải là số nguyên") },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    durationMinutes: {
      type: Number,
      required: true,
      min: PRACTICE_MIN_ROUND_MINUTES,
      max: PRACTICE_MAX_ROUND_MINUTES,
      validate: isInt("durationMinutes phải là số nguyên"),
    },
    description: { type: String, trim: true, default: "", maxlength: 2000 },
    rubricId: { type: Schema.Types.ObjectId, ref: "CompanyRubric", default: null },

    status: { type: String, enum: COMPANY_PRACTICE_ROUND_STATUSES, default: "locked" },
    /** Giờ hẹn, cùng định dạng `Booking.date` / `Booking.timeSlot`; rỗng khi chưa đặt lịch. */
    date: { type: String, trim: true, default: "" },
    timeSlot: { type: String, trim: true, default: "" },
    /** Lúc lịch được chốt (ứng viên xác nhận). */
    scheduledAt: { type: Date },
    /** HR xếp lịch: lúc gửi, người gửi, ghi chú cho ứng viên (chuẩn bị gì, ai phỏng vấn…). */
    proposedAt: { type: Date, default: null },
    proposedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    proposalNote: { type: String, trim: true, default: "", maxlength: 1000 },
    /**
     * Lịch đang chờ là do công ty dời một lịch ứng viên đã xác nhận: ứng viên không trả lời thì vòng mở lại để
     * xếp lịch khác, không bị huỷ (`proposalForfeitsIfUnanswered`).
     */
    movedByCompany: { type: Boolean, default: false },
    /**
     * Lịch sử vòng (ai làm gì, lúc nào) để xử lý tranh chấp; ghi qua `logRoundEvent`
     * (`services/companyPracticeRoundEvents.js`), không ghi tay.
     */
    events: {
      type: [
        new Schema(
          {
            type: { type: String, required: true },
            at: { type: Date, default: Date.now },
            actorRole: { type: String, enum: ["candidate", "company", "guest", "admin", "system"], required: true },
            actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
            actorName: { type: String, default: "" },
            date: { type: String, default: "" },
            timeSlot: { type: String, default: "" },
            detail: { type: String, default: "", maxlength: 1000 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    /** Các lần ứng viên báo không tham gia giờ HR xếp, kèm lý do (mới nhất ở cuối). */
    declines: {
      type: [
        new Schema(
          {
            date: { type: String, default: "" },
            timeSlot: { type: String, default: "" },
            reason: { type: String, trim: true, default: "", maxlength: 500 },
            at: { type: Date, default: Date.now },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    /** CP-07: đã nhắc lịch (~1 giờ trước giờ bắt đầu); đặt có điều kiện để không nhắc trùng. */
    reminderSentAt: { type: Date, default: null },

    outcome: { type: String, enum: [...COMPANY_PRACTICE_ROUND_OUTCOMES, null], default: null },
    rubricScores: { type: [rubricScoreSchema], default: [] },
    feedback: { type: feedbackSchema, default: () => ({}) },
    /** Tên người phỏng vấn của công ty, chỉ là chữ, không phải tài khoản (Q9). */
    interviewerName: { type: String, trim: true, default: "", maxlength: 120 },
    outcomeRecordedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    doneAt: { type: Date },
    /**
     * CP-08 (Q13, đề xuất (ak)): bên vắng mặt gần nhất. `company`: vòng mở lại để đặt lịch lại (không tính);
     * `candidate`: vòng `done` + `not_passed`. `companyNoShowCount` đếm số lần công ty vắng của vòng này.
     */
    noShowBy: { type: String, enum: [null, "company", "candidate"], default: null },
    noShowAt: { type: Date, default: null },
    companyNoShowCount: { type: Number, default: 0, min: 0 },

    /** Phần tiền của vòng theo LP-09 (`splitLearningPathShares`) và phí nền tảng (`learningPathSessionFee`). */
    shareAmount: { type: Number, default: 0, min: 0, validate: isInt("shareAmount phải là số nguyên (VND)") },
    platformFee: { type: Number, default: 0, min: 0, validate: isInt("platformFee phải là số nguyên (VND)") },

    /** Q17: quá 48 giờ sau giờ kết thúc chưa có kết quả (`bookingStaleSweepJob`, CP-08). */
    staleFlaggedAt: { type: Date, default: null },
    guestLink: { type: guestLinkSchema, default: () => ({}) },

    // Ghi có cho công ty (CP-08) và clearance (CP-09a); cùng ý nghĩa các field tương ứng trên Booking.
    companyEarningsCreditedAt: { type: Date },
    earningsNetAmount: { type: Number },
    earningsClearAt: { type: Date },
    earningsClearedAt: { type: Date },
    earningsClearFailedAt: { type: Date },

    cancelledAt: { type: Date },
    cancelReason: { type: String, trim: true, default: "", maxlength: 1000 },
  },
  { collection: "company_practice_rounds", timestamps: true },
);

// Một gói có mỗi vòng một bản ghi; công ty vắng thì mở lại chính vòng đó.
companyPracticeRoundSchema.index({ practiceId: 1, order: 1 }, { unique: true });
// Mỗi khung giờ của một job chỉ có 1 vòng đã đặt (giống Booking chặn trùng giờ của mentor).
companyPracticeRoundSchema.index(
  { jobPostId: 1, date: 1, timeSlot: 1 },
  { name: ROUND_SLOT_SCHEDULED_UNIQUE_INDEX, unique: true, partialFilterExpression: { status: "scheduled" } },
);
// CP-03: chống trùng lịch ứng viên giữa Booking và vòng công ty.
companyPracticeRoundSchema.index({ candidateId: 1, status: 1, date: 1 });
// Q17: quét vòng `scheduled` đã qua giờ.
companyPracticeRoundSchema.index({ status: 1, date: 1 });
companyPracticeRoundSchema.index(
  { "guestLink.tokenHash": 1 },
  { unique: true, partialFilterExpression: { "guestLink.tokenHash": { $gt: "" } } },
);

export const CompanyPracticeRound =
  mongoose.models.CompanyPracticeRound ?? mongoose.model("CompanyPracticeRound", companyPracticeRoundSchema);
