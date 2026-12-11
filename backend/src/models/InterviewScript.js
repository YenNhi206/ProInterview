import mongoose from "mongoose";
import { isValidRoleCategory } from "../services/roleCategories.js";
import { QUESTION_DIFFICULTIES, QUESTION_STAGES, QUESTION_TYPES } from "./QuestionBank.js";
import { ROLE_SKILL_LEVELS } from "./RoleSkillProfile.js";

const { Schema } = mongoose;

/**
 * Kịch bản phỏng vấn AI có cấu trúc của một vai trò ở một cấp (IV-04, GĐ 8).
 * Khung theo `docs/plan/INTERVIEW_SCRIPTS_FRESHER.md` mục 2 và 10.4.
 *
 * Vòng đời: `draft` → `pending_review` → `approved` | `draft` (trả lại kèm `reviewNote`).
 * Duyệt bản mới thì bản `approved` cũ của cùng `{roleCategory, level}` thành `archived`; mỗi
 * `{roleCategory, level}` có tối đa 1 bản `approved` (partial unique index). Chỉ bản `approved` được
 * dùng để tạo buổi (`getApprovedScript`, `services/interviewScriptService.js`).
 */
export const INTERVIEW_SCRIPT_STATUSES = ["draft", "pending_review", "approved", "archived"];
export const SALARY_BANDS = ["basic", "standard", "advanced"];
/** Key lời dẫn của avatar (`INTERVIEW_SCRIPTS_FRESHER.md` mục 3; file config ở IV-10). */
export const TRANSITION_LINE_KEY_PATTERN = /^[a-z][a-z0-9_]*$/;
export const MAX_QUESTIONS_PER_STAGE = 5;
/** Phần bắt buộc có trong kịch bản (quyết định IV-00: bắt buộc có phần kỹ thuật). */
export const REQUIRED_SCRIPT_STAGES = ["technical"];

/** Một câu trong luật độ khó: độ khó, và loại câu nếu bắt buộc (ví dụ `situational`). */
const difficultySlotSchema = new Schema(
  {
    difficulty: { type: String, enum: QUESTION_DIFFICULTIES, required: true },
    questionType: { type: String, enum: [...QUESTION_TYPES, null], default: null },
  },
  { _id: false },
);

/** Luật cho một khoảng lương: câu của gói Free, và câu Pro thêm (`INTERVIEW_SCRIPTS_FRESHER.md` mục 2.2). */
const bandRuleSchema = new Schema(
  {
    free: { type: [difficultySlotSchema], default: [] },
    proExtra: { type: [difficultySlotSchema], default: [] },
  },
  { _id: false },
);

const difficultyRuleSchema = new Schema(
  Object.fromEntries(SALARY_BANDS.map((band) => [band, { type: bandRuleSchema, required: true }])),
  { _id: false },
);

const stageSchema = new Schema(
  {
    stage: { type: String, enum: QUESTION_STAGES, required: true },
    order: { type: Number, required: true, min: 1 },
    /** Số câu theo gói. Phần `company` là số tối đa (không có câu doanh nghiệp phù hợp thì bỏ phần). */
    questionCount: {
      free: { type: Number, required: true, min: 0, max: MAX_QUESTIONS_PER_STAGE },
      pro: { type: Number, required: true, min: 0, max: MAX_QUESTIONS_PER_STAGE },
    },
    scored: { type: Boolean, default: true },
    answerTimeSec: { type: Number, required: true, min: 30, max: 600 },
    transitionLineKey: { type: String, trim: true, default: "", match: [/^$|^[a-z][a-z0-9_]*$/, "Key lời dẫn không hợp lệ."] },
    /** Chỉ phần có độ khó (`technical`, `behavioral`); phần khác để null. */
    difficultyRule: { type: difficultyRuleSchema, default: null },
  },
  { _id: false },
);

const interviewScriptSchema = new Schema(
  {
    roleCategory: { type: String, required: true, trim: true },
    level: { type: String, enum: ROLE_SKILL_LEVELS, required: true, default: "fresher" },
    /** Tăng dần theo `{roleCategory, level}`; bản soạn mới lấy số kế tiếp. */
    version: { type: Number, required: true, min: 1 },
    status: { type: String, enum: INTERVIEW_SCRIPT_STATUSES, default: "draft", required: true },
    title: { type: String, trim: true, default: "" },
    stages: { type: [stageSchema], default: [] },
    /** Ghi chú khi trả lại / duyệt. */
    reviewNote: { type: String, trim: true, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    /** Bản seed (`data/interview/fresher/scripts.json`), ví dụ `fresher-frontend-v1`. */
    seedId: { type: String, trim: true },
  },
  { collection: "interview_scripts", timestamps: true },
);

interviewScriptSchema.index({ roleCategory: 1, level: 1, version: 1 }, { unique: true });
interviewScriptSchema.index(
  { roleCategory: 1, level: 1 },
  { unique: true, name: "one_approved_per_role_level", partialFilterExpression: { status: "approved" } },
);
interviewScriptSchema.index({ status: 1, updatedAt: -1 });
interviewScriptSchema.index({ seedId: 1 }, { unique: true, partialFilterExpression: { seedId: { $type: "string" } } });

/**
 * Lỗi cấu trúc của danh sách phần (tiếng Việt). Dùng ở hook validate và ở service trước khi gửi duyệt.
 * @param {object[]} stages
 * @returns {string[]}
 */
export function scriptStageErrors(stages) {
  const errors = [];
  const list = stages ?? [];
  if (list.length === 0) return ["Kịch bản phải có ít nhất một phần."];

  const names = list.map((s) => s.stage);
  if (new Set(names).size !== names.length) errors.push("Mỗi phần chỉ xuất hiện một lần trong kịch bản.");
  const orders = list.map((s) => s.order).sort((a, b) => a - b);
  if (orders.some((o, i) => o !== i + 1)) errors.push("Thứ tự các phần phải liên tục từ 1.");
  for (const required of REQUIRED_SCRIPT_STAGES) {
    const s = list.find((x) => x.stage === required);
    if (!s || !(s.questionCount?.free > 0)) errors.push(`Kịch bản phải có phần "${required}" với ít nhất một câu.`);
  }

  for (const s of list) {
    const { free = 0, pro = 0 } = s.questionCount ?? {};
    if (pro < free) errors.push(`Phần "${s.stage}": số câu Pro không được ít hơn Free.`);
    const needsRule = s.stage === "technical" || s.stage === "behavioral";
    if (!needsRule) {
      if (s.difficultyRule) errors.push(`Phần "${s.stage}" không dùng luật độ khó.`);
      continue;
    }
    if (!s.difficultyRule) {
      errors.push(`Phần "${s.stage}" phải có luật độ khó cho cả 3 khoảng lương.`);
      continue;
    }
    for (const band of SALARY_BANDS) {
      const rule = s.difficultyRule[band];
      const f = rule?.free?.length ?? 0;
      const p = rule?.proExtra?.length ?? 0;
      if (f !== free || f + p !== pro) {
        errors.push(`Phần "${s.stage}", khoảng lương "${band}": luật độ khó phải có ${free} câu Free và ${pro - free} câu Pro thêm.`);
      }
    }
  }
  return errors;
}

interviewScriptSchema.pre("validate", function checkScript() {
  if (this.roleCategory && !isValidRoleCategory(this.roleCategory)) {
    this.invalidate("roleCategory", `Nhóm vị trí "${this.roleCategory}" không hợp lệ.`);
  }
  // Bản nháp được lưu dở; kiểm đầy đủ khi rời trạng thái nháp.
  if (this.status !== "draft") {
    const errors = scriptStageErrors(this.toObject().stages);
    if (errors.length) this.invalidate("stages", errors.join(" "));
  }
});

export const InterviewScript =
  mongoose.models.InterviewScript || mongoose.model("InterviewScript", interviewScriptSchema);
