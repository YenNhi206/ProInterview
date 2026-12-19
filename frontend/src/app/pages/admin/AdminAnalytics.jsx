import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Users,
  GraduationCap,
  Crown,
  FileSearch,
  Bot,
  Calendar,
  Route,
  Wallet,
  Coins,
  AlertTriangle,
} from "lucide-react";
import {
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid4,
  adminStatLabel,
  adminStatValue,
} from "../../components/admin/AdminPageShell.jsx";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { formatDurationMs, groupTopRoutes } from "../../utils/analytics/analyticsLabels.js";
import { formatUsd, summarizeAiCost } from "../../utils/admin/aiCostSummary.js";
import { RefreshIconButton } from "../../components/shared/RefreshIconButton.jsx";

const BOOKING_STATUS_LABELS = {
  pending: "Chờ xử lý",
  confirmed: "Đã xác nhận",
  in_progress: "Đang diễn ra",
  completed: "Hoàn thành",
  cancelled: "Đã hủy",
  rescheduled: "Đổi lịch",
  no_show: "Không tham gia",
};

const LIGHT_TEXT = "[html[data-workspace-theme=light]_&]:text-slate-900";
const LIGHT_MUTED = "[html[data-workspace-theme=light]_&]:text-slate-500";
const LIGHT_TRACK = "[html[data-workspace-theme=light]_&]:bg-[#e6e1f3]";

function KpiCard({ label, value, icon: Icon, tone = "violet" }) {
  const isLime = tone === "lime";
  const cardGradient = isLime
    ? "from-[#93f72b]/12 to-transparent border-[#93f72b]/25 [html[data-workspace-theme=light]_&]:border-[#7fd925]/50"
    : "from-violet-500/12 to-transparent border-violet-500/25 [html[data-workspace-theme=light]_&]:border-[#ddd3f5]";
  const iconBox = isLime
    ? "border-[#93f72b]/35 bg-[#93f72b]/15 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#131f00]"
    : "border-violet-400/30 bg-violet-500/15 text-[#8037f4] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]";

  return (
    <div className={`glass-card group relative overflow-hidden border bg-gradient-to-br p-5 sm:p-6 ${cardGradient}`}>
      <div className="relative flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className={adminStatLabel}>{label}</p>
          <p className={`${adminStatValue} mt-1`}>{value}</p>
        </div>
        <div className={`flex size-12 shrink-0 items-center justify-center rounded-2xl border shadow-sm ${iconBox}`}>
          <Icon size={24} strokeWidth={2.25} aria-hidden />
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value, accent, hint }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-4 shadow-sm backdrop-blur-md">
      <p className={adminStatLabel}>{label}</p>
      <p className={`${adminStatValue} mt-1 text-xl text-white sm:text-2xl ${accent || ""}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function SectionHeader({ icon: Icon, title, actions }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-4 sm:px-7">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/10 text-violet-300 [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
          <Icon className="size-5" aria-hidden />
        </div>
        <h3 className={`font-headline text-lg font-black tracking-tight text-white sm:text-xl ${LIGHT_TEXT}`}>{title}</h3>
      </div>
      {actions}
    </div>
  );
}

/** Chọn khoảng thời gian dạng viên thuốc, dùng chung cho doanh thu và chi phí AI. */
function PeriodPills({ periods, value, onChange, disabled, label }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      {periods.map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={value === d}
          disabled={disabled}
          onClick={() => onChange(d)}
          className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
            value === d
              ? "border-violet-500 bg-violet-600 text-white"
              : `border-white/15 text-slate-300 hover:border-violet-400 [html[data-workspace-theme=light]_&]:border-slate-200 ${LIGHT_MUTED}`
          }`}
        >
          {d} ngày
        </button>
      ))}
    </div>
  );
}

/** Một dòng có thanh tỉ lệ: tên bên trái, số bên phải. */
function BarRow({ label, valueText, pct, barClass = "bg-[#8037f4]" }) {
  return (
    <li className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className={`font-bold text-white ${LIGHT_TEXT}`}>{label}</span>
        <span className={`font-semibold tabular-nums text-slate-300 ${LIGHT_MUTED}`}>{valueText}</span>
      </div>
      <div className={`h-2 overflow-hidden rounded-full bg-[rgba(255,255,255,0.1)] ${LIGHT_TRACK}`} aria-hidden>
        <div className={`h-full rounded-full ${barClass}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
    </li>
  );
}

function EmptyHint({ children }) {
  return (
    <p className={`rounded-2xl border border-dashed border-white/15 px-6 py-8 text-center text-sm font-semibold text-slate-400 [html[data-workspace-theme=light]_&]:border-slate-200 ${LIGHT_MUTED}`}>
      {children}
    </p>
  );
}

const REVENUE_PERIODS = [7, 30, 90];
const REVENUE_BAR_COLORS = {
  booking: "bg-[#8037f4]",
  course: "bg-[#93f72b]",
  subscription: "bg-violet-400",
  learning_path: "bg-[#7fd925]",
  company_practice: "bg-violet-600",
};

/** N-08: doanh thu theo nguồn (GET /api/admin/analytics/revenue). Số thật, không bù. */
function RevenueBySource({ revenue, days, onDaysChange, loading }) {
  const totals = revenue?.totals;
  const sources = revenue?.sources || [];
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
      <SectionHeader
        icon={Wallet}
        title="Doanh thu theo nguồn"
        actions={<PeriodPills periods={REVENUE_PERIODS} value={days} onChange={onDaysChange} disabled={loading} label="Khoảng thời gian doanh thu" />}
      />
      <div className="space-y-5 p-5 sm:p-7">
        {!revenue ? (
          <EmptyHint>{loading ? "Đang tải doanh thu…" : "Không tải được doanh thu."}</EmptyHint>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <MiniStat label="Tổng đã thu" value={formatVnd(totals?.grossCollected)} />
              <MiniStat label="Nền tảng giữ" value={formatVnd(totals?.platformRevenue)} accent="text-violet-300 [html[data-workspace-theme=light]_&]:text-[#6d28d9]" />
              <MiniStat
                label="Trả mentor"
                value={formatVnd(totals?.mentorNet)}
                accent="text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                hint={totals?.mentorPending > 0 ? `+ ${formatVnd(totals.mentorPending)} buổi lộ trình chưa dạy` : ""}
              />
              <MiniStat label="Trả công ty" value={formatVnd(totals?.companyNet)} accent="text-sky-300 [html[data-workspace-theme=light]_&]:text-sky-700" />
              <MiniStat label="Giao dịch" value={totals?.count ?? 0} />
            </div>
            {(totals?.count ?? 0) === 0 ? (
              <EmptyHint>Chưa có khoản thu nào trong {days} ngày qua.</EmptyHint>
            ) : (
              <ul className="space-y-3">
                {sources.map((src) => (
                  <BarRow
                    key={src.key}
                    label={src.label}
                    valueText={`${formatVnd(src.grossCollected)} · ${src.count} giao dịch · ${src.sharePct}%`}
                    pct={src.sharePct}
                    barClass={REVENUE_BAR_COLORS[src.key] || "bg-violet-500"}
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </motion.section>
  );
}

const AI_COST_PERIODS = [7, 14, 30];

/** AIS-08: chi phí AI (GET /api/admin/cost-dashboard, bảng `CostEvent`), đặt cạnh doanh thu để so lời / lỗ. */
function AiCostSection({ dashboard, days, onDaysChange, loading }) {
  const summary = dashboard ? summarizeAiCost(dashboard) : null;
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
      <SectionHeader
        icon={Coins}
        title="Chi phí AI"
        actions={<PeriodPills periods={AI_COST_PERIODS} value={days} onChange={onDaysChange} disabled={loading} label="Khoảng thời gian chi phí AI" />}
      />
      <div className="space-y-5 p-5 sm:p-7">
        {!summary ? (
          <EmptyHint>{loading ? "Đang tải chi phí AI…" : "Không tải được chi phí AI."}</EmptyHint>
        ) : (
          <>
            {summary.spike || summary.exceededThresholds.length > 0 ? (
              <div role="alert" className="flex items-start gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200 [html[data-workspace-theme=light]_&]:border-amber-300 [html[data-workspace-theme=light]_&]:bg-amber-50 [html[data-workspace-theme=light]_&]:text-amber-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="space-y-1">
                  {summary.spike ? (
                    <p>Chi phí hôm nay ({formatUsd(summary.todayUsd)}) gấp hơn 2 lần hôm qua ({formatUsd(summary.yesterdayUsd)}).</p>
                  ) : null}
                  {summary.exceededThresholds.map((t) => (
                    <p key={t.kind}>
                      {t.label} vượt ngưỡng ngày: {formatUsd(t.costUsd)} / {t.count} lần (ngưỡng {formatUsd(t.maxDailyUsd)} hoặc {t.maxDailyCount} lần).
                    </p>
                  ))}
                </div>
              </div>
            ) : null}
            <div className={adminStatGrid4}>
              <MiniStat label={`Tổng ${days} ngày`} value={formatUsd(summary.totalUsd)} />
              <MiniStat label="Hôm nay" value={formatUsd(summary.todayUsd)} accent="text-violet-300 [html[data-workspace-theme=light]_&]:text-[#6d28d9]" />
              <MiniStat label="Hôm qua" value={formatUsd(summary.yesterdayUsd)} />
              <MiniStat label="Lượt gọi" value={summary.totalCount.toLocaleString("vi-VN")} accent="text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]" />
            </div>
            {summary.totalCount === 0 ? (
              <EmptyHint>Chưa có lời gọi AI nào trong {days} ngày qua.</EmptyHint>
            ) : (
              <ul className="space-y-3">
                {summary.byKind.map((k) => (
                  <BarRow
                    key={k.kind}
                    label={k.label}
                    valueText={`${formatUsd(k.costUsd)} · ${k.count.toLocaleString("vi-VN")} lượt · ${k.sharePct}%`}
                    pct={k.sharePct}
                  />
                ))}
              </ul>
            )}
            {summary.unpricedKinds.length > 0 ? (
              <p className={`text-xs font-medium text-slate-400 ${LIGHT_MUTED}`}>
                {summary.unpricedKinds.join(", ")}: chưa cấu hình đơn giá nên ghi 0 USD, chi phí thật cao hơn.
              </p>
            ) : null}
          </>
        )}
      </div>
    </motion.section>
  );
}

export function AdminAnalytics() {
  const [stats, setStats] = useState(null);
  const [content, setContent] = useState(null);
  const [behavior, setBehavior] = useState(null);
  const [loading, setLoading] = useState(true);
  const [revenue, setRevenue] = useState(null);
  const [revenueDays, setRevenueDays] = useState(30);
  const [revenueLoading, setRevenueLoading] = useState(true);
  const [aiCost, setAiCost] = useState(null);
  const [aiCostDays, setAiCostDays] = useState(14);
  const [aiCostLoading, setAiCostLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [statsRes, contentRes, behaviorRes] = await Promise.all([
      tryApi(() => adminApi.getStats(), { fallback: "Không tải được thống kê nền tảng." }),
      tryApi(() => adminApi.getContentStats(), { fallback: "", silent: true }),
      tryApi(() => adminApi.getUserBehavior(7), { fallback: "", silent: true }),
    ]);
    // N-09: hiển thị đúng số từ API, không nâng hay bù ở trình duyệt.
    if (statsRes.success) setStats(statsRes.stats || null);
    if (contentRes.success) setContent(contentRes.content || null);
    if (behaviorRes.success) setBehavior(behaviorRes.behavior || null);
    setLoading(false);
  }, []);

  const loadRevenue = useCallback(async (days) => {
    setRevenueLoading(true);
    const res = await tryApi(() => adminApi.getRevenueBySource({ days }), { fallback: "", silent: true });
    setRevenue(res.success ? res.revenue || null : null);
    setRevenueLoading(false);
  }, []);

  const loadAiCost = useCallback(async (days) => {
    setAiCostLoading(true);
    const res = await tryApi(() => adminApi.getAiCostDashboard(days), { fallback: "", silent: true });
    setAiCost(res.success ? res : null);
    setAiCostLoading(false);
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);
  useEffect(() => { void loadRevenue(revenueDays); }, [loadRevenue, revenueDays]);
  useEffect(() => { void loadAiCost(aiCostDays); }, [loadAiCost, aiCostDays]);

  const refreshAll = () => {
    void loadAll();
    void loadRevenue(revenueDays);
    void loadAiCost(aiCostDays);
  };

  const plans = stats?.plans || {};
  const paidPlans = (Number(plans.starter_pro) || 0) + (Number(plans.elite_pro) || 0);

  const bookingBreakdown = useMemo(
    () =>
      Object.entries(stats?.bookingsByStatus || {})
        .map(([status, count]) => ({ status, label: BOOKING_STATUS_LABELS[status] || status, count: Number(count) || 0 }))
        .filter((row) => row.count > 0)
        .sort((a, b) => b.count - a.count),
    [stats?.bookingsByStatus],
  );
  const bookingTotal = bookingBreakdown.reduce((s, r) => s + r.count, 0);

  const topPages = useMemo(() => groupTopRoutes(behavior?.topRoutes, 6), [behavior?.topRoutes]);
  const topPagesMaxMs = topPages[0]?.totalMs || 1;

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <div className="min-w-0 flex-1">
          <h2 className="font-headline text-3xl font-black uppercase tracking-tighter text-white [html[data-workspace-theme=light]_&]:text-slate-900">
            <span className="admin-title-accent text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">Phân tích</span> nền tảng
          </h2>
        </div>
        <RefreshIconButton onClick={refreshAll} loading={loading || revenueLoading || aiCostLoading} />
      </motion.div>

      {loading && !stats ? (
        <div className={`${adminGlassTable} flex min-h-[240px] flex-col items-center justify-center gap-3 p-10`}>
          <div className="admin-orbital-loader" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Đang tải dữ liệu phân tích…</span>
        </div>
      ) : (
        <>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <KpiCard label="Ứng viên" value={stats?.users ?? 0} icon={Users} tone="violet" />
            <KpiCard label="Cố vấn" value={stats?.mentors ?? 0} icon={GraduationCap} tone="lime" />
            <KpiCard label="Gói Pro / Elite" value={paidPlans} icon={Crown} tone="violet" />
            <KpiCard label="Phân tích CV" value={content?.cvAnalyses ?? 0} icon={FileSearch} tone="lime" />
            <KpiCard label="Phỏng vấn AI" value={content?.interviewSessions ?? 0} icon={Bot} tone="violet" />
          </motion.div>

          <RevenueBySource revenue={revenue} days={revenueDays} onDaysChange={setRevenueDays} loading={revenueLoading} />

          <AiCostSection dashboard={aiCost} days={aiCostDays} onDaysChange={setAiCostDays} loading={aiCostLoading} />

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
              <SectionHeader icon={Route} title={`Trang dùng nhiều nhất · ${behavior?.days ?? 7} ngày`} />
              <div className="p-5 sm:p-7">
                {topPages.length === 0 ? (
                  <EmptyHint>Chưa có dữ liệu truy cập.</EmptyHint>
                ) : (
                  <ul className="space-y-4">
                    {topPages.map((p) => (
                      <BarRow
                        key={p.label}
                        label={p.label}
                        valueText={`${formatDurationMs(p.totalMs)} · ${p.visits} lượt`}
                        pct={(p.totalMs / topPagesMaxMs) * 100}
                      />
                    ))}
                  </ul>
                )}
              </div>
            </motion.section>

            <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
              <SectionHeader icon={Calendar} title="Lịch hẹn theo trạng thái" />
              <div className="p-5 sm:p-7">
                {bookingBreakdown.length === 0 ? (
                  <EmptyHint>Chưa có lịch hẹn.</EmptyHint>
                ) : (
                  <ul className="space-y-4">
                    {bookingBreakdown.map((row) => (
                      <BarRow
                        key={row.status}
                        label={row.label}
                        valueText={`${row.count} buổi`}
                        pct={(row.count / bookingTotal) * 100}
                        barClass={row.status === "completed" ? "bg-[#93f72b]" : row.status === "cancelled" || row.status === "no_show" ? "bg-rose-500/80" : "bg-[#8037f4]"}
                      />
                    ))}
                  </ul>
                )}
              </div>
            </motion.section>
          </div>
        </>
      )}
    </div>
  );
}
