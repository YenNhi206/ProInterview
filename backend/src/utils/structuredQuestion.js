/**
 * IV-02: luật nhất quán cho câu hỏi có cấu trúc (`QuestionBank.stage` khác null).
 * Dùng chung cho đồng bộ seed và cho moderator sửa câu, để hai đường ghi cùng một luật.
 */
import { QUESTION_DIFFICULTIES, QUESTION_STAGES, QUESTION_TYPES } from "../models/QuestionBank.js";

/** Loại câu hợp lệ theo phần. `company` là câu doanh nghiệp (JB-06), chưa giới hạn loại. */
export const QUESTION_TYPES_BY_STAGE = {
  opening: ["opening"],
  cv_experience: ["cv"],
  technical: ["technical_concept", "technical_scenario"],
  behavioral: ["behavioral", "situational"],
  company: QUESTION_TYPES,
  closing: ["closing"],
};

/** Phần có độ khó (plan builder chọn theo khoảng lương, `INTERVIEW_SCRIPTS_FRESHER.md` mục 2.2). */
export const STAGES_WITH_DIFFICULTY = ["technical", "behavioral"];

/** Mặc định theo phần (`INTERVIEW_SCRIPTS_FRESHER.md` mục 2.1). `layer` giữ cho code phỏng vấn cũ. */
export const STAGE_DEFAULTS = {
  opening: { answerTimeSec: 120, scored: true, scoreWeight: 0.5, layer: "behavior" },
  cv_experience: { answerTimeSec: 180, scored: true, scoreWeight: 1, layer: "project" },
  technical: { answerTimeSec: 150, scored: true, scoreWeight: 1, layer: "theory" },
  behavioral: { answerTimeSec: 180, scored: true, scoreWeight: 1, layer: "behavior" },
  company: { answerTimeSec: 180, scored: true, scoreWeight: 1, layer: "behavior" },
  closing: { answerTimeSec: 90, scored: false, scoreWeight: 1, layer: "behavior" },
};

/**
 * Lỗi nhất quán của một câu có cấu trúc (tiếng Việt). Câu cũ (`stage` null) không bị kiểm.
 * @param {{ stage?, questionType?, difficulty?, skillKeys? }} q
 * @returns {string[]}
 */
export function structuredQuestionErrors(q) {
  if (!q?.stage) return [];
  const errors = [];
  if (!QUESTION_STAGES.includes(q.stage)) return [`Phần "${q.stage}" không hợp lệ.`];
  if (!q.questionType) errors.push("Câu có phần phỏng vấn phải có loại câu.");
  else if (!QUESTION_TYPES_BY_STAGE[q.stage].includes(q.questionType)) {
    errors.push(`Loại câu "${q.questionType}" không thuộc phần "${q.stage}".`);
  }
  const needsDifficulty = STAGES_WITH_DIFFICULTY.includes(q.stage);
  if (needsDifficulty && !QUESTION_DIFFICULTIES.includes(q.difficulty)) {
    errors.push(`Câu phần "${q.stage}" phải có độ khó (basic, standard, advanced).`);
  }
  if (!needsDifficulty && q.difficulty) errors.push(`Câu phần "${q.stage}" không dùng độ khó.`);
  if (q.stage === "technical" && !(q.skillKeys?.length > 0)) errors.push("Câu kỹ thuật phải gắn ít nhất một kỹ năng.");
  return errors;
}
