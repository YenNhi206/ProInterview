import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { lockSummary } from "./mentorLockSummary.js";

describe("lockSummary", () => {
  it("không có lịch nào: chỉ báo đã khóa", () => {
    assert.equal(lockSummary({ cancelledBookings: { cancelled: 0 }, upcomingBookings: 0 }), "Đã khóa cố vấn.");
  });

  it("có buổi hủy, khoản chờ hoàn và buổi cần xử lý tay", () => {
    const text = lockSummary({
      cancelledBookings: { cancelled: 3, refundPending: 1, refundTotalVnd: 500000 },
      upcomingBookings: 1,
    });
    assert.match(text, /^Đã khóa cố vấn, hủy 3 lịch hẹn, 1 khoản chờ hoàn \(500\.000/);
    assert.match(text, /còn 1 lịch cần xử lý tay\.$/);
  });
});
