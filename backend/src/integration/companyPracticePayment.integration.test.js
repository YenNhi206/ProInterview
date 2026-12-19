/**
 * CP-06 (C-11, A-06): thanh toán gói luyện qua đường ray CK + SePay.
 * Xong khi: SePay tự xác nhận và gói sang `active` (vòng 1 mở); giao dịch hết hạn đúng 15 phút; Admin xác nhận
 * tay được; doanh thu không cộng trùng. Kèm: webhook gửi lại 2 lần, sai tiền, ứng viên bỏ gói chưa thanh toán.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newAdmin, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.SEPAY_WEBHOOK_API_KEY = "cp06-test-webhook";
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, company, admin, mod;
const PRICE = 1_000_000;

async function webhook(orderRef, amount, id = `cp06-${Math.random()}`) {
  const res = await fetch(`${http.baseUrl}/api/payments/webhook/sepay`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Apikey cp06-test-webhook" },
    body: JSON.stringify({ id, transferType: "in", transferAmount: amount, content: `${orderRef} goi luyen` }),
  });
  return { status: res.status, id, ...(await res.json()) };
}

/** Ứng viên mới mua gói của job mới, trả { user, practice }. */
async function bought() {
  const job = await newPracticeJob(company);
  const { user, cv } = await newCandidate();
  const res = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { user, job, practice: res.body.practice };
}

const checkout = (user, id) => call(user, `/api/company-practices/${id}/checkout`, "POST");

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  await Promise.all([M.Payment.init(), M.SepayWebhookEvent.init()]);
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  company = await newCompany({ practiceFeeRate: 0.3 });
  mod = await newCompanyModerator(company);
  admin = await newAdmin();
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("CP-06 checkout", () => {
  it("tạo Payment company_practice pending + mã PI; bấm lại trả đúng mã, không gia hạn", async () => {
    const { user, practice } = await bought();
    const first = await checkout(user, practice.id);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.match(first.body.payment.orderRef, /^PI/);
    assert.equal(first.body.payment.amount, PRICE);
    assert.equal(first.body.payment.timeoutMinutes, 15);
    const again = await checkout(user, practice.id);
    assert.equal(again.body.payment.orderRef, first.body.payment.orderRef);
    assert.equal(again.body.payment.paymentExpiresAt, first.body.payment.paymentExpiresAt);
    const doc = await M.CompanyPractice.findById(practice.id).lean();
    assert.equal(doc.paymentRef, first.body.payment.orderRef);
    assert.equal(await M.Payment.countDocuments({ type: "company_practice", referenceId: practice.id }), 1);
  });

  it("gói người khác → 404; công ty thông báo có người đăng ký", async () => {
    const { practice } = await bought();
    const other = await newCandidate();
    assert.equal((await checkout(other.user, practice.id)).status, 404);
    assert.ok(await M.Notification.exists({ userId: mod._id, type: "company_practice_purchased" }));
  });
});

describe("CP-06 SePay tự xác nhận", () => {
  it("đúng tiền: gói active, vòng 1 open (vòng 2, 3 vẫn locked), thông báo; transfer-status paid", async () => {
    const { user, practice } = await bought();
    const { body } = await checkout(user, practice.id);
    const hook = await webhook(body.payment.orderRef, PRICE);
    assert.equal(hook.status, 200);
    const event = await M.SepayWebhookEvent.findOne({ sepayId: hook.id }).lean();
    assert.equal(event.status, "processed");
    assert.equal(event.entityType, "company_practice");

    const detail = await call(user, `/api/company-practices/${practice.id}`);
    assert.equal(detail.body.practice.status, "active");
    assert.deepEqual(detail.body.practice.rounds.map((r) => r.status), ["open", "locked", "locked"]);
    assert.ok(await M.Notification.exists({ userId: user._id, type: "company_practice_paid" }));
    assert.ok(await M.Notification.exists({ userId: mod._id, type: "company_practice_paid" }));

    const status = await call(user, `/api/payments/transfer-status?orderRef=${body.payment.orderRef}`);
    assert.equal(status.body.status, "paid");
    assert.equal(status.body.entityType, "company_practice");
    assert.equal(status.body.redirectTo, `/company-practices/${practice.id}`);
  });

  it("sai tiền: không khớp, gói vẫn chờ", async () => {
    const { user, practice } = await bought();
    const { body } = await checkout(user, practice.id);
    const hook = await webhook(body.payment.orderRef, PRICE - 1000);
    const event = await M.SepayWebhookEvent.findOne({ sepayId: hook.id }).lean();
    assert.notEqual(event.status, "processed");
    assert.equal((await M.CompanyPractice.findById(practice.id).lean()).status, "pending_payment");
  });

  it("webhook gửi lại 2 lần: xác nhận 1 lần, 1 thông báo", async () => {
    const { user, practice } = await bought();
    const { body } = await checkout(user, practice.id);
    const id = `cp06-dup-${Date.now()}`;
    await webhook(body.payment.orderRef, PRICE, id);
    await webhook(body.payment.orderRef, PRICE, id);
    await webhook(body.payment.orderRef, PRICE);
    assert.equal(await M.Notification.countDocuments({ userId: user._id, type: "company_practice_paid" }), 1);
    assert.equal((await M.Payment.findOne({ type: "company_practice", referenceId: practice.id }).lean()).status, "success");
  });
});

describe("CP-06 hết hạn 15 phút", () => {
  it("quá hạn: giao dịch huỷ, gói vẫn chờ; webhook mã cũ không khớp; checkout lại cấp mã mới", async () => {
    const { user, practice } = await bought();
    const first = (await checkout(user, practice.id)).body.payment;
    const expiresIn = new Date(first.paymentExpiresAt).getTime() - Date.now();
    assert.ok(expiresIn > 14 * 60_000 && expiresIn <= 15 * 60_000, `hạn ${expiresIn}ms`);

    await M.Payment.updateOne({ type: "company_practice", referenceId: practice.id }, { $set: { paymentExpiresAt: new Date(Date.now() - 60_000) } });
    const polled = await call(user, `/api/payments/transfer-status?orderRef=${first.orderRef}`);
    assert.equal(polled.body.status, "expired");
    const late = await webhook(first.orderRef, PRICE);
    assert.notEqual((await M.SepayWebhookEvent.findOne({ sepayId: late.id }).lean()).status, "processed");
    assert.equal((await M.CompanyPractice.findById(practice.id).lean()).status, "pending_payment");

    const second = (await checkout(user, practice.id)).body.payment;
    assert.notEqual(second.orderRef, first.orderRef);
    assert.equal(second.status, "pending");
  });
});

describe("CP-06 Admin đối soát tay", () => {
  it("ứng viên báo đã chuyển → admin xác nhận; tiền đến muộn sau hạn cần force + lý do", async () => {
    const { user, practice } = await bought();
    const { body } = await checkout(user, practice.id);
    const list = await call(admin, "/api/admin/payments/company-practice-transfers?status=pending");
    const row = list.body.payments.find((p) => p.practiceId === practice.id);
    assert.ok(row);
    assert.equal(row.company.name, company.name);

    const noSubmit = await call(admin, `/api/admin/payments/${row.paymentId}/confirm-company-practice-transfer`, "PATCH", {});
    assert.equal(noSubmit.status, 400);
    assert.equal((await call(user, `/api/company-practices/${practice.id}/submit-transfer`, "PATCH")).status, 200);
    const ok = await call(admin, `/api/admin/payments/${row.paymentId}/confirm-company-practice-transfer`, "PATCH", { amount: PRICE });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.practice.status, "active");

    // Tiền đến muộn.
    const late = await bought();
    await checkout(late.user, late.practice.id);
    await M.Payment.updateOne({ type: "company_practice", referenceId: late.practice.id }, { $set: { paymentExpiresAt: new Date(Date.now() - 60_000) } });
    const latePay = await M.Payment.findOne({ type: "company_practice", referenceId: late.practice.id }).lean();
    const { expireCompanyPracticeTransferIfNeeded } = await import("../services/transferPaymentExpiryService.js");
    await expireCompanyPracticeTransferIfNeeded(latePay);
    const blocked = await call(admin, `/api/admin/payments/${latePay._id}/confirm-company-practice-transfer`, "PATCH", {});
    assert.equal(blocked.status, 409);
    const forced = await call(admin, `/api/admin/payments/${latePay._id}/confirm-company-practice-transfer`, "PATCH", { force: true, forceNote: "Đã đối chiếu sao kê" });
    assert.equal(forced.status, 200, JSON.stringify(forced.body));
    assert.equal(forced.body.practice.status, "active");
  });

  it("A-04: gói đã thu rồi hủy và hoàn vẫn tính vào Đã nhận; tab Hoàn tiền đưa khoản chờ hoàn lên đầu; số hết hạn", async () => {
    const list = (status) => call(admin, `/api/admin/payments/company-practice-transfers?status=${status}`);
    const before = (await list("paid")).body.stats;

    const done = await bought();
    const pay = (await checkout(done.user, done.practice.id)).body.payment;
    await webhook(pay.orderRef, PRICE);
    const cancelled = await call(admin, `/api/admin/company-practices/${done.practice.id}/cancel`, "POST", { reason: "Ứng viên xin hủy gói" });
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));

    const paid = await list("paid");
    const row = paid.body.payments.find((p) => p.practiceId === done.practice.id);
    assert.equal(row?.status, "refund_pending", "khoản đã thu rồi hoàn vẫn nằm ở tab Đã nhận");
    assert.equal(paid.body.stats.paid.count, before.paid.count + 1);
    assert.equal(paid.body.stats.paid.amount, before.paid.amount + PRICE);
    assert.equal(paid.body.stats.refund.count, before.refund.count + 1);
    assert.equal(paid.body.stats.refund.amount, before.refund.amount + PRICE);
    assert.equal((await list("refund")).body.payments[0].status, "refund_pending");

    const late = await bought();
    await checkout(late.user, late.practice.id);
    await M.Payment.updateOne({ type: "company_practice", referenceId: late.practice.id }, { $set: { paymentExpiresAt: new Date(Date.now() - 60_000) } });
    const after = (await list("expired")).body;
    assert.equal(after.stats.expired.count, after.payments.length);
    assert.ok(after.payments.some((p) => p.practiceId === late.practice.id));
  });

  it("không phải admin → 403", async () => {
    assert.equal((await call(mod, "/api/admin/payments/company-practice-transfers")).status, 403);
  });
});

describe("CP-06 doanh thu không cộng trùng", () => {
  it("nguồn company_practice: gross = T, phí = tổng platformFee các vòng; tổng = tổng các nguồn", async () => {
    const before = await call(admin, "/api/admin/analytics/revenue?days=7");
    assert.equal(before.status, 200, JSON.stringify(before.body).slice(0, 200));
    const { user, practice } = await bought();
    const { body } = await checkout(user, practice.id);
    await webhook(body.payment.orderRef, PRICE);
    const after = await call(admin, "/api/admin/analytics/revenue?days=7");
    const src = (r) => r.body.revenue.sources.find((s) => s.key === "company_practice");
    const fees = (await M.CompanyPracticeRound.find({ practiceId: practice.id }).lean()).reduce((s, r) => s + r.platformFee, 0);
    assert.equal(src(after).grossCollected - src(before).grossCollected, PRICE);
    assert.equal(src(after).platformRevenue - src(before).platformRevenue, fees);
    const sum = after.body.revenue.sources.reduce((s, x) => s + x.grossCollected, 0);
    assert.equal(after.body.revenue.totals.grossCollected, sum);
  });
});

describe("CP-06 ứng viên bỏ gói chưa thanh toán", () => {
  it("bỏ gói pending_payment: gói + vòng huỷ, giao dịch CK huỷ, mua lại được; gói active không bỏ được", async () => {
    const { user, job, practice } = await bought();
    assert.equal((await call(user, `/api/company-practices/${practice.id}`)).body.practice.pendingTransfer, null, "chưa lấy mã → không có pendingTransfer");
    const code = await checkout(user, practice.id);

    // Đề xuất (as): mã CK còn hạn → không bỏ được, chi tiết gói báo pendingTransfer.
    const live = await call(user, `/api/company-practices/${practice.id}/cancel`, "POST");
    assert.equal(live.status, 409);
    assert.match(live.body.error, /còn hạn/);
    const detail = (await call(user, `/api/company-practices/${practice.id}`)).body.practice;
    assert.equal(detail.status, "pending_payment");
    assert.equal(detail.pendingTransfer.orderRef, code.body.payment.orderRef);
    assert.equal(detail.pendingTransfer.submitted, false);
    assert.ok(detail.pendingTransfer.paymentExpiresAt);

    await M.Payment.updateOne({ type: "company_practice", referenceId: practice.id }, { $set: { paymentExpiresAt: new Date(Date.now() - 60_000) } });
    assert.equal((await call(user, `/api/company-practices/${practice.id}`)).body.practice.pendingTransfer, null, "mã hết hạn → pendingTransfer null");
    const res = await call(user, `/api/company-practices/${practice.id}/cancel`, "POST");
    assert.equal(res.status, 200);
    assert.equal(res.body.practice.status, "cancelled");
    assert.ok(res.body.practice.rounds.every((r) => r.status === "cancelled"));
    assert.equal((await M.Payment.findOne({ type: "company_practice", referenceId: practice.id }).lean()).status, "cancelled");
    const cv = await M.CVDocument.findOne({ userId: user._id }).lean();
    const again = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
    assert.equal(again.status, 201);

    const paid = await bought();
    const { body } = await checkout(paid.user, paid.practice.id);
    await webhook(body.payment.orderRef, PRICE);
    assert.equal((await call(paid.user, `/api/company-practices/${paid.practice.id}/cancel`, "POST")).status, 409);
  });

  it("đã bấm \"Tôi đã chuyển khoản\": không bỏ được (409) kể cả khi mã đã hết hạn, gói giữ nguyên", async () => {
    const { user, practice } = await bought();
    await checkout(user, practice.id);
    assert.equal((await call(user, `/api/company-practices/${practice.id}/submit-transfer`, "PATCH")).status, 200);
    await M.Payment.updateOne({ type: "company_practice", referenceId: practice.id }, { $set: { paymentExpiresAt: new Date(Date.now() - 60_000) } });
    const res = await call(user, `/api/company-practices/${practice.id}/cancel`, "POST");
    assert.equal(res.status, 409);
    assert.match(res.body.error, /báo chuyển khoản/);
    assert.equal((await M.CompanyPractice.findById(practice.id).lean()).status, "pending_payment");
    assert.equal((await M.Payment.findOne({ type: "company_practice", referenceId: practice.id }).lean()).status, "pending");
    assert.equal((await call(user, `/api/company-practices/${practice.id}`)).body.practice.pendingTransfer.submitted, true);
  });

  it("GET /me liệt kê gói của mình", async () => {
    const { user, practice } = await bought();
    const res = await call(user, "/api/company-practices/me");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.practices.map((p) => p.id), [practice.id]);
    assert.equal(res.body.practices[0].job.company.name, company.name);
  });
});
