/**
 * A-04: trang admin xác nhận chuyển khoản gói Pro/Elite — danh sách chờ / hết hạn / đã nhận,
 * và xác nhận tiền tới muộn (đơn hết hạn) chỉ khi admin ghi lý do.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv,
  startMongoHarness,
  stopMongoHarness,
  mintAccessToken,
  startHttpServer,
  stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness;
let http;
let User;
let Payment;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Payment } = await import("../models/Payment.js"));
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const headers = (userId) => ({
  Authorization: `Bearer ${mintAccessToken(userId)}`,
  Accept: "application/json",
  "Content-Type": "application/json",
});

let seq = 0;
async function makeUser(role = "customer") {
  seq += 1;
  return User.create({ name: `Sub ${role} ${seq}`, email: `sub-${role}-${seq}-${Date.now()}@test.local`, role, plan: "free" });
}

async function startTransfer(user, planKey = "starter_pro", billing = "monthly") {
  const res = await fetch(`${http.baseUrl}/api/payments/subscription/transfer-pending`, {
    method: "POST",
    headers: headers(user._id),
    body: JSON.stringify({ planKey, billing, orderNum: `PI${String(Date.now() % 1e8).padStart(8, "0")}${String(seq).padStart(2, "0")}` }),
  });
  const body = await res.json();
  assert.ok(res.ok, JSON.stringify(body));
  return body.paymentId;
}

async function list(admin, status) {
  const res = await fetch(`${http.baseUrl}/api/admin/payments/subscription-transfers?status=${status}`, { headers: headers(admin._id) });
  assert.equal(res.status, 200);
  return res.json();
}

async function confirm(admin, paymentId, body) {
  return fetch(`${http.baseUrl}/api/admin/payments/${paymentId}/confirm-subscription-transfer`, {
    method: "PATCH",
    headers: headers(admin._id),
    body: JSON.stringify(body),
  });
}

describe("A-04: admin xác nhận chuyển khoản gói Pro/Elite", () => {
  it("tách chờ / hết hạn / đã nhận; đơn hết hạn cần lý do; đã mua gói sau đó thì không còn trong hết hạn", async () => {
    const admin = await makeUser("admin");
    const live = await makeUser();
    const late = await makeUser();
    const timedOut = await makeUser();
    const superseded = await makeUser();

    const livePay = await startTransfer(live, "elite_pro", "yearly");
    const latePay = await startTransfer(late);
    const timedOutPay = await startTransfer(timedOut);
    const oldPay = await startTransfer(superseded);

    const past = new Date(Date.now() - 60 * 60 * 1000);
    await Payment.updateOne({ _id: latePay }, { $set: { paymentExpiresAt: past } });
    await Payment.updateOne({ _id: timedOutPay }, { $set: { paymentExpiresAt: past, status: "cancelled", failureReason: "payment_timeout" } });
    await Payment.updateOne({ _id: oldPay }, { $set: { paymentExpiresAt: past, status: "cancelled", failureReason: "payment_timeout" } });
    // Ứng viên này đã mua lại và trả xong → đơn cũ hết hạn không còn gì để đối soát.
    const newPay = await startTransfer(superseded);
    assert.equal((await confirm(admin, newPay, { force: true, forceNote: "đã đối chiếu sao kê" })).status, 200);

    const pending = await list(admin, "pending");
    assert.deepEqual(pending.payments.map((p) => p.id), [livePay]);
    assert.equal(pending.payments[0].plan, "elite_pro");
    assert.equal(pending.payments[0].billing, "yearly");
    assert.equal(pending.stats.pending.count, 1);
    assert.equal(pending.stats.expired.count, 2);

    const expired = await list(admin, "expired");
    assert.deepEqual(expired.payments.map((p) => p.id).sort(), [latePay, timedOutPay].sort());

    // Hết hạn: không lý do → 400, có lý do → kích hoạt gói.
    assert.equal((await confirm(admin, latePay, {})).status, 400);
    assert.equal((await confirm(admin, latePay, { force: true, forceNote: "tiền tới muộn 10 phút" })).status, 200);
    assert.equal((await confirm(admin, timedOutPay, { force: true, forceNote: "tiền tới sau khi đơn bị hủy" })).status, 200);
    assert.equal((await User.findById(late._id).lean()).plan, "starter_pro");
    assert.equal((await User.findById(timedOut._id).lean()).plan, "starter_pro");
    assert.equal((await Payment.findById(timedOutPay).lean()).status, "success");

    const paid = await list(admin, "paid");
    const lateRow = paid.payments.find((p) => p.id === latePay);
    assert.equal(lateRow.confirmedVia, "admin");
    assert.equal(lateRow.forceNote, "tiền tới muộn 10 phút");
    assert.equal(paid.stats.paid.count, 3);
    assert.equal(paid.stats.expired.count, 0);

    // Đường cũ vẫn trả danh sách chờ.
    const legacy = await fetch(`${http.baseUrl}/api/admin/payments/subscription-pending`, { headers: headers(admin._id) });
    assert.deepEqual((await legacy.json()).payments.map((p) => p.id), [livePay]);
  });
  it("sao kê SePay: lấy webhook đã khớp và webhook cùng mã PI không khớp, che số tài khoản, không trả số dư", async () => {
    const { SepayWebhookEvent } = await import("../models/SepayWebhookEvent.js");
    const admin = await makeUser("admin");
    const buyer = await makeUser();
    const paymentId = await startTransfer(buyer);
    const pay = await Payment.findById(paymentId).lean();
    const raw = (amount, extra = {}) => ({
      gateway: "TPBank",
      transactionDate: "2026-12-18 19:22:55",
      accountNumber: "0123456789",
      content: pay.providerRef,
      transferType: "in",
      transferAmount: amount,
      referenceCode: "FT123",
      accumulated: 5_000_000,
      ...extra,
    });
    await SepayWebhookEvent.create([
      { sepayId: `w-${seq}-1`, status: "unmatched", orderRef: pay.providerRef.toLowerCase(), transferAmount: 1000, rawPayload: raw(1000) },
      { sepayId: `w-${seq}-2`, status: "processed", orderRef: pay.providerRef, entityType: "subscription", entityId: String(paymentId), transferAmount: pay.amount, rawPayload: raw(pay.amount) },
      { sepayId: `w-${seq}-3`, status: "unmatched", orderRef: "PI000000", transferAmount: 5, rawPayload: raw(5, { content: "PI000000" }) },
    ]);

    const res = await fetch(`${http.baseUrl}/api/admin/payments/${paymentId}/sepay-events`, { headers: headers(admin._id) });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.events.map((e) => e.status), ["unmatched", "processed"]);
    assert.equal(body.events[1].transferAmount, pay.amount);
    assert.equal(body.events[1].gateway, "TPBank");
    assert.equal(body.events[1].accountNumber, "•••6789");
    assert.equal(body.events[1].referenceCode, "FT123");
    assert.ok(!JSON.stringify(body).includes("5000000"), "không lộ số dư tài khoản");

    const forbidden = await fetch(`${http.baseUrl}/api/admin/payments/${paymentId}/sepay-events`, { headers: headers(buyer._id) });
    assert.equal(forbidden.status, 403);

    // Tra theo mã PI (trang ghi danh khóa học): cùng hai khoản, mã viết thường vẫn khớp.
    const byRef = await fetch(`${http.baseUrl}/api/admin/sepay-events?ref=${pay.providerRef.toLowerCase()}`, { headers: headers(admin._id) });
    assert.equal(byRef.status, 200);
    assert.deepEqual((await byRef.json()).events.map((e) => e.status), ["unmatched", "processed"]);
    const badRef = await fetch(`${http.baseUrl}/api/admin/sepay-events?ref=${encodeURIComponent(".*")}`, { headers: headers(admin._id) });
    assert.equal(badRef.status, 400);
  });
});
