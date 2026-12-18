/**
 * Lộ trình chờ mentee: nhắc sau 48 giờ (1 lần mỗi giai đoạn), tự hủy sau 7 ngày;
 * đã báo chuyển khoản hoặc mã chuyển khoản còn hạn thì chưa hủy.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, User, Mentor, LearningPath, MentorshipRequest, Payment, Notification, sweep, mentee, mentorUser, mentor, seq = 0;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

async function makePath(status, sinceMsAgo, extra = {}) {
  seq += 1;
  const request = await MentorshipRequest.create({
    userId: mentee._id, title: `Nhu cầu ${seq}`, position: "Data Analyst", description: "Muốn có lộ trình luyện phỏng vấn.",
    sessionType: "mock_interview", requestKind: "learning_path", status: "path_proposed", selectedMentorId: mentor._id,
    cvName: "cv.pdf", jdName: "jd.txt", cvData: Buffer.from("cv"), jdData: Buffer.from("jd"),
  });
  const since = new Date(Date.now() - sinceMsAgo);
  const path = await LearningPath.create({
    candidateId: mentee._id, mentorId: mentor._id, mentorshipRequestId: request._id, status, totalAmount: 1_500_000,
    proposedAt: since, ...(status === "pending_payment" ? { acceptedAt: since } : {}), ...extra,
  });
  return { request, path };
}

const statusOf = async (doc, Model) => (await Model.findById(doc._id).lean()).status;
const settle = () => new Promise((r) => setTimeout(r, 50));

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Mentor } = await import("../models/Mentor.js"));
  ({ LearningPath } = await import("../models/LearningPath.js"));
  ({ MentorshipRequest } = await import("../models/MentorshipRequest.js"));
  ({ Payment } = await import("../models/Payment.js"));
  ({ Notification } = await import("../models/Notification.js"));
  ({ sweepWaitingLearningPaths: sweep } = await import("../services/learningPathExpiryService.js"));
  mentee = await User.create({ name: "Mentee", email: "lp-expiry-mentee@test.local", role: "customer" });
  mentorUser = await User.create({ name: "Mentor", email: "lp-expiry-mentor@test.local", role: "mentor" });
  mentor = await Mentor.findOneAndUpdate({ userId: mentorUser._id }, { $set: { userId: mentorUser._id, name: "Mentor", publicId: "lp-expiry-mentor" } }, { upsert: true, returnDocument: "after" });
  await LearningPath.init();
});
after(async () => { if (harness) await stopMongoHarness(harness); });

describe("lộ trình chờ mentee: nhắc và tự hủy", () => {
  it("nhắc 1 lần sau 48 giờ; chưa tới 48 giờ thì không nhắc", async () => {
    const fresh = await makePath("proposed", 10 * HOUR);
    const waiting = await makePath("proposed", 50 * HOUR);
    await sweep();
    await sweep();
    await settle();
    assert.equal((await LearningPath.findById(fresh.path._id).lean()).reminderSentAt, null);
    assert.ok((await LearningPath.findById(waiting.path._id).lean()).reminderSentAt);
    const reminders = await Notification.find({ userId: mentee._id, type: "learning_path_reminder", "metadata.learningPathId": waiting.path._id }).lean();
    assert.equal(reminders.length, 1, "Chỉ nhắc 1 lần");
    assert.match(reminders[0].title, /chờ bạn xác nhận/);
    assert.equal(await statusOf(waiting.path, LearningPath), "proposed");
  });

  it("7 ngày không phản hồi: hủy lộ trình, đóng nhu cầu, báo mentee và mentor", async () => {
    const { request, path } = await makePath("proposed", 8 * DAY);
    await sweep();
    await settle();
    assert.equal(await statusOf(path, LearningPath), "cancelled");
    assert.equal(await statusOf(request, MentorshipRequest), "closed");
    assert.ok(await Notification.findOne({ userId: mentee._id, type: "learning_path_cancelled", "metadata.learningPathId": path._id }).lean());
    assert.ok(await Notification.findOne({ userId: mentorUser._id, type: "learning_path_cancelled", "metadata.learningPathId": path._id }).lean());
  });

  it("đã chấp nhận chưa trả tiền: tính từ lúc chấp nhận; mã CK còn hạn hoặc đã báo chuyển thì chưa hủy", async () => {
    const reminded = await makePath("pending_payment", 50 * HOUR);
    const stale = await makePath("pending_payment", 8 * DAY);
    const holding = await makePath("pending_payment", 8 * DAY);
    const submitted = await makePath("pending_payment", 8 * DAY);
    const pay = (path, extra) => Payment.create({
      userId: mentee._id, type: "learning_path", provider: "transfer", referenceId: path._id, amount: 1_500_000,
      status: "pending", providerRef: `PI${seq}${Math.random().toString(36).slice(2, 8)}`.toUpperCase(), ...extra,
    });
    const staleCode = await pay(stale.path, { paymentExpiresAt: new Date(Date.now() - HOUR) });
    await pay(holding.path, { paymentExpiresAt: new Date(Date.now() + 10 * 60_000) });
    await pay(submitted.path, { paymentExpiresAt: new Date(Date.now() - HOUR), providerResponse: { submittedAt: new Date() } });
    await sweep();
    await settle();
    const note = await Notification.findOne({ userId: mentee._id, type: "learning_path_reminder", "metadata.learningPathId": reminded.path._id }).lean();
    assert.match(note.title, /chờ bạn thanh toán/);
    assert.equal(await statusOf(stale.path, LearningPath), "cancelled");
    assert.equal(await statusOf(staleCode, Payment), "cancelled");
    assert.equal(await statusOf(holding.path, LearningPath), "pending_payment", "Mã CK còn hạn: tiền có thể đang về");
    assert.equal(await statusOf(submitted.path, LearningPath), "pending_payment", "Đã báo chuyển khoản: chờ đối soát");
  });
});
