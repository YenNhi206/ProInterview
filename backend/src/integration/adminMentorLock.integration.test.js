/**
 * Khóa / mở khóa cố vấn từ khu admin (`PATCH /api/admin/mentors/:id/status`):
 * khóa phải có lý do, cố vấn nhận thông báo; buổi chưa bắt đầu tự hủy, buổi đã trả hoàn 100%;
 * mở lại cố vấn đã duyệt gửi thông báo "mở lại", không phải "hồ sơ đã được duyệt".
 * Danh sách (`GET /api/admin/mentors`) trả `upcomingBookings` từng cố vấn.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import { M, initPracticeFixtures, makeCaller, newAdmin, newCandidate } from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, admin, mentorUser, mentor, Mentor, Notification, ids;

function ddmmyyyy(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  ({ Mentor } = await import("../models/Mentor.js"));
  ({ Notification } = await import("../models/Notification.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
  mentorUser = await M.User.create({ name: "Cố vấn Khóa Thử", email: `lock-mentor-${Date.now()}@test.local`, role: "mentor" });
  mentor = await Mentor.findOneAndUpdate(
    { userId: mentorUser._id },
    { $set: { userId: mentorUser._id, isActive: true, isVerified: true, status: "active", title: "Backend" } },
    { upsert: true, new: true },
  );
  const candidate = (await newCandidate()).user;
  const base = {
    mentorId: mentor._id, userId: candidate._id, timeSlot: "10:00", durationMinutes: 60, createdAt: new Date(),
    sessionType: "mock_interview", price: 300_000, platformFee: 0, vat: 0, totalAmount: 300_000,
  };
  ids = {
    paid: new mongoose.Types.ObjectId(),
    unpaid: new mongoose.Types.ObjectId(),
    past: new mongoose.Types.ObjectId(),
    transferSubmitted: new mongoose.Types.ObjectId(),
    assessment: new mongoose.Types.ObjectId(),
  };
  await mongoose.connection.collection("bookings").insertMany([
    { ...base, _id: ids.paid, date: ddmmyyyy(3), status: "confirmed", paymentStatus: "paid", totalAmount: 500_000, price: 500_000 },
    { ...base, _id: ids.unpaid, date: ddmmyyyy(5), timeSlot: "14:00", status: "pending", paymentStatus: "pending", totalAmount: 300_000 },
    { ...base, _id: ids.past, date: ddmmyyyy(-3), status: "confirmed", paymentStatus: "paid", totalAmount: 400_000 },
    { ...base, date: ddmmyyyy(7), timeSlot: "16:00", status: "cancelled", paymentStatus: "refunded" },
    { ...base, _id: ids.transferSubmitted, date: ddmmyyyy(8), timeSlot: "09:00", status: "pending", paymentStatus: "pending",
      totalAmount: 300_000, transferSubmittedAt: new Date() },
    { ...base, _id: ids.assessment, date: ddmmyyyy(9), timeSlot: "11:00", status: "confirmed", paymentStatus: "paid",
      sessionType: "assessment", totalAmount: 0, price: 0 },
  ]);
  await mongoose.connection.collection("payments").insertOne({
    userId: candidate._id, type: "booking", referenceId: ids.paid, referenceModel: "Booking",
    amount: 500_000, provider: "transfer", status: "success", paidAt: new Date(), createdAt: new Date(),
  });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const setStatus = (body) => call(admin, `/api/admin/mentors/${mentor._id}/status`, "PATCH", body);

describe("Admin khóa / mở khóa cố vấn", () => {
  it("danh sách trả số lịch hẹn chưa kết thúc (bỏ buổi đã qua và buổi đã hủy)", async () => {
    const res = await call(admin, "/api/admin/mentors");
    assert.equal(res.status, 200);
    const row = res.body.mentors.find((m) => String(m._id) === String(mentor._id));
    assert.equal(row.upcomingBookings, 4);
    const detail = await call(admin, `/api/admin/mentors/${mentor._id}`);
    assert.equal(detail.body.mentor.upcomingBookings, 4);
  });

  it("khóa không có lý do → 400, cố vấn vẫn hoạt động", async () => {
    const res = await setStatus({ isActive: false, reason: "   " });
    assert.equal(res.status, 400);
    assert.equal((await Mentor.findById(mentor._id).lean()).isActive, true);
  });

  it("khóa có lý do: tự hủy buổi chưa bắt đầu, buổi đã trả hoàn 100%, bỏ qua buổi đã báo chuyển khoản", async () => {
    const res = await setStatus({ isActive: false, reason: "Nhiều lần vắng mặt không báo" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(res.body.cancelledBookings, {
      cancelled: 3, refundPending: 1, refundTotalVnd: 500_000, learningPathClosed: 1, skippedStarted: 1, skippedAwaitingTransfer: 1,
    });
    // Còn lại đúng buổi ứng viên đã báo chuyển khoản, admin xử lý tay.
    assert.equal(res.body.upcomingBookings, 1);

    const B = mongoose.connection.collection("bookings");
    const paid = await B.findOne({ _id: ids.paid });
    assert.equal(paid.status, "cancelled");
    assert.equal(paid.cancelledBy, "mentor");
    assert.equal(paid.paymentStatus, "refund_pending");
    assert.equal(paid.mentorCancelResolution, "mentor_suspended_refund");
    assert.equal(paid.cancelRefundAmountVnd, 500_000);
    const pay = await mongoose.connection.collection("payments").findOne({ referenceId: ids.paid });
    assert.equal(pay.status, "refund_pending");
    assert.equal(pay.refundAmount, 500_000);

    const unpaid = await B.findOne({ _id: ids.unpaid });
    assert.equal(unpaid.status, "cancelled");
    assert.equal(unpaid.paymentStatus, "failed");
    assert.equal((await B.findOne({ _id: ids.assessment })).status, "cancelled");
    assert.equal((await B.findOne({ _id: ids.transferSubmitted })).status, "pending");
    assert.equal((await B.findOne({ _id: ids.past })).status, "confirmed");

    const candNote = await Notification.findOne({ title: "Buổi hẹn bị hủy do cố vấn tạm ngừng hoạt động", "metadata.bookingId": ids.paid }).lean();
    assert.ok(candNote, "ứng viên phải được báo hủy");
    assert.match(candNote.body, /hoàn 100%/);
    const m = await Mentor.findById(mentor._id).lean();
    assert.equal(m.isActive, false);
    assert.equal(m.status, "suspended");
    const n = await Notification.findOne({ userId: mentorUser._id, title: "Tài khoản cố vấn bị tạm khóa" }).lean();
    assert.ok(n, "phải có thông báo khóa");
    assert.match(n.body, /Nhiều lần vắng mặt không báo/);
    assert.match(n.body, /3 lịch hẹn sắp tới đã được hủy/);
  });

  it("mở lại cố vấn đã duyệt gửi thông báo mở lại, không gửi 'hồ sơ đã được duyệt'", async () => {
    const res = await setStatus({ isActive: true });
    assert.equal(res.status, 200);
    assert.equal((await Mentor.findById(mentor._id).lean()).isActive, true);
    assert.ok(await Notification.findOne({ userId: mentorUser._id, title: "Tài khoản cố vấn đã được mở lại" }).lean());
    assert.equal(await Notification.countDocuments({ userId: mentorUser._id, title: "Hồ sơ mentor đã được duyệt" }), 0);
  });
});
