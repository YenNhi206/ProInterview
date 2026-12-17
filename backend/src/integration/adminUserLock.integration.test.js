/**
 * Trang admin Người dùng: `PATCH /api/admin/users/:id/status` và `GET /api/admin/users`.
 * - Không tự khóa mình, không khóa tài khoản admin khác, khóa phải có lý do (≤ 500 ký tự).
 * - Khóa lưu `adminLock` {reason, lockedAt, lockedBy}, đăng xuất mọi phiên; mở khóa xóa `adminLock`.
 * - Danh sách kèm công ty của HR, trạng thái cố vấn, gói còn hạn, tài khoản đã đóng và tổng số.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import { M, initPracticeFixtures, makeCaller, newAdmin, newCompany, newCompanyModerator } from "../test_helpers/companyPracticeFixtures.js";
import { LearningPath } from "../models/index.js";
import { MentorshipRequest } from "../models/MentorshipRequest.js";

applyTestEnv();

let harness, http, call, admin;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const newUser = (overrides = {}) => {
  seq += 1;
  return M.User.create({ name: `Người ${seq}`, email: `ul-${seq}-${Date.now()}@test.local`, role: "customer", ...overrides });
};
const setStatus = (target, body) => call(admin, `/api/admin/users/${target._id}/status`, "PATCH", body);

describe("PATCH /api/admin/users/:id/status", () => {
  it("không tự khóa mình, không khóa admin khác", async () => {
    const self = await setStatus(admin, { isActive: false, reason: "thử" });
    assert.equal(self.status, 400);
    assert.match(self.body.error, /chính mình/);

    const other = await newAdmin();
    const res = await setStatus(other, { isActive: false, reason: "thử" });
    assert.equal(res.status, 409);
    assert.notEqual((await M.User.findById(other._id).lean()).isActive, false);
  });

  it("khóa phải có lý do, tối đa 500 ký tự", async () => {
    const u = await newUser();
    assert.equal((await setStatus(u, { isActive: false })).status, 400);
    assert.equal((await setStatus(u, { isActive: false, reason: "   " })).status, 400);
    assert.equal((await setStatus(u, { isActive: false, reason: "x".repeat(501) })).status, 400);
    assert.notEqual((await M.User.findById(u._id).lean()).isActive, false);
  });

  it("khóa lưu lý do, đăng xuất phiên; mở khóa xóa lý do", async () => {
    const u = await newUser({ tokenVersion: 2 });
    const res = await setStatus(u, { isActive: false, reason: "Spam đánh giá" });
    assert.equal(res.status, 200);
    let doc = await M.User.findById(u._id).lean();
    assert.equal(doc.isActive, false);
    assert.equal(doc.tokenVersion, 3);
    assert.equal(doc.adminLock.reason, "Spam đánh giá");
    assert.equal(String(doc.adminLock.lockedBy), String(admin._id));

    assert.equal((await setStatus(u, { isActive: true })).status, 200);
    doc = await M.User.findById(u._id).lean();
    assert.equal(doc.isActive, true);
    assert.equal(doc.adminLock, null);
  });

  it("tài khoản đã đóng → 409", async () => {
    const u = await newUser({ accountClosedAt: new Date(), isActive: false });
    assert.equal((await setStatus(u, { isActive: true })).status, 409);
  });
});

describe("GET /api/admin/users", () => {
  it("kèm công ty của HR, trạng thái cố vấn, gói còn hạn, tổng số", async () => {
    const company = await newCompany({ name: "Công ty Zeta" });
    const hr = await newCompanyModerator(company);
    const expired = await newUser({ plan: "starter_pro", planExpiresAt: new Date(Date.now() - 86_400_000) });
    const paid = await newUser({ plan: "elite_pro", planExpiresAt: new Date(Date.now() + 86_400_000) });
    const mentorUser = await newUser({ role: "mentor" });
    await M.Mentor.updateOne(
      { userId: mentorUser._id },
      { $setOnInsert: { name: "M", title: "Mentor", company: "—", pricePerHour: 100000 }, $set: { isVerified: true, status: "active" } },
      { upsert: true },
    );

    const res = await call(admin, "/api/admin/users?limit=1000");
    assert.equal(res.status, 200);
    assert.equal(res.body.total, await M.User.countDocuments());
    const byId = Object.fromEntries(res.body.users.map((u) => [String(u._id), u]));

    assert.equal(byId[String(hr._id)].company.name, "Công ty Zeta");
    assert.equal(byId[String(expired._id)].planActive, false);
    assert.equal(byId[String(paid._id)].planActive, true);
    assert.equal(byId[String(mentorUser._id)].mentor.status, "active");
    assert.equal(byId[String(mentorUser._id)].mentor.isVerified, true);
    assert.equal(byId[String(paid._id)].mentor, null);
    assert.equal(byId[String(paid._id)].passwordHash, undefined);
  });
});

const newActiveMentor = async () => {
  const user = await newUser({ role: "mentor" });
  await M.Mentor.updateOne(
    { userId: user._id },
    { $setOnInsert: { name: user.name, title: "Mentor", company: "—", pricePerHour: 100000 }, $set: { isVerified: true, isActive: true, status: "active" } },
    { upsert: true },
  );
  return { user, mentor: await M.Mentor.findOne({ userId: user._id }).lean() };
};

const openRequestOf = (owner) =>
  MentorshipRequest.collection
    .insertOne({
      userId: owner._id,
      title: "Cần luyện phỏng vấn",
      position: "Backend",
      description: "Mô tả",
      sessionType: "mock_interview",
      status: "open",
      cvName: "cv.pdf",
      jdName: "jd.pdf",
      cvData: Buffer.from("cv"),
      jdData: Buffer.from("jd"),
      offers: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .then((r) => r.insertedId);

describe("Lỗ hổng quanh khóa tài khoản", () => {
  it("đổi role cố vấn đang hoạt động qua API role → 409 kèm mentorId", async () => {
    const { user, mentor } = await newActiveMentor();
    const res = await call(admin, `/api/users/${user._id}/role`, "PATCH", { role: "customer" });
    assert.equal(res.status, 409);
    assert.equal(res.body.mentorId, String(mentor._id));
    assert.equal((await M.User.findById(user._id).lean()).role, "mentor");
  });

  it("yêu cầu của ứng viên bị khóa không hiện cho cố vấn, gửi đề nghị → 409", async () => {
    const { user: mentorUser } = await newActiveMentor();
    const active = await newUser();
    const locked = await newUser({ isActive: false });
    const activeReq = await openRequestOf(active);
    const lockedReq = await openRequestOf(locked);

    const list = await call(mentorUser, "/api/mentorship-requests");
    assert.equal(list.status, 200);
    const ids = list.body.requests.map((r) => String(r._id ?? r.id));
    assert.ok(ids.includes(String(activeReq)));
    assert.ok(!ids.includes(String(lockedReq)));

    const offer = await call(mentorUser, `/api/mentorship-requests/${lockedReq}/offers`, "POST", {
      message: "Tôi có thể giúp bạn luyện phỏng vấn backend.",
      availability: "Tối thứ 3, thứ 5",
    });
    assert.equal(offer.status, 409);
  });

  it("ảnh hưởng khi khóa ứng viên có đếm lộ trình đang học", async () => {
    const { mentor } = await newActiveMentor();
    const candidate = await newUser();
    for (const status of ["active", "pending_payment", "completed"]) {
      const mentorshipRequestId = await openRequestOf(candidate);
      await LearningPath.collection.insertOne({ candidateId: candidate._id, mentorId: mentor._id, mentorshipRequestId, status });
    }
    const res = await call(admin, `/api/admin/users/${candidate._id}/impact`);
    assert.equal(res.status, 200);
    assert.equal(res.body.impact.asStudent.activeLearningPaths, 2);
  });
});

describe("Cố vấn cũ không có trường status", () => {
  it("vẫn được coi là đang hoạt động: khóa và đổi role đều 409", async () => {
    const { user, mentor } = await newActiveMentor();
    await M.Mentor.collection.updateOne({ _id: mentor._id }, { $unset: { status: "" } });
    const lock = await setStatus(user, { isActive: false, reason: "Thử khóa" });
    assert.equal(lock.status, 409);
    assert.equal(lock.body.mentorId, String(mentor._id));
    const role = await call(admin, `/api/users/${user._id}/role`, "PATCH", { role: "customer" });
    assert.equal(role.status, 409);
    const detail = await call(admin, `/api/admin/users/${user._id}`);
    assert.equal(detail.body.user.mentor.status, "active");
  });
});

describe("GET /api/admin/users/:id", () => {
  it("kèm công ty của HR, gói còn hạn, đăng nhập Google; không lộ mật khẩu", async () => {
    const company = await newCompany({ name: "Công ty Eta" });
    const hr = await newCompanyModerator(company);
    await M.User.updateOne({ _id: hr._id }, { $set: { googleId: `g-${Date.now()}`, plan: "starter_pro", planExpiresAt: new Date(Date.now() + 86_400_000) } });
    const res = await call(admin, `/api/admin/users/${hr._id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.user.company.name, "Công ty Eta");
    assert.equal(res.body.user.companyId, undefined);
    assert.equal(res.body.user.planActive, true);
    assert.equal(res.body.user.hasGoogleLogin, true);
    assert.equal(res.body.user.mentor, null);
    assert.equal(res.body.user.passwordHash, undefined);
    assert.deepEqual(res.body.user.stats, { bookingsCount: 0, enrollmentsCount: 0 });
  });
});

describe("GET /api/admin/users/:id: roleStats theo vai trò", () => {
  const detail = async (u) => (await call(admin, `/api/admin/users/${u._id}`)).body.user.roleStats;

  it("ứng viên: lịch hẹn, lộ trình đang học", async () => {
    const { mentor } = await newActiveMentor();
    const u = await newUser();
    await LearningPath.collection.insertOne({ candidateId: u._id, mentorId: mentor._id, mentorshipRequestId: await openRequestOf(u), status: "active" });
    const s = await detail(u);
    assert.equal(s.kind, "customer");
    assert.equal(s.activeLearningPaths, 1);
    assert.equal(s.bookingsCount, 0);
  });

  it("cố vấn: đánh giá, ví, lộ trình đang dạy", async () => {
    const { user, mentor } = await newActiveMentor();
    await M.Mentor.updateOne({ _id: mentor._id }, { $set: { "stats.rating": 4.5, "stats.reviewCount": 6, "finance.availableBalance": 300000 } });
    const learner = await newUser();
    await LearningPath.collection.insertOne({ candidateId: learner._id, mentorId: mentor._id, mentorshipRequestId: await openRequestOf(learner), status: "active" });
    const s = await detail(user);
    assert.equal(s.kind, "mentor");
    assert.equal(s.rating, 4.5);
    assert.equal(s.reviewCount, 6);
    assert.equal(s.availableBalance, 300000);
    assert.equal(s.activeLearningPaths, 1);
    assert.equal(s.completedSessions, 0);
  });

  it("HR công ty, moderator, admin có số liệu riêng", async () => {
    const hr = await newCompanyModerator(await newCompany({ name: "Công ty Theta" }));
    const hrStats = await detail(hr);
    assert.equal(hrStats.kind, "company_moderator");
    assert.equal(hrStats.hasCompany, true);
    assert.equal(hrStats.publishedJobs, 0);

    const mod = await newUser({ role: "moderator" });
    assert.deepEqual(await detail(mod), { kind: "moderator", inReview: 0, resolvedItems: 0, finalizedSessions: 0, reviewedQuestions: 0 });

    const adminStats = await detail(admin);
    assert.equal(adminStats.kind, "admin");
    assert.ok(adminStats.actions30d >= 0);
  });
});
