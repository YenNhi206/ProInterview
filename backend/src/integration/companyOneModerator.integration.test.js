/**
 * CO-01 (đề xuất al, quyết định 7, BR-36): mỗi công ty 1 Company Moderator.
 * - Công ty đã có HR đang hoạt động: mời email khác → 409; mời lại đúng HR đó vẫn được.
 * - Có lời mời chờ nhận cho email khác: mời người mới → 409 cho tới khi Admin thu hồi.
 * - HR cũ bị khóa thì mời được người mới.
 * - Lời mời cũ (tạo trước luật này) cho người thứ hai: nhận lời mời → 409.
 * - Thu hồi: chỉ lời mời `pending` của đúng công ty.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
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
let CompanyInvite;
let TERMS;
let admin;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Company } = await import("../models/Company.js"));
  ({ CompanyInvite } = await import("../models/CompanyInvite.js"));
  ({ RUBRIC_SHARING_TERMS: TERMS } = await import("../config/rubricSharingTerms.js"));
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  admin = await User.create({ name: "Admin", email: `admin-one-mod-${Date.now()}@test.local`, role: "admin" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const uniq = (prefix) => `${prefix}-${Date.now()}-${++seq}@test.local`;

async function newCompany() {
  seq += 1;
  return Company.create({ name: `Công ty ${seq}`, slug: `one-mod-${Date.now()}-${seq}`, status: "active" });
}

async function adminPost(path, body = {}) {
  const res = await fetch(`${http.baseUrl}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${mintAccessToken(admin._id)}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const invite = (companyId, email) => adminPost(`/api/admin/companies/${companyId}/invites`, { email });
const revoke = (companyId, inviteId) => adminPost(`/api/admin/companies/${companyId}/invites/${inviteId}/revoke`);

async function accept(token) {
  const res = await fetch(`${http.baseUrl}/api/company-invites/accept`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, name: "HR", password: "Password123!", acceptRubricTerms: true, termsVersion: TERMS.version }),
  });
  return { status: res.status, body: await res.json() };
}

const tokenOf = (res) => res.body.inviteUrl.split("/").pop();

describe("CO-01 — mỗi công ty 1 Company Moderator (quyết định 7)", () => {
  it("công ty đã có HR đang hoạt động: mời email khác bị từ chối 409, mời lại đúng HR đó vẫn được", async () => {
    const co = await newCompany();
    const hrEmail = uniq("hr");
    await User.create({ name: "HR hiện tại", email: hrEmail, role: "company_moderator", companyId: co._id });

    const other = await invite(co._id, uniq("hr2"));
    assert.equal(other.status, 409);
    assert.match(other.body.error, /đã có Company Moderator/);
    assert.match(other.body.error, new RegExp(hrEmail.replace(/[.]/g, "\\.")));

    const same = await invite(co._id, hrEmail);
    assert.equal(same.status, 201);
  });

  it("HR cũ bị khóa thì mời được người mới và người mới nhận lời mời được", async () => {
    const co = await newCompany();
    await User.create({ name: "HR đã nghỉ", email: uniq("hr-old"), role: "company_moderator", companyId: co._id, isActive: false });

    const res = await invite(co._id, uniq("hr-new"));
    assert.equal(res.status, 201);
    const acc = await accept(tokenOf(res));
    assert.equal(acc.status, 201);
    assert.equal(acc.body.user.role, "company_moderator");
  });

  it("đang có lời mời chờ nhận cho email khác: 409 tới khi thu hồi; mời lại cùng email thì thay lời mời cũ", async () => {
    const co = await newCompany();
    const firstEmail = uniq("first");
    const first = await invite(co._id, firstEmail);
    assert.equal(first.status, 201);

    const blocked = await invite(co._id, uniq("second"));
    assert.equal(blocked.status, 409);
    assert.match(blocked.body.error, /lời mời chờ nhận/);

    // Mời lại cùng email: lời mời cũ bị thu hồi, tạo lời mời mới.
    const again = await invite(co._id, firstEmail);
    assert.equal(again.status, 201);
    assert.equal((await CompanyInvite.findById(first.body.invite._id).lean()).status, "revoked");

    const rv = await revoke(co._id, again.body.invite._id);
    assert.equal(rv.status, 200);
    assert.equal(rv.body.invite.status, "revoked");
    // Link đã thu hồi không nhận được nữa.
    assert.equal((await accept(tokenOf(again))).status, 400);

    const now = await invite(co._id, uniq("second"));
    assert.equal(now.status, 201);
  });

  it("lời mời chờ nhận đã hết hạn không chặn lời mời mới", async () => {
    const co = await newCompany();
    await CompanyInvite.create({
      companyId: co._id,
      email: uniq("expired"),
      tokenHash: crypto.randomBytes(16).toString("hex"),
      expiresAt: new Date(Date.now() - 1000),
    });
    assert.equal((await invite(co._id, uniq("fresh"))).status, 201);
  });

  it("lời mời cũ cho người thứ hai (tạo trước luật này): nhận lời mời bị từ chối 409, lời mời vẫn pending", async () => {
    const co = await newCompany();
    await User.create({ name: "HR hiện tại", email: uniq("hr-cur"), role: "company_moderator", companyId: co._id });
    const rawToken = crypto.randomBytes(24).toString("hex");
    const legacy = await CompanyInvite.create({
      companyId: co._id,
      email: uniq("legacy"),
      tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"),
      expiresAt: new Date(Date.now() + 86400000),
    });

    const acc = await accept(rawToken);
    assert.equal(acc.status, 409);
    assert.match(acc.body.error, /đã có Company Moderator/);
    assert.equal((await CompanyInvite.findById(legacy._id).lean()).status, "pending");
    assert.equal(await User.countDocuments({ email: legacy.email }), 0);
  });

  it("thu hồi: lời mời đã nhận → 409, lời mời của công ty khác → 404", async () => {
    const co = await newCompany();
    const otherCo = await newCompany();
    const res = await invite(co._id, uniq("acc"));
    assert.equal((await accept(tokenOf(res))).status, 201);

    assert.equal((await revoke(co._id, res.body.invite._id)).status, 409);
    assert.equal((await revoke(otherCo._id, res.body.invite._id)).status, 404);
    assert.equal((await revoke(co._id, "khong-hop-le")).status, 400);
  });
});
