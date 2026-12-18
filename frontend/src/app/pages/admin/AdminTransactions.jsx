import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  ExternalLink,
  Hourglass,
  Route,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi, toastApiError, toastApiSuccess } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { getInitials } from "../../utils/auth/auth.js";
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
  TX_KIND_LABELS,
  TX_KIND_OPTIONS,
  TX_PERIOD_OPTIONS,
  TX_STAGE_OPTIONS,
  periodFrom,
  txAmountView,
  txStatusView,
} from "../../utils/admin/transactionDisplay.js";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const PAGE_SIZE = 20;

const KIND_ICONS = {
  booking: Calendar,
  course: BookOpen,
  subscription: Crown,
  learning_path: Route,
  company_practice: Building2,
  payout: Banknote,
};

const STATUS_TONES = {
  ok: `border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`,
  wait: `border-amber-400/40 bg-amber-400/10 text-amber-300 ${LIGHT}:border-amber-300 ${LIGHT}:bg-amber-50 ${LIGHT}:text-amber-800`,
  refund: `border-sky-400/40 bg-sky-400/10 text-sky-300 ${LIGHT}:border-sky-300 ${LIGHT}:bg-sky-50 ${LIGHT}:text-sky-800`,
  held: `border-violet-400/40 bg-violet-500/15 text-violet-200 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`,
  danger: `border-rose-500/30 bg-rose-500/10 text-rose-400 ${LIGHT}:border-rose-300 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-700`,
  muted: `border-white/15 bg-white/5 text-slate-400 ${LIGHT}:border-slate-300 ${LIGHT}:bg-slate-100 ${LIGHT}:text-slate-600`,
};
const AMOUNT_TONES = {
  in: `text-[#93f72b] ${LIGHT}:text-[#3f6212]`,
  out: `text-rose-300 ${LIGHT}:text-rose-700`,
  plain: TEXT_STRONG,
  muted: `text-slate-500 ${LIGHT}:text-slate-400`,
};

function copyRef(ref) {
  void navigator.clipboard.writeText(ref).then(
    () => toastApiSuccess("Đã sao chép mã thanh toán."),
    () => toastApiError("Trình duyệt không cho phép sao chép."),
  );
}

function StatCard({ label, value, hint, icon: Icon, iconTone, active, onClick }) {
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
        <p className={`whitespace-nowrap text-xl font-extrabold tabular-nums tracking-tight ${TEXT_STRONG}`}>{value}</p>
        <p className={`mt-1 text-xs ${TEXT_MUTED}`}>{hint}</p>
      </div>
      <span className={`flex size-10 shrink-0 items-center justify-center self-start rounded-xl border border-white/10 bg-white/[0.05] ${iconTone}`}>
        <Icon size={18} strokeWidth={2.2} aria-hidden />
      </span>
    </button>
  );
}

function PartyCell({ tx }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
          tx.direction === "out"
            ? `bg-rose-500/15 text-rose-300 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-700`
            : `bg-violet-500/20 text-violet-200 ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`
        }`}
        aria-hidden
      >
        {tx.direction === "out" ? <ArrowUpRight size={16} /> : getInitials(tx.party?.name || "?")}
      </span>
      <div className="min-w-0">
        {tx.party?.userId ? (
          <Link to={`/admin/users/${tx.party.userId}`} className={`block truncate font-semibold hover:underline ${TEXT_STRONG}`} title={tx.party.email || tx.party.name}>
            {tx.party.name}
          </Link>
        ) : (
          <p className={`truncate font-semibold ${TEXT_STRONG}`}>{tx.party?.name}</p>
        )}
        <p className={`truncate text-xs ${TEXT_MUTED}`} title={tx.description}>
          {tx.description}
        </p>
      </div>
    </div>
  );
}

export function AdminTransactions() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ transactions: [], total: 0, truncated: false, summary: null });
  const [kind, setKind] = useState("");
  const [stage, setStage] = useState("open");
  const [period, setPeriod] = useState("30");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getTransactions({ kind, stage, q, from: periodFrom(period) }), {
      fallback: "Không tải được giao dịch.",
    });
    if (res.success) setData({ transactions: res.transactions || [], total: res.total || 0, truncated: Boolean(res.truncated), summary: res.summary || null });
    setLoading(false);
  }, [kind, stage, q, period]);

  useEffect(() => {
    setPage(1);
    void load();
  }, [load]);

  const rows = data.transactions;
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageRows = useMemo(() => rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [rows, page]);
  const s = data.summary;

  const quick = (nextKind, nextStage) => {
    const same = kind === nextKind && stage === nextStage;
    setKind(same ? "" : nextKind);
    setStage(same ? "open" : nextStage);
  };
  const isFiltered = kind !== "" || stage !== "open" || period !== "30";
  const periodLabel = TX_PERIOD_OPTIONS.find((o) => o.id === period)?.label.toLowerCase() || "";

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader
          kicker="Tài chính"
          title="Giao dịch"
          subtitle="Mọi khoản tiền vào (người dùng thanh toán) và tiền ra (rút tiền). Việc còn treo luôn hiện dù chọn khoảng thời gian nào. Bấm thẻ số liệu để lọc nhanh."
        />
        <AdminPageToolbar
          loading={loading}
          onRefresh={() => void load()}
          searchTerm={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tên, email, mã thanh toán…"
        />
      </motion.div>

      <div className={adminStatGrid4}>
        <StatCard
          label="Đã nhận"
          value={formatVnd(s?.received.amount ?? 0)}
          hint={`${s?.received.count ?? 0} khoản tiền vào · ${periodLabel || "mọi thời gian"}`}
          icon={ArrowDownLeft}
          iconTone="text-[#93f72b]"
          active={kind === "" && stage === "done"}
          onClick={() => quick("", "done")}
        />
        <StatCard
          label="Chờ chuyển khoản"
          value={String(s?.awaitingTransfer.count ?? 0)}
          hint={`${formatVnd(s?.awaitingTransfer.amount ?? 0)} chưa về tài khoản`}
          icon={Hourglass}
          iconTone="text-amber-300"
          active={kind === "" && stage === "waiting"}
          onClick={() => quick("", "waiting")}
        />
        <StatCard
          label="Hoàn tiền"
          value={String(s?.refunds.count ?? 0)}
          hint={s?.refunds.pending ? `${s.refunds.pending} khoản chờ chuyển trả` : `Đã hoàn ${formatVnd(s?.refunds.amount ?? 0)}`}
          icon={RotateCcw}
          iconTone="text-sky-300"
          active={kind === "" && stage === "refund"}
          onClick={() => quick("", "refund")}
        />
        <StatCard
          label="Rút tiền chờ chi"
          value={String(s?.payoutWaiting.count ?? 0)}
          hint={`${formatVnd(s?.payoutWaiting.amount ?? 0)} · đã chi ${formatVnd(s?.paidOut.amount ?? 0)}`}
          icon={Wallet}
          iconTone="text-rose-300"
          active={kind === "payout" && stage === "waiting"}
          onClick={() => quick("payout", "waiting")}
        />
      </div>

      {s?.held.count ? (
        <button
          type="button"
          data-button-surface="none"
          onClick={() => quick("", "held")}
          className={`w-full rounded-xl border px-4 py-3 text-left text-sm ${STATUS_TONES.held}`}
        >
          <strong>{s.held.count} khoản đang tạm giữ</strong> ({formatVnd(s.held.amount)}) vì tài khoản người trả bị khóa. Bấm để xem.
        </button>
      ) : null}

      <AdminListFilterBar
        countText={
          loading
            ? "Đang tải…"
            : `${data.total} giao dịch${data.truncated ? ` (hiển thị ${rows.length} mới nhất)` : ""}`
        }
        showReset={isFiltered}
        onReset={() => {
          setKind("");
          setStage("open");
          setPeriod("30");
        }}
      >
        <AdminFilterSelect id="tx-kind" label="Loại" value={kind} options={TX_KIND_OPTIONS} onChange={setKind} />
        <AdminFilterSelect id="tx-stage" label="Trạng thái" value={stage} options={TX_STAGE_OPTIONS} onChange={setStage} />
        <AdminFilterSelect id="tx-period" label="Thời gian" value={period} options={TX_PERIOD_OPTIONS} onChange={setPeriod} />
      </AdminListFilterBar>

      <div className={adminGlassTable}>
        <div className="max-w-full overflow-x-auto">
          <table className="w-full min-w-[56rem] border-collapse text-left">
            <thead>
              <tr className={`border-b border-white/10 ${LIGHT}:border-slate-200`}>
                <th className={`${adminThCell} w-[11rem]`}>Thời gian</th>
                <th className={adminThCell}>Người · nội dung</th>
                <th className={`${adminThCell} w-[11.5rem]`}>Loại</th>
                <th className={`${adminThCell} w-[12rem]`}>Trạng thái</th>
                <th className={`${adminThCell} w-[10rem] text-right`}>Số tiền</th>
                <th className={`${adminThCell} w-[4rem]`}>
                  <span className="sr-only">Mở</span>
                </th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-white/5 ${LIGHT}:divide-slate-100`}>
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-20 text-center">
                    <div className="admin-orbital-loader mx-auto" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`py-16 text-center text-sm ${TEXT_MUTED}`}>
                    Không có giao dịch phù hợp. {isFiltered ? "Thử đổi bộ lọc hoặc chọn “Mọi thời gian”." : ""}
                  </td>
                </tr>
              ) : (
                pageRows.map((tx) => {
                  const st = txStatusView(tx);
                  const amt = txAmountView(tx);
                  const KindIcon = KIND_ICONS[tx.kind] || Wallet;
                  const when = new Date(tx.at);
                  return (
                    <tr key={`${tx.direction}-${tx.id}`} className={`transition-colors hover:bg-white/[0.03] ${LIGHT}:hover:bg-violet-50/50`}>
                      <td className={`${adminTdCell} whitespace-nowrap`}>
                        <p className={TEXT_STRONG}>{when.toLocaleDateString("vi-VN")}</p>
                        <p className={`text-xs ${TEXT_MUTED}`}>{when.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</p>
                      </td>
                      <td className={`${adminTdCell} max-w-0`}>
                        <PartyCell tx={tx} />
                        {tx.paymentRef ? (
                          <button
                            type="button"
                            data-button-surface="none"
                            onClick={() => copyRef(tx.paymentRef)}
                            title="Sao chép mã thanh toán"
                            className={`ml-12 mt-1 inline-flex max-w-full items-center gap-1 truncate font-mono text-[11px] text-violet-300 hover:underline ${LIGHT}:text-violet-700`}
                          >
                            {tx.paymentRef} <Copy size={11} aria-hidden />
                          </button>
                        ) : null}
                      </td>
                      <td className={adminTdCell}>
                        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold ${TEXT_MUTED}`}>
                          <KindIcon size={14} aria-hidden /> {TX_KIND_LABELS[tx.kind] || tx.kind}
                        </span>
                      </td>
                      <td className={adminTdCell}>
                        <StatusPill label={st.label} toneClass={STATUS_TONES[st.tone]} />
                        {st.sub ? <p className={`mt-1 line-clamp-2 text-[11px] ${TEXT_MUTED}`} title={st.sub}>{st.sub}</p> : null}
                      </td>
                      <td className={`${adminTdCell} whitespace-nowrap text-right text-base font-extrabold tabular-nums ${AMOUNT_TONES[amt.tone]}`}>
                        {amt.text}
                      </td>
                      <td className={`${adminTdCell} text-right`}>
                        {tx.detailTo ? (
                          <Link
                            to={tx.detailTo}
                            title="Mở trang xử lý"
                            aria-label="Mở trang xử lý"
                            className={`inline-flex size-8 items-center justify-center rounded-lg border border-white/15 text-slate-300 transition hover:bg-white/10 hover:text-white ${LIGHT}:border-[#ddd3f5] ${LIGHT}:text-[#6d28d9] ${LIGHT}:hover:bg-[#efe9fc]`}
                          >
                            <ExternalLink size={14} aria-hidden />
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {rows.length > PAGE_SIZE ? (
          <div className={`flex items-center justify-between gap-3 border-t border-white/10 px-6 py-3 text-xs ${TEXT_MUTED} ${LIGHT}:border-slate-200`}>
            <span>
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, rows.length)} / {rows.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                aria-label="Trang trước"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-white/15 disabled:opacity-40"
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              <span className={`font-bold ${TEXT_STRONG}`}>
                {page} / {pageCount}
              </span>
              <button
                type="button"
                disabled={page >= pageCount}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Trang sau"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-white/15 disabled:opacity-40"
              >
                <ChevronRight size={16} aria-hidden />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
