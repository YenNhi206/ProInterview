/**
 * QA-05: seed dữ liệu demo kịch bản 7 bước (`npm run seed:demo-staging`).
 * "Xong khi": một lệnh ra đủ dữ liệu kịch bản demo; miner có đủ dữ liệu (≥ 5 lượt chấm lại có điểm moderator,
 * ≥ 3 công ty đã đồng ý CO-02 có rubric đã duyệt cùng shrmKey cho AI-18). Chạy 2 lần không sinh bản trùng.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { muteConsoleOutput } from "../test_helpers/mongoTestHarness.js";
import { User } from "../models/User.js";
import { Company } from "../models/Company.js";
import { CompanyRubric } from "../models/CompanyRubric.js";
import { JobPost } from "../models/JobPost.js";
import { QuestionBank } from "../models/QuestionBank.js";
import { Mentor } from "../models/Mentor.js";
import { CandidateProfile } from "../models/CandidateProfile.js";
import { CVDocument } from "../models/CVDocument.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { LearningPath } from "../models/LearningPath.js";
import { ModerationItem } from "../models/ModerationItem.js";
import { AIImprovementProposal } from "../models/AIImprovementProposal.js";
import { Application } from "../models/Application.js";
import { getCompanyApplication } from "../services/applicationsService.js";
import { seedStagingDemo } from "../scripts/seedStagingDemo.js";
import { isValidCompetencyKey } from "../services/competencyFramework.js";
import { isValidRoleCategory } from "../services/roleCategories.js";
import { listPublicJobs } from "../services/publicJobsService.js";
import { eligibleCompanyQuestionsByJob } from "../services/companyInterviewQuestionService.js";
import { listRecentJobs } from "../services/recentJobsService.js";
import { candidateCompanyMetrics } from "../services/companyMetricsService.js";
import { mineImprovementProposals } from "../services/aiImprovementMinerService.js";

const counts = async () => ({
  companies: await Company.countDocuments(),
  users: await User.countDocuments(),
  rubrics: await CompanyRubric.countDocuments(),
  jobs: await JobPost.countDocuments(),
  questions: await QuestionBank.countDocuments(),
  mentors: await Mentor.countDocuments(),
  cvs: await CVDocument.countDocuments(),
  sessions: await InterviewSession.countDocuments(),
  paths: await LearningPath.countDocuments(),
  moderation: await ModerationItem.countDocuments(),
  practices: await mongoose.model("CompanyPractice").countDocuments(),
  practiceRounds: await mongoose.model("CompanyPracticeRound").countDocuments(),
  applications: await Application.countDocuments(),
});

describe("QA-05: Seed dữ liệu demo kịch bản 7 bước cho staging", () => {
  let mongod;
  let firstRun;

  before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGO_URI = mongod.getUri();
    delete process.env.TARGET_MONGO_URI;
    const restoreConsole = muteConsoleOutput();
    try {
      await seedStagingDemo();
      firstRun = await counts();
      await seedStagingDemo();
    } finally {
      restoreConsole();
    }
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it("chạy lại không sinh bản trùng", async () => {
    assert.deepEqual(await counts(), firstRun);
  });

  it("demo lộ trình: mentor Tú đã duyệt, 6 mentee mẫu đăng nhập được, đủ trạng thái", async () => {
    const tu = await User.findOne({ email: "mentor.tu@prointerview.vn" }).lean();
    const mentor = await Mentor.findOne({ userId: tu._id }).lean();
    assert.equal(mentor.isVerified, true, "trang lộ trình chỉ mở cho mentor đã duyệt");
    const mentees = await User.find({ email: /^lpdemo\./ }).select("_id passwordHash isEmailVerified").lean();
    assert.equal(mentees.length, 6);
    for (const m of mentees) {
      assert.ok(m.passwordHash, "mentee mẫu có mật khẩu để đăng nhập khi demo");
      assert.equal(m.isEmailVerified, true, "thanh toán lộ trình cần email đã xác minh");
    }
    const statuses = (await LearningPath.find({ mentorId: mentor._id, candidateId: { $in: mentees.map((m) => m._id) } }).lean())
      .map((p) => p.status)
      .sort();
    assert.deepEqual(statuses, ["active", "completed", "draft", "proposed", "revision_requested"]);
  });

  it("3 công ty, mỗi công ty 1 Company Moderator, cả 3 đã đồng ý điều khoản CO-02", async () => {
    const companies = await Company.find({}).lean();
    assert.equal(companies.length, 3);
    assert.ok(companies.every((c) => c.rubricSharingConsent?.acceptedAt && c.rubricSharingConsent?.termsVersion));
    for (const email of ["hr.fpt@prointerview.vn", "hr.vng@prointerview.vn", "hr.lumen@prointerview.vn"]) {
      const hr = await User.findOne({ email }).lean();
      assert.equal(hr?.role, "company_moderator", email);
    }
    assert.equal((await User.findOne({ email: "moderator@dev.local" }).lean())?.role, "moderator");
  });

  it("AI-18: ≥ 3 công ty khác nhau có rubric đã duyệt cùng tiêu chí problem_solving, trọng số đủ 100", async () => {
    const rubrics = await CompanyRubric.find({ status: "approved" }).lean();
    const withKey = new Set(rubrics.filter((r) => r.criteria.some((c) => c.shrmKey === "problem_solving")).map((r) => String(r.companyId)));
    assert.ok(withKey.size >= 3, `chỉ ${withKey.size} công ty`);
    for (const r of rubrics) {
      assert.equal(r.criteria.reduce((s, c) => s + c.weight, 0), 100, r.title);
      assert.ok(r.criteria.every((c) => isValidCompetencyKey(c.shrmKey)), r.title);
    }
  });

  it("3 job công khai; job FPT Frontend và VNG có câu doanh nghiệp hợp lệ (JB-06), job Golang thì không", async () => {
    const jobs = await JobPost.find({}).lean();
    assert.equal(jobs.length, 3);
    for (const job of jobs) {
      assert.ok(isValidRoleCategory(job.roleCategory), `roleCategory ${job.roleCategory}`);
      assert.ok(job.requiredCompetencies.every((c) => isValidCompetencyKey(c.shrmKey) && Number.isInteger(c.minLevel)));
    }
    assert.equal((await listPublicJobs({})).pagination.total, 3);
    const eligible = await eligibleCompanyQuestionsByJob(jobs);
    const byTitle = (t) => eligible.get(String(jobs.find((j) => j.title.startsWith(t))._id))?.length ?? 0;
    assert.equal(byTitle("Senior Frontend"), 2);
    assert.equal(byTitle("Fullstack Product"), 2);
    assert.equal(byTitle("Backend Golang"), 0);
  });

  it("ứng viên: 2 CV, lộ trình, 2 job đã xem có câu doanh nghiệp (JB-21), còn lượt phỏng vấn", async () => {
    const candidate = await User.findOne({ email: "candidate.demo@prointerview.vn" }).lean();
    assert.ok(candidate);
    const cvs = await CVDocument.find({ userId: candidate._id }).lean();
    assert.equal(cvs.length, 2);
    assert.equal(cvs.filter((c) => c.isDefault).length, 1);
    assert.ok(await LearningPath.exists({ candidateId: candidate._id }));
    assert.ok(await CandidateProfile.exists({ userId: candidate._id }));
    assert.equal((await Mentor.countDocuments()), 3);
    const recent = await listRecentJobs(candidate._id);
    assert.equal(recent.length, 2);
    assert.ok(recent.every((j) => j.companyQuestionCount > 0));
    assert.ok((candidate.quota?.interviewUsed ?? 0) < (candidate.quota?.interviewLimit ?? 1));
  });

  it("buổi có câu doanh nghiệp FPT đã chấm rubric: chỉ số JB-19 có số liệu, trích dẫn nằm trong câu trả lời", async () => {
    const candidate = await User.findOne({ email: "candidate.demo@prointerview.vn" }).lean();
    const fpt = await Company.findOne({ slug: "fpt-software" }).lean();
    const metrics = await candidateCompanyMetrics(candidate._id, fpt._id);
    assert.equal(metrics.answeredCount, 2);
    assert.equal(metrics.scoredCount, 2);
    assert.ok(metrics.rubricScoreAvg > 0);
    const session = await InterviewSession.findOne({ userId: candidate._id, "companyQuestions.0": { $exists: true } }).lean();
    const scored = session.answers.filter((a) => a.rubricScores?.length);
    assert.equal(scored.length, 2);
    for (const a of scored) {
      for (const r of a.rubricScores) if (r.evidenceQuote) assert.ok(a.transcript.includes(r.evidenceQuote), r.evidenceQuote);
    }
  });

  it("≥ 5 lượt chấm lại có điểm moderator → miner AI-03 tạo được đề xuất cải tiến", async () => {
    assert.ok((await ModerationItem.countDocuments({ status: "resolved", "resolution.action": "override_score" })) >= 5);
    const { created } = await mineImprovementProposals({ notify: false });
    assert.ok(created.length >= 1, "miner không tạo được đề xuất nào từ dữ liệu seed");
    assert.ok(await AIImprovementProposal.exists({ target: "evaluation" }));
  });

  it("CP-16 (B8): job FPT, VNG bán gói luyện 3 vòng; ứng viên có gói đã trả, vòng 1 có kết quả, vòng 2 đang mở; công ty đã được ghi có", async () => {
    const CompanyPractice = mongoose.model("CompanyPractice");
    const Round = mongoose.model("CompanyPracticeRound");
    const selling = await JobPost.find({ "practiceProgram.enabled": true }).lean();
    assert.equal(selling.length, 2);
    for (const j of selling) assert.equal(j.practiceProgram.rounds.length, 3);
    const practice = await CompanyPractice.findOne({}).lean();
    assert.equal(practice.status, "active");
    const rounds = await Round.find({ practiceId: practice._id }).sort({ order: 1 }).lean();
    assert.deepEqual(rounds.map((r) => r.status), ["done", "open", "locked"]);
    assert.equal(rounds.reduce((s, r) => s + r.shareAmount, 0), practice.totalAmount);
    const fpt = await Company.findOne({ slug: "fpt-software" }).lean();
    assert.equal(fpt.finance.clearingBalance, rounds[0].shareAmount - rounds[0].platformFee);
    assert.ok(await mongoose.model("Payment").exists({ type: "company_practice", referenceId: practice._id, status: "success" }));
  });
  it("IV-16: 1 buổi phỏng vấn AI chờ duyệt (có item session_review mở) và 1 buổi đã chốt", async () => {
    const pending = await InterviewSession.find({ evaluationStatus: "pending_review" }).lean();
    const finalized = await InterviewSession.find({ evaluationStatus: "finalized" }).lean();
    assert.equal(pending.length, 1);
    assert.equal(finalized.length, 1);
    assert.ok(pending[0].aiDraftEvaluation?.perQuestion?.length);
    assert.ok(pending[0].answers.some((a) => a.responseStatus === "no_response"));
    assert.ok(pending[0].answers.some((a) => a.probe?.transcript));
    assert.equal(finalized[0].finalEvaluation.perQuestion.length, 5);
    const openItem = await ModerationItem.findOne({ type: "session_review", "refs.sessionId": pending[0]._id }).lean();
    assert.equal(openItem.status, "open");
    const doneItem = await ModerationItem.findOne({ type: "session_review", "refs.sessionId": finalized[0]._id }).lean();
    assert.equal(doneItem.status, "resolved");
    assert.equal(doneItem.resolution.action, "finalize_session");
  });

  it("lộ trình demo đủ liên kết như luồng thật: mentor mở được yêu cầu, có buổi 0đ, mốc đã gửi, booking từng buổi, ví không đổi", async () => {
    const { requestActor, requestDTO } = await import("../services/mentorshipRequestsService.js");
    const { learningPathDTO } = await import("../services/learningPathsService.js");
    const Booking = mongoose.model("Booking");
    const path = await LearningPath.findOne({}).lean();
    const mentor = await Mentor.findById(path.mentorId).lean();
    const actor = await requestActor(mentor.userId);

    // Trước đây yêu cầu không có đề nghị của mentor → canRead từ chối, trang /mentor/requests/:id báo "Không tìm thấy yêu cầu".
    const request = await mongoose.model("MentorshipRequest").findById(path.mentorshipRequestId).lean();
    const dto = await requestDTO(request, actor);
    assert.equal(dto.canDownload, true);
    assert.equal(dto.learningPath?.id, String(path._id));
    assert.equal(dto.assessment?.status, "completed");

    const lp = await learningPathDTO(path._id);
    assert.equal(lp.status, "active");
    assert.ok(lp.proposedAt && lp.acceptedAt && lp.paidAt);
    assert.equal(lp.assessment?.status, "completed");
    const booked = lp.sessions.filter((s) => ["done", "scheduled"].includes(s.status));
    assert.ok(booked.length > 0);
    for (const s of booked) assert.equal(s.booking?.status, s.status === "done" ? "completed" : "confirmed", `buổi ${s.order}.${s.attempt}`);
    // Chạy seed 2 lần: mỗi buổi đúng 1 booking.
    assert.equal(await Booking.countDocuments({ learningPathId: path._id }), booked.length);
    // Booking demo không cộng vào ví mentor.
    assert.equal(await Booking.countDocuments({ mentorId: mentor._id, earningsClearAt: { $exists: true } }), 0);
  });

  it("B6: 4 đơn ứng tuyển job FPT Senior Frontend có sẵn, đủ trạng thái, đơn có câu trả lời chấm rubric FPT; ứng viên demo chưa nộp", async () => {
    const job = await JobPost.findOne({ title: "Senior Frontend Engineer (React/TypeScript)" }).lean();
    const apps = await Application.find({ jobPostId: job._id }).lean();
    assert.equal(apps.length, 4);
    assert.deepEqual(apps.map((a) => a.status).sort(), ["rejected", "shortlisted", "viewed", "withdrawn"]);
    const demo = await User.findOne({ email: "candidate.demo@prointerview.vn" }).lean();
    assert.equal(await Application.exists({ candidateId: demo._id }), null);

    const hr = await User.findOne({ email: "hr.fpt@prointerview.vn" }).lean();
    for (const app of apps) {
      assert.ok(app.consent?.given);
      assert.ok(app.submittedAt < new Date(Date.now() - 86400 * 1000), "mốc nộp đã lùi về quá khứ");
      for (let i = 1; i < app.history.length; i += 1) assert.ok(app.history[i].at >= app.history[i - 1].at);
      if (app.status === "withdrawn") {
        assert.equal(app.snapshot, null);
        continue;
      }
      const m = app.snapshot.companyMetrics;
      assert.equal(m.answeredCount, 2, app.candidateName);
      assert.equal(m.scoredCount, 2, app.candidateName);
      assert.ok(m.rubricScoreAvg > 0);
      assert.ok(m.answers.length >= 2);
      for (const ans of m.answers) {
        for (const r of ans.rubricScores ?? []) if (r.evidenceQuote) assert.ok(ans.transcript.includes(r.evidenceQuote));
      }
      assert.ok(app.snapshot.profile?.competencies?.some((c) => c.evidenceCount > 0), "thẻ năng lực có dữ liệu");
      // HR-F mở được đơn qua API thật (đơn công ty khác bị chặn ở test applications).
      const detail = await getCompanyApplication(hr.companyId, hr._id, String(app._id));
      assert.equal(detail.status, app.status);
    }
    const shortlisted = apps.find((a) => a.status === "shortlisted");
    const rejected = apps.find((a) => a.status === "rejected");
    assert.ok(shortlisted.snapshot.companyMetrics.rubricScoreAvg > rejected.snapshot.companyMetrics.rubricScoreAvg);
  });
});
