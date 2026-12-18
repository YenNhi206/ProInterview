import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion, useReducedMotion } from "motion/react";
import { Area, AreaChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";

/**
 * Doanh thu kiểu bảng giá: so kỳ này với kỳ liền trước cùng độ dài.
 * Kỳ trước = (2N ngày) − (N ngày gần nhất), cùng nguồn `GET /api/admin/analytics/revenue`.
 */

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const PANEL = `rounded-2xl border border-white/10 bg-white/[0.03] shadow-xl backdrop-blur-md ${LIGHT}:border-slate-200 ${LIGHT}:bg-white`;
/** Màu nét đồ thị theo giao diện: lime trên nền tối, tím đậm trên nền sáng (cùng quy ước chữ lime của admin). */
// Viết đủ chữ (không ghép `${LIGHT}`) để Tailwind quét thấy class.
const CHART_VARS =
  "[--rev-line:#93f72b] [--rev-prev:#64748b] [--rev-surface:#1a1230] [html[data-workspace-theme=light]_&]:[--rev-line:#6d28d9] [html[data-workspace-theme=light]_&]:[--rev-prev:#94a3b8] [html[data-workspace-theme=light]_&]:[--rev-surface:#ffffff]";

const RANGES = [
  { days: 7, label: "7N" },
  { days: 30, label: "30N" },
  { days: 90, label: "90N" },
  { days: 180, label: "180N" },
];
const METRICS = [
  { key: "total", total: "grossCollected", label: "Tổng thu" },
  { key: "platformRevenue", total: "platformRevenue", label: "Lợi nhuận nền tảng" },
];
const TOTAL_KEYS = ["grossCollected", "platformRevenue", "mentorNet", "companyNet", "count"];

const compactFmt = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });
const compact = (n) => compactFmt.format(Math.round(n || 0));
const ddmm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const ddmmyyyy = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

function changeOf(cur, prev) {
  if (!prev) return cur > 0 ? { dir: "up", label: "Mới" } : { dir: "flat", label: "0%" };
  const pct = ((cur - prev) / prev) * 100;
  if (Math.abs(pct) < 0.05) return { dir: "flat", label: "0%" };
  return { dir: pct > 0 ? "up" : "down", label: `${pct > 0 ? "+" : ""}${pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%` };
}

export function DeltaChip({ cur, prev, size = "sm" }) {
  const { dir, label } = changeOf(cur, prev);
  const Icon = dir === "up" ? TrendingUp : dir === "down" ? TrendingDown : Minus;
  const tone =
    dir === "up"
      ? `border-[#93f72b]/30 bg-[#93f72b]/10 text-[#93f72b] ${LIGHT}:border-[#bef264] ${LIGHT}:bg-[#f7fee7] ${LIGHT}:text-[#3f6212]`
      : dir === "down"
        ? "border-rose-400/30 bg-rose-500/10 text-rose-400 [html[data-workspace-theme=light]_&]:border-rose-200 [html[data-workspace-theme=light]_&]:bg-rose-50 [html[data-workspace-theme=light]_&]:text-rose-600"
        : `border-white/10 bg-white/[0.05] text-slate-300 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-100 ${LIGHT}:text-slate-600`;
  const pad = size === "lg" ? "px-2.5 py-1 text-sm" : "px-2 py-0.5 text-[11px]";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-bold tabular-nums ${pad} ${tone}`}>
      <Icon size={size === "lg" ? 14 : 12} aria-hidden />
      {label}
    </span>
  );
}

/** Dải chạy ngang các nguồn thu như bảng điện. */
function TickerTape({ items }) {
  const reduce = useReducedMotion();
  const row = (
    <div className="flex shrink-0 items-center gap-8 pr-8">
      {items.map((s) => (
        <span key={s.key} className="flex items-center gap-2 whitespace-nowrap text-xs">
          <span className={`font-bold uppercase tracking-wider ${TEXT_MUTED}`}>{s.label}</span>
          <span className={`font-extrabold tabular-nums ${TEXT_STRONG}`}>{compact(s.cur)}</span>
          <DeltaChip cur={s.cur} prev={s.prev} />
        </span>
      ))}
    </div>
  );
  return (
    <div
      className={`relative overflow-hidden border-y border-white/10 py-2 ${LIGHT}:border-slate-200`}
      style={{ maskImage: "linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent)" }}
    >
      {reduce ? (
        <div className="flex overflow-x-auto">{row}</div>
      ) : (
        <motion.div
          className="flex w-max"
          animate={{ x: ["0%", "-50%"] }}
          transition={{ duration: Math.max(18, items.length * 6), ease: "linear", repeat: Infinity }}
        >
          {row}
          {row}
        </motion.div>
      )}
    </div>
  );
}

function ChartTooltip({ active, payload, metricLabel }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className={`rounded-xl border border-white/10 bg-[#140d24]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur ${LIGHT}:border-slate-200 ${LIGHT}:bg-white`}>
      <p className={`mb-1 font-semibold ${TEXT_MUTED}`}>{ddmmyyyy(p.date)} · lũy kế {metricLabel.toLowerCase()}</p>
      <p className={`flex items-center justify-between gap-4 ${TEXT_STRONG}`}>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded bg-[var(--rev-line)]" />Kỳ này</span>
        <span className="font-bold tabular-nums">{formatVnd(p.cur)}</span>
      </p>
      <p className={`flex items-center justify-between gap-4 ${TEXT_MUTED}`}>
        <span className="flex items-center gap-1.5"><span className="h-0 w-3 border-t-2 border-dashed border-[var(--rev-prev)]" />Kỳ trước</span>
        <span className="font-semibold tabular-nums">{formatVnd(p.prev)}</span>
      </p>
      <p className={`mt-1 ${TEXT_MUTED}`}>Trong ngày: <span className="font-semibold tabular-nums">{formatVnd(p.day)}</span></p>
    </div>
  );
}

function Sparkline({ data, id }) {
  return (
    <div className="h-9 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--rev-line)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--rev-line)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="v" stroke="var(--rev-line)" strokeWidth={1.5} fill={`url(#${id})`} dot={false} animationDuration={900} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function ShareBar({ value, total }) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div className="flex h-9 flex-col justify-end gap-1">
      <div className={`h-1.5 w-full overflow-hidden rounded-full bg-white/10 ${LIGHT}:bg-slate-200`}>
        <motion.div
          className={`h-full rounded-full bg-violet-400 ${LIGHT}:bg-[#6d28d9]`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
      <p className={`text-[11px] tabular-nums ${TEXT_MUTED}`}>{pct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% tổng thu</p>
    </div>
  );
}

function Tile({ label, cur, prev, selected, onSelect, accent, children, CountUp }) {
  const Comp = onSelect ? motion.button : motion.div;
  return (
    <Comp
      type={onSelect ? "button" : undefined}
      data-button-surface={onSelect ? "none" : undefined}
      onClick={onSelect}
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      className={`group relative min-w-0 overflow-hidden p-4 text-left ${PANEL} ${selected ? `ring-1 ring-[var(--rev-line)]` : ""} ${onSelect ? "cursor-pointer" : ""}`}
      style={accent ? { borderColor: "rgba(147, 247, 43, 0.35)" } : undefined}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <DeltaChip cur={cur} prev={prev} />
      </div>
      <p className={`truncate text-lg font-extrabold tabular-nums tracking-tight ${accent ? `text-[#93f72b] ${LIGHT}:text-[#3f6212]` : TEXT_STRONG}`} title={formatVnd(cur)}>
        <CountUp value={cur} format={(n) => formatVnd(Math.round(n))} />
      </p>
      <p className={`mb-2 text-[11px] tabular-nums ${TEXT_MUTED}`}>Kỳ trước {compact(prev)}</p>
      {children}
    </Comp>
  );
}

export function RevenueTicker({ CountUp }) {
  const [days, setDays] = useState(30);
  const [metricKey, setMetricKey] = useState("total");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      tryApi(() => adminApi.getRevenueBySource({ days }), { fallback: "Không tải được doanh thu." }),
      tryApi(() => adminApi.getRevenueBySource({ days: days * 2 }), { silent: true }),
    ]).then(([cur, wide]) => {
      if (cancelled) return;
      if (cur.success) {
        setData({ cur: cur.revenue, wide: wide.success ? wide.revenue : null });
        setUpdatedAt(new Date());
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [days]);

  const view = useMemo(() => {
    if (!data) return null;
    const { cur, wide } = data;
    const prevTotals = Object.fromEntries(TOTAL_KEYS.map((k) => [k, wide ? Math.max(0, (wide.totals[k] || 0) - (cur.totals[k] || 0)) : 0]));
    const prevSeries = wide ? wide.series.slice(0, Math.max(0, wide.series.length - cur.series.length)) : [];
    const sources = cur.sources.map((s) => {
      const w = wide?.sources.find((x) => x.key === s.key);
      return { key: s.key, label: s.label, cur: s.grossCollected, prev: w ? Math.max(0, w.grossCollected - s.grossCollected) : 0 };
    });
    return { totals: cur.totals, prevTotals, series: cur.series, prevSeries, sources };
  }, [data]);

  const metric = METRICS.find((m) => m.key === metricKey);
  const chartData = useMemo(() => {
    if (!view) return [];
    let a = 0;
    let b = 0;
    return view.series.map((d, i) => {
      a += d[metricKey] || 0;
      b += view.prevSeries[i]?.[metricKey] || 0;
      return { date: d.date, cur: a, prev: b, day: d[metricKey] || 0 };
    });
  }, [view, metricKey]);
  const spark = (key) => (view ? view.series.map((d) => ({ v: d[key] || 0 })) : []);

  const heroCur = view?.totals[metric.total] || 0;
  const heroPrev = view?.prevTotals[metric.total] || 0;
  const diff = heroCur - heroPrev;

  return (
    <div className={`${CHART_VARS} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className={`text-base font-black ${TEXT_STRONG}`}>Doanh thu</h2>
          {updatedAt ? (
            <span className={`flex items-center gap-1.5 text-[11px] font-semibold ${TEXT_MUTED}`}>
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--rev-line)] opacity-60 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2 rounded-full bg-[var(--rev-line)]" />
              </span>
              Cập nhật {updatedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
            </span>
          ) : null}
        </div>
        <div role="tablist" aria-label="Khoảng thời gian" className={`relative flex rounded-xl border border-white/10 bg-white/[0.03] p-1 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50`}>
          {RANGES.map((r) => {
            const on = r.days === days;
            return (
              <button
                key={r.days}
                type="button"
                role="tab"
                aria-selected={on}
                data-button-surface="none"
                onClick={() => setDays(r.days)}
                className={`relative z-0 rounded-lg px-3 py-1 text-xs font-bold tabular-nums transition-colors ${on ? "text-[#131f00] [html[data-workspace-theme=light]_&]:text-white" : `${TEXT_MUTED} hover:text-white ${LIGHT}:hover:text-slate-900`}`}
              >
                {on ? <motion.span layoutId="rev-range" className="absolute inset-0 -z-10 rounded-lg bg-[var(--rev-line)]" transition={{ type: "spring", stiffness: 400, damping: 32 }} /> : null}
                {r.label}
              </button>
            );
          })}
        </div>
      </div>

      {view ? <TickerTape items={view.sources} /> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col justify-between gap-4 lg:col-span-1">
          <div>
            <div className={`mb-3 inline-flex rounded-lg border border-white/10 p-0.5 ${LIGHT}:border-slate-200`}>
              {METRICS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  data-button-surface="none"
                  onClick={() => setMetricKey(m.key)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${m.key === metricKey ? `bg-white/10 ${TEXT_STRONG} ${LIGHT}:bg-slate-100` : `${TEXT_MUTED} hover:text-white ${LIGHT}:hover:text-slate-900`}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className={`text-[11px] font-bold uppercase tracking-wider ${TEXT_MUTED}`}>{metric.label} · {days} ngày</p>
            {loading && !view ? (
              <span className={`mt-2 block h-10 w-3/4 animate-pulse rounded-md bg-white/10 ${LIGHT}:bg-slate-200`} />
            ) : (
              <p className={`mt-1 text-3xl font-black tabular-nums tracking-tight sm:text-4xl ${TEXT_STRONG}`}>
                <CountUp value={heroCur} format={(n) => formatVnd(Math.round(n))} />
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <DeltaChip cur={heroCur} prev={heroPrev} size="lg" />
              <span className={`text-xs tabular-nums ${TEXT_MUTED}`}>
                {diff >= 0 ? "+" : "−"}{formatVnd(Math.abs(diff))} so với {days} ngày trước
              </span>
            </div>
          </div>
          <div className={`grid grid-cols-2 gap-3 text-xs ${TEXT_MUTED}`}>
            <div>
              <p>Giao dịch</p>
              <p className={`text-base font-extrabold tabular-nums ${TEXT_STRONG}`}><CountUp value={view?.totals.count || 0} /></p>
            </div>
            <div>
              <p>Biên lợi nhuận</p>
              <p className={`text-base font-extrabold tabular-nums ${TEXT_STRONG}`}>
                {view && view.totals.grossCollected > 0
                  ? `${((view.totals.platformRevenue / view.totals.grossCollected) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`
                  : "—"}
              </p>
            </div>
          </div>
        </div>

        <div className={`relative lg:col-span-2 ${loading ? "opacity-60" : ""} transition-opacity`}>
          <div className={`mb-1 flex justify-end gap-4 text-[11px] ${TEXT_MUTED}`}>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-[var(--rev-line)]" />Kỳ này (lũy kế)</span>
            <span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-[var(--rev-prev)]" />{days} ngày trước đó</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="rev-hero-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--rev-line)" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="var(--rev-line)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="date" tickFormatter={ddmm} tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={28} />
                <YAxis tickFormatter={compact} tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                <Tooltip
                  content={<ChartTooltip metricLabel={metric.label} />}
                  cursor={{ stroke: "var(--rev-line)", strokeWidth: 1, strokeDasharray: "3 3" }}
                />
                <Line type="monotone" dataKey="prev" stroke="var(--rev-prev)" strokeWidth={1.5} strokeDasharray="4 4" dot={false} activeDot={false} animationDuration={900} />
                <Area
                  type="monotone"
                  dataKey="cur"
                  stroke="var(--rev-line)"
                  strokeWidth={2}
                  fill="url(#rev-hero-fill)"
                  dot={false}
                  activeDot={{ r: 5, stroke: "var(--rev-surface)", strokeWidth: 2, fill: "var(--rev-line)" }}
                  animationDuration={1100}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile CountUp={CountUp} label="Tổng thu" cur={view?.totals.grossCollected || 0} prev={view?.prevTotals.grossCollected || 0} selected={metricKey === "total"} onSelect={() => setMetricKey("total")}>
          <Sparkline data={spark("total")} id="rev-spark-total" />
        </Tile>
        <Tile CountUp={CountUp} label="Chia cố vấn" cur={view?.totals.mentorNet || 0} prev={view?.prevTotals.mentorNet || 0}>
          <ShareBar value={view?.totals.mentorNet || 0} total={view?.totals.grossCollected || 0} />
        </Tile>
        <Tile CountUp={CountUp} label="Trả công ty" cur={view?.totals.companyNet || 0} prev={view?.prevTotals.companyNet || 0}>
          <ShareBar value={view?.totals.companyNet || 0} total={view?.totals.grossCollected || 0} />
        </Tile>
        <Tile CountUp={CountUp} label="Lợi nhuận nền tảng" accent cur={view?.totals.platformRevenue || 0} prev={view?.prevTotals.platformRevenue || 0} selected={metricKey === "platformRevenue"} onSelect={() => setMetricKey("platformRevenue")}>
          <Sparkline data={spark("platformRevenue")} id="rev-spark-fee" />
        </Tile>
      </div>

      <Link to="/admin/analytics" className="group inline-flex items-center gap-1 text-xs font-semibold text-violet-300 [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
        Doanh thu theo nguồn <ArrowRight size={12} className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
      </Link>
    </div>
  );
}
