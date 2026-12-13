/**
 * A-04: buổi bổ sung có phí của lộ trình — trần giá bằng giá 1 buổi của mentor, tối đa 2 buổi mỗi lộ trình,
 * ứng viên thanh toán qua CK + SePay (Payment `learning_path` trỏ LearningPathSession), khiếu nại lên Admin,
 * Admin huỷ lộ trình thì hoàn cả buổi bổ sung đã trả mà chưa học.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";
process.env.SEPAY_WEBHOOK_API_KEY = "a04-supp-webhook";

let harness, http, models, mrService, mentee, mentor, otherMentor, seq = 0;

const files = { cv: [{ originalname: "cv.pdf", buffer: Buffer.from("cv") }], jd: [{ originalname: "jd.txt", buffer: Buffer.from("jd") }] };
const requestFields = { position: "Data Analyst", description: "Muốn có lộ trình luyện phỏng vấn Data Analyst trong 1 tháng.", sessionType: "mock_interview" };
const offerBody = { message: "Tôi sẽ đánh giá năng lực SQL, phân tích và đề xuất lộ trình phù hợp.", availability: "Tối thứ 4" };
const SESSIONS = [
  { title: "SQL và phân tích dữ liệu", objectives: ["Viết truy vấn JOIN"], shrmKeys: ["technical_learning", "communication"] },
  { title: "Trình bày insight", objectives: [], shrmKeys: ["communication"] },
  { title: "Phỏng vấn thử tổng hợp", objectives: [], shrmKeys: [] },
];
const TOTAL = 1_000_000;

const pad = (n) => String(n).padStart(2, "0");
/** Khung giờ tương lai, mỗi lần gọi khác nhau và cách nhau 2 giờ (không chồng giờ với buổi trước của mentee). */
function slot(daysFromNow = 3) {
  seq += 1;
  const d = new Date(Date.now() + 86400000 + daysFromNow * 60_000 + seq * 2 * 3_600_000);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
const actor = (user) => mrService.requestActor(String(user._id));

async function api(user, path, method = "GET", body) {
  const res = await fetch(`${http.baseUrl}/api/learning-paths${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}
const getPath = async (lp) => (await api(mentee, `/${lp.id}`)).learningPath;
const byOrder = (path, order, attempt = 1) => path.sessions.find((s) => s.order === order && s.attempt === attempt);

/** Ứng viên đặt lịch buổi rồi giả lập mentor kết thúc buổi (booking `completed`, luồng có sẵn ở bookingsService). */
async function attend(lp, session) {
  const res = await api(mentee, `/${lp.id}/sessions/${session.id}/schedule`, "POST", slot());
  assert.equal(res.status, 201, res.error);
  await models.Booking.updateOne({ _id: res.booking.id }, { $set: { status: "completed", completedAt: new Date() } });
  return res.booking;
}

const PASS = { outcome: "passed", feedback: { summary: "Trả lời rõ ràng, có số liệu cụ thể.", strengths: ["Cấu trúc STAR tốt"] } };
const FAIL = { outcome: "not_passed", feedback: { summary: "Còn thiếu ví dụ cụ thể cho phần JOIN.", improvements: ["Luyện thêm truy vấn nhiều bảng"] } };
const record = (lp, session, body, user = mentor.user) => api(user, `/${lp.id}/sessions/${session.id}/outcome`, "PATCH", body);
const propose = (lp, session, body, user = mentor.user) => api(user, `/${lp.id}/sessions/${session.id}/supplementary`, "POST", body);

/** Lộ trình 3 buổi, 1.000.000đ, đã thanh toán (`active`). */
async function activePath() {
  const request = await mrService.createRequest(await actor(mentee), requestFields, files);
  const offered = await mrService.sendOffer(await actor(mentor.user), String(request._id), offerBody);
  await mrService.selectOffer(await actor(mentee), String(request._id), String(offered.offers[0]._id));
  const assessed = await mrService.acceptAssessment(await actor(mentor.user), String(request._id), slot(1));
  await models.Booking.updateOne({ _id: assessed.assessmentBookingId }, { $set: { status: "completed" } });
  const lp = (await api(mentor.user, "", "POST", { mentorshipRequestId: String(request._id), goal: "Đậu Data Analyst", totalAmount: TOTAL, sessions: SESSIONS })).learningPath;
  assert.equal((await api(mentor.user, `/${lp.id}/propose`, "POST")).status, 200);
  assert.equal((await api(mentee, `/${lp.id}/accept`, "POST", {})).status, 200);
  await models.LearningPath.updateOne({ _id: lp.id }, { $set: { status: "active", paidAt: new Date() } });
  return getPath(lp);
}

async function createMentor(tag) {
  const user = await models.User.create({ name: `Mentor A04S ${tag}`, email: `a04s-mentor-${tag}@test.local`, role: "mentor" });
  const doc = await models.Mentor.findOneAndUpdate(
    { userId: user._id },
    { $set: { userId: user._id, name: `Mentor A04S ${tag}`, title: "Data Lead", publicId: `a04s-mentor-${tag}`, isActive: true, isVerified: true, available: true, pricePerHour: 300000, pricing: { platformFeeRate: 0.2 }, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price: 300000 }] } },
    { upsert: true, returnDocument: "after" },
  );
  return { user, doc };
}

/** Bộ người dùng riêng cho mỗi nhóm test: router giới hạn 60 thao tác/giờ mỗi tài khoản (`mutationLimit`). */
async function usePeople(tag) {
  mentee = await models.User.create({ name: `Mentee A04S ${tag}`, email: `a04s-mentee-${tag}@test.local`, role: "customer", isEmailVerified: true });
  mentor = await createMentor(tag);
  otherMentor = await createMentor(`${tag}-other`);
}

before(async () => {
  harness = await startMongoHarness();
  models = { ...(await import("../models/index.js")), ...(await import("../models/MentorshipRequest.js")), ...(await import("../models/Report.js")) };
  mrService = await import("../services/mentorshipRequestsService.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  if (http) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});


async function webhook(orderRef, amount, id = `sepay-a04-${Math.random()}`) {
  const res = await fetch(`${http.baseUrl}/api/payments/webhook/sepay`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Apikey a04-supp-webhook" },
    body: JSON.stringify({ id, transferType: "in", transferAmount: amount, content: orderRef }),
  });
  return { status: res.status, ...(await res.json()) };
}

/** Buổi 1 trượt hai lần (lần đầu + học lại miễn phí) → trả về lộ trình và lần học lại vừa trượt. */
async function failedTwice() {
  const lp = await activePath();
  const s1 = byOrder(lp, 1);
  await attend(lp, s1);
  assert.equal((await record(lp, s1, FAIL)).status, 200);
  const retake = byOrder(await getPath(lp), 1, 2);
  await attend(lp, retake);
  assert.equal((await record(lp, retake, FAIL)).status, 200);
  return { lp, retake };
}

describe("A-04 giới hạn đề xuất buổi bổ sung", () => {
  before(() => usePeople("limit"));

  it("giá không vượt giá 1 buổi của mentor; tối đa 2 buổi bổ sung mỗi lộ trình", async () => {
    const { lp, retake } = await failedTwice();
    const tooHigh = await propose(lp, retake, { price: 300_001 });
    assert.equal(tooHigh.status, 400);
    assert.match(tooHigh.error, /300\.000/);
    const first = await propose(lp, retake, { price: 300_000 });
    assert.equal(first.status, 201, first.error);

    // Buổi bổ sung 1: coi như đã trả tiền, học và vẫn trượt → được đề xuất buổi 2.
    const extra1 = byOrder(first.learningPath, 1, 3);
    await models.LearningPathSession.updateOne({ _id: extra1.id }, { $set: { status: "planned" } });
    await attend(lp, extra1);
    assert.equal((await record(lp, extra1, FAIL)).status, 200);
    const second = await propose(lp, extra1, { price: 200_000 });
    assert.equal(second.status, 201, second.error);

    const extra2 = byOrder(second.learningPath, 1, 4);
    await models.LearningPathSession.updateOne({ _id: extra2.id }, { $set: { status: "planned" } });
    await attend(lp, extra2);
    assert.equal((await record(lp, extra2, FAIL)).status, 200);
    const third = await propose(lp, extra2, { price: 100_000 });
    assert.equal(third.status, 409);
    assert.match(third.error, /tối đa 2 buổi bổ sung/);
  });
});

describe("A-04 thanh toán buổi bổ sung", () => {
  before(() => usePeople("pay"));

  it("ứng viên lấy mã CK, SePay khớp đúng số tiền → buổi mở đặt lịch; doanh thu lộ trình tính phí của buổi", async () => {
    const { lp, retake } = await failedTwice();
    const extra = byOrder((await propose(lp, retake, { price: 250_000 })).learningPath, 1, 3);

    assert.equal((await api(mentor.user, `/${lp.id}/sessions/${extra.id}/checkout`, "POST")).status, 403, "mentor không thanh toán hộ");
    const checkout = await api(mentee, `/${lp.id}/sessions/${extra.id}/checkout`, "POST");
    assert.equal(checkout.status, 200, checkout.error);
    assert.equal(checkout.payment.amount, 250_000);
    assert.match(checkout.payment.orderRef, /^PI/);
    const again = await api(mentee, `/${lp.id}/sessions/${extra.id}/checkout`, "POST");
    assert.equal(again.payment.orderRef, checkout.payment.orderRef, "gọi lại trả đúng mã cũ");

    const submitted = await api(mentee, `/${lp.id}/sessions/${extra.id}/submit-transfer`, "PATCH");
    assert.equal(submitted.status, 200, submitted.error);
    assert.equal(submitted.payment.status, "submitted");

    await webhook(checkout.payment.orderRef, 100_000);
    assert.equal((await models.LearningPathSession.findById(extra.id).lean()).status, "pending_payment", "sai số tiền thì không khớp");
    await webhook(checkout.payment.orderRef, 250_000);
    const saved = await models.LearningPathSession.findById(extra.id).lean();
    assert.equal(saved.status, "planned");
    assert.ok(saved.paidAt);
    const pay = await models.Payment.findOne({ referenceId: extra.id }).lean();
    assert.equal(pay.status, "success");
    assert.equal(pay.type, "learning_path");
    assert.equal(pay.referenceModel, "LearningPathSession");

    const path = await getPath(lp);
    assert.equal(byOrder(path, 1, 3).canSchedule, true);
    assert.equal(byOrder(path, 1, 3).paidAt !== null, true);

    const status = await fetch(`${http.baseUrl}/api/payments/transfer-status?orderRef=${checkout.payment.orderRef}`, {
      headers: { Authorization: `Bearer ${mintAccessToken(mentee._id)}` },
    }).then((r) => r.json());
    assert.equal(status.redirectTo, `/learning-paths/${lp.id}`);

    const { learningPathRevenueRows } = await import("../services/revenueAnalyticsService.js");
    const [row] = await learningPathRevenueRows([pay]);
    assert.equal(row.gross, 250_000);
    const pathRow = await models.LearningPath.findById(lp.id).lean();
    assert.equal(row.fee, Math.round(250_000 * pathRow.platformFeeRate));
  });

  it("Admin huỷ lộ trình: buổi bổ sung đã trả mà chưa học được hoàn 100%", async () => {
    const { lp, retake } = await failedTwice();
    const extra = byOrder((await propose(lp, retake, { price: 200_000 })).learningPath, 1, 3);
    const checkout = await api(mentee, `/${lp.id}/sessions/${extra.id}/checkout`, "POST");
    await webhook(checkout.payment.orderRef, 200_000);
    await models.Payment.updateOne({ type: "learning_path", referenceId: lp.id }, { $set: { status: "success" } }, { upsert: false });
    if (!(await models.Payment.exists({ type: "learning_path", referenceId: lp.id }))) {
      await models.Payment.create({ userId: mentee._id, type: "learning_path", referenceModel: "LearningPath", referenceId: lp.id, amount: TOTAL, provider: "transfer", providerRef: `PI-LP-${lp.id}`, status: "success", paidAt: new Date() });
    }
    const { cancelLearningPathByAdmin, previewLearningPathCancel } = await import("../services/learningPathCancelService.js");
    const preview = await previewLearningPathCancel(lp.id);
    assert.equal(preview.preview.supplementaryRefund, 200_000);
    const res = await cancelLearningPathByAdmin(lp.id, { reason: "Ứng viên khiếu nại mentor" });
    assert.equal(res.ok, true, res.error);
    assert.equal(res.supplementaryRefund, 200_000);
    const pay = await models.Payment.findOne({ referenceId: extra.id }).lean();
    assert.equal(pay.status, "refund_pending");
    assert.equal(pay.refundAmount, 200_000);
  });
});

describe("A-04 khiếu nại buổi bổ sung", () => {
  before(() => usePeople("dispute"));

  it("ứng viên gửi khiếu nại → Report cho Admin, báo mentor; gửi lần hai bị chặn", async () => {
    const { lp, retake } = await failedTwice();
    const extra = byOrder((await propose(lp, retake, { price: 250_000 })).learningPath, 1, 3);
    assert.equal((await api(mentee, `/${lp.id}/sessions/${extra.id}/supplementary/dispute`, "POST", { reason: "ngắn" })).status, 400);
    const res = await api(mentee, `/${lp.id}/sessions/${extra.id}/supplementary/dispute`, "POST", { reason: "Mentor chấm trượt dù tôi làm đúng yêu cầu buổi học." });
    assert.equal(res.status, 201, res.error);
    assert.equal(byOrder(res.learningPath, 1, 3).disputed, true);
    const report = await models.Report.findById(res.reportId).lean();
    assert.equal(report.targetType, "mentor");
    assert.equal(String(report.targetId), String(mentor.doc._id));
    assert.match(report.description, /buổi bổ sung/);
    assert.ok(await models.Notification.exists({ userId: mentor.user._id, title: /khiếu nại/ }));
    const twice = await api(mentee, `/${lp.id}/sessions/${extra.id}/supplementary/dispute`, "POST", { reason: "Gửi lại khiếu nại lần nữa cho chắc." });
    assert.equal(twice.status, 409);
  });
});
