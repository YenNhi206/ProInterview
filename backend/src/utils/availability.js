/**
 * Khung giờ mở theo lịch (CP-03): hàm thuần dùng chung cho lịch mentor (`Mentor`) và lịch gói luyện của
 * công ty (`JobPost.practiceProgram`). Hai lịch cùng dạng:
 *   - `availableSlots`: { "dd/mm/yyyy" | "yyyy-mm-dd" → ["HH:mm", ...] } (Map hoặc object);
 *   - `blockedDates`: ["dd/mm/yyyy", ...];
 *   - `recurringSchedule`: [{ dayOfWeek: 0 = Thứ Hai … 6 = Chủ nhật, slots: ["HH:mm"] }].
 * Ưu tiên: ngày nghỉ → lịch theo ngày → lịch theo tuần.
 *
 * Khác nhau: mentor chưa khai báo lịch thì mọi giờ mở; công ty chưa khai báo lịch thì không giờ nào mở
 * (`openWhenUndeclared: false`, CP-04).
 */

/** Chuẩn hóa chuỗi ngày từ Booking.jsx (vd. "Thứ 4, 01/03" hoặc "01/03/2026"). */
export function normalizeBookingDate(raw) {
  if (typeof raw !== "string") return "";
  const s = raw.trim();
  if (!s) return "";
  const tail = s.includes(",") ? s.split(",").pop().trim() : s;
  const parts = tail.split("/").map((p) => p.trim());
  if (parts.length === 3) return `${parts[0].padStart(2, "0")}/${parts[1].padStart(2, "0")}/${parts[2]}`;
  if (parts.length === 2) return `${parts[0].padStart(2, "0")}/${parts[1].padStart(2, "0")}`;
  return tail;
}

function parseDateParts(dateRaw) {
  const norm = normalizeBookingDate(dateRaw);
  const parts = norm.split("/").map((p) => Number(p));
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
  return {
    day: parts[0],
    month: parts[1],
    year: parts.length >= 3 && Number.isFinite(parts[2]) ? parts[2] : new Date().getFullYear(),
  };
}

/** "dd/mm/yyyy" → "yyyy-mm-dd"; sai → "". */
export function toIsoDate(dateRaw) {
  const p = parseDateParts(dateRaw);
  if (!p) return "";
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Khoá ngày trong lịch ("dd/mm[/yyyy]" hoặc "yyyy-mm-dd") → "yyyy-mm-dd". */
export function normalizeDateKey(raw, fallbackYear) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parts = s.split("/").map((p) => Number(p));
  if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    const year = parts.length >= 3 && Number.isFinite(parts[2]) ? parts[2] : fallbackYear;
    return `${String(year).padStart(4, "0")}-${String(parts[1]).padStart(2, "0")}-${String(parts[0]).padStart(2, "0")}`;
  }
  return "";
}

function slotEntries(availableSlots) {
  if (availableSlots instanceof Map) return [...availableSlots.entries()];
  return availableSlots && typeof availableSlots === "object" ? Object.entries(availableSlots) : [];
}

/** 0 = Thứ Hai … 6 = Chủ nhật (cùng quy ước `Mentor.recurringSchedule`). */
export function scheduleDayOfWeek(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

/**
 * Khung giờ mở trong ngày theo lịch.
 * @returns {string[] | null} mảng giờ (rỗng = ngày không mở); `null` = ngày sai hoặc lịch không nói gì về ngày này
 */
export function getScheduleSlotsForDate(schedule, dateRaw) {
  const iso = toIsoDate(dateRaw);
  if (!iso) return null;
  const year = Number(iso.slice(0, 4));

  const blocked = Array.isArray(schedule?.blockedDates) ? schedule.blockedDates : [];
  const blockedSet = new Set(blocked.map((d) => normalizeDateKey(d, year)).filter(Boolean));
  if (blockedSet.has(iso)) return [];

  const explicit = slotEntries(schedule?.availableSlots).find(([k]) => normalizeDateKey(k, year) === iso);
  if (explicit) {
    return Array.isArray(explicit[1]) ? explicit[1].map((x) => String(x).trim()).filter(Boolean) : [];
  }

  const recurring = Array.isArray(schedule?.recurringSchedule) ? schedule.recurringSchedule : [];
  if (recurring.length) {
    const dow = scheduleDayOfWeek(iso);
    const row = recurring.find((r) => Number(r?.dayOfWeek) === dow);
    return row && Array.isArray(row.slots) ? row.slots.map((x) => String(x).trim()).filter(Boolean) : [];
  }

  return null;
}

/** Lịch đã khai báo (có ngày cụ thể hoặc có lịch tuần). */
export function hasExplicitSchedule(schedule) {
  const recurring = Array.isArray(schedule?.recurringSchedule) ? schedule.recurringSchedule : [];
  return slotEntries(schedule?.availableSlots).length > 0 || recurring.length > 0;
}

/**
 * Lý do khung giờ không mở, hoặc "" nếu mở.
 * @param {object} schedule
 * @param {string} date
 * @param {string} timeSlot
 * @param {{ openWhenUndeclared?: boolean, owner?: string }} [opts]
 */
export function scheduleSlotClosedReason(schedule, date, timeSlot, { openWhenUndeclared = true, owner = "mentor" } = {}) {
  if (!hasExplicitSchedule(schedule)) return openWhenUndeclared ? "" : `${capitalize(owner)} chưa mở lịch.`;
  const allowedSlots = getScheduleSlotsForDate(schedule, date);
  if (!Array.isArray(allowedSlots)) return openWhenUndeclared ? "" : `${capitalize(owner)} không mở lịch cho ngày này.`;
  if (allowedSlots.length === 0) return `${capitalize(owner)} không mở lịch cho ngày này.`;
  if (!allowedSlots.includes(timeSlot)) return `Khung giờ này không nằm trong lịch ${owner} mở.`;
  return "";
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
