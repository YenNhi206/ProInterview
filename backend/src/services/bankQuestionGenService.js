/**
 * IV-03: Platform Moderator sinh câu nháp mở rộng cho ngân hàng câu fresher theo một kỹ năng, ngoài phiên phỏng vấn.
 *
 * Câu lưu `orgId: null`, `status: pending_review`, `stage: technical`, `seniority: fresher`, đủ `questionType`,
 * `difficulty`, `skillKeys`, `answerGuide` (IV-02) để vào được kế hoạch buổi (`buildInterviewPlan`, IV-07) sau khi
 * moderator duyệt trên `/moderator/questions`. Câu chưa duyệt không bao giờ vào buổi (kế hoạch chỉ chọn `approved`).
 * Mẫu theo CO-04 (`companyQuestionGenService.js`): prompt có phiên bản riêng (`bank_question_gen`, `bankq-vN`),
 * chống trùng theo `textHash` trong pool chung (index unique `{ textHash, orgId }`).
 */
import { QuestionBank, hashQuestionText, QUESTION_DIFFICULTIES } from "../models/QuestionBank.js";
import { Skill } from "../models/Skill.js";
import { RoleSkillProfile } from "../models/RoleSkillProfile.js";
import { getRoleCategory } from "./roleCategories.js";
import { callLLM, extractJson, activeLLMModel, isLLMConfigured } from "./interviewQuestionService.js";
import { getActivePrompt } from "./promptVersionService.js";
import { createTrace, finalizeTrace } from "./langfuseService.js";
import { BANK_QUESTION_GEN_KEY, buildBankQuestionGenPrompt } from "../prompts/bankQuestionGenPrompt.js";
import { logger } from "../config/logger.js";
import { STAGE_DEFAULTS, structuredQuestionErrors } from "../utils/structuredQuestion.js";
import { SEED_LEVEL } from "./interviewQuestionSeedService.js";

export const BANK_QUESTION_COUNT = Object.freeze({ min: 3, max: 8, default: 5 });

const TECHNICAL_TYPES = ["technical_concept", "technical_scenario"];
const MIN_QUESTION_LENGTH = 15;
const MAX_QUESTION_LENGTH = 500;
/** Số câu đã có đưa vào prompt để LLM tránh lặp ý. */
const EXISTING_IN_PROMPT = 30;

const strList = (v, max) =>
  (Array.isArray(v) ? v : [])
    .filter((x) => typeof x === "string" && x.trim())
    .map((x) => x.trim().slice(0, 300))
    .slice(0, max);

/**
 * Output LLM → dữ liệu QuestionBank. Bỏ câu rỗng, quá ngắn/dài, trùng trong lượt, thiếu ý chính.
 * `difficulty` lạ thì lấy mức được yêu cầu (hoặc `standard`); `question_type` lạ thì `technical_concept`.
 */
export function normalizeBankDrafts(rawQuestions, { skillKey, difficulty = null, count }) {
  const out = [];
  const seen = new Set();
  for (const q of Array.isArray(rawQuestions) ? rawQuestions : []) {
    if (out.length >= count) break;
    const text = String(q?.question ?? q?.text ?? "").replace(/\s+/g, " ").trim();
    if (text.length < MIN_QUESTION_LENGTH || text.length > MAX_QUESTION_LENGTH) continue;
    const textHash = hashQuestionText(text);
    if (seen.has(textHash)) continue;
    const keyPoints = strList(q?.key_points ?? q?.keyPoints, 4);
    if (!keyPoints.length) continue;
    seen.add(textHash);
    const raw = q?.difficulty;
    const draft = {
      text,
      textHash,
      stage: "technical",
      questionType: TECHNICAL_TYPES.includes(q?.question_type) ? q.question_type : "technical_concept",
      difficulty: difficulty ?? (QUESTION_DIFFICULTIES.includes(raw) ? raw : "standard"),
      skillKeys: [skillKey],
      answerGuide: { keyPoints, redFlags: strList(q?.red_flags ?? q?.redFlags, 3) },
    };
    if (!structuredQuestionErrors(draft).length) out.push(draft);
  }
  return out;
}

async function callAndParse(built, opts) {
  let raw = await callLLM(built.system, built.user, opts);
  try {
    return JSON.parse(extractJson(raw));
  } catch {
    raw = await callLLM(built.jsonRepair, raw, { ...opts, temp: 0, retries: 1, traceName: "bank_question_json_repair" });
    return JSON.parse(extractJson(raw));
  }
}

/**
 * @param {{ roleCategory: string, skillKey: string, difficulty?: string|null, count?: number, userId: string }} p
 * @returns {Promise<{ ok: boolean, status?: number, error?: string, questions?: object[], requested?: number,
 *   skippedDuplicates?: number, promptVersion?: string }>}
 */
export async function generateBankQuestionDrafts({ roleCategory, skillKey, difficulty = null, count = BANK_QUESTION_COUNT.default, userId }) {
  if (!isLLMConfigured()) return { ok: false, status: 503, error: "Dịch vụ AI chưa được cấu hình, chưa sinh được câu hỏi." };
  const role = getRoleCategory(roleCategory);
  if (!role) return { ok: false, status: 400, error: "Vị trí (roleCategory) không có trong danh sách nhóm vị trí." };
  const [skill, profile] = await Promise.all([
    Skill.findOne({ key: skillKey, type: "technical", status: "active" }).lean(),
    RoleSkillProfile.findOne({ roleCategory, level: "fresher", status: "active" }).select("skills").lean(),
  ]);
  if (!skill) return { ok: false, status: 400, error: "Kỹ năng không có trong danh mục kỹ năng kỹ thuật." };
  if (!profile?.skills?.some((s) => s.skillKey === skillKey)) {
    return { ok: false, status: 400, error: "Kỹ năng này không thuộc hồ sơ kỹ năng của vị trí đã chọn." };
  }

  const existing = await QuestionBank.find({ orgId: null, skillKeys: skillKey, status: { $nin: ["rejected", "deprecated"] } })
    .sort({ createdAt: -1 })
    .limit(EXISTING_IN_PROMPT)
    .select("text")
    .lean();
  const prompt = await getActivePrompt(BANK_QUESTION_GEN_KEY);
  const built = buildBankQuestionGenPrompt(prompt, {
    roleName: role.nameVi,
    skillName: skill.name,
    questionCount: count,
    difficulty,
    existingQuestions: existing.map((q) => q.text),
  });
  const traceId = createTrace({
    name: "bank_question_generation",
    userId,
    metadata: { roleCategory, skillKey, difficulty, count, promptVersion: prompt.version },
    tags: ["bank_question_generation"],
  });

  let parsed;
  try {
    parsed = await callAndParse(built, {
      maxTokens: Math.min(6000, 600 + count * 500),
      temp: 0.7,
      traceId,
      traceName: "bank_question_generation",
    });
  } catch (err) {
    finalizeTrace(traceId, "error", err.message);
    logger.error("bank_question_gen_failed", { roleCategory, skillKey, error: err.message });
    return { ok: false, status: 502, error: "AI chưa sinh được câu hỏi, vui lòng thử lại." };
  }

  const drafts = normalizeBankDrafts(parsed?.questions, { skillKey, difficulty, count });
  if (!drafts.length) {
    finalizeTrace(traceId, "error", "no_valid_questions");
    return { ok: false, status: 502, error: "AI trả về kết quả không hợp lệ, vui lòng thử lại." };
  }

  const now = new Date();
  const model = activeLLMModel("qgen");
  const inserted = [];
  for (const d of drafts) {
    try {
      const doc = await QuestionBank.create({
        ...d,
        originalText: d.text,
        orgId: null,
        source: "moderator",
        roleCategory,
        // Giống câu seed kỹ thuật (IV-02): mặc định theo phần, không gắn năng lực SHRM.
        seniority: SEED_LEVEL,
        layer: STAGE_DEFAULTS.technical.layer,
        answerTimeSec: STAGE_DEFAULTS.technical.answerTimeSec,
        scored: STAGE_DEFAULTS.technical.scored,
        scoreWeight: STAGE_DEFAULTS.technical.scoreWeight,
        status: "pending_review",
        language: "vi",
        provenance: { llmModel: model, promptVersion: prompt.version, generatedAt: now },
        generatedBy: { model, promptVersion: prompt.version },
        history: [{ action: "create", actorId: userId, reason: "AI sinh câu nháp mở rộng theo kỹ năng (IV-03)", at: now }],
        createdBy: userId,
      });
      inserted.push(doc.toObject());
    } catch (err) {
      // Trùng câu đã có trong pool chung (mọi trạng thái) → bỏ qua câu đó.
      if (err?.code !== 11000) throw err;
    }
  }
  finalizeTrace(traceId, "success");
  logger.info("bank_question_drafts_generated", {
    roleCategory, skillKey, difficulty, requested: count, inserted: inserted.length, promptVersion: prompt.version,
  });
  return {
    ok: true,
    questions: inserted,
    requested: count,
    skippedDuplicates: drafts.length - inserted.length,
    promptVersion: prompt.version,
  };
}
