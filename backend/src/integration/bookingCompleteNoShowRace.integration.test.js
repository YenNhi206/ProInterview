/**
 * Mentor bấm "hoàn thành buổi" đúng lúc học viên báo mentor vắng mặt (mentor đã check-in → tranh chấp cho Admin).
 * Trước đây kiểm tra "có báo vắng đang mở không" rồi mới lưu "hoàn thành", không khóa cùng nhau: hai thao tác chồng
 * lên thì buổi vừa "completed" (ghi tiền mentor) vừa có tranh chấp mở, Admin không ghi no-show được cho buổi đã hoàn thành.
 * Chạy trên replica set (như MongoDB Atlas) vì bản sửa dựa vào transaction; standalone (dev) chạy tuần tự như cũ.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let replSet, mongoose, models, bookings;
let seq = 0;

const pad = (n) => String(n).padStart(2, "0");
const MIN = 60_000;
function slotAt(offsetMs) {
  const d = new Date(Date.now() + offsetMs);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

before(async () => {
  const { MongoMemoryReplSet } = await import("mongodb-memory-server");
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  mongoose = (await import("mongoose")).default;
  await mongoose.connect(replSet.getUri());
  models = { ...(await import("../models/index.js")), ...(await import("../models/Report.js")) };
  bookings = await import("../services/bookingsService.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.createCollection().catch(() => {})));
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
});

after(async () => {
  await mongoose?.disconnect();
  await replSet?.stop();
});

async function liveCheckedInBooking() {
  seq += 1;
  const user = await models.User.create({ name: `HV ${seq}`, email: `race-hv-${seq}@test.local`, role: "customer", isEmailVerified: true });
  const mentorUser = await models.User.create({ name: `Mentor ${seq}`, email: `race-mentor-${seq}@test.local`, role: "mentor" });
  const mentor = await models.Mentor.findOneAndUpdate(
    { userId: mentorUser._id },
    { $set: { userId: mentorUser._id, name: `Mentor ${seq}`, publicId: `race-${seq}`, isActive: true, isVerified: true, available: true, pricePerHour: 200000 } },
    { upsert: true, returnDocument: "after" },
  );
  const booking = await models.Booking.create({
    userId: user._id, mentorId: mentor._id, sessionType: "mock_interview", status: "in_progress", ...slotAt(-30 * MIN), durationMinutes: 60,
    price: 200000, platformFee: 40000, vat: 0, totalAmount: 200000, paymentStatus: "paid", paymentMethod: "transfer", paidAt: new Date(),
    mentorCheckInAt: new Date(Date.now() - 29 * MIN), mentorCheckInImageUrl: "/uploads/file-race.jpg",
  });
  return { user, mentorUser, mentor, booking };
}

const openNoShowReports = (bookingId) =>
  models.Report.countDocuments({ targetType: "booking", targetId: bookingId, reason: "no_show", status: { $in: ["pending", "reviewing"] } });

describe("Hoàn thành buổi và báo vắng chạy cùng lúc", () => {
  it("không bao giờ vừa hoàn thành (ghi tiền) vừa có tranh chấp vắng mặt đang mở", async () => {
    for (let i = 0; i < 12; i += 1) {
      const { user, mentorUser, mentor, booking } = await liveCheckedInBooking();
      const [done, report] = await Promise.all([
        bookings.completeMentorBooking(String(mentorUser._id), String(booking._id)),
        bookings.processBookingNoShow(String(booking._id), { note: "Mentor không vào" }, { markedBy: "user", actorUserId: String(user._id) }),
      ]);
      const fresh = await models.Booking.findById(booking._id).lean();
      const open = await openNoShowReports(booking._id);
      const wallet = (await models.Mentor.findById(mentor._id).lean()).finance?.clearingBalance ?? 0;

      assert.ok(done.ok || report.ok, `lượt ${i}: ít nhất một thao tác phải thành công`);
      assert.ok(!(fresh.status === "completed" && open > 0), `lượt ${i}: completed + tranh chấp mở`);
      if (fresh.status === "completed") {
        assert.equal(done.ok, true);
        assert.equal(report.ok, false);
        assert.equal(report.status, 409);
        assert.equal(wallet, 160000);
      } else {
        assert.equal(open, 1, `lượt ${i}: buổi chưa hoàn thành thì tranh chấp phải được mở`);
        assert.equal(done.ok, false);
        assert.equal(done.status, 409);
        assert.equal(wallet, 0);
      }
    }
  });

  it("tuần tự: đã có tranh chấp thì không hoàn thành; đã hoàn thành thì không mở tranh chấp", async () => {
    const a = await liveCheckedInBooking();
    const r = await bookings.processBookingNoShow(String(a.booking._id), {}, { markedBy: "user", actorUserId: String(a.user._id) });
    assert.equal(r.disputed, true);
    const c = await bookings.completeMentorBooking(String(a.mentorUser._id), String(a.booking._id));
    assert.equal(c.status, 409);
    assert.equal((await models.Booking.findById(a.booking._id).lean()).status, "in_progress");

    const b = await liveCheckedInBooking();
    assert.equal((await bookings.completeMentorBooking(String(b.mentorUser._id), String(b.booking._id))).ok, true);
    const r2 = await bookings.processBookingNoShow(String(b.booking._id), {}, { markedBy: "user", actorUserId: String(b.user._id) });
    assert.equal(r2.ok, false);
    assert.equal(await openNoShowReports(b.booking._id), 0);
  });
});
