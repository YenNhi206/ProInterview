/**
 * CP-09a (CM-06, A-06): payout công ty.
 * Xong khi: clearing → available sau 3 ngày; payout `pending → approved → paid`; từ chối thì trả lại số dư;
 * payout mentor giữ nguyên.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newAdmin, newCompany, newCompanyModerator,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, admin, earn, payoutSvc;
const ACCOUNT = { bankName: "Vietcombank", accountNumber: "0123 456 789", accountName: "Cong ty A" };
const oid = () => new mongoose.Types.ObjectId();

/** Vòng `done` đã ghi có cho công ty, net 350.000đ, hạn clearing `clearAt`. */
async function creditedRound(company, clearAt) {
  const round = await M.CompanyPracticeRound.create({
    practiceId: oid(), candidateId: oid(), companyId: company._id, jobPostId: oid(), order: 1, name: "HR",
    durationMinutes: 60, status: "done", outcome: "passed", doneAt: new Date(), shareAmount: 500_000, platformFee: 150_000,
  });
  const res = await earn.tryCreditCompanyForRound(round._id);
  assert.equal(res.credited, 350_000);
  await M.CompanyPracticeRound.updateOne({ _id: round._id }, { $set: { earningsClearAt: clearAt } });
  return round;
}
const fin = async (company) => (await M.Company.findById(company._id).lean()).finance;

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  await M.PayoutRequest.init();
  earn = await import("../services/companyPracticeEarningsService.js");
  payoutSvc = await import("../services/payoutService.js");
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("CP-09a clearing → available", () => {
  it("vòng quá 3 ngày chuyển sang khả dụng đúng một lần; chưa tới hạn thì giữ", async () => {
    const company = await newCompany();
    await creditedRound(company, new Date(Date.now() - 1000));
    await creditedRound(company, new Date(Date.now() + 86_400_000));
    assert.equal((await fin(company)).clearingBalance, 700_000);
    await earn.releaseEligibleCompanyEarnings();
    await earn.releaseEligibleCompanyEarnings();
    const f = await fin(company);
    assert.equal(f.availableBalance, 350_000);
    assert.equal(f.clearingBalance, 350_000);
    assert.equal(f.totalEarned, 700_000);
  });

  it("hạn clearing mặc định là 3 ngày sau khi vòng xong", () => {
    const at = new Date("2026-12-01T10:00:00Z");
    assert.equal(earn.practiceClearAt(at).toISOString(), "2026-12-04T10:00:00.000Z");
  });
});

describe("CP-09a yêu cầu rút và Admin xử lý", () => {
  async function ready() {
    const company = await newCompany();
    const mod = await newCompanyModerator(company);
    await creditedRound(company, new Date(Date.now() - 1000));
    await earn.releaseEligibleCompanyEarnings();
    return { company, mod };
  }

  it("chưa khai báo tài khoản → 400; vượt số dư → 409; dưới tối thiểu → 400", async () => {
    const { company, mod } = await ready();
    assert.equal((await call(mod, "/api/company/practice-finance/payouts", "POST", { amount: 200_000 })).status, 400);
    const acc = await call(mod, "/api/company/practice-finance/payout-account", "PUT", ACCOUNT);
    assert.equal(acc.status, 200, JSON.stringify(acc.body));
    assert.equal(acc.body.finance.payoutAccount.accountNumber, "0123456789");
    assert.equal((await call(mod, "/api/company/practice-finance/payouts", "POST", { amount: 400_000 })).status, 409);
    assert.equal((await call(mod, "/api/company/practice-finance/payouts", "POST", { amount: 50_000 })).status, 400);
    assert.equal((await fin(company)).availableBalance, 350_000);
  });

  it("pending → approved → paid: số dư chờ rút về 0, công ty được báo; Admin thấy recipientType company", async () => {
    const { company, mod } = await ready();
    await call(mod, "/api/company/practice-finance/payout-account", "PUT", ACCOUNT);
    const req = await call(mod, "/api/company/practice-finance/payouts", "POST", { amount: 300_000 });
    assert.equal(req.status, 201, JSON.stringify(req.body));
    let f = await fin(company);
    assert.equal(f.availableBalance, 50_000);
    assert.equal(f.pendingBalance, 300_000);
    assert.ok(await M.Notification.exists({ userId: admin._id, type: "company_practice_payout" }));

    const list = await call(admin, "/api/admin/payouts");
    const row = list.body.payouts.find((p) => String(p._id) === req.body.payout.id);
    assert.equal(row.recipientType, "company");
    assert.equal(row.companyId.name, company.name);

    assert.equal((await call(admin, `/api/admin/payouts/${req.body.payout.id}/approve`, "PATCH", {})).status, 200);
    const paid = await call(admin, `/api/admin/payouts/${req.body.payout.id}/mark-paid`, "PATCH", { transferRef: "FT123456" });
    assert.equal(paid.status, 200, JSON.stringify(paid.body));
    f = await fin(company);
    assert.equal(f.pendingBalance, 0);
    assert.equal(f.availableBalance, 50_000);
    assert.ok(await M.Notification.exists({ userId: mod._id, type: "company_practice_payout" }));
    const view = await call(mod, "/api/company/practice-finance");
    assert.equal(view.body.finance.payouts[0].status, "paid");
    assert.equal(view.body.finance.earnings.length, 1);
  });

  it("từ chối: trả lại số dư khả dụng", async () => {
    const { company, mod } = await ready();
    await call(mod, "/api/company/practice-finance/payout-account", "PUT", ACCOUNT);
    const req = await call(mod, "/api/company/practice-finance/payouts", "POST", { amount: 350_000 });
    const rej = await call(admin, `/api/admin/payouts/${req.body.payout.id}/reject`, "PATCH", { reason: "Sai tên chủ tài khoản" });
    assert.equal(rej.status, 200, JSON.stringify(rej.body));
    const f = await fin(company);
    assert.equal(f.availableBalance, 350_000);
    assert.equal(f.pendingBalance, 0);
  });
});

describe("CP-09a payout mentor giữ nguyên", () => {
  it("mentor rút tiền vẫn chạy; PayoutRequest phải có đúng một người nhận", async () => {
    const user = await M.User.create({ name: "Mentor P", email: `cp09a-mentor-${Date.now()}@test.local`, role: "mentor" });
    const mentor = await M.Mentor.findOneAndUpdate(
      { userId: user._id },
      { $set: { userId: user._id, name: "Mentor P", publicId: `cp09a-${Date.now()}`, "finance.availableBalance": 500_000, "finance.bankAccount": { bankName: "ACB", accountNumber: "111222333", accountName: "MENTOR P" } } },
      { upsert: true, returnDocument: "after" },
    );
    const payout = await payoutSvc.createMentorPayout(mentor._id, 200_000);
    assert.equal(String(payout.mentorId), String(mentor._id));
    await payoutSvc.transitionPayout(payout._id, "approve", admin._id);
    await payoutSvc.transitionPayout(payout._id, "paid", admin._id, { transferRef: "FT999" });
    const m = await M.Mentor.findById(mentor._id).lean();
    assert.equal(m.finance.availableBalance, 300_000);
    assert.equal(m.finance.pendingBalance, 0);

    const base = { amount: 1000, payoutAccount: { bankName: "A", accountNumber: "1", accountName: "B" } };
    await assert.rejects(M.PayoutRequest.create(base), /đúng một người nhận/);
    await assert.rejects(M.PayoutRequest.create({ ...base, mentorId: oid(), companyId: oid() }), /đúng một người nhận/);
  });
});
