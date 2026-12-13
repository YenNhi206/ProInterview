import React, { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { moderatorApi } from "../../../api/moderatorApi.js";
import { tryApi } from "../../../utils/shared/apiToast.js";
import { AppSelect } from "../../../components/ui/AppSelect";
import { COMPETENCIES } from "../../../utils/moderator/moderationLabels.js";
import { QUESTION_DIFFICULTY } from "../../../utils/moderator/questionStructure.js";
import { btnGhost, btnPrimary, card, inputClass } from "./shared.jsx";

export function CreateQuestionForm({ onCreated, onCancel }) {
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
      <p className="text-xs text-slate-500">Câu thêm tay chưa có phần phỏng vấn: mở câu sau khi thêm, bấm Sửa để gắn phần, độ khó, kỹ năng thì câu mới vào được kịch bản.</p>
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
export function GenerateDraftsForm({ skills, roleLabel, initialRole = "", initialSkill = "", onGenerated, onCancel }) {
  const roles = useMemo(() => [...new Set(skills.flatMap((s) => s.roleCategories ?? []))].sort(), [skills]);
  const [roleCategory, setRoleCategory] = useState(initialRole);
  const [skillKey, setSkillKey] = useState(initialSkill);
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
        AI soạn câu kỹ thuật nháp cho một kỹ năng. Câu nháp nằm ở tab Chờ duyệt và chỉ vào buổi phỏng vấn sau khi bạn duyệt.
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
