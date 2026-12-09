import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildQuestionEditPatch,
  changeDraftStage,
  linesToList,
  stageLabel,
  toEditDraft,
} from "./questionStructure.js";

const seedQuestion = {
  text: "Closure trong JavaScript là gì?",
  competencyId: "",
  stage: "technical",
  questionType: "technical_concept",
  difficulty: "standard",
  skillKeys: ["js_core"],
  answerGuide: { keyPoints: ["Hàm nhớ biến bên ngoài", "Ví dụ debounce"], redFlags: ["Nhầm với callback"] },
  answerTimeSec: 150,
  scored: true,
  scoreWeight: 1,
  seedId: "FE-JS-02",
};

describe("buildQuestionEditPatch (IV-02)", () => {
  it("không đổi gì → body rỗng", () => {
    assert.deepEqual(buildQuestionEditPatch(seedQuestion, toEditDraft(seedQuestion)), {});
  });

  it("chỉ sửa chữ → chỉ gửi text, không đụng field cấu trúc", () => {
    const draft = { ...toEditDraft(seedQuestion), text: "  Closure là gì? Cho ví dụ.  " };
    assert.deepEqual(buildQuestionEditPatch(seedQuestion, draft), { text: "Closure là gì? Cho ví dụ." });
  });

  it("sửa độ khó, kỹ năng, một nửa gợi ý chấm, thời gian", () => {
    const draft = {
      ...toEditDraft(seedQuestion),
      difficulty: "advanced",
      skillKeys: ["js_core", "fe_react"],
      redFlags: "Nhầm với callback\n\nKhông có ví dụ\n",
      answerTimeSec: "200",
    };
    assert.deepEqual(buildQuestionEditPatch(seedQuestion, draft), {
      difficulty: "advanced",
      skillKeys: ["js_core", "fe_react"],
      answerGuide: { redFlags: ["Nhầm với callback", "Không có ví dụ"] },
      answerTimeSec: 200,
    });
  });

  it("câu kiểu cũ: gán phần mới gửi stage, loại câu", () => {
    const legacy = { text: "Câu cũ", competencyId: "communication" };
    const draft = changeDraftStage(toEditDraft(legacy), "closing");
    assert.deepEqual(buildQuestionEditPatch(legacy, draft), { stage: "closing", questionType: "closing" });
  });

  it("bỏ phần → stage null, xóa độ khó", () => {
    const draft = changeDraftStage(toEditDraft(seedQuestion), "");
    const patch = buildQuestionEditPatch(seedQuestion, draft);
    assert.equal(patch.stage, null);
    assert.equal(patch.difficulty, null);
  });
});

describe("changeDraftStage, nhãn", () => {
  it("đổi sang phần có một loại câu thì tự chọn loại đó; sang phần không có độ khó thì bỏ độ khó", () => {
    const d = changeDraftStage(toEditDraft(seedQuestion), "opening");
    assert.equal(d.questionType, "opening");
    assert.equal(d.difficulty, "");
    const b = changeDraftStage(toEditDraft(seedQuestion), "behavioral");
    assert.equal(b.questionType, "");
    assert.equal(b.difficulty, "standard");
  });

  it("linesToList bỏ dòng trống, stageLabel cho câu cũ", () => {
    assert.deepEqual(linesToList(" a \n\n b"), ["a", "b"]);
    assert.equal(stageLabel(null), "Kiểu cũ");
    assert.equal(stageLabel("technical"), "Kỹ thuật");
  });
});
