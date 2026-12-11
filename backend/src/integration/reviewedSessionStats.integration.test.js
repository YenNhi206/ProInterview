/**
 * IV-11 (sửa sau review): thống kê admin và Quality Dashboard tính cả buổi theo kịch bản.
 * Buổi mới không ghi `feedback`: điểm hiện được nằm ở `finalEvaluation` (đã chốt), bản AI chấm nằm ở
 * `aiDraftEvaluation`. Buổi chưa chốt không được tính vào điểm hiện cho admin.
 */
import { describe, it, before, after } from "node:test";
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
let admin;
let stats;

const DAY = 24 * 60 * 60 * 1000;
const ago = (ms) => new Date(Date.now() - ms);
const QIS = [0, 1, 2, 3, 4];

before(async () => {
  harness = await startMongoHarness();
  const { User } = await import("../models/User.js");
  const { InterviewSession } = await import("../models/InterviewSession.js");
  const { getQualityStats } = await import("../services/moderationQualityService.js");
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());

  admin = await User.create({ name: "Admin IV", email: `admin-iv-${Date.now()}@test.local`, role: "admin" });
  const customer = await User.create({ name: "Cand IV", email: `cand-iv-${Date.now()}@test.local` });

  const base = (extra) =>
    InterviewSession.create({
      userId: customer._id, hrGender: "female", status: "completed",
      createdAt: ago(DAY), completedAt: ago(DAY), feedbackGeneratedAt: ago(DAY),
      questions: QIS.map((i) => ({ id: `q${i}`, question: `Câu ${i}` })),
      answers: QIS.map((i) => ({ questionIndex: i, transcript: `Trả lời ${i}` })),
      ...extra,
    });
  const draft = (version) => ({ promptVersion: version, overallScore: 60, perQuestion: QIS.map((i) => ({ questionIndex: i, overall5: 3 })) });

  // Buổi cũ: điểm 90 ở `feedback`.
  await base({ feedback: { promptVersion: "eval-legacy", overallScore: 90, perQuestion: QIS.map((i) => ({ questionIndex: i, overall5: 4.5 })) } });
  // Buổi mới đã chốt: AI nháp 3/5 mọi câu (60 điểm), moderator nâng câu 0 và 1 lên 5, điểm chốt 84.
  await base({
    evaluationStatus: "finalized",
    aiDraftEvaluation: draft("eval-iv"),
    finalEvaluation: {
      overallScore: 84,
      promptVersion: "eval-iv",
      perQuestion: QIS.map((i) => ({ questionIndex: i, overall5: i < 2 ? 5 : 3, aiOverall5: 3 })),
    },
  });
  // Buổi mới chờ duyệt: không tính vào điểm hiện được, nhưng vẫn là câu AI đã chấm cho Quality Dashboard.
  await base({ evaluationStatus: "pending_review", aiDraftEvaluation: draft("eval-iv") });

  ({ stats } = await getQualityStats({}, { now: new Date(Date.now() + 1000), useCache: false }));
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const getAsAdmin = async (path) => {
  const res = await fetch(`${http.baseUrl}${path}`, { headers: { Authorization: `Bearer ${mintAccessToken(admin._id)}` } });
  return res.json();
};

describe("Admin: điểm phỏng vấn tính cả buổi đã chốt", () => {
  it("content/stats: điểm TB 7 ngày = (90 + 84) / 2, ≥ 80 điểm = 2 buổi, bỏ buổi chờ duyệt", async () => {
    const body = await getAsAdmin("/api/admin/content/stats");
    assert.equal(body.success, true);
    assert.equal(body.content.interviewOps.scoredSessions7d, 2);
    assert.equal(body.content.interviewOps.avgScore7d, 87);
    assert.equal(body.content.interviewOps.fewShotReadyCount, 2);
  });

  it("interview-metrics: scoreStats và fewShotReadyCount khớp", async () => {
    const body = await getAsAdmin("/api/admin/interview-metrics");
    assert.equal(body.success, true);
    assert.equal(body.scoreStats.count, 2);
    assert.equal(body.scoreStats.avgScore, 87);
    assert.equal(body.fewShotReadyCount, 2);
  });
});

describe("Quality Dashboard: bản AI chấm của buổi mới", () => {
  it("eval-iv: 10 câu AI đã chấm (2 buổi × 5) có trong byPromptVersion", () => {
    const row = stats.byPromptVersion.find((v) => v.promptVersion === "eval-iv");
    assert.ok(row, "eval-iv phải có trong byPromptVersion");
    assert.equal(stats.incompleteEvalRate, 0, "câu chấm thiếu = 0 trên 15 câu đã chấm");
  });
});
