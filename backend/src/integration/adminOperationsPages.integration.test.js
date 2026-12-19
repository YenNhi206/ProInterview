/**
 * A-03: nghiệp vụ 4 trang Vận hành của admin (Lịch hẹn, Check-in mentor, Hỗ trợ, Duyệt cố vấn).
 */
import { before, after, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
applyTestEnv();
process.env.MAIL_USER = ""; process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = ""; process.env.UPSTASH_REDIS_REST_TOKEN = "";

let mongo, db, models, http, admin;
before(async () => {
  const { MongoMemoryReplSet } = await import("mongodb-memory-server");
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  db = (await import("mongoose")).default; await db.connect(mongo.getUri());
  models = await import("../models/index.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  http = await startHttpServer((await import("../app.js")).createApp());
  admin = await models.User.create({ name: "Ops admin", email: "ops-admin@test.local", role: "admin" });
});
after(async () => { if (http) await stopHttpServer(http.server); if (db) await db.disconnect(); if (mongo) await mongo.stop(); });

async function call(user, path, method = "GET", body) {
  const res = await fetch(http.baseUrl + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}

function ddmmyyyy(d) {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
const FUTURE = ddmmyyyy(new Date(Date.now() + 5 * 86400000));
let seq = 0;

async function fixture() {
  const key = `${Date.now()}-${++seq}`;
  const customer = await models.User.create({ name: "Học viên", email: `hv-${key}@test.local`, role: "customer" });
  const owner = await models.User.create({ name: "Cố vấn", email: `mt-${key}@test.local`, role: "mentor" });
  const mentor = await models.Mentor.findOneAndUpdate({ userId: owner._id },
    { $set: { name: "Cố vấn A", publicId: key, isActive: true, isVerified: true, avatar: "https://cdn.test/a.png" } },
    { upsert: true, returnDocument: "after" });
  return { customer, owner, mentor };
}

async function booking(f, extra = {}) {
  return models.Booking.create({
    userId: f.customer._id, mentorId: f.mentor._id, status: "confirmed", paymentStatus: "paid", paymentMethod: "transfer",
    date: FUTURE, timeSlot: `${String(8 + (seq % 10)).padStart(2, "0")}:00`, durationMinutes: 60, sessionType: "mock_interview",
    price: 300000, totalAmount: 300000, platformFee: 60000, vat: 0, ...extra,
  });
}

it("admin cancels a paid booking with a required reason, refunds 100% and cannot touch it again", async () => {
  const f = await fixture(); const b = await booking(f);
  assert.equal((await call(admin, `/api/admin/bookings/${b._id}/status`, "PATCH", { status: "cancelled", reason: "" })).status, 400);
  const res = await call(admin, `/api/admin/bookings/${b._id}/status`, "PATCH", { status: "cancelled", reason: "Cố vấn báo ốm" });
  assert.equal(res.status, 200, res.error);
  const saved = await models.Booking.findById(b._id).lean();
  assert.equal(saved.status, "cancelled");
  assert.equal(saved.paymentStatus, "refund_pending", "buổi đã trả phải chờ hoàn, không giữ `paid`");
  assert.equal(saved.cancelRefundAmountVnd, 300000);
  assert.ok(await models.Notification.exists({ userId: f.customer._id, type: "booking_cancelled" }));
  assert.equal((await call(admin, `/api/admin/bookings/${b._id}/status`, "PATCH", { status: "cancelled", reason: "Hủy lần hai" })).status, 409);
  assert.equal((await call(admin, `/api/admin/bookings/${b._id}/status`, "PATCH", { status: "confirmed" })).status, 409);
});

it("admin cancelling a learning-path booking reopens the path session without a per-session refund", async () => {
  const f = await fixture();
  const pathId = new db.Types.ObjectId();
  const session = await models.LearningPathSession.create({ pathId, order: 1, attempt: 1, title: "Buổi 1", status: "scheduled", shareAmount: 300000 });
  const b = await booking(f, { paymentMethod: "learning_path", learningPathId: pathId, learningPathSessionId: session._id });
  await models.LearningPathSession.updateOne({ _id: session._id }, { $set: { bookingId: b._id } });
  const res = await call(admin, `/api/admin/bookings/${b._id}/status`, "PATCH", { status: "cancelled", reason: "Cố vấn bận đột xuất" });
  assert.equal(res.status, 200, res.error);
  const saved = await models.Booking.findById(b._id).lean();
  assert.equal(saved.status, "cancelled"); assert.equal(saved.paymentStatus, "paid"); assert.equal(saved.cancelRefundAmountVnd, 0);
  assert.equal((await models.LearningPathSession.findById(session._id).lean()).status, "planned", "buổi lộ trình mở đặt lại");
});

it("admin cannot complete a future booking, a learning-path booking or one under a no-show dispute", async () => {
  const f = await fixture();
  const future = await booking(f);
  assert.equal((await call(admin, `/api/admin/bookings/${future._id}/status`, "PATCH", { status: "completed" })).status, 409);
  const lp = await booking(f, { date: "01/01/2020", paymentMethod: "learning_path" });
  assert.equal((await call(admin, `/api/admin/bookings/${lp._id}/status`, "PATCH", { status: "completed" })).status, 409);
  const disputed = await booking(f, { date: "02/01/2020", mentorCheckInAt: new Date("2020-01-02T01:00:00Z") });
  await models.Report.create({ reportedBy: f.customer._id, targetType: "booking", targetId: disputed._id, reason: "no_show", description: "Mentor không vào phòng" });
  assert.equal((await call(admin, `/api/admin/bookings/${disputed._id}/status`, "PATCH", { status: "completed" })).status, 409);
  const past = await booking(f, { date: "03/01/2020" });
  assert.equal((await call(admin, `/api/admin/bookings/${past._id}/status`, "PATCH", { status: "completed" })).status, 200);
  assert.equal((await models.Booking.findById(past._id).lean()).status, "completed");
  assert.equal((await call(admin, `/api/admin/bookings/${past._id}/status`, "PATCH", { status: "in_progress" })).status, 400);
});

it("admin cannot mark a refund as sent before the student gives a refund account", async () => {
  const f = await fixture();
  const b = await booking(f, { status: "cancelled", paymentStatus: "refund_pending", cancelRefundAmountVnd: 300000 });
  const res = await call(admin, `/api/admin/bookings/${b._id}/confirm-refund`, "PATCH", {});
  assert.equal(res.status, 409);
  assert.match(res.error, /tài khoản nhận hoàn/);
});

it("closing a report needs a note, a closed report stays closed, and the booking label shows the session time", async () => {
  const f = await fixture(); const b = await booking(f);
  const r = await models.Report.create({ reportedBy: f.customer._id, targetType: "booking", targetId: b._id, reason: "late", description: "Cố vấn vào trễ 20 phút" });
  assert.equal((await call(admin, `/api/admin/reports/${r._id}`, "PATCH", { status: "resolved", resolution: "" })).status, 400);
  assert.equal((await call(admin, `/api/admin/reports/${r._id}`, "PATCH", { status: "resolved", resolution: "Đã nhắc cố vấn" })).status, 200);
  assert.equal((await call(admin, `/api/admin/reports/${r._id}`, "PATCH", { status: "reviewing" })).status, 409);
  const list = await call(admin, "/api/admin/reports?closed=true&targetType=booking");
  const row = list.reports.find((x) => String(x._id) === String(r._id));
  assert.match(row.targetLabel, new RegExp(`Buổi ${FUTURE.replace(/\//g, "\\/")}`));
  assert.ok(list.counts.open >= 0 && typeof list.counts.open === "number");
});

it("resolving a no-show dispute refunds the student; dismissing it completes the session for the mentor", async () => {
  const f = await fixture();
  const checkIn = new Date("2020-02-01T01:00:00Z");
  const absent = await booking(f, { date: "01/02/2020", mentorCheckInAt: checkIn });
  const r1 = await models.Report.create({ reportedBy: f.customer._id, targetType: "booking", targetId: absent._id, reason: "no_show", description: "Mentor không vào phòng" });
  const list = await call(admin, "/api/admin/reports?open=true");
  assert.equal(list.reports.find((x) => String(x._id) === String(r1._id)).dispute.amount, 300000);
  const res1 = await call(admin, `/api/admin/reports/${r1._id}`, "PATCH", { status: "resolved", resolution: "Cố vấn không vào phòng, hoàn 100%" });
  assert.equal(res1.status, 200, res1.error);
  const a = await models.Booking.findById(absent._id).lean();
  assert.equal(a.status, "no_show"); assert.equal(a.paymentStatus, "refund_pending");

  const present = await booking(f, { date: "02/02/2020", mentorCheckInAt: checkIn });
  const r2 = await models.Report.create({ reportedBy: f.customer._id, targetType: "booking", targetId: present._id, reason: "no_show", description: "Mentor không vào phòng" });
  const res2 = await call(admin, `/api/admin/reports/${r2._id}`, "PATCH", { status: "dismissed", resolution: "Ảnh check-in và log phòng cho thấy cố vấn có mặt" });
  assert.equal(res2.status, 200, res2.error);
  assert.equal((await models.Booking.findById(present._id).lean()).status, "completed");
});

it("admin no-show from the bookings page also closes the open dispute report", async () => {
  const f = await fixture();
  const b = await booking(f, { date: "05/02/2020", mentorCheckInAt: new Date("2020-02-05T01:00:00Z") });
  const r = await models.Report.create({ reportedBy: f.customer._id, targetType: "booking", targetId: b._id, reason: "no_show", description: "Mentor không vào phòng" });
  assert.equal((await call(admin, `/api/admin/bookings/${b._id}/status`, "PATCH", { status: "no_show", reason: "Xác minh vắng" })).status, 200);
  assert.equal((await models.Report.findById(r._id).lean()).status, "resolved");
});

it("rejecting an already approved mentor is refused and keeps the mentor role", async () => {
  const f = await fixture();
  const res = await call(admin, `/api/admin/mentors/${f.mentor._id}/reject`, "PATCH", { reason: "Thử từ chối nhầm" });
  assert.equal(res.status, 409);
  assert.equal((await models.User.findById(f.owner._id).lean()).role, "mentor");
});

it("check-ins endpoint lists check-ins with the mentor avatar and past sessions missing a check-in", async () => {
  const f = await fixture();
  const done = await booking(f, { date: "10/02/2020", mentorCheckInAt: new Date(), mentorCheckInImageUrl: "https://cdn.test/c.jpg" });
  const missing = await booking(f, { date: "11/02/2020" });
  const res = await call(admin, "/api/admin/bookings/check-ins");
  assert.equal(res.status, 200);
  const row = res.checkIns.find((x) => String(x._id) === String(done._id));
  assert.equal(row.mentor.avatar, "https://cdn.test/a.png");
  assert.ok(res.missing.some((x) => String(x._id) === String(missing._id)));
  assert.ok(res.total >= 1);
});

it("approving a pending application of a locked account is refused", async () => {
  const user = await models.User.create({ name: "Ứng viên cố vấn", email: `apply-${Date.now()}@test.local`, role: "customer", isActive: false });
  const app = await models.Mentor.create({ userId: user._id, name: "Ứng viên cố vấn", publicId: `apply-${Date.now()}`, title: "Backend Engineer", company: "FPT", pricePerHour: 300000, isActive: false, isVerified: false });
  const res = await call(admin, `/api/admin/mentors/${app._id}/status`, "PATCH", { isActive: true });
  assert.equal(res.status, 409);
  assert.equal((await models.Mentor.findById(app._id).lean()).isVerified, false);
});
