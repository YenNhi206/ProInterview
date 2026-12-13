import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building2,
  ChevronRight,
  Gauge,
  GitBranch,
  Info,
  Library,
  Loader2,
  RefreshCw,
  Rocket,
  Undo2,
  UserCheck,
  Inbox,
} from "lucide-react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { Link } from "react-router";
import { competencyLabel, formatDateTime, formatHours, formatRate } from "../../utils/moderator/moderationLabels.js";
import {
  changeTitle,
  correctionText,
  promptKeyLabel,
  rangeFromPreset,
  rateDeltaBadge,
  rubricPendingHint,
  rubricReviewHint,
} from "../../utils/moderator/qualityAi07.js";

/**
 * /moderator/quality — KPI chất lượng AI (GET /api/moderator/quality/stats, cache 5 phút).
 * Màu series: slot 1–2 của bảng categorical đã kiểm định (blue / orange) — cùng thứ tự ở mọi biểu đồ.
 * Mọi tỉ lệ cùng thang 0–100% nên dùng chung 1 trục y.
 */
const SERIES_1 = "#2a78d6";
const SERIES_2 = "#eb6834";
const GRID = "rgba(148,163,184,0.22)";
const TICK = { fill: "#64748b", fontSize: 11, fontWeight: 600 };
const COMPETENCY_CHART_LIMIT = 10;

const PANEL = "rounded-[20px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl sm:p-6";
const CELL = "rounded-[12px] border border-white/10 bg-white/[0.03] p-3";
const INPUT =
  "h-10 rounded-[12px] border border-white/10 bg-white/[0.04] px-3 text-sm text-white focus:border-violet-400/60 focus:outline-none";
const BTN_BASE =
  "inline-flex items-center justify-center gap-2 rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b]";

const TONE = {
  success: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  warning: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  neutral: "border-white/15 bg-white/5 text-slate-300",
};
const DELTA_TONE = { better: "success", worse: "warning", same: "neutral" };

const PRESETS = [
  { id: "7", label: "7 ngày" },
  { id: "30", label: "30 ngày" },
  { id: "90", label: "90 ngày" },
  { id: "custom", label: "Tùy chọn" },
];

/** Tỉ lệ 0–1 → % cho trục biểu đồ; null giữ null (Recharts vẽ đứt đoạn thay vì về 0 giả). */
/** Trục % tối thiểu 0–100, nới theo dữ liệu (flagRate có thể > 100% khi 1 phiên bị báo nhiều câu). */
const PCT_DOMAIN = [0, (max) => Math.max(100, Math.ceil(max / 25) * 25)];
const pct = (v) => (v === null || v === undefined ? null : Math.round(v * 1000) / 10);
const pctTooltip = (value) => (value === null || value === undefined ? "—" : `${value}%`);

function Badge({ tone = "neutral", children }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${TONE[tone] ?? TONE.neutral}`}>
      {children}
    </span>
  );
}

/** Giải thích cách tính: icon nhỏ, rê chuột / focus mới thấy, để thẻ ít chữ. */
function HelpTip({ text }) {
  if (!text) return null;
  return (
    <span tabIndex={0} title={text} className="inline-flex shrink-0 cursor-help text-slate-500 hover:text-slate-300 focus-visible:outline-none">
      <Info size={14} aria-hidden />
      <span className="sr-only">{text}</span>
    </span>
  );
}

/** Khối nhóm số liệu: icon + tiêu đề + liên kết, nội dung bên dưới. */
function Group({ icon: Icon, title, subtitle, link, children, className = "" }) {
  return (
    <section className={`${PANEL} ${className}`}>
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-violet-400/30 bg-violet-400/10 text-[#c4b5fd]">
          <Icon size={18} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-white">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs font-semibold text-slate-400">{subtitle}</p> : null}
        </div>
        {link ? (
          <Link to={link.to} className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-violet-300 hover:underline">
            {link.label}
            <ChevronRight size={14} aria-hidden />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Một chỉ số: nhãn + số lớn + dòng phụ ngắn. `alert`: chỉ số cần chú ý → viền vàng + icon + chữ "Cần xử lý"
 * (trạng thái không chỉ bằng màu).
 */
function Metric({ label, value, sub, help, alert = false, big = false }) {
  return (
    <div className={`${CELL} ${alert ? "border-amber-400/40 bg-amber-400/10" : ""}`}>
      <div className="flex items-center gap-1.5">
        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-400">{label}</p>
        <HelpTip text={help} />
      </div>
      <p className={`mt-1 font-black text-white ${big ? "text-3xl" : "text-2xl"}`}>{value}</p>
      {alert ? (
        <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-amber-300">
          <AlertTriangle size={12} className="shrink-0" aria-hidden />
          Cần xử lý
        </p>
      ) : null}
      {sub ? <p className="mt-1 text-xs font-semibold text-slate-400">{sub}</p> : null}
    </div>
  );
}

function ChartCard({ title, subtitle, children, table }) {
  return (
    <section className={PANEL}>
      <h3 className="text-base font-bold text-white">{title}</h3>
      {subtitle ? <p className="mt-0.5 text-xs font-semibold text-slate-400">{subtitle}</p> : null}
      <div className="mt-4 h-72">{children}</div>
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-bold text-violet-300">Xem dạng bảng</summary>
        <div className="mt-2 overflow-x-auto">{table}</div>
      </details>
    </section>
  );
}

function DataTable({ columns, rows }) {
  if (!rows.length) return <p className="text-xs text-slate-400">Chưa có dữ liệu.</p>;
  return (
    <table className="w-full text-left text-xs">
      <thead className="text-slate-400">
        <tr>{columns.map((c) => <th key={c.key} className={`py-1.5 pr-3 font-bold ${c.numeric ? "text-right" : ""}`}>{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-white/10 text-slate-300">
            {columns.map((c) => (
              <td key={c.key} className={`py-1.5 pr-3 ${c.numeric ? "text-right tabular-nums" : ""}`}>{c.render ? c.render(r) : r[c.key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DeltaBadge({ value }) {
  const delta = rateDeltaBadge(value);
  if (!delta.tone) return <span className="text-xs text-slate-500">—</span>;
  return <Badge tone={DELTA_TONE[delta.tone]}>{delta.text}</Badge>;
}

/** AI-07: mỗi lần đổi version prompt chấm điểm / sinh câu, tỉ lệ bị sửa của bản trước và bản sau. */
function VersionChanges({ changes }) {
  return (
    <Group
      icon={GitBranch}
      title="Lịch sử đổi version prompt"
      subtitle="Tỉ lệ bị sửa của bản trước và bản sau. Giảm là tốt hơn."
      link={{ to: "/moderator/ai-improvements", label: "Cải tiến AI" }}
    >
      {changes.length ? (
        <ol className="space-y-2">
          {changes.map((c, i) => {
            const rollback = c.change === "rollback";
            const Icon = rollback ? Undo2 : Rocket;
            return (
              <li
                key={`${c.promptKey}-${c.toVersion}-${c.activatedAt}-${i}`}
                className={`${CELL} flex flex-col gap-3 sm:flex-row sm:items-center`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300">
                    <Icon size={16} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white">{changeTitle(c)}</p>
                    <p className="mt-0.5 text-xs font-semibold text-slate-400">
                      {promptKeyLabel(c.promptKey)} · {formatDateTime(c.activatedAt)}
                      {c.proposal ? (
                        <>
                          {" · "}
                          <Link to="/moderator/ai-improvements" className="text-violet-300 hover:underline">
                            Từ đề xuất cải tiến AI
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-11 text-xs tabular-nums sm:pl-0">
                  <span className="text-slate-400">{correctionText(c.before)}</span>
                  <ArrowRight size={12} className="shrink-0 text-slate-500" aria-hidden />
                  <span className="font-bold text-white">{correctionText(c.after)}</span>
                  <DeltaBadge value={c.rateDelta} />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-slate-400">Chưa có lần đổi version nào. Duyệt một đề xuất ở trang Cải tiến AI để bắt đầu so sánh.</p>
      )}
    </Group>
  );
}

const EmptyChart = () => (
  <div className="flex h-full items-center justify-center text-sm text-slate-400">Chưa có dữ liệu trong kỳ.</div>
);

export function ModeratorQuality() {
  const [preset, setPreset] = useState("30");
  const [range, setRange] = useState({ from: "", to: "" });
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const params = {
      ...(range.from && { from: new Date(`${range.from}T00:00:00`).toISOString() }),
      ...(range.to && { to: new Date(`${range.to}T23:59:59`).toISOString() }),
    };
    const res = await tryApi(() => moderatorApi.getQualityStats(params), { fallback: "Không tải được số liệu chất lượng." });
    setLoading(false);
    if (res.success) setStats(res.stats);
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  const choosePreset = (id) => {
    setPreset(id);
    if (id !== "custom") setRange(rangeFromPreset(id));
  };

  const weekly = (stats?.weeklyTrend ?? []).map((w) => ({ ...w, flag: pct(w.flagRate), approval: pct(w.approvalRate) }));
  const competencies = stats?.byCompetency ?? [];
  const competencyChart = competencies
    .filter((c) => c.flagCount > 0 || c.deprecated > 0)
    .slice(0, COMPETENCY_CHART_LIMIT)
    .map((c) => ({ ...c, name: competencyLabel(c.competencyId) }));
  const versions = (stats?.byPromptVersion ?? []).map((v) => ({ ...v, flag: pct(v.flagRate), approval: pct(v.approvalRate) }));
  const sr = stats?.sessionReviews;
  const rb = stats?.rubrics;

  return (
    <div className="space-y-5">
      <ModeratorPageHeader title="Chất lượng AI" subtitle="AI chấm có sát moderator không, và việc kiểm định đang tồn đọng ở đâu." />

      {/* Chọn kỳ */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Chọn kỳ">
          {PRESETS.map((p) => {
            const active = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-button-surface="none"
                onClick={() => choosePreset(p.id)}
                className={`${BTN_BASE} h-8 px-3 text-xs ${
                  active ? "is-active border border-[#b8ff78] bg-[#93f72b] text-[#131f00]" : "border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        {preset === "custom" ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="quality-from">Từ ngày</label>
            <input id="quality-from" type="date" className={INPUT} value={range.from} max={range.to || undefined} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
            <span className="text-xs font-semibold text-slate-400">đến</span>
            <label className="sr-only" htmlFor="quality-to">Đến ngày</label>
            <input id="quality-to" type="date" className={INPUT} value={range.to} min={range.from || undefined} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </div>
        ) : null}
        <span className="ml-auto inline-flex items-center gap-2 text-xs font-semibold text-slate-400">
          {loading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null}
          Làm mới mỗi 5 phút
          <button
            type="button"
            data-button-surface="none"
            onClick={load}
            className={`${BTN_BASE} h-8 border border-white/15 bg-white/5 px-3 text-xs text-white hover:border-violet-400/60 hover:bg-white/10`}
          >
            <RefreshCw size={14} aria-hidden />
            Tải lại
          </button>
        </span>
      </div>

      {loading && !stats ? (
        <div role="status" className="space-y-4">
          <div className="h-40 animate-pulse rounded-[20px] bg-white/10" />
          <div className="grid gap-4 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-44 animate-pulse rounded-[20px] bg-white/10" />)}
          </div>
          <span className="sr-only">Đang tải…</span>
        </div>
      ) : null}

      {stats ? (
        <>
          {/* 1. AI chấm có đúng không */}
          <Group icon={Gauge} title="Độ chính xác của AI" subtitle="AI chấm so với moderator chấm lại">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric
                big
                label="Đồng thuận AI – moderator"
                value={formatRate(stats.aiModeratorAgreement)}
                sub={`${stats.overrides} lần chấm lại · lệch TB ${stats.meanAbsoluteDiff ?? "—"}`}
                help="Tỉ lệ câu AI chấm lệch ≤ 0,5 điểm so với điểm moderator chấm lại."
              />
              <Metric
                big
                label="Câu bị sửa điểm khi chốt"
                value={sr ? formatRate(sr.changedQuestionRate) : "—"}
                help="Điểm chốt khác điểm AI (làm tròn), không tính câu ứng viên không trả lời."
              />
              <Metric
                big
                label="Tỉ lệ bị báo"
                value={formatRate(stats.flagRate, 1)}
                help="Số báo cáo kết quả AI / số phiên hoàn thành trong kỳ."
              />
              <Metric
                big
                label="Chấm thiếu tiêu chí"
                value={formatRate(stats.incompleteEvalRate, 1)}
                help="Số câu AI chấm thiếu trường / tổng câu được chấm."
              />
            </div>
          </Group>

          {/* 2. Việc đang chờ */}
          <div className="grid gap-5 lg:grid-cols-3">
            {sr ? (
              <Group icon={UserCheck} title="Duyệt buổi phỏng vấn" link={{ to: "/moderator/session-reviews", label: "Mở" }}>
                <div className="grid grid-cols-2 gap-3">
                  <Metric label="Chờ duyệt" value={sr.pending} sub={`${sr.inReview} đang có người giữ`} />
                  <Metric
                    label="Chờ quá 24 giờ"
                    value={sr.overdue24h}
                    alert={sr.overdue24h > 0}
                    help="Trang kết quả hứa với ứng viên: thường có kết quả trong 24 giờ."
                  />
                  <Metric label="Đã chốt trong kỳ" value={sr.finalizedInPeriod} />
                  <Metric label="Trung vị để chốt" value={formatHours(sr.medianTimeToFinalizeHours)} help="Từ lúc AI chấm xong tới lúc moderator chốt." />
                </div>
              </Group>
            ) : null}

            <Group icon={Inbox} title="Hàng đợi kiểm định" link={{ to: "/moderator/queue", label: "Mở" }}>
              <div className="grid grid-cols-2 gap-3">
                <Metric label="Mục mới" value={stats.queue.open} />
                <Metric label="Đang xử lý" value={stats.queue.inReview} />
                <Metric label="Xong trong kỳ" value={stats.queue.resolvedInPeriod} />
                <Metric label="Trung vị xử lý" value={formatHours(stats.queue.medianTimeToResolveHours)} help="Từ lúc tạo mục tới lúc xử lý xong." />
              </div>
            </Group>

            {rb ? (
              <Group icon={Building2} title="Rubric doanh nghiệp" link={{ to: "/moderator/rubrics", label: "Mở" }}>
                <div className="grid grid-cols-2 gap-3">
                  <Metric label="Chờ duyệt" value={rb.pendingReview} alert={(rb.pendingOver7d ?? 0) > 0} help={rubricPendingHint(rb)} />
                  <Metric label="Trung vị duyệt" value={formatHours(rb.medianReviewHours)} help={rubricReviewHint(rb)} />
                  <Metric label="Duyệt trong kỳ" value={rb.approvedInPeriod} />
                  <Metric label="Từ chối trong kỳ" value={rb.rejectedInPeriod} />
                </div>
              </Group>
            ) : null}
          </div>

          {/* 3. Ngân hàng câu hỏi */}
          <Group icon={Library} title="Ngân hàng câu hỏi" link={{ to: "/moderator/questions", label: "Mở" }}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric
                label="Chờ duyệt"
                value={stats.bank.byStatus.pending_review}
                alert={stats.bank.pendingOver7d > 0}
                sub={stats.bank.pendingOver7d > 0 ? `${stats.bank.pendingOver7d} câu chờ quá 7 ngày` : null}
              />
              <Metric label="Tỉ lệ duyệt" value={formatRate(stats.approvalRate)} help="Duyệt / (duyệt + khai tử) trong kỳ." />
              <Metric label="Duyệt sau khi sửa" value={formatRate(stats.editRate)} help="Câu được duyệt có chỉnh sửa / tổng câu duyệt." />
              <Metric
                label="Đã duyệt · khai tử"
                value={`${stats.bank.byStatus.approved} · ${stats.bank.byStatus.deprecated}`}
                help="Tổng câu đang ở trạng thái đã duyệt và khai tử."
              />
            </div>
          </Group>

          {/* 4. Prompt */}
          {stats.promptVersionChanges ? <VersionChanges changes={stats.promptVersionChanges} /> : null}

          {/* 5. Xu hướng */}
          <div className="flex items-center gap-2 pt-1">
            <BarChart3 size={18} className="text-[#c4b5fd]" aria-hidden />
            <h2 className="text-lg font-black text-white">Xu hướng</h2>
          </div>

          <ChartCard
            title="Theo tuần"
            subtitle="Tỉ lệ bị báo và tỉ lệ duyệt, tuần bắt đầu thứ Hai"
            table={
              <DataTable
                rows={weekly}
                columns={[
                  { key: "week", label: "Tuần" },
                  { key: "flag", label: "Tỉ lệ bị báo", numeric: true, render: (r) => formatRate(r.flagRate, 1) },
                  { key: "approval", label: "Tỉ lệ duyệt", numeric: true, render: (r) => formatRate(r.approvalRate) },
                  { key: "reports", label: "Báo cáo", numeric: true },
                  { key: "completedSessions", label: "Phiên hoàn thành", numeric: true },
                ]}
              />
            }
          >
            {weekly.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weekly} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
                  <XAxis dataKey="week" axisLine={false} tickLine={false} tick={TICK} />
                  <YAxis axisLine={false} tickLine={false} tick={TICK} unit="%" domain={PCT_DOMAIN} width={48} />
                  <Tooltip formatter={pctTooltip} labelFormatter={(w) => `Tuần ${w}`} />
                  <Legend />
                  <Line isAnimationActive={false} type="monotone" dataKey="flag" name="Tỉ lệ bị báo" stroke={SERIES_1} strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} connectNulls={false} />
                  <Line isAnimationActive={false} type="monotone" dataKey="approval" name="Tỉ lệ duyệt" stroke={SERIES_2} strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : <EmptyChart />}
          </ChartCard>

          <div className="grid gap-5 lg:grid-cols-2">
            <ChartCard
              title="Theo năng lực"
              subtitle={`${COMPETENCY_CHART_LIMIT} năng lực bị báo và khai tử nhiều nhất`}
              table={
                <DataTable
                  rows={competencies}
                  columns={[
                    { key: "competencyId", label: "Năng lực", render: (r) => competencyLabel(r.competencyId) },
                    { key: "flagCount", label: "Bị báo", numeric: true },
                    { key: "deprecated", label: "Khai tử", numeric: true },
                    { key: "total", label: "Tổng câu", numeric: true },
                  ]}
                />
              }
            >
              {competencyChart.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={competencyChart} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={GRID} />
                    <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={TICK} />
                    <YAxis type="category" dataKey="name" width={170} axisLine={false} tickLine={false} tick={{ ...TICK, fontSize: 11 }} />
                    <Tooltip cursor={{ fill: "rgba(110,53,232,0.06)" }} />
                    <Legend />
                    <Bar isAnimationActive={false} dataKey="flagCount" name="Bị báo" fill={SERIES_1} radius={[0, 4, 4, 0]} maxBarSize={14} />
                    <Bar isAnimationActive={false} dataKey="deprecated" name="Khai tử" fill={SERIES_2} radius={[0, 4, 4, 0]} maxBarSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <EmptyChart />}
            </ChartCard>

            <ChartCard
              title="Theo phiên bản prompt"
              subtitle="Tỉ lệ bị báo và tỉ lệ duyệt của từng version"
              table={
                <DataTable
                  rows={versions}
                  columns={[
                    { key: "promptVersion", label: "Prompt version" },
                    { key: "flag", label: "Tỉ lệ bị báo", numeric: true, render: (r) => formatRate(r.flagRate, 1) },
                    { key: "approval", label: "Tỉ lệ duyệt", numeric: true, render: (r) => formatRate(r.approvalRate) },
                    { key: "reports", label: "Báo cáo", numeric: true },
                  ]}
                />
              }
            >
              {versions.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={versions} margin={{ top: 8, right: 16, left: 0, bottom: 0 }} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
                    <XAxis dataKey="promptVersion" axisLine={false} tickLine={false} tick={TICK} />
                    <YAxis axisLine={false} tickLine={false} tick={TICK} unit="%" domain={PCT_DOMAIN} width={48} />
                    <Tooltip formatter={pctTooltip} cursor={{ fill: "rgba(110,53,232,0.06)" }} />
                    <Legend />
                    <Bar isAnimationActive={false} dataKey="flag" name="Tỉ lệ bị báo" fill={SERIES_1} radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar isAnimationActive={false} dataKey="approval" name="Tỉ lệ duyệt" fill={SERIES_2} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              ) : <EmptyChart />}
            </ChartCard>
          </div>
        </>
      ) : null}
    </div>
  );
}
