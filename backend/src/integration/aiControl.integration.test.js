/**
 * Integration — đề xuất bd: moderator kiểm soát AI.
 * - B: kênh bật prompt (`via`), suy kênh cho bản ghi cũ, script bật prompt bắt buộc người + lý do, GET /prompts.
 * - C: ví dụ dạy AI kèm nguồn, gỡ ví dụ thành đề xuất chờ duyệt, bộ chuẩn AI-01.
 * - A: GET /ai-control (lượt, chi phí, việc chờ người, bản prompt từng điểm AI).
 * - D: dấu vân tay prompt Python trên CVAnalysis, ứng viên báo sai phân tích CV → hàng đợi → moderator xử lý.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv,
  startMongoHarness,
  stopMongoHarness,
  mintAccessToken,
  startHttpServer,
  stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness;
let http;
let User;
let PromptVersion;
let AIImprovementProposal;
let CostEvent;
let CVAnalysis;
let ModerationItem;
let Report;
let Notification;
let pv;
let gov;
let runSvc;
let script;
let moderator;
let customer;
let other;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ PromptVersion } = await import("../models/PromptVersion.js"));
  ({ AIImprovementProposal } = await import("../models/AIImprovementProposal.js"));
  ({ CostEvent } = await import("../models/CostEvent.js"));
  ({ CVAnalysis } = await import("../models/CVAnalysis.js"));
  ({ ModerationItem } = await import("../models/ModerationItem.js"));
  ({ Report } = await import("../models/Report.js"));
  ({ Notification } = await import("../models/Notification.js"));
  pv = await import("../services/promptVersionService.js");
  gov = await import("../services/promptGovernanceService.js");
  runSvc = await import("../services/cvAnalysisRunService.js");
  script = await import("../scripts/activatePromptVersion.js");
  // 409 khi gỡ ví dụ lần hai / báo sai CV lần hai dựa vào unique index: đợi index dựng xong (CI chậm hơn máy).
  await Promise.all([PromptVersion.syncIndexes(), AIImprovementProposal.syncIndexes(), Report.syncIndexes()]);
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  const stamp = Date.now();
  moderator = await User.create({ name: "Mod Kiểm Soát", email: `mod-aic-${stamp}@test.local`, role: "moderator" });
  customer = await User.create({ name: "Ứng Viên A", email: `cus-aic-${stamp}@test.local`, role: "customer" });
  other = await User.create({ name: "Ứng Viên B", email: `cus2-aic-${stamp}@test.local`, role: "customer" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await Promise.all([
    PromptVersion.deleteMany({}),
    AIImprovementProposal.deleteMany({}),
    CostEvent.deleteMany({}),
    CVAnalysis.deleteMany({}),
    ModerationItem.deleteMany({}),
    Report.deleteMany({}),
    Notification.deleteMany({}),
  ]);
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api${path}`, {
    method,
    headers: { Authorization: `Bearer ${mintAccessToken(user._id)}`, "Content-Type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

const example = (n) => ({ input: `Câu trả lời ${n}`, output: `{"overall":${n}}`, note: `ví dụ ${n}` });

/** eval-v1 (bản code) trong DB + eval-v2 có 2 ví dụ do một đề xuất đã duyệt thêm vào, đang chạy. */
async function evaluationWithApprovedProposal() {
  await pv.createVersion("evaluation", { version: "eval-v1", note: "seed" });
  await pv.activate("evaluation", "eval-v1");
  const v2 = await pv.createVersion("evaluation", { fewShotExamples: [example(1), example(2)] });
  const proposal = await AIImprovementProposal.create({
    target: "evaluation",
    kind: "few_shot",
    groupKey: "problem_solving",
    status: "approved",
    summary: "6 lượt chấm lại",
    evidence: { overrideCount: 6 },
    review: { by: moderator._id, at: new Date(), note: "ok" },
    before: { promptKey: "evaluation", version: "eval-v1", fewShotExamples: [] },
    after: { promptKey: "evaluation", version: v2.version, fewShotExamples: [example(1), example(2)] },
    backtest: { status: "done", verdict: "better", ranAt: new Date(), beforeVersion: "eval-v1", afterVersion: v2.version,
      gold: { before: { mae: 0.9, exact: 0.4 }, after: { mae: 0.6, exact: 0.55 } }, maeDelta: -0.3 },
  });
  await pv.activate("evaluation", v2.version, { by: moderator._id, via: "proposal", note: `AI-05: duyệt đề xuất ${proposal._id}` });
  return { v2, proposal };
}

describe("B — kênh bật prompt và lịch sử", () => {
  it("activationChannel suy kênh cho bản ghi cũ chưa có `via`", () => {
    assert.equal(gov.activationChannel({ via: "script" }), "script");
    assert.equal(gov.activationChannel({ note: "AI-05: duyệt đề xuất 1" }), "proposal");
    assert.equal(gov.activationChannel({ note: "AI-05: rollback đề xuất 1" }), "rollback");
    assert.equal(gov.activationChannel({ note: "Bật bằng script activatePromptVersion" }), "script");
  });

  it("script bật prompt bắt buộc --by và --note; chỉ Platform Moderator được bật", async () => {
    const parsed = script.parseArgs(["evaluation", "eval-v2", "--by", "Mod@X.vn", "--note", "rollback khẩn"]);
    assert.deepEqual(parsed, { key: "evaluation", version: "eval-v2", note: "rollback khẩn", by: "mod@x.vn" });
    assert.equal(script.argsError(parsed), null);
    assert.match(script.argsError(script.parseArgs(["evaluation", "eval-v2", "--note", "x"])), /--by/);
    assert.match(script.argsError(script.parseArgs(["evaluation", "eval-v2", "--by", "a@b.c"])), /--note/);
    await assert.rejects(script.resolveOperator(customer.email), /không phải Platform Moderator/);
    const op = await script.resolveOperator(moderator.email);
    assert.equal(String(op._id), String(moderator._id));
  });

  it("GET /prompts: dòng thời gian có người bật, kênh; bật ngoài luồng duyệt bị đánh dấu", async () => {
    const { v2 } = await evaluationWithApprovedProposal();
    // Bật bằng script (kiểu cũ, không có via) rồi bật lại qua đề xuất.
    await pv.activate("evaluation", "eval-v1", { note: "Bật bằng script activatePromptVersion" });
    await pv.activate("evaluation", v2.version, { by: moderator._id, via: "script", note: "Bật bằng script: thử" });

    const res = await call(moderator, "GET", "/moderator/prompts");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const ev = res.body.prompts.find((p) => p.key === "evaluation");
    assert.equal(ev.runningVersion, v2.version);
    assert.equal(ev.runningSource, "db");
    assert.equal(ev.exampleCount, 2);
    assert.equal(ev.timeline.length, 4);
    const [latest, oldScript, viaProposal, first] = ev.timeline;
    assert.equal(latest.channel, "script");
    assert.equal(latest.outsideReview, true);
    assert.equal(latest.by.name, "Mod Kiểm Soát");
    assert.equal(oldScript.channel, "script");
    assert.equal(oldScript.by, null);
    assert.equal(viaProposal.channel, "proposal");
    assert.equal(viaProposal.outsideReview, false);
    assert.equal(first.version, "eval-v1");
    assert.equal(ev.outsideReviewCount, 3);
    assert.equal(res.body.outsideReviewTotal, 3);
    // Key chưa có gì trong DB: chạy bản trong code.
    const probe = res.body.prompts.find((p) => p.key === "probe_select");
    assert.equal(probe.runningSource, "code");
    assert.deepEqual(probe.timeline, []);
  });

  it("customer bị chặn ở mọi route mới", async () => {
    for (const path of ["/moderator/ai-control", "/moderator/prompts", "/moderator/ai-benchmark", "/moderator/prompts/evaluation/examples"]) {
      assert.equal((await call(customer, "GET", path)).status, 403, path);
    }
  });
});

describe("C — dữ liệu dạy AI", () => {
  it("ví dụ của bản đang chạy kèm đề xuất đã thêm và người duyệt", async () => {
    const { proposal, v2 } = await evaluationWithApprovedProposal();
    const res = await call(moderator, "GET", "/moderator/prompts/evaluation/examples");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.runningVersion, v2.version);
    assert.equal(res.body.acceptsExamples, true);
    assert.equal(res.body.examples.length, 2);
    const [first] = res.body.examples;
    assert.equal(first.source.type, "proposal");
    assert.equal(first.source.proposalId, String(proposal._id));
    assert.equal(first.source.approvedBy.name, "Mod Kiểm Soát");
    assert.equal(first.source.backtestVerdict, "better");
    assert.equal((await call(moderator, "GET", "/moderator/prompts/khong_co/examples")).status, 404);
  });

  it("gỡ ví dụ tạo version chưa bật + đề xuất chờ duyệt, không đổi bản đang chạy", async () => {
    const { v2 } = await evaluationWithApprovedProposal();
    const started = [];
    const backtest = async (id) => started.push(String(id));
    const { proposal } = await gov.proposeExampleRemoval(
      "evaluation", { version: v2.version, indexes: [0], reason: "Ví dụ chấm quá tay" }, moderator._id, { backtest },
    );
    assert.equal(proposal.kind, "example_removal");
    assert.equal(proposal.status, "proposed");
    assert.equal(String(proposal.requestedBy), String(moderator._id));
    assert.equal(proposal.before.version, v2.version);
    assert.deepEqual(proposal.after.fewShotExamples.map((e) => e.input), ["Câu trả lời 2"]);
    const created = await PromptVersion.findOne({ version: proposal.after.version }).lean();
    assert.equal(created.active, false);
    assert.equal((await PromptVersion.findOne({ key: "evaluation", active: true }).lean()).version, v2.version);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(started, [String(proposal._id)]);

    const view = await call(moderator, "GET", "/moderator/prompts/evaluation/examples");
    assert.equal(view.body.pendingRemoval._id, String(proposal._id));

    // Đề xuất gỡ thứ hai cho cùng prompt → 409, version thừa bị xóa.
    const before = await PromptVersion.countDocuments({ key: "evaluation" });
    await assert.rejects(
      gov.proposeExampleRemoval("evaluation", { version: v2.version, indexes: [1], reason: "Lý do thứ hai đủ dài" }, moderator._id, { backtest }),
      (e) => e.status === 409,
    );
    assert.equal(await PromptVersion.countDocuments({ key: "evaluation" }), before);
  });

  it("gỡ ví dụ: bản đã đổi → 409, chỉ số sai → 400, prompt không nhận ví dụ → 400, thiếu lý do → 400", async () => {
    const { v2 } = await evaluationWithApprovedProposal();
    const noop = async () => {};
    await assert.rejects(gov.proposeExampleRemoval("evaluation", { version: "eval-v1", indexes: [0], reason: "x".repeat(12) }, moderator._id, { backtest: noop }), (e) => e.status === 409);
    await assert.rejects(gov.proposeExampleRemoval("evaluation", { version: v2.version, indexes: [5], reason: "x".repeat(12) }, moderator._id, { backtest: noop }), (e) => e.status === 400);
    await assert.rejects(gov.proposeExampleRemoval("probe_select", { version: "probe-v1", indexes: [0], reason: "x".repeat(12) }, moderator._id, { backtest: noop }), (e) => e.status === 400);
    const res = await call(moderator, "POST", "/moderator/prompts/evaluation/examples/remove", { version: v2.version, indexes: [0], reason: "ngắn" });
    assert.equal(res.status, 400);
  });

  it("GET /ai-benchmark: bộ AI-01 và điểm bản đang chạy từ backtest gần nhất", async () => {
    const { v2 } = await evaluationWithApprovedProposal();
    const res = await call(moderator, "GET", "/moderator/ai-benchmark");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.dataset.version, "ai01-v1");
    assert.equal(res.body.dataset.itemCount, 20);
    assert.ok(res.body.dataset.items[0].question);
    assert.ok(Number.isFinite(res.body.dataset.items[0].gold));
    assert.equal(res.body.evaluation.runningVersion, v2.version);
    assert.equal(res.body.evaluation.runningScore.mae, 0.6);
    assert.equal(res.body.backtests.length, 1);
  });
});

describe("A — trang Kiểm soát AI", () => {
  it("mỗi điểm AI có cổng, prompt đang chạy, lượt và chi phí 30 ngày, việc chờ người", async () => {
    await evaluationWithApprovedProposal();
    const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await CostEvent.create([
      { kind: "llm_call", costUsd: 0.01, metadata: { name: "evaluation" } },
      { kind: "llm_call", costUsd: 0.002, metadata: { name: "eval_repair" } },
      { kind: "llm_call", costUsd: 0.5, metadata: { name: "evaluation" }, createdAt: old },
      { kind: "course_prescreen", costUsd: 0.003, metadata: { name: "course_prescreen" } },
      { kind: "tts_elevenlabs", costUsd: 0.02, metadata: {} },
    ]);
    await CVAnalysis.create({
      userId: customer._id, cvFileName: "cv.pdf", mode: "jd", tier: "basic", status: "completed",
      result: { match: { score: 60 } }, meta: { promptVersion: "cvp-aaaaaaaaaaaa" },
    });
    await AIImprovementProposal.create({
      target: "evaluation", kind: "few_shot", groupKey: "communication",
      before: { promptKey: "evaluation", version: "eval-v2" }, after: { promptKey: "evaluation", version: "eval-v9" },
    });

    const res = await call(moderator, "GET", "/moderator/ai-control");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const byKey = Object.fromEntries(res.body.touchpoints.map((t) => [t.key, t]));
    const ev = byKey.interview_evaluation;
    assert.equal(ev.gate.type, "before_visible");
    assert.equal(ev.usage.runs, 2);
    assert.equal(ev.usage.costUsd, 0.012);
    assert.equal(ev.prompts[0].runningVersion, "eval-v2");
    assert.equal(ev.prompts[0].lastActivation.channel, "proposal");
    assert.equal(byKey.course_prescreen.usage.runs, 1);
    assert.equal(byKey.avatar_voice.usage.runs, 1);
    assert.equal(byKey.ai_improvement.pending, 1);
    assert.equal(byKey.cv_analysis.usage.runs, 1);
    assert.equal(byKey.cv_analysis.externalPrompt.version, "cvp-aaaaaaaaaaaa");
    assert.equal(byKey.cv_analysis.gate.type, "after_report");
    assert.equal(res.body.totals.ungated, 0);
    assert.equal((await call(moderator, "GET", "/moderator/ai-control?days=5")).status, 400);
  });
});

describe("D — phân tích CV dưới sự kiểm soát của con người", () => {
  async function completedAnalysis(owner = customer) {
    return CVAnalysis.create({
      userId: owner._id, cvFileName: "cv.pdf", jdFileName: "jd.pdf", mode: "jd", tier: "full", status: "completed",
      completedAt: new Date(),
      result: { match: { score: 42, matchedKeywords: ["react"], missingKeywords: ["docker"] } },
      meta: { promptVersion: "cvp-123456abcdef", llmModel: "gpt-4o-mini" },
    });
  }

  it("finishAnalysisRun ghi dấu vân tay prompt Python", async () => {
    const id = await runSvc.startAnalysisRun({ userId: customer._id, endpoint: "/analyze", cvFileName: "cv.pdf" });
    await runSvc.finishAnalysisRun(id, { userId: customer._id, ok: false, durationMs: 10, error: "x", promptVersion: "cvp-000000000001" });
    assert.equal((await CVAnalysis.findById(id).lean()).meta.promptVersion, "cvp-000000000001");
  });

  it("ứng viên báo sai → item trong hàng đợi mặc định, chụp kết quả + bản prompt; báo lại → 409; lượt của người khác → 403", async () => {
    const analysis = await completedAnalysis();
    const body = { targetType: "cv_analysis", targetId: String(analysis._id), reasonCode: "missed_skills", note: "CV có Docker" };
    const res = await call(customer, "POST", "/reports", body);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const item = await ModerationItem.findById(res.body.moderationItemId).lean();
    assert.equal(item.type, "cv_analysis_report");
    assert.equal(String(item.refs.cvAnalysisId), String(analysis._id));
    assert.equal(item.snapshot.cvAnalysis.promptVersion, "cvp-123456abcdef");
    assert.deepEqual(item.snapshot.cvAnalysis.missingKeywords, ["docker"]);

    assert.equal((await call(customer, "POST", "/reports", body)).status, 409);
    assert.equal((await call(other, "POST", "/reports", body)).status, 403);
    assert.equal((await call(customer, "POST", "/reports", { ...body, reasonCode: "offensive" })).status, 400);

    const queue = await call(moderator, "GET", "/moderator/queue");
    assert.ok(queue.body.items.some((i) => i._id === res.body.moderationItemId));
  });

  it("moderator xác nhận AI sai (bắt buộc nhận xét) → đóng report, báo ứng viên; action khác bị từ chối", async () => {
    const analysis = await completedAnalysis();
    const created = await call(customer, "POST", "/reports", {
      targetType: "cv_analysis", targetId: String(analysis._id), reasonCode: "wrong_score",
    });
    const id = created.body.moderationItemId;
    assert.equal((await call(moderator, "PATCH", `/moderator/queue/${id}/resolve`, { action: "override_score" })).status, 400);
    assert.equal((await call(moderator, "PATCH", `/moderator/queue/${id}/resolve`, { action: "confirm_ai_error" })).status, 400);
    const ok = await call(moderator, "PATCH", `/moderator/queue/${id}/resolve`, { action: "confirm_ai_error", note: "Điểm khớp thấp vì bỏ sót mục Kỹ năng" });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.item.status, "resolved");
    const report = await Report.findById(created.body.reportId).lean();
    assert.equal(report.status, "resolved");
    const note = await Notification.findOne({ userId: customer._id }).lean();
    assert.match(note.metadata.actionUrl, new RegExp(`/cv-analysis/jd/result/${analysis._id}`));

    const control = await call(moderator, "GET", "/moderator/ai-control");
    const cv = control.body.touchpoints.find((t) => t.key === "cv_analysis");
    assert.equal(cv.correction.corrected, 1);
    assert.equal(cv.pending, 0);
  });

  it("confirm_ai_error không dùng được cho item phỏng vấn", async () => {
    const item = await ModerationItem.create({ type: "question_report", refs: { questionIndex: 0 } });
    const res = await call(moderator, "PATCH", `/moderator/queue/${item._id}/resolve`, { action: "confirm_ai_error", note: "x" });
    assert.equal(res.status, 400);
  });
});
