import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import { moderatorApi } from "../../api/moderatorApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { getUser } from "../../utils/auth/auth.js";
import { PageBreadcrumb } from "../../components/shared/PageBreadcrumb.jsx";
import { formatDateTime } from "../../utils/moderator/moderationLabels.js";
import { stageLabel } from "../../utils/moderator/questionStructure.js";
import {
  REVIEW_MODE,
  RESPONSE_STATUS_LABEL,
  SESSION_REVIEW_STATUS,
  formAverage,
  initialReviewForm,
  reviewFormErrors,
  scoreScaleOf,
  toFinalizePayload,
} from "../../utils/moderator/sessionReview.js";

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const label = "text-[11px] font-black uppercase tracking-widest text-slate-500";
const btn = "inline-flex items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50";
const btnPrimary = `${btn} bg-[#6E35E8] text-white hover:bg-[#5b2bc4]`;
const btnGhost = `${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#6E35E8] focus:outline-none";

/** Chọn điểm nguyên 0–5; `scale` (6 mô tả mức) hiện mô tả của mức đang chọn. */
function ScorePicker({ value, onChange, scale, disabled, labelId }) {
  return (
    <div>
      <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap gap-1.5">
        {[0, 1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            disabled={disabled}
            title={scale?.[v]}
            onClick={() => onChange(v)}
            className={`h-9 w-9 rounded-lg border text-sm font-bold tabular-nums transition-colors ${
              value === v ? "border-[#6E35E8] bg-[#6E35E8] text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-violet-50"
            }`}
          >
            {v}
          </button>
        ))}
      </div>
      {scale && Number.isInteger(value) ? <p className="mt-1.5 text-xs text-slate-600">Mức {value}: {scale[value]}</p> : null}
    </div>
  );
}

function QuestionReview({ q, row, setRow, mode, editable }) {
  const draft = q.aiDraft;
  const showAi = mode === "ai_assisted" && draft;
  const scale = scoreScaleOf(q);
  const answered = q.responseStatus !== "no_response" && q.responseStatus !== "skipped";
  return (
    <section className={card} aria-labelledby={`q-${q.questionIndex}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`q-${q.questionIndex}`} className="text-sm font-bold text-slate-900">
          Câu {q.questionIndex + 1}. {q.question}
        </h3>
        <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
          {q.stage ? <span className="rounded-full bg-slate-500/10 px-2 py-0.5 text-slate-600">{stageLabel(q.stage)}</span> : null}
          {q.company ? <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-teal-700">{q.company.name || "Câu doanh nghiệp"}</span> : null}
          {q.responseStatus ? (
            <span className={`rounded-full px-2 py-0.5 ${answered ? "bg-lime-500/10 text-lime-800" : "bg-amber-500/10 text-amber-800"}`}>
              {RESPONSE_STATUS_LABEL[q.responseStatus] ?? q.responseStatus}
            </span>
          ) : null}
        </div>
      </div>

      {q.answerGuide?.keyPoints?.length || q.answerGuide?.redFlags?.length ? (
        <div className="mt-3 grid gap-3 rounded-xl border border-slate-200 p-3 text-xs text-slate-700 sm:grid-cols-2">
          {q.answerGuide.keyPoints?.length ? (
            <div>
              <p className={label}>Ý chính cần có</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">{q.answerGuide.keyPoints.map((k) => <li key={k}>{k}</li>)}</ul>
            </div>
          ) : null}
          {q.answerGuide.redFlags?.length ? (
            <div>
              <p className={label}>Dấu hiệu cần lưu ý</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">{q.answerGuide.redFlags.map((k) => <li key={k}>{k}</li>)}</ul>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3">
        <p className={label}>Câu trả lời ({q.durationSeconds || 0} giây)</p>
        <p className="mt-1 whitespace-pre-wrap rounded-xl border border-slate-100 p-3 text-sm text-slate-800">
          {q.transcript || <span className="italic text-slate-400">Không có câu trả lời.</span>}
        </p>
        {q.interactionEvents?.length ? (
          <p className="mt-1 text-xs text-slate-500">Tương tác: {q.interactionEvents.map((e) => e.type).join(", ")}</p>
        ) : null}
        {q.redFlags?.length ? <p className="mt-1 text-xs text-amber-700">Dấu hiệu hành vi: {q.redFlags.join(", ")}</p> : null}
      </div>

      {q.probe ? (
        <div className="mt-3">
          <p className={label}>Câu đào sâu ({q.probe.durationSeconds || 0} giây)</p>
          <p className="mt-1 text-sm font-medium text-slate-800">{q.probe.text}</p>
          {q.probe.reason ? <p className="mt-0.5 text-xs text-slate-500">Lý do AI chọn: {q.probe.reason}</p> : null}
          <p className="mt-1 whitespace-pre-wrap rounded-xl border border-slate-100 p-3 text-sm text-slate-800">
            {q.probe.transcript || <span className="italic text-slate-400">Không có câu trả lời.</span>}
          </p>
        </div>
      ) : null}

      {showAi ? (
        <div className="mt-3 rounded-xl border border-violet-500/20 bg-violet-500/5 p-3 text-xs text-slate-700">
          <p className={label}>Bản nháp AI</p>
          <p className="mt-1">
            Điểm: <b className="tabular-nums">{draft.overall5 ?? "–"}</b>/5
            {draft.scores ? ` · rõ ràng ${draft.scores.clarity} · cấu trúc ${draft.scores.structure} · liên quan ${draft.scores.relevance} · thuyết phục ${draft.scores.credibility}` : ""}
            {draft.evaluationIncomplete ? <span className="ml-1 font-semibold text-amber-700">(AI chấm thiếu tiêu chí)</span> : null}
          </p>
          {draft.strengths?.length ? <p className="mt-1">Điểm mạnh: {draft.strengths.join("; ")}</p> : null}
          {draft.improvements?.length ? <p className="mt-1">Cần cải thiện: {draft.improvements.join("; ")}</p> : null}
        </div>
      ) : null}

      {q.scored ? (
        <div className="mt-4 space-y-3">
          <div>
            <p id={`score-${q.questionIndex}`} className={label}>Điểm chốt (0–5)</p>
            <div className="mt-1.5">
              <ScorePicker labelId={`score-${q.questionIndex}`} value={row?.overall} scale={scale} disabled={!editable} onChange={(v) => setRow({ ...row, overall: v })} />
            </div>
          </div>
          {q.rubricCriteria?.length ? (
            <div className="space-y-2">
              <p className={label}>Tiêu chí rubric doanh nghiệp</p>
              {q.rubricCriteria.map((c) => {
                const quote = showAi ? draft?.rubricScores?.find((r) => String(r.criterionKey) === c.criterionKey)?.evidenceQuote : "";
                return (
                  <div key={c.criterionKey} className="rounded-xl border border-slate-100 p-3">
                    <p id={`rub-${q.questionIndex}-${c.criterionKey}`} className="text-xs font-semibold text-slate-800">
                      {c.criterionName} <span className="font-normal text-slate-500">· trọng số {c.weight}</span>
                    </p>
                    {quote ? <p className="mt-1 text-xs italic text-slate-500">"{quote}"</p> : null}
                    <div className="mt-1.5">
                      <ScorePicker
                        labelId={`rub-${q.questionIndex}-${c.criterionKey}`}
                        value={row?.rubricScores?.[c.criterionKey]}
                        disabled={!editable}
                        onChange={(v) => setRow({ ...row, rubricScores: { ...row.rubricScores, [c.criterionKey]: v } })}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
          <div>
            <label htmlFor={`cmt-${q.questionIndex}`} className={label}>Nhận xét cho ứng viên</label>
            <textarea
              id={`cmt-${q.questionIndex}`}
              rows={3}
              className={`${inputClass} mt-1`}
              value={row?.comment ?? ""}
              disabled={!editable}
              onChange={(e) => setRow({ ...row, comment: e.target.value })}
            />
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-slate-500">Câu kết thúc, không chấm điểm.</p>
      )}
    </section>
  );
}

/** IV-12: màn duyệt một buổi phỏng vấn AI — nhận buổi, sửa điểm và nhận xét, chốt. */
export function ModeratorSessionReview() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => moderatorApi.getSessionReview(id), { fallback: "Không tải được buổi cần duyệt." });
    setLoading(false);
    if (res.success) {
      setData(res);
      setForm(initialReviewForm(res, "ai_assisted"));
      setShowErrors(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const me = getUser();
  const item = data?.item;
  const heldByMe = item?.status === "in_review" && String(item?.assignee?._id ?? item?.assignee) === String(me?.id);
  const heldByOther = item?.status === "in_review" && !heldByMe;
  const closed = item?.status === "resolved";
  const editable = heldByMe && !closed;
  const errors = useMemo(() => (form && data ? reviewFormErrors(form, data) : []), [form, data]);
  const average = form ? formAverage(form) : null;

  const claim = async () => {
    setBusy(true);
    const res = await tryApi(() => moderatorApi.claimQueueItem(id), { successMessage: "Đã nhận buổi này." });
    setBusy(false);
    if (res.success) load();
  };

  const switchMode = (mode) => {
    if (mode === form.mode) return;
    if (!window.confirm("Đổi chế độ sẽ xóa điểm và nhận xét đang nhập. Tiếp tục?")) return;
    setForm(initialReviewForm(data, mode));
    setShowErrors(false);
  };

  const finalize = async () => {
    setShowErrors(true);
    if (errors.length) return;
    if (!window.confirm("Chốt kết quả? Ứng viên sẽ nhận thông báo và thấy kết quả này.")) return;
    setBusy(true);
    const res = await tryApi(() => moderatorApi.finalizeSessionReview(id, toFinalizePayload(form, data)), {
      successMessage: "Đã chốt kết quả, ứng viên đã được thông báo.",
    });
    setBusy(false);
    if (res.success) load();
  };

  if (loading && !data) return <p className="text-sm text-slate-300">Đang tải…</p>;
  if (!data) return <p className="text-sm text-slate-300">Không tìm thấy buổi cần duyệt.</p>;
  const { session, questions } = data;
  const scoredQuestions = questions.filter((q) => q.scored);
  const scoredTotal = scoredQuestions.length;
  const scoredDone = scoredQuestions.filter((q) => Number.isInteger(form?.perQuestion?.[q.questionIndex]?.overall)).length;
  const setRow = (index) => (row) => setForm((f) => ({ ...f, perQuestion: { ...f.perQuestion, [index]: row } }));

  return (
    <div className="space-y-4">
      <PageBreadcrumb items={[{ label: "Duyệt buổi phỏng vấn AI", to: "/moderator/session-reviews" }]} current={session.inferredRole || "Chi tiết buổi"} />

      <div className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-black text-slate-900">{session.inferredRole || session.roleCategory || "Buổi phỏng vấn AI"}</h1>
            <p className="mt-1 text-xs text-slate-500">
              Hoàn thành {formatDateTime(session.completedAt)} · {Math.max(1, Math.round((session.totalDurationSeconds || 0) / 60))} phút
              {session.tier ? ` · gói ${session.tier}` : ""} · {SESSION_REVIEW_STATUS[item.status] ?? item.status}
              {item.assignee?.name ? ` (${item.assignee.name})` : ""}
            </p>
          </div>
          {item.status === "open" ? (
            <button type="button" className={btnPrimary} disabled={busy} onClick={claim}>Nhận buổi này</button>
          ) : null}
        </div>
        {item.status === "open" ? (
          <p className="mt-3 rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 text-xs text-violet-800">
            Bấm <b>Nhận buổi này</b> để bắt đầu chấm. Trước khi nhận, bạn chỉ xem được câu trả lời và bản nháp của AI.
          </p>
        ) : null}
        {heldByOther ? <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800">Buổi này đang do moderator khác duyệt. Bạn chỉ xem được.</p> : null}
        {closed ? (
          <p className="mt-3 rounded-xl border border-lime-500/30 bg-lime-500/10 p-3 text-xs text-lime-900">
            Đã chốt {formatDateTime(session.finalEvaluation?.reviewedAt)} · điểm tổng {session.finalEvaluation?.overallScore}/100 ·{" "}
            {REVIEW_MODE[session.finalEvaluation?.mode] ?? ""}
          </p>
        ) : null}

        {editable ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className={label}>Chế độ</span>
            {Object.entries(REVIEW_MODE).map(([key, text]) => (
              <button key={key} type="button" className={form.mode === key ? btnPrimary : btnGhost} onClick={() => switchMode(key)}>
                {text}
              </button>
            ))}
            {form.mode === "manual" ? <span className="text-xs text-slate-500">Điểm và nhận xét của AI được ẩn.</span> : null}
          </div>
        ) : null}

        {form.mode === "ai_assisted" && session.aiOverallComment && !closed ? (
          <div className="mt-4 rounded-xl border border-violet-500/20 bg-violet-500/5 p-3 text-xs text-slate-700">
            <p className={label}>Nhận xét tổng của AI ({session.promptVersion || "không rõ prompt"})</p>
            <p className="mt-1 whitespace-pre-wrap">{session.aiOverallComment}</p>
          </div>
        ) : null}
      </div>

      {questions.map((q) => (
        <QuestionReview
          key={q.questionIndex}
          q={closed ? { ...q, aiDraft: null } : q}
          row={closed ? { overall: q.final?.overall5, comment: q.final?.comment, rubricScores: Object.fromEntries((q.final?.rubricScores ?? []).map((r) => [r.criterionKey, r.score])) } : form.perQuestion[q.questionIndex]}
          setRow={setRow(q.questionIndex)}
          mode={form.mode}
          editable={editable}
        />
      ))}

      {!closed ? (
        <div className={card}>
          <label htmlFor="msr-general" className={label}>Nhận xét tổng cho ứng viên</label>
          <textarea id="msr-general" rows={4} className={`${inputClass} mt-1`} value={form.generalComment} disabled={!editable}
            onChange={(e) => setForm({ ...form, generalComment: e.target.value })} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="msr-strengths" className={label}>Điểm mạnh (mỗi dòng một ý)</label>
              <textarea id="msr-strengths" rows={3} className={`${inputClass} mt-1`} value={form.strengths} disabled={!editable}
                onChange={(e) => setForm({ ...form, strengths: e.target.value })} />
            </div>
            <div>
              <label htmlFor="msr-improvements" className={label}>Cần cải thiện (mỗi dòng một ý)</label>
              <textarea id="msr-improvements" rows={3} className={`${inputClass} mt-1`} value={form.improvements} disabled={!editable}
                onChange={(e) => setForm({ ...form, improvements: e.target.value })} />
            </div>
          </div>
          {showErrors && errors.length ? (
            <ul className="mt-3 list-disc space-y-0.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 pl-7 text-xs text-amber-900" role="alert">
              {errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}

      {editable ? (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-sm [html:not([data-workspace-theme=light])_&]:!bg-[#1a1342]">
          <span className="text-sm text-slate-700">
            Đã chấm <b className="tabular-nums">{scoredDone}/{scoredTotal}</b> câu
          </span>
          <span className="text-sm text-slate-700">Điểm tổng: <b className="tabular-nums">{average === null ? "–" : `${average}/5`}</b></span>
          {showErrors && errors.length ? <span className="text-xs font-semibold text-amber-700">{errors.length} chỗ cần sửa (xem cuối trang)</span> : null}
          <button type="button" className={`${btnPrimary} ml-auto`} disabled={busy} onClick={finalize}>Chốt đánh giá</button>
        </div>
      ) : null}
    </div>
  );
}
