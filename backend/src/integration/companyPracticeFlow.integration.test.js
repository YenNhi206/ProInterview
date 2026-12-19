/**
 * CP-15 (C-11, CM-05, CM-06, A-06): test toàn luồng Company Interview Practice qua HTTP.
 *   Company Mod khai báo quy trình 3 vòng → ứng viên mua → chuyển khoản, SePay xác nhận → HR xếp lịch, ứng viên xác nhận, có kết quả
 *   từng vòng → gói hoàn thành → clearing → available → công ty rút tiền, Admin chi.
 * Kèm: truy cập chéo công ty (404/403), Q17 (vòng quá hạn bị gắn cờ, Admin huỷ vòng và hoàn), Q20 (khoá công ty).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newAdmin, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.SEPAY_WEBHOOK_API_KEY = "cp15-test-webhook";
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, admin, outcomeSvc, earnSvc;
const PRICE = 1_500_000;
const pad = (n) => String(n).padStart(2, "0");
function localDate(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
function localTime(offsetMinutes) {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
const DAYS = [localDate(2), localDate(3), localDate(4)];

async function webhook(orderRef, amount) {
  const res = await fetch(`${http.baseUrl}/api/payments/webhook/sepay`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Apikey cp15-test-webhook" },
    body: JSON.stringify({ id: `cp15-${Math.random()}`, transferType: "in", transferAmount: amount, content: `${orderRef} goi luyen` }),
  });
  return res.status;
}

/** Company Mod khai báo quy trình 3 vòng qua API (CP-04). */
async function declareProgram(mod) {
  const job = await newPracticeJob(mod.company, { practiceProgram: {} });
  const res = await call(mod.user, `/api/company/jobs/${job._id}/practice-program`, "PUT", {
    enabled: true,
    price: PRICE,
    rounds: [{ name: "HR", durationMinutes: 30 }, { name: "Kỹ thuật", durationMinutes: 90 }, { name: "Quản lý", durationMinutes: 45 }],
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return job;
}

/** Ứng viên mua và thanh toán qua SePay → gói `active`. */
async function buyAndPay(job) {
  const { user, cv } = await newCandidate();
  const bought = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
  assert.equal(bought.status, 201, JSON.stringify(bought.body));
  const pay = await call(user, `/api/company-practices/${bought.body.practice.id}/checkout`, "POST");
  assert.equal(await webhook(pay.body.payment.orderRef, PRICE), 200);
  const detail = await call(user, `/api/company-practices/${bought.body.practice.id}`);
  assert.equal(detail.body.practice.status, "active");
  return { user, practice: detail.body.practice };
}

/** HR xếp lịch vòng (đề xuất (av)); trả response của API. */
const propose = (modUser, practiceId, roundId, slot) =>
  call(modUser, `/api/company/practices/${practiceId}/rounds/${roundId}/schedule`, "POST", slot);

/** HR xếp vòng `i` vào ngày DAYS[i] 09:00, ứng viên xác nhận, rồi dời giờ hẹn về quá khứ để công ty ghi kết quả. */
async function scheduleAndRun(modUser, user, practiceId, round, i) {
  const sch = await propose(modUser, practiceId, round.id, { date: DAYS[i], timeSlot: "09:00" });
  assert.equal(sch.status, 200, JSON.stringify(sch.body));
  const ok = await call(user, `/api/company-practices/${practiceId}/rounds/${round.id}/respond`, "POST", { accept: true });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  await M.CompanyPracticeRound.updateOne({ _id: round.id }, { $set: localTime(-(round.durationMinutes + 30)) });
}

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  await Promise.all([M.Payment.init(), M.SepayWebhookEvent.init(), M.PayoutRequest.init()]);
  outcomeSvc = await import("../services/companyPracticeOutcomeService.js");
  earnSvc = await import("../services/companyPracticeEarningsService.js");
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function newCompanyMod(rate = 0.3) {
  const company = await newCompany({ practiceFeeRate: rate });
  return { company, user: await newCompanyModerator(company) };
}

describe("CP-15 toàn luồng: mua → trả → 3 vòng → xong → payout", () => {
  it("chạy hết luồng; tiền công ty = T − phí; Admin chi payout", async () => {
    const mod = await newCompanyMod(0.3);
    const job = await declareProgram(mod);
    const pub = await call(null, `/api/jobs/${job._id}`);
    assert.equal(pub.body.job.practice.roundCount, 3);

    const { user, practice } = await buyAndPay(job);
    assert.deepEqual(practice.rounds.map((r) => r.shareAmount), [500_000, 500_000, 500_000]);

    for (let i = 0; i < 3; i += 1) {
      const current = (await call(user, `/api/company-practices/${practice.id}`)).body.practice.rounds[i];
      assert.equal(current.status, "open", `vòng ${i + 1} mở`);
      if (i < 2) {
        const next = (await call(user, `/api/company-practices/${practice.id}`)).body.practice.rounds[i + 1];
        assert.equal((await propose(mod.user, practice.id, next.id, { date: DAYS[i + 1], timeSlot: "14:00" })).status, 409, "vòng sau chưa mở");
      }
      await scheduleAndRun(mod.user, user, practice.id, current, i);
      const res = await call(mod.user, `/api/company/practices/${practice.id}/rounds/${current.id}/outcome`, "PATCH", {
        outcome: i === 1 ? "not_passed" : "passed",
        interviewerName: `Người phỏng vấn ${i + 1}`,
        feedback: { summary: `Nhận xét vòng ${i + 1}: trả lời rõ, cần thêm số liệu.` },
      });
      assert.equal(res.status, 200, JSON.stringify(res.body));
    }

    const done = await call(user, `/api/company-practices/${practice.id}`);
    assert.equal(done.body.practice.status, "completed");
    assert.deepEqual(done.body.practice.rounds.map((r) => r.outcome), ["passed", "not_passed", "passed"]);

    const fees = (await M.CompanyPracticeRound.find({ practiceId: practice.id }).lean()).reduce((s, r) => s + r.platformFee, 0);
    assert.equal(fees, 0, "nền tảng không thu phí gói luyện: công ty nhận 100%");
    let fin = (await M.Company.findById(mod.company._id).lean()).finance;
    assert.equal(fin.clearingBalance, PRICE - fees);

    // Clearing → available sau 3 ngày.
    await earnSvc.releaseEligibleCompanyEarnings(new Date(Date.now() + 3 * 86_400_000 + 60_000));
    fin = (await M.Company.findById(mod.company._id).lean()).finance;
    assert.equal(fin.availableBalance, PRICE - fees);
    assert.equal(fin.clearingBalance, 0);

    await call(mod.user, "/api/company/practice-finance/payout-account", "PUT", { bankName: "VCB", accountNumber: "0011223344", accountName: "Cong ty CP15" });
    const payout = await call(mod.user, "/api/company/practice-finance/payouts", "POST", { amount: 1_000_000 });
    assert.equal(payout.status, 201, JSON.stringify(payout.body));
    assert.equal((await call(admin, `/api/admin/payouts/${payout.body.payout.id}/approve`, "PATCH", {})).status, 200);
    assert.equal((await call(admin, `/api/admin/payouts/${payout.body.payout.id}/mark-paid`, "PATCH", { transferRef: "FT-CP15" })).status, 200);
    fin = (await M.Company.findById(mod.company._id).lean()).finance;
    assert.equal(fin.availableBalance, PRICE - fees - 1_000_000);
    assert.equal(fin.pendingBalance, 0);

    // Gói luyện: nền tảng không giữ phí, toàn bộ là phần công ty; không tính vào tiền trả mentor.
    const rev = await call(admin, "/api/admin/analytics/revenue?days=7");
    const src = rev.body.revenue.sources.find((s) => s.key === "company_practice");
    assert.ok(src.grossCollected >= PRICE);
    assert.equal(src.platformRevenue, 0);
    assert.equal(src.mentorNet, 0);
    assert.equal(src.companyNet, src.grossCollected);
    assert.equal(rev.body.revenue.totals.companyNet, src.companyNet);

    // Trang tài chính admin: phần công ty tách riêng, không cộng vào "Chia mentor".
    const fin2 = (await call(admin, "/api/admin/finance/platform-summary")).body.platformFinance;
    assert.equal(fin2.companyPractice.mentorNet, 0);
    assert.equal(fin2.companyPractice.companyNet, fin2.companyPractice.grossCollected);
    assert.equal(fin2.totals.companyNet, fin2.companyPractice.companyNet);
    const others = ["booking", "course", "subscription", "learningPath"].reduce((s, k) => s + fin2[k].mentorNet, 0);
    assert.equal(fin2.totals.mentorNet, others);
  });
});

describe("CP-15 truy cập chéo công ty", () => {
  it("Company Mod công ty khác: không đọc / sửa quy trình, gói, vòng, phòng, link khách (404); ứng viên khác không xem gói (404); role khác 403", async () => {
    const a = await newCompanyMod();
    const b = await newCompanyMod();
    const job = await declareProgram(a);
    const { user, practice } = await buyAndPay(job);
    const r1 = practice.rounds[0];
    const other = await newCandidate();
    const checks = [
      [b.user, `/api/company/jobs/${job._id}/practice-program`, "GET"],
      [b.user, `/api/company/jobs/${job._id}/practice-program`, "PUT", { enabled: false }],
      [b.user, `/api/company/practices/${practice.id}`, "GET"],
      [b.user, `/api/company/practices/${practice.id}/rounds/${r1.id}/outcome`, "PATCH", { outcome: "passed" }],
      [b.user, `/api/company/practices/${practice.id}/rounds/${r1.id}/no-show`, "POST", { party: "company" }],
      [b.user, `/api/company/practices/${practice.id}/rounds/${r1.id}/meeting`, "GET"],
      [b.user, `/api/company/practices/${practice.id}/rounds/${r1.id}/guest-link`, "POST"],
      [other.user, `/api/company-practices/${practice.id}`, "GET"],
      [b.user, `/api/company/practices/${practice.id}/rounds/${r1.id}/schedule`, "POST", { date: DAYS[0], timeSlot: "09:00" }],
      [other.user, `/api/company-practices/${practice.id}/rounds/${r1.id}/respond`, "POST", { accept: true }],
    ];
    for (const [who, path, method, body] of checks) {
      assert.equal((await call(who, path, method, body)).status, 404, `${method} ${path}`);
    }
    assert.equal((await call(user, `/api/company/practices/${practice.id}`)).status, 403);
    assert.equal((await call(a.user, "/api/company-practices/me")).status, 403);
    assert.equal((await call(user, "/api/admin/company-practices")).status, 403);
    const list = await call(b.user, "/api/company/practices");
    assert.equal(list.body.practices.length, 0);
  });
});

describe("CP-15 Q17 và Q20", () => {
  it("Q17: vòng quá 48 giờ bị gắn cờ; Admin huỷ vòng, hoàn share, HR xếp vòng sau", async () => {
    const mod = await newCompanyMod();
    const job = await declareProgram(mod);
    const { user, practice } = await buyAndPay(job);
    const r1 = practice.rounds[0];
    await propose(mod.user, practice.id, r1.id, { date: DAYS[0], timeSlot: "09:00" });
    await call(user, `/api/company-practices/${practice.id}/rounds/${r1.id}/respond`, "POST", { accept: true });
    await M.CompanyPracticeRound.updateOne({ _id: r1.id }, { $set: localTime(-(50 * 60)) });
    await outcomeSvc.flagStalePracticeRounds();
    const flagged = await call(admin, "/api/admin/company-practices?flagged=1");
    assert.ok(flagged.body.practices.some((p) => p.id === practice.id));
    const res = await call(admin, `/api/admin/company-practices/${practice.id}/rounds/${r1.id}/resolve`, "POST", { action: "cancel_round", reason: "Công ty không ghi kết quả" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.refundAmount, 500_000);
    const r2 = (await call(user, `/api/company-practices/${practice.id}`)).body.practice.rounds[1];
    assert.equal(r2.status, "open");
    assert.equal((await propose(mod.user, practice.id, r2.id, { date: DAYS[1], timeSlot: "14:00" })).status, 200);
    assert.equal((await M.Company.findById(mod.company._id).lean()).finance.clearingBalance, 0);
  });

  it("Q20: khoá công ty → gói đang chạy bị huỷ, job không mua được; Company Mod bị chặn 403", async () => {
    const mod = await newCompanyMod();
    const job = await declareProgram(mod);
    const { practice } = await buyAndPay(job);
    assert.equal((await call(admin, `/api/admin/companies/${mod.company._id}/status`, "PATCH", { status: "suspended", reason: "Vi phạm điều khoản đối tác" })).status, 200);
    assert.equal((await M.CompanyPractice.findById(practice.id).lean()).status, "cancelled");
    const { user, cv } = await newCandidate();
    assert.equal((await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true })).status, 404);
    assert.equal((await call(mod.user, "/api/company/practices")).status, 403);
  });
});
