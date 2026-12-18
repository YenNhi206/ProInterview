/**
 * Rà nghiệp vụ trang Đối tác doanh nghiệp (A-02), 4 lỗ hổng:
 * 1. Khóa người dùng là cố vấn đang hoạt động ở trang Người dùng → 409 kèm `mentorId` (phải khóa ở trang Cố vấn).
 *    Cố vấn đã khóa thì khóa được tài khoản; mở tài khoản không tự mở lại cố vấn đã duyệt.
 * 2. Công ty không có HR đang hoạt động: gói luyện không hiện là đang bán, mua → 409.
 * 3. Nhận lời mời khi tài khoản đang là HR của công ty khác → 409, không chuyển công ty.
 * 4. Nhận lời mời mới (mời lại chính HR): mở lại tài khoản đã khóa, đăng xuất mọi phiên cũ.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newAdmin, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();

let harness, http, call, admin, TERMS;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  ({ RUBRIC_SHARING_TERMS: TERMS } = await import("../config/rubricSharingTerms.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const tokenOf = (res) => res.body.inviteUrl.split("/").pop();
const invite = (companyId, email) => call(admin, `/api/admin/companies/${companyId}/invites`, "POST", { email });
const accept = (token) =>
  call(null, "/api/company-invites/accept", "POST", {
    token, name: "HR Mới", password: "Password123!", acceptRubricTerms: true, termsVersion: TERMS.version,
  });

describe("1. Khóa người dùng là cố vấn", () => {
  async function newMentor({ verified = true } = {}) {
    seq += 1;
    const user = await M.User.create({ name: `Cố vấn ${seq}`, email: `lh-mentor-${seq}-${Date.now()}@test.local`, role: "mentor" });
    await M.Mentor.updateOne(
      { userId: user._id },
      { $setOnInsert: { name: user.name, title: "Mentor", company: "—", pricePerHour: 100000 } },
      { upsert: true },
    );
    await M.Mentor.updateOne({ userId: user._id }, { $set: { isVerified: verified, isActive: true, status: "active" } });
    return { user, mentor: await M.Mentor.findOne({ userId: user._id }).lean() };
  }

  it("cố vấn đang hoạt động → 409 kèm mentorId, tài khoản và cố vấn giữ nguyên", async () => {
    const { user, mentor } = await newMentor();
    const res = await call(admin, `/api/admin/users/${user._id}/status`, "PATCH", { isActive: false, reason: "Vi phạm điều khoản" });
    assert.equal(res.status, 409);
    assert.equal(res.body.mentorId, String(mentor._id));
    assert.match(res.body.error, /trang Cố vấn/);
    assert.notEqual((await M.User.findById(user._id).lean()).isActive, false);
    assert.equal((await M.Mentor.findById(mentor._id).lean()).status, "active");
  });

  it("cố vấn đã khóa ở trang Cố vấn → khóa được tài khoản; mở tài khoản không mở lại cố vấn", async () => {
    const { user, mentor } = await newMentor();
    await M.Mentor.updateOne({ _id: mentor._id }, { $set: { isActive: false, available: false, status: "suspended" } });

    const lock = await call(admin, `/api/admin/users/${user._id}/status`, "PATCH", { isActive: false, reason: "Vi phạm điều khoản" });
    assert.equal(lock.status, 200);
    assert.equal((await M.User.findById(user._id).lean()).isActive, false);

    const unlock = await call(admin, `/api/admin/users/${user._id}/status`, "PATCH", { isActive: true });
    assert.equal(unlock.status, 200);
    assert.equal((await M.User.findById(user._id).lean()).isActive, true);
    const m = await M.Mentor.findById(mentor._id).lean();
    assert.equal(m.status, "suspended", "mở cố vấn ở trang Cố vấn");
    assert.equal(m.isActive, false);
  });

  it("hồ sơ cố vấn chưa duyệt đi theo tài khoản như trước", async () => {
    const { user, mentor } = await newMentor({ verified: false });
    assert.equal((await call(admin, `/api/admin/users/${user._id}/status`, "PATCH", { isActive: false, reason: "Vi phạm điều khoản" })).status, 200);
    assert.equal((await M.Mentor.findById(mentor._id).lean()).status, "suspended");
    assert.equal((await call(admin, `/api/admin/users/${user._id}/status`, "PATCH", { isActive: true })).status, 200);
    assert.equal((await M.Mentor.findById(mentor._id).lean()).status, "active");
  });
});

describe("2. Gói luyện khi công ty không có HR", () => {
  it("HR bị khóa: trang job không bán gói, mua → 409; có HR lại thì mua được", async () => {
    const company = await newCompany();
    const job = await newPracticeJob(company); // tạo kèm 1 HR
    const hr = await M.User.findOne({ companyId: company._id, role: "company_moderator" });
    const { user, cv } = await newCandidate();

    const before = await call(user, `/api/jobs/${job._id}`);
    assert.equal(before.body.job?.practice?.enabled ?? before.body.practice?.enabled, true);

    await M.User.updateOne({ _id: hr._id }, { $set: { isActive: false } });
    const detail = await call(user, `/api/jobs/${job._id}`);
    assert.equal(detail.body.job?.practice?.enabled ?? detail.body.practice?.enabled, false);
    const list = await call(user, `/api/jobs?company=${company.slug}`);
    assert.equal(list.body.jobs[0].practice.enabled, false);

    const buy = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
    assert.equal(buy.status, 409);
    assert.match(buy.body.error, /chưa có người phụ trách/);
    assert.equal(await M.CompanyPractice.countDocuments({ jobPostId: job._id }), 0);

    await newCompanyModerator(company);
    const again = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
    assert.equal(again.status, 201, JSON.stringify(again.body));
  });
});

describe("3–4. Nhận lời mời", () => {
  it("đang là HR công ty khác → 409, không chuyển công ty", async () => {
    const x = await newCompany();
    const y = await newCompany();
    const email = `lh-two-${Date.now()}@test.local`;
    // Mời cả hai khi email chưa có tài khoản, nhận X trước.
    const invX = await invite(x._id, email);
    const invY = await invite(y._id, email);
    assert.equal(invX.status, 201);
    assert.equal(invY.status, 201);
    assert.equal((await accept(tokenOf(invX))).status, 201);

    const res = await accept(tokenOf(invY));
    assert.equal(res.status, 409);
    assert.match(res.body.error, /công ty khác/);
    const user = await M.User.findOne({ email }).lean();
    assert.equal(String(user.companyId), String(x._id));
    assert.equal((await M.CompanyInvite.findOne({ companyId: y._id, email }).lean()).status, "pending");
  });

  it("mời lại HR đã khóa của cùng công ty: nhận xong thì mở tài khoản, đăng xuất phiên cũ", async () => {
    const company = await newCompany();
    const email = `lh-relock-${Date.now()}@test.local`;
    const hr = await newCompanyModerator(company, {
      email,
      isActive: false,
      tokenVersion: 3,
      authSessions: [{ tokenHash: "x", expiresAt: new Date(Date.now() + 86_400_000) }],
    });

    const inv = await invite(company._id, email);
    assert.equal(inv.status, 201, JSON.stringify(inv.body));
    const res = await accept(tokenOf(inv));
    assert.equal(res.status, 201, JSON.stringify(res.body));

    const after = await M.User.findById(hr._id).select("+authSessions").lean();
    assert.equal(after.isActive, true);
    assert.equal(after.tokenVersion, 4);
    // Nhận lời mời tự đăng nhập (1 phiên mới); phiên cũ phải bị xóa.
    assert.ok(after.authSessions.every((x) => x.tokenHash !== "x"), "phiên cũ còn sót");
    assert.ok(after.authSessions.length <= 1);
  });
});
