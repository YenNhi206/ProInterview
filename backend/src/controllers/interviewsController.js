import mongoose from "mongoose";
import { InterviewSession, EXCLUDE_ABANDONED_SESSIONS } from "../models/InterviewSession.js";
import { Report, AI_REPORT_TARGET_TYPES } from "../models/Report.js";
import { MentorKnowledge } from "../models/MentorKnowledge.js";
import { User } from "../models/User.js";
import {
  generateQuestionsFromText,
  computeCoverage,
  extractPDFText,
  evaluateTranscripts,
} from "../services/interviewQuestionService.js";
import { resolveTopCompetencies } from "../services/competencyFramework.js";
import { BASELINE_QUESTIONS } from "../config/baselineQuestions.js";
import { scheduleCompetencyRecompute } from "../services/competencyProfileService.js";
import { logger } from "../config/logger.js";
import { syncPlanExpiry } from "../services/plansService.js";
import { harvest as harvestQuestions, applyDeprecationPolicy, toSessionQuestion } from "../services/questionBankService.js";
import { selectCompanyQuestionsForSession } from "../services/companyInterviewQuestionService.js";
import { roleCategoryKeysForInterviewRole, getRoleCategory, roleCategoryName } from "../services/roleCategories.js";
import { InterviewScript } from "../models/InterviewScript.js";
import { RoleSkillProfile } from "../models/RoleSkillProfile.js";
import { upsertIncompleteEvaluationItem } from "../services/moderationQueueService.js";
import { Sentry, isSentryEnabled } from "../config/sentry.js";
import { prepareInterviewSession } from "../services/interviewPlanService.js";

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

  const session = await InterviewSession.create({
    userId,
    hrGender,
    questionsAllowed: questions.length,
    status: "in_progress",
    planAtTime: user.plan,
    quotaCharge: { resetAt: user.quota?.resetAt ?? null },
    questions,
    plan,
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
  "status inferredRole hrGender createdAt completedAt totalDurationSeconds feedbackGeneratedAt feedback.overallScore feedback.generalComment";
/** Trường chỉ đọc để tính `historyScoreOf`, bỏ khỏi response. */
const SESSION_LIST_SCORE_FIELDS =
  "questions.source feedback.perQuestion.questionIndex feedback.perQuestion.overall5 feedback.perQuestion.score answers.questionIndex answers.moderatorOverride.overall";

/** Gói Pro còn hạn (cùng điều kiện chặn sinh câu follow-up). */
function isProUser(user) {
  return ["starter_pro", "elite_pro"].includes(user?.plan) &&
    (!user?.planExpiresAt || new Date(user.planExpiresAt) > new Date());
}

/**
 * Câu follow-up LLM đã sinh của buổi (JB-06 sửa (1)). Session mới đánh `source`; session cũ (trước JB-06,
 * không có câu doanh nghiệp) thì follow-up là mọi câu sau 3 câu baseline.
 */
function followUpQuestionsOf(session) {
  const questions = session.questions ?? [];
  const tagged = questions.filter((q) => q.source === "llm_followup");
  if (tagged.length || questions.some((q) => q.source)) return tagged;
  return session.companyQuestions?.length ? [] : questions.slice(3);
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

// ── Accumulation helper ───────────────────────────────────────────────────────
/**
 * Lấy few-shot examples từ MongoDB: câu hỏi chất lượng cao từ sessions cùng role/competency.
 * Trả về mảng string câu hỏi — inject vào LLM prompt để "học" từ data thực tế.
 * Ban đầu trả [] (chưa có data), tự cải thiện khi user dùng nhiều.
 */
async function getFewShotExamples(roleCategory, competencyIds, limit = 3) {
  try {
    // ── Nguồn 1: AI sessions đã hoàn thành (behavior questions chất lượng cao) ──
    const sessions = await InterviewSession.find({
      "competencyProfile.roleCategory": roleCategory,
      "competencyProfile.competencyIds": { $in: competencyIds },
      status: "completed",
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .select("questions competencyProfile")
      .lean();

    const candidates = sessions
      .flatMap(s => s.questions ?? [])
      .filter(q =>
        q.layer === "behavior" &&
        q.question?.length > 20 &&
        competencyIds.includes(q.competencyId)
      );

    const seen = new Set();
    const aiExamples = candidates
      .filter(q => {
        const key = q.question.slice(0, 40);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, limit)
      .map(q =>
        `[${q.competencyName || q.competencyId}] ${q.question}` +
        (q.ddiKeyActionTargeted ? ` (DDI: ${q.ddiKeyActionTargeted})` : "")
      );

    // ── Nguồn 2: Mentor knowledge (chuyên gia thật — trọng số cao hơn) ──────────
    // Guard: bỏ qua khi roleCategory rỗng — $regex:"" sẽ match toàn bộ collection
    const roleKey = roleCategory.trim().slice(0, 20);
    let mentorDocs = [];
    if (roleKey) {
      mentorDocs = await MentorKnowledge.find({
        $or: [
          { menteeRole: { $regex: roleKey, $options: "i" } },
          { field:      { $regex: roleKey, $options: "i" } },
        ],
        "questionsAsked.0": { $exists: true }, // chỉ lấy docs có ít nhất 1 câu hỏi
      })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();
    }

    const mentorExamples = mentorDocs
      .flatMap(mk => [
        ...mk.questionsAsked.slice(0, 2).map(q => `[MENTOR_INSIGHT: ${mk.menteeRole || mk.field}] ${q}`),
        ...mk.keyInsights.slice(0, 1).map(i => `[MENTOR_ADVICE] ${i}`),
      ])
      .slice(0, limit);

    // Mentor examples ưu tiên đầu danh sách — inject trước AI examples
    const examples = [...mentorExamples, ...aiExamples].slice(0, limit * 2);

    logger.info("few_shot_examples_fetched", {
      roleCategory,
      competencyIds,
      aiCount:     aiExamples.length,
      mentorCount: mentorExamples.length,
      total:       examples.length,
    });

    return examples;
  } catch {
    return [];
  }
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
   * POST /api/interviews/sessions — Tạo buổi phỏng vấn mới.
   * IV-08: có `roleCategory` → buổi theo kịch bản (plan builder, chỉ câu đã duyệt). Không có → buổi cũ 3 câu
   * baseline (gỡ ở IV-09). Cả hai luồng **không nhận câu hỏi từ body**: câu do server chọn.
   */
  createSession: async (req, res) => {
    if (req.body?.roleCategory !== undefined) return createPlannedSession(req, res);
    try {
      const {
        hrGender = "female", competencyProfile, questions, inferredRole, inferredSeniority, coverageScore,
        cvText = "", jdText = "", position = "", field = "", jobPostId = null,
      } = req.body;
      const userId = req.userId;

      // JB-06: kiểm định dạng trước khi trừ lượt; job đóng / không có câu hợp lệ thì buổi chạy như cũ.
      if (jobPostId && !mongoose.isValidObjectId(jobPostId)) {
        return res.status(400).json({ success: false, error: "Mã tin tuyển dụng không hợp lệ." });
      }

      await syncPlanExpiry(userId);

      // Atomic quota check+increment: ngăn race condition khi 2 request đồng thời
      // $expr cho phép so sánh 2 field trong cùng document trong một atomic op
      const userForQuota = await User.findOneAndUpdate(
        { _id: userId, $expr: { $lt: ["$quota.interviewUsed", "$quota.interviewLimit"] } },
        { $inc: { "quota.interviewUsed": 1 } },
        { new: false },
      );
      // findOneAndUpdate trả null → không match: user không tồn tại hoặc hết quota
      if (!userForQuota) {
        const userCheck = await User.findById(userId).lean();
        if (!userCheck) return res.status(404).json({ success: false, error: "Không tìm thấy người dùng." });
        return res.status(403).json({ success: false, error: "Bạn đã hết lượt phỏng vấn thử miễn phí." });
      }
      const user = userForQuota;

      // Baseline-question flow không gọi LLM trước khi tạo session → competencyProfile sẽ trống
      // cho user free (không bao giờ trigger follow-up generation). Tính trước bằng keyword
      // matching (zero LLM cost) để few-shot accumulation + admin analytics vẫn có data cho
      // mọi user, không chỉ Pro user đã sinh được follow-up questions.
      let resolvedProfile = competencyProfile;
      if (!resolvedProfile && (cvText || jdText || position)) {
        const { roleCategory, competencyIds } = resolveTopCompetencies(position, field, cvText, jdText, 3);
        resolvedProfile = {
          roleCategory,
          competencyIds,
          competencyCoverage: competencyIds,
          detectedFromText: competencyIds,
          generatedAt: new Date().toISOString(),
        };
      }

      // JB-06: câu doanh nghiệp đi sau 3 câu baseline (chỉ buổi tạo kèm câu baseline từ FE).
      // Lỗi chọn câu không được chặn buổi phỏng vấn: log rồi chạy như cũ.
      // IV-08: body `questions` chỉ còn là cờ "buổi có câu baseline"; chữ và metadata câu lấy từ config, không
      // từ body (trước đây câu lạ do client gửi được lưu nguyên vào buổi).
      const baseQuestions = Array.isArray(questions) && questions.length
        ? BASELINE_QUESTIONS.map((q) => ({ ...q, source: "baseline", competencyId: q.competencyId ?? "" }))
        : [];
      let companyItems = [];
      if (baseQuestions.length) {
        try {
          companyItems = await selectCompanyQuestionsForSession({
            jobPostId,
            roleCategoryKeys: roleCategoryKeysForInterviewRole(resolvedProfile?.roleCategory),
          });
        } catch (err) {
          logger.error("company_questions_select_failed", { userId, jobPostId, error: err?.message });
        }
      }
      const companyQuestions = companyItems.map((item, i) => ({
        ...toSessionQuestion(item.question, baseQuestions.length + i),
        id: `company${i + 1}`,
        source: "company",
      }));

      // JB-06 sửa (2): buổi có câu doanh nghiệp được 5 câu (free) / 7 câu (Pro), không theo quota thường.
      const questionsAllowed = companyItems.length
        ? (isProUser(user) ? 7 : 5)
        : user.quota.interviewQuestionsAllowed || 3;

      // C-09 (đề xuất ax): buổi không qua LLM (3 baseline, gói free) lấy vị trí ứng viên đã nhập làm tên buổi,
      // giống fallback `inferred_role || position` khi sinh câu follow-up; follow-up không ghi đè khi đã có.
      const roleLabel = sessionRoleLabel(inferredRole, position);
      const session = await InterviewSession.create({
        userId,
        hrGender,
        questionsAllowed,
        status: "in_progress",
        planAtTime: user.plan,
        // BR-11: ghi kỳ quota đã trừ lượt (user là bản trước $inc) để job bỏ dở hoàn đúng kỳ.
        quotaCharge: { resetAt: user.quota?.resetAt ?? null },
        // Lưu competency data từ generate step (passed from frontend)
        ...(resolvedProfile    && { competencyProfile: resolvedProfile }),
        ...(baseQuestions.length && { questions: [...baseQuestions, ...companyQuestions] }),
        ...(companyItems.length && {
          companyQuestions: companyItems.map((item) => ({
            questionId: item.question._id,
            companyId: item.companyId,
            jobPostId: item.jobPostId,
            rubricId: item.rubricId,
          })),
        }),
        ...(roleLabel          && { inferredRole: roleLabel }),
        ...(inferredSeniority  && { inferredSeniority }),
        ...(coverageScore      && { coverageScore }),
      });

      if (companyItems.length) {
        logger.info("company_questions_inserted", {
          sessionId: String(session._id),
          companyId: String(companyItems[0].companyId),
          count: companyItems.length,
          byJob: Boolean(jobPostId),
        });
      }

      res.status(201).json({ success: true, session });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /** PATCH /api/interviews/sessions/:id — Cập nhật câu trả lời + behavioral data */
  updateAnswer: async (req, res) => {
    try {
      const { id } = req.params;
      const { questionIndex, questionText, transcript, durationSeconds, behavioralData, redFlags } = req.body;

      // Chỉ $set các field updateAnswer quản lý. KHÔNG ghi đè cả phần tử answers[i] — field do
      // luồng khác ghi (behavioralData.emotion từ analyzeFace, evaluationIncomplete,
      // moderatorOverride, …) phải được giữ nguyên. behavioralData set theo từng key con vì lý do đó.
      const managed = {
        ...(questionText !== undefined && { questionText }),
        ...(transcript !== undefined && { transcript }),
        ...(durationSeconds !== undefined && { durationSeconds }),
        ...(Array.isArray(redFlags) && redFlags.length > 0 && { redFlags }),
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
        return res.json({
          success: true,
          sessionId: session._id,
          status: "completed",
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
      // Feedback sẽ được tạo bởi /evaluate — không gán gì ở đây

      await session.save();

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
        const { questions, answers, feedback, ...rest } = s;
        const { perQuestion, ...feedbackSummary } = feedback ?? {};
        return { ...rest, feedback: feedbackSummary, ...historyScoreOf(s, isPro) };
      });
      res.json({ success: true, list });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /** GET /api/interviews/sessions/:id — Chi tiết 1 phiên */
  getById: async (req, res) => {
    try {
      const session = await InterviewSession.findOne({ _id: req.params.id, userId: req.userId });
      if (!session) return res.status(404).json({ success: false, error: "Không tìm thấy" });
      res.json({ success: true, session });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /**
   * POST /api/interviews/generate-questions
   * Body: { cvText?, jdText?, position?, field?, level? }
   *
   * Flow:
   *  1. getFewShotExamples — query MongoDB (trả [] nếu chưa có data)
   *  2. generateQuestionsFromText — SHRM/DDI competency-grounded generation
   *  3. Trả về questions + competencyProfile (frontend lưu sessionStorage để attach vào session)
   *
   * Không còn được Interview.jsx gọi từ sau khi chuyển sang flow 3 baseline + 2 follow-up
   * (xem generateFollowUpQuestions dưới). Giữ lại làm rollback path — xoá sau khi flow mới ổn định.
   */
  generateQuestions: async (req, res) => {
    try {
      const { cvText = "", jdText = "", position = "", field = "", level = "" } = req.body;

      // Quota pre-check BEFORE calling LLM — prevents token waste when user has no quota left.
      // createSession also checks quota, but that runs after the LLM call. Checking here ensures
      // we never consume expensive LLM tokens for a request that will be rejected at session creation.
      await syncPlanExpiry(req.userId);
      const userForQuota = await User.findById(req.userId).select("quota").lean();
      if (!userForQuota) {
        return res.status(404).json({ success: false, error: "Người dùng không tồn tại" });
      }
      if (userForQuota.quota.interviewUsed >= userForQuota.quota.interviewLimit) {
        return res.status(403).json({ success: false, error: "quota_exceeded", message: "Bạn đã hết lượt phỏng vấn thử. Vui lòng nâng cấp gói." });
      }

      logger.info("generate_questions_start", { userId: req.userId, position, field, cvTextLen: cvText.length });

      // Layer 3: Accumulation — lấy few-shot từ MongoDB (sẽ giàu dần theo thời gian)
      // Detect role sơ bộ để query đúng collection
      const { resolveTopCompetencies } = await import("../services/competencyFramework.js");
      const { roleCategory, competencyIds: preIds } = resolveTopCompetencies(position, field, cvText, jdText, 4);
      const fewShotExamples = await getFewShotExamples(roleCategory, preIds);

      if (fewShotExamples.length > 0) {
        logger.info("generate_questions_fewshot", { userId: req.userId, count: fewShotExamples.length });
      }

      // Layer 1+2: SHRM/DDI grounded generation
      const result = await generateQuestionsFromText({
        cvText, jdText, position, field, level, fewShotExamples,
        userId: req.userId,
        sessionId: null, // session created after question generation
      });

      const combined = `${cvText} ${jdText}`;
      const coverage = computeCoverage(result.questions, combined);

      // Fallback: nếu pre-LLM keyword matching không detect được competencies (thường xảy ra
      // khi user dùng form-only, không có CV/JD text), reconstruct từ questions LLM đã sinh.
      // Đảm bảo competencyProfile luôn có data để few-shot accumulation hoạt động.
      const profile = result.competencyProfile;
      if (!profile.competencyIds?.length && result.questions?.length) {
        const uniqueIds   = [...new Set(result.questions.map((q) => q.competencyId).filter(Boolean))];
        const uniqueNames = [...new Set(result.questions.map((q) => q.competencyName).filter(Boolean))];
        profile.competencyIds      = uniqueIds;
        profile.competencyCoverage = uniqueNames;
        profile.roleCategory       = profile.roleCategory || result.inferredRole || position || field || "general";
        profile.generatedAt        = profile.generatedAt  || new Date().toISOString();
      }

      logger.info("generate_questions_ok", {
        userId:       req.userId,
        questionCount: result.questions.length,
        inferredRole:  result.inferredRole,
        competencies:  profile.competencyIds.join(","),
        fewShotCount:  fewShotExamples.length,
      });

      res.json({
        success: true,
        questions:         result.questions,
        inferredRole:      result.inferredRole,
        inferredSeniority: result.inferredSeniority,
        competencyProfile: profile,
        coverageScore:     coverage,
      });
    } catch (error) {
      logger.error("generate_questions_failed", { userId: req.userId, error: error.message });
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /**
   * POST /api/interviews/sessions/:id/generate-followup-questions
   * Body: { cvText?, jdText?, position?, field?, level?, baselineAnswers: [{questionIndex, transcript}] }
   *
   * Sinh 2 câu hỏi cá nhân hóa GIỮA buổi phỏng vấn — dựa trên CV/JD + câu trả lời thật của
   * ứng viên cho 3 câu baseline (đào sâu vào điều ứng viên vừa nói, không chỉ CV facts chung).
   * Chỉ Pro user gọi tới đây (free user bị chặn ở UpgradeModal trước khi tới bước này) — đây
   * chính là cost-win của refactor: free user không tốn LLM/D-ID nào cho 2 câu này nữa.
   */
  generateFollowUpQuestions: async (req, res) => {
    try {
      const { id } = req.params;

      // Backend guard: chỉ Pro user được sinh câu hỏi cá nhân hóa (FE chặn bằng UpgradeModal
      // nhưng không đủ — user có thể gọi API trực tiếp để tốn LLM/D-ID credit của hệ thống).
      await syncPlanExpiry(req.userId);
      const userForPlan = await User.findById(req.userId).select("plan planExpiresAt").lean();
      if (!userForPlan) {
        return res.status(404).json({ success: false, error: "Người dùng không tồn tại." });
      }
      if (!isProUser(userForPlan)) {
        return res.status(403).json({
          success: false,
          error: "Tính năng câu hỏi cá nhân hóa chỉ dành cho gói Pro. Vui lòng nâng cấp tài khoản.",
        });
      }

      const session = await InterviewSession.findOne({ _id: id, userId: req.userId, status: "in_progress" });
      if (!session) {
        return res.status(404).json({ success: false, error: "Phiên phỏng vấn không tồn tại hoặc đã kết thúc" });
      }
      // IV-08: buổi theo kịch bản đã đủ câu từ lúc tạo, không sinh thêm câu bằng LLM (IV-09 gỡ hẳn endpoint).
      if (session.plan) {
        return res.status(409).json({ success: false, error: "Buổi phỏng vấn theo kịch bản không sinh thêm câu hỏi." });
      }

      // Idempotency: double-click / retry / back-forward-cache replay → trả lại kết quả đã có,
      // không gọi LLM lại lần thứ 2. JB-06 sửa (1): xét câu follow-up thực tế, không đếm "đủ 5 câu"
      // (buổi có câu doanh nghiệp đã có 5 câu từ đầu nhưng chưa có follow-up).
      const existingFollowUps = followUpQuestionsOf(session);
      if (existingFollowUps.length) {
        return res.json({ success: true, questions: existingFollowUps, alreadyGenerated: true });
      }

      const { cvText = "", jdText = "", position = "", field = "", level = "", baselineAnswers = [] } = req.body;

      const priorQA = session.questions.slice(0, 3).map((q, i) => ({
        question: q.question,
        transcript: baselineAnswers.find((a) => a.questionIndex === i)?.transcript ?? "",
      }));

      const { roleCategory, competencyIds } = resolveTopCompetencies(position, field, cvText, jdText, 2);
      const fewShotExamples = await getFewShotExamples(roleCategory, competencyIds);

      logger.info("generate_followup_start", { userId: req.userId, sessionId: id });

      const genArgs = {
        cvText, jdText, position, field, level, fewShotExamples, priorQA,
        userId: req.userId,
        sessionId: id,
      };
      const result = await generateQuestionsFromText({ ...genArgs, questionCount: 2 });
      let followUps = result.questions.map((q) => ({ ...q, promptVersion: result.promptVersion, source: "llm_followup" }));

      // Chính sách #2 (spec S1): câu deprecated không được phục vụ lại. Lỗi bank → giữ câu LLM.
      try {
        const policy = await applyDeprecationPolicy(followUps, {
          excludeTexts: session.questions.map((q) => q.question),
          regenerate: async (count) => {
            const again = await generateQuestionsFromText({ ...genArgs, questionCount: count });
            return again.questions.map((q) => ({ ...q, promptVersion: again.promptVersion, source: "llm_followup" }));
          },
        });
        followUps = policy.questions;
        if (policy.replaced || policy.regenerated || policy.fallback) {
          logger.info("followup_deprecated_replaced", { sessionId: id, ...policy, questions: undefined });
        }
      } catch (err) {
        reportBankError("question_bank_policy_failed", err, id);
      }

      // Harvest vào QuestionBank (pending_review) — post-hoc, KHÔNG được làm hỏng phỏng vấn.
      try {
        const bankIds = await harvestQuestions(followUps, {
          sessionId: id, model: result.model, promptVersion: result.promptVersion,
        });
        followUps = followUps.map((q, i) => ({ ...q, questionBankId: q.questionBankId ?? bankIds[i] ?? null }));
      } catch (err) {
        reportBankError("question_bank_harvest_failed", err, id);
      }

      // Câu thay thế từ ngân hàng (chính sách deprecated) cũng là follow-up của buổi.
      session.questions.push(...followUps.map((q) => ({ ...q, source: "llm_followup" })));
      if (!session.competencyProfile?.competencyIds?.length) {
        session.competencyProfile = result.competencyProfile;
      }
      if (!session.inferredRole && result.inferredRole) {
        session.inferredRole = result.inferredRole;
      }
      await session.save();

      logger.info("generate_followup_ok", { userId: req.userId, sessionId: id, questionCount: followUps.length });

      res.json({ success: true, questions: followUpQuestionsOf(session) });
    } catch (error) {
      logger.error("generate_followup_failed", { userId: req.userId, sessionId: req.params.id, error: error.message });

      // Provider AI quá tải/rate-limit không phải bug server: trả 503 + thông điệp tiếng Việt để
      // InterviewRoom hiện đúng lý do và mời thử lại, thay vì "Lỗi 500" vô nghĩa với ứng viên.
      if (error.llmStatus) {
        const retryAfterSeconds = Math.ceil((error.retryAfterMs ?? 30_000) / 1000);
        res.setHeader("Retry-After", retryAfterSeconds);
        return res.status(503).json({
          success: false,
          code:    error.code ?? "llm_unavailable",
          error:   error.code === "llm_rate_limited"
            ? "Hệ thống AI đang quá tải. Vui lòng đợi vài giây rồi thử lại."
            : "Không tạo được câu hỏi cá nhân hóa lúc này. Vui lòng thử lại.",
          retryAfterSeconds,
        });
      }

      res.status(500).json({ success: false, error: error.message });
    }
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

      // Idempotent: return cached feedback if already evaluated (skip LLM call)
      if (session.feedbackGeneratedAt && session.feedback?.perQuestion?.length > 0) {
        // JB-07: chấm bù rubric cho câu doanh nghiệp chưa chấm (session cũ / lần trước LLM lỗi).
        await scoreMissingRubricsWithClaim(session, { userId: req.userId }).catch((err) =>
          logger.error("rubric_scoring_backfill_failed", { sessionId: id, error: err?.message }),
        );
        const rubricByQ = await rubricFeedbackByQuestion(session);
        const openReports = await openReportTypesBySession(session);
        const cachedBehavioralPerQuestion = session.answers.map((a) => ({
          questionIndex: a.questionIndex,
          behavioralData: a.behavioralData ?? null,
          redFlags: a.redFlags ?? [],
        }));
        return res.json({
          success:        true,
          evaluation: {
            overallComment: session.feedback.generalComment ?? "",
            perQuestion: session.feedback.perQuestion.map(q => ({
              questionIndex: q.questionIndex,
              overall:       q.overall5 ?? (q.score / 20),
              scores:        q.scores ?? { clarity: 0, structure: 0, relevance: 0, credibility: 0 },
              shrmLevel:     SHRM_LEVELS.includes(q.shrmLevel) ? q.shrmLevel : "", // AI-13: không gán "proficient"
              strengths:     q.strengths ?? [],
              improvements:  q.improvements ?? [],
              suggestion:    q.suggestion ?? "",
              ...moderationFieldsFor(session, q.questionIndex, openReports),
              ...rubricByQ.get(q.questionIndex),
            })),
          },
          overallScore:   session.feedback.overallScore,
          generalComment: session.feedback.generalComment,
          inferredRole:   session.inferredRole,
          totalDurationSeconds: session.totalDurationSeconds,
          behavioralSummary:      session.behavioralSummary ?? null,
          behavioralPerQuestion:  cachedBehavioralPerQuestion,
          freeQuestionCount:      freeQuestionCountOf(session),
        });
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
      let questionsToUse = session.questions;
      if (!questionsToUse?.length) {
        if (answersToEval.some(a => a.questionText)) {
          questionsToUse = answersToEval.map((a, i) => ({
            question:        a.questionText || `Câu hỏi ${i + 1}`,
            layer:           "behavior",
            competencyName:  "Năng lực tổng quát",
          }));
        } else {
          return res.status(400).json({ success: false, error: "Phiên không có câu hỏi" });
        }
      }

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
      const BADGE_MAP = { excellent: "Xuất sắc", proficient: "Tốt", developing: "Cần cải thiện" };
      session.feedback = {
        overallScore:   Math.round(
          evalResult.perQuestion.reduce((s, q) => s + q.overall, 0)
          / (evalResult.perQuestion.length || 1) * 20
        ),
        generalComment: evalResult.overallComment,
        perQuestion: evalResult.perQuestion.map(q => ({
          questionIndex: q.questionIndex,
          score:         Math.round(q.overall * 20),
          badge:         BADGE_MAP[q.shrmLevel], // AI-13: thiếu mức SHRM thì không gắn nhãn "Tốt"
          strengths:     q.strengths,
          improvements:  q.improvements,
          scores:        q.scores,
          shrmLevel:     q.shrmLevel,
          suggestion:    q.suggestion,
          overall5:      q.overall,
        })),
        isLockedForFree: false,
        promptVersion:   evalResult.promptVersion ?? "",
      };
      session.feedbackGeneratedAt = new Date();
      if (!session.questions?.length && questionsToUse?.length) {
        session.questions = questionsToUse;
      }
      // Cờ "chấm thiếu tiêu chí" lưu trên answers[i] (spec S1 §1.4); câu không có answer thì thêm entry.
      for (const q of evalResult.perQuestion) {
        let answer = session.answers.find((a) => a.questionIndex === q.questionIndex);
        if (!answer && q.evaluationIncomplete) {
          session.answers.push({ questionIndex: q.questionIndex, transcript: "" });
          answer = session.answers[session.answers.length - 1];
        }
        if (!answer) continue;
        answer.evaluationIncomplete = Boolean(q.evaluationIncomplete);
        answer.incompleteFields = q.incompleteFields ?? [];
      }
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

      // Build per-question behavioral lookup
      const behavioralPerQuestion = session.answers.map((a) => ({
        questionIndex: a.questionIndex,
        behavioralData: a.behavioralData ?? null,
        redFlags: a.redFlags ?? [],
      }));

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
        inferredRole:   session.inferredRole,
        totalDurationSeconds: session.totalDurationSeconds,
        behavioralSummary:      session.behavioralSummary ?? null,
        behavioralPerQuestion,
        freeQuestionCount:      freeQuestionCountOf(session),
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
