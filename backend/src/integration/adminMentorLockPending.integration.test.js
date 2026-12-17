/**
 * Khóa cố vấn kiểu "Ngừng nhận học viên mới" (`mode: "after_obligations"`):
 * - "Khóa ngay" bị chặn khi cố vấn còn lộ trình đang học;
 * - chờ khóa: ẩn khỏi trang công khai, không bán khóa học, không gửi đề nghị mới; yêu cầu mentor chưa trả tiền mở lại;
 *   buổi đã đặt và lộ trình đang học giữ nguyên;
 * - job tự khóa khi xong hết; admin hủy lệnh chờ khóa được.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import { M, initPracticeFixtures, makeCaller, newAdmin, newCandidate } from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, admin, Mentor, Notification, finalizePendingMentorLocks;
let mentorUser, mentor, otherMentor, cand1, cand2, ids;
const db = () => mongoose.connection;

function ddmmyyyy(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

async function newApprovedMentor(name) {
  const user = await M.User.create({ name, email: `lp-lock-${name.replace(/\s/g, "")}-${Date.now()}@test.local`, role: "mentor" });
  const doc = await Mentor.findOneAndUpdate(
    { userId: user._id },
    { $set: { userId: user._id, isActive: true, isVerified: true, status: "active", title: "Backend", pricePerHour: 300_000 } },
    { upsert: true, new: true },
  );
  return { user, mentor: doc };
}

const requestDoc = (userId, extra) => ({
  userId, title: "Cần mentor backend", position: "Backend", description: "Mô tả", sessionType: "mock_interview",
  cvName: "cv.pdf", jdName: "jd.pdf", cvData: Buffer.from("cv"), jdData: Buffer.from("jd"), offers: [],
  createdAt: new Date(), updatedAt: new Date(), ...extra,
});

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  ({ Mentor } = await import("../models/Mentor.js"));
  ({ Notification } = await import("../models/Notification.js"));
  ({ finalizePendingMentorLocks } = await import("../services/mentorLockService.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
  ({ user: mentorUser, mentor } = await newApprovedMentor("Cố vấn Chờ Khóa"));
  ({ mentor: otherMentor } = await newApprovedMentor("Cố vấn Khác"));
  cand1 = (await newCandidate()).user;
  cand2 = (await newCandidate()).user;

  ids = {
    activePath: new mongoose.Types.ObjectId(), reqActive: new mongoose.Types.ObjectId(),
    reqSelected: new mongoose.Types.ObjectId(), draftPath: new mongoose.Types.ObjectId(),
    reqOpen: new mongoose.Types.ObjectId(), offerMine: new mongoose.Types.ObjectId(), offerOther: new mongoose.Types.ObjectId(),
    offerOpen: new mongoose.Types.ObjectId(), regular: new mongoose.Types.ObjectId(), lpBooking: new mongoose.Types.ObjectId(),
    course: new mongoose.Types.ObjectId(),
  };
  const offer = (id, mentorId) => ({ _id: id, mentorId, message: "Đề nghị", availability: "Tối", priceEstimate: 300_000, status: "pending" });
  await db().collection("mentorship_requests").insertMany([
    requestDoc(cand1._id, { _id: ids.reqActive, status: "path_proposed", selectedMentorId: mentor._id }),
    requestDoc(cand2._id, {
      _id: ids.reqSelected, status: "selected", selectedMentorId: mentor._id, selectedOfferId: ids.offerMine,
      offers: [offer(ids.offerMine, mentor._id), offer(ids.offerOther, otherMentor._id)],
    }),
    requestDoc(cand2._id, { _id: ids.reqOpen, status: "open", title: "Yêu cầu khác", offers: [offer(ids.offerOpen, mentor._id)] }),
  ]);
  await db().collection("learning_paths").insertMany([
    { _id: ids.activePath, candidateId: cand1._id, mentorId: mentor._id, mentorshipRequestId: ids.reqActive, status: "active", totalAmount: 2_000_000, createdAt: new Date() },
    { _id: ids.draftPath, candidateId: cand2._id, mentorId: mentor._id, mentorshipRequestId: ids.reqSelected, status: "draft", totalAmount: 0, createdAt: new Date() },
  ]);
  const base = {
    mentorId: mentor._id, timeSlot: "10:00", durationMinutes: 60, sessionType: "mock_interview",
    price: 300_000, platformFee: 0, vat: 0, totalAmount: 300_000, createdAt: new Date(),
  };
  await db().collection("bookings").insertMany([
    { ...base, _id: ids.regular, userId: cand2._id, date: ddmmyyyy(3), status: "confirmed", paymentStatus: "paid" },
    { ...base, _id: ids.lpBooking, userId: cand1._id, date: ddmmyyyy(4), status: "confirmed", paymentStatus: "paid", learningPathId: ids.activePath },
  ]);
  await db().collection("courses").insertOne({ _id: ids.course, mentorId: mentor._id, title: "Khóa của cố vấn chờ khóa", level: "basic", status: "published", price: 100_000 });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const lock = (body) => call(admin, `/api/admin/mentors/${mentor._id}/status`, "PATCH", { isActive: false, reason: "Vi phạm quy định", ...body });

describe("Khóa cố vấn sau khi dạy nốt", () => {
  it("danh sách admin trả số lộ trình đang học / đang thanh toán", async () => {
    const res = await call(admin, "/api/admin/mentors");
    const row = res.body.mentors.find((m) => String(m._id) === String(mentor._id));
    assert.equal(row.openLearningPaths, 1);
  });

  it("'Khóa ngay' bị chặn khi còn lộ trình đang học", async () => {
    const res = await lock({ mode: "immediate" });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /Ngừng nhận học viên mới/);
    assert.equal((await Mentor.findById(mentor._id).lean()).isActive, true);
  });

  it("cách khóa lạ → 400", async () => {
    assert.equal((await lock({ mode: "abc" })).status, 400);
  });

  it("'Ngừng nhận học viên mới': chờ khóa, giữ buổi đã đặt và lộ trình, mở lại yêu cầu chưa trả tiền", async () => {
    const res = await lock({ mode: "after_obligations" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.locked, false);
    assert.deepEqual(res.body.obligations, { activePaths: 1, payingPaths: 0, openBookings: 2, total: 3 });
    assert.equal(res.body.releasedRequests, 1);

    const m = await Mentor.findById(mentor._id).lean();
    assert.equal(m.isActive, true);
    assert.equal(m.lockPending.reason, "Vi phạm quy định");

    assert.equal((await db().collection("bookings").findOne({ _id: ids.regular })).status, "confirmed");
    assert.equal((await db().collection("learning_paths").findOne({ _id: ids.activePath })).status, "active");
    assert.equal((await db().collection("learning_paths").findOne({ _id: ids.draftPath })).status, "cancelled");

    const reqSelected = await db().collection("mentorship_requests").findOne({ _id: ids.reqSelected });
    assert.equal(reqSelected.status, "open");
    assert.equal(reqSelected.selectedMentorId, undefined);
    assert.equal(reqSelected.offers.find((o) => String(o._id) === String(ids.offerMine)).status, "withdrawn");
    assert.equal(reqSelected.offers.find((o) => String(o._id) === String(ids.offerOther)).status, "pending");
    const reqOpen = await db().collection("mentorship_requests").findOne({ _id: ids.reqOpen });
    assert.equal(reqOpen.offers[0].status, "withdrawn");
    assert.equal((await db().collection("mentorship_requests").findOne({ _id: ids.reqActive })).status, "path_proposed");

    assert.ok(await Notification.findOne({ userId: cand2._id, title: "Cố vấn bạn chọn tạm ngừng nhận học viên" }).lean());
    assert.ok(await Notification.findOne({ userId: mentorUser._id, title: "Tài khoản cố vấn sẽ bị khóa sau khi hoàn tất" }).lean());
  });

  it("trong lúc chờ khóa: ẩn khỏi trang công khai, không bán khóa học, không gửi đề nghị mới", async () => {
    const pub = await call(null, "/api/mentors");
    assert.equal(pub.body.mentors.some((x) => String(x._id ?? x.id) === String(mentor._id) || x.publicId === mentor.publicId), false);

    const cart = await call(cand2, "/api/cart/items", "POST", { courseId: String(ids.course) });
    assert.equal(cart.status, 404);

    const offer = await call(mentorUser, `/api/mentorship-requests/${ids.reqOpen}/offers`, "POST", {
      message: "Mình nhận nhé", availability: "Tối",
    });
    assert.equal(offer.status, 409, JSON.stringify(offer.body));
    assert.match(offer.body.error, /chờ khóa/);
  });

  it("job chưa khóa khi còn việc; khóa khi buổi và lộ trình xong", async () => {
    assert.equal(await finalizePendingMentorLocks(), 0);
    await db().collection("bookings").updateMany({ _id: { $in: [ids.regular, ids.lpBooking] } }, { $set: { status: "completed" } });
    await db().collection("learning_paths").updateOne({ _id: ids.activePath }, { $set: { status: "completed" } });
    assert.equal(await finalizePendingMentorLocks(), 1);
    const m = await Mentor.findById(mentor._id).lean();
    assert.equal(m.isActive, false);
    assert.equal(m.status, "suspended");
    assert.equal(m.lockPending, null);
    assert.ok(await Notification.findOne({ userId: mentorUser._id, title: "Tài khoản cố vấn bị tạm khóa" }).lean());
  });

  it("admin hủy lệnh chờ khóa: cố vấn nhận học viên lại, thông báo đúng", async () => {
    const { user: u2, mentor: m2 } = await newApprovedMentor("Cố vấn Hủy Chờ");
    await db().collection("bookings").insertOne({
      mentorId: m2._id, userId: cand1._id, date: ddmmyyyy(5), timeSlot: "15:00", durationMinutes: 60, sessionType: "mock_interview",
      price: 1, platformFee: 0, vat: 0, totalAmount: 1, status: "confirmed", paymentStatus: "paid", createdAt: new Date(),
    });
    const pending = await call(admin, `/api/admin/mentors/${m2._id}/status`, "PATCH", { isActive: false, reason: "Tạm nghỉ", mode: "after_obligations" });
    assert.equal(pending.body.locked, false);
    const undo = await call(admin, `/api/admin/mentors/${m2._id}/status`, "PATCH", { isActive: true });
    assert.equal(undo.status, 200);
    const fresh = await Mentor.findById(m2._id).lean();
    assert.equal(fresh.lockPending, null);
    assert.equal(fresh.isActive, true);
    assert.ok(await Notification.findOne({ userId: u2._id, title: "Đã hủy lệnh khóa tài khoản cố vấn" }).lean());
  });
});
