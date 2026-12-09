/**
 * JB-06 (quyết định JB-06 ngày 23/11/2026): chọn câu doanh nghiệp cho phỏng vấn AI chung.
 * - Có `jobPostId` thì ≤ 2 câu của job đó; không có thì ≤ 2 câu của **một** doanh nghiệp ngẫu nhiên cùng vị trí.
 * - Câu chưa qua Platform Mod / không trong rubric đã duyệt / job đã đóng thì không dùng.
 *
 * IV-09: buổi phỏng vấn chỉ còn luồng theo kịch bản, phần `company` của kế hoạch gọi `selectCompanyQuestionsForSession`
 * (IV-07). Test HTTP tạo buổi kèm câu doanh nghiệp nằm ở `interviewPlannedSession.integration.test.js`; file này kiểm
 * luật chọn câu ở mức service. Test buổi cũ 3 câu baseline + follow-up LLM đã gỡ cùng luồng đó.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness;
let Company;
let JobPost;
let QuestionBank;
let CompanyRubric;
let hashQuestionText;
let selectCompanyQuestionsForSession;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  ({ Company } = await import("../models/Company.js"));
  ({ JobPost } = await import("../models/JobPost.js"));
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ CompanyRubric } = await import("../models/CompanyRubric.js"));
  ({ selectCompanyQuestionsForSession } = await import("../services/companyInterviewQuestionService.js"));
  await QuestionBank.init();
});

after(async () => {
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await Promise.all([JobPost.deleteMany({}), QuestionBank.deleteMany({}), CompanyRubric.deleteMany({})]);
});

async function makeCompany(name) {
  seq += 1;
  return Company.create({ name, slug: `jb06-co-${seq}-${Date.now()}`, status: "active" });
}

function question(text, company, { status = "approved", jobPostId = null, roleCategory = "frontend" } = {}) {
  return QuestionBank.create({
    text,
    originalText: text,
    textHash: hashQuestionText(text),
    orgId: company._id,
    jobPostId,
    source: "org_template",
    roleCategory,
    competencyId: "teamwork",
    status,
  });
}

/** Job đang mở của công ty, rubric đã duyệt áp dụng các câu cho trước. */
async function jobWithQuestions(company, questionTexts, { roleCategory = "frontend", status = "approved" } = {}) {
  seq += 1;
  const job = await JobPost.create({ companyId: company._id, title: `Job ${seq}`, roleCategory, level: "junior", status: "published", publishedAt: new Date() });
  const qs = [];
  for (const t of questionTexts) qs.push(await question(t, company, { status, jobPostId: job._id, roleCategory }));
  const rubric = await CompanyRubric.create({
    companyId: company._id,
    title: `Rubric ${seq}`,
    roleCategory,
    status: "approved",
    version: seq,
    criteria: [{ name: "Làm việc nhóm", weight: 100, shrmKey: "teamwork", questionIds: qs.map((q) => q._id) }],
  });
  await JobPost.updateOne({ _id: job._id }, { rubricId: rubric._id });
  return { job: await JobPost.findById(job._id).lean(), questions: qs, rubric };
}

const texts = (items) => items.map((i) => i.question.text);

describe("JB-06 — chọn câu doanh nghiệp (selectCompanyQuestionsForSession)", () => {
  it("có jobPostId: tối đa 2 câu của job đó, kèm companyId / jobPostId / rubricId", async () => {
    const co = await makeCompany("Công ty A");
    const { job, rubric } = await jobWithQuestions(co, ["Câu A1?", "Câu A2?", "Câu A3?"]);
    const picked = await selectCompanyQuestionsForSession({ jobPostId: job._id, roleCategoryKeys: ["frontend"] });
    assert.equal(picked.length, 2);
    assert.ok(texts(picked).every((t) => ["Câu A1?", "Câu A2?", "Câu A3?"].includes(t)));
    for (const p of picked) {
      assert.equal(String(p.companyId), String(co._id));
      assert.equal(String(p.jobPostId), String(job._id));
      assert.equal(String(p.rubricId), String(rubric._id));
    }
  });

  it("không có jobPostId: một doanh nghiệp cùng vị trí, không lấy vị trí khác", async () => {
    await jobWithQuestions(await makeCompany("Công ty A"), ["Câu của A 1?", "Câu của A 2?"]);
    await jobWithQuestions(await makeCompany("Công ty B"), ["Câu của B 1?", "Câu của B 2?"]);
    await jobWithQuestions(await makeCompany("Công ty backend"), ["Câu backend?"], { roleCategory: "backend" });
    for (let i = 0; i < 4; i += 1) {
      const picked = await selectCompanyQuestionsForSession({ roleCategoryKeys: ["frontend"] });
      assert.equal(picked.length, 2);
      assert.equal(new Set(picked.map((p) => String(p.companyId))).size, 1, "cùng một doanh nghiệp");
      assert.ok(!texts(picked).includes("Câu backend?"));
    }
  });

  it("câu chưa qua Platform Mod, câu bị từ chối, job đã đóng: không dùng", async () => {
    const co = await makeCompany("Công ty lọc");
    const { job: pending } = await jobWithQuestions(co, ["Câu chưa qua Platform Mod?"], { status: "pending_platform_review" });
    assert.deepEqual(await selectCompanyQuestionsForSession({ jobPostId: pending._id, roleCategoryKeys: ["frontend"] }), []);

    const { job: rejectedJob, questions } = await jobWithQuestions(co, ["Câu bị từ chối?"]);
    await QuestionBank.updateOne({ _id: questions[0]._id }, { status: "rejected" });
    assert.deepEqual(await selectCompanyQuestionsForSession({ jobPostId: rejectedJob._id, roleCategoryKeys: ["frontend"] }), []);

    const { job: closed } = await jobWithQuestions(co, ["Câu job đóng?"]);
    await JobPost.updateOne({ _id: closed._id }, { status: "closed" });
    assert.deepEqual(await selectCompanyQuestionsForSession({ jobPostId: closed._id, roleCategoryKeys: ["frontend"] }), []);
  });

  it("rng cố định chọn đúng doanh nghiệp, không trùng câu giữa các job", async () => {
    const co = await makeCompany("Công ty nhiều job");
    const shared = await question("Câu dùng chung?", co);
    for (let i = 0; i < 2; i += 1) {
      seq += 1;
      const job = await JobPost.create({ companyId: co._id, title: `Job chung ${i}`, roleCategory: "frontend", level: "junior", status: "published" });
      const r = await CompanyRubric.create({ companyId: co._id, title: `R chung ${seq}`, roleCategory: "frontend", status: "approved", version: seq, criteria: [{ name: "X", weight: 100, shrmKey: "teamwork", questionIds: [shared._id] }] });
      await JobPost.updateOne({ _id: job._id }, { rubricId: r._id });
    }
    const picked = await selectCompanyQuestionsForSession({ roleCategoryKeys: ["frontend"], rng: () => 0 });
    assert.equal(picked.length, 1, "câu dùng chung ở 2 job chỉ tính 1 lần");
    assert.equal(picked[0].question.text, "Câu dùng chung?");
  });
});
