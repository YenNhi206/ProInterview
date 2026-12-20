import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, ArrowDown, ArrowUp, Archive, CheckCircle2, ChevronDown, ChevronUp, Copy, Library, ListOrdered, Minus, Pencil, Plus, RefreshCw, Send, Trash2, Undo2 } from "lucide-react";
import { DifficultyChip } from "./questionBank/shared.jsx";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { moderatorApi } from "../../api/moderatorApi.js";
import { toastApiError, tryApi } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { useRoleCategories } from "../../hooks/useRoleCategories.js";
import { formatDateTime } from "../../utils/moderator/moderationLabels.js";
import { QUESTION_TYPE, difficultyLabel, QUESTION_DIFFICULTY, stageLabel } from "../../utils/moderator/questionStructure.js";
import {
  MAX_QUESTIONS_PER_STAGE,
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
            <h2 className="text-sm font-black text-slate-900">Thiếu câu theo kỹ năng</h2>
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

/** Màu nút chọn độ khó khi đang chọn (cùng tông nhãn độ khó ở chế độ xem). */
const DIFFICULTY_ACTIVE = {
  basic: "border-sky-500/40 bg-sky-500/15 text-sky-700",
  standard: "border-violet-500/40 bg-violet-500/15 text-violet-700",
  advanced: "border-rose-500/40 bg-rose-500/15 text-rose-700",
};

/** Thời gian trả lời: chọn theo phút thay vì gõ số giây; giá trị lạ (bản cũ) vẫn hiện để không mất. */
const ANSWER_TIME_PRESETS = [60, 90, 120, 150, 180, 240, 300];
function answerTimeOptions(current) {
  const list = ANSWER_TIME_PRESETS.includes(Number(current)) || !current ? ANSWER_TIME_PRESETS : [...ANSWER_TIME_PRESETS, Number(current)].sort((a, b) => a - b);
  return list.map((sec) => ({ value: String(sec), label: formatAnswerTime(sec) }));
}

/** Ô số câu: bấm − / + thay vì gõ (0–5 câu mỗi phần). */
function Stepper({ label, value, max = MAX_QUESTIONS_PER_STAGE, tone = "text-slate-900", onChange }) {
  const n = Number(value) || 0;
  const step = "inline-flex size-8 items-center justify-center text-slate-600 transition-colors hover:bg-violet-500/10 disabled:opacity-30";
  return (
    <div>
      <p className={labelClass}>{label}</p>
      <div className="mt-1 inline-flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button type="button" data-button-surface="none" className={step} disabled={n <= 0} onClick={() => onChange(n - 1)} aria-label={`Bớt ${label}`}><Minus className="size-3.5" /></button>
        <span className={`w-8 text-center text-sm font-black tabular-nums ${tone}`}>{n}</span>
        <button type="button" data-button-surface="none" className={step} disabled={n >= max} onClick={() => onChange(n + 1)} aria-label={`Thêm ${label}`}><Plus className="size-3.5" /></button>
      </div>
    </div>
  );
}

/** Một câu trong luật độ khó: bấm chọn độ khó; loại câu chọn thêm nếu cần. */
function SlotEditor({ label, slot, typeOptions, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-14 shrink-0 text-[11px] font-bold text-slate-500">{label}</span>
      <div className="flex gap-1" role="radiogroup" aria-label={`Độ khó ${label}`}>
        {Object.entries(QUESTION_DIFFICULTY).map(([v, l]) => {
          const active = slot.difficulty === v;
          return (
            <button
              key={v}
              type="button"
              data-button-surface="none"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ difficulty: v })}
              className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${active ? DIFFICULTY_ACTIVE[v] : "border-slate-200 text-slate-400 hover:text-slate-700"}`}
            >
              {l}
            </button>
          );
        })}
      </div>
      {typeOptions.length > 1 ? (
        <FormSelect className="min-w-[9rem] rounded-lg text-xs" size="compact" value={slot.questionType ?? ""} onChange={(e) => onChange({ questionType: e.target.value || null })} aria-label={`Loại câu ${label}`}>
          {typeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </FormSelect>
      ) : null}
    </div>
  );
}

/** Luật độ khó theo mức lương: mỗi mức lương một khối, câu Free rồi câu Pro hỏi thêm. */
function DifficultyRuleEditor({ stage, onChange }) {
  const types = slotQuestionTypes(stage.stage);
  const typeOptions = [{ value: "", label: "Loại bất kỳ" }, ...types.map((t) => ({ value: t, label: QUESTION_TYPE[t] ?? t }))];
  const slotRows = (band, kind, slots) =>
    slots.map((slot, j) => (
      <SlotEditor
        key={`${kind}-${j}`}
        label={kind === "free" ? `Free ${j + 1}` : `Pro +${j + 1}`}
        slot={slot}
        typeOptions={typeOptions}
        onChange={(patch) => onChange(updateSlot([stage], 0, band, kind, j, patch)[0])}
      />
    ));
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Chọn độ khó cho từng câu theo mức lương của tin tuyển dụng. Số ô tự đổi theo số câu Free / Pro ở trên.</p>
      {SALARY_BANDS.map((band) => {
        const rule = stage.difficultyRule?.[band];
        return (
          <div key={band} className="space-y-1.5">
            <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">{SALARY_BAND[band]}</p>
            {slotRows(band, "free", rule?.free ?? [])}
            {slotRows(band, "proExtra", rule?.proExtra ?? [])}
          </div>
        );
      })}
    </div>
  );
}

function StagesEditor({ stages, onChange }) {
  const missing = missingStages(stages);
  const [openRule, setOpenRule] = useState(null);
  const setStage = (i, next) => onChange(stages.map((s, k) => (k === i ? next : s)));
  const setCount = (i, key, n) => onChange(updateStage(stages, i, { questionCount: { [key]: n } }));
  const iconBtn = "inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40";
  return (
    <div className="space-y-3">
      {stages.map((s, i) => {
        const isCompany = s.stage === "company";
        const hasRule = needsDifficultyRule(s.stage);
        const ruleOpen = openRule === s.stage;
        return (
          <div key={s.stage} className="rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-xs font-black text-violet-700">{s.order}</span>
              <span className="text-base font-black text-slate-900">{stageLabel(s.stage)}</span>
              <div className="ml-auto flex gap-1">
                <button type="button" className={iconBtn} disabled={i === 0} onClick={() => onChange(moveStage(stages, i, -1))} aria-label="Đưa phần lên" title="Đưa lên"><ArrowUp className="size-4" /></button>
                <button type="button" className={iconBtn} disabled={i === stages.length - 1} onClick={() => onChange(moveStage(stages, i, 1))} aria-label="Đưa phần xuống" title="Đưa xuống"><ArrowDown className="size-4" /></button>
                <button
                  type="button"
                  className={`${iconBtn} hover:text-red-600`}
                  onClick={async () => {
                    if (await confirmDialog({ title: `Xóa phần "${stageLabel(s.stage)}"?`, message: "Phần này bị bỏ khỏi bản nháp. Chưa lưu thì bấm Huỷ để lấy lại.", confirmLabel: "Xóa phần" })) {
                      onChange(removeStage(stages, i));
                    }
                  }}
                  aria-label="Xóa phần"
                  title="Xóa phần"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-3">
              <Stepper label={isCompany ? "Tối đa · Free" : "Số câu · Free"} value={s.questionCount.free} onChange={(n) => setCount(i, "free", n)} />
              <Stepper label={isCompany ? "Tối đa · Pro" : "Số câu · Pro"} value={s.questionCount.pro} tone="text-violet-700" onChange={(n) => setCount(i, "pro", n)} />
              <div className="w-36">
                <p className={labelClass}>Thời gian mỗi câu</p>
                <FormSelect className="mt-1 w-full" size="compact" value={String(s.answerTimeSec ?? "")} onChange={(e) => setStage(i, { ...s, answerTimeSec: Number(e.target.value) })} aria-label="Thời gian mỗi câu">
                  {answerTimeOptions(s.answerTimeSec).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </FormSelect>
              </div>
              <div className="min-w-[13rem] flex-1">
                <p className={labelClass}>Lời dẫn trước phần</p>
                <FormSelect className="mt-1 w-full" size="compact" value={s.transitionLineKey ?? ""} onChange={(e) => setStage(i, { ...s, transitionLineKey: e.target.value })} aria-label="Lời dẫn trước phần">
                  {TRANSITION_LINES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </FormSelect>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
                <input type="checkbox" className="size-4" checked={s.scored !== false} onChange={(e) => setStage(i, { ...s, scored: e.target.checked })} />
                Chấm điểm câu của phần này
              </label>
              {hasRule ? (
                <button
                  type="button"
                  aria-expanded={ruleOpen}
                  onClick={() => setOpenRule(ruleOpen ? null : s.stage)}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-[#6E35E8] hover:bg-violet-500/10"
                >
                  Độ khó theo mức lương {ruleOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                </button>
              ) : null}
            </div>

            {hasRule && ruleOpen ? (
              <div className="mt-3 border-l-2 border-[#6E35E8]/40 pl-4">
                <DifficultyRuleEditor stage={s} onChange={(next) => setStage(i, next)} />
              </div>
            ) : null}
          </div>
        );
      })}
      {missing.length ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-slate-200 p-3">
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

/** 150 → "2 phút 30s", 120 → "2 phút". */
function formatAnswerTime(sec) {
  const s = Number(sec) || 0;
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} phút ${r}s` : `${m} phút`;
}

/** Ô số liệu tóm tắt (cùng kiểu ô ở tab "Theo kịch bản" của Ngân hàng câu hỏi). */
function SummaryTile({ label, value, tone = "text-slate-900" }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{label}</p>
      <p className={`mt-0.5 text-2xl font-black tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

/** Một ô câu trong luật độ khó: nhãn độ khó có màu, loại câu (nếu có) để ở chú thích khi rê chuột. */
function SlotChip({ slot }) {
  const type = slot.questionType ? QUESTION_TYPE[slot.questionType] ?? slot.questionType : "";
  return (
    <span title={type ? `Loại câu: ${type}` : undefined}>
      <DifficultyChip difficulty={slot.difficulty} />
    </span>
  );
}

/** Luật độ khó của phần kỹ thuật: mỗi mức lương một dòng, câu Free và câu Pro thêm dạng nhãn màu. */
function DifficultyRuleView({ rule }) {
  return (
    <div className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-[auto_1fr_1fr]">
      <span className="hidden text-[10px] font-black uppercase tracking-widest text-slate-400 sm:block">Mức lương</span>
      <span className="hidden text-[10px] font-black uppercase tracking-widest text-slate-400 sm:block">Free</span>
      <span className="hidden text-[10px] font-black uppercase tracking-widest text-slate-400 sm:block">Pro hỏi thêm</span>
      {SALARY_BANDS.map((band) => (
        <React.Fragment key={band}>
          <span className="font-semibold text-slate-700">{SALARY_BAND[band]}</span>
          <span className="flex flex-wrap gap-1">
            {(rule?.[band]?.free ?? []).length ? rule[band].free.map((slot, i) => <SlotChip key={i} slot={slot} />) : <span className="text-slate-400">—</span>}
          </span>
          <span className="flex flex-wrap gap-1">
            {(rule?.[band]?.proExtra ?? []).length ? rule[band].proExtra.map((slot, i) => <SlotChip key={i} slot={slot} />) : <span className="text-slate-400">—</span>}
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

/** Các phần của kịch bản dạng bảng: mỗi phần một dòng, số câu Free / Pro và thời gian thành cột để đọc dọc. */
function StagesView({ stages }) {
  const sorted = [...(stages ?? [])].sort((a, b) => a.order - b.order);
  const [openRule, setOpenRule] = useState(null);
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-[11px] font-black uppercase tracking-widest text-slate-500">
          <tr>
            <th className="px-3 py-2.5">Phần</th>
            <th className="w-px whitespace-nowrap px-3 py-2.5 text-center">Free</th>
            <th className="w-px whitespace-nowrap px-3 py-2.5 text-center">Pro</th>
            <th className="w-px whitespace-nowrap px-3 py-2.5">Mỗi câu</th>
            <th className="w-px px-3 py-2.5" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((s) => {
            const transition = s.transitionLineKey ? TRANSITION_LINES.find((t) => t.value === s.transitionLineKey)?.label ?? s.transitionLineKey : "";
            const isOpen = openRule === s.stage;
            const isCompany = s.stage === "company";
            return (
              <React.Fragment key={s.stage}>
                <tr className="border-t border-slate-100 align-middle">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-xs font-black text-violet-700">{s.order}</span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 font-semibold text-slate-900">
                          {stageLabel(s.stage)}
                          {s.scored === false ? <span className="rounded-md bg-slate-500/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Không chấm</span> : null}
                          {isCompany ? <span className="rounded-md bg-slate-500/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Tối đa</span> : null}
                        </p>
                        {transition ? <p className="mt-0.5 text-xs text-slate-400">{transition}</p> : null}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-center font-bold tabular-nums text-slate-900">{s.questionCount?.free ?? 0}</td>
                  <td className="px-3 py-2.5 text-center font-bold tabular-nums text-violet-700">{s.questionCount?.pro ?? 0}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-600">{formatAnswerTime(s.answerTimeSec)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    {s.difficultyRule ? (
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenRule(isOpen ? null : s.stage)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#6E35E8] hover:bg-violet-500/10"
                      >
                        Độ khó {isOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                      </button>
                    ) : null}
                  </td>
                </tr>
                {isOpen ? (
                  <tr>
                    <td colSpan={5} className="border-l-2 border-[#6E35E8]/40 px-4 py-3">
                      <DifficultyRuleView rule={s.difficultyRule} />
                    </td>
                  </tr>
                ) : null}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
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
        <div className={editing ? "min-w-[16rem] flex-1" : ""}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600">{roleLabel(script.roleCategory)} · {script.level} · v{script.version}</p>
          {editing ? (
            <label className={`${labelClass} mt-2`}>
              Tên kịch bản
              <input className={`${inputClass} mt-1`} value={draft.title} maxLength={200} placeholder="Ví dụ: Frontend Developer (fresher)" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </label>
          ) : (
            <h2 className="text-lg font-black text-slate-900">{script.title || "(chưa đặt tên)"}</h2>
          )}
          <p className="mt-1 text-xs text-slate-500">
            {script.archivedAt
              ? `Lưu trữ ${formatDateTime(script.archivedAt)}`
              : script.approvedAt
                ? `Duyệt ${formatDateTime(script.approvedAt)}`
                : `Cập nhật ${formatDateTime(script.updatedAt)}`}
          </p>
        </div>
        <StatusBadge status={script.status} />
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <SummaryTile label="Câu chấm · Free" value={sum.free} />
        <SummaryTile label="Câu chấm · Pro" value={sum.pro} tone="text-violet-700" />
        <SummaryTile label="Không chấm" value={sum.unscored} tone="text-slate-500" />
        <SummaryTile label="Câu doanh nghiệp" value={sum.companyMax ? `≤ ${sum.companyMax}` : 0} tone="text-slate-500" />
      </div>

      {script.reviewNote ? (
        <p className="text-xs text-slate-500"><span className="font-semibold text-slate-600">Ghi chú duyệt:</span> {script.reviewNote}</p>
      ) : null}

      {editing ? (
        <p className="flex items-start gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-xs text-violet-800">
          <Pencil className="mt-0.5 size-3.5 shrink-0" />
          Đang sửa bản nháp. Bấm − / + để đổi số câu, “Độ khó theo mức lương” ở phần Kỹ thuật để chọn độ khó từng câu. Lưu xong mới gửi duyệt được.
        </p>
      ) : null}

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
        <div className={editing
          ? "sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-wrap items-center gap-2 rounded-b-2xl border-t border-slate-200 bg-white px-5 py-3 [html:not([data-workspace-theme=light])_&]:!bg-[#1a1342]"
          : "flex flex-wrap gap-2 border-t border-slate-100 pt-3"}
        >
          {editing ? (
            <>
              <button type="button" className={btnPrimary} disabled={busy} onClick={saveDraft}><CheckCircle2 className="size-3.5" /> Lưu bản nháp</button>
              <button type="button" className={btnGhost} onClick={() => { setMode(null); setDraft(null); }}>Huỷ</button>
              {errors.length ? (
                <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                  <AlertTriangle className="size-3.5" /> {errors.length} lỗi cần sửa trước khi gửi duyệt
                </span>
              ) : (
                <span className="ml-auto text-xs text-slate-500">Free {sum.free} · Pro {sum.pro} câu chấm</span>
              )}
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
  const [tab, setTab] = useState("scripts");

  const roleOptions = useMemo(() => [{ id: "all", label: "Tất cả" }, ...roleCategories.map((r) => ({ id: r.key, label: r.nameVi }))], [roleCategories]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => moderatorApi.listInterviewScripts({ status, roleCategory: role }), { fallback: "Không tải được danh sách kịch bản." });
    setLoading(false);
    if (res.success) setScripts(res.scripts ?? []);
  }, [status, role]);

  useEffect(() => { load(); }, [load]);

  // Mở sẵn một kịch bản: bản đang dùng đầu tiên, không có thì bản đầu danh sách (khỏi phải bấm mới thấy nội dung).
  useEffect(() => {
    if (!scripts.length || scripts.some((s) => s._id === selectedId)) return;
    setSelectedId((scripts.find((s) => s.status === "approved") ?? scripts[0])._id);
  }, [scripts, selectedId]);

  // Gom theo vai trò: tên vai trò in một lần, các phiên bản (mới nhất trước) nằm dưới.
  const groups = useMemo(() => {
    const map = new Map();
    for (const s of scripts) {
      if (!map.has(s.roleCategory)) map.set(s.roleCategory, []);
      map.get(s.roleCategory).push(s);
    }
    return [...map.entries()].map(([roleCategory, list]) => ({ roleCategory, list: [...list].sort((a, b) => b.version - a.version) }));
  }, [scripts]);

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Kịch bản phỏng vấn AI"
        subtitle="Mỗi vai trò dùng một kịch bản đã duyệt để chọn câu cho buổi phỏng vấn."
        actions={tab === "scripts" ? <button type="button" className={btnPrimary} onClick={() => setCreating((v) => !v)}><Plus className="size-4" /> Tạo bản nháp</button> : null}
      />

      <div className={`${card} p-1.5`}>
        <div role="tablist" aria-label="Kịch bản phỏng vấn" className="flex flex-wrap gap-1">
          {[
            { id: "scripts", label: "Kịch bản", icon: ListOrdered },
            { id: "gaps", label: "Câu còn thiếu", icon: AlertTriangle },
          ].map((t) => {
            const active = tab === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${active ? "bg-[#6E35E8] text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                <Icon className="size-4" /> {t.label}
              </button>
            );
          })}
        </div>
        <p className="px-2 pb-1 pt-1.5 text-xs text-slate-500">
          {tab === "scripts"
            ? "Muốn sửa kịch bản đang dùng: chọn kịch bản → Chép thành bản nháp → Sửa → Gửi duyệt. Bản đang dùng không đổi cho tới khi bản mới được duyệt."
            : "Chỗ các buổi phỏng vấn phải dùng câu thay thế vì ngân hàng chưa đủ câu đã duyệt. Thêm câu ở trang Ngân hàng câu hỏi."}
        </p>
      </div>

      {tab === "gaps" ? (
        <QuestionGapsCard roleOptions={roleOptions} roleLabel={roleLabel} />
      ) : (
        <>
          {creating ? (
            <CreateScriptForm roleCategories={roleCategories} scripts={scripts} onCancel={() => setCreating(false)}
              onCreated={(s) => { setCreating(false); setSelectedId(s._id); load(); }} />
          ) : null}

          <AdminListFilterBar countText={`${scripts.length} kịch bản`} showReset={status !== "all" || role !== "all"} onReset={() => { setStatus("all"); setRole("all"); }}>
            <AdminFilterSelect id="is-status" label="Trạng thái" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
            <AdminFilterSelect id="is-role" label="Vai trò" value={role} options={roleOptions} onChange={setRole} />
          </AdminListFilterBar>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
            <div className={`${card} self-start overflow-hidden`}>
              {loading && scripts.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-400">Đang tải…</p>
              ) : scripts.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-400">Không có kịch bản nào khớp bộ lọc.</p>
              ) : (
                groups.map((g, gi) => (
                  <div key={g.roleCategory} className={gi ? "border-t border-slate-100" : ""}>
                    <p className="px-4 pb-1 pt-3 text-sm font-black text-slate-900">{roleLabel(g.roleCategory)}</p>
                    <div className="pb-2">
                      {g.list.map((s) => {
                        const sum = scriptQuestionSummary(s.stages);
                        const active = selectedId === s._id;
                        return (
                          <button key={s._id} type="button" onClick={() => setSelectedId(s._id)} aria-current={active ? "true" : undefined}
                            className={`flex w-full items-center gap-2 border-l-2 px-4 py-2 text-left transition-colors ${active ? "border-[#6E35E8] bg-violet-500/10" : "border-transparent hover:bg-violet-500/5"}`}>
                            <span className="w-8 shrink-0 font-mono text-xs font-bold text-violet-700">v{s.version}</span>
                            <span className="min-w-0 flex-1 text-xs text-slate-500">
                              <span className="font-semibold tabular-nums text-slate-700">{sum.free}</span> Free
                              <span className="mx-1 text-slate-300">·</span>
                              <span className="font-semibold tabular-nums text-violet-700">{sum.pro}</span> Pro
                            </span>
                            <StatusBadge status={s.status} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="min-w-0">
              {selectedId ? (
                <ScriptDetail key={selectedId} id={selectedId} roleLabel={roleLabel} onChanged={load} onSelect={setSelectedId} />
              ) : (
                <div className={`${card} p-6 text-sm text-slate-500`}>{loading ? "Đang tải…" : "Chưa có kịch bản nào. Bấm “Tạo bản nháp” để bắt đầu."}</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
