/**
 * Integration IV-04: InterviewScript — seed 3 kịch bản fresher, vòng duyệt trên /api/moderator/interview-scripts,
 * và chỉ bản `approved` được dùng để tạo buổi.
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
let InterviewScript;
let svc;
let moderator;
let customer;
const quiet = () => {};

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ InterviewScript } = await import("../models/InterviewScript.js"));
  svc = await import("../services/interviewScriptService.js");
  await InterviewScript.init();
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  moderator = await User.create({ name: "Mod IV-04", email: `mod-iv04-${Date.now()}@test.local`, role: "moderator" });
  customer = await User.create({ name: "Cus IV-04", email: `cus-iv04-${Date.now()}@test.local`, role: "customer" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await InterviewScript.deleteMany({});
});

async function api(method, path, body, user = moderator) {
  const res = await fetch(`${http.baseUrl}/api/moderator${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

const approvedCount = (roleCategory) => InterviewScript.countDocuments({ roleCategory, level: "fresher", status: "approved" });

describe("Seed kịch bản fresher (IV-04)", () => {
  it("dry run không ghi; chạy thật tạo 3 bản approved; chạy lại giữ nguyên", async () => {
    const dry = await svc.syncFresherScripts({ dryRun: true, log: quiet });
    assert.deepEqual(dry.created.sort(), ["backend", "frontend", "qa_tester"]);
    assert.equal(await InterviewScript.countDocuments(), 0);

    await svc.syncFresherScripts({ log: quiet });
    for (const role of ["frontend", "backend", "qa_tester"]) {
      assert.equal(await approvedCount(role), 1, role);
      const got = await svc.getApprovedScript(role);
      assert.equal(got.ok, true);
      assert.equal(got.script.version, 1);
      assert.deepEqual(got.script.stages.map((s) => s.stage), ["opening", "cv_experience", "technical", "behavioral", "company", "closing"]);
      const tech = got.script.stages.find((s) => s.stage === "technical");
      assert.deepEqual(tech.questionCount, { free: 2, pro: 3 });
      assert.deepEqual(tech.difficultyRule.basic.free.map((x) => x.difficulty), ["basic", "standard"]);
      const closing = got.script.stages.find((s) => s.stage === "closing");
      assert.equal(closing.scored, false);
    }

    const again = await svc.syncFresherScripts({ log: quiet });
    assert.equal(again.created.length, 0);
    assert.equal(await InterviewScript.countDocuments(), 3);
  });

  it("vai trò đã có kịch bản (kể cả bản nháp) thì seed không tạo thêm", async () => {
    await InterviewScript.create({ roleCategory: "frontend", level: "fresher", version: 1, status: "draft" });
    const s = await svc.syncFresherScripts({ log: quiet });
    assert.deepEqual(s.kept, ["frontend"]);
    assert.equal(await approvedCount("frontend"), 0);
  });
});

describe("Chỉ kịch bản approved được dùng để tạo buổi (IV-04)", () => {
  it("vai trò chỉ có bản nháp / chờ duyệt / đã lưu trữ → lỗi tiếng Việt", async () => {
    for (const [version, status] of [[1, "draft"], [2, "pending_review"], [3, "archived"]]) {
      const doc = { roleCategory: "data_analyst", level: "fresher", version, status, stages: [] };
      if (status !== "draft") doc.stages = svc.loadFresherScripts()[0].stages;
      await InterviewScript.create(doc);
    }
    const got = await svc.getApprovedScript("data_analyst");
    assert.equal(got.ok, false);
    assert.equal(got.status, 409);
    assert.equal(got.error, svc.NO_APPROVED_SCRIPT_ERROR);
  });

  it("lưu trữ bản approved thì vai trò không còn kịch bản dùng được", async () => {
    await svc.syncFresherScripts({ log: quiet });
    const { script } = await svc.getApprovedScript("backend");
    const res = await api("POST", `/interview-scripts/${script._id}/archive`, { reason: "Tạm dừng vai trò" });
    assert.equal(res.status, 200);
    assert.equal((await svc.getApprovedScript("backend")).ok, false);
  });
});

describe("/api/moderator/interview-scripts (IV-04)", () => {
  beforeEach(async () => {
    await svc.syncFresherScripts({ log: quiet });
  });

  it("chép bản đang dùng → sửa → gửi duyệt → duyệt: bản mới approved, bản cũ archived", async () => {
    const current = (await svc.getApprovedScript("frontend")).script;
    const created = await api("POST", "/interview-scripts", { fromScriptId: current._id, title: "FE fresher v2" });
    assert.equal(created.status, 201);
    const draft = created.body.script;
    assert.equal(draft.status, "draft");
    assert.equal(draft.version, 2);
    assert.equal(draft.stages.length, 6);

    const stages = draft.stages.map((s) => (s.stage === "opening" ? { ...s, answerTimeSec: 100 } : s));
    assert.equal((await api("PATCH", `/interview-scripts/${draft._id}`, { stages })).status, 200);

    // Chưa gửi duyệt thì không duyệt được.
    assert.equal((await api("POST", `/interview-scripts/${draft._id}/approve`, {})).status, 409);

    const submitted = await api("POST", `/interview-scripts/${draft._id}/submit`);
    assert.equal(submitted.status, 200);
    assert.equal(submitted.body.script.status, "pending_review");
    // Đang chờ duyệt thì không sửa được.
    assert.equal((await api("PATCH", `/interview-scripts/${draft._id}`, { title: "x" })).status, 409);

    const approved = await api("POST", `/interview-scripts/${draft._id}/approve`, { note: "OK" });
    assert.equal(approved.status, 200);
    assert.deepEqual(approved.body.archivedVersions, [1]);

    assert.equal(await approvedCount("frontend"), 1);
    const old = await InterviewScript.findById(current._id).lean();
    assert.equal(old.status, "archived");
    assert.ok(old.archivedAt);
    const now = (await svc.getApprovedScript("frontend")).script;
    assert.equal(now.version, 2);
    assert.equal(now.stages.find((s) => s.stage === "opening").answerTimeSec, 100);
    assert.equal(String(now.approvedBy), String(moderator._id));
  });

  it("trả lại cần ghi chú, bản về nháp kèm ghi chú", async () => {
    const current = (await svc.getApprovedScript("qa_tester")).script;
    const draft = (await api("POST", "/interview-scripts", { fromScriptId: current._id })).body.script;
    await api("POST", `/interview-scripts/${draft._id}/submit`);
    assert.equal((await api("POST", `/interview-scripts/${draft._id}/return`, {})).status, 400);
    const returned = await api("POST", `/interview-scripts/${draft._id}/return`, { note: "Thiếu phần CV cho Pro" });
    assert.equal(returned.status, 200);
    assert.equal(returned.body.script.status, "draft");
    assert.equal(returned.body.script.reviewNote, "Thiếu phần CV cho Pro");
    assert.equal(await approvedCount("qa_tester"), 1);
  });

  it("gửi duyệt kịch bản thiếu phần kỹ thuật hoặc luật độ khó lệch số câu → 400", async () => {
    const current = (await svc.getApprovedScript("backend")).script;
    const noTech = current.stages.filter((s) => s.stage !== "technical").map((s, i) => ({ ...s, order: i + 1 }));
    const a = (await api("POST", "/interview-scripts", { roleCategory: "backend", stages: noTech })).body.script;
    const resA = await api("POST", `/interview-scripts/${a._id}/submit`);
    assert.equal(resA.status, 400);
    assert.match(resA.body.error, /technical/);

    const wrongRule = current.stages.map((s) =>
      s.stage === "technical" ? { ...s, questionCount: { free: 3, pro: 3 } } : s,
    );
    const b = (await api("POST", "/interview-scripts", { roleCategory: "backend", stages: wrongRule })).body.script;
    const resB = await api("POST", `/interview-scripts/${b._id}/submit`);
    assert.equal(resB.status, 400);
    assert.match(resB.body.error, /luật độ khó/);
  });

  it("dữ liệu sai dạng → 400; lọc theo trạng thái, vai trò; khách hàng 403", async () => {
    assert.equal((await api("POST", "/interview-scripts", { roleCategory: "khong_co" })).status, 400);
    assert.equal((await api("POST", "/interview-scripts", { roleCategory: "frontend", stages: [{ stage: "technical" }] })).status, 400);

    const list = await api("GET", "/interview-scripts?status=approved&roleCategory=frontend");
    assert.equal(list.status, 200);
    assert.equal(list.body.scripts.length, 1);

    assert.equal((await api("GET", "/interview-scripts", undefined, customer)).status, 403);
  });
});
