/**
 * Rà soát phía ứng viên (17/12/2026):
 * 1. Học viên chỉ báo mentor vắng cho buổi đã thanh toán và đã xác nhận (trước đây buổi chưa trả tiền vẫn thành
 *    `no_show`, mentor bị ghi vi phạm).
 * 2. Hủy booking chờ chuyển khoản: chặn khi đã báo chuyển hoặc mã CK còn hạn (đề xuất ar/as áp cho booking);
 *    trang đặt nhiều buổi vẫn rollback được buổi vừa tạo.
 * 3. Hủy đơn giỏ hàng: cùng lớp chặn; ghi có điều kiện.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, models, bookings, cart, generatePiOrderRef;
let seq = 0;

const pad = (n) => String(n).padStart(2, "0");
const MIN = 60_000;
const DAY = 86_400_000;
function slotAt(offsetMs) {
  const d = new Date(Date.now() + offsetMs);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
let dayOffset = 3;
const futureSlot = () => slotAt((++dayOffset) * DAY);

const makeUser = (role = "customer") => {
  seq += 1;
  return models.User.create({ name: `Cand ${seq}`, email: `cand-guard-${seq}@test.local`, role, isEmailVerified: true });
};

async function makeMentor() {
  seq += 1;
  const user = await models.User.create({ name: `Mentor ${seq}`, email: `cand-guard-m${seq}@test.local`, role: "mentor" });
  const doc = await models.Mentor.findOneAndUpdate(
    { userId: user._id },
    { $set: { userId: user._id, name: `Mentor ${seq}`, publicId: `cand-guard-${seq}`, isActive: true, isVerified: true, available: true, pricePerHour: 200000, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price: 200000 }] } },
    { upsert: true, returnDocument: "after" },
  );
  return { user, doc };
}

const book = (user, mentor, slot) =>
  bookings.createBooking(String(user._id), {
    mentorId: mentor.doc.publicId, ...slot, sessionType: "mock_interview", paymentMethod: "transfer", orderNum: generatePiOrderRef(),
  });

before(async () => {
  harness = await startMongoHarness();
  models = await import("../models/index.js");
  bookings = await import("../services/bookingsService.js");
  cart = await import("../services/cartService.js");
  ({ generatePiOrderRef } = await import("../utils/orderRef.js"));
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
});

after(async () => {
  if (harness) await stopMongoHarness(harness);
});

describe("1. Học viên báo mentor vắng", () => {
  it("buổi chưa thanh toán: 409, booking giữ nguyên, mentor không bị ghi vi phạm", async () => {
    const user = await makeUser();
    const mentor = await makeMentor();
    const b = await models.Booking.create({
      userId: user._id, mentorId: mentor.doc._id, sessionType: "mock_interview", status: "pending", ...slotAt(-30 * MIN),
      durationMinutes: 60, price: 200000, platformFee: 40000, vat: 0, totalAmount: 200000, paymentStatus: "pending", paymentMethod: "transfer",
    });
    const res = await bookings.processBookingNoShow(String(b._id), {}, { markedBy: "user", actorUserId: String(user._id) });
    assert.equal(res.ok, false);
    assert.equal(res.status, 409);
    const fresh = await models.Booking.findById(b._id).lean();
    assert.equal(fresh.status, "pending");
    const m = await models.Mentor.findById(mentor.doc._id).lean();
    assert.ok(!m.stats?.noShowCount, "mentor không bị ghi vi phạm");
  });

  it("buổi đã thanh toán và đã xác nhận: vẫn báo được như cũ", async () => {
    const user = await makeUser();
    const mentor = await makeMentor();
    const b = await models.Booking.create({
      userId: user._id, mentorId: mentor.doc._id, sessionType: "mock_interview", status: "confirmed", ...slotAt(-30 * MIN),
      durationMinutes: 60, price: 200000, platformFee: 40000, vat: 0, totalAmount: 200000, paymentStatus: "paid", paymentMethod: "transfer", paidAt: new Date(),
    });
    const res = await bookings.processBookingNoShow(String(b._id), {}, { markedBy: "user", actorUserId: String(user._id) });
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal((await models.Booking.findById(b._id).lean()).status, "no_show");
  });
});

describe("2. Hủy booking chờ chuyển khoản", () => {
  it("mã CK còn hạn: 409; hết hạn thì hủy được", async () => {
    const user = await makeUser();
    const created = await book(user, await makeMentor(), futureSlot());
    assert.equal(created.ok, true, JSON.stringify(created));
    const id = String(created.booking.id || created.booking._id);

    const blocked = await bookings.cancelMyBooking(String(user._id), id, {});
    assert.equal(blocked.ok, false);
    assert.equal(blocked.status, 409);
    assert.match(blocked.error, /còn hạn/);
    assert.equal((await models.Booking.findById(id).lean()).status, "pending");

    await models.Booking.updateOne({ _id: id }, { $set: { paymentExpiresAt: new Date(Date.now() - 1000) } });
    const ok = await bookings.cancelMyBooking(String(user._id), id, {});
    assert.equal(ok.ok, true, JSON.stringify(ok));
  });

  it("đã báo chuyển khoản: 409 kể cả khi mã đã hết hạn", async () => {
    const user = await makeUser();
    const created = await book(user, await makeMentor(), futureSlot());
    const id = String(created.booking.id || created.booking._id);
    await models.Booking.updateOne({ _id: id }, { $set: { transferSubmittedAt: new Date(), paymentExpiresAt: new Date(Date.now() - 1000) } });
    const res = await bookings.cancelMyBooking(String(user._id), id, {});
    assert.equal(res.status, 409);
    assert.match(res.error, /đã báo chuyển khoản/);
  });

  it("rollback của trang đặt nhiều buổi: buổi vừa tạo hủy được; buổi tạo lâu hơn 2 phút thì không", async () => {
    const user = await makeUser();
    const mentor = await makeMentor();
    const fresh = await book(user, mentor, futureSlot());
    const freshId = String(fresh.booking.id || fresh.booking._id);
    const rolled = await bookings.cancelMyBooking(String(user._id), freshId, { rollback: true });
    assert.equal(rolled.ok, true, JSON.stringify(rolled));

    const old = await book(user, mentor, futureSlot());
    const oldId = String(old.booking.id || old.booking._id);
    await models.Booking.collection.updateOne({ _id: new models.Booking.base.Types.ObjectId(oldId) }, { $set: { createdAt: new Date(Date.now() - 5 * MIN) } });
    const late = await bookings.cancelMyBooking(String(user._id), oldId, { rollback: true });
    assert.equal(late.status, 409);
  });
});

describe("3. Hủy đơn giỏ hàng", () => {
  async function pendingOrder(user, { expiresAt, submitted = false } = {}) {
    const enrollmentId = new models.Booking.base.Types.ObjectId();
    const courseId = new models.Booking.base.Types.ObjectId();
    const order = await models.CartOrder.create({
      userId: user._id, orderRef: generatePiOrderRef(), totalAmount: 100000, status: "pending", paymentExpiresAt: expiresAt,
      items: [{ courseId, enrollmentId, title: "Khóa A", originalPrice: 100000, price: 100000, platformFeeRate: 0.2, platformFee: 20000 }],
    });
    await models.Payment.create({
      userId: user._id, type: "course", referenceId: enrollmentId, amount: 100000, provider: "transfer", status: "pending",
      providerRef: order.orderRef, ...(submitted ? { providerResponse: { submittedAt: new Date() } } : {}),
    });
    return order;
  }

  it("mã CK còn hạn: 409, đơn và giao dịch giữ nguyên", async () => {
    const user = await makeUser();
    const order = await pendingOrder(user, { expiresAt: new Date(Date.now() + 10 * MIN) });
    await assert.rejects(cart.cancelCartOrder(user._id, String(order._id)), (e) => e.statusCode === 409 && /còn hạn/.test(e.message));
    const fresh = await models.CartOrder.findById(order._id).lean();
    assert.equal(fresh.status, "pending");
    assert.equal(fresh.active, true);
    assert.equal(await models.Payment.countDocuments({ referenceId: order.items[0].enrollmentId, status: "pending" }), 1);
  });

  it("đã báo chuyển khoản: 409 kể cả khi mã đã hết hạn", async () => {
    const user = await makeUser();
    const order = await pendingOrder(user, { expiresAt: new Date(Date.now() - 1000), submitted: true });
    await assert.rejects(cart.cancelCartOrder(user._id, String(order._id)), (e) => e.statusCode === 409 && /đã báo chuyển khoản/.test(e.message));
  });

  it("mã hết hạn, chưa báo chuyển: hủy được, giao dịch bị hủy", async () => {
    const user = await makeUser();
    const order = await pendingOrder(user, { expiresAt: new Date(Date.now() - 1000) });
    assert.equal(await cart.cancelCartOrder(user._id, String(order._id)), true);
    const fresh = await models.CartOrder.findById(order._id).lean();
    assert.equal(fresh.status, "expired");
    assert.equal(fresh.active, false);
    assert.equal(await models.Payment.countDocuments({ referenceId: order.items[0].enrollmentId, status: "cancelled" }), 1);
  });
});
