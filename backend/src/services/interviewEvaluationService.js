/**
 * interviewEvaluationService.js — AI chấm buổi phỏng vấn (SHRM/DDI + rubric doanh nghiệp JB-07).
 *
 * IV-11: buổi tạo theo kịch bản (`evaluationStatus` khác null) được AI chấm NHÁP ngay khi hoàn thành:
 *   - kết quả ghi vào `aiDraftEvaluation`, không ghi `feedback` → ứng viên, mentor, doanh nghiệp không thấy;
 *   - `evaluationStatus` `awaiting_ai` → `pending_review`, sinh 1 ModerationItem `session_review` cho buổi;
 *   - không sinh item `evaluation_incomplete` (moderator duyệt cả buổi), không gộp hồ sơ năng lực (PR-06 chỉ đọc
 *     kết quả đã chốt, IV-12).
 * Buổi cũ (không có `evaluationStatus`) vẫn chấm và hiện ngay như trước, xem `evaluateSession` trong controller.
 */
import { InterviewSession } from "../models/InterviewSession.js";
import { ModerationItem, PRIORITY_RANK, SESSION_REVIEW_ITEM_TYPE } from "../models/ModerationItem.js";
import { evaluateTranscripts } from "./interviewQuestionService.js";
import { scoreCompanyRubrics } from "./rubricScoringService.js";
import { mergeInterviewAnswersForEval } from "../utils/mergeInterviewAnswers.js";
import { withProbeAnswers } from "./interviewProbeService.js";
import { isReviewedSession } from "../utils/sessionEvaluation.js";
import { logger } from "../config/logger.js";
import { notifyPlatformModerators } from "./moderatorNotifyService.js";
import { Sentry, isSentryEnabled } from "../config/sentry.js";

const BADGE_MAP = { excellent: "Xuất sắc", proficient: "Tốt", developing: "Cần cải thiện" };
/** Lần chấm nháp bị gián đoạn (server khởi động lại) giữ khóa quá lâu thì lần sau được chấm lại. */
const DRAFT_CLAIM_STALE_MS = 10 * 60 * 1000;

/** Kết quả `evaluateTranscripts` → shape `feedback` (dùng cho cả `feedback` buổi cũ và bản nháp IV-11). */
export function feedbackFromEvalResult(evalResult) {
  const perQuestion = evalResult.perQuestion ?? [];
  return {
    overallScore: Math.round((perQuestion.reduce((s, q) => s + q.overall, 0) / (perQuestion.length || 1)) * 20),
    generalComment: evalResult.overallComment,
    perQuestion: perQuestion.map((q) => ({
      questionIndex: q.questionIndex,
      score: Math.round(q.overall * 20),
      badge: BADGE_MAP[q.shrmLevel], // AI-13: thiếu mức SHRM thì không gắn nhãn "Tốt"
      strengths: q.strengths,
      improvements: q.improvements,
      scores: q.scores,
      shrmLevel: q.shrmLevel,
      suggestion: q.suggestion,
      overall5: q.overall,
    })),
    isLockedForFree: false,
    promptVersion: evalResult.promptVersion ?? "",
  };
}

/** Câu dùng để chấm: câu của phiên; phiên cũ thiếu câu thì dựng từ `answers[].questionText`. null = không chấm được. */
export function questionsForEvaluation(session, answersToEval) {
  if (session.questions?.length) return session.questions;
  if (!answersToEval.some((a) => a.questionText)) return null;
  return answersToEval.map((a, i) => ({
    question: a.questionText || `Câu hỏi ${i + 1}`,
    layer: "behavior",
    competencyName: "Năng lực tổng quát",
  }));
}

/** Cờ "chấm thiếu tiêu chí" lưu trên answers[i] (spec S1 §1.4); câu không có answer thì thêm entry. */
export function applyIncompleteFlags(session, evalResult) {
  for (const q of evalResult.perQuestion ?? []) {
    let answer = session.answers.find((a) => a.questionIndex === q.questionIndex);
    if (!answer && q.evaluationIncomplete) {
      session.answers.push({ questionIndex: q.questionIndex, transcript: "" });
      answer = session.answers[session.answers.length - 1];
    }
    if (!answer) continue;
    answer.evaluationIncomplete = Boolean(q.evaluationIncomplete);
    answer.incompleteFields = q.incompleteFields ?? [];
  }
}

/**
 * Bản nháp lưu ở `aiDraftEvaluation`: shape `feedback` + thông tin moderator cần khi duyệt từng câu
 * (cờ chấm thiếu, trạng thái trả lời IV-10, điểm rubric doanh nghiệp tại lúc chấm).
 */
export function buildDraftEvaluation(session, evalResult) {
  const feedback = feedbackFromEvalResult(evalResult);
  const byIndex = new Map((evalResult.perQuestion ?? []).map((q) => [q.questionIndex, q]));
  return {
    ...feedback,
    perQuestion: feedback.perQuestion.map((pq) => {
      const answer = (session.answers ?? []).find((a) => a.questionIndex === pq.questionIndex);
      const raw = byIndex.get(pq.questionIndex) ?? {};
      return {
        ...pq,
        evaluationIncomplete: Boolean(raw.evaluationIncomplete),
        incompleteFields: raw.incompleteFields ?? [],
        responseStatus: answer?.responseStatus ?? null,
        rubricStatus: answer?.rubricScoring?.status ?? null,
        rubricScores: (answer?.rubricScores ?? []).map((r) => ({
          criterionKey: r.criterionKey,
          criterionName: r.criterionName,
          shrmKey: r.shrmKey,
          weight: r.weight,
          score: r.score,
          evidenceQuote: r.evidenceQuote,
        })),
      };
    }),
    evaluatedAt: new Date(),
  };
}

/** Item `session_review` — đúng 1 item mỗi buổi (unique partial index), gọi lại nhiều lần vẫn 1 item. */
export async function upsertSessionReviewItem(session) {
  const filter = { type: SESSION_REVIEW_ITEM_TYPE, "refs.sessionId": session._id };
  const update = {
    $setOnInsert: {
      status: "open",
      priority: "normal",
      priorityRank: PRIORITY_RANK.normal,
      "refs.questionIndex": null,
      "refs.reportId": null,
      "refs.userId": session.userId,
      snapshot: {
        questionText: "",
        transcript: "",
        aiEvaluation: {
          overallScore: session.aiDraftEvaluation?.overallScore ?? null,
          questionCount: session.aiDraftEvaluation?.perQuestion?.length ?? 0,
          promptVersion: session.aiDraftEvaluation?.promptVersion ?? "",
        },
      },
    },
  };
  try {
    return await ModerationItem.findOneAndUpdate(filter, update, { upsert: true, returnDocument: "after" });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    return ModerationItem.findOne(filter);
  }
}

/**
 * Chấm nháp 1 buổi theo luồng IV-11. Idempotent: chỉ chạy khi buổi `completed` + `awaiting_ai`, giữ khóa
 * `feedbackGeneratedAt` để 2 lần gọi cùng lúc không gọi LLM 2 lần. Lỗi LLM → nhả khóa, buổi vẫn `awaiting_ai`
 * (gọi `/evaluate` lần sau sẽ thử lại).
 * @returns {Promise<{ ok: boolean, skipped?: string }>}
 */
export async function runDraftEvaluation(sessionId, { answers = [] } = {}) {
  const now = new Date();
  const claim = await InterviewSession.updateOne(
    {
      _id: sessionId,
      status: "completed",
      evaluationStatus: "awaiting_ai",
      $or: [{ feedbackGeneratedAt: null }, { feedbackGeneratedAt: { $lt: new Date(now.getTime() - DRAFT_CLAIM_STALE_MS) } }],
    },
    { $set: { feedbackGeneratedAt: now } },
  );
  if (claim.modifiedCount === 0) return { ok: false, skipped: "not_claimable" };

  try {
    const session = await InterviewSession.findById(sessionId);
    if (!session || !isReviewedSession(session)) return { ok: false, skipped: "not_reviewed" };
    // IV-15: câu trả lời cho câu đào sâu gộp vào câu chính (câu đào sâu không có điểm riêng).
    const answersToEval = withProbeAnswers(session, mergeInterviewAnswersForEval(session.answers, answers));
    const questions = questionsForEvaluation(session, answersToEval);
    if (!questions) throw new Error("Phiên không có câu hỏi");

    logger.info("draft_evaluation_start", { sessionId: String(sessionId), questionCount: questions.length });
    const [evalResult] = await Promise.all([
      evaluateTranscripts({ questions, answers: answersToEval, userId: session.userId, sessionId: String(sessionId) }),
      scoreCompanyRubrics(session, { userId: session.userId }).catch((err) =>
        logger.error("rubric_scoring_failed_unexpected", { sessionId: String(sessionId), error: err?.message }),
      ),
    ]);

    applyIncompleteFlags(session, evalResult);
    session.aiDraftEvaluation = buildDraftEvaluation(session, evalResult);
    session.markModified("aiDraftEvaluation");
    session.evaluationStatus = "pending_review";
    session.feedbackGeneratedAt = now;
    await session.save();
    await upsertSessionReviewItem(session);
    notifyPlatformModerators({
      type: "moderation_session_review",
      title: "Buổi phỏng vấn AI chờ chốt kết quả",
      body: "Có buổi phỏng vấn AI mới đã chấm nháp, cần bạn xem và chốt kết quả cho ứng viên.",
      actionUrl: "/moderator/session-reviews",
    });
    logger.info("draft_evaluation_ok", {
      sessionId: String(sessionId),
      overallScore: session.aiDraftEvaluation.overallScore,
    });
    return { ok: true };
  } catch (err) {
    await InterviewSession.updateOne(
      { _id: sessionId, evaluationStatus: "awaiting_ai", feedbackGeneratedAt: now },
      { $set: { feedbackGeneratedAt: null } },
    ).catch(() => {});
    logger.error("draft_evaluation_failed", { sessionId: String(sessionId), error: err?.message });
    if (isSentryEnabled()) Sentry.captureException(err);
    return { ok: false, skipped: "failed" };
  }
}

/** Lần chấm nháp đang chạy nền (từ `/complete`, `/evaluate`). */
const pendingDraftRuns = new Set();

/** Chạy `runDraftEvaluation` nền, không chặn response; lỗi đã được log trong hàm. */
export function startDraftEvaluation(sessionId, options) {
  const run = runDraftEvaluation(sessionId, options).finally(() => pendingDraftRuns.delete(run));
  pendingDraftRuns.add(run);
  return run;
}

/** Test: đợi mọi lần chấm nháp nền xong. */
export async function settleDraftEvaluations() {
  while (pendingDraftRuns.size) await Promise.allSettled([...pendingDraftRuns]);
}
