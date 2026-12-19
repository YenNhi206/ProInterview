/**
 * Rà soát luồng lộ trình (19/12/2026): các lỗ hổng làm kẹt tiền hoặc kẹt người.
 *   1. Admin xử lý khiếu nại buổi bổ sung (miễn phí / giữ đề xuất).
 *   2. Admin hủy lộ trình thì hủy luôn giao dịch CK buổi bổ sung đang chờ (chặn khi mentee đã báo chuyển).
 *   3. Mentor không ghi kết quả buổi đã dạy: nhắc sau 24 giờ, báo Admin sau 72 giờ.
 *   4. Lộ trình xong / bị Admin hủy thì nhu cầu mentor đóng.
 *   5. `revision_requested` nhắc mentor sau 48 giờ, tự hủy sau 7 ngày.
 *   6. Mentee xin dừng lộ trình; Admin từ chối hoặc hủy.
 *   7. Mentor ghi "mentee vắng mặt" → chưa đạt, theo luật học lại.
 *   8. Mentee không hủy buổi lộ trình khi còn dưới 12 giờ.
 *   9. Khiếu nại buổi bổ sung không chặn báo cáo mentor chuyện khác.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, http, models, mrService, admin, mentee, mentor, seq = 0;
let followUp, expiry, reportsService;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const files = { cv: [{ originalname: "cv.pdf", buffer: Buffer.from("cv") }], jd: [{ originalname: "jd.txt", buffer: Buffer.from("jd") }] };
const requestFields = { position: "Data Analyst", description: "Muốn có lộ trình luyện phỏng vấn Data Analyst trong 1 tháng.", sessionType: "mock_interview" };
const offerBody = { message: "Tôi sẽ đánh giá năng lực SQL, phân tích và đề xuất lộ trình phù hợp.", availability: "Tối thứ 4" };
const SESSIONS = [
  { title: "SQL và phân tích dữ liệu", objectives: ["Viết truy vấn JOIN"], shrmKeys: ["communication"] },
  { title: "Trình bày insight", objectives: [], shrmKeys: ["communication"] },
];
const TOTAL = 600_000;

const pad = (n) => String(n).padStart(2, "0");
const ddmmyyyy = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
function slot(daysFromNow = 3) {
  seq += 1;
  const d = new Date(Date.now() + 86400000 + daysFromNow * 60_000 + seq * 2 * HOUR);
  return { date: ddmmyyyy(d), timeSlot: hhmm(d) };
}
const actor = (user) => mrService.requestActor(String(user._id));

async function call(user, path, method = "GET", body) {
  const res = await fetch(`${http.baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}
const api = (user, path, method, body) => call(user, `/api/learning-paths${path}`, method, body);
const getPath = async (lp) => (await api(mentee, `/${lp.id}`)).learningPath;
const byOrder = (path, order, attempt = 1) => path.sessions.find((s) => s.order === order && s.attempt === attempt);

async function attend(lp, session, completedAt = new Date()) {
  const res = await api(mentee, `/${lp.id}/sessions/${session.id}/schedule`, "POST", slot());
  assert.equal(res.status, 201, res.error);
  await models.Booking.updateOne({ _id: res.booking.id }, { $set: { status: "completed", completedAt } });
  return res.booking;
}

const PASS = { outcome: "passed", feedback: { summary: "Trả lời rõ ràng, có số liệu cụ thể.", strengths: ["Cấu trúc STAR tốt"] } };
const FAIL = { outcome: "not_passed", feedback: { summary: "Còn thiếu ví dụ cụ thể cho phần JOIN.", improvements: ["Luyện thêm truy vấn nhiều bảng"] } };
const record = (lp, session, body) => api(mentor.user, `/${lp.id}/sessions/${session.id}/outcome`, "PATCH", body);

async function proposedPath() {
  const request = await mrService.createRequest(await actor(mentee), requestFields, files);
  const offered = await mrService.sendOffer(await actor(mentor.user), String(request._id), offerBody);
  await mrService.selectOffer(await actor(mentee), String(request._id), String(offered.offers[0]._id));
  const assessed = await mrService.acceptAssessment(await actor(mentor.user), String(request._id), slot(1));
  await models.Booking.updateOne({ _id: assessed.assessmentBookingId }, { $set: { status: "completed" } });
  const lp = (await api(mentor.user, "", "POST", { mentorshipRequestId: String(request._id), goal: "Đậu Data Analyst", totalAmount: TOTAL, sessions: SESSIONS })).learningPath;
  assert.equal((await api(mentor.user, `/${lp.id}/propose`, "POST")).status, 200);
  return { lp, requestId: String(request._id) };
}

async function activePath() {
  const { lp, requestId } = await proposedPath();
  assert.equal((await api(mentee, `/${lp.id}/accept`, "POST", {})).status, 200);
  await models.LearningPath.updateOne({ _id: lp.id }, { $set: { status: "active", paidAt: new Date() } });
  await models.Payment.create({
    userId: mentee._id, type: "learning_path", provider: "transfer", referenceModel: "LearningPath", referenceId: lp.id,
    amount: TOTAL, status: "success", providerRef: `PIFIX${String(++seq).padStart(6, "0")}`, paidAt: new Date(),
  });
  return { lp: await getPath(lp), requestId };
}

/** Buổi 1 trượt 2 lần, mentor đề xuất buổi bổ sung 200.000đ (chờ thanh toán). */
async function pathWithSupplementary() {
  const { lp, requestId } = await activePath();
  const s1 = byOrder(lp, 1);
  await attend(lp, s1);
  assert.equal((await record(lp, s1, FAIL)).status, 200);
  const retake = byOrder(await getPath(lp), 1, 2);
  await attend(lp, retake);
  assert.equal((await record(lp, retake, FAIL)).status, 200);
  const proposed = await api(mentor.user, `/${lp.id}/sessions/${retake.id}/supplementary`, "POST", { price: 200_000 });
  assert.equal(proposed.status, 201, proposed.error);
  return { lp: await getPath(lp), extra: byOrder(proposed.learningPath, 1, 3), requestId };
}

async function createMentor(tag) {
  const user = await models.User.create({ name: `Mentor FIX ${tag}`, email: `fix-mentor-${tag}@test.local`, role: "mentor" });
  const doc = await models.Mentor.findOneAndUpdate(
    { userId: user._id },
    { $set: { userId: user._id, name: `Mentor FIX ${tag}`, title: "Data Lead", publicId: `fix-mentor-${tag}`, isActive: true, isVerified: true, available: true, pricePerHour: 300000, pricing: { platformFeeRate: 0.2 }, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price: 300000 }] } },
    { upsert: true, returnDocument: "after" },
  );
  return { user, doc };
}

/** Mỗi nhóm một bộ tài khoản: router giới hạn 60 thao tác/giờ mỗi tài khoản. */
async function usePeople(tag) {
  mentee = await models.User.create({ name: `Mentee FIX ${tag}`, email: `fix-mentee-${tag}@test.local`, role: "customer", isEmailVerified: true });
  mentor = await createMentor(tag);
}

before(async () => {
  harness = await startMongoHarness();
  models = { ...(await import("../models/index.js")), ...(await import("../models/MentorshipRequest.js")), ...(await import("../models/Report.js")) };
  mrService = await import("../services/mentorshipRequestsService.js");
  followUp = await import("../services/learningPathFollowUpService.js");
  expiry = await import("../services/learningPathExpiryService.js");
  reportsService = await import("../services/reportsService.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  admin = await models.User.create({ name: "Admin FIX", email: "fix-admin@test.local", role: "admin" });
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  if (http) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const resolveDispute = (lp, session, body) => call(admin, `/api/admin/learning-paths/${lp.id}/sessions/${session.id}/dispute/resolve`, "POST", body);
const dispute = (lp, session) => api(mentee, `/${lp.id}/sessions/${session.id}/supplementary/dispute`, "POST", { reason: "Mentor chấm chưa đạt không đúng, tôi đã trả lời đủ." });

describe("Khiếu nại buổi bổ sung: Admin xử lý", () => {
  before(() => usePeople("dispute"));

  it("miễn phí: buổi mở đặt lịch, giá 0đ, giao dịch chờ bị hủy, báo cáo đóng; xử lý lần hai bị chặn", async () => {
    const { lp, extra } = await pathWithSupplementary();
    const checkout = await api(mentee, `/${lp.id}/sessions/${extra.id}/checkout`, "POST");
    assert.equal(checkout.status, 200, checkout.error);
    assert.equal((await dispute(lp, extra)).status, 201);

    // Mục 9: khiếu nại không tính là "báo cáo mentor đang mở".
    const eligibility = await reportsService.mentorReportEligibility(String(mentee._id), String(mentor.doc._id));
    assert.equal(eligibility.canReport, true, eligibility.reason);

    const items = (await call(admin, "/api/admin/learning-paths/attention")).items;
    assert.ok(items.some((i) => i.kind === "supplementary_dispute" && i.session.id === extra.id && /không đúng/.test(i.reason)));

    assert.equal((await resolveDispute(lp, extra, { decision: "waive", note: "ok" })).status, 400, "ghi chú quá ngắn");
    const res = await resolveDispute(lp, extra, { decision: "waive", note: "Mentee trả lời đạt yêu cầu buổi học lại." });
    assert.equal(res.status, 200, res.error);
    const after = byOrder(res.learningPath, 1, 3);
    assert.equal(after.status, "planned");
    assert.equal(after.shareAmount, 0);
    assert.equal(after.disputeResolution, "waived");
    assert.equal(after.canSchedule, true);

    const payment = await models.Payment.findOne({ referenceId: extra.id }).lean();
    assert.equal(payment.status, "cancelled");
    const session = await models.LearningPathSession.findById(extra.id).lean();
    const report = await models.Report.findById(session.disputeReportId).lean();
    assert.equal(report.status, "resolved");

    assert.equal((await resolveDispute(lp, extra, { decision: "keep", note: "Thử xử lý lại lần nữa." })).status, 409);
    const itemsAfter = (await call(admin, "/api/admin/learning-paths/attention")).items;
    assert.ok(!itemsAfter.some((i) => i.kind === "supplementary_dispute" && i.session.id === extra.id));
  });

  it("giữ đề xuất: buổi vẫn chờ thanh toán, mentee thanh toán được", async () => {
    const { lp, extra } = await pathWithSupplementary();
    assert.equal((await dispute(lp, extra)).status, 201);
    const res = await resolveDispute(lp, extra, { decision: "keep", note: "Mentor chấm đúng theo tiêu chí." });
    assert.equal(res.status, 200, res.error);
    const after = byOrder(res.learningPath, 1, 3);
    assert.equal(after.status, "pending_payment");
    assert.equal(after.shareAmount, 200_000);
    assert.equal(after.disputeResolution, "kept");
    assert.equal((await api(mentee, `/${lp.id}/sessions/${extra.id}/checkout`, "POST")).status, 200);
  });
});

describe("Admin hủy lộ trình: giao dịch buổi bổ sung đang chờ và nhu cầu mentor", () => {
  before(() => usePeople("cancel"));

  it("hủy giao dịch CK buổi bổ sung còn chờ và đóng nhu cầu", async () => {
    const { lp, extra, requestId } = await pathWithSupplementary();
    assert.equal((await api(mentee, `/${lp.id}/sessions/${extra.id}/checkout`, "POST")).status, 200);
    const res = await call(admin, `/api/admin/learning-paths/${lp.id}/cancel`, "POST", { reason: "Mentee dừng học vì lý do cá nhân." });
    assert.equal(res.status, 200, res.error);
    assert.equal((await models.Payment.findOne({ referenceId: extra.id }).lean()).status, "cancelled");
    assert.equal((await models.MentorshipRequest.findById(requestId).lean()).status, "closed");
  });

  it("chặn hủy khi mentee đã báo chuyển khoản buổi bổ sung", async () => {
    const { lp, extra } = await pathWithSupplementary();
    assert.equal((await api(mentee, `/${lp.id}/sessions/${extra.id}/checkout`, "POST")).status, 200);
    assert.equal((await api(mentee, `/${lp.id}/sessions/${extra.id}/submit-transfer`, "PATCH")).status, 200);
    const preview = await call(admin, `/api/admin/learning-paths/${lp.id}/cancel-preview`);
    assert.equal(preview.preview.supplementaryTransferSubmitted, true);
    const res = await call(admin, `/api/admin/learning-paths/${lp.id}/cancel`, "POST", { reason: "Mentee dừng học vì lý do cá nhân." });
    assert.equal(res.status, 409);
    assert.match(res.error, /báo chuyển khoản buổi bổ sung/);
    assert.equal((await models.LearningPath.findById(lp.id).lean()).status, "active");
  });
});

describe("Lộ trình hoàn thành thì nhu cầu mentor đóng", () => {
  before(() => usePeople("complete"));

  it("buổi cuối đạt → lộ trình completed, nhu cầu closed", async () => {
    const { lp, requestId } = await activePath();
    for (const order of [1, 2]) {
      const s = byOrder(await getPath(lp), order);
      await attend(lp, s);
      assert.equal((await record(lp, s, PASS)).status, 200);
    }
    assert.equal((await getPath(lp)).status, "completed");
    assert.equal((await models.MentorshipRequest.findById(requestId).lean()).status, "closed");
  });
});

describe("Mentor ghi mentee vắng mặt", () => {
  before(() => usePeople("absent"));

  it("chưa đạt, mở buổi học lại 0đ, không cần nhận xét", async () => {
    const { lp } = await activePath();
    const s1 = byOrder(lp, 1);
    await attend(lp, s1);
    const res = await record(lp, s1, { candidateAbsent: true, outcome: "passed" });
    assert.equal(res.status, 200, res.error);
    assert.equal(res.nextStep, "free_retake");
    const done = byOrder(res.learningPath, 1);
    assert.equal(done.outcome, "not_passed");
    assert.equal(done.candidateAbsent, true);
    assert.match(done.feedback.summary, /vắng mặt/);
    assert.equal(byOrder(res.learningPath, 1, 2).shareAmount, 0);
  });
});

describe("Mentor không ghi kết quả / không đề xuất buổi bổ sung", () => {
  before(() => usePeople("followup"));

  it("nhắc mentor sau 24 giờ, báo Admin sau 72 giờ, hiện ở tab Cần xử lý", async () => {
    const { lp } = await activePath();
    const s1 = byOrder(lp, 1);
    const booking = await attend(lp, s1, new Date(Date.now() - 2 * HOUR));

    const early = await followUp.sweepLearningPathFollowUps();
    assert.equal((await models.LearningPathSession.findById(s1.id).lean()).mentorReminderSentAt, null, "chưa đủ 24 giờ");
    assert.equal(early.escalated >= 0, true);

    await models.Booking.updateOne({ _id: booking.id }, { $set: { completedAt: new Date(Date.now() - 30 * HOUR) } });
    await followUp.sweepLearningPathFollowUps();
    const reminded = await models.LearningPathSession.findById(s1.id).lean();
    assert.ok(reminded.mentorReminderSentAt);
    assert.equal(reminded.adminEscalatedAt, null);
    const note = await models.Notification.findOne({ userId: mentor.user._id, type: "learning_path_reminder", "metadata.learningPathSessionId": s1.id }).lean();
    assert.ok(note, "mentor nhận nhắc ghi kết quả");

    await models.Booking.updateOne({ _id: booking.id }, { $set: { completedAt: new Date(Date.now() - 80 * HOUR) } });
    await followUp.sweepLearningPathFollowUps();
    assert.ok((await models.LearningPathSession.findById(s1.id).lean()).adminEscalatedAt);
    assert.ok(await models.Notification.exists({ userId: admin._id, "metadata.learningPathId": lp.id }));
    const items = (await call(admin, "/api/admin/learning-paths/attention")).items;
    assert.ok(items.some((i) => i.kind === "mentor_stalled" && i.learningPathId === lp.id));

    // Gọi lại không gửi trùng.
    const again = await followUp.sweepLearningPathFollowUps();
    assert.equal(again.reminded + again.escalated, 0);
  });
});

describe("Lộ trình chờ mentor sửa (revision_requested)", () => {
  before(() => usePeople("revision"));

  it("nhắc mentor sau 48 giờ, tự hủy và đóng nhu cầu sau 7 ngày", async () => {
    const { lp, requestId } = await proposedPath();
    assert.equal((await api(mentee, `/${lp.id}/request-revision`, "POST", { note: "Thêm buổi về SQL nâng cao giúp tôi." })).status, 200);
    assert.ok((await models.LearningPath.findById(lp.id).lean()).revisionRequestedAt);

    await models.LearningPath.updateOne({ _id: lp.id }, { $set: { revisionRequestedAt: new Date(Date.now() - 50 * HOUR) } });
    await expiry.sweepWaitingLearningPaths();
    assert.ok(await models.Notification.exists({ userId: mentor.user._id, type: "learning_path_reminder", "metadata.learningPathId": lp.id }));
    assert.equal((await models.LearningPath.findById(lp.id).lean()).status, "revision_requested");

    await models.LearningPath.updateOne({ _id: lp.id }, { $set: { revisionRequestedAt: new Date(Date.now() - 8 * DAY) } });
    await expiry.sweepWaitingLearningPaths();
    const path = await models.LearningPath.findById(lp.id).lean();
    assert.equal(path.status, "cancelled");
    assert.match(path.cancelReason, /mentor không gửi lại/);
    assert.equal((await models.MentorshipRequest.findById(requestId).lean()).status, "closed");
  });
});

describe("Mentee xin dừng lộ trình", () => {
  before(() => usePeople("request"));

  it("xem trước tiền hoàn, gửi yêu cầu, Admin từ chối rồi hủy", async () => {
    const { lp } = await activePath();
    const preview = await api(mentee, `/${lp.id}/cancel-preview`);
    assert.equal(preview.status, 200, preview.error);
    assert.equal(preview.preview.refundAmount, TOTAL);

    assert.equal((await api(mentee, `/${lp.id}/cancel-request`, "POST", { reason: "ngắn" })).status, 400);
    const sent = await api(mentee, `/${lp.id}/cancel-request`, "POST", { reason: "Tôi đã nhận việc ở công ty khác, không cần học tiếp." });
    assert.equal(sent.status, 201, sent.error);
    assert.ok(sent.learningPath.cancelRequest.requestedAt);
    assert.equal((await api(mentee, `/${lp.id}/cancel-request`, "POST", { reason: "Gửi lại lần nữa cho chắc chắn." })).status, 409);
    assert.equal((await api(mentor.user, `/${lp.id}/cancel-request`, "POST", { reason: "Mentor không gửi thay được." })).status, 403);

    let items = (await call(admin, "/api/admin/learning-paths/attention")).items;
    assert.ok(items.some((i) => i.kind === "cancel_request" && i.learningPathId === lp.id));
    assert.ok(await models.Notification.exists({ userId: admin._id, "metadata.learningPathId": lp.id }));

    const rejected = await call(admin, `/api/admin/learning-paths/${lp.id}/cancel-request/reject`, "POST", { note: "Đã có buổi đặt trước, học nốt." });
    assert.equal(rejected.status, 200, rejected.error);
    const afterReject = await getPath(lp);
    assert.ok(afterReject.cancelRequest.rejectedAt);
    assert.equal(afterReject.status, "active");
    items = (await call(admin, "/api/admin/learning-paths/attention")).items;
    assert.ok(!items.some((i) => i.kind === "cancel_request" && i.learningPathId === lp.id));

    // Gửi lại sau khi bị từ chối, Admin hủy.
    assert.equal((await api(mentee, `/${lp.id}/cancel-request`, "POST", { reason: "Vẫn muốn dừng, đã trao đổi với mentor." })).status, 201);
    assert.equal((await call(admin, `/api/admin/learning-paths/${lp.id}/cancel`, "POST", { reason: "Đồng ý yêu cầu dừng của mentee." })).status, 200);
    assert.equal((await getPath(lp)).status, "cancelled");
  });
});

describe("Mentee hủy buổi lộ trình sát giờ", () => {
  before(() => usePeople("late"));

  it("còn dưới 12 giờ thì không hủy được; còn hơn 12 giờ thì hủy được, buổi mở lại", async () => {
    const { lp } = await activePath();
    const s1 = byOrder(lp, 1);
    const res = await api(mentee, `/${lp.id}/sessions/${s1.id}/schedule`, "POST", slot());
    assert.equal(res.status, 201, res.error);
    const soon = new Date(Date.now() + 5 * HOUR);
    await models.Booking.updateOne({ _id: res.booking.id }, { $set: { date: ddmmyyyy(soon), timeSlot: hhmm(soon) } });

    const blocked = await call(mentee, `/api/bookings/${res.booking.id}`, "DELETE", { reason: "Bận đột xuất" });
    assert.equal(blocked.status, 409);
    assert.match(blocked.error, /12 giờ/);

    const later = new Date(Date.now() + 20 * HOUR);
    await models.Booking.updateOne({ _id: res.booking.id }, { $set: { date: ddmmyyyy(later), timeSlot: hhmm(later) } });
    const ok = await call(mentee, `/api/bookings/${res.booking.id}`, "DELETE", { reason: "Bận đột xuất" });
    assert.equal(ok.status, 200, ok.error);
    assert.equal(byOrder(await getPath(lp), 1).status, "planned");
  });
});
