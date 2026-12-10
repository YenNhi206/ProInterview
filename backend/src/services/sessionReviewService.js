/**
 * sessionReviewService.js — IV-12: Platform Moderator duyệt và chốt kết quả buổi phỏng vấn AI (spec mục 7.1).
 *
 * - Danh sách và chi tiết item `session_review` (IV-11 sinh khi AI chấm nháp xong).
 * - Nhận buổi: dùng lại `claimItem` (`PATCH /api/moderator/queue/:id/claim`), một buổi chỉ một người giữ.
 * - Chốt (`finalize_session`): moderator chấm `overall` 0–5 từng câu được chấm (thang IV-00,
 *   `INTERVIEW_SCRIPTS_FRESHER.md` mục 4), nhận xét từng câu và nhận xét tổng, chốt điểm rubric câu doanh nghiệp;
 *   ghi `finalEvaluation`, `evaluationStatus: finalized`, đóng item, báo ứng viên (`interview_feedback_ready`),
 *   gộp lại hồ sơ năng lực (PR-06).
 * - Chế độ `ai_assisted` (mặc định, sửa trên bản nháp AI) hoặc `manual` (moderator chấm từ đầu, không lưu điểm
 *   4 tiêu chí của AI vào bản chốt).
 */
import mongoose from "mongoose";
import { ModerationItem, SESSION_REVIEW_ITEM_TYPE } from "../models/ModerationItem.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { QuestionBank } from "../models/QuestionBank.js";
import { CompanyRubric } from "../models/CompanyRubric.js";
import { Company } from "../models/Company.js";
import { applicableCriteria } from "./rubricScoringService.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { scheduleCompetencyRecompute } from "./competencyProfileService.js";
import { logger } from "../config/logger.js";

export const REVIEW_MODES = ["ai_assisted", "manual"];
export const SESSION_REVIEW_STATUSES = ["open", "in_review", "resolved"];

const notFound = { ok: false, status: 404, error: "Không tìm thấy buổi cần duyệt." };

/** Câu được chấm: `questions[i].scored !== false` (câu kết thúc không chấm; buổi trước IV-08 chấm mọi câu). */
export function scoredQuestionIndexes(session) {
  return (session.questions ?? []).map((q, i) => (q?.scored === false ? null : i)).filter((i) => i !== null);
}

/** Mức SHRM suy từ điểm chốt 0–5 (mức 3 = đạt yêu cầu fresher). */
export function shrmLevelFromOverall(overall) {
  if (overall >= 4) return "excellent";
  if (overall >= 3) return "proficient";
  return "developing";
}

/** Câu doanh nghiệp theo chỉ số câu: Map<questionIndex, { companyId, rubricId, questionId }>. */
function companyQuestionByIndex(session) {
  const out = new Map();
  for (const cq of session.companyQuestions ?? []) {
    const index = (session.questions ?? []).findIndex((q) => String(q?.questionBankId ?? "") === String(cq.questionId));
    if (index >= 0) out.set(index, cq);
  }
  return out;
}

/** Tiêu chí rubric áp dụng cho từng câu doanh nghiệp: Map<questionIndex, criterion[]> + tên công ty. */
async function rubricCriteriaByIndex(session) {
  const cqByIndex = companyQuestionByIndex(session);
  if (!cqByIndex.size) return { criteriaByIndex: new Map(), companyNameById: new Map(), cqByIndex };
  const cqs = [...cqByIndex.values()];
  const [rubrics, companies] = await Promise.all([
    CompanyRubric.find({ _id: { $in: cqs.map((c) => c.rubricId).filter(Boolean) } }).select("criteria").lean(),
    Company.find({ _id: { $in: cqs.map((c) => c.companyId) } }).select("name").lean(),
  ]);
  const rubricById = new Map(rubrics.map((r) => [String(r._id), r]));
  const criteriaByIndex = new Map();
  for (const [index, cq] of cqByIndex) {
    const rubric = rubricById.get(String(cq.rubricId ?? ""));
    criteriaByIndex.set(
      index,
      (rubric ? applicableCriteria(rubric, cq.questionId) : []).map((c) => ({
        criterionKey: String(c._id),
        criterionName: c.name,
        shrmKey: c.shrmKey ?? "",
        weight: c.weight ?? 0,
        levels: c.levels ?? null,
      })),
    );
  }
  return { criteriaByIndex, companyNameById: new Map(companies.map((c) => [String(c._id), c.name])), cqByIndex };
}

/** Danh sách buổi cần duyệt (mặc định còn mở: open + in_review), cũ nhất trước, kèm tóm tắt buổi. */
export async function listSessionReviews({ status, assignee, page = 1, limit = 20 } = {}, moderatorId) {
  const filter = { type: SESSION_REVIEW_ITEM_TYPE, status: status ?? { $in: ["open", "in_review"] } };
  if (assignee === "me") filter.assignee = moderatorId;
  if (assignee === "unassigned") filter.assignee = null;
  const [items, total] = await Promise.all([
    ModerationItem.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("assignee", "name email")
      .lean(),
    ModerationItem.countDocuments(filter),
  ]);
  const sessions = await InterviewSession.find({ _id: { $in: items.map((i) => i.refs?.sessionId).filter(Boolean) } })
    .select("inferredRole plan.roleCategory plan.tier completedAt questions.scored companyQuestions.companyId evaluationStatus")
    .lean();
  const byId = new Map(sessions.map((s) => [String(s._id), s]));
  return {
    ok: true,
    items: items.map((item) => {
      const s = byId.get(String(item.refs?.sessionId)) ?? null;
      return {
        ...item,
        session: s
          ? {
              id: String(s._id),
              inferredRole: s.inferredRole ?? "",
              roleCategory: s.plan?.roleCategory ?? "",
              tier: s.plan?.tier ?? "",
              completedAt: s.completedAt ?? null,
              scoredQuestionCount: scoredQuestionIndexes(s).length,
              companyQuestionCount: (s.companyQuestions ?? []).length,
              evaluationStatus: s.evaluationStatus ?? null,
            }
          : null,
      };
    }),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

/**
 * Chi tiết để duyệt: từng câu có câu hỏi, `answerGuide`, transcript, chỉ số hành vi, `responseStatus`,
 * sự kiện tương tác, điểm AI nháp kèm trích dẫn, tiêu chí rubric (câu doanh nghiệp). Không có tên / email ứng viên.
 */
export async function getSessionReview(itemId) {
  if (!mongoose.isValidObjectId(itemId)) return { ok: false, status: 400, error: "id không hợp lệ." };
  const item = await ModerationItem.findOne({ _id: itemId, type: SESSION_REVIEW_ITEM_TYPE }).populate("assignee", "name email").lean();
  if (!item) return notFound;
  const session = await InterviewSession.findById(item.refs?.sessionId).lean();
  if (!session) return notFound;

  const bankIds = (session.questions ?? []).map((q) => q?.questionBankId).filter(Boolean);
  const [bank, rubric] = await Promise.all([
    QuestionBank.find({ _id: { $in: bankIds } }).select("answerGuide").lean(),
    rubricCriteriaByIndex(session),
  ]);
  const guideById = new Map(bank.map((b) => [String(b._id), b.answerGuide ?? null]));
  const draftByIndex = new Map((session.aiDraftEvaluation?.perQuestion ?? []).map((q) => [q.questionIndex, q]));
  const finalByIndex = new Map((session.finalEvaluation?.perQuestion ?? []).map((q) => [q.questionIndex, q]));

  const questions = (session.questions ?? []).map((q, i) => {
    const answer = (session.answers ?? []).find((a) => a.questionIndex === i) ?? null;
    const cq = rubric.cqByIndex.get(i);
    return {
      questionIndex: i,
      question: q.question,
      stage: q.stage ?? "",
      questionType: q.questionType ?? "",
      skillKeys: q.skillKeys ?? [],
      competencyId: q.competencyId ?? "",
      scored: q.scored !== false,
      answerGuide: q.questionBankId ? guideById.get(String(q.questionBankId)) ?? null : null,
      transcript: answer?.transcript ?? "",
      durationSeconds: answer?.durationSeconds ?? 0,
      responseStatus: answer?.responseStatus ?? null,
      interactionEvents: answer?.interactionEvents ?? [],
      behavioralData: answer?.behavioralData ?? null,
      redFlags: answer?.redFlags ?? [],
      // IV-15: câu đào sâu đã hỏi (nếu có) và lý do AI chọn, để moderator xem lại.
      probe: answer?.probe
        ? {
            key: answer.probe.key,
            text: answer.probe.text,
            reason: answer.probe.reason ?? "",
            transcript: answer.probe.transcript ?? "",
            durationSeconds: answer.probe.durationSeconds ?? 0,
          }
        : null,
      aiDraft: draftByIndex.get(i) ?? null,
      final: finalByIndex.get(i) ?? null,
      company: cq ? { id: String(cq.companyId), name: rubric.companyNameById.get(String(cq.companyId)) ?? "" } : null,
      rubricCriteria: cq ? rubric.criteriaByIndex.get(i) ?? [] : [],
    };
  });

  return {
    ok: true,
    item,
    session: {
      id: String(session._id),
      inferredRole: session.inferredRole ?? "",
      roleCategory: session.plan?.roleCategory ?? "",
      tier: session.plan?.tier ?? "",
      completedAt: session.completedAt ?? null,
      totalDurationSeconds: session.totalDurationSeconds ?? 0,
      behavioralSummary: session.behavioralSummary ?? null,
      evaluationStatus: session.evaluationStatus ?? null,
      aiOverallComment: session.aiDraftEvaluation?.generalComment ?? "",
      aiOverallScore: session.aiDraftEvaluation?.overallScore ?? null,
      promptVersion: session.aiDraftEvaluation?.promptVersion ?? "",
      finalEvaluation: session.finalEvaluation ?? null,
    },
    questions,
  };
}

/**
 * Dựng `finalEvaluation` từ dữ liệu moderator gửi. Trả `{ error }` khi thiếu câu, thừa câu, hoặc thiếu điểm tiêu chí
 * rubric. Hàm thuần (không đọc DB) để test được.
 */
export function buildFinalEvaluation({ session, criteriaByIndex, body, moderatorId, now = new Date() }) {
  const scored = scoredQuestionIndexes(session);
  const given = new Map((body.perQuestion ?? []).map((q) => [q.questionIndex, q]));
  const missing = scored.filter((i) => !given.has(i));
  if (missing.length) return { error: `Thiếu điểm chốt cho câu ${missing.map((i) => i + 1).join(", ")}.` };
  const extra = [...given.keys()].filter((i) => !scored.includes(i));
  if (extra.length) return { error: `Câu ${extra.map((i) => i + 1).join(", ")} không được chấm điểm.` };

  const manual = body.mode === "manual";
  const draftByIndex = new Map((session.aiDraftEvaluation?.perQuestion ?? []).map((q) => [q.questionIndex, q]));
  const perQuestion = [];
  for (const index of scored) {
    const input = given.get(index);
    const draft = draftByIndex.get(index) ?? null;
    const answer = (session.answers ?? []).find((a) => a.questionIndex === index) ?? null;
    const criteria = criteriaByIndex.get(index) ?? [];
    let rubricScores = [];
    if (criteria.length) {
      const scoreByKey = new Map((input.rubricScores ?? []).map((r) => [String(r.criterionKey), r.score]));
      const lacking = criteria.filter((c) => !Number.isInteger(scoreByKey.get(c.criterionKey)));
      if (lacking.length) return { error: `Câu ${index + 1}: thiếu điểm tiêu chí rubric "${lacking[0].criterionName}".` };
      const draftQuote = new Map((draft?.rubricScores ?? []).map((r) => [String(r.criterionKey), r.evidenceQuote ?? ""]));
      rubricScores = criteria.map((c) => ({
        criterionKey: c.criterionKey,
        criterionName: c.criterionName,
        shrmKey: c.shrmKey,
        weight: c.weight,
        score: scoreByKey.get(c.criterionKey),
        // Trích dẫn là đoạn có thật trong transcript (JB-07); chế độ manual không dùng kết quả AI.
        evidenceQuote: manual ? "" : draftQuote.get(c.criterionKey) ?? "",
      }));
    }
    const comment = String(input.comment ?? "").trim();
    perQuestion.push({
      questionIndex: index,
      overall5: input.overall,
      score: input.overall * 20,
      aiOverall5: typeof draft?.overall5 === "number" ? draft.overall5 : null,
      scores: manual ? null : draft?.scores ?? null,
      shrmLevel: shrmLevelFromOverall(input.overall),
      strengths: input.strengths ?? [],
      improvements: input.improvements ?? [],
      suggestion: comment,
      comment,
      responseStatus: answer?.responseStatus ?? null,
      rubricScores,
    });
  }
  const avg = perQuestion.length ? perQuestion.reduce((s, q) => s + q.overall5, 0) / perQuestion.length : 0;
  return {
    finalEvaluation: {
      overallScore: Math.round(avg * 20),
      generalComment: String(body.generalComment ?? "").trim(),
      strengths: body.strengths ?? [],
      improvements: body.improvements ?? [],
      perQuestion,
      mode: manual ? "manual" : "ai_assisted",
      promptVersion: session.aiDraftEvaluation?.promptVersion ?? "",
      reviewedBy: moderatorId,
      reviewedAt: now,
    },
  };
}

/**
 * Chốt kết quả buổi (action `finalize_session`). Chỉ người đang giữ item (đã claim) được chốt; buổi phải đang
 * `pending_review`. Ghi bản chốt có điều kiện để hai lần bấm không ghi đè nhau.
 */
export async function finalizeSessionReview(itemId, body, moderatorId) {
  if (!mongoose.isValidObjectId(itemId)) return { ok: false, status: 400, error: "id không hợp lệ." };
  const item = await ModerationItem.findOne({ _id: itemId, type: SESSION_REVIEW_ITEM_TYPE });
  if (!item) return notFound;
  if (["resolved", "dismissed"].includes(item.status)) return { ok: false, status: 409, error: "Buổi này đã được chốt." };
  if (item.status !== "in_review" || String(item.assignee) !== String(moderatorId)) {
    return { ok: false, status: 409, error: "Hãy nhận buổi này trước khi chốt (hoặc buổi đang do moderator khác giữ)." };
  }
  const session = await InterviewSession.findById(item.refs?.sessionId);
  if (!session) return notFound;
  if (session.evaluationStatus !== "pending_review") {
    return { ok: false, status: 409, error: "Buổi này không ở trạng thái chờ duyệt." };
  }

  const { criteriaByIndex } = await rubricCriteriaByIndex(session);
  const built = buildFinalEvaluation({ session, criteriaByIndex, body, moderatorId });
  if (built.error) return { ok: false, status: 400, error: built.error };

  const saved = await InterviewSession.updateOne(
    { _id: session._id, evaluationStatus: "pending_review" },
    { $set: { evaluationStatus: "finalized", finalEvaluation: built.finalEvaluation } },
  );
  if (saved.modifiedCount === 0) return { ok: false, status: 409, error: "Buổi này không ở trạng thái chờ duyệt." };

  const now = new Date();
  const closed = await ModerationItem.findOneAndUpdate(
    { _id: item._id, status: "in_review", assignee: moderatorId },
    { $set: { status: "resolved", resolution: { action: "finalize_session", note: String(body.note ?? ""), by: moderatorId, at: now } } },
    { returnDocument: "after" },
  ).lean();

  scheduleCompetencyRecompute(session.userId); // PR-06: hồ sơ năng lực đọc bản chốt
  await deliverNotification(session.userId, {
    type: "interview_feedback_ready",
    title: "Kết quả phỏng vấn AI đã sẵn sàng",
    body: `Chuyên gia đã duyệt kết quả buổi phỏng vấn${session.inferredRole ? ` ${session.inferredRole}` : ""} của bạn.`,
    metadata: { actionUrl: `/interview/feedback?sessionId=${session._id}` },
    customerPrefKey: "interview_feedback_ready",
  }).catch((err) => logger.warn("interview_feedback_ready_notify_failed", { sessionId: String(session._id), error: err?.message }));

  logger.info("session_review_finalized", {
    sessionId: String(session._id),
    itemId: String(item._id),
    mode: built.finalEvaluation.mode,
    overallScore: built.finalEvaluation.overallScore,
  });
  return { ok: true, item: closed, finalEvaluation: built.finalEvaluation };
}
