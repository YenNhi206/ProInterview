/**
 * CP-08 (CM-06): ghi kết quả vòng, vắng mặt, hoàn thành gói, ghi có cho công ty, gắn cờ Q17.
 * Xong khi: test công ty vắng, ứng viên vắng; số dư clearing đúng `share − fee`; vòng quá 48 giờ bị gắn cờ
 * và có thông báo, vòng chưa quá hạn không bị gắn.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newAdmin, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";

let harness, http, call, paySvc, outcomeSvc, earnSvc;

const pad = (n) => String(n).padStart(2, "0");
function localTime(offsetMinutes = 0) {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

const FEEDBACK = { summary: "Trả lời rõ ràng, cần thêm ví dụ định lượng.", strengths: ["Mạch lạc"], improvements: ["Số liệu"] };

/** Công ty + Company Mod + gói `active` 2 vòng; vòng 1 đã đặt lịch và đã qua giờ bắt đầu. */
async function setup({ rubric = false } = {}) {
  const company = await newCompany({ practiceFeeRate: 0.3 });
  const mod = await newCompanyModerator(company);
  let rubricDoc = null;
  if (rubric) {
    rubricDoc = await M.CompanyRubric.create({
      companyId: company._id, roleCategory: "backend", title: "Rubric BE", status: "approved",
      criteria: [{ name: "Phân tích", shrmKey: "problem_solving", weight: 60 }, { name: "Giao tiếp", shrmKey: "communication", weight: 40 }],
    });
  }
  const job = await newPracticeJob(company, {
    practiceProgram: {
      enabled: true, price: 1_000_000, recurringSchedule: [{ dayOfWeek: 5, slots: ["19:00"] }],
      rounds: [
        { order: 1, name: "HR", durationMinutes: 60, rubricId: rubricDoc?._id ?? null },
        { order: 2, name: "Kỹ thuật", durationMinutes: 60 },
      ],
    },
  });
  const { user, cv } = await newCandidate();
  const bought = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
  await call(user, `/api/company-practices/${bought.body.practice.id}/checkout`, "POST");
  const ok = await paySvc.confirmCompanyPracticeTransfer(bought.body.practice.id, { force: true, forceNote: "test CP-08" });
  assert.equal(ok.ok, true, ok.error);
  const rounds = await M.CompanyPracticeRound.find({ practiceId: bought.body.practice.id }).sort({ order: 1 }).lean();
  await M.CompanyPracticeRound.updateOne({ _id: rounds[0]._id }, { $set: { status: "scheduled", ...localTime(-90) } });
  return { company, mod, user, cv, practiceId: bought.body.practice.id, rounds, rubric: rubricDoc };
}

const url = (s, rid, tail) => `/api/company/practices/${s.practiceId}/rounds/${rid}/${tail}`;
const balance = async (companyId) => (await M.Company.findById(companyId).lean()).finance;

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  paySvc = await import("../services/companyPracticePaymentService.js");
  outcomeSvc = await import("../services/companyPracticeOutcomeService.js");
  earnSvc = await import("../services/companyPracticeEarningsService.js");
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("CP-08 ghi kết quả vòng", () => {
  it("đạt: vòng done, mở vòng 2, clearing công ty = share − fee, ứng viên nhận thông báo; ghi lại → 409", async () => {
    const s = await setup();
    const res = await call(s.mod, url(s, s.rounds[0]._id, "outcome"), "PATCH", { outcome: "passed", interviewerName: "Chị Lan", feedback: FEEDBACK });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(res.body.practice.rounds.map((r) => r.status), ["done", "open"]);
    const r1 = await M.CompanyPracticeRound.findById(s.rounds[0]._id).lean();
    assert.equal(r1.interviewerName, "Chị Lan");
    const net = s.rounds[0].shareAmount - s.rounds[0].platformFee;
    assert.equal(net, 500_000, "công ty nhận 100% tiền vòng");
    const fin = await balance(s.company._id);
    assert.equal(fin.clearingBalance, net);
    assert.equal(fin.totalEarned, net);
    assert.equal(r1.earningsNetAmount, net);
    assert.ok(r1.earningsClearAt > new Date(Date.now() + 2.9 * 86_400_000));
    assert.ok(await M.Notification.exists({ userId: s.user._id, type: "company_practice_round_result" }));
    assert.equal((await call(s.mod, url(s, s.rounds[0]._id, "outcome"), "PATCH", { outcome: "passed", interviewerName: "X", feedback: FEEDBACK })).status, 409);
  });

  it("ứng viên xóa CV khỏi kho: công ty vẫn xem được CV của gói; gói đã huỷ và gói của người khác không bị chụp", async () => {
    const s = await setup();
    const other = await setup();
    const fileUrl = "/uploads/cv_goi_luyen.pdf";
    await M.CVDocument.updateOne({ _id: s.cv._id }, { $set: { title: "CV Backend", targetRole: "Backend", fileName: "cv.pdf", fileUrl } });
    const open = async () => (await call(s.mod, `/api/company/practices/${s.practiceId}`)).body.practice.cv;
    const beforeDelete = await open();
    assert.equal(beforeDelete.title, "CV Backend");

    const { _id, ...copy } = await M.CompanyPractice.findById(s.practiceId).lean();
    const cancelled = await M.CompanyPractice.create({ ...copy, status: "cancelled", paymentRef: "" });

    assert.equal((await call(s.user, `/api/cvs/${s.cv._id}`, "DELETE")).status, 200);
    assert.equal(await M.CVDocument.countDocuments({ _id: s.cv._id }), 0);
    assert.deepEqual(await open(), beforeDelete);
    assert.equal((await M.CompanyPractice.findById(cancelled._id).lean()).cvSnapshot, undefined);
    assert.equal((await M.CompanyPractice.findById(other.practiceId).lean()).cvSnapshot, undefined);
  });

  it("CV soạn trên web, không có tệp: công ty thấy nội dung (không kèm số điện thoại), cả sau khi ứng viên xóa CV", async () => {
    const s = await setup();
    await M.CVDocument.updateOne({ _id: s.cv._id }, { $set: {
      title: "CV web", fileUrl: "", skills: ["Node.js"],
      content: { summary: "Backend 2 năm", personalInfo: { phone: "0900000000" }, experiences: [{ position: "Dev", company: "ACME", bullets: ["Viết API"] }] },
    } });
    const open = async () => (await call(s.mod, `/api/company/practices/${s.practiceId}`)).body.practice.cv;
    const cv = await open();
    assert.equal(cv.fileUrl, "");
    assert.deepEqual(cv.skills, ["Node.js"]);
    assert.equal(cv.content.summary, "Backend 2 năm");
    assert.deepEqual(cv.content.experiences[0].bullets, ["Viết API"]);
    assert.equal(JSON.stringify(cv).includes("0900000000"), false);

    assert.equal((await call(s.user, `/api/cvs/${s.cv._id}`, "DELETE")).status, 200);
    assert.deepEqual(await open(), cv);
  });

  it("chưa tới giờ / thiếu kết quả / thiếu nhận xét / thiếu người phỏng vấn → 409/400", async () => {
    const s = await setup();
    const bad = [
      [{ interviewerName: "A", feedback: FEEDBACK }, 400],
      [{ outcome: "passed", feedback: FEEDBACK }, 400],
      [{ outcome: "passed", interviewerName: "A", feedback: { summary: "ngắn" } }, 400],
    ];
    for (const [body, code] of bad) assert.equal((await call(s.mod, url(s, s.rounds[0]._id, "outcome"), "PATCH", body)).status, code);
    await M.CompanyPracticeRound.updateOne({ _id: s.rounds[0]._id }, { $set: localTime(120) });
    assert.equal((await call(s.mod, url(s, s.rounds[0]._id, "outcome"), "PATCH", { outcome: "passed", interviewerName: "A", feedback: FEEDBACK })).status, 409);
  });

  it("vòng có rubric: phải chấm đủ tiêu chí 0–5; tên tiêu chí chụp lại", async () => {
    const s = await setup({ rubric: true });
    const [c1, c2] = s.rubric.criteria.map((c) => String(c._id));
    const send = (rubricScores) => call(s.mod, url(s, s.rounds[0]._id, "outcome"), "PATCH", { outcome: "not_passed", interviewerName: "A", feedback: FEEDBACK, rubricScores });
    assert.equal((await send([{ criterionKey: c1, score: 4 }])).status, 400);
    assert.equal((await send([{ criterionKey: c1, score: 6 }, { criterionKey: c2, score: 3 }])).status, 400);
    assert.equal((await send([{ criterionKey: "khac", score: 3 }, { criterionKey: c2, score: 3 }])).status, 400);
    const ok = await send([{ criterionKey: c1, score: 4 }, { criterionKey: c2, score: 2.5, note: "Cần rõ hơn" }]);
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const r1 = await M.CompanyPracticeRound.findById(s.rounds[0]._id).lean();
    assert.deepEqual(r1.rubricScores.map((r) => [r.criterionName, r.score]), [["Phân tích", 4], ["Giao tiếp", 2.5]]);
    assert.equal(r1.outcome, "not_passed");
  });

  it("vòng cuối có kết quả → gói completed; tổng clearing = tổng phần công ty các vòng", async () => {
    const s = await setup();
    await call(s.mod, url(s, s.rounds[0]._id, "outcome"), "PATCH", { outcome: "passed", interviewerName: "A", feedback: FEEDBACK });
    await M.CompanyPracticeRound.updateOne({ _id: s.rounds[1]._id }, { $set: { status: "scheduled", ...localTime(-90) } });
    const last = await call(s.mod, url(s, s.rounds[1]._id, "outcome"), "PATCH", { outcome: "not_passed", interviewerName: "B", feedback: FEEDBACK });
    assert.equal(last.body.practice.status, "completed");
    const nets = s.rounds.reduce((sum, r) => sum + r.shareAmount - r.platformFee, 0);
    assert.equal((await balance(s.company._id)).clearingBalance, nets);
  });

  it("công ty khác → 404; danh sách và chi tiết có ứng viên + CV đã chọn", async () => {
    const s = await setup();
    const other = await newCompanyModerator(await newCompany());
    assert.equal((await call(other, url(s, s.rounds[0]._id, "outcome"), "PATCH", { outcome: "passed" })).status, 404);
    assert.equal((await call(other, `/api/company/practices/${s.practiceId}`)).status, 404);
    const list = await call(s.mod, "/api/company/practices");
    assert.equal(list.status, 200);
    assert.equal(list.body.practices[0].candidate.email, s.user.email);
    assert.equal(list.body.practices[0].nextAction.type, "record_outcome");
    const detail = await call(s.mod, `/api/company/practices/${s.practiceId}`);
    assert.equal(detail.body.practice.cv.id, String(s.cv._id));
  });
});

describe("CP-08 vắng mặt (Q13)", () => {
  it("công ty vắng: vòng mở lại, xoá giờ hẹn, không ghi có, ứng viên được báo", async () => {
    const s = await setup();
    const res = await call(s.mod, url(s, s.rounds[0]._id, "no-show"), "POST", { party: "company" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const r1 = await M.CompanyPracticeRound.findById(s.rounds[0]._id).lean();
    assert.equal(r1.status, "open");
    assert.equal(r1.date, "");
    assert.equal(r1.noShowBy, "company");
    assert.equal(r1.companyNoShowCount, 1);
    assert.equal((await balance(s.company._id)).clearingBalance, 0);
    assert.ok(await M.Notification.exists({ userId: s.user._id, type: "company_practice_round_result" }));
  });

  it("ứng viên vắng: vòng done + not_passed, công ty vẫn được ghi có, mở vòng 2", async () => {
    const s = await setup();
    const res = await call(s.mod, url(s, s.rounds[0]._id, "no-show"), "POST", { party: "candidate" });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const r1 = await M.CompanyPracticeRound.findById(s.rounds[0]._id).lean();
    assert.equal(r1.status, "done");
    assert.equal(r1.outcome, "not_passed");
    assert.equal(r1.noShowBy, "candidate");
    assert.equal((await balance(s.company._id)).clearingBalance, s.rounds[0].shareAmount - s.rounds[0].platformFee);
    assert.equal((await M.CompanyPracticeRound.findById(s.rounds[1]._id).lean()).status, "open");
    assert.equal((await call(s.mod, url(s, s.rounds[0]._id, "no-show"), "POST", { party: "x" })).status, 409);
  });
});

describe("Ứng viên vắng: công ty chỉ ghi sau 5 phút từ giờ bắt đầu", () => {
  it("vòng mới bắt đầu 2 phút → 409, vòng giữ scheduled, công ty chưa được ghi tiền", async () => {
    const s = await setup();
    await M.CompanyPracticeRound.updateOne({ _id: s.rounds[0]._id }, { $set: localTime(-2) });
    const res = await call(s.mod, url(s, s.rounds[0]._id, "no-show"), "POST", { party: "candidate" });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /5 phút/);
    assert.equal((await M.CompanyPracticeRound.findById(s.rounds[0]._id).lean()).status, "scheduled");
    assert.equal((await balance(s.company._id)).clearingBalance, 0);
  });
});

describe("CP-08 ghi có idempotent", () => {
  it("gọi tryCreditCompanyForRound nhiều lần chỉ cộng một lần", async () => {
    const s = await setup();
    await call(s.mod, url(s, s.rounds[0]._id, "outcome"), "PATCH", { outcome: "passed", interviewerName: "A", feedback: FEEDBACK });
    const again = await Promise.all([1, 2, 3].map(() => earnSvc.tryCreditCompanyForRound(s.rounds[0]._id)));
    assert.ok(again.every((r) => r.skipped));
    assert.equal((await balance(s.company._id)).clearingBalance, s.rounds[0].shareAmount - s.rounds[0].platformFee);
  });
});

describe("CP-08 gắn cờ vòng quá 48 giờ (Q17)", () => {
  it("quá 48 giờ sau giờ kết thúc: gắn cờ một lần, báo Company Mod và Admin; chưa quá hạn: không gắn", async () => {
    const admin = await newAdmin();
    const stale = await setup();
    const fresh = await setup();
    await M.CompanyPracticeRound.updateOne({ _id: stale.rounds[0]._id }, { $set: localTime(-(49 * 60 + 61)) });
    await M.CompanyPracticeRound.updateOne({ _id: fresh.rounds[0]._id }, { $set: localTime(-(10 * 60)) });
    await outcomeSvc.flagStalePracticeRounds();
    await outcomeSvc.flagStalePracticeRounds();
    const s1 = await M.CompanyPracticeRound.findById(stale.rounds[0]._id).lean();
    const f1 = await M.CompanyPracticeRound.findById(fresh.rounds[0]._id).lean();
    assert.ok(s1.staleFlaggedAt);
    assert.equal(f1.staleFlaggedAt, null);
    assert.equal(await M.Notification.countDocuments({ userId: stale.mod._id, type: "company_practice_round_flagged" }), 1);
    assert.equal(await M.Notification.countDocuments({ userId: admin._id, type: "company_practice_round_flagged", "metadata.companyPracticeRoundId": stale.rounds[0]._id }), 1);
    assert.equal(await M.Notification.countDocuments({ userId: fresh.mod._id, type: "company_practice_round_flagged" }), 0);
    // Vòng bị gắn cờ vẫn ghi kết quả được.
    const late = await call(stale.mod, url(stale, stale.rounds[0]._id, "outcome"), "PATCH", { outcome: "passed", interviewerName: "A", feedback: FEEDBACK });
    assert.equal(late.status, 200);
  });
});
