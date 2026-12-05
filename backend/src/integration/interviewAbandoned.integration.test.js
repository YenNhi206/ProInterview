/**
 * N-07 (AIS-07, C-09): buổi phỏng vấn AI `in_progress` quá 24 giờ → `abandoned`, loại khỏi thống kê.
 */
import { before, after, describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

const HOUR = 3_600_000;
let harness, http, InterviewSession, markAbandonedInterviewSessions, admin, candidate;

async function session(fields = {}, ageMs = 0) {
  const doc = await InterviewSession.create({ userId: candidate._id, hrGender: "female", status: "in_progress", ...fields });
  if (ageMs) {
    // timestamps: true → đặt lại createdAt bằng updateOne (bỏ qua timestamps).
    const at = new Date(Date.now() - ageMs);
    await InterviewSession.collection.updateOne({ _id: doc._id }, { $set: { createdAt: at, updatedAt: at } });
  }
  return doc;
}

async function call(user, url, method = "GET", body) {
  const res = await fetch(`${http.baseUrl}${url}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}

before(async () => {
  harness = await startMongoHarness();
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ markAbandonedInterviewSessions } = await import("../services/interviewSessionCleanupService.js"));
  const { User } = await import("../models/User.js");
  admin = await User.create({ name: "Admin N07", email: "n07-admin@test.local", role: "admin" });
  candidate = await User.create({ name: "Ứng viên N07", email: "n07-candidate@test.local", role: "customer" });
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  if (http) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await InterviewSession.deleteMany({});
});

describe("Job đánh abandoned (N-07)", () => {
  it("chỉ buổi in_progress quá 24 giờ bị đánh; chạy lại không đổi gì", async () => {
    const old = await session({}, 25 * HOUR);
    const fresh = await session({}, 23 * HOUR);
    const oldCompleted = await session({ status: "completed", completedAt: new Date() }, 48 * HOUR);

    const now = new Date();
    assert.deepEqual(await markAbandonedInterviewSessions(now), { abandoned: 1, refunded: 0 });
    assert.deepEqual(await markAbandonedInterviewSessions(now), { abandoned: 0, refunded: 0 });

    const byId = async (d) => InterviewSession.findById(d._id).lean();
    const oldDoc = await byId(old);
    assert.equal(oldDoc.status, "abandoned");
    assert.equal(oldDoc.abandonedAt.getTime(), now.getTime());
    assert.equal((await byId(fresh)).status, "in_progress");
    assert.equal((await byId(oldCompleted)).status, "completed");
  });

  it("đúng mốc 24 giờ thì bị đánh (createdAt ≤ now − 24h)", async () => {
    const created = await session();
    const now = new Date(created.createdAt.getTime() + 24 * HOUR);
    assert.deepEqual(await markAbandonedInterviewSessions(new Date(now.getTime() - 1)), { abandoned: 0, refunded: 0 });
    assert.deepEqual(await markAbandonedInterviewSessions(now), { abandoned: 1, refunded: 0 });
  });

  it("buổi đã bỏ dở không hoàn thành lại được (409), không bị ghi đè thành completed", async () => {
    const s = await session({}, 30 * HOUR);
    await markAbandonedInterviewSessions();
    const res = await call(candidate, `/api/interviews/sessions/${s._id}/complete`, "POST", { answers: [] });
    assert.equal(res.status, 409);
    assert.equal(res.success, false);
    assert.match(res.error, /bỏ dở/);
    assert.equal((await InterviewSession.findById(s._id).lean()).status, "abandoned");
  });
});

describe("Loại abandoned khỏi thống kê (N-07)", () => {
  it("content stats, interview-metrics, số liệu trang chủ không đếm buổi bỏ dở", async () => {
    await session({ status: "completed", completedAt: new Date() });
    await session();
    await session({}, 30 * HOUR); // sẽ bị đánh abandoned
    await session({ status: "abandoned", abandonedAt: new Date() }); // bỏ dở trong 7 ngày gần nhất
    await markAbandonedInterviewSessions();
    assert.equal(await InterviewSession.countDocuments({ status: "abandoned" }), 2);

    const content = await call(admin, "/api/admin/content/stats");
    assert.equal(content.status, 200, content.error);
    assert.equal(content.content.interviewSessions, 2);
    assert.equal(content.content.interviewOps.sessions7d, 2);

    const metrics = await call(admin, "/api/admin/interview-metrics");
    assert.equal(metrics.status, 200, metrics.error);
    assert.equal(metrics.totalAllTime, 2);
    assert.equal(metrics.sessionsByDay.reduce((sum, d) => sum + d.count, 0), 2);

    const home = await (await fetch(`${http.baseUrl}/api/public/home-data`)).json();
    assert.equal(home.data.stats.totalSessions, 2);
  });
});

describe("Lịch sử phỏng vấn trên /dashboard (C-09, đề xuất ax)", () => {
  it("GET /api/interviews/sessions bỏ buổi abandoned, không trả buổi của người khác, không kèm transcript", async () => {
    const { User } = await import("../models/User.js");
    const other = await User.create({ name: "Ứng viên khác", email: `c09-other-${Date.now()}@test.local`, role: "customer" });
    const done = await session({
      status: "completed",
      completedAt: new Date(),
      inferredRole: "Backend Developer",
      answers: [{ questionIndex: 0, transcript: "Em làm backend 2 năm." }],
      feedback: { overallScore: 72, generalComment: "Trả lời rõ ý." },
    }, 2 * HOUR);
    const running = await session();
    await session({ status: "abandoned", abandonedAt: new Date() });
    await InterviewSession.create({ userId: other._id, hrGender: "male", status: "completed" });

    const res = await call(candidate, "/api/interviews/sessions");
    assert.equal(res.status, 200, res.error);
    // Mới nhất trước: buổi đã xong tạo từ 2 giờ trước.
    assert.deepEqual(res.list.map((s) => String(s._id)), [String(running._id), String(done._id)]);
    const item = res.list[1];
    assert.equal(item.status, "completed");
    assert.equal(item.inferredRole, "Backend Developer");
    assert.equal(item.feedback.overallScore, 72);
    assert.equal(item.feedback.generalComment, "Trả lời rõ ý.");
    assert.equal(item.answers, undefined);
    assert.equal(item.questions, undefined);
    assert.equal(item.feedback.perQuestion, undefined);
    // Buổi chưa chấm: không có điểm (không phải 0).
    assert.equal(res.list[0].score5, null);
  });

  // Buổi Pro cũ: 3 baseline + 2 follow-up; câu 1 có điểm moderator chấm lại (2 → 4).
  async function scoredProSession(user) {
    const q = (source) => ({ question: `Câu ${source}`, source });
    const pq = (questionIndex, overall5) => ({ questionIndex, overall5, score: overall5 * 20 });
    return InterviewSession.create({
      userId: user._id,
      hrGender: "female",
      status: "completed",
      completedAt: new Date(),
      questions: [q("baseline"), q("baseline"), q("baseline"), q("llm_followup"), q("llm_followup")],
      answers: [{ questionIndex: 1, transcript: "Trả lời câu 2.", moderatorOverride: { overall: 4, scores: {} } }],
      feedback: { overallScore: 56, perQuestion: [pq(0, 3), pq(1, 2), pq(2, 3), pq(3, 1), pq(4, 5)] },
    });
  }

  it("score5 tính như trang kết quả: thang 5, điểm moderator chấm lại, user free chỉ tính câu xem được", async () => {
    await scoredProSession(candidate);
    const free = (await call(candidate, "/api/interviews/sessions")).list[0];
    // Free: (3 + 4 + 3) / 3 — bỏ 2 câu follow-up bị khóa, câu 2 lấy điểm moderator thay vì 2.
    assert.equal(free.score5, 3.3);
    assert.equal(free.scoredQuestionCount, 3);
    assert.equal(free.lockedQuestionCount, 2);

    const { User } = await import("../models/User.js");
    const pro = await User.create({
      name: "Ứng viên Pro", email: `c09-pro-${Date.now()}@test.local`, role: "customer",
      plan: "starter_pro", planExpiresAt: new Date(Date.now() + 10 * 24 * HOUR),
    });
    await scoredProSession(pro);
    const proItem = (await call(pro, "/api/interviews/sessions")).list[0];
    // Pro: (3 + 4 + 3 + 1 + 5) / 5.
    assert.equal(proItem.score5, 3.2);
    assert.equal(proItem.lockedQuestionCount, 0);
  });

  it("tạo buổi không có inferredRole thì lấy vị trí ứng viên nhập làm tên buổi", async () => {
    const { User } = await import("../models/User.js");
    const u = await User.create({
      name: "Ứng viên vị trí", email: `c09-role-${Date.now()}@test.local`, role: "customer",
      quota: { interviewUsed: 0, interviewLimit: 5, resetAt: new Date(Date.now() + 10 * 24 * HOUR) },
    });
    const withPosition = await call(u, "/api/interviews/sessions", "POST", { hrGender: "female", position: "  Kế toán tổng hợp  " });
    assert.equal(withPosition.status, 201, withPosition.error);
    assert.equal((await InterviewSession.findById(withPosition.session._id).lean()).inferredRole, "Kế toán tổng hợp");

    const explicit = await call(u, "/api/interviews/sessions", "POST", { hrGender: "female", position: "Kế toán", inferredRole: "Kế toán thuế" });
    assert.equal((await InterviewSession.findById(explicit.session._id).lean()).inferredRole, "Kế toán thuế");

    const none = await call(u, "/api/interviews/sessions", "POST", { hrGender: "female" });
    assert.equal((await InterviewSession.findById(none.session._id).lean()).inferredRole, "");
  });
});

describe("Hoàn lượt buổi bỏ dở chưa có câu trả lời (BR-11, đề xuất al)", () => {
  let User;
  const RESET = new Date("2027-01-01T00:00:00Z");

  before(async () => {
    ({ User } = await import("../models/User.js"));
  });

  async function userWithUsed(used, resetAt = RESET) {
    const u = await User.create({
      name: "Ứng viên hoàn lượt", email: `n07-refund-${Date.now()}-${Math.random()}@test.local`, role: "customer",
      quota: { interviewUsed: used, interviewLimit: 3, resetAt },
    });
    return u;
  }

  async function oldSession(user, fields = {}) {
    const doc = await InterviewSession.create({ userId: user._id, hrGender: "female", status: "in_progress", ...fields });
    const at = new Date(Date.now() - 30 * HOUR);
    await InterviewSession.collection.updateOne({ _id: doc._id }, { $set: { createdAt: at, updatedAt: at } });
    return doc;
  }

  const usedOf = async (u) => (await User.findById(u._id).lean()).quota.interviewUsed;
  const chargeOf = async (s) => (await InterviewSession.findById(s._id).lean()).quotaCharge;

  it("buổi không có câu trả lời: hoàn 1 lượt, ghi refundedAt; chạy lại không hoàn thêm", async () => {
    const u = await userWithUsed(2);
    const s = await oldSession(u, { quotaCharge: { resetAt: RESET } });

    assert.deepEqual(await markAbandonedInterviewSessions(), { abandoned: 1, refunded: 1 });
    assert.equal(await usedOf(u), 1);
    assert.ok((await chargeOf(s)).refundedAt);

    assert.deepEqual(await markAbandonedInterviewSessions(), { abandoned: 0, refunded: 0 });
    assert.equal(await usedOf(u), 1);
  });

  it("câu trả lời chỉ có khoảng trắng vẫn tính là chưa trả lời; có transcript thật thì không hoàn", async () => {
    const u = await userWithUsed(2);
    await oldSession(u, { quotaCharge: { resetAt: RESET }, answers: [{ questionIndex: 0, transcript: "   " }] });
    const answered = await oldSession(u, { quotaCharge: { resetAt: RESET }, answers: [{ questionIndex: 0, transcript: "Em làm backend 2 năm." }] });

    assert.deepEqual(await markAbandonedInterviewSessions(), { abandoned: 2, refunded: 1 });
    assert.equal(await usedOf(u), 1);
    assert.equal((await chargeOf(answered)).refundedAt, null);
  });

  it("kỳ quota đã đổi (reset tháng / mua gói): không hoàn, ghi refundSkipped", async () => {
    const u = await userWithUsed(0, new Date("2027-02-01T00:00:00Z"));
    const s = await oldSession(u, { quotaCharge: { resetAt: RESET } });

    assert.deepEqual(await markAbandonedInterviewSessions(), { abandoned: 1, refunded: 0 });
    assert.equal(await usedOf(u), 0);
    const charge = await chargeOf(s);
    assert.equal(charge.refundSkipped, "period_changed");
    assert.equal(charge.refundedAt, null);
    // Lần chạy sau không thử lại.
    assert.deepEqual(await markAbandonedInterviewSessions(), { abandoned: 0, refunded: 0 });
  });

  it("interviewUsed đã là 0 thì không xuống âm; buổi cũ không có quotaCharge thì không hoàn", async () => {
    const zero = await userWithUsed(0);
    const zs = await oldSession(zero, { quotaCharge: { resetAt: RESET } });
    const legacyUser = await userWithUsed(1);
    const legacy = await oldSession(legacyUser);

    assert.deepEqual(await markAbandonedInterviewSessions(), { abandoned: 2, refunded: 0 });
    assert.equal(await usedOf(zero), 0);
    assert.equal((await chargeOf(zs)).refundSkipped, "nothing_used");
    assert.equal(await usedOf(legacyUser), 1);
    assert.equal((await InterviewSession.findById(legacy._id).lean()).quotaCharge, undefined);
  });

  it("POST /api/interviews/sessions ghi quotaCharge.resetAt theo kỳ quota lúc trừ lượt", async () => {
    const future = new Date(Date.now() + 10 * 24 * HOUR);
    const u = await userWithUsed(0, future);
    const res = await call(u, "/api/interviews/sessions", "POST", { hrGender: "female" });
    assert.equal(res.status, 201, res.error);
    const saved = await InterviewSession.findById(res.session._id).lean();
    assert.equal(saved.quotaCharge.resetAt.getTime(), future.getTime());
    assert.equal(await usedOf(u), 1);
  });
});
