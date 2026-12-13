/**
 * Integration IV-15: câu đào sâu đã duyệt (gói Pro).
 * - AI chỉ chọn key trong `PROBE_LINES`; câu đọc cho ứng viên luôn là chữ đã duyệt, key lạ từ LLM → không hỏi.
 * - Lý do chọn ghi log `interview_probe_selected` và lưu trên `answers[i].probe`.
 * - Buổi không bật (`plan.probesEnabled` false: gói Free hoặc cờ tắt), câu ngoài giai đoạn, câu quá ngắn → không gọi LLM.
 * - Tối đa 1 câu đào sâu / câu chính (gọi lại trả câu cũ, không gọi LLM lần nữa).
 * - Câu trả lời đào sâu gộp vào câu chính khi AI chấm nháp.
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

let harness, http, User, InterviewSession, logger, PROBE_LINES, probesEnabledByFlag, settleDraftEvaluations;
const realFetch = globalThis.fetch;
let probeCalls = 0;
let probeReply = { key: "probe_result", reason: "Ứng viên chưa nêu kết quả đo được." };
let evalPrompts = [];

const isProbeCall = (body) => body.messages.some((m) => m.role === "system" && m.content.includes("câu hỏi đào sâu"));

before(async () => {
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("http://llm.stub.local")) {
      const body = JSON.parse(init.body);
      const user = body.messages.find((m) => m.role === "user")?.content ?? "";
      let content;
      if (isProbeCall(body)) {
        probeCalls += 1;
        content = JSON.stringify(probeReply);
      } else {
        evalPrompts.push(user);
        const idx = [...user.matchAll(/question_index\D{0,5}(\d+)/g)].map((m) => Number(m[1]));
        const indexes = idx.length ? [...new Set(idx)] : [0, 1];
        content = JSON.stringify({
          overall_comment: "Nhận xét nháp",
          questions: indexes.map((i) => ({
            question_index: i, scores: { clarity: 4, structure: 4, relevance: 4, credibility: 4 }, overall: 4, shrm_level: "proficient", strengths: ["Rõ ràng"],
          })),
        });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 300, completion_tokens: 50 } }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    }
    return realFetch(url, init);
  };
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ logger } = await import("../config/logger.js"));
  ({ PROBE_LINES, probesEnabledByFlag } = await import("../config/interviewProbes.js"));
  ({ settleDraftEvaluations } = await import("../services/interviewEvaluationService.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  globalThis.fetch = realFetch;
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(() => {
  probeCalls = 0;
  probeReply = { key: "probe_result", reason: "Ứng viên chưa nêu kết quả đo được." };
  evalPrompts = [];
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

const LONG_ANSWER = "Em phụ trách phần backend của dự án quản lý kho, viết API nhập xuất hàng bằng Node và MongoDB.";

let seq = 0;
async function session({ probesEnabled = true } = {}) {
  seq += 1;
  const user = await User.create({ name: `IV15 ${seq}`, email: `iv15-${seq}-${Date.now()}@test.local` });
  const s = await InterviewSession.create({
    userId: user._id,
    hrGender: "female",
    status: "in_progress",
    evaluationStatus: "awaiting_ai",
    questionsAllowed: 3,
    plan: {
      tier: probesEnabled ? "pro" : "free", probesEnabled, roleCategory: "backend", salaryBand: "basic",
      scriptId: user._id, scriptVersion: 1, seed: seq,
    },
    questions: [
      { id: "p0", question: "Kể về dự án gần nhất của bạn", source: "plan", stage: "cv_experience", competencyId: "communication" },
      { id: "p1", question: "Bạn xử lý xung đột trong nhóm thế nào?", source: "plan", stage: "behavioral", competencyId: "teamwork" },
      { id: "p2", question: "Bạn có câu hỏi nào cho chúng tôi không?", source: "plan", stage: "closing", scored: false },
    ],
    answers: [
      { questionIndex: 0, questionText: "Kể về dự án gần nhất của bạn", transcript: LONG_ANSWER, responseStatus: "answered" },
    ],
  });
  return { user, session: s };
}

describe("IV-15 câu đào sâu", () => {
  it("chọn câu đã duyệt, lưu lý do, ghi log; gọi lại không gọi LLM lần nữa", async () => {
    const { user, session: s } = await session();
    const logged = [];
    const orig = logger.info;
    logger.info = (event, meta) => { if (event === "interview_probe_selected") logged.push(meta); return orig.call(logger, event, meta); };
    try {
      const r = await call(user, "POST", `/interviews/sessions/${s._id}/probe`, { questionIndex: 0, transcript: LONG_ANSWER });
      assert.equal(r.status, 200);
      assert.deepEqual(r.body.probe, { key: "probe_result", text: PROBE_LINES.probe_result.text });
    } finally {
      logger.info = orig;
    }
    assert.equal(probeCalls, 1);
    assert.equal(logged.length, 1);
    assert.equal(logged[0].key, "probe_result");
    assert.equal(logged[0].reason, "Ứng viên chưa nêu kết quả đo được.");
    assert.equal(logged[0].promptVersion, "probe-v1");

    const stored = await InterviewSession.findById(s._id).lean();
    assert.equal(stored.answers[0].probe.key, "probe_result");
    assert.equal(stored.answers[0].probe.reason, "Ứng viên chưa nêu kết quả đo được.");
    assert.equal(stored.answers[0].transcript, LONG_ANSWER, "không đổi câu trả lời câu chính");

    // Tối đa 1 câu / câu chính: LLM đổi ý cũng không đổi câu đã hỏi.
    probeReply = { key: "probe_why", reason: "khác" };
    const again = await call(user, "POST", `/interviews/sessions/${s._id}/probe`, { questionIndex: 0, transcript: LONG_ANSWER });
    assert.equal(again.body.probe.key, "probe_result");
    assert.equal(probeCalls, 1);
  });

  it("key ngoài bộ đã duyệt hoặc none → không hỏi, không lưu", async () => {
    const { user, session: s } = await session();
    probeReply = { key: "Bạn hãy kể thêm về lương mong muốn?", reason: "tự chế" };
    const r = await call(user, "POST", `/interviews/sessions/${s._id}/probe`, { questionIndex: 0, transcript: LONG_ANSWER });
    assert.equal(r.status, 200);
    assert.equal(r.body.probe, null);
    probeReply = { key: "none", reason: "Đã đủ rõ." };
    const r2 = await call(user, "POST", `/interviews/sessions/${s._id}/probe`, { questionIndex: 0, transcript: LONG_ANSWER });
    assert.equal(r2.body.probe, null);
    const stored = await InterviewSession.findById(s._id).lean();
    assert.equal(stored.answers[0].probe, undefined);
  });

  it("buổi không bật, câu kết thúc, câu quá ngắn → không gọi LLM", async () => {
    const free = await session({ probesEnabled: false });
    const r1 = await call(free.user, "POST", `/interviews/sessions/${free.session._id}/probe`, { questionIndex: 0, transcript: LONG_ANSWER });
    assert.equal(r1.body.probe, null);

    const pro = await session();
    const r2 = await call(pro.user, "POST", `/interviews/sessions/${pro.session._id}/probe`, { questionIndex: 2, transcript: LONG_ANSWER });
    assert.equal(r2.body.probe, null);
    const r3 = await call(pro.user, "POST", `/interviews/sessions/${pro.session._id}/probe`, { questionIndex: 1, transcript: "dạ em không rõ" });
    assert.equal(r3.body.probe, null);
    assert.equal(probeCalls, 0);

    // Người khác không gọi được trên buổi này.
    const r4 = await call(free.user, "POST", `/interviews/sessions/${pro.session._id}/probe`, { questionIndex: 0, transcript: LONG_ANSWER });
    assert.equal(r4.status, 404);
  });

  it("câu chính chưa lưu (PATCH chưa tới) vẫn gắn được câu đào sâu; PATCH sau không làm mất", async () => {
    const { user, session: s } = await session();
    const answer1 = "Khi nhóm bất đồng về cách chia task, em đề xuất họp ngắn để thống nhất tiêu chí rồi chia lại.";
    const r = await call(user, "POST", `/interviews/sessions/${s._id}/probe`, { questionIndex: 1, transcript: answer1 });
    assert.equal(r.body.probe.key, "probe_result");
    const patch = await call(user, "PATCH", `/interviews/sessions/${s._id}`, {
      questionIndex: 1, questionText: "Bạn xử lý xung đột trong nhóm thế nào?", transcript: answer1, responseStatus: "answered",
    });
    assert.equal(patch.status, 200);
    const stored = await InterviewSession.findById(s._id).lean();
    const a1 = stored.answers.find((a) => a.questionIndex === 1);
    assert.equal(a1.transcript, answer1);
    assert.equal(a1.probe.key, "probe_result");
  });

  it("lưu câu trả lời đào sâu; gộp vào câu chính khi AI chấm nháp", async () => {
    const { user, session: s } = await session();
    await call(user, "POST", `/interviews/sessions/${s._id}/probe`, { questionIndex: 0, transcript: LONG_ANSWER });
    const noProbe = await call(user, "PATCH", `/interviews/sessions/${s._id}/probe`, { questionIndex: 1, transcript: "x" });
    assert.equal(noProbe.status, 404);
    const saved = await call(user, "PATCH", `/interviews/sessions/${s._id}/probe`, {
      questionIndex: 0, transcript: "Thời gian nhập kho giảm từ 10 phút xuống 2 phút.", durationSeconds: 25,
    });
    assert.equal(saved.status, 200);

    const done = await call(user, "POST", `/interviews/sessions/${s._id}/complete`, {});
    assert.equal(done.status, 200);
    await settleDraftEvaluations();
    const stored = await InterviewSession.findById(s._id).lean();
    assert.equal(stored.answers[0].probe.transcript, "Thời gian nhập kho giảm từ 10 phút xuống 2 phút.");
    assert.equal(stored.answers[0].probe.durationSeconds, 25);
    assert.equal(stored.evaluationStatus, "pending_review");
    assert.ok(evalPrompts.some((p) => p.includes("Thời gian nhập kho giảm từ 10 phút xuống 2 phút.")), "AI chấm thấy câu trả lời đào sâu");
    assert.equal(stored.answers[0].transcript, LONG_ANSWER, "không ghi gộp vào DB");
  });

  it("room-config báo câu đào sâu bật/tắt; cờ môi trường tắt được", async () => {
    const pro = await session();
    const free = await session({ probesEnabled: false });
    const a = await call(pro.user, "GET", `/interviews/sessions/${pro.session._id}/room-config`);
    assert.equal(a.body.probes.enabled, true);
    assert.deepEqual(a.body.probes.stages, ["cv_experience", "technical", "behavioral"]);
    const b = await call(free.user, "GET", `/interviews/sessions/${free.session._id}/room-config`);
    assert.equal(b.body.probes.enabled, false);
    assert.equal(probesEnabledByFlag({}), true);
    assert.equal(probesEnabledByFlag({ INTERVIEW_PROBES_ENABLED: "false" }), false);
  });
});
