import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import { AlertTriangle, Banknote, Building2, Check, CheckCircle2, Clock, Copy, X, XCircle } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { getInitials } from "../../utils/auth/auth.js";
import { notifyAdminNavCountsChanged } from "../../utils/admin/adminNavCounts.js";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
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
  ActionDialog,
  LIME_TEXT,
  ROSE_TEXT,
  ROW_BORDER,
  ROW_BTN,
  StatCard,
  TEXT_MUTED,
  TEXT_STRONG,
  TONE,
  VIOLET_TEXT,
  copyText,
  fmtDateTime,
} from "../../components/admin/AdminTransferKit.jsx";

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
const isOpen = (r) => r.status === "pending" || isApproved(r);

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

/** Ví lệch (backend `walletIssue`): số dư chờ rút khác tổng yêu cầu đang mở của người đó. */
function walletText(issue) {
  return `Ví lệch: chờ rút ${formatVnd(issue.pendingBalance)}, yêu cầu mở ${formatVnd(issue.openAmount)}`;
}

/** Chặn duyệt / ghi đã chi khi ví không đủ cho khoản này (backend cũng chặn; đây là báo trước khi admin chuyển tiền). */
function walletBlock(row) {
  const issue = row.walletIssue;
  if (!issue || issue.pendingBalance >= row.amount) return "";
  return `${walletText(issue)}. Đối soát ví ở trang Giải ngân & đối soát trước khi xử lý khoản này.`;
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
  const [action, setAction] = useState(null);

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

  /** Gọi API của hộp thoại: lỗi hiện trong hộp thoại, thành công thì đóng, báo và tải lại. */
  const run = async (call, successMessage) => {
    const res = await tryApi(call, { silent: true });
    if (!res.success) return res.error || "Không xử lý được yêu cầu.";
    toast.success(successMessage);
    setAction(null);
    notifyAdminNavCountsChanged();
    await load();
    return "";
  };

  const openApprove = (row) => {
    setAction({
      title: `Duyệt rút ${formatVnd(row.amount)}`,
      description: `Sau khi duyệt, chuyển khoản cho ${recipientOf(row).name} rồi bấm Đã chi để ghi mã giao dịch.`,
      details: <AccountBlock account={row.payoutAccount} />,
      blocked: walletBlock(row),
      confirmLabel: "Duyệt",
      onSubmit: () => run(() => adminApi.approvePayout(row._id), "Đã duyệt. Chuyển khoản xong thì bấm Đã chi."),
    });
  };

  const openPaid = (row) => {
    setAction({
      title: `Chi ${formatVnd(row.amount)}`,
      description: `Chuyển khoản cho ${recipientOf(row).name} trước, rồi nhập mã giao dịch ngân hàng.`,
      details: <AccountBlock account={row.payoutAccount} />,
      warning: "Mỗi mã giao dịch chỉ ghi cho một khoản rút. Kiểm tra đúng số tiền và tài khoản nhận trước khi xác nhận.",
      blocked: walletBlock(row),
      field: { label: "Mã giao dịch ngân hàng", placeholder: "FT…", minLength: 3 },
      confirmLabel: "Xác nhận đã chi",
      onSubmit: (transferRef) => run(() => adminApi.markPayoutPaid(row._id, { transferRef }), `Đã ghi nhận chi ${formatVnd(row.amount)}.`),
    });
  };

  const openReject = (row) => {
    setAction({
      title: `Từ chối ${formatVnd(row.amount)}`,
      description: `Tiền trả lại số dư khả dụng của ${recipientOf(row).name}; họ nhận thông báo kèm lý do.`,
      choices: REJECT_REASONS,
      field: { label: "Ghi chú thêm (tùy chọn)", placeholder: "Chi tiết cho người rút", minLength: 0 },
      confirmLabel: "Từ chối",
      danger: true,
      onSubmit: (note, reason) => run(
        () => adminApi.rejectPayout(row._id, note ? `${reason}. ${note}` : reason),
        "Đã từ chối, tiền trả lại số dư của người rút.",
      ),
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "open" && !isOpen(r)) return false;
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
  const walletIssues = rows.filter((r) => r.walletIssue).length;
  // Yêu cầu đã xong chỉ tải một số dòng gần nhất (`closedLimit` ở backend); thẻ số liệu đếm toàn bộ.
  const closedTotal = filter === "paid" ? s?.paid.count : filter === "rejected" ? s?.rejected.count : null;
  const truncated = !loading && !search.trim() && closedTotal != null && closedTotal > filtered.length;
  const countText = loading
    ? "Đang tải…"
    : truncated ? `${filtered.length} / ${closedTotal} yêu cầu gần nhất` : `${filtered.length} yêu cầu`;

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader title="Rút tiền" subtitle="Duyệt, chuyển khoản rồi ghi mã giao dịch cho yêu cầu rút của cố vấn và công ty." />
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

      {walletIssues > 0 ? (
        <p className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${TONE.alert}`} role="alert">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            {walletIssues} yêu cầu đang mở có số dư chờ rút không khớp ví. Khoản nào ví không đủ sẽ không duyệt hay ghi đã chi được; đối soát ở{" "}
            <Link to="/admin/finance/operations" className="font-semibold underline">Giải ngân & đối soát</Link>.
          </span>
        </p>
      ) : null}

      <AdminListFilterBar countText={countText} showReset={filter !== "open"} onReset={() => setFilter("open")}>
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
                const sub = row.status === "paid"
                  ? `Chi ${fmtDateTime(row.paidAt)}${row.transferRef ? ` · ${row.transferRef}` : ""}`
                  : row.status === "rejected" ? row.rejectReason : `Yêu cầu ${fmtDateTime(row.requestedAt || row.createdAt)}`;
                return (
                  <tr key={row._id} className={ROW_BORDER}>
                    <td className={adminTdCell}>
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-[11px] font-black text-violet-200 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]" aria-hidden>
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
                      {row.walletIssue ? (
                        <p className={`mt-1 flex max-w-[16rem] items-center gap-1 text-xs font-semibold ${ROSE_TEXT}`} title={walletText(row.walletIssue)}>
                          <AlertTriangle size={12} className="shrink-0" aria-hidden />
                          <span className="truncate">{walletText(row.walletIssue)}</span>
                        </p>
                      ) : null}
                    </td>
                    <td className={`${adminTdCell} whitespace-nowrap text-right font-extrabold tabular-nums ${row.status === "paid" ? VIOLET_TEXT : row.status === "rejected" ? TEXT_MUTED : TEXT_STRONG}`}>
                      {row.status === "paid" ? "−" : ""}{formatVnd(row.amount)}
                    </td>
                    <td className={`${adminTdCell} text-right`}>
                      <div className="inline-flex items-center gap-2">
                        {row.status === "pending" && (
                          <button type="button" data-button-surface="none" onClick={() => openApprove(row)} className={ROW_BTN}>
                            <Check size={14} aria-hidden /> Duyệt
                          </button>
                        )}
                        {isApproved(row) && (
                          <button type="button" data-button-surface="none" onClick={() => openPaid(row)} className={ROW_BTN}>
                            <Banknote size={14} aria-hidden /> Đã chi
                          </button>
                        )}
                        {isOpen(row) && (
                          <button
                            type="button"
                            data-button-surface="none"
                            title="Từ chối"
                            aria-label="Từ chối"
                            onClick={() => openReject(row)}
                            className={`inline-flex size-8 items-center justify-center rounded-xl border border-white/10 ${TEXT_MUTED} transition hover:border-rose-400/40 hover:text-rose-400 [html[data-workspace-theme=light]_&]:border-slate-300`}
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

      <ActionDialog action={action} onClose={() => setAction(null)} />
    </div>
  );
}
