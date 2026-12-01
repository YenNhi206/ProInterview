/**
 * CP-10 (C-11, Q10): kết quả vòng luyện là nguồn tham khảo trong hồ sơ năng lực, cộng vào chỉ số ứng viên–công ty,
 * chụp vào đơn ứng tuyển. Xong khi: test level không đổi; công ty khác không thấy; rút đơn thì ẩn.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, profileSvc;
const oid = () => new mongoose.Types.ObjectId();

/** Vòng `done` có rubric (problem_solving 4, communication 3) của ứng viên với công ty. */
async function doneRound(user, company, job, extra = {}) {
  const practice = await M.CompanyPractice.create({
    candidateId: user._id, companyId: company._id, jobPostId: job._id, cvId: oid(), consent: { given: true, at: new Date() },
    jobTitle: job.title, roundsSnapshot: [{ order: 1, name: "Kỹ thuật", durationMinutes: 60 }], totalAmount: 500_000, status: "completed",
  });
  return M.CompanyPracticeRound.create({
    practiceId: practice._id, candidateId: user._id, companyId: company._id, jobPostId: job._id, order: 1, name: "Kỹ thuật",
    durationMinutes: 60, status: "done", outcome: "passed", doneAt: new Date(), shareAmount: 500_000, platformFee: 150_000,
    feedback: { summary: "Phân tích tốt." },
    rubricScores: [
      { criterionKey: "c1", criterionName: "Phân tích", shrmKey: "problem_solving", weight: 60, score: 4 },
      { criterionKey: "c2", criterionName: "Giao tiếp", shrmKey: "communication", weight: 40, score: 3 },
    ],
    ...extra,
  });
}

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  profileSvc = await import("../services/competencyProfileService.js");
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("CP-10 hồ sơ năng lực", () => {
  it("vòng luyện thêm nguồn company_practice level null; mức và evidenceCount không đổi", async () => {
    const company = await newCompany();
    const job = await newPracticeJob(company);
    const { user } = await newCandidate();
    // Bằng chứng có mức từ buổi lộ trình (mentor) để so mức trước / sau.
    const evidenceBefore = await profileSvc.collectCompetencyEvidence(user._id);
    assert.equal(evidenceBefore.length, 0);

    await doneRound(user, company, job);
    const comps = await profileSvc.recomputeCompetencyProfile(user._id);
    const ps = comps.find((c) => c.key === "problem_solving");
    assert.ok(ps, "có năng lực problem_solving từ vòng luyện");
    assert.equal(ps.level, null);
    assert.equal(ps.evidenceCount, 0);
    assert.equal(ps.sources[0].type, "company_practice");
    assert.equal(ps.sources[0].level, null);
    assert.match(ps.sources[0].title, /vòng 1: Kỹ thuật/);

    // Có thêm bằng chứng có mức: mức chỉ tính từ bằng chứng đó, vòng luyện không kéo mức.
    const withMentor = [
      { key: "problem_solving", type: "mentor_session", level: 2, at: new Date() },
      { key: "problem_solving", type: "company_practice", level: null, at: new Date() },
    ];
    assert.equal(profileSvc.computeCompetencyLevel(withMentor), 2);
    assert.equal(profileSvc.computeCompetencyLevel(withMentor.slice(0, 1)), 2);
  });
});

describe("CP-10 chỉ số ứng viên–công ty và đơn ứng tuyển", () => {
  it("ứng viên thấy kết quả vòng luyện với công ty A; công ty B không có", async () => {
    const companyA = await newCompany();
    const companyB = await newCompany();
    const jobA = await newPracticeJob(companyA);
    const { user } = await newCandidate();
    await doneRound(user, companyA, jobA);

    const a = await call(user, `/api/profile/me/company-metrics/${companyA._id}`);
    assert.equal(a.status, 200, JSON.stringify(a.body).slice(0, 300));
    const metricsA = a.body.metrics ?? a.body.companyMetrics ?? a.body;
    assert.equal(metricsA.practice.roundCount, 1);
    assert.equal(metricsA.practice.passedCount, 1);
    assert.equal(metricsA.practice.rubricScoreAvg, 3.6);

    const b = await call(user, `/api/profile/me/company-metrics/${companyB._id}`);
    const metricsB = b.body.metrics ?? b.body.companyMetrics ?? b.body;
    assert.equal(metricsB.practice.roundCount, 0);

    const list = await call(user, "/api/profile/me/company-metrics");
    const rows = list.body.metrics ?? list.body.companies ?? list.body.items ?? [];
    const rowA = rows.find((r) => r.company.id === String(companyA._id));
    assert.equal(rowA.practiceRoundCount, 1);
  });

  it("ứng tuyển kèm đồng ý: công ty thấy kết quả vòng luyện trong đơn; rút đơn thì ẩn", async () => {
    const company = await newCompany();
    const mod = await newCompanyModerator(company);
    const job = await newPracticeJob(company);
    const { user, cv } = await newCandidate();
    await doneRound(user, company, job);

    const applied = await call(user, `/api/jobs/${job._id}/apply`, "POST", { cvId: String(cv._id), consent: true });
    assert.equal(applied.status, 201, JSON.stringify(applied.body));
    const appId = applied.body.application.id;
    const seen = await call(mod, `/api/company/applications/${appId}`);
    assert.equal(seen.status, 200);
    const snap = seen.body.application.snapshot ?? seen.body.application;
    const practice = snap.companyMetrics?.practice ?? snap.metrics?.practice;
    assert.equal(practice.roundCount, 1);
    assert.equal(practice.rounds[0].outcome, "passed");

    assert.equal((await call(user, `/api/applications/${appId}/withdraw`, "PATCH")).status, 200);
    const after = await call(mod, `/api/company/applications/${appId}`);
    const afterSnap = after.body.application.snapshot;
    assert.ok(!afterSnap, "rút đơn thì không còn snapshot");
  });
});
