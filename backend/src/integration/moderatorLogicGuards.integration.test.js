/**
 * Integration: chặn chuyển trạng thái sai và xử lý trùng ở khu Platform Moderator.
 *  - Rubric: chỉ duyệt / từ chối bản `pending_review`, báo Company Moderator.
 *  - Khóa học: chỉ duyệt khóa đang chờ duyệt, báo mentor.
 *  - Hàng đợi: hai lần xử lý cùng lúc chỉ một lần chạy thao tác; thao tác lỗi thì mở lại mục.
 *  - Ngân hàng câu chung: không sửa / khai tử / xem câu doanh nghiệp; duyệt kiểm cấu trúc.
 *  - Kịch bản phỏng vấn: duyệt thất bại thì trả bản đang dùng về `approved`.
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
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness;
let http;
let User;
let Mentor;
let Course;
let Company;
let CompanyRubric;
let QuestionBank;
let hashQuestionText;
let ModerationItem;
let InterviewSession;
let InterviewScript;
let Notification;
let JobPost;
let scriptService;
let loadFresherScripts;
let moderator;
let moderator2;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Mentor } = await import("../models/Mentor.js"));
  ({ Course } = await import("../models/Course.js"));
  ({ Company } = await import("../models/Company.js"));
  ({ CompanyRubric } = await import("../models/CompanyRubric.js"));
  ({ QuestionBank, hashQuestionText } = await import("../models/QuestionBank.js"));
  ({ ModerationItem } = await import("../models/ModerationItem.js"));
  ({ InterviewSession } = await import("../models/InterviewSession.js"));
  ({ InterviewScript } = await import("../models/InterviewScript.js"));
  ({ Notification } = await import("../models/Notification.js"));
  ({ JobPost } = await import("../models/JobPost.js"));
  scriptService = await import("../services/interviewScriptService.js");
  ({ loadFresherScripts } = scriptService);
  await Promise.all([QuestionBank.init(), ModerationItem.init(), InterviewScript.syncIndexes()]);
  const { createApp } = await import("../app.js");
  http = await startHttpServer(createApp());
  moderator = await makeUser("moderator");
  moderator2 = await makeUser("moderator");
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

let seq = 0;
function makeUser(role = "customer", extra = {}) {
  seq++;
  return User.create({ name: `Guard ${role} ${seq}`, email: `guard-${role}-${seq}-${Date.now()}@test.local`, role, ...extra });
}

async function api(user, method, path, body) {
  const res = await fetch(`${http.baseUrl}/api/moderator${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${mintAccessToken(user._id)}` },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() };
}

const LEVELS = { 0: "a", 1: "b", 2: "c", 3: "d", 4: "e", 5: "f" };

describe("Rubric công ty: chỉ duyệt / từ chối bản chờ duyệt", () => {
  it("bản nháp, bản đã duyệt không duyệt / từ chối được; duyệt bản mới lưu trữ bản cũ và báo Company Moderator", async () => {
    const company = await Company.create({ name: "Cty Guard", slug: `cty-guard-${Date.now()}` });
    const companyMod = await makeUser("company_moderator", { companyId: company._id });
    const base = { companyId: company._id, roleCategory: "backend", criteria: [{ name: "Giao tiếp", shrmKey: "communication", weight: 100, levels: LEVELS }] };
    const draft = await CompanyRubric.create({ ...base, title: "Nháp", status: "draft" });
    const current = await CompanyRubric.create({ ...base, title: "Đang dùng", status: "approved" });
    const pending = await CompanyRubric.create({ ...base, title: "Bản mới", status: "pending_review" });

    assert.equal((await api(moderator, "POST", `/rubrics/${draft._id}/approve`, {})).status, 409);
    assert.equal((await api(moderator, "POST", `/rubrics/${current._id}/reject`, { comment: "Không hợp lệ" })).status, 409);
    assert.equal((await CompanyRubric.findById(current._id)).status, "approved");
    assert.equal((await api(moderator, "POST", "/rubrics/abc/approve", {})).status, 400);
    assert.equal((await api(moderator, "GET", "/rubrics?status=khong-co")).status, 400);
    assert.equal((await api(moderator, "GET", "/rubrics?companyId=abc")).status, 400);

    const ok = await api(moderator, "POST", `/rubrics/${pending._id}/approve`, { comment: "Đạt" });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.rubric.status, "approved");
    assert.equal((await CompanyRubric.findById(current._id)).status, "archived");
    // Duyệt lần hai (bấm đúp) → 409, không lưu trữ nhầm bản vừa duyệt.
    assert.equal((await api(moderator, "POST", `/rubrics/${pending._id}/approve`, {})).status, 409);
    assert.equal((await CompanyRubric.findById(pending._id)).status, "approved");

    const note = await Notification.findOne({ userId: companyMod._id, type: "rubric_approved" }).lean();
    assert.ok(note, "Company Moderator nhận thông báo rubric đã duyệt");
    assert.equal(String(note.metadata.rubricId), String(pending._id));

    const pending2 = await CompanyRubric.create({ ...base, title: "Bản 3", status: "pending_review" });
    assert.equal((await api(moderator, "POST", `/rubrics/${pending2._id}/reject`, { comment: "" })).status, 400);
    assert.equal((await api(moderator, "POST", `/rubrics/${pending2._id}/reject`, { comment: "Mức 3 và 4 trùng ý" })).status, 200);
    assert.ok(await Notification.exists({ userId: companyMod._id, type: "rubric_rejected" }));
  });
});

describe("Rubric bản mới thay bản cũ ở tin tuyển dụng", () => {
  it("tin chưa đóng và quy trình gói luyện gắn bản cũ chuyển sang bản mới; tin đã đóng giữ nguyên", async () => {
    const company = await Company.create({ name: "Cty Đổi Rubric", slug: `cty-doi-rubric-${Date.now()}` });
    await makeUser("company_moderator", { companyId: company._id });
    const base = { companyId: company._id, roleCategory: "backend", criteria: [{ name: "Giao tiếp", shrmKey: "communication", weight: 100, levels: LEVELS }] };
    const v1 = await CompanyRubric.create({ ...base, title: "v1", version: 1, status: "approved" });
    const v2 = await CompanyRubric.create({ ...base, title: "v2", version: 2, status: "pending_review" });
    const program = {
      enabled: false,
      price: 500000,
      rounds: [
        { order: 1, name: "HR", durationMinutes: 60, rubricId: null },
        { order: 2, name: "Kỹ thuật", durationMinutes: 60, rubricId: v1._id },
      ],
    };
    const job = (status) =>
      JobPost.create({ companyId: company._id, title: `Tin ${status}`, roleCategory: "backend", level: "junior", status, rubricId: v1._id, practiceProgram: program });
    const [open, hidden, closed] = await Promise.all([job("published"), job("hidden"), job("closed")]);

    const res = await api(moderator, "POST", `/rubrics/${v2._id}/approve`, {});
    assert.equal(res.status, 200);
    for (const j of [open, hidden]) {
      const doc = await JobPost.findById(j._id).lean();
      assert.equal(String(doc.rubricId), String(v2._id));
      assert.equal(doc.practiceProgram.rounds[0].rubricId, null);
      assert.equal(String(doc.practiceProgram.rounds[1].rubricId), String(v2._id));
    }
    assert.equal(String((await JobPost.findById(closed._id).lean()).rubricId), String(v1._id));
    assert.equal((await CompanyRubric.findById(v1._id)).status, "archived");
  });
});

describe("Duyệt rubric: nhắc tin cùng vị trí chưa gắn rubric", () => {
  it("chỉ nhắc tin nháp / đang đăng, cùng vị trí, cùng công ty, chưa gắn; không tự gắn; không có tin thì không nhắc", async () => {
    const company = await Company.create({ name: "Cty Nhắc", slug: `cty-nhac-${Date.now()}` });
    const other = await Company.create({ name: "Cty Khác", slug: `cty-nhac-khac-${Date.now()}` });
    const mod = await makeUser("company_moderator", { companyId: company._id });
    const pending = (roleCategory) => CompanyRubric.create({
      companyId: company._id, roleCategory, title: `R ${roleCategory}`, status: "pending_review",
      criteria: [{ name: "Giao tiếp", shrmKey: "communication", weight: 100, levels: LEVELS }],
    });
    const job = (title, status, roleCategory = "mobile", companyId = company._id) =>
      JobPost.create({ companyId, title, roleCategory, level: "junior", status });
    const open = await job("Tin Mobile", "published");
    await job("Tin đã đóng", "closed");
    await job("Tin Backend", "published", "backend");
    await job("Tin công ty khác", "published", "mobile", other._id);

    const mobile = await pending("mobile");
    assert.equal((await api(moderator, "POST", `/rubrics/${mobile._id}/approve`, {})).status, 200);
    const note = await Notification.findOne({ userId: mod._id, "metadata.rubricId": mobile._id }).lean();
    assert.match(note.body, /Có 1 tin cùng vị trí chưa gắn rubric: "Tin Mobile"\./);
    assert.equal(note.metadata.actionUrl, "/company/jobs");
    assert.equal((await JobPost.findById(open._id).lean()).rubricId, null);

    const devops = await pending("devops");
    assert.equal((await api(moderator, "POST", `/rubrics/${devops._id}/approve`, {})).status, 200);
    const quiet = await Notification.findOne({ userId: mod._id, "metadata.rubricId": devops._id }).lean();
    assert.doesNotMatch(quiet.body, /chưa gắn rubric/);
    assert.equal(quiet.metadata.actionUrl, "/company/rubrics");
  });
});

describe("Khóa học: chỉ duyệt khóa đang chờ duyệt", () => {
  it("bản nháp, khóa đã gỡ không duyệt được; duyệt khóa chờ duyệt thì báo mentor", async () => {
    const mentorUser = await makeUser("mentor");
    let mentor = await Mentor.findOne({ userId: mentorUser._id });
    if (!mentor) mentor = await Mentor.create({ userId: mentorUser._id, publicId: `guard-${Date.now()}`, name: "M", pricePerHour: 100000 });
    const make = (status) =>
      Course.create({ mentorId: mentor._id, title: `Khóa ${status}`, description: "x", level: "basic", price: 0, status, modules: [] });
    const draft = await make("draft");
    const archived = await make("archived");
    const pending = await make("pending_review");

    assert.equal((await api(moderator, "PATCH", `/courses/${draft._id}/approve`, {})).status, 400);
    assert.equal((await api(moderator, "PATCH", `/courses/${archived._id}/approve`, {})).status, 400);
    assert.equal((await Course.findById(draft._id)).status, "draft");
    assert.equal((await Course.findById(archived._id)).status, "archived");

    const ok = await api(moderator, "PATCH", `/courses/${pending._id}/approve`, {});
    assert.equal(ok.status, 200);
    assert.equal((await Course.findById(pending._id)).status, "published");
    assert.ok(await Notification.exists({ userId: mentorUser._id, "metadata.courseId": pending._id, title: "Khóa học đã được duyệt" }));
  });
});

describe("Hàng đợi: xử lý trùng và thao tác lỗi", () => {
  async function questionItem(extra = {}) {
    const text = `Câu hàng đợi ${Date.now()} ${Math.random()}`;
    const q = await QuestionBank.create({ text, textHash: hashQuestionText(text), source: "moderator", status: "approved", competencyId: "teamwork" });
    const owner = await makeUser("customer");
    const session = await InterviewSession.create({
      userId: owner._id,
      status: "completed",
      hrGender: "female",
      questions: [{ question: text, questionBankId: q._id }],
      answers: [{ questionIndex: 0, transcript: "Trả lời" }],
    });
    const item = await ModerationItem.create({
      type: "question_report",
      refs: { sessionId: session._id, questionIndex: 0, questionBankId: q._id, userId: owner._id },
      ...extra,
    });
    return { q, item };
  }

  it("hai moderator cùng khai tử một mục chưa ai nhận: một lần thắng, câu chỉ khai tử một lần", async () => {
    const { q, item } = await questionItem();
    const body = { action: "deprecate_question", note: "Câu mơ hồ", payload: { reason: "Câu mơ hồ" } };
    const results = await Promise.all([
      api(moderator, "PATCH", `/queue/${item._id}/resolve`, body),
      api(moderator2, "PATCH", `/queue/${item._id}/resolve`, body),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const doc = await QuestionBank.findById(q._id).lean();
    assert.equal(doc.status, "deprecated");
    assert.equal(doc.history.filter((h) => h.action === "deprecate").length, 1);
  });

  it("thao tác lỗi (sửa câu trùng nội dung câu khác) thì mục mở lại như cũ", async () => {
    const { item } = await questionItem();
    const otherText = `Câu khác ${Date.now()}`;
    await QuestionBank.create({ text: otherText, textHash: hashQuestionText(otherText), source: "moderator", status: "approved", competencyId: "teamwork" });
    await api(moderator, "PATCH", `/queue/${item._id}/claim`);
    const res = await api(moderator, "PATCH", `/queue/${item._id}/resolve`, { action: "edit_question", note: "Sửa", payload: { text: otherText } });
    assert.equal(res.status, 409);
    const after = await ModerationItem.findById(item._id).lean();
    assert.equal(after.status, "in_review");
    assert.equal(String(after.assignee), String(moderator._id));
    assert.ok(!after.resolution?.action);
  });
});

describe("Ngân hàng câu chung (/questions)", () => {
  it("không xem / sửa / khai tử câu doanh nghiệp; hàng đợi vẫn khai tử được câu doanh nghiệp bị báo cáo", async () => {
    const company = await Company.create({ name: "Cty Câu", slug: `cty-cau-${Date.now()}` });
    const text = `Câu doanh nghiệp ${Date.now()}`;
    const cq = await QuestionBank.create({ text, textHash: hashQuestionText(text), orgId: company._id, source: "org_template", status: "approved" });
    assert.equal((await api(moderator, "GET", `/questions/${cq._id}`)).status, 404);
    assert.equal((await api(moderator, "PATCH", `/questions/${cq._id}`, { text: "Sửa lén câu doanh nghiệp", reason: "Sửa thử" })).status, 404);
    assert.equal((await api(moderator, "PATCH", `/questions/${cq._id}/deprecate`, { reason: "Khai tử thử" })).status, 404);
    assert.equal((await QuestionBank.findById(cq._id)).text, text);

    const item = await ModerationItem.create({ type: "question_report", refs: { questionBankId: cq._id, questionIndex: 0 } });
    const res = await api(moderator, "PATCH", `/queue/${item._id}/resolve`, { action: "deprecate_question", note: "Xúc phạm", payload: { reason: "Xúc phạm" } });
    assert.equal(res.status, 200);
    assert.equal((await QuestionBank.findById(cq._id)).status, "deprecated");
  });

  it("duyệt: câu đã duyệt → 409, câu thiếu cấu trúc → 400, câu đã khai tử → khôi phục; duyệt hàng loạt bỏ qua câu thiếu cấu trúc", async () => {
    const mk = (status, extra = {}) => {
      const text = `Câu duyệt ${status} ${Date.now()} ${Math.random()}`;
      return QuestionBank.create({ text, textHash: hashQuestionText(text), source: "moderator", status, competencyId: "teamwork", ...extra });
    };
    const approved = await mk("approved");
    const broken = await mk("pending_review", { stage: "technical", questionType: "technical_concept", difficulty: "basic", skillKeys: [] });
    const deprecated = await mk("deprecated");
    const pending = await mk("pending_review");

    assert.equal((await api(moderator, "PATCH", `/questions/${approved._id}/approve`, {})).status, 409);
    const bad = await api(moderator, "PATCH", `/questions/${broken._id}/approve`, {});
    assert.equal(bad.status, 400);
    assert.match(bad.body.error, /kỹ năng/);
    const restored = await api(moderator, "PATCH", `/questions/${deprecated._id}/approve`, {});
    assert.equal(restored.status, 200);
    assert.equal(restored.body.question.history.at(-1).action, "restore");

    const bulk = await api(moderator, "POST", "/questions/bulk", { action: "approve", ids: [String(approved._id), String(broken._id), String(pending._id)] });
    assert.equal(bulk.status, 200);
    assert.equal(bulk.body.updated, 1);
    assert.deepEqual(bulk.body.invalid.map((i) => i.id), [String(broken._id)]);
    assert.equal((await QuestionBank.findById(broken._id)).status, "pending_review");
    assert.equal((await QuestionBank.findById(approved._id)).history.filter((h) => h.action === "approve").length, 0);
  });
});

describe("Kịch bản phỏng vấn: duyệt thất bại không bỏ trống vai trò", () => {
  it("bản chờ duyệt bị trả lại đúng lúc duyệt → 409 và bản đang dùng vẫn approved", async () => {
    const stages = structuredClone(loadFresherScripts()[0].stages);
    const roleCategory = loadFresherScripts()[0].roleCategory;
    await InterviewScript.deleteMany({ roleCategory, level: "fresher" });
    const current = await InterviewScript.create({ roleCategory, level: "fresher", version: 1, status: "approved", stages });
    const pending = await InterviewScript.create({ roleCategory, level: "fresher", version: 2, status: "pending_review", stages });

    // Mô phỏng moderator khác trả lại bản 2 giữa lúc đọc và lúc ghi duyệt.
    const original = InterviewScript.findOneAndUpdate;
    let injected = false;
    InterviewScript.findOneAndUpdate = function (filter, ...rest) {
      const query = original.call(this, filter, ...rest);
      if (!injected && filter?.status === "pending_review" && String(filter._id) === String(pending._id)) {
        injected = true;
        const exec = query.exec.bind(query);
        query.exec = async (...args) => {
          await InterviewScript.updateOne({ _id: pending._id }, { $set: { status: "draft" } });
          return exec(...args);
        };
      }
      return query;
    };
    try {
      const res = await scriptService.approveScript(String(pending._id), { note: "" }, moderator._id);
      assert.equal(res.ok, false);
      assert.equal(res.status, 409);
    } finally {
      InterviewScript.findOneAndUpdate = original;
    }
    assert.equal((await InterviewScript.findById(current._id)).status, "approved");
    assert.equal((await scriptService.getApprovedScript(roleCategory)).ok, true);
  });
});
