/**
 * Rà soát nghiệp vụ 09/12/2026 (REQ A-04):
 * 11. Học viên hủy muộn → mentor nhận phần của mình trong số tiền nền tảng giữ lại (sau phí nền tảng),
 *     giữ EARNINGS_HOLD_DAYS rồi mới vào số dư rút được, như buổi hoàn thành.
 * 15. Production không cho đăng ký admin qua web; cấp quyền bằng script `admin:grant` (ghi SecurityLog).
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, models, bookings, earnings, finance, auth, grant;
let seq = 0;

const pad = (n) => String(n).padStart(2, "0");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
function slotAt(offsetMs) {
  const d = new Date(Date.now() + offsetMs);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
const DEST = { refundReceiveBankName: "VCB", refundReceiveAccountNumber: "0123456789", refundReceiveAccountHolder: "NGUYEN VAN A" };

async function makeUser(role = "customer") {
  seq += 1;
  return models.User.create({ name: `User ${seq}`, email: `a04-late-${seq}@test.local`, role, isEmailVerified: true });
}

async function makeMentor() {
  seq += 1;
  const user = await models.User.create({ name: `Mentor ${seq}`, email: `a04-late-mentor-${seq}@test.local`, role: "mentor" });
  const doc = await models.Mentor.findOneAndUpdate(
    { userId: user._id },
    { $set: { userId: user._id, name: `Mentor ${seq}`, publicId: `a04-late-${seq}`, isActive: true, isVerified: true, available: true, pricePerHour: 200000, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price: 200000 }] } },
    { upsert: true, returnDocument: "after" },
  );
  return { user, doc };
}

function paidBooking(user, mentor, slot) {
  return models.Booking.create({
    userId: user._id, mentorId: mentor.doc._id, sessionType: "mock_interview", status: "confirmed", ...slot, durationMinutes: 60,
    price: 200000, platformFee: 40000, vat: 0, totalAmount: 200000, paymentStatus: "paid", paymentMethod: "transfer", paidAt: new Date(),
  });
}

const mentorFinance = async (mentor) => (await models.Mentor.findById(mentor.doc._id).lean()).finance || {};

before(async () => {
  harness = await startMongoHarness();
  models = { ...(await import("../models/index.js")), ...(await import("../models/SecurityLog.js")) };
  bookings = await import("../services/bookingsService.js");
  earnings = await import("../services/mentorEarningsService.js");
  finance = await import("../services/mentorFinanceHistory.js");
  auth = await import("../services/authService.js");
  grant = await import("../scripts/grantAdmin.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
});

after(async () => {
  if (harness) await stopMongoHarness(harness);
});

describe("11. Học viên hủy muộn: mentor nhận phần phí hủy", () => {
  it("hủy trong 12–24h: giữ 50%, mentor nhận phần sau phí nền tảng, đủ 7 ngày mới rút được", async () => {
    const user = await makeUser();
    const mentor = await makeMentor();
    const b = await paidBooking(user, mentor, slotAt(18 * HOUR));
    const res = await bookings.cancelMyBooking(String(user._id), String(b._id), { ...DEST });
    assert.equal(res.ok, true, res.error);

    const after = await models.Booking.findById(b._id).lean();
    assert.equal(after.cancelRetainedAmountVnd, 100000);
    // Giữ lại 100.000đ; mentor nhận theo tỷ lệ buổi thường 160.000/200.000 → 80.000đ.
    assert.equal(after.earningsNetAmount, 80000);
    assert.ok(after.mentorEarningsCreditedAt);
    let fin = await mentorFinance(mentor);
    assert.equal(fin.clearingBalance, 80000);
    assert.equal(fin.totalEarned, 80000);

    // Gọi lại (retry / job) không ghi có hai lần.
    const again = await earnings.tryCreditMentorForLateCancel(String(b._id));
    assert.equal(again.skipped, true);
    assert.equal((await mentorFinance(mentor)).clearingBalance, 80000);

    // Chưa đủ thời gian giữ: chưa chuyển sang số dư rút được.
    await earnings.releaseEligibleEarnings(new Date());
    assert.equal((await mentorFinance(mentor)).availableBalance || 0, 0);

    await earnings.releaseEligibleEarnings(new Date(Date.now() + (earnings.EARNINGS_HOLD_DAYS + 1) * DAY));
    fin = await mentorFinance(mentor);
    assert.equal(fin.clearingBalance, 0);
    assert.equal(fin.availableBalance, 80000);

    const row = finance.bookingIncomeRow(await models.Booking.findById(b._id).lean());
    assert.equal(row.lateCancel, true);
    assert.equal(row.description, "Phí hủy muộn của học viên");
  });

  it("hủy dưới 12h: giữ 100%, mentor nhận đủ phần như buổi đã học", async () => {
    const user = await makeUser();
    const mentor = await makeMentor();
    const b = await paidBooking(user, mentor, slotAt(5 * HOUR));
    const res = await bookings.cancelMyBooking(String(user._id), String(b._id), { ...DEST });
    assert.equal(res.ok, true, res.error);
    assert.equal((await models.Booking.findById(b._id).lean()).earningsNetAmount, 160000);
    assert.equal((await mentorFinance(mentor)).clearingBalance, 160000);
  });

  it("hủy sớm (≥ 24h, hoàn 100%): mentor không nhận gì", async () => {
    const user = await makeUser();
    const mentor = await makeMentor();
    const b = await paidBooking(user, mentor, slotAt(3 * DAY));
    const res = await bookings.cancelMyBooking(String(user._id), String(b._id), { ...DEST });
    assert.equal(res.ok, true, res.error);
    const after = await models.Booking.findById(b._id).lean();
    assert.ok(!after.mentorEarningsCreditedAt);
    assert.equal((await mentorFinance(mentor)).clearingBalance || 0, 0);
  });

  it("mentor hủy: không ghi có phí hủy cho mentor", async () => {
    const user = await makeUser();
    const mentor = await makeMentor();
    const b = await paidBooking(user, mentor, slotAt(5 * HOUR));
    await models.Booking.updateOne({ _id: b._id }, { $set: { status: "cancelled", cancelledBy: "mentor", cancelledAt: new Date(), cancelRetainedAmountVnd: 100000 } });
    const res = await earnings.tryCreditMentorForLateCancel(String(b._id));
    assert.equal(res.skipped, true);
    assert.equal((await mentorFinance(mentor)).clearingBalance || 0, 0);
  });
});

describe("15. Đăng ký admin", () => {
  it("production: đăng ký role admin bị chặn kể cả đúng mã mời", async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevCode = process.env.ADMIN_INVITE_CODE;
    process.env.NODE_ENV = "production";
    process.env.ADMIN_INVITE_CODE = "invite-a04";
    try {
      const res = await auth.registerUser({ name: "Kẻ lạ", email: "a04-admin-prod@test.local", password: "Dev123456", role: "admin", adminInviteCode: "invite-a04" });
      assert.equal(res.ok, false);
      assert.equal(res.status, 403);
      assert.equal(await models.User.countDocuments({ email: "a04-admin-prod@test.local" }), 0);
    } finally {
      process.env.NODE_ENV = prevEnv;
      if (prevCode === undefined) delete process.env.ADMIN_INVITE_CODE;
      else process.env.ADMIN_INVITE_CODE = prevCode;
    }
  });

  it("script cấp quyền: dry-run không ghi; chạy thật đổi role, thu hồi phiên, ghi SecurityLog", async () => {
    const user = await makeUser();
    const email = user.email.toUpperCase();

    const dry = await grant.grantAdminRole(email, { dryRun: true, operator: "test" });
    assert.equal(dry.ok, true);
    assert.equal(dry.dryRun, true);
    assert.equal((await models.User.findById(user._id).lean()).role, "customer");

    const res = await grant.grantAdminRole(email, { operator: "test" });
    assert.equal(res.ok, true, res.error);
    assert.equal(res.previousRole, "customer");
    const after = await models.User.findById(user._id).lean();
    assert.equal(after.role, "admin");
    assert.equal(after.tokenVersion, (user.tokenVersion || 0) + 1);
    const log = await models.SecurityLog.findOne({ userId: user._id, type: "admin_action" }).lean();
    assert.equal(log?.details?.action, "grant_admin_via_script");

    const again = await grant.grantAdminRole(email, { operator: "test" });
    assert.equal(again.alreadyAdmin, true);
  });

  it("script cấp quyền: email chưa có tài khoản thì báo lỗi, không tạo user", async () => {
    const res = await grant.grantAdminRole("a04-nobody@test.local", { operator: "test" });
    assert.equal(res.ok, false);
    assert.equal(await models.User.countDocuments({ email: "a04-nobody@test.local" }), 0);
  });
});
