import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  AlarmClock,
  ArrowRight,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  CircleAlert,
  GraduationCap,
  LifeBuoy,
  Lock,
  RotateCcw,
  Scale,
  Send,
  UserPlus,
  Users,
} from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { getUser } from "../../utils/auth/auth.js";
import { AppSelect } from "../../components/ui/AppSelect.jsx";
import { RefreshIconButton } from "../../components/shared/RefreshIconButton.jsx";
import { AdminPageHeader, adminHeaderRow, adminPageWrap } from "../../components/admin/AdminPageShell.jsx";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const VIOLET_TEXT = `text-violet-300 ${LIGHT}:text-[#6d28d9]`;
const LIME_TEXT = `text-[#93f72b] ${LIGHT}:text-[#3f6212]`;
const PANEL = `rounded-2xl border border-white/10 bg-white/[0.03] shadow-xl backdrop-blur-md ${LIGHT}:border-slate-200 ${LIGHT}:bg-white`;

const MONTHS = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1).padStart(2, "0"), label: `Tháng ${i + 1}` }));

/**
 * Việc đang chờ admin, theo thứ tự ưu tiên (tiền của người dùng trước).
 * `value(todo)` trả về { count, hint }; count = 0 thì thẻ mờ đi.
 */
const TODO_ITEMS = [
  { key: "refunds", label: "Hoàn tiền chờ chuyển", icon: RotateCcw, to: "/admin/transactions", value: (t) => ({ count: t.refunds.count, hint: formatVnd(t.refunds.amount) }) },
  { key: "submittedTransfers", label: "Đã báo chuyển, chưa khớp", icon: Send, to: "/admin/transactions", value: (t) => ({ count: t.submittedTransfers.count, hint: formatVnd(t.submittedTransfers.amount) }) },
  { key: "payouts", label: "Rút tiền cần xử lý", icon: Banknote, to: "/admin/payouts", value: (t) => ({ count: t.payouts.count, hint: formatVnd(t.payouts.amount) }) },
  { key: "held", label: "Tiền tạm giữ", icon: Lock, to: "/admin/finance/operations", value: (t) => ({ count: t.held.count, hint: formatVnd(t.held.amount) }) },
  { key: "wallets", label: "Ví lệch / giải phóng lỗi", icon: Scale, to: "/admin/finance/operations", value: (t) => ({ count: t.walletMismatches + t.failedClearances, hint: "Đối chiếu số dư" }) },
  { key: "unmatchedSepay", label: "Tiền về không khớp đơn", icon: CircleAlert, to: null, value: (t) => ({ count: t.unmatchedSepay.count, hint: `${formatVnd(t.unmatchedSepay.amount)} · chưa có trang xử lý` }) },
  { key: "openReports", label: "Báo cáo chưa xử lý", icon: LifeBuoy, to: "/admin/support", value: (t) => ({ count: t.openReports, hint: "Hỗ trợ" }) },
  { key: "pendingMentors", label: "Hồ sơ cố vấn chờ duyệt", icon: UserPlus, to: "/admin/mentors/pending", value: (t) => ({ count: t.pendingMentors, hint: "Duyệt cố vấn" }) },
  { key: "staleBookings", label: "Lịch hẹn quá giờ", icon: AlarmClock, to: "/admin/bookings", value: (t) => ({ count: t.staleBookings, hint: "Cần rà soát trạng thái" }) },
];

function TodoCard({ label, icon: Icon, to, count, hint }) {
  const active = count > 0;
  const body = (
    <>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${active ? `border-violet-400/40 bg-violet-500/15 ${VIOLET_TEXT} ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc]` : `border-white/10 bg-white/[0.04] ${TEXT_MUTED} ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50`}`}>
        <Icon size={18} strokeWidth={2.2} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-semibold ${active ? TEXT_STRONG : TEXT_MUTED}`}>{label}</p>
        <p className={`truncate text-xs ${TEXT_MUTED}`}>{hint}</p>
      </div>
      <span className={`text-2xl font-extrabold tabular-nums ${active ? VIOLET_TEXT : TEXT_MUTED}`}>{count}</span>
      {to ? <ArrowRight size={14} className={`shrink-0 opacity-0 transition group-hover:opacity-100 ${TEXT_MUTED}`} aria-hidden /> : null}
    </>
  );
  const cls = `group flex items-center gap-3 p-4 transition ${PANEL} ${active ? "" : "opacity-60"} ${to ? "hover:border-violet-500/40" : ""}`;
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

function MoneyCard({ label, value, hint, accent }) {
  return (
    <div className={`${PANEL} min-w-0 p-5`}>
      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`truncate text-xl font-extrabold tabular-nums tracking-tight sm:text-2xl ${accent ? LIME_TEXT : TEXT_STRONG}`} title={value}>{value}</p>
      {hint ? <p className={`mt-1 truncate text-xs ${TEXT_MUTED}`}>{hint}</p> : null}
    </div>
  );
}

function ScaleItem({ label, value, icon: Icon }) {
  return (
    <div className="flex items-center gap-3">
      <Icon size={16} className={VIOLET_TEXT} aria-hidden />
      <span className={`text-sm ${TEXT_MUTED}`}>{label}</span>
      <span className={`ml-auto text-sm font-bold tabular-nums ${TEXT_STRONG}`}>{value}</span>
    </div>
  );
}

export function AdminDashboard() {
  const name = getUser()?.name || "Admin";
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [month, setMonth] = useState(currentMonth);
  const [finance, setFinance] = useState(null);
  const [loadingFinance, setLoadingFinance] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    const res = await tryApi(() => adminApi.getOverview(), { fallback: "Không tải được việc cần xử lý." });
    if (res.success) setOverview(res.overview);
    setLoadingOverview(false);
  }, []);
  useEffect(() => { void loadOverview(); }, [loadOverview]);

  useEffect(() => {
    let cancelled = false;
    setLoadingFinance(true);
    tryApi(() => adminApi.getPlatformFinanceSummary({ month }), { fallback: "Không tải được doanh thu." }).then((res) => {
      if (cancelled) return;
      setFinance(res.success ? res.platformFinance || null : null);
      setLoadingFinance(false);
    });
    return () => { cancelled = true; };
  }, [month]);

  const todo = overview?.todo;
  const items = todo ? TODO_ITEMS.map((item) => ({ ...item, ...item.value(todo) })) : [];
  const pendingTotal = items.filter((i) => i.count > 0).length;
  const t = finance?.totals;
  const dash = (v) => (loadingFinance ? "…" : formatVnd(v || 0));

  const year = month ? month.slice(0, 4) : currentMonth.slice(0, 4);
  const monthPart = month ? month.slice(5, 7) : currentMonth.slice(5, 7);
  const years = Array.from({ length: 4 }, (_, i) => String(Number(currentMonth.slice(0, 4)) - i));
  const setMonthParts = (y, m) => {
    const maxM = y === currentMonth.slice(0, 4) ? currentMonth.slice(5, 7) : "12";
    setMonth(`${y}-${m > maxM ? maxM : m}`);
  };

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader kicker="Tổng quan" title={`Xin chào, ${name}`} />
        <RefreshIconButton onClick={() => void loadOverview()} loading={loadingOverview} />
      </motion.div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={`text-base font-black ${TEXT_STRONG}`}>Cần xử lý</h2>
          {todo && (
            <p className={`flex items-center gap-1.5 text-xs font-semibold ${pendingTotal ? VIOLET_TEXT : LIME_TEXT}`}>
              {pendingTotal ? `${pendingTotal} việc đang chờ` : <><CheckCircle2 size={14} aria-hidden /> Không còn việc chờ</>}
            </p>
          )}
        </div>
        {!todo ? (
          <p className={`text-sm ${TEXT_MUTED}`}>{loadingOverview ? "Đang tải…" : "Không tải được."}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[...items].sort((a, b) => (b.count > 0) - (a.count > 0)).map((item) => <TodoCard key={item.key} {...item} />)}
          </div>
        )}
      </section>

      <section className={`${PANEL} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={`text-base font-black ${TEXT_STRONG}`}>Doanh thu</h2>
          <div className="flex flex-wrap items-center gap-2">
            {month && (
              <>
                <div className="w-32">
                  <AppSelect size="sm" value={monthPart} onValueChange={(m) => setMonthParts(year, m)}
                    options={MONTHS.map((m) => ({ ...m, disabled: year === currentMonth.slice(0, 4) && m.value > currentMonth.slice(5, 7) }))} />
                </div>
                <div className="w-24">
                  <AppSelect size="sm" value={year} onValueChange={(y) => setMonthParts(y, monthPart)} options={years.map((y) => ({ value: y, label: y }))} />
                </div>
              </>
            )}
            <div className="w-40">
              <AppSelect
                size="sm"
                value={month ? "month" : "all"}
                onValueChange={(v) => setMonth(v === "all" ? "" : currentMonth)}
                options={[{ value: "month", label: "Theo tháng" }, { value: "all", label: "Mọi thời gian" }]}
              />
            </div>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MoneyCard label="Tổng thu" value={dash(t?.grossCollected)} hint={loadingFinance ? "" : `${t?.paidCustomerCount ?? 0} khách trả phí`} />
          <MoneyCard label="Chia cố vấn" value={dash(t?.mentorNet)} />
          <MoneyCard label="Trả công ty" value={dash(t?.companyNet)} />
          <MoneyCard label="Lợi nhuận nền tảng" value={dash(t?.platformRevenue)} accent />
        </div>
        <Link to="/admin/analytics" className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline ${VIOLET_TEXT}`}>
          Doanh thu theo nguồn <ArrowRight size={12} aria-hidden />
        </Link>
      </section>

      <section className={`${PANEL} grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4`}>
        <ScaleItem label="Ứng viên" value={overview?.platform.customers ?? "…"} icon={Users} />
        <ScaleItem label="Cố vấn đã duyệt" value={overview?.platform.mentors ?? "…"} icon={GraduationCap} />
        <ScaleItem label="Công ty đối tác" value={overview?.platform.companies ?? "…"} icon={Building2} />
        <ScaleItem label="Lịch hẹn" value={overview?.platform.bookings ?? "…"} icon={Calendar} />
      </section>
    </div>
  );
}
