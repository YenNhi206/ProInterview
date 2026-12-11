/**
 * Unit IV-02: file câu seed fresher (`data/interview/fresher/questions.json`) và luật câu có cấu trúc.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  loadFresherQuestionData,
  toQuestionDocs,
  validateFresherQuestions,
} from "./interviewQuestionSeedService.js";
import { structuredQuestionErrors } from "../utils/structuredQuestion.js";

const data = loadFresherQuestionData();
const clone = () => structuredClone(data);

describe("File câu seed fresher (IV-02)", () => {
  it("hợp lệ với dữ liệu kỹ năng IV-01", () => {
    assert.deepEqual(validateFresherQuestions(data), []);
  });

  it("đủ 78 câu, đúng số lượng từng nhóm (INTERVIEW_SCRIPTS_FRESHER.md mục 10.5)", () => {
    const qs = data.questions;
    assert.equal(qs.length, 78);
    const count = (fn) => qs.filter(fn).length;
    const shared = (q) => q.roleCategory === "";
    assert.equal(count((q) => shared(q) && ["opening", "cv_experience", "closing"].includes(q.stage)), 5);
    assert.equal(count((q) => q.stage === "behavioral"), 12);
    assert.equal(count((q) => shared(q) && q.stage === "technical"), 2);
    for (const [role, cv, tech] of [["frontend", 3, 16], ["backend", 3, 17], ["qa_tester", 3, 17]]) {
      assert.equal(count((q) => q.roleCategory === role && q.stage === "cv_experience"), cv, `${role} cv`);
      assert.equal(count((q) => q.roleCategory === role && q.stage === "technical"), tech, `${role} technical`);
    }
  });

  it("mỗi vai trò có ≥ 3 câu kỹ thuật advanced ở các kỹ năng khác nhau", () => {
    for (const role of ["frontend", "backend", "qa_tester"]) {
      const skills = new Set(
        data.questions
          .filter((q) => q.roleCategory === role && q.stage === "technical" && q.difficulty === "advanced")
          .flatMap((q) => q.skillKeys),
      );
      assert.ok(skills.size >= 3, `${role}: ${[...skills]}`);
    }
  });

  it("chuyển sang document: năng lực theo LP-01, mặc định theo phần", () => {
    const docs = toQuestionDocs(data.questions, data.competencyMap);
    const by = (id) => docs.find((d) => d.seedId === id);
    assert.equal(by("BH-06").competencyId, "accountability");
    assert.equal(by("SI-01").competencyId, "results_orientation");
    assert.equal(by("OP-01").competencyId, "communication");
    assert.equal(by("FE-JS-01").competencyId, "");
    assert.equal(by("CL-01").scored, false);
    assert.equal(by("CV-BE-01").answerTimeSec, 180);
    assert.ok(docs.every((d) => d.status === "approved" && d.source === "platform_seed" && d.orgId === null));
  });

  it("bắt lỗi kỹ năng lạ, kỹ năng của vai trò khác, thiếu độ khó, trùng seedId", () => {
    const d = clone();
    const fe = d.questions.find((q) => q.seedId === "FE-JS-01");
    fe.skillKeys = ["be_database"];
    d.questions.find((q) => q.seedId === "BE-OO-01").skillKeys = ["khong_co"];
    d.questions.find((q) => q.seedId === "QA-FU-01").difficulty = null;
    d.questions.find((q) => q.seedId === "OP-02").seedId = "OP-01";
    const errors = validateFresherQuestions(d).join("\n");
    assert.match(errors, /FE-JS-01: kỹ năng "be_database" không thuộc hồ sơ vai trò frontend/);
    assert.match(errors, /BE-OO-01: kỹ năng "khong_co" không có trong skills.json/);
    assert.match(errors, /QA-FU-01: .*độ khó/);
    assert.match(errors, /OP-01: seedId bị trùng/);
  });
});

describe("structuredQuestionErrors (IV-02)", () => {
  it("câu kiểu cũ không bị kiểm", () => {
    assert.deepEqual(structuredQuestionErrors({ stage: null, questionType: "lung tung" }), []);
  });

  it("loại câu phải thuộc phần, phần có độ khó phải có độ khó, câu kỹ thuật cần kỹ năng", () => {
    assert.equal(structuredQuestionErrors({ stage: "technical", questionType: "technical_concept", difficulty: "basic", skillKeys: ["git"] }).length, 0);
    assert.equal(structuredQuestionErrors({ stage: "technical", questionType: "behavioral", difficulty: "basic", skillKeys: ["git"] }).length, 1);
    assert.equal(structuredQuestionErrors({ stage: "behavioral", questionType: "situational" }).length, 1);
    assert.equal(structuredQuestionErrors({ stage: "opening", questionType: "opening", difficulty: "basic" }).length, 1);
    assert.equal(structuredQuestionErrors({ stage: "technical", questionType: "technical_concept", difficulty: "basic", skillKeys: [] }).length, 1);
  });
});
