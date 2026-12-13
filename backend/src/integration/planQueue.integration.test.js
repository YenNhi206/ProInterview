/**
 * A-04: mua gói khác gói đang dùng (còn hạn) thì xếp hàng, chỉ bắt đầu khi gói hiện tại hết hạn.
 * Trước đây Pro năm + Elite 1 tháng (199.000đ) = Elite 13 tháng (Elite năm giá 2.388.000đ); Elite đang chạy mà
 * mua Pro thì được cộng thời gian Elite với giá Pro.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, User, Payment, guard, plans, payments;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Payment } = await import("../models/Payment.js"));
  guard = await import("../utils/planGuard.js");
  plans = await import("../services/plansService.js");
  payments = await import("../services/paymentsService.js");
});
after(async () => {
  if (harness) await stopMongoHarness(harness);
});

const DAY = 86_400_000;
let seq = 0;
const addMonths = (d, m) => {
  const x = new Date(d);
  x.setMonth(x.getMonth() + m);
  return x;
};
async function userWith(plan, expiresInDays, extra = {}) {
  return User.create({
    name: "Plan user",
    email: `pq-${Date.now()}-${++seq}@test.local`,
    role: "customer",
    isEmailVerified: true,
    plan,
    planExpiresAt: plan === "free" ? null : new Date(Date.now() + expiresInDays * DAY),
    ...extra,
  });
}

describe("A-04 hàng chờ gói", () => {
  it("Pro năm còn hạn + mua Elite 1 tháng → vẫn Pro tới hết hạn, Elite xếp hàng 1 tháng sau đó", async () => {
    const u = await userWith("starter_pro", 365);
    const before = (await User.findById(u._id).lean()).planExpiresAt;
    const res = await guard.applyPurchasedPlan(u._id, "elite_pro", 1);
    assert.equal(res.queued, true);
    const saved = await User.findById(u._id).lean();
    assert.equal(saved.plan, "starter_pro");
    assert.equal(saved.planExpiresAt.getTime(), before.getTime(), "hạn gói Pro không đổi");
    assert.deepEqual(saved.planQueue.map((q) => [q.plan, q.months]), [["elite_pro", 1]]);

    const current = await plans.getCurrentPlan(String(u._id));
    assert.equal(current.planQueue[0].startsAt.getTime(), before.getTime());
    assert.equal(current.planQueue[0].endsAt.getTime(), addMonths(before, 1).getTime());
  });

  it("Elite còn hạn + mua Pro → không cộng thời gian Elite; Pro xếp hàng. Mua Pro lần nữa thì gộp vào cùng mục chờ", async () => {
    const u = await userWith("elite_pro", 20);
    const before = (await User.findById(u._id).lean()).planExpiresAt;
    await guard.applyPurchasedPlan(u._id, "starter_pro", 1);
    await guard.applyPurchasedPlan(u._id, "starter_pro", 12);
    const saved = await User.findById(u._id).lean();
    assert.equal(saved.plan, "elite_pro");
    assert.equal(saved.planExpiresAt.getTime(), before.getTime());
    assert.deepEqual(saved.planQueue.map((q) => [q.plan, q.months]), [["starter_pro", 13]]);
  });

  it("cùng gói đang dùng và không có gói chờ → gia hạn nối tiếp như cũ", async () => {
    const u = await userWith("starter_pro", 10);
    const before = (await User.findById(u._id).lean()).planExpiresAt;
    const res = await guard.applyPurchasedPlan(u._id, "starter_pro", 1);
    assert.equal(res.queued, false);
    const saved = await User.findById(u._id).lean();
    assert.equal(saved.planExpiresAt.getTime(), addMonths(before, 1).getTime());
    assert.equal(saved.planQueue.length, 0);
  });

  it("chưa có gói / gói đã hết hạn → bắt đầu ngay", async () => {
    const u = await userWith("free", 0);
    const res = await guard.applyPurchasedPlan(u._id, "elite_pro", 1);
    assert.equal(res.queued, false);
    const saved = await User.findById(u._id).lean();
    assert.equal(saved.plan, "elite_pro");
    assert.equal(saved.quota.interviewLimit, 8);
  });

  it("gói hiện tại hết hạn → gói chờ bắt đầu đúng lúc gói trước hết hạn, quota theo gói mới", async () => {
    const expiredAt = new Date(Date.now() - 2 * DAY);
    const u = await User.create({
      name: "Plan user", email: `pq-exp-${++seq}@test.local`, role: "customer", plan: "starter_pro",
      planExpiresAt: expiredAt, planQueue: [{ plan: "elite_pro", months: 1 }, { plan: "starter_pro", months: 2 }],
      quota: { cvAnalysisUsed: 9, cvAnalysisLimit: 10, interviewUsed: 3, interviewLimit: 3, interviewQuestionsAllowed: 5 },
    });
    const effective = await guard.enforceExpiry(await User.findById(u._id).select("plan planExpiresAt quota").lean());
    assert.equal(effective.plan, "elite_pro");
    assert.equal(new Date(effective.planExpiresAt).getTime(), addMonths(expiredAt, 1).getTime());
    assert.equal(effective.quota.interviewLimit, 8);
    assert.equal(effective.quota.interviewUsed, 0);
    assert.deepEqual(effective.planQueue.map((q) => [q.plan, q.months]), [["starter_pro", 2]]);
  });

  it("lâu không đăng nhập: bỏ qua các kỳ chờ đã trôi qua; hết sạch thì về free và xoá hàng chờ", async () => {
    const expiredAt = addMonths(new Date(), -2);
    const u = await User.create({
      name: "Plan user", email: `pq-old-${++seq}@test.local`, role: "customer", plan: "elite_pro",
      planExpiresAt: expiredAt, planQueue: [{ plan: "starter_pro", months: 1 }, { plan: "elite_pro", months: 3 }],
    });
    const effective = await guard.enforceExpiry(await User.findById(u._id).lean());
    assert.equal(effective.plan, "elite_pro");
    assert.equal(new Date(effective.planExpiresAt).getTime(), addMonths(addMonths(expiredAt, 1), 3).getTime());
    assert.equal(effective.planQueue.length, 0);

    const gone = await User.create({
      name: "Plan user", email: `pq-gone-${++seq}@test.local`, role: "customer", plan: "elite_pro",
      planExpiresAt: addMonths(new Date(), -5), planQueue: [{ plan: "starter_pro", months: 1 }],
    });
    const free = await guard.enforceExpiry(await User.findById(gone._id).lean());
    assert.equal(free.plan, "free");
    assert.equal(free.planQueue.length, 0);
  });

  it("thanh toán gói qua CK: xác nhận lặp lại không áp gói hai lần", async () => {
    const u = await userWith("starter_pro", 365);
    const pending = await payments.createSubscriptionTransferPending(String(u._id), {
      planKey: "elite_pro", billing: "monthly", orderNum: `PI9${Date.now() % 100000}`,
    });
    assert.equal(pending.ok, true, pending.error);
    const first = await payments.confirmSubscriptionTransferByAdmin(pending.paymentId, { force: true, forceNote: "test A-04" });
    assert.equal(first.ok, true, first.error);
    const pay = await Payment.findById(pending.paymentId).lean();
    assert.ok(pay.providerResponse?.planAppliedAt);
    await Payment.updateOne({ _id: pay._id }, { $set: { status: "pending" } });
    await payments.confirmSubscriptionTransferByAdmin(pending.paymentId, { force: true, forceNote: "test A-04 lần 2" });
    const saved = await User.findById(u._id).lean();
    assert.equal(saved.plan, "starter_pro");
    assert.deepEqual(saved.planQueue.map((q) => [q.plan, q.months]), [["elite_pro", 1]], "chỉ xếp hàng 1 lần");
  });
});
