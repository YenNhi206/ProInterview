import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Lock, Scale, Unlock } from "lucide-react";
import { financeRequest } from "../../api/financeOperationsApi.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { TX_KIND_LABELS } from "../../utils/admin/transactionDisplay.js";
import { RefreshIconButton } from "../../components/shared/RefreshIconButton.jsx";
import {
  AdminPageHeader,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid3,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog.jsx";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const VIOLET_TEXT = `text-violet-300 ${LIGHT}:text-[#6d28d9]`;
const LIME_TEXT = `text-[#93f72b] ${LIGHT}:text-[#3f6212]`;
const PANEL = `rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-xl backdrop-blur-md ${LIGHT}:border-slate-200 ${LIGHT}:bg-white`;
const INPUT = `mt-2 block w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white outline-none focus:border-violet-500/50 ${LIGHT}:border-slate-300 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`;

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "");

/** Đường dẫn tới hồ sơ chủ ví: cố vấn hoặc công ty. */
const ownerLink = (m) => (m.ownerType === "company" ? `/admin/companies/${m.companyId}` : `/admin/mentors/${m.mentorId}`);

function StatCard({ label, value, icon: Icon, tone }) {
  return (
    <div className={`${PANEL} flex items-start justify-between gap-2`}>
      <div className="min-w-0">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className={`text-xl font-extrabold tabular-nums tracking-tight ${TEXT_STRONG}`}>{value}</p>
      </div>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] ${tone}`}>
        <Icon size={18} strokeWidth={2.2} aria-hidden />
      </span>
    </div>
  );
}

function MismatchRow({ m, wallet }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-3 first:border-t-0 first:pt-0 [html[data-workspace-theme=light]_&]:border-slate-200">
      <div className="min-w-0">
        <Link to={ownerLink(m)} className={`font-semibold hover:underline ${TEXT_STRONG}`}>{m.name || "Không tên"}</Link>
        <p className={`text-xs ${TEXT_MUTED}`}>
          {m.ownerType === "company" ? "Công ty" : "Cố vấn"} · {wallet}
        </p>
      </div>
      <div className="text-right text-xs tabular-nums">
        <p className={TEXT_MUTED}>Ví {formatVnd(m.actual)} · Đúng ra {formatVnd(m.expected)}</p>
        <p className={`font-bold ${VIOLET_TEXT}`}>Lệch {m.diff > 0 ? "+" : ""}{formatVnd(m.diff)}</p>
      </div>
    </li>
  );
}

export function AdminFinanceOperations() {
  const [report, setReport] = useState(null);
  const [held, setHeld] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refund, setRefund] = useState(null);
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [refundError, setRefundError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [r, h] = await Promise.all([
        financeRequest("/api/admin/finance/reconciliation"),
        financeRequest(`/api/admin/payments/held?page=${page}`),
      ]);
      setReport(r.report);
      setHeld(h);
      // Hoàn khoản cuối của trang cuối thì lùi về trang còn dữ liệu.
      const lastPage = h.pagination?.totalPages || 1;
      if (page > lastPage) setPage(lastPage);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => { void load(); }, [load]);

  const release = async () => {
    setBusy(true);
    try {
      const { result } = await financeRequest("/api/admin/finance/release-earnings", "POST", {});
      const extra = [result.heldCount && `${result.heldCount} khoản giữ lại`, result.failedCount && `${result.failedCount} khoản lỗi`].filter(Boolean).join(", ");
      toast.success(result.releasedCount ? `Đã giải phóng ${result.releasedCount} khoản${extra ? `; ${extra}` : ""}.` : `Không có khoản nào đủ hạn${extra ? ` (${extra})` : ""}.`);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openRefund = (p) => { setRefund(p); setReference(""); setReason(""); setRefundError(""); };
  const confirmRefund = async () => {
    setBusy(true);
    setRefundError("");
    try {
      const res = await financeRequest(`/api/admin/payments/${refund._id}/refund-held`, "PATCH", {
        transferRef: reference.trim(), reason: reason.trim(), amount: refund.receivedAmount ?? refund.amount,
      });
      setRefund(null);
      toast.success(`Đã ghi nhận hoàn ${formatVnd(res.refundedAmount ?? refund.receivedAmount ?? refund.amount)}.`);
      await load();
    } catch (err) {
      setRefundError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const walletRows = report ? [
    ...(report.mismatches || []).map((m) => ({ m, wallet: "Tiền đang giữ" })),
    ...(report.payoutMismatches || []).map((m) => ({ m, wallet: "Tiền chờ rút" })),
  ] : [];
  const suspended = report?.alerts?.suspendedMentorsWithBalance || [];
  const heldRows = held?.payments || [];
  const totalPages = held?.pagination?.totalPages || 1;

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader kicker="Tài chính" title="Giải ngân & đối soát" subtitle="Thu nhập được giữ 7 ngày (gói luyện công ty 3 ngày) rồi mới chuyển sang số dư rút được." />
        <div className="flex items-center gap-2">
          <RefreshIconButton onClick={() => void load()} loading={loading} />
          <button
            type="button"
            data-button-surface="none"
            disabled={busy}
            onClick={() => void release()}
            className="rounded-xl border border-[#7fd925] bg-[#93f72b] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#131f00] transition hover:bg-[#a8ff4e] disabled:opacity-50"
          >
            Giải phóng khoản đủ hạn
          </button>
        </div>
      </motion.div>

      {loadError && (
        <p role="alert" className={`rounded-xl border border-violet-500/40 bg-violet-500/10 p-4 text-sm font-semibold ${VIOLET_TEXT}`}>{loadError}</p>
      )}

      <div className={adminStatGrid3}>
        <StatCard label="Ví lệch" value={report ? walletRows.length : "—"} icon={Scale} tone={walletRows.length ? VIOLET_TEXT : LIME_TEXT} />
        <StatCard label="Giải phóng lỗi > 24 giờ" value={report ? report.alerts?.staleFailedClearances || 0 : "—"} icon={AlertTriangle} tone={report?.alerts?.staleFailedClearances ? VIOLET_TEXT : LIME_TEXT} />
        <StatCard label="Tiền tạm giữ" value={held ? held.pagination?.total ?? heldRows.length : "—"} icon={Lock} tone={heldRows.length ? VIOLET_TEXT : LIME_TEXT} />
      </div>

      <section className={PANEL}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className={`text-base font-black ${TEXT_STRONG}`}>Đối chiếu ví</h2>
          {report && <p className={`text-xs ${TEXT_MUTED}`}>{report.checked} cố vấn · {report.checkedCompanies || 0} công ty</p>}
        </div>
        {!report && <p className={`text-sm ${TEXT_MUTED}`}>Đang tải…</p>}
        {report && walletRows.length === 0 && (
          <p className={`flex items-center gap-2 text-sm font-semibold ${LIME_TEXT}`}><CheckCircle2 size={16} aria-hidden /> Mọi ví đều khớp.</p>
        )}
        {walletRows.length > 0 && (
          <ul>{walletRows.map(({ m, wallet }) => <MismatchRow key={`${wallet}-${m.ownerType}-${m.mentorId || m.companyId}`} m={m} wallet={wallet} />)}</ul>
        )}
        {suspended.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-white/10 pt-4 [html[data-workspace-theme=light]_&]:border-slate-200">
            <p className={`text-xs font-bold uppercase tracking-wider ${TEXT_MUTED}`}>Cố vấn ngừng hoạt động còn số dư</p>
            {suspended.map((m) => (
              <Link key={m.mentorId} to={`/admin/mentors/${m.mentorId}`} className={`flex items-center justify-between gap-3 text-sm hover:underline ${TEXT_STRONG}`}>
                <span className="truncate">{m.name || "Cố vấn"}</span>
                <span className={`font-bold tabular-nums ${VIOLET_TEXT}`}>{formatVnd(m.availableBalance)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className={`flex items-center gap-2 text-base font-black ${TEXT_STRONG}`}><Lock size={16} className={VIOLET_TEXT} aria-hidden /> Tiền nhận khi tài khoản bị khóa</h2>
        <div className={adminGlassTable}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr>
                  <th className={adminThCell}>Người chuyển</th>
                  <th className={adminThCell}>Thời gian</th>
                  <th className={`${adminThCell} text-right`}>Đã nhận</th>
                  <th className={adminThCell} />
                </tr>
              </thead>
              <tbody>
                {held && heldRows.length === 0 && (
                  <tr><td colSpan={4} className={`${adminTdCell} py-8 text-center ${TEXT_MUTED}`}>Không có khoản nào.</td></tr>
                )}
                {heldRows.map((p) => (
                  <tr key={p._id} className="border-t border-white/5 [html[data-workspace-theme=light]_&]:border-slate-100">
                    <td className={adminTdCell}>
                      {p.userId?._id ? (
                        <Link to={`/admin/users/${p.userId._id}`} className={`font-semibold hover:underline ${TEXT_STRONG}`}>{p.userId.name || "Người dùng"}</Link>
                      ) : (
                        <span className={`font-semibold ${TEXT_STRONG}`}>Tài khoản đã đóng</span>
                      )}
                      <p className={`text-xs ${TEXT_MUTED}`} title={p.heldReason || ""}>
                        {TX_KIND_LABELS[p.type] || p.type}{p.groupSize > 1 ? ` · ${p.groupSize} khoản cùng lần chuyển` : ""}
                      </p>
                    </td>
                    <td className={`${adminTdCell} text-xs ${TEXT_MUTED}`}>{fmtDateTime(p.heldAt)}</td>
                    <td className={`${adminTdCell} text-right font-bold tabular-nums ${TEXT_STRONG}`}>{formatVnd(p.receivedAmount ?? p.amount)}</td>
                    <td className={`${adminTdCell} text-right`}>
                      <button
                        type="button"
                        data-button-surface="none"
                        onClick={() => openRefund(p)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-500/15 px-3 py-1.5 text-xs font-bold ${VIOLET_TEXT} transition hover:bg-violet-500/25 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc]`}
                      >
                        <Unlock size={13} aria-hidden /> Ghi nhận hoàn
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        {totalPages > 1 && (
          <div className={`flex items-center justify-end gap-3 text-xs ${TEXT_MUTED}`}>
            <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-white/10 px-3 py-1.5 disabled:opacity-40">Trước</button>
            <span>{page}/{totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="rounded-lg border border-white/10 px-3 py-1.5 disabled:opacity-40">Sau</button>
          </div>
        )}
      </section>

      <Dialog open={Boolean(refund)} onOpenChange={(open) => !open && !busy && setRefund(null)}>
        <DialogContent className={`border border-white/10 bg-[#0d061a] text-white shadow-2xl backdrop-blur-2xl sm:max-w-md ${LIGHT}:border-slate-200 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`}>
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold">Hoàn {formatVnd(refund?.receivedAmount ?? refund?.amount ?? 0)}</DialogTitle>
            <DialogDescription className={`text-xs ${TEXT_MUTED}`}>
              Chỉ xác nhận sau khi đã chuyển khoản trả {refund?.userId?.name || "người chuyển"}.
              {refund?.groupSize > 1 ? ` Áp dụng cho cả ${refund.groupSize} khoản của lần chuyển này.` : ""}
            </DialogDescription>
          </DialogHeader>
          <label className={`block text-xs font-medium ${TEXT_MUTED}`}>
            Mã giao dịch hoàn
            <input value={reference} onChange={(e) => setReference(e.target.value)} className={INPUT} />
          </label>
          <label className={`block text-xs font-medium ${TEXT_MUTED}`}>
            Ghi chú
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={INPUT} />
          </label>
          {refundError && <p role="alert" className={`text-xs font-semibold ${VIOLET_TEXT}`}>{refundError}</p>}
          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              data-button-surface="none"
              disabled={busy}
              onClick={() => setRefund(null)}
              className={`rounded-xl border border-white/10 px-4 py-2 text-sm font-semibold ${TEXT_MUTED} transition hover:bg-white/5 ${LIGHT}:border-slate-300`}
            >
              Hủy
            </button>
            <button
              type="button"
              data-button-surface="none"
              disabled={busy || reference.trim().length < 3 || reason.trim().length < 3}
              onClick={() => void confirmRefund()}
              className="rounded-xl border border-[#7fd925] bg-[#93f72b] px-5 py-2 text-sm font-bold uppercase tracking-wide text-[#131f00] transition hover:bg-[#a8ff4e] disabled:opacity-50"
            >
              Đã chuyển hoàn
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
