import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { AlertTriangle, Lock, X } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { toast } from "sonner";
import { tryApi } from "../../utils/shared/apiToast.js";
import { lockSummary } from "../../utils/admin/mentorLockSummary.js";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const REASON_MAX = 500;


/**
 * Hộp khóa cố vấn: bắt buộc lý do (gửi kèm thông báo cho cố vấn), báo trước số lịch hẹn sẽ tự hủy / hoàn tiền.
 * Sau khi khóa, toast tóm tắt số buổi đã hủy và khoản chờ hoàn. Dùng ở danh sách và trang chi tiết cố vấn.
 */
export function MentorLockDialog({ mentor, onClose, onLocked }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const name = mentor?.userId?.name || "cố vấn";
  const upcoming = Number(mentor?.upcomingBookings) || 0;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const submit = async () => {
    const text = reason.trim();
    if (!text) return;
    setBusy(true);
    const res = await tryApi(() => adminApi.updateMentorStatus(mentor._id, false, text), {
      fallback: "Không khóa được cố vấn.",
    });
    setBusy(false);
    if (!res.success) return;
    toast.success(lockSummary(res));
    onLocked?.(res);
  };

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mentor-lock-title"
        className={`relative z-10 w-full max-w-lg rounded-2xl border border-white/10 bg-[#1a1530] p-6 shadow-2xl ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white`}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Đóng"
          data-button-surface="none"
          className={`absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:text-white ${LIGHT}:hover:text-slate-900`}
        >
          <X className="size-5" />
        </button>
        <div className="flex items-start gap-3">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/10 text-rose-300 ${LIGHT}:border-rose-200 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-600`}>
            <Lock className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 pr-6">
            <h3 id="mentor-lock-title" className={`text-lg font-black text-white ${LIGHT}:text-slate-900`}>
              Khóa cố vấn {name}?
            </h3>
            <p className={`mt-1 text-sm text-slate-300 ${LIGHT}:text-slate-600`}>
              Cố vấn không vào được khu vực Mentor, hồ sơ ẩn khỏi trang công khai và không nhận lịch mới. Có thể mở lại sau.
            </p>
          </div>
        </div>

        {upcoming > 0 ? (
          <div
            role="alert"
            className={`mt-4 flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200 ${LIGHT}:border-amber-300 ${LIGHT}:bg-amber-50 ${LIGHT}:text-amber-800`}
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              Cố vấn còn {upcoming} lịch hẹn chưa kết thúc. Khi khóa, các buổi chưa bắt đầu sẽ tự hủy: buổi đã thanh toán
              được hoàn 100% (chờ ứng viên điền STK, admin chuyển khoản ở{" "}
              <Link to="/admin/bookings" className="underline">Lịch hẹn &amp; thanh toán</Link>), ứng viên nhận thông báo.
              Buổi đang diễn ra hoặc đã báo chuyển khoản chưa xác nhận cần xử lý tay.
            </p>
          </div>
        ) : null}

        <label htmlFor="mentor-lock-reason" className="mt-5 block text-[11px] font-black uppercase tracking-widest text-slate-400">
          Lý do khóa (cố vấn sẽ thấy)
        </label>
        <textarea
          id="mentor-lock-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value.slice(0, REASON_MAX))}
          rows={3}
          autoFocus
          placeholder="Ví dụ: Nhiều lần vắng mặt không báo trước."
          className={`mt-2 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-violet-400 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50 ${LIGHT}:text-slate-900`}
        />
        <p className="mt-1 text-right text-[10px] text-slate-500">{reason.length}/{REASON_MAX}</p>

        <div className="mt-4 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className={`inline-flex h-10 items-center rounded-full border border-white/15 bg-white/5 px-5 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white ${LIGHT}:text-[#23252f] ${LIGHT}:hover:bg-[#efe9fc]`}
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || !reason.trim()}
            className={`inline-flex h-10 items-center gap-2 rounded-full border border-red-400/40 px-5 text-sm font-bold text-red-300 hover:bg-red-500/10 disabled:opacity-40 ${LIGHT}:border-red-200 ${LIGHT}:text-red-700 ${LIGHT}:hover:bg-red-50`}
          >
            <Lock className="size-4" aria-hidden />
            {busy ? "Đang khóa…" : "Khóa cố vấn"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
