import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Copy, Landmark, Loader2, ShieldCheck } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { StatusPill } from "./AdminStatusPill.jsx";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.jsx";

/**
 * A-04: sao kê SePay của một giao dịch (`GET /api/admin/payments/:id/sepay-events`).
 * Gồm webhook đã khớp vào giao dịch và webhook cùng mã PI mà không khớp được (sai số tiền, tới muộn…).
 */

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const DIALOG = `max-h-[85vh] overflow-y-auto border border-white/10 bg-[#0d061a] text-white shadow-2xl backdrop-blur-2xl sm:max-w-lg ${LIGHT}:border-slate-200 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`;
const BOX = `rounded-xl border border-white/10 bg-white/[0.04] p-4 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50`;

const TONE = {
  ok: `border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`,
  wait: `border-violet-400/40 bg-violet-500/15 text-violet-200 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`,
  bad: "border-rose-400/40 bg-rose-500/10 text-rose-300 [html[data-workspace-theme=light]_&]:border-rose-200 [html[data-workspace-theme=light]_&]:bg-rose-50 [html[data-workspace-theme=light]_&]:text-rose-700",
};
const EVENT_STATUS = {
  processed: { label: "Đã khớp đơn", tone: TONE.ok, icon: CheckCircle2 },
  received: { label: "Đang xử lý", tone: TONE.wait, icon: Loader2 },
  unmatched: { label: "Không khớp đơn", tone: TONE.bad, icon: AlertTriangle },
  ignored: { label: "Bỏ qua", tone: TONE.wait, icon: AlertTriangle },
  failed: { label: "Lỗi xử lý", tone: TONE.bad, icon: AlertTriangle },
  held_inactive_account: { label: "Tạm giữ (tài khoản khóa)", tone: TONE.wait, icon: AlertTriangle },
};

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "medium" }) : "");

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Đã sao chép.");
  } catch {
    toast.error("Không sao chép được.");
  }
}

function Field({ label, children }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5 text-sm">
      <dt className={TEXT_MUTED}>{label}</dt>
      <dd className={`min-w-0 break-words ${TEXT_STRONG}`}>{children || "—"}</dd>
    </div>
  );
}

function EventCard({ ev, expected }) {
  const st = EVENT_STATUS[ev.status] || { label: ev.status, tone: TONE.wait, icon: AlertTriangle };
  const diff = ev.transferAmount - expected;
  return (
    <div className={BOX}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className={`text-xl font-extrabold tabular-nums ${TEXT_STRONG}`}>
          {ev.transferType === "out" ? "−" : "+"}{formatVnd(ev.transferAmount)}
        </p>
        <StatusPill icon={st.icon} label={st.label} toneClass={st.tone} />
      </div>
      {diff !== 0 && expected > 0 ? (
        <p className="mb-2 text-xs font-semibold text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-600">
          Lệch {diff > 0 ? "+" : "−"}{formatVnd(Math.abs(diff))} so với đơn {formatVnd(expected)}
        </p>
      ) : null}
      <dl className={`divide-y divide-white/5 ${LIGHT}:divide-slate-200`}>
        <Field label="Ngân hàng">{[ev.gateway, ev.accountNumber && `TK nhận ${ev.accountNumber}`].filter(Boolean).join(" · ")}</Field>
        <Field label="Ngân hàng ghi nhận">{ev.transactionDate}</Field>
        <Field label="Nội dung chuyển">
          <span className="font-mono text-xs">{ev.content || ev.description}</span>
        </Field>
        <Field label="Mã tham chiếu NH">
          {ev.referenceCode ? (
            <button type="button" data-button-surface="none" onClick={() => void copy(ev.referenceCode)} className="group inline-flex items-center gap-1.5 font-mono text-xs font-semibold hover:underline">
              {ev.referenceCode}
              <Copy size={12} className="opacity-60 group-hover:opacity-100" aria-hidden />
            </button>
          ) : null}
        </Field>
        <Field label="Mã SePay">
          <span className="font-mono text-xs">#{ev.sepayId}</span>
        </Field>
        <Field label="SePay báo về">
          {fmtDateTime(ev.receivedAt)}
          {ev.processingMs != null ? <span className={TEXT_MUTED}> · khớp trong {(ev.processingMs / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} giây</span> : null}
        </Field>
        {ev.resultMessage ? <Field label="Kết quả">{ev.resultMessage}</Field> : null}
      </dl>
    </div>
  );
}

/**
 * Mở khi có `paymentId` (tra theo giao dịch) hoặc `orderRef` (tra theo mã PI, kèm `expectedAmount` để báo lệch).
 * `onClose` để đóng.
 */
export function SepayStatementDialog({ paymentId = "", orderRef = "", expectedAmount = 0, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!paymentId && !orderRef) return undefined;
    let cancelled = false;
    setData(null);
    setError("");
    setLoading(true);
    const call = paymentId ? () => adminApi.getPaymentSepayEvents(paymentId) : () => adminApi.getSepayEventsByRef(orderRef);
    tryApi(call, { silent: true }).then((res) => {
      if (cancelled) return;
      const payment = res.payment || { providerRef: orderRef, amount: Math.round(Number(expectedAmount) || 0), confirmedVia: "" };
      setData(res.success ? { payment, events: res.events || [] } : null);
      setError(res.success ? "" : res.error || "Không tải được sao kê.");
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [paymentId, orderRef, expectedAmount]);

  const pay = data?.payment;
  const events = data?.events ?? [];
  const adminNote = pay?.confirmedVia === "admin";

  return (
    <Dialog open={Boolean(paymentId || orderRef)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={DIALOG}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-extrabold">
            <Landmark size={18} aria-hidden /> Sao kê SePay {pay?.providerRef ? <span className="font-mono text-base">{pay.providerRef}</span> : null}
          </DialogTitle>
          <DialogDescription className={`text-xs ${TEXT_MUTED}`}>
            Các khoản tiền ngân hàng báo về qua SePay có mã này, kể cả khoản không khớp được đơn.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className={`flex items-center gap-2 py-6 text-sm ${TEXT_MUTED}`}><Loader2 size={16} className="animate-spin" aria-hidden /> Đang tải…</p>
        ) : pay ? (
          <div className="space-y-3">
            <div className={`${BOX} flex flex-wrap items-center justify-between gap-2 py-3`}>
              <span className={`text-sm ${TEXT_MUTED}`}>Đơn cần thu <strong className={`tabular-nums ${TEXT_STRONG}`}>{formatVnd(pay.amount)}</strong></span>
              {pay.confirmedVia ? (
                <StatusPill
                  icon={pay.confirmedVia === "admin" ? ShieldCheck : CheckCircle2}
                  label={pay.confirmedVia === "admin" ? "Admin xác nhận tay" : pay.confirmedVia === "sepay" ? "SePay tự khớp" : "Đã thanh toán"}
                  toneClass={TONE.ok}
                />
              ) : null}
            </div>
            {adminNote && pay.forceNote ? (
              <p className={`text-xs ${TEXT_MUTED}`}>
                Ghi chú khi xác nhận{pay.confirmedAt ? ` (${fmtDateTime(pay.confirmedAt)})` : ""}: <span className={TEXT_STRONG}>{pay.forceNote}</span>
              </p>
            ) : null}
            {events.length === 0 ? (
              <p className={`${BOX} text-sm ${TEXT_MUTED}`}>
                {adminNote
                  ? "SePay không ghi nhận khoản nào mang mã này. Giao dịch được admin xác nhận tay sau khi đối chiếu sao kê ngân hàng."
                  : pay.confirmedVia === "sepay"
                    ? "Giao dịch đã ghi nhận thanh toán nhưng không có bản ghi SePay nào mang mã này (dữ liệu tạo bằng script, hoặc nhận trước khi hệ thống lưu webhook)."
                    : "Chưa có khoản chuyển nào mang mã này về qua SePay."}
              </p>
            ) : (
              events.map((ev) => <EventCard key={ev.sepayId} ev={ev} expected={pay.amount} />)
            )}
          </div>
        ) : error ? (
          <p className="py-4 text-sm font-semibold text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-600">{error}</p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Nút mở sao kê SePay, dùng chung ở các trang xác nhận chuyển khoản. */
export function SepayStatementButton({ onClick, className = "" }) {
  return (
    <button
      type="button"
      data-button-surface="none"
      title="Xem sao kê SePay"
      aria-label="Xem sao kê SePay"
      onClick={onClick}
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-xl border border-white/10 ${TEXT_MUTED} transition hover:bg-white/5 ${LIGHT}:border-slate-300 ${className}`}
    >
      <Landmark size={15} aria-hidden />
    </button>
  );
}

/** Mã có dạng PI… (mã chuyển khoản thật); dữ liệu mẫu hoặc đơn cũ có mã khác thì SePay không có gì để tra. */
export const isPiOrderRef = (ref) => /^PI[A-Z0-9]{2,}$/i.test(String(ref || "").trim());
