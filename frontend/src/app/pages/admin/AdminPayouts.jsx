import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Banknote, Building2, Check, CheckCircle2, Clock, Copy, X, XCircle } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { getInitials } from "../../utils/auth/auth.js";
import { notifyAdminNavCountsChanged } from "../../utils/admin/adminNavCounts.js";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { AppSelect } from "../../components/ui/AppSelect";
import {
  AdminPageHeader,
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid4,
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
const INPUT = `mt-2 block w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white outline-none focus:border-violet-500/50 ${LIGHT}:border-slate-300 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`;
const DIALOG = `border border-white/10 bg-[#0d061a] text-white shadow-2xl backdrop-blur-2xl sm:max-w-md ${LIGHT}:border-slate-200 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`;
const BTN_LIME = "rounded-xl border border-[#7fd925] bg-[#93f72b] px-5 py-2 text-sm font-bold text-[#131f00] transition hover:bg-[#a8ff4e] disabled:opacity-50";
const BTN_GHOST = `rounded-xl border border-white/10 px-4 py-2 text-sm font-semibold ${TEXT_MUTED} transition hover:bg-white/5 disabled:opacity-50 ${LIGHT}:border-slate-300`;

const TONE = {
  wait: `border-violet-400/40 bg-violet-500/15 text-violet-200 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`,
  ok: `border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`,
  muted: `border-white/15 bg-white/5 text-slate-400 ${LIGHT}:border-slate-300 ${LIGHT}:bg-slate-100 ${LIGHT}:text-slate-600`,
};
const STATUS = {
  pending: { label: "Chờ duyệt", icon: Clock, tone: TONE.wait },
  approved: { label: "Chờ chuyển khoản", icon: Banknote, tone: TONE.wait },
  processing: { label: "Chờ chuyển khoản", icon: Banknote, tone: TONE.wait },
  paid: { label: "Đã chi", icon: CheckCircle2, tone: TONE.ok },
  rejected: { label: "Từ chối", icon: XCircle, tone: TONE.muted },
};

const FILTERS = [
  { id: "open", label: "Cần xử lý" },
  { id: "pending", label: "Chờ duyệt" },
  { id: "approved", label: "Chờ chuyển khoản" },
  { id: "paid", label: "Đã chi" },
  { id: "rejected", label: "Từ chối" },
  { id: "all", label: "Tất cả" },
];

const REJECT_REASONS = [
  "Thông tin tài khoản nhận tiền không khớp hồ sơ",
  "Số tài khoản hoặc ngân hàng không hợp lệ",
  "Chuyển khoản bị ngân hàng trả lại",
  "Cần kiểm tra rủi ro bổ sung",
  "Yêu cầu trùng với lệnh trước",
  "Lý do khác",
];

const isApproved = (r) => r.status === "approved" || r.status === "processing";
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "");

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error("Không sao chép được.");
  }
}

function recipientOf(row) {
  if (row.recipientType === "company") {
    return { name: row.companyId?.name || "Công ty", kind: "Công ty", to: row.companyId?._id ? `/admin/companies/${row.companyId._id}` : null };
  }
  return {
    name: row.mentorId?.name || row.mentorId?.userId?.name || "Cố vấn",
    kind: "Cố vấn",
    to: row.mentorId?._id ? `/admin/mentors/${row.mentorId._id}` : null,
  };
}

function StatCard({ label, value, hint, icon: Icon, tone, active, onClick }) {
  return (
    <button
      type="button"
      data-button-surface="none"
      onClick={onClick}
      aria-pressed={active}
      className={`glass-card flex w-full items-start justify-between gap-2 rounded-2xl border bg-white/[0.03] p-5 text-left shadow-xl backdrop-blur-md transition-all hover:border-violet-500/40 ${
        active ? `border-[#93f72b]/60 ring-1 ring-[#93f72b]/40 ${LIGHT}:border-[#8037f4] ${LIGHT}:ring-[#8037f4]/30` : "border-white/10"
      }`}
    >
      <div className="min-w-0">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className={`text-xl font-extrabold tabular-nums tracking-tight ${TEXT_STRONG}`}>{value}</p>
        <p className={`mt-1 text-xs ${TEXT_MUTED}`}>{hint}</p>
      </div>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] ${tone}`}>
        <Icon size={18} strokeWidth={2.2} aria-hidden />
      </span>
    </button>
  );
}

function AccountBlock({ account }) {
  const bank = String(account?.bankName || "").trim();
  const number = String(account?.accountNumber || "").trim();
  const holder = String(account?.accountName || "").trim();
  return (
    <div className="min-w-0">
      <p className={`truncate text-sm font-semibold ${TEXT_STRONG}`}>{bank || "—"}</p>
      {number ? (
        <button
          type="button"
          data-button-surface="none"
          title="Sao chép số tài khoản"
          onClick={() => void copyText(number, "Đã sao chép số tài khoản.")}
          className={`group inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${TEXT_STRONG} hover:underline`}
        >
          {number}
          <Copy size={12} className={`opacity-60 group-hover:opacity-100 ${VIOLET_TEXT}`} aria-hidden />
        </button>
      ) : null}
      {holder ? <p className={`truncate text-xs ${TEXT_MUTED}`}>{holder}</p> : null}
    </div>
  );
}

export function AdminPayouts() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [filter, setFilter] = useState("open");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");
  const [payDialog, setPayDialog] = useState(null);
  const [transferRef, setTransferRef] = useState("");
  const [rejectDialog, setRejectDialog] = useState(null);
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0]);
  const [rejectNote, setRejectNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getPayouts(), { fallback: "Không tải được danh sách rút tiền." });
    if (res.success) {
      setRows(res.payouts || []);
      setSummary(res.summary || null);
    }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const afterChange = async () => {
    notifyAdminNavCountsChanged();
    await load();
  };

  const approve = async (row) => {
    setBusyId(row._id);
    const res = await tryApi(() => adminApi.approvePayout(row._id), {
      fallback: "Không duyệt được yêu cầu.",
      successMessage: "Đã duyệt. Chuyển khoản xong thì bấm Đã chi.",
    });
    setBusyId("");
    if (res.success) await afterChange();
  };

  const confirmPaid = async () => {
    const row = payDialog;
    setBusyId(row._id);
    const res = await tryApi(() => adminApi.markPayoutPaid(row._id, { transferRef: transferRef.trim() }), {
      fallback: "Không ghi nhận được đã chi.",
      successMessage: `Đã ghi nhận chi ${formatVnd(row.amount)}.`,
    });
    setBusyId("");
    if (!res.success) return;
    setPayDialog(null);
    await afterChange();
  };

  const confirmReject = async () => {
    const row = rejectDialog;
    const note = rejectNote.trim();
    const reason = note ? `${rejectReason}. ${note}` : rejectReason;
    setBusyId(row._id);
    const res = await tryApi(() => adminApi.rejectPayout(row._id, reason), {
      fallback: "Không từ chối được yêu cầu.",
      successMessage: "Đã từ chối, tiền trả lại số dư của người rút.",
    });
    setBusyId("");
    if (!res.success) return;
    setRejectDialog(null);
    await afterChange();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "open" && !(r.status === "pending" || isApproved(r))) return false;
      if (filter === "approved" && !isApproved(r)) return false;
      if (!["open", "approved", "all"].includes(filter) && r.status !== filter) return false;
      if (!q) return true;
      const who = recipientOf(r).name.toLowerCase();
      const acc = r.payoutAccount || {};
      return [who, acc.bankName, acc.accountNumber, acc.accountName, r.transferRef].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [rows, filter, search]);

  const s = summary;
  const quick = (next) => setFilter(filter === next ? "open" : next);

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader kicker="Tài chính" title="Rút tiền" />
        <AdminPageToolbar
          loading={loading}
          onRefresh={() => void load()}
          searchTerm={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tên, ngân hàng, số tài khoản…"
        />
      </motion.div>

      <div className={adminStatGrid4}>
        <StatCard label="Chờ duyệt" value={String(s?.pending.count ?? 0)} hint={formatVnd(s?.pending.amount ?? 0)} icon={Clock} tone={VIOLET_TEXT} active={filter === "pending"} onClick={() => quick("pending")} />
        <StatCard label="Chờ chuyển khoản" value={String(s?.approved.count ?? 0)} hint={formatVnd(s?.approved.amount ?? 0)} icon={Banknote} tone={VIOLET_TEXT} active={filter === "approved"} onClick={() => quick("approved")} />
        <StatCard label="Đã chi" value={formatVnd(s?.paid.amount ?? 0)} hint={`${s?.paid.count ?? 0} khoản`} icon={CheckCircle2} tone={LIME_TEXT} active={filter === "paid"} onClick={() => quick("paid")} />
        <StatCard label="Từ chối" value={String(s?.rejected.count ?? 0)} hint={formatVnd(s?.rejected.amount ?? 0)} icon={XCircle} tone={TEXT_MUTED} active={filter === "rejected"} onClick={() => quick("rejected")} />
      </div>

      <AdminListFilterBar
        countText={loading ? "Đang tải…" : `${filtered.length} yêu cầu`}
        showReset={filter !== "open"}
        onReset={() => setFilter("open")}
      >
        <AdminFilterSelect id="payout-status-filter" label="Trạng thái" value={filter} options={FILTERS} onChange={setFilter} />
      </AdminListFilterBar>

      <div className={adminGlassTable}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr>
                <th className={adminThCell}>Người nhận</th>
                <th className={adminThCell}>Tài khoản nhận</th>
                <th className={adminThCell}>Trạng thái</th>
                <th className={`${adminThCell} text-right`}>Số tiền</th>
                <th className={`${adminThCell} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filtered.length === 0 && (
                <tr><td colSpan={5} className={`${adminTdCell} py-10 text-center ${TEXT_MUTED}`}>Không có yêu cầu phù hợp.</td></tr>
              )}
              {filtered.map((row) => {
                const who = recipientOf(row);
                const st = STATUS[row.status] || { label: row.status, icon: Clock, tone: TONE.muted };
                const busy = busyId === row._id;
                const sub = row.status === "paid"
                  ? `Chi ${fmtDateTime(row.paidAt)}${row.transferRef ? ` · ${row.transferRef}` : ""}`
                  : row.status === "rejected" ? row.rejectReason : `Yêu cầu ${fmtDateTime(row.requestedAt || row.createdAt)}`;
                return (
                  <tr key={row._id} className="border-t border-white/5 [html[data-workspace-theme=light]_&]:border-slate-100">
                    <td className={adminTdCell}>
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-[11px] font-black text-violet-200 ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`} aria-hidden>
                          {row.recipientType === "company" ? <Building2 size={15} /> : getInitials(who.name)}
                        </span>
                        <div className="min-w-0">
                          {who.to ? (
                            <Link to={who.to} className={`block truncate font-semibold hover:underline ${TEXT_STRONG}`}>{who.name}</Link>
                          ) : (
                            <p className={`truncate font-semibold ${TEXT_STRONG}`}>{who.name}</p>
                          )}
                          <p className={`truncate text-xs ${TEXT_MUTED}`} title={row.adminReason || ""}>
                            {who.kind}{row.createdByAdmin ? ` · Admin tạo${row.createdByAdmin.name ? ` (${row.createdByAdmin.name})` : ""}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={adminTdCell}><AccountBlock account={row.payoutAccount} /></td>
                    <td className={adminTdCell}>
                      <StatusPill icon={st.icon} label={st.label} toneClass={st.tone} />
                      {sub ? <p className={`mt-1 max-w-[16rem] truncate text-xs ${TEXT_MUTED}`} title={sub}>{sub}</p> : null}
                    </td>
                    <td className={`${adminTdCell} whitespace-nowrap text-right font-extrabold tabular-nums ${row.status === "paid" ? VIOLET_TEXT : row.status === "rejected" ? TEXT_MUTED : TEXT_STRONG}`}>
                      {row.status === "paid" ? "−" : ""}{formatVnd(row.amount)}
                    </td>
                    <td className={`${adminTdCell} text-right`}>
                      <div className="inline-flex items-center gap-2">
                        {row.status === "pending" && (
                          <button type="button" data-button-surface="none" disabled={busy} onClick={() => void approve(row)} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50">
                            <Check size={14} aria-hidden /> Duyệt
                          </button>
                        )}
                        {isApproved(row) && (
                          <button type="button" data-button-surface="none" disabled={busy} onClick={() => { setPayDialog(row); setTransferRef(""); }} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50">
                            <Banknote size={14} aria-hidden /> Đã chi
                          </button>
                        )}
                        {(row.status === "pending" || isApproved(row)) && (
                          <button
                            type="button"
                            data-button-surface="none"
                            disabled={busy}
                            title="Từ chối"
                            aria-label="Từ chối"
                            onClick={() => { setRejectDialog(row); setRejectReason(REJECT_REASONS[0]); setRejectNote(""); }}
                            className={`inline-flex size-8 items-center justify-center rounded-xl border border-white/10 ${TEXT_MUTED} transition hover:bg-white/5 disabled:opacity-50 ${LIGHT}:border-slate-300`}
                          >
                            <X size={15} aria-hidden />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={Boolean(payDialog)} onOpenChange={(open) => !open && !busyId && setPayDialog(null)}>
        <DialogContent className={DIALOG}>
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold">Chi {formatVnd(payDialog?.amount ?? 0)}</DialogTitle>
            <DialogDescription className={`text-xs ${TEXT_MUTED}`}>
              Chuyển khoản cho {payDialog ? recipientOf(payDialog).name : ""} trước, rồi nhập mã giao dịch.
            </DialogDescription>
          </DialogHeader>
          <div className={`rounded-xl border border-white/10 bg-white/[0.04] p-3 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50`}>
            <AccountBlock account={payDialog?.payoutAccount} />
          </div>
          <label className={`block text-xs font-medium ${TEXT_MUTED}`}>
            Mã giao dịch ngân hàng
            <input value={transferRef} onChange={(e) => setTransferRef(e.target.value)} placeholder="FT…" className={INPUT} />
          </label>
          <DialogFooter className="gap-2 sm:gap-2">
            <button type="button" data-button-surface="none" disabled={Boolean(busyId)} onClick={() => setPayDialog(null)} className={BTN_GHOST}>Hủy</button>
            <button type="button" data-button-surface="none" disabled={Boolean(busyId) || transferRef.trim().length < 3} onClick={() => void confirmPaid()} className={BTN_LIME}>
              Xác nhận đã chi
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(rejectDialog)} onOpenChange={(open) => !open && !busyId && setRejectDialog(null)}>
        <DialogContent className={DIALOG}>
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold">Từ chối {formatVnd(rejectDialog?.amount ?? 0)}</DialogTitle>
            <DialogDescription className={`text-xs ${TEXT_MUTED}`}>
              Tiền trả lại số dư khả dụng của {rejectDialog ? recipientOf(rejectDialog).name : ""}; họ nhận được lý do.
            </DialogDescription>
          </DialogHeader>
          <AppSelect
            size="md"
            value={rejectReason}
            onValueChange={setRejectReason}
            options={REJECT_REASONS.map((r) => ({ value: r, label: r }))}
          />
          <textarea value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} rows={3} placeholder="Ghi chú thêm (tùy chọn)" className={INPUT} />
          <DialogFooter className="gap-2 sm:gap-2">
            <button type="button" data-button-surface="none" disabled={Boolean(busyId)} onClick={() => setRejectDialog(null)} className={BTN_GHOST}>Hủy</button>
            <button
              type="button"
              data-button-surface="none"
              disabled={Boolean(busyId)}
              onClick={() => void confirmReject()}
              className={`rounded-xl border border-violet-400/50 bg-violet-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-violet-500 disabled:opacity-50`}
            >
              Từ chối
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
