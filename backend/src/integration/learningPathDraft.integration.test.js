/**
 * LP-07: API Mentor tạo / sửa bản nháp lộ trình và gửi đề xuất (draft → proposed),
 * kể cả các trường hợp bị chặn: chưa có buổi, chưa có giá, buổi đánh giá 0đ chưa completed.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import { resetAssessmentQuota } from "../test_helpers/assessmentQuota.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, http, models, mrService, mentee, mentors, seq = 0;

const files = { cv: [{ originalname: "cv.pdf", buffer: Buffer.from("cv") }], jd: [{ originalname: "jd.txt", buffer: Buffer.from("jd") }] };
const requestFields = { position: "Backend Developer", description: "Cần đánh giá năng lực Node.js và lộ trình luyện phỏng vấn.", sessionType: "mock_interview" };
const offerBody = { message: "Tôi đánh giá năng lực Node.js và đề xuất lộ trình phù hợp.", availability: "Tối thứ 3" };
const SESSIONS = [
  { title: "Kể chuyện dự án theo STAR", objectives: ["Trình bày 2 dự án"], shrmKeys: ["communication"] },
  { title: "Thiết kế API REST", objectives: ["Phân tích yêu cầu", "Xử lý lỗi"], shrmKeys: ["problem_solving", "technical_learning"] },
  { title: "Phỏng vấn thử tổng hợp", objectives: [], shrmKeys: [] },
];

const pad = (n) => String(n).padStart(2, "0");
function slot(daysFromNow) {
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

/** Yêu cầu đã chọn mentors[0]; `assessment`: "none" | "confirmed" | "completed". */
async function requestReady(assessment = "completed") {
  const request = await mrService.createRequest(await actor(mentee), requestFields, files);
  const offered = await mrService.sendOffer(await actor(mentors[0].user), String(request._id), offerBody);
  let row = await mrService.selectOffer(await actor(mentee), String(request._id), String(offered.offers[0]._id));
  if (assessment !== "none") {
    await resetAssessmentQuota(mentee._id); // LP-06: một mentee dựng nhiều buổi 0đ trong file test
    row = await mrService.acceptAssessment(await actor(mentors[0].user), String(request._id), slot(2));
    if (assessment === "completed") await models.Booking.updateOne({ _id: row.assessmentBookingId }, { $set: { status: "completed", completedAt: new Date() } });
  }
  return row;
}

before(async () => {
  harness = await startMongoHarness();
  models = { ...(await import("../models/index.js")), ...(await import("../models/MentorshipRequest.js")) };
  mrService = await import("../services/mentorshipRequestsService.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  mentee = await models.User.create({ name: "Mentee LP07", email: "lp07-mentee@test.local", role: "customer" });
  mentors = [];
  for (let i = 0; i < 2; i += 1) {
    const user = await models.User.create({ name: `Mentor LP07 ${i}`, email: `lp07-mentor-${i}@test.local`, role: "mentor" });
    const mentor = await models.Mentor.findOneAndUpdate(
      { userId: user._id },
      { $set: { userId: user._id, name: `Mentor LP07 ${i}`, title: "Senior Engineer", publicId: `lp07-mentor-${i}`, isActive: true, isVerified: true, available: true, pricePerHour: 300000, "pricing.platformFeeRate": 0.25, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price: 300000 }] } },
      { upsert: true, returnDocument: "after" },
    );
    mentors.push({ user, mentor });
  }
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  if (http) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("Mentor soạn và gửi lộ trình: draft → proposed (LP-07)", () => {
  it("tạo bản nháp 3 buổi, sửa, gửi đề xuất; request → path_proposed; mentee nhận thông báo và xem được", async () => {
    const request = await requestReady("completed");
    const created = await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id), goal: "Đậu vòng phỏng vấn Backend", totalAmount: 900_000, sessions: SESSIONS });
    assert.equal(created.status, 201, created.error);
    const lp = created.learningPath;
    assert.equal(lp.status, "draft");
    assert.equal(lp.candidateId, String(mentee._id));
    assert.equal(lp.assessmentBookingId, String(request.assessmentBookingId));
    assert.deepEqual(lp.sessions.map((s) => s.order), [1, 2, 3]);
    assert.deepEqual(lp.sessions[1].shrmKeys, ["problem_solving", "technical_learning"]);

    // Mentee chưa thấy bản nháp.
    assert.equal((await api(mentee, `/${lp.id}`)).status, 404);
    assert.equal((await api(mentee, "")).learningPaths.length, 0);

    const edited = await api(mentors[0].user, `/${lp.id}`, "PATCH", { totalAmount: 1_000_000, sessions: [...SESSIONS, { title: "Ôn tập và phản hồi", objectives: [], shrmKeys: ["adaptability"] }] });
    assert.equal(edited.status, 200, edited.error);
    assert.equal(edited.learningPath.totalAmount, 1_000_000);
    assert.equal(edited.learningPath.sessions.length, 4);
    assert.equal(await models.LearningPathSession.countDocuments({ pathId: lp.id }), 4, "sửa buổi thay toàn bộ, không nhân đôi");

    const proposed = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(proposed.status, 200, proposed.error);
    assert.equal(proposed.learningPath.status, "proposed");
    assert.equal(proposed.learningPath.version, 1);
    assert.equal(proposed.learningPath.platformFeeRate, 0.25, "chụp tỉ lệ phí của Mentor lúc gửi (quyết định 4)");
    assert.ok(proposed.learningPath.proposedAt);

    assert.equal((await models.MentorshipRequest.findById(request._id).lean()).status, "path_proposed");
    assert.equal(await models.Notification.countDocuments({ userId: mentee._id, type: "learning_path_proposed", "metadata.learningPathId": lp.id }), 1);

    const seen = await api(mentee, `/${lp.id}`);
    assert.equal(seen.status, 200, seen.error);
    assert.equal(seen.learningPath.sessions.length, 4);
    assert.equal((await api(mentee, "")).learningPaths.length, 1);
  });
});

describe("Các trường hợp bị chặn (LP-07)", () => {
  it("gửi đề xuất bị chặn khi: chưa có buổi, chưa có giá, buổi 0đ chưa completed; mentee và mentor khác không gửi được", async () => {
    const request = await requestReady("confirmed");
    const lp = (await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id) })).learningPath;
    assert.equal(lp.status, "draft");

    let res = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(res.status, 400);
    assert.match(res.error, /ít nhất 1 buổi/);

    await api(mentors[0].user, `/${lp.id}`, "PATCH", { sessions: SESSIONS.slice(0, 1) });
    res = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(res.status, 400);
    assert.match(res.error, /giá trọn gói/);

    await api(mentors[0].user, `/${lp.id}`, "PATCH", { totalAmount: 500_000 });
    res = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(res.status, 400);
    assert.match(res.error, /buổi đánh giá 0đ/);

    assert.equal((await api(mentee, `/${lp.id}/propose`, "POST")).status, 403);
    assert.equal((await api(mentors[1].user, `/${lp.id}/propose`, "POST")).status, 404);
    assert.equal((await models.LearningPath.findById(lp.id).lean()).status, "draft");
    assert.equal((await models.MentorshipRequest.findById(request._id).lean()).status, "assessing");

    await models.Booking.updateOne({ _id: request.assessmentBookingId }, { $set: { status: "completed" } });
    res = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(res.status, 200, res.error);
    assert.equal((await api(mentors[0].user, `/${lp.id}/propose`, "POST")).status, 409, "gửi lần hai khi đang chờ phản hồi");
    assert.equal((await api(mentors[0].user, `/${lp.id}`, "PATCH", { goal: "Đổi sau khi gửi" })).status, 409, "không sửa khi đã gửi");
  });

  it("buổi 0đ bị hủy (không completed) thì vẫn không gửi được", async () => {
    const request = await requestReady("confirmed");
    await models.Booking.updateOne({ _id: request.assessmentBookingId }, { $set: { status: "cancelled", cancelledBy: "user" } });
    const lp = (await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id), totalAmount: 600_000, sessions: SESSIONS })).learningPath;
    const res = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(res.status, 400);
    assert.match(res.error, /buổi đánh giá 0đ/);
  });

  it("tạo bản nháp bị chặn: mentor không được chọn, mentee, yêu cầu chưa chọn mentor, tạo trùng, dữ liệu sai", async () => {
    const request = await requestReady("none");
    const id = String(request._id);
    assert.equal((await api(mentors[1].user, "", "POST", { mentorshipRequestId: id })).status, 404);
    assert.equal((await api(mentee, "", "POST", { mentorshipRequestId: id })).status, 403);

    const open = await mrService.createRequest(await actor(mentee), requestFields, files);
    assert.equal((await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(open._id) })).status, 404);

    const bad = await api(mentors[0].user, "", "POST", { mentorshipRequestId: id, sessions: Array.from({ length: 13 }, (_, i) => ({ title: `Buổi ${i + 1}` })) });
    assert.equal(bad.status, 400);
    assert.match(bad.error, /chưa hợp lệ/);
    assert.equal((await api(mentors[0].user, "", "POST", { mentorshipRequestId: id, sessions: [{ title: "Buổi 1", shrmKeys: ["Có dấu cách"] }] })).status, 400);
    // LP-01: key đúng dạng nhưng không có trong bộ tiêu chí (danh sách tạm cũ của LP-20) → 400
    for (const k of ["critical_thinking", "technical_knowledge", "decision_making", "planning_organizing", "initiative", "relationship_management"]) {
      const res = await api(mentors[0].user, "", "POST", { mentorshipRequestId: id, sessions: [{ title: "Buổi 1", shrmKeys: [k] }] });
      assert.equal(res.status, 400, k);
      assert.match(res.error, /mã năng lực/);
    }
    assert.equal((await api(mentors[0].user, "", "POST", { mentorshipRequestId: id, totalAmount: 1000.5 })).status, 400);

    assert.equal((await api(mentors[0].user, "", "POST", { mentorshipRequestId: id })).status, 201);
    assert.equal((await api(mentors[0].user, "", "POST", { mentorshipRequestId: id })).status, 409, "mỗi yêu cầu 1 lộ trình chưa hủy");
    await models.MentorshipRequest.updateOne({ _id: open._id }, { $set: { status: "closed" } });
  });
});

describe("Dữ liệu cho trình soạn lộ trình (LP-20)", () => {
  it("DTO lộ trình có tên mentee, thông tin yêu cầu, buổi 0đ; request DTO trỏ tới lộ trình (mentee không thấy bản nháp)", async () => {
    const request = await requestReady("completed");
    const lp = (await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id), totalAmount: 700_000, sessions: SESSIONS })).learningPath;
    assert.equal(lp.candidate.name, "Mentee LP07");
    assert.equal(lp.request.position, requestFields.position);
    assert.equal(lp.request.cvName, "cv.pdf");
    assert.equal(lp.assessment.status, "completed");

    const forMentor = await mrService.requestDTO(await mrService.loadRequest(String(request._id)), await actor(mentors[0].user));
    assert.deepEqual(forMentor.learningPath, { id: lp.id, status: "draft" });
    const forMentee = await mrService.requestDTO(await mrService.loadRequest(String(request._id)), await actor(mentee));
    assert.equal(forMentee.learningPath, null, "mentee không biết có bản nháp");

    await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    const afterPropose = await mrService.requestDTO(await mrService.loadRequest(String(request._id)), await actor(mentee));
    assert.deepEqual(afterPropose.learningPath, { id: lp.id, status: "proposed" });
  });
});

describe("Gửi lại sau khi ứng viên yêu cầu sửa (LP-07 / chuẩn bị LP-08)", () => {
  it("revision_requested: mentor sửa được, gửi lại thì version + 1 và thông báo 'gửi lại'", async () => {
    const request = await requestReady("completed");
    const lp = (await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id), totalAmount: 800_000, sessions: SESSIONS })).learningPath;
    await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    // LP-08 sẽ có endpoint cho ứng viên; ở đây giả lập ứng viên yêu cầu sửa.
    await models.LearningPath.updateOne({ _id: lp.id }, { $set: { status: "revision_requested", revisionNote: "Bớt 1 buổi" } });

    const edited = await api(mentors[0].user, `/${lp.id}`, "PATCH", { sessions: SESSIONS.slice(0, 2), totalAmount: 600_000 });
    assert.equal(edited.status, 200, edited.error);
    const resent = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(resent.status, 200, resent.error);
    assert.equal(resent.learningPath.status, "proposed");
    assert.equal(resent.learningPath.version, 2);
    assert.equal(resent.learningPath.sessions.length, 2);
    assert.equal(await models.Notification.countDocuments({ userId: mentee._id, type: "learning_path_proposed", "metadata.learningPathId": lp.id, title: "Mentor đã gửi lại lộ trình" }), 1);
  });
});

describe("BR-35 (đề xuất al): chụp tin tuyển dụng vào lộ trình lúc gửi đề xuất", () => {
  it("bản nháp đọc tin hiện tại; gửi đề xuất thì chụp; công ty sửa / đóng tin sau đó lộ trình vẫn hiện bản đã chụp; gửi lại thì chụp lại", async () => {
    const company = await models.Company.create({ name: "Công ty LP03", slug: `lp03-co-${Date.now()}` });
    const job = await models.JobPost.create({
      companyId: company._id, title: "Backend Developer", roleCategory: "backend", level: "junior",
      status: "published", publishedAt: new Date(),
      requiredCompetencies: [{ shrmKey: "communication", minLevel: 3 }], requiredSkills: ["Node.js"],
    });
    const request = await requestReady("completed");
    const lp = (await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id), totalAmount: 600_000, sessions: SESSIONS.slice(0, 2) })).learningPath;
    await models.LearningPath.updateOne({ _id: lp.id }, { $set: { jobPostId: job._id } });

    // Bản nháp: đọc tin hiện tại, chưa có bản chụp.
    const draft = (await api(mentors[0].user, `/${lp.id}`)).learningPath;
    assert.equal(draft.jobPost.title, "Backend Developer");
    assert.equal(draft.jobPost.fromSnapshot, false);
    assert.equal((await models.LearningPath.findById(lp.id).lean()).jobSnapshot, null);

    const proposed = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(proposed.status, 200, proposed.error);
    const saved = (await models.LearningPath.findById(lp.id).lean()).jobSnapshot;
    assert.equal(saved.title, "Backend Developer");
    assert.equal(saved.companyName, "Công ty LP03");
    assert.deepEqual(saved.requiredCompetencies.map((c) => [c.shrmKey, c.minLevel]), [["communication", 3]]);
    assert.deepEqual(saved.requiredSkills, ["Node.js"]);
    assert.ok(saved.capturedAt);

    // Công ty sửa tiêu đề, đổi năng lực rồi đóng tin.
    await models.JobPost.updateOne({ _id: job._id }, { $set: { title: "Tiêu đề đã sửa", requiredCompetencies: [{ shrmKey: "problem_solving", minLevel: 4 }], status: "closed" } });
    const seen = (await api(mentee, `/${lp.id}`)).learningPath;
    assert.equal(seen.jobPost.fromSnapshot, true);
    assert.equal(seen.jobPost.title, "Backend Developer");
    assert.equal(seen.jobPost.company.name, "Công ty LP03");
    assert.deepEqual(seen.jobPost.requiredCompetencies.map((c) => c.shrmKey), ["communication"]);
    assert.equal(seen.jobPost.isOpen, false, "trạng thái mở / đóng vẫn đọc từ tin hiện tại");

    // Ứng viên yêu cầu sửa, mentor gửi lại: chụp lại theo tin lúc gửi lại.
    assert.equal((await api(mentee, `/${lp.id}/request-revision`, "POST", { note: "Mình muốn thêm phần thiết kế hệ thống." })).status, 200);
    assert.equal((await api(mentors[0].user, `/${lp.id}/propose`, "POST")).status, 200);
    const again = (await api(mentee, `/${lp.id}`)).learningPath.jobPost;
    assert.equal(again.title, "Tiêu đề đã sửa");
    assert.deepEqual(again.requiredCompetencies.map((c) => c.shrmKey), ["problem_solving"]);

    // Tin bị xóa hẳn: vẫn đọc bản chụp, isOpen = false.
    await models.JobPost.deleteOne({ _id: job._id });
    const gone = (await api(mentee, `/${lp.id}`)).learningPath.jobPost;
    assert.equal(gone.title, "Tiêu đề đã sửa");
    assert.equal(gone.isOpen, false);
  });

  it("lộ trình không gắn job: jobSnapshot null, jobPost null", async () => {
    const request = await requestReady("completed");
    const lp = (await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id), totalAmount: 600_000, sessions: SESSIONS.slice(0, 1) })).learningPath;
    const proposed = await api(mentors[0].user, `/${lp.id}/propose`, "POST");
    assert.equal(proposed.status, 200, proposed.error);
    assert.equal(proposed.learningPath.jobPost, null);
    assert.equal((await models.LearningPath.findById(lp.id).lean()).jobSnapshot, null);
  });
});

describe("V4 C-07: ứng viên đóng yêu cầu mentor ở mọi bước trước khi trả tiền lộ trình", () => {
  const close = (user, requestId) => fetch(`${http.baseUrl}/api/mentorship-requests/${requestId}/close`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    body: "{}",
  }).then(async (r) => ({ status: r.status, ...(await r.json()) }));

  async function proposedPath() {
    const request = await requestReady("completed");
    const lp = (await api(mentors[0].user, "", "POST", { mentorshipRequestId: String(request._id), totalAmount: 600_000, sessions: SESSIONS.slice(0, 2) })).learningPath;
    assert.equal((await api(mentors[0].user, `/${lp.id}/propose`, "POST")).status, 200);
    return { request, lp };
  }

  it("đã chọn mentor, buổi 0đ chưa diễn ra: đóng được, buổi 0đ hủy (cancelledBy user), mentor nhận thông báo", async () => {
    const request = await requestReady("confirmed");
    const res = await close(mentee, request._id);
    assert.equal(res.status, 200, res.error);
    assert.equal(res.request.status, "closed");
    const booking = await models.Booking.findById(request.assessmentBookingId).lean();
    assert.equal(booking.status, "cancelled");
    assert.equal(booking.cancelledBy, "user");
    assert.equal(await models.Notification.countDocuments({ userId: mentors[0].user._id, title: "Mentee đã đóng yêu cầu" }) >= 1, true);
    assert.equal((await close(mentee, request._id)).status, 409, "đóng lần hai → 409");
  });

  it("đang có lộ trình đề xuất: đóng yêu cầu thì lộ trình bị hủy", async () => {
    const { request, lp } = await proposedPath();
    const res = await close(mentee, request._id);
    assert.equal(res.status, 200, res.error);
    const saved = await models.LearningPath.findById(lp.id).lean();
    assert.equal(saved.status, "cancelled");
    assert.ok(saved.cancelledAt);
    assert.match(saved.cancelReason, /trước khi thanh toán/);
  });

  it("chờ thanh toán, mã CK còn hạn: không đóng được (409), lộ trình báo pendingTransfer; mã hết hạn: đóng được, giao dịch CK → cancelled", async () => {
    const { request, lp } = await proposedPath();
    assert.equal((await api(mentee, `/${lp.id}/accept`, "POST", { version: 1 })).status, 200);
    assert.equal((await api(mentee, `/${lp.id}`)).learningPath.pendingTransfer, null, "chưa lấy mã → không có pendingTransfer");
    const checkout = await api(mentee, `/${lp.id}/checkout`, "POST");
    assert.equal(checkout.status, 200, checkout.error);

    // Đề xuất (ar): /checkout không có nút "Tôi đã chuyển khoản" → mã còn hạn thì chặn đóng.
    const live = await close(mentee, request._id);
    assert.equal(live.status, 409);
    assert.match(live.error, /còn hạn/);
    const detail = (await api(mentee, `/${lp.id}`)).learningPath;
    assert.equal(detail.status, "pending_payment");
    assert.equal(detail.pendingTransfer.orderRef, checkout.payment.orderRef);
    assert.equal(detail.pendingTransfer.submitted, false);
    assert.ok(detail.pendingTransfer.paymentExpiresAt);

    await models.Payment.updateOne({ type: "learning_path", referenceId: lp.id }, { $set: { paymentExpiresAt: new Date(Date.now() - 60_000) } });
    assert.equal((await api(mentee, `/${lp.id}`)).learningPath.pendingTransfer, null, "mã hết hạn → pendingTransfer null");
    const res = await close(mentee, request._id);
    assert.equal(res.status, 200, res.error);
    assert.equal((await models.LearningPath.findById(lp.id).lean()).status, "cancelled");
    const pay = await models.Payment.findOne({ type: "learning_path", referenceId: lp.id }).lean();
    assert.equal(pay.status, "cancelled");
    assert.equal(pay.failureReason, "candidate_closed_request");
  });

  it("đã bấm \"Tôi đã chuyển khoản\" hoặc lộ trình đã trả tiền: không đóng được (409), không đổi gì", async () => {
    const { request, lp } = await proposedPath();
    await api(mentee, `/${lp.id}/accept`, "POST", { version: 1 });
    await api(mentee, `/${lp.id}/checkout`, "POST");
    assert.equal((await api(mentee, `/${lp.id}/submit-transfer`, "PATCH")).status, 200);
    const submitted = await close(mentee, request._id);
    assert.equal(submitted.status, 409);
    assert.match(submitted.error, /báo chuyển khoản/);
    assert.equal((await models.LearningPath.findById(lp.id).lean()).status, "pending_payment");

    await models.LearningPath.updateOne({ _id: lp.id }, { $set: { status: "active" } });
    const paid = await close(mentee, request._id);
    assert.equal(paid.status, 409);
    assert.match(paid.error, /đã thanh toán/);
    assert.equal((await models.MentorshipRequest.findById(request._id).lean()).status, "path_proposed");
  });

  it("mentor không đóng được yêu cầu của mentee (403); người khác → 404", async () => {
    const request = await requestReady("none");
    assert.equal((await close(mentors[0].user, request._id)).status, 403);
    const other = await models.User.create({ name: "Người lạ", email: `lp-close-${Date.now()}@test.local`, role: "customer" });
    assert.equal((await close(other, request._id)).status, 404);
  });
});
