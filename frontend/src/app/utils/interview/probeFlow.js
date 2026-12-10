/**
 * IV-15: phòng phỏng vấn hỏi xin câu đào sâu đã duyệt sau một câu chính khi nào.
 * Server kiểm lại mọi điều kiện; hàm này chỉ để phòng không gọi API thừa.
 */

/** Ngưỡng số từ giống server (`PROBE_MIN_ANSWER_WORDS`). */
export const PROBE_MIN_ANSWER_WORDS = 8;
/** Thời gian tối đa cho câu trả lời đào sâu, hết giờ thì tự sang câu sau. */
export const PROBE_ANSWER_LIMIT_SEC = 120;

const wordCount = (text) => String(text ?? "").trim().split(/\s+/).filter(Boolean).length;

/**
 * @param {{ probes?: { enabled?: boolean, stages?: string[] }, question?: object|string, responseStatus?: string,
 *   transcript?: string, alreadyProbed?: boolean, trialMode?: boolean }} input
 */
export function shouldRequestProbe({ probes, question, responseStatus, transcript, alreadyProbed, trialMode } = {}) {
  if (trialMode || alreadyProbed || !probes?.enabled) return false;
  if (!question || typeof question !== "object") return false;
  if (question.scored === false || !(probes.stages ?? []).includes(question.stage)) return false;
  if (responseStatus !== "answered") return false;
  return wordCount(transcript) >= PROBE_MIN_ANSWER_WORDS;
}
