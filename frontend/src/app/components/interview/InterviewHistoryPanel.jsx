import { useEffect, useState } from "react";
import { Link } from "react-router";
import { AlertCircle, ChevronRight, Clock, History, Mic, RefreshCw } from "lucide-react";
import { fetchInterviewSessions } from "../../api/interviewsApi.js";
import {
  INTERVIEW_HISTORY_PREVIEW,
  durationMinutesOf,
  feedbackHrefOf,
  formatScore5,
  historyDateOf,
  historyScoreOf,
  historyStatusOf,
  scoreScopeNoteOf,
  scoreToneOf,
} from "../../utils/interview/interviewHistory.js";

/** Bộ màu ngữ nghĩa (UI_STYLE_GUIDE mục 2.4), viết lớp tối + biến thể sáng. */
const TONE_CLASS = {
  success:
    "border-emerald-400/30 bg-emerald-400/10 text-emerald-300 [html[data-workspace-theme=light]_&]:border-emerald-200 [html[data-workspace-theme=light]_&]:bg-emerald-50 [html[data-workspace-theme=light]_&]:text-emerald-700",
  info:
    "border-violet-400/30 bg-violet-400/10 text-violet-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]",
  warning:
    "border-amber-400/30 bg-amber-400/10 text-amber-300 [html[data-workspace-theme=light]_&]:border-amber-200 [html[data-workspace-theme=light]_&]:bg-amber-50 [html[data-workspace-theme=light]_&]:text-amber-800",
  neutral:
    "border-white/15 bg-white/5 text-slate-300 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#5b5772]",
};

const SECONDARY_BTN_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-sm font-bold text-white transition-colors hover:border-violet-400/60 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#23252f] [html[data-workspace-theme=light]_&]:hover:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:focus-visible:outline-[#6d28d9]";

const ROW_CLASS =
  "flex items-center gap-3 rounded-[12px] border border-white/10 bg-white/[0.03] p-3 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc]";

function HistorySkeleton() {
  return (
    <ul className="space-y-2" role="status" aria-label="Đang tải lịch sử phỏng vấn">
      {[0, 1, 2].map((i) => (
        <li key={i} className={ROW_CLASS} aria-hidden="true">
          <div className="h-12 w-12 shrink-0 animate-pulse rounded-[12px] bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/5 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
            <div className="h-3 w-3/5 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function HistoryRow({ session }) {
  const score = historyScoreOf(session);
  const scopeNote = scoreScopeNoteOf(session);
  const status = historyStatusOf(session);
  const date = historyDateOf(session);
  const minutes = durationMinutesOf(session);
  const comment = String(session?.feedback?.generalComment || "").trim();
  const title = String(session?.inferredRole || "").trim() || "Phỏng vấn AI";

  const body = (
    <>
      <span
        className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[12px] border tabular-nums ${TONE_CLASS[scoreToneOf(score)]}`}
        title={score === null ? "Chưa có điểm" : `Tổng điểm ${formatScore5(score)}/5${scopeNote ? ` (${scopeNote.toLowerCase()})` : ""}`}
      >
        <span className="text-lg font-black leading-none">{formatScore5(score)}</span>
        {score === null ? null : <span className="mt-0.5 text-[11px] font-bold leading-none opacity-80">/5</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
            {title}
          </span>
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TONE_CLASS[status.tone]}`}>
            {status.label}
          </span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs font-semibold text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
          {date ? <span className="tabular-nums">{date}</span> : null}
          {minutes ? (
            <span className="inline-flex items-center gap-1">
              <Clock size={14} className="shrink-0" aria-hidden="true" />
              {minutes} phút
            </span>
          ) : null}
          {scopeNote ? <span>{scopeNote}</span> : null}
        </span>
        {comment ? (
          <span className="mt-1 block line-clamp-1 text-sm text-slate-300 [html[data-workspace-theme=light]_&]:text-[#23252f]">
            {comment}
          </span>
        ) : null}
      </span>
    </>
  );

  if (!status.canOpen) {
    return (
      <li className={ROW_CLASS} title="Buổi này chưa kết thúc nên chưa có kết quả.">
        {body}
      </li>
    );
  }

  return (
    <li>
      <Link
        to={feedbackHrefOf(session)}
        className={`${ROW_CLASS} group transition-colors hover:border-violet-400/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b] [html[data-workspace-theme=light]_&]:hover:border-[#6d28d9]/40 [html[data-workspace-theme=light]_&]:focus-visible:outline-[#6d28d9]`}
        aria-label={`Xem chi tiết buổi ${title}${date ? ` ngày ${date}` : ""}`}
      >
        {body}
        <span className="hidden shrink-0 items-center gap-1 text-xs font-bold text-[#c4b5fd] sm:inline-flex [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
          Xem chi tiết
          <ChevronRight size={14} className="shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
        <ChevronRight
          size={16}
          className="shrink-0 text-[#c4b5fd] sm:hidden [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

/**
 * C-09 (đề xuất ax): lịch sử phỏng vấn AI trên /dashboard. Mỗi buổi đã xong mở trang kết quả
 * `/interview/feedback?sessionId=…`; buổi chưa xong chỉ hiện, không mở được.
 * Cũng dùng ở tab "Lịch sử" của `/interview`.
 * @param {{ embedded?: boolean }} props `embedded`: bỏ khung ngoài khi đặt trong thẻ có sẵn (tab trên `/interview`).
 */
export function InterviewHistoryPanel({ embedded = false } = {}) {
  const [state, setState] = useState({ loading: true, error: "", sessions: [] });
  const [reload, setReload] = useState(0);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    fetchInterviewSessions().then((res) => {
      if (!active) return;
      if (res.success) setState({ loading: false, error: "", sessions: res.list || [] });
      else setState({ loading: false, error: res.error || "Không tải được lịch sử phỏng vấn.", sessions: [] });
    });
    return () => {
      active = false;
    };
  }, [reload]);

  const { loading, error, sessions } = state;
  const visible = showAll ? sessions : sessions.slice(0, INTERVIEW_HISTORY_PREVIEW);

  return (
    <section
      aria-labelledby="dashboard-interview-history-title"
      className={
        embedded
          ? ""
          : "rounded-[20px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl sm:p-6 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white"
      }
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="dashboard-interview-history-title"
          className="inline-flex items-center gap-2 font-headline text-lg font-black text-white sm:text-xl [html[data-workspace-theme=light]_&]:text-[#23252f]"
        >
          <History size={18} className="shrink-0 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#8037f4]" aria-hidden="true" />
          Lịch sử phỏng vấn AI
        </h2>
        {!loading && !error && sessions.length > 0 ? (
          <span className="text-xs font-semibold tabular-nums text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
            {sessions.length} buổi
          </span>
        ) : null}
      </div>

      {loading && sessions.length === 0 ? (
        <HistorySkeleton />
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-300 [html[data-workspace-theme=light]_&]:border-red-200 [html[data-workspace-theme=light]_&]:bg-red-50 [html[data-workspace-theme=light]_&]:text-red-700"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            data-button-surface="none"
            onClick={() => setReload((v) => v + 1)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-red-400/40 px-3 text-xs font-bold transition-colors hover:bg-red-500/15 [html[data-workspace-theme=light]_&]:border-red-200 [html[data-workspace-theme=light]_&]:hover:bg-red-100"
          >
            <RefreshCw size={14} className="shrink-0" aria-hidden="true" />
            Thử lại
          </button>
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-white/15 px-4 py-8 text-center [html[data-workspace-theme=light]_&]:border-[#ddd3f5]">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-violet-400/30 bg-violet-400/10 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#8037f4]">
            <Mic size={30} aria-hidden="true" />
          </div>
          <h3 className="text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
            Chưa có buổi phỏng vấn nào
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
            Làm một buổi phỏng vấn AI để xem điểm và nhận xét từng câu tại đây.
          </p>
          <Link to="/interview" className={`${SECONDARY_BTN_CLASS} mt-4`}>
            Phỏng vấn ngay
          </Link>
        </div>
      ) : (
        <>
          <ul className="space-y-2">
            {visible.map((s) => (
              <HistoryRow key={String(s._id)} session={s} />
            ))}
          </ul>
          {sessions.length > INTERVIEW_HISTORY_PREVIEW ? (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                data-button-surface="none"
                onClick={() => setShowAll((v) => !v)}
                className="inline-flex h-10 items-center rounded-full px-4 text-sm font-bold text-[#c4b5fd] transition-colors hover:text-white [html[data-workspace-theme=light]_&]:text-[#6d28d9] [html[data-workspace-theme=light]_&]:hover:text-[#23252f]"
              >
                {showAll ? "Thu gọn" : `Xem tất cả (${sessions.length})`}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
