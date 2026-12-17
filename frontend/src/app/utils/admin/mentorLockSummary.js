import { formatVnd } from "../shared/formatVnd.js";

function describeObligations(o = {}) {
  const parts = [];
  if (o.openBookings) parts.push(`${o.openBookings} buổi hẹn`);
  if (o.activePaths) parts.push(`${o.activePaths} lộ trình đang học`);
  if (o.payingPaths) parts.push(`${o.payingPaths} lộ trình đang chờ thanh toán`);
  return parts.join(", ");
}

/**
 * Câu tóm tắt sau khi admin khóa cố vấn (`PATCH /api/admin/mentors/:id/status`).
 * - Chờ khóa (`locked: false`): cố vấn còn phải dạy nốt những gì.
 * - Đã khóa: số buổi đã tự hủy, số khoản chờ hoàn, số buổi còn phải xử lý tay.
 */
export function lockSummary(res) {
  const released = Number(res?.releasedRequests) || 0;
  const releasedNote = released ? `, mở lại ${released} yêu cầu mentor cho ứng viên chọn cố vấn khác` : "";
  if (res?.locked === false) {
    const todo = describeObligations(res.obligations);
    return `Đã ngừng nhận học viên mới${releasedNote}. Hệ thống tự khóa sau khi cố vấn dạy nốt ${todo || "các việc còn lại"}.`;
  }
  const c = res?.cancelledBookings || {};
  const parts = ["Đã khóa cố vấn"];
  if (c.cancelled) parts.push(`hủy ${c.cancelled} lịch hẹn`);
  if (c.refundPending) parts.push(`${c.refundPending} khoản chờ hoàn (${formatVnd(c.refundTotalVnd)})`);
  if (released) parts.push(`mở lại ${released} yêu cầu mentor`);
  if (res?.upcomingBookings) parts.push(`còn ${res.upcomingBookings} lịch cần xử lý tay`);
  return parts.join(", ") + ".";
}
