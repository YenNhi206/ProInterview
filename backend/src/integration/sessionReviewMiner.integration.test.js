/**
 * Integration IV-14: miner cải tiến AI (AI-03) đọc buổi phỏng vấn đã chốt (`session_review`), Quality Dashboard
 * đếm buổi chờ duyệt.
 * "Xong khi": 5 buổi bị sửa cùng năng lực thì miner tạo 1 đề xuất; buổi chốt không sửa không thành bằng chứng.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
delete process.env.AI_IMPROVEMENT_MIN_EVIDENCE;

let harness, User, InterviewSession, ModerationItem, PromptVersion, AIImprovementProposal, Notification;
let pv, miner, quality;
let moderator, customer;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ ModerationItem } = await import("../models/ModerationItem.js"));
  ({ PromptVersion } = await import("../models/PromptVersion.js"));
  ({ AIImprovementProposal } = await import("../models/AIImprovementProposal.js"));
  ({ Notification } = await import("../models/Notification.js"));
  pv = await import("../services/promptVersionService.js");
  miner = await import("../services/aiImprovementMinerService.js");
  quality = await import("../services/moderationQualityService.js");
  await Promise.all([PromptVersion.syncIndexes(), AIImprovementProposal.syncIndexes(), ModerationItem.syncIndexes()]);
});

after(async () => {
  await stopMongoHarness(harness);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}), InterviewSession.deleteMany({}), ModerationItem.deleteMany({}),
    PromptVersion.deleteMany({}), AIImprovementProposal.deleteMany({}), Notification.deleteMany({}),
  ]);
  pv.clearPromptCache();
  seq += 1;
  moderator = await User.create({ name: "Mod", email: `iv14-mod-${seq}@test.local`, role: "moderator" });
  customer = await User.create({ name: "Cand", email: `iv14-cand-${seq}@test.local`, role: "customer" });
});

const run = (opts = {}) => miner.mineImprovementProposals({ notify: false, rubricAnchors: false, ...opts });

/**
 * Buổi đã chốt: mỗi phần tử `questions` là { competencyId, ai, final, responseStatus? }.
 * `status` của item: `resolved` (đã chốt) hoặc `open` (chờ duyệt).
 */
async function finalizedSession(questions, { status = "resolved", createdAt } = {}) {
  const session = await InterviewSession.create({
    userId: customer._id,
    hrGender: "female",
    status: "completed",
    completedAt: new Date(),
    evaluationStatus: status === "resolved" ? "finalized" : "pending_review",
    questions: questions.map((q, i) => ({ id: `q${i}`, question: `Câu ${i} (${q.competencyId})`, competencyId: q.competencyId })),
    answers: questions.map((q, i) => ({
      questionIndex: i,
      transcript: q.responseStatus === "no_response" ? "" : `Trả lời câu ${i} khá chung chung.`,
      responseStatus: q.responseStatus ?? "answered",
    })),
    aiDraftEvaluation: { promptVersion: "eval-v1", perQuestion: questions.map((q, i) => ({ questionIndex: i, overall5: q.ai })) },
    finalEvaluation:
      status === "resolved"
        ? {
            perQuestion: questions.map((q, i) => ({
              questionIndex: i, overall5: q.final, shrmLevel: q.final >= 3 ? "proficient" : "developing",
              comment: "Thiếu kết quả cụ thể", responseStatus: q.responseStatus ?? "answered",
            })),
          }
        : null,
  });
  const item = await ModerationItem.create({
    type: "session_review",
    status,
    refs: { sessionId: session._id, userId: customer._id },
    ...(status === "resolved" && { resolution: { action: "finalize_session", by: moderator._id, at: new Date() } }),
    ...(createdAt && { createdAt }),
  });
  return { session, item };
}

describe("IV-14 miner đọc buổi đã chốt", () => {
  it("finalDiffersFromAi so với điểm AI làm tròn", () => {
    assert.equal(miner.finalDiffersFromAi(3.6, 4), false);
    assert.equal(miner.finalDiffersFromAi(3.6, 3), true);
    assert.equal(miner.finalDiffersFromAi(Number.NaN, 3), false);
  });

  it("5 buổi bị sửa cùng năng lực → 1 đề xuất evaluation; đánh dấu theo (item, câu); chạy lại không tạo thêm", async () => {
    const items = [];
    for (let i = 0; i < 5; i += 1) {
      items.push((await finalizedSession([{ competencyId: "teamwork", ai: 4.2, final: 2 }])).item);
    }
    const { created } = await run();
    assert.equal(created.length, 1);
    const p = created[0];
    assert.equal(p.target, "evaluation");
    assert.equal(p.groupKey, "teamwork");
    assert.equal(p.evidence.overrideCount, 5);
    assert.deepEqual(p.evidence.moderationItemIds, []);
    assert.deepEqual([...p.evidence.sessionReviewKeys].sort(), items.map((it) => `${it._id}:0`).sort());
    assert.equal(p.evidence.avgScoreDelta, -2.2);
    const example = p.after.fewShotExamples.at(-1);
    assert.match(example.output, /"overall":2/);
    assert.match(example.note, /chuyên gia/);

    const again = await run();
    assert.equal(again.created.length, 0);
  });

  it("buổi chốt không sửa, câu không trả lời, buổi chưa chốt không thành bằng chứng", async () => {
    for (let i = 0; i < 5; i += 1) await finalizedSession([{ competencyId: "teamwork", ai: 3.6, final: 4 }]);
    for (let i = 0; i < 5; i += 1) await finalizedSession([{ competencyId: "teamwork", ai: 2, final: 0, responseStatus: "no_response" }]);
    for (let i = 0; i < 5; i += 1) await finalizedSession([{ competencyId: "teamwork", ai: 4, final: 1 }], { status: "open" });
    const { created } = await run();
    assert.equal(created.length, 0);
  });

  it("một buổi nhiều câu: mỗi câu là một bằng chứng, câu khác năng lực vào nhóm khác; câu đã dùng không dùng lại", async () => {
    const { item } = await finalizedSession([
      { competencyId: "teamwork", ai: 4, final: 2 },
      { competencyId: "communication", ai: 4, final: 2 },
    ]);
    for (let i = 0; i < 4; i += 1) await finalizedSession([{ competencyId: "teamwork", ai: 1, final: 3 }]);
    const first = await run();
    assert.deepEqual(first.created.map((p) => p.groupKey), ["teamwork"]);
    assert.ok(first.created[0].evidence.sessionReviewKeys.includes(`${item._id}:0`));
    assert.ok(!first.created[0].evidence.sessionReviewKeys.includes(`${item._id}:1`));

    // Cặp (item, câu 1) chưa dùng: đủ 5 câu communication thì vào đề xuất mới.
    for (let i = 0; i < 4; i += 1) await finalizedSession([{ competencyId: "communication", ai: 5, final: 2 }]);
    const second = await run();
    assert.deepEqual(second.created.map((p) => p.groupKey), ["communication"]);
    assert.ok(second.created[0].evidence.sessionReviewKeys.includes(`${item._id}:1`));
  });
});

describe("IV-14 Quality Dashboard", () => {
  it("đếm buổi chờ duyệt, chờ quá 24 giờ, đã chốt trong kỳ, tỉ lệ câu bị sửa điểm", async () => {
    const now = new Date();
    await finalizedSession([{ competencyId: "teamwork", ai: 4, final: 4 }], { status: "open" });
    await finalizedSession([{ competencyId: "teamwork", ai: 4, final: 4 }], { status: "open", createdAt: new Date(now.getTime() - 30 * 3_600_000) });
    await finalizedSession([
      { competencyId: "teamwork", ai: 4, final: 2 },
      { competencyId: "teamwork", ai: 3.4, final: 3 },
      { competencyId: "teamwork", ai: 2, final: 0, responseStatus: "no_response" },
    ]);
    const res = await quality.getQualityStats({}, { now, useCache: false });
    assert.equal(res.ok, true);
    const sr = res.stats.sessionReviews;
    assert.equal(sr.pending, 2);
    assert.equal(sr.overdue24h, 1);
    assert.equal(sr.finalizedInPeriod, 1);
    assert.equal(sr.changedQuestionRate, 0.5);
    // KPI hàng đợi HITL theo câu không đếm buổi.
    assert.equal(res.stats.queue.open, 0);
  });
});
