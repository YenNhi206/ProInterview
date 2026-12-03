/**
 * CP-04 (CM-05): Company Moderator khai báo quy trình luyện phỏng vấn của job.
 * Xong khi: 403/404 khác công ty; job `closed` / `hidden` hoặc công ty `suspended` không bật bán (Q7, Q20);
 * bật bán khi `enabled = true` bắt buộc price > 0, ≥ 1 vòng. Lịch không còn bắt buộc: HR tự xếp giờ từng vòng (đề xuất (as)).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();

let harness, http, call, companyA, companyB, modA, modB;
const path = (jobId) => `/api/company/jobs/${jobId}/practice-program`;
const put = (mod, jobId, body) => call(mod, path(jobId), "PUT", body);

const FULL = {
  enabled: true,
  price: 1_200_000,
  rounds: [
    { name: "HR", durationMinutes: 30, description: "Văn hoá" },
    { name: "Kỹ thuật", durationMinutes: 90 },
    { name: "Quản lý" },
  ],
  availableSlots: { "5/12/2026": ["20:00", "19:00", "19:00"], "2026-12-06": ["09:30"] },
  blockedDates: ["24/12/2026"],
  recurringSchedule: [{ dayOfWeek: 6, slots: ["19:00"] }, { dayOfWeek: 6, slots: ["20:00"] }],
};

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  companyA = await newCompany();
  companyB = await newCompany();
  modA = await newCompanyModerator(companyA);
  modB = await newCompanyModerator(companyB);
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("CP-04 khai báo quy trình", () => {
  it("lưu quy trình 3 vòng: đánh số theo thứ tự gửi, chuẩn hoá lịch; GET đọc lại đúng", async () => {
    const job = await newPracticeJob(companyA, { practiceProgram: {} });
    const res = await put(modA, job._id, FULL);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const p = res.body.program;
    assert.equal(p.enabled, true);
    assert.equal(p.price, 1_200_000);
    assert.deepEqual(p.rounds.map((r) => [r.order, r.name, r.durationMinutes]), [[1, "HR", 30], [2, "Kỹ thuật", 90], [3, "Quản lý", 60]]);
    assert.deepEqual(p.availableSlots, { "05/12/2026": ["19:00", "20:00"], "06/12/2026": ["09:30"] });
    assert.deepEqual(p.recurringSchedule, [{ dayOfWeek: 6, slots: ["19:00", "20:00"] }]);
    assert.deepEqual(p.blockedDates, ["24/12/2026"]);
    assert.equal(p.hasSchedule, true);

    const got = await call(modA, path(job._id));
    assert.equal(got.status, 200);
    assert.deepEqual(got.body.program.rounds, p.rounds);
    // Ứng viên thấy trên trang job (CM-05).
    const pub = await call(null, `/api/jobs/${job._id}`);
    assert.equal(pub.body.job.practice.roundCount, 3);
  });

  it("job công ty khác → 404 (đọc, ghi, chép); không phải Company Mod → 403", async () => {
    const job = await newPracticeJob(companyA);
    assert.equal((await call(modB, path(job._id))).status, 404);
    assert.equal((await put(modB, job._id, FULL)).status, 404);
    const jobB = await newPracticeJob(companyB);
    assert.equal((await call(modB, `${path(jobB._id)}/copy`, "POST", { fromJobId: String(job._id) })).status, 404);
    const { user } = await newCandidate();
    assert.equal((await put(user, job._id, FULL)).status, 403);
  });

  it("bật bán thiếu giá / vòng → 400 (từng điều kiện); không khai báo lịch vẫn bật bán được", async () => {
    const job = await newPracticeJob(companyA, { practiceProgram: {} });
    const cases = [
      [{ ...FULL, price: 0 }, /giá trọn gói/],
      [{ ...FULL, rounds: [] }, /ít nhất 1 vòng/],
    ];
    for (const [body, re] of cases) {
      const res = await put(modA, job._id, body);
      assert.equal(res.status, 400);
      assert.match(res.body.error, re);
    }
    const noSchedule = await put(modA, job._id, { ...FULL, availableSlots: {}, recurringSchedule: [], blockedDates: [] });
    assert.equal(noSchedule.status, 200, JSON.stringify(noSchedule.body));
    assert.equal(noSchedule.body.program.enabled, true);
    // Tắt bán thì lưu nháp được dù thiếu.
    const draft = await put(modA, job._id, { enabled: false, rounds: [{ name: "HR" }] });
    assert.equal(draft.status, 200);
    assert.equal(draft.body.program.enabled, false);
  });

  it("job closed / hidden không bật bán được, vẫn tắt được (Q7, Q20); công ty suspended → 403", async () => {
    for (const status of ["closed", "hidden"]) {
      const job = await newPracticeJob(companyA, { status });
      const res = await put(modA, job._id, FULL);
      assert.equal(res.status, 400, status);
      assert.match(res.body.error, /đã đóng hoặc đang bị ẩn/);
      assert.equal((await put(modA, job._id, { ...FULL, enabled: false })).status, 200);
    }
    const suspended = await newCompany({ status: "suspended" });
    const modS = await newCompanyModerator(suspended);
    const jobS = await newPracticeJob(suspended);
    assert.equal((await put(modS, jobS._id, FULL)).status, 403);
  });

  it("dữ liệu sai → 400: quá 10 vòng, thời lượng ngoài 15–240, giá lẻ, giờ / ngày sai", async () => {
    const job = await newPracticeJob(companyA, { practiceProgram: {} });
    const bad = [
      { ...FULL, rounds: Array.from({ length: 11 }, (_, i) => ({ name: `V${i}` })) },
      { ...FULL, rounds: [{ name: "HR", durationMinutes: 10 }] },
      { ...FULL, rounds: [{ name: "HR", durationMinutes: 300 }] },
      { ...FULL, price: 1000.5 },
      { ...FULL, availableSlots: { "05/12/2026": ["7pm"] } },
      { ...FULL, availableSlots: { "31/02/2026": ["19:00"] } },
      { ...FULL, blockedDates: ["hôm nay"] },
      { ...FULL, recurringSchedule: [{ dayOfWeek: 7, slots: ["19:00"] }] },
    ];
    for (const body of bad) assert.equal((await put(modA, job._id, body)).status, 400, JSON.stringify(body).slice(0, 80));
  });

  it("rubric: chỉ rubric approved cùng công ty, cùng nhóm vị trí", async () => {
    const job = await newPracticeJob(companyA, { practiceProgram: {} });
    const mk = (over) => M.CompanyRubric.create({
      companyId: companyA._id, roleCategory: "backend", title: "Rubric", status: "approved",
      criteria: [{ name: "Phân tích", shrmKey: "problem_solving", weight: 100 }], ...over,
    });
    const ok = await mk({});
    const draft = await mk({ status: "draft" });
    const otherRole = await mk({ roleCategory: "frontend" });
    const otherCo = await mk({ companyId: companyB._id });
    const withRubric = (id) => ({ ...FULL, rounds: [{ name: "Kỹ thuật", rubricId: String(id) }] });
    assert.equal((await put(modA, job._id, withRubric(ok._id))).status, 200);
    for (const r of [draft, otherRole, otherCo]) assert.equal((await put(modA, job._id, withRubric(r._id))).status, 400);
  });

  it("chép quy trình từ job khác cùng công ty: luôn tắt bán, giữ vòng / giá / lịch", async () => {
    const source = await newPracticeJob(companyA);
    const target = await newPracticeJob(companyA, { practiceProgram: {} });
    const res = await call(modA, `${path(target._id)}/copy`, "POST", { fromJobId: String(source._id) });
    assert.equal(res.status, 200);
    assert.equal(res.body.program.enabled, false);
    assert.equal(res.body.program.price, 1_000_000);
    assert.equal(res.body.program.rounds.length, 3);
    assert.deepEqual(res.body.program.recurringSchedule, [{ dayOfWeek: 5, slots: ["19:00", "20:00"] }]);
    const empty = await newPracticeJob(companyA, { practiceProgram: {} });
    assert.equal((await call(modA, `${path(target._id)}/copy`, "POST", { fromJobId: String(empty._id) })).status, 400);
    assert.equal((await call(modA, `${path(target._id)}/copy`, "POST", { fromJobId: String(target._id) })).status, 400);
  });

  it("sửa quy trình không đổi gói đã bán (roundsSnapshot)", async () => {
    const job = await newPracticeJob(companyA);
    const { user, cv } = await newCandidate();
    const bought = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
    assert.equal(bought.status, 201);
    assert.equal((await put(modA, job._id, { ...FULL, rounds: [{ name: "Chỉ 1 vòng" }] })).status, 200);
    const practice = await M.CompanyPractice.findById(bought.body.practice.id).lean();
    assert.equal(practice.roundsSnapshot.length, 3);
    assert.equal(practice.totalAmount, 1_000_000);
  });
});
