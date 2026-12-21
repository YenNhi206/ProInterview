import { useState, useEffect, useCallback, useMemo } from "react";
import { CheckCircle2, XCircle, Building2, Briefcase, RefreshCw, Search, PencilLine } from "lucide-react";
import { companyApi } from "../../api/companyApi.js";
import { tryApi, toastApiError, toastApiSuccess } from "../../utils/shared/apiToast.js";
import { useRoleCategories } from "../../hooks/useRoleCategories.js";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { ACTION_BTN } from "../../utils/shared/actionButtons.js";
import { WorkspaceModal } from "../../components/layout/WorkspaceModal.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { competenciesApi } from "../../api/competenciesApi.js";
import { competencyLabel, formatDateTime } from "../../utils/moderator/moderationLabels.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { btnGhost, card, inputClass } from "./questionBank/shared.jsx";

/**
 * CO-16: Platform Moderator duyệt tầng hai câu hỏi doanh nghiệp (`pending_platform_review` → `approved` | `rejected`).
 * Tách khỏi trang ngân hàng câu chung `/moderator/questions`. Chỉ câu đã duyệt ở đây mới vào phỏng vấn.
 */
const STATUS_TABS = [
  { id: "pending_platform_review", label: "Chờ duyệt", dot: "bg-amber-500" },
  { id: "approved", label: "Đã duyệt", dot: "bg-emerald-500" },
  { id: "rejected", label: "Bị từ chối", dot: "bg-rose-500" },
];
const PAGE_SIZE = 20;

export function ModeratorCompanyQuestions() {
  const { labelOf, roleCategories } = useRoleCategories();
  const [companyFilter, setCompanyFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [competencyFilter, setCompetencyFilter] = useState("all");
  const [companies, setCompanies] = useState([]);
  const [competencies, setCompetencies] = useState([]);
  const [activeTab, setActiveTab] = useState("pending_platform_review");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [questions, setQuestions] = useState([]);
  const [counts, setCounts] = useState({});
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  // { ids: string[] } khi đang mở hộp nhập lý do từ chối
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");

  const isPendingTab = activeTab === "pending_platform_review";

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(
      () =>
        companyApi.listModeratorCompanyQuestions({
          status: activeTab,
          q: query,
          companyId: companyFilter === "all" ? "" : companyFilter,
          roleCategory: roleFilter === "all" ? "" : roleFilter,
          competencyId: competencyFilter === "all" ? "" : competencyFilter,
          page,
          limit: PAGE_SIZE,
        }),
      { fallback: "Không thể tải danh sách câu hỏi doanh nghiệp." },
    );
    if (res.success) {
      setQuestions(res.questions || []);
      setCounts(res.counts || {});
      if (Array.isArray(res.companies)) setCompanies(res.companies);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotal(res.pagination?.total ?? null);
    }
    setSelected(new Set());
    setLoading(false);
  }, [activeTab, query, page, companyFilter, roleFilter, competencyFilter]);

  useEffect(() => {
    competenciesApi
      .getFramework()
      .then((res) => setCompetencies((res?.framework?.competencies || []).filter((c) => !c.deprecated)))
      .catch(() => setCompetencies([]));
  }, []);

  const companyOptions = useMemo(
    () => [{ id: "all", label: "Tất cả" }, ...companies.map((c) => ({ id: String(c._id), label: c.name }))],
    [companies],
  );
  const roleOptions = useMemo(
    () => [{ id: "all", label: "Tất cả" }, ...roleCategories.map((r) => ({ id: r.key, label: r.nameVi }))],
    [roleCategories],
  );
  const competencyOptions = useMemo(
    () => [{ id: "all", label: "Tất cả" }, ...competencies.map((c) => ({ id: c.key, label: c.nameVi }))],
    [competencies],
  );
  const pickFilter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };
  const filtersActive = search !== "" || companyFilter !== "all" || roleFilter !== "all" || competencyFilter !== "all";
  const resetFilters = () => {
    setSearch("");
    setCompanyFilter("all");
    setRoleFilter("all");
    setCompetencyFilter("all");
    setPage(1);
  };

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const changeTab = (id) => {
    setActiveTab(id);
    setPage(1);
  };

  // Gõ tìm kiếm → đợi 300ms rồi mới lọc (như trang Ngân hàng câu hỏi).
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = search.trim();
      if (next !== query) {
        setPage(1);
        setQuery(next);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search, query]);

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected = questions.length > 0 && questions.every((q) => selected.has(q._id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(questions.map((q) => q._id)));

  /** Phiên bản (updatedAt) các câu đang xem: công ty sửa câu trong lúc đang duyệt thì server bỏ qua câu đó. */
  const versionsOf = (ids) =>
    Object.fromEntries(ids.map((id) => [id, questions.find((q) => q._id === id)?.updatedAt]).filter(([, v]) => v));

  /** Báo câu công ty vừa sửa (không được duyệt / từ chối) và tải lại để đọc bản mới. */
  const reportChanged = (res) => {
    if (res?.changed?.length) {
      toastApiError(`${res.changed.length} câu vừa được doanh nghiệp sửa nên chưa xử lý. Đọc bản mới rồi duyệt lại.`);
    }
  };

  const approve = async (ids) => {
    if (ids.length === 0) return;
    if (ids.length > 1 && !(await confirmDialog({
      title: "Duyệt câu hỏi?",
      message: `Duyệt ${ids.length} câu hỏi? Câu được duyệt sẽ dùng trong phỏng vấn.`,
      confirmLabel: "Duyệt",
    }))) return;
    setProcessing(true);
    const res =
      ids.length === 1
        ? await tryApi(() => companyApi.approveModeratorCompanyQuestion(ids[0], "", versionsOf(ids)[ids[0]]), {
            fallback: "Không thể duyệt câu hỏi.",
            successMessage: "Đã duyệt câu hỏi.",
          })
        : await tryApi(() => companyApi.bulkModeratorCompanyQuestions("approve", ids, "", versionsOf(ids)), {
            fallback: "Không thể duyệt hàng loạt.",
          });
    setProcessing(false);
    if (res.success && ids.length > 1) toastApiSuccess(`Đã duyệt ${res.updated} câu hỏi.`);
    reportChanged(res);
    fetchQuestions();
  };

  const openReject = (ids) => {
    if (ids.length === 0) return;
    setRejectTarget({ ids });
    setRejectReason("");
  };

  const confirmReject = async (e) => {
    e.preventDefault();
    const reason = rejectReason.trim();
    if (!reason || !rejectTarget) return;
    const { ids } = rejectTarget;
    setProcessing(true);
    const res =
      ids.length === 1
        ? await tryApi(() => companyApi.rejectModeratorCompanyQuestion(ids[0], reason, versionsOf(ids)[ids[0]]), {
            fallback: "Không thể từ chối câu hỏi.",
            successMessage: "Đã từ chối câu hỏi kèm lý do.",
          })
        : await tryApi(() => companyApi.bulkModeratorCompanyQuestions("reject", ids, reason, versionsOf(ids)), {
            fallback: "Không thể từ chối hàng loạt.",
          });
    setProcessing(false);
    if (res.success) {
      if (ids.length > 1) toastApiSuccess(`Đã từ chối ${res.updated} câu hỏi.`);
      setRejectTarget(null);
    }
    reportChanged(res);
    fetchQuestions();
  };

  const selectedIds = [...selected];
  const colCount = isPendingTab ? 6 : 5;

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Duyệt câu hỏi doanh nghiệp"
        subtitle="Câu hỏi doanh nghiệp đã duyệt phía công ty cần Platform Moderator duyệt lần hai trước khi dùng trong phỏng vấn AI. Ngân hàng câu chung nằm ở trang “Ngân hàng câu hỏi”."
        actions={(
          <button type="button" className={btnGhost} onClick={fetchQuestions}>
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Làm mới
          </button>
        )}
      />

      <div className={`${card} p-1.5`}>
        <div role="tablist" aria-label="Trạng thái câu hỏi" className="flex flex-wrap gap-1">
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const n = counts[tab.id] ?? 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => changeTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${active ? "bg-[#6E35E8] text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {tab.label}
                <span className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${active ? "bg-white/20 text-white" : tab.id === "pending_platform_review" && n > 0 ? "bg-amber-500/10 text-amber-800" : "bg-slate-500/10 text-slate-600"}`}>{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AdminListFilterBar
        countText={total !== null ? `${total} câu` : ""}
        showReset={filtersActive}
        onReset={resetFilters}
      >
        <div className="flex min-w-[16rem] flex-col gap-1">
          <label htmlFor="mcq-search" className="text-[10px] font-black uppercase tracking-widest text-slate-500">Tìm nội dung</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              id="mcq-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nhập từ khoá…"
              maxLength={100}
              className={`${inputClass} h-[42px] pl-9`}
            />
          </div>
        </div>
        <AdminFilterSelect id="mcq-company" label="Doanh nghiệp" value={companyFilter} options={companyOptions} onChange={pickFilter(setCompanyFilter)} />
        <AdminFilterSelect id="mcq-role" label="Vị trí" value={roleFilter} options={roleOptions} onChange={pickFilter(setRoleFilter)} />
        <AdminFilterSelect id="mcq-competency" label="Năng lực" value={competencyFilter} options={competencyOptions} onChange={pickFilter(setCompetencyFilter)} />
      </AdminListFilterBar>

      {isPendingTab && selectedIds.length > 0 && (
        <div className={`${card} flex flex-wrap items-center gap-2 p-3`}>
          <span className="text-sm font-semibold text-slate-700">Đã chọn {selectedIds.length} câu</span>
          <button
            type="button"
            disabled={processing}
            onClick={() => approve(selectedIds)}
            data-button-surface="none" className={`ml-auto ${ACTION_BTN.sm} ${ACTION_BTN.primary}`}
          >
            <CheckCircle2 size={13} /> Duyệt đã chọn
          </button>
          <button
            type="button"
            disabled={processing}
            onClick={() => openReject(selectedIds)}
            data-button-surface="none" className={`${ACTION_BTN.sm} ${ACTION_BTN.danger}`}
          >
            <XCircle size={13} /> Từ chối đã chọn
          </button>
          <button type="button" className={btnGhost} onClick={() => setSelected(new Set())}>Bỏ chọn</button>
        </div>
      )}

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-black uppercase tracking-widest text-slate-500">
              <tr>
                {isPendingTab && (
                  <th className="w-10 px-4 py-3">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Chọn tất cả" />
                  </th>
                )}
                <th className="px-4 py-3">Câu hỏi</th>
                <th className="px-4 py-3">Doanh nghiệp &amp; Job</th>
                <th className="px-4 py-3">Vị trí &amp; Năng lực</th>
                <th className="px-4 py-3">{isPendingTab ? "Gửi lúc" : "Duyệt lúc"}</th>
                <th className="px-4 py-3 text-right">{isPendingTab ? "Thao tác" : "Ghi chú"}</th>
              </tr>
            </thead>
            <tbody className="text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={colCount} className="px-4 py-8 text-center text-slate-500">
                    <div className="sticky left-0 w-[min(100%,calc(100vw-4rem))]">
                      Đang tải danh sách câu hỏi...
                    </div>
                  </td>
                </tr>
              ) : questions.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="px-4 py-8 text-center text-slate-500">
                    <div className="sticky left-0 w-[min(100%,calc(100vw-4rem))]">
                      Không có câu hỏi nào trong mục này.
                    </div>
                  </td>
                </tr>
              ) : (
                questions.map((q) => (
                  <tr key={q._id} className={`border-t border-slate-100 align-top hover:bg-violet-50/40 ${selected.has(q._id) ? "bg-violet-50/70" : ""}`}>
                    {isPendingTab && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(q._id)}
                          onChange={() => toggle(q._id)}
                          aria-label="Chọn câu hỏi"
                        />
                      </td>
                    )}
                    <td className="max-w-md px-4 py-3">
                      <p className="font-medium leading-relaxed text-slate-900">{q.text}</p>
                      {q.lastEdit?.previousQuestion && q.lastEdit.previousQuestion !== q.text && (
                        <p className="mt-1.5 flex items-start gap-1 text-[11px] text-slate-400">
                          <PencilLine size={11} className="mt-0.5 shrink-0" />
                          <span>
                            Đã sửa từ: <span className="italic">{q.lastEdit.previousQuestion}</span>
                          </span>
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                        <Building2 size={14} className="shrink-0 text-violet-500" />
                        {q.company?.name || "Công ty đối tác"}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <Briefcase size={12} className="shrink-0" />
                        {q.jobPost?.title || "Dùng chung theo vị trí"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{labelOf(q.roleCategory)}</p>
                      <p className="mt-1 text-xs text-slate-500">{q.competencyId ? competencyLabel(q.competencyId) : "Chưa gắn năng lực"}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                      {formatDateTime(isPendingTab ? q.updatedAt : q.review?.at || q.updatedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isPendingTab ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={processing}
                            onClick={() => approve([q._id])}
                            data-button-surface="none" className={`${ACTION_BTN.sm} ${ACTION_BTN.primary}`}
                          >
                            <CheckCircle2 size={13} />
                            <span>Duyệt</span>
                          </button>
                          <button
                            type="button"
                            disabled={processing}
                            onClick={() => openReject([q._id])}
                            data-button-surface="none" className={`${ACTION_BTN.sm} ${ACTION_BTN.danger}`}
                          >
                            <XCircle size={13} />
                            <span>Từ chối</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">{q.review?.note || q.moderation?.reason || "—"}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>Trang {page}/{totalPages}</span>
            <div className="flex gap-2">
              <button type="button" className={btnGhost} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Trước</button>
              <button type="button" className={btnGhost} disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>Sau</button>
            </div>
          </div>
        ) : null}
      </div>

      {rejectTarget && (
        <WorkspaceModal>
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] overflow-y-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 className="mb-1 text-lg font-black text-slate-900">
              Từ chối {rejectTarget.ids.length > 1 ? `${rejectTarget.ids.length} câu hỏi` : "câu hỏi"}
            </h2>
            <p className="mb-4 text-xs text-slate-500">Lý do được gửi lại cho doanh nghiệp để chỉnh sửa.</p>
            <form onSubmit={confirmReject} className="space-y-4">
              <div>
                <label htmlFor="company-question-reject-reason" className="mb-1 block text-xs font-bold text-slate-700">
                  Lý do từ chối *
                </label>
                <textarea
                  id="company-question-reject-reason"
                  required
                  rows={4}
                  maxLength={500}
                  placeholder="Ví dụ: Câu hỏi hỏi về tuổi / tình trạng hôn nhân, không phù hợp chuẩn tuyển dụng..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs font-medium focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  data-button-surface="none" className={`${ACTION_BTN.md} ${ACTION_BTN.secondary}`}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={processing || !rejectReason.trim()}
                  data-button-surface="none" className={`${ACTION_BTN.md} ${ACTION_BTN.danger}`}
                >
                  {processing ? "Đang xử lý..." : "Xác nhận từ chối"}
                </button>
              </div>
            </form>
          </div>
        </div>
        </WorkspaceModal>
      )}
    </div>
  );
}
