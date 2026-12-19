import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  FileText,
  FlaskConical,
  Lightbulb,
  Loader2,
  Minus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { competenciesApi } from "../../api/competenciesApi.js";
import { toastApiSuccess } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import {
  AI_IMPROVEMENT_TABS,
  REVIEW_ACTIONS,
  backtestBadge,
  backtestVerdict,
  confirmText,
  evidenceText,
  formatDateTime,
  formatExampleOutput,
  groupLabel,
  isAnchorExample,
  isAutoRejected,
  isBacktestRunning,
  kindLabel,
  maeChangeText,
  newExamples,
  removedExamples,
  reviewNoteError,
  statRows,
  statusBadge,
  targetLabel,
} from "../../utils/moderator/aiImprovements.js";
import { WorkspaceModal } from "../../components/layout/WorkspaceModal.jsx";

/**
 * AI-06: Platform Moderator xem, duyệt, từ chối, rollback đề xuất cải tiến AI ("Learning from Reviews").
 * API AI-05 (`/api/moderator/ai-improvements`), backtest AI-04 trên bộ 20 câu chuẩn AI-01 và câu trả lời cũ,
 * đề xuất ví dụ neo từ rubric công ty AI-18.
 */
const PAGE_SIZE = 20;
const POLL_MS = 5000;
const POLL_MAX = 60; // ~5 phút

const TONE = {
  success: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  info: "border-violet-400/30 bg-violet-400/10 text-violet-200",
  warning: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  error: "border-red-400/30 bg-red-500/10 text-red-300",
  neutral: "border-white/15 bg-white/5 text-slate-300",
};
const TREND = { better: "text-emerald-300", worse: "text-amber-300", same: "text-slate-300" };
const TREND_TONE = { better: "success", worse: "warning", same: "neutral" };

const BTN_BASE =
  "inline-flex items-center justify-center gap-2 rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b]";
const BTN = {
  primary: `${BTN_BASE} h-10 px-5 text-sm border border-[#b8ff78] bg-[#93f72b] text-[#131f00] hover:bg-[#a8ff4e]`,
  secondary: `${BTN_BASE} h-10 px-5 text-sm border border-white/15 bg-white/5 text-white hover:border-violet-400/60 hover:bg-white/10`,
  danger: `${BTN_BASE} h-10 px-5 text-sm border border-red-400/40 text-red-300 hover:bg-red-500/10`,
  small: `${BTN_BASE} h-8 px-3 text-xs border border-white/15 bg-white/5 text-white hover:border-violet-400/60 hover:bg-white/10`,
};

function Badge({ tone = "neutral", children }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TONE[tone] ?? TONE.neutral}`}>
      {children}
    </span>
  );
}

/** "eval-v1 → eval-v3" dạng viên. */
function VersionFlow({ before, after }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-300">
      {before || "—"}
      <ArrowRight size={12} className="shrink-0 text-slate-500" aria-hidden />
      <span className="text-white">{after || "—"}</span>
    </span>
  );
}

function TrendIcon({ trend, size = 14 }) {
  if (trend === "better") return <CheckCircle2 size={size} className="shrink-0" aria-hidden />;
  if (trend === "worse") return <AlertTriangle size={size} className="shrink-0" aria-hidden />;
  if (trend === "same") return <Minus size={size} className="shrink-0" aria-hidden />;
  return null;
}

export function ModeratorAiImprovements() {
  const [tab, setTab] = useState("proposed");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ proposals: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [competencyNames, setCompetencyNames] = useState({});
  // `?open=<id>`: mở thẳng một đề xuất (link từ trang Dữ liệu dạy AI / Kiểm soát AI).
  const [searchParams] = useSearchParams();
  const [openId, setOpenId] = useState(() => searchParams.get("open") || "");

  useEffect(() => {
    competenciesApi.getFramework().then((res) => {
      if (res?.success) setCompetencyNames(Object.fromEntries((res.framework?.competencies || []).map((c) => [c.key, c.nameVi])));
    });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const res = await moderatorApi.listAiImprovements({ status: tab, page, limit: PAGE_SIZE });
    if (res.success) setData({ proposals: res.proposals || [], total: res.total || 0 });
    else setError(res.error || "Không tải được danh sách đề xuất.");
    setLoading(false);
  }, [tab, page]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const firstLoad = loading && !data.proposals.length;

  return (
    <div className="space-y-5">
      <ModeratorPageHeader
        title="Cải tiến AI"
        subtitle="Đề xuất sửa prompt rút ra từ lượt kiểm duyệt và rubric doanh nghiệp. Xem kết quả chấm thử trước khi bật."
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Lọc theo trạng thái">
          {AI_IMPROVEMENT_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-button-surface="none"
                onClick={() => {
                  setTab(t.id);
                  setPage(1);
                }}
                className={`${BTN_BASE} h-8 px-3 text-xs ${
                  active ? "is-active border border-[#b8ff78] bg-[#93f72b] text-[#131f00]" : "border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        {!firstLoad && !error ? (
          <span className="text-xs font-semibold tabular-nums text-slate-400">{data.total} đề xuất</span>
        ) : null}
        <button type="button" data-button-surface="none" onClick={load} className={`${BTN.small} ml-auto`}>
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden />
          Tải lại
        </button>
      </div>

      {error ? (
        <div role="alert" className="flex flex-col gap-3 rounded-[12px] border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-300 sm:flex-row sm:items-center">
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" aria-hidden />
            {error}
          </span>
          <button type="button" data-button-surface="none" onClick={load} className={`${BTN.small} sm:ml-auto`}>
            Thử lại
          </button>
        </div>
      ) : firstLoad ? (
        <div role="status" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-[16px] bg-white/10" />
          ))}
          <span className="sr-only">Đang tải…</span>
        </div>
      ) : data.proposals.length === 0 ? (
        <section className="flex flex-col items-center rounded-[20px] border border-white/10 bg-[#18113c]/80 px-5 py-12 text-center backdrop-blur-xl">
          <Sparkles size={36} className="text-[#c4b5fd]" aria-hidden />
          <h3 className="mt-3 text-base font-bold text-white">Chưa có đề xuất nào</h3>
          <p className="mt-1 max-w-md text-sm text-slate-400">
            Hệ thống tự tạo đề xuất mỗi ngày khi một nhóm năng lực có đủ 5 lượt chấm lại, hoặc khi ≥ 3 doanh nghiệp có rubric đã duyệt cho cùng năng lực.
          </p>
          {tab !== "all" ? (
            <button type="button" data-button-surface="none" onClick={() => setTab("all")} className={`${BTN.secondary} mt-4`}>
              Xem tất cả đề xuất
            </button>
          ) : null}
        </section>
      ) : (
        <>
          {loading ? <p className="text-xs font-semibold text-slate-400">Đang tải…</p> : null}
          <ul className="space-y-3">
            {data.proposals.map((p) => (
              <li key={p._id}>
                <ProposalCard proposal={p} competencyNames={competencyNames} onOpen={() => setOpenId(p._id)} />
              </li>
            ))}
          </ul>
          {totalPages > 1 ? (
            <div className="flex items-center justify-end gap-2 text-xs font-semibold text-slate-400">
              <button
                type="button"
                data-button-surface="none"
                aria-label="Trang trước"
                disabled={page <= 1}
                onClick={() => setPage((n) => n - 1)}
                className={`${BTN_BASE} h-10 w-10 border border-white/15 bg-white/5 text-white`}
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              <span className="tabular-nums">
                Trang {page}/{totalPages}
              </span>
              <button
                type="button"
                data-button-surface="none"
                aria-label="Trang sau"
                disabled={page >= totalPages}
                onClick={() => setPage((n) => n + 1)}
                className={`${BTN_BASE} h-10 w-10 border border-white/15 bg-white/5 text-white`}
              >
                <ChevronRight size={16} aria-hidden />
              </button>
            </div>
          ) : null}
        </>
      )}

      {openId ? (
        <ProposalDialog
          id={openId}
          competencyNames={competencyNames}
          onClose={() => setOpenId("")}
          onChanged={load}
        />
      ) : null}
    </div>
  );
}

/** Một đề xuất trong danh sách: cả thẻ bấm được để mở chi tiết. */
function ProposalCard({ proposal: p, competencyNames, onOpen }) {
  const bt = backtestBadge(p.backtest);
  const st = statusBadge(p.status);
  const done = p.backtest?.status === "done";
  const KindIcon = p.kind === "rubric_anchor" ? Building2 : Sparkles;
  return (
    <button
      type="button"
      data-button-surface="none"
      onClick={onOpen}
      className="group flex w-full flex-col gap-4 rounded-[16px] border border-white/10 bg-[#18113c]/80 p-4 text-left backdrop-blur-xl transition-colors hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b] sm:flex-row sm:items-center sm:p-5"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-violet-400/30 bg-violet-400/10 text-[#c4b5fd]">
          <KindIcon size={18} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-base font-bold text-white">{groupLabel(p, competencyNames)}</p>
            <Badge tone={st.tone}>{st.label}</Badge>
          </div>
          <p className="mt-0.5 text-xs font-semibold text-slate-400">
            {kindLabel(p.kind)} · {targetLabel(p.target)}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-400">
            <span className="text-slate-300">{evidenceText(p)}</span>
            <span aria-hidden>·</span>
            <span>{formatDateTime(p.createdAt)}</span>
            {isAutoRejected(p) ? (
              <>
                <span aria-hidden>·</span>
                <span>Hệ thống tự loại</span>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:shrink-0 sm:justify-end">
        <VersionFlow before={p.before?.version} after={p.after?.version} />
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <Badge tone={bt.tone}>
            {bt.running ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <TrendIcon trend={done ? p.backtest.verdict : null} size={12} />}
            {bt.label}
          </Badge>
          {done ? <span className="text-[11px] font-semibold tabular-nums text-slate-400">Lệch TB {maeChangeText(p.backtest)}</span> : null}
        </div>
        <ChevronRight size={18} className="hidden shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 sm:block" aria-hidden />
      </div>
    </button>
  );
}

// ── Chi tiết + thao tác ───────────────────────────────────────────────────────────────────────

function ProposalDialog({ id, competencyNames, onClose, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(""); // action đang chờ xác nhận
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const pollRef = useRef({ timer: null, count: 0 });

  const fetchDetail = useCallback(async () => {
    const res = await moderatorApi.getAiImprovement(id);
    if (res.success) {
      setDetail(res);
      setError("");
    } else setError(res.error || "Không tải được đề xuất.");
    return res;
  }, [id]);

  // Backtest đang chạy → tải lại mỗi 5 giây tới khi xong.
  const schedulePoll = useCallback(() => {
    clearTimeout(pollRef.current.timer);
    pollRef.current.timer = setTimeout(async () => {
      pollRef.current.count += 1;
      const res = await fetchDetail();
      if (res.success && isBacktestRunning(res.proposal?.backtest) && pollRef.current.count < POLL_MAX) schedulePoll();
      else if (res.success) onChanged();
    }, POLL_MS);
  }, [fetchDetail, onChanged]);

  useEffect(() => {
    fetchDetail().then((res) => {
      if (res.success && isBacktestRunning(res.proposal?.backtest)) schedulePoll();
    });
    const poll = pollRef.current;
    return () => clearTimeout(poll.timer);
  }, [fetchDetail, schedulePoll]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || busy) return;
      if (pending) setPending("");
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, pending, onClose]);

  const startAction = (action) => {
    setPending(action);
    setNote("");
    setActionError("");
  };

  const submitAction = async () => {
    const noteError = reviewNoteError(pending, note);
    if (noteError) {
      setActionError(noteError);
      return;
    }
    setBusy(true);
    const res = await moderatorApi.reviewAiImprovement(id, { action: pending, note });
    setBusy(false);
    if (!res.success) {
      // Lỗi hiện tại chỗ (giữ ghi chú đã nhập), không toast.
      setActionError(res.error || "Không thực hiện được thao tác.");
      return;
    }
    toastApiSuccess(REVIEW_ACTIONS[pending].done);
    setPending("");
    await fetchDetail();
    onChanged();
  };

  const runBacktest = async () => {
    setBusy(true);
    setActionError("");
    const res = await moderatorApi.backtestAiImprovement(id);
    setBusy(false);
    if (!res.success) {
      setActionError(res.error || "Không chạy được backtest.");
      return;
    }
    setDetail((d) => (d ? { ...d, proposal: { ...d.proposal, backtest: res.backtest } } : d));
    pollRef.current.count = 0;
    schedulePoll();
    onChanged();
  };

  const p = detail?.proposal;
  const actions = detail?.actions ?? {};
  const bt = p?.backtest;
  const running = isBacktestRunning(bt);
  const hasFooter = p && (pending || p.status === "proposed" || actions.rebase || actions.reject || actions.rollback || actions.approve);

  return (
    <WorkspaceModal>
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-improvement-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[24px] border border-white/10 bg-[#18113c] sm:rounded-[24px]"
      >
        {/* Đầu hộp thoại */}
        <div className="flex items-start gap-3 border-b border-white/10 p-5 sm:px-6">
          <div className="min-w-0 flex-1">
            {p ? (
              <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                {kindLabel(p.kind)} · {targetLabel(p.target)}
              </p>
            ) : null}
            <h2 id="ai-improvement-title" className="mt-1 text-lg font-black text-white sm:text-xl">
              {p ? groupLabel(p, competencyNames) : "Đề xuất cải tiến AI"}
            </h2>
            {p ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone={statusBadge(p.status).tone}>{statusBadge(p.status).label}</Badge>
                <VersionFlow before={p.before?.version} after={p.after?.version} />
                <span className="text-xs font-semibold text-slate-400">
                  Đang chạy <span className="tabular-nums text-slate-300">{detail.activeVersion}</span>
                </span>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            data-button-surface="none"
            aria-label="Đóng"
            onClick={onClose}
            disabled={busy}
            className={`${BTN_BASE} h-10 w-10 shrink-0 border border-white/15 bg-white/5 text-white hover:bg-white/10`}
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        {/* Nội dung */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:px-6">
          {error ? (
            <div role="alert" className="flex flex-col gap-3 rounded-[12px] border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-300 sm:flex-row sm:items-center">
              <span>{error}</span>
              <button type="button" data-button-surface="none" onClick={fetchDetail} className={`${BTN.small} sm:ml-auto`}>
                Thử lại
              </button>
            </div>
          ) : !p ? (
            <div role="status" className="space-y-3">
              <div className="h-20 animate-pulse rounded-[16px] bg-white/10" />
              <div className="h-24 animate-pulse rounded-[16px] bg-white/10" />
              <div className="h-48 animate-pulse rounded-[16px] bg-white/10" />
              <span className="sr-only">Đang tải…</span>
            </div>
          ) : (
            <div className="space-y-6">
              <VerdictCard backtest={bt} />

              <Section icon={Lightbulb} title="Vì sao có đề xuất">
                {p.summary ? <p className="mb-3 text-sm leading-relaxed text-slate-300">{p.summary}</p> : null}
                {p.kind === "example_removal" ? (
                  <p className="text-sm font-semibold text-slate-400">
                    Đề xuất bởi {p.requestedBy?.name || "Platform Moderator"} ở trang Dữ liệu dạy AI. Duyệt thì bản đang chạy bỏ các ví dụ bên dưới.
                  </p>
                ) : (
                  <EvidenceStrip proposal={p} />
                )}
              </Section>

              {bt?.status === "done" ? (
                <Section
                  icon={FlaskConical}
                  title="Kết quả chấm thử"
                  aside={bt.ranAt ? <span className="text-xs font-semibold tabular-nums text-slate-400">{formatDateTime(bt.ranAt)}</span> : null}
                >
                  <BacktestResult backtest={bt} competencyNames={competencyNames} />
                </Section>
              ) : null}

              <ExamplesBlock proposal={p} />
              <RemovedExamplesBlock proposal={p} />

              {p.review?.at ? (
                <Section icon={ShieldCheck} title="Đã xử lý">
                  <div className="rounded-[12px] border border-white/10 bg-white/[0.03] p-3 text-sm">
                    <p className="font-semibold text-slate-300">
                      {isAutoRejected(p) ? "Hệ thống" : p.review.by?.name || "Platform Moderator"}
                      <span className="text-slate-400"> · {formatDateTime(p.review.at)}</span>
                    </p>
                    {p.review.note ? <p className="mt-1 text-slate-400">{p.review.note}</p> : null}
                  </div>
                </Section>
              ) : null}
            </div>
          )}
        </div>

        {/* Thao tác */}
        {hasFooter ? (
          <div className="border-t border-white/10 bg-white/[0.02] p-4 sm:px-6">
            {pending ? (
              <div>
                <p className="text-sm font-bold text-white">{REVIEW_ACTIONS[pending].label}?</p>
                <p className="mt-1 text-sm text-slate-400">{confirmText(pending, p, detail.activeVersion)}</p>
                {REVIEW_ACTIONS[pending].needsNote ? (
                  <div className="mt-3">
                    <label htmlFor="ai-improvement-note" className="text-sm font-bold text-white">
                      Lý do
                    </label>
                    <textarea
                      id="ai-improvement-note"
                      rows={3}
                      value={note}
                      maxLength={1000}
                      onChange={(e) => setNote(e.target.value)}
                      className="mt-1 w-full resize-y rounded-[12px] border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/60 focus:outline-none"
                      placeholder={pending === "rollback" ? "Ví dụ: tỉ lệ bị chấm lại tăng sau khi bật" : "Ví dụ: ví dụ mẫu chưa tiêu biểu cho năng lực"}
                    />
                  </div>
                ) : null}
                {actionError ? (
                  <p role="alert" className="mt-2 text-xs text-red-300">
                    {actionError}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button type="button" data-button-surface="none" disabled={busy} onClick={() => setPending("")} className={BTN.secondary}>
                    Hủy
                  </button>
                  <button
                    type="button"
                    data-button-surface="none"
                    disabled={busy}
                    onClick={submitAction}
                    className={pending === "reject" || pending === "rollback" ? BTN.danger : BTN.primary}
                  >
                    {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                    {busy ? "Đang xử lý…" : REVIEW_ACTIONS[pending].label}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {actionError ? (
                  <p role="alert" className="text-xs text-red-300">
                    {actionError}
                  </p>
                ) : null}
                {actions.rebase ? (
                  <p className="flex items-start gap-2 rounded-[12px] border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-300">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
                    <span>
                      Prompt đang chạy {detail.activeVersion}, khác bản gốc {p.before?.version} của đề xuất. Dựng lại trên bản đang chạy rồi chấm thử lại trước khi duyệt.
                    </span>
                  </p>
                ) : null}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  {p.status === "proposed" ? (
                    <button
                      type="button"
                      data-button-surface="none"
                      disabled={busy || running}
                      onClick={runBacktest}
                      className={BTN.secondary}
                      title={running ? "Backtest đang chạy" : undefined}
                    >
                      {running ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FlaskConical size={16} aria-hidden />}
                      {running ? "Đang chấm thử…" : bt ? "Chấm thử lại" : "Chấm thử"}
                    </button>
                  ) : null}
                  <div className="flex flex-col-reverse gap-2 sm:ml-auto sm:flex-row">
                    {actions.rebase ? (
                      <button type="button" data-button-surface="none" disabled={busy || running} onClick={() => startAction("rebase")} className={BTN.secondary}>
                        Dựng lại
                      </button>
                    ) : null}
                    {actions.reject ? (
                      <button type="button" data-button-surface="none" disabled={busy} onClick={() => startAction("reject")} className={BTN.danger}>
                        Từ chối
                      </button>
                    ) : null}
                    {actions.rollback ? (
                      <button type="button" data-button-surface="none" disabled={busy} onClick={() => startAction("rollback")} className={BTN.danger}>
                        Rollback
                      </button>
                    ) : null}
                    {actions.approve ? (
                      <button
                        type="button"
                        data-button-surface="none"
                        disabled={busy || running}
                        onClick={() => startAction("approve")}
                        className={BTN.primary}
                        title={running ? "Đợi chấm thử xong" : undefined}
                      >
                        Duyệt và bật
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
    </WorkspaceModal>
  );
}

function Section({ icon: Icon, title, aside, children }) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <Icon size={18} className="shrink-0 text-[#c4b5fd]" aria-hidden />
        <h3 className="text-base font-bold text-white">{title}</h3>
        {aside ? <span className="ml-auto">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** Kết luận chấm thử ở đầu hộp thoại: một dòng để moderator quyết nhanh. */
function VerdictCard({ backtest }) {
  const v = backtestVerdict(backtest);
  const running = isBacktestRunning(backtest);
  const Icon = running ? Loader2 : v.trend ? null : v.tone === "error" ? AlertCircle : FlaskConical;
  return (
    <div role={running ? "status" : undefined} className={`flex items-start gap-3 rounded-[16px] border p-4 ${TONE[v.tone] ?? TONE.neutral}`}>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10">
        {Icon ? <Icon size={18} className={running ? "animate-spin" : ""} aria-hidden /> : <TrendIcon trend={v.trend} size={18} />}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold">{v.title}</p>
        <p className="mt-0.5 text-sm text-slate-300">{v.detail}</p>
      </div>
    </div>
  );
}

function EvidenceStrip({ proposal: p }) {
  const e = p.evidence ?? {};
  const isAnchor = p.kind === "rubric_anchor";
  const items = isAnchor
    ? [
        { icon: Building2, label: "Doanh nghiệp đồng ý", value: e.companyCount ?? 0 },
        { icon: ShieldCheck, label: "Rubric đã duyệt", value: e.rubricIds?.length ?? 0 },
        { icon: EyeOff, label: "Tên công ty đã ẩn", value: (e.redactedInInput ?? 0) + (e.redactedInOutput ?? 0) },
      ]
    : [
        { icon: Users, label: "Lượt kiểm duyệt", value: e.overrideCount ?? e.moderationItemIds?.length ?? 0 },
        {
          icon: FlaskConical,
          label: "Điểm moderator − AI",
          value: Number.isFinite(e.avgScoreDelta) ? `${e.avgScoreDelta > 0 ? "+" : ""}${e.avgScoreDelta.toLocaleString("vi-VN")}` : "—",
        },
      ];
  const roles = isAnchor ? e.roleCategories ?? [] : [];
  return (
    <div className="rounded-[12px] border border-white/10 bg-white/[0.03]">
      <div className={`grid divide-white/10 ${items.length === 3 ? "grid-cols-3" : "grid-cols-2"} divide-x`}>
        {items.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3 p-3">
            <Icon size={18} className="hidden shrink-0 text-[#c4b5fd] sm:block" aria-hidden />
            <div className="min-w-0">
              <p className="text-xl font-black tabular-nums text-white">{value}</p>
              <p className="text-xs font-semibold text-slate-400">{label}</p>
            </div>
          </div>
        ))}
      </div>
      {roles.length ? (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 p-3">
          <span className="mr-1 text-xs font-semibold text-slate-400">Vị trí</span>
          {roles.map((r) => (
            <Badge key={r} tone="info">
              {r}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Bảng so sánh một bộ câu: chỉ số | trước → sau | chênh. */
function CompareCard({ title, subtitle, side }) {
  const rows = statRows(side).filter((r) => r.key !== "n");
  return (
    <div className="rounded-[12px] border border-white/10 bg-white/[0.03]">
      <div className="flex items-baseline justify-between gap-2 border-b border-white/10 px-3 py-2.5">
        <p className="text-sm font-bold text-white">{title}</p>
        {subtitle ? <p className="shrink-0 text-xs font-semibold tabular-nums text-slate-400">{subtitle}</p> : null}
      </div>
      <dl className="divide-y divide-white/10">
        {rows.map((r) => (
          <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5">
            <dt className="text-sm text-slate-300" title={r.hint}>
              {r.label}
            </dt>
            <dd className="flex items-center justify-end gap-2 tabular-nums">
              <span className="text-sm text-slate-400">{r.before}</span>
              <ArrowRight size={12} className="shrink-0 text-slate-500" aria-hidden />
              <span className={`min-w-[3rem] text-right text-sm font-bold ${TREND[r.trend] ?? "text-white"}`}>{r.after}</span>
              <span className="w-16 text-right">
                {r.delta ? <Badge tone={TREND_TONE[r.trend] ?? "neutral"}>{r.delta}</Badge> : <span className="text-xs text-slate-500">—</span>}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function BacktestResult({ backtest: bt, competencyNames }) {
  const [showItems, setShowItems] = useState(false);
  const goldN = bt.gold?.after?.n ?? bt.gold?.before?.n;
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-slate-400">
        Mức 0–4 quy từ điểm AI, so với điểm chuẩn nhóm chấm ({bt.dataset}). Rê chuột lên tên chỉ số để xem giải thích.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <CompareCard title="Bộ câu chuẩn" subtitle={Number.isFinite(goldN) ? `${goldN} câu chấm được` : ""} side={bt.gold} />
        {bt.old?.withReference ? (
          <CompareCard title="Câu trả lời cũ có điểm moderator" subtitle={`${bt.old.withReference} câu`} side={bt.old} />
        ) : (
          <div className="flex flex-col justify-center rounded-[12px] border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-400">
            <p className="text-sm font-bold text-white">Câu trả lời cũ</p>
            <p className="mt-1">
              {bt.old?.count ? `${bt.old.count} câu, chưa câu nào có điểm moderator để so.` : "Không có câu trả lời cũ cùng năng lực."}
            </p>
          </div>
        )}
      </div>
      {bt.old?.count ? (
        <p className="text-xs font-semibold text-slate-400">
          Trên {bt.old.count} câu trả lời cũ, điểm đổi trung bình{" "}
          {Number.isFinite(bt.old.meanAbsChange) ? bt.old.meanAbsChange.toLocaleString("vi-VN") : "—"} mức giữa hai bản.
        </p>
      ) : null}
      {bt.items?.length ? (
        <div>
          <button
            type="button"
            data-button-surface="none"
            aria-expanded={showItems}
            onClick={() => setShowItems((v) => !v)}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-violet-300 hover:underline"
          >
            <ChevronDown size={16} className={`shrink-0 transition-transform ${showItems ? "rotate-180" : ""}`} aria-hidden />
            {showItems ? "Ẩn điểm từng câu" : `Xem điểm từng câu (${bt.items.length})`}
          </button>
          {showItems ? (
            <div className="mt-2 overflow-x-auto rounded-[12px] border border-white/10">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="text-xs font-semibold text-slate-400">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left font-semibold">Câu</th>
                    <th scope="col" className="px-3 py-2 text-left font-semibold">Năng lực</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Chuẩn</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Trước</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Sau</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 tabular-nums">
                  {bt.items.map((it) => {
                    const off = (v) => (Number.isFinite(v) ? Math.abs(v - it.gold) : null);
                    const tone = (v) => (off(v) === null ? "text-slate-500" : off(v) <= 0.5 ? "text-emerald-300" : off(v) <= 1 ? "text-slate-300" : "text-amber-300");
                    const fmt = (v) => (Number.isFinite(v) ? v.toLocaleString("vi-VN") : "—");
                    return (
                      <tr key={it.id}>
                        <td className="px-3 py-2 text-slate-300">{it.id}</td>
                        <td className="px-3 py-2 text-slate-300">{competencyNames[it.competencyId] ?? it.competencyId}</td>
                        <td className="px-3 py-2 text-right font-bold text-white">{it.gold}</td>
                        <td className={`px-3 py-2 text-right ${tone(it.before)}`}>{fmt(it.before)}</td>
                        <td className={`px-3 py-2 text-right font-bold ${tone(it.after)}`}>{fmt(it.after)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** "Mức 0: …\nMức 1: …" → [{ level: "0", text }]; dòng không theo mẫu giữ nguyên, không có số mức. */
function anchorLevels(output) {
  return String(output ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^Mức\s*(\d+)\s*:\s*(.*)$/);
      return m ? { level: m[1], text: m[2] } : { level: "•", text: line };
    });
}

/** Đề xuất `example_removal`: ví dụ sẽ bị gỡ khỏi prompt nếu duyệt. */
function RemovedExamplesBlock({ proposal }) {
  const examples = removedExamples(proposal);
  if (!examples.length) return null;
  return (
    <Section icon={FileText} title={`Ví dụ sẽ bị gỡ khỏi prompt (${examples.length})`}>
      <div className="space-y-3">
        {examples.map((e, i) => (
          <div key={i} className="grid overflow-hidden rounded-[12px] border border-rose-400/30 bg-rose-400/[0.04] text-sm md:grid-cols-2 md:divide-x md:divide-white/10">
            <div className="p-3">
              <p className="text-xs font-black uppercase tracking-wider text-slate-500">Đầu vào</p>
              <p className="mt-1 line-clamp-6 whitespace-pre-line break-words text-slate-300">{e.input}</p>
            </div>
            <div className="border-t border-white/10 p-3 md:border-t-0">
              <p className="text-xs font-black uppercase tracking-wider text-slate-500">Kết quả chuẩn</p>
              <p className="mt-1 whitespace-pre-line break-words font-medium text-white">{isAnchorExample(e) ? e.output : formatExampleOutput(e)}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function ExamplesBlock({ proposal }) {
  const examples = newExamples(proposal);
  if (!examples.length) return null;
  return (
    <Section icon={FileText} title={`Nội dung thêm vào prompt (${examples.length})`}>
      <div className="space-y-3">
        {examples.map((e, i) => {
          const anchor = isAnchorExample(e);
          return (
            <div key={i} className="overflow-hidden rounded-[12px] border border-white/10 bg-white/[0.03] text-sm">
              <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
                <Badge tone="info">{anchor ? "Ví dụ neo 0–5" : `Ví dụ ${i + 1}`}</Badge>
                {anchor ? <span className="text-xs font-semibold text-slate-400">Đã ẩn tên doanh nghiệp</span> : null}
              </div>
              {anchor ? (
                <div className="p-3">
                  <p className="text-xs leading-relaxed text-slate-400">{e.input}</p>
                  <ol className="mt-3 space-y-2">
                    {anchorLevels(e.output).map(({ level, text }, j) => (
                      <li key={j} className="flex items-start gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-violet-400/30 bg-violet-400/10 text-xs font-black tabular-nums text-violet-200">
                          {level}
                        </span>
                        <p className="min-w-0 flex-1 break-words pt-1 text-slate-300">{text}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 md:divide-x md:divide-white/10">
                  <div className="p-3">
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500">Câu trả lời</p>
                    <p className="mt-1 whitespace-pre-line break-words text-slate-300">{e.input}</p>
                  </div>
                  <div className="border-t border-white/10 p-3 md:border-t-0">
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500">Kết quả chuẩn</p>
                    <p className="mt-1 whitespace-pre-line break-words font-medium text-white">{formatExampleOutput(e)}</p>
                    {e.note ? <p className="mt-2 text-xs text-slate-400">Ghi chú moderator: {e.note}</p> : null}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}
