import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  durationMinutesOf,
  feedbackHrefOf,
  formatScore5,
  historyDateOf,
  historyScoreOf,
  historyStatusOf,
  scoreScopeNoteOf,
  scoreToneOf,
} from "./interviewHistory.js";

describe("interviewHistory (C-09)", () => {
  it("historyScoreOf đọc score5; buổi chưa chấm trả null, không trả 0", () => {
    assert.equal(historyScoreOf({}), null);
    assert.equal(historyScoreOf({ score5: null }), null);
    assert.equal(historyScoreOf({ score5: 0 }), 0);
    assert.equal(historyScoreOf({ score5: 3.3 }), 3.3);
    // Không đọc điểm 0–100 cũ.
    assert.equal(historyScoreOf({ feedback: { overallScore: 72 } }), null);
  });

  it("formatScore5 một chữ số thập phân, chưa chấm là –", () => {
    assert.equal(formatScore5(null), "–");
    assert.equal(formatScore5(4), "4.0");
    assert.equal(formatScore5(3.3), "3.3");
  });

  it("scoreToneOf theo ngưỡng 4 / 3 của trang kết quả, chưa chấm là neutral", () => {
    assert.equal(scoreToneOf(null), "neutral");
    assert.equal(scoreToneOf(4), "success");
    assert.equal(scoreToneOf(3.9), "info");
    assert.equal(scoreToneOf(3), "info");
    assert.equal(scoreToneOf(2.9), "warning");
  });

  it("scoreScopeNoteOf chỉ có khi gói free không xem hết câu", () => {
    assert.equal(scoreScopeNoteOf({ scoredQuestionCount: 3, lockedQuestionCount: 2 }), "Tính trên 3/5 câu");
    assert.equal(scoreScopeNoteOf({ scoredQuestionCount: 5, lockedQuestionCount: 0 }), "");
    assert.equal(scoreScopeNoteOf({}), "");
  });

  it("historyStatusOf: chỉ buổi completed mở được trang kết quả", () => {
    assert.deepEqual(historyStatusOf({ status: "completed", score5: 4.2 }), {
      label: "Đã chấm",
      tone: "success",
      canOpen: true,
    });
    assert.deepEqual(historyStatusOf({ status: "completed", score5: null }), { label: "Chờ chấm", tone: "info", canOpen: true });
    assert.equal(historyStatusOf({ status: "in_progress" }).canOpen, false);
    assert.equal(historyStatusOf({ status: "abandoned" }).canOpen, false);
  });

  it("historyStatusOf (IV-11): buổi chưa được chuyên gia chốt hiện nhãn chờ, vẫn mở được trang kết quả", () => {
    const pending = { label: "Chờ chuyên gia đánh giá", tone: "info", canOpen: true };
    assert.deepEqual(historyStatusOf({ status: "completed", evaluationStatus: "pending_review", score5: null }), pending);
    assert.deepEqual(historyStatusOf({ status: "completed", evaluationStatus: "awaiting_ai", score5: null }), pending);
    assert.equal(historyStatusOf({ status: "completed", evaluationStatus: "finalized", score5: 3.5 }).label, "Đã chấm");
  });

  it("feedbackHrefOf dẫn tới /interview/feedback?sessionId=…", () => {
    assert.equal(feedbackHrefOf({ _id: "abc123" }), "/interview/feedback?sessionId=abc123");
    assert.equal(feedbackHrefOf({}), "");
  });

  it("historyDateOf ưu tiên completedAt, định dạng vi-VN", () => {
    const s = { createdAt: "2026-12-01T03:00:00Z", completedAt: "2026-12-02T03:00:00Z" };
    assert.equal(historyDateOf(s), new Date(s.completedAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }));
    assert.equal(historyDateOf({}), "");
    assert.equal(historyDateOf({ createdAt: "không phải ngày" }), "");
  });

  it("durationMinutesOf làm tròn lên, 0 khi không có", () => {
    assert.equal(durationMinutesOf({}), 0);
    assert.equal(durationMinutesOf({ totalDurationSeconds: 30 }), 1);
    assert.equal(durationMinutesOf({ totalDurationSeconds: 61 }), 2);
  });
});
