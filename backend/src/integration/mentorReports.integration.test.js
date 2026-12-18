/**
 * Báo cáo mentor: chỉ người có quan hệ với mentor (buổi hẹn thật, lộ trình đã gửi, ghi danh khóa) được báo cáo;
 * mỗi người 1 báo cáo đang mở cho mỗi mentor; admin nhận thông báo; báo cáo chung không giữ toàn bộ thu nhập mentor.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, http, models, earnings, admin, seq = 0;

async function call(user, url, method = "GET", body) {
  const res = await fetch(`${http.baseUrl}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(user ? { Authorization: `Bearer ${mintAccessToken(user._id)}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}

async function user(role = "customer") {
  seq += 1;
  return models.User.create({ name: `Người dùng ${seq}`, email: `mentor-report-${seq}@test.local`, role });
}

async function mentorFixture() {
  const owner = await user("mentor");
  const mentor = await models.Mentor.findOneAndUpdate(
    { userId: owner._id },
    { $set: { name: `Mentor ${seq}`, publicId: `mentor-report-${seq}`, isActive: true } },
    { upsert: true, returnDocument: "after" },
  );
  return { owner, mentor };
}

function booking(mentor, customer, overrides = {}) {
  seq += 1;
  return models.Booking.create({
    userId: customer._id, mentorId: mentor._id, date: "01/12/2026", timeSlot: `${String(8 + (seq % 10)).padStart(2, "0")}:00`,
    durationMinutes: 60, sessionType: "mock_interview", status: "completed", price: 250000, platformFee: 75000, vat: 0,
    totalAmount: 250000, paymentStatus: "paid", ...overrides,
  });
}

const report = (reporter, mentor, extra = {}) =>
  call(reporter, "/api/reports", "POST", {
    targetType: "mentor", targetId: mentor.publicId, reason: "unprofessional", title: "Thái độ",
    description: "Mentor nói chuyện thiếu tôn trọng trong buổi hẹn.", ...extra,
  });

const eligibility = (viewer, mentor) => call(viewer, `/api/reports/mentor-eligibility/${mentor.publicId}`);

before(async () => {
  harness = await startMongoHarness();
  models = await import("../models/index.js");
  earnings = await import("../services/mentorEarningsService.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  admin = await user("admin");
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  if (http) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("Ai được báo cáo mentor", () => {
  it("người lạ không báo cáo được và không thấy nút; booking chưa trả đã hủy cũng không tính", async () => {
    const { mentor } = await mentorFixture();
    const stranger = await user();
    await booking(mentor, stranger, { status: "cancelled", paymentStatus: "failed" });

    const elig = await eligibility(stranger, mentor);
    assert.equal(elig.status, 200);
    assert.deepEqual(elig.eligibility, { canReport: false, reason: "no_relationship" });

    const res = await report(stranger, mentor);
    assert.equal(res.status, 403);
    assert.match(res.error, /buổi hẹn, lộ trình hoặc khóa học/);
    assert.equal(await models.Report.countDocuments({ targetId: mentor._id }), 0);
  });

  it("mentor không tự báo cáo mình", async () => {
    const { owner, mentor } = await mentorFixture();
    assert.deepEqual((await eligibility(owner, mentor)).eligibility, { canReport: false, reason: "self" });
    assert.equal((await report(owner, mentor)).status, 403);
  });

  it("người có buổi hẹn đã trả tiền, lộ trình đã gửi hoặc đã ghi danh khóa đều báo cáo được", async () => {
    const { mentor } = await mentorFixture();
    const booked = await user();
    await booking(mentor, booked);

    const pathCandidate = await user();
    await models.LearningPath.create({
      candidateId: pathCandidate._id, mentorId: mentor._id, mentorshipRequestId: new models.Booking()._id, status: "proposed",
    });

    const learner = await user();
    const course = await models.Course.create({ mentorId: mentor._id, title: "Khóa phỏng vấn", price: 100000, level: "basic", status: "published" });
    await models.Enrollment.create({ userId: learner._id, courseId: course._id, paymentStatus: "paid", pricePaid: 100000 });

    for (const reporter of [booked, pathCandidate, learner]) {
      assert.deepEqual((await eligibility(reporter, mentor)).eligibility, { canReport: true, reason: null });
      const res = await report(reporter, mentor);
      assert.equal(res.status, 201, res.error);
    }
  });

  it("ghi danh chưa trả tiền không tính là có quan hệ", async () => {
    const { mentor } = await mentorFixture();
    const learner = await user();
    const course = await models.Course.create({ mentorId: mentor._id, title: "Khóa chờ CK", price: 100000, level: "basic", status: "published" });
    await models.Enrollment.create({ userId: learner._id, courseId: course._id, paymentStatus: "pending" });
    assert.equal((await report(learner, mentor)).status, 403);
  });
});

describe("Chặn báo cáo trùng và báo admin", () => {
  it("mỗi người 1 báo cáo đang mở cho mỗi mentor; admin nhận thông báo; đóng rồi thì báo cáo lại được", async () => {
    const { mentor } = await mentorFixture();
    const reporter = await user();
    await booking(mentor, reporter);

    const first = await report(reporter, mentor, { reason: "late" });
    assert.equal(first.status, 201, first.error);
    const note = await models.Notification.findOne({ userId: admin._id, "metadata.mentorId": mentor._id }).lean();
    assert.ok(note, "admin phải nhận thông báo");
    assert.equal(note.title, "Báo cáo mentor mới");
    assert.match(note.body, /Đến muộn/);
    assert.equal(note.metadata.actionUrl, "/admin/support");

    const dup = await report(reporter, mentor);
    assert.equal(dup.status, 409);
    assert.deepEqual((await eligibility(reporter, mentor)).eligibility, { canReport: false, reason: "open_report" });

    await models.Report.updateOne({ _id: first.reportId }, { $set: { status: "reviewing" } });
    assert.equal((await report(reporter, mentor)).status, 409);

    await models.Report.updateOne({ _id: first.reportId }, { $set: { status: "dismissed" } });
    assert.equal((await report(reporter, mentor)).status, 201);
  });
});

describe("Báo cáo mentor và thu nhập", () => {
  it("báo cáo chung về mentor không giữ tiền khóa học; báo cáo đúng khóa đó thì giữ", async () => {
    const { mentor } = await mentorFixture();
    const learner = await user();
    const course = await models.Course.create({ mentorId: mentor._id, title: "Khóa thu nhập", price: 100000, level: "basic", status: "published" });
    const row = await models.Enrollment.create({
      userId: learner._id, courseId: course._id, paymentStatus: "paid", paymentMethod: "transfer", pricePaid: 100000,
      platformFeeRate: 0.35, platformFee: 35000, paidAt: new Date(),
    });
    await earnings.tryCreditMentorForPaidEnrollment(String(row._id));
    assert.equal((await report(learner, mentor)).status, 201);

    const { earningsClearAt } = await models.Enrollment.findById(row._id).lean();
    await earnings.releaseEligibleEarnings(earningsClearAt);
    assert.equal((await models.Mentor.findById(mentor._id)).finance.availableBalance, 65000);

    const other = await models.Enrollment.create({
      userId: (await user())._id, courseId: course._id, paymentStatus: "paid", paymentMethod: "transfer", pricePaid: 100000,
      platformFeeRate: 0.35, platformFee: 35000, paidAt: new Date(),
    });
    await earnings.tryCreditMentorForPaidEnrollment(String(other._id));
    await models.Report.create({ reportedBy: learner._id, targetType: "course", targetId: course._id, reason: "other", description: "Nội dung khóa sai lệch" });
    const otherClearAt = (await models.Enrollment.findById(other._id).lean()).earningsClearAt;
    await earnings.releaseEligibleEarnings(otherClearAt);
    assert.equal((await models.Mentor.findById(mentor._id)).finance.availableBalance, 65000);
  });
});
