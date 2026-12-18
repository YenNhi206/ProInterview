import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { animate, motion, useReducedMotion } from "motion/react";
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
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { getUser } from "../../utils/auth/auth.js";
import { RevenueTicker } from "../../components/admin/RevenueTicker.jsx";
import { RefreshIconButton } from "../../components/shared/RefreshIconButton.jsx";
import { AdminPageHeader, adminHeaderRow, adminPageWrap } from "../../components/admin/AdminPageShell.jsx";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const VIOLET_TEXT = `text-violet-300 ${LIGHT}:text-[#6d28d9]`;
const LIME_TEXT = `text-[#93f72b] ${LIGHT}:text-[#3f6212]`;
const PANEL = `rounded-2xl border border-white/10 bg-white/[0.03] shadow-xl backdrop-blur-md ${LIGHT}:border-slate-200 ${LIGHT}:bg-white`;

const EASE = [0.16, 1, 0.3, 1];
const listVariants = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const itemVariants = {
  hidden: { opacity: 0, y: 14, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.45, ease: EASE } },
};
const sectionMotion = (delay) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay, ease: EASE },
});

/** Số chạy từ giá trị cũ tới giá trị mới (tắt khi người dùng chọn giảm chuyển động). */
function CountUp({ value, format = (n) => String(Math.round(n)) }) {
  const reduce = useReducedMotion();
  const from = useRef(0);
  const [display, setDisplay] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      from.current = value;
      setDisplay(value);
      return undefined;
    }
    const controls = animate(from.current, value, {
      duration: 1,
      ease: EASE,
      onUpdate: (v) => {
        from.current = v;
        setDisplay(v);
      },
    });
    return () => controls.stop();
  }, [value, reduce]);
  return format(display);
}


function Skeleton({ className = "" }) {
  return <span className={`block animate-pulse rounded-md bg-white/10 ${LIGHT}:bg-slate-200 ${className}`} />;
}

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
      <span
        className={`relative flex size-11 shrink-0 items-center justify-center rounded-xl border transition-transform duration-300 group-hover:scale-110 ${active ? `border-violet-400/40 bg-violet-500/15 ${VIOLET_TEXT} ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc]` : `border-white/10 bg-white/[0.04] ${TEXT_MUTED} ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50`}`}
      >
        <Icon size={19} strokeWidth={2.2} aria-hidden />
        {active ? (
          <span className="absolute -right-1 -top-1 flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-violet-400 opacity-60 motion-reduce:animate-none" />
            <span className={`relative inline-flex size-2.5 rounded-full bg-violet-400 ${LIGHT}:bg-[#6d28d9]`} />
          </span>
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-semibold ${active ? TEXT_STRONG : TEXT_MUTED}`}>{label}</p>
        <p className={`truncate text-xs ${TEXT_MUTED}`}>{hint}</p>
      </div>
      <span className={`text-2xl font-extrabold tabular-nums ${active ? VIOLET_TEXT : TEXT_MUTED}`}>
        <CountUp value={count} />
      </span>
      {to ? (
        <ArrowRight size={15} className={`shrink-0 -translate-x-1 opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100 ${VIOLET_TEXT}`} aria-hidden />
      ) : null}
    </>
  );
  const cls = `group relative flex h-full items-center gap-3 overflow-hidden p-4 transition-colors duration-300 ${PANEL} ${active ? "" : "opacity-55"} ${to ? `hover:border-violet-500/50 ${LIGHT}:hover:border-[#c4b5fd]` : ""}`;
  const glow = active ? (
    <span
      aria-hidden
      className="pointer-events-none absolute -left-12 -top-12 size-36 rounded-full opacity-70 transition-opacity duration-300 group-hover:opacity-100"
      style={{ background: "radial-gradient(circle, rgba(139, 92, 246, 0.18), transparent 70%)" }}
    />
  ) : null;
  return (
    <motion.div layout variants={itemVariants} whileHover={to ? { y: -3 } : undefined} transition={{ type: "spring", stiffness: 320, damping: 26 }}>
      {to ? (
        <Link to={to} className={cls}>{glow}{body}</Link>
      ) : (
        <div className={cls}>{glow}{body}</div>
      )}
    </motion.div>
  );
}

function TodoSkeleton() {
  return (
    <div className={`flex items-center gap-3 p-4 ${PANEL}`}>
      <Skeleton className="size-11 rounded-xl" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-3.5 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
      <Skeleton className="h-7 w-8" />
    </div>
  );
}

function ScaleItem({ label, value, icon: Icon }) {
  return (
    <motion.div
      variants={itemVariants}
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      className={`group flex items-center gap-3 p-4 ${PANEL}`}
    >
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/10 transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110 ${VIOLET_TEXT} ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc]`}>
        <Icon size={18} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className={`text-xs ${TEXT_MUTED}`}>{label}</p>
        {value == null ? (
          <Skeleton className="mt-1 h-6 w-12" />
        ) : (
          <p className={`text-xl font-extrabold tabular-nums ${TEXT_STRONG}`}><CountUp value={value} /></p>
        )}
      </div>
    </motion.div>
  );
}

export function AdminDashboard() {
  const name = getUser()?.name || "Admin";
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    const res = await tryApi(() => adminApi.getOverview(), { fallback: "Không tải được việc cần xử lý." });
    if (res.success) setOverview(res.overview);
    setLoadingOverview(false);
  }, []);
  useEffect(() => { void loadOverview(); }, [loadOverview]);

  const todo = overview?.todo;
  const items = todo ? TODO_ITEMS.map((item) => ({ ...item, ...item.value(todo) })) : [];
  const pendingTotal = items.filter((i) => i.count > 0).length;
  const today = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className={adminPageWrap}>
      <motion.div {...sectionMotion(0)} className={adminHeaderRow}>
        <AdminPageHeader kicker="Tổng quan" title={`Xin chào, ${name}`} subtitle={today.charAt(0).toUpperCase() + today.slice(1)} />
        <RefreshIconButton onClick={() => void loadOverview()} loading={loadingOverview} />
      </motion.div>

      <motion.section {...sectionMotion(0.08)} className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className={`text-base font-black ${TEXT_STRONG}`}>Cần xử lý</h2>
          {todo && (
            <motion.p
              key={pendingTotal}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${pendingTotal ? `border-violet-400/30 bg-violet-500/10 ${VIOLET_TEXT} ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc]` : `border-[#93f72b]/30 bg-[#93f72b]/10 ${LIME_TEXT} ${LIGHT}:border-[#bef264] ${LIGHT}:bg-[#f7fee7]`}`}
            >
              {pendingTotal ? <><Sparkles size={13} aria-hidden /> {pendingTotal} việc đang chờ</> : <><CheckCircle2 size={13} aria-hidden /> Không còn việc chờ</>}
            </motion.p>
          )}
        </div>
        {!todo ? (
          loadingOverview ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {TODO_ITEMS.map((item) => <TodoSkeleton key={item.key} />)}
            </div>
          ) : (
            <p className={`text-sm ${TEXT_MUTED}`}>Không tải được.</p>
          )
        ) : (
          <motion.div variants={listVariants} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[...items].sort((a, b) => (b.count > 0) - (a.count > 0)).map((item) => <TodoCard key={item.key} {...item} />)}
          </motion.div>
        )}
      </motion.section>

      <motion.section {...sectionMotion(0.16)} className={`${PANEL} p-5`}>
        <RevenueTicker CountUp={CountUp} />
      </motion.section>

      <motion.section {...sectionMotion(0.24)} className="space-y-3">
        <h2 className={`text-base font-black ${TEXT_STRONG}`}>Quy mô nền tảng</h2>
        <motion.div variants={listVariants} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <ScaleItem label="Ứng viên" value={overview?.platform.customers} icon={Users} />
          <ScaleItem label="Cố vấn đã duyệt" value={overview?.platform.mentors} icon={GraduationCap} />
          <ScaleItem label="Công ty đối tác" value={overview?.platform.companies} icon={Building2} />
          <ScaleItem label="Lịch hẹn" value={overview?.platform.bookings} icon={Calendar} />
        </motion.div>
      </motion.section>
    </div>
  );
}
