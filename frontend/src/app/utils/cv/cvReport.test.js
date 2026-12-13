import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CV_REPORT_REASONS, canReportCvAnalysis, cvReportError } from "./cvReport.js";

describe("báo sai phân tích CV", () => {
  it("mã lý do khớp backend", () => {
    assert.deepEqual(
      CV_REPORT_REASONS.map((r) => r.id).sort(),
      ["bad_suggestion", "misread_cv", "missed_skills", "other", "wrong_score"],
    );
  });
  it("chỉ báo được lượt có id hợp lệ và chưa báo", () => {
    assert.equal(canReportCvAnalysis("a".repeat(24), false), true);
    assert.equal(canReportCvAnalysis("a".repeat(24), true), false);
    assert.equal(canReportCvAnalysis(null, false), false);
    assert.equal(canReportCvAnalysis("local-123", false), false);
  });
  it("kiểm lý do và độ dài ghi chú", () => {
    assert.equal(cvReportError({ reasonCode: "" }), "Chọn lý do.");
    assert.equal(cvReportError({ reasonCode: "wrong_score", note: "x" }), null);
    assert.ok(cvReportError({ reasonCode: "other", note: "x".repeat(501) }));
  });
});
