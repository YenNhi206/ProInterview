import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { userLockConsequences } from "./userLockSummary.js";

describe("userLockConsequences", () => {
  it("ứng viên còn buổi đã trả và gói Pro", () => {
    const lines = userLockConsequences(
      { role: "customer", plan: "starter_pro", planActive: true },
      { asStudent: { unusedPaidBookings: 2, heldPayments: 0, activeEnrollments: 1, activeLearningPaths: 1 } },
    );
    const text = lines.map((l) => l.text).join(" | ");
    assert.match(text, /2 buổi hẹn đã thanh toán/);
    assert.match(text, /1 khóa học/);
    assert.match(text, /Gói Pro/);
    assert.match(text, /1 lộ trình học/);
    assert.equal(lines.find((l) => /buổi hẹn/.test(l.text)).warn, true);
  });

  it("HR công ty: nêu tên công ty", () => {
    const lines = userLockConsequences({ role: "company_moderator", company: { name: "FPT Software" } }, null);
    assert.ok(lines.some((l) => l.warn && /FPT Software mất HR/.test(l.text)));
  });

  it("không có ràng buộc: chỉ dòng đăng xuất", () => {
    assert.equal(userLockConsequences({ role: "customer", planActive: false }, { asStudent: {} }).length, 1);
  });
});
