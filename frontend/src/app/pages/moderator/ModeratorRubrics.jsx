import { useState, useEffect, useCallback } from "react";
import {
  CheckCircle2,
  XCircle,
  Building2,
  Eye,
  RefreshCw,
  AlertCircle,
  Sliders,
  Sparkles,
  Loader2,
} from "lucide-react";
import { companyApi } from "../../api/companyApi.js";
import { competenciesApi } from "../../api/competenciesApi.js";
import { toastApiError, toastApiSuccess } from "../../utils/shared/apiToast.js";
import { flagLabel, groupReviewFlags, reviewBadgeText, reviewStatusText } from "../../utils/moderator/rubricReview.js";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { ACTION_BTN } from "../../utils/shared/actionButtons.js";
import { WorkspaceModal } from "../../components/layout/WorkspaceModal.jsx";
import { useRoleCategories } from "../../hooks/useRoleCategories.js";
import { formatDateTime } from "../../utils/moderator/moderationLabels.js";
import { ModeratorPageHeader } from "./ModeratorPageHeader.jsx";
import { btnGhost, card } from "./questionBank/shared.jsx";

const STATUS_TABS = [
  { id: "pending_review", label: "Chờ duyệt" },
  { id: "approved", label: "Đã duyệt" },
  { id: "rejected", label: "Bị từ chối" },
  { id: "archived", label: "Đã lưu trữ" },
];

export function ModeratorRubrics() {
  const { labelOf } = useRoleCategories();
  const [activeTab, setActiveTab] = useState("pending_review");
  const [rubrics, setRubrics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRubric, setSelectedRubric] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectComment, setRejectComment] = useState("");
  const [processing, setProcessing] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [competencyNames, setCompetencyNames] = useState({});

  // Tên tiếng Việt của năng lực (LP-01) để hiện cạnh shrmKey và key AI gợi ý.
  useEffect(() => {
    competenciesApi.getFramework().then((res) => {
      if (!res.success) return;
      setCompetencyNames(Object.fromEntries((res.framework?.competencies || []).map((c) => [c.key, c.nameVi])));
    });
  }, []);

  const replaceRubric = (id, patch) => {
    setRubrics((list) => list.map((r) => (r._id === id ? { ...r, ...patch } : r)));
    setSelectedRubric((cur) => (cur?._id === id ? { ...cur, ...patch } : cur));
  };

  // CO-09: AI chạy nền khi công ty gửi duyệt. Đang chạy thì tải lại chi tiết; chưa có / muốn chạy lại thì gọi ai-review.
  const runAiReview = async (rubric, { force = false } = {}) => {
    setReviewing(true);
    const res = rubric.aiReview?.status === "pending" && !force
      ? await companyApi.getModeratorRubric(rubric._id)
      : await companyApi.reviewModeratorRubric(rubric._id, force);
    setReviewing(false);
    if (!res.success) {
      toastApiError(res.error, "AI chưa kiểm tra được rubric.");
      return;
    }
    replaceRubric(rubric._id, { aiReview: res.aiReview ?? res.rubric?.aiReview });
  };

  const openDetail = (rubric) => {
    setSelectedRubric(rubric);
    setShowDetailModal(true);
    // Rubric gửi trước khi có CO-09 chưa có kết quả: chạy một lần khi mở.
    if (activeTab === "pending_review" && !rubric.aiReview?.status) runAiReview(rubric);
  };

  const fetchRubrics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await companyApi.listModeratorRubrics({ status: activeTab });
      if (res.success) {
        setRubrics(res.rubrics || []);
      }
    } catch (err) {
      toastApiError(err, "Không thể tải danh sách rubric.");
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchRubrics();
  }, [fetchRubrics]);

  const handleApprove = async (rubric) => {
    if (!(await confirmDialog({
      title: "Phê duyệt rubric?",
      message: `Rubric "${rubric.title}" sẽ được phê duyệt.`,
      confirmLabel: "Phê duyệt",
    }))) return;
    setProcessing(true);
    try {
      const res = await companyApi.approveModeratorRubric(rubric._id);
      if (res.success) {
        toastApiSuccess("Đã phê duyệt rubric thành công!");
        setShowDetailModal(false);
        fetchRubrics();
      }
    } catch (err) {
      toastApiError(err, "Không thể phê duyệt rubric.");
    } finally {
      setProcessing(false);
    }
  };

  const handleOpenReject = (rubric) => {
    setSelectedRubric(rubric);
    setRejectComment("");
    setShowRejectModal(true);
  };

  const handleRejectConfirm = async (e) => {
    e.preventDefault();
    if (!rejectComment.trim() || !selectedRubric) return;
    setProcessing(true);
    try {
      const res = await companyApi.rejectModeratorRubric(selectedRubric._id, rejectComment);
      if (res.success) {
        toastApiSuccess("Đã từ chối rubric kèm ghi chú.");
        setShowRejectModal(false);
        setShowDetailModal(false);
        fetchRubrics();
      }
    } catch (err) {
      toastApiError(err, "Không thể từ chối rubric.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      <ModeratorPageHeader
        title="Duyệt Khung năng lực & Rubric công ty"
        subtitle="Kiểm định chất lượng các bộ tiêu chí phỏng vấn theo khung SHRM/DDI trước khi áp dụng cho ứng viên luyện tập theo Job."
        actions={(
          <button type="button" className={btnGhost} onClick={fetchRubrics}>
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Làm mới
          </button>
        )}
      />

      <div className={`${card} p-1.5`}>
        <div role="tablist" aria-label="Trạng thái rubric" className="flex flex-wrap gap-1">
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${active ? "bg-[#6E35E8] text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {tab.label}
                {active && !loading ? (
                  <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[11px] tabular-nums text-white">{rubrics.length}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-black uppercase tracking-widest text-slate-500">
              <tr>
                <th className="px-4 py-3">Doanh nghiệp</th>
                <th className="px-4 py-3">Tiêu đề Rubric</th>
                <th className="px-4 py-3">Vị trí &amp; Phiên bản</th>
                <th className="px-4 py-3">Số tiêu chí</th>
                <th className="px-4 py-3">Cập nhật</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Đang tải danh sách rubric…
                  </td>
                </tr>
              ) : rubrics.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Không có rubric nào trong mục này.
                  </td>
                </tr>
              ) : (
                rubrics.map((rubric) => (
                  <tr key={rubric._id} className="border-t border-slate-100 align-top hover:bg-violet-50/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-700">
                          <Building2 size={16} />
                        </div>
                        <span className="font-semibold text-slate-900">{rubric.companyId?.name || "Công ty đối tác"}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{rubric.title}</p>
                      {rubric.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{rubric.description}</p>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{labelOf(rubric.roleCategory)}</p>
                      <p className="mt-1 text-xs text-slate-500">Phiên bản {rubric.version}</p>
                    </td>

                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <Sliders size={14} className="text-violet-500" />
                        {rubric.criteria?.length || 0} tiêu chí
                      </span>
                      <ReviewBadge aiReview={rubric.aiReview} />
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                      {formatDateTime(rubric.updatedAt)}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          data-button-surface="none"
                          onClick={() => openDetail(rubric)}
                          className={`${ACTION_BTN.sm} ${ACTION_BTN.secondary}`}
                        >
                          <Eye size={13} />
                          <span>Chi tiết</span>
                        </button>

                        {activeTab === "pending_review" && (
                          <>
                            <button
                              type="button"
                              data-button-surface="none"
                              onClick={() => handleApprove(rubric)}
                              disabled={processing}
                              className={`${ACTION_BTN.sm} ${ACTION_BTN.primary}`}
                            >
                              <CheckCircle2 size={13} />
                              <span>Duyệt</span>
                            </button>

                            <button
                              type="button"
                              data-button-surface="none"
                              onClick={() => handleOpenReject(rubric)}
                              disabled={processing}
                              className={`${ACTION_BTN.sm} ${ACTION_BTN.danger}`}
                            >
                              <XCircle size={13} />
                              <span>Từ chối</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal xem chi tiết rubric (CO-15) */}
      {showDetailModal && selectedRubric && (
        <WorkspaceModal>
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="border-b border-slate-100 pb-4 mb-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-violet-600">
                    {selectedRubric.companyId?.name} • v{selectedRubric.version}
                  </span>
                  <h2 className="text-xl font-black text-slate-900">{selectedRubric.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Vị trí: {labelOf(selectedRubric.roleCategory)}</p>
                </div>

                <div className="text-right">
                  <span className="rounded-full bg-violet-500/10 px-3 py-1 text-xs font-bold text-violet-700">
                    Tổng 100% trọng số
                  </span>
                </div>
              </div>
            </div>

            {/* Danh sách tiêu chí */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 custom-scrollbar">
              <AiReviewPanel
                rubric={selectedRubric}
                names={competencyNames}
                reviewing={reviewing}
                onRun={(force) => runAiReview(selectedRubric, { force })}
              />
              {selectedRubric.criteria?.map((crit, idx) => (
                <div key={idx} className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="font-bold text-slate-900 text-sm">
                      {idx + 1}. {crit.name}
                    </h3>
                    <span className="rounded-lg bg-violet-600/10 px-2.5 py-0.5 font-mono text-xs font-extrabold text-violet-700">
                      {crit.weight}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Năng lực: {competencyNames[crit.shrmKey] || crit.shrmKey}
                    {competencyNames[crit.shrmKey] ? <span className="font-mono text-[11px] text-slate-400"> ({crit.shrmKey})</span> : null}
                    {" · "}{crit.questionIds?.length || 0} câu hỏi áp dụng
                  </p>
                  <FlagList
                    flags={groupReviewFlags(selectedRubric.aiReview, selectedRubric.criteria.length).byCriterion[idx]}
                    names={competencyNames}
                  />
                  {crit.description && (
                    <p className="mt-2 text-xs text-slate-700 leading-relaxed">{crit.description}</p>
                  )}
                  {/* CO-14: mô tả thang 0–5 — căn cứ chính để Platform Moderator thẩm định rubric. */}
                  <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {["0", "1", "2", "3", "4", "5"].map((level) => (
                      <div key={level} className="rounded-lg border border-slate-200/80 bg-white p-2 text-[11px]">
                        <span className="font-bold text-violet-700">Mức {level}: </span>
                        <span className="text-slate-700">{crit.levels?.[level] || "Chưa có mô tả"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Footer actions */}
            <div className="border-t border-slate-100 pt-4 mt-4 flex items-center justify-between">
              <button
                type="button"
                data-button-surface="none"
                onClick={() => setShowDetailModal(false)}
                className={`${ACTION_BTN.md} ${ACTION_BTN.secondary}`}
              >
                Đóng
              </button>

              {activeTab === "pending_review" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-button-surface="none"
                    onClick={() => handleOpenReject(selectedRubric)}
                    className={`${ACTION_BTN.md} ${ACTION_BTN.danger}`}
                  >
                    Từ chối
                  </button>
                  <button
                    type="button"
                    data-button-surface="none"
                    onClick={() => handleApprove(selectedRubric)}
                    className={`${ACTION_BTN.md} ${ACTION_BTN.primary}`}
                  >
                    Phê duyệt Rubric
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        </WorkspaceModal>
      )}

      {/* Modal nhập lý do từ chối */}
      {showRejectModal && selectedRubric && (
        <WorkspaceModal>
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-black text-slate-900 mb-1">Từ chối Rubric</h2>
            <p className="text-xs text-slate-500 mb-4">
              Nhập lý do hoặc hướng dẫn chỉnh sửa để gửi lại cho đối tác doanh nghiệp.
            </p>

            <form onSubmit={handleRejectConfirm} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Lý do từ chối *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Ví dụ: Tiêu chí 2 mô tả còn chung chung, cần bổ sung rõ các mức thang điểm theo chuẩn..."
                  value={rejectComment}
                  onChange={(e) => setRejectComment(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs font-medium focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  data-button-surface="none"
                  onClick={() => setShowRejectModal(false)}
                  className={`${ACTION_BTN.md} ${ACTION_BTN.secondary}`}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  data-button-surface="none"
                  disabled={processing}
                  className={`${ACTION_BTN.md} ${ACTION_BTN.danger}`}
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

const FLAG_TONE = {
  critical: "border-rose-200 bg-rose-50 text-rose-800",
  warning: "border-amber-500/30 bg-amber-500/10 text-amber-800",
  info: "border-slate-200 bg-white text-slate-600",
};

/** CO-09: số cảnh báo AI ở cột danh sách. */
function ReviewBadge({ aiReview }) {
  const text = reviewBadgeText(aiReview);
  if (!text) return null;
  const { counts, total } = groupReviewFlags(aiReview);
  const tone = !total ? "text-emerald-700" : counts.critical ? "text-rose-700" : "text-amber-700";
  return (
    <span className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${tone}`}>
      {total ? <AlertCircle size={12} /> : <CheckCircle2 size={12} />}
      {text}
    </span>
  );
}

/** CO-09: danh sách cờ (luật hoặc AI) của một tiêu chí hoặc của cả rubric. */
function FlagList({ flags, names }) {
  if (!flags?.length) return null;
  return (
    <ul className="mt-2 space-y-1.5">
      {flags.map((f, i) => (
        <li key={`${f.code}-${i}`} className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${FLAG_TONE[f.severity] || FLAG_TONE.info}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold">{flagLabel(f.code)}</span>
            <span className="rounded bg-white/70 px-1 text-[10px] font-semibold uppercase tracking-wide">
              {f.source === "ai" ? "AI" : "Luật"}
            </span>
          </div>
          <p className="mt-0.5 leading-relaxed">{f.message}</p>
          {f.evidence && <p className="mt-0.5 italic opacity-80">&ldquo;{f.evidence}&rdquo;</p>}
          {f.suggestedShrmKey && (
            <p className="mt-0.5 font-semibold">
              Gợi ý năng lực: {names[f.suggestedShrmKey] || f.suggestedShrmKey} ({f.suggestedShrmKey})
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** CO-09: tóm tắt của AI và cảnh báo chung, nút chạy lại. Cảnh báo theo tiêu chí nằm trong từng thẻ tiêu chí. */
function AiReviewPanel({ rubric, names, reviewing, onRun }) {
  const review = rubric.aiReview;
  const { general, counts, total } = groupReviewFlags(review, rubric.criteria?.length ?? 0);
  const status = reviewStatusText(review);
  const pending = review?.status === "pending";
  return (
    <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-violet-900">
          <Sparkles size={15} /> Gợi ý kiểm định của AI
        </h3>
        <button
          type="button"
          onClick={() => onRun(review?.status === "done" || review?.status === "failed")}
          disabled={reviewing}
          className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-50"
        >
          {reviewing ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
          {pending ? "Tải lại" : review?.status ? "Chạy lại" : "Chạy kiểm tra"}
        </button>
      </div>
      {reviewing && !pending && <p className="mt-2 text-[11px] text-violet-700">AI đang đọc rubric, mất khoảng 10–20 giây…</p>}
      {status && <p className="mt-2 text-[11px] text-slate-600">{status}</p>}
      {review?.summary && <p className="mt-2 text-xs leading-relaxed text-slate-800">{review.summary}</p>}
      {review?.status && !pending && (
        <p className="mt-2 text-[11px] font-semibold text-slate-600">
          {total
            ? `${counts.critical} nghiêm trọng · ${counts.warning} cảnh báo · ${counts.info} lưu ý — xem trong từng tiêu chí bên dưới.`
            : "Không phát hiện vấn đề về map năng lực SHRM hay mô tả thang."}
        </p>
      )}
      <FlagList flags={general} names={names} />
      <p className="mt-2 text-[10px] text-slate-400">AI chỉ gợi ý; quyết định duyệt hay từ chối thuộc về bạn.</p>
    </section>
  );
}
