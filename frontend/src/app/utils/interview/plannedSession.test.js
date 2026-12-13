import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  transitionLineOf,
  answerTimeLimitOf,
  parseSalaryInput,
  salaryBandOf,
  skillReasonLabel,
  pregenQuestionIndexes,
} from "./plannedSession.js";

describe("plannedSession (IV-08)", () => {
  it("transitionLineOf", () => {
    assert.equal(transitionLineOf({ transitionLine: " Phần kỹ thuật. ", question: "PUT khác PATCH?" }), "Phần kỹ thuật.");
    assert.equal(transitionLineOf({ question: "Câu 2?" }), "");
    assert.equal(transitionLineOf("Câu chuỗi?"), "");
  });

  it("answerTimeLimitOf", () => {
    assert.equal(answerTimeLimitOf({ answerTimeSec: 180 }, 90), 180);
    assert.equal(answerTimeLimitOf({}, 90), 90);
  });

  it("parseSalaryInput", () => {
    assert.equal(parseSalaryInput("12"), 12);
    assert.equal(parseSalaryInput(" 12,5 "), 12.5);
    assert.equal(parseSalaryInput("abc"), null);
    assert.equal(parseSalaryInput("0"), null);
    assert.equal(parseSalaryInput(""), null);
  });

  it("salaryBandOf: cùng mốc với backend", () => {
    const bands = { basicMax: 11, standardMax: 14, advancedMax: 20 };
    assert.deepEqual(salaryBandOf(bands, 10), { salaryBand: "basic", outOfRange: false });
    assert.deepEqual(salaryBandOf(bands, 11), { salaryBand: "standard", outOfRange: false });
    assert.deepEqual(salaryBandOf(bands, 20), { salaryBand: "advanced", outOfRange: false });
    assert.deepEqual(salaryBandOf(bands, 25), { salaryBand: "advanced", outOfRange: true });
    assert.equal(salaryBandOf(bands, null), null);
  });

  it("skillReasonLabel", () => {
    assert.equal(skillReasonLabel({ reason: "JD yêu cầu" }), "JD yêu cầu");
    assert.equal(skillReasonLabel({}), "Kỹ năng chính của vị trí");
  });

  it("pregenQuestionIndexes: dev mặc định 3 câu đầu, biến môi trường ghi đè; production luôn đủ câu", () => {
    assert.deepEqual(pregenQuestionIndexes(8, undefined, true), [0, 1, 2]);
    assert.deepEqual(pregenQuestionIndexes(8, "2", true), [0, 1]);
    assert.equal(pregenQuestionIndexes(8, undefined, false), null);
    assert.equal(pregenQuestionIndexes(8, "2", false), null); // production bỏ qua biến dù có đặt
    assert.equal(pregenQuestionIndexes(8, "0", true), null);
    assert.equal(pregenQuestionIndexes(8, "all", true), null);
    assert.equal(pregenQuestionIndexes(3, undefined, true), null); // buổi ít câu hơn giới hạn → tạo đủ
    assert.deepEqual(pregenQuestionIndexes(6, "abc", true), [0, 1, 2]); // giá trị sai → mặc định
  });
});
