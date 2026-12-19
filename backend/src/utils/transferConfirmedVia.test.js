import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmedViaOf, paymentConfirmation } from "./transferConfirmedVia.js";

test("ghi chú webhook là SePay; ghi chú khác hoặc có người xác nhận là admin; không có gì là rỗng", () => {
  assert.equal(confirmedViaOf({ note: "SePay webhook #60025866 amount=10000", force: true }), "sepay");
  assert.equal(confirmedViaOf({ note: "SePay CK PI831293", force: true }), "admin");
  assert.equal(confirmedViaOf({ note: "", confirmedBy: "u1" }), "admin");
  assert.equal(confirmedViaOf({ note: "" }), "");
});

test("Payment: dữ liệu seed có ghi chú đối soát nhưng không có người xác nhận là admin; ghi chú webhook bị ẩn", () => {
  const seed = { status: "success", paidAt: new Date(), providerResponse: { confirmedByUserId: null, forceConfirm: true, forceNote: "Đối soát sao kê ngân hàng (demo)" } };
  assert.deepEqual(paymentConfirmation(seed), { confirmedVia: "admin", note: "Đối soát sao kê ngân hàng (demo)" });
  const hook = { status: "refund_pending", paidAt: new Date(), providerResponse: { forceConfirm: true, forceNote: "SePay webhook #1 amount=5" } };
  assert.deepEqual(paymentConfirmation(hook), { confirmedVia: "sepay", note: "" });
  assert.deepEqual(paymentConfirmation({ status: "pending", providerResponse: {} }), { confirmedVia: "", note: "" });
});
