import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formAverage, initialReviewForm, reviewFormErrors, scoreScaleOf, toFinalizePayload } from "./sessionReview.js";

const detail = {
  session: { aiOverallComment: "AI nhận xét" },
  questions: [
    { questionIndex: 0, scored: true, stage: "opening", responseStatus: "answered", aiDraft: { overall5: 3.6, suggestion: "AI gợi ý" }, rubricCriteria: [] },
    { questionIndex: 1, scored: true, stage: "behavioral", responseStatus: "no_response", aiDraft: { overall5: 2 }, rubricCriteria: [] },
    {
      questionIndex: 2, scored: true, stage: "company", responseStatus: "answered",
      aiDraft: { overall5: 4, rubricScores: [{ criterionKey: "c1", score: 3.4 }] },
      rubricCriteria: [{ criterionKey: "c1", criterionName: "Hiệu năng" }, { criterionKey: "c2", criterionName: "Trình bày" }],
    },
    { questionIndex: 3, scored: false, stage: "closing" },
  ],
};

describe("sessionReview (IV-12)", () => {
  it("ai_assisted: điểm và nhận xét lấy từ bản nháp, làm tròn; câu không trả lời mặc định 0; câu không chấm bị bỏ", () => {
    const form = initialReviewForm(detail);
    assert.equal(form.generalComment, "AI nhận xét");
    assert.deepEqual(Object.keys(form.perQuestion), ["0", "1", "2"]);
    assert.equal(form.perQuestion[0].overall, 4);
    assert.equal(form.perQuestion[0].comment, "AI gợi ý");
    assert.equal(form.perQuestion[1].overall, 0);
    assert.deepEqual(form.perQuestion[2].rubricScores, { c1: 3, c2: null });
  });

  it("manual: để trống trừ câu không trả lời", () => {
    const form = initialReviewForm(detail, "manual");
    assert.equal(form.generalComment, "");
    assert.equal(form.perQuestion[0].overall, null);
    assert.equal(form.perQuestion[1].overall, 0);
    assert.deepEqual(form.perQuestion[2].rubricScores, { c1: null, c2: null });
  });

  it("reviewFormErrors báo thiếu nhận xét tổng, câu chưa chấm, tiêu chí rubric chưa chấm", () => {
    const form = initialReviewForm(detail, "manual");
    const errors = reviewFormErrors(form, detail);
    assert.ok(errors.includes("Chưa có nhận xét tổng."));
    assert.ok(errors.includes("Câu 1: chưa chấm điểm."));
    assert.ok(errors.some((e) => e.includes("Hiệu năng")));
    const ok = initialReviewForm(detail);
    ok.perQuestion[2].rubricScores.c2 = 2;
    assert.deepEqual(reviewFormErrors(ok, detail), []);
  });

  it("toFinalizePayload: mỗi dòng một ý, đủ tiêu chí rubric; formAverage", () => {
    const form = initialReviewForm(detail);
    form.perQuestion[2].rubricScores.c2 = 5;
    form.strengths = "Mạch lạc\n\n  Tự tin  ";
    const body = toFinalizePayload(form, detail);
    assert.equal(body.mode, "ai_assisted");
    assert.deepEqual(body.strengths, ["Mạch lạc", "Tự tin"]);
    assert.deepEqual(body.perQuestion.map((q) => q.questionIndex), [0, 1, 2]);
    assert.deepEqual(body.perQuestion[2].rubricScores, [{ criterionKey: "c1", score: 3 }, { criterionKey: "c2", score: 5 }]);
    assert.equal(formAverage(form), Math.round(((4 + 0 + 4) / 3) * 10) / 10);
    assert.equal(formAverage(initialReviewForm(detail, "manual")), null);
  });

  it("scoreScaleOf chọn thang theo loại câu rồi theo phần", () => {
    assert.match(scoreScaleOf({ questionType: "technical_concept" })[1], /khái niệm/);
    assert.match(scoreScaleOf({ questionType: "situational" })[1], /gây hại/);
    assert.match(scoreScaleOf({ stage: "cv_experience" })[3], /bài toán/);
    assert.equal(scoreScaleOf({}).length, 6);
  });
});
