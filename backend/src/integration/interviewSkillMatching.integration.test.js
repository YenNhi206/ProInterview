/**
 * Integration IV-06: matchSkillsForInterview đọc RoleSkillProfile, CVDocument của chính ứng viên, JobPost đang mở.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness;
let CVDocument;
let JobPost;
let matchSkillsForInterview;
const owner = new mongoose.Types.ObjectId();
const stranger = new mongoose.Types.ObjectId();
let cv;
let openJob;
let draftJob;

before(async () => {
  harness = await startMongoHarness();
  ({ CVDocument } = await import("../models/CVDocument.js"));
  ({ JobPost } = await import("../models/JobPost.js"));
  ({ matchSkillsForInterview } = await import("../services/interviewSkillMatchingService.js"));
  const { syncFresherSkills } = await import("../services/interviewSkillCatalogService.js");
  await syncFresherSkills({ log: () => {} });

  cv = await CVDocument.create({
    userId: owner,
    title: "CV backend",
    skills: ["Node.js", "MongoDB"],
    content: {
      projects: [{ name: "Đặt lịch khám", description: "Thiết kế RESTful API, xác thực bằng JWT", technologies: ["Express", "Mongoose"] }],
    },
  });
  const companyId = new mongoose.Types.ObjectId();
  const base = { companyId, title: "Backend Fresher", roleCategory: "backend", level: "fresher" };
  openJob = await JobPost.collection.insertOne({ ...base, status: "published", requiredSkills: ["Java", "SQL"], description: "Làm việc với Git." });
  draftJob = await JobPost.collection.insertOne({ ...base, status: "draft", requiredSkills: ["Java"], description: "" });
});

after(async () => {
  await stopMongoHarness(harness);
});

describe("matchSkillsForInterview (IV-06)", () => {
  it("CVDocument + tin tuyển dụng đang mở: A/B/C và bằng chứng theo field", async () => {
    const r = await matchSkillsForInterview({ userId: owner, roleCategory: "backend", cvId: cv._id, jobPostId: openJob.insertedId });
    assert.equal(r.ok, true);
    assert.equal(r.hasJd, true);
    const by = Object.fromEntries(r.matchedSkills.map((m) => [m.skillKey, m]));
    assert.equal(by.be_database.priority, "A"); // MongoDB trong CV, SQL trong job
    assert.equal(by.be_oop.priority, "B"); // Java chỉ có trong job
    assert.equal(by.git.priority, "B");
    assert.equal(by.be_auth_security.priority, "C"); // JWT chỉ có trong CV
    assert.equal(by.be_rest_api.priority, "C");
    assert.deepEqual(by.be_oop.evidence.map((e) => [e.source, e.field]), [["job", "requiredSkills"]]);
    assert.ok(by.be_auth_security.evidence.some((e) => e.field === "projects[0]" && e.text.includes("JWT")));
  });

  it("chữ CV và chữ JD dán vào", async () => {
    const r = await matchSkillsForInterview({
      userId: owner,
      roleCategory: "qa_tester",
      cvText: "Viết test case, báo lỗi trên Jira",
      jdText: "Cần biết Postman và SQL",
    });
    assert.equal(r.ok, true);
    assert.deepEqual(r.matchedSkills.map((m) => `${m.priority}:${m.skillKey}`).sort(), [
      "B:qa_api_testing",
      "B:qa_sql",
      "C:qa_bug_report",
      "C:qa_test_design",
    ]);
  });

  it("CV của người khác, tin chưa mở, vai trò chưa có hồ sơ kỹ năng → lỗi tiếng Việt", async () => {
    const notMine = await matchSkillsForInterview({ userId: stranger, roleCategory: "backend", cvId: cv._id });
    assert.equal(notMine.status, 404);
    const draft = await matchSkillsForInterview({ userId: owner, roleCategory: "backend", jobPostId: draftJob.insertedId });
    assert.equal(draft.status, 404);
    const noProfile = await matchSkillsForInterview({ userId: owner, roleCategory: "marketing", cvText: "SQL" });
    assert.equal(noProfile.status, 409);
    assert.match(noProfile.error, /hồ sơ kỹ năng/);
    const badId = await matchSkillsForInterview({ userId: owner, roleCategory: "backend", cvId: "abc" });
    assert.equal(badId.status, 400);
  });
});
