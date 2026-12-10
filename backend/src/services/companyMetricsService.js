/**
 * JB-19 (REQ CM-04, C-02, AIS-07): chỉ số theo cặp ứng viên và doanh nghiệp.
 *
 * Quyết định JB-19 (23/11/2026): hệ thống có chỉ số của từng ứng viên với từng doanh nghiệp từ các câu
 * doanh nghiệp ứng viên đã trả lời trong phỏng vấn AI (JB-06) và điểm rubric (JB-07):
 *   - số câu đã trả lời, số câu đã có điểm rubric;
 *   - điểm trung bình từng tiêu chí rubric (theo `criterionKey`) và điểm rubric trung bình;
 *   - ngày gần nhất; danh sách buổi.
 * Ứng viên xem chỉ số của mình (`GET /api/profile/me/company-metrics[/:companyId]`).
 * Doanh nghiệp KHÔNG có API đọc trực tiếp: chỉ xem bản chụp trong đơn ứng tuyển có đồng ý (JB-08, NFR-06,
 * quyết định 14) qua `companyMetricsSnapshot`.
 *
 * Tính từ InterviewSession `completed` mỗi lần gọi (không lưu collection riêng) nên luôn khớp dữ liệu gốc;
 * bản lưu lại là snapshot trong Application. Buổi `in_progress` / `abandoned` không tính.
 * Đọc dữ liệu JB-07 (`rubricScoringService.js`): câu doanh nghiệp = `companyQuestions[].questionId` khớp
 * `questions[i].questionBankId`; "đã trả lời" = transcript không rỗng (JB-07 ghi `rubricScoring.status`
 * `no_answer` khi rỗng); "đã chấm" = `rubricScoring.status === "scored"` và có `rubricScores`.
 */
import mongoose from "mongoose";
import { InterviewSession } from "../models/InterviewSession.js";
import { Company } from "../models/Company.js";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { httpError } from "../utils/apiErrors.js";

/** Số buổi tối đa đưa vào danh sách buổi của DTO / snapshot. */
export const COMPANY_METRICS_MAX_SESSIONS = 20;
/** JB-16: số câu trả lời tối đa (mới nhất trước) và độ dài transcript giữ trong DTO / snapshot. */
export const COMPANY_METRICS_MAX_ANSWERS = 20;
export const COMPANY_METRICS_TRANSCRIPT_MAX = 2000;

const round1 = (n) => Math.round(n * 10) / 10;
const avg = (xs) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/** Trung bình có trọng số các tiêu chí của một câu (0–5, 1 chữ số thập phân); không có thì null. */
export function weightedRubricScore(scores) {
  const rows = (scores ?? []).filter((s) => Number.isFinite(s?.score));
  if (!rows.length) return null;
  const w = (s) => (Number(s.weight) > 0 ? Number(s.weight) : 1);
  const total = rows.reduce((sum, s) => sum + w(s), 0);
  return round1(rows.reduce((sum, s) => sum + s.score * w(s), 0) / total);
}

/**
 * Câu của doanh nghiệp `companyId` trong một buổi: [{ questionIndex, answer }].
 * Ghép `companyQuestions[]` cùng công ty với `questions[i].questionBankId` (cùng cách JB-07 tìm câu).
 */
export function companyQuestionsOfSession(session, companyId) {
  const out = [];
  for (const cq of session.companyQuestions ?? []) {
    if (!sameId(cq.companyId, companyId)) continue;
    const index = (session.questions ?? []).findIndex((q) => sameId(q?.questionBankId, cq.questionId));
    if (index < 0) continue;
    out.push({
      questionIndex: index,
      question: session.questions[index]?.question || "",
      answer: (session.answers ?? []).find((a) => a.questionIndex === index) ?? null,
    });
  }
  return out;
}

/**
 * Gộp chỉ số từ các buổi (lean) của một ứng viên với một doanh nghiệp. Hàm thuần.
 * @returns {{ questionCount, answeredCount, scoredCount, pendingScoringCount, rubricScoreAvg, lastAnsweredAt,
 *   criteria: object[], sessions: object[], sessionCount, answers: object[] }}
 * `answers` (JB-16, CM-04): câu đã trả lời kèm điểm từng tiêu chí rubric, mới nhất trước.
 */
export function buildCompanyMetrics(sessions, companyId) {
  const byCriterion = new Map();
  const answerScores = [];
  const sessionRows = [];
  const answerRows = [];
  let questionCount = 0;
  let answeredCount = 0;
  let scoredCount = 0;
  let lastAnsweredAt = null;

  for (const s of sessions ?? []) {
    const items = companyQuestionsOfSession(s, companyId);
    if (!items.length) continue;
    const date = s.completedAt ?? s.createdAt ?? null;
    let sAnswered = 0;
    const sScores = [];
    for (const { questionIndex, question, answer } of items) {
      questionCount += 1;
      const transcript = String(answer?.transcript ?? "").trim();
      if (!transcript) continue;
      answeredCount += 1;
      sAnswered += 1;
      const scores = Array.isArray(answer?.rubricScores) ? answer.rubricScores : [];
      const scored = answer?.rubricScoring?.status === "scored" && scores.length > 0;
      answerRows.push({
        sessionId: String(s._id),
        date,
        questionIndex,
        question,
        transcript: transcript.slice(0, COMPANY_METRICS_TRANSCRIPT_MAX),
        scoringStatus: scored ? "scored" : "pending",
        rubricScore: scored ? weightedRubricScore(scores) : null,
        scores: scored
          ? scores
            .filter((r) => Number.isFinite(r?.score))
            .map((r) => ({
              criterionKey: String(r.criterionKey),
              criterionName: r.criterionName || "",
              score: r.score,
              evidenceQuote: r.evidenceQuote || "",
            }))
          : [],
      });
      if (!scored) continue;
      scoredCount += 1;
      const score = weightedRubricScore(scores);
      if (Number.isFinite(score)) {
        answerScores.push(score);
        sScores.push(score);
      }
      for (const r of scores) {
        if (!Number.isFinite(r?.score)) continue;
        const key = String(r.criterionKey);
        const row = byCriterion.get(key) ?? {
          criterionKey: key,
          criterionName: r.criterionName || "",
          shrmKey: r.shrmKey || "",
          rubricId: answer.rubricScoring?.rubricId ? String(answer.rubricScoring.rubricId) : "",
          scores: [],
          lastAt: null,
        };
        row.scores.push(r.score);
        if (date && (!row.lastAt || new Date(date) > new Date(row.lastAt))) {
          row.lastAt = date;
          // Tên / năng lực lấy theo lần chấm gần nhất.
          row.criterionName = r.criterionName || row.criterionName;
          row.shrmKey = r.shrmKey || row.shrmKey;
        }
        byCriterion.set(key, row);
      }
    }
    if (sAnswered && date && (!lastAnsweredAt || new Date(date) > new Date(lastAnsweredAt))) lastAnsweredAt = date;
    sessionRows.push({
      sessionId: String(s._id),
      date,
      questionCount: items.length,
      answeredCount: sAnswered,
      rubricScore: avg(sScores),
    });
  }

  sessionRows.sort((a, b) => new Date(b.date ?? 0) - new Date(a.date ?? 0));
  answerRows.sort((a, b) => new Date(b.date ?? 0) - new Date(a.date ?? 0) || a.questionIndex - b.questionIndex);
  const criteria = [...byCriterion.values()]
    .map((r) => ({
      criterionKey: r.criterionKey,
      criterionName: r.criterionName,
      shrmKey: r.shrmKey,
      rubricId: r.rubricId,
      avgScore: avg(r.scores),
      count: r.scores.length,
    }))
    .sort((a, b) => b.count - a.count || a.criterionName.localeCompare(b.criterionName, "vi"));

  return {
    questionCount,
    answeredCount,
    scoredCount,
    pendingScoringCount: answeredCount - scoredCount,
    rubricScoreAvg: avg(answerScores),
    lastAnsweredAt,
    criteria,
    sessionCount: sessionRows.length,
    sessions: sessionRows.slice(0, COMPANY_METRICS_MAX_SESSIONS),
    answers: answerRows.slice(0, COMPANY_METRICS_MAX_ANSWERS),
  };
}

function assertCompanyId(companyId) {
  if (!mongoose.isValidObjectId(companyId)) throw httpError(400, "Mã doanh nghiệp không hợp lệ.");
}

/**
 * IV-11: buổi mới (có `evaluationStatus`) chỉ tính khi moderator đã chốt, điểm rubric lấy từ
 * `finalEvaluation.perQuestion[].rubricScores` (bản chốt), không lấy bản nháp AI trên `answers`.
 */
function withFinalRubricScores(session) {
  if (!session.evaluationStatus) return session;
  const finalByIndex = new Map((session.finalEvaluation?.perQuestion ?? []).map((q) => [q.questionIndex, q]));
  const answers = (session.answers ?? []).map((a) => {
    const scores = finalByIndex.get(a.questionIndex)?.rubricScores ?? [];
    return { ...a, rubricScores: scores, rubricScoring: { status: scores.length ? "scored" : "pending" } };
  });
  const { finalEvaluation, ...rest } = session;
  return { ...rest, answers };
}

async function completedSessionsWithCompany(userId, companyIds) {
  const sessions = await InterviewSession.find({
    userId,
    status: "completed",
    "companyQuestions.companyId": { $in: companyIds.map((id) => new mongoose.Types.ObjectId(String(id))) },
    evaluationStatus: { $in: [null, "finalized"] },
  })
    .select("questions.questionBankId questions.question companyQuestions answers.questionIndex answers.transcript "
      + "answers.rubricScores answers.rubricScoring evaluationStatus finalEvaluation.perQuestion.questionIndex "
      + "finalEvaluation.perQuestion.rubricScores completedAt createdAt")
    .sort({ completedAt: -1, createdAt: -1 })
    .lean();
  return sessions.map(withFinalRubricScores);
}

const companyDTO = (c) => (c ? { id: String(c._id), name: c.name, slug: c.slug } : null);

/**
 * Chỉ số của ứng viên với một doanh nghiệp (ứng viên tự xem). Chưa trả lời câu nào thì các số bằng 0.
 * @returns {Promise<object>}
 */
export async function candidateCompanyMetrics(userId, companyId) {
  assertCompanyId(companyId);
  const company = await Company.findById(companyId).select("name slug").lean();
  if (!company) throw httpError(404, "Không tìm thấy doanh nghiệp.");
  const [sessions, practice] = await Promise.all([
    completedSessionsWithCompany(userId, [companyId]),
    practiceMetrics(userId, companyId),
  ]);
  return { company: companyDTO(company), ...buildCompanyMetrics(sessions, companyId), practice, computedAt: new Date() };
}

/**
 * CP-10: kết quả các vòng luyện của ứng viên với **chính** doanh nghiệp này (công ty khác không thấy).
 * Vòng `done` (gồm ứng viên vắng = not_passed); mới nhất trước.
 */
export async function practiceMetrics(userId, companyId) {
  const rounds = await CompanyPracticeRound.find({ candidateId: userId, companyId, status: "done" })
    .sort({ doneAt: -1 })
    .limit(COMPANY_METRICS_MAX_ANSWERS)
    .select("practiceId order name outcome rubricScores interviewerName feedback noShowBy doneAt")
    .lean();
  const practices = rounds.length
    ? await CompanyPractice.find({ _id: { $in: rounds.map((r) => r.practiceId) } }).select("jobTitle status").lean()
    : [];
  const byId = new Map(practices.map((p) => [String(p._id), p]));
  const rows = rounds.map((r) => ({
    practiceId: String(r.practiceId),
    jobTitle: byId.get(String(r.practiceId))?.jobTitle || "",
    order: r.order,
    name: r.name,
    outcome: r.outcome,
    noShow: r.noShowBy === "candidate",
    rubricScoreAvg: weightedRubricScore(r.rubricScores),
    rubricScores: (r.rubricScores ?? []).map((s) => ({ criterionName: s.criterionName, shrmKey: s.shrmKey, weight: s.weight, score: s.score })),
    feedbackSummary: r.feedback?.summary || "",
    doneAt: r.doneAt ?? null,
  }));
  const scored = rows.map((r) => r.rubricScoreAvg).filter((x) => x !== null);
  return {
    roundCount: rows.length,
    passedCount: rows.filter((r) => r.outcome === "passed").length,
    rubricScoreAvg: avg(scored),
    lastDoneAt: rows[0]?.doneAt ?? null,
    rounds: rows,
  };
}

/** Mọi doanh nghiệp ứng viên đã gặp câu hỏi trong phỏng vấn AI, mới nhất trước (bản tóm tắt). */
export async function listCandidateCompanyMetrics(userId) {
  const [fromSessions, fromPractice] = await Promise.all([
    InterviewSession.distinct("companyQuestions.companyId", { userId, status: "completed" }),
    CompanyPracticeRound.distinct("companyId", { candidateId: userId, status: "done" }),
  ]);
  const companyIds = [...new Map([...fromSessions, ...fromPractice].map((id) => [String(id), id])).values()];
  if (!companyIds.length) return [];
  const [sessions, companies, practiceAgg] = await Promise.all([
    completedSessionsWithCompany(userId, companyIds),
    Company.find({ _id: { $in: companyIds } }).select("name slug").lean(),
    CompanyPracticeRound.aggregate([
      { $match: { candidateId: new mongoose.Types.ObjectId(String(userId)), status: "done" } },
      { $group: { _id: "$companyId", n: { $sum: 1 } } },
    ]),
  ]);
  const practiceCounts = new Map(practiceAgg.map((r) => [String(r._id), r.n]));
  return companies
    .map((c) => {
      const m = buildCompanyMetrics(sessions, c._id);
      const practiceRounds = practiceCounts.get(String(c._id)) ?? 0;
      return {
        practiceRoundCount: practiceRounds,
        company: companyDTO(c),
        questionCount: m.questionCount,
        answeredCount: m.answeredCount,
        scoredCount: m.scoredCount,
        rubricScoreAvg: m.rubricScoreAvg,
        lastAnsweredAt: m.lastAnsweredAt,
        sessionCount: m.sessionCount,
      };
    })
    .filter((r) => r.questionCount > 0 || r.practiceRoundCount > 0)
    .sort((a, b) => new Date(b.lastAnsweredAt ?? 0) - new Date(a.lastAnsweredAt ?? 0));
}

/**
 * DTO chụp vào Application lúc ứng tuyển (JB-08). Chỉ gọi khi ứng viên đã đồng ý chia sẻ.
 * Bỏ trường nội bộ, giữ đủ để Company Moderator xem: số câu, điểm từng tiêu chí, ngày gần nhất, buổi,
 * câu trả lời kèm điểm rubric (JB-16, CM-04; nằm trong phạm vi đồng ý `company_metrics`).
 */
export async function companyMetricsSnapshot(userId, companyId) {
  const m = await candidateCompanyMetrics(userId, companyId);
  return {
    companyId: m.company.id,
    questionCount: m.questionCount,
    answeredCount: m.answeredCount,
    scoredCount: m.scoredCount,
    rubricScoreAvg: m.rubricScoreAvg,
    lastAnsweredAt: m.lastAnsweredAt,
    criteria: m.criteria,
    sessionCount: m.sessionCount,
    sessions: m.sessions,
    answers: m.answers,
    // CP-10: kết quả vòng luyện với công ty này; chỉ đi vào đơn ứng tuyển khi ứng viên đồng ý (NFR-06).
    practice: m.practice,
    capturedAt: m.computedAt,
  };
}
