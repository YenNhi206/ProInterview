import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { AlertTriangle, Hourglass, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { lockSummary } from "../../utils/admin/mentorLockSummary.js";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const REASON_MAX = 500;

/**
 * Hộp khóa cố vấn (admin chọn mỗi lần):
 * - "Ngừng nhận học viên mới" (`after_obligations`): cố vấn dạy nốt buổi đã đặt và lộ trình đang học, hệ thống tự khóa khi xong.
 * - "Khóa ngay" (`immediate`): hủy buổi chưa bắt đầu, buổi đã trả hoàn 100%. Không chọn được khi còn lộ trình đang học / đang thanh toán.
 * Lý do bắt buộc, cố vấn sẽ thấy. Dùng ở danh sách và trang chi tiết cố vấn.
 */
export function MentorLockDialog({ mentor, onClose, onLocked }) {
  const openPaths = Number(mentor?.openLearningPaths) || 0;
  const upcoming = Number(mentor?.upcomingBookings) || 0;
  const pending = Boolean(mentor?.lockPending?.requestedAt);
  const immediateBlocked = openPaths > 0;
  // Mặc định "Ngừng nhận học viên mới"; đang chờ khóa thì chỉ còn lựa chọn "Khóa ngay".
  const [mode, setMode] = useState(pending ? "immediate" : "after_obligations");
  const [reason, setReason] = useState(pending ? mentor.lockPending.reason || "" : "");
  const [busy, setBusy] = useState(false);
  const name = mentor?.userId?.name || "cố vấn";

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
    const res = await tryApi(() => adminApi.updateMentorStatus(mentor._id, false, text, mode), {
      fallback: "Không khóa được cố vấn.",
    });
    setBusy(false);
    if (!res.success) return;
    toast.success(lockSummary(res));
    onLocked?.(res);
  };

  const option = (value, { title, desc, icon: Icon, disabled, disabledNote }) => {
    const selected = mode === value;
    return (
      <label
        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
          disabled ? "cursor-not-allowed opacity-50" : ""
        } ${
          selected
            ? `border-violet-400/70 bg-violet-500/10 ${LIGHT}:border-[#8037f4] ${LIGHT}:bg-[#efe9fc]`
            : `border-white/10 hover:border-violet-400/40 ${LIGHT}:border-slate-200`
        }`}
      >
        <input
          type="radio"
          name="mentor-lock-mode"
          value={value}
          checked={selected}
          disabled={disabled}
          onChange={() => setMode(value)}
          className="mt-1 accent-[#8037f4]"
        />
        <span className="min-w-0">
          <span className={`flex items-center gap-1.5 text-sm font-bold text-white ${LIGHT}:text-slate-900`}>
            <Icon className="size-4" aria-hidden />
            {title}
          </span>
          <span className={`mt-0.5 block text-xs text-slate-300 ${LIGHT}:text-slate-600`}>{desc}</span>
          {disabled && disabledNote ? (
            <span className={`mt-1 block text-xs font-semibold text-amber-300 ${LIGHT}:text-amber-700`}>{disabledNote}</span>
          ) : null}
        </span>
      </label>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mentor-lock-title"
        className={`relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1530] p-6 shadow-2xl ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white`}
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
              {upcoming || openPaths
                ? `Cố vấn còn ${[upcoming ? `${upcoming} lịch hẹn chưa kết thúc` : "", openPaths ? `${openPaths} lộ trình đang học hoặc đang thanh toán` : ""].filter(Boolean).join(" và ")}.`
                : "Cố vấn không còn lịch hẹn hay lộ trình nào đang dở."}
            </p>
          </div>
        </div>

        <fieldset className="mt-5 space-y-2.5">
          <legend className="mb-2 text-[11px] font-black uppercase tracking-widest text-slate-400">Cách khóa</legend>
          {pending
            ? null
            : option("after_obligations", {
                title: "Ngừng nhận học viên mới",
                desc: "Ẩn khỏi trang công khai, không nhận đặt lịch, yêu cầu, lộ trình hay khóa học mới. Buổi đã đặt và lộ trình đang học vẫn diễn ra; hệ thống tự khóa khi xong hết.",
                icon: Hourglass,
              })}
          {option("immediate", {
            title: "Khóa ngay",
            desc: "Dùng khi vi phạm nặng. Hủy mọi buổi chưa bắt đầu, buổi đã thanh toán hoàn 100% cho ứng viên.",
            icon: Lock,
            disabled: immediateBlocked,
            disabledNote: immediateBlocked ? "Không chọn được: cố vấn còn lộ trình đang học, không có ai dạy tiếp." : "",
          })}
        </fieldset>

        {mode === "immediate" && upcoming > 0 ? (
          <div
            role="alert"
            className={`mt-4 flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200 ${LIGHT}:border-amber-300 ${LIGHT}:bg-amber-50 ${LIGHT}:text-amber-800`}
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              Buổi đã thanh toán sẽ hoàn 100%: ứng viên điền STK, admin chuyển khoản ở{" "}
              <Link to="/admin/bookings" className="underline">Lịch hẹn &amp; thanh toán</Link>. Buổi đang diễn ra hoặc đã báo
              chuyển khoản chưa xác nhận cần xử lý tay.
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
            disabled={busy || !reason.trim() || (mode === "immediate" && immediateBlocked)}
            className={`inline-flex h-10 items-center gap-2 rounded-full border border-red-400/40 px-5 text-sm font-bold text-red-300 hover:bg-red-500/10 disabled:opacity-40 ${LIGHT}:border-red-200 ${LIGHT}:text-red-700 ${LIGHT}:hover:bg-red-50`}
          >
            {mode === "immediate" ? <Lock className="size-4" aria-hidden /> : <Hourglass className="size-4" aria-hidden />}
            {busy ? "Đang xử lý…" : mode === "immediate" ? "Khóa ngay" : "Ngừng nhận học viên mới"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
