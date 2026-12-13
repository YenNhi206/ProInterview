import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildInterviewAgenda, toMinutes } from "./interviewAgenda.js";

describe("buildInterviewAgenda", () => {
  it("gom câu liên tiếp cùng phần, đếm câu chấm và thời lượng", () => {
    const agenda = buildInterviewAgenda([
      { question: "Giới thiệu", stage: "opening", answerTimeSec: 120 },
      { question: "CV 1", stage: "cv_experience", answerTimeSec: 150 },
      { question: "KT 1", stage: "technical", answerTimeSec: 90 },
      { question: "KT 2", stage: "technical", answerTimeSec: 90 },
      { question: "Hỏi lại HR", stage: "closing", scored: false, answerTimeSec: 60 },
    ]);
    assert.deepEqual(agenda.sections.map((s) => [s.stage, s.questions.length, s.minutes]), [
      ["opening", 1, 2],
      ["cv_experience", 1, 3],
      ["technical", 2, 3],
      ["closing", 1, 1],
    ]);
    assert.equal(agenda.totalQuestions, 5);
    assert.equal(agenda.scoredCount, 4);
    assert.equal(agenda.totalMinutes, 9);
    assert.equal(agenda.sections[2].questions[1].index, 3);
    assert.equal(agenda.sections[3].questions[0].scored, false);
    assert.equal(agenda.sections[1].label, "Kinh nghiệm trong CV");
  });

  it("câu dạng chuỗi (trial) → một phần, thời lượng mặc định", () => {
    const agenda = buildInterviewAgenda(["A", "B", "C"]);
    assert.equal(agenda.sections.length, 1);
    assert.equal(agenda.sections[0].label, "Câu hỏi phỏng vấn");
    assert.equal(agenda.scoredCount, 3);
    assert.equal(agenda.totalMinutes, 5); // 270 giây
  });

  it("không có câu → rỗng", () => {
    assert.deepEqual(buildInterviewAgenda(null).sections, []);
  });

  it("toMinutes làm tròn lên, tối thiểu 1", () => {
    assert.equal(toMinutes(0), 1);
    assert.equal(toMinutes(61), 2);
  });
});
