/**
 * A-04: mã giảm giá "1 lần/người" giữ chỗ khi tạo đơn ở mọi luồng thu tiền có mã (giỏ hàng, mua lẻ khóa học,
 * gói Pro), không chỉ booking. Trước đây chỉ kiểm lúc tạo đơn và chỉ ghi lượt dùng khi thanh toán, nên nhiều đơn
 * chờ CK cùng mã đều được giảm rồi cùng được thanh toán.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer, mintAccessToken,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, http, M, Coupon, payments;

before(async () => {
  harness = await startMongoHarness();
  M = await import("../models/index.js");
  ({ Coupon } = await import("../models/Coupon.js"));
  payments = await import("../services/paymentsService.js");
  await Promise.all([M.Cart.init(), M.CartOrder.init(), M.Enrollment.init(), M.Payment.init(), Coupon.init()]);
  http = await startHttpServer((await import("../app.js")).createApp());
});
after(async () => {
  if (http) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function request(user, path, method = "GET", body) {
  const res = await fetch(http.baseUrl + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}

let seq = 0;
async function fixture(prices = [100000, 200000]) {
  const k = `${Date.now()}-${++seq}`;
  const customer = await M.User.create({ name: "Coupon customer", email: `cr-${k}@test.local`, role: "customer", isEmailVerified: true });
  const mentorUser = await M.User.create({ name: "Coupon mentor", email: `crm-${k}@test.local`, role: "mentor" });
  const mentor = await M.Mentor.findOneAndUpdate(
    { userId: mentorUser._id },
    { $set: { name: "Coupon mentor", isActive: true, isVerified: true }, $setOnInsert: { publicId: `cr-${k}` } },
    { upsert: true, new: true },
  );
  const courses = [];
  for (const [i, price] of prices.entries()) {
    courses.push(await M.Course.create({ mentorId: mentor._id, title: `Coupon course ${k}-${i}`, price, level: "basic", status: "published" }));
  }
  return { customer, courses };
}
const newCoupon = (applicableTo = ["all"]) =>
  Coupon.create({ code: `CR${Date.now()}${++seq}`, discountType: "fixed", discountValue: 10000, applicableTo });
const entriesOf = async (coupon) => (await Coupon.findById(coupon._id).lean()).usedBy;

async function cartCheckout(f, courses, couponCode) {
  for (const c of courses) {
    const r = await request(f.customer, "/api/cart/items", "POST", { courseId: String(c._id) });
    assert.equal(r.status, 200, JSON.stringify(r));
  }
  return request(f.customer, "/api/cart/checkout", "POST", couponCode ? { couponCode } : {});
}
const enroll = (f, course, couponCode) =>
  request(f.customer, `/api/courses/${course._id}/enroll`, "POST", { paymentMethod: "transfer", ...(couponCode ? { couponCode } : {}) });

describe("A-04 giữ chỗ mã giảm giá ngoài booking", () => {
  it("giỏ hàng đang chờ CK giữ mã: mua lẻ khóa khác cùng mã bị chặn; hủy đơn giỏ thì dùng lại được", async () => {
    const f = await fixture([100000, 200000, 150000]);
    const coupon = await newCoupon(["enrollment"]);
    const cart = await cartCheckout(f, f.courses.slice(0, 2), coupon.code);
    assert.equal(cart.status, 200, JSON.stringify(cart));
    const held = await entriesOf(coupon);
    assert.equal(held.length, 1);
    assert.equal(held[0].status, "reserved");
    assert.equal(held[0].referenceModel, "CartOrder");
    assert.equal(String(held[0].referenceId), cart.order.id);

    const blocked = await enroll(f, f.courses[2], coupon.code);
    assert.equal(blocked.status, 400, JSON.stringify(blocked));
    assert.match(blocked.error, /đang được giữ/);

    // Mã CK còn hạn thì không hủy được (tiền về sau khi hủy không khớp được đơn); hết hạn mới hủy.
    const live = await request(f.customer, `/api/cart/orders/${cart.order.id}`, "DELETE");
    assert.equal(live.status, 409, JSON.stringify(live));
    await M.CartOrder.updateOne({ _id: cart.order.id }, { $set: { paymentExpiresAt: new Date(Date.now() - 1000) } });
    const cancelled = await request(f.customer, `/api/cart/orders/${cart.order.id}`, "DELETE");
    assert.ok([200, 204].includes(cancelled.status), JSON.stringify(cancelled));
    assert.equal((await entriesOf(coupon)).length, 0, "hủy đơn giỏ thì nhả mã");
    const ok = await enroll(f, f.courses[2], coupon.code);
    assert.equal(ok.status, 201, JSON.stringify(ok));
    const after = await entriesOf(coupon);
    assert.equal(after.length, 1);
    assert.equal(after[0].referenceModel, "Enrollment");
  });

  it("mua lẻ hai khóa cùng mã: đơn thứ hai bị chặn; gọi lại đơn đầu (tải lại checkout) vẫn giữ được mã", async () => {
    const f = await fixture([100000, 200000]);
    const coupon = await newCoupon(["enrollment"]);
    const first = await enroll(f, f.courses[0], coupon.code);
    assert.equal(first.status, 201, JSON.stringify(first));
    const again = await enroll(f, f.courses[0], coupon.code);
    assert.equal(again.status, 200, JSON.stringify(again));
    const second = await enroll(f, f.courses[1], coupon.code);
    assert.equal(second.status, 400, JSON.stringify(second));
    const rows = await entriesOf(coupon);
    assert.equal(rows.length, 1);
    assert.equal(String(rows[0].referenceId), String(first.enrollment._id));
    // Đơn đầu hết hạn CK thì chỗ giữ hết hiệu lực, đơn mới giữ được.
    await Coupon.updateOne({ _id: coupon._id }, { $set: { "usedBy.0.expiresAt": new Date(Date.now() - 1000) } });
    const third = await enroll(f, f.courses[1], coupon.code);
    assert.equal(third.status, 201, JSON.stringify(third));
  });

  it("gói Pro: đơn chờ CK giữ mã; tạo lại (forceNew) giữ lại cho đơn mới; bỏ mã thì gỡ mã khỏi giao dịch và nhả chỗ", async () => {
    const f = await fixture([100000]);
    const coupon = await newCoupon(["all"]);
    const userId = String(f.customer._id);
    const sub = await payments.createSubscriptionTransferPending(userId, {
      planKey: "starter_pro", billing: "monthly", orderNum: "PI100001", couponCode: coupon.code,
    });
    assert.equal(sub.ok, true, sub.error);
    let rows = await entriesOf(coupon);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].referenceModel, "Subscription");

    const blocked = await enroll(f, f.courses[0], coupon.code);
    assert.equal(blocked.status, 400, "mã đang giữ cho gói Pro thì không dùng cho khóa học");

    const retry = await payments.createSubscriptionTransferPending(userId, {
      planKey: "starter_pro", billing: "monthly", orderNum: "PI100002", couponCode: coupon.code, forceNew: true,
    });
    assert.equal(retry.ok, true, retry.error);
    rows = await entriesOf(coupon);
    assert.equal(rows.length, 1, "forceNew nhả chỗ của đơn cũ rồi giữ cho đơn mới");
    const pay = await M.Payment.findById(retry.paymentId).lean();
    assert.equal(String(rows[0].referenceId), String(pay.referenceId));

    const noCoupon = await payments.createSubscriptionTransferPending(userId, {
      planKey: "starter_pro", billing: "monthly", orderNum: "PI100002",
    });
    assert.equal(noCoupon.ok, true, noCoupon.error);
    assert.equal(noCoupon.paymentId, retry.paymentId);
    assert.equal((await entriesOf(coupon)).length, 0, "bỏ mã thì nhả chỗ giữ");
    const payAfter = await M.Payment.findById(retry.paymentId).lean();
    assert.equal(payAfter.providerResponse?.couponCode, undefined, "giao dịch không còn mang mã cũ");
    assert.equal(payAfter.amount, 99000);

    const ok = await enroll(f, f.courses[0], coupon.code);
    assert.equal(ok.status, 201, JSON.stringify(ok));
  });
});
