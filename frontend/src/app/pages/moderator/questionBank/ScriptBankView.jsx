import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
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
  groupColumnLabel,
  groupStageQuestions,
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

const DOT = { ok: "bg-emerald-500", thin: "bg-amber-400", missing: "bg-red-500", none: "bg-slate-300" };

/** Cột số của bảng nhóm: phần có luật độ khó → từng độ khó; phần khác → tổng câu dùng được. */
function countColumns(hasDifficulty) {
  return hasDifficulty
    ? DIFFICULTIES.map((d) => ({ id: d, label: QUESTION_DIFFICULTY[d], value: (g) => g.available[d], warnZero: true }))
    : [{ id: "servable", label: "Dùng được", value: (g) => g.servable, warnZero: true }];
}

/**
 * Bảng nhóm dùng chung cho mọi phần: mỗi dòng một nhóm (kỹ năng / năng lực / loại câu) với số câu dùng được,
 * chờ duyệt, đã áp dụng; bấm dòng để mở danh sách câu ngay bên dưới.
 */
function StageGroupTable({ stage, groups, hasDifficulty, rowProps, onGenerate }) {
  const [open, setOpen] = useState(() => new Set(groups.length <= 2 ? groups.map((g) => g.key) : []));
  const columns = countColumns(hasDifficulty);
  const allOpen = groups.length > 0 && groups.every((g) => open.has(g.key));
  const toggle = (key) => setOpen((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });
  const colSpan = columns.length + 4;

  if (!groups.length) return <p className="px-5 py-6 text-sm text-slate-500">Phần này chưa có câu nào trong ngân hàng chung.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-4 py-2.5">
              <span className="inline-flex items-center gap-3">
                {groupColumnLabel(stage, groups)}
                <button
                  type="button"
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-bold normal-case tracking-normal text-[#6E35E8] hover:bg-violet-50"
                  onClick={() => setOpen(allOpen ? new Set() : new Set(groups.map((g) => g.key)))}
                >
                  {allOpen ? "Thu gọn tất cả" : "Mở tất cả"}
                </button>
              </span>
            </th>
            {columns.map((c) => <th key={c.id} className="w-px whitespace-nowrap px-4 py-2.5 text-center">{c.label}</th>)}
            <th className="w-px whitespace-nowrap px-4 py-2.5 text-center">Chờ duyệt</th>
            <th className="w-px whitespace-nowrap px-4 py-2.5 text-center">Đã áp dụng</th>
            <th className="w-px px-3 py-2.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {groups.map((g) => {
            const isOpen = open.has(g.key);
            return (
              <React.Fragment key={g.key}>
                <tr className={`cursor-pointer hover:bg-slate-50 ${isOpen ? "bg-violet-500/5" : ""}`} onClick={() => toggle(g.key)} aria-expanded={isOpen}>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                      {isOpen ? <ChevronDown className="size-3.5 text-slate-400" /> : <ChevronRight className="size-3.5 text-slate-400" />}
                      {g.label}
                      {g.isCore ? <Star className="size-3 fill-amber-400 text-amber-400" aria-label="Kỹ năng lõi" /> : null}
                      <span className="font-normal text-slate-400">· {g.questions.length} câu</span>
                    </span>
                    {g.kind === "skill" && g.servable === 0 ? (
                      <span className="ml-5 block text-[11px] font-semibold text-red-600">Chưa có câu dùng được</span>
                    ) : null}
                  </td>
                  {columns.map((c) => {
                    const v = c.value(g);
                    return <td key={c.id} className={`px-4 py-2.5 text-center font-bold tabular-nums ${c.warnZero && v === 0 ? "text-red-500" : "text-slate-800"}`}>{v}</td>;
                  })}
                  <td className={`px-4 py-2.5 text-center tabular-nums ${g.pending ? "font-bold text-amber-700" : "text-slate-400"}`}>{g.pending}</td>
                  <td className={`px-4 py-2.5 text-center tabular-nums ${g.used ? "font-semibold text-emerald-700" : "text-slate-400"}`}>{g.used}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    {g.skillKey && stage === "technical" ? (
                      <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#6E35E8] hover:bg-violet-50" onClick={() => onGenerate(g.skillKey)}>
                        <Sparkles className="size-3" /> AI soạn thêm
                      </button>
                    ) : null}
                  </td>
                </tr>
                {isOpen ? (
                  <tr>
                    <td colSpan={colSpan} className="border-l-2 border-[#6E35E8]/40 bg-slate-50/40 p-0">
                      <QuestionList questions={g.questions} empty="Không có câu nào khớp bộ lọc trạng thái." {...rowProps} showCompetency={stage !== "technical"} />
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

/** Thanh chọn phần: luôn ở đầu vùng nội dung, mỗi phần hiện độ phủ để thấy ngay phần nào thiếu câu. */
function StageTabs({ rows, current, onChange }) {
  return (
    <nav aria-label="Phần của kịch bản" className={`${card} sticky top-2 z-20 p-1.5`}>
      <div className="flex gap-1.5 overflow-x-auto">
        {rows.map((r) => {
          const active = r.stage === current;
          const cov = r.stage === "company" ? null : r.coverage;
          return (
            <button
              key={r.stage}
              type="button"
              onClick={() => onChange(r.stage)}
              aria-current={active ? "true" : undefined}
              className={`flex min-w-[8.5rem] flex-1 flex-col items-start rounded-xl px-3 py-2 text-left transition-colors ${active ? "bg-[#6E35E8] text-white" : "text-slate-700 hover:bg-slate-100"}`}
            >
              <span className="flex w-full items-center gap-1.5 text-xs font-black">
                {cov ? <span className={`size-2 shrink-0 rounded-full ${DOT[cov.level] ?? DOT.none}`} /> : null}
                <span className="truncate">{r.def ? `${r.def.order}. ` : ""}{stageLabel(r.stage)}</span>
              </span>
              <span className={`mt-0.5 text-[11px] tabular-nums ${active ? "text-white/80" : "text-slate-500"}`}>
                {r.stage === "company"
                  ? "Câu doanh nghiệp"
                  : cov
                    ? `${cov.available}${cov.need ? `/${cov.need}` : ""} dùng được${cov.pending ? ` · ${cov.pending} chờ` : ""}`
                    : `${r.allQuestions.length} câu · ngoài kịch bản`}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function StagePanel({ row, skills, rowProps, onGenerate, skillName }) {
  const def = row.def;
  const cov = row.coverage;
  const hasDifficulty = Boolean(cov?.byDifficulty) || row.stage === "technical";
  const groups = useMemo(
    () => groupStageQuestions(row.stage, row.questions, {
      skills,
      skillName,
      competencyName: competencyLabel,
      typeName: (t) => QUESTION_TYPE[t] ?? t,
      allQuestions: row.allQuestions,
    }),
    [row.stage, row.questions, row.allQuestions, skills, skillName],
  );
  return (
    <section className={`${card} overflow-hidden`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-3">
        <div className="min-w-0">
          <h2 className="text-base font-black text-slate-900">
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
      ) : (
        <StageGroupTable key={row.stage} stage={row.stage} groups={groups} hasDifficulty={hasDifficulty} rowProps={rowProps} onGenerate={onGenerate} />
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
  const [searchParams, setSearchParams] = useSearchParams();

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
  // Phần đang xem nằm trên URL (`?stage=`): đổi phần không phải cuộn, tải lại vẫn giữ chỗ.
  const stageParam = searchParams.get("stage");
  // Mặc định mở phần đầu tiên đang thiếu câu, không có thì phần đầu kịch bản.
  const currentRow = rows.find((r) => r.stage === stageParam)
    ?? rows.find((r) => r.stage !== "company" && r.coverage?.level === "missing")
    ?? rows[0]
    ?? null;
  const setStage = (stage) => setSearchParams((prev) => {
    const next = new URLSearchParams(prev);
    next.set("stage", stage);
    return next;
  }, { replace: true });

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-4 p-4`}>
        <div className="flex flex-wrap items-center gap-2">
          {roles.length ? <span className={sectionTitle}>Vai trò</span> : null}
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

        {!roleCategory ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
            <p className="text-sm font-semibold text-slate-700">Chưa có vai trò nào có hồ sơ kỹ năng phỏng vấn.</p>
            <p className="mt-1 text-xs text-slate-500">
              Kỹ năng, câu mẫu và kịch bản nằm ở <span className="font-mono">backend/data/interview/fresher/</span>; chạy{" "}
              <span className="font-mono">npm run db:sync-interview-skills</span> trong thư mục backend để nạp vào cơ sở dữ liệu.
            </p>
          </div>
        ) : null}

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
            </div>
          </>
        ) : loading ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
      </div>

      {currentRow ? (
        <>
          <StageTabs rows={rows} current={currentRow.stage} onChange={setStage} />
          <StagePanel
            key={`${roleCategory}-${currentRow.stage}`}
            row={currentRow}
            skills={data?.skills ?? []}
            skillName={skillName}
            rowProps={rowProps}
            onGenerate={(skillKey) => onGenerate(roleCategory, skillKey)}
          />
        </>
      ) : null}
    </div>
  );
}
