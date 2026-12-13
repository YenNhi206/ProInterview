import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Flag, Pencil, X, XCircle } from "lucide-react";
import { moderatorApi } from "../../../api/moderatorApi.js";
import { tryApi } from "../../../utils/shared/apiToast.js";
import { AppSelect } from "../../../components/ui/AppSelect";
import { useRoleCategories } from "../../../hooks/useRoleCategories.js";
import {
  COMPETENCIES,
  QUESTION_SOURCE,
  SCORE_DIMENSIONS,
  competencyLabel,
  formatDateTime,
} from "../../../utils/moderator/moderationLabels.js";
import {
  QUESTION_DIFFICULTY,
  QUESTION_STAGE,
  QUESTION_TYPE,
  QUESTION_TYPES_BY_STAGE,
  STAGES_WITH_DIFFICULTY,
  buildQuestionEditPatch,
  changeDraftStage,
  difficultyLabel,
  stageLabel,
  toEditDraft,
} from "../../../utils/moderator/questionStructure.js";
import { HISTORY_ACTION, formatAgo } from "../../../utils/moderator/questionBankView.js";
import { ReasonForm, StatusBadge, btnDanger, btnGhost, btnPrimary, card, inputClass, labelClass, sectionTitle } from "./shared.jsx";

const COMPETENCY_EDIT_OPTIONS = [{ value: "", label: "Không gắn năng lực" }, ...COMPETENCIES.map((c) => ({ value: c.id, label: c.label }))];
const EVALUATION_STATUS = { awaiting_ai: "Chờ AI chấm", pending_review: "Chờ moderator chốt", finalized: "Đã chốt" };
const HISTORY_DOT = {
  create: "bg-slate-400",
  approve: "bg-emerald-500",
  edit: "bg-violet-500",
  deprecate: "bg-red-500",
  reject: "bg-red-500",
  restore: "bg-sky-500",
};

const personName = (ref) => (ref && typeof ref === "object" ? ref.name : null);

/** IV-02: phần, độ khó, kỹ năng, thời gian, gợi ý chấm của câu có cấu trúc. */
function QuestionStructureView({ q, skillName, roleLabel }) {
  if (!q.stage) {
    return <p className="text-xs text-slate-500">Câu kiểu cũ: chưa gắn phần phỏng vấn, độ khó, kỹ năng nên không vào buổi theo kịch bản.</p>;
  }
  const rows = [
    ["Phần", `${stageLabel(q.stage)}${q.questionType ? ` · ${QUESTION_TYPE[q.questionType] ?? q.questionType}` : ""}`],
    ["Vai trò", q.roleCategory ? roleLabel(q.roleCategory) : "Dùng chung"],
    ["Độ khó", difficultyLabel(q.difficulty) || "—"],
    ["Kỹ năng", q.skillKeys?.length ? q.skillKeys.map(skillName).join(", ") : "—"],
    ["Thời gian trả lời", q.answerTimeSec ? `${q.answerTimeSec} giây` : "Theo kịch bản"],
    ["Chấm điểm", q.scored === false ? "Không chấm (moderator nhận xét)" : `Có · trọng số ${q.scoreWeight ?? 1}`],
  ];
  const guide = q.answerGuide ?? {};
  return (
    <section className="space-y-3">
      <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
        {q.seedId ? (
          <>
            <dt className="text-slate-500">Mã câu</dt>
            <dd className="font-mono font-semibold text-slate-800">{q.seedId}</dd>
          </>
        ) : null}
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="text-slate-500">{k}</dt>
            <dd className="font-medium text-slate-800">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      {guide.keyPoints?.length || guide.redFlags?.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-emerald-50 p-3">
            <h4 className="mb-1 text-[11px] font-black uppercase tracking-widest text-emerald-700">Ý chính mong đợi</h4>
            <ul className="list-disc space-y-0.5 pl-4 text-xs text-emerald-900">
              {(guide.keyPoints ?? []).map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          </div>
          <div className="rounded-xl bg-red-50 p-3">
            <h4 className="mb-1 text-[11px] font-black uppercase tracking-widest text-red-700">Dấu hiệu yếu</h4>
            <ul className="list-disc space-y-0.5 pl-4 text-xs text-red-900">
              {(guide.redFlags ?? []).map((p, i) => <li key={i}>{p}</li>)}
            </ul>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Thời điểm tạo, duyệt, khai tử, áp dụng — câu trả lời cho "câu này duyệt khi nào, đã dùng chưa". */
function TimelineFacts({ q }) {
  const reviewer = personName(q.review?.by);
  const facts = [
    ["Tạo lúc", formatDateTime(q.createdAt)],
    [
      "Duyệt lúc",
      q.review?.at ? `${formatDateTime(q.review.at)}${reviewer ? ` · ${reviewer}` : q.source === "platform_seed" ? " · đồng bộ câu nền" : ""}` : "Chưa duyệt",
    ],
    ...(q.status === "deprecated"
      ? [["Khai tử lúc", `${formatDateTime(q.deprecation?.at)}${personName(q.deprecation?.by) ? ` · ${personName(q.deprecation.by)}` : ""}`]]
      : []),
    ["Đã áp dụng", q.usageCount ? `${q.usageCount} buổi phỏng vấn` : "Chưa vào buổi nào"],
    ["Lần dùng cuối", q.lastUsedAt ? `${formatDateTime(q.lastUsedAt)} (${formatAgo(q.lastUsedAt)})` : "—"],
  ];
  return (
    <section className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
      <h3 className={`${sectionTitle} mb-2`}>Thời gian và áp dụng</h3>
      <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
        {facts.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="text-slate-500">{k}</dt>
            <dd className="font-medium text-slate-800">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      {q.status === "deprecated" && q.deprecation?.reason ? <p className="mt-2 text-xs text-red-700">Lý do khai tử: {q.deprecation.reason}</p> : null}
    </section>
  );
}

function HistoryTimeline({ history }) {
  const items = [...(history ?? [])].sort((a, b) => new Date(b.at) - new Date(a.at));
  if (!items.length) return null;
  return (
    <section>
      <h3 className={`${sectionTitle} mb-2`}>Lịch sử ({items.length})</h3>
      <ol className="relative space-y-3 border-l border-slate-200 pl-4">
        {items.map((h, i) => (
          <li key={i} className="relative text-xs">
            <span className={`absolute -left-[21px] top-1 size-2.5 rounded-full ring-2 ring-white ${HISTORY_DOT[h.action] ?? "bg-slate-400"}`} />
            <p className="font-bold text-slate-800">
              {HISTORY_ACTION[h.action] ?? h.action}
              <span className="font-normal text-slate-500"> · {formatDateTime(h.at)}{personName(h.actorId) ? ` · ${personName(h.actorId)}` : ""}</span>
            </p>
            {h.reason && h.reason !== "bulk" ? <p className="mt-0.5 text-slate-600">{h.reason.startsWith("seed:") ? `Đồng bộ câu nền ${h.reason.slice(5)}` : `Lý do: ${h.reason}`}</p> : null}
            {h.action === "edit" && h.previousQuestion ? <p className="mt-0.5 italic text-slate-500">Trước khi sửa: {h.previousQuestion}</p> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** IV-02: form sửa field cấu trúc. Kỹ năng chỉ hiện kỹ năng kỹ thuật của vai trò (câu dùng chung: mọi kỹ năng). */
function StructureEditor({ draft, setDraft, skills, roleCategory }) {
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }));
  const typeOptions = (QUESTION_TYPES_BY_STAGE[draft.stage] ?? []).map((t) => ({ value: t, label: QUESTION_TYPE[t] ?? t }));
  const technical = skills.filter((s) => s.type === "technical" && (!roleCategory || s.roleCategories?.includes(roleCategory)));
  const toggleSkill = (key) =>
    setDraft((d) => ({ ...d, skillKeys: d.skillKeys.includes(key) ? d.skillKeys.filter((k) => k !== key) : [...d.skillKeys, key] }));

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <label className={labelClass}>
          Phần
          <AppSelect
            value={draft.stage}
            onValueChange={(v) => setDraft((d) => changeDraftStage(d, v))}
            options={[{ value: "", label: "Kiểu cũ (không có phần)" }, ...Object.entries(QUESTION_STAGE).map(([value, label]) => ({ value, label }))]}
            aria-label="Phần"
          />
        </label>
        <label className={labelClass}>
          Loại câu
          <AppSelect value={draft.questionType} onValueChange={set("questionType")} options={typeOptions} disabled={!draft.stage} aria-label="Loại câu" />
        </label>
        <label className={labelClass}>
          Độ khó
          <AppSelect
            value={draft.difficulty}
            onValueChange={set("difficulty")}
            options={Object.entries(QUESTION_DIFFICULTY).map(([value, label]) => ({ value, label }))}
            disabled={!STAGES_WITH_DIFFICULTY.includes(draft.stage)}
            aria-label="Độ khó"
          />
        </label>
      </div>

      {draft.stage ? (
        <fieldset>
          <legend className={labelClass}>Kỹ năng</legend>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {technical.map((s) => {
              const on = draft.skillKeys.includes(s.key);
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleSkill(s.key)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${on ? "border-[#6E35E8] bg-violet-500/10 text-[#6E35E8]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <label className={labelClass}>
          Ý chính mong đợi (mỗi dòng một ý)
          <textarea className={`${inputClass} mt-1`} rows={4} value={draft.keyPoints} onChange={(e) => set("keyPoints")(e.target.value)} />
        </label>
        <label className={labelClass}>
          Dấu hiệu yếu (mỗi dòng một ý)
          <textarea className={`${inputClass} mt-1`} rows={4} value={draft.redFlags} onChange={(e) => set("redFlags")(e.target.value)} />
        </label>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <label className={labelClass}>
          Thời gian trả lời (giây)
          <input type="number" min={30} max={600} className={`${inputClass} mt-1`} value={draft.answerTimeSec} placeholder="Theo kịch bản" onChange={(e) => set("answerTimeSec")(e.target.value)} />
        </label>
        <label className={labelClass}>
          Trọng số điểm (0 đến 1)
          <input type="number" min={0} max={1} step={0.1} className={`${inputClass} mt-1`} value={draft.scoreWeight} onChange={(e) => set("scoreWeight")(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-xs font-bold text-slate-600">
          <input type="checkbox" checked={draft.scored} onChange={(e) => set("scored")(e.target.checked)} />
          Câu có chấm điểm
        </label>
      </div>
    </div>
  );
}

/** Chi tiết một câu: nội dung, cấu trúc, thời gian, lịch sử, buổi đã áp dụng; sửa / duyệt / khai tử. */
export function QuestionDetail({ id, onChanged, onClose, skills }) {
  const [data, setData] = useState(null);
  const [mode, setMode] = useState(null); // null | "edit" | "deprecate"
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(() => toEditDraft({}));
  const { labelOf: roleLabel } = useRoleCategories();
  const skillName = useCallback((key) => skills.find((s) => s.key === key)?.name ?? key, [skills]);

  const load = useCallback(async () => {
    const res = await tryApi(() => moderatorApi.getQuestion(id), { fallback: "Không tải được chi tiết câu hỏi." });
    if (res.success) {
      setData(res);
      setDraft(toEditDraft(res.question));
    }
  }, [id]);

  useEffect(() => {
    setMode(null);
    setData(null);
    load();
  }, [load]);

  const act = async (fn, successMessage) => {
    setBusy(true);
    const res = await tryApi(fn, { successMessage });
    setBusy(false);
    if (res.success) {
      setMode(null);
      await load();
      onChanged?.();
    }
  };

  if (!data) return <div className={`${card} p-6 text-sm text-slate-500`}>Đang tải…</div>;
  const q = data.question;
  const patch = buildQuestionEditPatch(q, draft);

  return (
    <div className={`${card} space-y-4 p-5`}>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={q.status} />
        <span className="text-xs text-slate-500">{QUESTION_SOURCE[q.source] ?? q.source}</span>
        {q.flagCount ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600"><Flag className="size-3" />{q.flagCount} lần bị báo</span> : null}
        {onClose ? (
          <button type="button" className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={onClose} aria-label="Đóng">
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      {mode === "edit" ? (
        <div className="space-y-2">
          <textarea className={inputClass} rows={4} value={draft.text} maxLength={500} onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))} />
          <AppSelect
            value={draft.competencyId}
            onValueChange={(v) => setDraft((d) => ({ ...d, competencyId: v }))}
            options={COMPETENCY_EDIT_OPTIONS}
            aria-label="Năng lực"
          />
          <StructureEditor draft={draft} setDraft={setDraft} skills={skills} roleCategory={q.roleCategory} />
          {Object.keys(patch).length === 0 ? <p className="text-xs text-slate-500">Chưa có thay đổi nào.</p> : null}
          <ReasonForm
            label="Lý do sửa (bắt buộc)"
            confirmLabel="Lưu thay đổi"
            busy={busy || Object.keys(patch).length === 0}
            onCancel={() => {
              setDraft(toEditDraft(q));
              setMode(null);
            }}
            onConfirm={(reason) => act(() => moderatorApi.editQuestion(id, { ...patch, reason }), "Đã sửa câu hỏi.")}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <p className="text-[15px] font-semibold leading-relaxed text-slate-900">{q.text}</p>
            <p className="mt-1 text-xs text-slate-500">{q.competencyId ? competencyLabel(q.competencyId) : "Không gắn năng lực"}</p>
            {q.originalText && q.originalText !== q.text ? (
              <p className="mt-2 text-xs text-slate-500">Bản gốc: <span className="italic">{q.originalText}</span></p>
            ) : null}
          </div>
          <QuestionStructureView q={q} skillName={skillName} roleLabel={roleLabel} />
        </div>
      )}

      {mode === "deprecate" ? (
        <ReasonForm
          label="Lý do khai tử (bắt buộc)"
          confirmLabel="Khai tử"
          danger
          busy={busy}
          onCancel={() => setMode(null)}
          onConfirm={(reason) => act(() => moderatorApi.deprecateQuestion(id, reason), "Đã khai tử câu hỏi.")}
        />
      ) : null}

      {mode === null ? (
        <div className="flex flex-wrap gap-2">
          {q.status !== "approved" ? (
            <button type="button" className={btnPrimary} disabled={busy} onClick={() => act(() => moderatorApi.approveQuestion(id), "Đã duyệt câu hỏi.")}>
              <CheckCircle2 className="size-4" /> Duyệt
            </button>
          ) : null}
          <button type="button" className={btnGhost} onClick={() => setMode("edit")}><Pencil className="size-4" /> Sửa</button>
          {q.status !== "deprecated" ? (
            <button type="button" className={btnDanger} onClick={() => setMode("deprecate")}><XCircle className="size-4" /> Khai tử</button>
          ) : null}
        </div>
      ) : null}

      <TimelineFacts q={q} />

      <section>
        <h3 className={`${sectionTitle} mb-2`}>Buổi đã áp dụng gần nhất ({data.samples.length})</h3>
        {data.samples.length === 0 ? <p className="text-xs text-slate-500">Chưa có buổi phỏng vấn nào dùng câu này.</p> : null}
        <ul className="space-y-2">
          {data.samples.map((s) => (
            <li key={String(s.sessionId)} className="rounded-xl border border-slate-100 p-3 text-xs">
              <p className="text-slate-500">
                {formatDateTime(s.createdAt)}
                {s.roleCategory ? ` · ${roleLabel(s.roleCategory)}` : ""}
                {s.evaluationStatus ? ` · ${EVALUATION_STATUS[s.evaluationStatus] ?? s.evaluationStatus}` : ""}
              </p>
              <p className="mt-1 whitespace-pre-line text-slate-800">{s.transcript || "(Không có câu trả lời)"}</p>
              {s.aiEvaluation ? (
                <p className="mt-2 text-slate-600">
                  {s.evaluationStatus === "finalized" ? "Đã chốt" : "AI"}: <b>{s.aiEvaluation.overall ?? "—"}/5</b>{" "}
                  {SCORE_DIMENSIONS.map((d) => `${d.label} ${s.aiEvaluation.scores?.[d.id] ?? "—"}`).join(" · ")}
                </p>
              ) : null}
              {s.moderatorOverride ? <p className="mt-1 text-[#6E35E8]">Moderator: <b>{s.moderatorOverride.overall}/5</b></p> : null}
            </li>
          ))}
        </ul>
      </section>

      <HistoryTimeline history={q.history} />
    </div>
  );
}
