/**
 * IV-08: buổi phỏng vấn theo kịch bản (câu do server chọn từ ngân hàng đã duyệt).
 * Video avatar chỉ chứa chữ câu hỏi (cache dùng chung giữa các buổi); lời dẫn chuyển phần phát riêng trước câu.
 */

/** Lời dẫn đọc trước câu (câu đầu buổi, câu đầu mỗi phần); không có → "". */
export function transitionLineOf(question) {
  return typeof question === "object" && question ? String(question.transitionLine ?? "").trim() : "";
}

/** Mốc thời gian trả lời (giây) của câu: theo kịch bản nếu có, không thì mốc cũ. */
export function answerTimeLimitOf(question, fallback) {
  const sec = Number(question?.answerTimeSec);
  return Number.isFinite(sec) && sec > 0 ? sec : fallback;
}

/** Mức lương ứng viên nhập (triệu đồng/tháng): số dương, nhận cả "12,5". Sai → null. */
export function parseSalaryInput(value) {
  const text = String(value ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return n > 0 && n <= 1000 ? n : null;
}

/**
 * Khoảng lương theo mốc của vai trò (cùng luật `salaryBandFor` ở backend).
 * @returns {{ salaryBand: "basic"|"standard"|"advanced", outOfRange: boolean } | null}
 */
export function salaryBandOf(salaryBands, salary) {
  if (!salaryBands || salary == null) return null;
  if (salary < salaryBands.basicMax) return { salaryBand: "basic", outOfRange: false };
  if (salary <= salaryBands.standardMax) return { salaryBand: "standard", outOfRange: false };
  return { salaryBand: "advanced", outOfRange: salary > salaryBands.advancedMax };
}

export const SALARY_BAND_LABELS = {
  basic: "Cơ bản",
  standard: "Tiêu chuẩn",
  advanced: "Nâng cao",
};

/** Lý do hiển thị cho kỹ năng sẽ được hỏi; kỹ năng không khớp CV/JD là kỹ năng chính của vị trí. */
export function skillReasonLabel(skill) {
  return skill?.reason || "Kỹ năng chính của vị trí";
}

/** Số câu đầu buổi được tạo video avatar khi chạy dev, nếu không đặt `VITE_INTERVIEW_PREGEN_LIMIT`. */
export const DEV_PREGEN_LIMIT = 3;

/**
 * Chỉ số câu cần tạo video trước khi vào phòng. Video được tạo cho mọi câu ngay lúc vào phòng (trừ credit D-ID /
 * ElevenLabs), nên khi test ở dev chỉ tạo N câu đầu; câu sau đọc bằng giọng trình duyệt.
 * Chỉ áp dụng ở dev: bản build production luôn tạo đủ câu, bỏ qua `VITE_INTERVIEW_PREGEN_LIMIT` dù có đặt.
 * - `limitRaw` (giá trị `VITE_INTERVIEW_PREGEN_LIMIT`): số nguyên > 0 → N câu đầu; `0` hoặc `all` → đủ câu;
 *   trống / sai → `DEV_PREGEN_LIMIT`.
 * @returns {number[] | null} null = mọi câu của buổi
 */
export function pregenQuestionIndexes(total, limitRaw, isDev) {
  if (!isDev) return null;
  const raw = String(limitRaw ?? "").trim().toLowerCase();
  if (raw === "0" || raw === "all") return null;
  const limit = /^\d+$/.test(raw) ? Number(raw) : DEV_PREGEN_LIMIT;
  const count = Math.max(0, Number(total) || 0);
  if (limit >= count) return null;
  return Array.from({ length: limit }, (_, i) => i);
}
