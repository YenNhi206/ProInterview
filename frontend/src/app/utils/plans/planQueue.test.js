import { test } from "node:test";
import assert from "node:assert/strict";
import { planKeyFromCheckoutParam, queuedPlanLines, queuedPurchaseNotice } from "./planQueue.js";

const NOW = new Date("2026-12-09T10:00:00+07:00");
const LATER = "2027-06-09T10:00:00+07:00";

test("planKeyFromCheckoutParam nhận cả camelCase và snake_case", () => {
  assert.equal(planKeyFromCheckoutParam("elitePro"), "elite_pro");
  assert.equal(planKeyFromCheckoutParam("starter_pro"), "starter_pro");
  assert.equal(planKeyFromCheckoutParam(null), "starter_pro");
});

test("queuedPurchaseNotice: chỉ báo khi gói mới sẽ vào hàng chờ", () => {
  assert.equal(queuedPurchaseNotice({ plan: "free" }, "elite_pro", NOW), null);
  assert.equal(queuedPurchaseNotice({ plan: "starter_pro", planExpiresAt: "2026-01-01" }, "elite_pro", NOW), null, "gói cũ hết hạn");
  assert.equal(queuedPurchaseNotice({ plan: "starter_pro", planExpiresAt: LATER, planQueue: [] }, "starter_pro", NOW), null, "gia hạn cùng gói");
  assert.match(queuedPurchaseNotice({ plan: "starter_pro", planExpiresAt: LATER }, "elite_pro", NOW), /Elite Pro sẽ bắt đầu sau khi gói Pro hết hạn/);
  assert.match(
    queuedPurchaseNotice({ plan: "starter_pro", planExpiresAt: LATER, planQueue: [{ plan: "elite_pro" }] }, "starter_pro", NOW),
    /các gói đang chờ/,
  );
});

test("queuedPlanLines hiện khoảng thời gian của từng gói chờ", () => {
  const lines = queuedPlanLines([{ plan: "elite_pro", months: 1, startsAt: "2027-06-09T03:00:00Z", endsAt: "2027-07-09T03:00:00Z" }]);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Gói Elite Pro từ \d{2}\/\d{2}\/2027 đến \d{2}\/\d{2}\/2027$/);
  assert.deepEqual(queuedPlanLines(undefined), []);
});
