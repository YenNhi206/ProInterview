/**
 * IV-02: nhãn và hàm thuần cho field cấu trúc của câu hỏi trên `/moderator/questions`
 * (phần, loại câu, độ khó, kỹ năng, gợi ý chấm). Backend: `QuestionBank`, `utils/structuredQuestion.js`.
 */

export const QUESTION_STAGE = {
  opening: "Mở đầu",
  cv_experience: "Phần CV",
  technical: "Kỹ thuật",
  behavioral: "Hành vi",
  company: "Doanh nghiệp",
  closing: "Kết thúc",
};

export const QUESTION_TYPE = {
  technical_concept: "Khái niệm",
  technical_scenario: "Tình huống kỹ thuật",
  behavioral: "Hành vi (STAR)",
  situational: "Tình huống",
  opening: "Mở đầu",
  cv: "Hỏi theo CV",
  closing: "Kết thúc",
};

export const QUESTION_DIFFICULTY = {
  basic: "Cơ bản",
  standard: "Tiêu chuẩn",
  advanced: "Nâng cao",
};

/** Giống `QUESTION_TYPES_BY_STAGE` ở backend. */
export const QUESTION_TYPES_BY_STAGE = {
  opening: ["opening"],
  cv_experience: ["cv"],
  technical: ["technical_concept", "technical_scenario"],
  behavioral: ["behavioral", "situational"],
  company: Object.keys(QUESTION_TYPE),
  closing: ["closing"],
};

export const STAGES_WITH_DIFFICULTY = ["technical", "behavioral"];

/** Giá trị lọc đặc biệt (khớp DTO backend). */
export const LEGACY_STAGE_FILTER = "legacy";
export const SHARED_ROLE_FILTER = "shared";

export const stageLabel = (stage) => (stage ? QUESTION_STAGE[stage] ?? stage : "Kiểu cũ");
export const difficultyLabel = (d) => (d ? QUESTION_DIFFICULTY[d] ?? d : "");

/** Ô nhập nhiều dòng → danh sách, bỏ dòng trống. */
export function linesToList(text) {
  return String(text ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const listToLines = (list) => (list ?? []).join("\n");

/** Câu hỏi → bản nháp form sửa. */
export function toEditDraft(q) {
  return {
    text: q.text ?? "",
    competencyId: q.competencyId ?? "",
    stage: q.stage ?? "",
    questionType: q.questionType ?? "",
    difficulty: q.difficulty ?? "",
    skillKeys: [...(q.skillKeys ?? [])],
    keyPoints: listToLines(q.answerGuide?.keyPoints),
    redFlags: listToLines(q.answerGuide?.redFlags),
    answerTimeSec: q.answerTimeSec == null ? "" : String(q.answerTimeSec),
    scored: q.scored !== false,
    scoreWeight: q.scoreWeight == null ? "1" : String(q.scoreWeight),
  };
}

/** Đổi phần → bỏ loại câu / độ khó không còn hợp lệ với phần mới. */
export function changeDraftStage(draft, stage) {
  const types = QUESTION_TYPES_BY_STAGE[stage] ?? [];
  return {
    ...draft,
    stage,
    questionType: types.includes(draft.questionType) ? draft.questionType : (types.length === 1 ? types[0] : ""),
    difficulty: STAGES_WITH_DIFFICULTY.includes(stage) ? draft.difficulty : "",
  };
}

const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const orNull = (v) => (v === "" ? null : v);

/**
 * Body PATCH `/api/moderator/questions/:id`: chỉ field đã đổi so với câu gốc, để sửa chữ không ghi đè
 * (hay xóa) field cấu trúc và ngược lại. Không đổi gì → `{}`.
 */
export function buildQuestionEditPatch(original, draft) {
  const base = toEditDraft(original);
  const patch = {};
  const text = draft.text.trim();
  if (text !== base.text) patch.text = text;
  if (draft.competencyId !== base.competencyId) patch.competencyId = draft.competencyId;
  if (draft.stage !== base.stage) patch.stage = orNull(draft.stage);
  if (draft.questionType !== base.questionType) patch.questionType = orNull(draft.questionType);
  if (draft.difficulty !== base.difficulty) patch.difficulty = orNull(draft.difficulty);
  if (!sameList(draft.skillKeys, base.skillKeys)) patch.skillKeys = draft.skillKeys;

  const keyPoints = linesToList(draft.keyPoints);
  const redFlags = linesToList(draft.redFlags);
  const guide = {};
  if (!sameList(keyPoints, linesToList(base.keyPoints))) guide.keyPoints = keyPoints;
  if (!sameList(redFlags, linesToList(base.redFlags))) guide.redFlags = redFlags;
  if (Object.keys(guide).length) patch.answerGuide = guide;

  if (draft.answerTimeSec.trim() !== base.answerTimeSec) {
    patch.answerTimeSec = draft.answerTimeSec.trim() === "" ? null : Number(draft.answerTimeSec);
  }
  if (draft.scored !== base.scored) patch.scored = draft.scored;
  if (Number(draft.scoreWeight) !== Number(base.scoreWeight)) patch.scoreWeight = Number(draft.scoreWeight);
  return patch;
}
