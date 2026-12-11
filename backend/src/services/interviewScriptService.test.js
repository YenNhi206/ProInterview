/**
 * Unit IV-04: file kịch bản seed và luật cấu trúc kịch bản (`scriptStageErrors`).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadFresherScripts, validateFresherScripts } from "./interviewScriptService.js";
import { loadFresherSkillData } from "./interviewSkillCatalogService.js";
import { scriptStageErrors } from "../models/InterviewScript.js";

const scripts = loadFresherScripts();
const { roles } = loadFresherSkillData();
const stagesOf = () => structuredClone(scripts[0].stages);

describe("Kịch bản seed fresher (IV-04)", () => {
  it("3 vai trò, hợp lệ với roles.json", () => {
    assert.deepEqual(scripts.map((s) => s.roleCategory).sort(), ["backend", "frontend", "qa_tester"]);
    assert.deepEqual(validateFresherScripts(scripts, roles), []);
  });

  it("Free 5 câu chấm điểm, Pro 7 (không tính câu doanh nghiệp), 1 câu kết thúc không chấm", () => {
    for (const s of scripts) {
      const scored = s.stages.filter((x) => x.scored && x.stage !== "company");
      assert.equal(scored.reduce((n, x) => n + x.questionCount.free, 0), 5, s.roleCategory);
      assert.equal(scored.reduce((n, x) => n + x.questionCount.pro, 0), 7, s.roleCategory);
      const closing = s.stages.find((x) => x.stage === "closing");
      assert.equal(closing.scored, false);
      assert.equal(closing.questionCount.free, 1);
    }
  });

  it("luật độ khó Pro ở khoảng standard / advanced của phần hành vi là câu tình huống", () => {
    const beh = scripts[0].stages.find((x) => x.stage === "behavioral").difficultyRule;
    assert.equal(beh.standard.proExtra[0].questionType, "situational");
    assert.equal(beh.advanced.proExtra[0].difficulty, "advanced");
    assert.equal(beh.basic.proExtra[0].questionType, undefined);
  });

  it("vai trò không có hồ sơ kỹ năng hoặc trùng vai trò → lỗi", () => {
    const bad = [...structuredClone(scripts), { ...structuredClone(scripts[0]), seedId: "dup" }];
    bad.push({ ...structuredClone(scripts[0]), roleCategory: "marketing", seedId: "mk" });
    const errors = validateFresherScripts(bad, roles).join("\n");
    assert.match(errors, /trùng kịch bản cho frontend:fresher/);
    assert.match(errors, /mk: vai trò chưa có hồ sơ kỹ năng/);
  });
});

describe("scriptStageErrors (IV-04)", () => {
  it("bản seed không lỗi", () => {
    assert.deepEqual(scriptStageErrors(stagesOf()), []);
  });

  it("bắt trùng phần, thứ tự hở, Pro < Free, thiếu luật độ khó, luật ở phần không cần", () => {
    const dup = stagesOf();
    dup[1].stage = "opening";
    assert.match(scriptStageErrors(dup).join(" "), /một lần/);

    const gap = stagesOf();
    gap[5].order = 8;
    assert.match(scriptStageErrors(gap).join(" "), /liên tục/);

    const fewer = stagesOf();
    fewer[0].questionCount = { free: 2, pro: 1 };
    assert.match(scriptStageErrors(fewer).join(" "), /Pro không được ít hơn Free/);

    const noRule = stagesOf();
    noRule[3].difficultyRule = null;
    assert.match(scriptStageErrors(noRule).join(" "), /behavioral.*luật độ khó/);

    const extraRule = stagesOf();
    extraRule[0].difficultyRule = noRule[2].difficultyRule;
    assert.match(scriptStageErrors(extraRule).join(" "), /opening.*không dùng luật độ khó/);

    assert.deepEqual(scriptStageErrors([]), ["Kịch bản phải có ít nhất một phần."]);
  });
});
