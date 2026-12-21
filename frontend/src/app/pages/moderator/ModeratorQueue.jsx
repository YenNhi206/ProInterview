import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { RefreshCw } from "lucide-react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { QUEUE_STATUS, QUEUE_TYPE, formatDateTime, formatWaiting } from "../../utils/moderator/moderationLabels.js";

const all = { id: "all", label: "Tất cả" };
const TYPE_OPTIONS = [all, ...Object.entries(QUEUE_TYPE).map(([id, label]) => ({ id, label }))];
/**
 * "all" ở trạng thái = mặc định backend: chỉ item còn mở (open + in_review).
 * Hệ thống chỉ có 1 Platform Moderator (DECISIONS.md #15) nên không có bước nhận việc:
 * bỏ lọc/cột "Người nhận" và trạng thái `in_review` (chỉ sinh ra khi claim).
 */
const STATUS_OPTIONS = [
  { id: "all", label: "Đang mở" },
  ...Object.entries(QUEUE_STATUS).filter(([id]) => id !== "in_review").map(([id, label]) => ({ id, label })),
];
/** Xử lý theo thời gian, cũ nhất trước — không còn lọc/xếp theo ưu tiên (DECISIONS.md #16). */
const DEFAULT_FILTERS = { type: "all", status: "all" };
const PAGE_SIZE = 20;

/** Nội dung một dòng: câu hỏi bị báo, hoặc file CV / JD với báo cáo phân tích CV (không có câu hỏi). */
function itemSummary(it) {
  if (it.snapshot?.questionText) return it.snapshot.questionText;
  const cv = it.snapshot?.cvAnalysis;
  if (cv) {
    const extra = cv.jdFileName ? ` · JD ${cv.jdFileName}` : cv.field ? ` · ${cv.field}` : "";
    return `Phân tích CV: ${cv.cvFileName || "CV"}${extra}`;
  }
  return "(Không có nội dung)";
}

const card =
  "rounded-[20px] border border-white/10 bg-[#18113c]/80 backdrop-blur-xl [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-white [html[data-workspace-theme=light]_&]:shadow-sm";
const btnGhost =
  "inline-flex items-center rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10 disabled:opacity-50 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-white [html[data-workspace-theme=light]_&]:!text-[#23252f]";

const QUEUE_STATUS_CLASS = {
  open: "border-[#8037f4]/35 bg-[#8037f4]/15 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:!border-[#d6c9fa] [html[data-workspace-theme=light]_&]:!bg-[#efe9fc] [html[data-workspace-theme=light]_&]:!text-[#6d28d9]",
  in_review:
    "border-[#8037f4]/35 bg-[#8037f4]/15 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:!border-[#d6c9fa] [html[data-workspace-theme=light]_&]:!bg-[#efe9fc] [html[data-workspace-theme=light]_&]:!text-[#6d28d9]",
  resolved:
    "border-[#93f72b]/40 bg-[#93f72b]/15 text-[#93f72b] [html[data-workspace-theme=light]_&]:!border-[#7fd925]/60 [html[data-workspace-theme=light]_&]:!bg-[#ecfccb] [html[data-workspace-theme=light]_&]:!text-[#365314]",
  dismissed:
    "border-white/15 bg-white/5 text-slate-300 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:!text-[#5b5772]",
};

export function ModeratorQueue() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => moderatorApi.listQueue({ ...filters, page, limit: PAGE_SIZE }), { fallback: "Không tải được hàng đợi." });
    setLoading(false);
    if (res.success) {
      setItems(res.items ?? []);
      setPagination(res.pagination ?? null);
    }
  }, [filters, page]);

  useEffect(() => {
    load();
  }, [load]);

  const setFilter = (key) => (value) => {
    setPage(1);
    setFilters((f) => ({ ...f, [key]: value }));
  };

  return (
    <div className="space-y-6">
      <ModeratorPageHeader
        title="Hàng đợi kiểm định"
        subtitle="Ứng viên báo câu hỏi lỗi, điểm chấm sai hoặc phân tích CV sai. Xử lý theo thứ tự chờ lâu nhất; bấm vào dòng để mở."
        actions={
          <button
            type="button"
            data-button-surface="none"
            disabled={loading}
            onClick={load}
            aria-label="Làm mới hàng đợi"
            title="Làm mới"
            className="pi-refresh-icon-btn group"
          >
            <RefreshCw
              size={17}
              strokeWidth={1.85}
              className={`transition-transform duration-500 ${loading ? "animate-spin" : "group-hover:rotate-180"}`}
              aria-hidden="true"
            />
          </button>
        }
      />

      <AdminListFilterBar
        countText={pagination ? `${pagination.total} mục` : ""}
        showReset={JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS)}
        onReset={() => { setPage(1); setFilters(DEFAULT_FILTERS); }}
      >
        <AdminFilterSelect id="mqq-type" label="Loại" value={filters.type} options={TYPE_OPTIONS} onChange={setFilter("type")} />
        <AdminFilterSelect id="mqq-status" label="Trạng thái" value={filters.status} options={STATUS_OPTIONS} onChange={setFilter("status")} />
      </AdminListFilterBar>

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 bg-[#0d081a]/60 text-[11px] font-bold uppercase tracking-wider text-slate-400 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Loại</th>
                <th className="px-4 py-3">Nội dung</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Tạo lúc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 [html[data-workspace-theme=light]_&]:!divide-[#efe9fc]">
              {loading && items.length === 0 ? <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">Đang tải…</td></tr> : null}
              {!loading && items.length === 0 ? <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">Chưa có mục nào cần kiểm định.</td></tr> : null}
              {items.map((it, index) => (
                <tr key={it._id} onClick={() => navigate(`/moderator/queue/${it._id}`)} className="cursor-pointer hover:bg-white/[0.04] [html[data-workspace-theme=light]_&]:hover:!bg-[#faf8ff]">
                  <td className="px-4 py-3.5 text-xs font-bold tabular-nums text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">{(page - 1) * PAGE_SIZE + index + 1}</td>
                  <td className="px-4 py-3.5 text-slate-200 [html[data-workspace-theme=light]_&]:!text-[#23252f]">{QUEUE_TYPE[it.type] ?? it.type}</td>
                  <td className="px-4 py-3.5">
                    <Link to={`/moderator/queue/${it._id}`} onClick={(e) => e.stopPropagation()} className="line-clamp-2 font-semibold text-[#c4b5fd] hover:text-[#93f72b] hover:underline [html[data-workspace-theme=light]_&]:!text-[#6d28d9]">
                      {itemSummary(it)}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${QUEUE_STATUS_CLASS[it.status] || QUEUE_STATUS_CLASS.open}`}>
                      {QUEUE_STATUS[it.status] ?? it.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
                    <span className="block">{formatDateTime(it.createdAt)}</span>
                    {it.status === "open" || it.status === "in_review" ? (
                      <span className="mt-0.5 block font-semibold text-white [html[data-workspace-theme=light]_&]:!text-[#23252f]">Đã chờ {formatWaiting(it.createdAt)}</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pagination && pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-slate-400 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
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
