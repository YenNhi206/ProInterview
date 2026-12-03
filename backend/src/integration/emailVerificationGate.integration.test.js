/**
 * N-01 (BR-01, đề xuất al): chặn thanh toán và gửi yêu cầu mentor khi chưa xác minh email.
 * - Tài khoản chưa xác minh: mọi điểm tạo thanh toán + gửi yêu cầu mentor → 403 `code: email_not_verified`.
 * - Đã xác minh, hoặc liên kết Google: không bị chặn.
 * - Server không cấu hình gửi mail: không chặn (không ai nhận được link xác minh).
 * - Khóa học miễn phí không chặn.
 * - Script đánh dấu tài khoản Google đã xác minh.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness, http, models, markGoogleEmailsVerified, mentor;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  models = await import("../models/index.js");
  ({ markGoogleEmailsVerified } = await import("../scripts/markGoogleEmailsVerified.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
  const mentorUser = await models.User.create({ name: "Mentor N01", email: "n01-mentor@test.local", role: "mentor" });
  mentor = await models.Mentor.findOneAndUpdate(
    { userId: mentorUser._id },
    { $set: { name: "Mentor N01", isActive: true, isVerified: true }, $setOnInsert: { publicId: "n01-mentor" } },
    { upsert: true, new: true },
  );
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

// Bật "server gửi được mail" cho từng test (isMailConfigured đọc env lúc gọi); không test nào ở đây gửi mail.
beforeEach(() => {
  process.env.MAIL_USER = "n01@test.local";
  process.env.MAIL_PASS = "app-password";
});

async function customer(fields = {}) {
  seq += 1;
  return models.User.create({ name: `Ứng viên N01 ${seq}`, email: `n01-${Date.now()}-${seq}@test.local`, role: "customer", ...fields });
}

async function call(user, path, method = "POST", body = {}) {
  const res = await fetch(`${http.baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const someId = () => String(new mongoose.Types.ObjectId());

/** Mọi điểm tạo thanh toán (và gửi yêu cầu mentor) phía ứng viên. */
const GATED = [
  ["giỏ hàng", "/api/cart/checkout"],
  ["gói Pro (chuyển khoản)", "/api/payments/subscription/transfer-pending"],
  ["khởi tạo thanh toán", "/api/payments/initiate"],
  ["đặt booking mentor", "/api/bookings"],
  ["thanh toán lộ trình", () => `/api/learning-paths/${someId()}/checkout`],
  ["thanh toán gói luyện công ty", () => `/api/company-practices/${someId()}/checkout`],
  ["mua gói luyện công ty", () => `/api/jobs/${someId()}/practice`],
  ["gửi yêu cầu mentor", "/api/mentorship-requests"],
];
const pathOf = (p) => (typeof p === "function" ? p() : p);

describe("N-01 — chặn khi chưa xác minh email", () => {
  it("tài khoản chưa xác minh: mọi điểm thanh toán và gửi yêu cầu mentor → 403 email_not_verified", async () => {
    const user = await customer();
    for (const [label, path] of GATED) {
      const res = await call(user, pathOf(path));
      assert.equal(res.status, 403, label);
      assert.equal(res.body.code, "email_not_verified", label);
      assert.match(res.body.error, /xác minh email/, label);
    }
    assert.match((await call(user, "/api/mentorship-requests")).body.error, /yêu cầu mentor/);
  });

  it("đã xác minh, hoặc tài khoản Google: không bị chặn ở cổng email (handler phía sau xử lý như cũ)", async () => {
    const verified = await customer({ isEmailVerified: true });
    const google = await customer({ googleId: `g-${Date.now()}` });
    for (const user of [verified, google]) {
      for (const [label, path] of GATED) {
        const res = await call(user, pathOf(path));
        assert.notEqual(res.body.code, "email_not_verified", label);
      }
    }
  });

  it("server chưa cấu hình gửi mail: không chặn", async () => {
    process.env.MAIL_USER = "";
    process.env.MAIL_PASS = "";
    const user = await customer();
    for (const [label, path] of GATED) {
      assert.notEqual((await call(user, pathOf(path))).body.code, "email_not_verified", label);
    }
  });

  it("ghi danh khóa có phí bị chặn; khóa miễn phí vẫn ghi danh được", async () => {
    const user = await customer();
    const paid = await models.Course.create({ mentorId: mentor._id, title: "Khóa có phí N01", price: 150000, level: "basic", status: "published" });
    const free = await models.Course.create({ mentorId: mentor._id, title: "Khóa miễn phí N01", price: 0, level: "basic", status: "published" });

    const blocked = await call(user, `/api/courses/${paid._id}/enroll`, "POST", { paymentMethod: "transfer" });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, "email_not_verified");
    assert.equal(await models.Enrollment.countDocuments({ userId: user._id, courseId: paid._id }), 0);

    const ok = await call(user, `/api/courses/${free._id}/enroll`);
    assert.notEqual(ok.body.code, "email_not_verified");
    assert.ok(ok.status < 300, JSON.stringify(ok.body));
  });

  it("script db:mark-google-verified: chỉ đánh dấu tài khoản có googleId, chạy lại không đổi gì", async () => {
    const g = await customer({ googleId: `g2-${Date.now()}` });
    const plain = await customer();
    const dry = await markGoogleEmailsVerified({ dryRun: true });
    assert.ok(dry.found >= 1);
    assert.equal(dry.updated, 0);

    await markGoogleEmailsVerified();
    assert.equal((await models.User.findById(g._id).lean()).isEmailVerified, true);
    assert.equal((await models.User.findById(plain._id).lean()).isEmailVerified, false);
    assert.deepEqual(await markGoogleEmailsVerified(), { found: 0, updated: 0 });
  });
});
