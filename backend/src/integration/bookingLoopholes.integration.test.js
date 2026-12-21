/**
 * Lỗ hổng nghiệp vụ booking mentor và mã giảm giá (rà soát 09/12/2026, REQ A-04):
 * 1. Học viên báo mentor vắng khi mentor đã check-in → tranh chấp cho Admin, không tự hoàn 100%.
 * 2. Mã giảm giá "mỗi người 1 lần" được giữ chỗ khi tạo đơn: đơn thứ hai cùng mã bị chặn.
 * 5. Tự hoàn thành buổi (ghi tiền mentor) cần mentor đã check-in; check-in chỉ trong khung giờ buổi.
 * 6. Không hủy được buổi đã trả tiền khi đã tới giờ bắt đầu.
 * 7. Credit đổi mentor và phương án sau khi mentor hủy không dùng được hai lần khi gửi song song.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, models, bookings, coupons;
let mentorA, mentorB, mentorC;
let userSeq = 0;

const pad = (n) => String(n).padStart(2, "0");
/** { date, timeSlot } của mốc `Date.now() + offsetMs`, phút làm tròn xuống. */
function slotAt(offsetMs) {
  const d = new Date(Date.now() + offsetMs);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
const MIN = 60_000;
const DAY = 86_400_000;
/** Ngày tương lai riêng cho từng booking để không dính unique mentor+ngày+giờ hay trùng lịch học viên. */
let dayOffset = 3;
const futureSlot = (timeSlot = "09:00") => {
  dayOffset += 1;
  const d = new Date(Date.now() + dayOffset * DAY);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot };
};

async function makeUser(role = "customer") {
  userSeq += 1;
  return models.User.create({ name: `User ${userSeq}`, email: `loophole-${userSeq}@test.local`, role, isEmailVerified: true });
}

async function makeMentor(key, price = 200000) {
  const user = await models.User.create({ name: `Mentor ${key}`, email: `loophole-mentor-${key}@test.local`, role: "mentor" });
  const doc = await models.Mentor.findOneAndUpdate(
    { userId: user._id },
    { $set: { userId: user._id, name: `Mentor ${key}`, publicId: `loophole-${key}`, isActive: true, isVerified: true, available: true, pricePerHour: price, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price }] } },
    { upsert: true, returnDocument: "after" },
  );
  return { user, doc };
}

let mentorSeq = 0;
/** Mentor riêng cho mỗi booking quá khứ: nhiều test dùng cùng mốc "30 phút trước" không dính unique mentor+ngày+giờ. */
const freshMentor = () => makeMentor(`p${++mentorSeq}`);

function paidBooking(user, mentor, { date, timeSlot }, extra = {}) {
  return models.Booking.create({
    userId: user._id, mentorId: mentor.doc._id, sessionType: "mock_interview", status: "confirmed", date, timeSlot, durationMinutes: 60,
    price: 200000, platformFee: 40000, vat: 0, totalAmount: 200000, paymentStatus: "paid", paymentMethod: "transfer", paidAt: new Date(),
    ...extra,
  });
}

const book = (user, mentor, slot, extra = {}) =>
  bookings.createBooking(String(user._id), { mentorId: mentor.doc.publicId, ...slot, sessionType: "mock_interview", paymentMethod: "transfer", ...extra });

const DEST = { refundReceiveBankName: "VCB", refundReceiveAccountNumber: "0123456789", refundReceiveAccountHolder: "NGUYEN VAN A" };

before(async () => {
  harness = await startMongoHarness();
  models = { ...(await import("../models/index.js")), ...(await import("../models/Coupon.js")), ...(await import("../models/Report.js")) };
  bookings = await import("../services/bookingsService.js");
  coupons = await import("../services/couponService.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  mentorA = await makeMentor("a");
  mentorB = await makeMentor("b", 150000);
  mentorC = await makeMentor("c", 150000);
});

after(async () => {
  if (harness) await stopMongoHarness(harness);
});

describe("1. Học viên báo mentor vắng mặt", () => {
  it("mentor chưa check-in: ghi no-show và yêu cầu hoàn 100% như cũ", async () => {
    const user = await makeUser();
    const b = await paidBooking(user, await freshMentor(), slotAt(-30 * MIN));
    const res = await bookings.processBookingNoShow(String(b._id), {}, { markedBy: "user", actorUserId: String(user._id) });
    assert.equal(res.ok, true);
    assert.notEqual(res.disputed, true);
    const fresh = await models.Booking.findById(b._id).lean();
    assert.equal(fresh.status, "no_show");
    assert.equal(fresh.cancelRefundPercent, 100);
  });

  it("mentor đã check-in: không tự hoàn, mở tranh chấp cho Admin (bấm lại không tạo trùng)", async () => {
    const user = await makeUser();
    const b = await paidBooking(user, await freshMentor(), slotAt(-30 * MIN), { status: "in_progress", mentorCheckInAt: new Date(Date.now() - 35 * MIN), mentorCheckInImageUrl: "https://img/checkin.jpg" });
    const res = await bookings.processBookingNoShow(String(b._id), { note: "Mentor không vào" }, { markedBy: "user", actorUserId: String(user._id) });
    assert.equal(res.ok, true);
    assert.equal(res.disputed, true);
    assert.equal(res.refundAmountVnd, 0);
    const fresh = await models.Booking.findById(b._id).lean();
    assert.equal(fresh.status, "in_progress");
    assert.equal(fresh.paymentStatus, "paid");
    const again = await bookings.processBookingNoShow(String(b._id), {}, { markedBy: "user", actorUserId: String(user._id) });
    assert.equal(again.reportId, res.reportId);
    const reports = await models.Report.find({ targetType: "booking", targetId: b._id, reason: "no_show" }).lean();
    assert.equal(reports.length, 1);
    assert.deepEqual(reports[0].evidenceUrls, ["https://img/checkin.jpg"]);
    assert.equal(await bookings.hasOpenNoShowDispute(b._id), true);
  });

  it("Admin vẫn ghi no-show được cho buổi đang tranh chấp", async () => {
    const user = await makeUser();
    const b = await paidBooking(user, await freshMentor(), slotAt(-30 * MIN), { mentorCheckInAt: new Date(Date.now() - 35 * MIN) });
    await bookings.processBookingNoShow(String(b._id), {}, { markedBy: "user", actorUserId: String(user._id) });
    const res = await bookings.processBookingNoShow(String(b._id), { note: "Admin xác minh" }, { markedBy: "admin" });
    assert.equal(res.ok, true);
    assert.equal((await models.Booking.findById(b._id).lean()).status, "no_show");
  });

  it("đang tranh chấp thì mentor không chốt hoàn thành được, buổi cũng không tự hoàn thành", async () => {
    const user = await makeUser();
    const mentor = await freshMentor();
    const b = await paidBooking(user, mentor, slotAt(-26 * 60 * MIN), { mentorCheckInAt: new Date(Date.now() - 26 * 60 * MIN) });
    await bookings.processBookingNoShow(String(b._id), {}, { markedBy: "user", actorUserId: String(user._id) });
    const done = await bookings.completeMentorBooking(String(mentor.user._id), String(b._id));
    assert.equal(done.ok, false);
    assert.equal(done.status, 409);
    await bookings.getMyBooking(String(user._id), String(b._id));
    assert.equal((await models.Booking.findById(b._id).lean()).status, "confirmed");
  });
});

describe("5. Tự hoàn thành buổi và check-in", () => {
  it("quá giờ kết thúc mà mentor chưa check-in: không tự hoàn thành, không ghi tiền", async () => {
    const user = await makeUser();
    const mentor = await freshMentor();
    const b = await paidBooking(user, mentor, slotAt(-150 * MIN));
    await bookings.getMentorBooking(String(mentor.user._id), String(b._id));
    const fresh = await models.Booking.findById(b._id).lean();
    assert.equal(fresh.status, "confirmed");
    assert.equal(fresh.mentorEarningsCreditedAt ?? null, null);
  });

  it("quá giờ kết thúc dưới 24 giờ dù mentor đã check-in: chưa tự hoàn thành (học viên còn thời gian báo vắng)", async () => {
    const user = await makeUser();
    const b = await paidBooking(user, await freshMentor(), slotAt(-150 * MIN), { mentorCheckInAt: new Date(Date.now() - 150 * MIN) });
    await bookings.getMyBooking(String(user._id), String(b._id));
    assert.equal((await models.Booking.findById(b._id).lean()).status, "confirmed");
  });

  it("quá giờ kết thúc 24 giờ và mentor đã check-in: tự hoàn thành, ghi tiền như cũ", async () => {
    const user = await makeUser();
    const b = await paidBooking(user, await freshMentor(), slotAt(-26 * 60 * MIN), { mentorCheckInAt: new Date(Date.now() - 26 * 60 * MIN) });
    await bookings.getMyBooking(String(user._id), String(b._id));
    const fresh = await models.Booking.findById(b._id).lean();
    assert.equal(fresh.status, "completed");
    assert.ok(fresh.mentorEarningsCreditedAt);
  });

  it("check-in chỉ trong khung giờ buổi: sớm hơn 15 phút bị từ chối", async () => {
    const user = await makeUser();
    const mentor = await freshMentor();
    const early = await paidBooking(user, mentor, slotAt(2 * DAY));
    const res = await bookings.recordMentorMeetingCheckIn(String(mentor.user._id), String(early._id), { imageUrl: "/uploads/file-1-early.jpg" });
    assert.equal(res.ok, false);
    assert.equal((await models.Booking.findById(early._id).lean()).mentorCheckInAt ?? null, null);

    const live = await paidBooking(user, mentor, slotAt(5 * MIN));
    const ok = await bookings.recordMentorMeetingCheckIn(String(mentor.user._id), String(live._id), { imageUrl: "/uploads/file-2-live.jpg" });
    assert.equal(ok.ok, true);
  });

  it("check-in chỉ nhận ảnh tải qua hệ thống: link ngoài hoặc chuỗi bất kỳ bị từ chối, buổi chưa tính là check-in", async () => {
    const user = await makeUser();
    const mentor = await freshMentor();
    const live = await paidBooking(user, mentor, slotAt(5 * MIN));
    for (const imageUrl of ["abc", "https://img/y.jpg", "https://evil.example/uploads/x.jpg", "/uploads/../secret.jpg"]) {
      const res = await bookings.recordMentorMeetingCheckIn(String(mentor.user._id), String(live._id), { imageUrl });
      assert.equal(res.ok, false, imageUrl);
      assert.equal(res.status, 400, imageUrl);
    }
    assert.equal((await models.Booking.findById(live._id).lean()).mentorCheckInAt ?? null, null);
  });
});

describe("6. Hủy buổi đã trả tiền sau giờ bắt đầu", () => {
  it("đã tới giờ bắt đầu: không hủy được, kể cả khi mentor từng dời lịch (phí 0%)", async () => {
    const user = await makeUser();
    const b = await paidBooking(user, await freshMentor(), slotAt(-20 * MIN), {
      status: "in_progress",
      rescheduleHistory: [{ oldDate: "01/01/2026", oldTimeSlot: "09:00", newDate: "02/01/2026", newTimeSlot: "09:00", changedBy: "mentor", changedAt: new Date() }],
    });
    const res = await bookings.cancelMyBooking(String(user._id), String(b._id), { ...DEST });
    assert.equal(res.ok, false);
    const fresh = await models.Booking.findById(b._id).lean();
    assert.equal(fresh.status, "in_progress");
    assert.equal(fresh.paymentStatus, "paid");
  });

  it("buổi lộ trình đã tới giờ: không hủy để học lại miễn phí", async () => {
    const user = await makeUser();
    const b = await paidBooking(user, await freshMentor(), slotAt(-10 * MIN), { paymentMethod: "learning_path" });
    const res = await bookings.cancelMyBooking(String(user._id), String(b._id), {});
    assert.equal(res.ok, false);
  });

  it("trước giờ bắt đầu vẫn hủy được như cũ", async () => {
    const user = await makeUser();
    const b = await paidBooking(user, mentorA, futureSlot("10:00"));
    const res = await bookings.cancelMyBooking(String(user._id), String(b._id), { ...DEST });
    assert.equal(res.ok, true);
    assert.equal(res.cancellationPolicy.refundPercent, 100);
  });
});

describe("2. Mã giảm giá giữ chỗ khi tạo đơn", () => {
  it("đơn chờ CK thứ hai cùng mã bị chặn; hủy đơn đầu thì dùng lại được; thanh toán thì thành đã dùng", async () => {
    const user = await makeUser();
    const coupon = await models.Coupon.create({ code: "ONCE50", discountType: "percent", discountValue: 50 });

    const first = await book(user, mentorA, futureSlot("09:00"), { couponCode: "ONCE50" });
    assert.equal(first.ok, true, first.error);
    assert.equal(first.booking.totalAmount ?? first.booking.price, first.booking.totalAmount);
    const second = await book(user, mentorB, futureSlot("09:00"), { couponCode: "ONCE50" });
    assert.equal(second.ok, false);
    assert.equal(second.error, coupons.COUPON_RESERVED_ERROR);

    const firstId = first.booking.id || first.booking._id;
    const cancelled = await bookings.cancelMyBooking(String(user._id), String(firstId), {});
    assert.equal(cancelled.ok, true, cancelled.error);
    const third = await book(user, mentorB, futureSlot("09:00"), { couponCode: "ONCE50" });
    assert.equal(third.ok, true, third.error);

    const thirdId = third.booking.id || third.booking._id;
    await models.Booking.updateOne({ _id: thirdId }, { $set: { transferSubmittedAt: new Date() } });
    const paid = await bookings.confirmBankTransferPaymentByAdmin(String(thirdId), { force: true, forceNote: "test" });
    assert.equal(paid.ok, true, paid.error);
    const row = (await models.Coupon.findById(coupon._id).lean()).usedBy.find((u) => String(u.userId) === String(user._id));
    assert.equal(row.status, "used");
    assert.equal(String(row.referenceId), String(thirdId));
    const fourth = await book(user, mentorC, futureSlot("09:00"), { couponCode: "ONCE50" });
    assert.equal(fourth.ok, false);
    assert.equal(fourth.error, coupons.COUPON_USED_ERROR);
  });

  it("hai đơn gửi song song cùng mã: chỉ một đơn giữ được mã", async () => {
    const user = await makeUser();
    await models.Coupon.create({ code: "RACE30", discountType: "percent", discountValue: 30 });
    const results = await Promise.all([
      book(user, mentorA, futureSlot("14:00"), { couponCode: "RACE30" }),
      book(user, mentorB, futureSlot("14:00"), { couponCode: "RACE30" }),
      book(user, mentorC, futureSlot("14:00"), { couponCode: "RACE30" }),
    ]);
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal(await models.Booking.countDocuments({ userId: user._id, couponCode: "RACE30" }), 1);
  });

  it("chỗ giữ hết hạn (đơn quá hạn CK) thì giữ lại được cho đơn mới", async () => {
    const user = await makeUser();
    const coupon = await models.Coupon.create({ code: "EXPIRE10", discountType: "percent", discountValue: 10 });
    const stale = await coupons.reserveCouponUsage(coupon._id, user._id, { referenceModel: "Booking", referenceId: String(new models.Booking()._id), expiresAt: new Date(Date.now() - MIN) });
    assert.equal(stale.ok, true);
    const fresh = await book(user, mentorA, futureSlot("16:00"), { couponCode: "EXPIRE10" });
    assert.equal(fresh.ok, true, fresh.error);
  });

  it("mã đã dùng theo dữ liệu cũ (không có status) vẫn bị chặn", async () => {
    const user = await makeUser();
    await models.Coupon.collection.insertOne({ code: "LEGACY", discountType: "fixed", discountValue: 10000, applicableTo: ["all"], isActive: true, usedBy: [{ userId: user._id, usedAt: new Date() }] });
    const res = await book(user, mentorA, futureSlot("17:00"), { couponCode: "LEGACY" });
    assert.equal(res.ok, false);
    assert.equal(res.error, coupons.COUPON_USED_ERROR);
  });
});

describe("7. Mentor hủy ≥ 24h: phương án và credit không dùng hai lần", () => {
  async function mentorCancelled(user) {
    const b = await paidBooking(user, mentorA, futureSlot("11:00"));
    const res = await bookings.cancelMentorBooking(String(mentorA.user._id), String(b._id), { reason: "Bận đột xuất" });
    assert.equal(res.ok, true, res.error);
    assert.equal((await models.Booking.findById(b._id).lean()).mentorCancelResolution, "awaiting_user");
    return b;
  }

  it("chọn hoàn tiền: ghi yêu cầu hoàn 100%", async () => {
    const user = await makeUser();
    const b = await mentorCancelled(user);
    await models.Payment.create({ userId: user._id, type: "booking", referenceModel: "Booking", referenceId: b._id, amount: 200000, currency: "VND", provider: "transfer", providerRef: `pay-${b._id}`, status: "success", paidAt: new Date() });
    const res = await bookings.resolveMentorCancelBooking(String(user._id), String(b._id), { choice: "refund", ...DEST });
    assert.equal(res.ok, true, res.error);
    assert.equal(res.refundAmountVnd, 200000);
    assert.equal((await models.Booking.findById(b._id).lean()).paymentStatus, "refund_pending");
  });

  it("gửi song song hoàn tiền và đổi mentor: chỉ một phương án thắng", async () => {
    const user = await makeUser();
    const b = await mentorCancelled(user);
    await models.Payment.create({ userId: user._id, type: "booking", referenceModel: "Booking", referenceId: b._id, amount: 200000, currency: "VND", provider: "transfer", providerRef: `pay-${b._id}`, status: "success", paidAt: new Date() });
    const [refund, change] = await Promise.all([
      bookings.resolveMentorCancelBooking(String(user._id), String(b._id), { choice: "refund", ...DEST }),
      bookings.resolveMentorCancelBooking(String(user._id), String(b._id), { choice: "change_mentor" }),
    ]);
    assert.equal([refund, change].filter((r) => r.ok).length, 1);
    const fresh = await models.Booking.findById(b._id).lean();
    const refunded = fresh.paymentStatus === "refund_pending";
    const hasCredit = fresh.rebookCreditStatus === "available";
    assert.equal(refunded && hasCredit, false);
  });

  it("credit đổi mentor gửi song song hai booking: chỉ một booking được tạo", async () => {
    const user = await makeUser();
    const b = await mentorCancelled(user);
    const chosen = await bookings.resolveMentorCancelBooking(String(user._id), String(b._id), { choice: "change_mentor" });
    assert.equal(chosen.ok, true, chosen.error);
    const results = await Promise.all([
      book(user, mentorB, futureSlot("13:00"), { applyRebookCreditFromBookingId: String(b._id) }),
      book(user, mentorC, futureSlot("13:00"), { applyRebookCreditFromBookingId: String(b._id) }),
    ]);
    assert.equal(results.filter((r) => r.ok).length, 1);
    assert.equal(await models.Booking.countDocuments({ creditSourceBookingId: b._id }), 1);
    assert.equal((await models.Booking.findById(b._id).lean()).rebookCreditStatus, "consumed");
  });

  it("credit của booking đang hoàn tiền không dùng được", async () => {
    const user = await makeUser();
    const b = await mentorCancelled(user);
    await models.Booking.updateOne({ _id: b._id }, { $set: { mentorCancelResolution: "change_mentor", rebookCreditStatus: "available", rebookCreditVnd: 200000, paymentStatus: "refund_pending" } });
    const res = await book(user, mentorB, futureSlot("15:00"), { applyRebookCreditFromBookingId: String(b._id) });
    assert.equal(res.ok, false);
  });
});

describe("8. Job quét tự chốt buổi quá giờ 24 giờ (A-03)", () => {
  it("chỉ tự chốt buổi đã trả, cố vấn đã check-in, không tranh chấp, quá 24 giờ, không phải lộ trình", async () => {
    const { runStaleSweep } = await import("../jobs/bookingStaleSweepJob.js");
    const user = await makeUser();
    const ago = (h) => ({ mentorCheckInAt: new Date(Date.now() - h * 60 * MIN) });
    const ok = await paidBooking(user, await freshMentor(), slotAt(-26 * 60 * MIN), ago(26));
    const inProgress = await paidBooking(user, await freshMentor(), slotAt(-30 * 60 * MIN), { ...ago(30), status: "in_progress" });
    const noCheckIn = await paidBooking(user, await freshMentor(), slotAt(-26 * 60 * MIN));
    const early = await paidBooking(user, await freshMentor(), slotAt(-20 * 60 * MIN), ago(20));
    const disputed = await paidBooking(user, await freshMentor(), slotAt(-26 * 60 * MIN), ago(26));
    await bookings.processBookingNoShow(String(disputed._id), {}, { markedBy: "user", actorUserId: String(user._id) });
    const lp = await paidBooking(user, await freshMentor(), slotAt(-26 * 60 * MIN), { ...ago(26), sessionType: "assessment", paymentMethod: "learning_path", totalAmount: 0, price: 0, platformFee: 0 });

    const res = await runStaleSweep(new Date());
    assert.ok(res.completed >= 2);
    const status = async (b) => (await models.Booking.findById(b._id).lean());
    for (const b of [ok, inProgress]) {
      const fresh = await status(b);
      assert.equal(fresh.status, "completed");
      assert.ok(fresh.mentorEarningsCreditedAt);
    }
    for (const b of [noCheckIn, early, disputed, lp]) {
      const fresh = await status(b);
      assert.notEqual(fresh.status, "completed", String(b._id));
      assert.equal(fresh.mentorEarningsCreditedAt ?? null, null);
    }
    // Buổi không check-in vẫn được gắn cờ quá giờ cho admin như cũ.
    assert.ok((await status(noCheckIn)).staleFlaggedAt);
    const notes = await models.Notification.find({ "metadata.bookingId": ok._id, title: /hoàn thành/ }).lean();
    assert.equal(notes.length, 2);
  });
});
