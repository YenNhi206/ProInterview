/**
 * Integration IV-05: GET /api/moderator/interview-scripts/question-gaps gom `plan.questionGaps` của các buổi
 * phỏng vấn theo kịch bản thành danh sách "Thiếu câu theo skill".
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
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
let InterviewSession;
let QuestionBank;
let hashQuestionText;
let Skill;
let moderator;
let customer;

const DAY = 24 * 60 * 60 * 1000;
const scriptId = new mongoose.Types.ObjectId();

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ Skill } = await import("../models/Skill.js"));
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  moderator = await User.create({ name: "Mod IV-05", email: `mod-iv05-${Date.now()}@test.local`, role: "moderator" });
  customer = await User.create({ name: "Cus IV-05", email: `cus-iv05-${Date.now()}@test.local`, role: "customer" });
  await Skill.create({ key: "react_basics", name: "React cơ bản", type: "technical", roleCategories: ["frontend"] });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await InterviewSession.deleteMany({});
  await QuestionBank.deleteMany({});
});

async function api(path, user = moderator) {
  const res = await fetch(`${http.baseUrl}/api/moderator${path}`, {
    headers: { Authorization: `Bearer ${mintAccessToken(user._id)}` },
  });
  return { status: res.status, body: await res.json() };
}

async function sessionWithGaps(roleCategory, questionGaps, createdAt = new Date()) {
  const s = await InterviewSession.create({
    userId: customer._id,
    hrGender: "female",
    status: "completed",
    plan: { seed: 5, scriptId, scriptVersion: 1, roleCategory, tier: "free", salaryBand: "standard", questionGaps },
  });
  await InterviewSession.collection.updateOne({ _id: s._id }, { $set: { createdAt } });
  return s;
}

const reactGap = { stage: "technical", skillKey: "react_basics", difficulty: null, reason: "Chưa có câu kỹ thuật đã duyệt cho kỹ năng này" };
const behavioralGap = { stage: "behavioral", skillKey: null, difficulty: "advanced", reason: "Thiếu câu đã duyệt cho phần này" };

describe("Thiếu câu theo skill (IV-05)", () => {
  it("gom theo vai trò + phần + kỹ năng + độ khó + lý do, đếm buổi và số lần, kèm tên kỹ năng", async () => {
    await sessionWithGaps("frontend", [reactGap, reactGap, behavioralGap]);
    await sessionWithGaps("frontend", [reactGap]);
    await sessionWithGaps("backend", [behavioralGap]);
    await InterviewSession.create({ userId: customer._id, hrGender: "female", status: "completed" }); // buổi cũ, không có plan

    const { status, body } = await api("/interview-scripts/question-gaps");
    assert.equal(status, 200);
    assert.equal(body.sessionCount, 3);
    assert.equal(body.days, 30);
    assert.equal(body.gaps.length, 3);
    const react = body.gaps[0];
    assert.equal(react.roleCategory, "frontend");
    assert.equal(react.skillKey, "react_basics");
    assert.equal(react.skillName, "React cơ bản");
    assert.equal(react.sessionCount, 2);
    assert.equal(react.occurrences, 3);
    assert.equal(react.approvedQuestionCount, 0);
    const be = body.gaps.find((g) => g.roleCategory === "backend");
    assert.equal(be.skillKey, null);
    assert.equal(be.difficulty, "advanced");
    assert.equal(be.skillName, "");
  });

  it("lọc theo vai trò và số ngày; buổi quá cũ không tính", async () => {
    await sessionWithGaps("frontend", [reactGap], new Date(Date.now() - 40 * DAY));
    await sessionWithGaps("backend", [behavioralGap]);

    let r = await api("/interview-scripts/question-gaps?roleCategory=frontend");
    assert.equal(r.body.gaps.length, 0);
    r = await api("/interview-scripts/question-gaps?roleCategory=frontend&days=60");
    assert.equal(r.body.gaps.length, 1);
    assert.equal(r.body.gaps[0].roleCategory, "frontend");
  });

  it("đếm câu chung đã duyệt hiện có cho chỗ thiếu (câu doanh nghiệp, câu chưa duyệt không tính)", async () => {
    await sessionWithGaps("frontend", [reactGap]);
    const base = { source: "moderator", stage: "technical", questionType: "technical_concept", difficulty: "basic", skillKeys: ["react_basics"] };
    const mk = (text, extra) => QuestionBank.create({ ...base, text, textHash: hashQuestionText(text), ...extra });
    await mk("Câu React thứ nhất đã duyệt cho frontend", { status: "approved", roleCategory: "frontend" });
    await mk("Câu React đang chờ duyệt cho frontend", { status: "pending_review", roleCategory: "frontend" });
    await mk("Câu React của doanh nghiệp đã duyệt", { status: "approved", roleCategory: "frontend", orgId: new mongoose.Types.ObjectId() });

    const { body } = await api("/interview-scripts/question-gaps");
    assert.equal(body.gaps[0].approvedQuestionCount, 1);
  });

  it("tham số sai → 400; không phải moderator → 403", async () => {
    assert.equal((await api("/interview-scripts/question-gaps?days=0")).status, 400);
    assert.equal((await api("/interview-scripts/question-gaps?roleCategory=khong_co")).status, 400);
    assert.equal((await api("/interview-scripts/question-gaps", customer)).status, 403);
  });
});
