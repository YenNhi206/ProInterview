/**
 * Integration IV-18: cấu hình hệ thống do Admin chỉnh (`GET/PATCH /api/admin/settings`).
 * Ngưỡng im lặng chụp vào `plan.silence` lúc tạo buổi: buổi tạo sau nhận ngưỡng mới, buổi đã tạo giữ ngưỡng cũ.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv,
  startMongoHarness,
  stopMongoHarness,
  mintAccessToken,
  startHttpServer,
  stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness;
let http;
let User;
let SystemSetting;
let InterviewSession;
let admin;
let moderator;
let seq = 0;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ SystemSetting } = await import("../models/SystemSetting.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  const { QuestionBank } = await import("../models/QuestionBank.js");
  const { syncFresherSkills, loadFresherSkillData } = await import("../services/interviewSkillCatalogService.js");
  const { syncFresherQuestions } = await import("../services/interviewQuestionSeedService.js");
  const { syncFresherScripts } = await import("../services/interviewScriptService.js");
  const log = () => {};
  await QuestionBank.init();
  await SystemSetting.init();
  await syncFresherSkills({ log });
  await syncFresherQuestions({ log });
  await syncFresherScripts({ log, roles: loadFresherSkillData().roles });
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  admin = await User.create({ name: "Admin IV-18", email: `admin-iv18-${Date.now()}@test.local`, role: "admin" });
  moderator = await User.create({ name: "Mod IV-18", email: `mod-iv18-${Date.now()}@test.local`, role: "moderator" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await SystemSetting.deleteMany({});
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

async function createSession() {
  seq += 1;
  const user = await User.create({
    name: "Ứng viên IV-18",
    email: `cus-iv18-${seq}-${Date.now()}@test.local`,
    role: "customer",
    plan: "free",
    quota: { cvAnalysisLimit: 3, interviewLimit: 10 },
  });
  const r = await call(user, "POST", "/api/interviews/sessions", { hrGender: "female", roleCategory: "frontend", salary: 12 });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.session;
}

describe("Cấu hình hệ thống (IV-18)", () => {
  it("GET trả mặc định 10 / 8 / 2 kèm danh mục khoảng hợp lệ", async () => {
    const { status, body } = await call(admin, "GET", "/api/admin/settings");
    assert.equal(status, 200);
    assert.deepEqual(body.settings.interview, { silenceCheckAfterSec: 10, repromptWaitSec: 8, maxReprompts: 2 });
    const t1 = body.schema.interview.find((d) => d.name === "silenceCheckAfterSec");
    assert.equal(t1.default, 10);
    assert.ok(t1.min < t1.max && t1.label);
  });

  it("Admin đổi ngưỡng: buổi tạo sau nhận ngưỡng mới, buổi đã tạo giữ ngưỡng cũ", async () => {
    const before = await createSession();
    assert.deepEqual(before.plan.silence, { silenceCheckAfterSec: 10, repromptWaitSec: 8, maxReprompts: 2 });

    const r = await call(admin, "PATCH", "/api/admin/settings", { interview: { silenceCheckAfterSec: 15, maxReprompts: 1 } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.settings.interview, { silenceCheckAfterSec: 15, repromptWaitSec: 8, maxReprompts: 1 });
    const saved = await SystemSetting.findOne({ key: "interview.silenceCheckAfterSec" }).lean();
    assert.equal(String(saved.updatedBy), String(admin._id));

    const after = await createSession();
    assert.deepEqual(after.plan.silence, { silenceCheckAfterSec: 15, repromptWaitSec: 8, maxReprompts: 1 });
    const old = await InterviewSession.findById(before._id).lean();
    assert.deepEqual(old.plan.silence, { silenceCheckAfterSec: 10, repromptWaitSec: 8, maxReprompts: 2 });
  });

  it("giá trị ngoài khoảng, không phải số nguyên, khóa lạ, body rỗng → 400 và không ghi gì", async () => {
    for (const body of [
      { interview: { silenceCheckAfterSec: 1 } },
      { interview: { repromptWaitSec: 999 } },
      { interview: { maxReprompts: 1.5 } },
      { interview: { maxReprompts: "2" } },
      { interview: { unknownKey: 3 } },
      { billing: { x: 1 } },
      // Thuộc tính có sẵn của object không phải khóa cấu hình.
      { constructor: { name: 5 } },
      { interview: { toString: 5 } },
      { interview: { hasOwnProperty: 1 } },
      { interview: {} },
      {},
    ]) {
      const r = await call(admin, "PATCH", "/api/admin/settings", body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.body.success, false);
    }
    // Một khóa sai thì cả bản sửa bị từ chối.
    const mixed = await call(admin, "PATCH", "/api/admin/settings", { interview: { silenceCheckAfterSec: 20, maxReprompts: 9 } });
    assert.equal(mixed.status, 400);
    assert.equal(await SystemSetting.countDocuments(), 0);
  });

  it("giá trị lỗi trong DB thì dùng mặc định", async () => {
    await SystemSetting.create({ key: "interview.repromptWaitSec", value: 999 });
    const { body } = await call(admin, "GET", "/api/admin/settings");
    assert.equal(body.settings.interview.repromptWaitSec, 8);
  });

  it("không phải admin → 403", async () => {
    assert.equal((await call(moderator, "GET", "/api/admin/settings")).status, 403);
    assert.equal((await call(moderator, "PATCH", "/api/admin/settings", { interview: { maxReprompts: 1 } })).status, 403);
  });
});
