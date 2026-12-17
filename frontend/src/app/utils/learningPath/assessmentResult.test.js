import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assessmentErrors, assessmentPayload, initialAssessmentRows, scoreLabel } from "./assessmentResult.js";

describe("đánh giá đầu vào buổi 0đ (M-02, LP-21)", () => {
  it("dòng ban đầu lấy từ bản đã lưu, null thành 'null'", () => {
    const rows = initialAssessmentRows({ scores: [{ shrmKey: "communication", score: 2, note: "x" }, { shrmKey: "teamwork", score: null }] }, null);
    assert.deepEqual(rows, [{ shrmKey: "communication", score: "2", note: "x" }, { shrmKey: "teamwork", score: "null", note: "" }]);
  });

  it("chưa lưu thì điền gợi ý chưa đạt, bỏ trùng và bỏ năng lực đã đạt", () => {
    const hints = { items: [{ shrmKey: "communication", status: "gap" }, { shrmKey: "teamwork", status: "met" }, { shrmKey: "communication", status: "unknown" }, { shrmKey: "leadership", status: "unknown" }] };
    assert.deepEqual(initialAssessmentRows(null, hints).map((r) => r.shrmKey), ["communication", "leadership"]);
    assert.deepEqual(initialAssessmentRows(null, null), []);
  });

  it("chặn lưu khi không có dòng hoặc còn dòng chưa chọn mức", () => {
    assert.equal(assessmentErrors([]).length, 1);
    assert.match(assessmentErrors([{ shrmKey: "a", score: "" }, { shrmKey: "b", score: "3" }])[0], /Còn 1 năng lực/);
    assert.deepEqual(assessmentErrors([{ shrmKey: "a", score: "null" }, { shrmKey: "b", score: "0" }]), []);
  });

  it("payload đổi mức sang số, 'null' sang null, cắt khoảng trắng", () => {
    assert.deepEqual(
      assessmentPayload([{ shrmKey: "a", score: "0", note: " ok " }, { shrmKey: "b", score: "null", note: "" }], "  tốt "),
      { scores: [{ shrmKey: "a", score: 0, note: "ok" }, { shrmKey: "b", score: null, note: "" }], summary: "tốt" },
    );
  });

  it("nhãn mức theo bộ tiêu chí", () => {
    const fw = { nullLabel: "Chưa đủ dữ liệu", levels: [{ score: 3, label: "Đạt" }] };
    assert.equal(scoreLabel(3, fw), "3 · Đạt");
    assert.equal(scoreLabel(4, fw), "4");
    assert.equal(scoreLabel(null, fw), "Chưa đủ dữ liệu");
  });
});
