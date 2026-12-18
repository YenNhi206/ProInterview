import { formatVnd } from "../shared/formatVnd.js";

/** Loại giao dịch (khớp `kind` của GET /api/admin/transactions). */
export const TX_KIND_LABELS = {
  booking: "Lịch hẹn",
  course: "Khóa học",
  subscription: "Gói Pro/Elite",
  learning_path: "Lộ trình học",
  company_practice: "Gói luyện công ty",
  payout: "Rút tiền",
};

export const TX_KIND_OPTIONS = [{ id: "", label: "Mọi loại" }, ...Object.entries(TX_KIND_LABELS).map(([id, label]) => ({ id, label }))];

export const TX_STAGE_OPTIONS = [
  { id: "open", label: "Chưa hủy" },
  { id: "waiting", label: "Đang chờ xử lý" },
  { id: "done", label: "Hoàn tất" },
  { id: "refund", label: "Hoàn tiền" },
  { id: "held", label: "Tạm giữ" },
  { id: "closed", label: "Đã hủy / từ chối" },
  { id: "all", label: "Tất cả" },
];

export const TX_PERIOD_OPTIONS = [
  { id: "30", label: "30 ngày qua" },
  { id: "7", label: "7 ngày qua" },
  { id: "90", label: "90 ngày qua" },
  { id: "", label: "Mọi thời gian" },
];

const fmtDate = (d) => new Date(d).toLocaleDateString("vi-VN");

/**
 * Một nhãn trạng thái duy nhất cho mỗi giao dịch (thay cho cặp "Buổi hẹn / Thanh toán" cũ), kèm dòng phụ
 * giải thích khi cần. `tone`: ok | wait | refund | held | muted | danger.
 * @returns {{ label: string, tone: string, sub?: string }}
 */
export function txStatusView(tx, now = Date.now()) {
  if (tx.direction === "out") {
    if (tx.status === "pending") return { label: "Chờ duyệt", tone: "wait" };
    if (tx.status === "approved" || tx.status === "processing") return { label: "Đã duyệt · chờ chuyển", tone: "wait" };
    if (tx.status === "paid") return { label: "Đã chi", tone: "ok" };
    if (tx.status === "rejected") return { label: "Từ chối", tone: "muted", sub: tx.note || undefined };
    return { label: tx.status, tone: "muted" };
  }
  switch (tx.status) {
    case "pending": {
      if (tx.expiresAt && new Date(tx.expiresAt).getTime() < now) return { label: "Chờ chuyển khoản", tone: "wait", sub: "Đã quá hạn thanh toán" };
      return { label: "Chờ chuyển khoản", tone: "wait", sub: tx.expiresAt ? `Hạn ${fmtDate(tx.expiresAt)}` : undefined };
    }
    case "success":
      return { label: "Đã nhận tiền", tone: "ok" };
    case "refund_pending":
      return { label: "Chờ hoàn tiền", tone: "refund", sub: "Cần chuyển trả học viên" };
    case "refunded":
      return { label: "Đã hoàn tiền", tone: "refund", sub: tx.refundAmount ? `Hoàn ${formatVnd(tx.refundAmount)}` : undefined };
    case "partial_refund":
      return { label: "Hoàn một phần", tone: "refund", sub: tx.refundAmount ? `Hoàn ${formatVnd(tx.refundAmount)}` : undefined };
    case "held_inactive_account":
      return { label: "Tạm giữ", tone: "held", sub: tx.note || "Tài khoản người trả bị khóa" };
    case "failed":
      return { label: "Thất bại", tone: "danger", sub: tx.note || undefined };
    case "cancelled":
      return { label: "Đã hủy", tone: "muted" };
    default:
      return { label: tx.status || "Không rõ", tone: "muted" };
  }
}

/**
 * Số tiền có dấu: tiền vào đã nhận "+", tiền ra đã chi "−"; khoản chưa thành / đã hủy không dấu.
 * @returns {{ text: string, tone: "in" | "out" | "plain" | "muted" }}
 */
export function txAmountView(tx) {
  const base = formatVnd(tx.amount || 0);
  if (tx.stage === "closed") return { text: base, tone: "muted" };
  if (tx.direction === "out") return { text: `−${base}`, tone: tx.stage === "done" ? "out" : "plain" };
  if (tx.stage === "done") return { text: `+${base}`, tone: "in" };
  return { text: base, tone: "plain" };
}

/** Khoảng ngày `from` (YYYY-MM-DD) cho bộ lọc thời gian; rỗng = mọi thời gian. */
export function periodFrom(days, now = new Date()) {
  const n = Number(days);
  if (!n) return "";
  const d = new Date(now.getTime() - n * 86_400_000);
  return d.toISOString().slice(0, 10);
}
