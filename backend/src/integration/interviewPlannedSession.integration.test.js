/**
 * Integration IV-08: tạo buổi phỏng vấn theo kịch bản.
 * - `GET /api/interviews/roles`, `POST /api/interviews/sessions/plan-preview` (không trừ lượt).
 * - `POST /api/interviews/sessions` có `roleCategory`: câu do plan builder chọn; Free 5 + 1, Pro 7 + 1, cộng tối đa 2 câu
 *   doanh nghiệp; `questions` trong body không đổi được câu của buổi; thiếu `roleCategory` → 400 (IV-09).
 * - `/evaluate` không nhận `questions` từ body; 2 endpoint sinh câu bằng LLM trả 410 (IV-09); pregen video theo ID câu.
 */
import { describe, it, before, after, mock } from "node:test";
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
let InterviewSession;
let Company;
let JobPost;
let CompanyRubric;
let BASELINE_QUESTIONS;
let INTERVIEW_PROMPT_LINES;
let sessionPregenTexts;
let seq = 0;

const CV_FRONTEND = "Sinh viên năm cuối. Dự án: web bán sách dùng React, gọi REST API bằng fetch. Quản lý mã nguồn bằng Git.";

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ Company } = await import("../models/Company.js"));
  ({ JobPost } = await import("../models/JobPost.js"));
  ({ CompanyRubric } = await import("../models/CompanyRubric.js"));
  ({ BASELINE_QUESTIONS } = await import("../config/baselineQuestions.js"));
  ({ INTERVIEW_PROMPT_LINES } = await import("../config/interviewPromptLines.js"));
  ({ sessionPregenTexts } = await import("../services/interviewPregenService.js"));
  const { syncFresherSkills, loadFresherSkillData } = await import("../services/interviewSkillCatalogService.js");
  const { syncFresherQuestions } = await import("../services/interviewQuestionSeedService.js");
  const { syncFresherScripts } = await import("../services/interviewScriptService.js");
  const log = () => {};
  await QuestionBank.init();
  await syncFresherSkills({ log });
  await syncFresherQuestions({ log });
  await syncFresherScripts({ log, roles: loadFresherSkillData().roles });
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function makeUser({ pro = false } = {}) {
  seq += 1;
  const expires = new Date();
  expires.setMonth(expires.getMonth() + 1);
  return User.create({
    name: pro ? "Ứng viên Pro" : "Ứng viên free",
    email: `iv08-${seq}-${Date.now()}@test.local`,
    role: "customer",
    plan: pro ? "elite_pro" : "free",
    ...(pro && { planExpiresAt: expires }),
    quota: { cvAnalysisLimit: 3, interviewLimit: 10, interviewQuestionsAllowed: 3 },
  });
}

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

const create = (user, body) => call(user, "POST", "/api/interviews/sessions", { hrGender: "female", ...body });

async function jobWithQuestions(texts) {
  seq += 1;
  const company = await Company.create({ name: `Công ty ${seq}`, slug: `iv08-co-${seq}-${Date.now()}`, status: "active" });
  const job = await JobPost.create({
    companyId: company._id,
    title: `Frontend Fresher ${seq}`,
    roleCategory: "frontend",
    level: "junior",
    status: "published",
    publishedAt: new Date(),
    requiredSkills: ["HTML", "CSS"],
  });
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
        roleCategory: "frontend",
        competencyId: "teamwork",
        status: "approved",
      }),
    );
  }
  const rubric = await CompanyRubric.create({
    companyId: company._id,
    title: `Rubric ${seq}`,
    roleCategory: "frontend",
    status: "approved",
    version: seq,
    criteria: [{ name: "Làm việc nhóm", weight: 100, shrmKey: "teamwork", questionIds: qs.map((q) => q._id) }],
  });
  await JobPost.updateOne({ _id: job._id }, { rubricId: rubric._id });
  return { company, job, rubric };
}

describe("IV-08 — màn cài đặt", () => {
  it("GET /roles: chỉ vị trí có kịch bản đã duyệt, kèm mốc lương", async () => {
    const user = await makeUser();
    const r = await call(user, "GET", "/api/interviews/roles");
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.roles.map((x) => x.key).sort(), ["backend", "frontend", "qa_tester"]);
    const fe = r.body.roles.find((x) => x.key === "frontend");
    assert.equal(fe.salaryBands.basicMax, 11);
    assert.ok(fe.name);
  });

  it("plan-preview: kỹ năng sẽ được hỏi kèm tên và lý do, không trừ lượt, không lộ câu hỏi", async () => {
    const user = await makeUser();
    const r = await call(user, "POST", "/api/interviews/sessions/plan-preview", {
      roleCategory: "frontend",
      salary: 12,
      cvText: CV_FRONTEND,
      jdText: "Yêu cầu: ReactJS, REST API, tối ưu hiệu năng web.",
    });
    assert.equal(r.status, 200, r.body.error);
    const p = r.body.preview;
    assert.equal(p.salaryBand, "standard");
    assert.equal(p.outOfRange, false);
    assert.equal(p.scoredQuestionCount, 5);
    assert.ok(Number.isInteger(p.seed));
    const react = p.skillsToAsk.find((s) => s.skillKey === "fe_react");
    assert.ok(react, JSON.stringify(p.skillsToAsk));
    assert.equal(react.reason, "Có trong CV và JD");
    assert.ok(react.name && react.name !== "fe_react");
    assert.ok(!JSON.stringify(r.body).includes("questionBankId"));
    assert.equal((await User.findById(user._id).lean()).quota.interviewUsed ?? 0, 0);
  });

  it("lương ngoài phạm vi fresher → outOfRange", async () => {
    const user = await makeUser();
    const r = await call(user, "POST", "/api/interviews/sessions/plan-preview", { roleCategory: "qa_tester", salary: 35 });
    assert.equal(r.body.preview.salaryBand, "advanced");
    assert.equal(r.body.preview.outOfRange, true);
  });
});

describe("IV-08 — tạo buổi theo kịch bản", () => {
  it("Free: 5 câu chấm + 1 kết thúc, câu đã duyệt, plan lưu kèm buổi; lời dẫn ở câu đầu mỗi phần", async () => {
    const user = await makeUser();
    const r = await create(user, { roleCategory: "frontend", salary: 12, cvText: CV_FRONTEND });
    assert.equal(r.status, 201, r.body.error);
    const s = r.body.session;
    assert.equal(s.questions.length, 6);
    assert.equal(s.questions.filter((q) => q.scored).length, 5);
    assert.equal(s.questions.at(-1).stage, "closing");
    assert.equal(s.questionsAllowed, 6);
    assert.ok(s.questions.every((q) => q.source === "plan" && q.questionBankId));
    const approved = await QuestionBank.countDocuments({ _id: { $in: s.questions.map((q) => q.questionBankId) }, status: "approved", orgId: null });
    assert.equal(approved, 6);
    // Ngân hàng câu: mỗi câu của buổi được ghi nhận đã áp dụng (tab "Đã áp dụng" trên /moderator/questions).
    const used = await QuestionBank.find({ _id: { $in: s.questions.map((q) => q.questionBankId) } }).lean();
    assert.ok(used.every((q) => q.usageCount >= 1 && q.lastUsedAt && q.sampleSessionIds.map(String).includes(String(s._id))));
    assert.equal(s.plan.tier, "free");
    assert.equal(s.plan.salaryBand, "standard");
    assert.equal(s.plan.scriptVersion, 1);
    assert.ok(s.plan.skillsToAsk.length > 0);
    assert.ok(s.questions[0].transitionLine.startsWith(INTERVIEW_PROMPT_LINES.greeting));
    assert.ok(s.questions[0].transitionLine.includes(INTERVIEW_PROMPT_LINES.format_intro));
    const tech = s.questions.filter((q) => q.stage === "technical");
    assert.equal(tech[0].transitionLine, INTERVIEW_PROMPT_LINES.to_technical);
    assert.equal(tech[1].transitionLine, "");
    assert.equal((await User.findById(user._id).lean()).quota.interviewUsed, 1);
  });

  it("Pro: 7 câu chấm + 1 kết thúc", async () => {
    const user = await makeUser({ pro: true });
    const r = await create(user, { roleCategory: "backend", salary: 14 });
    assert.equal(r.status, 201, r.body.error);
    assert.equal(r.body.session.questions.filter((q) => q.scored).length, 7);
    assert.equal(r.body.session.questions.length, 8);
    assert.equal(r.body.session.plan.tier, "pro");
  });

  it("có jobPostId: thêm tối đa 2 câu doanh nghiệp trước câu kết thúc, lưu companyQuestions", async () => {
    const { company, job, rubric } = await jobWithQuestions(["Câu DN một?", "Câu DN hai?", "Câu DN ba?"]);
    const user = await makeUser();
    const r = await create(user, { roleCategory: "frontend", salary: 12, jobPostId: String(job._id) });
    assert.equal(r.status, 201, r.body.error);
    const s = r.body.session;
    assert.equal(s.questions.length, 8);
    assert.deepEqual(s.questions.slice(-3).map((q) => q.source), ["company", "company", "plan"]);
    assert.equal(s.questions.at(-3).transitionLine, INTERVIEW_PROMPT_LINES.to_company);
    assert.equal(s.companyQuestions.length, 2);
    for (const c of s.companyQuestions) {
      assert.equal(String(c.companyId), String(company._id));
      assert.equal(String(c.jobPostId), String(job._id));
      assert.equal(String(c.rubricId), String(rubric._id));
    }
    // Kỹ năng job yêu cầu (HTML, CSS) vào nhóm B.
    assert.ok(s.plan.matchedSkills.some((m) => m.skillKey === "fe_html_css" && m.priority === "B"));
  });

  it("seed từ plan-preview → tạo buổi ra đúng bộ kỹ năng đã xem", async () => {
    const user = await makeUser();
    const input = { roleCategory: "frontend", salary: 9, cvText: CV_FRONTEND };
    const preview = await call(user, "POST", "/api/interviews/sessions/plan-preview", input);
    const r = await create(user, { ...input, seed: preview.body.preview.seed });
    assert.deepEqual(r.body.session.plan.skillsToAsk, preview.body.preview.skillsToAsk);
    assert.equal(r.body.session.plan.seed, preview.body.preview.seed);
  });

  it("gửi `questions` trong body không đổi được câu của buổi", async () => {
    const user = await makeUser();
    const injected = [{ id: "x", question: "Câu lạ do client gửi?", competencyId: "teamwork" }];
    const planned = await create(user, { roleCategory: "frontend", salary: 12, questions: injected });
    assert.equal(planned.status, 201);
    assert.ok(!planned.body.session.questions.some((q) => q.question === injected[0].question));
  });

  it("IV-09: không có `roleCategory` (luồng cũ 3 câu baseline) → 400, không trừ lượt", async () => {
    const user = await makeUser();
    const r = await create(user, { questions: BASELINE_QUESTIONS });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, "Vui lòng chọn vị trí phỏng vấn.");
    assert.equal((await User.findById(user._id).lean()).quota.interviewUsed ?? 0, 0);
  });

  it("tên buổi: vị trí ứng viên nhập, không có thì tên vị trí", async () => {
    const user = await makeUser();
    const withPosition = await create(user, { roleCategory: "frontend", salary: 12, position: "  Frontend Intern  " });
    assert.equal(withPosition.body.session.inferredRole, "Frontend Intern");
    const none = await create(user, { roleCategory: "frontend", salary: 12 });
    assert.equal(none.body.session.inferredRole, "Lập trình viên Frontend");
  });

  it("đầu vào sai → 400, không trừ lượt", async () => {
    const user = await makeUser();
    assert.equal((await create(user, { roleCategory: "khong_ton_tai", salary: 12 })).status, 400);
    assert.equal((await create(user, { roleCategory: "frontend" })).status, 400);
    assert.equal((await create(user, { roleCategory: "frontend", salary: "abc" })).status, 400);
    assert.equal((await create(user, { roleCategory: "frontend", salary: 12, jobPostId: "sai" })).status, 400);
    // Vị trí hợp lệ nhưng chưa có kịch bản phỏng vấn.
    assert.equal((await create(user, { roleCategory: "devops", salary: 12 })).status, 409);
    assert.equal((await User.findById(user._id).lean()).quota.interviewUsed ?? 0, 0);
  });

  it("lưu buổi lỗi sau khi đã trừ lượt → hoàn lại lượt, không có buổi nào", async () => {
    const user = await makeUser();
    const createMock = mock.method(InterviewSession, "create", async () => {
      throw new Error("db write failed");
    });
    try {
      const r = await create(user, { roleCategory: "frontend", salary: 12 });
      assert.equal(r.status, 500);
    } finally {
      createMock.mock.restore();
    }
    assert.equal((await User.findById(user._id).lean()).quota.interviewUsed ?? 0, 0);
    assert.equal(await InterviewSession.countDocuments({ userId: user._id }), 0);
    // Lần sau tạo bình thường, trừ đúng 1 lượt.
    assert.equal((await create(user, { roleCategory: "frontend", salary: 12 })).status, 201);
    assert.equal((await User.findById(user._id).lean()).quota.interviewUsed, 1);
  });
});

describe("IV-08 — sau khi tạo buổi", () => {
  it("IV-09: 2 endpoint sinh câu bằng LLM trả 410, buổi giữ nguyên câu", async () => {
    const user = await makeUser({ pro: true });
    const created = await create(user, { roleCategory: "frontend", salary: 12 });
    const r = await call(user, "POST", `/api/interviews/sessions/${created.body.session._id}/generate-followup-questions`, {});
    assert.equal(r.status, 410);
    assert.equal(r.body.error, "Chức năng này đã ngừng sử dụng.");
    const s = await InterviewSession.findById(created.body.session._id).lean();
    assert.equal(s.questions.length, created.body.session.questions.length);
    const g = await call(user, "POST", "/api/interviews/generate-questions", { cvText: "React" });
    assert.equal(g.status, 410);
  });

  it("/evaluate không dùng `questions` trong body", async () => {
    const user = await makeUser();
    // Phiên cũ không lưu câu (trước JB-06): body `questions` không được dùng để chấm.
    const legacy = await InterviewSession.create({ userId: user._id, hrGender: "female", status: "completed" });
    const r = await call(user, "POST", `/api/interviews/sessions/${legacy._id}/evaluate`, {
      questions: [{ question: "Câu lạ?" }],
      answers: [],
    });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, "Phiên không có câu hỏi");
  });

  it("pregen video: chỉ chữ câu của buổi (không ghép lời dẫn), không nhận chữ tự do, không đọc buổi người khác", async () => {
    const user = await makeUser();
    const other = await makeUser();
    const created = await create(user, { roleCategory: "qa_tester", salary: 11 });
    const s = created.body.session;

    const all = await sessionPregenTexts({ userId: user._id, sessionId: s._id });
    assert.equal(all.ok, true);
    assert.equal(all.texts.length, s.questions.length);
    assert.equal(all.texts[0], s.questions[0].question);
    const tech = s.questions.findIndex((q) => q.stage === "technical");
    const some = await sessionPregenTexts({ userId: user._id, sessionId: s._id, questionIndexes: [tech + 1] });
    assert.deepEqual(some.texts, [s.questions[tech + 1].question]);

    assert.equal((await sessionPregenTexts({ userId: user._id, sessionId: undefined })).status, 400);
    assert.equal((await sessionPregenTexts({ userId: user._id, sessionId: s._id, questionIndexes: ["Câu tự do?"] })).status, 400);
    assert.equal((await sessionPregenTexts({ userId: user._id, sessionId: s._id, questionIndexes: [99] })).status, 400);
    assert.equal((await sessionPregenTexts({ userId: other._id, sessionId: s._id })).status, 404);
  });
});
