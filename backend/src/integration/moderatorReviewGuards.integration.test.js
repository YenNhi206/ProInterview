/**
 * Rà soát Platform Moderator lần 2 (17/12/2026):
 * 1. Duyệt đúng bản đã xem: khóa học (`reviewVersion`), câu hỏi doanh nghiệp (`expectedUpdatedAt` / `versions`).
 * 2. Moderator gỡ khóa: khóa ra khỏi giỏ hàng, đơn đang chờ thanh toán bị hủy (kể cả mã còn hạn), báo người mua.
 * 3. Công ty được báo khi câu hỏi được duyệt / bị từ chối.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, models, hashQuestionText, videoSvc, generatePiOrderRef;
let platformMod, company, hrA, mentorUser, mentor;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  models = await import("../models/index.js");
  ({ hashQuestionText } = await import("../models/QuestionBank.js"));
  videoSvc = await import("../services/companyQuestionVideoService.js");
  ({ generatePiOrderRef } = await import("../utils/orderRef.js"));
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  http = await startHttpServer((await import("../app.js")).createApp());

  platformMod = await models.User.create({ name: "Platform Mod", email: "rg-pmod@test.local", role: "moderator" });
  company = await models.Company.create({ name: "Công ty RG", slug: `rg-${Date.now()}`, status: "active" });
  hrA = await models.User.create({ name: "HR RG", email: "rg-hr@test.local", role: "company_moderator", companyId: company._id });
  mentorUser = await models.User.create({ name: "Mentor RG", email: "rg-mentor@test.local", role: "mentor" });
  mentor = await models.Mentor.findOneAndUpdate(
    { userId: mentorUser._id },
    { $set: { userId: mentorUser._id, name: "Mentor RG", publicId: "rg-mentor", isActive: true, isVerified: true, pricePerHour: 200000 } },
    { upsert: true, returnDocument: "after" },
  );
});

after(async () => {
  videoSvc?.__setCompanyVideoPregenForTest(null);
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(() => {
  videoSvc.__setCompanyVideoPregenForTest(async (questions) => ({
    videoUrls: questions.map(() => "https://cdn.test/v.mp4"), errors: [], cacheHits: 0, durationMs: 1,
  }));
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api${path}`, {
    method,
    headers: { Authorization: `Bearer ${mintAccessToken(user._id)}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const course = (extra = {}) => models.Course.create({
  mentorId: mentor._id, title: `Khóa ${++seq}`, description: "Mô tả khóa học", level: "basic", price: 200000,
  modules: [{ title: "Chương 1", order: 1, lessons: [{ title: "Bài 1", type: "video", videoUrl: "/uploads/v1.mp4", order: 1 }] }],
  ...extra,
});

describe("1a. Duyệt khóa học đúng bản đã xem", () => {
  it("mentor đổi bản cập nhật sau khi moderator tải danh sách: 409, khóa giữ nguyên; tải lại rồi duyệt được", async () => {
    const c = await course({ status: "pending_update", pendingUpdate: { title: "Bản A", description: "A", price: 200000, modules: [] } });
    const list = await call(platformMod, "GET", "/moderator/courses/pending");
    assert.equal(list.status, 200);
    const seen = list.body.items?.find((i) => String(i._id) === String(c._id)) ?? list.body.courses?.find((i) => String(i._id) === String(c._id));
    assert.ok(seen?.reviewVersion, JSON.stringify(list.body).slice(0, 300));

    await models.Course.updateOne({ _id: c._id }, { $set: { pendingUpdate: { title: "Bản B lén đổi", description: "B", price: 900000, modules: [] } } });
    const stale = await call(platformMod, "PATCH", `/moderator/courses/${c._id}/approve`, { reviewVersion: seen.reviewVersion });
    assert.equal(stale.status, 409, JSON.stringify(stale.body));
    const still = await models.Course.findById(c._id).lean();
    assert.equal(still.status, "pending_update");
    assert.equal(still.title, c.title);

    const again = await call(platformMod, "GET", "/moderator/courses/pending");
    const fresh = (again.body.items ?? again.body.courses).find((i) => String(i._id) === String(c._id));
    assert.notEqual(fresh.reviewVersion, seen.reviewVersion);
    const ok = await call(platformMod, "PATCH", `/moderator/courses/${c._id}/approve`, { reviewVersion: fresh.reviewVersion });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal((await models.Course.findById(c._id).lean()).title, "Bản B lén đổi");
  });

  it("không gửi reviewVersion: duyệt như cũ", async () => {
    const c = await course({ status: "pending_review" });
    const ok = await call(platformMod, "PATCH", `/moderator/courses/${c._id}/approve`, {});
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
  });
});

describe("1b + 3. Duyệt câu hỏi doanh nghiệp", () => {
  const seedQuestion = (text) => models.QuestionBank.create({
    text, originalText: text, textHash: hashQuestionText(text), orgId: company._id, source: "org_template",
    roleCategory: "frontend", competencyId: "teamwork", status: "pending_platform_review",
  });

  it("công ty sửa câu sau khi moderator tải: duyệt lẻ 409, câu vẫn chờ duyệt", async () => {
    const q = await seedQuestion("Câu gốc về teamwork?");
    const seenAt = q.updatedAt.toISOString();
    await new Promise((r) => setTimeout(r, 5));
    await models.QuestionBank.updateOne({ _id: q._id }, { $set: { text: "Câu đã bị sửa?" } });
    const res = await call(platformMod, "POST", `/moderator/company-questions/${q._id}/approve`, { expectedUpdatedAt: seenAt });
    assert.equal(res.status, 409, JSON.stringify(res.body));
    assert.match(res.body.error, /vừa sửa/);
    assert.equal((await models.QuestionBank.findById(q._id).lean()).status, "pending_platform_review");
  });

  it("duyệt hàng loạt: câu vừa bị sửa bỏ qua, trả về `changed`; câu còn lại duyệt và công ty được báo", async () => {
    const a = await seedQuestion("Câu A?");
    const b = await seedQuestion("Câu B?");
    const versions = { [a._id]: a.updatedAt.toISOString(), [b._id]: b.updatedAt.toISOString() };
    await new Promise((r) => setTimeout(r, 5));
    await models.QuestionBank.updateOne({ _id: b._id }, { $set: { text: "Câu B đã sửa?" } });

    const res = await call(platformMod, "POST", "/moderator/company-questions/bulk", { action: "approve", ids: [String(a._id), String(b._id)], versions });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.updated, 1);
    assert.deepEqual(res.body.changed, [String(b._id)]);
    assert.equal((await models.QuestionBank.findById(a._id).lean()).status, "approved");
    assert.equal((await models.QuestionBank.findById(b._id).lean()).status, "pending_platform_review");
    const note = await models.Notification.findOne({ userId: hrA._id, type: "company_question_approved" }).sort({ createdAt: -1 }).lean();
    assert.ok(note, "công ty được báo câu đã duyệt");
  });

  it("từ chối: công ty được báo kèm lý do", async () => {
    const q = await seedQuestion("Câu bị từ chối?");
    const res = await call(platformMod, "POST", `/moderator/company-questions/${q._id}/reject`, { reason: "Câu hỏi trùng ý câu khác" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const note = await models.Notification.findOne({ userId: hrA._id, type: "company_question_rejected" }).sort({ createdAt: -1 }).lean();
    assert.ok(note);
    assert.match(note.body, /trùng ý câu khác/);
  });
});

describe("2. Moderator gỡ khóa", () => {
  it("khóa ra khỏi giỏ hàng; đơn giỏ và đơn mua lẻ đang chờ thanh toán bị hủy, người mua được báo", async () => {
    const c = await course({ status: "published" });
    const other = await course({ status: "published" });
    const buyerCart = await models.User.create({ name: "Khách giỏ", email: "rg-cart@test.local", role: "customer" });
    const buyerSingle = await models.User.create({ name: "Khách lẻ", email: "rg-single@test.local", role: "customer" });
    const browsing = await models.User.create({ name: "Khách xem", email: "rg-browse@test.local", role: "customer" });
    await models.Cart.create({ userId: browsing._id, courseIds: [c._id, other._id] });

    const future = new Date(Date.now() + 10 * 60_000);
    const [e1, e2] = await models.Enrollment.create([
      { userId: buyerCart._id, courseId: c._id, paymentStatus: "pending", paymentMethod: "transfer", paymentExpiresAt: future },
      { userId: buyerCart._id, courseId: other._id, paymentStatus: "pending", paymentMethod: "transfer", paymentExpiresAt: future },
    ]);
    const order = await models.CartOrder.create({
      userId: buyerCart._id, orderRef: generatePiOrderRef(), totalAmount: 400000, status: "pending", paymentExpiresAt: future,
      items: [
        { courseId: c._id, enrollmentId: e1._id, title: c.title, originalPrice: 200000, price: 200000, platformFeeRate: 0.2, platformFee: 40000 },
        { courseId: other._id, enrollmentId: e2._id, title: other.title, originalPrice: 200000, price: 200000, platformFeeRate: 0.2, platformFee: 40000 },
      ],
    });
    await models.Enrollment.updateMany({ _id: { $in: [e1._id, e2._id] } }, { $set: { cartOrderId: order._id } });
    await models.Payment.create([e1, e2].map((e) => ({
      userId: buyerCart._id, type: "course", referenceId: e._id, amount: 200000, provider: "transfer", status: "pending", providerRef: generatePiOrderRef(),
    })));
    const single = await models.Enrollment.create({ userId: buyerSingle._id, courseId: c._id, paymentStatus: "pending", paymentMethod: "transfer", paymentExpiresAt: future });
    await models.Payment.create({ userId: buyerSingle._id, type: "course", referenceId: single._id, amount: 200000, provider: "transfer", status: "pending", providerRef: generatePiOrderRef() });

    const res = await call(platformMod, "PATCH", `/moderator/courses/${c._id}/archive`, { reason: "Nội dung vi phạm bản quyền" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(res.body.voidedPurchases, { orders: 1, enrollments: 1 });

    const cartAfter = await models.Cart.findOne({ userId: browsing._id }).lean();
    assert.deepEqual(cartAfter.courseIds.map(String), [String(other._id)], "khóa bị gỡ ra khỏi giỏ của khách");

    const orderAfter = await models.CartOrder.findById(order._id).lean();
    assert.equal(orderAfter.status, "expired");
    assert.equal(orderAfter.active, false);
    assert.equal(await models.Enrollment.countDocuments({ _id: { $in: [e1._id, e2._id, single._id] } }), 0);
    assert.equal(await models.Payment.countDocuments({ referenceId: { $in: [e1._id, e2._id, single._id] }, status: "pending" }), 0);
    const buyerCartAfter = await models.Cart.findOne({ userId: buyerCart._id }).lean();
    assert.deepEqual(buyerCartAfter.courseIds.map(String), [String(other._id)], "khóa còn lại trả về giỏ người mua");

    assert.ok(await models.Notification.exists({ userId: buyerCart._id, title: "Đơn hàng khóa học đã bị hủy" }));
    assert.ok(await models.Notification.exists({ userId: buyerSingle._id, title: "Đơn mua khóa học đã bị hủy" }));
  });
});
