/**
 * Integration IV-16: trọn luồng phỏng vấn AI mới (spec AI interview revamp) trên một buổi Pro thật qua HTTP.
 * Tạo buổi theo kịch bản (IV-08) → cấu hình phòng (IV-10) → trả lời, một câu im lặng tới hết lượt nhắc (IV-10) →
 * câu đào sâu (IV-15) → hoàn thành, AI chấm nháp (IV-11) → ứng viên chưa thấy điểm → moderator nhận, xem, chốt (IV-12)
 * → ứng viên thấy kết quả đã duyệt và nhận thông báo (IV-13) → Quality Dashboard đếm buổi đã chốt (IV-14).
 */
import { describe, it, before, after } from "node:test";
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
delete process.env.INTERVIEW_PROBES_ENABLED;

let harness, http, User, InterviewSession, ModerationItem, Notification, settleDraftEvaluations;
const realFetch = globalThis.fetch;
const llmKinds = [];

const isProbeCall = (body) => body.messages.some((m) => m.role === "system" && m.content.includes("câu hỏi đào sâu"));
const CV_FRONTEND = "Sinh viên năm cuối. Dự án: web bán sách dùng React, gọi REST API bằng fetch. Quản lý mã nguồn bằng Git.";
const ANSWER = "Em làm phần giao diện của dự án bán sách bằng React, chia component theo trang và gọi API lấy danh sách sách.";

before(async () => {
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("http://llm.stub.local")) {
      const body = JSON.parse(init.body);
      const user = body.messages.find((m) => m.role === "user")?.content ?? "";
      let content;
      if (isProbeCall(body)) {
        llmKinds.push("probe");
        content = JSON.stringify({ key: "probe_result", reason: "Chưa nêu kết quả." });
      } else {
        llmKinds.push("eval");
        const idx = [...user.matchAll(/question_index\D{0,5}(\d+)/g)].map((m) => Number(m[1]));
        content = JSON.stringify({
          overall_comment: "Nhận xét nháp của AI",
          questions: [...new Set(idx)].map((i) => ({
            question_index: i, scores: { clarity: 3, structure: 3, relevance: 4, credibility: 3 }, overall: 3, shrm_level: "developing", strengths: ["Có ví dụ"],
          })),
        });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 400, completion_tokens: 80 } }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    }
    return realFetch(url, init);
  };
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ ModerationItem } = await import("../models/ModerationItem.js"));
  ({ Notification } = await import("../models/Notification.js"));
  ({ settleDraftEvaluations } = await import("../services/interviewEvaluationService.js"));
  const { QuestionBank } = await import("../models/QuestionBank.js");
  const { syncFresherSkills, loadFresherSkillData } = await import("../services/interviewSkillCatalogService.js");
  const { syncFresherQuestions } = await import("../services/interviewQuestionSeedService.js");
  const { syncFresherScripts } = await import("../services/interviewScriptService.js");
  const log = () => {};
  await QuestionBank.init();
  await syncFresherSkills({ log });
  await syncFresherQuestions({ log });
  await syncFresherScripts({ log, roles: loadFresherSkillData().roles });
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  globalThis.fetch = realFetch;
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

describe("IV-16 trọn luồng phỏng vấn AI", () => {
  it("tạo buổi → im lặng → đào sâu → chấm nháp → duyệt → chốt → ứng viên thấy kết quả", async () => {
    const expires = new Date();
    expires.setMonth(expires.getMonth() + 1);
    const candidate = await User.create({
      name: "Ứng viên IV-16", email: `iv16-${Date.now()}@test.local`, role: "customer", plan: "elite_pro", planExpiresAt: expires,
      quota: { cvAnalysisLimit: 3, interviewLimit: 10, interviewQuestionsAllowed: 3 },
    });
    const moderator = await User.create({ name: "Mod IV-16", email: `mod-iv16-${Date.now()}@test.local`, role: "moderator" });

    // 1. Tạo buổi theo kịch bản đã duyệt (Pro: 7 câu chấm + 1 câu kết thúc), bật câu đào sâu.
    const created = await call(candidate, "POST", "/interviews/sessions", { hrGender: "female", roleCategory: "frontend", salary: 12, cvText: CV_FRONTEND });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const sessionId = created.body.session._id;
    const questions = created.body.session.questions;
    assert.equal(created.body.session.evaluationStatus, "awaiting_ai");
    assert.equal(created.body.session.plan.probesEnabled, true);
    assert.ok(questions.every((q) => q.source === "plan"));
    const scored = questions.map((q, i) => ({ ...q, i })).filter((q) => q.scored !== false);
    assert.equal(scored.length, 7);

    // 2. Cấu hình phòng: ngưỡng im lặng + câu nhắc + câu đào sâu.
    const room = await call(candidate, "GET", `/interviews/sessions/${sessionId}/room-config`);
    assert.equal(room.status, 200);
    assert.ok(room.body.silence.silenceCheckAfterSec > 0);
    assert.ok(room.body.promptLines.silence_check);
    assert.equal(room.body.probes.enabled, true);

    // 3. Trả lời: câu chấm thứ hai im lặng tới hết lượt nhắc; còn lại trả lời đủ.
    const silentIndex = scored[1].i;
    for (const q of questions.map((x, i) => ({ ...x, i }))) {
      const silent = q.i === silentIndex;
      const r = await call(candidate, "PATCH", `/interviews/sessions/${sessionId}`, {
        questionIndex: q.i,
        questionText: q.question,
        transcript: silent ? "" : ANSWER,
        durationSeconds: silent ? 30 : 60,
        responseStatus: silent ? "no_response" : "answered",
        interactionEvents: silent
          ? [{ type: "silence_check_played", at: new Date().toISOString() }, { type: "moved_next_no_response", at: new Date().toISOString() }]
          : [],
      });
      assert.equal(r.status, 200);
    }

    // 4. Câu đào sâu cho câu đã trả lời đầu tiên thuộc giai đoạn được đào sâu.
    const probeTarget = scored.find((q) => q.i !== silentIndex && room.body.probes.stages.includes(q.stage));
    assert.ok(probeTarget, "kịch bản có câu thuộc giai đoạn đào sâu");
    const probe = await call(candidate, "POST", `/interviews/sessions/${sessionId}/probe`, { questionIndex: probeTarget.i, transcript: ANSWER });
    assert.equal(probe.body.probe.key, "probe_result");
    const silentProbe = await call(candidate, "POST", `/interviews/sessions/${sessionId}/probe`, { questionIndex: silentIndex, transcript: "" });
    assert.equal(silentProbe.body.probe, null, "câu im lặng không đào sâu");
    await call(candidate, "PATCH", `/interviews/sessions/${sessionId}/probe`, {
      questionIndex: probeTarget.i, transcript: "Trang tải nhanh hơn khoảng một giây sau khi em tách component.", durationSeconds: 20,
    });

    // 5. Hoàn thành → AI chấm nháp nền; ứng viên chưa thấy điểm.
    const done = await call(candidate, "POST", `/interviews/sessions/${sessionId}/complete`, {});
    assert.equal(done.status, 200);
    await settleDraftEvaluations();
    let stored = await InterviewSession.findById(sessionId).lean();
    assert.equal(stored.evaluationStatus, "pending_review");
    assert.ok(stored.aiDraftEvaluation?.perQuestion?.length);
    assert.equal(stored.feedback?.perQuestion?.length ?? 0, 0, "buổi mới không ghi feedback");
    assert.ok(llmKinds.includes("probe") && llmKinds.includes("eval"));

    const pending = await call(candidate, "POST", `/interviews/sessions/${sessionId}/evaluate`, {});
    assert.equal(pending.body.evaluationStatus, "pending_review");
    assert.equal(pending.body.evaluation, null);
    const view = await call(candidate, "GET", `/interviews/sessions/${sessionId}`);
    assert.equal(view.body.session.aiDraftEvaluation, undefined);

    // 6. Moderator: buổi nằm trong danh sách chờ duyệt, nhận, xem chi tiết, chốt.
    const list = await call(moderator, "GET", "/moderator/session-reviews");
    assert.equal(list.status, 200);
    const item = await ModerationItem.findOne({ type: "session_review", "refs.sessionId": stored._id }).lean();
    assert.ok(item);
    assert.ok(list.body.items.some((x) => String(x._id) === String(item._id)), "buổi nằm trong danh sách chờ duyệt");
    assert.equal((await call(moderator, "PATCH", `/moderator/queue/${item._id}/claim`)).status, 200);
    const detail = await call(moderator, "GET", `/moderator/session-reviews/${item._id}`);
    assert.equal(detail.status, 200);
    const silentDetail = detail.body.questions.find((q) => q.questionIndex === silentIndex);
    assert.equal(silentDetail.responseStatus, "no_response");
    assert.ok(silentDetail.interactionEvents.some((e) => e.type === "moved_next_no_response"));
    const probeDetail = detail.body.questions.find((q) => q.questionIndex === probeTarget.i);
    assert.equal(probeDetail.probe.key, "probe_result");
    assert.match(probeDetail.probe.transcript, /một giây/);

    const finalize = await call(moderator, "POST", `/moderator/session-reviews/${item._id}/finalize`, {
      mode: "ai_assisted",
      generalComment: "Trả lời có ví dụ, cần nêu kết quả đo được.",
      strengths: ["Có ví dụ dự án"],
      improvements: ["Nêu số liệu kết quả"],
      perQuestion: scored.map((q) => ({ questionIndex: q.i, overall: q.i === silentIndex ? 0 : 3, comment: "Ổn" })),
    });
    assert.equal(finalize.status, 200, JSON.stringify(finalize.body));

    // 7. Ứng viên thấy kết quả đã duyệt và nhận thông báo.
    stored = await InterviewSession.findById(sessionId).lean();
    assert.equal(stored.evaluationStatus, "finalized");
    const result = await call(candidate, "POST", `/interviews/sessions/${sessionId}/evaluate`, {});
    assert.equal(result.status, 200);
    assert.ok(result.body.review?.reviewedAt, "có thông tin chuyên gia duyệt");
    assert.deepEqual(result.body.review.improvements, ["Nêu số liệu kết quả"]);
    const notif = await Notification.findOne({ userId: candidate._id, type: "interview_feedback_ready" }).lean();
    assert.ok(notif);
    const history = await call(candidate, "GET", "/interviews/sessions");
    const row = history.body.list.find((s) => String(s._id) === String(sessionId));
    assert.equal(row.evaluationStatus, "finalized");
    assert.ok(Number.isFinite(row.feedback.overallScore));

    // 8. Quality Dashboard đếm buổi đã chốt.
    const quality = await call(moderator, "GET", "/moderator/quality/stats");
    assert.equal(quality.status, 200);
    assert.ok(quality.body.stats.sessionReviews.finalizedInPeriod >= 1);
  });
});
