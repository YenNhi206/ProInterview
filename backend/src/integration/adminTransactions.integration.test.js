/**
 * Sổ giao dịch admin `GET /api/admin/transactions` (A-01):
 * - Tiền vào lấy từ Payment, tiền ra từ PayoutRequest; booking không có Payment (buổi 0đ, buổi lộ trình) không thành giao dịch.
 * - Việc còn treo (chờ chuyển khoản, rút tiền chờ duyệt) luôn hiện dù lọc thời gian.
 * - Thẻ tổng không đổi theo bộ lọc loại / trạng thái; tìm theo email và mã thanh toán.
 * - Chuyển khoản quá hạn không còn là "chờ chuyển khoản"; khoảng thời gian xét theo ngày nhận / hoàn tiền.
 * - "Đã nhận" là tổng tiền về (kể cả khoản sau này hoàn), "thực thu" = đã nhận − đã hoàn trong cùng khoảng.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import { M, initPracticeFixtures, makeCaller, newAdmin } from "../test_helpers/companyPracticeFixtures.js";
import { Payment } from "../models/Payment.js";
import { PayoutRequest } from "../models/PayoutRequest.js";

applyTestEnv();

let harness, http, call, admin, buyer, mentor;
const DAY = 86_400_000;
const ago = (days) => new Date(Date.now() - days * DAY);

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
  buyer = await M.User.create({ name: "Người Mua", email: `buyer-${Date.now()}@test.local`, role: "customer" });
  const mentorUser = await M.User.create({ name: "Cố Vấn Rút", email: `mentor-tx-${Date.now()}@test.local`, role: "mentor" });
  await M.Mentor.updateOne(
    { userId: mentorUser._id },
    { $setOnInsert: { name: "Cố Vấn Rút", title: "Mentor", company: "—", pricePerHour: 100000 }, $set: { isVerified: true } },
    { upsert: true },
  );
  mentor = await M.Mentor.findOne({ userId: mentorUser._id }).lean();

  const pay = (o) =>
    Payment.collection.insertOne({
      userId: buyer._id,
      referenceId: new mongoose.Types.ObjectId(),
      currency: "VND",
      provider: "transfer",
      refundAmount: 0,
      ...o,
    });
  await pay({ type: "subscription", amount: 99000, status: "success", providerRef: "PI111", paidAt: ago(1), createdAt: ago(1), providerResponse: { plan: "starter_pro" } });
  await pay({ type: "course", amount: 200000, status: "pending", providerRef: "PI222", createdAt: ago(60) });
  await pay({ type: "booking", amount: 300000, status: "cancelled", providerRef: "PI333", createdAt: ago(2) });
  await pay({ type: "learning_path", amount: 1500000, status: "success", providerRef: "PI444", paidAt: ago(90), createdAt: ago(90) });

  await pay({ type: "course", amount: 70000, status: "pending", providerRef: "PI555", createdAt: ago(40), paymentExpiresAt: ago(39) });
  await pay({ type: "booking", amount: 800000, status: "success", providerRef: "PI666", createdAt: ago(40), paidAt: ago(2) });
  await pay({ type: "booking", amount: 600000, status: "refunded", refundAmount: 600000, providerRef: "PI777", createdAt: ago(80), paidAt: ago(80), refundedAt: ago(3) });
  await pay({ type: "course", amount: 500000, status: "partial_refund", refundAmount: 200000, providerRef: "PI888", createdAt: ago(5), paidAt: ago(5), refundedAt: ago(4) });

  const payout = (o) =>
    PayoutRequest.collection.insertOne({
      mentorId: mentor._id,
      payoutAccount: { bankName: "BIDV", accountNumber: "123", accountName: "A" },
      ...o,
    });
  await payout({ amount: 400000, status: "pending", requestedAt: ago(45), createdAt: ago(45) });
  await payout({ amount: 250000, status: "paid", paidAt: ago(3), requestedAt: ago(5), createdAt: ago(5) });

  // Booking đã trả nhưng không có Payment (buổi lộ trình / buổi 0đ): không được thành giao dịch.
  await mongoose.connection.collection("bookings").insertOne({ userId: buyer._id, mentorId: mentor._id, totalAmount: 500000, paymentStatus: "paid", status: "completed", createdAt: ago(1) });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const list = (qs = "") => call(admin, `/api/admin/transactions${qs ? `?${qs}` : ""}`);
const from = (days) => ago(days).toISOString().slice(0, 10);

describe("GET /api/admin/transactions", () => {
  it("chỉ admin xem được", async () => {
    assert.equal((await call(buyer, "/api/admin/transactions")).status, 403);
  });

  it("tiền vào từ Payment, tiền ra từ PayoutRequest; booking không có Payment không tính", async () => {
    const res = await list("stage=all");
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 10);
    const kinds = res.body.transactions.map((t) => t.kind).sort();
    assert.deepEqual(kinds, ["booking", "booking", "booking", "course", "course", "course", "learning_path", "payout", "payout", "subscription"]);
    const sub = res.body.transactions.find((t) => t.kind === "subscription");
    assert.equal(sub.description, "Gói Pro");
    assert.equal(sub.direction, "in");
    assert.equal(sub.stage, "done");
    const out = res.body.transactions.find((t) => t.kind === "payout" && t.status === "paid");
    assert.equal(out.direction, "out");
    assert.equal(out.party.name, "Cố Vấn Rút");
    assert.equal(res.body.summary.received.amount, 99000 + 1500000 + 800000 + 600000 + 500000, "tổng tiền về, kể cả khoản đã hoàn");
    assert.equal(res.body.summary.refunds.amount, 600000 + 200000);
    assert.equal(res.body.summary.received.net, 3499000 - 800000);
    assert.equal(res.body.summary.paidOut.amount, 250000);
  });

  it("lọc 30 ngày vẫn giữ việc còn treo cũ hơn 30 ngày", async () => {
    const res = await list(`stage=open&from=${from(30)}`);
    const ids = res.body.transactions.map((t) => `${t.kind}:${t.status}`).sort();
    assert.deepEqual(ids, ["booking:refunded", "booking:success", "course:partial_refund", "course:pending", "payout:paid", "payout:pending", "subscription:success"]);
    assert.equal(res.body.summary.awaitingTransfer.count, 1, "chuyển khoản quá hạn không tính là đang chờ");
    assert.equal(res.body.summary.payoutWaiting.amount, 400000);
    assert.equal(res.body.summary.received.amount, 99000 + 800000 + 500000, "theo ngày nhận tiền; khoản trả 80, 90 ngày trước nằm ngoài khoảng");
    assert.equal(res.body.summary.refunds.amount, 600000 + 200000, "hoàn 3 ngày trước dù khoản trả từ 80 ngày trước");
    assert.equal(res.body.summary.received.net, 1399000 - 800000, "thực thu = tiền về − tiền hoàn ra trong khoảng");
  });

  it("chuyển khoản quá hạn thuộc nhóm đã đóng", async () => {
    const closed = await list("stage=closed");
    const late = closed.body.transactions.find((t) => t.paymentRef === "PI555");
    assert.ok(late);
    assert.equal(late.stage, "closed");
    const waiting = await list("stage=waiting&kind=course");
    assert.deepEqual(waiting.body.transactions.map((t) => t.paymentRef), ["PI222"]);
  });

  it("mặc định bỏ giao dịch đã hủy; lọc theo loại không làm đổi thẻ tổng", async () => {
    const open = await list("stage=open");
    assert.ok(!open.body.transactions.some((t) => t.status === "cancelled"));
    const onlyPayout = await list("kind=payout&stage=all");
    assert.equal(onlyPayout.body.total, 2);
    assert.equal(onlyPayout.body.summary.received.amount, 3499000);
  });

  it("tìm theo email người trả và theo mã thanh toán", async () => {
    const byEmail = await list(`stage=all&q=${encodeURIComponent(buyer.email)}`);
    assert.equal(byEmail.body.total, 8);
    assert.ok(byEmail.body.transactions.every((t) => t.direction === "in"));
    const byRef = await list("stage=all&q=PI222");
    assert.equal(byRef.body.total, 1);
    assert.equal(byRef.body.transactions[0].kind, "course");
  });
});
