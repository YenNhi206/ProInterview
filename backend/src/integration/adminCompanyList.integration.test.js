/**
 * Trang admin Đối tác doanh nghiệp (A-02): `GET /api/admin/companies`.
 * - Mỗi công ty kèm HR đang giữ, lời mời chờ nhận, số tin đang tuyển, số gói luyện đang chạy.
 * - `summary` đếm trên toàn bộ công ty (không theo bộ lọc): tổng, hoạt động, tạm khóa, chưa có HR.
 * - Tìm kiếm có ký tự đặc biệt của regex không làm lỗi 500.
 * - Website nhập thiếu `https://` được thêm vào khi tạo và khi sửa.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  applyTestEnv,
  startMongoHarness,
  stopMongoHarness,
  startHttpServer,
  stopHttpServer,
  mintAccessToken,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness;
let http;
let User;
let Company;
let admin;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Company } = await import("../models/Company.js"));
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  admin = await User.create({ name: "Admin", email: `admin-co-list-${Date.now()}@test.local`, role: "admin" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function api(method, path, body) {
  const res = await fetch(`${http.baseUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${mintAccessToken(admin._id)}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

describe("GET /api/admin/companies — tình hình từng công ty", () => {
  it("trả HR, lời mời chờ nhận, tin đang tuyển, gói luyện đang chạy và số tổng", async () => {
    const db = mongoose.connection.db;
    const now = Date.now();
    const withHr = await Company.create({ name: "Alpha Tech", slug: `alpha-${now}`, status: "active" });
    const invited = await Company.create({ name: "Beta Soft", slug: `beta-${now}`, status: "active" });
    const locked = await Company.create({ name: "Gamma Corp", slug: `gamma-${now}`, status: "suspended" });

    await User.create({ name: "HR Alpha", email: `hr-alpha-${now}@test.local`, role: "company_moderator", companyId: withHr._id });
    await User.create({ name: "HR cũ", email: `hr-old-${now}@test.local`, role: "company_moderator", companyId: invited._id, isActive: false });
    await db.collection("companyinvites").insertOne({
      companyId: invited._id, email: "hr@beta.test", tokenHash: `t-${now}`, status: "pending",
      expiresAt: new Date(now + 86_400_000), createdAt: new Date(),
    });
    await db.collection("job_posts").insertMany([
      { companyId: withHr._id, title: "A", status: "published", closesAt: null },
      { companyId: withHr._id, title: "B", status: "published", closesAt: new Date(now + 86_400_000) },
      { companyId: withHr._id, title: "C (hết hạn)", status: "published", closesAt: new Date(now - 86_400_000) },
      { companyId: withHr._id, title: "D (nháp)", status: "draft", closesAt: null },
    ]);
    // Mỗi gói một ứng viên + job riêng: index `candidate_job_open_unique` coi hai gói đang mở thiếu cả hai trường là
    // trùng (cùng null). Index có kịp tạo trước lần chèn hay không tùy thứ tự chạy, nên thiếu thì test lúc hỏng lúc không.
    const oid = () => new mongoose.Types.ObjectId();
    await db.collection("company_practices").insertMany([
      { companyId: withHr._id, candidateId: oid(), jobPostId: oid(), status: "active" },
      { companyId: withHr._id, candidateId: oid(), jobPostId: oid(), status: "pending_payment" },
      { companyId: withHr._id, candidateId: oid(), jobPostId: oid(), status: "completed" },
    ]);

    const res = await api("GET", "/api/admin/companies?limit=100");
    assert.equal(res.status, 200);
    const byName = Object.fromEntries(res.body.items.map((c) => [c.name, c]));

    assert.equal(byName["Alpha Tech"].moderator.name, "HR Alpha");
    assert.equal(byName["Alpha Tech"].pendingInvite, null);
    assert.equal(byName["Alpha Tech"].openJobs, 2);
    assert.equal(byName["Alpha Tech"].runningPractices, 2);

    assert.equal(byName["Beta Soft"].moderator, null, "HR đã khóa không tính");
    assert.equal(byName["Beta Soft"].pendingInvite.email, "hr@beta.test");
    assert.equal(byName["Gamma Corp"].openJobs, 0);

    const s = res.body.summary;
    assert.equal(s.total, 3);
    assert.equal(s.active, 2);
    assert.equal(s.suspended, 1);
    assert.equal(s.withoutModerator, 2);

    // Bộ lọc chỉ đổi danh sách, không đổi số tổng.
    const onlyLocked = await api("GET", "/api/admin/companies?status=suspended");
    assert.deepEqual(onlyLocked.body.items.map((c) => c.name), ["Gamma Corp"]);
    assert.equal(onlyLocked.body.summary.total, 3);
  });

  it("tìm kiếm có ký tự đặc biệt không lỗi 500", async () => {
    const res = await api("GET", `/api/admin/companies?search=${encodeURIComponent("(c++")}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.items, []);
  });

  it("website thiếu https:// được thêm khi tạo và khi sửa", async () => {
    const created = await api("POST", "/api/admin/companies", { name: "Delta", website: "delta.vn" });
    assert.equal(created.status, 201);
    assert.equal(created.body.company.website, "https://delta.vn");

    const updated = await api("PATCH", `/api/admin/companies/${created.body.company._id}`, { website: "http://delta.com.vn" });
    assert.equal(updated.body.company.website, "http://delta.com.vn");

    const cleared = await api("PATCH", `/api/admin/companies/${created.body.company._id}`, { website: "" });
    assert.equal(cleared.body.company.website, "");
  });
});

describe("POST /api/admin/companies/:id/invites — gửi email lời mời", () => {
  it("máy chủ chưa cấu hình mail: lời mời vẫn tạo, báo emailSent=false kèm liên kết để gửi tay", async () => {
    const co = await Company.create({ name: "Epsilon", slug: `eps-${Date.now()}`, status: "active" });
    const res = await api("POST", `/api/admin/companies/${co._id}/invites`, { email: "hr@eps.test" });
    assert.equal(res.status, 201);
    assert.equal(res.body.emailSent, false);
    assert.match(res.body.emailError, /chưa cấu hình/);
    assert.match(res.body.inviteUrl, /\/company-invite\/[a-f0-9]{64}$/);
    assert.match(res.body.message, /gửi tay/);
  });
});
