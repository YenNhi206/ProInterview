/**
 * C-09 (đề xuất ax): hiển thị lịch sử phỏng vấn AI trên /dashboard.
 * Dữ liệu từ `GET /api/interviews/sessions` (đã bỏ buổi `abandoned`, mới nhất trước).
 */

/** Số buổi hiện trước khi bấm "Xem tất cả". */
export const INTERVIEW_HISTORY_PREVIEW = 5;

/**
 * Điểm buổi thang 0–5 (`score5` do API tính giống trang kết quả: điểm moderator chấm lại, gói free chỉ tính
 * câu xem được), hoặc null khi buổi chưa được chấm (không hiện 0 cho buổi chưa chấm).
 */
export function historyScoreOf(session) {
  const raw = session?.score5;
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** "3.6" — một chữ số thập phân như "Tổng điểm" ở trang kết quả. */
export function formatScore5(score) {
  return score === null ? "–" : score.toFixed(1);
}

/** Tông màu điểm, cùng ngưỡng thanh điểm ở trang kết quả: ≥ 4 success, ≥ 3 info, còn lại warning (không dùng đỏ). */
export function scoreToneOf(score) {
  if (score === null) return "neutral";
  if (score >= 4) return "success";
  if (score >= 3) return "info";
  return "warning";
}

/** Ghi chú khi gói free không xem hết câu: "Tính trên 3/5 câu". Rỗng khi tính trên mọi câu. */
export function scoreScopeNoteOf(session) {
  const locked = Number(session?.lockedQuestionCount || 0);
  const scored = Number(session?.scoredQuestionCount || 0);
  return locked > 0 && scored > 0 ? `Tính trên ${scored}/${scored + locked} câu` : "";
}

/**
 * Trạng thái hiện cho ứng viên.
 * - IV-11: buổi theo kịch bản chưa được chuyên gia chốt (`evaluationStatus` `awaiting_ai` / `pending_review`)
 *   → "Chờ chuyên gia đánh giá"; trang kết quả hiện thông báo chờ.
 * - `completed` có điểm → "Đã chấm"; chưa có điểm → "Chờ chấm" (mở trang kết quả sẽ chấm).
 * - `in_progress` → "Chưa hoàn thành": không mở trang kết quả, vì trang đó gọi chấm điểm cho cả buổi chưa xong.
 */
export function historyStatusOf(session) {
  if (session?.status === "completed") {
    if (["awaiting_ai", "pending_review"].includes(session?.evaluationStatus)) {
      return { label: "Chờ chuyên gia đánh giá", tone: "info", canOpen: true };
    }
    return historyScoreOf(session) === null
      ? { label: "Chờ chấm", tone: "info", canOpen: true }
      : { label: "Đã chấm", tone: "success", canOpen: true };
  }
  return { label: "Chưa hoàn thành", tone: "neutral", canOpen: false };
}

/** Link trang kết quả của một buổi. */
export function feedbackHrefOf(session) {
  const id = String(session?._id || "").trim();
  return id ? `/interview/feedback?sessionId=${encodeURIComponent(id)}` : "";
}

/** Ngày hiện trên dòng lịch sử: lúc hoàn thành, không có thì lúc tạo. Định dạng vi-VN. */
export function historyDateOf(session) {
  const value = session?.completedAt || session?.createdAt;
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Thời lượng buổi theo phút (làm tròn lên, tối thiểu 1), 0 khi không có. */
export function durationMinutesOf(session) {
  const sec = Number(session?.totalDurationSeconds || 0);
  return sec > 0 ? Math.max(1, Math.ceil(sec / 60)) : 0;
}
