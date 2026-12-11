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
import { moderatorApi } from "../../api/moderatorApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { Link } from "react-router";
import { competencyLabel, formatDateTime, formatHours, formatRate } from "../../utils/moderator/moderationLabels.js";
import {
  changeTitle,
  correctionText,
  promptKeyLabel,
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

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const inputClass = "h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#6E35E8] focus:outline-none";

/** Tỉ lệ 0–1 → % cho trục biểu đồ; null giữ null (Recharts vẽ đứt đoạn thay vì về 0 giả). */
/** Trục % tối thiểu 0–100, nới theo dữ liệu (flagRate có thể > 100% khi 1 phiên bị báo nhiều câu). */
const PCT_DOMAIN = [0, (max) => Math.max(100, Math.ceil(max / 25) * 25)];
const pct = (v) => (v === null || v === undefined ? null : Math.round(v * 1000) / 10);
const pctTooltip = (value) => (value === null || value === undefined ? "—" : `${value}%`);

/** `compact`: giá trị là cụm chữ (vd. "3 mới · 0 đang xử lý") — cỡ nhỏ hơn để không gãy dòng. */
function Tile({ label, value, hint, compact = false }) {
  return (
    <div className={card}>
      <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">{label}</p>
      <p className={`mt-2 font-extrabold tabular-nums text-slate-900 ${compact ? "text-lg leading-snug" : "text-2xl"}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function ChartCard({ title, subtitle, children, table }) {
  return (
    <section className={card}>
      <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
      {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
      <div className="mt-4 h-72">{children}</div>
      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-bold text-[#6E35E8]">Xem dạng bảng</summary>
        <div className="mt-2 overflow-x-auto">{table}</div>
      </details>
    </section>
  );
}

function DataTable({ columns, rows }) {
  if (!rows.length) return <p className="text-xs text-slate-500">Chưa có dữ liệu.</p>;
  return (
    <table className="w-full text-left text-xs">
      <thead className="text-slate-500">
        <tr>{columns.map((c) => <th key={c.key} className={`py-1.5 pr-3 font-bold ${c.numeric ? "text-right" : ""}`}>{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-slate-100 text-slate-700">
            {columns.map((c) => (
              <td key={c.key} className={`py-1.5 pr-3 ${c.numeric ? "text-right tabular-nums" : ""}`}>{c.render ? c.render(r) : r[c.key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const DELTA_TONE = {
  better: "border-emerald-200 bg-emerald-50 text-emerald-700",
  worse: "border-amber-200 bg-amber-50 text-amber-800",
  same: "border-[#ddd3f5] bg-[#f6f3fc] text-[#5b5772]",
};

const ProposalLink = () => (
  <Link to="/moderator/ai-improvements" className="mt-0.5 block font-semibold text-violet-300 hover:underline">
    Từ đề xuất cải tiến AI
  </Link>
);

function DeltaBadge({ value }) {
  const delta = rateDeltaBadge(value);
  if (!delta.tone) return <span className="text-slate-500">—</span>;
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${DELTA_TONE[delta.tone]}`}>
      {delta.text}
    </span>
  );
}

/** AI-07: mỗi lần đổi version prompt chấm điểm / sinh câu, tỉ lệ bị sửa của bản trước và bản sau. */
function VersionChanges({ changes }) {
  return (
    <section className={card}>
      <h3 className="text-sm font-extrabold text-slate-900">Tỉ lệ bị sửa trước / sau mỗi lần đổi version</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        Chấm điểm: câu bị moderator chấm lại / câu đã chấm. Sinh câu hỏi: câu bị sửa hoặc khai tử / câu đã duyệt hoặc khai tử.
        Tính trên toàn bộ dữ liệu của từng version, không theo kỳ. Giảm là tốt hơn.
      </p>
      {changes.length ? (
        <>
        {/* Điện thoại: mỗi lần đổi một khối, không cuộn ngang. */}
        <ul className="mt-4 space-y-3 sm:hidden">
          {changes.map((c, i) => (
            <li key={`m-${c.promptKey}-${c.toVersion}-${c.activatedAt}-${i}`} className="border-t border-slate-100 pt-3 text-xs text-slate-700">
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-slate-900">{changeTitle(c)}</span>
                <DeltaBadge value={c.rateDelta} />
              </div>
              <p className="mt-0.5 text-slate-500">
                {promptKeyLabel(c.promptKey)} · {formatDateTime(c.activatedAt)}
              </p>
              <dl className="mt-1.5 grid grid-cols-2 gap-2 tabular-nums">
                <div>
                  <dt className="text-slate-500">Bản trước</dt>
                  <dd>{correctionText(c.before)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Bản sau</dt>
                  <dd>{correctionText(c.after)}</dd>
                </div>
              </dl>
              {c.proposal ? <ProposalLink /> : null}
            </li>
          ))}
        </ul>
        <div className="mt-4 hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="text-slate-500">
              <tr>
                <th scope="col" className="py-1.5 pr-3 font-bold">Thời điểm</th>
                <th scope="col" className="py-1.5 pr-3 font-bold">Prompt</th>
                <th scope="col" className="py-1.5 pr-3 font-bold">Thay đổi</th>
                <th scope="col" className="py-1.5 pr-3 text-right font-bold">Bản trước</th>
                <th scope="col" className="py-1.5 pr-3 text-right font-bold">Bản sau</th>
                <th scope="col" className="py-1.5 text-right font-bold">Chênh</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c, i) => {
                return (
                  <tr key={`${c.promptKey}-${c.toVersion}-${c.activatedAt}-${i}`} className="border-t border-slate-100 align-top text-slate-700">
                    <td className="py-2 pr-3 tabular-nums">{formatDateTime(c.activatedAt)}</td>
                    <td className="py-2 pr-3">{promptKeyLabel(c.promptKey)}</td>
                    <td className="py-2 pr-3">
                      <span className="font-semibold text-slate-900">{changeTitle(c)}</span>
                      {c.proposal ? (
                        <ProposalLink />
                      ) : null}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{correctionText(c.before)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{correctionText(c.after)}</td>
                    <td className="py-2 text-right">
                      <DeltaBadge value={c.rateDelta} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <p className="mt-4 text-sm text-slate-500">Chưa có lần đổi version nào. Duyệt một đề xuất ở trang Cải tiến AI để bắt đầu so sánh.</p>
      )}
    </section>
  );
}

const EmptyChart = () => (
  <div className="flex h-full items-center justify-center text-sm text-slate-500">Chưa có dữ liệu trong kỳ.</div>
);

export function ModeratorQuality() {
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

  const weekly = (stats?.weeklyTrend ?? []).map((w) => ({ ...w, flag: pct(w.flagRate), approval: pct(w.approvalRate) }));
  const competencies = stats?.byCompetency ?? [];
  const competencyChart = competencies
    .filter((c) => c.flagCount > 0 || c.deprecated > 0)
    .slice(0, COMPETENCY_CHART_LIMIT)
    .map((c) => ({ ...c, name: competencyLabel(c.competencyId) }));
  const versions = (stats?.byPromptVersion ?? []).map((v) => ({ ...v, flag: pct(v.flagRate), approval: pct(v.approvalRate) }));

  return (
    <div className="space-y-5">
      <ModeratorPageHeader
        title="Chất lượng AI"
        subtitle="Mặc định 30 ngày gần nhất. Số liệu được làm mới mỗi 5 phút."
        actions={<>
          <label className="flex flex-col gap-1 text-[10px] font-black uppercase tracking-widest text-slate-300">
            Từ ngày
            <input type="date" className={inputClass} value={range.from} max={range.to || undefined} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
          </label>
          <label className="flex flex-col gap-1 text-[10px] font-black uppercase tracking-widest text-slate-300">
            Đến ngày
            <input type="date" className={inputClass} value={range.to} min={range.from || undefined} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </label>
          {range.from || range.to ? (
            <button type="button" className="h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50" onClick={() => setRange({ from: "", to: "" })}>
              30 ngày gần nhất
            </button>
          ) : null}
        </>}
      />

      {loading && !stats ? <p className="text-sm text-slate-300">Đang tải…</p> : null}

      {stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="Tỉ lệ duyệt" value={formatRate(stats.approvalRate)} hint="Duyệt / (duyệt + khai tử) trong kỳ" />
            <Tile label="Tỉ lệ duyệt sau sửa" value={formatRate(stats.editRate)} hint="Câu duyệt có chỉnh sửa / tổng câu duyệt" />
            <Tile label="Tỉ lệ bị báo" value={formatRate(stats.flagRate, 1)} hint="Báo cáo AI / phiên hoàn thành" />
            <Tile label="Chấm thiếu tiêu chí" value={formatRate(stats.incompleteEvalRate, 1)} hint="Câu chấm thiếu / tổng câu được chấm" />
            <Tile
              label="Đồng thuận AI – moderator"
              value={formatRate(stats.aiModeratorAgreement)}
              hint={`Lệch ≤ 0.5 điểm · ${stats.overrides} lần chấm lại · lệch TB ${stats.meanAbsoluteDiff ?? "—"}`}
            />
            <Tile
              label="Ngân hàng câu hỏi"
              compact
              value={`${stats.bank.byStatus.pending_review} chờ duyệt`}
              hint={`${stats.bank.pendingOver7d} câu chờ quá 7 ngày · ${stats.bank.byStatus.approved} đã duyệt · ${stats.bank.byStatus.deprecated} khai tử`}
            />
            <Tile
              label="Hàng đợi"
              compact
              value={`${stats.queue.open} mới · ${stats.queue.inReview} đang xử lý`}
              hint={`${stats.queue.resolvedInPeriod} mục xử lý xong trong kỳ`}
            />
            <Tile label="Thời gian xử lý (trung vị)" value={formatHours(stats.queue.medianTimeToResolveHours)} hint="Từ lúc tạo tới lúc xử lý xong" />
          </div>

          {stats.sessionReviews ? (
            <section aria-labelledby="quality-session-reviews" className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 id="quality-session-reviews" className="text-lg font-black text-white">Duyệt buổi phỏng vấn AI</h2>
                <Link to="/moderator/session-reviews" className="text-xs font-bold text-violet-200 hover:underline">Mở danh sách duyệt</Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <Tile
                  label="Buổi chờ duyệt"
                  value={stats.sessionReviews.pending}
                  hint={`${stats.sessionReviews.inReview} buổi đang có người giữ`}
                />
                <Tile
                  label="Chờ quá 24 giờ"
                  value={stats.sessionReviews.overdue24h}
                  hint="Trang kết quả hứa với ứng viên: thường trong 24 giờ"
                />
                <Tile
                  label="Đã chốt trong kỳ"
                  value={stats.sessionReviews.finalizedInPeriod}
                  hint={`Trung vị ${formatHours(stats.sessionReviews.medianTimeToFinalizeHours)} từ lúc AI chấm xong`}
                />
                <Tile
                  label="Câu bị sửa điểm"
                  value={formatRate(stats.sessionReviews.changedQuestionRate)}
                  hint="Điểm chốt khác điểm AI (làm tròn), không tính câu không trả lời"
                />
              </div>
            </section>
          ) : null}

          {stats.rubrics ? (
            <section aria-labelledby="quality-rubrics" className="space-y-3">
              <h2 id="quality-rubrics" className="text-lg font-black text-white">Rubric doanh nghiệp</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <Tile label="Rubric chờ duyệt" value={stats.rubrics.pendingReview} hint={rubricPendingHint(stats.rubrics)} />
                <Tile
                  label="Đã xử lý trong kỳ"
                  compact
                  value={`${stats.rubrics.approvedInPeriod} duyệt · ${stats.rubrics.rejectedInPeriod} từ chối`}
                  hint="Theo thời điểm Platform Moderator duyệt / từ chối"
                />
                <Tile
                  label="Thời gian duyệt (trung vị)"
                  value={formatHours(stats.rubrics.medianReviewHours)}
                  hint={rubricReviewHint(stats.rubrics)}
                />
              </div>
            </section>
          ) : null}

          {stats.promptVersionChanges ? <VersionChanges changes={stats.promptVersionChanges} /> : null}

          <ChartCard
            title="Xu hướng theo tuần"
            subtitle="Tỉ lệ bị báo và tỉ lệ duyệt, theo tuần bắt đầu thứ Hai"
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
              subtitle={`Số lần bị báo và số câu khai tử — ${COMPETENCY_CHART_LIMIT} năng lực có vấn đề nhiều nhất`}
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
                    <YAxis type="category" dataKey="name" width={170} axisLine={false} tickLine={false} tick={{ ...TICK, fontSize: 10 }} />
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
              subtitle="Chỉ báo prompt drift: tỉ lệ bị báo / tỉ lệ duyệt theo từng version"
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
