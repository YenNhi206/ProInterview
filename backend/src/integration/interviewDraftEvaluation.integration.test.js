/**
 * Integration IV-11: AI chấm nháp, kết quả chỉ hiện sau khi moderator chốt (quyết định IV-00, spec mục 7).
 * - Hoàn thành buổi theo kịch bản → AI chấm nền, ghi `aiDraftEvaluation`, `evaluationStatus = pending_review`,
 *   sinh đúng 1 ModerationItem `session_review` (không vào hàng đợi HITL mặc định).
 * - Trước khi chốt: không API nào của ứng viên trả điểm hay nhận xét AI; hồ sơ năng lực (PR-06), điểm trung bình
 *   dashboard và chỉ số doanh nghiệp (JB-19) không đổi.
 * - Sau khi chốt (`finalEvaluation`, IV-12 ghi): ứng viên thấy bản chốt, điểm rubric lấy từ bản chốt.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
process.env.LLM_API_KEY = "test-key";
process.env.LLM_BASE_URL = "http://llm.stub.local/v1";
process.env.LLM_MODEL = "gpt-4o-mini";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.LLM_PROVIDER;
delete process.env.MOCK_AI_SERVICES;
delete process.env.MOCK_AI;

let harness, http, User, Company, CompanyRubric, QuestionBank, InterviewSession, ModerationItem, hashQuestionText;
let settleDraftEvaluations, collectCompetencyEvidence, candidateCompanyMetrics, getDashboardStats, visibleEvaluation;
const realFetch = globalThis.fetch;
let evalCalls = 0;
let failEval = false;
let moderator;

const isRubricCall = (body) => body.messages.some((m) => m.role === "system" && m.content.includes("theo các tiêu chí trong rubric của doanh nghiệp"));
const criterionKeysOf = (prompt) => [...prompt.matchAll(/criterion_key: ([a-f0-9]{24})/g)].map((m) => m[1]);
const answerOf = (prompt) => prompt.split('"""')[1]?.trim() ?? "";

before(async () => {
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("http://llm.stub.local")) {
      const body = JSON.parse(init.body);
      const user = body.messages.find((m) => m.role === "user")?.content ?? "";
      let content;
      if (isRubricCall(body)) {
        const quote = answerOf(user).split(".")[0];
        content = JSON.stringify({ criteria: criterionKeysOf(user).map((k) => ({ criterion_key: k, score: 3, evidence_quote: quote })) });
      } else {
        evalCalls += 1;
        if (failEval) return new Response("upstream down", { status: 500 });
        const idx = [...user.matchAll(/question_index\D{0,5}(\d+)/g)].map((m) => Number(m[1]));
        const indexes = idx.length ? [...new Set(idx)] : [0, 1, 2];
        content = JSON.stringify({
          overall_comment: "Nhận xét nháp của AI",
          questions: indexes.map((i) => ({
            question_index: i, scores: { clarity: 4, structure: 4, relevance: 4, credibility: 4 }, overall: 4, shrm_level: "proficient", strengths: ["Rõ ràng"],
          })),
        });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 500, completion_tokens: 100 } }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    }
    return realFetch(url, init);
  };
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Company } = await import("../models/Company.js"));
  ({ CompanyRubric } = await import("../models/CompanyRubric.js"));
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ ModerationItem } = await import("../models/ModerationItem.js"));
  ({ settleDraftEvaluations } = await import("../services/interviewEvaluationService.js"));
  ({ collectCompetencyEvidence } = await import("../services/competencyProfileService.js"));
  ({ candidateCompanyMetrics } = await import("../services/companyMetricsService.js"));
  ({ getDashboardStats } = await import("../services/dashboardStatsService.js"));
  ({ visibleEvaluation } = await import("../utils/sessionEvaluation.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
  moderator = await User.create({ name: "Mod IV-11", email: `mod-iv11-${Date.now()}@test.local`, role: "moderator" });
});

after(async () => {
  globalThis.fetch = realFetch;
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

beforeEach(() => {
  evalCalls = 0;
  failEval = false;
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

let seq = 0;
/** Buổi theo kịch bản (`evaluationStatus: awaiting_ai`) đang chạy: 2 câu kế hoạch + 1 câu doanh nghiệp, đã trả lời đủ. */
async function plannedSession() {
  seq += 1;
  const user = await User.create({ name: `IV11 ${seq}`, email: `iv11-${seq}-${Date.now()}@test.local` });
  const company = await Company.create({ name: `Công ty IV11 ${seq}`, slug: `iv11-${seq}-${Date.now()}` });
  const text = `Kể về lần bạn tối ưu một API chậm (${seq})`;
  const q = await QuestionBank.create({
    text, source: "org_template", orgId: company._id, roleCategory: "backend", status: "approved", textHash: hashQuestionText(text),
  });
  const rubric = await CompanyRubric.create({
    companyId: company._id, roleCategory: "backend", title: "Rubric Backend", status: "approved",
    criteria: [{ name: "Giải quyết vấn đề kỹ thuật", shrmKey: "problem_solving", weight: 100, questionIds: [q._id] }],
  });
  const session = await InterviewSession.create({
    userId: user._id,
    hrGender: "female",
    status: "in_progress",
    evaluationStatus: "awaiting_ai",
    questionsAllowed: 3,
    questions: [
      { id: "p0", question: "Giới thiệu bản thân", source: "plan", competencyId: "communication" },
      { id: "p1", question: "Kể về một lần giải quyết lỗi khó", source: "plan", competencyId: "problem_solving" },
      { id: "company1", question: text, source: "company", questionBankId: q._id },
    ],
    companyQuestions: [{ questionId: q._id, companyId: company._id, rubricId: rubric._id }],
    answers: [
      { questionIndex: 0, transcript: "Em là sinh viên năm cuối, đã làm hai dự án web.", responseStatus: "answered" },
      { questionIndex: 1, transcript: "Em đọc log, khoanh vùng lỗi và viết test tái hiện.", responseStatus: "answered" },
      { questionIndex: 2, transcript: "Em thêm index kép. Thời gian phản hồi giảm còn 300 mili giây.", responseStatus: "answered" },
    ],
  });
  return { user, company, session };
}

async function completeAndSettle(user, session) {
  const r = await call(user, "POST", `/interviews/sessions/${session._id}/complete`, {});
  assert.equal(r.status, 200);
  await settleDraftEvaluations();
  return r;
}

describe("IV-11 AI chấm nháp, moderator chốt", () => {
  it("hoàn thành buổi → AI chấm nháp nền, không ghi feedback, sinh đúng 1 item session_review", async () => {
    const { user, session } = await plannedSession();
    const r = await completeAndSettle(user, session);
    assert.equal(r.body.evaluationStatus, "awaiting_ai");

    const saved = await InterviewSession.findById(session._id).lean();
    assert.equal(saved.evaluationStatus, "pending_review");
    assert.equal(saved.aiDraftEvaluation.perQuestion.length, 3);
    assert.equal(saved.aiDraftEvaluation.generalComment, "Nhận xét nháp của AI");
    assert.ok(saved.aiDraftEvaluation.evaluatedAt);
    assert.equal(saved.aiDraftEvaluation.perQuestion[0].responseStatus, "answered");
    const companyQ = saved.aiDraftEvaluation.perQuestion.find((q) => q.questionIndex === 2);
    assert.equal(companyQ.rubricStatus, "scored");
    assert.equal(companyQ.rubricScores[0].score, 3);
    assert.ok(!saved.feedback?.perQuestion?.length, "bản nháp không được ghi vào feedback");
    assert.equal(saved.finalEvaluation, null);

    // Gọi lại /complete và /evaluate: không chấm lại, vẫn 1 item.
    await call(user, "POST", `/interviews/sessions/${session._id}/complete`, {});
    await call(user, "POST", `/interviews/sessions/${session._id}/evaluate`, {});
    await settleDraftEvaluations();
    assert.equal(evalCalls, 1);
    const items = await ModerationItem.find({ "refs.sessionId": session._id }).lean();
    assert.equal(items.length, 1);
    assert.equal(items[0].type, "session_review");
    assert.equal(items[0].status, "open");
    assert.equal(String(items[0].refs.userId), String(user._id));
    assert.equal(items[0].snapshot.aiEvaluation.questionCount, 3);

    // Hàng đợi HITL mặc định không có; lọc rõ `type=session_review` thì có.
    const queue = await call(moderator, "GET", "/moderator/queue");
    assert.equal(queue.status, 200);
    assert.ok(!queue.body.items.some((i) => String(i.refs?.sessionId) === String(session._id)));
    const reviews = await call(moderator, "GET", "/moderator/queue?type=session_review");
    assert.ok(reviews.body.items.some((i) => String(i.refs?.sessionId) === String(session._id)));
  });

  it("chưa chốt: API của ứng viên không lộ điểm hay nhận xét AI; hồ sơ năng lực, dashboard, chỉ số doanh nghiệp không đổi", async () => {
    const { user, company, session } = await plannedSession();
    await completeAndSettle(user, session);

    const ev = await call(user, "POST", `/interviews/sessions/${session._id}/evaluate`, {});
    assert.equal(ev.status, 200);
    assert.equal(ev.body.evaluationStatus, "pending_review");
    assert.equal(ev.body.evaluation, null);
    assert.equal(ev.body.overallScore, undefined);
    assert.ok(!JSON.stringify(ev.body).includes("Nhận xét nháp của AI"));

    const detail = await call(user, "GET", `/interviews/sessions/${session._id}`);
    assert.equal(detail.status, 200);
    const text = JSON.stringify(detail.body);
    assert.ok(!text.includes("aiDraftEvaluation"));
    assert.ok(!text.includes("Nhận xét nháp của AI"));
    assert.ok(!text.includes("rubricScores"));
    assert.equal(detail.body.session.feedbackGeneratedAt, null);
    assert.equal(detail.body.session.evaluationStatus, "pending_review");

    const list = await call(user, "GET", "/interviews/sessions");
    const row = list.body.list.find((s) => String(s._id) === String(session._id));
    assert.equal(row.evaluationStatus, "pending_review");
    assert.equal(row.score5, null);
    assert.equal(row.feedbackGeneratedAt, null);
    assert.ok(!JSON.stringify(row).includes("Nhận xét nháp"));

    const stats = await getDashboardStats(user._id);
    assert.equal(stats.stats.interviewAverageScore, 0);
    const evidence = await collectCompetencyEvidence(user._id);
    assert.equal(evidence.filter((e) => e.type === "ai_interview").length, 0);
    const metrics = await candidateCompanyMetrics(user._id, company._id);
    assert.equal(metrics.answeredCount, 0);
    assert.equal(metrics.scoredCount, 0);

    // Báo sai kết quả chấm cũng không được (ứng viên chưa thấy kết quả).
    const report = await call(user, "POST", "/reports", {
      targetType: "interview_evaluation", targetId: String(session._id), questionIndex: 0, reasonCode: "inaccurate_scoring", note: "x",
    });
    assert.equal(report.status, 400);
    assert.match(report.body.error, /chưa có kết quả/);
  });

  it("đã chốt: ứng viên thấy bản chốt (không phải bản nháp), rubric lấy theo bản chốt; hồ sơ năng lực và chỉ số đọc bản chốt", async () => {
    const { user, company, session } = await plannedSession();
    await completeAndSettle(user, session);
    const draft = (await InterviewSession.findById(session._id).lean()).aiDraftEvaluation;
    const finalEvaluation = {
      overallScore: 60,
      generalComment: "Nhận xét chốt của moderator",
      perQuestion: draft.perQuestion.map((q) => ({
        questionIndex: q.questionIndex,
        overall5: 3,
        score: 60,
        scores: q.scores,
        shrmLevel: "proficient",
        strengths: ["Chốt"],
        improvements: [],
        suggestion: "",
        responseStatus: q.responseStatus,
        rubricScores: q.questionIndex === 2 ? q.rubricScores.map((r) => ({ ...r, score: 5 })) : [],
      })),
      finalizedAt: new Date(),
    };
    await InterviewSession.updateOne({ _id: session._id }, { $set: { evaluationStatus: "finalized", finalEvaluation } });

    const ev = await call(user, "POST", `/interviews/sessions/${session._id}/evaluate`, {});
    assert.equal(ev.status, 200);
    assert.equal(ev.body.evaluationStatus, "finalized");
    assert.equal(ev.body.generalComment, "Nhận xét chốt của moderator");
    assert.equal(ev.body.review.mode, "ai_assisted");
    assert.ok(ev.body.review.reviewedAt === null || typeof ev.body.review.reviewedAt === "string");
    assert.equal(ev.body.evaluation.perQuestion[0].overall, 3);
    assert.deepEqual(ev.body.evaluation.perQuestion[0].strengths, ["Chốt"]);
    const companyQ = ev.body.evaluation.perQuestion.find((q) => q.questionIndex === 2);
    assert.equal(companyQ.rubricScores[0].score, 5);
    assert.equal(companyQ.company.name, company.name);
    assert.ok(!JSON.stringify(ev.body).includes("Nhận xét nháp của AI"));

    const detail = await call(user, "GET", `/interviews/sessions/${session._id}`);
    assert.equal(detail.body.session.finalEvaluation.generalComment, "Nhận xét chốt của moderator");
    assert.ok(!JSON.stringify(detail.body).includes("aiDraftEvaluation"));

    const list = await call(user, "GET", "/interviews/sessions");
    const row = list.body.list.find((s) => String(s._id) === String(session._id));
    assert.equal(row.score5, 3);
    assert.equal(row.feedback.overallScore, 60);

    const stats = await getDashboardStats(user._id);
    assert.equal(stats.stats.interviewAverageScore, 60);
    const evidence = await collectCompetencyEvidence(user._id);
    assert.ok(evidence.some((e) => e.type === "ai_interview"));
    const metrics = await candidateCompanyMetrics(user._id, company._id);
    assert.equal(metrics.scoredCount, 1);
    assert.equal(metrics.answers[0].scores[0].score, 5);
  });

  it("LLM lỗi → buổi vẫn awaiting_ai, không có item; gọi /evaluate lần sau chấm lại được", async () => {
    const { user, session } = await plannedSession();
    failEval = true;
    await completeAndSettle(user, session);
    let saved = await InterviewSession.findById(session._id).lean();
    assert.equal(saved.evaluationStatus, "awaiting_ai");
    assert.equal(saved.feedbackGeneratedAt ?? null, null);
    assert.equal(await ModerationItem.countDocuments({ "refs.sessionId": session._id }), 0);

    failEval = false;
    const ev = await call(user, "POST", `/interviews/sessions/${session._id}/evaluate`, {});
    assert.equal(ev.body.evaluationStatus, "pending_review");
    await settleDraftEvaluations();
    saved = await InterviewSession.findById(session._id).lean();
    assert.equal(saved.evaluationStatus, "pending_review");
    assert.equal(await ModerationItem.countDocuments({ "refs.sessionId": session._id, type: "session_review" }), 1);
  });

  it("buổi cũ (không evaluationStatus) giữ cách cũ: chấm xong hiện ngay, không sinh session_review", async () => {
    const { user, session } = await plannedSession();
    await InterviewSession.updateOne({ _id: session._id }, { $set: { evaluationStatus: null, status: "completed" } });
    const ev = await call(user, "POST", `/interviews/sessions/${session._id}/evaluate`, {});
    assert.equal(ev.status, 200);
    assert.equal(ev.body.evaluationStatus, null);
    assert.equal(ev.body.evaluation.perQuestion.length, 3);
    const saved = await InterviewSession.findById(session._id).lean();
    assert.equal(saved.feedback.perQuestion.length, 3);
    assert.equal(saved.aiDraftEvaluation, null);
    assert.ok(visibleEvaluation(saved));
    assert.equal(await ModerationItem.countDocuments({ "refs.sessionId": session._id, type: "session_review" }), 0);
  });
});
