/**
 * Ứng viên báo sai kết quả phân tích CV (đề xuất bd). Mã lý do khớp `CV_ANALYSIS_REPORT_REASON_CODES`
 * ở `backend/src/models/Report.js`.
 */
export const CV_REPORT_NOTE_MAX = 500;

export const CV_REPORT_REASONS = [
  { id: "wrong_score", label: "Điểm không đúng với CV" },
  { id: "missed_skills", label: "Bỏ sót kỹ năng có trong CV" },
  { id: "misread_cv", label: "Đọc sai nội dung CV" },
  { id: "bad_suggestion", label: "Gợi ý sửa không phù hợp" },
  { id: "other", label: "Lý do khác" },
];

/** Báo được khi có id lượt phân tích hợp lệ (24 ký tự hex) và chưa báo trong phiên trang này. */
export function canReportCvAnalysis(analysisId, reported) {
  return !reported && /^[a-f0-9]{24}$/i.test(String(analysisId ?? ""));
}

/** Lỗi nhập hoặc null. */
export function cvReportError({ reasonCode, note = "" }) {
  if (!CV_REPORT_REASONS.some((r) => r.id === reasonCode)) return "Chọn lý do.";
  if (String(note).trim().length > CV_REPORT_NOTE_MAX) return `Ghi chú tối đa ${CV_REPORT_NOTE_MAX} ký tự.`;
  return null;
}
