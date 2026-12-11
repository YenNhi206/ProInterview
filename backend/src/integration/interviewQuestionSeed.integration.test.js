/**
 * Integration IV-02: 78 câu seed fresher trong QuestionBank, lọc và sửa field mới trên /api/moderator/questions.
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
let syncFresherSkills;
let syncFresherQuestions;
let loadFresherQuestions;
let applyDeprecationPolicy;
let moderator;
const quiet = () => {};

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ syncFresherSkills } = await import("../services/interviewSkillCatalogService.js"));
  ({ syncFresherQuestions, loadFresherQuestions } = await import("../services/interviewQuestionSeedService.js"));
  ({ applyDeprecationPolicy } = await import("../services/questionBankService.js"));
  await QuestionBank.init();
  await syncFresherSkills({ log: quiet });
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  moderator = await User.create({ name: "Mod IV-02", email: `mod-iv02-${Date.now()}@test.local`, role: "moderator" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await QuestionBank.deleteMany({});
});

function api(method, path, body) {
  return fetch(`${http.baseUrl}/api/moderator${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(moderator._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

async function listCount(query) {
  const res = await api("GET", `/questions?status=approved&limit=100&${query}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  return { total: body.pagination.total, questions: body.questions };
}

const bySeed = (seedId) => QuestionBank.findOne({ seedId }).lean();

describe("Đồng bộ câu seed fresher (IV-02)", () => {
  it("dry run không ghi; chạy thật tạo 78 câu approved; chạy lại không trùng", async () => {
    const dry = await syncFresherQuestions({ dryRun: true, log: quiet });
    assert.equal(dry.created.length, 78);
    assert.equal(await QuestionBank.countDocuments(), 0);

    const first = await syncFresherQuestions({ log: quiet });
    assert.equal(first.created.length, 78);
    assert.equal(await QuestionBank.countDocuments({ source: "platform_seed", status: "approved", orgId: null }), 78);

    const second = await syncFresherQuestions({ log: quiet });
    assert.equal(second.created.length, 0);
    assert.equal(second.kept.length, 78);
    assert.equal(await QuestionBank.countDocuments(), 78);

    const q = await bySeed("FE-JS-02");
    assert.equal(q.stage, "technical");
    assert.equal(q.difficulty, "standard");
    assert.deepEqual(q.skillKeys, ["js_core"]);
    assert.equal(q.roleCategory, "frontend");
    assert.equal(q.seniority, "fresher");
    assert.equal(q.answerTimeSec, 150);
    assert.ok(q.answerGuide.keyPoints.length > 0 && q.answerGuide.redFlags.length > 0);
    // Nguyên văn file seed.
    const fromFile = loadFresherQuestions().find((x) => x.seedId === "FE-JS-02");
    assert.equal(q.text, fromFile.text);

    const opening = await bySeed("OP-01");
    assert.equal(opening.scoreWeight, 0.5);
    assert.equal(opening.roleCategory, "");
    const closing = await bySeed("CL-01");
    assert.equal(closing.scored, false);
    const behavioral = await bySeed("BH-04");
    assert.equal(behavioral.competencyId, "teamwork"); // collaboration → teamwork (IV-00)
  });

  it("câu moderator đã sửa không bị ghi đè khi chạy lại, được báo diverged", async () => {
    await syncFresherQuestions({ log: quiet });
    const edited = "Closure trong JavaScript là gì? Cho một ví dụ thực tế bạn đã dùng trong dự án.";
    await QuestionBank.updateOne({ seedId: "FE-JS-02" }, { $set: { text: edited, textHash: hashQuestionText(edited) } });

    const again = await syncFresherQuestions({ log: quiet });
    assert.deepEqual(again.diverged, ["FE-JS-02"]);
    assert.equal((await bySeed("FE-JS-02")).text, edited);
    assert.equal(await QuestionBank.countDocuments(), 78);
  });

  it("câu cũ trùng chữ được gắn seedId, không tạo bản thứ hai", async () => {
    const text = loadFresherQuestions().find((x) => x.seedId === "BH-05").text;
    await QuestionBank.create({ text, source: "moderator", status: "approved", textHash: hashQuestionText(text), competencyId: "problem_solving" });

    const s = await syncFresherQuestions({ log: quiet });
    assert.deepEqual(s.adopted, ["BH-05"]);
    assert.equal(await QuestionBank.countDocuments(), 78);
    const adopted = await bySeed("BH-05");
    assert.equal(adopted.source, "moderator");
    assert.equal(adopted.stage, "behavioral");
    assert.equal(adopted.difficulty, "standard");
  });

  it("seedId unique khi có; câu không có seedId không bị chặn", async () => {
    await syncFresherQuestions({ log: quiet });
    await assert.rejects(
      QuestionBank.create({ text: "Một câu khác hẳn để thử trùng seedId", source: "moderator", textHash: hashQuestionText("x1"), seedId: "OP-01" }),
      (err) => err.code === 11000,
    );
    await QuestionBank.create({ text: "Câu không seed thứ nhất cho test", source: "moderator", textHash: hashQuestionText("a") });
    await QuestionBank.create({ text: "Câu không seed thứ hai cho test", source: "moderator", textHash: hashQuestionText("b") });
  });

  it("buổi kiểu cũ không lấy câu có cấu trúc làm câu thay thế", async () => {
    await syncFresherQuestions({ log: quiet });
    const old = "Câu kiểu cũ đã bị khai tử dùng để thử thay thế";
    await QuestionBank.create({ text: old, source: "llm_followup", status: "deprecated", textHash: hashQuestionText(old), competencyId: "communication" });

    const out = await applyDeprecationPolicy([{ question: old, competencyId: "communication" }]);
    assert.equal(out.replaced, 0);
    assert.equal(out.fallback, 1);
    const picked = await QuestionBank.findById(out.questions[0].questionBankId).lean();
    assert.equal(picked.stage ?? null, null);
    assert.equal(picked.seedId, undefined);
  });
});

describe("/api/moderator/questions lọc và sửa field mới (IV-02)", () => {
  beforeEach(async () => {
    await syncFresherQuestions({ log: quiet });
  });

  it("lọc theo phần, vai trò, kỹ năng, độ khó, loại câu", async () => {
    assert.equal((await listCount("stage=technical&roleCategory=frontend")).total, 16);
    assert.equal((await listCount("stage=technical&roleCategory=backend")).total, 17);
    assert.equal((await listCount("roleCategory=shared")).total, 19);

    const git = await listCount("skillKey=git");
    assert.deepEqual(git.questions.map((q) => q.seedId).sort(), ["GIT-01", "GIT-02"]);

    const advanced = await listCount("stage=technical&difficulty=advanced&roleCategory=qa_tester");
    assert.ok(advanced.total >= 3);
    assert.ok(advanced.questions.every((q) => q.difficulty === "advanced" && q.roleCategory === "qa_tester"));

    assert.equal((await listCount("questionType=situational")).total, 4);
    assert.equal((await listCount("source=platform_seed")).total, 78);

    const legacyText = "Câu kiểu cũ đã duyệt không có phần phỏng vấn";
    await QuestionBank.create({ text: legacyText, source: "moderator", status: "approved", textHash: hashQuestionText(legacyText) });
    const legacy = await listCount("stage=legacy");
    assert.deepEqual(legacy.questions.map((q) => q.text), [legacyText]);
  });

  it("lọc sai giá trị trả 400", async () => {
    assert.equal((await api("GET", "/questions?stage=xyz")).status, 400);
    assert.equal((await api("GET", "/questions?roleCategory=khong_co")).status, 400);
    assert.equal((await api("GET", "/questions?difficulty=hard")).status, 400);
  });

  it("sửa chữ câu không làm mất field mới", async () => {
    const q = await bySeed("BE-DB-02");
    const text = "Index trong cơ sở dữ liệu là gì? Khi nào nên tạo index, và index có nhược điểm gì?";
    const res = await api("PATCH", `/questions/${q._id}`, { text, reason: "Sửa câu cho dễ đọc" });
    assert.equal(res.status, 200);
    const after = await QuestionBank.findById(q._id).lean();
    assert.equal(after.text, text);
    for (const f of ["seedId", "stage", "questionType", "difficulty", "roleCategory", "answerTimeSec", "scored", "scoreWeight", "source", "status"]) {
      assert.deepEqual(after[f], q[f], f);
    }
    assert.deepEqual(after.skillKeys, q.skillKeys);
    assert.deepEqual(after.answerGuide, q.answerGuide);
    assert.equal(after.revisions.length, 1);
  });

  it("sửa độ khó, kỹ năng, gợi ý chấm; gửi nửa answerGuide thì nửa kia giữ nguyên", async () => {
    const q = await bySeed("FE-PF-01");
    const res = await api("PATCH", `/questions/${q._id}`, {
      difficulty: "advanced",
      skillKeys: ["fe_performance", "web_http_api"],
      answerGuide: { keyPoints: ["Đo bằng DevTools trước khi sửa"] },
      answerTimeSec: 200,
      reason: "Chỉnh độ khó theo phản hồi",
    });
    assert.equal(res.status, 200);
    const after = await QuestionBank.findById(q._id).lean();
    assert.equal(after.difficulty, "advanced");
    assert.deepEqual(after.skillKeys, ["fe_performance", "web_http_api"]);
    assert.deepEqual(after.answerGuide.keyPoints, ["Đo bằng DevTools trước khi sửa"]);
    assert.deepEqual(after.answerGuide.redFlags, q.answerGuide.redFlags);
    assert.equal(after.answerTimeSec, 200);
    assert.equal(after.text, q.text);
    assert.equal(after.revisions.length, 0);
    assert.equal(after.history.at(-1).action, "edit");
  });

  it("kỹ năng lạ, loại câu sai phần, câu kỹ thuật bỏ độ khó → 400", async () => {
    const q = await bySeed("FE-RE-01");
    const cases = [
      { skillKeys: ["khong_co_skill"] },
      { questionType: "behavioral" },
      { difficulty: null },
      { skillKeys: [] },
    ];
    for (const body of cases) {
      const res = await api("PATCH", `/questions/${q._id}`, { ...body, reason: "Thử dữ liệu sai" });
      assert.equal(res.status, 400, JSON.stringify(body));
    }
    const unchanged = await QuestionBank.findById(q._id).lean();
    assert.equal(unchanged.difficulty, "basic");
    assert.deepEqual(unchanged.skillKeys, ["fe_react"]);
  });

  it("GET /skills trả danh mục kỹ năng cho bộ lọc", async () => {
    const res = await api("GET", "/skills");
    assert.equal(res.status, 200);
    const body = await res.json();
    const keys = body.skills.map((s) => s.key);
    assert.ok(keys.includes("js_core") && keys.includes("qa_sql") && keys.includes("communication"));
    assert.ok(body.skills.every((s) => s.name && s.type));
  });
});
