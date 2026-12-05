/**
 * Dashboard Company (CO-12): `GET /api/company/dashboard` đếm tin tuyển dụng và đơn ứng tuyển của chính công ty.
 * - `jobs.published` / `jobs.draft` theo `JobPost.status`;
 * - `applications.total` bỏ đơn đã rút, `applications.unread` = đơn `submitted` (công ty chưa mở);
 * - không lẫn số của công ty khác.
 */
import { describe, it, before, after } from "node:test";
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

let harness;
let http;
let modA;
let candidateIds;
let jobs;
let JobPost;
let Application;
let companyA;
let companyB;

before(async () => {
  harness = await startMongoHarness();
  const { User } = await import("../models/User.js");
  const { Company } = await import("../models/Company.js");
  ({ JobPost } = await import("../models/JobPost.js"));
  ({ Application } = await import("../models/Application.js"));
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());

  const stamp = Date.now();
  companyA = await Company.create({ name: "Công ty A", slug: `dash-a-${stamp}`, status: "active" });
  companyB = await Company.create({ name: "Công ty B", slug: `dash-b-${stamp}`, status: "active" });
  modA = await User.create({ name: "HR A", email: `dash-hr-a-${stamp}@test.local`, role: "company_moderator", companyId: companyA._id });
  const candidates = await Promise.all(
    [1, 2, 3, 4].map((i) => User.create({ name: `Ứng viên ${i}`, email: `dash-cand-${i}-${stamp}@test.local`, role: "customer" })),
  );
  candidateIds = candidates.map((u) => u._id);

  const job = (companyId, title, status) => JobPost.create({ companyId, title, roleCategory: "frontend", level: "junior", status });
  jobs = {
    aOpen1: await job(companyA._id, "Frontend 1", "published"),
    aOpen2: await job(companyA._id, "Frontend 2", "published"),
    aDraft: await job(companyA._id, "Frontend nháp", "draft"),
    aClosed: await job(companyA._id, "Frontend đã đóng", "closed"),
    bOpen: await job(companyB._id, "Frontend B", "published"),
  };
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

function apply(jobPost, candidateId, status) {
  return Application.create({
    jobPostId: jobPost._id,
    companyId: jobPost.companyId,
    candidateId,
    consent: { given: true, at: new Date() },
    submittedAt: new Date(),
    status,
  });
}

async function getDashboard(user) {
  const res = await fetch(`${http.baseUrl}/api/company/dashboard`, {
    headers: { Authorization: `Bearer ${mintAccessToken(user._id)}` },
  });
  return { status: res.status, body: await res.json() };
}

describe("CO-12 — dashboard công ty đếm job và đơn ứng tuyển", () => {
  it("chưa có đơn: trả 0 đơn, đếm job đang đăng và bản nháp, bỏ job đã đóng và job công ty khác", async () => {
    const { status, body } = await getDashboard(modA);
    assert.equal(status, 200);
    assert.deepEqual(body.stats.jobs, { published: 2, draft: 1 });
    assert.deepEqual(body.stats.applications, { total: 0, unread: 0 });
  });

  it("đếm đơn của công ty, bỏ đơn đã rút; chưa xem = đơn `submitted`; không lẫn đơn công ty khác", async () => {
    await apply(jobs.aOpen1, candidateIds[0], "submitted");
    await apply(jobs.aOpen1, candidateIds[1], "viewed");
    await apply(jobs.aOpen2, candidateIds[2], "shortlisted");
    await apply(jobs.aClosed, candidateIds[3], "withdrawn");
    await apply(jobs.bOpen, candidateIds[0], "submitted");

    const { body } = await getDashboard(modA);
    assert.deepEqual(body.stats.applications, { total: 3, unread: 1 });
  });
});
