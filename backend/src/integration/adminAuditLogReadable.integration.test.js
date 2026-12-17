/**
 * Nhật ký thao tác dễ đọc cho admin (`GET /api/admin/audit-log`, A-01):
 * đối tượng bị tác động (`target`), kết quả (`details.summary`), lý do thất bại (`details.error`), lọc theo nhóm (`group`).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newAdmin, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, admin, company, mod, job, SecurityLog;

/** Middleware ghi nhật ký sau khi response xong (không chờ): đợi tới khi có đủ `n` dòng. */
async function waitForLogs(n) {
  for (let i = 0; i < 50; i += 1) {
    if ((await SecurityLog.countDocuments({ type: { $ne: "rate_limit_hit" } })) >= n) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`chưa đủ ${n} dòng nhật ký`);
}
const audit = async (query = "") => (await call(admin, `/api/admin/audit-log?limit=50${query}`)).body;
const byPath = (entries, re) => entries.find((e) => re.test(e.details.path));

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  ({ SecurityLog } = await import("../models/SecurityLog.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  admin = await newAdmin();
  company = await newCompany({ name: "FPT Software" });
  mod = await newCompanyModerator(company);
  job = await newPracticeJob(company, { practiceProgram: {}, title: "Backend Developer Fresher" });

  const put = await call(mod, `/api/company/jobs/${job._id}/practice-program`, "PUT", {
    enabled: true, price: 900_000, rounds: [{ name: "HR", durationMinutes: 30 }],
  });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  assert.equal((await call(admin, "/api/admin/finance/release-earnings", "POST", {})).status, 200);
  const missing = new mongoose.Types.ObjectId();
  assert.equal((await call(admin, `/api/admin/payouts/${missing}/approve`, "PATCH", {})).status >= 400, true);
  await waitForLogs(3);
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("Nhật ký thao tác dễ đọc", () => {
  it("gắn tên đối tượng: tin tuyển dụng theo id trong đường dẫn", async () => {
    const { entries } = await audit();
    const row = byPath(entries, /practice-program$/);
    assert.equal(row.target, "Tin tuyển dụng: Backend Developer Fresher");
  });

  it("ghi kết quả giải ngân thay vì chỉ HTTP 200", async () => {
    const { entries } = await audit();
    const row = byPath(entries, /release-earnings$/);
    assert.equal(row.details.success, true);
    assert.match(row.details.summary, /^Không có khoản nào đến hạn giải ngân/);
  });

  it("thất bại ghi lý do lấy từ response", async () => {
    const { entries } = await audit();
    const row = byPath(entries, /\/payouts\/[^/]+\/approve$/);
    assert.equal(row.details.success, false);
    assert.ok(row.details.error && row.details.error.length > 3, JSON.stringify(row.details));
  });

  it("lọc theo nhóm: Tiền / Hoạt động công ty / Kiểm định nội dung; nhóm lạ → 400", async () => {
    const money = (await audit("&group=money")).entries.map((e) => e.details.path);
    assert.ok(money.some((p) => p.endsWith("/release-earnings")));
    assert.ok(money.some((p) => p.endsWith("/approve")));
    assert.ok(!money.some((p) => p.endsWith("/practice-program")));

    const companyRows = (await audit("&group=company")).entries.map((e) => e.details.path);
    assert.deepEqual(companyRows.filter((p) => p.endsWith("/practice-program")).length, 1);
    assert.ok(!companyRows.some((p) => p.endsWith("/release-earnings")));

    assert.equal((await audit("&group=content")).entries.length, 0);
    const bad = await call(admin, "/api/admin/audit-log?group=khac");
    assert.equal(bad.status, 400);
  });

  it("dòng cũ (ghi trước khi có tính năng) vẫn có tên; tạo mới lấy tên từ body; rút tiền lấy số tiền", async () => {
    await SecurityLog.create([
      { userId: admin._id, type: "admin_action", details: { method: "PATCH", path: `/api/admin/companies/${company._id}/status`, statusCode: 200, success: true } },
      { userId: mod._id, type: "company_moderator_action", details: { method: "POST", path: "/api/company/jobs", body: { title: "Tester Fresher" }, statusCode: 201, success: true } },
      { userId: mod._id, type: "company_moderator_action", details: { method: "POST", path: "/api/company/practice-finance/payouts", body: { amount: 1_000_000 }, statusCode: 201, success: true } },
      { userId: admin._id, type: "admin_action", details: { method: "PATCH", path: `/api/admin/jobs/${new mongoose.Types.ObjectId()}`, statusCode: 200, success: true } },
    ]);
    const { entries } = await audit();
    assert.equal(byPath(entries, /\/companies\/[^/]+\/status$/).target, "Công ty: FPT Software");
    assert.equal(byPath(entries, /^\/api\/company\/jobs$/).target, "Tin tuyển dụng: Tester Fresher");
    assert.equal(byPath(entries, /practice-finance\/payouts$/).target, `Số tiền: ${(1_000_000).toLocaleString("vi-VN")}đ`);
    assert.equal(byPath(entries, /^\/api\/admin\/jobs\//).target, "", "bản ghi đã xóa / không tồn tại thì không có tên");
  });
});
