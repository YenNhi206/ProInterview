/**
 * Buổi đánh giá 0đ khi mentor hẹn (`POST /api/mentorship-requests/:id/accept-assessment` → `acceptAssessment`).
 * Bỏ giới hạn LP-06 (19/12/2026): ứng viên hẹn 0đ với nhiều mentor cùng lúc được, không giới hạn theo 30 ngày.
 * Vẫn chặn: một nhu cầu chỉ 1 buổi đang mở, và buổi trùng giờ với lịch khác của ứng viên.
 */
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.UPSTASH_REDIS_REST_URL = "";
process.env.UPSTASH_REDIS_REST_TOKEN = "";

let harness, http, models, service, mentors, seq = 0, userSeq = 0;

const fields = { position: "Frontend Developer", description: "Muốn được đánh giá năng lực React trước khi luyện theo lộ trình.", sessionType: "mock_interview" };
const files = { cv: [{ originalname: "cv.pdf", buffer: Buffer.from("cv") }], jd: [{ originalname: "jd.txt", buffer: Buffer.from("jd") }] };
const offerBody = { message: "Tôi sẽ đánh giá năng lực React và đề xuất lộ trình phù hợp cho bạn.", availability: "Tối thứ 5" };
const DAY = 86_400_000;

const actor = (user) => service.requestActor(String(user._id));
const pad = (n) => String(n).padStart(2, "0");
function fmt(d) {
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
/** Khung giờ tương lai, mỗi lần khác nhau, cách nhau 2 giờ. */
const slot = () => fmt(new Date(Date.now() + DAY + (seq += 1) * 2 * 3_600_000));

async function newMentee() {
  userSeq += 1;
  return models.User.create({ name: `Mentee LP06 ${userSeq}`, email: `lp06-mentee-${userSeq}@test.local`, role: "customer" });
}

/** Yêu cầu mới của `mentee`, mentor thứ `i` được chọn. */
async function selectedRequest(mentee, i = 0) {
  const request = await service.createRequest(await actor(mentee), fields, files);
  const offered = await service.sendOffer(await actor(mentors[i].user), String(request._id), offerBody);
  return service.selectOffer(await actor(mentee), String(request._id), String(offered.offers[0]._id));
}

const accept = async (request, i = 0) => service.acceptAssessment(await actor(mentors[i].user), String(request._id), slot());

/** Mong đợi `acceptAssessment` bị chặn 409 với thông báo khớp `pattern`. */
async function expectBlocked(request, i, pattern) {
  await assert.rejects(accept(request, i), (err) => {
    assert.equal(err.status, 409);
    assert.match(err.message, pattern);
    return true;
  });
}

/** Đẩy buổi về quá khứ (đã bắt đầu > 15 phút) để báo vắng / tự hoàn thành được. */
async function moveToPast(bookingId, hoursAgo = 3) {
  await models.Booking.updateOne({ _id: bookingId }, { $set: fmt(new Date(Date.now() - hoursAgo * 3_600_000 - (seq += 1) * 60_000)) });
}

async function call(user, url, method = "GET", body) {
  const res = await fetch(`${http.baseUrl}${url}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, ...(await res.json()) };
}

before(async () => {
  harness = await startMongoHarness();
  models = { ...(await import("../models/index.js")), ...(await import("../models/MentorshipRequest.js")) };
  service = await import("../services/mentorshipRequestsService.js");
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  mentors = [];
  for (let i = 0; i < 3; i += 1) {
    const user = await models.User.create({ name: `Mentor LP06 ${i}`, email: `lp06-mentor-${i}@test.local`, role: "mentor" });
    const mentor = await models.Mentor.findOneAndUpdate(
      { userId: user._id },
      { $set: { userId: user._id, name: `Mentor LP06 ${i}`, title: "Senior Engineer", publicId: `lp06-mentor-${i}`, isActive: true, isVerified: true, available: true, pricePerHour: 250000, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price: 250000 }] } },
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

describe("Buổi đánh giá 0đ không giới hạn theo ứng viên", () => {
  it("một ứng viên hẹn 0đ với 3 mentor cùng lúc được, kể cả khi đã có buổi 0đ xong trong 30 ngày", async () => {
    const mentee = await newMentee();
    const done = await accept(await selectedRequest(mentee, 0), 0);
    await models.Booking.updateOne({ _id: done.assessmentBookingId }, { $set: { status: "completed" } });
    for (const i of [0, 1, 2]) {
      const r = await accept(await selectedRequest(mentee, i), i);
      assert.ok(r.assessmentBookingId);
    }
    const open = await models.Booking.countDocuments({ userId: mentee._id, sessionType: "assessment", status: "confirmed" });
    assert.equal(open, 3);
  });

  it("buổi 0đ cũ quá giờ mà mentor chưa chốt không chặn mentor khác hẹn", async () => {
    const mentee = await newMentee();
    const stale = await accept(await selectedRequest(mentee, 0), 0);
    await moveToPast(stale.assessmentBookingId, 72);
    const r = await accept(await selectedRequest(mentee, 1), 1);
    assert.ok(r.assessmentBookingId);
  });

  it("một nhu cầu chỉ 1 buổi đánh giá đang mở", async () => {
    const mentee = await newMentee();
    const request = await selectedRequest(mentee, 0);
    await accept(request, 0);
    await expectBlocked(request, 0, /đang có buổi đánh giá chưa diễn ra/);
  });

  it("trùng giờ với buổi 0đ khác của ứng viên thì chặn", async () => {
    const mentee = await newMentee();
    const when = slot();
    await service.acceptAssessment(await actor(mentors[0].user), String((await selectedRequest(mentee, 0))._id), when);
    const other = await selectedRequest(mentee, 1);
    await assert.rejects(service.acceptAssessment(await actor(mentors[1].user), String(other._id), when), (err) => {
      assert.equal(err.status, 409);
      assert.match(err.message, /trùng khung giờ/);
      return true;
    });
  });

  it("mentor vắng (ứng viên báo qua API): đặt lại được ngay trên cùng yêu cầu", async () => {
    const mentee = await newMentee();
    const r1 = await accept(await selectedRequest(mentee, 0), 0);
    await models.Booking.updateOne({ _id: r1.assessmentBookingId }, { $set: { status: "completed" } });

    const request = await selectedRequest(mentee, 1);
    const r2 = await accept(request, 1);
    await moveToPast(r2.assessmentBookingId);
    const reported = await call(mentee, `/api/bookings/${r2.assessmentBookingId}/report-no-show`, "POST", { note: "Mentor không vào phòng" });
    assert.equal(reported.status, 200, reported.error);
    const absent = await models.Booking.findById(r2.assessmentBookingId).lean();
    assert.equal(absent.status, "no_show");
    assert.equal(absent.cancelledBy, "mentor");

    const again = await accept(request, 1);
    assert.notEqual(String(again.assessmentBookingId), String(r2.assessmentBookingId), "buổi mới thay buổi mentor vắng");
  });

});
