/**
 * A-01 (đề xuất am): Admin cấp / thu hồi Platform Moderator qua `PATCH /api/users/:id/role` (FE /admin/users/:id).
 * - Chỉ 1 Platform Moderator (quyết định #15): cấp người thứ hai → 409.
 * - Không gán `company_moderator` (HR chỉ vào qua lời mời) và không đổi role tài khoản HR công ty.
 * - Chỉ admin gọi được.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness, http, User, admin;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
  admin = await User.create({ name: "Admin", email: "role-admin@test.local", role: "admin" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

const mk = (role, extra = {}) => User.create({ name: `U${++seq}`, email: `role-${seq}@test.local`, role, ...extra });
async function setRole(actor, userId, role) {
  const res = await fetch(`${http.baseUrl}/api/users/${userId}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(actor._id)}` },
    body: JSON.stringify({ role }),
  });
  return { status: res.status, body: await res.json() };
}

describe("Admin cấp / thu hồi Platform Moderator", () => {
  it("cấp cho ứng viên; người thứ hai bị 409 kèm email người đang giữ; thu hồi xong thì cấp được người khác", async () => {
    const a = await mk("customer");
    const b = await mk("customer");
    assert.equal((await setRole(admin, a._id, "moderator")).status, 200);
    assert.equal((await User.findById(a._id).lean()).role, "moderator");

    const second = await setRole(admin, b._id, "moderator");
    assert.equal(second.status, 409);
    assert.match(second.body.error, new RegExp(a.email.replace(/\./g, "\.")));

    assert.equal((await setRole(admin, a._id, "customer")).status, 200);
    assert.equal((await setRole(admin, b._id, "moderator")).status, 200);
    await setRole(admin, b._id, "customer");
  });

  it("không gán company_moderator, không đổi role tài khoản HR công ty", async () => {
    const c = await mk("customer");
    assert.equal((await setRole(admin, c._id, "company_moderator")).status, 400);
    const hr = await mk("company_moderator");
    const res = await setRole(admin, hr._id, "customer");
    assert.equal(res.status, 409);
    assert.match(res.body.error, /trang Công ty/);
    assert.equal((await User.findById(hr._id).lean()).role, "company_moderator");
  });

  it("chỉ admin gọi được; không đổi role tài khoản admin", async () => {
    const c = await mk("customer");
    const other = await mk("customer");
    assert.equal((await setRole(c, other._id, "moderator")).status, 403);
    const admin2 = await mk("admin");
    assert.equal((await setRole(admin, admin2._id, "customer")).status, 403);
  });
});
