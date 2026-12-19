/**
 * CP-09b (A-06): Admin huỷ gói và hoàn tiền, xử lý vòng gắn cờ Q17, huỷ hàng loạt khi công ty bị khoá (Q20).
 * Xong khi: hoàn = T − tổng share vòng đã xong; 2 lựa chọn Q17 (tiền công ty không đổi ở lựa chọn 2);
 * huỷ hàng loạt khi công ty bị `suspended`.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newAdmin, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, admin, paySvc, outcomeSvc, adminSvc;
const pad = (n) => String(n).padStart(2, "0");
function localTime(offsetMinutes = 0) {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
const FEEDBACK = { summary: "Ổn, cần luyện thêm phần kỹ thuật." };

/** Gói `active` 3 vòng (1.000.000đ) của `company`. */
async function activePractice(company) {
  const job = await newPracticeJob(company);
  const { user, cv } = await newCandidate();
  const bought = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
  await call(user, `/api/company-practices/${bought.body.practice.id}/checkout`, "POST");
  const ok = await paySvc.confirmCompanyPracticeTransfer(bought.body.practice.id, { force: true, forceNote: "test CP-09b" });
  assert.equal(ok.ok, true, ok.error);
  const rounds = await M.CompanyPracticeRound.find({ practiceId: bought.body.practice.id }).sort({ order: 1 }).lean();
  return { user, practiceId: bought.body.practice.id, rounds };
}

async function finishRound(mod, p, round) {
  await M.CompanyPracticeRound.updateOne({ _id: round._id }, { $set: { status: "scheduled", ...localTime(-90) } });
  const res = await call(mod, `/api/company/practices/${p.practiceId}/rounds/${round._id}/outcome`, "PATCH", { outcome: "passed", interviewerName: "A", feedback: FEEDBACK });
  assert.equal(res.status, 200, JSON.stringify(res.body));
}

const payment = (practiceId) => M.Payment.findOne({ type: "company_practice", referenceId: practiceId }).lean();
const fin = async (company) => (await M.Company.findById(company._id).lean()).finance;

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  paySvc = await import("../services/companyPracticePaymentService.js");
  outcomeSvc = await import("../services/companyPracticeOutcomeService.js");
  adminSvc = await import("../services/companyPracticeAdminService.js");
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("CP-09b Admin huỷ gói và hoàn tiền", () => {
  it("huỷ sau vòng 1: hoàn = T − share vòng 1; vòng 2, 3 huỷ; tiền công ty giữ phần vòng 1; xác nhận hoàn → partial_refund", async () => {
    const company = await newCompany();
    const mod = await newCompanyModerator(company);
    const p = await activePractice(company);
    await finishRound(mod, p, p.rounds[0]);
    const before = await fin(company);

    const detail = await call(admin, `/api/admin/company-practices/${p.practiceId}`);
    assert.equal(detail.body.practice.cancelPreview.refundAmount, 1_000_000 - 333_333);

    assert.equal((await call(admin, `/api/admin/company-practices/${p.practiceId}/cancel`, "POST", { reason: "ngắn" })).status, 400);
    const res = await call(admin, `/api/admin/company-practices/${p.practiceId}/cancel`, "POST", { reason: "Ứng viên xin dừng vì lý do sức khoẻ" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.refundAmount, 666_667);
    assert.equal(res.body.practice.status, "cancelled");
    assert.deepEqual(res.body.practice.rounds.map((r) => r.status), ["done", "cancelled", "cancelled"]);
    const pay = await payment(p.practiceId);
    assert.equal(pay.status, "refund_pending");
    assert.equal(pay.refundAmount, 666_667);
    assert.deepEqual(await fin(company), before, "tiền công ty không đổi");
    assert.ok(await M.Notification.exists({ userId: p.user._id, type: "company_practice_cancelled" }));
    assert.equal((await call(admin, `/api/admin/company-practices/${p.practiceId}/cancel`, "POST", { reason: "Huỷ lần hai thử" })).status, 409);

    const confirm = await call(admin, `/api/admin/payments/${pay._id}/confirm-company-practice-refund`, "PATCH", { transferRef: "FT-HOAN-1" });
    assert.equal(confirm.status, 200, JSON.stringify(confirm.body));
    assert.equal(confirm.body.payment.status, "partial_refund");

    // Doanh thu: gross = T − hoàn, phí = phí vòng 1.
    const rows = await (await import("../services/revenueAnalyticsService.js")).companyPracticeRevenueRows([await payment(p.practiceId)]);
    assert.equal(rows[0].gross, 333_333);
    assert.equal(rows[0].fee, p.rounds[0].platformFee);
  });

  it("huỷ gói chưa thanh toán: không hoàn, giao dịch CK chờ bị huỷ", async () => {
    const company = await newCompany();
    const job = await newPracticeJob(company);
    const { user, cv } = await newCandidate();
    const bought = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
    await call(user, `/api/company-practices/${bought.body.practice.id}/checkout`, "POST");
    const res = await call(admin, `/api/admin/company-practices/${bought.body.practice.id}/cancel`, "POST", { reason: "Gói đăng ký nhầm" });
    assert.equal(res.status, 200);
    assert.equal(res.body.refundAmount, 0);
    assert.equal((await payment(bought.body.practice.id)).status, "cancelled");
  });

  it("hàm thuần computePracticeRefund", () => {
    const rounds = [{ status: "done", shareAmount: 300 }, { status: "cancelled", shareAmount: 300 }, { status: "open", shareAmount: 400 }];
    assert.deepEqual(adminSvc.computePracticeRefund(1000, rounds), { consumedAmount: 300, refundAmount: 700 });
    assert.deepEqual(adminSvc.computePracticeRefund(1000, rounds, 300), { consumedAmount: 300, refundAmount: 400 });
  });
});

describe("CP-09b vòng bị gắn cờ Q17", () => {
  async function flagged() {
    const company = await newCompany();
    const mod = await newCompanyModerator(company);
    const p = await activePractice(company);
    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { status: "scheduled", ...localTime(-(50 * 60)) } });
    await outcomeSvc.flagStalePracticeRounds();
    return { company, mod, p };
  }
  const resolve = (p, body) => call(admin, `/api/admin/company-practices/${p.practiceId}/rounds/${p.rounds[0]._id}/resolve`, "POST", body);

  it("phương án 1: mở lại vòng như công ty vắng; không hoàn, công ty không nhận thêm", async () => {
    const { company, mod, p } = await flagged();
    const list = await call(admin, "/api/admin/company-practices?flagged=1");
    assert.ok(list.body.practices.some((x) => x.id === p.practiceId));
    const res = await resolve(p, { action: "reopen", reason: "Công ty báo người phỏng vấn ốm" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const r = await M.CompanyPracticeRound.findById(p.rounds[0]._id).lean();
    assert.equal(r.status, "open");
    assert.equal(r.staleFlaggedAt, null);
    assert.equal(r.noShowBy, "company");
    assert.equal((await fin(company)).clearingBalance, 0);
    assert.equal((await payment(p.practiceId)).status, "success");
    assert.ok(await M.Notification.exists({ userId: mod._id, type: "company_practice_round_result" }));
  });

  it("phương án 2: huỷ vòng, hoàn share vòng đó, mở vòng sau; tiền công ty không đổi", async () => {
    const { company, p } = await flagged();
    const before = await fin(company);
    const res = await resolve(p, { action: "cancel_round", reason: "Công ty không phản hồi sau 48 giờ" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.refundAmount, p.rounds[0].shareAmount);
    assert.deepEqual(res.body.practice.rounds.map((r) => r.status), ["cancelled", "open", "locked"]);
    const pay = await payment(p.practiceId);
    assert.equal(pay.status, "refund_pending");
    assert.equal(pay.refundAmount, 333_333);
    assert.deepEqual(await fin(company), before);
    // Huỷ cả gói sau đó: không hoàn trùng phần đã hoàn.
    const cancel = await call(admin, `/api/admin/company-practices/${p.practiceId}/cancel`, "POST", { reason: "Ứng viên dừng luyện" });
    assert.equal(cancel.body.refundAmount, 1_000_000 - 333_333);
    assert.equal((await payment(p.practiceId)).refundAmount, 1_000_000);
  });

  it("vòng không bị gắn cờ → 409; hành động lạ → 400", async () => {
    const company = await newCompany();
    const p = await activePractice(company);
    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { status: "scheduled", ...localTime(-60) } });
    assert.equal((await resolve(p, { action: "reopen", reason: "Thử khi chưa quá hạn" })).status, 409);
    const f = await flagged();
    assert.equal((await resolve(f.p, { action: "xoa", reason: "Hành động sai" })).status, 400);
  });
});

describe("CP-09b Q20: khoá công ty huỷ hàng loạt", () => {
  it("khoá công ty: mọi gói đang chạy bị huỷ và hoàn đúng; gói đã xong giữ nguyên; công ty khác không ảnh hưởng", async () => {
    const company = await newCompany();
    const mod = await newCompanyModerator(company);
    const other = await newCompany();
    const a = await activePractice(company);
    const b = await activePractice(company);
    await finishRound(mod, b, b.rounds[0]);
    const done = await activePractice(company);
    await M.CompanyPractice.updateOne({ _id: done.practiceId }, { $set: { status: "completed" } });
    const keep = await activePractice(other);

    const res = await call(admin, `/api/admin/companies/${company._id}/status`, "PATCH", { status: "suspended", reason: "Vi phạm điều khoản đối tác" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.cancelledPractices.cancelled, 2);
    assert.equal(res.body.cancelledPractices.refundTotal, 1_000_000 + 666_667);
    for (const p of [a, b]) assert.equal((await M.CompanyPractice.findById(p.practiceId).lean()).status, "cancelled");
    assert.equal((await M.CompanyPractice.findById(done.practiceId).lean()).status, "completed");
    assert.equal((await M.CompanyPractice.findById(keep.practiceId).lean()).status, "active");
    assert.equal((await payment(a.practiceId)).refundAmount, 1_000_000);
  });
});
