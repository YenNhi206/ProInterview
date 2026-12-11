import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  loadFresherSkillData, toProfileDocs, toSkillDocs, validateFresherSkillData,
  MIN_TECHNICAL_SKILLS_PER_ROLE, MIN_COMPETENCIES_PER_ROLE,
} from "./interviewSkillCatalogService.js";
import { isValidCompetencyKey } from "./competencyFramework.js";

const clone = (x) => JSON.parse(JSON.stringify(x));
const data = loadFresherSkillData();

describe("interviewSkillCatalogService: dữ liệu fresher (IV-01)", () => {
  it("dữ liệu trong repo hợp lệ", () => {
    assert.deepEqual(validateFresherSkillData(data), []);
  });

  it("đủ 3 vai trò frontend, backend, qa_tester; mỗi vai trò ≥ 6 skill kỹ thuật và ≥ 3 năng lực LP-01", () => {
    const profiles = toProfileDocs(data.roles, data.competencyMap);
    assert.deepEqual(profiles.map((p) => p.roleCategory).sort(), ["backend", "frontend", "qa_tester"]);
    for (const p of profiles) {
      assert.ok(p.skills.length >= MIN_TECHNICAL_SKILLS_PER_ROLE, p.roleCategory);
      assert.ok(p.priorityCompetencies.length >= MIN_COMPETENCIES_PER_ROLE, p.roleCategory);
      for (const c of p.priorityCompetencies) assert.ok(isValidCompetencyKey(c), c);
    }
  });

  it("đổi key năng lực của kịch bản sang LP-01 theo quyết định IV-00", () => {
    const be = toProfileDocs(data.roles, data.competencyMap).find((p) => p.roleCategory === "backend");
    assert.deepEqual(be.priorityCompetencies, ["problem_solving", "results_orientation", "technical_learning"]);
  });

  it("bản ghi Skill gộp alias gợi ý và alias bổ sung, chữ thường, không trùng", () => {
    const fe = toSkillDocs(data.skills).find((s) => s.key === "fe_html_css");
    assert.ok(fe.aliases.includes("html5") && fe.aliases.includes("media query"));
    assert.equal(new Set(fe.aliases).size, fe.aliases.length);
    assert.ok(fe.aliases.every((a) => a === a.toLowerCase()));
  });

  it("báo lỗi khi tổng trọng số khác 1, thiếu skill, thiếu năng lực, năng lực ngoài LP-01, mốc lương không tăng", () => {
    const bad = clone(data);
    const fe = bad.roles.find((r) => r.roleCategory === "frontend");
    fe.skills = fe.skills.slice(0, 4);
    fe.priorityCompetencies = ["problem_solving", "khong_co_key"];
    fe.salaryBands.standardMax = fe.salaryBands.basicMax;
    bad.skills.push({ key: "Sai Key", name: "x", type: "technical", aliases: ["x"], roleCategories: ["frontend"] });
    const errors = validateFresherSkillData(bad).join("\n");
    assert.match(errors, /chỉ có 4 skill kỹ thuật/);
    assert.match(errors, /tổng trọng số/);
    assert.match(errors, /chỉ có 2 năng lực/);
    assert.match(errors, /"khong_co_key" không có trong LP-01/);
    assert.match(errors, /mốc lương phải tăng dần/);
    assert.match(errors, /"Sai Key" sai mẫu/);
  });

  it("báo lỗi khi skill của vai trò chưa khai báo hoặc không gắn vai trò đó", () => {
    const bad = clone(data);
    bad.roles.find((r) => r.roleCategory === "qa_tester").skills[0].skillKey = "khong_ton_tai";
    bad.skills.find((s) => s.key === "git").roleCategories = ["frontend"];
    const errors = validateFresherSkillData(bad).join("\n");
    assert.match(errors, /"khong_ton_tai" chưa khai báo/);
    assert.match(errors, /Vai trò "backend": skill "git" thiếu vai trò này/);
  });
});
