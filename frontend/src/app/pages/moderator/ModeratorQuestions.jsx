import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Plus, Sparkles } from "lucide-react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { toastApiSuccess, tryApi } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { useRoleCategories } from "../../hooks/useRoleCategories.js";
import { SHARED_ROLE_FILTER } from "../../utils/moderator/questionStructure.js";
import { QUESTION_BANK_TABS, listParamsForTab, tabById } from "../../utils/moderator/questionBankView.js";
import { QuestionDetail } from "./questionBank/QuestionDetail.jsx";
import { CreateQuestionForm, GenerateDraftsForm } from "./questionBank/QuestionForms.jsx";
import { DEFAULT_LIST_FILTERS, QuestionListView } from "./questionBank/QuestionListView.jsx";
import { ScriptBankView } from "./questionBank/ScriptBankView.jsx";
import { btnGhost, btnPrimary, card } from "./questionBank/shared.jsx";

/** Tab có số đếm trên thanh tab (đếm bằng `limit=1`, đọc `pagination.total`). */
const COUNTED_TABS = ["pending", "approved", "used", "deprecated"];

/**
 * `/moderator/questions` — ngân hàng câu chung (orgId null) của phỏng vấn AI.
 * Tab "Theo kịch bản": câu xếp theo từng phần kịch bản của một vai trò, độ phủ so với số câu kịch bản cần.
 * Các tab còn lại: danh sách theo vòng đời câu (chờ duyệt → đã duyệt → đã áp dụng → khai tử), mỗi tab hiện
 * cột thời gian riêng. Câu doanh nghiệp duyệt ở `/moderator/company-questions` (CO-16).
 */
export function ModeratorQuestions() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = tabById(searchParams.get("tab")).id;
  const [filters, setFilters] = useState(DEFAULT_LIST_FILTERS);
  const [selectedId, setSelectedId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [generating, setGenerating] = useState(null); // null | { role, skill }
  const [skills, setSkills] = useState([]);
  const [counts, setCounts] = useState({});
  const [reloadKey, setReloadKey] = useState(0);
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

  // Vai trò có hồ sơ kỹ năng phỏng vấn (lấy từ danh mục kỹ năng).
  const roles = useMemo(() => [...new Set(skills.flatMap((s) => s.roleCategories ?? []))].sort(), [skills]);
  const role = roles.includes(searchParams.get("role")) ? searchParams.get("role") : roles[0] ?? "";
  const roleOptions = useMemo(
    () => [{ id: "all", label: "Tất cả" }, { id: SHARED_ROLE_FILTER, label: "Dùng chung" }, ...roles.map((r) => ({ id: r, label: roleLabel(r) }))],
    [roles, roleLabel],
  );
  const skillOptions = useMemo(
    () => [{ id: "all", label: "Tất cả" }, ...skills.filter((s) => s.type === "technical").map((s) => ({ id: s.key, label: s.name }))],
    [skills],
  );
  const skillName = useCallback((key) => skills.find((s) => s.key === key)?.name ?? key, [skills]);

  const loadCounts = useCallback(async () => {
    const results = await Promise.all(
      COUNTED_TABS.map((id) => moderatorApi.listQuestions({ ...listParamsForTab(id), limit: 1 }).catch(() => null)),
    );
    setCounts(Object.fromEntries(COUNTED_TABS.map((id, i) => [id, results[i]?.pagination?.total])));
  }, []);
  useEffect(() => { loadCounts(); }, [loadCounts, reloadKey]);

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);
  const setParam = (patch) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      return next;
    }, { replace: true });
  const goTab = (id) => {
    setSelectedId(null);
    setParam({ tab: id === "script" ? null : id });
  };

  const current = tabById(tab);

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Ngân hàng câu hỏi"
        subtitle="Câu phỏng vấn AI xếp theo kịch bản của từng vai trò, theo dõi câu chờ duyệt, đã duyệt và đã áp dụng vào buổi phỏng vấn."
        actions={(
          <div className="flex gap-2">
            <button type="button" className={btnGhost} onClick={() => setGenerating((v) => (v ? null : { role: tab === "script" ? role : "", skill: "" }))}>
              <Sparkles className="size-4" /> Sinh câu nháp bằng AI
            </button>
            <button type="button" className={btnPrimary} onClick={() => setCreating((v) => !v)}><Plus className="size-4" /> Thêm câu hỏi</button>
          </div>
        )}
      />

      {generating ? (
        <GenerateDraftsForm
          key={`${generating.role}|${generating.skill}`}
          skills={skills}
          roleLabel={roleLabel}
          initialRole={generating.role}
          initialSkill={generating.skill}
          onCancel={() => setGenerating(null)}
          onGenerated={({ roleCategory, skillKey, created, skipped }) => {
            setGenerating(null);
            toastApiSuccess(created ? `Đã sinh ${created} câu nháp chờ duyệt${skipped ? `, bỏ ${skipped} câu trùng` : ""}.` : "Các câu AI sinh đều trùng câu đã có.");
            setFilters({ ...DEFAULT_LIST_FILTERS, roleCategory, skillKey });
            goTab("pending");
            refresh();
          }}
        />
      ) : null}

      {creating ? (
        <CreateQuestionForm
          onCancel={() => setCreating(false)}
          onCreated={(q) => { setCreating(false); setSelectedId(q._id); refresh(); }}
        />
      ) : null}

      <div className={`${card} p-1.5`}>
        <div role="tablist" aria-label="Nhóm câu hỏi" className="flex flex-wrap gap-1">
          {QUESTION_BANK_TABS.map((t) => {
            const active = t.id === tab;
            const n = counts[t.id];
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => goTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${active ? "bg-[#6E35E8] text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {t.label}
                {n !== undefined && n !== null ? (
                  <span className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${active ? "bg-white/20 text-white" : t.id === "pending" && n > 0 ? "bg-amber-500/10 text-amber-800" : "bg-slate-500/10 text-slate-600"}`}>{n}</span>
                ) : null}
              </button>
            );
          })}
        </div>
        <p className="px-2 pb-1 pt-1.5 text-xs text-slate-500">{current.hint}</p>
      </div>

      <div className={`grid gap-4 ${selectedId ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]" : ""}`}>
        <div className="min-w-0">
          {tab === "script" ? (
            <ScriptBankView
              roles={roles}
              roleCategory={role}
              onRoleChange={(r) => { setSelectedId(null); setParam({ role: r }); }}
              roleLabel={roleLabel}
              skillName={skillName}
              selectedId={selectedId}
              onSelect={setSelectedId}
              reloadKey={reloadKey}
              onGenerate={(r, skill) => {
                setGenerating({ role: r, skill });
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          ) : (
            <QuestionListView
              tabId={tab}
              filters={filters}
              setFilters={setFilters}
              roleOptions={roleOptions}
              skillOptions={skillOptions}
              roleLabel={roleLabel}
              skillName={skillName}
              selectedId={selectedId}
              onSelect={setSelectedId}
              reloadKey={reloadKey}
              onChanged={refresh}
            />
          )}
        </div>
        {selectedId ? (
          <div className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
            <QuestionDetail id={selectedId} onChanged={refresh} onClose={() => setSelectedId(null)} skills={skills} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
