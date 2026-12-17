/**
 * Trang Đánh giá của admin (`GET /api/admin/reviews`): tìm trên toàn bộ dữ liệu (`q`),
 * lọc theo số sao (`rating`), số tổng quan `summary` không đổi theo bộ lọc.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import { M, initPracticeFixtures, makeCaller, newAdmin, newCandidate } from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, admin;
const list = async (query = "") => (await call(admin, `/api/admin/reviews?limit=2${query}`)).body;

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  const { Review } = await import("../models/Review.js");
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();

  const mentorUser = await M.User.create({ name: "Cố vấn Hoàng Lan", email: `rv-mentor-${Date.now()}@test.local`, role: "customer" });
  const mentorId = new mongoose.Types.ObjectId();
  await mongoose.connection.collection("mentors").insertOne({ _id: mentorId, userId: mentorUser._id, title: "Senior" });
  const courseId = new mongoose.Types.ObjectId();
  await mongoose.connection.collection("courses").insertOne({ _id: courseId, title: "System Design cơ bản" });

  const a = (await newCandidate()).user;
  const b = (await newCandidate()).user;
  const c = (await newCandidate()).user;
  await M.User.updateOne({ _id: c._id }, { $set: { name: "Nguyễn Văn Tìm", email: "tim.kiem@test.local" } });
  const day = (n) => new Date(Date.UTC(2026, 10, n));
  // Chèn thẳng để không kích hoạt hook tính lại điểm của mentor / khóa.
  await Review.collection.insertMany([
    { userId: a._id, targetType: "course", targetId: courseId, rating: 5, comment: "Rất hay", isVisible: true, createdAt: day(1) },
    { userId: b._id, targetType: "course", targetId: courseId, rating: 1, comment: "Video lỗi tiếng", isVisible: true, createdAt: day(2) },
    { userId: a._id, targetType: "mentor", targetId: mentorId, rating: 2, comment: "Đến muộn", isVisible: false, createdAt: day(3) },
    { userId: c._id, targetType: "mentor", targetId: mentorId, rating: 3, comment: "Bình thường",
      reply: { content: "Cảm ơn bạn", repliedAt: day(5) }, isVisible: true, createdAt: day(4) },
  ]);
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("Admin — danh sách đánh giá", () => {
  it("summary tính trên toàn bộ dữ liệu, không theo bộ lọc; điểm trung bình chỉ tính đánh giá đang hiện", async () => {
    const { summary } = await list("&targetType=course&visible=false");
    assert.deepEqual(summary, { total: 4, mentor: 2, course: 2, hidden: 1, visible: 3, avgRating: 3, lowVisible: 1 });
  });

  it("tìm trên mọi trang, không chỉ trang đang xem: theo tên người đánh giá, email, cố vấn, khóa học, nội dung", async () => {
    const pick = async (q) => (await list(`&limit=50&q=${encodeURIComponent(q)}`)).reviews.map((r) => r.comment).sort();
    assert.deepEqual(await pick("văn tìm"), ["Bình thường"]);
    assert.deepEqual(await pick("tim.kiem@"), ["Bình thường"]);
    assert.deepEqual(await pick("hoàng lan"), ["Bình thường", "Đến muộn"]);
    assert.deepEqual(await pick("system design"), ["Rất hay", "Video lỗi tiếng"]);
    assert.deepEqual(await pick("lỗi tiếng"), ["Video lỗi tiếng"]);
    const page = await list("&q=" + encodeURIComponent("hoàng lan"));
    assert.equal(page.pagination.total, 2);
  });

  it("ký tự đặc biệt trong ô tìm không làm lỗi truy vấn", async () => {
    const res = await call(admin, `/api/admin/reviews?q=${encodeURIComponent("(a+")}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.reviews.length, 0);
  });

  it("lọc theo số sao: thấp ≤ 2, giữa = 3, cao ≥ 4; giá trị lạ trả 400", async () => {
    const ratings = async (r) => (await list(`&limit=50&rating=${r}`)).reviews.map((x) => x.rating).sort();
    assert.deepEqual(await ratings("low"), [1, 2]);
    assert.deepEqual(await ratings("mid"), [3]);
    assert.deepEqual(await ratings("high"), [5]);
    assert.equal((await call(admin, "/api/admin/reviews?rating=abc")).status, 400);
  });

  it("trả nội dung phản hồi để admin đọc được đầy đủ", async () => {
    const row = (await list("&limit=50&rating=mid")).reviews[0];
    assert.equal(row.hasReply, true);
    assert.equal(row.replyContent, "Cảm ơn bạn");
  });
});
