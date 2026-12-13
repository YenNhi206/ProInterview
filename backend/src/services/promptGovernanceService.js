/**
 * Quản trị prompt cho Platform Moderator (đề xuất bd, REQ PM-04, AIS-06).
 *
 * - `listPromptHistory`: mọi key prompt, bản đang chạy, các version và dòng thời gian bật / rollback
 *   (ai bật, lúc nào, qua kênh nào). Lần bật không đi qua đề xuất có backtest bị đánh dấu `outsideReview`.
 * - `getPromptExamples`: ví dụ dạy AI (few-shot) của bản đang chạy kèm nguồn: đề xuất nào thêm, ai duyệt,
 *   bao nhiêu lượt kiểm duyệt làm bằng chứng.
 * - `proposeExampleRemoval`: gỡ ví dụ không sửa thẳng bản đang chạy. Tạo version mới (chưa bật) + đề xuất
 *   `example_removal`, đi qua backtest và duyệt ở /moderator/ai-improvements như mọi thay đổi khác.
 * - `getBenchmark`: bộ chuẩn AI-01 (câu, điểm chuẩn, độ đồng thuận người chấm) và kết quả backtest gần đây.
 */
import { PromptVersion } from "../models/PromptVersion.js";
import { AIImprovementProposal } from "../models/AIImprovementProposal.js";
import { PROMPT_REGISTRY, PROMPT_KEYS } from "../prompts/index.js";
import { PROMPT_LABELS, IMPROVEMENT_TARGET_BY_PROMPT } from "../config/aiTouchpoints.js";
import { createVersion } from "./promptVersionService.js";
import { startBacktest } from "./aiImprovementReviewService.js";
import { loadAi01Dataset } from "./aiImprovementBacktestService.js";
import { httpError } from "../utils/apiErrors.js";
import { logger } from "../config/logger.js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AI01_GOLD_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "ai01", "gold.json");

/** Kênh qua backtest + moderator duyệt. */
export const REVIEWED_CHANNELS = ["proposal", "rollback"];

/**
 * Kênh của một lần bật. Bản ghi trước đề xuất bd chưa có `via`: suy từ `note` do AI-05 ghi
 * ("AI-05: duyệt đề xuất …" / "AI-05: rollback đề xuất …"); còn lại là bật bằng script.
 */
export function activationChannel(a) {
  if (a?.via) return a.via;
  const note = String(a?.note ?? "");
  if (note.startsWith("AI-05: rollback")) return "rollback";
  if (note.startsWith("AI-05:")) return "proposal";
  return "script";
}

const userView = (u) => (u && typeof u === "object" && u._id ? { _id: String(u._id), name: u.name ?? "", email: u.email ?? "" } : null);

/**
 * Dòng thời gian của một key, mới nhất trước. Bản active chưa từng ghi `activations` là bản khởi tạo
 * do `db:sync-prompt-versions` bật từ code (đã qua review mã nguồn), kênh `sync`, không đánh dấu.
 */
export function buildTimeline(docs) {
  const events = [];
  for (const d of docs) {
    if (d.activations?.length) {
      for (const a of d.activations) {
        const channel = activationChannel(a);
        events.push({
          version: d.version,
          at: a.at,
          by: userView(a.by),
          previousVersion: a.previousVersion || null,
          note: a.note ?? "",
          channel,
          outsideReview: !REVIEWED_CHANNELS.includes(channel),
        });
      }
    } else if (d.activatedAt) {
      events.push({
        version: d.version, at: d.activatedAt, by: null, previousVersion: null, note: d.note ?? "",
        channel: "sync", outsideReview: false,
      });
    }
  }
  return events.sort((a, b) => new Date(b.at) - new Date(a.at));
}

async function loadKeyDocs(keys) {
  return PromptVersion.find({ key: { $in: keys } })
    .select("key version active legacy activatedAt activations note createdAt fewShotExamples")
    .populate("activations.by", "name email")
    .sort({ createdAt: 1 })
    .lean();
}

function summarizeKey(key, docs, pendingByKey) {
  const entry = PROMPT_REGISTRY[key];
  const active = docs.find((d) => d.active);
  const timeline = buildTimeline(docs);
  return {
    key,
    label: PROMPT_LABELS[key] ?? key,
    runningVersion: active?.version ?? entry.default.version,
    runningSource: active ? "db" : "code",
    exampleCount: (active ?? entry.default).fewShotExamples?.length ?? 0,
    lastActivation: timeline[0] ?? null,
    outsideReviewCount: timeline.filter((e) => e.outsideReview).length,
    pendingProposals: pendingByKey.get(key) ?? 0,
    acceptsExamples: Boolean(IMPROVEMENT_TARGET_BY_PROMPT[key]),
    versions: docs.map((d) => ({
      version: d.version,
      active: Boolean(d.active),
      legacy: Boolean(d.legacy),
      createdAt: d.createdAt,
      note: d.note ?? "",
      exampleCount: d.fewShotExamples?.length ?? 0,
      activationCount: d.activations?.length ?? (d.activatedAt ? 1 : 0),
    })),
    timeline,
  };
}

async function pendingProposalsByKey() {
  const rows = await AIImprovementProposal.aggregate([
    { $match: { status: "proposed" } },
    { $group: { _id: "$after.promptKey", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.n]));
}

/** GET /api/moderator/prompts — mọi key prompt kèm lịch sử. */
export async function listPromptHistory({ keys = PROMPT_KEYS } = {}) {
  const [docs, pending] = await Promise.all([loadKeyDocs(keys), pendingProposalsByKey()]);
  const prompts = keys.map((key) => summarizeKey(key, docs.filter((d) => d.key === key), pending));
  return {
    prompts,
    outsideReviewTotal: prompts.reduce((s, p) => s + p.outsideReviewCount, 0),
  };
}

// ── Ví dụ dạy AI ──────────────────────────────────────────────────────────────────────────────

export const exampleId = (e) => `${e?.input ?? ""}\u0000${e?.output ?? ""}`;

function assertKey(key) {
  if (!PROMPT_REGISTRY[key]) throw httpError(404, `Không có prompt "${key}".`);
}

/**
 * Nguồn của từng ví dụ: đề xuất đã duyệt sớm nhất có ví dụ đó trong `after` mà không có trong `before`.
 * Không tìm thấy → ví dụ có sẵn trong bản gốc.
 */
export function attachProvenance(examples, proposals) {
  const sorted = [...proposals].sort((a, b) => new Date(a.review?.at ?? a.createdAt) - new Date(b.review?.at ?? b.createdAt));
  const sourceById = new Map();
  for (const p of sorted) {
    const before = new Set((p.before?.fewShotExamples ?? []).map(exampleId));
    for (const e of p.after?.fewShotExamples ?? []) {
      const id = exampleId(e);
      if (!before.has(id) && !sourceById.has(id)) sourceById.set(id, p);
    }
  }
  return examples.map((e, index) => {
    const p = sourceById.get(exampleId(e));
    return {
      index,
      input: e.input ?? "",
      output: e.output ?? "",
      note: e.note ?? "",
      source: p
        ? {
            type: "proposal",
            proposalId: String(p._id),
            kind: p.kind,
            groupKey: p.groupKey,
            summary: p.summary ?? "",
            approvedBy: userView(p.review?.by),
            approvedAt: p.review?.at ?? null,
            evidenceCount: (p.evidence?.moderationItemIds?.length ?? 0) + (p.evidence?.sessionReviewKeys?.length ?? 0),
            companyCount: p.evidence?.companyCount ?? 0,
            backtestVerdict: p.backtest?.verdict ?? null,
          }
        : { type: "base" },
    };
  });
}

/** GET /api/moderator/prompts/:key/examples */
export async function getPromptExamples(key) {
  assertKey(key);
  const entry = PROMPT_REGISTRY[key];
  const active = await PromptVersion.findOne({ key, active: true }).lean();
  const running = active ?? entry.default;
  const [proposals, pendingRemoval] = await Promise.all([
    AIImprovementProposal.find({ "after.promptKey": key, status: "approved" })
      .select("kind groupKey summary review evidence backtest.verdict before.fewShotExamples after.fewShotExamples createdAt")
      .populate("review.by", "name email")
      .lean(),
    AIImprovementProposal.findOne({ "after.promptKey": key, kind: "example_removal", status: "proposed" })
      .select("_id summary createdAt requestedBy")
      .populate("requestedBy", "name email")
      .lean(),
  ]);
  return {
    key,
    label: PROMPT_LABELS[key] ?? key,
    runningVersion: running.version,
    runningSource: active ? "db" : "code",
    acceptsExamples: Boolean(IMPROVEMENT_TARGET_BY_PROMPT[key]),
    examples: attachProvenance(running.fewShotExamples ?? [], proposals),
    pendingRemoval: pendingRemoval
      ? { _id: String(pendingRemoval._id), summary: pendingRemoval.summary, createdAt: pendingRemoval.createdAt, requestedBy: userView(pendingRemoval.requestedBy) }
      : null,
  };
}

/**
 * POST /api/moderator/prompts/:key/examples/remove
 * @param {{ version: string, indexes: number[], reason: string }} body  `version`: bản moderator đang xem
 * @param {{ backtest?: Function }} [opts]  `backtest`: thay `startBacktest` (test)
 */
export async function proposeExampleRemoval(key, { version, indexes, reason }, by, { backtest = startBacktest } = {}) {
  assertKey(key);
  const target = IMPROVEMENT_TARGET_BY_PROMPT[key];
  if (!target) throw httpError(400, "Prompt này không nhận ví dụ dạy AI qua đề xuất cải tiến.");

  const active = await PromptVersion.findOne({ key, active: true }).lean();
  const running = active ?? PROMPT_REGISTRY[key].default;
  if (running.version !== version) {
    throw httpError(409, `Prompt đang chạy ${running.version}, không phải ${version}. Tải lại trang rồi chọn lại ví dụ.`);
  }
  const examples = running.fewShotExamples ?? [];
  const drop = new Set(indexes);
  if (!drop.size || [...drop].some((i) => !Number.isInteger(i) || i < 0 || i >= examples.length)) {
    throw httpError(400, "Chọn ít nhất một ví dụ hợp lệ để gỡ.");
  }
  const kept = examples.filter((_, i) => !drop.has(i));
  const removed = examples.filter((_, i) => drop.has(i));

  const created = await createVersion(key, {
    baseVersion: active ? active.version : null,
    fewShotExamples: kept,
    note: `Gỡ ${removed.length} ví dụ khỏi ${running.version}: ${reason}`,
  });

  let proposal;
  try {
    proposal = await AIImprovementProposal.create({
      target,
      kind: "example_removal",
      groupKey: key,
      summary: `Moderator đề xuất gỡ ${removed.length} ví dụ dạy AI khỏi ${running.version}. Lý do: ${reason}`,
      requestedBy: by,
      before: { promptKey: key, version: running.version, fewShotExamples: examples },
      after: { promptKey: key, version: created.version, fewShotExamples: kept },
    });
  } catch (err) {
    await PromptVersion.deleteOne({ _id: created._id, active: false }).catch(() => {});
    if (err?.code === 11000) {
      throw httpError(409, "Prompt này đang có một đề xuất gỡ ví dụ chờ duyệt. Duyệt hoặc từ chối đề xuất đó trước.");
    }
    throw err;
  }

  // Backtest chạy nền như đề xuất do job tạo; lỗi chỉ ghi log, moderator chạy lại được ở trang đề xuất.
  Promise.resolve()
    .then(() => backtest(proposal._id))
    .catch((e) => logger.warn("example_removal_backtest_not_started", { error: e?.message }));
  logger.info("example_removal_proposed", { key, proposalId: String(proposal._id), removed: removed.length, by: String(by ?? "") });
  return { proposal: proposal.toObject() };
}

// ── Bộ chuẩn AI-01 ────────────────────────────────────────────────────────────────────────────

const BACKTEST_LIMIT = 10;

function readGold() {
  try {
    return JSON.parse(readFileSync(AI01_GOLD_PATH, "utf8"));
  } catch {
    return null;
  }
}

/** GET /api/moderator/ai-benchmark */
export async function getBenchmark() {
  let dataset;
  try {
    dataset = loadAi01Dataset();
  } catch {
    dataset = null;
  }
  const gold = readGold();
  const goldById = new Map((gold?.items ?? []).map((g) => [g.id, g]));
  const active = await PromptVersion.findOne({ key: "evaluation", active: true }).select("version").lean();
  const runningVersion = active?.version ?? PROMPT_REGISTRY.evaluation.default.version;

  const proposals = await AIImprovementProposal.find({ "backtest.status": "done" })
    .select("kind groupKey status backtest.ranAt backtest.beforeVersion backtest.afterVersion backtest.gold.before backtest.gold.after backtest.verdict backtest.maeDelta backtest.dataset")
    .sort({ "backtest.ranAt": -1 })
    .limit(BACKTEST_LIMIT)
    .lean();
  const backtests = proposals.map((p) => ({
    proposalId: String(p._id),
    kind: p.kind,
    groupKey: p.groupKey,
    status: p.status,
    ranAt: p.backtest.ranAt,
    dataset: p.backtest.dataset ?? "",
    beforeVersion: p.backtest.beforeVersion,
    afterVersion: p.backtest.afterVersion,
    beforeMae: p.backtest.gold?.before?.mae ?? null,
    afterMae: p.backtest.gold?.after?.mae ?? null,
    beforeExact: p.backtest.gold?.before?.exact ?? null,
    afterExact: p.backtest.gold?.after?.exact ?? null,
    maeDelta: p.backtest.maeDelta ?? null,
    verdict: p.backtest.verdict ?? null,
  }));

  // Điểm của bản đang chạy: lần backtest gần nhất có đo bản này (ở phía trước hoặc sau).
  const latest = backtests.find((b) => b.afterVersion === runningVersion || b.beforeVersion === runningVersion) ?? null;
  const runningScore = latest
    ? {
        fromProposalId: latest.proposalId,
        ranAt: latest.ranAt,
        mae: latest.afterVersion === runningVersion ? latest.afterMae : latest.beforeMae,
        exact: latest.afterVersion === runningVersion ? latest.afterExact : latest.beforeExact,
      }
    : null;

  return {
    dataset: dataset
      ? {
          version: dataset.version,
          itemCount: dataset.items.length,
          graders: gold?.graders ?? [],
          stats: gold?.stats ?? null,
          items: dataset.items.map((it) => ({
            id: it.id,
            competencyId: it.competencyId,
            question: it.question,
            transcript: it.transcript,
            gold: it.gold,
            levels: goldById.get(it.id)?.levels ?? null,
          })),
        }
      : null,
    evaluation: { runningVersion, runningScore },
    backtests,
  };
}
