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

describe("lockSummary — chờ khóa", () => {
  it("nêu việc cố vấn phải dạy nốt và yêu cầu đã mở lại", () => {
    const text = lockSummary({
      locked: false,
      releasedRequests: 1,
      obligations: { openBookings: 2, activePaths: 1, payingPaths: 0, total: 3 },
    });
    assert.equal(
      text,
      "Đã ngừng nhận học viên mới, mở lại 1 yêu cầu mentor cho ứng viên chọn cố vấn khác. Hệ thống tự khóa sau khi cố vấn dạy nốt 2 buổi hẹn, 1 lộ trình đang học.",
    );
  });
});
