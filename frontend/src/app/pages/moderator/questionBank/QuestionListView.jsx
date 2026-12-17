import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Flag, Search } from "lucide-react";
import { moderatorApi } from "../../../api/moderatorApi.js";
import { toastApiError, toastApiSuccess, tryApi } from "../../../utils/shared/apiToast.js";
import { AdminFilterSelect, AdminListFilterBar } from "../../../components/admin/AdminListFilters.jsx";
import {
  COMPETENCIES,
  QUESTION_SOURCE,
  QUESTION_STATUS,
  competencyLabel,
  formatDateTime,
} from "../../../utils/moderator/moderationLabels.js";
import {
  LEGACY_STAGE_FILTER,
  QUESTION_DIFFICULTY,
  QUESTION_STAGE,
  stageLabel,
} from "../../../utils/moderator/questionStructure.js";
import { PERIOD_OPTIONS, formatAgo, listParamsForTab, tabById } from "../../../utils/moderator/questionBankView.js";
import { DifficultyChip, ReasonForm, StatusBadge, btnDanger, btnGhost, btnPrimary, card, inputClass } from "./shared.jsx";

const STATUS_OPTIONS = [{ id: "all", label: "Tất cả" }, ...Object.entries(QUESTION_STATUS).map(([id, s]) => ({ id, label: s.label }))];
const SOURCE_OPTIONS = [{ id: "all", label: "Tất cả" }, ...Object.entries(QUESTION_SOURCE).map(([id, label]) => ({ id, label }))];
const COMPETENCY_OPTIONS = [{ id: "all", label: "Tất cả" }, ...COMPETENCIES];
const STAGE_OPTIONS = [
  { id: "all", label: "Tất cả" },
  ...Object.entries(QUESTION_STAGE).map(([id, label]) => ({ id, label })),
  { id: LEGACY_STAGE_FILTER, label: "Kiểu cũ (không có phần)" },
];
const DIFFICULTY_OPTIONS = [{ id: "all", label: "Tất cả" }, ...Object.entries(QUESTION_DIFFICULTY).map(([id, label]) => ({ id, label }))];
const SORT_OPTIONS = [
  { id: "updatedAt", label: "Mới cập nhật" },
  { id: "createdAt", label: "Mới thêm" },
  { id: "approvedAt", label: "Mới duyệt" },
  { id: "lastUsedAt", label: "Mới áp dụng" },
  { id: "usageCount", label: "Dùng nhiều nhất" },
  { id: "flagCount", label: "Bị báo nhiều nhất" },
];
export const DEFAULT_LIST_FILTERS = {
  status: "all",
  competencyId: "all",
  source: "all",
  stage: "all",
  roleCategory: "all",
  skillKey: "all",
  difficulty: "all",
  q: "",
  sort: "updatedAt",
};
const PAGE_SIZE = 20;

const reviewerOf = (q) => (q.review?.by && typeof q.review.by === "object" ? q.review.by.name : null);

/**
 * Cột theo tab: mỗi tab trả lời một câu hỏi khác nhau nên hiện cột thời gian khác nhau
 * (chờ duyệt: thêm lúc nào; đã duyệt: duyệt lúc nào, ai duyệt; đã áp dụng: bao nhiêu buổi, lần cuối).
 */
const COLUMNS = {
  pending: [
    { label: "Nguồn", render: (q) => <span className="text-xs text-slate-600">{QUESTION_SOURCE[q.source] ?? q.source}</span> },
    { label: "Thêm lúc", render: (q) => <Time value={q.createdAt} /> },
  ],
  approved: [
    { label: "Duyệt lúc", render: (q) => <Time value={q.review?.at} sub={reviewerOf(q) ?? (q.source === "platform_seed" ? "Câu nền" : null)} /> },
    { label: "Áp dụng", align: "center", render: (q) => <Usage q={q} /> },
  ],
  used: [
    { label: "Số buổi", align: "center", render: (q) => <span className="font-bold tabular-nums text-slate-900">{q.usageCount ?? 0}</span> },
    { label: "Lần dùng cuối", render: (q) => <Time value={q.lastUsedAt} sub={formatAgo(q.lastUsedAt)} /> },
    { label: "Cờ", align: "center", render: (q) => <Flags q={q} /> },
  ],
  deprecated: [
    { label: "Khai tử lúc", render: (q) => <Time value={q.deprecation?.at} /> },
    { label: "Lý do", render: (q) => <span className="line-clamp-2 block w-56 whitespace-normal text-xs text-slate-600">{q.deprecation?.reason || "—"}</span> },
  ],
  all: [
    { label: "Trạng thái", render: (q) => <StatusBadge status={q.status} /> },
    { label: "Cờ", align: "center", render: (q) => <Flags q={q} /> },
    { label: "Dùng", align: "center", render: (q) => <span className="tabular-nums text-slate-700">{q.usageCount ?? 0}</span> },
  ],
};

function Time({ value, sub }) {
  return (
    <span className="block whitespace-nowrap text-xs text-slate-700">
      {value ? formatDateTime(value) : "—"}
      {sub ? <span className="block text-[11px] text-slate-400">{sub}</span> : null}
    </span>
  );
}

function Usage({ q }) {
  if (!q.usageCount) return <span className="text-xs text-slate-400">Chưa</span>;
  return <span className="text-xs font-semibold text-emerald-700">{q.usageCount} buổi</span>;
}

function Flags({ q }) {
  if (!q.flagCount) return <span className="text-xs text-slate-400">0</span>;
  return <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600"><Flag className="size-3" />{q.flagCount}</span>;
}

/** Bảng câu cho các tab Chờ duyệt / Đã duyệt / Đã áp dụng / Đã khai tử / Tất cả. */
export function QuestionListView({ tabId, filters, setFilters, roleOptions, skillOptions, roleLabel, skillName, selectedId, onSelect, reloadKey, onChanged }) {
  const tab = tabById(tabId);
  const [search, setSearch] = useState(filters.q ?? "");
  const [period, setPeriod] = useState("all");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checked, setChecked] = useState(() => new Set());
  const [bulkDeprecate, setBulkDeprecate] = useState(false);
  const [busy, setBusy] = useState(false);

  // Đổi tab: về trang 1, bỏ chọn, bỏ khoảng thời gian.
  useEffect(() => {
    setPage(1);
    setChecked(new Set());
    setPeriod("all");
  }, [tabId]);

  const params = useMemo(() => listParamsForTab(tabId, filters, period), [tabId, filters, period]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => moderatorApi.listQuestions({ ...params, page, limit: PAGE_SIZE }), { fallback: "Không tải được ngân hàng câu hỏi." });
    setLoading(false);
    if (res.success) {
      setRows(res.questions ?? []);
      setPagination(res.pagination ?? null);
    }
  }, [params, page]);

  useEffect(() => { load(); }, [load, reloadKey]);

  // Gõ tìm kiếm → đợi 300ms rồi mới lọc, tránh gọi API mỗi phím.
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setFilters((f) => (f.q === search.trim() ? f : { ...f, q: search.trim() }));
    }, 300);
    return () => clearTimeout(t);
  }, [search, setFilters]);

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
    const res = await tryApi(() => moderatorApi.bulkQuestions([...checked], action, reason));
    setBusy(false);
    if (res.success) {
      const done = res.updated ?? 0;
      toastApiSuccess(action === "approve" ? `Đã duyệt ${done} câu.` : `Đã khai tử ${done} câu.`);
      // Câu thiếu cấu trúc (phần, loại câu, độ khó, kỹ năng) không duyệt được: báo để moderator sửa từng câu.
      if (res.invalid?.length) toastApiError(`${res.invalid.length} câu chưa duyệt được vì thiếu thông tin: ${res.invalid[0].error}`);
      setChecked(new Set());
      setBulkDeprecate(false);
      load();
      onChanged?.();
    }
  };

  const columns = COLUMNS[tab.id] ?? COLUMNS.all;
  const showReset = JSON.stringify(filters) !== JSON.stringify(DEFAULT_LIST_FILTERS) || period !== "all";
  const colSpan = columns.length + 2;

  return (
    <div className="space-y-3">
      <AdminListFilterBar
        countText={pagination ? `${pagination.total} câu` : ""}
        showReset={showReset}
        onReset={() => { setSearch(""); setPage(1); setPeriod("all"); setFilters(DEFAULT_LIST_FILTERS); }}
      >
        {tab.dateParam ? (
          <AdminFilterSelect id="mq-period" label={tab.id === "used" ? "Dùng trong" : "Duyệt trong"} value={period} options={PERIOD_OPTIONS} onChange={(v) => { setPage(1); setPeriod(v); }} />
        ) : null}
        {tab.id === "all" ? <AdminFilterSelect id="mq-status" label="Trạng thái" value={filters.status} options={STATUS_OPTIONS} onChange={setFilter("status")} /> : null}
        <AdminFilterSelect id="mq-role" label="Vai trò" value={filters.roleCategory} options={roleOptions} onChange={setFilter("roleCategory")} />
        <AdminFilterSelect id="mq-stage" label="Phần" value={filters.stage} options={STAGE_OPTIONS} onChange={setFilter("stage")} />
        <AdminFilterSelect id="mq-skill" label="Kỹ năng" value={filters.skillKey} options={skillOptions} onChange={setFilter("skillKey")} />
        <AdminFilterSelect id="mq-difficulty" label="Độ khó" value={filters.difficulty} options={DIFFICULTY_OPTIONS} onChange={setFilter("difficulty")} />
        <AdminFilterSelect id="mq-competency" label="Năng lực" value={filters.competencyId} options={COMPETENCY_OPTIONS} onChange={setFilter("competencyId")} />
        <AdminFilterSelect id="mq-source" label="Nguồn" value={filters.source} options={SOURCE_OPTIONS} onChange={setFilter("source")} />
        {tab.id === "all" ? <AdminFilterSelect id="mq-sort" label="Sắp xếp" value={filters.sort} options={SORT_OPTIONS} onChange={setFilter("sort")} /> : null}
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
          {tab.id !== "approved" && tab.id !== "used" ? <button type="button" className={btnPrimary} disabled={busy} onClick={() => runBulk("approve")}>Duyệt tất cả</button> : null}
          {tab.id !== "deprecated" ? <button type="button" className={btnDanger} disabled={busy} onClick={() => setBulkDeprecate(true)}>Khai tử tất cả</button> : null}
          <button type="button" className={btnGhost} onClick={() => setChecked(new Set())}>Bỏ chọn</button>
          {bulkDeprecate ? (
            <div className="w-full">
              <ReasonForm label="Lý do khai tử (bắt buộc)" confirmLabel={`Khai tử ${checked.size} câu`} danger busy={busy} onCancel={() => setBulkDeprecate(false)} onConfirm={(reason) => runBulk("deprecate", reason)} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-black uppercase tracking-widest text-slate-500">
              <tr>
                <th className="w-10 px-3 py-3"><input type="checkbox" aria-label="Chọn tất cả" checked={allChecked} onChange={toggleAll} /></th>
                <th className="px-3 py-3">Câu hỏi</th>
                {columns.map((c) => <th key={c.label} className={`w-px whitespace-nowrap px-4 py-3 ${c.align === "center" ? "text-center" : ""}`}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr><td colSpan={colSpan} className="px-3 py-8 text-center text-slate-500">Đang tải…</td></tr>
              ) : null}
              {!loading && rows.length === 0 ? (
                <tr><td colSpan={colSpan} className="px-3 py-8 text-center text-slate-500">{tab.id === "used" ? "Chưa có câu nào được áp dụng vào buổi phỏng vấn khớp bộ lọc." : "Không có câu hỏi nào khớp bộ lọc."}</td></tr>
              ) : null}
              {rows.map((r) => (
                <tr
                  key={r._id}
                  className={`cursor-pointer border-t border-slate-100 align-top hover:bg-violet-50/40 ${selectedId === r._id ? "bg-violet-50/70" : ""}`}
                  onClick={() => onSelect(r._id)}
                >
                  <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label="Chọn câu" checked={checked.has(r._id)} onChange={() => toggle(r._id)} />
                  </td>
                  <td className="px-3 py-3">
                    <p className="line-clamp-2 font-medium text-slate-900">{r.text}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      {r.seedId ? <span className="font-mono font-semibold text-slate-600">{r.seedId}</span> : null}
                      <span className="font-semibold text-slate-600">{r.stage ? stageLabel(r.stage) : "Kiểu cũ"}</span>
                      <DifficultyChip difficulty={r.difficulty} />
                      <span>{r.roleCategory ? roleLabel(r.roleCategory) : "Dùng chung"}</span>
                      {r.skillKeys?.length ? <span>· {r.skillKeys.map(skillName).join(", ")}</span> : null}
                      {r.competencyId ? <span>· {competencyLabel(r.competencyId)}</span> : null}
                    </div>
                  </td>
                  {columns.map((c) => <td key={c.label} className={`w-px whitespace-nowrap px-4 py-3 ${c.align === "center" ? "text-center" : ""}`}>{c.render(r)}</td>)}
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
    </div>
  );
}
