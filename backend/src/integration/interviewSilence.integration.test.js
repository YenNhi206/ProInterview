/**
 * Integration IV-10: dữ liệu xử lý im lặng trong phòng phỏng vấn.
 * - `PATCH /api/interviews/sessions/:id` nhận `responseStatus`, `interactionEvents` (spec mục 6.2).
 * - `GET /api/interviews/sessions/:id/room-config` trả ngưỡng chụp lúc tạo buổi (IV-18) và câu nhắc đã duyệt.
 */
import { describe, it, before, after } from "node:test";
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
let INTERVIEW_PROMPT_LINES;
let customer;
let other;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ INTERVIEW_PROMPT_LINES } = await import("../config/interviewPromptLines.js"));
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  customer = await User.create({ name: "Cus IV-10", email: `cus-iv10-${Date.now()}@test.local`, role: "customer" });
  other = await User.create({ name: "Other IV-10", email: `oth-iv10-${Date.now()}@test.local`, role: "customer" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api/interviews${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

const silence = { silenceCheckAfterSec: 12, repromptWaitSec: 6, maxReprompts: 1 };
const newSession = (extra = {}) =>
  InterviewSession.create({
    userId: customer._id,
    hrGender: "female",
    status: "in_progress",
    questions: [{ id: "q1", question: "Câu một" }, { id: "q2", question: "Câu hai" }],
    ...extra,
  });

describe("Xử lý im lặng (IV-10)", () => {
  it("PATCH lưu responseStatus và interactionEvents; sự kiện lạ bị bỏ; gửi lại thì thay cả danh sách", async () => {
    const s = await newSession();
    const at = "2026-12-09T08:00:00.000Z";
    let r = await call(customer, "PATCH", `/sessions/${s._id}`, {
      questionIndex: 0,
      transcript: "",
      responseStatus: "no_response",
      interactionEvents: [
        { type: "silence_check_played", at },
        { type: "hack_score", at },
        { type: "repeat_intro_played" },
        { type: "moved_next_no_response", at: "không phải ngày" },
      ],
    });
    assert.equal(r.status, 200);
    let saved = (await InterviewSession.findById(s._id).lean()).answers[0];
    assert.equal(saved.responseStatus, "no_response");
    assert.deepEqual(saved.interactionEvents.map((e) => e.type), ["silence_check_played", "repeat_intro_played", "moved_next_no_response"]);
    assert.equal(saved.interactionEvents[0].at.toISOString(), at);
    assert.ok(saved.interactionEvents[2].at instanceof Date);

    r = await call(customer, "PATCH", `/sessions/${s._id}`, {
      questionIndex: 0,
      transcript: "Em đã làm dự án React",
      responseStatus: "answered",
      interactionEvents: [{ type: "silence_check_played", at }],
    });
    assert.equal(r.status, 200);
    saved = (await InterviewSession.findById(s._id).lean()).answers[0];
    assert.equal(saved.responseStatus, "answered");
    assert.equal(saved.interactionEvents.length, 1);
    assert.equal(saved.transcript, "Em đã làm dự án React");
  });

  it("PATCH không gửi hai field thì giữ nguyên giá trị cũ; câu mới không gửi thì null", async () => {
    const s = await newSession();
    await call(customer, "PATCH", `/sessions/${s._id}`, { questionIndex: 0, responseStatus: "skipped", interactionEvents: [{ type: "skipped_by_candidate" }] });
    await call(customer, "PATCH", `/sessions/${s._id}`, { questionIndex: 0, transcript: "bổ sung" });
    await call(customer, "PATCH", `/sessions/${s._id}`, { questionIndex: 1, transcript: "câu hai" });
    const { answers } = await InterviewSession.findById(s._id).lean();
    const a0 = answers.find((a) => a.questionIndex === 0);
    const a1 = answers.find((a) => a.questionIndex === 1);
    assert.equal(a0.responseStatus, "skipped");
    assert.equal(a0.interactionEvents.length, 1);
    assert.equal(a1.responseStatus, null);
  });

  it("responseStatus sai → 400, không ghi", async () => {
    const s = await newSession();
    const r = await call(customer, "PATCH", `/sessions/${s._id}`, { questionIndex: 0, transcript: "x", responseStatus: "great" });
    assert.equal(r.status, 400);
    assert.equal((await InterviewSession.findById(s._id).lean()).answers.length, 0);
  });

  it("room-config trả ngưỡng của buổi và câu nhắc đã duyệt; buổi cũ dùng mặc định; buổi người khác 404", async () => {
    const planned = await newSession({
      plan: { seed: 1, scriptId: new mongoose.Types.ObjectId(), scriptVersion: 1, roleCategory: "frontend", tier: "free", salaryBand: "standard", silence },
    });
    let r = await call(customer, "GET", `/sessions/${planned._id}/room-config`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.silence, silence);
    assert.equal(r.body.promptLines.silence_check, INTERVIEW_PROMPT_LINES.silence_check);
    assert.equal(r.body.promptLines.move_next, "Không sao, chúng ta sẽ chuyển sang câu tiếp theo.");
    assert.ok(r.body.promptLines.repeat_intro && r.body.promptLines.mic_issue && r.body.promptLines.time_up);

    const legacy = await newSession();
    r = await call(customer, "GET", `/sessions/${legacy._id}/room-config`);
    assert.deepEqual(r.body.silence, { silenceCheckAfterSec: 10, repromptWaitSec: 8, maxReprompts: 2 });

    // Chưa warmup video câu nhắc → không có link, phòng đọc bằng giọng trình duyệt.
    assert.deepEqual(r.body.promptVideos, {});

    assert.equal((await call(other, "GET", `/sessions/${planned._id}/room-config`)).status, 404);
    assert.equal((await call(customer, "GET", "/sessions/khong-hop-le/room-config")).status, 400);
  });

  it("room-config trả link video câu nhắc đã có trong cache theo giới tính HR của buổi (không render mới)", async () => {
    const { cacheSet } = await import("../services/cacheService.js");
    const { videoCacheKeyOf } = await import("../services/avatarService.js");
    await cacheSet(videoCacheKeyOf(INTERVIEW_PROMPT_LINES.silence_check, { gender: "male" }), "https://cdn.test/silence-male.mp4", 600);
    await cacheSet(videoCacheKeyOf(INTERVIEW_PROMPT_LINES.repeat_intro, { gender: "female" }), "https://cdn.test/repeat-female.mp4", 600);

    const male = await newSession({ hrGender: "male" });
    let r = await call(customer, "GET", `/sessions/${male._id}/room-config`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.promptVideos, { silence_check: "https://cdn.test/silence-male.mp4" });

    const female = await newSession();
    r = await call(customer, "GET", `/sessions/${female._id}/room-config`);
    assert.deepEqual(r.body.promptVideos, { repeat_intro: "https://cdn.test/repeat-female.mp4" });
  });

  it("room-config trả video lời dẫn chuyển phần theo từng câu (câu đầu: chào + lời dẫn) và video câu đào sâu", async () => {
    const { cacheSet } = await import("../services/cacheService.js");
    const { videoCacheKeyOf } = await import("../services/avatarService.js");
    const { PROBE_LINES } = await import("../config/interviewProbes.js");
    const L = INTERVIEW_PROMPT_LINES;
    await cacheSet(videoCacheKeyOf(L.greeting, { gender: "male" }), "https://cdn.test/greeting-m.mp4", 600);
    await cacheSet(videoCacheKeyOf(L.to_cv, { gender: "male" }), "https://cdn.test/to-cv-m.mp4", 600);
    await cacheSet(videoCacheKeyOf(PROBE_LINES.probe_why.text, { gender: "male" }), "https://cdn.test/why-m.mp4", 600);

    const questions = [
      { id: "q1", question: "Câu một", transitionLineKey: "format_intro" },
      { id: "q2", question: "Câu hai" },
      { id: "q3", question: "Câu ba", transitionLineKey: "to_cv" },
      { id: "q4", question: "Câu bốn", transitionLineKey: "to_technical" },
    ];
    const pro = await newSession({ hrGender: "male", questions, plan: { seed: 1, scriptId: new mongoose.Types.ObjectId(), scriptVersion: 1, roleCategory: "frontend", tier: "pro", salaryBand: "standard", probesEnabled: true, silence } });
    let r = await call(customer, "GET", `/sessions/${pro._id}/room-config`);
    assert.equal(r.status, 200);
    // Câu 1: chào có video, lời dẫn phần chưa có → vẫn trả để phòng phát đoạn có video, đọc đoạn còn lại.
    assert.deepEqual(r.body.transitionVideos, {
      0: [
        { key: "greeting", text: L.greeting, url: "https://cdn.test/greeting-m.mp4" },
        { key: "format_intro", text: L.format_intro, url: null },
      ],
      2: [{ key: "to_cv", text: L.to_cv, url: "https://cdn.test/to-cv-m.mp4" }],
    });
    assert.deepEqual(r.body.probeVideos, { probe_why: "https://cdn.test/why-m.mp4" });

    // Giới tính khác → không lấy video của HR nam; buổi không bật câu đào sâu → không tra video đào sâu.
    const free = await newSession({ questions });
    r = await call(customer, "GET", `/sessions/${free._id}/room-config`);
    assert.deepEqual(r.body.transitionVideos, {});
    assert.deepEqual(r.body.probeVideos, {});
  });
});
