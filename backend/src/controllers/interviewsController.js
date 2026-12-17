import { InterviewSession, EXCLUDE_ABANDONED_SESSIONS } from "../models/InterviewSession.js";
import { Report, AI_REPORT_TARGET_TYPES } from "../models/Report.js";
import { User } from "../models/User.js";
import { extractPDFText, evaluateTranscripts } from "../services/interviewQuestionService.js";
import { BASELINE_QUESTIONS } from "../config/baselineQuestions.js";
import { scheduleCompetencyRecompute } from "../services/competencyProfileService.js";
import { logger } from "../config/logger.js";
import { syncPlanExpiry } from "../services/plansService.js";
import { getRoleCategory, roleCategoryName } from "../services/roleCategories.js";
import { InterviewScript } from "../models/InterviewScript.js";
import { RoleSkillProfile } from "../models/RoleSkillProfile.js";
import { upsertIncompleteEvaluationItem } from "../services/moderationQueueService.js";
import { Sentry, isSentryEnabled } from "../config/sentry.js";
import { prepareInterviewSession } from "../services/interviewPlanService.js";
import { recordQuestionUsage } from "../services/questionUsageService.js";

/**
 * Báo cáo AI còn mở (chưa xử lý) của chủ phiên, theo câu: Map<questionIndex, targetType[]>.
 * Trang Feedback dùng để giữ nhãn "Đang chờ kiểm định" và ẩn nút "Báo sai" đã gửi sau khi tải lại.
 */
async function openReportTypesBySession(session) {
  const reports = await Report.find({
    reportedBy: session.userId,
    targetId: session._id,
    targetType: { $in: AI_REPORT_TARGET_TYPES },
    status: { $in: ["pending", "reviewing"] },
  })
    .select("targetType questionIndex")
    .lean();
  const byQuestion = new Map();
  for (const r of reports) {
    byQuestion.set(r.questionIndex, [...(byQuestion.get(r.questionIndex) ?? []), r.targetType]);
  }
  return byQuestion;
}

/** Trạng thái kiểm định của 1 câu (trang Feedback): chờ kiểm định / đã có điểm moderator. */
function moderationFieldsFor(session, questionIndex, openReports = new Map()) {
  const answer = (session.answers ?? []).find((a) => a.questionIndex === questionIndex);
  return {
    evaluationIncomplete: Boolean(answer?.evaluationIncomplete),
    incompleteFields:     answer?.incompleteFields ?? [],
    moderatorOverride:    answer?.moderatorOverride ?? null,
    openReports:          openReports.get(questionIndex) ?? [],
    // IV-10: `no_response` → trang Feedback ghi "Ứng viên không trả lời"; null ở buổi trước IV-10.
    responseStatus:       answer?.responseStatus ?? null,
  };
}

/** IV-08: field ứng viên nhập ở màn cài đặt, dùng cho xem trước và tạo buổi theo kịch bản. */
function planInputOf(body = {}) {
  const { roleCategory, salary, salaryBand, cvId, cvText = "", jdText = "", jobPostId = null, seed } = body;
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  return {
    roleCategory: typeof roleCategory === "string" ? roleCategory : "",
    salary,
    salaryBand: typeof salaryBand === "string" ? salaryBand : undefined,
    cvId: cvId || undefined,
    cvText: str(cvText, 50_000),
    jdText: str(jdText, 20_000),
    jobPostId: jobPostId || null,
    seed: seed === undefined || seed === null ? undefined : Number(seed),
  };
}

/**
 * Trả 1 lượt phỏng vấn đã trừ khi tạo buổi thất bại. Chỉ trả khi quota chưa được làm mới (cùng `resetAt`)
 * và không xuống dưới 0, giống `interviewSessionCleanupService`.
 */
async function refundInterviewQuota(userId, resetAt) {
  try {
    await User.updateOne(
      { _id: userId, "quota.resetAt": resetAt, "quota.interviewUsed": { $gt: 0 } },
      { $inc: { "quota.interviewUsed": -1 } },
    );
  } catch (err) {
    logger.error("interview_quota_refund_failed", { userId: String(userId), error: err?.message });
  }
}

/**
 * IV-08: tạo buổi theo kịch bản. Dựng kế hoạch trước, chỉ trừ lượt khi kế hoạch hợp lệ.
 * `questionsAllowed` = số câu của kế hoạch (gói đã quyết định số câu, không theo quota `interviewQuestionsAllowed`).
 */
async function createPlannedSession(req, res) {
  const userId = req.userId;
  const hrGender = req.body?.hrGender === "male" ? "male" : "female";
  await syncPlanExpiry(userId);
  const userForTier = await User.findById(userId).select("plan planExpiresAt").lean();
  if (!userForTier) return res.status(404).json({ success: false, error: "Không tìm thấy người dùng." });

  const input = planInputOf(req.body);
  const prepared = await prepareInterviewSession({ userId, tier: isProUser(userForTier) ? "pro" : "free", ...input });
  if (!prepared.ok) return res.status(prepared.status).json({ success: false, error: prepared.error });
  const { plan, questions, companyQuestions } = prepared;

  const user = await User.findOneAndUpdate(
    { _id: userId, $expr: { $lt: ["$quota.interviewUsed", "$quota.interviewLimit"] } },
    { $inc: { "quota.interviewUsed": 1 } },
    { new: false },
  );
  if (!user) return res.status(403).json({ success: false, error: "Bạn đã hết lượt phỏng vấn thử miễn phí." });

  // Lượt đã trừ ở trên: tạo buổi lỗi thì hoàn lại, vì không có buổi nào để job dọn dẹp (N-07) hoàn sau.
  let session;
  try {
    session = await InterviewSession.create({
      userId,
      hrGender,
      questionsAllowed: questions.length,
      status: "in_progress",
      // IV-11: kết quả do moderator chốt; AI chấm nháp khi buổi hoàn thành.
      evaluationStatus: "awaiting_ai",
      planAtTime: user.plan,
      quotaCharge: { resetAt: user.quota?.resetAt ?? null },
      questions,
      // IV-18: ngưỡng im lặng lấy lúc tạo buổi, buổi đang chạy không đổi theo cấu hình mới.
      // IV-15: câu đào sâu đã duyệt chỉ cho gói Pro, tắt được bằng `INTERVIEW_PROBES_ENABLED=false`.
      plan: {
        ...plan,
        silence: await getInterviewSilenceSettings(),
        probesEnabled: plan.tier === "pro" && probesEnabledByFlag(),
      },
      companyQuestions,
      // Phân tích cũ (few-shot, admin analytics) nhóm theo key phỏng vấn (`interviewRole`), không theo key vị trí.
      competencyProfile: {
        roleCategory: getRoleCategory(plan.roleCategory)?.interviewRole ?? plan.roleCategory,
        competencyIds: [...new Set(questions.map((q) => q.competencyId).filter(Boolean))],
        competencyCoverage: [],
        detectedFromText: [],
        generatedAt: new Date().toISOString(),
      },
      inferredRole: sessionRoleLabel(req.body?.inferredRole, req.body?.position) || roleCategoryName(plan.roleCategory),
      inferredSeniority: "fresher",
    });
  } catch (err) {
    await refundInterviewQuota(userId, user.quota?.resetAt ?? null);
    throw err;
  }
  // Ngân hàng câu: số lần áp dụng, lần cuối, buổi mẫu (trang /moderator/questions tab "Đã áp dụng").
  await recordQuestionUsage(session);
  logger.info("interview_session_planned", {
    sessionId: String(session._id),
    roleCategory: plan.roleCategory,
    tier: plan.tier,
    salaryBand: plan.salaryBand,
    scriptVersion: plan.scriptVersion,
    questionCount: questions.length,
    companyQuestionCount: companyQuestions.length,
    gapCount: plan.questionGaps.length,
  });
  res.status(201).json({ success: true, session });
}

/** Trường trả về ở danh sách lịch sử phỏng vấn (C-09); không kèm câu trả lời, transcript, hành vi. */
const SESSION_LIST_FIELDS =
  "status evaluationStatus inferredRole hrGender createdAt completedAt totalDurationSeconds feedbackGeneratedAt feedback.overallScore feedback.generalComment";
/** Trường chỉ đọc để tính `historyScoreOf`, bỏ khỏi response. */
const SESSION_LIST_SCORE_FIELDS =
  "questions.source feedback.perQuestion.questionIndex feedback.perQuestion.overall5 feedback.perQuestion.score answers.questionIndex answers.moderatorOverride.overall " +
  // IV-11: buổi đã chốt lấy điểm từ bản chốt.
  "finalEvaluation.overallScore finalEvaluation.generalComment finalEvaluation.perQuestion.questionIndex finalEvaluation.perQuestion.overall5 finalEvaluation.perQuestion.score";

/** Gói Pro còn hạn (cùng điều kiện chặn sinh câu follow-up). */
function isProUser(user) {
  return ["starter_pro", "elite_pro"].includes(user?.plan) &&
    (!user?.planExpiresAt || new Date(user.planExpiresAt) > new Date());
}

/**
 * Số câu đầu buổi user free xem được kết quả: 3 câu baseline + câu doanh nghiệp (JB-06, mọi gói).
 * Câu follow-up (Pro) không tính. Session cũ không đánh nguồn → 3.
 */
function freeQuestionCountOf(session) {
  const questions = session.questions ?? [];
  if (!questions.some((q) => q.source)) return 3;
  return questions.filter((q) => q.source !== "llm_followup").length;
}

/**
 * Điểm buổi ở danh sách lịch sử (C-09, đề xuất ax), tính như trang kết quả để hai nơi cùng một số:
 * thang 0–5, mỗi câu lấy điểm moderator chấm lại nếu có (`answers[i].moderatorOverride.overall`), không thì
 * `overall5`; user không Pro chỉ tính `freeQuestionCountOf` câu đầu. Chưa chấm → `score5: null`.
 */
function historyScoreOf(session, isPro) {
  const perQuestion = session.feedback?.perQuestion ?? [];
  if (!perQuestion.length) return { score5: null, scoredQuestionCount: 0, lockedQuestionCount: 0 };
  const visible = isPro ? perQuestion : perQuestion.slice(0, freeQuestionCountOf(session));
  const overrideByIndex = new Map(
    (session.answers ?? [])
      .filter((a) => typeof a?.moderatorOverride?.overall === "number")
      .map((a) => [a.questionIndex, a.moderatorOverride.overall]),
  );
  const values = visible.map((q) => overrideByIndex.get(q.questionIndex) ?? q.overall5 ?? (q.score ?? 0) / 20);
  const avg = values.length ? values.reduce((sum, v) => sum + Number(v || 0), 0) / values.length : null;
  return {
    score5: avg === null ? null : Math.round(avg * 10) / 10,
    scoredQuestionCount: visible.length,
    lockedQuestionCount: perQuestion.length - visible.length,
  };
}

/** Tên vị trí lưu vào `inferredRole` lúc tạo buổi: giá trị FE gửi, không có thì vị trí ứng viên nhập (tối đa 120 ký tự). */
function sessionRoleLabel(inferredRole, position) {
  const pick = (v) => (typeof v === "string" ? v.trim().slice(0, 120) : "");
  return pick(inferredRole) || pick(position);
}

/** Lỗi ngân hàng câu hỏi chỉ log + Sentry, không bao giờ chặn luồng phỏng vấn. */
function reportBankError(event, err, sessionId) {
  logger.error(event, { sessionId, error: err?.message });
  if (isSentryEnabled()) Sentry.captureException(err);
}
import { mergeInterviewAnswersForEval } from "../utils/mergeInterviewAnswers.js";
import { SHRM_LEVELS } from "../utils/evaluationCompleteness.js";
import { rubricFeedbackByQuestion, scoreCompanyRubrics, scoreMissingRubricsWithClaim } from "../services/rubricScoringService.js";
import { getInterviewSilenceSettings } from "../services/systemSettingsService.js";
import { RESPONSE_STATUSES, sanitizeInteractionEvents } from "../constants/interviewInteraction.js";
import { ROOM_PROMPT_LINE_KEYS, ROOM_PROMPT_VIDEO_KEYS, promptLineText } from "../config/interviewPromptLines.js";
import { getCachedVideoUrl } from "../services/avatarService.js";
import { defaultSettings } from "../config/systemSettings.js";
import { isValidObjectId } from "mongoose";
import { PROBE_LINES, PROBE_STAGES, probesEnabledByFlag } from "../config/interviewProbes.js";
import { saveProbeAnswer, selectProbeForAnswer } from "../services/interviewProbeService.js";
import {
  applyIncompleteFlags,
  feedbackFromEvalResult,
  questionsForEvaluation,
  startDraftEvaluation,
} from "../services/interviewEvaluationService.js";
import { candidateSessionView, isFinalized, isReviewedSession, visibleEvaluation } from "../utils/sessionEvaluation.js";

/** Trường hành vi theo câu trả kèm kết quả (mọi trạng thái chấm). */
function behavioralPerQuestionOf(session) {
  return (session.answers ?? []).map((a) => ({
    questionIndex: a.questionIndex,
    behavioralData: a.behavioralData ?? null,
    redFlags: a.redFlags ?? [],
  }));
}

/** Phần chung của response `/evaluate` (không chứa điểm). */
function evaluationEnvelope(session) {
  return {
    inferredRole: session.inferredRole,
    totalDurationSeconds: session.totalDurationSeconds,
    behavioralSummary: session.behavioralSummary ?? null,
    behavioralPerQuestion: behavioralPerQuestionOf(session),
    freeQuestionCount: freeQuestionCountOf(session),
  };
}

/**
 * Response `/evaluate` từ kết quả hiện được (`feedback` buổi cũ, `finalEvaluation` buổi đã chốt — cùng shape).
 * Buổi đã chốt: điểm rubric lấy từ bản chốt (moderator có thể sửa), không lấy bản nháp trên `answers`.
 */
async function evaluationResponseOf(session, evaluation) {
  const finalized = isFinalized(session);
  if (!finalized) {
    // JB-07: chấm bù rubric cho câu doanh nghiệp chưa chấm (session cũ / lần trước LLM lỗi).
    await scoreMissingRubricsWithClaim(session, { userId: session.userId }).catch((err) =>
      logger.error("rubric_scoring_backfill_failed", { sessionId: String(session._id), error: err?.message }),
    );
  }
  const rubricByQ = await rubricFeedbackByQuestion(session);
  const openReports = await openReportTypesBySession(session);
  return {
    success: true,
    evaluationStatus: session.evaluationStatus ?? null,
    evaluation: {
      overallComment: evaluation.generalComment ?? "",
      perQuestion: (evaluation.perQuestion ?? []).map((q) => {
        const rubric = rubricByQ.get(q.questionIndex);
        const moderation = moderationFieldsFor(session, q.questionIndex, openReports);
        return {
          questionIndex: q.questionIndex,
          overall: q.overall5 ?? (q.score / 20),
          // IV-13: bản chốt chế độ manual không có điểm 4 tiêu chí → null (FE ẩn phần STAR), không giả 0.
          scores: q.scores ?? (finalized ? null : { clarity: 0, structure: 0, relevance: 0, credibility: 0 }),
          shrmLevel: SHRM_LEVELS.includes(q.shrmLevel) ? q.shrmLevel : "", // AI-13: không gán "proficient"
          strengths: q.strengths ?? [],
          improvements: q.improvements ?? [],
          suggestion: q.suggestion ?? "",
          ...(finalized
            ? { ...moderation, evaluationIncomplete: false, incompleteFields: [], moderatorOverride: null, responseStatus: q.responseStatus ?? moderation.responseStatus }
            : moderation),
          ...(rubric && finalized
            ? { ...rubric, rubricStatus: q.rubricScores?.length ? "scored" : rubric.rubricStatus, rubricScores: q.rubricScores ?? [] }
            : rubric),
        };
      }),
    },
    overallScore: evaluation.overallScore,
    generalComment: evaluation.generalComment,
    // IV-13: thông tin duyệt cho nhãn "Đã được chuyên gia duyệt"; buổi cũ null.
    review: finalized
      ? {
          reviewedAt: evaluation.reviewedAt ?? null,
          mode: evaluation.mode ?? "ai_assisted",
          strengths: evaluation.strengths ?? [],
          improvements: evaluation.improvements ?? [],
        }
      : null,
    ...evaluationEnvelope(session),
  };
}

/**
 * Đánh `completed` cho buổi `in_progress` (chưa lưu): bù câu trả lời dự phòng từ client cho câu chưa có transcript
 * (PATCH fire-and-forget chưa kịp ghi), lưu behavioral summary, tính thời lượng. Dùng ở `/complete` và ở `/evaluate`
 * khi `/complete` trước đó lỗi (đề xuất ay). Không ghi đè transcript đã lưu.
 */
function applySessionCompletion(session, { answers, totalDurationSeconds, behavioralSummary } = {}) {
  if (Array.isArray(answers) && answers.length > 0) {
    for (const backupAnswer of answers) {
      const idx = backupAnswer?.questionIndex ?? -1;
      if (idx < 0) continue;
      const existing = session.answers.find((a) => a.questionIndex === idx);
      if (!existing || !existing.transcript) {
        session.answers = session.answers.filter((a) => a.questionIndex !== idx);
        session.answers.push({
          questionIndex:   idx,
          questionText:    backupAnswer.questionText ?? "",
          transcript:      backupAnswer.transcript ?? "",
          durationSeconds: backupAnswer.durationSeconds ?? 0,
          recordedAt:      new Date(),
          ...(backupAnswer.behavioralData && { behavioralData: backupAnswer.behavioralData }),
          ...(Array.isArray(backupAnswer.redFlags) && backupAnswer.redFlags.length > 0 && { redFlags: backupAnswer.redFlags }),
          // IV-15: câu đào sâu ghi qua route riêng, không mất khi bù câu trả lời từ body.
          ...(existing?.probe && { probe: existing.probe }),
        });
      } else if (existing) {
        // Patch behavioral data / red flags nếu PATCH fire-and-forget không mang theo
        if (backupAnswer.behavioralData && !existing.behavioralData?.eyeContactScore) {
          existing.behavioralData = backupAnswer.behavioralData;
        }
        if (Array.isArray(backupAnswer.redFlags) && backupAnswer.redFlags.length > 0 && !existing.redFlags?.length) {
          existing.redFlags = backupAnswer.redFlags;
        }
      }
    }
  }

  // Lưu behavioral summary session-level
  if (behavioralSummary && typeof behavioralSummary === "object") {
    session.behavioralSummary = behavioralSummary;
  }

  // Tính tổng thời gian: ưu tiên giá trị từ FE (timer chạy thực tế)
  const computedDuration = session.answers.reduce((acc, a) => acc + (a.durationSeconds || 0), 0);
  session.totalDurationSeconds = totalDurationSeconds ?? computedDuration;
  session.status    = "completed";
  session.completedAt = new Date();
}

// ── Controller ────────────────────────────────────────────────────────────────
export const InterviewsController = {

  /**
   * GET /api/interviews/baseline-questions — PUBLIC (không cần đăng nhập)
   * 3 câu hỏi cố định dùng cho free trial (stage 1). Text không đổi → video avatar
   * được cache + dùng lại cho mọi user (xem baselineQuestions.js).
   */
  getBaselineQuestions: async (req, res) => {
    res.json({ success: true, questions: BASELINE_QUESTIONS });
  },

  /**
   * GET /api/interviews/roles — IV-08: vị trí có kịch bản phỏng vấn đã duyệt (màn cài đặt chỉ cho chọn các vị trí này),
   * kèm mốc lương để FE báo trước khi mức lương ngoài phạm vi fresher.
   */
  listInterviewRoles: async (_req, res) => {
    const scripts = await InterviewScript.find({ status: "approved", level: "fresher" }).select("roleCategory version").lean();
    const profiles = await RoleSkillProfile.find({ roleCategory: { $in: scripts.map((s) => s.roleCategory) }, level: "fresher", status: "active" })
      .select("roleCategory salaryBands")
      .lean();
    const bandsOf = new Map(profiles.map((p) => [p.roleCategory, p.salaryBands]));
    const roles = scripts
      .filter((s) => bandsOf.has(s.roleCategory))
      .map((s) => ({ key: s.roleCategory, name: roleCategoryName(s.roleCategory), level: "fresher", salaryBands: bandsOf.get(s.roleCategory) }))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
    res.json({ success: true, roles });
  },

  /**
   * POST /api/interviews/sessions/plan-preview — IV-08: xem trước kế hoạch buổi ở màn cài đặt (không trừ lượt).
   * Trả khoảng lương, "Kỹ năng sẽ được hỏi" kèm lý do và `seed`; gửi lại `seed` khi tạo buổi để ra đúng bộ câu đã xem.
   * Không trả chữ câu hỏi.
   */
  previewPlan: async (req, res) => {
    const user = await User.findById(req.userId).select("plan planExpiresAt").lean();
    if (!user) return res.status(404).json({ success: false, error: "Không tìm thấy người dùng." });
    const r = await prepareInterviewSession({ userId: req.userId, tier: isProUser(user) ? "pro" : "free", ...planInputOf(req.body) });
    if (!r.ok) return res.status(r.status).json({ success: false, error: r.error });
    res.json({
      success: true,
      preview: {
        seed: r.plan.seed,
        tier: r.plan.tier,
        salaryBand: r.plan.salaryBand,
        outOfRange: r.plan.outOfRange,
        hasJd: r.plan.hasJd,
        skillsToAsk: r.plan.skillsToAsk,
        matchedSkills: r.plan.matchedSkills,
        questionCount: r.questions.length,
        scoredQuestionCount: r.questions.filter((q) => q.scored).length,
        companyQuestionCount: r.questions.filter((q) => q.source === "company").length,
      },
    });
  },

  /**
   * POST /api/interviews/sessions — Tạo buổi phỏng vấn theo kịch bản đã duyệt (IV-08). Bắt buộc `roleCategory`;
   * IV-09 gỡ luồng cũ 3 câu baseline + follow-up LLM. Không nhận câu hỏi từ body: câu do plan builder chọn.
   */
  createSession: async (req, res) => {
    if (!req.body?.roleCategory) {
      return res.status(400).json({ success: false, error: "Vui lòng chọn vị trí phỏng vấn." });
    }
    return createPlannedSession(req, res);
  },

  /** PATCH /api/interviews/sessions/:id — Cập nhật câu trả lời + behavioral data */
  updateAnswer: async (req, res) => {
    try {
      const { id } = req.params;
      const { questionIndex, questionText, transcript, durationSeconds, behavioralData, redFlags, responseStatus } = req.body;
      // IV-10: trạng thái trả lời và sự kiện xử lý im lặng (spec mục 6.2).
      if (responseStatus !== undefined && responseStatus !== null && !RESPONSE_STATUSES.includes(responseStatus)) {
        return res.status(400).json({ success: false, error: "Trạng thái trả lời không hợp lệ." });
      }
      const interactionEvents = sanitizeInteractionEvents(req.body.interactionEvents);

      // Chỉ $set các field updateAnswer quản lý. KHÔNG ghi đè cả phần tử answers[i] — field do
      // luồng khác ghi (behavioralData.emotion từ analyzeFace, evaluationIncomplete,
      // moderatorOverride, …) phải được giữ nguyên. behavioralData set theo từng key con vì lý do đó.
      const managed = {
        ...(questionText !== undefined && { questionText }),
        ...(transcript !== undefined && { transcript }),
        ...(durationSeconds !== undefined && { durationSeconds }),
        ...(Array.isArray(redFlags) && redFlags.length > 0 && { redFlags }),
        ...(responseStatus !== undefined && { responseStatus }),
        ...(interactionEvents && { interactionEvents }),
        recordedAt: new Date(),
      };
      const behavioral = behavioralData && typeof behavioralData === "object" ? behavioralData : {};

      const setPositional = {};
      for (const [k, v] of Object.entries(managed)) setPositional[`answers.$.${k}`] = v;
      for (const [k, v] of Object.entries(behavioral)) setPositional[`answers.$.behavioralData.${k}`] = v;

      let session = await InterviewSession.findOneAndUpdate(
        { _id: id, userId: req.userId, status: "in_progress", "answers.questionIndex": questionIndex },
        { $set: setPositional },
        { returnDocument: "after" },
      );

      if (!session) {
        // Chưa có answer cho questionIndex này — push mới.
        // Filter status: "in_progress" xử lý đồng thời 404 và "đã kết thúc".
        session = await InterviewSession.findOneAndUpdate(
          { _id: id, userId: req.userId, status: "in_progress", "answers.questionIndex": { $ne: questionIndex } },
          { $push: { answers: { questionIndex, ...managed, ...(Object.keys(behavioral).length && { behavioralData: behavioral }) } } },
          { returnDocument: "after" },
        );

        if (!session) {
          const existing = await InterviewSession.findOne({ _id: id, userId: req.userId }).select("status").lean();
          if (!existing) return res.status(404).json({ success: false, error: "Phiên phỏng vấn không tồn tại" });
          if (existing.status === "in_progress") {
            // Request đồng thời vừa push answer cho câu này → thử lại sẽ đi nhánh $set.
            return res.status(409).json({ success: false, error: "Câu trả lời đang được lưu, vui lòng thử lại." });
          }
          return res.status(409).json({ success: false, error: "Phiên phỏng vấn này đã kết thúc" });
        }
      }

      res.json({ success: true, session });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /** POST /api/interviews/sessions/:id/complete — Hoàn thành (không tạo feedback) */
  completeSession: async (req, res) => {
    try {
      const { id } = req.params;
      const userId = req.userId;
      const { answers, totalDurationSeconds, behavioralSummary } = req.body;

      const session = await InterviewSession.findOne({ _id: id, userId });
      if (!session) {
        return res.status(404).json({ success: false, error: "session_not_found" });
      }

      // Idempotent: nếu đã completed thì trả về ngay, không ghi đè
      if (session.status === "completed") {
        // IV-11: lần chấm nháp trước lỗi → thử lại (hàm tự bỏ qua khi đã chấm hoặc đang chấm).
        if (session.evaluationStatus === "awaiting_ai") startDraftEvaluation(session._id);
        return res.json({
          success: true,
          sessionId: session._id,
          status: "completed",
          evaluationStatus: session.evaluationStatus ?? null,
          message: "already_completed",
        });
      }

      // N-07: buổi đã bị đánh bỏ dở (quá 24 giờ) không hoàn thành lại được.
      if (session.status === "abandoned") {
        return res.status(409).json({
          success: false,
          error: "Phiên phỏng vấn đã quá 24 giờ và bị đánh dấu bỏ dở. Vui lòng bắt đầu buổi mới.",
        });
      }

      applySessionCompletion(session, { answers, totalDurationSeconds, behavioralSummary });
      // Buổi cũ: feedback tạo bởi /evaluate. IV-11: buổi theo kịch bản chấm nháp nền ngay sau khi lưu.

      await session.save();
      if (isReviewedSession(session)) startDraftEvaluation(session._id);

      logger.info("interview_session_completed", {
        userId,
        sessionId:   String(session._id),
        answerCount: session.answers.filter((a) => a?.transcript).length,
        durationSec: session.totalDurationSeconds,
      });

      return res.json({
        success:   true,
        sessionId: session._id,
        status:    "completed",
        evaluationStatus: session.evaluationStatus ?? null,
        message:   "session_completed_pending_evaluation",
      });
    } catch (error) {
      logger.error("complete_session_failed", {
        userId:    req.userId,
        sessionId: req.params.id,
        error:     error.message,
      });
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /**
   * GET /api/interviews/sessions — Lịch sử phỏng vấn (C-09): bỏ buổi `abandoned` (N-07), chỉ trả trường để
   * hiện danh sách. Chi tiết từng câu lấy ở `GET /sessions/:id`.
   */
  list: async (req, res) => {
    try {
      const [user, sessions] = await Promise.all([
        User.findById(req.userId).select("plan planExpiresAt").lean(),
        InterviewSession.find({ userId: req.userId, ...EXCLUDE_ABANDONED_SESSIONS })
          .select(`${SESSION_LIST_FIELDS} ${SESSION_LIST_SCORE_FIELDS}`)
          .sort({ createdAt: -1 })
          .lean(),
      ]);
      const isPro = isProUser(user);
      const list = sessions.map((s) => {
        const { questions, answers, feedback, finalEvaluation, ...rest } = s;
        // IV-11: buổi mới chỉ hiện điểm sau khi moderator chốt; chưa chốt → không điểm, `evaluationStatus` cho nhãn.
        const reviewed = isReviewedSession(s);
        const shown = (reviewed ? visibleEvaluation(s) : feedback) ?? {};
        const { perQuestion, ...feedbackSummary } = shown;
        return {
          ...rest,
          evaluationStatus: s.evaluationStatus ?? null,
          ...(reviewed && !isFinalized(s) ? { feedbackGeneratedAt: null } : {}),
          feedback: reviewed ? { overallScore: shown.overallScore, generalComment: shown.generalComment } : feedbackSummary,
          ...historyScoreOf({ ...s, feedback: shown, answers: reviewed ? [] : answers }, isPro),
        };
      });
      res.json({ success: true, list });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /** GET /api/interviews/sessions/:id — Chi tiết 1 phiên */
  /**
   * IV-10: cấu hình phòng phỏng vấn — ngưỡng im lặng chụp lúc tạo buổi (`plan.silence`, IV-18; buổi cũ dùng
   * mặc định) và chữ câu nhắc đã duyệt (`config/interviewPromptLines.js`).
   */
  getRoomConfig: async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: "id không hợp lệ." });
    const session = await InterviewSession.findOne({ _id: req.params.id, userId: req.userId })
      .select("plan.silence plan.probesEnabled hrGender questions.transitionLineKey")
      .lean();
    if (!session) return res.status(404).json({ success: false, error: "Không tìm thấy" });
    // Video đã warmup (IV-19) theo giới tính HR của buổi; chỉ đọc cache, không render. Chữ chưa có video → phòng
    // đọc bằng giọng trình duyệt. Cache lỗi không làm hỏng cấu hình phòng.
    const gender = session.hrGender === "male" ? "male" : "female";
    const lookupVideo = async (text, logKey) => {
      if (!text) return null;
      try {
        return (await getCachedVideoUrl(text, { gender })) || null;
      } catch (err) {
        logger.warn("room_prompt_video_lookup_failed", { key: logKey, error: err.message });
        return null;
      }
    };
    const promptVideos = {};
    await Promise.all(ROOM_PROMPT_VIDEO_KEYS.map(async (k) => {
      const url = await lookupVideo(promptLineText(k), k);
      if (url) promptVideos[k] = url;
    }));
    // Lời dẫn chuyển phần: mỗi câu có lời dẫn → danh sách đoạn theo thứ tự đọc (câu đầu: chào + lời dẫn phần),
    // mỗi đoạn kèm chữ để phòng đọc phần còn lại bằng giọng trình duyệt nếu một đoạn chưa có video.
    const lineUrls = {};
    const transitionKeysOf = (q, i) => [i === 0 ? "greeting" : "", q?.transitionLineKey || ""]
      .filter((k) => k && promptLineText(k));
    const questions = Array.isArray(session.questions) ? session.questions : [];
    const neededKeys = [...new Set(questions.flatMap((q, i) => transitionKeysOf(q, i)))];
    await Promise.all(neededKeys.map(async (k) => { lineUrls[k] = await lookupVideo(promptLineText(k), k); }));
    const transitionVideos = {};
    questions.forEach((q, i) => {
      const parts = transitionKeysOf(q, i).map((k) => ({ key: k, text: promptLineText(k), url: lineUrls[k] || null }));
      if (parts.some((p) => p.url)) transitionVideos[i] = parts;
    });
    // IV-15: câu đào sâu đã duyệt (chữ cố định) cũng có video warmup; chỉ tra khi buổi bật câu đào sâu.
    const probeVideos = {};
    if (session.plan?.probesEnabled) {
      await Promise.all(Object.entries(PROBE_LINES).map(async ([k, line]) => {
        const url = await lookupVideo(line.text, k);
        if (url) probeVideos[k] = url;
      }));
    }
    res.json({
      success: true,
      silence: session.plan?.silence ?? defaultSettings("interview"),
      promptLines: Object.fromEntries(ROOM_PROMPT_LINE_KEYS.map((k) => [k, promptLineText(k)])),
      promptVideos,
      transitionVideos,
      probeVideos,
      // IV-15: phòng chỉ hỏi chọn câu đào sâu sau câu thuộc các giai đoạn này.
      probes: { enabled: Boolean(session.plan?.probesEnabled), stages: PROBE_STAGES },
    });
  },

  /**
   * IV-15: `POST /api/interviews/sessions/:id/probe` { questionIndex, transcript } — chọn câu đào sâu đã duyệt
   * cho câu vừa trả lời (tối đa 1 câu đào sâu / câu chính). `probe: null` khi không hỏi.
   */
  selectProbe: async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: "id không hợp lệ." });
    const questionIndex = Number(req.body?.questionIndex);
    if (!Number.isInteger(questionIndex) || questionIndex < 0) {
      return res.status(400).json({ success: false, error: "questionIndex không hợp lệ." });
    }
    const transcript = typeof req.body?.transcript === "string" ? req.body.transcript : "";
    const r = await selectProbeForAnswer({ sessionId: req.params.id, userId: req.userId, questionIndex, transcript });
    if (!r.ok) return res.status(r.status).json({ success: false, error: r.error });
    res.json({ success: true, probe: r.probe });
  },

  /** IV-15: `PATCH /api/interviews/sessions/:id/probe` { questionIndex, transcript, durationSeconds } — lưu câu trả lời đào sâu. */
  saveProbeAnswer: async (req, res) => {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ success: false, error: "id không hợp lệ." });
    const questionIndex = Number(req.body?.questionIndex);
    if (!Number.isInteger(questionIndex) || questionIndex < 0) {
      return res.status(400).json({ success: false, error: "questionIndex không hợp lệ." });
    }
    const r = await saveProbeAnswer({
      sessionId: req.params.id,
      userId: req.userId,
      questionIndex,
      transcript: typeof req.body?.transcript === "string" ? req.body.transcript : "",
      durationSeconds: req.body?.durationSeconds,
    });
    if (!r.ok) return res.status(r.status).json({ success: false, error: r.error });
    res.json({ success: true });
  },

  getById: async (req, res) => {
    try {
      const session = await InterviewSession.findOne({ _id: req.params.id, userId: req.userId });
      if (!session) return res.status(404).json({ success: false, error: "Không tìm thấy" });
      // IV-11: không bao giờ trả bản nháp AI; buổi chưa chốt không có điểm.
      res.json({ success: true, session: candidateSessionView(session) });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /**
   * IV-09: `POST /api/interviews/generate-questions` và `POST /sessions/:id/generate-followup-questions` đã ngừng
   * (quyết định IV-00: không sinh chữ bằng LLM trong vòng đời buổi phỏng vấn). Trả 410, dữ liệu cũ giữ nguyên.
   */
  retiredQuestionGeneration: async (_req, res) => {
    res.status(410).json({ success: false, error: "Chức năng này đã ngừng sử dụng." });
  },

  /**
   * POST /api/interviews/extract-cv-text
   * multipart/form-data: field "file" (PDF)
   */
  extractCvText: async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: "Không có file được gửi lên" });
      }
      const { text, pageCount } = await extractPDFText(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
      );
      res.json({ success: true, text, pageCount });
    } catch (error) {
      res.status(502).json({ success: false, error: error.message });
    }
  },

  /**
   * POST /api/interviews/sessions/:id/evaluate
   * Body: { answers: [{questionIndex, transcript}] }
   *
   * Đánh giá transcript bằng LLM theo SHRM/DDI rubric.
   * Frontend gửi answers trực tiếp (tránh race condition với PATCH fire-and-forget).
   * Kết quả được lưu vào session.feedback.perQuestion.
   */
  evaluateSession: async (req, res) => {
    try {
      const { id } = req.params;
      // IV-08: không nhận `questions` từ body; câu lấy từ phiên, phiên cũ thiếu câu thì dựng từ `answers[].questionText`.
      const { answers = [] } = req.body;

      const session = await InterviewSession.findOne({ _id: id, userId: req.userId });
      if (!session) return res.status(404).json({ success: false, error: "Không tìm thấy phiên" });

      // IV-11: buổi theo kịch bản — ứng viên chỉ thấy kết quả moderator đã chốt.
      if (isReviewedSession(session)) {
        if (isFinalized(session) && session.finalEvaluation?.perQuestion?.length) {
          return res.json(await evaluationResponseOf(session, session.finalEvaluation));
        }
        if (session.status === "abandoned") {
          return res.status(409).json({
            success: false,
            error: "Phiên phỏng vấn đã quá 24 giờ và bị đánh dấu bỏ dở. Vui lòng bắt đầu buổi mới.",
          });
        }
        if (session.status === "in_progress") {
          applySessionCompletion(session, {
            answers: Array.isArray(answers) ? answers.filter((a) => String(a?.transcript ?? "").trim()) : [],
          });
          await session.save();
          logger.info("interview_session_completed_on_evaluate", { userId: req.userId, sessionId: id });
        }
        // Chưa chấm nháp (hoặc lần trước lỗi) → chấm nền; idempotent.
        if (session.evaluationStatus === "awaiting_ai") startDraftEvaluation(session._id, { answers });
        return res.json({ success: true, evaluationStatus: "pending_review", evaluation: null, ...evaluationEnvelope(session) });
      }

      // Idempotent: return cached feedback if already evaluated (skip LLM call)
      if (session.feedbackGeneratedAt && session.feedback?.perQuestion?.length > 0) {
        return res.json(await evaluationResponseOf(session, session.feedback));
      }

      // Đề xuất ay: buổi bỏ dở (N-07) không chấm — không vào lịch sử hay hồ sơ năng lực, chấm chỉ tốn lượt gọi LLM.
      if (session.status === "abandoned") {
        return res.status(409).json({
          success: false,
          error: "Phiên phỏng vấn đã quá 24 giờ và bị đánh dấu bỏ dở. Vui lòng bắt đầu buổi mới.",
        });
      }
      // Đề xuất ay: phòng phỏng vấn vẫn chuyển sang trang kết quả khi POST /complete lỗi (mạng, server). Hoàn thành
      // buổi tại đây trước khi chấm, để buổi đã chấm không bị job N-07 đánh bỏ dở và mất khỏi lịch sử (C-09).
      if (session.status === "in_progress") {
        applySessionCompletion(session, {
          answers: Array.isArray(answers) ? answers.filter((a) => String(a?.transcript ?? "").trim()) : [],
        });
        await session.save();
        logger.info("interview_session_completed_on_evaluate", {
          userId: req.userId,
          sessionId: id,
          answerCount: session.answers.filter((a) => a?.transcript).length,
        });
      }

      const answersToEval = mergeInterviewAnswersForEval(session.answers, answers);

      // Resolve questions: session > build từ questionText trong answers (phiên cũ)
      const questionsToUse = questionsForEvaluation(session, answersToEval);
      if (!questionsToUse) return res.status(400).json({ success: false, error: "Phiên không có câu hỏi" });

      // Atomic claim: prevents duplicate LLM calls when two requests arrive concurrently
      // before either has written feedbackGeneratedAt. The claim is released (unset) in the
      // catch block if the LLM call fails, so the user can retry.
      const _claim = await InterviewSession.updateOne(
        { _id: id, userId: req.userId, feedbackGeneratedAt: null },
        { $set: { feedbackGeneratedAt: new Date() } },
      );
      if (_claim.modifiedCount === 0) {
        return res.status(429).json({
          success: false,
          error: "Đánh giá đang được xử lý. Vui lòng thử lại sau vài giây.",
        });
      }

      logger.info("evaluate_session_start", {
        userId: req.userId, sessionId: id,
        questionCount: questionsToUse.length,
        answerCount:   answersToEval.length,
      });

      // JB-07: chấm rubric câu doanh nghiệp song song với chấm SHRM/DDI; lỗi rubric không chặn đánh giá.
      const [evalResult] = await Promise.all([
        evaluateTranscripts({
          questions: questionsToUse,
          answers:   answersToEval,
          userId:    req.userId,
          sessionId: id,
        }),
        scoreCompanyRubrics(session, { userId: req.userId }).catch((err) =>
          logger.error("rubric_scoring_failed_unexpected", { sessionId: id, error: err?.message }),
        ),
      ]);

      // Persist to MongoDB
      session.feedback = feedbackFromEvalResult(evalResult);
      session.feedbackGeneratedAt = new Date();
      if (!session.questions?.length && questionsToUse?.length) {
        session.questions = questionsToUse;
      }
      applyIncompleteFlags(session, evalResult);
      await session.save();
      scheduleCompetencyRecompute(session.userId); // PR-06: cập nhật hồ sơ năng lực

      // Vẫn thiếu sau retry → hàng đợi moderator (priority high), idempotent theo (session, câu).
      for (const q of evalResult.perQuestion.filter((x) => x.evaluationIncomplete)) {
        try {
          await upsertIncompleteEvaluationItem({ session, questionIndex: q.questionIndex });
        } catch (err) {
          reportBankError("evaluation_incomplete_item_failed", err, id);
        }
      }

      logger.info("evaluate_session_ok", { userId: req.userId, sessionId: id, overallScore: session.feedback.overallScore });
      const rubricByQ = await rubricFeedbackByQuestion(session);

      res.json({
        success:        true,
        evaluation:     {
          ...evalResult,
          // Phiên vừa chấm lần đầu thì chưa thể có báo cáo nào → không cần truy vấn Report.
          perQuestion: evalResult.perQuestion.map((q) => ({
            ...q,
            ...moderationFieldsFor(session, q.questionIndex),
            ...rubricByQ.get(q.questionIndex),
          })),
        },
        overallScore:   session.feedback.overallScore,
        generalComment: evalResult.overallComment,
        evaluationStatus: null,
        ...evaluationEnvelope(session),
      });
    } catch (error) {
      // Release the evaluation claim so the user can retry after a transient LLM/network failure.
      await InterviewSession.updateOne(
        { _id: req.params.id, userId: req.userId },
        { $unset: { feedbackGeneratedAt: 1 } },
      ).catch(() => {});
      logger.error("evaluate_session_failed", { userId: req.userId, sessionId: req.params.id, error: error.message });
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /**
   * POST /api/interviews/sessions/:id/analyze-face
   * Body: { imageBase64: string, questionIndex: number }
   * Proxy sang Google Cloud Vision Face Detection API.
   * Trả { success, emotion } — emotion null nếu không có API key hoặc không detect được mặt.
   */
  analyzeFace: async (req, res) => {
    const { id } = req.params;
    const { imageBase64, questionIndex } = req.body;

    const VISION_KEY = process.env.GOOGLE_VISION_API_KEY;
    if (!VISION_KEY) {
      return res.json({ success: true, emotion: null, reason: "vision_api_not_configured" });
    }
    if (!imageBase64) {
      return res.status(400).json({ success: false, error: "imageBase64 required" });
    }
    // Không gửi ảnh khuôn mặt sang Google Vision khi user chưa đồng ý camera (xem consent.camera).
    const consentUser = await User.findById(req.userId).select("consent").lean();
    if (!consentUser?.consent?.camera?.acceptedAt) {
      return res.json({ success: true, emotion: null, reason: "no_camera_consent" });
    }

    try {
      const visionRes = await fetch(
        `https://vision.googleapis.com/v1/images:annotate?key=${VISION_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requests: [{
              image:    { content: imageBase64 },
              features: [{ type: "FACE_DETECTION", maxResults: 1 }],
            }],
          }),
        }
      );
      const data = await visionRes.json();
      const face = data.responses?.[0]?.faceAnnotations?.[0];

      if (!face) return res.json({ success: true, emotion: null });

      const L = { VERY_UNLIKELY: 1, UNLIKELY: 2, POSSIBLE: 3, LIKELY: 4, VERY_LIKELY: 5 };
      const emotion = {
        joy:           L[face.joyLikelihood]      ?? 1,
        sorrow:        L[face.sorrowLikelihood]   ?? 1,
        anger:         L[face.angerLikelihood]    ?? 1,
        surprise:      L[face.surpriseLikelihood] ?? 1,
        headPanAngle:  face.panAngle   ?? 0,
        headTiltAngle: face.tiltAngle  ?? 0,
        lightingOk:    !["LIKELY", "VERY_LIKELY"].includes(face.underExposedLikelihood),
      };

      // Persist emotion into session answer — atomic $set để không race với updateAnswer PATCH.
      // Nếu answer cho questionIndex chưa tồn tại (PATCH chưa kịp ghi), updateOne bỏ qua
      // một cách im lặng; emotion vẫn được trả về FE và lưu qua backup trong completeSession.
      if (typeof questionIndex === "number" && questionIndex >= 0) {
        await InterviewSession.updateOne(
          { _id: id, userId: req.userId, "answers.questionIndex": questionIndex },
          { $set: { "answers.$.behavioralData.emotion": emotion } },
        ).catch(() => {}); // fire-and-forget: không block response nếu DB lỗi
      }

      logger.info("analyze_face_ok", { userId: req.userId, sessionId: id, questionIndex, joy: emotion.joy });
      res.json({ success: true, emotion });
    } catch (err) {
      logger.warn("analyze_face_failed", { sessionId: id, error: err.message });
      res.json({ success: true, emotion: null });
    }
  },
};
