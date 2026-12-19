import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { BookOpenCheck, FlaskConical, GraduationCap, Trash2 } from "lucide-react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatDateTime } from "../../utils/moderator/moderationLabels.js";
import { formatExampleOutput, isAnchorExample, kindLabel } from "../../utils/moderator/aiImprovements.js";
import { exampleSourceText, formatMae, formatRate, removalReasonError } from "../../utils/moderator/aiControl.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { card, btnDanger, btnGhost, inputClass, labelClass } from "./questionBank/shared.jsx";

/**
 * Đề xuất bd (REQ AIS-06): dữ liệu AI học được nằm ở đâu và từ ai.
 * - Ví dụ dạy AI (few-shot) của bản prompt đang chạy, kèm nguồn: đề xuất nào thêm, ai duyệt, bao nhiêu lượt kiểm duyệt.
 * - Gỡ ví dụ: không sửa bản đang chạy mà tạo đề xuất mới, chấm thử trên bộ chuẩn rồi duyệt ở trang Cải tiến AI.
 * - Bộ chuẩn AI-01: 20 câu do người chấm, dùng để đo mọi bản prompt chấm điểm trước khi bật.
 */

const pill = "inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-bold leading-5";
const VERDICT = {
  better: { label: "Lệch ít hơn", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" },
  worse: { label: "Lệch nhiều hơn", className: "border-rose-500/30 bg-rose-500/10 text-rose-700" },
  same: { label: "Không đổi", className: "border-slate-400/40 bg-slate-500/10 text-slate-600" },
};
const PROPOSAL_STATUS = { proposed: "Chờ duyệt", approved: "Đã duyệt", rejected: "Từ chối", rolled_back: "Đã rollback" };

function ExampleCard({ example, selected, onToggle, selectable }) {
  const src = example.source;
  return (
    <div className={`${card} overflow-hidden ${selected ? "border-rose-400" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5">
        {selectable ? (
          <input
            type="checkbox"
            className="h-4 w-4 accent-rose-600"
            checked={selected}
            onChange={onToggle}
            aria-label={`Chọn ví dụ ${example.index + 1} để gỡ`}
          />
        ) : null}
        <span className="text-sm font-black text-slate-900">Ví dụ {example.index + 1}</span>
        <span className="text-xs text-slate-600">{exampleSourceText(src)}</span>
        {src?.type === "proposal" ? (
          <span className="text-xs text-slate-500">
            · duyệt bởi {src.approvedBy?.name ?? "Platform Moderator"}
            {src.approvedAt ? ` lúc ${formatDateTime(src.approvedAt)}` : ""}
          </span>
        ) : null}
        {src?.backtestVerdict ? <span className={`${pill} ${VERDICT[src.backtestVerdict]?.className ?? ""}`}>{VERDICT[src.backtestVerdict]?.label ?? src.backtestVerdict}</span> : null}
        {src?.type === "proposal" ? (
          <Link to={`/moderator/ai-improvements?open=${src.proposalId}`} className="ml-auto text-xs font-bold text-[#6E35E8] hover:underline">
            Xem đề xuất gốc
          </Link>
        ) : null}
      </div>
      <div className="grid text-sm md:grid-cols-2 md:divide-x md:divide-slate-200">
        <div className="p-4">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Đầu vào</p>
          <p className="mt-1 line-clamp-[8] whitespace-pre-line break-words text-slate-700">{example.input}</p>
        </div>
        <div className="border-t border-slate-200 p-4 md:border-t-0">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Kết quả chuẩn AI phải học</p>
          <p className="mt-1 whitespace-pre-line break-words font-semibold text-slate-900">{isAnchorExample(example) ? example.output : formatExampleOutput(example)}</p>
          {example.note ? <p className="mt-2 text-xs text-slate-500">Ghi chú: {example.note}</p> : null}
        </div>
      </div>
    </div>
  );
}

function ExamplesSection({ promptKey, onRemoved }) {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await tryApi(() => moderatorApi.getPromptExamples(promptKey), { fallback: "Không tải được ví dụ dạy AI." });
    if (res.success) setData(res);
    setSelected(new Set());
    setReason("");
  }, [promptKey]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) return <div className={`${card} p-6 text-sm text-slate-500`}>Đang tải…</div>;

  const canRemove = data.acceptsExamples && !data.pendingRemoval;
  const reasonError = removalReasonError(reason);
  const toggle = (i) => () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const submit = async () => {
    setBusy(true);
    const res = await tryApi(
      () => moderatorApi.removePromptExamples(promptKey, { version: data.runningVersion, indexes: [...selected].sort((a, b) => a - b), reason: reason.trim() }),
      { fallback: "Không tạo được đề xuất gỡ ví dụ.", successMessage: "Đã tạo đề xuất gỡ ví dụ. Bản đang chạy chưa đổi cho tới khi đề xuất được duyệt." },
    );
    setBusy(false);
    if (res.success) {
      await load();
      onRemoved?.();
    }
  };

  return (
    <div className="space-y-3">
      <div className={`${card} flex flex-wrap items-center gap-2 p-4 text-sm`}>
        <span className="text-slate-600">Bản đang chạy</span>
        <span className={`${pill} border-violet-500/30 bg-violet-500/10 text-violet-700`}>{data.runningVersion}</span>
        <span className="text-slate-600">
          {data.examples.length} ví dụ dạy AI
          {data.runningSource === "code" ? " · bản trong mã nguồn" : ""}
        </span>
        {data.pendingRemoval ? (
          <Link to={`/moderator/ai-improvements?open=${data.pendingRemoval._id}`} className="ml-auto text-xs font-bold text-amber-700 hover:underline">
            Có đề xuất gỡ ví dụ chờ duyệt ({data.pendingRemoval.requestedBy?.name ?? "moderator"}, {formatDateTime(data.pendingRemoval.createdAt)})
          </Link>
        ) : null}
      </div>

      {data.examples.length ? (
        data.examples.map((e) => (
          <ExampleCard key={e.index} example={e} selectable={canRemove} selected={selected.has(e.index)} onToggle={toggle(e.index)} />
        ))
      ) : (
        <div className={`${card} p-6 text-sm text-slate-600`}>
          Prompt này chưa có ví dụ dạy AI. Ví dụ chỉ được thêm khi moderator duyệt một đề xuất cải tiến (rút từ các lượt chấm lại và buổi đã chốt).
        </div>
      )}

      {canRemove && selected.size ? (
        <div className={`${card} space-y-3 border-rose-300 p-4`}>
          <p className="text-sm font-bold text-slate-900">Gỡ {selected.size} ví dụ đã chọn</p>
          <p className="text-xs text-slate-600">
            Hệ thống tạo bản prompt mới không có các ví dụ này và một đề xuất chờ duyệt. Bản mới được chấm thử trên bộ chuẩn AI-01; chỉ chạy thật khi đề xuất được duyệt ở trang Cải tiến AI.
          </p>
          <label className={labelClass}>
            Lý do gỡ
            <textarea className={`${inputClass} mt-1`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          {reason && reasonError ? <p className="text-xs font-semibold text-rose-700">{reasonError}</p> : null}
          <div className="flex gap-2">
            <button type="button" className={btnDanger} disabled={busy || Boolean(reasonError)} onClick={submit}>
              <Trash2 size={14} aria-hidden /> Tạo đề xuất gỡ
            </button>
            <button type="button" className={btnGhost} onClick={() => setSelected(new Set())}>
              Bỏ chọn
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function BenchmarkSection() {
  const [data, setData] = useState(null);

  useEffect(() => {
    tryApi(() => moderatorApi.getAiBenchmark(), { fallback: "Không tải được bộ chuẩn AI-01." }).then((res) => {
      if (res.success) setData(res);
    });
  }, []);

  if (!data) return null;
  const ds = data.dataset;
  const score = data.evaluation?.runningScore;
  const dist = ds?.stats?.goldDistribution ?? {};
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 pt-2 text-lg font-black text-white">
        <FlaskConical size={18} aria-hidden /> Bộ chuẩn AI-01
      </h2>
      <p className="max-w-3xl text-sm text-slate-300">
        Câu trả lời mẫu do người chấm độc lập. Mọi bản prompt chấm điểm mới đều chấm lại bộ này; bản nào lệch điểm người nhiều hơn thì không nên duyệt.
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={`${card} p-4`}>
          <p className="text-2xl font-black tabular-nums text-slate-900">{ds?.itemCount ?? 0}</p>
          <p className="text-xs font-bold text-slate-600">Câu chuẩn ({ds?.version ?? "—"})</p>
        </div>
        <div className={`${card} p-4`}>
          <p className="text-2xl font-black tabular-nums text-slate-900">{ds?.graders?.length ?? 0}</p>
          <p className="text-xs font-bold text-slate-600">Người chấm</p>
          <p className="text-[11px] text-slate-500">Đồng ý tuyệt đối {formatRate(ds?.stats?.exactAgreement)}</p>
        </div>
        <div className={`${card} p-4`}>
          <p className="text-2xl font-black tabular-nums text-slate-900">{formatMae(score?.mae)}</p>
          <p className="text-xs font-bold text-slate-600">Lệch TB của {data.evaluation?.runningVersion} (0–5)</p>
          <p className="text-[11px] text-slate-500">{score ? `Đo lúc ${formatDateTime(score.ranAt)}` : "Chưa có lần chấm thử nào đo bản này"}</p>
        </div>
        <div className={`${card} p-4`}>
          <p className="text-2xl font-black tabular-nums text-slate-900">{formatRate(score?.exact)}</p>
          <p className="text-xs font-bold text-slate-600">Trùng điểm người</p>
          <p className="text-[11px] text-slate-500">Phân bố mức: {Object.entries(dist).map(([k, v]) => `${k}:${v}`).join(" · ") || "—"}</p>
        </div>
      </div>

      <div className={`${card} overflow-x-auto p-4`}>
        <p className="mb-2 text-sm font-black text-slate-900">Các lần chấm thử gần đây</p>
        {data.backtests.length ? (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="py-2 pr-3 font-bold">Lúc</th>
                <th className="py-2 pr-3 font-bold">Đề xuất</th>
                <th className="py-2 pr-3 font-bold">Bản</th>
                <th className="w-px whitespace-nowrap py-2 pr-3 text-center font-bold">Lệch TB trước → sau</th>
                <th className="py-2 pr-3 font-bold">Kết luận</th>
                <th className="py-2 font-bold">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {data.backtests.map((b) => (
                <tr key={b.proposalId} className="border-t border-slate-200">
                  <td className="whitespace-nowrap py-2 pr-3 tabular-nums text-slate-600">{formatDateTime(b.ranAt)}</td>
                  <td className="py-2 pr-3">
                    <Link to={`/moderator/ai-improvements?open=${b.proposalId}`} className="font-semibold text-[#6E35E8] hover:underline">
                      {kindLabel(b.kind)}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3 text-slate-700">{b.beforeVersion} → {b.afterVersion}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-center tabular-nums text-slate-800">{formatMae(b.beforeMae)} → {formatMae(b.afterMae)}</td>
                  <td className="py-2 pr-3">{b.verdict ? <span className={`${pill} ${VERDICT[b.verdict]?.className ?? ""}`}>{VERDICT[b.verdict]?.label ?? b.verdict}</span> : "—"}</td>
                  <td className="whitespace-nowrap py-2 text-slate-600">{PROPOSAL_STATUS[b.status] ?? b.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-slate-500">Chưa có lần chấm thử nào.</p>
        )}
      </div>

      {ds?.items?.length ? (
        <details className={`${card} p-4`}>
          <summary className="cursor-pointer text-sm font-black text-slate-900">Xem {ds.items.length} câu chuẩn và điểm người chấm</summary>
          <ol className="mt-3 space-y-3">
            {ds.items.map((it) => (
              <li key={it.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">{it.id}</span>
                  <span className="text-xs text-slate-500">{it.competencyId}</span>
                  <span className={`${pill} ml-auto border-violet-500/30 bg-violet-500/10 text-violet-700`}>Điểm chuẩn {it.gold}</span>
                </div>
                <p className="mt-1 font-semibold text-slate-800">{it.question}</p>
                <p className="mt-1 line-clamp-3 text-slate-600">{it.transcript}</p>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}

export function ModeratorAiTrainingData() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [prompts, setPrompts] = useState([]);

  const loadPrompts = useCallback(async () => {
    const res = await tryApi(() => moderatorApi.listPrompts(), { fallback: "Không tải được danh sách prompt." });
    if (res.success) setPrompts(res.prompts ?? []);
  }, []);

  useEffect(() => {
    loadPrompts();
  }, [loadPrompts]);

  // Prompt nhận ví dụ qua đề xuất cải tiến, cộng prompt khác lỡ có ví dụ (chỉ xem).
  const options = useMemo(() => prompts.filter((p) => p.acceptsExamples || p.exampleCount > 0), [prompts]);
  const promptKey = searchParams.get("prompt") || options[0]?.key || "";

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Dữ liệu dạy AI"
        subtitle="AI chỉ học từ ví dụ đã được moderator duyệt. Mỗi ví dụ ghi rõ nguồn và người duyệt; ví dụ sai thì gỡ bằng một đề xuất mới, chấm thử trước khi bật."
      />

      <div className={`${card} flex flex-wrap gap-1 p-1.5`} role="tablist" aria-label="Prompt">
        {options.map((p) => (
          <button
            key={p.key}
            type="button"
            role="tab"
            aria-selected={p.key === promptKey}
            data-button-surface="none"
            onClick={() => setSearchParams({ prompt: p.key }, { replace: true })}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${p.key === promptKey ? "bg-[#6E35E8] text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {p.key === "evaluation" ? <BookOpenCheck size={14} aria-hidden /> : <GraduationCap size={14} aria-hidden />}
            {p.label}
            <span className="tabular-nums opacity-70">{p.exampleCount}</span>
          </button>
        ))}
      </div>

      {promptKey ? <ExamplesSection key={promptKey} promptKey={promptKey} onRemoved={loadPrompts} /> : null}

      <BenchmarkSection />
    </div>
  );
}
