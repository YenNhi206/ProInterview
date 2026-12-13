import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, ChevronDown, ChevronRight, ExternalLink, RefreshCw, Sparkles, Star } from "lucide-react";
import { moderatorApi } from "../../../api/moderatorApi.js";
import { tryApi } from "../../../utils/shared/apiToast.js";
import { competencyLabel, formatDateTime } from "../../../utils/moderator/moderationLabels.js";
import { QUESTION_DIFFICULTY, QUESTION_TYPE, stageLabel } from "../../../utils/moderator/questionStructure.js";
import { SCRIPT_STATUS } from "../../../utils/moderator/interviewScripts.js";
import {
  COVERAGE,
  DIFFICULTIES,
  formatAgo,
  groupBySkill,
  overviewSummary,
  stagesWithQuestions,
} from "../../../utils/moderator/questionBankView.js";
import { CoverageBadge, DifficultyChip, StatusBadge, btnGhost, card, sectionTitle } from "./shared.jsx";

const STATUS_TOGGLES = [
  { id: "approved", label: "Đã duyệt" },
  { id: "pending_review", label: "Chờ duyệt" },
  { id: "deprecated", label: "Đã khai tử" },
];

/** Một dòng câu: nội dung, phân loại, thời điểm duyệt, số lần áp dụng. Bấm để mở chi tiết. */
function QuestionRow({ q, selected, onSelect, showSkill, skillName, showCompetency }) {
  const reviewer = q.review?.by && typeof q.review.by === "object" ? q.review.by.name : null;
  return (
    <button
      type="button"
      onClick={() => onSelect(q._id)}
      className={`flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-violet-50/50 sm:flex-row sm:items-start sm:gap-4 ${selected ? "bg-violet-500/10" : ""} ${q.status === "deprecated" ? "opacity-60" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-medium text-slate-900">{q.text}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          {q.seedId ? <span className="font-mono font-semibold text-slate-600">{q.seedId}</span> : null}
          <DifficultyChip difficulty={q.difficulty} />
          {q.questionType ? <span>{QUESTION_TYPE[q.questionType] ?? q.questionType}</span> : null}
          {showSkill && q.skillKeys?.length ? <span>· {q.skillKeys.map(skillName).join(", ")}</span> : null}
          {showCompetency && q.competencyId ? <span>· {competencyLabel(q.competencyId)}</span> : null}
          {!q.roleCategory ? <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-500">Dùng chung</span> : null}
          {q.status !== "approved" ? <StatusBadge status={q.status} /> : null}
          {q.status === "approved" && !q.servable ? (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-700"><AlertTriangle className="size-3" /> Chưa gắn cấp độ fresher, chưa vào buổi</span>
          ) : null}
        </div>
      </div>
      <div className="shrink-0 text-[11px] leading-5 text-slate-500 sm:w-44 sm:text-right">
        <p>{q.review?.at ? <>Duyệt {formatDateTime(q.review.at)}{reviewer ? <span className="block truncate text-slate-400">bởi {reviewer}</span> : null}</> : "Chưa duyệt"}</p>
        <p className={q.usageCount ? "font-semibold text-emerald-700" : ""}>
          {q.usageCount ? `Dùng ${q.usageCount} buổi · ${formatAgo(q.lastUsedAt)}` : "Chưa áp dụng"}
        </p>
      </div>
    </button>
  );
}

function QuestionList({ questions, empty = "Không có câu nào.", ...rowProps }) {
  if (!questions.length) return <p className="px-4 py-4 text-xs text-slate-400">{empty}</p>;
  return (
    <div className="divide-y divide-slate-100">
      {questions.map((q) => <QuestionRow key={q._id} q={q} selected={rowProps.selectedId === q._id} {...rowProps} />)}
    </div>
  );
}

/** Dòng "kịch bản cần / đang có" theo độ khó. */
function DifficultyNeeds({ coverage }) {
  if (!coverage?.byDifficulty) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {DIFFICULTIES.map((d) => {
        const x = coverage.byDifficulty[d];
        if (!x.need && !x.available) return null;
        return (
          <CoverageBadge key={d} level={x.need ? x.level : "none"}>
            {QUESTION_DIFFICULTY[d]}: {x.available}{x.need ? `/${x.need} cần` : ""}
          </CoverageBadge>
        );
      })}
    </div>
  );
}

/** Phần kỹ thuật: bảng kỹ năng × độ khó (số câu dùng được), mở từng kỹ năng để xem câu. */
function TechnicalStage({ row, skills, rowProps, onGenerate }) {
  const groups = useMemo(() => groupBySkill(row.questions, skills), [row.questions, skills]);
  // Độ phủ theo kỹ năng tính trên mọi câu của phần (không theo bộ lọc trạng thái).
  const coverageGroups = useMemo(() => new Map(groupBySkill(row.allQuestions, skills).map((g) => [g.skill?.skillKey ?? "", g])), [row.allQuestions, skills]);
  const [open, setOpen] = useState(() => new Set());
  const toggle = (key) => setOpen((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-4 py-2.5">Kỹ năng</th>
            {DIFFICULTIES.map((d) => <th key={d} className="px-3 py-2.5 text-center">{QUESTION_DIFFICULTY[d]}</th>)}
            <th className="px-3 py-2.5 text-center">Chờ duyệt</th>
            <th className="px-3 py-2.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {groups.map((g) => {
            const key = g.skill?.skillKey ?? "";
            const cov = coverageGroups.get(key) ?? g;
            const isOpen = open.has(key);
            const total = DIFFICULTIES.reduce((n, d) => n + cov.available[d], 0);
            return (
              <React.Fragment key={key || "none"}>
                <tr className="cursor-pointer hover:bg-slate-50" onClick={() => toggle(key)}>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                      {isOpen ? <ChevronDown className="size-3.5 text-slate-400" /> : <ChevronRight className="size-3.5 text-slate-400" />}
                      {g.skill ? g.skill.name : "Không gắn kỹ năng"}
                      {g.skill?.isCore ? <Star className="size-3 fill-amber-400 text-amber-400" aria-label="Kỹ năng lõi" /> : null}
                    </span>
                    {g.skill && total === 0 ? <span className="ml-5 block text-[11px] font-semibold text-red-600">Chưa có câu đã duyệt: buổi hỏi kỹ năng này phải dùng câu thay thế</span> : null}
                  </td>
                  {DIFFICULTIES.map((d) => (
                    <td key={d} className={`px-3 py-2.5 text-center font-bold tabular-nums ${cov.available[d] === 0 ? "text-red-500" : "text-slate-800"}`}>{cov.available[d]}</td>
                  ))}
                  <td className={`px-3 py-2.5 text-center tabular-nums ${cov.pending ? "font-bold text-amber-700" : "text-slate-400"}`}>{cov.pending}</td>
                  <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    {g.skill ? (
                      <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#6E35E8] hover:bg-violet-50" onClick={() => onGenerate(g.skill.skillKey)}>
                        <Sparkles className="size-3" /> AI soạn thêm
                      </button>
                    ) : null}
                  </td>
                </tr>
                {isOpen ? (
                  <tr>
                    <td colSpan={6} className="bg-slate-50/40 p-0">
                      <QuestionList questions={g.questions} empty="Không có câu nào khớp bộ lọc trạng thái." {...rowProps} />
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

/** Phần hành vi: câu gom theo độ khó. */
function BehavioralStage({ row, rowProps }) {
  return (
    <div className="divide-y divide-slate-100">
      {DIFFICULTIES.map((d) => {
        const qs = row.questions.filter((q) => q.difficulty === d);
        if (!qs.length) return null;
        return (
          <div key={d}>
            <p className="bg-slate-50/75 px-4 py-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">{QUESTION_DIFFICULTY[d]} · {qs.length} câu</p>
            <QuestionList questions={qs} {...rowProps} showCompetency />
          </div>
        );
      })}
      {!row.questions.length ? <p className="px-4 py-4 text-xs text-slate-400">Không có câu nào khớp bộ lọc trạng thái.</p> : null}
    </div>
  );
}

function StageSection({ row, skills, rowProps, onGenerate }) {
  const def = row.def;
  const cov = row.coverage;
  return (
    <section id={`stage-${row.stage}`} className={`${card} scroll-mt-24 overflow-hidden`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-black text-slate-900">
            {def ? `${def.order}. ` : ""}{stageLabel(row.stage)}
            {!row.inScript ? <span className="ml-2 text-xs font-semibold text-slate-400">Kịch bản không dùng phần này</span> : null}
          </h2>
          {def ? (
            <p className="mt-0.5 text-xs text-slate-500">
              {row.stage === "company" ? "Tối đa" : "Mỗi buổi hỏi"} Free {def.questionCount?.free ?? 0} · Pro {def.questionCount?.pro ?? 0} câu
              {" · "}{def.answerTimeSec} giây/câu
              {def.scored === false ? " · không chấm điểm" : ""}
            </p>
          ) : null}
        </div>
        {cov && row.stage !== "company" ? (
          <div className="flex flex-col items-end gap-1.5">
            <CoverageBadge level={cov.level}>
              {COVERAGE[cov.level]?.label} · {cov.available} câu dùng được{cov.pending ? ` · ${cov.pending} chờ duyệt` : ""}
            </CoverageBadge>
            <DifficultyNeeds coverage={cov} />
          </div>
        ) : null}
      </header>

      {row.stage === "company" ? (
        <p className="px-5 py-4 text-xs text-slate-600">
          Câu phần này lấy từ ngân hàng câu doanh nghiệp theo tin tuyển dụng ứng viên chọn, không lấy từ ngân hàng chung.{" "}
          <Link to="/moderator/company-questions" className="font-bold text-[#6E35E8] hover:underline">Mở trang duyệt câu doanh nghiệp</Link>
        </p>
      ) : row.stage === "technical" ? (
        <TechnicalStage row={row} skills={skills} rowProps={rowProps} onGenerate={onGenerate} />
      ) : row.stage === "behavioral" ? (
        <BehavioralStage row={row} rowProps={rowProps} />
      ) : (
        <QuestionList questions={row.questions} empty="Không có câu nào khớp bộ lọc trạng thái." {...rowProps} />
      )}
    </section>
  );
}

function SummaryTile({ label, value, tone = "text-slate-900", hint }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{label}</p>
      <p className={`mt-0.5 text-2xl font-black tabular-nums ${tone}`}>{value}</p>
      {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

/**
 * Tab "Theo kịch bản": chọn vai trò → kịch bản đang dùng của vai trò, từng phần theo thứ tự hỏi, câu của phần
 * (đúng pool plan builder dùng), độ phủ so với số câu kịch bản cần, thời điểm duyệt và số lần áp dụng.
 */
export function ScriptBankView({ roles, roleCategory, onRoleChange, roleLabel, skillName, selectedId, onSelect, reloadKey, onGenerate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [statuses, setStatuses] = useState(["approved", "pending_review"]);

  const load = useCallback(async () => {
    if (!roleCategory) return;
    setLoading(true);
    const res = await tryApi(() => moderatorApi.getQuestionBankOverview(roleCategory), { fallback: "Không tải được ngân hàng câu của vai trò." });
    setLoading(false);
    if (res.success) setData(res);
  }, [roleCategory]);

  useEffect(() => { load(); }, [load, reloadKey]);

  const rows = useMemo(() => {
    if (!data || data.roleCategory !== roleCategory) return [];
    const all = stagesWithQuestions(data, null);
    const shown = stagesWithQuestions(data, statuses);
    return shown.map((r, i) => ({ ...r, allQuestions: all[i]?.questions ?? r.questions }));
  }, [data, roleCategory, statuses]);
  const summary = useMemo(() => overviewSummary(data), [data]);
  const toggleStatus = (id) => setStatuses((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const rowProps = { selectedId, onSelect, skillName, showSkill: true };
  const script = data?.roleCategory === roleCategory ? data.script : null;
  const scriptStatus = script ? SCRIPT_STATUS[script.status] : null;

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-4 p-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={sectionTitle}>Vai trò</span>
          {roles.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onRoleChange(r)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${r === roleCategory ? "border-[#6E35E8] bg-[#6E35E8] text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
            >
              {roleLabel(r)}
            </button>
          ))}
          <button type="button" className={`${btnGhost} ml-auto`} onClick={load}><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> Làm mới</button>
        </div>

        {!roleCategory ? <p className="text-sm text-slate-500">Chưa có vai trò nào có hồ sơ kỹ năng phỏng vấn.</p> : null}

        {data && data.roleCategory === roleCategory ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="min-w-0">
                {script ? (
                  <>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600">Kịch bản {roleLabel(roleCategory)} · {data.level} · v{script.version}</p>
                    <h2 className="text-lg font-black text-slate-900">{script.title || "(chưa đặt tên)"}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {script.approvedAt ? `Duyệt ${formatDateTime(script.approvedAt)}` : `Cập nhật ${formatDateTime(script.updatedAt)}`}
                      {" · "}{script.stages.length} phần: {script.stages.map((s) => stageLabel(s.stage)).join(" → ")}
                    </p>
                  </>
                ) : (
                  <p className="text-sm font-semibold text-slate-700">Vai trò này chưa có kịch bản phỏng vấn.</p>
                )}
                {!data.scriptInUse ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="size-3.5" /> Chưa có kịch bản đang dùng: vai trò này chưa tạo được buổi phỏng vấn{script ? ", đang hiện bản mới nhất" : ""}.
                  </p>
                ) : null}
                {!data.hasProfile ? (
                  <p className="mt-2 text-xs font-semibold text-red-600">Vai trò chưa có hồ sơ kỹ năng: câu kỹ thuật không xếp được theo kỹ năng.</p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {scriptStatus ? <span className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold ${scriptStatus.className}`}>{scriptStatus.label}</span> : null}
                <Link to="/moderator/interview-scripts" className={btnGhost}><ExternalLink className="size-3.5" /> Mở kịch bản</Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <SummaryTile label="Dùng được" value={summary.servable} tone="text-emerald-700" hint="Đã duyệt, vào buổi được" />
              <SummaryTile label="Chờ duyệt" value={summary.pending} tone={summary.pending ? "text-amber-700" : "text-slate-900"} hint="Chưa vào buổi" />
              <SummaryTile label="Đã áp dụng" value={summary.used} hint="Đã vào ít nhất 1 buổi" />
              <SummaryTile label="Đã khai tử" value={summary.deprecated} tone="text-slate-500" />
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <span className={sectionTitle}>Hiện câu</span>
              {STATUS_TOGGLES.map((t) => (
                <label key={t.id} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <input type="checkbox" checked={statuses.includes(t.id)} onChange={() => toggleStatus(t.id)} />
                  {t.label}
                </label>
              ))}
              {rows.length ? (
                <nav className="ml-auto flex flex-wrap gap-1" aria-label="Đi tới phần">
                  {rows.map((r) => (
                    <a key={r.stage} href={`#stage-${r.stage}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100">
                      {r.coverage && r.stage !== "company" ? <span className={`size-2 rounded-full ${r.coverage.level === "ok" ? "bg-emerald-500" : r.coverage.level === "thin" ? "bg-amber-400" : r.coverage.level === "missing" ? "bg-red-500" : "bg-slate-300"}`} /> : null}
                      {stageLabel(r.stage)}
                    </a>
                  ))}
                </nav>
              ) : null}
            </div>
          </>
        ) : loading ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
      </div>

      {rows.map((row) => (
        <StageSection key={row.stage} row={row} skills={data?.skills ?? []} rowProps={rowProps} onGenerate={(skillKey) => onGenerate(roleCategory, skillKey)} />
      ))}
    </div>
  );
}
