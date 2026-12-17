/**
 * CP-05 (C-11): ứng viên mua gói luyện `POST /api/jobs/:id/practice`.
 * Xong khi: tổng share = T; thiếu consent bị chặn; mua trùng bị chặn; job `closed` / `hidden` / công ty
 * `suspended` bị chặn. Kèm: job chưa bán gói → 400, CV người khác → 404, khối `practice` trên trang job.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();

let harness, http, call, company;
const buy = (user, jobId, body) => call(user, `/api/jobs/${jobId}/practice`, "POST", body);

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  company = await newCompany();
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("CP-05 mua gói luyện", () => {
  it("tạo gói pending_payment + 3 vòng locked; tổng share = T, vòng cuối nhận phần dư, phí nền tảng 0 (công ty nhận 100%)", async () => {
    const job = await newPracticeJob(company);
    const { user, cv } = await newCandidate();
    const res = await buy(user, job._id, { cvId: String(cv._id), consent: true });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const p = res.body.practice;
    assert.equal(p.status, "pending_payment");
    assert.equal(p.totalAmount, 1_000_000);
    assert.deepEqual(p.rounds.map((r) => r.shareAmount), [333_333, 333_333, 333_334]);
    assert.deepEqual(p.rounds.map((r) => r.status), ["locked", "locked", "locked"]);
    assert.deepEqual(p.rounds.map((r) => r.name), ["HR", "Kỹ thuật", "Quản lý trực tiếp"]);

    const rounds = await M.CompanyPracticeRound.find({ practiceId: p.id }).sort({ order: 1 }).lean();
    assert.equal(rounds.reduce((s, r) => s + r.shareAmount, 0), 1_000_000);
    assert.deepEqual(rounds.map((r) => r.platformFee), [0, 0, 0]);
    for (const r of rounds) {
      assert.equal(String(r.candidateId), String(user._id));
      assert.equal(String(r.jobPostId), String(job._id));
      assert.equal(String(r.companyId), String(company._id));
    }
    const doc = await M.CompanyPractice.findById(p.id).lean();
    assert.equal(doc.platformFeeRate, 0);
    assert.equal(doc.consent.given, true);
    assert.equal(doc.roundsSnapshot.length, 3);
  });

  it("công ty cũ còn practiceFeeRate 0.3 trong DB: gói mới vẫn phí 0, công ty nhận đủ giá gói", async () => {
    const legacy = await newCompany();
    await M.Company.collection.updateOne({ _id: legacy._id }, { $set: { practiceFeeRate: 0.3 } });
    const job = await newPracticeJob(legacy);
    const { user, cv } = await newCandidate();
    const res = await buy(user, job._id, { cvId: String(cv._id), consent: true });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const rounds = await M.CompanyPracticeRound.find({ practiceId: res.body.practice.id }).lean();
    assert.ok(rounds.every((r) => r.platformFee === 0));
    assert.equal(rounds.reduce((s, r) => s + r.shareAmount - r.platformFee, 0), 1_000_000);
    assert.equal((await M.CompanyPractice.findById(res.body.practice.id).lean()).platformFeeRate, 0);
  });

  it("thiếu / sai consent → 400, thiếu CV → 400, CV người khác → 404; không tạo gói", async () => {
    const job = await newPracticeJob(company);
    const { user, cv } = await newCandidate();
    const other = await newCandidate();
    for (const consent of [undefined, false, "true"]) {
      const res = await buy(user, job._id, { cvId: String(cv._id), consent });
      assert.equal(res.status, 400, `consent=${consent}`);
      assert.match(res.body.error, /đồng ý chia sẻ/);
    }
    assert.equal((await buy(user, job._id, { consent: true })).status, 400);
    assert.equal((await buy(user, job._id, { cvId: String(other.cv._id), consent: true })).status, 404);
    assert.equal(await M.CompanyPractice.countDocuments({ candidateId: user._id }), 0);
  });

  it("mua trùng khi gói cũ pending_payment / active → 409; gói cũ cancelled thì mua lại được", async () => {
    const job = await newPracticeJob(company);
    const { user, cv } = await newCandidate();
    const body = { cvId: String(cv._id), consent: true };
    const first = await buy(user, job._id, body);
    assert.equal(first.status, 201);
    assert.equal((await buy(user, job._id, body)).status, 409);

    await M.CompanyPractice.updateOne({ _id: first.body.practice.id }, { status: "active" });
    const dup = await buy(user, job._id, body);
    assert.equal(dup.status, 409);
    assert.match(dup.body.error, /chưa hoàn tất/);

    await M.CompanyPractice.updateOne({ _id: first.body.practice.id }, { status: "cancelled" });
    assert.equal((await buy(user, job._id, body)).status, 201);
  });

  it("2 request cùng lúc: chỉ 1 gói được tạo", async () => {
    const job = await newPracticeJob(company);
    const { user, cv } = await newCandidate();
    const body = { cvId: String(cv._id), consent: true };
    const results = await Promise.all([buy(user, job._id, body), buy(user, job._id, body), buy(user, job._id, body)]);
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.ok(results.filter((r) => r.status !== 201).every((r) => r.status === 409));
    assert.equal(await M.CompanyPractice.countDocuments({ candidateId: user._id, jobPostId: job._id }), 1);
    assert.equal(await M.CompanyPracticeRound.countDocuments({ candidateId: user._id, jobPostId: job._id }), 3);
  });

  it("job closed / hidden / quá hạn, công ty suspended → 404 (Q7, Q20)", async () => {
    const { user, cv } = await newCandidate();
    const body = { cvId: String(cv._id), consent: true };
    const closed = await newPracticeJob(company, { status: "closed" });
    const hidden = await newPracticeJob(company, { status: "hidden" });
    const expired = await newPracticeJob(company, { closesAt: new Date(Date.now() - 60_000) });
    const suspendedCo = await newCompany({ status: "suspended" });
    const ofSuspended = await newPracticeJob(suspendedCo);
    for (const job of [closed, hidden, expired, ofSuspended]) {
      const res = await buy(user, job._id, body);
      assert.equal(res.status, 404, `job ${job.status}`);
    }
    assert.equal(await M.CompanyPractice.countDocuments({ candidateId: user._id }), 0);
  });

  it("job chưa bán gói (tắt, giá 0, không vòng) → 400", async () => {
    const { user, cv } = await newCandidate();
    const body = { cvId: String(cv._id), consent: true };
    const variants = [
      { enabled: false, price: 500_000, rounds: [{ order: 1, name: "HR", durationMinutes: 30 }] },
      { enabled: true, price: 0, rounds: [{ order: 1, name: "HR", durationMinutes: 30 }] },
      { enabled: true, price: 500_000, rounds: [] },
    ];
    for (const practiceProgram of variants) {
      const job = await newPracticeJob(company, { practiceProgram });
      const res = await buy(user, job._id, body);
      assert.equal(res.status, 400);
      assert.match(res.body.error, /chưa mở bán/);
    }
  });

  it("chỉ ứng viên (customer) mua được", async () => {
    const job = await newPracticeJob(company);
    const mod = await newCompanyModerator(company);
    assert.equal((await buy(mod, job._id, { cvId: "x", consent: true })).status, 403);
    assert.equal((await buy(null, job._id, { cvId: "x", consent: true })).status, 401);
  });

  it("trang job công khai có khối practice: chi tiết có các vòng, danh sách chỉ giá và số vòng, không lộ lịch / rubric", async () => {
    const job = await newPracticeJob(company);
    const detail = await call(null, `/api/jobs/${job._id}`);
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.body.job.practice, {
      enabled: true,
      price: 1_000_000,
      roundCount: 3,
      rounds: [
        { order: 1, name: "HR", durationMinutes: 30, description: "Giới thiệu" },
        { order: 2, name: "Kỹ thuật", durationMinutes: 60, description: "" },
        { order: 3, name: "Quản lý trực tiếp", durationMinutes: 45, description: "" },
      ],
    });
    const list = await call(null, `/api/jobs?company=${company.slug}&limit=50`);
    const row = list.body.jobs.find((j) => j.id === String(job._id));
    assert.deepEqual(row.practice, { enabled: true, price: 1_000_000, roundCount: 3 });

    const off = await newPracticeJob(company, { practiceProgram: { enabled: false } });
    assert.deepEqual((await call(null, `/api/jobs/${off._id}`)).body.job.practice, { enabled: false });
  });
});
