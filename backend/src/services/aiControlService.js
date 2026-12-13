/**
 * Trang "Kiểm soát AI" của Platform Moderator (đề xuất bd, REQ PM-06).
 *
 * Mỗi điểm AI trong `config/aiTouchpoints.js` một dòng: AI làm gì, cổng con người, bản prompt đang chạy và ai
 * bật, số lượt và chi phí trong `days` ngày (CostEvent theo `metadata.name` / `kind`), việc đang chờ người,
 * tỉ lệ kết quả AI bị người sửa hoặc từ chối. Chỉ đọc; số liệu lấy thẳng DB, không cache.
 */
import { CostEvent } from "../models/CostEvent.js";
import { ModerationItem, SESSION_REVIEW_ITEM_TYPE, CV_ANALYSIS_REPORT_ITEM_TYPE } from "../models/ModerationItem.js";
import { QuestionBank } from "../models/QuestionBank.js";
import { CompanyRubric } from "../models/CompanyRubric.js";
import { Course } from "../models/Course.js";
import { CVAnalysis, CV_ANALYSIS_DONE_FILTER } from "../models/CVAnalysis.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { AIImprovementProposal } from "../models/AIImprovementProposal.js";
import { AI_TOUCHPOINTS } from "../config/aiTouchpoints.js";
import { listPromptHistory } from "./promptGovernanceService.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN = { $in: ["open", "in_review"] };

const ratio = (part, whole) => (whole > 0 ? Math.round((part / whole) * 10000) / 10000 : null);
const correction = (corrected, sample) => ({ corrected, sample, rate: ratio(corrected, sample) });

/** Số lượt + chi phí theo (kind, metadata.name) trong khoảng. */
async function costRows(since) {
  return CostEvent.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $group: { _id: { kind: "$kind", name: "$metadata.name" }, runs: { $sum: 1 }, costUsd: { $sum: "$costUsd" } } },
  ]);
}

export function usageFor(touchpoint, rows) {
  const names = new Set(touchpoint.traceNames ?? []);
  const kinds = new Set(touchpoint.costKinds ?? []);
  let runs = 0;
  let costUsd = 0;
  for (const r of rows) {
    if (names.has(r._id?.name) || kinds.has(r._id?.kind)) {
      runs += r.runs;
      costUsd += r.costUsd ?? 0;
    }
  }
  return { runs, costUsd: Math.round(costUsd * 10000) / 10000 };
}

// ── Việc chờ người và tỉ lệ bị sửa, từng điểm AI ─────────────────────────────────────────────

/** Buổi đã chốt trong khoảng: câu có điểm chốt khác điểm AI nháp (cùng cách đếm với Quality Dashboard). */
async function evaluationCorrection(since) {
  const sessions = await InterviewSession.find(
    { evaluationStatus: "finalized", "finalEvaluation.finalizedAt": { $gte: since } },
    { "aiDraftEvaluation.perQuestion.questionIndex": 1, "aiDraftEvaluation.perQuestion.overall5": 1, "finalEvaluation.perQuestion": 1 },
  ).lean();
  let sample = 0;
  let corrected = 0;
  for (const s of sessions) {
    const ai = new Map((s.aiDraftEvaluation?.perQuestion ?? []).map((q) => [q.questionIndex, Number(q.overall5)]));
    for (const f of s.finalEvaluation?.perQuestion ?? []) {
      if (f.responseStatus === "no_response" || !Number.isFinite(ai.get(f.questionIndex))) continue;
      sample += 1;
      if (Math.round(ai.get(f.questionIndex)) !== Math.round(Number(f.overall5))) corrected += 1;
    }
  }
  return correction(corrected, sample);
}

/** Câu AI sinh đã có quyết định trong khoảng: bị từ chối / khai tử, hoặc phải sửa rồi mới duyệt. */
async function generatedQuestionCorrection(since, { versionPrefix, orgScope }) {
  const base = {
    ...orgScope,
    "generatedBy.promptVersion": { $regex: `^${versionPrefix}-` },
    updatedAt: { $gte: since },
  };
  const [approved, edited, rejected] = await Promise.all([
    QuestionBank.countDocuments({ ...base, status: "approved" }),
    QuestionBank.countDocuments({ ...base, status: "approved", "revisions.0": { $exists: true } }),
    QuestionBank.countDocuments({ ...base, status: { $in: ["rejected", "deprecated"] } }),
  ]);
  return correction(edited + rejected, approved + rejected);
}

async function proposalCorrection(since) {
  const [approved, rejected] = await Promise.all([
    AIImprovementProposal.countDocuments({ status: { $in: ["approved", "rolled_back"] }, "review.at": { $gte: since } }),
    AIImprovementProposal.countDocuments({ status: "rejected", "review.at": { $gte: since } }),
  ]);
  return correction(rejected, approved + rejected);
}

async function cvReportCorrection(since) {
  const [confirmed, analyses] = await Promise.all([
    ModerationItem.countDocuments({ type: CV_ANALYSIS_REPORT_ITEM_TYPE, "resolution.action": "confirm_ai_error", "resolution.at": { $gte: since } }),
    CVAnalysis.countDocuments({ ...CV_ANALYSIS_DONE_FILTER, createdAt: { $gte: since } }),
  ]);
  return correction(confirmed, analyses);
}

/** { pending, pendingLabel, correction } theo từng điểm AI. Thiếu key → không có số đo. */
const METRICS = {
  interview_evaluation: async (since) => ({
    pending: await ModerationItem.countDocuments({ type: SESSION_REVIEW_ITEM_TYPE, status: OPEN }),
    pendingLabel: "buổi chờ chốt",
    correction: await evaluationCorrection(since),
  }),
  bank_question_gen: async (since) => ({
    pending: await QuestionBank.countDocuments({ orgId: null, status: "pending_review" }),
    pendingLabel: "câu chờ duyệt",
    correction: await generatedQuestionCorrection(since, { versionPrefix: "bankq", orgScope: { orgId: null } }),
  }),
  company_question_gen: async (since) => ({
    pending: await QuestionBank.countDocuments({ orgId: { $ne: null }, status: "pending_platform_review" }),
    pendingLabel: "câu chờ duyệt tầng hai",
    correction: await generatedQuestionCorrection(since, { versionPrefix: "companyq", orgScope: { orgId: { $ne: null } } }),
  }),
  rubric_review: async () => ({
    pending: await CompanyRubric.countDocuments({ status: "pending_review" }),
    pendingLabel: "rubric chờ duyệt",
  }),
  course_prescreen: async () => ({
    pending: await Course.countDocuments({ status: { $in: ["pending_review", "pending_update"] } }),
    pendingLabel: "khóa chờ duyệt",
  }),
  ai_improvement: async (since) => ({
    pending: await AIImprovementProposal.countDocuments({ status: "proposed" }),
    pendingLabel: "đề xuất chờ duyệt",
    correction: await proposalCorrection(since),
  }),
  cv_analysis: async (since) => ({
    pending: await ModerationItem.countDocuments({ type: CV_ANALYSIS_REPORT_ITEM_TYPE, status: OPEN }),
    pendingLabel: "báo cáo chờ xử lý",
    correction: await cvReportCorrection(since),
  }),
};

/** Lượt phân tích CV (Python không ghi CostEvent) và bản prompt Python gần nhất. */
async function cvAnalysisUsage(since) {
  const [runs, latest, versions] = await Promise.all([
    CVAnalysis.countDocuments({ ...CV_ANALYSIS_DONE_FILTER, createdAt: { $gte: since } }),
    CVAnalysis.findOne({ "meta.promptVersion": { $nin: [null, ""] } }).sort({ createdAt: -1 }).select("meta.promptVersion createdAt").lean(),
    CVAnalysis.aggregate([
      { $match: { createdAt: { $gte: since }, "meta.promptVersion": { $nin: [null, ""] } } },
      { $group: { _id: "$meta.promptVersion", runs: { $sum: 1 }, firstAt: { $min: "$createdAt" }, lastAt: { $max: "$createdAt" } } },
      { $sort: { lastAt: -1 } },
    ]),
  ]);
  return {
    runs,
    promptVersion: latest?.meta?.promptVersion ?? null,
    promptVersionSeenAt: latest?.createdAt ?? null,
    promptVersions: versions.map((v) => ({ version: v._id, runs: v.runs, firstAt: v.firstAt, lastAt: v.lastAt })),
  };
}

/**
 * GET /api/moderator/ai-control?days=30
 * @returns {{ ok: true, days: number, since: string, touchpoints: object[], totals: object, prompts: object[] }}
 */
export async function getAiControlOverview({ days = 30 } = {}, { now = new Date() } = {}) {
  const since = new Date(now.getTime() - days * DAY_MS);
  const [rows, history, cv] = await Promise.all([costRows(since), listPromptHistory(), cvAnalysisUsage(since)]);
  const promptByKey = new Map(history.prompts.map((p) => [p.key, p]));

  const touchpoints = await Promise.all(
    AI_TOUCHPOINTS.map(async (t) => {
      const metrics = METRICS[t.key] ? await METRICS[t.key](since) : {};
      const usage = t.key === "cv_analysis" ? { runs: cv.runs, costUsd: null } : usageFor(t, rows);
      const prompts = (t.promptKeys ?? []).map((k) => promptByKey.get(k)).filter(Boolean).map((p) => ({
        key: p.key,
        label: p.label,
        runningVersion: p.runningVersion,
        runningSource: p.runningSource,
        exampleCount: p.exampleCount,
        lastActivation: p.lastActivation,
        outsideReviewCount: p.outsideReviewCount,
      }));
      return {
        key: t.key,
        name: t.name,
        does: t.does,
        gate: t.gate,
        link: t.link,
        correctionLabel: t.correctionLabel ?? null,
        prompts,
        ...(t.key === "cv_analysis" && {
          externalPrompt: { version: cv.promptVersion, seenAt: cv.promptVersionSeenAt, versions: cv.promptVersions },
        }),
        usage,
        pending: metrics.pending ?? null,
        pendingLabel: metrics.pendingLabel ?? null,
        correction: metrics.correction ?? null,
      };
    }),
  );

  const totals = {
    runs: touchpoints.reduce((s, t) => s + (t.usage.runs ?? 0), 0),
    costUsd: Math.round(touchpoints.reduce((s, t) => s + (t.usage.costUsd ?? 0), 0) * 10000) / 10000,
    pending: touchpoints.reduce((s, t) => s + (t.pending ?? 0), 0),
    ungated: touchpoints.filter((t) => t.gate.type === "none").length,
    outsideReviewActivations: history.outsideReviewTotal,
  };
  return { ok: true, days, since: since.toISOString(), touchpoints, totals };
}
