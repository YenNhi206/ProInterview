/**
 * Integration IV-07: planInterviewSession đọc kịch bản approved, hồ sơ vai trò, câu seed đã duyệt,
 * lịch sử 3 buổi gần nhất và câu doanh nghiệp JB-06.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness;
let QuestionBank;
let hashQuestionText;
let InterviewScript;
let InterviewSession;
let Company;
let JobPost;
let CompanyRubric;
let planInterviewSession;
let seq = 0;
const userId = new mongoose.Types.ObjectId();

before(async () => {
  harness = await startMongoHarness();
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ InterviewScript } = await import("../models/InterviewScript.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ Company } = await import("../models/Company.js"));
  ({ JobPost } = await import("../models/JobPost.js"));
  ({ CompanyRubric } = await import("../models/CompanyRubric.js"));
  ({ planInterviewSession } = await import("../services/interviewPlanService.js"));
  const { syncFresherSkills, loadFresherSkillData } = await import("../services/interviewSkillCatalogService.js");
  const { syncFresherQuestions } = await import("../services/interviewQuestionSeedService.js");
  const { syncFresherScripts } = await import("../services/interviewScriptService.js");
  const log = () => {};
  await QuestionBank.init();
  await syncFresherSkills({ log });
  await syncFresherQuestions({ log });
  await syncFresherScripts({ log, roles: loadFresherSkillData().roles });
});

after(async () => {
  await stopMongoHarness(harness);
});

beforeEach(async () => {
  await InterviewSession.deleteMany({});
});

async function jobWithQuestions(texts, { roleCategory = "frontend" } = {}) {
  seq += 1;
  const company = await Company.create({ name: `Công ty ${seq}`, slug: `iv07-co-${seq}-${Date.now()}`, status: "active" });
  const job = await JobPost.create({ companyId: company._id, title: `Job ${seq}`, roleCategory, level: "junior", status: "published", publishedAt: new Date() });
  const qs = [];
  for (const text of texts) {
    qs.push(
      await QuestionBank.create({
        text,
        originalText: text,
        textHash: hashQuestionText(text),
        orgId: company._id,
        jobPostId: job._id,
        source: "org_template",
        roleCategory,
        competencyId: "teamwork",
        status: "approved",
      }),
    );
  }
  const rubric = await CompanyRubric.create({
    companyId: company._id,
    title: `Rubric ${seq}`,
    roleCategory,
    status: "approved",
    version: seq,
    criteria: [{ name: "Làm việc nhóm", weight: 100, shrmKey: "teamwork", questionIds: qs.map((q) => q._id) }],
  });
  await JobPost.updateOne({ _id: job._id }, { rubricId: rubric._id });
  return { company, job, rubric };
}

describe("planInterviewSession (IV-07)", () => {
  it("Free: 5 câu chấm + 1 kết thúc, câu đều đã duyệt; plan ghi kịch bản, khoảng lương, seed", async () => {
    const r = await planInterviewSession({ userId, roleCategory: "frontend", tier: "free", salary: 12, seed: 11 });
    assert.equal(r.ok, true, r.error);
    assert.equal(r.questions.filter((q) => q.scored).length, 5);
    assert.equal(r.questions.at(-1).stage, "closing");
    assert.equal(r.plan.salaryBand, "standard");
    assert.equal(r.plan.outOfRange, false);
    assert.equal(r.plan.scriptVersion, 1);
    assert.equal(r.plan.seed, 11);
    assert.deepEqual(r.plan.questionGaps, []);
    const approved = await QuestionBank.countDocuments({ _id: { $in: r.questions.map((q) => q.questionBankId) }, status: "approved" });
    assert.equal(approved, r.questions.length);
  });

  it("cùng seed → cùng kế hoạch", async () => {
    const a = await planInterviewSession({ userId, roleCategory: "backend", tier: "pro", salary: 20, seed: 5 });
    const b = await planInterviewSession({ userId, roleCategory: "backend", tier: "pro", salary: 20, seed: 5 });
    assert.deepEqual(a.questions.map((q) => String(q.questionBankId)), b.questions.map((q) => String(q.questionBankId)));
    assert.equal(a.plan.salaryBand, "advanced");
  });

  it("lương ngoài phạm vi fresher → advanced + outOfRange", async () => {
    const r = await planInterviewSession({ userId, roleCategory: "qa_tester", tier: "free", salary: 40, seed: 1 });
    assert.equal(r.plan.salaryBand, "advanced");
    assert.equal(r.plan.outOfRange, true);
  });

  it("câu bị gỡ duyệt không vào kế hoạch", async () => {
    await QuestionBank.updateOne({ seedId: "OP-01" }, { status: "archived" });
    try {
      const r = await planInterviewSession({ userId, roleCategory: "frontend", tier: "free", salary: 12, seed: 2 });
      assert.equal(r.questions.find((q) => q.stage === "opening").seedId, "OP-02");
    } finally {
      await QuestionBank.updateOne({ seedId: "OP-01" }, { status: "approved" });
    }
  });

  it("đọc lịch sử 3 buổi gần nhất: tránh câu mở đầu đã gặp", async () => {
    const first = await planInterviewSession({ userId, roleCategory: "frontend", tier: "free", salary: 12, seed: 3 });
    await InterviewSession.collection.insertOne({
      userId,
      createdAt: new Date(),
      questions: first.questions.map((q) => ({ question: q.text, questionBankId: q.questionBankId })),
    });
    const second = await planInterviewSession({ userId, roleCategory: "frontend", tier: "free", salary: 12, seed: 3 });
    assert.equal(first.questions[0].seedId, "OP-01");
    assert.equal(second.questions[0].seedId, "OP-02");
  });

  it("có jobPostId: phần doanh nghiệp lấy câu JB-06 của job, trước phần kết thúc", async () => {
    const { company, job, rubric } = await jobWithQuestions(["Câu DN 1?", "Câu DN 2?", "Câu DN 3?"]);
    const r = await planInterviewSession({ userId, roleCategory: "frontend", tier: "free", salary: 12, jobPostId: job._id, seed: 4 });
    const company2 = r.questions.filter((q) => q.stage === "company");
    assert.equal(company2.length, 2);
    for (const q of company2) {
      assert.equal(q.source, "company");
      assert.equal(String(q.companyId), String(company._id));
      assert.equal(String(q.jobPostId), String(job._id));
      assert.equal(String(q.rubricId), String(rubric._id));
    }
    assert.deepEqual(r.questions.slice(-3).map((q) => q.stage), ["company", "company", "closing"]);
  });

  it("vai trò chưa có kịch bản approved → 409", async () => {
    await InterviewScript.updateOne({ roleCategory: "frontend", status: "approved" }, { status: "archived", archivedAt: new Date() });
    try {
      const r = await planInterviewSession({ userId, roleCategory: "frontend", tier: "free", salary: 12 });
      assert.equal(r.ok, false);
      assert.equal(r.status, 409);
    } finally {
      await InterviewScript.updateOne({ roleCategory: "frontend", status: "archived" }, { status: "approved", $unset: { archivedAt: 1 } });
    }
  });

  it("đầu vào sai → 400", async () => {
    assert.equal((await planInterviewSession({ userId, roleCategory: "frontend", tier: "gold", salary: 12 })).status, 400);
    assert.equal((await planInterviewSession({ userId, roleCategory: "frontend", tier: "free", salary: "x" })).status, 400);
  });
});
