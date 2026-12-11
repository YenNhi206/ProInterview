/**
 * IV-11: kết quả phỏng vấn AI do Platform Moderator chốt (quyết định IV-00, spec mục 7).
 *
 * - Buổi tạo theo kịch bản (IV-08) có `evaluationStatus`:
 *     `awaiting_ai` (chưa chấm) → `pending_review` (AI đã chấm nháp, `aiDraftEvaluation`, chờ duyệt)
 *     → `finalized` (moderator chốt, `finalEvaluation`, IV-12).
 *   Bản nháp không bao giờ ghi vào `feedback`; điểm rubric nháp nằm ở `answers[].rubricScores`.
 * - Buổi cũ (không có `evaluationStatus`) giữ cách cũ: kết quả AI ở `feedback`, ứng viên thấy ngay.
 *
 * Mọi nơi hiện kết quả cho ứng viên, mentor, doanh nghiệp, hoặc gộp hồ sơ năng lực đọc qua `visibleEvaluation`.
 */
export const EVALUATION_STATUSES = ["awaiting_ai", "pending_review", "finalized"];

/** Buổi theo luồng mới (kết quả phải qua moderator chốt). */
export const isReviewedSession = (session) => Boolean(session?.evaluationStatus);

export const isFinalized = (session) => session?.evaluationStatus === "finalized";

/**
 * Kết quả được phép hiện / dùng ngoài khu moderator: buổi cũ → `feedback`; buổi mới → `finalEvaluation` khi đã chốt,
 * chưa chốt → null. Cùng shape `{ overallScore, generalComment, perQuestion[] }`.
 */
export function visibleEvaluation(session) {
  if (!session) return null;
  if (!isReviewedSession(session)) return session.feedback?.perQuestion?.length ? session.feedback : null;
  return isFinalized(session) ? session.finalEvaluation ?? null : null;
}

/** Điều kiện Mongo: buổi có kết quả hiện được (buổi cũ đã chấm hoặc buổi mới đã chốt). */
export const VISIBLE_EVALUATION_FILTER = {
  $or: [
    { evaluationStatus: null, "feedback.perQuestion.0": { $exists: true } },
    { evaluationStatus: "finalized", "finalEvaluation.perQuestion.0": { $exists: true } },
  ],
};

/**
 * Điều kiện Mongo trên điểm tổng hiện được: buổi cũ so `feedback.overallScore`, buổi mới đã chốt so
 * `finalEvaluation.overallScore` (cùng thang 0–100). Ví dụ `visibleOverallScoreFilter({ $gte: 80 })`.
 */
export const visibleOverallScoreFilter = (cond) => ({
  $or: [
    { evaluationStatus: null, "feedback.overallScore": cond },
    { evaluationStatus: "finalized", "finalEvaluation.overallScore": cond },
  ],
});

/** Biểu thức aggregate: điểm tổng hiện được (dùng sau `$match` với `visibleOverallScoreFilter`). */
export const VISIBLE_OVERALL_SCORE_EXPR = {
  $cond: [{ $eq: ["$evaluationStatus", "finalized"] }, "$finalEvaluation.overallScore", "$feedback.overallScore"],
};

/** Field cần select để gọi `visibleEvaluation`. */
export const VISIBLE_EVALUATION_FIELDS = "evaluationStatus feedback finalEvaluation";

/** Field trên `answers[i]` là kết quả chấm (nháp rubric, cờ chấm thiếu, điểm moderator cũ): ẩn khi buổi chưa chốt. */
const ANSWER_EVALUATION_FIELDS = ["rubricScores", "rubricScoring", "evaluationIncomplete", "incompleteFields", "moderatorOverride"];

/**
 * Bản buổi trả cho ứng viên (`GET /sessions/:id`): không bao giờ có `aiDraftEvaluation`; buổi mới bỏ điểm rubric
 * nháp và cờ chấm trên câu trả lời (kết quả đã chốt nằm ở `finalEvaluation`).
 */
export function candidateSessionView(session) {
  const plain = typeof session?.toObject === "function" ? session.toObject() : { ...session };
  delete plain.aiDraftEvaluation;
  if (!isReviewedSession(plain)) return plain;
  plain.answers = (plain.answers ?? []).map((a) => {
    const copy = { ...a };
    for (const f of ANSWER_EVALUATION_FIELDS) delete copy[f];
    return copy;
  });
  if (!isFinalized(plain)) {
    plain.finalEvaluation = null;
    plain.feedbackGeneratedAt = null;
  }
  return plain;
}
