import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, ArrowRight, Bot, Clock, DollarSign, History, ShieldAlert, ShieldCheck, UserCheck } from "lucide-react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatDateTime } from "../../utils/moderator/moderationLabels.js";
import {
  DAY_OPTIONS,
  activationWho,
  channelOf,
  correctionTone,
  formatRate,
  formatUsd,
  gateOf,
  touchpointAlerts,
} from "../../utils/moderator/aiControl.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { card, btnGhost, sectionTitle } from "./questionBank/shared.jsx";
import { FormSelect } from "../../components/ui/FormSelect.jsx";

/**
 * Đề xuất bd (REQ PM-06, PM-04): một chỗ trả lời "AI trên hệ thống có phát triển dưới sự kiểm soát của con người không".
 * Mỗi điểm AI: việc AI làm, cổng con người, bản prompt đang chạy và ai bật, số lượt, chi phí, việc chờ người,
 * tỉ lệ kết quả bị người sửa. Bên dưới là lịch sử bật / rollback từng prompt.
 */

const pill = "inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-bold leading-5";
const TONE_TEXT = { high: "text-rose-700", medium: "text-amber-700", low: "text-emerald-700", neutral: "text-slate-800" };

function Pill({ className, children }) {
  return <span className={`${pill} ${className}`}>{children}</span>;
}

function Tile({ icon: Icon, label, value, hint, alert }) {
  return (
    <div className={`${card} flex items-start gap-3 p-4 ${alert ? "border-rose-300" : ""}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${alert ? "bg-rose-500/10 text-rose-600" : "bg-violet-500/10 text-[#6E35E8]"}`}>
        <Icon size={18} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className={`text-2xl font-black tabular-nums ${alert ? "text-rose-700" : "text-slate-900"}`}>{value}</p>
        <p className="text-xs font-bold text-slate-600">{label}</p>
        {hint ? <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p> : null}
      </div>
    </div>
  );
}

function Metric({ label, value, sub, tone = "neutral" }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-bold text-slate-500">{label}</p>
      <p className={`text-base font-black tabular-nums ${TONE_TEXT[tone]}`}>{value}</p>
      {sub ? <p className="text-[11px] text-slate-500">{sub}</p> : null}
    </div>
  );
}

function PromptLine({ prompt }) {
  const last = prompt.lastActivation;
  const ch = last ? channelOf(last.channel) : null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span className="font-bold text-slate-700">{prompt.label}</span>
      <Pill className="border-violet-500/30 bg-violet-500/10 text-violet-700">{prompt.runningVersion}</Pill>
      {prompt.exampleCount ? <span className="text-slate-500">{prompt.exampleCount} ví dụ dạy AI</span> : null}
      <span className="text-slate-500">
        · {activationWho(last)}
        {last?.at ? ` · ${formatDateTime(last.at)}` : ""}
      </span>
      {ch ? <Pill className={ch.className}>{ch.label}</Pill> : null}
    </div>
  );
}

function TouchpointCard({ t, days }) {
  const gate = gateOf(t.gate?.type);
  const alerts = touchpointAlerts(t);
  const tone = correctionTone(t.correction);
  return (
    <article className={`${card} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black text-slate-900">{t.name}</h3>
            <Pill className={gate.className}>{gate.label}</Pill>
          </div>
          <p className="mt-1 text-sm text-slate-700">{t.does}</p>
          <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-600">
            <UserCheck size={15} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />
            <span>{t.gate?.text}</span>
          </p>
        </div>
        <Link to={t.link} className={btnGhost}>
          Mở trang duyệt <ArrowRight size={14} aria-hidden />
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-4">
        <Metric label={`Lượt chạy ${days} ngày`} value={(t.usage?.runs ?? 0).toLocaleString("vi-VN")} />
        <Metric label="Chi phí" value={formatUsd(t.usage?.costUsd)} />
        <Metric
          label="Chờ người"
          value={t.pending === null || t.pending === undefined ? "—" : t.pending.toLocaleString("vi-VN")}
          sub={t.pendingLabel}
          tone={t.pending ? "medium" : "neutral"}
        />
        <Metric
          label={t.correctionLabel ?? "Bị người sửa"}
          value={t.correction ? formatRate(t.correction.rate) : "—"}
          sub={t.correction ? `${t.correction.corrected}/${t.correction.sample} mẫu` : "Không đo"}
          tone={tone}
        />
      </div>

      {t.prompts?.length || t.externalPrompt ? (
        <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3">
          {t.prompts.map((p) => <PromptLine key={p.key} prompt={p} />)}
          {t.externalPrompt ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className="font-bold text-slate-700">Prompt service Python</span>
              {t.externalPrompt.version ? (
                <>
                  <Pill className="border-violet-500/30 bg-violet-500/10 text-violet-700">{t.externalPrompt.version}</Pill>
                  <span className="text-slate-500">
                    · thấy lần cuối {formatDateTime(t.externalPrompt.seenAt)}
                    {t.externalPrompt.versions?.length > 1 ? ` · ${t.externalPrompt.versions.length} phiên bản trong ${days} ngày` : ""}
                  </span>
                </>
              ) : (
                <span className="text-slate-500">chưa có lượt phân tích nào ghi phiên bản</span>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {alerts.length ? (
        <ul className="mt-3 space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-semibold text-amber-800">
          {alerts.map((a) => (
            <li key={a} className="flex items-start gap-1.5">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />
              {a}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

function PromptHistory({ prompts }) {
  const [key, setKey] = useState(prompts[0]?.key ?? "");
  const current = prompts.find((p) => p.key === key) ?? prompts[0];
  if (!current) return null;
  return (
    <section className={`${card} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <History size={18} aria-hidden /> Lịch sử phiên bản prompt
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Mỗi lần đổi bản prompt: ai bật, lúc nào, qua kênh nào. Bản bật bằng script không qua backtest và duyệt nên bị đánh dấu đỏ.
          </p>
        </div>
        <label className="text-xs font-bold text-slate-600">
          Prompt
          <FormSelect
            className="ml-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
            value={current.key}
            onChange={(e) => setKey(e.target.value)}
          >
            {prompts.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
                {p.outsideReviewCount ? ` (${p.outsideReviewCount} ngoài luồng)` : ""}
              </option>
            ))}
          </FormSelect>
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-600">Đang chạy</span>
        <Pill className="border-violet-500/30 bg-violet-500/10 text-violet-700">{current.runningVersion}</Pill>
        <span className="text-slate-500">{current.runningSource === "code" ? "bản trong mã nguồn (chưa có bản nào trong DB)" : `${current.exampleCount} ví dụ dạy AI`}</span>
        {current.pendingProposals ? (
          <Link to="/moderator/ai-improvements" className="text-xs font-bold text-[#6E35E8] hover:underline">
            {current.pendingProposals} đề xuất chờ duyệt
          </Link>
        ) : null}
        {current.acceptsExamples ? (
          <Link to={`/moderator/ai-training-data?prompt=${current.key}`} className="text-xs font-bold text-[#6E35E8] hover:underline">
            Xem ví dụ dạy AI
          </Link>
        ) : null}
      </div>

      {current.timeline.length ? (
        <ol className="mt-4 space-y-2">
          {current.timeline.map((e, i) => {
            const ch = channelOf(e.channel);
            return (
              <li
                key={`${e.version}-${e.at}-${i}`}
                className={`rounded-xl border p-3 text-sm ${e.outsideReview ? "border-rose-300 bg-rose-500/5" : "border-slate-200"}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold tabular-nums text-slate-500">{formatDateTime(e.at)}</span>
                  <span className="font-bold text-slate-800">
                    {e.previousVersion ? `${e.previousVersion} → ` : ""}
                    {e.version}
                  </span>
                  <Pill className={ch.className}>{ch.label}</Pill>
                  <span className="text-slate-600">{e.by?.name ?? (e.channel === "sync" ? "Hệ thống" : "Không ghi người bật")}</span>
                </div>
                {e.note ? <p className="mt-1 break-words text-xs text-slate-600">{e.note}</p> : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-4 text-sm text-slate-500">Prompt này chưa từng được bật trong DB.</p>
      )}

      {current.versions.length ? (
        <details className="mt-4">
          <summary className="cursor-pointer text-xs font-bold text-slate-600">Tất cả phiên bản ({current.versions.length})</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs text-slate-500">
                  <th className="py-2 pr-3 font-bold">Phiên bản</th>
                  <th className="py-2 pr-3 font-bold">Tạo lúc</th>
                  <th className="w-px whitespace-nowrap py-2 pr-3 text-center font-bold">Ví dụ</th>
                  <th className="w-px whitespace-nowrap py-2 pr-3 text-center font-bold">Lần bật</th>
                  <th className="py-2 font-bold">Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {current.versions.map((v) => (
                  <tr key={v.version} className="border-t border-slate-200 align-top">
                    <td className="whitespace-nowrap py-2 pr-3 font-bold text-slate-800">
                      {v.version}
                      {v.active ? <Pill className="ml-2 border-emerald-500/30 bg-emerald-500/10 text-emerald-700">Đang chạy</Pill> : null}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 tabular-nums text-slate-600">{formatDateTime(v.createdAt)}</td>
                    <td className="py-2 pr-3 text-center tabular-nums text-slate-700">{v.exampleCount}</td>
                    <td className="py-2 pr-3 text-center tabular-nums text-slate-700">{v.activationCount}</td>
                    <td className="py-2 text-xs text-slate-600">{v.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </section>
  );
}

export function ModeratorAiControl() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [prompts, setPrompts] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [overview, history] = await Promise.all([
      tryApi(() => moderatorApi.getAiControl(days), { fallback: "Không tải được tổng quan kiểm soát AI." }),
      tryApi(() => moderatorApi.listPrompts(), { fallback: "Không tải được lịch sử prompt." }),
    ]);
    setLoading(false);
    if (overview.success) setData(overview);
    if (history.success) setPrompts(history.prompts ?? []);
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = data?.totals;
  const touchpoints = useMemo(() => data?.touchpoints ?? [], [data]);

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Kiểm soát AI"
        subtitle="AI chỉ tính toán. Chạy bản prompt nào, học từ dữ liệu nào và kết quả nào tới người dùng đều do Platform Moderator quyết định. Trang này liệt kê mọi chỗ AI chạy và cổng con người của từng chỗ."
        actions={
          <div className="flex gap-1 rounded-xl bg-white/10 p-1" role="group" aria-label="Khoảng thời gian">
            {DAY_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                data-button-surface="none"
                onClick={() => setDays(d)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${d === days ? "bg-white text-slate-900" : "text-slate-200 hover:bg-white/10"}`}
              >
                {d} ngày
              </button>
            ))}
          </div>
        }
      />

      {loading && !data ? (
        <div className={`${card} p-6 text-sm text-slate-500`}>Đang tải…</div>
      ) : totals ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Tile icon={Bot} label="Điểm AI đang chạy" value={touchpoints.length} hint={totals.ungated ? `${totals.ungated} chỗ chưa có cổng` : "Chỗ nào cũng có cổng người"} alert={totals.ungated > 0} />
            <Tile icon={Clock} label={`Lượt gọi AI ${days} ngày`} value={totals.runs.toLocaleString("vi-VN")} />
            <Tile icon={DollarSign} label={`Chi phí ${days} ngày`} value={formatUsd(totals.costUsd)} hint="Chưa gồm phân tích CV (Python)" />
            <Tile icon={UserCheck} label="Việc chờ người" value={totals.pending.toLocaleString("vi-VN")} />
            <Tile
              icon={totals.outsideReviewActivations ? ShieldAlert : ShieldCheck}
              label="Lần bật prompt ngoài luồng duyệt"
              value={totals.outsideReviewActivations}
              hint={totals.outsideReviewActivations ? "Xem lịch sử prompt bên dưới" : "Mọi lần đổi prompt đều qua duyệt"}
              alert={totals.outsideReviewActivations > 0}
            />
          </div>

          <h2 className={`${sectionTitle} pt-2 text-slate-300`}>Từng điểm AI</h2>
          <div className="space-y-3">
            {touchpoints.map((t) => <TouchpointCard key={t.key} t={t} days={days} />)}
          </div>

          {prompts.length ? <PromptHistory prompts={prompts} /> : null}
        </>
      ) : null}
    </div>
  );
}
