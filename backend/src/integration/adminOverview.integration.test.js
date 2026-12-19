/**
 * Trang tổng quan admin `GET /api/admin/overview`: đếm đúng việc đang chờ admin xử lý.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import { M, initPracticeFixtures, makeCaller, newAdmin } from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();

let harness, http, call, admin, buyer;
const DAY = 86_400_000;

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
  buyer = await M.User.create({ name: "Người Mua", email: `ov-${Date.now()}@test.local`, role: "customer" });
  const pay = (o) => mongoose.connection.collection("payments").insertOne({
    userId: buyer._id, referenceId: new mongoose.Types.ObjectId(), currency: "VND", provider: "transfer", type: "course", refundAmount: 0, createdAt: new Date(), ...o,
  });
  await pay({ amount: 100000, status: "refund_pending", refundAmount: 60000 });
  await pay({ amount: 50000, status: "held_inactive_account" });
  await pay({ amount: 70000, status: "pending", paymentExpiresAt: new Date(Date.now() + DAY), providerResponse: { submittedAt: new Date() } });
  await pay({ amount: 90000, status: "pending", paymentExpiresAt: new Date(Date.now() - DAY), providerResponse: { submittedAt: new Date() } });
  await pay({ amount: 30000, status: "pending", paymentExpiresAt: new Date(Date.now() + DAY) });
  await mongoose.connection.collection("sepaywebhookevents").insertOne({ sepayId: "ov-1", status: "unmatched", transferAmount: 12345 });
  await mongoose.connection.collection("reports").insertMany([
    { reportedBy: buyer._id, targetType: "mentor", targetId: new mongoose.Types.ObjectId(), reason: "other", status: "pending" },
    { reportedBy: buyer._id, targetType: "interview_question", targetId: new mongoose.Types.ObjectId(), reason: "other", status: "pending" },
  ]);
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("GET /api/admin/overview", () => {
  it("chỉ admin xem được", async () => {
    assert.equal((await call(buyer, "/api/admin/overview")).status, 403);
  });

  it("đếm việc chờ admin theo đúng điều kiện của trang xử lý", async () => {
    const res = await call(admin, "/api/admin/overview");
    assert.equal(res.status, 200);
    const t = res.body.overview.todo;
    assert.deepEqual(t.refunds, { count: 1, amount: 60000 });
    assert.deepEqual(t.held, { count: 1, amount: 50000 });
    assert.deepEqual(t.submittedTransfers, { count: 1, amount: 70000 }, "chỉ khoản đã báo chuyển và còn hạn");
    assert.deepEqual(t.unmatchedSepay, { count: 1, amount: 12345 });
    assert.equal(t.openReports, 1, "báo cáo AI thuộc moderator, không tính");
    assert.ok(res.body.overview.platform.customers >= 1);
  });
});
