import { createPortal } from "react-dom";
import { X } from "lucide-react";

const LIGHT = "[html[data-workspace-theme=light]_&]";
export const DIALOG_PANEL = `relative z-10 max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1530] p-6 shadow-2xl ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white`;
export const DIALOG_LABEL = "block text-[11px] font-black uppercase tracking-widest text-slate-400";
export const DIALOG_INPUT = `mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-violet-400 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50 ${LIGHT}:text-slate-900`;
export const DIALOG_BTN_GHOST = `inline-flex h-10 items-center rounded-full border border-white/15 bg-white/5 px-5 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white ${LIGHT}:text-[#23252f] ${LIGHT}:hover:bg-[#efe9fc]`;
export const DIALOG_BTN_PRIMARY = `inline-flex h-10 items-center gap-2 rounded-full border border-[#93f72b]/40 bg-[#93f72b]/15 px-5 text-sm font-bold text-[#93f72b] hover:bg-[#93f72b] hover:text-[#131f00] disabled:opacity-40 ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b] ${LIGHT}:text-[#131f00]`;
const ICON_TONES = {
  violet: `border-violet-400/40 bg-violet-500/10 text-violet-300 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`,
  danger: `border-rose-400/40 bg-rose-500/10 text-rose-300 ${LIGHT}:border-rose-200 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-600`,
};
export const DIALOG_BTN_DANGER = `inline-flex h-10 items-center gap-2 rounded-full border border-red-400/40 px-5 text-sm font-bold text-red-300 hover:bg-red-500/10 disabled:opacity-40 ${LIGHT}:border-red-200 ${LIGHT}:text-red-700 ${LIGHT}:hover:bg-red-50`;

/** Khung hộp thoại admin: nền tối / sáng đúng theme, render ra body (portal). */
export function AdminDialogShell({ titleId, icon: Icon, title, subtitle, busy, onClose, maxWidth = "max-w-lg", tone = "violet", children }) {
  // Portal ra body: trong khung admin, CSS nền tối ghi đè màu nền sáng của hộp thoại.
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={`${DIALOG_PANEL} ${maxWidth}`}>
        <button
          type="button"
          aria-label="Đóng"
          disabled={busy}
          onClick={onClose}
          className={`absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:text-white ${LIGHT}:hover:text-slate-900`}
        >
          <X className="size-5" />
        </button>
        <div className="flex items-start gap-3">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${ICON_TONES[tone] || ICON_TONES.violet}`}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 pr-6">
            <h3 id={titleId} className={`text-lg font-black text-white ${LIGHT}:text-slate-900`}>{title}</h3>
            {subtitle ? <p className={`mt-1 text-sm text-slate-300 ${LIGHT}:text-slate-600`}>{subtitle}</p> : null}
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
