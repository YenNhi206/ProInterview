/**
 * Integration IV-12: Platform Moderator duyệt và chốt kết quả buổi phỏng vấn AI (spec mục 7.1).
 * "Xong khi": chốt thì ứng viên nhận thông báo; 2 moderator không giữ cùng một buổi; chốt xong hồ sơ năng lực
 * được gộp lại.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer,
} from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http;
let User, Company, CompanyRubric, QuestionBank, InterviewSession, ModerationItem, Notification, CandidateProfile, hashQuestionText;
let upsertSessionReviewItem, waitForCompetencyRecomputes, buildFinalEvaluation;
let modA, modB;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Company } = await import("../models/Company.js"));
  ({ CompanyRubric } = await import("../models/CompanyRubric.js"));
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ ModerationItem } = await import("../models/ModerationItem.js"));
  ({ Notification } = await import("../models/Notification.js"));
  ({ CandidateProfile } = await import("../models/CandidateProfile.js"));
  ({ upsertSessionReviewItem } = await import("../services/interviewEvaluationService.js"));
  ({ waitForCompetencyRecomputes } = await import("../services/competencyProfileService.js"));
  ({ buildFinalEvaluation } = await import("../services/sessionReviewService.js"));
  http = await startHttpServer((await import("../app.js")).createApp());
  modA = await User.create({ name: "Mod A", email: `moda-iv12-${Date.now()}@test.local`, role: "moderator" });
  modB = await User.create({ name: "Mod B", email: `modb-iv12-${Date.now()}@test.local`, role: "moderator" });
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

async function call(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

const draftQ = (questionIndex, extra = {}) => ({
  questionIndex, score: 80, overall5: 4, scores: { clarity: 4, structure: 4, relevance: 4, credibility: 4 },
  shrmLevel: "proficient", strengths: ["AI khen"], improvements: [], suggestion: "AI gợi ý", ...extra,
});

let seq = 0;
/** Buổi đã được AI chấm nháp (`pending_review`): câu 0 mở đầu, câu 1 không trả lời, câu 2 doanh nghiệp, câu 3 kết thúc. */
async function reviewSession({ prefs } = {}) {
  seq += 1;
  const user = await User.create({
    name: `IV12 ${seq}`, email: `iv12-${seq}-${Date.now()}@test.local`,
    ...(prefs && { settings: { notificationPrefs: { customer: prefs } } }),
  });
  const company = await Company.create({ name: `Công ty IV12 ${seq}`, slug: `iv12-${seq}-${Date.now()}` });
  const text = `Kể về lần bạn tối ưu truy vấn chậm (${seq})`;
  const cq = await QuestionBank.create({
    text, source: "org_template", orgId: company._id, roleCategory: "backend", status: "approved", textHash: hashQuestionText(text),
  });
  const openText = `Giới thiệu ngắn về bản thân bạn (${seq})`;
  const opening = await QuestionBank.create({
    text: openText, source: "platform_seed", roleCategory: "", status: "approved", textHash: hashQuestionText(openText),
    answerGuide: { keyPoints: ["Học gì", "Kỹ năng nổi bật"], redFlags: ["Kể lan man"] },
  });
  const rubric = await CompanyRubric.create({
    companyId: company._id, roleCategory: "backend", title: "Rubric", status: "approved",
    criteria: [
      { name: "Phân tích hiệu năng", shrmKey: "problem_solving", weight: 60, questionIds: [cq._id] },
      { name: "Trình bày", shrmKey: "communication", weight: 40, questionIds: [cq._id] },
    ],
  });
  const session = await InterviewSession.create({
    userId: user._id, hrGender: "female", status: "completed", completedAt: new Date(), evaluationStatus: "pending_review",
    inferredRole: "Backend Developer",
    questions: [
      { id: "o", question: openText, source: "plan", stage: "opening", questionBankId: opening._id, competencyId: "communication", scored: true },
      { id: "b", question: "Kể về một lần làm việc nhóm", source: "plan", stage: "behavioral", competencyId: "teamwork", scored: true },
      { id: "c", question: text, source: "company", questionBankId: cq._id, scored: true },
      { id: "z", question: "Bạn có câu hỏi nào không?", source: "plan", stage: "closing", scored: false },
    ],
    companyQuestions: [{ questionId: cq._id, companyId: company._id, rubricId: rubric._id }],
    answers: [
      { questionIndex: 0, transcript: "Em học công nghệ thông tin, mạnh về Node.", responseStatus: "answered" },
      { questionIndex: 1, transcript: "", responseStatus: "no_response" },
      { questionIndex: 2, transcript: "Em thêm index. Thời gian giảm một nửa.", responseStatus: "answered" },
    ],
  });
  const [c1, c2] = rubric.criteria.map((c) => String(c._id));
  session.aiDraftEvaluation = {
    overallScore: 60, generalComment: "AI nhận xét tổng", promptVersion: "eval-v1", evaluatedAt: new Date(),
    perQuestion: [
      draftQ(0),
      draftQ(1, { overall5: 1, score: 20, responseStatus: "no_response" }),
      draftQ(2, { rubricScores: [
        { criterionKey: c1, criterionName: "Phân tích hiệu năng", shrmKey: "problem_solving", weight: 60, score: 3, evidenceQuote: "Em thêm index" },
        { criterionKey: c2, criterionName: "Trình bày", shrmKey: "communication", weight: 40, score: 3, evidenceQuote: "Thời gian giảm một nửa" },
      ] }),
      draftQ(3),
    ],
  };
  await session.save();
  const item = await upsertSessionReviewItem(session);
  return { user, company, session, item, criteria: [c1, c2] };
}

const finalizeBody = (criteria, extra = {}) => ({
  generalComment: "Bạn trình bày rõ, cần luyện thêm câu hành vi.",
  strengths: ["Mạch lạc"],
  improvements: ["Chuẩn bị ví dụ STAR"],
  perQuestion: [
    { questionIndex: 0, overall: 4, comment: "Giới thiệu gọn" },
    { questionIndex: 1, overall: 0, comment: "Chưa trả lời" },
    { questionIndex: 2, overall: 3, rubricScores: [{ criterionKey: criteria[0], score: 4 }, { criterionKey: criteria[1], score: 2 }] },
  ],
  ...extra,
});

describe("IV-12 duyệt và chốt buổi phỏng vấn AI", () => {
  it("danh sách + chi tiết: có answerGuide, transcript, điểm nháp kèm trích dẫn, tiêu chí rubric; không có tên ứng viên", async () => {
    const { user, item, session } = await reviewSession();
    const list = await call(modA, "GET", "/moderator/session-reviews");
    assert.equal(list.status, 200);
    const row = list.body.items.find((i) => String(i._id) === String(item._id));
    assert.equal(row.session.scoredQuestionCount, 3);
    assert.equal(row.session.companyQuestionCount, 1);

    const detail = await call(modA, "GET", `/moderator/session-reviews/${item._id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.session.id, String(session._id));
    assert.equal(detail.body.session.aiOverallComment, "AI nhận xét tổng");
    const [q0, q1, q2, q3] = detail.body.questions;
    assert.deepEqual(q0.answerGuide.keyPoints, ["Học gì", "Kỹ năng nổi bật"]);
    assert.equal(q0.aiDraft.overall5, 4);
    assert.equal(q1.responseStatus, "no_response");
    assert.equal(q2.rubricCriteria.length, 2);
    assert.equal(q2.aiDraft.rubricScores[0].evidenceQuote, "Em thêm index");
    assert.ok(q2.company.name.startsWith("Công ty IV12"));
    assert.equal(q3.scored, false);
    assert.ok(!JSON.stringify(detail.body).includes(user.email));
  });

  it("2 moderator không giữ cùng một buổi; chưa nhận thì không chốt được; resolve chung bị chặn", async () => {
    const { item, criteria } = await reviewSession();
    let r = await call(modA, "POST", `/moderator/session-reviews/${item._id}/finalize`, finalizeBody(criteria));
    assert.equal(r.status, 409, "chưa claim");
    r = await call(modA, "PATCH", `/moderator/queue/${item._id}/claim`);
    assert.equal(r.status, 200);
    r = await call(modB, "PATCH", `/moderator/queue/${item._id}/claim`);
    assert.equal(r.status, 409);
    r = await call(modB, "POST", `/moderator/session-reviews/${item._id}/finalize`, finalizeBody(criteria));
    assert.equal(r.status, 409);
    r = await call(modA, "PATCH", `/moderator/queue/${item._id}/resolve`, { action: "dismiss" });
    assert.equal(r.status, 400);
  });

  it("thiếu câu, câu không chấm, thiếu điểm tiêu chí rubric, điểm ngoài thang → 400", async () => {
    const { item, criteria } = await reviewSession();
    await call(modA, "PATCH", `/moderator/queue/${item._id}/claim`);
    const base = finalizeBody(criteria);
    let r = await call(modA, "POST", `/moderator/session-reviews/${item._id}/finalize`, { ...base, perQuestion: base.perQuestion.slice(0, 2) });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /câu 3/);
    r = await call(modA, "POST", `/moderator/session-reviews/${item._id}/finalize`, { ...base, perQuestion: [...base.perQuestion, { questionIndex: 3, overall: 3 }] });
    assert.equal(r.status, 400);
    r = await call(modA, "POST", `/moderator/session-reviews/${item._id}/finalize`, {
      ...base, perQuestion: base.perQuestion.map((q) => (q.questionIndex === 2 ? { ...q, rubricScores: [q.rubricScores[0]] } : q)),
    });
    assert.equal(r.status, 400);
    assert.match(r.body.error, /Trình bày/);
    r = await call(modA, "POST", `/moderator/session-reviews/${item._id}/finalize`, {
      ...base, perQuestion: base.perQuestion.map((q) => ({ ...q, overall: 6 })),
    });
    assert.equal(r.status, 400);
  });

  it("chốt: ghi finalEvaluation, đóng item finalize_session, báo ứng viên, gộp lại hồ sơ năng lực; ứng viên thấy bản chốt", async () => {
    const { user, item, session, criteria } = await reviewSession();
    await call(modA, "PATCH", `/moderator/queue/${item._id}/claim`);
    const r = await call(modA, "POST", `/moderator/session-reviews/${item._id}/finalize`, finalizeBody(criteria));
    assert.equal(r.status, 200, JSON.stringify(r.body));

    const saved = await InterviewSession.findById(session._id).lean();
    assert.equal(saved.evaluationStatus, "finalized");
    const fe = saved.finalEvaluation;
    assert.equal(fe.mode, "ai_assisted");
    assert.equal(fe.overallScore, Math.round(((4 + 0 + 3) / 3) * 20));
    assert.deepEqual(fe.perQuestion.map((q) => q.questionIndex), [0, 1, 2]);
    assert.equal(fe.perQuestion[0].aiOverall5, 4);
    assert.deepEqual(fe.perQuestion[0].scores, { clarity: 4, structure: 4, relevance: 4, credibility: 4 });
    assert.equal(fe.perQuestion[1].responseStatus, "no_response");
    assert.deepEqual(fe.perQuestion[2].rubricScores.map((s) => [s.score, s.evidenceQuote]), [[4, "Em thêm index"], [2, "Thời gian giảm một nửa"]]);
    assert.equal(String(fe.reviewedBy), String(modA._id));
    assert.equal(saved.aiDraftEvaluation.perQuestion[0].overall5, 4, "bản nháp giữ nguyên để so sánh (AI-03)");

    const closed = await ModerationItem.findById(item._id).lean();
    assert.equal(closed.status, "resolved");
    assert.equal(closed.resolution.action, "finalize_session");

    const notes = await Notification.find({ userId: user._id }).lean();
    assert.equal(notes.length, 1);
    assert.equal(notes[0].type, "interview_feedback_ready");
    assert.equal(notes[0].metadata.actionUrl, `/interview/feedback?sessionId=${session._id}`);

    await waitForCompetencyRecomputes();
    const profile = await CandidateProfile.findOne({ userId: user._id }).lean();
    const comm = profile.competencies.find((c) => c.key === "communication");
    assert.ok(comm && comm.evidenceCount > 0, "câu mở đầu (communication) được gộp vào hồ sơ năng lực");
    const team = profile.competencies.find((c) => c.key === "teamwork");
    assert.ok(team && team.evidenceCount > 0, "câu no_response chốt 0 vẫn là bằng chứng mức 0");

    const ev = await call(user, "POST", `/interviews/sessions/${session._id}/evaluate`, {});
    assert.equal(ev.body.evaluationStatus, "finalized");
    assert.equal(ev.body.generalComment, "Bạn trình bày rõ, cần luyện thêm câu hành vi.");
    assert.equal(ev.body.evaluation.perQuestion[1].overall, 0);

    const again = await call(modA, "POST", `/moderator/session-reviews/${item._id}/finalize`, finalizeBody(criteria));
    assert.equal(again.status, 409);
  });

  it("chế độ manual không lưu điểm 4 tiêu chí và trích dẫn của AI; ứng viên tắt thông báo thì không nhận", async () => {
    const { user, item, session, criteria } = await reviewSession({ prefs: { interview_feedback_ready: false } });
    await call(modA, "PATCH", `/moderator/queue/${item._id}/claim`);
    const r = await call(modA, "POST", `/moderator/session-reviews/${item._id}/finalize`, finalizeBody(criteria, { mode: "manual" }));
    assert.equal(r.status, 200);
    const fe = (await InterviewSession.findById(session._id).lean()).finalEvaluation;
    assert.equal(fe.mode, "manual");
    assert.equal(fe.perQuestion[0].scores, null);
    assert.ok(fe.perQuestion[2].rubricScores.every((s) => s.evidenceQuote === ""));
    assert.equal(await Notification.countDocuments({ userId: user._id }), 0);
    // IV-13: ứng viên nhận `scores: null` (FE ẩn phần STAR) và thông tin duyệt.
    const ev = await call(user, "POST", `/interviews/sessions/${session._id}/evaluate`, {});
    assert.equal(ev.body.evaluation.perQuestion[0].scores, null);
    assert.equal(ev.body.review.mode, "manual");
    assert.deepEqual(ev.body.review.strengths, ["Mạch lạc"]);
  });

  it("buildFinalEvaluation: buổi AI chấm lỗi (không có bản nháp) vẫn chốt được bằng tay", () => {
    const session = {
      questions: [{ question: "A" }, { question: "B", scored: false }],
      answers: [{ questionIndex: 0, transcript: "x", responseStatus: "answered" }],
      aiDraftEvaluation: null,
    };
    const out = buildFinalEvaluation({
      session, criteriaByIndex: new Map(), moderatorId: "m",
      body: { mode: "manual", generalComment: "Ổn", perQuestion: [{ questionIndex: 0, overall: 3 }] },
    });
    assert.equal(out.error, undefined);
    assert.equal(out.finalEvaluation.perQuestion[0].aiOverall5, null);
    assert.equal(out.finalEvaluation.perQuestion[0].shrmLevel, "proficient");
    assert.equal(out.finalEvaluation.overallScore, 60);
  });
});
