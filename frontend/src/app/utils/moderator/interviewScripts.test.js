import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addStage,
  fitDifficultyRule,
  missingStages,
  moveStage,
  removeStage,
  scriptActions,
  scriptQuestionSummary,
  scriptStageErrors,
  toEditableStages,
  toStagesPayload,
  updateSlot,
  updateStage,
} from "./interviewScripts.js";

const technical = {
  stage: "technical",
  order: 1,
  questionCount: { free: 2, pro: 3 },
  scored: true,
  answerTimeSec: 150,
  transitionLineKey: "to_technical",
  difficultyRule: null,
};

describe("interviewScripts (IV-05)", () => {
  it("fitDifficultyRule tạo đủ ô cho cả 3 khoảng lương và co lại khi giảm số câu", () => {
    const fitted = fitDifficultyRule(technical);
    for (const band of ["basic", "standard", "advanced"]) {
      assert.equal(fitted.difficultyRule[band].free.length, 2);
      assert.equal(fitted.difficultyRule[band].proExtra.length, 1);
    }
    const withAdvanced = updateSlot([fitted], 0, "advanced", "free", 1, { difficulty: "advanced" });
    const shrunk = updateStage(withAdvanced, 0, { questionCount: { free: 1, pro: 1 } })[0];
    assert.equal(shrunk.difficultyRule.advanced.free.length, 1);
    assert.equal(shrunk.difficultyRule.advanced.proExtra.length, 0);
    const grown = updateStage(withAdvanced, 0, { questionCount: { free: 3 } })[0];
    // Câu thêm lấy độ khó của câu cuối.
    assert.equal(grown.difficultyRule.advanced.free[2].difficulty, "advanced");
    assert.equal(grown.difficultyRule.advanced.proExtra.length, 0);
  });

  it("phần không dùng luật độ khó → difficultyRule null", () => {
    assert.equal(fitDifficultyRule({ ...technical, stage: "opening", difficultyRule: {} }).difficultyRule, null);
  });

  it("thêm phần chèn trước phần kết thúc, xóa / đổi chỗ đánh số lại liên tục", () => {
    let stages = addStage([], "opening");
    stages = addStage(stages, "closing");
    stages = addStage(stages, "technical");
    assert.deepEqual(stages.map((s) => s.stage), ["opening", "technical", "closing"]);
    assert.deepEqual(stages.map((s) => s.order), [1, 2, 3]);
    assert.equal(stages[2].scored, false);
    assert.ok(stages[1].difficultyRule.basic);
    stages = moveStage(stages, 1, -1);
    assert.deepEqual(stages.map((s) => s.stage), ["technical", "opening", "closing"]);
    assert.equal(moveStage(stages, 0, -1), stages);
    stages = removeStage(stages, 1);
    assert.deepEqual(stages.map((s) => `${s.order}:${s.stage}`), ["1:technical", "2:closing"]);
    assert.deepEqual(missingStages(stages), ["opening", "cv_experience", "behavioral", "company"]);
  });

  it("kiểm lỗi như backend: thiếu phần kỹ thuật, Pro < Free, trùng phần, thời gian sai", () => {
    assert.deepEqual(scriptStageErrors([]), ["Kịch bản phải có ít nhất một phần."]);
    const opening = addStage([], "opening")[0];
    const errors = scriptStageErrors(
      [opening, { ...opening }, { ...technical, questionCount: { free: 2, pro: 1 }, answerTimeSec: 10 }],
      (s) => s.toUpperCase(),
    );
    assert.ok(errors.includes("Mỗi phần chỉ xuất hiện một lần trong kịch bản."));
    assert.ok(errors.includes('Phần "TECHNICAL": số câu Pro không được ít hơn Free.'));
    assert.ok(errors.includes('Phần "TECHNICAL": thời gian trả lời phải từ 30 đến 600 giây.'));
    assert.ok(scriptStageErrors([opening]).some((e) => e.includes('phần "technical"')));
    assert.deepEqual(scriptStageErrors([fitDifficultyRule(technical)]), []);
  });

  it("toEditableStages sắp theo order; toStagesPayload ép số và đủ ô luật độ khó", () => {
    const editable = toEditableStages([{ ...technical, order: 2 }, { stage: "opening", order: 1, questionCount: { free: 1, pro: 1 }, answerTimeSec: 120 }]);
    assert.deepEqual(editable.map((s) => s.stage), ["opening", "technical"]);
    const payload = toStagesPayload([{ ...editable[1], questionCount: { free: "1", pro: "2" }, answerTimeSec: "90" }]);
    assert.equal(payload[0].order, 1);
    assert.deepEqual(payload[0].questionCount, { free: 1, pro: 2 });
    assert.equal(payload[0].answerTimeSec, 90);
    assert.equal(payload[0].difficultyRule.standard.free.length, 1);
    assert.equal(payload[0].difficultyRule.standard.proExtra.length, 1);
  });

  it("tóm tắt số câu: phần không chấm và phần doanh nghiệp tách riêng", () => {
    const sum = scriptQuestionSummary([
      { stage: "opening", questionCount: { free: 1, pro: 1 } },
      { stage: "technical", questionCount: { free: 2, pro: 3 } },
      { stage: "company", questionCount: { free: 2, pro: 2 } },
      { stage: "closing", scored: false, questionCount: { free: 1, pro: 1 } },
    ]);
    assert.deepEqual(sum, { free: 3, pro: 4, companyMax: 2, unscored: 1 });
  });

  it("thao tác theo trạng thái", () => {
    assert.deepEqual(scriptActions("draft"), { edit: true, submit: true, approve: false, return: false, copy: false, archive: true });
    assert.equal(scriptActions("pending_review").approve, true);
    assert.equal(scriptActions("approved").copy, true);
    assert.equal(scriptActions("archived").archive, false);
  });
});
