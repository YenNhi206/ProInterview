/**
 * Unit test cho Report5_Unit_Test.xls (8 function). Mỗi test mang đúng UTCID trong báo cáo.
 * Assert theo KẾT QUẢ MONG ĐỢI (theo nghiệp vụ), nên case nào lệch sẽ hiện "not ok" = Failed.
 *
 * Chạy (từ thư mục gốc repo):
 *   node --test --test-concurrency=1 docs/report/unit-test/report5.unit.test.mjs
 * Không cần MongoDB thật (dùng mongodb-memory-server qua test harness của backend).
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv,
  startMongoHarness,
  stopMongoHarness,
} from "../../../backend/src/test_helpers/mongoTestHarness.js";

applyTestEnv();
delete process.env.MAIL_USER;
delete process.env.MAIL_PASS;
delete process.env.ADMIN_INVITE_CODE;

const { registerUser, loginUser } = await import("../../../backend/src/services/authService.js");
const { User } = await import("../../../backend/src/models/User.js");
const { splitLearningPathShares, computeLearningPathRefund } = await import(
  "../../../backend/src/utils/learningPathMoney.js"
);
const { checkAssessmentLimit } = await import("../../../backend/src/utils/assessmentLimits.js");
const { resolveSubscriptionAmount } = await import("../../../backend/src/constants/planCatalog.js");
const { parsePiOrderFromText } = await import("../../../backend/src/utils/orderRef.js");
const { mentorNetFromBooking } = await import("../../../backend/src/services/mentorEarningsService.js");

const REQ = { headers: { "user-agent": "unit-test" }, ip: "127.0.0.1" };
const PW = "Dev123456";

let harness;
before(async () => {
  harness = await startMongoHarness();
  await User.init();
});
after(async () => {
  await stopMongoHarness(harness);
});

// ───────────────────────── F1 registerUser ─────────────────────────
describe("F1 registerUser", () => {
  beforeEach(async () => {
    await User.deleteMany({});
    delete process.env.ADMIN_INVITE_CODE;
  });

  it("REG-01 đăng ký hợp lệ", async () => {
    const r = await registerUser({ name: "Nguyễn Văn A", email: "a@test.com", password: PW });
    assert.equal(r.ok, true);
    assert.match(r.verifyToken, /^[0-9a-f]{64}$/);
    const u = await User.findOne({ email: "a@test.com" }).select("+passwordHash").lean();
    assert.equal(u.role, "customer");
    assert.equal(u.isEmailVerified, false);
    assert.notEqual(u.passwordHash, PW);
  });

  it("REG-02 email có khoảng trắng + chữ hoa được chuẩn hóa", async () => {
    const r = await registerUser({ name: "B", email: "  New@Mail.COM ", password: PW });
    assert.equal(r.ok, true);
    assert.ok(await User.findOne({ email: "new@mail.com" }));
  });

  it("REG-03 mật khẩu đúng 6 ký tự (biên dưới)", async () => {
    const r = await registerUser({ name: "C", email: "c@test.com", password: "abc123" });
    assert.equal(r.ok, true);
  });

  it("REG-04 mật khẩu 5 ký tự", async () => {
    const r = await registerUser({ name: "D", email: "d@test.com", password: "abc12" });
    assert.deepEqual(r, { ok: false, status: 400, error: "Mật khẩu cần ít nhất 6 ký tự." });
  });

  it("REG-05 họ tên chỉ có khoảng trắng", async () => {
    const r = await registerUser({ name: "   ", email: "e@test.com", password: PW });
    assert.deepEqual(r, { ok: false, status: 400, error: "Vui lòng nhập đủ họ tên, email và mật khẩu." });
  });

  it("REG-06 body null", async () => {
    const r = await registerUser(null);
    assert.equal(r.status, 400);
    assert.equal(r.error, "Vui lòng nhập đủ họ tên, email và mật khẩu.");
  });

  it("REG-07 mật khẩu kiểu number", async () => {
    const r = await registerUser({ name: "F", email: "f@test.com", password: 12345678 });
    assert.deepEqual(r, { ok: false, status: 400, error: "Mật khẩu cần ít nhất 6 ký tự." });
  });

  it("REG-08 email đã tồn tại", async () => {
    await registerUser({ name: "G", email: "g@test.com", password: PW });
    const r = await registerUser({ name: "G2", email: "G@test.com", password: PW });
    assert.deepEqual(r, { ok: false, status: 409, error: "Email này đã được đăng ký. Vui lòng đăng nhập." });
  });

  it("REG-09 role mentor bị chặn", async () => {
    const r = await registerUser({ name: "H", email: "h@test.com", password: PW, role: "mentor" });
    assert.equal(r.status, 403);
    assert.match(r.error, /^Không đăng ký trực tiếp với vai trò mentor/);
  });

  it("REG-10 role admin khi server chưa có ADMIN_INVITE_CODE", async () => {
    const r = await registerUser({ name: "I", email: "i@test.com", password: PW, role: "admin" });
    assert.equal(r.status, 503);
    assert.equal(r.error, "Đăng ký admin chưa bật trên server (thiếu ADMIN_INVITE_CODE trong .env).");
  });

  it("REG-11 role admin, sai mã mời", async () => {
    process.env.ADMIN_INVITE_CODE = "SECRET-1";
    const r = await registerUser({ name: "J", email: "j@test.com", password: PW, role: "admin", adminInviteCode: "x" });
    assert.deepEqual(r, { ok: false, status: 403, error: "Mã mời quản trị không đúng." });
  });

  it("REG-12 role admin, đúng mã mời (có khoảng trắng)", async () => {
    process.env.ADMIN_INVITE_CODE = "SECRET-1";
    const r = await registerUser({ name: "K", email: "k@test.com", password: PW, role: "admin", adminInviteCode: " SECRET-1 " });
    assert.equal(r.ok, true);
    assert.equal((await User.findOne({ email: "k@test.com" }).lean()).role, "admin");
  });

  it("REG-13 email sai định dạng phải bị từ chối", async () => {
    const r = await registerUser({ name: "L", email: "not-an-email", password: PW });
    assert.equal(r.ok, false);
    assert.equal(r.status, 400);
  });
});

// ───────────────────────── F2 loginUser ─────────────────────────
describe("F2 loginUser", () => {
  beforeEach(async () => {
    await User.deleteMany({});
    await registerUser({ name: "Login", email: "login@test.com", password: PW });
  });

  it("LOG-01 đăng nhập đúng", async () => {
    const r = await loginUser({ email: "login@test.com", password: PW }, REQ);
    assert.equal(r.ok, true);
    assert.ok(r.token && r.refreshToken.includes(":"));
    assert.equal(r.user.email, "login@test.com");
    // exp tính theo giây: nếu đồng hồ sang giây mới giữa lúc ký và lúc tính thì còn 899.
    assert.ok(r.expiresIn === 900 || r.expiresIn === 899, `expiresIn = ${r.expiresIn}`);
  });

  it("LOG-02 email chữ hoa + khoảng trắng", async () => {
    const r = await loginUser({ email: "  LOGIN@Test.com ", password: PW }, REQ);
    assert.equal(r.ok, true);
  });

  it("LOG-03 sai mật khẩu", async () => {
    const r = await loginUser({ email: "login@test.com", password: "wrong" }, REQ);
    assert.deepEqual(r, { ok: false, status: 401, error: "Email hoặc mật khẩu không đúng." });
    assert.equal((await User.findOne({ email: "login@test.com" })).failedLoginAttempts, 1);
  });

  it("LOG-04 email không tồn tại", async () => {
    const r = await loginUser({ email: "none@test.com", password: PW }, REQ);
    assert.deepEqual(r, { ok: false, status: 401, error: "Email hoặc mật khẩu không đúng." });
  });

  it("LOG-05 email rỗng", async () => {
    const r = await loginUser({ email: "", password: PW }, REQ);
    assert.deepEqual(r, { ok: false, status: 400, error: "Vui lòng nhập email và mật khẩu." });
  });

  it("LOG-06 body undefined", async () => {
    const r = await loginUser(undefined, REQ);
    assert.equal(r.status, 400);
  });

  it("LOG-07 email kiểu object (NoSQL injection)", async () => {
    const r = await loginUser({ email: { $ne: null }, password: PW }, REQ);
    assert.equal(r.status, 400);
  });

  it("LOG-08 sai 4 lần rồi đúng (dưới ngưỡng khóa)", async () => {
    for (let i = 0; i < 4; i++) await loginUser({ email: "login@test.com", password: "x" }, REQ);
    const r = await loginUser({ email: "login@test.com", password: PW }, REQ);
    assert.equal(r.ok, true);
    assert.equal((await User.findOne({ email: "login@test.com" })).failedLoginAttempts, 0);
  });

  it("LOG-09 sai 5 lần → khóa, lần đúng sau đó bị 429", async () => {
    for (let i = 0; i < 5; i++) await loginUser({ email: "login@test.com", password: "x" }, REQ);
    const r = await loginUser({ email: "login@test.com", password: PW }, REQ);
    assert.deepEqual(r, {
      ok: false,
      status: 429,
      error: "Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau ít phút.",
    });
  });

  it("LOG-10 lockUntil đã qua → đăng nhập được", async () => {
    await User.updateOne({ email: "login@test.com" }, { lockUntil: new Date(Date.now() - 1000), failedLoginAttempts: 5 });
    const r = await loginUser({ email: "login@test.com", password: PW }, REQ);
    assert.equal(r.ok, true);
  });

  it("LOG-11 tài khoản isActive=false", async () => {
    await User.updateOne({ email: "login@test.com" }, { isActive: false });
    const r = await loginUser({ email: "login@test.com", password: PW }, REQ);
    assert.deepEqual(r, { ok: false, status: 403, error: "Tài khoản đã bị khóa. Liên hệ quản trị viên." });
  });

  it("LOG-12 tài khoản Google chưa có mật khẩu", async () => {
    await User.create({ name: "G", email: "google@test.com", googleSub: "g-1" });
    const r = await loginUser({ email: "google@test.com", password: PW }, REQ);
    assert.equal(r.status, 401);
    assert.match(r.error, /^Tài khoản chưa có mật khẩu đăng nhập/);
  });

  it("LOG-13 mật khẩu đăng ký có khoảng trắng đầu/cuối, đăng nhập nhập y hệt", async () => {
    await registerUser({ name: "S", email: "space@test.com", password: " Dev123456 " });
    const r = await loginUser({ email: "space@test.com", password: " Dev123456 " }, REQ);
    assert.equal(r.ok, true);
  });

  it("LOG-14 mật khẩu dài 73 ký tự, sai ký tự cuối phải bị từ chối", async () => {
    const base = "a".repeat(72);
    const reg = await registerUser({ name: "Long", email: "long@test.com", password: `${base}X` });
    assert.equal(reg.status, 400);
    const r = await loginUser({ email: "long@test.com", password: `${base}Y` }, REQ);
    assert.equal(r.ok, false);
    assert.equal(r.status, 401);
  });
});

// ───────────────────────── F3 splitLearningPathShares ─────────────────────────
describe("F3 splitLearningPathShares", () => {
  it("SPL-01 T=1.000.000, n=3", () => assert.deepEqual(splitLearningPathShares(1_000_000, 3), [333_333, 333_333, 333_334]));
  it("SPL-02 T chia hết", () => assert.deepEqual(splitLearningPathShares(900_000, 3), [300_000, 300_000, 300_000]));
  it("SPL-03 T=0", () => assert.deepEqual(splitLearningPathShares(0, 3), [0, 0, 0]));
  it("SPL-04 n=1", () => assert.deepEqual(splitLearningPathShares(1_000_000, 1), [1_000_000]));
  it("SPL-05 T < n", () => assert.deepEqual(splitLearningPathShares(2, 3), [0, 0, 2]));
  it("SPL-06 T = MAX_SAFE_INTEGER, n=7 → tổng = T", () => {
    const s = splitLearningPathShares(Number.MAX_SAFE_INTEGER, 7);
    assert.equal(s.reduce((a, b) => a + b, 0), Number.MAX_SAFE_INTEGER);
  });
  it("SPL-07 T âm", () => assert.throws(() => splitLearningPathShares(-1, 3), { name: "RangeError", message: "totalAmount phải là số nguyên VND không âm (nhận -1)." }));
  it("SPL-08 T thập phân", () => assert.throws(() => splitLearningPathShares(1000.5, 2), RangeError));
  it("SPL-09 n=0", () => assert.throws(() => splitLearningPathShares(1_000_000, 0), { name: "RangeError", message: "Số buổi phải là số nguyên ≥ 1 (nhận 0)." }));
  it("SPL-10 T kiểu chuỗi", () => assert.throws(() => splitLearningPathShares("1000000", 3), RangeError));
  it("SPL-11 T null", () => assert.throws(() => splitLearningPathShares(null, 3), RangeError));
  it("SPL-12 n thập phân 2.5", () => assert.throws(() => splitLearningPathShares(1000, 2.5), RangeError));
});

// ───────────────────────── F4 computeLearningPathRefund ─────────────────────────
describe("F4 computeLearningPathRefund", () => {
  const T = 1_000_000;
  const s = (shareAmount, status, attempt) => ({ shareAmount, status, ...(attempt ? { attempt } : {}) });
  it("REF-01 1/3 buổi done", () =>
    assert.deepEqual(computeLearningPathRefund(T, [s(333_333, "done", 1), s(333_333, "planned", 1), s(333_334, "planned", 1)]), { refundAmount: 666_667, consumedAmount: 333_333 }));
  it("REF-02 chưa buổi nào done", () =>
    assert.deepEqual(computeLearningPathRefund(T, [s(500_000, "planned", 1), s(500_000, "booked", 1)]), { refundAmount: T, consumedAmount: 0 }));
  it("REF-03 tất cả done", () =>
    assert.deepEqual(computeLearningPathRefund(T, [s(500_000, "done", 1), s(500_000, "done", 1)]), { refundAmount: 0, consumedAmount: T }));
  it("REF-04 sessions rỗng", () => assert.deepEqual(computeLearningPathRefund(T, []), { refundAmount: T, consumedAmount: 0 }));
  it("REF-05 sessions null", () => assert.deepEqual(computeLearningPathRefund(T, null), { refundAmount: T, consumedAmount: 0 }));
  it("REF-06 buổi học lại (attempt 2, 3) không trừ vào T", () =>
    assert.deepEqual(computeLearningPathRefund(T, [s(500_000, "done", 1), s(0, "done", 2), s(200_000, "done", 3)]), { refundAmount: 500_000, consumedAmount: 500_000 }));
  it("REF-07 thiếu attempt → coi là buổi gốc", () =>
    assert.deepEqual(computeLearningPathRefund(T, [s(400_000, "done")]), { refundAmount: 600_000, consumedAmount: 400_000 }));
  it("REF-08 tổng share done > T (dữ liệu lệch) → không hoàn âm", () =>
    assert.deepEqual(computeLearningPathRefund(T, [s(700_000, "done", 1), s(700_000, "done", 1)]), { refundAmount: 0, consumedAmount: T }));
  it("REF-09 T âm", () => assert.throws(() => computeLearningPathRefund(-1, []), RangeError));
  it("REF-10 shareAmount âm ở buổi done", () => assert.throws(() => computeLearningPathRefund(T, [s(-5, "done", 1)]), RangeError));
  it("REF-11 status 'DONE' viết hoa không tính", () =>
    assert.deepEqual(computeLearningPathRefund(T, [s(500_000, "DONE", 1)]), { refundAmount: T, consumedAmount: 0 }));
});

// ───────────────────────── F5 checkAssessmentLimit ─────────────────────────
describe("F5 checkAssessmentLimit", () => {
  const NOW = new Date("2026-11-27T00:00:00.000Z");
  const DAY = 86_400_000;
  const ago = (d) => new Date(NOW.getTime() - d * DAY);
  const b = (status, daysAgo, cancelledBy) => ({ status, createdAt: ago(daysAgo), ...(cancelledBy ? { cancelledBy } : {}) });

  it("ASM-01 chưa có buổi nào", () => assert.deepEqual(checkAssessmentLimit([], NOW), { ok: true }));
  it("ASM-02 đang có 1 buổi pending", () => assert.deepEqual(checkAssessmentLimit([b("pending", 1)], NOW), { ok: false, reason: "open" }));
  it("ASM-03 1 buổi completed trong 30 ngày", () => assert.deepEqual(checkAssessmentLimit([b("completed", 10)], NOW), { ok: true }));
  it("ASM-04 2 buổi completed trong 30 ngày", () =>
    assert.deepEqual(checkAssessmentLimit([b("completed", 10), b("completed", 20)], NOW), { ok: false, reason: "window", reopensAt: new Date(ago(20).getTime() + 30 * DAY) }));
  it("ASM-05 completed + no_show do mentor vắng", () =>
    assert.deepEqual(checkAssessmentLimit([b("completed", 5), b("no_show", 6, "mentor")], NOW), { ok: true }));
  it("ASM-06 completed + no_show do ứng viên vắng", () =>
    assert.equal(checkAssessmentLimit([b("completed", 5), b("no_show", 6, "customer")], NOW).reason, "window"));
  it("ASM-07 completed + cancelled", () =>
    assert.deepEqual(checkAssessmentLimit([b("completed", 5), b("cancelled", 6, "customer")], NOW), { ok: true }));
  it("ASM-08 buổi cũ đúng 30 ngày trước (biên ngoài cửa sổ)", () =>
    assert.deepEqual(checkAssessmentLimit([b("completed", 30), b("completed", 1)], NOW), { ok: true }));
  it("ASM-09 buổi cũ 30 ngày trừ 1ms (biên trong cửa sổ)", () => {
    const r = checkAssessmentLimit([{ status: "completed", createdAt: new Date(ago(30).getTime() + 1) }, b("completed", 1)], NOW);
    assert.equal(r.reason, "window");
  });
  it("ASM-10 bookings null", () => assert.deepEqual(checkAssessmentLimit(null, NOW), { ok: true }));
  it("ASM-11 createdAt không hợp lệ bị bỏ qua", () =>
    assert.deepEqual(checkAssessmentLimit([{ status: "completed", createdAt: "abc" }, { status: "completed", createdAt: "xyz" }], NOW), { ok: true }));
  it("ASM-12 3 buổi trong cửa sổ → reopensAt theo buổi thứ 2 từ cũ nhất", () =>
    assert.deepEqual(checkAssessmentLimit([b("completed", 25), b("completed", 15), b("completed", 3)], NOW), { ok: false, reason: "window", reopensAt: new Date(ago(15).getTime() + 30 * DAY) }));
});

// ───────────────────────── F6 resolveSubscriptionAmount ─────────────────────────
describe("F6 resolveSubscriptionAmount", () => {
  it("SUB-01 starter_pro monthly", () => assert.equal(resolveSubscriptionAmount("starter_pro", "monthly"), 99_000));
  it("SUB-02 elite_pro yearly", () => assert.equal(resolveSubscriptionAmount("elite_pro", "yearly"), 2_388_000));
  it("SUB-03 checkoutKey starterPro, 'YEARLY'", () => assert.equal(resolveSubscriptionAmount("starterPro", "YEARLY"), 1_188_000));
  it("SUB-04 billing undefined → monthly", () => assert.equal(resolveSubscriptionAmount("starter_pro"), 99_000));
  it("SUB-05 plan free", () => assert.equal(resolveSubscriptionAmount("free", "monthly"), null));
  it("SUB-06 plan không tồn tại", () => assert.equal(resolveSubscriptionAmount("gold", "monthly"), null));
  it("SUB-07 plan null", () => assert.equal(resolveSubscriptionAmount(null, "monthly"), null));
  it("SUB-08 billing lạ 'weekly' → monthly", () => assert.equal(resolveSubscriptionAmount("elite_pro", "weekly"), 199_000));
  it("SUB-09 planKey có khoảng trắng", () => assert.equal(resolveSubscriptionAmount(" elite_pro ", "monthly"), 199_000));
  it("SUB-10 planKey viết hoa 'ELITE_PRO'", () => assert.equal(resolveSubscriptionAmount("ELITE_PRO", "monthly"), null));
});

// ───────────────────────── F7 parsePiOrderFromText ─────────────────────────
describe("F7 parsePiOrderFromText", () => {
  it("PI-01 nội dung CK có mã 12 số", () => assert.equal(parsePiOrderFromText("CK PI123456789012 thanh toan"), "PI123456789012"));
  it("PI-02 mã viết thường", () => assert.equal(parsePiOrderFromText("pi12345678"), "PI12345678"));
  it("PI-03 mã 5 số (biên dưới)", () => assert.equal(parsePiOrderFromText("PI12345"), "PI12345"));
  it("PI-04 mã 4 số", () => assert.equal(parsePiOrderFromText("PI1234"), ""));
  it("PI-05 mã 13 số", () => assert.equal(parsePiOrderFromText("PI1234567890123"), ""));
  it("PI-06 nhiều tham số, mã ở tham số thứ 2", () => assert.equal(parsePiOrderFromText(null, "code PI555555"), "PI555555"));
  it("PI-07 không truyền tham số", () => assert.equal(parsePiOrderFromText(), ""));
  it("PI-08 null, undefined", () => assert.equal(parsePiOrderFromText(null, undefined), ""));
  it("PI-09 mã dính chữ phía sau", () => assert.equal(parsePiOrderFromText("PI12345ABC"), ""));
  it("PI-10 mã dính chữ phía trước", () => assert.equal(parsePiOrderFromText("XPI123456"), ""));
  it("PI-11 hai mã → lấy mã đầu", () => assert.equal(parsePiOrderFromText("PI111111-PI222222"), "PI111111"));
  it("PI-12 tham số kiểu number", () => assert.equal(parsePiOrderFromText(123456), ""));
});

// ───────────────────────── F8 mentorNetFromBooking ─────────────────────────
describe("F8 mentorNetFromBooking", () => {
  it("NET-01 totalAmount 500.000, phí 100.000", () => assert.equal(mentorNetFromBooking({ totalAmount: 500_000, platformFee: 100_000 }), 400_000));
  it("NET-02 không có totalAmount → dùng price", () => assert.equal(mentorNetFromBooking({ price: 300_000, platformFee: 60_000 }), 240_000));
  it("NET-03 không có platformFee", () => assert.equal(mentorNetFromBooking({ totalAmount: 300_000 }), 300_000));
  it("NET-04 buổi 0đ", () => assert.equal(mentorNetFromBooking({ totalAmount: 0, platformFee: 0 }), 0));
  it("NET-05 phí = tổng", () => assert.equal(mentorNetFromBooking({ totalAmount: 200_000, platformFee: 200_000 }), 0));
  it("NET-06 phí > tổng → 0, không âm", () => assert.equal(mentorNetFromBooking({ totalAmount: 100_000, platformFee: 150_000 }), 0));
  it("NET-07 số lẻ được làm tròn", () => assert.equal(mentorNetFromBooking({ totalAmount: 100_000.6, platformFee: 20_000.4 }), 80_001));
  it("NET-08 booking null", () => assert.equal(mentorNetFromBooking(null), 0));
  it("NET-09 totalAmount là chuỗi số", () => assert.equal(mentorNetFromBooking({ totalAmount: "250000", platformFee: "50000" }), 200_000));
  it("NET-10 totalAmount chuỗi không phải số → phải trả 0", () => assert.equal(mentorNetFromBooking({ totalAmount: "abc", platformFee: 0 }), 0));
});
