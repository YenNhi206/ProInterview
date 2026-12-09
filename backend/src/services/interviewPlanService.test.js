/**
 * Unit IV-07: plan builder (hàm thuần). Dữ liệu là 78 câu seed, 3 hồ sơ vai trò và 3 kịch bản fresher.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildInterviewPlan, salaryBandFor, GAP_REASONS, DIFFICULTY_ORDER } from "./interviewPlanService.js";
import { loadFresherQuestionData, toQuestionDocs } from "./interviewQuestionSeedService.js";
import { toProfileDocs } from "./interviewSkillCatalogService.js";
import { loadFresherScripts } from "./interviewScriptService.js";
import { createSeededRng } from "../utils/seededRng.js";

const data = loadFresherQuestionData();
const questions = toQuestionDocs(data.questions, data.competencyMap).map((q, i) => ({
  ...q,
  _id: `q${String(i).padStart(3, "0")}`,
}));
const profiles = toProfileDocs(data.roles, data.competencyMap);
const scripts = loadFresherScripts();
const profileOf = (role) => profiles.find((p) => p.roleCategory === role);
const scriptOf = (role) => scripts.find((s) => s.roleCategory === role);
const bySeedId = new Map(questions.map((q) => [q.seedId, q]));

function plan({ role = "frontend", tier = "free", salaryBand = "standard", seed = 42, ...rest } = {}) {
  return buildInterviewPlan({
    script: scriptOf(role),
    profile: profileOf(role),
    tier,
    salaryBand,
    questions,
    rng: createSeededRng(seed),
    ...rest,
  });
}
const ids = (p) => p.questions.map((q) => String(q.questionBankId));
const stageOf = (p, stage) => p.questions.filter((q) => q.stage === stage);

describe("salaryBandFor", () => {
  const bands = { basicMax: 11, standardMax: 14, advancedMax: 20 };
  it("chia mốc theo hồ sơ vai trò", () => {
    assert.deepEqual(salaryBandFor(bands, 8), { salaryBand: "basic", outOfRange: false });
    assert.deepEqual(salaryBandFor(bands, 11), { salaryBand: "standard", outOfRange: false });
    assert.deepEqual(salaryBandFor(bands, 14), { salaryBand: "standard", outOfRange: false });
    assert.deepEqual(salaryBandFor(bands, 18), { salaryBand: "advanced", outOfRange: false });
    assert.deepEqual(salaryBandFor(bands, 30), { salaryBand: "advanced", outOfRange: true });
  });
  it("lương không hợp lệ → null", () => {
    assert.equal(salaryBandFor(bands, "abc"), null);
    assert.equal(salaryBandFor(bands, -1), null);
  });
});

describe("buildInterviewPlan (IV-07)", () => {
  it("cùng đầu vào + cùng seed → cùng kế hoạch; seed khác có thể khác", () => {
    assert.deepEqual(plan({ seed: 7 }), plan({ seed: 7 }));
    const variants = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => ids(plan({ seed, tier: "pro" })).join(",")));
    assert.ok(variants.size > 1, "seed khác nhau phải cho ra ít nhất 2 kế hoạch khác nhau");
  });

  for (const role of ["frontend", "backend", "qa_tester"]) {
    for (const band of ["basic", "standard", "advanced"]) {
      it(`${role}/${band}: Free 5 câu chấm + 1 kết thúc, Pro 7 + 1; không thiếu câu`, () => {
        const free = plan({ role, salaryBand: band });
        const pro = plan({ role, salaryBand: band, tier: "pro" });
        assert.equal(free.questions.filter((q) => q.scored).length, 5);
        assert.equal(pro.questions.filter((q) => q.scored).length, 7);
        for (const p of [free, pro]) {
          assert.equal(p.questions.filter((q) => !q.scored).length, 1);
          assert.equal(p.questions.at(-1).stage, "closing");
          assert.equal(new Set(ids(p)).size, p.questions.length, "không lặp câu");
          assert.deepEqual(
            p.questionGaps.filter((g) => g.reason === GAP_REASONS.stageShort),
            [],
          );
        }
      });

      it(`${role}/${band}: câu kỹ thuật tăng dần độ khó, mỗi câu một kỹ năng khác nhau`, () => {
        for (const seed of [1, 2, 3]) {
          const tech = stageOf(plan({ role, salaryBand: band, tier: "pro", seed }), "technical");
          assert.equal(tech.length, 3);
          const ranks = tech.map((q) => DIFFICULTY_ORDER.indexOf(q.difficulty));
          assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
          assert.equal(new Set(tech.map((q) => q.skillKey)).size, tech.length);
          for (const q of tech) assert.ok(q.skillKeys.includes(q.skillKey));
        }
      });
    }
  }

  it("chỉ dùng câu đã duyệt", () => {
    const opening = bySeedId.get("OP-01");
    const pool = questions.map((q) => (q.stage === "technical" || q === opening ? { ...q, status: "draft" } : q));
    const p = plan({ questions: pool });
    assert.equal(stageOf(p, "technical").length, 0);
    assert.ok(!ids(p).includes(opening._id));
    assert.equal(stageOf(p, "opening")[0].seedId, "OP-02");
    assert.ok(p.questionGaps.some((g) => g.stage === "technical" && g.reason === GAP_REASONS.stageShort));
  });

  it("khoảng lương khác → bộ câu kỹ thuật khác (độ khó theo kịch bản)", () => {
    const diffs = (band) => stageOf(plan({ salaryBand: band }), "technical").map((q) => q.difficulty);
    assert.deepEqual(diffs("basic"), ["basic", "standard"]);
    assert.deepEqual(diffs("standard"), ["standard", "standard"]);
    assert.deepEqual(diffs("advanced"), ["standard", "advanced"]);
    assert.notDeepEqual(ids(plan({ salaryBand: "basic" })), ids(plan({ salaryBand: "advanced" })));
  });

  it("ưu tiên kỹ năng A → B → C từ IV-06, kèm lý do", () => {
    const matchedSkills = [
      { skillKey: "fe_performance", priority: "C", reason: "Có trong CV" },
      { skillKey: "web_http_api", priority: "A", reason: "Có trong CV và JD" },
      { skillKey: "git", priority: "B", reason: "JD yêu cầu" },
    ];
    const p = plan({ tier: "pro", matchedSkills });
    const tech = stageOf(p, "technical");
    assert.deepEqual(new Set(tech.map((q) => q.skillKey)), new Set(["web_http_api", "git", "fe_performance"]));
    assert.equal(tech.find((q) => q.skillKey === "web_http_api").reason, "Có trong CV và JD");
    assert.deepEqual(
      p.skillsToAsk.map((s) => s.skillKey),
      ["web_http_api", "git", "fe_performance"],
    );
    // Câu CV hỏi kỹ năng có trong CV (A trước C).
    assert.deepEqual(stageOf(p, "cv_experience")[0].skillKeys, ["web_http_api"]);
  });

  it("không có kỹ năng khớp → câu CV chung và kỹ năng lõi của vai trò", () => {
    const p = plan();
    assert.match(stageOf(p, "cv_experience")[0].seedId, /^CV-GEN-/);
    const core = new Set(profileOf("frontend").skills.filter((s) => s.isCore).map((s) => s.skillKey));
    for (const q of stageOf(p, "technical")) assert.ok(core.has(q.skillKey), q.skillKey);
  });

  it("kỹ năng khớp nhưng chưa có câu → ghi questionGaps", () => {
    const pool = questions.filter((q) => !(q.stage === "technical" && q.skillKeys.includes("fe_performance")));
    const p = plan({ questions: pool, matchedSkills: [{ skillKey: "fe_performance", priority: "A", reason: "x" }] });
    assert.ok(p.questionGaps.some((g) => g.skillKey === "fe_performance" && g.reason === GAP_REASONS.noQuestionForSkill));
    assert.equal(stageOf(p, "technical").length, 2);
  });

  it("thiếu câu đúng độ khó → lấy mức kề bên và ghi questionGaps", () => {
    const pool = questions.filter((q) => !(q.stage === "technical" && q.difficulty === "advanced"));
    const p = plan({ questions: pool, salaryBand: "advanced" });
    assert.equal(stageOf(p, "technical").length, 2);
    assert.ok(p.questionGaps.some((g) => g.difficulty === "advanced" && g.reason === GAP_REASONS.difficultyFallback));
  });

  it("Tester không nhận câu Git dùng chung (kỹ năng ngoài hồ sơ vai trò)", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const p = plan({ role: "qa_tester", tier: "pro", seed, matchedSkills: [{ skillKey: "git", priority: "A" }] });
      for (const q of p.questions) assert.ok(!q.skillKeys.includes("git"));
    }
  });

  it("OP-01 đã gặp gần đây → dùng OP-02; câu đã gặp được tránh khi còn câu khác", () => {
    const first = plan({ tier: "pro" });
    assert.equal(stageOf(first, "opening")[0].seedId, "OP-01");
    const second = plan({ tier: "pro", recentQuestionIds: ids(first) });
    assert.equal(stageOf(second, "opening")[0].seedId, "OP-02");
    const overlap = ids(second).filter((id) => ids(first).includes(id));
    assert.deepEqual(overlap.map((id) => questions.find((q) => q._id === id).stage), ["closing"]);
  });

  it("Pro khoảng standard: câu hành vi thứ hai là câu tình huống; năng lực vừa gặp bị lùi lại", () => {
    const p = plan({ tier: "pro" });
    const beh = stageOf(p, "behavioral");
    assert.equal(beh.length, 2);
    assert.equal(beh[1].questionType, "situational");
    assert.notEqual(beh[0].competencyId, beh[1].competencyId);
    // Năng lực ưu tiên đầu của Frontend là problem_solving (BH-05); đã gặp gần đây thì chọn năng lực khác.
    assert.equal(beh[0].seedId, "BH-05");
    const again = plan({ tier: "pro", recentCompetencyIds: ["problem_solving"] });
    assert.notEqual(stageOf(again, "behavioral")[0].competencyId, "problem_solving");
  });

  it("phần doanh nghiệp lấy tối đa questionCount câu từ JB-06, giữ companyId/jobPostId/rubricId", () => {
    const companyItems = [1, 2, 3].map((n) => ({
      question: { _id: `cq${n}`, text: `Câu doanh nghiệp ${n}`, competencyId: "teamwork" },
      companyId: "c1",
      jobPostId: "j1",
      rubricId: "r1",
    }));
    const p = plan({ companyItems });
    const company = stageOf(p, "company");
    assert.equal(company.length, 2);
    assert.deepEqual(company.map((q) => q.source), ["company", "company"]);
    assert.equal(company[0].rubricId, "r1");
    assert.equal(company[0].transitionLineKey, "to_company");
    const order = p.questions.map((q) => q.stage);
    assert.ok(order.indexOf("company") > order.indexOf("behavioral") && order.indexOf("company") < order.indexOf("closing"));
  });

  it("lời dẫn chuyển phần chỉ gắn ở câu đầu mỗi phần", () => {
    const p = plan({ tier: "pro" });
    const tech = stageOf(p, "technical");
    assert.equal(tech[0].transitionLineKey, "to_technical");
    assert.equal(tech[1].transitionLineKey, undefined);
  });
});
