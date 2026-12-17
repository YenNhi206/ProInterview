/**
 * Integration: tổ chức lại ngân hàng câu trên /moderator/questions.
 * - GET /api/moderator/questions/overview: câu xếp theo kịch bản của vai trò, đúng pool của plan builder.
 * - GET /api/moderator/questions: lọc câu đã áp dụng, sắp theo thời điểm duyệt / lần dùng cuối, kèm tên người duyệt.
 * - recordQuestionUsage / backfillQuestionUsage: ghi số lần áp dụng khi tạo buổi và gộp lại cho buổi cũ.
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
let QuestionBank;
let hashQuestionText;
let InterviewScript;
let InterviewSession;
let RoleSkillProfile;
let Skill;
let scriptSvc;
let usage;
let moderator;
let customer;

const DAY = 24 * 60 * 60 * 1000;
const bands = { basicMax: 10, standardMax: 12, advancedMax: 18 };

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ InterviewScript } = await import("../models/InterviewScript.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ RoleSkillProfile } = await import("../models/RoleSkillProfile.js"));
  ({ Skill } = await import("../models/Skill.js"));
  scriptSvc = await import("../services/interviewScriptService.js");
  usage = await import("../services/questionUsageService.js");
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  moderator = await User.create({ name: "Mod Ngân Hàng", email: `mod-qb-${Date.now()}@test.local`, role: "moderator" });
  customer = await User.create({ name: "Cus Ngân Hàng", email: `cus-qb-${Date.now()}@test.local`, role: "customer" });
  await Skill.create([
    { key: "react_basics", name: "React cơ bản", type: "technical", roleCategories: ["frontend"] },
    { key: "git_basics", name: "Git", type: "technical", roleCategories: ["frontend", "backend"] },
    { key: "sql_basics", name: "SQL", type: "technical", roleCategories: ["backend"] },
  ]);
  await RoleSkillProfile.create({
    roleCategory: "frontend",
    salaryBands: bands,
    skills: [
      { skillKey: "react_basics", weight: 1, isCore: true },
      { skillKey: "git_basics", weight: 0.5 },
    ],
  });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await QuestionBank.deleteMany({});
  await InterviewScript.deleteMany({});
  await InterviewSession.deleteMany({});
});

async function api(path, user = moderator) {
  const res = await fetch(`${http.baseUrl}/api/moderator${path}`, {
    headers: { Authorization: `Bearer ${mintAccessToken(user._id)}` },
  });
  return { status: res.status, body: await res.json() };
}

function question(text, extra = {}) {
  return QuestionBank.create({
    text,
    textHash: hashQuestionText(text),
    source: "platform_seed",
    status: "approved",
    seniority: "fresher",
    stage: "technical",
    questionType: "technical_concept",
    difficulty: "basic",
    ...extra,
  });
}

async function approvedFrontendScript() {
  const stages = scriptSvc.loadFresherScripts().find((s) => s.roleCategory === "frontend").stages;
  return InterviewScript.create({ roleCategory: "frontend", level: "fresher", version: 1, status: "approved", approvedAt: new Date(), stages });
}

describe("Ngân hàng câu theo kịch bản", () => {
  it("trả kịch bản đang dùng, kỹ năng hồ sơ và đúng câu thuộc pool của vai trò", async () => {
    await approvedFrontendScript();
    const react = await question("React là gì và vì sao dùng virtual DOM", {
      roleCategory: "frontend",
      skillKeys: ["react_basics"],
      review: { by: moderator._id, at: new Date() },
    });
    const git = await question("Git rebase khác merge thế nào", { roleCategory: "", skillKeys: ["git_basics"] });
    const pending = await question("Giải thích hook useEffect", { roleCategory: "frontend", skillKeys: ["react_basics"], status: "pending_review", seniority: undefined });
    await question("SQL join có mấy loại", { roleCategory: "", skillKeys: ["sql_basics"] }); // kỹ năng ngoài hồ sơ frontend
    await question("Node event loop chạy thế nào", { roleCategory: "backend", skillKeys: [] }); // vai trò khác
    await question("Câu kiểu cũ không có phần", { roleCategory: "frontend", stage: null, questionType: null, difficulty: null });
    await question("Câu doanh nghiệp", { roleCategory: "frontend", orgId: customer._id, stage: "company", questionType: null, difficulty: null });

    const { status, body } = await api("/questions/overview?roleCategory=frontend");
    assert.equal(status, 200);
    assert.equal(body.scriptInUse, true);
    assert.equal(body.script.version, 1);
    assert.ok(body.script.stages.some((s) => s.stage === "technical"));
    assert.deepEqual(body.skills.map((s) => [s.skillKey, s.name, s.isCore]), [
      ["react_basics", "React cơ bản", true],
      ["git_basics", "Git", false],
    ]);
    const ids = body.questions.map((q) => String(q._id)).sort();
    assert.deepEqual(ids, [react, git, pending].map((q) => String(q._id)).sort());
    const byId = new Map(body.questions.map((q) => [String(q._id), q]));
    assert.equal(byId.get(String(react._id)).servable, true);
    assert.equal(byId.get(String(react._id)).review.by.name, "Mod Ngân Hàng");
    assert.equal(byId.get(String(pending._id)).servable, false);
  });

  it("vai trò chưa có kịch bản đang dùng thì trả bản nháp mới nhất, scriptInUse false", async () => {
    const stages = scriptSvc.loadFresherScripts().find((s) => s.roleCategory === "frontend").stages;
    await InterviewScript.create({ roleCategory: "frontend", level: "fresher", version: 2, status: "draft", stages });
    const { body } = await api("/questions/overview?roleCategory=frontend");
    assert.equal(body.scriptInUse, false);
    assert.equal(body.script.status, "draft");
  });

  it("thiếu hoặc sai vai trò → 400; customer → 403", async () => {
    assert.equal((await api("/questions/overview")).status, 400);
    assert.equal((await api("/questions/overview?roleCategory=khong_co")).status, 400);
    assert.equal((await api("/questions/overview?roleCategory=frontend", customer)).status, 403);
  });
});

describe("Danh sách câu: đã duyệt, đã áp dụng, thời gian", () => {
  it("sắp theo thời điểm duyệt mới nhất, lọc trong N ngày, kèm tên người duyệt", async () => {
    const now = Date.now();
    await question("Câu duyệt 40 ngày trước", { review: { by: moderator._id, at: new Date(now - 40 * DAY) } });
    await question("Câu duyệt hôm qua", { review: { by: moderator._id, at: new Date(now - DAY) } });
    await question("Câu duyệt 5 ngày trước", { review: { by: moderator._id, at: new Date(now - 5 * DAY) } });

    const all = (await api("/questions?status=approved&sort=approvedAt")).body.questions;
    assert.deepEqual(all.map((q) => q.text), ["Câu duyệt hôm qua", "Câu duyệt 5 ngày trước", "Câu duyệt 40 ngày trước"]);
    assert.equal(all[0].review.by.name, "Mod Ngân Hàng");

    const recent = (await api("/questions?status=approved&sort=approvedAt&approvedWithinDays=30")).body;
    assert.equal(recent.pagination.total, 2);
  });

  it("used=true chỉ lấy câu đã vào buổi, sắp theo lần dùng cuối", async () => {
    const now = Date.now();
    await question("Chưa dùng");
    await question("Dùng tuần trước", { usageCount: 4, lastUsedAt: new Date(now - 7 * DAY) });
    await question("Dùng hôm nay", { usageCount: 1, lastUsedAt: new Date(now) });

    const { body } = await api("/questions?used=true&sort=lastUsedAt");
    assert.deepEqual(body.questions.map((q) => q.text), ["Dùng hôm nay", "Dùng tuần trước"]);
    assert.equal((await api("/questions?used=true&usedWithinDays=3")).body.pagination.total, 1);
  });

  it("chi tiết câu có lịch sử kèm tên người thao tác", async () => {
    const q = await question("Câu có lịch sử", { status: "pending_review", skillKeys: ["sql"] });
    assert.equal(
      (await fetch(`${http.baseUrl}/api/moderator/questions/${q._id}/approve`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${mintAccessToken(moderator._id)}`, "Content-Type": "application/json" },
        body: JSON.stringify({ note: "ok" }),
      })).status,
      200,
    );
    const { body } = await api(`/questions/${q._id}`);
    const approve = body.question.history.find((h) => h.action === "approve");
    assert.equal(approve.actorId.name, "Mod Ngân Hàng");
    assert.equal(body.question.review.by.name, "Mod Ngân Hàng");
  });
});

describe("Ghi nhận câu đã áp dụng", () => {
  it("recordQuestionUsage tăng số lần, ghi lần cuối và buổi mẫu (câu lặp trong buổi chỉ tính 1)", async () => {
    const a = await question("Câu A áp dụng");
    const b = await question("Câu B áp dụng");
    const s = await InterviewSession.create({
      userId: customer._id,
      hrGender: "female",
      status: "in_progress",
      questions: [
        { id: "q1", question: a.text, questionBankId: a._id },
        { id: "q2", question: b.text, questionBankId: b._id },
        { id: "q3", question: a.text, questionBankId: a._id },
      ],
    });
    await usage.recordQuestionUsage(s);
    const got = await QuestionBank.findById(a._id).lean();
    assert.equal(got.usageCount, 1);
    assert.equal(got.lastUsedAt.getTime(), s.createdAt.getTime());
    assert.deepEqual(got.sampleSessionIds.map(String), [String(s._id)]);
    assert.equal((await QuestionBank.findById(b._id).lean()).usageCount, 1);
  });

  it("backfill gộp từ buổi cũ, dry run không ghi, chạy lại không đổi", async () => {
    const a = await question("Câu A cũ");
    const b = await question("Câu B cũ", { usageCount: 9 });
    const mk = (ids, createdAt) =>
      InterviewSession.create({
        userId: customer._id,
        hrGender: "female",
        status: "completed",
        questions: ids.map((q, i) => ({ id: `q${i + 1}`, question: q.text, questionBankId: q._id })),
      }).then(async (s) => {
        await InterviewSession.collection.updateOne({ _id: s._id }, { $set: { createdAt } });
        return s;
      });
    const now = Date.now();
    await mk([a, b], new Date(now - 3 * DAY));
    const last = await mk([a], new Date(now - DAY));

    const dry = await usage.backfillQuestionUsage({ dryRun: true });
    assert.equal(dry.sessions, 2);
    assert.equal(dry.changed, 2);
    assert.equal((await QuestionBank.findById(a._id).lean()).usageCount, 0);

    await usage.backfillQuestionUsage();
    const gotA = await QuestionBank.findById(a._id).lean();
    assert.equal(gotA.usageCount, 2);
    assert.equal(gotA.lastUsedAt.getTime(), now - DAY);
    assert.equal(gotA.sampleSessionIds.map(String).at(-1), String(last._id));
    const gotB = await QuestionBank.findById(b._id).lean();
    assert.equal(gotB.usageCount, 9, "không giảm số đã lưu");
    assert.equal(gotB.lastUsedAt.getTime(), now - 3 * DAY);

    assert.equal((await usage.backfillQuestionUsage()).changed, 0);
  });
});
