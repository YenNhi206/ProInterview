/**
 * IV-19 (AIS-04): video avatar của một câu được dựng một lần rồi dùng lại cho mọi buổi sau có cùng câu.
 * Luồng thật: 2 ứng viên khác nhau tạo buổi theo kịch bản Frontend (`POST /api/interviews/sessions`), phòng phỏng vấn
 * gọi `POST /api/ai/interview/pregenerate` theo `sessionId`. D-ID giả lập bằng mock `fetch` để đếm số lần dựng video.
 * Kỳ vọng: câu buổi 2 trùng với buổi 1 lấy từ cache (không gọi D-ID), chỉ câu mới mới dựng; buổi 3 trùng hết thì
 * không gọi D-ID lần nào. Đổi giới tính người phỏng vấn thì phải dựng video riêng (ảnh và giọng khác).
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
process.env.MOCK_AI_SERVICES = "";
process.env.MOCK_AI = "";
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.AVATAR_PROVIDER = "did";
process.env.D_ID_API_KEY = "test:didkey";
process.env.ELEVENLABS_API_KEY = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness;
let http;
let User;
let InterviewSession;
let fetchMock;
/** Mỗi lần D-ID dựng video = 1 lệnh POST /talks. */
let talkCreates = 0;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  const { QuestionBank } = await import("../models/QuestionBank.js");
  const { syncFresherSkills, loadFresherSkillData } = await import("../services/interviewSkillCatalogService.js");
  const { syncFresherQuestions } = await import("../services/interviewQuestionSeedService.js");
  const { syncFresherScripts } = await import("../services/interviewScriptService.js");
  const log = () => {};
  await QuestionBank.init();
  await syncFresherSkills({ log });
  await syncFresherQuestions({ log });
  await syncFresherScripts({ log, roles: loadFresherSkillData().roles });

  const realFetch = globalThis.fetch;
  fetchMock = mock.method(globalThis, "fetch", async (url, init) => {
    const u = String(url);
    if (!u.startsWith("https://api.d-id.com")) return realFetch(url, init);
    if (u.endsWith("/talks") && init?.method === "POST") {
      talkCreates += 1;
      return new Response(JSON.stringify({ id: `tlk_${talkCreates}` }), { status: 201, headers: { "Content-Type": "application/json" } });
    }
    const id = u.split("/").pop();
    return new Response(JSON.stringify({ status: "done", result_url: `https://d-id.example/${id}.mp4` }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });

  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
});

after(async () => {
  fetchMock?.mock?.restore();
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function makeUser() {
  seq += 1;
  return User.create({
    name: `Ứng viên ${seq}`,
    email: `video-cache-${seq}-${Date.now()}@test.local`,
    role: "customer",
    plan: "free",
    quota: { cvAnalysisLimit: 3, interviewLimit: 10, interviewQuestionsAllowed: 3 },
  });
}

async function call(user, path, body) {
  const res = await fetch(`${http.baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

/** Tạo buổi theo kịch bản rồi gọi pregenerate như phòng phỏng vấn; trả chữ các câu, số lần dựng mới, số lần lấy cache. */
async function runSession({ gender = "female" } = {}) {
  const user = await makeUser();
  const created = await call(user, "/api/interviews/sessions", { roleCategory: "frontend", salary: 12, hrGender: gender });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const sessionId = created.body.session?.id ?? created.body.session?._id ?? created.body.sessionId;
  assert.ok(sessionId, "có mã buổi");
  const session = await InterviewSession.findById(sessionId).lean();
  const texts = session.questions.map((q) => q.question.trim());

  const before = talkCreates;
  const pregen = await call(user, "/api/ai/interview/pregenerate", { sessionId: String(sessionId), gender });
  assert.equal(pregen.status, 200, JSON.stringify(pregen.body));
  assert.deepEqual(pregen.body.errors, []);
  assert.equal(pregen.body.videoUrls.length, texts.length);
  assert.ok(pregen.body.videoUrls.every(Boolean), "câu nào cũng có video");
  return { texts, rendered: talkCreates - before, cacheHits: pregen.body.cacheHits, urls: pregen.body.videoUrls };
}

describe("IV-19: video câu đã dựng được dùng lại cho buổi sau có cùng câu", () => {
  let first;
  let second;

  it("buổi 1: mọi câu đều dựng mới (cache trống)", async () => {
    first = await runSession();
    assert.equal(first.cacheHits, 0);
    assert.equal(first.rendered, new Set(first.texts).size);
  });

  it("buổi 2 (ứng viên khác, cùng vị trí): câu trùng buổi 1 lấy từ cache, chỉ câu mới gọi D-ID, cùng link video", async () => {
    second = await runSession();
    const seen = new Set(first.texts);
    const shared = second.texts.filter((t) => seen.has(t));
    const fresh = new Set(second.texts.filter((t) => !seen.has(t)));
    assert.ok(shared.length >= 1, "kịch bản Frontend có câu dùng chung (ít nhất câu kết thúc)");
    assert.equal(second.cacheHits, shared.length);
    assert.equal(second.rendered, fresh.size);
    for (const t of shared) {
      assert.equal(second.urls[second.texts.indexOf(t)], first.urls[first.texts.indexOf(t)], `cùng video cho câu: ${t.slice(0, 40)}`);
    }
  });

  it("gọi pregenerate lần nữa cho câu đã có (buổi 3 trùng câu): không gọi D-ID lần nào", async () => {
    const user = await makeUser();
    const created = await call(user, "/api/interviews/sessions", { roleCategory: "frontend", salary: 12, hrGender: "female" });
    const sessionId = String(created.body.session?.id ?? created.body.session?._id ?? created.body.sessionId);
    // Đặt câu của buổi 3 trùng hết câu đã dựng ở buổi 1 và 2 (ứng viên được xếp bộ câu giống người trước).
    const known = [...new Set([...first.texts, ...second.texts])];
    const session = await InterviewSession.findById(sessionId);
    session.questions.forEach((q, i) => { q.question = known[i % known.length]; });
    await session.save();

    const before = talkCreates;
    const pregen = await call(user, "/api/ai/interview/pregenerate", { sessionId, gender: "female" });
    assert.equal(pregen.status, 200);
    assert.equal(talkCreates - before, 0, "không dựng lại video nào");
    assert.equal(pregen.body.cacheHits, session.questions.length);
  });

  it("đổi người phỏng vấn sang nam: video riêng (ảnh và giọng khác), không dùng video nữ", async () => {
    const male = await runSession({ gender: "male" });
    assert.equal(male.cacheHits, 0);
    assert.equal(male.rendered, new Set(male.texts).size);
  });
});
