import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, ArrowDown, ArrowUp, Archive, CheckCircle2, Copy, Library, Pencil, Plus, RefreshCw, Send, Trash2, Undo2 } from "lucide-react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { toastApiError, tryApi } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { useRoleCategories } from "../../hooks/useRoleCategories.js";
import { formatDateTime } from "../../utils/moderator/moderationLabels.js";
import { QUESTION_TYPE, difficultyLabel, QUESTION_DIFFICULTY, stageLabel } from "../../utils/moderator/questionStructure.js";
import {
  SALARY_BAND,
  SALARY_BANDS,
  SCRIPT_STATUS,
  TRANSITION_LINES,
  addStage,
  missingStages,
  moveStage,
  needsDifficultyRule,
  removeStage,
  scriptActions,
  scriptQuestionSummary,
  scriptStageErrors,
  slotQuestionTypes,
  toEditableStages,
  toStagesPayload,
  updateSlot,
  updateStage,
} from "../../utils/moderator/interviewScripts.js";
import { FormSelect } from "../../components/ui/FormSelect.jsx";

const card = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const btn = "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50";
const btnPrimary = `${btn} bg-[#6E35E8] text-white hover:bg-[#5b2bc4]`;
const btnGhost = `${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
const btnDanger = `${btn} border border-red-200 bg-red-50 text-red-700 hover:bg-red-100`;
const btnIcon = "inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40";
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#6E35E8] focus:outline-none";
const smallInput = "w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-[#6E35E8] focus:outline-none";
const labelClass = "block text-xs font-bold text-slate-600";

const STATUS_OPTIONS = [{ id: "all", label: "Tất cả" }, ...Object.entries(SCRIPT_STATUS).map(([id, s]) => ({ id, label: s.label }))];
const DAYS_OPTIONS = [
  { id: "7", label: "7 ngày" },
  { id: "30", label: "30 ngày" },
  { id: "90", label: "90 ngày" },
];
const DEFAULT_NEW_STAGES = ["opening", "cv_experience", "technical", "behavioral", "closing"].reduce((acc, s) => addStage(acc, s), []);

function StatusBadge({ status }) {
  const s = SCRIPT_STATUS[status] ?? { label: status, className: "bg-slate-500/10 text-slate-600 border-slate-500/30" };
  return <span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-bold ${s.className}`}>{s.label}</span>;
}

/** Ô ghi chú (trả lại / lưu trữ bắt buộc ≥ 3 ký tự; duyệt không bắt buộc). */
function NoteForm({ label, confirmLabel, required = true, danger, busy, onConfirm, onCancel }) {
  const [note, setNote] = useState("");
  const ok = !required || note.trim().length >= 3;
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <label className={labelClass}>
        {label}
        <textarea className={`${inputClass} mt-1`} rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="flex gap-2">
        <button type="button" className={danger ? btnDanger : btnPrimary} disabled={busy || !ok} onClick={() => onConfirm(note.trim())}>
          {confirmLabel}
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>Huỷ</button>
      </div>
    </div>
  );
}

// ── Thiếu câu theo skill ─────────────────────────────────────────────────────

function QuestionGapsCard({ roleOptions, roleLabel }) {
  const [days, setDays] = useState("30");
  const [role, setRole] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => moderatorApi.listQuestionGaps({ days, roleCategory: role }), { fallback: "Không tải được danh sách thiếu câu." });
    setLoading(false);
    if (res.success) setData(res);
  }, [days, role]);

  useEffect(() => { load(); }, [load]);

  const gaps = data?.gaps ?? [];
  return (
    <section className="space-y-3">
      <AdminListFilterBar countText={data ? `${gaps.length} chỗ thiếu · ${data.sessionCount} buổi` : ""}>
        <AdminFilterSelect id="gap-days" label="Khoảng thời gian" value={days} options={DAYS_OPTIONS} onChange={setDays} />
        <AdminFilterSelect id="gap-role" label="Vai trò" value={role} options={roleOptions} onChange={setRole} />
      </AdminListFilterBar>
      <div className={`${card} overflow-hidden`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <div>
            <h2 className="text-sm font-black text-slate-900">Thiếu câu theo skill</h2>
            <p className="text-xs text-slate-500">Gom từ kế hoạch các buổi phỏng vấn: chỗ nào hệ thống phải dùng câu thay thế vì thiếu câu đã duyệt.</p>
          </div>
          <button type="button" className={btnGhost} onClick={load}><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> Làm mới</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Phần</th>
                <th className="px-4 py-3">Kỹ năng</th>
                <th className="px-4 py-3">Độ khó</th>
                <th className="px-4 py-3">Lý do</th>
                <th className="px-4 py-3 text-right">Số buổi</th>
                <th className="px-4 py-3 text-right">Câu đã duyệt hiện có</th>
                <th className="px-4 py-3">Lần cuối</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading && !data ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-400">Đang tải…</td></tr>
              ) : gaps.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-400">Không có buổi nào thiếu câu trong khoảng này.</td></tr>
              ) : (
                gaps.map((g) => (
                  <tr key={`${g.roleCategory}|${g.stage}|${g.skillKey}|${g.difficulty}|${g.reason}`}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{roleLabel(g.roleCategory)}</td>
                    <td className="px-4 py-3">{stageLabel(g.stage)}</td>
                    <td className="px-4 py-3">{g.skillName || <span className="text-slate-400">—</span>}</td>
                    <td className="px-4 py-3">{difficultyLabel(g.difficulty) || <span className="text-slate-400">—</span>}</td>
                    <td className="px-4 py-3 text-slate-600">{g.reason}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">{g.sessionCount}</td>
                    <td className={`px-4 py-3 text-right font-bold ${g.approvedQuestionCount === 0 ? "text-red-600" : "text-slate-700"}`}>{g.approvedQuestionCount}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(g.lastSeenAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

// ── Sửa phần của kịch bản ────────────────────────────────────────────────────

function DifficultyRuleEditor({ stage, onChange }) {
  const types = slotQuestionTypes(stage.stage);
  const typeOptions = [{ value: "", label: "Loại bất kỳ" }, ...types.map((t) => ({ value: t, label: QUESTION_TYPE[t] ?? t }))];
  const slotRow = (band, kind, slots) =>
    slots.map((slot, j) => (
      <div key={`${kind}-${j}`} className="flex items-center gap-1.5">
        <span className={`w-12 shrink-0 text-[10px] font-bold ${kind === "free" ? "text-slate-500" : "text-violet-600"}`}>{kind === "free" ? `Free ${j + 1}` : `Pro +${j + 1}`}</span>
        <FormSelect className={smallInput} value={slot.difficulty} onChange={(e) => onChange(updateSlot([stage], 0, band, kind, j, { difficulty: e.target.value })[0])} aria-label="Độ khó">
          {Object.entries(QUESTION_DIFFICULTY).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </FormSelect>
        <FormSelect className={smallInput} value={slot.questionType ?? ""} onChange={(e) => onChange(updateSlot([stage], 0, band, kind, j, { questionType: e.target.value || null })[0])} aria-label="Loại câu">
          {typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </FormSelect>
      </div>
    ));
  return (
    <div className="mt-3 grid gap-3 md:grid-cols-3">
      {SALARY_BANDS.map((band) => (
        <div key={band} className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-2.5">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">{SALARY_BAND[band]}</p>
          {slotRow(band, "free", stage.difficultyRule?.[band]?.free ?? [])}
          {slotRow(band, "proExtra", stage.difficultyRule?.[band]?.proExtra ?? [])}
        </div>
      ))}
    </div>
  );
}

function StagesEditor({ stages, onChange }) {
  const missing = missingStages(stages);
  const setStage = (i, next) => onChange(stages.map((s, k) => (k === i ? next : s)));
  return (
    <div className="space-y-3">
      {stages.map((s, i) => (
        <div key={s.stage} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-black text-slate-900">{s.order}. {stageLabel(s.stage)}</span>
            <div className="ml-auto flex gap-1">
              <button type="button" className={btnIcon} disabled={i === 0} onClick={() => onChange(moveStage(stages, i, -1))} aria-label="Lên"><ArrowUp className="size-3.5" /></button>
              <button type="button" className={btnIcon} disabled={i === stages.length - 1} onClick={() => onChange(moveStage(stages, i, 1))} aria-label="Xuống"><ArrowDown className="size-3.5" /></button>
              <button type="button" className={btnIcon} onClick={() => onChange(removeStage(stages, i))} aria-label="Xóa phần"><Trash2 className="size-3.5" /></button>
            </div>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-5">
            <label className={labelClass}>
              {s.stage === "company" ? "Tối đa (Free)" : "Số câu Free"}
              <input type="number" min={0} max={5} className={`${smallInput} mt-1`} value={s.questionCount.free}
                onChange={(e) => onChange(updateStage(stages, i, { questionCount: { free: e.target.value === "" ? "" : Number(e.target.value) } }))} />
            </label>
            <label className={labelClass}>
              {s.stage === "company" ? "Tối đa (Pro)" : "Số câu Pro"}
              <input type="number" min={0} max={5} className={`${smallInput} mt-1`} value={s.questionCount.pro}
                onChange={(e) => onChange(updateStage(stages, i, { questionCount: { pro: e.target.value === "" ? "" : Number(e.target.value) } }))} />
            </label>
            <label className={labelClass}>
              Thời gian (giây)
              <input type="number" min={30} max={600} className={`${smallInput} mt-1`} value={s.answerTimeSec}
                onChange={(e) => setStage(i, { ...s, answerTimeSec: e.target.value === "" ? "" : Number(e.target.value) })} />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              Lời dẫn trước phần
              <FormSelect className={`${smallInput} mt-1`} value={s.transitionLineKey ?? ""} onChange={(e) => setStage(i, { ...s, transitionLineKey: e.target.value })}>
                {TRANSITION_LINES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </FormSelect>
            </label>
          </div>
          <label className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input type="checkbox" checked={s.scored !== false} onChange={(e) => setStage(i, { ...s, scored: e.target.checked })} />
            Chấm điểm câu của phần này
          </label>
          {needsDifficultyRule(s.stage) ? <DifficultyRuleEditor stage={s} onChange={(next) => setStage(i, next)} /> : null}
        </div>
      ))}
      {missing.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500">Thêm phần:</span>
          {missing.map((st) => (
            <button key={st} type="button" className={btnGhost} onClick={() => onChange(addStage(stages, st))}><Plus className="size-3.5" /> {stageLabel(st)}</button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ── Xem kịch bản ─────────────────────────────────────────────────────────────

function StagesView({ stages }) {
  const sorted = [...(stages ?? [])].sort((a, b) => a.order - b.order);
  return (
    <div className="space-y-2">
      {sorted.map((s) => (
        <div key={s.stage} className="rounded-xl border border-slate-200 p-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="text-sm font-black text-slate-900">{s.order}. {stageLabel(s.stage)}</span>
            <span className="text-slate-600">{s.stage === "company" ? "Tối đa" : "Số câu"}: Free {s.questionCount?.free} · Pro {s.questionCount?.pro}</span>
            <span className="text-slate-600">{s.answerTimeSec} giây/câu</span>
            {s.scored === false ? <span className="rounded bg-slate-500/10 px-1.5 py-0.5 font-bold text-slate-500">Không chấm điểm</span> : null}
            {s.transitionLineKey ? <span className="text-slate-400">Lời dẫn: {TRANSITION_LINES.find((t) => t.value === s.transitionLineKey)?.label ?? s.transitionLineKey}</span> : null}
          </div>
          {s.difficultyRule ? (
            <div className="mt-2 grid gap-2 md:grid-cols-3">
              {SALARY_BANDS.map((band) => {
                const rule = s.difficultyRule[band];
                const fmt = (slot) => `${difficultyLabel(slot.difficulty)}${slot.questionType ? ` (${QUESTION_TYPE[slot.questionType] ?? slot.questionType})` : ""}`;
                return (
                  <div key={band} className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
                    <p className="font-black uppercase tracking-wider text-slate-500">{SALARY_BAND[band]}</p>
                    <p>Free: {(rule?.free ?? []).map(fmt).join(", ") || "—"}</p>
                    <p className="text-violet-700">Pro thêm: {(rule?.proExtra ?? []).map(fmt).join(", ") || "—"}</p>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function ScriptDetail({ id, roleLabel, onChanged, onSelect }) {
  const [script, setScript] = useState(null);
  const [mode, setMode] = useState(null); // edit | approve | return | archive
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await tryApi(() => moderatorApi.getInterviewScript(id), { fallback: "Không tải được kịch bản." });
    if (res.success) {
      setScript(res.script);
      setMode(null);
      setDraft(null);
    }
  }, [id]);

  useEffect(() => { setScript(null); load(); }, [load]);

  const act = async (fn, successMessage, { after } = {}) => {
    setBusy(true);
    const res = await tryApi(fn, { successMessage });
    setBusy(false);
    if (!res.success) return;
    onChanged?.();
    if (after) after(res);
    else await load();
  };

  if (!script) return <div className={`${card} p-6 text-sm text-slate-500`}>Đang tải…</div>;

  const can = scriptActions(script.status);
  const editing = mode === "edit" && draft;
  const errors = editing ? scriptStageErrors(draft.stages, stageLabel) : [];
  const sum = scriptQuestionSummary(editing ? draft.stages : script.stages);

  const startEdit = () => {
    setDraft({ title: script.title ?? "", stages: toEditableStages(script.stages) });
    setMode("edit");
  };
  const saveDraft = () =>
    act(() => moderatorApi.updateInterviewScript(id, { title: draft.title, stages: toStagesPayload(draft.stages) }), "Đã lưu bản nháp.");
  const submit = async () => {
    const stageErrors = scriptStageErrors(script.stages, stageLabel);
    if (stageErrors.length) {
      toastApiError(stageErrors.join(" "), "Kịch bản chưa đủ cấu trúc để gửi duyệt.");
      return;
    }
    await act(() => moderatorApi.submitInterviewScript(id), "Đã gửi duyệt kịch bản.");
  };
  const copy = () =>
    act(() => moderatorApi.createInterviewScript({ fromScriptId: id }), "Đã tạo bản nháp từ kịch bản này.", {
      after: (res) => onSelect?.(res.script._id),
    });

  return (
    <div className={`${card} space-y-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600">{roleLabel(script.roleCategory)} · {script.level} · v{script.version}</p>
          {editing ? (
            <input className={`${inputClass} mt-1`} value={draft.title} maxLength={200} placeholder="Tên kịch bản" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          ) : (
            <h2 className="text-lg font-black text-slate-900">{script.title || "(chưa đặt tên)"}</h2>
          )}
          <p className="mt-1 text-xs text-slate-500">
            Cập nhật {formatDateTime(script.updatedAt)}
            {script.approvedAt ? ` · Duyệt ${formatDateTime(script.approvedAt)}` : ""}
            {script.archivedAt ? ` · Lưu trữ ${formatDateTime(script.archivedAt)}` : ""}
          </p>
        </div>
        <StatusBadge status={script.status} />
      </div>

      {script.reviewNote ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Ghi chú: {script.reviewNote}</p>
      ) : null}

      <p className="text-xs text-slate-600">
        Câu chấm điểm: <b>Free {sum.free}</b> · <b>Pro {sum.pro}</b>
        {sum.unscored ? ` · ${sum.unscored} câu không chấm` : ""}
        {sum.companyMax ? ` · tối đa ${sum.companyMax} câu doanh nghiệp` : ""}
      </p>

      {editing ? <StagesEditor stages={draft.stages} onChange={(stages) => setDraft({ ...draft, stages })} /> : <StagesView stages={script.stages} />}

      {editing && errors.length ? (
        <ul className="space-y-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {errors.map((e) => <li key={e} className="flex gap-1.5"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {e}</li>)}
        </ul>
      ) : null}

      {mode === "approve" ? (
        <NoteForm label="Ghi chú khi duyệt (không bắt buộc)" confirmLabel="Duyệt kịch bản" required={false} busy={busy}
          onCancel={() => setMode(null)} onConfirm={(note) => act(() => moderatorApi.approveInterviewScript(id, note), "Đã duyệt. Bản đang dùng trước đó (nếu có) đã được lưu trữ.")} />
      ) : null}
      {mode === "return" ? (
        <NoteForm label="Lý do trả lại (bắt buộc)" confirmLabel="Trả lại bản nháp" danger busy={busy}
          onCancel={() => setMode(null)} onConfirm={(note) => act(() => moderatorApi.returnInterviewScript(id, note), "Đã trả lại kịch bản.")} />
      ) : null}
      {mode === "archive" ? (
        <NoteForm
          label={script.status === "approved" ? "Lý do lưu trữ (bắt buộc). Lưu trữ bản đang dùng thì vai trò này không tạo được buổi phỏng vấn cho tới khi có bản mới được duyệt." : "Lý do lưu trữ (bắt buộc)"}
          confirmLabel="Lưu trữ" danger busy={busy}
          onCancel={() => setMode(null)} onConfirm={(reason) => act(() => moderatorApi.archiveInterviewScript(id, reason), "Đã lưu trữ kịch bản.")} />
      ) : null}

      {mode === null || mode === "edit" ? (
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          {editing ? (
            <>
              <button type="button" className={btnPrimary} disabled={busy} onClick={saveDraft}>Lưu bản nháp</button>
              <button type="button" className={btnGhost} onClick={() => { setMode(null); setDraft(null); }}>Huỷ</button>
            </>
          ) : (
            <>
              {can.edit ? <button type="button" className={btnGhost} onClick={startEdit}><Pencil className="size-3.5" /> Sửa</button> : null}
              {can.submit ? <button type="button" className={btnPrimary} disabled={busy} onClick={submit}><Send className="size-3.5" /> Gửi duyệt</button> : null}
              {can.approve ? <button type="button" className={btnPrimary} onClick={() => setMode("approve")}><CheckCircle2 className="size-3.5" /> Duyệt</button> : null}
              {can.return ? <button type="button" className={btnDanger} onClick={() => setMode("return")}><Undo2 className="size-3.5" /> Trả lại</button> : null}
              {can.copy ? <button type="button" className={btnGhost} disabled={busy} onClick={copy}><Copy className="size-3.5" /> Chép thành bản nháp</button> : null}
              {can.archive ? <button type="button" className={btnDanger} onClick={() => setMode("archive")}><Archive className="size-3.5" /> Lưu trữ</button> : null}
              <Link to={`/moderator/questions?role=${encodeURIComponent(script.roleCategory)}`} className={`${btnGhost} ml-auto`}>
                <Library className="size-3.5" /> Xem câu hỏi theo kịch bản
              </Link>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

// ── Tạo bản nháp ─────────────────────────────────────────────────────────────

function CreateScriptForm({ roleCategories, scripts, onCancel, onCreated }) {
  const [roleCategory, setRoleCategory] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const approved = scripts.find((s) => s.roleCategory === roleCategory && s.status === "approved");

  const create = async () => {
    setBusy(true);
    const body = approved ? { fromScriptId: approved._id, title } : { roleCategory, title, stages: toStagesPayload(DEFAULT_NEW_STAGES) };
    const res = await tryApi(() => moderatorApi.createInterviewScript(body), { successMessage: "Đã tạo bản nháp." });
    setBusy(false);
    if (res.success) onCreated(res.script);
  };

  return (
    <div className={`${card} space-y-3 p-4`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Vai trò
          <FormSelect className={`${inputClass} mt-1`} value={roleCategory} onChange={(e) => setRoleCategory(e.target.value)}>
            <option value="">Chọn vai trò…</option>
            {roleCategories.map((r) => <option key={r.key} value={r.key}>{r.nameVi}</option>)}
          </FormSelect>
        </label>
        <label className={labelClass}>
          Tên kịch bản
          <input className={`${inputClass} mt-1`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Frontend Developer (fresher)" />
        </label>
      </div>
      {roleCategory ? (
        <p className="text-xs text-slate-500">
          {approved ? `Bản nháp chép từ kịch bản đang dùng (v${approved.version}).` : "Vai trò chưa có kịch bản đang dùng: bản nháp bắt đầu với 5 phần mặc định."}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button type="button" className={btnPrimary} disabled={busy || !roleCategory} onClick={create}>Tạo bản nháp</button>
        <button type="button" className={btnGhost} onClick={onCancel}>Huỷ</button>
      </div>
    </div>
  );
}

// ── Trang ────────────────────────────────────────────────────────────────────

export function ModeratorInterviewScripts() {
  const { roleCategories, labelOf: roleLabel } = useRoleCategories();
  const [status, setStatus] = useState("all");
  const [role, setRole] = useState("all");
  const [scripts, setScripts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [creating, setCreating] = useState(false);

  const roleOptions = useMemo(() => [{ id: "all", label: "Tất cả" }, ...roleCategories.map((r) => ({ id: r.key, label: r.nameVi }))], [roleCategories]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => moderatorApi.listInterviewScripts({ status, roleCategory: role }), { fallback: "Không tải được danh sách kịch bản." });
    setLoading(false);
    if (res.success) setScripts(res.scripts ?? []);
  }, [status, role]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Kịch bản phỏng vấn AI"
        subtitle="Mỗi vai trò dùng một kịch bản đã duyệt để chọn câu cho buổi phỏng vấn. Sửa kịch bản đang dùng: chép thành bản nháp, sửa, gửi duyệt."
        actions={<button type="button" className={btnPrimary} onClick={() => setCreating((v) => !v)}><Plus className="size-4" /> Tạo bản nháp</button>}
      />

      {creating ? (
        <CreateScriptForm roleCategories={roleCategories} scripts={scripts} onCancel={() => setCreating(false)}
          onCreated={(s) => { setCreating(false); setSelectedId(s._id); load(); }} />
      ) : null}

      <AdminListFilterBar countText={`${scripts.length} kịch bản`} showReset={status !== "all" || role !== "all"} onReset={() => { setStatus("all"); setRole("all"); }}>
        <AdminFilterSelect id="is-status" label="Trạng thái" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        <AdminFilterSelect id="is-role" label="Vai trò" value={role} options={roleOptions} onChange={setRole} />
      </AdminListFilterBar>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className={`${card} divide-y divide-slate-100 self-start overflow-hidden`}>
          {loading && scripts.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">Đang tải…</p>
          ) : scripts.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">Không có kịch bản nào.</p>
          ) : (
            scripts.map((s) => {
              const sum = scriptQuestionSummary(s.stages);
              return (
                <button key={s._id} type="button" onClick={() => setSelectedId(s._id)}
                  className={`block w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${selectedId === s._id ? "bg-violet-500/10" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{roleLabel(s.roleCategory)} <span className="font-mono text-xs text-violet-700">v{s.version}</span></span>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{s.title || "(chưa đặt tên)"} · Free {sum.free} · Pro {sum.pro} câu</p>
                </button>
              );
            })
          )}
        </div>
        <div>
          {selectedId ? (
            <ScriptDetail key={selectedId} id={selectedId} roleLabel={roleLabel} onChanged={load} onSelect={setSelectedId} />
          ) : (
            <div className={`${card} p-6 text-sm text-slate-500`}>Chọn một kịch bản để xem hoặc sửa.</div>
          )}
        </div>
      </div>

      <QuestionGapsCard roleOptions={roleOptions} roleLabel={roleLabel} />
    </div>
  );
}
