import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, Landmark, Loader2, Presentation, RotateCcw, Undo2, X } from "lucide-react";
import { adminPracticeApi } from "../../api/companyPracticesApi.js";
import { PRACTICE_STATUS, ROUND_OUTCOME, ROUND_STATUS } from "../../utils/practice/practiceView.js";
import { RoundHistory } from "../../components/practice/RoundHistory.jsx";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { RefreshIconButton } from "../../components/shared/RefreshIconButton.jsx";
import { SepayStatementDialog } from "../../components/admin/SepayStatementDialog.jsx";

/**
 * CP-14 (A-06): Admin quản lý gói luyện công ty.
 *   - Chờ đối soát / Hết hạn / Đã nhận: chuyển khoản trọn gói (CP-06), xác nhận thường hoặc ngoại lệ kèm lý do.
 *   - Gói luyện: danh sách, lọc vòng gắn cờ quá 48 giờ (Q17); huỷ gói và hoàn (CP-09b); xử lý vòng gắn cờ.
 *   - Hoàn tiền: xác nhận đã chuyển khoản hoàn.
 * Duyệt payout công ty dùng chung trang Rút tiền (`/admin/payouts`, dòng có nhãn "Công ty").
 */
const TABS = [
  { id: "pending", label: "Chờ đối soát" },
  { id: "expired", label: "Hết hạn (tiền đến muộn)" },
  { id: "paid", label: "Đã nhận" },
  { id: "practices", label: "Gói luyện" },
  { id: "refund", label: "Hoàn tiền" },
];
const card = "rounded-2xl border border-white/10 bg-white/[0.04] p-4 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-white";
const text = "text-slate-200 [html[data-workspace-theme=light]_&]:text-slate-800";
const muted = "text-slate-400 [html[data-workspace-theme=light]_&]:text-slate-500";
const btn = "inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-semibold hover:bg-white/10 disabled:opacity-50";
const primary = "inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50";
const inputCls = "w-full rounded-lg border border-slate-600 bg-transparent px-3 py-2 text-sm";
const ROW_STATUS = { pending: "Chờ chuyển khoản", submitted: "Ứng viên đã báo chuyển", expired: "Mã đã hết hạn", paid: "Đã nhận", refund_pending: "Chờ hoàn tiền", partial_refund: "Đã hoàn một phần", refunded: "Đã hoàn toàn bộ" };
const when = (v) => (v ? new Date(v).toLocaleString("vi-VN") : "—");

/** Hộp nhập lý do / mã giao dịch dùng chung. */
function ActionDialog({ title, description, label, minLength = 5, confirmLabel, onSubmit, onClose }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const err = await onSubmit(value.trim());
    setBusy(false);
    if (err) setError(err);
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation" onClick={() => !busy && onClose()}>
      <form role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submit} className={`w-full max-w-md rounded-2xl border border-white/10 bg-[#18113c] p-5 ${text} [html[data-workspace-theme=light]_&]:bg-white`}>
        <div className="mb-2 flex items-start justify-between"><h3 className="font-bold">{title}</h3><button type="button" aria-label="Đóng" onClick={onClose}><X className="size-4" /></button></div>
        {description && <p className={`mb-3 text-sm ${muted}`}>{description}</p>}
        <label className="text-xs font-semibold">{label}
          <textarea rows={3} value={value} onChange={(e) => setValue(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
        {error && <p className="mt-2 text-xs text-rose-400" role="alert">{error}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className={btn} onClick={onClose} disabled={busy}>Huỷ</button>
          <button type="submit" className={primary} disabled={busy || value.trim().length < minLength}>{busy ? <Loader2 className="size-3 animate-spin" /> : null}{confirmLabel}</button>
        </div>
      </form>
    </div>
  );
}

export function AdminCompanyPractices() {
  const [tab, setTab] = useState("pending");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  // `tab`: tab mà `rows` thuộc về. Đổi tab thì dòng cũ (thanh toán) không được vẽ bằng khung gói luyện và ngược lại.
  const [data, setData] = useState({ loading: true, error: "", rows: [], stats: {}, tab: null });
  const requestRef = useRef(0);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null);
  const [statementId, setStatementId] = useState("");

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setData((d) => ({ ...d, loading: true }));
    const res = tab === "practices"
      ? await adminPracticeApi.list(flaggedOnly ? { flagged: 1 } : {})
      : await adminPracticeApi.transfers(tab);
    if (requestId !== requestRef.current) return; // đã đổi tab / bộ lọc, bỏ kết quả cũ
    setData({ loading: false, error: res.success ? "" : res.error, rows: (tab === "practices" ? res.practices : res.payments) || [], stats: res.stats || {}, tab });
  }, [tab, flaggedOnly]);
  const rows = data.tab === tab ? data.rows : [];
  useEffect(() => { load(); }, [load]);

  const after = (msg) => { setDialog(null); setNotice(msg); load(); };

  const confirmTransfer = (row, force) => setDialog(force ? {
    title: "Xác nhận ngoại lệ", description: `Gói ${row.practice?.jobTitle || ""} — ${formatVnd(row.amount)}. Chỉ dùng sau khi đã đối chiếu sao kê.`,
    label: "Lý do đối soát", minLength: 3, confirmLabel: "Xác nhận đã nhận tiền",
    onSubmit: async (note) => {
      const res = await adminPracticeApi.confirmTransfer(row.paymentId, { force: true, forceNote: note, amount: row.amount });
      if (!res.success) return res.error;
      after("Đã xác nhận, gói chuyển sang đang luyện.");
    },
  } : null);

  async function confirmNormal(row) {
    const res = await adminPracticeApi.confirmTransfer(row.paymentId, { amount: row.amount });
    if (!res.success) return setData((d) => ({ ...d, error: res.error }));
    after("Đã xác nhận, gói chuyển sang đang luyện.");
  }

  const cancelPractice = (p) => setDialog({
    title: "Huỷ gói và hoàn tiền",
    description: p.cancelPreview ? `Hoàn cho ứng viên ${formatVnd(p.cancelPreview.refundAmount)} (T − phần các vòng đã xong ${formatVnd(p.cancelPreview.consumedAmount)}). Vòng chưa xong bị huỷ.` : "Gói chưa thanh toán: huỷ, không hoàn.",
    label: "Lý do huỷ (ít nhất 5 ký tự)", confirmLabel: "Huỷ gói",
    onSubmit: async (reason) => {
      const res = await adminPracticeApi.cancel(p.id, reason);
      if (!res.success) return res.error;
      after(res.refundAmount ? `Đã huỷ gói, chờ chuyển khoản hoàn ${formatVnd(res.refundAmount)} (tab Hoàn tiền).` : "Đã huỷ gói.");
    },
  });

  const resolveRound = (p, r, action) => setDialog({
    title: action === "reopen" ? "Mở lại vòng (coi là công ty vắng)" : "Huỷ vòng và hoàn tiền",
    description: action === "reopen"
      ? "Vòng về trạng thái chờ xếp lịch để công ty xếp lại; công ty không nhận thêm tiền."
      : `Hoàn ${formatVnd(r.shareAmount)} cho ứng viên, mở vòng sau. Công ty không nhận tiền vòng này.`,
    label: "Lý do (ít nhất 5 ký tự)", confirmLabel: action === "reopen" ? "Mở lại vòng" : "Huỷ vòng",
    onSubmit: async (reason) => {
      const res = await adminPracticeApi.resolveRound(p.id, r.id, action, reason);
      if (!res.success) return res.error;
      after(action === "reopen" ? "Đã mở lại vòng." : `Đã huỷ vòng, chờ hoàn ${formatVnd(res.refundAmount)}.`);
    },
  });

  const confirmRefund = (row) => setDialog({
    title: "Xác nhận đã chuyển khoản hoàn", description: `Hoàn ${formatVnd(row.refundAmount)} cho ${row.candidate?.name || "ứng viên"}.`,
    label: "Mã giao dịch chuyển khoản hoàn", minLength: 3, confirmLabel: "Xác nhận",
    onSubmit: async (ref) => {
      const res = await adminPracticeApi.confirmRefund(row.paymentId, ref);
      if (!res.success) return res.error;
      after("Đã ghi nhận hoàn tiền.");
    },
  });

  return (
    <div className={`space-y-5 ${text}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-headline text-3xl font-black uppercase tracking-tighter"><span className="text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">Gói luyện</span> công ty</h2>
          <p className={`text-sm ${muted}`}>Đối soát chuyển khoản, huỷ và hoàn tiền, xử lý vòng quá 48 giờ chưa có kết quả. Duyệt rút tiền của công ty ở trang Rút tiền.</p>
        </div>
        <RefreshIconButton onClick={load} />
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${tab === t.id ? "bg-violet-600 text-white" : "border border-slate-600"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab !== "practices" && data.stats.paidCount !== undefined && (
        <p className={`text-xs ${muted}`}>Đã nhận {data.stats.paidCount} gói · {formatVnd(data.stats.paidTotalAmount)} · Đang chờ {data.stats.pendingCount} ({data.stats.submittedCount} đã báo chuyển) · Chờ hoàn {data.stats.refundPendingCount}</p>
      )}
      {tab === "practices" && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />Chỉ gói có vòng bị gắn cờ (Q17)</label>
          {data.stats.flaggedRoundCount ? (
            <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-2.5 py-0.5 text-xs font-semibold text-violet-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
              {data.stats.flaggedRoundCount} vòng quá 48 giờ chưa có kết quả
            </span>
          ) : null}
        </div>
      )}

      {notice && <div className="rounded-xl border border-lime-500/30 bg-lime-500/10 p-3 text-sm text-lime-300" role="status"><CheckCircle2 className="mr-1 inline size-4" />{notice}</div>}
      {data.error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300" role="alert">{data.error}</div>}
      {data.loading && <p className="flex items-center gap-2 text-sm" role="status"><Loader2 className="size-4 animate-spin" />Đang tải…</p>}
      {!data.loading && rows.length === 0 && <div className={card}><p className={`text-sm ${muted}`}>Không có mục nào.</p></div>}

      {tab !== "practices" && (
        <ul className="grid gap-3">
          {rows.map((row) => (
            <li key={row.paymentId} className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold"><Presentation className="mr-1 inline size-4" />{row.practice?.jobTitle || "Gói luyện"} · {row.company?.name}</p>
                <span className="text-xs font-semibold">{ROW_STATUS[row.status] || row.status}</span>
              </div>
              <p className={`mt-1 text-xs ${muted}`}>
                {row.candidate?.name} ({row.candidate?.email}) · Mã <strong>{row.orderRef}</strong> · {formatVnd(row.amount)} · Tạo {when(row.createdAt)}
                {row.submittedAt ? ` · Báo chuyển ${when(row.submittedAt)}` : ""}{row.paidAt ? ` · Nhận ${when(row.paidAt)} (${row.confirmedVia === "admin" ? "admin" : "SePay"})` : ""}
              </p>
              {tab === "refund" && <p className="mt-1 text-xs">Hoàn {formatVnd(row.refundAmount)}{row.refundedAt ? ` · đã chuyển ${when(row.refundedAt)} (${row.refundTransferRef})` : ""}{row.practice?.cancelReason ? ` · ${row.practice.cancelReason}` : ""}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {tab === "pending" && row.status === "submitted" && <button type="button" className={primary} onClick={() => confirmNormal(row)}><CheckCircle2 className="size-3" />Xác nhận đã nhận</button>}
                {(tab === "pending" || tab === "expired") && <button type="button" className={btn} onClick={() => confirmTransfer(row, true)}>Xác nhận ngoại lệ</button>}
                {tab === "refund" && row.status === "refund_pending" && <button type="button" className={primary} onClick={() => confirmRefund(row)}><Undo2 className="size-3" />Đã chuyển khoản hoàn</button>}
                <button type="button" className={btn} onClick={() => setStatementId(row.paymentId)}><Landmark className="size-3" />Sao kê SePay</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab === "practices" && (
        <ul className="grid gap-3">
          {rows.map((p) => (
            <li key={p.id} className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{p.jobTitle} · {p.company?.name}{p.company?.status === "suspended" ? " (bị khoá)" : ""}</p>
                <span className="text-xs font-semibold">{PRACTICE_STATUS[p.status]}</span>
              </div>
              <p className={`mt-1 text-xs ${muted}`}>{p.candidate?.name} ({p.candidate?.email}) · {formatVnd(p.totalAmount)}{p.payment?.refundAmount ? ` · đã hoàn / chờ hoàn ${formatVnd(p.payment.refundAmount)}` : ""}</p>
              <ol className="mt-2 grid gap-1 text-xs">
                {(p.rounds || []).map((r) => {
                  const flagged = r.status === "scheduled" && r.staleFlaggedAt;
                  return (
                    <li key={r.id} className={`rounded-lg px-2 py-1 ${flagged ? "bg-rose-500/10" : ""}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{flagged && <AlertTriangle className="mr-1 inline size-3 text-rose-400" />}Vòng {r.order}: {r.name} · {ROUND_STATUS[r.status]}{r.outcome ? ` · ${ROUND_OUTCOME[r.outcome]}` : ""}{r.date ? ` · ${r.timeSlot} ${r.date}` : ""}</span>
                      {flagged && (
                        <span className="flex gap-1">
                          <button type="button" className={btn} onClick={() => resolveRound(p, r, "reopen")}><RotateCcw className="size-3" />Mở lại</button>
                          <button type="button" className={btn} onClick={() => resolveRound(p, r, "cancel_round")}><Ban className="size-3" />Huỷ vòng, hoàn {formatVnd(r.shareAmount)}</button>
                        </span>
                      )}
                      </div>
                      <RoundHistory events={r.events} />
                    </li>
                  );
                })}
              </ol>
              {["active", "pending_payment"].includes(p.status) && (
                <button type="button" className={`${btn} mt-2 text-rose-400`} onClick={() => cancelPractice(p)}><Ban className="size-3" />Huỷ gói{p.cancelPreview ? ` (hoàn ${formatVnd(p.cancelPreview.refundAmount)})` : ""}</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {dialog && <ActionDialog {...dialog} onClose={() => setDialog(null)} />}
      <SepayStatementDialog paymentId={statementId} onClose={() => setStatementId("")} />
    </div>
  );
}
