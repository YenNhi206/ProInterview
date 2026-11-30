/**
 * Company Interview Practice (GĐ 7) — hàm thuần dùng chung cho trang ứng viên, công ty, admin.
 * Trạng thái khớp backend: gói `pending_payment | active | completed | cancelled`,
 * vòng `locked | open | scheduled | done | cancelled`, kết quả `passed | not_passed`.
 */

export const PRACTICE_STATUS = {
  pending_payment: "Chờ thanh toán",
  active: "Đang luyện",
  completed: "Đã hoàn thành",
  cancelled: "Đã huỷ",
};

export const ROUND_STATUS = {
  locked: "Chưa mở",
  open: "Đặt lịch được",
  scheduled: "Đã đặt lịch",
  done: "Đã có kết quả",
  cancelled: "Đã huỷ",
};

export const ROUND_OUTCOME = { passed: "Đạt", not_passed: "Chưa đạt" };

/** Bước tiếp theo của ứng viên với gói. */
export function candidateNextStep(practice) {
  if (!practice) return "";
  if (practice.status === "pending_payment") return "Chuyển khoản trọn gói để mở vòng 1.";
  if (practice.status === "cancelled") return practice.cancelReason ? `Gói đã huỷ: ${practice.cancelReason}` : "Gói đã huỷ.";
  if (practice.status === "completed") return "Bạn đã đi hết quy trình. Xem nhận xét từng vòng bên dưới.";
  const open = (practice.rounds ?? []).find((r) => r.status === "open");
  if (open) return `Đặt lịch vòng ${open.order}: ${open.name}.`;
  const scheduled = (practice.rounds ?? []).find((r) => r.status === "scheduled");
  if (scheduled) return `Vòng ${scheduled.order} lúc ${scheduled.timeSlot} ngày ${scheduled.date}. Vào phòng trước giờ bắt đầu 15 phút.`;
  return "Chờ doanh nghiệp ghi kết quả vòng vừa xong.";
}

/** Tiến độ: số vòng đã có kết quả / tổng số vòng chưa huỷ. */
export function practiceProgress(rounds = []) {
  const live = rounds.filter((r) => r.status !== "cancelled");
  return { done: live.filter((r) => r.status === "done").length, total: live.length };
}

/** "dd/mm/yyyy" + "HH:mm" → mốc ms theo giờ máy (cùng cách backend `parseBookingStartMs`). */
export function slotStartMs(date, timeSlot) {
  const [d, m, y] = String(date || "").split("/").map(Number);
  const [h, min] = String(timeSlot || "").split(":").map(Number);
  if (![d, m, y, h, min].every(Number.isFinite)) return NaN;
  return new Date(y, m - 1, d, h, min, 0).getTime();
}

/** Vào phòng được từ 15 phút trước giờ bắt đầu tới 60 phút sau giờ kết thúc (khớp backend). */
export function canJoinRound(round, now = Date.now()) {
  if (round?.status !== "scheduled") return false;
  const start = slotStartMs(round.date, round.timeSlot);
  if (!Number.isFinite(start)) return false;
  const end = start + (Number(round.durationMinutes) || 60) * 60_000;
  return now >= start - 15 * 60_000 && now <= end + 60 * 60_000;
}

/** Đã tới giờ bắt đầu (công ty ghi kết quả được). */
export function roundStarted(round, now = Date.now()) {
  const start = slotStartMs(round?.date, round?.timeSlot);
  return Number.isFinite(start) && now >= start;
}

const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** "05/12/2026" → "Thứ Bảy, 05/12". */
export function formatPracticeDay(date) {
  const ms = slotStartMs(date, "00:00");
  if (!Number.isFinite(ms)) return date || "";
  const d = new Date(ms);
  return `${WEEKDAY[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Lịch tuần của công ty dùng 0 = Thứ Hai … 6 = Chủ nhật (như Mentor). */
export const SCHEDULE_WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];

/** Kiểm form quy trình trước khi gửi (CP-04 kiểm lại ở backend). Trả thông báo lỗi hoặc "". */
export function programFormError({ enabled, price, rounds = [], recurringSchedule = [], availableSlots = {} }) {
  if (rounds.length > 10) return "Tối đa 10 vòng.";
  for (const [i, r] of rounds.entries()) {
    if (!String(r.name || "").trim()) return `Nhập tên vòng ${i + 1}.`;
    const dur = Number(r.durationMinutes);
    if (!Number.isInteger(dur) || dur < 15 || dur > 240) return `Thời lượng vòng ${i + 1} phải là số phút nguyên từ 15 đến 240.`;
  }
  if (!enabled) return "";
  if (!(Number(price) > 0) || !Number.isInteger(Number(price))) return "Nhập giá trọn gói (số nguyên lớn hơn 0).";
  if (!rounds.length) return "Thêm ít nhất 1 vòng trước khi mở bán.";
  const hasWeekly = recurringSchedule.some((r) => r.slots?.length);
  const hasDated = Object.values(availableSlots).some((s) => s?.length);
  if (!hasWeekly && !hasDated) return "Chọn ít nhất một khung giờ trước khi mở bán.";
  return "";
}
