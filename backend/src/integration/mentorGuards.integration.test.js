/**
 * Rà soát phía mentor (17/12/2026):
 * 1. Mentor hủy booking chờ chuyển khoản: chặn khi học viên đã báo chuyển hoặc mã CK còn hạn; hủy được thì
 *    giao dịch CK chờ đóng theo; chuyển trạng thái có điều kiện (không ghi đè `paid`).
 * 2. Sửa khóa đã gỡ nhưng còn học viên → 409 (nội dung chưa duyệt không tới thẳng học viên).
 * 3. Sửa khóa đang chờ duyệt → AI sàng lọc lại bản mới.
 * 4. Yêu cầu đổi giá: số nguyên trong khung, không ghi đè yêu cầu đang chờ, báo Admin.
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
process.env.LLM_API_KEY = "test-key";
process.env.LLM_BASE_URL = "http://llm.stub.local/v1";
process.env.LLM_MODEL = "gpt-4o-mini";
delete process.env.LLM_PRESCREEN_MODEL;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.LLM_PROVIDER;
delete process.env.MOCK_AI_SERVICES;
delete process.env.MOCK_AI;

const realFetch = globalThis.fetch;
let llmCalls = 0;
let harness, http, models, bookings, prescreen, generatePiOrderRef;
let seq = 0;

const pad = (n) => String(n).padStart(2, "0");
const DAY = 86_400_000;
let dayOffset = 3;
function futureSlot() {
  dayOffset += 1;
  const d = new Date(Date.now() + dayOffset * DAY);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: "09:00" };
}

async function makeUser(role = "customer") {
  seq += 1;
  return models.User.create({ name: `User ${seq}`, email: `mentor-guard-${seq}@test.local`, role, isEmailVerified: true });
}

async function makeMentor(price = 200000) {
  const user = await makeUser("mentor");
  const doc = await models.Mentor.findOneAndUpdate(
    { userId: user._id },
    { $set: { userId: user._id, name: user.name, publicId: `mentor-guard-${seq}`, isActive: true, isVerified: true, available: true, pricePerHour: price, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price }] } },
    { upsert: true, returnDocument: "after" },
  );
  return { user, doc };
}

function api(user, method, path, body) {
  return realFetch(`${http.baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }).then(async (res) => ({ status: res.status, ...(await res.json().catch(() => ({}))) }));
}

/** Booking chờ CK do học viên tạo qua luồng thật (có `paymentRef`, `paymentExpiresAt`, Payment `pending`). */
async function pendingTransferBooking(mentor) {
  const user = await makeUser();
  const res = await bookings.createBooking(String(user._id), {
    mentorId: mentor.doc.publicId, ...futureSlot(), sessionType: "mock_interview", paymentMethod: "transfer", orderNum: generatePiOrderRef(),
  });
  assert.equal(res.ok, true, JSON.stringify(res));
  return String(res.booking.id || res.booking._id);
}

before(async () => {
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("http://llm.stub.local")) {
      llmCalls += 1;
      return new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ score: 90, summary: "Ổn", flags: [] }) } }],
        usage: { prompt_tokens: 100, completion_tokens: 20 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return realFetch(url, init);
  };
  harness = await startMongoHarness();
  models = await import("../models/index.js");
  bookings = await import("../services/bookingsService.js");
  prescreen = await import("../services/coursePrescreenService.js");
  ({ generatePiOrderRef } = await import("../utils/orderRef.js"));
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  http = await startHttpServer((await import("../app.js")).createApp());
});

after(async () => {
  globalThis.fetch = realFetch;
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("1. Mentor hủy booking chờ chuyển khoản", () => {
  it("mã CK còn hạn: 409, booking và giao dịch giữ nguyên", async () => {
    const mentor = await makeMentor();
    const id = await pendingTransferBooking(mentor);
    const res = await bookings.cancelMentorBooking(String(mentor.user._id), id, { reason: "Bận việc đột xuất" });
    assert.equal(res.status, 409, JSON.stringify(res));
    assert.match(res.error, /còn hạn/);
    const b = await models.Booking.findById(id).lean();
    assert.equal(b.status, "pending");
    assert.equal(b.paymentStatus, "pending");
  });

  it("học viên đã báo chuyển: 409 kể cả khi mã đã hết hạn", async () => {
    const mentor = await makeMentor();
    const id = await pendingTransferBooking(mentor);
    await models.Booking.updateOne({ _id: id }, { $set: { transferSubmittedAt: new Date(), paymentExpiresAt: new Date(Date.now() - 1000) } });
    const res = await bookings.cancelMentorBooking(String(mentor.user._id), id, { reason: "Bận việc đột xuất" });
    assert.equal(res.status, 409);
    assert.match(res.error, /đã báo chuyển khoản/);
  });

  it("mã đã hết hạn, chưa báo chuyển: hủy được, giao dịch CK chờ đóng theo", async () => {
    const mentor = await makeMentor();
    const id = await pendingTransferBooking(mentor);
    await models.Booking.updateOne({ _id: id }, { $set: { paymentExpiresAt: new Date(Date.now() - 1000) } });
    const res = await bookings.cancelMentorBooking(String(mentor.user._id), id, { reason: "Bận việc đột xuất" });
    assert.equal(res.ok, true, JSON.stringify(res));
    const b = await models.Booking.findById(id).lean();
    assert.equal(b.status, "cancelled");
    assert.equal(b.paymentStatus, "failed");
    assert.equal(await models.Payment.countDocuments({ type: "booking", referenceId: b._id, status: "pending" }), 0);
  });

  it("booking vừa được xác nhận thanh toán sau khi mentor mở trang: không ghi đè `paid`", async () => {
    const mentor = await makeMentor();
    const id = await pendingTransferBooking(mentor);
    await models.Booking.updateOne({ _id: id }, { $set: { paymentExpiresAt: new Date(Date.now() - 1000) } });
    // Giả lập SePay xác nhận đúng lúc mentor bấm hủy: bản đọc của hàm hủy còn `pending`, DB đã `paid`.
    const realFindOne = models.Booking.findOne.bind(models.Booking);
    models.Booking.findOne = function patched(...args) {
      const q = realFindOne(...args);
      const exec = q.exec.bind(q);
      q.exec = async (...a) => {
        const doc = await exec(...a);
        if (doc && String(doc._id) === id) {
          await models.Booking.collection.updateOne({ _id: doc._id }, { $set: { paymentStatus: "paid", status: "confirmed" } });
        }
        return doc;
      };
      return q;
    };
    let res;
    try {
      res = await bookings.cancelMentorBooking(String(mentor.user._id), id, { reason: "Bận việc đột xuất" });
    } finally {
      models.Booking.findOne = realFindOne;
    }
    assert.equal(res.status, 409, JSON.stringify(res));
    const b = await models.Booking.findById(id).lean();
    assert.equal(b.paymentStatus, "paid");
    assert.equal(b.status, "confirmed");
  });
});

describe("2–3. Mentor sửa khóa học", () => {
  const chapters = [{ title: "Chương mới", lessons: [{ title: "Bài mới", videoUrl: "/uploads/new.mp4", duration: 10 }] }];
  const body = { title: "Tiêu đề mới", description: "Mô tả mới cho khóa học phỏng vấn.", price: 199000, chapters };

  async function course(mentor, extra = {}) {
    return models.Course.create({
      mentorId: mentor.doc._id, title: "Khóa cũ", description: "Mô tả cũ", level: "basic", price: 299000,
      modules: [{ title: "Chương 1", order: 1, lessons: [{ title: "Bài 1", type: "video", videoUrl: "/uploads/v1.mp4", order: 1 }] }],
      ...extra,
    });
  }

  it("khóa đã gỡ còn học viên: 409, nội dung giữ nguyên", async () => {
    const mentor = await makeMentor();
    const c = await course(mentor, { status: "archived" });
    const learner = await makeUser();
    await models.Enrollment.collection.insertOne({ userId: learner._id, courseId: c._id, paymentStatus: "paid", createdAt: new Date() });
    const res = await api(mentor.user, "PUT", `/api/courses/${c._id}`, body);
    assert.equal(res.status, 409, JSON.stringify(res));
    assert.equal((await models.Course.findById(c._id).lean()).title, "Khóa cũ");
  });

  it("khóa đã gỡ chưa có học viên: sửa được như cũ", async () => {
    const mentor = await makeMentor();
    const c = await course(mentor, { status: "archived" });
    const res = await api(mentor.user, "PUT", `/api/courses/${c._id}`, body);
    assert.equal(res.status, 200, JSON.stringify(res));
    assert.equal((await models.Course.findById(c._id).lean()).title, "Tiêu đề mới");
  });

  it("khóa đang chờ duyệt: sửa xong thì AI sàng lọc lại bản mới", async () => {
    const mentor = await makeMentor();
    const c = await course(mentor, { status: "pending_review" });
    await prescreen.prescreenCourse(c._id);
    const before = (await models.Course.findById(c._id).lean()).aiPrescreen;
    assert.equal(before?.status, "done", JSON.stringify(before));
    const callsBefore = llmCalls;

    const res = await api(mentor.user, "PUT", `/api/courses/${c._id}`, body);
    assert.equal(res.status, 200, JSON.stringify(res));
    await prescreen.waitForPendingPrescreens();
    const after = (await models.Course.findById(c._id).lean()).aiPrescreen;
    assert.notEqual(after.contentHash, before.contentHash, "kết quả AI ứng với nội dung mới");
    assert.ok(llmCalls > callsBefore, "đã gọi AI chấm lại");
  });
});

describe("4. Yêu cầu đổi giá", () => {
  it("số lẻ, quá nhỏ, quá lớn, trùng giá hiện tại: 400", async () => {
    const mentor = await makeMentor(200000);
    for (const newPrice of [150000.5, 5000, 1e9, 200000, "300000"]) {
      const res = await api(mentor.user, "POST", "/api/mentor/request-price-change", { newPrice });
      assert.equal(res.status, 400, `${newPrice}: ${JSON.stringify(res)}`);
    }
    assert.equal((await models.Mentor.findById(mentor.doc._id).lean()).pendingPricePerHour, null);
  });

  it("đã có yêu cầu chờ duyệt: 409, không ghi đè; Admin được báo", async () => {
    const admin = await makeUser("admin");
    const mentor = await makeMentor(200000);
    const first = await api(mentor.user, "POST", "/api/mentor/request-price-change", { newPrice: 300000 });
    assert.equal(first.status, 200, JSON.stringify(first));
    const second = await api(mentor.user, "POST", "/api/mentor/request-price-change", { newPrice: 900000 });
    assert.equal(second.status, 409, JSON.stringify(second));
    assert.equal((await models.Mentor.findById(mentor.doc._id).lean()).pendingPricePerHour, 300000);
    const note = await models.Notification.findOne({ userId: admin._id, title: "Có yêu cầu đổi giá mentor" }).lean();
    assert.ok(note, "admin nhận thông báo");
  });
});
