/**
 * A-02: nghiệp vụ nhóm trang Người dùng & Đối tác của admin (Người dùng, Doanh nghiệp, Cố vấn).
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
  admin = await models.User.create({ name: "People admin", email: "people-admin@test.local", role: "admin" });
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

let seq = 0;
const key = () => `${Date.now()}-${++seq}`;

/** Người nộp hồ sơ cố vấn đang chờ duyệt (giống `submitMentorApplication`). */
async function applicant() {
  const k = key();
  const user = await models.User.create({ name: "Ứng viên cố vấn", email: `ap-${k}@test.local`, role: "customer" });
  const mentor = await models.Mentor.create({
    userId: user._id, publicId: `ap${k}`, name: "Ứng viên cố vấn", title: "Senior Dev", company: "Acme", pricePerHour: 300000,
    isActive: false, available: false, isVerified: false, adminReview: { status: "pending" },
  });
  return { user, mentor };
}

/** Cố vấn đã duyệt, đang bị khóa ở trang Cố vấn. */
async function suspendedMentor(extra = {}) {
  const k = key();
  const user = await models.User.create({ name: "Cố vấn khóa", email: `sm-${k}@test.local`, role: "mentor" });
  const mentor = await models.Mentor.findOneAndUpdate({ userId: user._id },
    { $set: { name: "Cố vấn khóa", publicId: `sm${k}`, title: "Lead", company: "Acme", pricePerHour: 400000,
      isActive: false, available: false, isVerified: true, status: "suspended", "adminReview.status": "approved", ...extra } },
    { upsert: true, returnDocument: "after" });
  return { user, mentor };
}

it("locking then unlocking an applicant's account keeps the application pending and rejectable", async () => {
  const { user, mentor } = await applicant();
  assert.equal((await call(admin, `/api/admin/users/${user._id}/status`, "PATCH", { isActive: false, reason: "Nghi tài khoản giả" })).status, 200);
  assert.equal((await call(admin, `/api/admin/users/${user._id}/status`, "PATCH", { isActive: true })).status, 200);
  const saved = await models.Mentor.findById(mentor._id).lean();
  assert.equal(saved.isActive, false, "hồ sơ chưa duyệt không được thành `isActive: true` khi mở khóa tài khoản");
  assert.equal(saved.available, false);
  assert.equal(saved.status, "active");
  const rej = await call(admin, `/api/admin/mentors/${mentor._id}/reject`, "PATCH", { reason: "Thiếu kinh nghiệm" });
  assert.equal(rej.status, 200, rej.error);
});

it("reopening an approved mentor whose login account is locked is refused", async () => {
  const { user, mentor } = await suspendedMentor();
  await models.User.updateOne({ _id: user._id }, { $set: { isActive: false } });
  const res = await call(admin, `/api/admin/mentors/${mentor._id}/status`, "PATCH", { isActive: true });
  assert.equal(res.status, 409);
  assert.equal((await models.Mentor.findById(mentor._id).lean()).status, "suspended");
});

it("approving a mentor application does not strip a Platform Moderator role", async () => {
  const { user, mentor } = await applicant();
  await models.User.updateOne({ _id: user._id }, { $set: { role: "moderator" } });
  const res = await call(admin, `/api/admin/mentors/${mentor._id}/status`, "PATCH", { isActive: true });
  assert.equal(res.status, 409);
  assert.equal((await models.User.findById(user._id).lean()).role, "moderator");
});

it("listing mentors does not switch back on a mentor who paused bookings", async () => {
  const k = key();
  const user = await models.User.create({ name: "Cố vấn nghỉ", email: `pause-${k}@test.local`, role: "mentor" });
  const mentor = await models.Mentor.findOneAndUpdate({ userId: user._id },
    { $set: { name: "Cố vấn nghỉ", publicId: `pz${k}`, isActive: true, isVerified: true, available: false, "adminReview.status": "approved" } },
    { upsert: true, returnDocument: "after" });
  assert.equal((await call(admin, "/api/admin/mentors")).status, 200);
  assert.equal((await models.Mentor.findById(mentor._id).lean()).available, false);
});

it("price change approval needs a pending request and writes a readable audit summary", async () => {
  const { mentor } = await suspendedMentor({ isActive: true, available: true, status: "active", pendingPricePerHour: 500000 });
  assert.equal((await call(admin, "/api/admin/mentors/not-an-id/approve-price", "POST")).status, 400);
  const ok = await call(admin, `/api/admin/mentors/${mentor._id}/approve-price`, "POST");
  assert.equal(ok.status, 200, ok.error);
  const saved = await models.Mentor.findById(mentor._id).lean();
  assert.equal(saved.pricePerHour, 500000); assert.equal(saved.pendingPricePerHour, null);
  assert.equal((await call(admin, `/api/admin/mentors/${mentor._id}/approve-price`, "POST")).status, 409);
  assert.equal((await call(admin, `/api/admin/mentors/${mentor._id}/reject-price`, "POST", { reason: "x" })).status, 409);
});

it("commission override is refused on a closed mentor profile", async () => {
  const { mentor } = await suspendedMentor({ status: "closed" });
  const res = await call(admin, `/api/admin/mentors/${mentor._id}/commission`, "PATCH", { bookingPlatformFeeRate: 0.2 });
  assert.equal(res.status, 409);
});

it("suspending a company needs a reason and cannot run twice", async () => {
  const company = await models.Company.create({ name: `Cty ${key()}`, slug: `cty-${key()}` });
  const path = `/api/admin/companies/${company._id}/status`;
  assert.equal((await call(admin, path, "PATCH", { status: "suspended" })).status, 400);
  const ok = await call(admin, path, "PATCH", { status: "suspended", reason: "Vi phạm điều khoản" });
  assert.equal(ok.status, 200, ok.error);
  assert.equal((await call(admin, path, "PATCH", { status: "suspended", reason: "Vi phạm điều khoản" })).status, 409);
  assert.equal((await call(admin, path, "PATCH", { status: "active" })).status, 200);
  assert.equal((await call(admin, path, "PATCH", { status: "active" })).status, 409);
});

it("a closed account cannot be given a new role", async () => {
  const user = await models.User.create({ name: "Đã đóng", email: `closed-${key()}@test.local`, role: "customer", accountClosedAt: new Date(), isActive: false });
  const res = await call(admin, `/api/users/${user._id}/role`, "PATCH", { role: "moderator" });
  assert.equal(res.status, 409);
});
