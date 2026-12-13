import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { moderatorApi } from "../../api/moderatorApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { formatDateTime, formatWaiting } from "../../utils/moderator/moderationLabels.js";
import { SESSION_REVIEW_STATUS } from "../../utils/moderator/sessionReview.js";

/** "Đang mở" = mặc định backend (open + in_review). */
const STATUS_OPTIONS = [
  { id: "all", label: "Đang mở" },
  ...Object.entries(SESSION_REVIEW_STATUS).map(([id, label]) => ({ id, label })),
];
const ASSIGNEE_OPTIONS = [
  { id: "all", label: "Tất cả" },
  { id: "me", label: "Tôi đang giữ" },
  { id: "unassigned", label: "Chưa ai nhận" },
];
const DEFAULT_FILTERS = { status: "all", assignee: "all" };
const PAGE_SIZE = 20;

const card = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const btnGhost = "inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

/** IV-12: danh sách buổi phỏng vấn AI chờ Platform Moderator duyệt và chốt kết quả. */
export function ModeratorSessionReviews() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== "all"));
    const res = await tryApi(() => moderatorApi.listSessionReviews({ ...params, page, limit: PAGE_SIZE }), {
      fallback: "Không tải được danh sách buổi cần duyệt.",
    });
    setLoading(false);
    if (res.success) {
      setItems(res.items ?? []);
      setPagination(res.pagination ?? null);
    }
  }, [filters, page]);

  useEffect(() => {
    load();
  }, [load]);

  /** Bấm chỗ nào trên dòng cũng mở buổi; Ctrl/Cmd/chuột giữa mở tab mới; đang bôi đen chữ thì không mở. */
  const openRow = (id) => (e) => {
    if (window.getSelection?.()?.toString()) return;
    const url = `/moderator/session-reviews/${id}`;
    if (e.ctrlKey || e.metaKey || e.button === 1) window.open(url, "_blank", "noopener");
    else navigate(url);
  };

  const setFilter = (key) => (value) => {
    setPage(1);
    setFilters((f) => ({ ...f, [key]: value }));
  };

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Duyệt buổi phỏng vấn AI"
        subtitle="AI đã chấm nháp các buổi dưới đây. Nhận buổi, xem lại từng câu, sửa điểm và nhận xét rồi chốt; ứng viên chỉ thấy kết quả sau khi chốt."
      />

      <AdminListFilterBar
        countText={pagination ? `${pagination.total} buổi` : ""}
        showReset={JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS)}
        onReset={() => { setPage(1); setFilters(DEFAULT_FILTERS); }}
      >
        <AdminFilterSelect id="msr-status" label="Trạng thái" value={filters.status} options={STATUS_OPTIONS} onChange={setFilter("status")} />
        <AdminFilterSelect id="msr-assignee" label="Người giữ" value={filters.assignee} options={ASSIGNEE_OPTIONS} onChange={setFilter("assignee")} />
      </AdminListFilterBar>

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-black uppercase tracking-widest text-slate-500">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Vị trí</th>
                <th className="px-4 py-3">Số câu chấm</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Hoàn thành lúc</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Đang tải…</td></tr> : null}
              {!loading && items.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Không có buổi nào cần duyệt.</td></tr> : null}
              {items.map((it, index) => (
                <tr
                  key={it._id}
                  className="cursor-pointer border-t border-slate-100 hover:bg-violet-50/40"
                  onClick={openRow(it._id)}
                  onAuxClick={(e) => { if (e.button === 1) openRow(it._id)(e); }}
                >
                  <td className="px-4 py-3 text-xs font-bold tabular-nums text-slate-500">{(page - 1) * PAGE_SIZE + index + 1}</td>
                  <td className="px-4 py-3">
                    <Link
                      to={`/moderator/session-reviews/${it._id}`}
                      className="font-medium text-[#6E35E8] hover:underline"
                      onClick={(e) => e.stopPropagation()}
                      onAuxClick={(e) => e.stopPropagation()}
                    >
                      {it.session?.inferredRole || it.session?.roleCategory || "Buổi phỏng vấn AI"}
                    </Link>
                    {it.session?.tier ? <span className="ml-2 text-xs font-semibold uppercase text-slate-500">{it.session.tier}</span> : null}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-700">
                    {it.session?.scoredQuestionCount ?? "–"}
                    {it.session?.companyQuestionCount ? <span className="ml-1 text-xs text-slate-500">({it.session.companyQuestionCount} câu doanh nghiệp)</span> : null}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {SESSION_REVIEW_STATUS[it.status] ?? it.status}
                    {it.assignee?.name && it.status === "in_review" ? <span className="block text-xs text-slate-500">{it.assignee.name}</span> : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    <span className="block">{formatDateTime(it.session?.completedAt ?? it.createdAt)}</span>
                    {it.status !== "resolved" ? (
                      <span className="mt-0.5 block font-semibold text-slate-700">Đã chờ {formatWaiting(it.createdAt)}</span>
                    ) : null}
                  </td>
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
