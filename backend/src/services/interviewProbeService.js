/**
 * interviewProbeService.js — IV-15: chọn câu đào sâu đã duyệt cho một câu chính.
 *
 * AI chỉ phân loại câu trả lời để chọn một key trong `PROBE_LINES` (hoặc không hỏi). Câu hỏi đọc cho ứng viên
 * luôn là chữ đã duyệt trong config; key lạ từ LLM bị bỏ. Mỗi lần chọn ghi log `interview_probe_selected`
 * (lý do do LLM nêu) để moderator / Quality Dashboard tra lại.
 */
import { InterviewSession } from "../models/InterviewSession.js";
import { PROBE_LINES, PROBE_STAGES, isProbeKey } from "../config/interviewProbes.js";
import { buildProbeSelectPrompt, PROBE_SELECT_KEY } from "../prompts/probeSelectPrompt.js";
import { getActivePrompt } from "./promptVersionService.js";
import { callLLM, extractJson, isLLMConfigured } from "./interviewQuestionService.js";
import { logger } from "../config/logger.js";

/** Câu trả lời ngắn hơn ngưỡng này thì không đào sâu (không đủ nội dung để phân loại). */
export const PROBE_MIN_ANSWER_WORDS = 8;
const ANSWER_MAX_CHARS = 4000;

const probeOptions = () =>
  Object.entries(PROBE_LINES)
    .map(([key, { useWhen, text }]) => `- ${key}: dùng khi ${useWhen}. Câu: "${text}"`)
    .join("\n") + "\n";

/** Kết quả LLM → `{ key, reason }`; key ngoài bộ đã duyệt → `none`. */
export function parseProbeChoice(parsed) {
  const key = typeof parsed?.key === "string" ? parsed.key.trim() : "";
  const reason = typeof parsed?.reason === "string" ? parsed.reason.trim().slice(0, 300) : "";
  return isProbeKey(key) ? { key, reason } : { key: "none", reason };
}

/** Câu này có được hỏi đào sâu không (chưa gọi LLM). Trả lý do khi không. */
export function probeEligibility(session, questionIndex, transcript) {
  if (!session?.plan?.probesEnabled) return "disabled";
  const q = session.questions?.[questionIndex];
  if (!q) return "no_question";
  if (q.scored === false || !PROBE_STAGES.includes(q.stage)) return "stage";
  const answer = (session.answers ?? []).find((a) => a.questionIndex === questionIndex);
  if (answer?.probe) return "already_probed";
  if (answer?.responseStatus && answer.responseStatus !== "answered") return "not_answered";
  const words = String(transcript ?? "").trim().split(/\s+/).filter(Boolean).length;
  if (words < PROBE_MIN_ANSWER_WORDS) return "too_short";
  return null;
}

async function classify({ question, stage, answer, sessionId }) {
  const prompt = await getActivePrompt(PROBE_SELECT_KEY);
  const built = buildProbeSelectPrompt(prompt, { probeOptions: probeOptions(), question, stage, answer });
  const opts = { maxTokens: 200, temp: 0, retries: 1, traceName: "probe_select", metadata: { sessionId } };
  let raw = await callLLM(built.system, built.user, opts);
  let parsed;
  try {
    parsed = JSON.parse(extractJson(raw));
  } catch {
    raw = await callLLM(built.jsonRepair, raw, { ...opts, retries: 0, traceName: "probe_select_json_repair" });
    parsed = JSON.parse(extractJson(raw));
  }
  return { ...parseProbeChoice(parsed), promptVersion: prompt.version };
}

/**
 * Chọn (và lưu) câu đào sâu cho câu `questionIndex` của buổi đang chạy. Idempotent: câu đã có `probe` thì trả lại.
 * `transcript`: câu trả lời client vừa ghi (PATCH lưu câu trả lời là fire-and-forget nên có thể chưa tới server).
 * @returns {Promise<{ ok: boolean, status?: number, error?: string, probe: { key, text } | null, skipped?: string }>}
 */
export async function selectProbeForAnswer({ sessionId, userId, questionIndex, transcript }) {
  const session = await InterviewSession.findOne({ _id: sessionId, userId }).select("status plan.probesEnabled questions answers").lean();
  if (!session) return { ok: false, status: 404, error: "Không tìm thấy phiên." };
  if (session.status !== "in_progress") return { ok: false, status: 409, error: "Phiên đã kết thúc." };
  const existing = (session.answers ?? []).find((a) => a.questionIndex === questionIndex)?.probe;
  if (existing) return { ok: true, probe: { key: existing.key, text: existing.text } };

  const saved = (session.answers ?? []).find((a) => a.questionIndex === questionIndex)?.transcript ?? "";
  const answerText = String(transcript || saved || "").trim().slice(0, ANSWER_MAX_CHARS);
  const notEligible = probeEligibility(session, questionIndex, answerText);
  if (notEligible) return { ok: true, probe: null, skipped: notEligible };
  if (!isLLMConfigured()) return { ok: true, probe: null, skipped: "no_llm" };

  const q = session.questions[questionIndex];
  let choice;
  try {
    choice = await classify({ question: q.question, stage: q.stage, answer: answerText, sessionId: String(sessionId) });
  } catch (err) {
    // Lỗi LLM không chặn buổi phỏng vấn: bỏ câu đào sâu, đi tiếp kế hoạch gốc.
    logger.warn("interview_probe_select_failed", { sessionId: String(sessionId), questionIndex, error: err?.message });
    return { ok: true, probe: null, skipped: "llm_error" };
  }
  logger.info("interview_probe_selected", {
    sessionId: String(sessionId),
    questionIndex,
    stage: q.stage,
    key: choice.key,
    reason: choice.reason,
    promptVersion: choice.promptVersion,
  });
  if (choice.key === "none") return { ok: true, probe: null, skipped: "none" };

  const probe = {
    key: choice.key,
    text: PROBE_LINES[choice.key].text,
    reason: choice.reason,
    promptVersion: choice.promptVersion,
    selectedAt: new Date(),
  };
  // Có câu trả lời rồi thì gắn vào; chưa có (PATCH chưa tới) thì thêm entry. Điều kiện `probe` chưa có để 2 lần
  // gọi song song không ghi đè nhau.
  const set = await InterviewSession.updateOne(
    { _id: sessionId, status: "in_progress", answers: { $elemMatch: { questionIndex, probe: { $exists: false } } } },
    { $set: { "answers.$.probe": probe } },
  );
  if (set.matchedCount === 0) {
    await InterviewSession.updateOne(
      { _id: sessionId, status: "in_progress", "answers.questionIndex": { $ne: questionIndex } },
      { $push: { answers: { questionIndex, questionText: q.question, transcript: answerText, probe } } },
    );
  }
  const after = await InterviewSession.findById(sessionId).select("answers").lean();
  const stored = (after?.answers ?? []).find((a) => a.questionIndex === questionIndex)?.probe ?? probe;
  return { ok: true, probe: { key: stored.key, text: stored.text } };
}

/** Lưu câu trả lời cho câu đào sâu đã chọn. */
export async function saveProbeAnswer({ sessionId, userId, questionIndex, transcript, durationSeconds }) {
  const res = await InterviewSession.updateOne(
    { _id: sessionId, userId, status: "in_progress", answers: { $elemMatch: { questionIndex, probe: { $exists: true } } } },
    {
      $set: {
        "answers.$.probe.transcript": String(transcript ?? "").slice(0, 20_000),
        "answers.$.probe.durationSeconds": Math.max(0, Math.round(Number(durationSeconds) || 0)),
      },
    },
  );
  if (res.matchedCount === 0) return { ok: false, status: 404, error: "Câu này không có câu đào sâu." };
  return { ok: true };
}

/**
 * Gộp câu trả lời đào sâu vào câu chính trước khi chấm (câu đào sâu không có điểm riêng).
 * Không sửa `session.answers`; trả mảng mới cho `evaluateTranscripts`.
 */
export function withProbeAnswers(session, answers) {
  const probeByIndex = new Map(
    (session.answers ?? []).filter((a) => a.probe?.transcript?.trim()).map((a) => [a.questionIndex, a.probe]),
  );
  if (!probeByIndex.size) return answers;
  return answers.map((a) => {
    const probe = probeByIndex.get(a.questionIndex);
    if (!probe) return a;
    return { ...a, transcript: `${a.transcript ?? ""}\n[Câu hỏi đào sâu: ${probe.text}]\n${probe.transcript.trim()}`.trim() };
  });
}
