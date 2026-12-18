/**
 * Lời dặn trước buổi: mentor gửi / sửa / xóa, mentee nhận thông báo, buổi đã xong không sửa được.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, models, bookings, mentorUser, mentorDoc, otherMentorUser, student;

const pad = (n) => String(n).padStart(2, "0");
function futureDate(days) {
  const d = new Date(Date.now() + days * 86_400_000);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

async function makeMentor(key) {
  const user = await models.User.create({ name: `Mentor ${key}`, email: `prep-${key}@test.local`, role: "mentor" });
  const doc = await models.Mentor.findOneAndUpdate(
    { userId: user._id },
    { $set: { userId: user._id, name: `Mentor ${key}`, publicId: `prep-${key}`, isActive: true, isVerified: true, pricePerHour: 200000 } },
    { upsert: true, returnDocument: "after" },
  );
  return { user, doc };
}

function makeBooking(status, day) {
  return models.Booking.create({
    userId: student._id, mentorId: mentorDoc._id, sessionType: "mock_interview", status, date: futureDate(day), timeSlot: "09:00",
    durationMinutes: 60, price: 200000, platformFee: 40000, vat: 0, totalAmount: 200000, paymentStatus: "paid", paymentMethod: "transfer",
  });
}

before(async () => {
  harness = await startMongoHarness();
  models = await import("../models/index.js");
  bookings = await import("../services/bookingsService.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  ({ user: mentorUser, doc: mentorDoc } = await makeMentor("a"));
  ({ user: otherMentorUser } = await makeMentor("b"));
  student = await models.User.create({ name: "Mentee", email: "prep-student@test.local", role: "customer", isEmailVerified: true });
});

after(async () => {
  await stopMongoHarness(harness);
});

describe("lời dặn trước buổi", () => {
  it("mentor gửi lời dặn, mentee thấy trong booking và nhận thông báo", async () => {
    const b = await makeBooking("confirmed", 3);
    const res = await bookings.updateMentorPrepNote(String(mentorUser._id), String(b._id), { note: "  Mang theo CV bản in.  " });
    assert.equal(res.ok, true);
    assert.equal(res.booking.mentorPrepNote, "Mang theo CV bản in.");
    assert.ok(res.booking.mentorPrepNoteUpdatedAt);
    const notif = await models.Notification.findOne({ userId: student._id, type: "booking_prep_note" });
    assert.ok(notif, "mentee phải có thông báo");
    assert.equal(notif.title, "Mentor gửi lời dặn trước buổi");

    const edited = await bookings.updateMentorPrepNote(String(mentorUser._id), String(b._id), { note: "Đọc trước JD." });
    assert.equal(edited.booking.mentorPrepNote, "Đọc trước JD.");
    assert.equal(await models.Notification.countDocuments({ userId: student._id, type: "booking_prep_note" }), 2);

    const cleared = await bookings.updateMentorPrepNote(String(mentorUser._id), String(b._id), { note: "" });
    assert.equal(cleared.booking.mentorPrepNote, "");
    assert.equal(await models.Notification.countDocuments({ userId: student._id, type: "booking_prep_note" }), 2);
  });

  it("chặn mentor khác, lời dặn quá dài và buổi đã xong", async () => {
    const b = await makeBooking("confirmed", 4);
    const other = await bookings.updateMentorPrepNote(String(otherMentorUser._id), String(b._id), { note: "x" });
    assert.equal(other.status, 404);
    const long = await bookings.updateMentorPrepNote(String(mentorUser._id), String(b._id), { note: "a".repeat(2001) });
    assert.equal(long.status, 400);
    const done = await makeBooking("completed", 5);
    const res = await bookings.updateMentorPrepNote(String(mentorUser._id), String(done._id), { note: "x" });
    assert.equal(res.status, 400);
  });
});
