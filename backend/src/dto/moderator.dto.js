import Joi from "joi";
import { QUEUE_ITEM_TYPES, MODERATION_ITEM_STATUSES } from "../models/ModerationItem.js";
import {
  QUESTION_SOURCES,
  QUESTION_STAGES,
  QUESTION_TYPES,
  QUESTION_DIFFICULTIES,
} from "../models/QuestionBank.js";
import { SKILL_KEY_PATTERN } from "../models/Skill.js";
import {
  INTERVIEW_SCRIPT_STATUSES,
  SALARY_BANDS,
  TRANSITION_LINE_KEY_PATTERN,
  MAX_QUESTIONS_PER_STAGE,
} from "../models/InterviewScript.js";
import { ROLE_SKILL_LEVELS } from "../models/RoleSkillProfile.js";
import { isValidRoleCategory } from "../services/roleCategories.js";
import { SHARED_ROLE_FILTER } from "../services/questionBankService.js";
import { AI_IMPROVEMENT_STATUSES, AI_IMPROVEMENT_TARGETS } from "../models/AIImprovementProposal.js";
import { COMPETENCY_LIBRARY } from "../services/competencyFramework.js";

/** Validate cho /api/moderator/* (spec S1 §3). */
const objectId = Joi.string().hex().length(24);
const competencyId = Joi.string().valid(...Object.keys(COMPETENCY_LIBRARY));
const questionText = Joi.string().trim().min(10).max(500);
const reason = Joi.string().trim().min(3).max(500);
const page = Joi.number().integer().min(1).default(1);
const limit = Joi.number().integer().min(1).max(100).default(20);
const score = Joi.number().min(0).max(5);
const skillKey = Joi.string().trim().max(64).pattern(SKILL_KEY_PATTERN);
const guideItems = Joi.array().items(Joi.string().trim().min(1).max(300)).max(15);

export const listQuestionsQuery = Joi.object({
  status: Joi.string().valid("pending_review", "approved", "deprecated"),
  competencyId: Joi.string().trim().max(64),
  source: Joi.string().valid(...QUESTION_SOURCES),
  // IV-02. `stage=legacy`: câu kiểu cũ (không có phần); `roleCategory=shared`: câu dùng chung nhiều vai trò.
  stage: Joi.string().valid(...QUESTION_STAGES, "legacy"),
  questionType: Joi.string().valid(...QUESTION_TYPES),
  difficulty: Joi.string().valid(...QUESTION_DIFFICULTIES),
  skillKey: skillKey,
  roleCategory: Joi.string()
    .trim()
    .custom((v, h) => (v === SHARED_ROLE_FILTER || isValidRoleCategory(v) ? v : h.error("any.invalid"))),
  q: Joi.string().trim().max(200).allow(""),
  // Tab "Đã áp dụng": câu đã vào ít nhất một buổi phỏng vấn; lọc theo thời điểm duyệt / lần dùng cuối.
  used: Joi.boolean(),
  approvedWithinDays: Joi.number().integer().min(1).max(365),
  usedWithinDays: Joi.number().integer().min(1).max(365),
  sort: Joi.string().valid("flagCount", "usageCount", "updatedAt", "approvedAt", "lastUsedAt", "createdAt").default("updatedAt"),
  page,
  limit,
});

/** Ngân hàng câu theo kịch bản của một vai trò (tab "Theo kịch bản" trên /moderator/questions). */
export const questionBankOverviewQuery = Joi.object({
  roleCategory: Joi.string()
    .trim()
    .required()
    .custom((v, h) => (isValidRoleCategory(v) ? v : h.error("any.invalid"))),
  level: Joi.string().valid("fresher").default("fresher"),
});

export const createQuestionBody = Joi.object({
  text: questionText.required(),
  competencyId: competencyId.required(),
  layer: Joi.string().valid("theory", "project", "behavior").default("behavior"),
  language: Joi.string().valid("vi", "en").default("vi"),
});

/** IV-02: sửa thêm được field cấu trúc; gửi ít nhất một field cần sửa. `seedId`, `source` không sửa. */
export const editQuestionBody = Joi.object({
  text: questionText,
  competencyId: competencyId.allow(""),
  stage: Joi.string().valid(...QUESTION_STAGES).allow(null),
  questionType: Joi.string().valid(...QUESTION_TYPES).allow(null),
  difficulty: Joi.string().valid(...QUESTION_DIFFICULTIES).allow(null),
  skillKeys: Joi.array().items(skillKey).max(5).unique(),
  answerGuide: Joi.object({ keyPoints: guideItems, redFlags: guideItems }).or("keyPoints", "redFlags"),
  answerTimeSec: Joi.number().integer().min(30).max(600).allow(null),
  scored: Joi.boolean(),
  scoreWeight: Joi.number().min(0).max(1),
  reason: reason.required(),
}).or(
  "text",
  "competencyId",
  "stage",
  "questionType",
  "difficulty",
  "skillKeys",
  "answerGuide",
  "answerTimeSec",
  "scored",
  "scoreWeight",
);

export const approveQuestionBody = Joi.object({ note: Joi.string().trim().max(500).allow("").default("") });
export const deprecateQuestionBody = Joi.object({ reason: reason.required() });

export const bulkQuestionsBody = Joi.object({
  ids: Joi.array().items(objectId).min(1).max(100).unique().required(),
  action: Joi.string().valid("approve", "deprecate").required(),
  reason: Joi.when("action", { is: "deprecate", then: reason.required(), otherwise: Joi.string().trim().max(500).allow("") }),
});

export const listQueueQuery = Joi.object({
  // Lọc được 3 loại phỏng vấn và báo cáo tin tuyển dụng (JB-04); không gồm course_prescreen (AI-08).
  type: Joi.string().valid(...QUEUE_ITEM_TYPES),
  status: Joi.string().valid(...MODERATION_ITEM_STATUSES),
  priority: Joi.string().valid("low", "normal", "high"),
  assignee: Joi.string().valid("me", "unassigned"),
  page,
  limit,
});

/** IV-12: danh sách buổi phỏng vấn AI cần duyệt. */
export const listSessionReviewsQuery = Joi.object({
  status: Joi.string().valid("open", "in_review", "resolved"),
  assignee: Joi.string().valid("me", "unassigned"),
  page,
  limit,
});
const reviewComments = Joi.array().items(Joi.string().trim().min(1).max(500)).max(10).default([]);
/** IV-12: chốt kết quả buổi; `overall` 0–5 số nguyên theo thang `INTERVIEW_SCRIPTS_FRESHER.md` mục 4. */
export const finalizeSessionReviewBody = Joi.object({
  mode: Joi.string().valid("ai_assisted", "manual").default("ai_assisted"),
  generalComment: Joi.string().trim().min(1).max(3000).required(),
  strengths: reviewComments,
  improvements: reviewComments,
  note: Joi.string().trim().max(1000).allow("").default(""),
  perQuestion: Joi.array()
    .items(
      Joi.object({
        questionIndex: Joi.number().integer().min(0).max(50).required(),
        overall: Joi.number().integer().min(0).max(5).required(),
        comment: Joi.string().trim().max(2000).allow("").default(""),
        strengths: reviewComments,
        improvements: reviewComments,
        rubricScores: Joi.array()
          .items(Joi.object({ criterionKey: objectId.required(), score: Joi.number().integer().min(0).max(5).required() }))
          .max(20)
          .default([]),
      }),
    )
    .min(1)
    .max(20)
    .unique("questionIndex")
    .required(),
});

export const resolveQueueBody = Joi.object({
  action: Joi.string().valid("dismiss", "deprecate_question", "edit_question", "override_score", "hide_job", "confirm_ai_error").required(),
  note: Joi.string().trim().max(1000).allow("").default(""),
  payload: Joi.alternatives().conditional("action", [
    {
      is: "override_score",
      then: Joi.object({
        scores: Joi.object({
          clarity: score.required(),
          structure: score.required(),
          relevance: score.required(),
          credibility: score.required(),
        }).required(),
        overall: score,
        shrmLevel: Joi.string().valid("excellent", "proficient", "developing").required(),
      }).required(),
    },
    {
      is: "edit_question",
      then: Joi.object({ text: questionText, competencyId }).or("text", "competencyId").required(),
    },
    { is: "deprecate_question", then: Joi.object({ reason }).default({}) },
    { is: "dismiss", then: Joi.object().max(0).default({}) },
    // JB-04: lý do ẩn tin lấy từ `note` (≥ 5 ký tự, kiểm ở service).
    { is: "hide_job", then: Joi.object().max(0).default({}) },
  ]),
});

export const qualityStatsQuery = Joi.object({
  from: Joi.date().iso(),
  to: Joi.date().iso(),
});

// ── Đề xuất bd: Kiểm soát AI, lịch sử prompt, dữ liệu dạy AI ──
export const aiControlQuery = Joi.object({
  days: Joi.number().integer().valid(7, 30, 90).default(30),
});

export const removeExamplesBody = Joi.object({
  /** Bản moderator đang xem; khác bản đang chạy → 409. */
  version: Joi.string().trim().max(60).required(),
  indexes: Joi.array().items(Joi.number().integer().min(0).max(50)).min(1).max(20).unique().required(),
  reason: Joi.string().trim().min(10).max(500).required().messages({
    "string.min": "Ghi lý do gỡ ít nhất 10 ký tự.",
    "any.required": "Ghi lý do gỡ ví dụ.",
    "string.empty": "Ghi lý do gỡ ví dụ.",
  }),
});

/** Validate → { value } hoặc { error: "message" } (gộp mọi lỗi). */
export function validate(schema, input) {
  const { error, value } = schema.validate(input ?? {}, { abortEarly: false, stripUnknown: true });
  if (error) return { error: error.details.map((d) => d.message).join("; ") };
  return { value };
}

/** JB-04 / JB-17: danh sách tin cho Platform Moderator. */
export const listModeratorJobsQuery = Joi.object({
  status: Joi.string().valid("published", "hidden"),
  reported: Joi.boolean(),
  q: Joi.string().trim().max(150).allow(""),
  page,
  limit,
});

/** JB-04: ẩn / bỏ ẩn tin. Ẩn bắt buộc lý do (≥ 5 ký tự). */
export const jobVisibilityBody = Joi.object({
  hidden: Joi.boolean().required(),
  reason: Joi.when("hidden", { is: true, then: Joi.string().trim().min(5).max(1000).required(), otherwise: Joi.string().trim().max(1000).allow("").default("") }),
});

/** AI-05: danh sách đề xuất cải tiến AI. */
export const listAiImprovementsQuery = Joi.object({
  status: Joi.string().valid(...AI_IMPROVEMENT_STATUSES),
  target: Joi.string().valid(...AI_IMPROVEMENT_TARGETS),
  page,
  limit,
});

/** AI-05: duyệt / từ chối / rollback / dựng lại. Từ chối và rollback bắt buộc lý do. */
export const reviewAiImprovementBody = Joi.object({
  action: Joi.string().valid("approve", "reject", "rollback", "rebase").required(),
  note: Joi.when("action", {
    is: Joi.valid("reject", "rollback"),
    then: Joi.string().trim().min(3).max(1000).required(),
    otherwise: Joi.string().trim().max(1000).allow("").default(""),
  }),
});

// ── IV-04: kịch bản phỏng vấn AI (/api/moderator/interview-scripts) ──
const roleCategoryKey = Joi.string()
  .trim()
  .custom((v, h) => (isValidRoleCategory(v) ? v : h.error("any.invalid")));
const questionCount = Joi.number().integer().min(0).max(MAX_QUESTIONS_PER_STAGE).required();
const difficultySlot = Joi.object({
  difficulty: Joi.string().valid(...QUESTION_DIFFICULTIES).required(),
  questionType: Joi.string().valid(...QUESTION_TYPES).allow(null),
});
const slots = Joi.array().items(difficultySlot).max(MAX_QUESTIONS_PER_STAGE).required();
const scriptStage = Joi.object({
  stage: Joi.string().valid(...QUESTION_STAGES).required(),
  order: Joi.number().integer().min(1).max(QUESTION_STAGES.length).required(),
  questionCount: Joi.object({ free: questionCount, pro: questionCount }).required(),
  scored: Joi.boolean().default(true),
  answerTimeSec: Joi.number().integer().min(30).max(600).required(),
  transitionLineKey: Joi.string().trim().pattern(TRANSITION_LINE_KEY_PATTERN).max(64).allow(""),
  difficultyRule: Joi.object(
    Object.fromEntries(SALARY_BANDS.map((b) => [b, Joi.object({ free: slots, proExtra: slots }).required()])),
  ).allow(null),
});
const scriptStages = Joi.array().items(scriptStage).max(QUESTION_STAGES.length);
const scriptTitle = Joi.string().trim().max(200).allow("");

export const listInterviewScriptsQuery = Joi.object({
  status: Joi.string().valid(...INTERVIEW_SCRIPT_STATUSES),
  roleCategory: roleCategoryKey,
  level: Joi.string().valid(...ROLE_SKILL_LEVELS),
});
export const createInterviewScriptBody = Joi.object({
  roleCategory: roleCategoryKey,
  level: Joi.string().valid(...ROLE_SKILL_LEVELS).default("fresher"),
  title: scriptTitle,
  stages: scriptStages,
  fromScriptId: objectId,
}).or("roleCategory", "fromScriptId");
/** IV-05: gom `plan.questionGaps` theo N ngày gần nhất. */
/** IV-03: sinh câu nháp mở rộng cho ngân hàng fresher theo một kỹ năng (3–8 câu). */
export const generateBankQuestionsBody = Joi.object({
  roleCategory: roleCategoryKey.required(),
  skillKey: skillKey.required(),
  difficulty: Joi.string().valid(...QUESTION_DIFFICULTIES).allow(null).default(null),
  count: Joi.number().integer().min(3).max(8).default(5),
});

export const questionGapsQuery = Joi.object({
  days: Joi.number().integer().min(1).max(365).default(30),
  roleCategory: roleCategoryKey,
});
export const updateInterviewScriptBody = Joi.object({ title: scriptTitle, stages: scriptStages }).or("title", "stages");
export const approveInterviewScriptBody = Joi.object({ note: Joi.string().trim().max(500).allow("").default("") });
export const returnInterviewScriptBody = Joi.object({ note: reason.required() });
export const archiveInterviewScriptBody = Joi.object({ reason: reason.required() });
