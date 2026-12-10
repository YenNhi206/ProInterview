import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Flag, Pencil, Plus, Search, Sparkles, XCircle } from "lucide-react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { toastApiSuccess, tryApi } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { AppSelect } from "../../components/ui/AppSelect";
import { useRoleCategories } from "../../hooks/useRoleCategories.js";
import {
  COMPETENCIES,
  QUESTION_SOURCE,
  QUESTION_STATUS,
  SCORE_DIMENSIONS,
  competencyLabel,
  formatDateTime,
} from "../../utils/moderator/moderationLabels.js";
import {
  LEGACY_STAGE_FILTER,
  QUESTION_DIFFICULTY,
  QUESTION_STAGE,
  QUESTION_TYPE,
  QUESTION_TYPES_BY_STAGE,
  SHARED_ROLE_FILTER,
  STAGES_WITH_DIFFICULTY,
  buildQuestionEditPatch,
  changeDraftStage,
  difficultyLabel,
  stageLabel,
  toEditDraft,
} from "../../utils/moderator/questionStructure.js";

const STATUS_OPTIONS = [
  { id: "all", label: "Tất cả" },
  ...Object.entries(QUESTION_STATUS).map(([id, s]) => ({ id, label: s.label })),
];
const SOURCE_OPTIONS = [{ id: "all", label: "Tất cả" }, ...Object.entries(QUESTION_SOURCE).map(([id, label]) => ({ id, label }))];
const COMPETENCY_OPTIONS = [{ id: "all", label: "Tất cả" }, ...COMPETENCIES];
const STAGE_OPTIONS = [
  { id: "all", label: "Tất cả" },
  ...Object.entries(QUESTION_STAGE).map(([id, label]) => ({ id, label })),
  { id: LEGACY_STAGE_FILTER, label: "Kiểu cũ (không có phần)" },
];
const DIFFICULTY_OPTIONS = [{ id: "all", label: "Tất cả" }, ...Object.entries(QUESTION_DIFFICULTY).map(([id, label]) => ({ id, label }))];
const SORT_OPTIONS = [
  { id: "flagCount", label: "Bị báo nhiều nhất" },
  { id: "usageCount", label: "Dùng nhiều nhất" },
  { id: "updatedAt", label: "Mới cập nhật" },
];
const DEFAULT_FILTERS = {
  status: "pending_review",
  competencyId: "all",
  source: "all",
  stage: "all",
  roleCategory: "all",
  skillKey: "all",
  difficulty: "all",
  q: "",
  sort: "flagCount",
};
const PAGE_SIZE = 20;

const card = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const btn = "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50";
const btnPrimary = `${btn} bg-[#6E35E8] text-white hover:bg-[#5b2bc4]`;
const btnGhost = `${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
const btnDanger = `${btn} border border-red-200 bg-red-50 text-red-700 hover:bg-red-100`;
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#6E35E8] focus:outline-none";

function StatusBadge({ status }) {
  const s = QUESTION_STATUS[status] ?? { label: status, className: "bg-slate-100 text-slate-600 border-slate-200" };
  return <span className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${s.className}`}>{s.label}</span>;
}

/** Ô nhập lý do bắt buộc (sửa / khai tử) — xác nhận chỉ bật khi đã có lý do. */
function ReasonForm({ label, confirmLabel, danger, busy, onConfirm, onCancel }) {
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <label className="block text-xs font-bold text-slate-600">
        {label}
        <textarea className={`${inputClass} mt-1`} rows={2} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="flex gap-2">
        <button type="button" className={danger ? btnDanger : btnPrimary} disabled={busy || reason.trim().length < 3} onClick={() => onConfirm(reason.trim())}>
          {confirmLabel}
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>Huỷ</button>
      </div>
    </div>
  );
}

const labelClass = "block text-xs font-bold text-slate-600";
const COMPETENCY_EDIT_OPTIONS = [{ value: "", label: "Không gắn năng lực" }, ...COMPETENCIES.map((c) => ({ value: c.id, label: c.label }))];

/** IV-02: phần, độ khó, kỹ năng, thời gian, gợi ý chấm của câu có cấu trúc. */
function QuestionStructureView({ q, skillName, roleLabel }) {
  if (!q.stage) {
    return <p className="text-xs text-slate-500">Câu kiểu cũ: chưa gắn phần phỏng vấn, độ khó, kỹ năng.</p>;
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
            <dt className="text-slate-500">Mã seed</dt>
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
                  className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${on ? "border-[#6E35E8] bg-violet-50 text-[#6E35E8]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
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

function QuestionDetail({ id, onChanged, skills }) {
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
        <span className="text-xs text-slate-500">· Dùng {q.usageCount ?? 0} lần</span>
        <span className="inline-flex items-center gap-1 text-xs text-red-600"><Flag className="size-3" />{q.flagCount ?? 0}</span>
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

      {q.revisions?.length ? (
        <section>
          <h3 className="mb-2 text-[11px] font-black uppercase tracking-widest text-slate-500">Lịch sử sửa</h3>
          <ol className="space-y-2">
            {q.revisions.map((r, i) => (
              <li key={i} className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                <p className="font-semibold">{r.text}</p>
                <p className="mt-1 text-slate-500">{formatDateTime(r.editedAt)} · Lý do: {r.reason || "—"}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section>
        <h3 className="mb-2 text-[11px] font-black uppercase tracking-widest text-slate-500">Phiên mẫu ({data.samples.length})</h3>
        {data.samples.length === 0 ? <p className="text-xs text-slate-500">Chưa có phiên nào dùng câu này.</p> : null}
        <ul className="space-y-2">
          {data.samples.map((s) => (
            <li key={String(s.sessionId)} className="rounded-xl border border-slate-100 p-3 text-xs">
              <p className="text-slate-500">{formatDateTime(s.createdAt)}</p>
              <p className="mt-1 whitespace-pre-line text-slate-800">{s.transcript || "(Không có câu trả lời)"}</p>
              {s.aiEvaluation ? (
                <p className="mt-2 text-slate-600">
                  AI: <b>{s.aiEvaluation.overall ?? "—"}/5</b>{" "}
                  {SCORE_DIMENSIONS.map((d) => `${d.label} ${s.aiEvaluation.scores?.[d.id] ?? "—"}`).join(" · ")}
                </p>
              ) : null}
              {s.moderatorOverride ? <p className="mt-1 text-[#6E35E8]">Moderator: <b>{s.moderatorOverride.overall}/5</b></p> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function CreateQuestionForm({ onCreated, onCancel }) {
  const [text, setText] = useState("");
  const [competencyId, setCompetencyId] = useState("problem_solving");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const res = await tryApi(() => moderatorApi.createQuestion({ text: text.trim(), competencyId }), { successMessage: "Đã thêm câu hỏi (đã duyệt)." });
    setBusy(false);
    if (res.success) onCreated(res.question);
  };
  return (
    <div className={`${card} space-y-2 p-4`}>
      <textarea className={inputClass} rows={3} placeholder="Nội dung câu hỏi (10–500 ký tự)" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
      <AppSelect value={competencyId} onValueChange={setCompetencyId} options={COMPETENCIES.map((c) => ({ value: c.id, label: c.label }))} aria-label="Năng lực" />
      <div className="flex gap-2">
        <button type="button" className={btnPrimary} disabled={busy || text.trim().length < 10} onClick={submit}>Thêm câu hỏi</button>
        <button type="button" className={btnGhost} onClick={onCancel}>Huỷ</button>
      </div>
    </div>
  );
}

/**
 * IV-03: AI sinh câu nháp mở rộng cho một kỹ năng của vị trí (câu `pending_review`, chưa vào buổi tới khi duyệt).
 * Kỹ năng lấy theo danh mục (`skills[].roleCategories`); server kiểm lại theo hồ sơ kỹ năng của vị trí.
 */
function GenerateDraftsForm({ skills, roleLabel, onGenerated, onCancel }) {
  const roles = useMemo(() => [...new Set(skills.flatMap((s) => s.roleCategories ?? []))].sort(), [skills]);
  const [roleCategory, setRoleCategory] = useState("");
  const [skillKey, setSkillKey] = useState("");
  const [difficulty, setDifficulty] = useState("mixed");
  const [count, setCount] = useState("5");
  const [busy, setBusy] = useState(false);
  const roleSkills = useMemo(
    () => skills.filter((s) => s.type === "technical" && (s.roleCategories ?? []).includes(roleCategory)),
    [skills, roleCategory],
  );
  const submit = async () => {
    setBusy(true);
    const res = await tryApi(
      () => moderatorApi.generateBankQuestions({
        roleCategory,
        skillKey,
        difficulty: difficulty === "mixed" ? null : difficulty,
        count: Number(count),
      }),
      { fallback: "AI chưa sinh được câu hỏi." },
    );
    setBusy(false);
    if (res.success) onGenerated({ roleCategory, skillKey, created: res.questions?.length ?? 0, skipped: res.skippedDuplicates ?? 0 });
  };
  return (
    <div className={`${card} space-y-3 p-4`}>
      <p className="text-sm text-slate-600">
        AI soạn câu kỹ thuật nháp cho một kỹ năng. Câu nháp nằm ở trạng thái chờ duyệt và chỉ vào buổi phỏng vấn sau khi bạn duyệt.
      </p>
      <div className="grid gap-2 sm:grid-cols-4">
        <AppSelect
          value={roleCategory}
          onValueChange={(v) => { setRoleCategory(v); setSkillKey(""); }}
          options={roles.map((r) => ({ value: r, label: roleLabel(r) }))}
          placeholder="Vị trí"
          aria-label="Vị trí"
        />
        <AppSelect
          value={skillKey}
          onValueChange={setSkillKey}
          options={roleSkills.map((s) => ({ value: s.key, label: s.name }))}
          placeholder="Kỹ năng"
          aria-label="Kỹ năng"
          disabled={!roleCategory}
        />
        <AppSelect
          value={difficulty}
          onValueChange={setDifficulty}
          options={[{ value: "mixed", label: "Trộn các mức" }, ...Object.entries(QUESTION_DIFFICULTY).map(([value, label]) => ({ value, label }))]}
          aria-label="Độ khó"
        />
        <AppSelect
          value={count}
          onValueChange={setCount}
          options={[3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `${n} câu` }))}
          aria-label="Số câu"
        />
      </div>
      <div className="flex gap-2">
        <button type="button" className={btnPrimary} disabled={busy || !roleCategory || !skillKey} onClick={submit}>
          <Sparkles className="size-4" /> {busy ? "Đang sinh…" : "Sinh câu nháp"}
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>Huỷ</button>
      </div>
    </div>
  );
}

export function ModeratorQuestions() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [checked, setChecked] = useState(() => new Set());
  const [bulkDeprecate, setBulkDeprecate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [skills, setSkills] = useState([]);
  const { labelOf: roleLabel } = useRoleCategories();

  useEffect(() => {
    let alive = true;
    tryApi(() => moderatorApi.listInterviewSkills(), { fallback: "Không tải được danh mục kỹ năng." }).then((res) => {
      if (alive && res.success) setSkills(res.skills ?? []);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Vai trò lấy từ danh mục kỹ năng (vai trò đã có hồ sơ kỹ năng), cộng lựa chọn câu dùng chung.
  const roleOptions = useMemo(() => {
    const roles = [...new Set(skills.flatMap((s) => s.roleCategories ?? []))].sort();
    return [
      { id: "all", label: "Tất cả" },
      { id: SHARED_ROLE_FILTER, label: "Dùng chung" },
      ...roles.map((r) => ({ id: r, label: roleLabel(r) })),
    ];
  }, [skills, roleLabel]);
  const skillOptions = useMemo(
    () => [{ id: "all", label: "Tất cả" }, ...skills.filter((s) => s.type === "technical").map((s) => ({ id: s.key, label: s.name }))],
    [skills],
  );
  const skillName = useCallback((key) => skills.find((s) => s.key === key)?.name ?? key, [skills]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => moderatorApi.listQuestions({ ...filters, page, limit: PAGE_SIZE }), {
      fallback: "Không tải được ngân hàng câu hỏi.",
    });
    setLoading(false);
    if (res.success) {
      setRows(res.questions ?? []);
      setPagination(res.pagination ?? null);
    }
  }, [filters, page]);

  useEffect(() => {
    load();
  }, [load]);

  // Gõ tìm kiếm → đợi 300ms rồi mới lọc, tránh gọi API mỗi phím.
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setFilters((f) => (f.q === search.trim() ? f : { ...f, q: search.trim() }));
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const setFilter = (key) => (value) => {
    setPage(1);
    setChecked(new Set());
    setFilters((f) => ({ ...f, [key]: value }));
  };

  const toggle = (id) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allChecked = rows.length > 0 && rows.every((r) => checked.has(r._id));
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(rows.map((r) => r._id)));

  const runBulk = async (action, reason = "") => {
    setBusy(true);
    const res = await tryApi(() => moderatorApi.bulkQuestions([...checked], action, reason), {
      successMessage: action === "approve" ? "Đã duyệt các câu đã chọn." : "Đã khai tử các câu đã chọn.",
    });
    setBusy(false);
    if (res.success) {
      setChecked(new Set());
      setBulkDeprecate(false);
      load();
    }
  };

  const showReset = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Ngân hàng câu hỏi"
        subtitle="Câu nền fresher theo phần, vai trò, kỹ năng, độ khó; câu follow-up AI cũ (trước khi gỡ ở IV-09) giữ lại để tra cứu."
        actions={(
          <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={() => setGenerating((v) => !v)}><Sparkles className="size-4" /> Sinh câu nháp bằng AI</button>
            <button type="button" className={btnPrimary} onClick={() => setCreating((v) => !v)}><Plus className="size-4" /> Thêm câu hỏi</button>
          </div>
        )}
      />

      {generating ? (
        <GenerateDraftsForm
          skills={skills}
          roleLabel={roleLabel}
          onCancel={() => setGenerating(false)}
          onGenerated={({ roleCategory, skillKey, created, skipped }) => {
            setGenerating(false);
            toastApiSuccess(created ? `Đã sinh ${created} câu nháp chờ duyệt${skipped ? `, bỏ ${skipped} câu trùng` : ""}.` : "Các câu AI sinh đều trùng câu đã có.");
            setSearch("");
            setPage(1);
            setFilters({ ...DEFAULT_FILTERS, status: "pending_review", roleCategory, skillKey, sort: "updatedAt" });
          }}
        />
      ) : null}

      {creating ? <CreateQuestionForm onCancel={() => setCreating(false)} onCreated={(q) => { setCreating(false); setSelectedId(q._id); load(); }} /> : null}

      <AdminListFilterBar
        countText={pagination ? `${pagination.total} câu` : ""}
        showReset={showReset}
        onReset={() => { setSearch(""); setPage(1); setFilters(DEFAULT_FILTERS); }}
      >
        <AdminFilterSelect id="mq-status" label="Trạng thái" value={filters.status} options={STATUS_OPTIONS} onChange={setFilter("status")} />
        <AdminFilterSelect id="mq-competency" label="Năng lực" value={filters.competencyId} options={COMPETENCY_OPTIONS} onChange={setFilter("competencyId")} />
        <AdminFilterSelect id="mq-source" label="Nguồn" value={filters.source} options={SOURCE_OPTIONS} onChange={setFilter("source")} />
        <AdminFilterSelect id="mq-stage" label="Phần" value={filters.stage} options={STAGE_OPTIONS} onChange={setFilter("stage")} />
        <AdminFilterSelect id="mq-role" label="Vai trò" value={filters.roleCategory} options={roleOptions} onChange={setFilter("roleCategory")} />
        <AdminFilterSelect id="mq-skill" label="Kỹ năng" value={filters.skillKey} options={skillOptions} onChange={setFilter("skillKey")} />
        <AdminFilterSelect id="mq-difficulty" label="Độ khó" value={filters.difficulty} options={DIFFICULTY_OPTIONS} onChange={setFilter("difficulty")} />
        <AdminFilterSelect id="mq-sort" label="Sắp xếp" value={filters.sort} options={SORT_OPTIONS} onChange={setFilter("sort")} />
        <div className="flex min-w-[14rem] flex-col gap-1">
          <label htmlFor="mq-search" className="text-[10px] font-black uppercase tracking-widest text-slate-500">Tìm nội dung</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input id="mq-search" className={`${inputClass} h-[42px] pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nhập từ khoá…" />
          </div>
        </div>
      </AdminListFilterBar>

      {checked.size > 0 ? (
        <div className={`${card} flex flex-wrap items-center gap-2 p-3`}>
          <span className="text-sm font-semibold text-slate-700">Đã chọn {checked.size} câu</span>
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => runBulk("approve")}>Duyệt tất cả</button>
          <button type="button" className={btnDanger} disabled={busy} onClick={() => setBulkDeprecate(true)}>Khai tử tất cả</button>
          <button type="button" className={btnGhost} onClick={() => setChecked(new Set())}>Bỏ chọn</button>
          {bulkDeprecate ? (
            <div className="w-full">
              <ReasonForm label="Lý do khai tử (bắt buộc)" confirmLabel={`Khai tử ${checked.size} câu`} danger busy={busy} onCancel={() => setBulkDeprecate(false)} onConfirm={(reason) => runBulk("deprecate", reason)} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className={`${card} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-black uppercase tracking-widest text-slate-500">
                <tr>
                  <th className="w-10 px-3 py-3"><input type="checkbox" aria-label="Chọn tất cả" checked={allChecked} onChange={toggleAll} /></th>
                  <th className="px-3 py-3">Câu hỏi</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-3 py-3 text-right">Cờ</th>
                  <th className="px-3 py-3 text-right">Dùng</th>
                </tr>
              </thead>
              <tbody>
                {loading && rows.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-500">Đang tải…</td></tr>
                ) : null}
                {!loading && rows.length === 0 ? (
                  <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-500">Không có câu hỏi nào khớp bộ lọc.</td></tr>
                ) : null}
                {rows.map((r) => (
                  <tr
                    key={r._id}
                    className={`cursor-pointer border-t border-slate-100 hover:bg-violet-50/40 ${selectedId === r._id ? "bg-violet-50/70" : ""}`}
                    onClick={() => setSelectedId(r._id)}
                  >
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label="Chọn câu" checked={checked.has(r._id)} onChange={() => toggle(r._id)} />
                    </td>
                    <td className="px-3 py-3">
                      <p className="line-clamp-2 font-medium text-slate-900">{r.text}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {[
                          r.seedId,
                          r.stage ? stageLabel(r.stage) : null,
                          difficultyLabel(r.difficulty) || null,
                          r.skillKeys?.length ? r.skillKeys.map(skillName).join(", ") : null,
                          r.competencyId ? competencyLabel(r.competencyId) : null,
                          QUESTION_SOURCE[r.source] ?? r.source,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </td>
                    <td className="px-3 py-3"><StatusBadge status={r.status} /></td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums text-red-600">{r.flagCount ?? 0}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-700">{r.usageCount ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination && pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
              <span>Trang {pagination.page}/{pagination.totalPages}</span>
              <div className="flex gap-2">
                <button type="button" className={btnGhost} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Trước</button>
                <button type="button" className={btnGhost} disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Sau</button>
              </div>
            </div>
          ) : null}
        </div>

        <div>
          {selectedId ? (
            <QuestionDetail id={selectedId} onChanged={load} skills={skills} />
          ) : (
            <div className={`${card} p-6 text-sm text-slate-500`}>Chọn một câu hỏi để xem chi tiết, sửa, duyệt hoặc khai tử.</div>
          )}
        </div>
      </div>
    </div>
  );
}
