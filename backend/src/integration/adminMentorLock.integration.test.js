/**
 * Khóa / mở khóa cố vấn từ khu admin (`PATCH /api/admin/mentors/:id/status`):
 * khóa phải có lý do, cố vấn nhận thông báo, admin biết số lịch hẹn chưa diễn ra;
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

let harness, http, call, admin, mentorUser, mentor, Mentor, Notification;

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
  const base = { mentorId: mentor._id, userId: candidate._id, timeSlot: "10:00", durationMinutes: 60, createdAt: new Date() };
  await mongoose.connection.collection("bookings").insertMany([
    { ...base, date: ddmmyyyy(3), status: "confirmed", paymentStatus: "paid" },
    { ...base, date: ddmmyyyy(5), timeSlot: "14:00", status: "pending", paymentStatus: "pending" },
    { ...base, date: ddmmyyyy(-3), status: "confirmed", paymentStatus: "paid" },
    { ...base, date: ddmmyyyy(7), timeSlot: "16:00", status: "cancelled", paymentStatus: "refunded" },
  ]);
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const setStatus = (body) => call(admin, `/api/admin/mentors/${mentor._id}/status`, "PATCH", body);

describe("Admin khóa / mở khóa cố vấn", () => {
  it("danh sách trả số lịch hẹn chưa diễn ra (bỏ buổi đã qua và buổi đã hủy)", async () => {
    const res = await call(admin, "/api/admin/mentors");
    assert.equal(res.status, 200);
    const row = res.body.mentors.find((m) => String(m._id) === String(mentor._id));
    assert.equal(row.upcomingBookings, 2);
    const detail = await call(admin, `/api/admin/mentors/${mentor._id}`);
    assert.equal(detail.body.mentor.upcomingBookings, 2);
  });

  it("khóa không có lý do → 400, cố vấn vẫn hoạt động", async () => {
    const res = await setStatus({ isActive: false, reason: "   " });
    assert.equal(res.status, 400);
    assert.equal((await Mentor.findById(mentor._id).lean()).isActive, true);
  });

  it("khóa có lý do: cố vấn bị khóa, nhận thông báo kèm lý do, response báo số lịch còn lại", async () => {
    const res = await setStatus({ isActive: false, reason: "Nhiều lần vắng mặt không báo" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.upcomingBookings, 2);
    const m = await Mentor.findById(mentor._id).lean();
    assert.equal(m.isActive, false);
    assert.equal(m.status, "suspended");
    const n = await Notification.findOne({ userId: mentorUser._id, title: "Tài khoản cố vấn bị tạm khóa" }).lean();
    assert.ok(n, "phải có thông báo khóa");
    assert.match(n.body, /Nhiều lần vắng mặt không báo/);
  });

  it("mở lại cố vấn đã duyệt gửi thông báo mở lại, không gửi 'hồ sơ đã được duyệt'", async () => {
    const res = await setStatus({ isActive: true });
    assert.equal(res.status, 200);
    assert.equal((await Mentor.findById(mentor._id).lean()).isActive, true);
    assert.ok(await Notification.findOne({ userId: mentorUser._id, title: "Tài khoản cố vấn đã được mở lại" }).lean());
    assert.equal(await Notification.countDocuments({ userId: mentorUser._id, title: "Hồ sơ mentor đã được duyệt" }), 0);
  });
});
