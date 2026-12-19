import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog.jsx";
import { AppSelect } from "../ui/AppSelect";

/**
 * A-04: mảnh dùng chung cho 4 trang xác nhận chuyển khoản (Gói Pro/Elite, Khóa học, Lộ trình học, Gói luyện công ty)
 * để thẻ số liệu, ô mã PI và hộp thoại xác nhận giống hệt nhau.
 * Lớp giao diện sáng viết thẳng (không ghép chuỗi) để Tailwind quét được.
 */

export const TEXT_STRONG = "text-white [html[data-workspace-theme=light]_&]:text-slate-900";
export const TEXT_MUTED = "text-slate-400 [html[data-workspace-theme=light]_&]:text-slate-500";
export const VIOLET_TEXT = "text-violet-300 [html[data-workspace-theme=light]_&]:text-[#6d28d9]";
export const LIME_TEXT = "text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#3f6212]";
export const ROSE_TEXT = "text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-600";
export const ROW_BTN = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold";
export const ROW_BORDER = "border-t border-white/5 [html[data-workspace-theme=light]_&]:border-slate-100";

export const TONE = {
  wait: "border-violet-400/40 bg-violet-500/15 text-violet-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]",
  ok: "border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b]/25 [html[data-workspace-theme=light]_&]:text-[#131f00]",
  muted: "border-white/15 bg-white/5 text-slate-400 [html[data-workspace-theme=light]_&]:border-slate-300 [html[data-workspace-theme=light]_&]:bg-slate-100 [html[data-workspace-theme=light]_&]:text-slate-600",
  alert: "border-rose-400/40 bg-rose-500/10 text-rose-300 [html[data-workspace-theme=light]_&]:border-rose-200 [html[data-workspace-theme=light]_&]:bg-rose-50 [html[data-workspace-theme=light]_&]:text-rose-600",
};

const DIALOG = "border border-white/10 bg-[#0d061a] text-white shadow-2xl backdrop-blur-2xl sm:max-w-md [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-slate-900";
export const BOX = "rounded-xl border border-white/10 bg-white/[0.04] p-3 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-slate-50";
const NOTE = "rounded-xl border border-violet-400/30 bg-violet-500/10 p-3 text-xs text-violet-300 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]";
const INPUT = "mt-2 block w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white outline-none focus:border-violet-500/50 [html[data-workspace-theme=light]_&]:border-slate-300 [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-slate-900";
const BTN_LIME = "rounded-xl border border-[#7fd925] bg-[#93f72b] px-5 py-2 text-sm font-bold text-[#131f00] transition hover:bg-[#a8ff4e] disabled:opacity-50";
const BTN_DANGER = "rounded-xl border border-rose-500 bg-rose-500 px-5 py-2 text-sm font-bold text-white transition hover:bg-rose-400 disabled:opacity-50";
const BTN_GHOST = "rounded-xl border border-white/10 px-4 py-2 text-sm font-semibold text-slate-400 transition hover:bg-white/5 disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-slate-300 [html[data-workspace-theme=light]_&]:text-slate-500";

/** Nhãn kênh xác nhận khoản đã thu (`confirmedVia` từ backend, `utils/transferConfirmedVia.js`). */
export const paidViaLabel = (via) => ({ sepay: "SePay tự khớp", admin: "Admin xác nhận" }[via] || "Đã thanh toán");

export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "");

export async function copyText(text, message = "Đã sao chép mã chuyển khoản.") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error("Không sao chép được.");
  }
}

/** Thẻ số liệu bấm được như một tab. */
export function StatCard({ label, value, hint, icon: Icon, tone, active, onClick }) {
  return (
    <button
      type="button"
      data-button-surface="none"
      onClick={onClick}
      aria-pressed={active}
      className={`glass-card flex w-full min-w-0 items-start justify-between gap-2 rounded-2xl border bg-white/[0.03] p-4 text-left shadow-xl backdrop-blur-md transition-all hover:border-violet-500/40 ${
        active ? "border-[#93f72b]/60 ring-1 ring-[#93f72b]/40 [html[data-workspace-theme=light]_&]:border-[#8037f4] [html[data-workspace-theme=light]_&]:ring-[#8037f4]/30" : "border-white/10"
      }`}
    >
      <div className="min-w-0">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className={`whitespace-nowrap text-lg font-extrabold tabular-nums tracking-tight ${TEXT_STRONG}`}>{value}</p>
        <p className={`mt-1 truncate text-xs ${TEXT_MUTED}`} title={hint}>{hint}</p>
      </div>
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] ${tone}`}>
        <Icon size={15} strokeWidth={2.2} aria-hidden />
      </span>
    </button>
  );
}

/** Ô ứng viên: tên (link hồ sơ admin) + email. */
export function PersonCell({ person }) {
  if (!person) return <p className={`font-semibold ${TEXT_STRONG}`}>—</p>;
  return (
    <div className="min-w-0 max-w-[11rem]">
      <Link to={`/admin/users/${person.id}`} className={`block truncate font-semibold hover:underline ${TEXT_STRONG}`}>{person.name || person.email}</Link>
      <p className={`truncate text-xs ${TEXT_MUTED}`} title={person.email}>{person.email}</p>
    </div>
  );
}

/** Ô mã chuyển khoản: bấm để sao chép, kèm giờ tạo. */
export function RefCell({ orderRef, createdAt }) {
  return (
    <>
      {orderRef ? (
        <button
          type="button"
          data-button-surface="none"
          title="Sao chép mã"
          onClick={() => void copyText(orderRef)}
          className={`group inline-flex max-w-[11rem] items-center gap-1.5 font-mono text-xs font-semibold ${TEXT_STRONG} hover:underline`}
        >
          <span className="truncate">{orderRef}</span>
          <Copy size={12} className={`shrink-0 opacity-60 group-hover:opacity-100 ${VIOLET_TEXT}`} aria-hidden />
        </button>
      ) : "—"}
      {createdAt ? <p className={`mt-0.5 whitespace-nowrap text-xs ${TEXT_MUTED}`}>Tạo {fmtDateTime(createdAt)}</p> : null}
    </>
  );
}

/**
 * Hộp thoại xác nhận dùng chung. `action`:
 *   { title, description?, details? (node), warning?, blocked? (chuỗi: chặn nút xác nhận),
 *     choices?: string[] (ô chọn lý do, giá trị đầu là mặc định),
 *     field?: { label, placeholder, minLength }, confirmLabel, danger?, onSubmit(value, choice) → chuỗi lỗi | "" }
 */
export function ActionDialog({ action, onClose }) {
  const [value, setValue] = useState("");
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setValue(action?.field?.defaultValue ?? "");
    setChoice(action?.choices?.[0] ?? "");
    setError("");
  }, [action]);
  const field = action?.field;
  const ok = !action?.blocked && (!field || value.trim().length >= (field.minLength ?? 0));

  const submit = async () => {
    setBusy(true);
    setError("");
    const err = await action.onSubmit(value.trim(), choice);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <Dialog open={Boolean(action)} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className={DIALOG}>
        <DialogHeader>
          <DialogTitle className="text-lg font-extrabold">{action?.title}</DialogTitle>
          {action?.description ? <DialogDescription className={`text-xs ${TEXT_MUTED}`}>{action.description}</DialogDescription> : null}
        </DialogHeader>
        {action?.details ? <div className={`${BOX} space-y-1 text-sm`}>{action.details}</div> : null}
        {action?.warning ? <p className={NOTE}>{action.warning}</p> : null}
        {action?.blocked ? <p className={`rounded-xl border p-3 text-xs ${TONE.alert}`} role="alert">{action.blocked}</p> : null}
        {action?.choices?.length ? (
          <AppSelect size="md" value={choice} onValueChange={setChoice} options={action.choices.map((c) => ({ value: c, label: c }))} />
        ) : null}
        {field ? (
          <label className={`block text-xs font-medium ${TEXT_MUTED}`}>
            {field.label}
            <textarea value={value} onChange={(e) => setValue(e.target.value)} rows={2} placeholder={field.placeholder} className={INPUT} />
          </label>
        ) : null}
        {error ? <p className="text-xs font-semibold text-rose-400" role="alert">{error}</p> : null}
        <DialogFooter className="gap-2 sm:gap-2">
          <button type="button" data-button-surface="none" disabled={busy} onClick={onClose} className={BTN_GHOST}>Đóng</button>
          <button type="button" data-button-surface="none" disabled={busy || !ok} onClick={() => void submit()} className={action?.danger ? BTN_DANGER : BTN_LIME}>
            {busy ? "Đang xử lý…" : action?.confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
