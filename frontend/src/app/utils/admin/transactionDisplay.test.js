import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { periodFrom, txAmountView, txStatusView } from "./transactionDisplay.js";

const NOW = Date.parse("2026-12-18T00:00:00Z");

describe("txStatusView", () => {
  it("một nhãn duy nhất cho tiền vào", () => {
    assert.equal(txStatusView({ direction: "in", status: "success" }).label, "Đã nhận tiền");
    assert.equal(txStatusView({ direction: "in", status: "refund_pending" }).label, "Chờ hoàn tiền");
    assert.equal(txStatusView({ direction: "in", status: "cancelled" }).tone, "muted");
  });

  it("chờ chuyển khoản báo quá hạn", () => {
    const late = txStatusView({ direction: "in", status: "pending", expiresAt: "2026-12-01T00:00:00Z" }, NOW);
    assert.equal(late.label, "Chờ chuyển khoản");
    assert.equal(late.sub, "Đã quá hạn thanh toán");
    assert.match(txStatusView({ direction: "in", status: "pending", expiresAt: "2026-12-20T00:00:00Z" }, NOW).sub, /^Hạn /);
  });

  it("rút tiền: chờ duyệt, đã duyệt chờ chuyển, đã chi, từ chối kèm lý do", () => {
    assert.equal(txStatusView({ direction: "out", status: "pending" }).label, "Chờ duyệt");
    assert.equal(txStatusView({ direction: "out", status: "approved" }).label, "Đã duyệt · chờ chuyển");
    assert.equal(txStatusView({ direction: "out", status: "paid" }).tone, "ok");
    assert.equal(txStatusView({ direction: "out", status: "rejected", note: "Sai số tài khoản" }).sub, "Sai số tài khoản");
  });
});

describe("txAmountView", () => {
  it("tiền vào đã nhận có dấu +, tiền ra đã chi có dấu −, khoản đã hủy không dấu", () => {
    assert.equal(txAmountView({ direction: "in", stage: "done", amount: 1000 }).tone, "in");
    assert.match(txAmountView({ direction: "in", stage: "done", amount: 1000 }).text, /^\+/);
    assert.match(txAmountView({ direction: "out", stage: "done", amount: 1000 }).text, /^−/);
    assert.equal(txAmountView({ direction: "out", stage: "waiting", amount: 1000 }).tone, "plain");
    const closed = txAmountView({ direction: "in", stage: "closed", amount: 1000 });
    assert.equal(closed.tone, "muted");
    assert.doesNotMatch(closed.text, /^[+−]/);
  });
});

describe("periodFrom", () => {
  it("trả YYYY-MM-DD hoặc rỗng", () => {
    assert.equal(periodFrom("", new Date(NOW)), "");
    assert.equal(periodFrom("30", new Date(NOW)), "2026-11-18");
  });
});
