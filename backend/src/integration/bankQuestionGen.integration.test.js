/**
 * Integration IV-03: Platform Moderator sinh câu nháp mở rộng theo kỹ năng, ngoài phiên phỏng vấn.
 * - `POST /api/moderator/questions/generate` → câu `orgId: null`, `pending_review`, đủ `stage`, `questionType`,
 *   `difficulty`, `skillKeys`, `answerGuide`; ghi `promptVersion` `bankq-v1`.
 * - Câu chưa duyệt không vào kế hoạch buổi; duyệt xong (`PATCH /questions/:id/approve`) thì vào được.
 * - Kỹ năng ngoài hồ sơ vị trí, vị trí sai → 400; câu trùng bị bỏ qua; candidate không gọi được.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.LLM_API_KEY = "test-key";
process.env.LLM_BASE_URL = "http://llm.stub.local/v1";
process.env.LLM_MODEL = "gpt-4o-mini";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.LLM_PROVIDER;
delete process.env.MOCK_AI_SERVICES;
delete process.env.MOCK_AI;

let harness, http, User, QuestionBank, planInterviewSession, moderator, candidate;
const realFetch = globalThis.fetch;
let llmPrompts = [];

const DRAFTS = [
  { question: "Closure trong JavaScript là gì và bạn đã dùng nó trong trường hợp nào?", question_type: "technical_concept", difficulty: "basic",
    key_points: ["Hàm nhớ biến của phạm vi bên ngoài", "Ví dụ đếm hoặc debounce"], red_flags: ["Nhầm với callback"] },
  { question: "Một vòng lặp dùng var và setTimeout in ra cùng một số. Vì sao và bạn sửa thế nào?", question_type: "technical_scenario", difficulty: "standard",
    key_points: ["var có phạm vi hàm", "Dùng let hoặc closure"], red_flags: ["Không giải thích được nguyên nhân"] },
  { question: "So sánh Promise.all và Promise.allSettled khi gọi nhiều API cùng lúc.", question_type: "technical_concept", difficulty: "advanced",
    key_points: ["all dừng khi một promise lỗi", "allSettled trả kết quả từng promise"], red_flags: [] },
  { question: "Câu thiếu ý chính sẽ bị bỏ qua khi lưu nháp", question_type: "technical_concept", difficulty: "basic", key_points: [] },
  { question: "Ngắn", key_points: ["x"] },
];

before(async () => {
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("http://llm.stub.local")) {
      const body = JSON.parse(init.body);
      llmPrompts.push(body.messages.map((m) => m.content).join("\n"));
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ questions: DRAFTS }) } }], usage: { prompt_tokens: 300, completion_tokens: 400 } }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    }
    return realFetch(url, init);
  };
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ QuestionBank } = await import("../models/QuestionBank.js"));
  ({ planInterviewSession } = await import("../services/interviewPlanService.js"));
  const { syncFresherSkills, loadFresherSkillData } = await import("../services/interviewSkillCatalogService.js");
  const { syncFresherQuestions } = await import("../services/interviewQuestionSeedService.js");
  const { syncFresherScripts } = await import("../services/interviewScriptService.js");
  const log = () => {};
  await QuestionBank.init();
  await syncFresherSkills({ log });
  await syncFresherQuestions({ log });
  await syncFresherScripts({ log, roles: loadFresherSkillData().roles });
  http = await startHttpServer((await import("../app.js")).createApp());
  moderator = await User.create({ name: "Mod IV-03", email: `mod-iv03-${Date.now()}@test.local`, role: "moderator" });
  candidate = await User.create({ name: "Ứng viên IV-03", email: `iv03-${Date.now()}@test.local`, role: "customer" });
});

after(async () => {
  globalThis.fetch = realFetch;
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(() => {
  llmPrompts = [];
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

/** Câu của kế hoạch buổi Frontend qua vài seed (kế hoạch chọn ngẫu nhiên có seed). */
async function plannedTexts() {
  const texts = new Set();
  for (let seed = 1; seed <= 6; seed += 1) {
    for (const salaryBand of ["basic", "standard", "advanced"]) {
      const r = await planInterviewSession({ roleCategory: "frontend", tier: "pro", salaryBand, seed });
      assert.equal(r.ok, true, r.error);
      for (const q of r.questions) texts.add(q.text ?? q.question);
    }
  }
  return texts;
}

describe("IV-03 sinh câu nháp mở rộng theo kỹ năng", () => {
  it("sinh nháp đủ field cấu trúc; chưa duyệt không vào buổi, duyệt xong thì vào", async () => {
    // Chỉ còn câu nháp mới cho phần kỹ thuật của Frontend, để kế hoạch chắc chắn chọn tới câu này sau khi duyệt.
    await QuestionBank.updateMany(
      { orgId: null, stage: "technical", status: "approved", roleCategory: { $in: ["frontend", ""] } },
      { $set: { status: "deprecated" } },
    );

    const r = await call(moderator, "POST", "/moderator/questions/generate", { roleCategory: "frontend", skillKey: "js_core", count: 5 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.promptVersion, "bankq-v1");
    assert.equal(r.body.questions.length, 3, "bỏ câu thiếu ý chính và câu quá ngắn");
    assert.match(llmPrompts[0], /JavaScript/i, "prompt có tên kỹ năng");
    for (const q of r.body.questions) {
      assert.equal(q.orgId, null);
      assert.equal(q.status, "pending_review");
      assert.equal(q.stage, "technical");
      assert.ok(["technical_concept", "technical_scenario"].includes(q.questionType));
      assert.ok(["basic", "standard", "advanced"].includes(q.difficulty));
      assert.deepEqual(q.skillKeys, ["js_core"]);
      assert.ok(q.answerGuide.keyPoints.length > 0);
      assert.equal(q.seniority, "fresher");
      assert.equal(q.roleCategory, "frontend");
      assert.equal(q.generatedBy.promptVersion, "bankq-v1");
    }
    const draftTexts = r.body.questions.map((q) => q.text);

    let planned = await plannedTexts();
    assert.ok(draftTexts.every((t) => !planned.has(t)), "câu chưa duyệt không vào buổi");

    for (const q of r.body.questions) {
      const ok = await call(moderator, "PATCH", `/moderator/questions/${q._id}/approve`, { note: "Ổn" });
      assert.equal(ok.status, 200);
    }
    planned = await plannedTexts();
    assert.ok(draftTexts.some((t) => planned.has(t)), "câu đã duyệt vào được kế hoạch buổi");

    // Sinh lại cùng nội dung → trùng câu đã có, bỏ qua; prompt có danh sách câu đã có để tránh lặp ý.
    const again = await call(moderator, "POST", "/moderator/questions/generate", { roleCategory: "frontend", skillKey: "js_core", difficulty: "basic" });
    assert.equal(again.status, 201);
    assert.equal(again.body.questions.length, 0);
    assert.equal(again.body.skippedDuplicates, 3);
    assert.ok(llmPrompts.at(-1).includes(draftTexts[0]));
  });

  it("kỹ năng ngoài hồ sơ vị trí, vị trí sai, thiếu tham số → 400; ứng viên → 403", async () => {
    const backendSkill = await call(moderator, "POST", "/moderator/questions/generate", { roleCategory: "frontend", skillKey: "be_rest_api" });
    assert.equal(backendSkill.status, 400);
    const badRole = await call(moderator, "POST", "/moderator/questions/generate", { roleCategory: "khong_co", skillKey: "js_core" });
    assert.equal(badRole.status, 400);
    const missing = await call(moderator, "POST", "/moderator/questions/generate", { roleCategory: "frontend" });
    assert.equal(missing.status, 400);
    const tooMany = await call(moderator, "POST", "/moderator/questions/generate", { roleCategory: "frontend", skillKey: "js_core", count: 20 });
    assert.equal(tooMany.status, 400);
    assert.equal(llmPrompts.length, 0, "không gọi LLM khi đầu vào sai");
    const denied = await call(candidate, "POST", "/moderator/questions/generate", { roleCategory: "frontend", skillKey: "js_core" });
    assert.equal(denied.status, 403);
  });
});
