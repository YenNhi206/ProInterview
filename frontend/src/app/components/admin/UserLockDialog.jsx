import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { AlertTriangle, Info, Lock } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { toastApiSuccess, tryApi } from "../../utils/shared/apiToast.js";
import { toastUserLockError } from "../../utils/admin/userLockError.js";
import { userLockConsequences } from "../../utils/admin/userLockSummary.js";
import { AdminDialogShell, DIALOG_BTN_DANGER, DIALOG_BTN_GHOST, DIALOG_INPUT, DIALOG_LABEL } from "./AdminDialogShell.jsx";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const REASON_MAX = 500;

/**
 * Admin khóa tài khoản: tải ràng buộc của tài khoản để cảnh báo, bắt buộc lý do (lưu `User.adminLock`, ghi nhật ký).
 * Cố vấn đang hoạt động bị server từ chối (409) và dẫn sang trang Cố vấn.
 * @param {{ user: object, onClose: () => void, onLocked: (user: object) => void }} props
 */
export function UserLockDialog({ user, onClose, onLocked }) {
  const navigate = useNavigate();
  const [impact, setImpact] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await tryApi(() => adminApi.getUserImpact(user._id), { silent: true });
      if (!cancelled && res.success) setImpact(res.impact || null);
    })();
    return () => {
      cancelled = true;
    };
  }, [user._id]);

  const lines = userLockConsequences(user, impact);
  const text = reason.trim();

  const submit = async (e) => {
    e.preventDefault();
    if (!text) return;
    setBusy(true);
    const res = await tryApi(() => adminApi.updateUserStatus(user._id, false, text), { silent: true });
    setBusy(false);
    if (!res.success) {
      toastUserLockError(res, navigate, "Không khóa được tài khoản.");
      if (res.mentorId) onClose();
      return;
    }
    toastApiSuccess(`Đã khóa tài khoản ${user.email || user.name || ""}`.trim());
    onLocked(res.user);
  };

  return (
    <AdminDialogShell
      titleId="user-lock-title"
      icon={Lock}
      tone="danger"
      title={`Khóa tài khoản ${user.name || user.email}?`}
      subtitle={user.email}
      busy={busy}
      onClose={onClose}
    >
      <ul className="mt-5 space-y-2">
        {lines.map((l) => (
          <li
            key={l.text}
            className={`flex items-start gap-2 text-sm ${l.warn ? `font-semibold text-amber-300 ${LIGHT}:text-amber-800` : `text-slate-300 ${LIGHT}:text-slate-600`}`}
          >
            {l.warn ? <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Info className="mt-0.5 size-4 shrink-0 opacity-70" aria-hidden />}
            <span>{l.text}</span>
          </li>
        ))}
        {!impact ? <li className="text-xs italic text-slate-400">Đang kiểm tra buổi hẹn và thanh toán của tài khoản…</li> : null}
      </ul>

      <form onSubmit={submit}>
        <label htmlFor="user-lock-reason" className={`mt-5 ${DIALOG_LABEL}`}>Lý do khóa (ghi vào nhật ký)</label>
        <textarea
          id="user-lock-reason"
          rows={3}
          maxLength={REASON_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ví dụ: Spam đánh giá, lừa đảo thanh toán…"
          className={`${DIALOG_INPUT} resize-y`}
        />
        <p className="mt-1 text-right text-[10px] text-slate-500">{reason.length}/{REASON_MAX}</p>
        <div className="mt-3 flex justify-end gap-3">
          <button type="button" disabled={busy} onClick={onClose} className={DIALOG_BTN_GHOST}>Hủy</button>
          <button type="submit" disabled={busy || !text} className={DIALOG_BTN_DANGER}>
            <Lock className="size-4" aria-hidden /> {busy ? "Đang khóa…" : "Khóa tài khoản"}
          </button>
        </div>
      </form>
    </AdminDialogShell>
  );
}
