import mongoose from "mongoose";

const { Schema } = mongoose;

/** Report về câu hỏi / kết quả chấm AI — không hiện ở trang support admin, sinh ModerationItem. */
export const AI_REPORT_TARGET_TYPES = ["interview_question", "interview_evaluation"];
/** JB-04: báo cáo tin tuyển dụng — Platform Moderator xử lý qua ModerationItem `job_post_report`, không vào trang support admin. */
export const JOB_POST_REPORT_TARGET_TYPE = "job_post";
export const JOB_POST_REPORT_REASONS = ["fraud", "misleading", "discriminatory", "inappropriate", "other"];
/** Đề xuất bd: ứng viên báo sai kết quả phân tích CV; `targetId` = CVAnalysis id, xử lý qua ModerationItem `cv_analysis_report`. */
export const CV_ANALYSIS_REPORT_TARGET_TYPE = "cv_analysis";
export const CV_ANALYSIS_REPORT_REASON_CODES = ["wrong_score", "missed_skills", "bad_suggestion", "misread_cv", "other"];
/** Report do moderator xử lý (không hiện ở trang support / số "báo cáo mở" của admin). */
export const MODERATOR_REPORT_TARGET_TYPES = [...AI_REPORT_TARGET_TYPES, JOB_POST_REPORT_TARGET_TYPE, CV_ANALYSIS_REPORT_TARGET_TYPE];
export const REPORT_TARGET_TYPES = [
  "mentor", "booking", "review", "course", ...AI_REPORT_TARGET_TYPES, JOB_POST_REPORT_TARGET_TYPE, CV_ANALYSIS_REPORT_TARGET_TYPE,
];
export const AI_REPORT_REASON_CODES = ["irrelevant", "inaccurate_scoring", "hallucination", "offensive", "other"];

/** Report về kết quả AI (phỏng vấn, phân tích CV): dùng `reasonCode`, ghi chú không bắt buộc. */
function isAiReport() {
  return AI_REPORT_TARGET_TYPES.includes(this.targetType) || this.targetType === CV_ANALYSIS_REPORT_TARGET_TYPE;
}

const reportSchema = new Schema(
  {
    reportedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },

    targetType: { type: String, enum: REPORT_TARGET_TYPES, required: true },
    /** interview_* → sessionId. */
    targetId: { type: Schema.Types.ObjectId, required: true },
    /** Chỉ cho interview_*: câu nào trong session. */
    questionIndex: { type: Number, default: null },

    /** Lý do cho report mentor/booking/review/course. Report AI dùng `reasonCode`. */
    reason: {
      type: String,
      enum: ["late", "unprofessional", "inappropriate", "no_show", "fraud", "other", "misleading", "discriminatory"],
      required: function requiredForNonAiReport() {
        return !isAiReport.call(this);
      },
    },
    reasonCode: {
      type: String,
      enum: [...new Set([...AI_REPORT_REASON_CODES, ...CV_ANALYSIS_REPORT_REASON_CODES]), null],
      default: null,
      required: isAiReport,
    },
    /** Report AI: ghi chú tùy chọn (≤ 500 ký tự, validate ở service). */
    description: {
      type: String,
      default: "",
      required: function requiredForNonAiReport() {
        return !isAiReport.call(this);
      },
    },
    evidenceUrls: [{ type: String }],

    status: { type: String, enum: ["pending", "reviewing", "resolved", "dismissed"], default: "pending" },
    resolvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    resolution: { type: String, default: "" },
    resolvedAt: { type: Date },
  },
  { collection: "reports", timestamps: true }
);

// Mỗi user chỉ 1 report AI / (session, câu, targetType) — chống spam + trả 409.
reportSchema.index(
  { reportedBy: 1, targetType: 1, targetId: 1, questionIndex: 1 },
  // Partial filter theo questionIndex số (chỉ report AI có) — $in trong partial index cần MongoDB mới.
  { unique: true, partialFilterExpression: { questionIndex: { $type: "number" } } },
);

// JB-04: mỗi người chỉ 1 báo cáo tin tuyển dụng đang chờ cho mỗi tin (chặn cả hai request cùng lúc).
// Báo cáo job không qua `reviewing` (moderator xử lý qua ModerationItem) nên chỉ lọc `pending`.
reportSchema.index(
  { reportedBy: 1, targetId: 1 },
  { unique: true, partialFilterExpression: { targetType: "job_post", status: "pending" } },
);

// Đề xuất bd: mỗi người chỉ 1 báo cáo cho mỗi lượt phân tích CV.
// Khóa có `targetType` để không trùng key pattern với index báo cáo tin tuyển dụng ở trên.
reportSchema.index(
  { targetType: 1, reportedBy: 1, targetId: 1 },
  { unique: true, partialFilterExpression: { targetType: "cv_analysis" }, name: "cv_analysis_report_unique" },
);

export const Report = mongoose.models.Report ?? mongoose.model("Report", reportSchema);
