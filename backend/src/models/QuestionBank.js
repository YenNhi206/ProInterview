import mongoose from "mongoose";
import { createHash } from "node:crypto";

const { Schema } = mongoose;

/**
 * QuestionBank — kho câu hỏi phỏng vấn được kiểm duyệt.
 *
 * Đây là substrate DÙNG CHUNG cho hai luồng:
 *   1. Moderator (human-in-the-loop): câu hỏi do LLM sinh ra được thu hoạch vào đây ở
 *      trạng thái `pending_review`; moderator sửa/duyệt/khai tử trước khi vào pool production.
 *   2. Enterprise: interview template của tổ chức là các câu hỏi cùng schema nhưng gắn
 *      `orgId` — chỉ dùng trong phạm vi tổ chức đó, không lẫn vào pool chung.
 *
 * Shape câu hỏi giữ KHỚP với subdoc `questions[]` trong InterviewSession để câu hỏi
 * chảy hai chiều mà không cần mapper: session → bank (thu hoạch) và bank → session (phục vụ).
 */

const StarGuidanceSchema = new Schema(
  {
    situation: [{ type: String }],
    task: [{ type: String }],
    action: [{ type: String }],
    result: [{ type: String }],
  },
  { _id: false },
);

/** Lần duyệt gần nhất — lịch sử đầy đủ nằm ở `history[]`. */
const ModerationSchema = new Schema(
  {
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    /** Lý do từ chối / khai tử, hoặc ghi chú khi duyệt. */
    reason: { type: String, default: "" },
    lastAction: {
      type: String,
      enum: ["", "approve", "reject", "edit", "deprecate", "restore"],
      default: "",
    },
  },
  { _id: false },
);

const HistoryEntrySchema = new Schema(
  {
    action: {
      type: String,
      enum: ["create", "approve", "reject", "edit", "deprecate", "restore"],
      required: true,
    },
    actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reason: { type: String, default: "" },
    /** Nội dung câu hỏi TRƯỚC khi sửa — để truy vết moderator đã đổi gì. */
    previousQuestion: { type: String, default: "" },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

/** Nguồn gốc — cần cho audit prompt drift và lọc training data. */
const ProvenanceSchema = new Schema(
  {
    /** Session đã sinh ra câu hỏi này (khi source = ai_generated). */
    originSessionId: { type: Schema.Types.ObjectId, ref: "InterviewSession", default: null },
    llmModel: { type: String, default: "" },
    llmProvider: { type: String, default: "" },
    /** Phiên bản prompt lúc sinh — đổi prompt thì câu cũ vẫn truy được về bản prompt gốc. */
    promptVersion: { type: String, default: "" },
    generatedAt: { type: Date, default: null },
  },
  { _id: false },
);

/**
 * Thống kê điểm — nuôi few-shot examples và quality dashboard.
 * `timesServed` / `flagCount` / `lastServedAt` là field cũ, giữ để tương thích nhưng KHÔNG còn
 * được ghi: dùng `usageCount` / `flagCount` / `lastUsedAt` ở cấp gốc (spec S1 §1.1).
 */
const StatsSchema = new Schema(
  {
    timesServed: { type: Number, default: 0 },
    /** Điểm trung bình (0–5) ứng viên đạt được khi trả lời câu này. */
    avgAnswerScore: { type: Number, default: null },
    answersScored: { type: Number, default: 0 },
    flagCount: { type: Number, default: 0 },
    lastServedAt: { type: Date, default: null },
  },
  { _id: false },
);

/** Mỗi lần moderator sửa câu — bản trước giữ ở `originalText` + chuỗi revisions. */
const RevisionSchema = new Schema(
  {
    text: { type: String, required: true },
    competencyId: { type: String, default: "" },
    editedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    editedAt: { type: Date, default: Date.now },
    reason: { type: String, default: "" },
  },
  { _id: false },
);

const ReviewSchema = new Schema(
  {
    by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    at: { type: Date, default: null },
    note: { type: String, default: "" },
  },
  { _id: false },
);

const DeprecationSchema = new Schema(
  {
    by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    at: { type: Date, default: null },
    reason: { type: String, default: "" },
  },
  { _id: false },
);

/**
 * Nguồn spec S1. Giá trị cũ (ai_generated, …) vẫn được nhận để không vỡ dữ liệu/ code cũ.
 * `platform_seed` (IV-02): câu nền fresher đồng bộ từ `data/interview/fresher/questions.json`.
 */
export const QUESTION_SOURCES = ["baseline", "llm_followup", "moderator", "org_template", "platform_seed"];
const LEGACY_QUESTION_SOURCES = ["ai_generated", "moderator_authored", "enterprise_template"];

/** Phần của kịch bản phỏng vấn có cấu trúc (IV-02, `INTERVIEW_SCRIPTS_FRESHER.md` mục 2.1). */
export const QUESTION_STAGES = ["opening", "cv_experience", "technical", "behavioral", "company", "closing"];
export const QUESTION_TYPES = [
  "technical_concept",
  "technical_scenario",
  "behavioral",
  "situational",
  "opening",
  "cv",
  "closing",
];
export const QUESTION_DIFFICULTIES = ["basic", "standard", "advanced"];
export const QUESTION_SENIORITIES = ["fresher", "intern", "junior", "middle", "senior"];
/** Mã câu seed: `FE-JS-02`, `OP-01`, `CV-GEN-01`. */
export const SEED_ID_PATTERN = /^[A-Z]{2,3}(-[A-Z]{2,3})?-\d{2}$/;

/** Gợi ý chấm cho moderator (IV-02): ý chính mong đợi và dấu hiệu yếu. */
const AnswerGuideSchema = new Schema(
  {
    keyPoints: [{ type: String, trim: true }],
    redFlags: [{ type: String, trim: true }],
  },
  { _id: false },
);

export const QUESTION_STATUSES = [
  "draft",
  "pending_review",
  "pending_platform_review",
  "approved",
  "rejected",
  "deprecated",
];
/** Câu doanh nghiệp Company Moderator đã duyệt: đang chờ hoặc đã qua Platform Moderator (CO-16). */
export const COMPANY_REVIEWED_STATUSES = ["pending_platform_review", "approved"];

const questionBankSchema = new Schema(
  {
    // ----- Nội dung câu hỏi (khớp InterviewSession.questions[]) -----
    /** Bản đang phục vụ. `question` là alias để code cũ / shape session vẫn dùng được. */
    text: { type: String, required: true, trim: true, alias: "question" },
    /** Bản LLM (hoặc người tạo) sinh ra ban đầu — không bao giờ đổi, kể cả khi moderator sửa. */
    originalText: { type: String, default: "" },
    language: { type: String, enum: ["vi", "en"], default: "vi" },
    layer: { type: String, enum: ["theory", "project", "behavior"] },
    seniority: { type: String, enum: QUESTION_SENIORITIES },

    // ----- SHRM/DDI metadata -----
    competencyId: { type: String, default: "", index: true },
    competencyName: { type: String, default: "" },
    ddiKeyActionTargeted: { type: String, default: "" },
    shrmRubricExcellent: { type: String, default: "" },

    starGuidance: { type: StarGuidanceSchema, default: () => ({}) },
    expectedKeywords: [{ type: String }],
    deepDive: [{ type: String }],

    /**
     * Nhóm vai trò (key `config/roleCategories.json`). `""` = câu dùng chung nhiều vai trò; câu kỹ thuật
     * dùng chung (ví dụ Git) được lọc theo `skillKeys` của `RoleSkillProfile` (quyết định IV-00).
     */
    roleCategory: { type: String, default: "", index: true },

    // ----- Phỏng vấn có cấu trúc (IV-02). Câu cũ không có các field này (`stage: null`). -----
    stage: { type: String, enum: [...QUESTION_STAGES, null], default: null },
    questionType: { type: String, enum: [...QUESTION_TYPES, null], default: null },
    /** Chỉ câu kỹ thuật và hành vi có độ khó; mở đầu, CV, kết thúc để null. */
    difficulty: { type: String, enum: [...QUESTION_DIFFICULTIES, null], default: null },
    /** Key `Skill` loại technical mà câu kiểm tra. */
    skillKeys: { type: [{ type: String, trim: true }], default: [] },
    answerGuide: { type: AnswerGuideSchema, default: () => ({}) },
    /** Thời gian trả lời (giây); null = theo kịch bản. */
    answerTimeSec: { type: Number, min: 30, max: 600, default: null },
    /** false: câu không chấm điểm (phần `closing`), moderator chỉ nhận xét. */
    scored: { type: Boolean, default: true },
    /** Trọng số khi gộp điểm buổi; `opening` 0,5. */
    scoreWeight: { type: Number, min: 0, max: 1, default: 1 },
    /** Mã câu trong file seed (ví dụ `FE-JS-02`); unique khi có. Câu không đến từ seed thì không có field này. */
    seedId: { type: String, trim: true, match: SEED_ID_PATTERN },

    // ----- Phân loại & phạm vi -----
    source: {
      type: String,
      enum: [...QUESTION_SOURCES, ...LEGACY_QUESTION_SOURCES],
      required: true,
      index: true,
    },
    /**
     * null = pool dùng chung toàn hệ thống.
     * Có giá trị = câu hỏi riêng của công ty (Enterprise template), không phục vụ user ngoài công ty.
     */
    orgId: { type: Schema.Types.ObjectId, ref: "Company", default: null, index: true },
    /**
     * Tin tuyển dụng mà câu doanh nghiệp được tải lên cho (CO-05, quyết định CO-16). Chỉ có ở câu
     * `orgId != null`; null = câu dùng chung cho mọi job cùng `roleCategory` của công ty.
     */
    jobPostId: { type: Schema.Types.ObjectId, ref: "JobPost", default: null },

    // ----- Vòng đời kiểm duyệt -----
    // Câu doanh nghiệp (CO-05, CO-16): draft → pending_platform_review (Company Mod duyệt)
    // → approved | rejected (Platform Mod). Chỉ câu `approved` mới vào buổi phỏng vấn.
    status: {
      type: String,
      enum: QUESTION_STATUSES,
      default: "pending_review",
      required: true,
      index: true,
    },
    moderation: { type: ModerationSchema, default: () => ({}) },
    history: { type: [HistoryEntrySchema], default: [] },
    revisions: { type: [RevisionSchema], default: [] },
    review: { type: ReviewSchema, default: () => ({}) },
    deprecation: { type: DeprecationSchema, default: () => ({}) },

    provenance: { type: ProvenanceSchema, default: () => ({}) },
    /** Model + phiên bản prompt đã sinh câu — dùng để đo prompt drift (byPromptVersion). */
    generatedBy: {
      model: { type: String, default: "" },
      promptVersion: { type: String, default: "" },
    },
    stats: { type: StatsSchema, default: () => ({}) },

    // ----- Sử dụng & gắn cờ -----
    usageCount: { type: Number, default: 0 },
    /** Số report AI (interview_question) trỏ tới câu này. */
    flagCount: { type: Number, default: 0 },
    lastUsedAt: { type: Date, default: null },
    /** Tối đa 20 session gần nhất đã phục vụ câu này — moderator xem câu trả lời mẫu. */
    sampleSessionIds: [{ type: Schema.Types.ObjectId, ref: "InterviewSession" }],

    /** Chặn trùng lặp khi thu hoạch cùng một câu từ nhiều session — SHA-256 của text đã chuẩn hóa. */
    textHash: { type: String, required: true, index: true },

    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "question_bank", timestamps: true },
);

// Hàng đợi duyệt của moderator: lọc theo trạng thái, cũ nhất trước.
questionBankSchema.index({ status: 1, createdAt: 1 });
// Danh sách /moderator/questions lọc theo status + competency, mới cập nhật trước.
questionBankSchema.index({ status: 1, competencyId: 1, updatedAt: -1 });
// Phục vụ câu hỏi: pool chung đã duyệt, theo vai trò + năng lực.
questionBankSchema.index({ status: 1, orgId: 1, roleCategory: 1, competencyId: 1 });
// Chống trùng: cùng text trong cùng phạm vi (global hoặc 1 tổ chức) chỉ tồn tại một bản.
questionBankSchema.index({ textHash: 1, orgId: 1 }, { unique: true });
// Trang /company/questions lọc theo job (CO-05, CO-13).
questionBankSchema.index({ orgId: 1, jobPostId: 1, status: 1 });
// IV-02: seed chạy lại không trùng theo `seedId` (chỉ câu có seedId).
questionBankSchema.index({ seedId: 1 }, { unique: true, partialFilterExpression: { seedId: { $type: "string" } } });
// IV-02 / IV-07: chọn câu đã duyệt theo phần, độ khó, skill.
questionBankSchema.index({ status: 1, orgId: 1, stage: 1, difficulty: 1 });
questionBankSchema.index({ skillKeys: 1, status: 1 });
// Quality dashboard: câu bị gắn cờ nhiều nhất.
questionBankSchema.index({ flagCount: -1 });

export const QuestionBank =
  mongoose.models.QuestionBank ?? mongoose.model("QuestionBank", questionBankSchema);

/**
 * Hash dùng cho `textHash` — chuẩn hóa trước khi băm để hai câu chỉ khác hoa/thường,
 * khoảng trắng hay dấu câu cuối không bị coi là hai câu khác nhau.
 */
export function hashQuestionText(text) {
  const normalized = String(text ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    // Cắt dấu câu SAU khi trim — nếu làm trước, "… ?  " còn khoảng trắng đuôi nên
    // neo $ không khớp và dấu "?" sót lại, hai câu giống nhau ra hai hash khác nhau.
    .replace(/[.?!,;:]+$/g, "")
    .trim();
  return createHash("sha256").update(normalized).digest("hex");
}
