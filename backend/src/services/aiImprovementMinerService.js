/**
 * Đào đề xuất cải tiến AI từ quyết định của moderator (AI-03, REQ AIS-06, DESIGN.md mục 6).
 *
 * Nguồn: ModerationItem đã `resolved`.
 *   - `override_score` → target `evaluation` (prompt chấm điểm), nhóm theo năng lực của câu
 *     (`questions[i].competencyId`; câu baseline chưa có key thì `_general`).
 *   - `edit_question` / `deprecate_question` → target `question_gen` (prompt sinh câu follow-up),
 *     nhóm theo `roleCategory` của câu trong bank. Bỏ qua câu của công ty (`orgId`): nội dung công ty
 *     không được vào prompt chung (quyết định AI-18 chỉ cho dùng rubric ẩn danh, qua đường riêng).
 *
 * Nhóm có ≥ ngưỡng item chưa dùng (mặc định 5, `AI_IMPROVEMENT_MIN_EVIDENCE`) và chưa có đề xuất
 * `proposed` → tạo PromptVersion mới chưa bật (bản active + few-shot từ các ca lệch nhiều nhất) và
 * 1 `AIImprovementProposal` kind `few_shot`, rồi báo cho Platform Moderator.
 * Mỗi item chỉ làm bằng chứng một lần (unique index trên `evidence.moderationItemIds`).
 *
 * Nguồn thứ hai (AI-18): ví dụ neo từ rubric công ty đã duyệt, xem `rubricAnchorMinerService.js`.
 *
 * IV-14: buổi phỏng vấn đã chốt (`session_review`, `finalize_session`) cũng là bằng chứng cho target `evaluation`:
 * tách theo câu, chỉ tính câu có điểm chốt khác điểm AI nháp (làm tròn), bỏ câu không trả lời; đánh dấu đã dùng
 * theo cặp (item, câu) ở `evidence.sessionReviewKeys`.
 */
import { AIImprovementProposal } from "../models/AIImprovementProposal.js";
import { ModerationItem } from "../models/ModerationItem.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { QuestionBank } from "../models/QuestionBank.js";
import { PromptVersion } from "../models/PromptVersion.js";
import { User } from "../models/User.js";
import { EVALUATION_KEY } from "../prompts/evaluationPrompt.js";
import { QUESTION_GEN_KEY } from "../prompts/questionGenPrompt.js";
import { createVersion, getActivePrompt } from "./promptVersionService.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { logger } from "../config/logger.js";
import { MAX_VERSION_EXAMPLES, mergeFewShotExamples } from "../utils/fewShotMerge.js";
import { mineRubricAnchorProposals } from "./rubricAnchorMinerService.js";

export const DEFAULT_MIN_EVIDENCE = 5;
/** Số few-shot mới thêm vào mỗi đề xuất. */
export const NEW_EXAMPLES_PER_PROPOSAL = 3;
/** Trần tổng few-shot thường của một version (giữ các ví dụ mới nhất); ví dụ neo AI-18 không tính. */
export { MAX_VERSION_EXAMPLES };
export const GENERAL_GROUP = "_general";
const TEXT_LIMIT = 1200;

export function minEvidenceThreshold() {
  const n = Number.parseInt(process.env.AI_IMPROVEMENT_MIN_EVIDENCE ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_MIN_EVIDENCE;
}

const clip = (s) => {
  const text = String(s ?? "").trim();
  return text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT)}…` : text;
};
const round2 = (n) => Math.round(n * 100) / 100;

const consumedItemIds = () => AIImprovementProposal.distinct("evidence.moderationItemIds");
const consumedSessionReviewKeys = () => AIImprovementProposal.distinct("evidence.sessionReviewKeys");

/** Khóa bằng chứng của một câu trong buổi đã chốt. */
export const sessionReviewKey = (itemId, questionIndex) => `${itemId}:${questionIndex}`;

/**
 * Câu có điểm chốt khác điểm AI không: so điểm chốt (số nguyên 0–5) với điểm AI làm tròn. AI 3.6 → chốt 4
 * là moderator giữ nguyên, không phải sửa.
 */
export function finalDiffersFromAi(aiOverall, finalOverall) {
  if (!Number.isFinite(aiOverall) || !Number.isFinite(finalOverall)) return false;
  return Math.round(aiOverall) !== Math.round(finalOverall);
}

// ── Gom bằng chứng ────────────────────────────────────────────────────────────────────────────

/** override_score → [{ itemId, groupKey, example, delta }] */
async function collectEvaluationEvidence(consumed) {
  const items = await ModerationItem.find({
    status: "resolved",
    "resolution.action": "override_score",
    "refs.sessionId": { $ne: null },
    _id: { $nin: consumed },
  })
    .sort({ "resolution.at": 1, _id: 1 })
    .lean();
  if (!items.length) return [];

  const sessionIds = [...new Set(items.map((i) => String(i.refs.sessionId)))];
  const sessions = await InterviewSession.find({ _id: { $in: sessionIds } })
    .select("questions.competencyId questions.question answers.questionIndex answers.transcript answers.moderatorOverride")
    .lean();
  const byId = new Map(sessions.map((s) => [String(s._id), s]));

  const rows = [];
  for (const item of items) {
    const session = byId.get(String(item.refs.sessionId));
    const qi = item.refs.questionIndex;
    const answer = (session?.answers ?? []).find((a) => a.questionIndex === qi);
    const override = answer?.moderatorOverride;
    if (!override?.scores) continue; // chưa ghi được điểm chấm lại → không học được gì
    const question = session?.questions?.[qi];
    const aiOverall = Number(item.snapshot?.aiEvaluation?.overall);
    const delta = Number.isFinite(aiOverall) && Number.isFinite(override.overall) ? override.overall - aiOverall : null;
    const questionText = item.snapshot?.questionText || question?.question || "";
    const transcript = item.snapshot?.transcript || answer?.transcript || "";
    rows.push({
      itemId: item._id,
      groupKey: question?.competencyId || GENERAL_GROUP,
      delta,
      example: {
        input: `Câu hỏi: ${clip(questionText)}\nCâu trả lời: "${clip(transcript)}"`,
        output: JSON.stringify({
          scores: override.scores,
          overall: override.overall,
          shrm_level: override.shrmLevel ?? "",
        }),
        note: clip(override.note || item.resolution?.note || ""),
      },
    });
  }
  return rows;
}

/** IV-14: buổi đã chốt → [{ itemId, reviewKey, groupKey, example, delta }], mỗi câu bị sửa điểm một dòng. */
async function collectSessionReviewEvidence(consumedKeys) {
  const items = await ModerationItem.find({
    type: "session_review",
    status: "resolved",
    "resolution.action": "finalize_session",
    "refs.sessionId": { $ne: null },
  })
    .sort({ "resolution.at": 1, _id: 1 })
    .lean();
  if (!items.length) return [];
  const consumed = new Set(consumedKeys);

  const sessions = await InterviewSession.find({ _id: { $in: [...new Set(items.map((i) => String(i.refs.sessionId)))] } })
    .select("questions.competencyId questions.question answers.questionIndex answers.transcript answers.responseStatus aiDraftEvaluation.perQuestion finalEvaluation.perQuestion")
    .lean();
  const byId = new Map(sessions.map((s) => [String(s._id), s]));

  const rows = [];
  for (const item of items) {
    const session = byId.get(String(item.refs.sessionId));
    if (!session) continue;
    const draftByIndex = new Map((session.aiDraftEvaluation?.perQuestion ?? []).map((q) => [q.questionIndex, q]));
    for (const final of session.finalEvaluation?.perQuestion ?? []) {
      const qi = final.questionIndex;
      const reviewKey = sessionReviewKey(item._id, qi);
      if (consumed.has(reviewKey)) continue;
      const answer = (session.answers ?? []).find((a) => a.questionIndex === qi);
      const transcript = String(answer?.transcript ?? "").trim();
      // Câu không trả lời không dạy được gì cho prompt chấm.
      if (!transcript || answer?.responseStatus === "no_response") continue;
      const aiOverall = Number(draftByIndex.get(qi)?.overall5);
      const finalOverall = Number(final.overall5);
      if (!finalDiffersFromAi(aiOverall, finalOverall)) continue;
      const question = session.questions?.[qi];
      rows.push({
        itemId: item._id,
        reviewKey,
        groupKey: question?.competencyId || GENERAL_GROUP,
        delta: finalOverall - aiOverall,
        example: {
          input: `Câu hỏi: ${clip(question?.question)}\nCâu trả lời: "${clip(transcript)}"`,
          output: JSON.stringify({ overall: finalOverall, shrm_level: final.shrmLevel ?? "" }),
          note: clip(`Điểm chốt của chuyên gia (thang 0–5, mức 3 = đạt yêu cầu fresher).${final.comment ? ` ${final.comment}` : ""}`),
        },
      });
    }
  }
  return rows;
}

/** edit_question / deprecate_question → [{ itemId, groupKey, example }] */
async function collectQuestionEvidence(consumed) {
  const items = await ModerationItem.find({
    status: "resolved",
    "resolution.action": { $in: ["edit_question", "deprecate_question"] },
    "refs.questionBankId": { $ne: null },
    _id: { $nin: consumed },
  })
    .sort({ "resolution.at": 1, _id: 1 })
    .lean();
  if (!items.length) return [];

  const bankIds = [...new Set(items.map((i) => String(i.refs.questionBankId)))];
  const questions = await QuestionBank.find({ _id: { $in: bankIds } })
    .select("text originalText roleCategory orgId deprecation")
    .lean();
  const byId = new Map(questions.map((q) => [String(q._id), q]));

  const rows = [];
  for (const item of items) {
    const q = byId.get(String(item.refs.questionBankId));
    if (!q || q.orgId) continue;
    const shown = item.snapshot?.questionText || q.originalText || q.text;
    const edited = item.resolution.action === "edit_question";
    rows.push({
      itemId: item._id,
      groupKey: q.roleCategory || GENERAL_GROUP,
      delta: null,
      example: {
        input: `Câu hỏi đã sinh: ${clip(shown)}`,
        output: edited
          ? `Câu đã được kiểm duyệt viên sửa thành: ${clip(q.text)}`
          : "Câu bị loại khỏi ngân hàng câu hỏi: không sinh câu theo kiểu này.",
        note: clip(item.resolution?.note || q.deprecation?.reason || ""),
      },
    });
  }
  return rows;
}

function groupRows(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.groupKey)) groups.set(row.groupKey, []);
    groups.get(row.groupKey).push(row);
  }
  return groups;
}

/** Ca lệch nhiều nhất trước (evaluation); question_gen giữ thứ tự xử lý, mới nhất trước. */
function pickExamples(rows) {
  const sorted = [...rows].sort((a, b) => {
    if (a.delta !== null && b.delta !== null) return Math.abs(b.delta) - Math.abs(a.delta);
    return 0;
  });
  if (sorted.every((r) => r.delta === null)) sorted.reverse();
  return sorted.slice(0, NEW_EXAMPLES_PER_PROPOSAL).map((r) => r.example);
}

// ── Tạo đề xuất ───────────────────────────────────────────────────────────────────────────────

const TARGET_LABEL = { evaluation: "chấm điểm", question_gen: "sinh câu follow-up" };

async function createProposal({ target, promptKey, groupKey, rows }) {
  const base = await getActivePrompt(promptKey);
  const newExamples = pickExamples(rows);
  const merged = mergeFewShotExamples(base.fewShotExamples, newExamples);
  const deltas = rows.map((r) => r.delta).filter((d) => d !== null);
  const avgScoreDelta = deltas.length ? round2(deltas.reduce((s, d) => s + d, 0) / deltas.length) : null;
  const summary =
    `${rows.length} lượt kiểm duyệt cho nhóm "${groupKey}" (${TARGET_LABEL[target]})` +
    (avgScoreDelta !== null ? `, điểm moderator lệch điểm AI trung bình ${avgScoreDelta > 0 ? "+" : ""}${avgScoreDelta}` : "") +
    `. Đề xuất thêm ${newExamples.length} ví dụ đã kiểm duyệt vào prompt.`;

  const version = await createVersion(promptKey, {
    baseVersion: base.source === "db" ? base.version : null,
    fewShotExamples: merged,
    note: `AI-03: đề xuất few-shot nhóm ${groupKey}`,
  });

  try {
    const proposal = await AIImprovementProposal.create({
      target,
      kind: "few_shot",
      groupKey,
      summary,
      evidence: {
        // IV-14: dòng từ buổi đã chốt đánh dấu theo (item, câu); dòng khác theo item.
        moderationItemIds: rows.filter((r) => !r.reviewKey).map((r) => r.itemId),
        ...(rows.some((r) => r.reviewKey) && { sessionReviewKeys: rows.filter((r) => r.reviewKey).map((r) => r.reviewKey) }),
        overrideCount: rows.length,
        avgScoreDelta,
      },
      before: { promptKey, version: base.version, fewShotExamples: base.fewShotExamples ?? [] },
      after: { promptKey, version: version.version, fewShotExamples: merged },
    });
    return proposal.toObject();
  } catch (err) {
    // Lượt chạy song song đã tạo đề xuất cho nhóm này / đã dùng item → bỏ version thừa.
    await PromptVersion.deleteOne({ _id: version._id, active: false }).catch(() => {});
    if (err?.code === 11000) return null;
    throw err;
  }
}

async function notifyModerators(proposals) {
  if (!proposals.length) return;
  const moderators = await User.find({ role: "moderator", isActive: { $ne: false } }).select("_id").lean();
  for (const p of proposals) {
    for (const m of moderators) {
      await deliverNotification(m._id, {
        type: "ai_improvement_proposed",
        moderatorPrefKey: "ai_improvement_proposed",
        title: "Có đề xuất cải tiến AI mới",
        body: p.summary,
        metadata: { proposalId: p._id, actionUrl: "/moderator/ai-improvements" },
      }).catch((err) => logger.warn("ai_improvement_notify_failed", { proposalId: String(p._id), error: err?.message }));
    }
  }
}

/**
 * Một lượt đào. Gọi từ `aiImprovementMinerJob` (mỗi ngày) hoặc test.
 * @param {{ threshold?: number, notify?: boolean, rubricAnchors?: boolean, rubricAnchorOptions?: object }} [opts]
 *   `rubricAnchors: false` bỏ nguồn AI-18; `rubricAnchorOptions` truyền cho `mineRubricAnchorProposals` (test).
 * @returns {Promise<{ created: object[], skipped: { target: string, groupKey: string, reason: string }[] }>}
 */
export async function mineImprovementProposals({
  threshold = minEvidenceThreshold(), notify = true, rubricAnchors = true, rubricAnchorOptions = {},
} = {}) {
  const [consumed, consumedKeys] = await Promise.all([consumedItemIds(), consumedSessionReviewKeys()]);
  const sources = [
    {
      target: "evaluation",
      promptKey: EVALUATION_KEY,
      rows: [...(await collectEvaluationEvidence(consumed)), ...(await collectSessionReviewEvidence(consumedKeys))],
    },
    { target: "question_gen", promptKey: QUESTION_GEN_KEY, rows: await collectQuestionEvidence(consumed) },
  ];

  const created = [];
  const skipped = [];
  for (const { target, promptKey, rows } of sources) {
    for (const [groupKey, groupRowsList] of groupRows(rows)) {
      if (groupRowsList.length < threshold) continue;
      const open = await AIImprovementProposal.exists({ target, kind: "few_shot", groupKey, status: "proposed" });
      if (open) {
        // Item để lại, dùng cho đề xuất sau khi đề xuất đang chờ được xử lý.
        skipped.push({ target, groupKey, reason: "open_proposal" });
        continue;
      }
      try {
        const proposal = await createProposal({ target, promptKey, groupKey, rows: groupRowsList });
        if (proposal) created.push(proposal);
        else skipped.push({ target, groupKey, reason: "concurrent" });
      } catch (err) {
        // Một nhóm lỗi (vd. bản active có template hỏng) không chặn các nhóm khác.
        logger.error("ai_improvement_group_failed", { target, groupKey, error: err?.message });
        skipped.push({ target, groupKey, reason: "error" });
      }
    }
  }

  // AI-18: ví dụ neo từ rubric công ty đã duyệt (ẩn danh).
  if (rubricAnchors) {
    const anchors = await mineRubricAnchorProposals(rubricAnchorOptions).catch((err) => {
      logger.error("rubric_anchor_mine_failed", { error: err?.message });
      return { created: [], skipped: [{ target: "evaluation", groupKey: "*", reason: "error" }] };
    });
    created.push(...anchors.created);
    skipped.push(...anchors.skipped);
  }

  if (created.length) {
    logger.info("ai_improvement_mined", {
      created: created.map((p) => ({ id: String(p._id), target: p.target, groupKey: p.groupKey, version: p.after.version })),
    });
  }
  if (notify) await notifyModerators(created);
  return { created, skipped };
}
