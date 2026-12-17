/**
 * M-02 / LP-21 (đề xuất b): mentor ghi đánh giá đầu vào sau buổi 0đ theo bộ tiêu chí LP-01
 * (`PUT /api/learning-paths/:id/assessment`), lưu ở `LearningPath.assessment`.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import { resetAssessmentQuota } from "../test_helpers/assessmentQuota.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, http, models, mrService, framework, mentee, mentors, seq = 0;

const files = { cv: [{ originalname: "cv.pdf", buffer: Buffer.from("cv") }], jd: [{ originalname: "jd.txt", buffer: Buffer.from("jd") }] };
const requestFields = { position: "Backend Developer", description: "Cần đánh giá năng lực Node.js và lộ trình luyện phỏng vấn.", sessionType: "mock_interview" };
const offerBody = { message: "Tôi đánh giá năng lực Node.js và đề xuất lộ trình phù hợp.", availability: "Tối thứ 3" };
const SESSIONS = [{ title: "Kể chuyện dự án theo STAR", objectives: ["Trình bày 2 dự án"], shrmKeys: ["communication"] }];
const SCORES = [
  { shrmKey: "communication", score: 2, note: "Trình bày dự án còn lan man." },
  { shrmKey: "problem_solving", score: 3, note: "" },
  { shrmKey: "technical_learning", score: null, note: "Buổi 0đ chưa đủ thời gian để xét." },
];

const pad = (n) => String(n).padStart(2, "0");
function slot(daysFromNow) {
  seq += 1;
  const d = new Date(Date.now() + 86400000 + daysFromNow * 60_000 + seq * 2 * 3_600_000);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
const actor = (user) => mrService.requestActor(String(user._id));

async function api(user, path, method = "GET", body) {
  const res = await fetch(`${http.baseUrl}/api/learning-paths${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}

/** Bản nháp lộ trình của mentors[0]; `assessment`: "confirmed" | "completed". */
async function draftPath(assessment = "completed") {
  const request = await mrService.createRequest(await actor(mentee), requestFields, files);
  const offered = await mrService.sendOffer(await actor(mentors[0].user), String(request._id), offerBody);
  await mrService.selectOffer(await actor(mentee), String(request._id), String(offered.offers[0]._id));
  await resetAssessmentQuota(mentee._id);
  const row = await mrService.acceptAssessment(await actor(mentors[0].user), String(request._id), slot(2));
  if (assessment === "completed") {
    await models.Booking.updateOne({ _id: row.assessmentBookingId }, { $set: { status: "completed", completedAt: new Date() } });
  }
  const created = await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id), totalAmount: 500_000, sessions: SESSIONS });
  assert.equal(created.status, 201, created.error);
  return created.learningPath;
}

before(async () => {
  harness = await startMongoHarness();
  models = { ...(await import("../models/index.js")), ...(await import("../models/MentorshipRequest.js")) };
  mrService = await import("../services/mentorshipRequestsService.js");
  framework = (await import("../services/competencyFramework.js")).getFramework();
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  mentee = await models.User.create({ name: "Mentee M02", email: "m02-mentee@test.local", role: "customer" });
  mentors = [];
  for (let i = 0; i < 2; i += 1) {
    const user = await models.User.create({ name: `Mentor M02 ${i}`, email: `m02-mentor-${i}@test.local`, role: "mentor" });
    const mentor = await models.Mentor.findOneAndUpdate(
      { userId: user._id },
      { $set: { userId: user._id, name: `Mentor M02 ${i}`, title: "Senior Engineer", publicId: `m02-mentor-${i}`, isActive: true, isVerified: true, available: true, pricePerHour: 300000, "pricing.platformFeeRate": 0.25, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price: 300000 }] } },
      { upsert: true, returnDocument: "after" },
    );
    mentors.push({ user, mentor });
  }
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  if (http) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("Đánh giá đầu vào sau buổi 0đ (M-02, LP-21)", () => {
  it("mentor ghi điểm theo LP-01, ghi lại thì thay toàn bộ; mentee thấy sau khi lộ trình được gửi", async () => {
    const lp = await draftPath("completed");
    assert.equal(lp.assessmentResult, null, "chưa ghi thì null");

    const saved = await api(mentors[0].user, `/${lp.id}/assessment`, "PUT", { scores: SCORES, summary: "Nền tảng ổn, cần luyện trình bày." });
    assert.equal(saved.status, 200, saved.error);
    const result = saved.learningPath.assessmentResult;
    assert.deepEqual(result.scores, SCORES);
    assert.equal(result.summary, "Nền tảng ổn, cần luyện trình bày.");
    assert.equal(result.frameworkVersion, framework.version);
    assert.ok(result.recordedAt);

    const again = await api(mentors[0].user, `/${lp.id}/assessment`, "PUT", { scores: [{ shrmKey: "teamwork", score: 4 }] });
    assert.equal(again.status, 200, again.error);
    assert.deepEqual(again.learningPath.assessmentResult.scores, [{ shrmKey: "teamwork", score: 4, note: "" }]);
    assert.equal(again.learningPath.assessmentResult.summary, "");

    const stored = await models.LearningPath.findById(lp.id).lean();
    assert.equal(stored.assessment.scores.length, 1);

    // Ghi đánh giá không bắt buộc trước khi gửi, và không chặn luồng gửi (LP-07).
    const proposed = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(proposed.status, 200, proposed.error);
    const seen = await api(mentee, `/${lp.id}`);
    assert.equal(seen.status, 200, seen.error);
    assert.deepEqual(seen.learningPath.assessmentResult.scores, [{ shrmKey: "teamwork", score: 4, note: "" }]);

    // Lộ trình đã gửi thì không sửa đánh giá được nữa.
    const locked = await api(mentors[0].user, `/${lp.id}/assessment`, "PUT", { scores: SCORES });
    assert.equal(locked.status, 409);
  });

  it("chặn khi buổi 0đ chưa hoàn thành, dữ liệu sai, hoặc không phải mentor của lộ trình", async () => {
    const pending = await draftPath("confirmed");
    let res = await api(mentors[0].user, `/${pending.id}/assessment`, "PUT", { scores: SCORES });
    assert.equal(res.status, 400);
    assert.match(res.error, /buổi đánh giá 0đ/);

    const lp = await draftPath("completed");
    const bad = [
      {},
      { scores: [] },
      { scores: [{ shrmKey: "khong_co_key", score: 3 }] },
      { scores: [{ shrmKey: "communication", score: 6 }] },
      { scores: [{ shrmKey: "communication", score: 2.5 }] },
      { scores: [{ shrmKey: "communication", score: 3 }, { shrmKey: "communication", score: 4 }] },
    ];
    for (const body of bad) {
      res = await api(mentors[0].user, `/${lp.id}/assessment`, "PUT", body);
      assert.equal(res.status, 400, JSON.stringify(body));
    }

    assert.equal((await api(mentors[1].user, `/${lp.id}/assessment`, "PUT", { scores: SCORES })).status, 404);
    assert.equal((await api(mentee, `/${lp.id}/assessment`, "PUT", { scores: SCORES })).status, 403);
    assert.equal((await models.LearningPath.findById(lp.id).lean()).assessment, null);
  });
});
