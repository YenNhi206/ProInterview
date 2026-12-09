/**
 * IV-02: 78 câu nền cho phỏng vấn AI fresher (`data/interview/fresher/questions.json`, chép nguyên văn
 * `docs/plan/INTERVIEW_SCRIPTS_FRESHER.md` mục 6 đến 9).
 *
 * Đồng bộ vào `QuestionBank` (`orgId: null`, `source: platform_seed`, `status: approved`) qua
 * `npm run db:sync-interview-skills`. Khác Skill/RoleSkillProfile: câu đã có trong DB **không bị ghi đè**,
 * vì sau khi seed Platform Moderator là người sửa câu (`/moderator/questions`). Câu trong DB khác file chỉ
 * được báo trong `diverged`.
 */
import { readFileSync } from "node:fs";
import { QuestionBank, hashQuestionText, SEED_ID_PATTERN } from "../models/QuestionBank.js";
import { COMPETENCY_LIBRARY, isValidCompetencyKey } from "./competencyFramework.js";
import { isValidRoleCategory } from "./roleCategories.js";
import { loadFresherSkillData, toLp01CompetencyKey } from "./interviewSkillCatalogService.js";
import { STAGE_DEFAULTS, structuredQuestionErrors } from "../utils/structuredQuestion.js";

const DATA_DIR = new URL("../data/interview/fresher/", import.meta.url);

export const SEED_LEVEL = "fresher";
export const SEED_REVIEW_NOTE = "Seed IV-02 (INTERVIEW_SCRIPTS_FRESHER.md, Janet duyệt khi duyệt file)";

/** Field cấu trúc mà một câu cũ trùng chữ được gắn thêm khi nhận làm câu seed. */
const STRUCTURED_FIELDS = [
  "seedId",
  "stage",
  "questionType",
  "difficulty",
  "skillKeys",
  "answerGuide",
  "answerTimeSec",
  "scored",
  "scoreWeight",
  "roleCategory",
  "seniority",
];

export function loadFresherQuestions(dir = DATA_DIR) {
  return JSON.parse(readFileSync(new URL("questions.json", dir), "utf8")).questions;
}

/** Câu trong file → document `QuestionBank` (chưa ghi). */
export function toQuestionDocs(questions, competencyMap) {
  return questions.map((q) => {
    const competencyId = q.competencyKey ? toLp01CompetencyKey(q.competencyKey, competencyMap) : "";
    const defaults = STAGE_DEFAULTS[q.stage];
    return {
      seedId: q.seedId,
      text: q.text,
      originalText: q.text,
      textHash: hashQuestionText(q.text),
      language: "vi",
      layer: defaults.layer,
      seniority: SEED_LEVEL,
      stage: q.stage,
      questionType: q.questionType,
      difficulty: q.difficulty ?? null,
      roleCategory: q.roleCategory ?? "",
      skillKeys: q.skillKeys ?? [],
      competencyId,
      competencyName: competencyId ? (COMPETENCY_LIBRARY[competencyId]?.nameVi ?? "") : "",
      answerGuide: { keyPoints: q.answerGuide?.keyPoints ?? [], redFlags: q.answerGuide?.redFlags ?? [] },
      answerTimeSec: defaults.answerTimeSec,
      scored: defaults.scored,
      scoreWeight: defaults.scoreWeight,
      source: "platform_seed",
      status: "approved",
      orgId: null,
    };
  });
}

/**
 * Kiểm file câu seed với dữ liệu kỹ năng (IV-01). Trả danh sách lỗi tiếng Việt, rỗng là hợp lệ.
 * @param {{ questions: object[], skills: object[], roles: object[], competencyMap: object }} data
 */
export function validateFresherQuestions({ questions, skills, roles, competencyMap }) {
  const errors = [];
  const technicalSkills = new Map(skills.filter((s) => s.type === "technical").map((s) => [s.key, s]));
  const roleSkills = new Map(roles.map((r) => [r.roleCategory, new Set(r.skills.map((s) => s.skillKey))]));
  const seenIds = new Set();
  const seenHashes = new Map();

  for (const q of questions) {
    const id = q.seedId || "(thiếu seedId)";
    if (!SEED_ID_PATTERN.test(q.seedId ?? "")) errors.push(`${id}: seedId không đúng dạng (ví dụ FE-JS-02).`);
    if (seenIds.has(q.seedId)) errors.push(`${id}: seedId bị trùng.`);
    seenIds.add(q.seedId);

    const text = String(q.text ?? "").trim();
    if (text.length < 10) errors.push(`${id}: thiếu nội dung câu hỏi.`);
    const hash = hashQuestionText(text);
    if (seenHashes.has(hash)) errors.push(`${id}: trùng nội dung với ${seenHashes.get(hash)}.`);
    seenHashes.set(hash, id);

    if (!STAGE_DEFAULTS[q.stage]) {
      errors.push(`${id}: phần "${q.stage}" không hợp lệ.`);
      continue;
    }
    for (const e of structuredQuestionErrors(q)) errors.push(`${id}: ${e}`);

    const role = q.roleCategory ?? "";
    if (role && (!isValidRoleCategory(role) || !roleSkills.has(role))) {
      errors.push(`${id}: vai trò "${role}" không có trong roles.json.`);
    }
    for (const key of q.skillKeys ?? []) {
      const skill = technicalSkills.get(key);
      if (!skill) {
        errors.push(`${id}: kỹ năng "${key}" không có trong skills.json (loại technical).`);
      } else if (role && !roleSkills.get(role)?.has(key)) {
        errors.push(`${id}: kỹ năng "${key}" không thuộc hồ sơ vai trò ${role}.`);
      } else if (!role && !(skill.roleCategories ?? []).some((r) => roleSkills.get(r)?.has(key))) {
        errors.push(`${id}: câu dùng chung gắn kỹ năng "${key}" mà không vai trò nào có.`);
      }
    }

    if (q.competencyKey) {
      const lp01 = toLp01CompetencyKey(q.competencyKey, competencyMap);
      if (!isValidCompetencyKey(lp01)) errors.push(`${id}: năng lực "${q.competencyKey}" không ánh xạ được sang LP-01.`);
    } else if (q.stage === "behavioral") {
      errors.push(`${id}: câu hành vi phải có năng lực.`);
    }
  }
  return errors;
}

export function loadFresherQuestionData(dir = DATA_DIR) {
  return { ...loadFresherSkillData(dir), questions: loadFresherQuestions(dir) };
}

/**
 * Thêm câu seed chưa có vào `QuestionBank`. Chạy lại không tạo bản trùng (khóa `seedId`).
 *
 * - Có `seedId` trong DB: giữ nguyên (moderator có thể đã sửa); chữ khác file thì báo `diverged`.
 * - Chưa có `seedId` nhưng trùng chữ một câu chung cũ: gắn `seedId` và field cấu trúc vào câu đó, giữ
 *   chữ và trạng thái (`adopted`), vì unique `{textHash, orgId}` không cho tạo bản thứ hai.
 * - Còn lại: tạo mới, `approved` (`created`).
 */
export async function syncFresherQuestions({ dryRun = false, log = console.log, data = loadFresherQuestionData() } = {}) {
  const errors = validateFresherQuestions(data);
  if (errors.length) {
    const err = new Error(`Dữ liệu câu hỏi fresher không hợp lệ:\n- ${errors.join("\n- ")}`);
    err.validationErrors = errors;
    throw err;
  }
  if (!dryRun) await QuestionBank.init();

  const summary = { created: [], kept: [], diverged: [], adopted: [], conflicts: [] };
  const now = new Date();
  for (const doc of toQuestionDocs(data.questions, data.competencyMap)) {
    const existing = await QuestionBank.findOne({ seedId: doc.seedId }, { textHash: 1 }).lean();
    if (existing) {
      summary.kept.push(doc.seedId);
      if (existing.textHash !== doc.textHash) summary.diverged.push(doc.seedId);
      continue;
    }

    const sameText = await QuestionBank.findOne({ textHash: doc.textHash, orgId: null }, { _id: 1, seedId: 1 }).lean();
    if (sameText?.seedId) {
      // Moderator đã sửa một câu seed khác thành đúng chữ câu này: không đổi seedId của câu đó.
      summary.conflicts.push(`${doc.seedId} (trùng chữ ${sameText.seedId})`);
      continue;
    }
    if (sameText) {
      summary.adopted.push(doc.seedId);
      if (!dryRun) {
        const patch = Object.fromEntries(STRUCTURED_FIELDS.map((f) => [f, doc[f]]));
        await QuestionBank.updateOne(
          { _id: sameText._id },
          { $set: patch, $push: { history: { action: "edit", reason: `IV-02: gắn câu seed ${doc.seedId}`, at: now } } },
          { runValidators: true },
        );
      }
      continue;
    }

    summary.created.push(doc.seedId);
    if (!dryRun) {
      await QuestionBank.create({
        ...doc,
        review: { by: null, at: now, note: SEED_REVIEW_NOTE },
        history: [{ action: "create", reason: `seed:${doc.seedId}`, at: now }],
      });
    }
  }

  log(
    `[InterviewQuestions] câu seed: tạo ${summary.created.length}, đã có ${summary.kept.length}` +
      (summary.adopted.length ? `, gắn vào câu cũ trùng chữ ${summary.adopted.length} (${summary.adopted.join(", ")})` : "") +
      (summary.diverged.length ? `; đã sửa trong DB, khác file (giữ bản DB): ${summary.diverged.join(", ")}` : "") +
      (summary.conflicts.length ? `; bỏ qua vì trùng chữ câu seed khác: ${summary.conflicts.join(", ")}` : ""),
  );
  return summary;
}
