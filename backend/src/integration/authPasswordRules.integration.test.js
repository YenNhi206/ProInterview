/**
 * Quy tắc email / mật khẩu khi đăng ký, đăng nhập, đổi mật khẩu (Report5 Unit Test DF-01, DF-02, DF-03).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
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

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function post(path, body, headers = {}) {
  const res = await fetch(`${http.baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const LONG_72 = "a".repeat(72);

describe("Quy tắc email và mật khẩu", () => {
  it("DF-01: đăng ký với email sai định dạng bị từ chối, không tạo user", async () => {
    const r = await post("/api/auth/register", { name: "Sai Email", email: "not-an-email", password: "Dev123456" });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, "Email không đúng định dạng.");
    assert.equal(await User.countDocuments({ email: "not-an-email" }), 0);
  });

  it("DF-02: mật khẩu có khoảng trắng đầu/cuối, đăng nhập lại bằng đúng chuỗi đó được", async () => {
    const email = `space-${Date.now()}@test.local`;
    const reg = await post("/api/auth/register", { name: "Space", email, password: "  Dev123456  " });
    assert.equal(reg.status, 201);

    const same = await post("/api/auth/login", { email, password: "  Dev123456  " });
    assert.equal(same.status, 200);
    const trimmed = await post("/api/auth/login", { email, password: "Dev123456" });
    assert.equal(trimmed.status, 200);
  });

  it("DF-02: mật khẩu toàn khoảng trắng bị từ chối", async () => {
    const r = await post("/api/auth/register", { name: "Blank", email: `blank-${Date.now()}@test.local`, password: "        " });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, "Mật khẩu cần ít nhất 6 ký tự.");
  });

  it("DF-03: đăng ký mật khẩu đúng 72 byte được, 73 byte bị từ chối", async () => {
    const ok = await post("/api/auth/register", { name: "Long", email: `long72-${Date.now()}@test.local`, password: LONG_72 });
    assert.equal(ok.status, 201);

    const tooLong = await post("/api/auth/register", { name: "Long", email: `long73-${Date.now()}@test.local`, password: `${LONG_72}X` });
    assert.equal(tooLong.status, 400);
    assert.match(tooLong.body.error, /^Mật khẩu dài tối đa 72 byte/);
  });

  it("DF-03: ký tự có dấu tính theo byte (25 chữ 'ệ' = 75 byte) bị từ chối", async () => {
    const r = await post("/api/auth/register", { name: "Dấu", email: `utf8-${Date.now()}@test.local`, password: "ệ".repeat(25) });
    assert.equal(r.status, 400);
  });

  it("DF-03: đổi mật khẩu mới dài 73 byte bị từ chối", async () => {
    const email = `patch-${Date.now()}@test.local`;
    await post("/api/auth/register", { name: "Patch", email, password: "Dev123456" });
    const user = await User.findOne({ email });
    const res = await fetch(`${http.baseUrl}/api/auth/me`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
      body: JSON.stringify({ currentPassword: "Dev123456", newPassword: `${LONG_72}X` }),
    });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /^Mật khẩu mới dài tối đa 72 byte/);
  });
});
