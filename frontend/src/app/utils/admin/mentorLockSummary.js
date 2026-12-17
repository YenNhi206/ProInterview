import { formatVnd } from "../shared/formatVnd.js";

/**
 * Câu tóm tắt sau khi admin khóa cố vấn (`PATCH /api/admin/mentors/:id/status`):
 * số buổi đã tự hủy, số khoản chờ hoàn, số buổi còn phải xử lý tay.
 */
export function lockSummary(res) {
  const c = res?.cancelledBookings || {};
  const parts = ["Đã khóa cố vấn"];
  if (c.cancelled) parts.push(`hủy ${c.cancelled} lịch hẹn`);
  if (c.refundPending) parts.push(`${c.refundPending} khoản chờ hoàn (${formatVnd(c.refundTotalVnd)})`);
  if (res?.upcomingBookings) parts.push(`còn ${res.upcomingBookings} lịch cần xử lý tay`);
  return parts.join(", ") + ".";
}
