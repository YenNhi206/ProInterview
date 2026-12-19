import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { AlarmClock, Ban, CheckCircle2, Clock, Route, Search, Send, Undo2, User } from "lucide-react";
import { motion } from "motion/react";
import { tryApi } from "../../utils/shared/apiToast.js";
import { adminApi } from "../../api/adminApi.js";
import { AdminSepayOverrideAction } from "../../components/admin/AdminSepayOverrideAction.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { ACTION_BTN } from "../../utils/shared/actionButtons.js";
import { RefreshIconButton } from "../../components/shared/RefreshIconButton.jsx";

/**
 * LP-11: đối soát chuyển khoản lộ trình học (trả trọn gói, Payment `learning_path`).
 * API: GET /api/admin/payments/learning-path-transfers?status=open|paid|refund,
 *      PATCH /api/admin/payments/:id/confirm-learning-path-transfer.
 * - Chờ xác nhận: khoản SePay không tự khớp được, gồm mã còn hạn và mã đã hết hạn mà tiền về muộn (một tab, nhãn
 *   trên từng dòng). Ứng viên đã báo «Đã chuyển» thì xác nhận thường; còn lại xác nhận ngoại lệ kèm lý do đối soát.
 * - LP-15: tab «Đã nhận» có nút hủy lộ trình đang học (hoàn T − phần các buổi đã học); tab «Hủy & hoàn tiền»
 *   để xác nhận đã chuyển khoản hoàn (POST /api/admin/learning-paths/:id/cancel,
 *   PATCH /api/admin/payments/:id/confirm-learning-path-refund).
 * - Tab «Cần xử lý» (GET /api/admin/learning-paths/attention): mentee xin dừng lộ trình (hủy hoặc từ chối), khiếu nại
 *   buổi bổ sung (miễn phí hoặc giữ đề xuất), lộ trình kẹt vì mentor không ghi kết quả / không đề xuất buổi bổ sung.
 */

const TABS = [
  { id: "attention", label: "Cần xử lý" },
  { id: "open", label: "Chờ xác nhận" },
  { id: "paid", label: "Đã nhận" },
  { id: "refund", label: "Hủy & hoàn tiền" },
];

const STATUS_PILL = {
  pending: { label: "Chờ chuyển khoản", icon: Clock, tone: "border-violet-200 bg-violet-50 text-violet-800" },
  submitted: { label: "Ứng viên đã báo chuyển", icon: Send, tone: "border-violet-200 bg-violet-50 text-violet-800" },
  expired: { label: "Mã đã hết hạn", icon: AlarmClock, tone: "border-rose-200 bg-rose-50 text-rose-800" },
  paid: { label: "Đã nhận", icon: CheckCircle2, tone: "border-lime-200 bg-lime-50 text-lime-800" },
  refund_pending: { label: "Chờ hoàn tiền", icon: Undo2, tone: "border-violet-200 bg-violet-50 text-violet-800" },
  partial_refund: { label: "Đã hoàn một phần", icon: Undo2, tone: "border-slate-200 bg-slate-50 text-slate-700" },
  refunded: { label: "Đã hoàn toàn bộ", icon: Undo2, tone: "border-slate-200 bg-slate-50 text-slate-700" },
};

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

const thCell = "px-4 py-4 text-[10px] font-black uppercase tracking-widest text-slate-500 sm:px-5 sm:py-5 lg:px-6";
const tdCell = "px-4 py-4 sm:px-5 sm:py-5 lg:px-6";

export function AdminLearningPathPayments() {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => (TABS.some((t) => t.id === searchParams.get("tab")) ? searchParams.get("tab") : "open"));
  const [attention, setAttention] = useState([]);
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({ paidCount: 0, paidTotalAmount: 0, pendingCount: 0, submittedCount: 0 });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  // LP-15: hộp hủy lộ trình / xác nhận đã hoàn tiền đang mở cho dòng nào
  const [cancelRow, setCancelRow] = useState(null);
  const [refundRow, setRefundRow] = useState(null);

  const load = useCallback(async (tab) => {
    setLoading(true);
    // Số việc cần xử lý luôn tải lại để hiện trên nhãn tab.
    const attentionRes = await tryApi(() => adminApi.getLearningPathAttention(), { fallback: "Không tải được việc cần xử lý." });
    if (attentionRes.success) setAttention(attentionRes.items || []);
    if (tab === "attention") {
      setLoading(false);
      return;
    }
    const res = await tryApi(() => adminApi.getLearningPathTransfers(tab), {
      fallback: "Không tải được danh sách chuyển khoản lộ trình.",
    });
    if (res.success) {
      setRows(res.payments || []);
      setStats(res.stats || { paidCount: 0, paidTotalAmount: 0, pendingCount: 0, submittedCount: 0 });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load(activeTab);
  }, [activeTab, load]);

  const confirmRow = async (row, body) => {
    setBusyId(row.paymentId);
    // Gửi kèm số tiền của giao dịch: backend từ chối nếu lệch giá lộ trình.
    const res = await tryApi(
      () => adminApi.confirmLearningPathTransfer(row.paymentId, { ...body, amount: row.amount }),
      { fallback: "Không xác nhận được thanh toán lộ trình.", successMessage: "Đã xác nhận thanh toán, lộ trình đã kích hoạt." },
    );
    setBusyId("");
    if (res.success) await load(activeTab);
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.candidate?.name, r.candidate?.email, r.mentor?.name, r.orderRef]
        .some((v) => String(v || "").toLowerCase().includes(q)),
    );
  }, [rows, searchTerm]);

  const totalShown = useMemo(() => rows.reduce((s, r) => s + Number(r.amount || 0), 0), [rows]);

  return (
    <div className="min-w-0 max-w-full space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 sm:space-y-8">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex min-w-0 flex-col justify-between gap-4 lg:flex-row lg:items-start lg:gap-6"
      >
        <div className="min-w-0 flex-1">
          <h2 className="font-headline text-3xl font-black uppercase tracking-tighter text-white [html[data-workspace-theme=light]_&]:text-slate-900">
            <span className="admin-title-accent text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">Lộ trình</span> học
          </h2>
          <p className="mt-1 text-sm text-slate-400 [html[data-workspace-theme=light]_&]:text-slate-500">
            Ứng viên trả trọn gói bằng chuyển khoản. SePay tự xác nhận khi đúng mã PI và đúng số tiền; trang này dùng khi
            SePay không khớp.
          </p>
        </div>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto sm:justify-end">
          <RefreshIconButton onClick={() => void load(activeTab)} loading={loading} />
          <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
            <Search className="absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm ứng viên, mentor, mã PI…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white py-3 pl-12 pr-6 text-sm text-slate-900 outline-none transition-all focus:border-violet-400"
            />
          </div>
        </div>
      </motion.div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-violet-200 bg-violet-50/80 p-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-violet-900">Đang chờ chuyển khoản</p>
          <p className="mt-1 text-2xl font-black text-violet-950">{stats.pendingCount}</p>
        </div>
        <div className="rounded-2xl border border-violet-200 bg-violet-50/80 p-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-violet-900">Ứng viên đã báo chuyển</p>
          <p className="mt-1 text-2xl font-black text-violet-950">{stats.submittedCount}</p>
        </div>
        <div className="rounded-2xl border border-lime-200 bg-lime-50/80 p-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-lime-900">Đã nhận</p>
          <p className="mt-1 text-2xl font-black text-lime-950">{stats.paidCount}</p>
          <p className="mt-1 text-sm font-semibold text-lime-900">{formatVnd(stats.paidTotalAmount)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-wide transition ${
                activeTab === tab.id
                  ? "border-violet-300 bg-violet-100 text-violet-700"
                  : "border-slate-300 bg-white text-slate-700 hover:border-violet-300 hover:text-violet-700"
              }`}
            >
              {tab.label}
              {tab.id === "attention" && attention.length > 0 && (
                <span className="ml-1.5 rounded-full bg-[#dc2626] px-1.5 py-0.5 text-[10px] text-white">{attention.length}</span>
              )}
            </button>
          ))}
        </div>
        {activeTab !== "attention" && (
          <p className="text-xs font-semibold text-slate-500">
            {rows.length} giao dịch · {formatVnd(totalShown)}
          </p>
        )}
      </div>

      {activeTab === "attention" ? (
        <AttentionList
          items={attention}
          loading={loading}
          searchTerm={searchTerm}
          onCancel={(item) => setCancelRow({ ...item, amount: item.totalAmount, defaultReason: item.kind === "cancel_request" ? `Mentee xin dừng: ${item.reason}` : "" })}
          onChanged={() => load("attention")}
        />
      ) : (<>


      <div className="glass-card min-w-0 max-w-full overflow-hidden border-slate-200/90 [&:hover]:transform-none">
        <div className="max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[760px] table-fixed border-collapse text-left">
            <colgroup>
              <col className="w-[24%]" />
              <col className="w-[20%]" />
              <col className="w-[22%]" />
              <col className="w-[14%]" />
              <col className="w-[20%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90">
                <th className={thCell}>Ứng viên</th>
                <th className={thCell}>Mentor</th>
                <th className={thCell}>Chuyển khoản</th>
                <th className={`${thCell} text-right`}>Số tiền</th>
                <th className={`${thCell} text-right`}>
                  {activeTab === "paid" ? "Đã nhận lúc" : activeTab === "refund" ? "Hoàn tiền" : "Thao tác"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className={`${tdCell} py-20 text-center text-[10px] font-black uppercase italic tracking-widest text-slate-500`}>
                    <div className="sticky left-0 w-[min(100%,calc(100vw-4rem))]">
                      Đang tải…
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className={`${tdCell} py-20 text-center`}>
                    <div className="sticky left-0 w-[min(100%,calc(100vw-4rem))]">
                      <Route className="mx-auto mb-3 h-10 w-10 text-slate-400" />
                      <p className="text-[10px] font-black uppercase italic tracking-widest text-slate-500">
                        {rows.length === 0 ? "Không có giao dịch nào" : "Không có dòng phù hợp từ khóa tìm kiếm"}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const pill = STATUS_PILL[row.status] || STATUS_PILL.pending;
                  return (
                    <tr key={row.paymentId} className="transition-colors hover:bg-violet-50/40">
                      <td className={`${tdCell} min-w-0`}>
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
                            <User size={14} />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-black text-slate-900" title={row.candidate?.name || ""}>
                              {row.candidate?.name || "—"}
                            </p>
                            <p className="truncate text-xs text-slate-500" title={row.candidate?.email || ""}>
                              {row.candidate?.email || ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className={`${tdCell} min-w-0`}>
                        <p className="truncate font-semibold text-slate-800">{row.mentor?.name || "—"}</p>
                        <p className="truncate text-xs text-slate-500">Phiên bản lộ trình v{row.learningPath?.version ?? 1}</p>
                      </td>
                      <td className={`${tdCell} min-w-0`}>
                        <p className="font-mono text-xs font-semibold text-violet-700" title={row.orderRef}>
                          {row.orderRef || "—"}
                        </p>
                        <div className="mt-1.5">
                          <StatusPill icon={pill.icon} label={pill.label} toneClass={pill.tone} />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {row.status === "submitted"
                            ? `Báo lúc ${formatDateTime(row.submittedAt)}`
                            : row.status === "paid"
                              ? row.confirmedVia === "sepay" ? "SePay tự khớp" : `Admin xác nhận${row.forceConfirm ? " (ngoại lệ)" : ""}`
                              : row.status === "expired"
                                ? `Hết hạn ${formatDateTime(row.paymentExpiresAt)}, chỉ xác nhận khi sao kê đúng mã và số tiền`
                                : `Hạn ${formatDateTime(row.paymentExpiresAt)}`}
                        </p>
                      </td>
                      <td className={`${tdCell} whitespace-nowrap text-right font-black text-violet-700`}>
                        {Number(row.amount || 0).toLocaleString("vi-VN")}{" "}
                        <span className="text-[10px] font-medium uppercase tracking-widest text-slate-500">đ</span>
                      </td>
                      {activeTab === "paid" ? (
                        <td className={`${tdCell} whitespace-nowrap text-right`}>
                          <div className="ml-auto inline-flex items-center gap-1.5 text-lime-700">
                            <CheckCircle2 size={14} />
                            <span className="text-xs font-semibold">{formatDateTime(row.paidAt)}</span>
                          </div>
                          {row.forceNote && (
                            <p className="mt-1 truncate text-[11px] text-slate-500" title={row.forceNote}>
                              {row.forceNote}
                            </p>
                          )}
                          {row.learningPath?.status === "active" && (
                            <button
                              type="button"
                              onClick={() => setCancelRow(row)}
                              className="mt-2 inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-rose-700 hover:bg-rose-100"
                            >
                              <Ban size={12} /> Hủy lộ trình
                            </button>
                          )}
                        </td>
                      ) : activeTab === "refund" ? (
                        <td className={`${tdCell} text-right`}>
                          <p className="text-xs font-black text-violet-700">Hoàn {formatVnd(row.refundAmount)}</p>
                          {row.learningPath?.cancelReason && (
                            <p className="mt-1 truncate text-[11px] text-slate-500" title={row.learningPath.cancelReason}>
                              {row.learningPath.cancelReason}
                            </p>
                          )}
                          {row.status === "refund_pending" ? (
                            <button
                              type="button"
                              onClick={() => setRefundRow(row)}
                              className="mt-2 rounded-xl border border-lime-300 bg-lime-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-lime-800 hover:bg-lime-100"
                            >
                              Đã chuyển khoản hoàn
                            </button>
                          ) : (
                            <p className="mt-1 text-[11px] text-slate-500">
                              {formatDateTime(row.refundedAt)}
                              {row.refundTransferRef ? ` · ${row.refundTransferRef}` : ""}
                            </p>
                          )}
                        </td>
                      ) : (
                        <td className={tdCell}>
                          <div className="ml-auto flex items-center justify-end gap-2">
                            {row.status === "submitted" && (
                              <button
                                type="button"
                                disabled={busyId === row.paymentId}
                                onClick={() => void confirmRow(row, {})}
                                className="rounded-xl border border-lime-300 bg-lime-50 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-lime-800 hover:bg-lime-100 disabled:opacity-50"
                              >
                                Xác nhận
                              </button>
                            )}
                            <AdminSepayOverrideAction
                              busy={busyId === row.paymentId}
                              onConfirm={(body) => confirmRow(row, body)}
                            />
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>)}

      {cancelRow && (
        <CancelLearningPathDialog
          row={cancelRow}
          onClose={() => setCancelRow(null)}
          onDone={async () => {
            setCancelRow(null);
            await load(activeTab);
          }}
        />
      )}
      {refundRow && (
        <ConfirmRefundDialog
          row={refundRow}
          onClose={() => setRefundRow(null)}
          onDone={async () => {
            setRefundRow(null);
            await load(activeTab);
          }}
        />
      )}
    </div>
  );
}

/** LP-15: xem trước số tiền hoàn rồi hủy lộ trình (bắt buộc lý do ≥ 5 ký tự). */
function CancelLearningPathDialog({ row, onClose, onDone }) {
  const [preview, setPreview] = useState(null);
  const [reason, setReason] = useState(row.defaultReason ? row.defaultReason.slice(0, 1000) : "");
  const [saving, setSaving] = useState(false);
  const pathId = row.learningPathId;
  const reasonOk = reason.trim().length >= 5;
  /** Có buổi đang diễn ra thì backend từ chối hủy (mentor sẽ mất tiền buổi đang dạy). */
  const liveBooking = preview?.liveBookings > 0 ? preview.liveBookingTimes?.[0] : null;

  useEffect(() => {
    let alive = true;
    tryApi(() => adminApi.previewCancelLearningPath(pathId), { fallback: "Không tính được tiền hoàn." }).then((res) => {
      if (alive && res.success) setPreview(res.preview);
    });
    return () => {
      alive = false;
    };
  }, [pathId]);

  const submit = async (e) => {
    e.preventDefault();
    if (!reasonOk) return;
    setSaving(true);
    const res = await tryApi(() => adminApi.cancelLearningPath(pathId, reason.trim()), {
      fallback: "Không hủy được lộ trình.",
      successMessage: "Đã hủy lộ trình. Giao dịch chuyển sang tab «Hủy & hoàn tiền».",
    });
    setSaving(false);
    if (res.success) onDone();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <form onSubmit={submit} className="max-h-[90vh] overflow-y-auto w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div>
          <h3 className="text-lg font-black text-slate-900">Hủy lộ trình</h3>
          <p className="mt-1 text-xs text-slate-500">
            {row.candidate?.name || "Ứng viên"} · {row.mentor?.name || "Mentor"} · {formatVnd(row.amount)}
          </p>
        </div>
        {!preview ? (
          <p className="text-xs text-slate-400">Đang tính tiền hoàn…</p>
        ) : (
          <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <dt className="text-slate-600">Tổng lộ trình</dt>
            <dd className="text-right font-bold">{formatVnd(preview.totalAmount)}</dd>
            <dt className="text-slate-600">Đã học ({preview.learnedSessions} buổi), mentor giữ</dt>
            <dd className="text-right font-bold">− {formatVnd(preview.learnedShare)}</dd>
            <dt className="font-black text-slate-900">Hoàn cho ứng viên</dt>
            <dd className="text-right font-black text-violet-700">{formatVnd(preview.refundAmount)}</dd>
            {preview.openBookings > 0 && (
              <dd className="col-span-2 mt-1 text-[11px] text-rose-700">
                {preview.openBookings} buổi đã đặt lịch chưa học sẽ bị hủy, mentor được thông báo.
              </dd>
            )}
          </dl>
        )}
        {liveBooking && (
          <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            Lộ trình đang có buổi diễn ra{liveBooking.timeSlot ? ` (${liveBooking.timeSlot} ngày ${liveBooking.date})` : ""}.
            Chờ buổi kết thúc rồi hủy để mentor được tính tiền buổi này.
          </p>
        )}
        {preview?.supplementaryTransferSubmitted && (
          <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            Mentee đã báo chuyển khoản buổi bổ sung. Xác nhận giao dịch đó ở tab «Chờ xác nhận» trước khi hủy.
          </p>
        )}
        {preview?.supplementaryRefund > 0 && (
          <p className="text-xs text-slate-600">
            Hoàn thêm {formatVnd(preview.supplementaryRefund)} buổi bổ sung đã trả mà chưa học (giao dịch riêng).
          </p>
        )}
        <div>
          <label htmlFor="lp-cancel-reason" className="mb-1 block text-xs font-bold text-slate-700">
            Lý do hủy *
          </label>
          <textarea
            id="lp-cancel-reason"
            rows={3}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ví dụ: Ứng viên xin dừng vì chuyển công tác (đã xác nhận qua email hỗ trợ)."
            className="w-full rounded-xl border border-slate-200 p-3 text-xs focus:border-violet-500 focus:outline-none"
          />
          {reason && !reasonOk && <p className="mt-1 text-[11px] text-rose-600">Lý do ít nhất 5 ký tự.</p>}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} data-button-surface="none" className={`${ACTION_BTN.md} ${ACTION_BTN.secondary}`}>
            Đóng
          </button>
          <button
            type="submit"
            disabled={saving || !preview || !reasonOk || Boolean(liveBooking) || Boolean(preview?.supplementaryTransferSubmitted)}
            data-button-surface="none" className={`${ACTION_BTN.md} ${ACTION_BTN.danger}`}
          >
            {saving ? "Đang hủy…" : "Hủy lộ trình"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** LP-15: admin đã chuyển khoản hoàn cho ứng viên → nhập mã chuyển khoản để đóng giao dịch. */
function ConfirmRefundDialog({ row, onClose, onDone }) {
  const [transferRef, setTransferRef] = useState("");
  const [saving, setSaving] = useState(false);
  const refOk = transferRef.trim().length >= 3;

  const submit = async (e) => {
    e.preventDefault();
    if (!refOk) return;
    setSaving(true);
    const res = await tryApi(() => adminApi.confirmLearningPathRefund(row.paymentId, transferRef.trim()), {
      fallback: "Không xác nhận được hoàn tiền.",
      successMessage: "Đã xác nhận hoàn tiền.",
    });
    setSaving(false);
    if (res.success) onDone();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <form onSubmit={submit} className="max-h-[90vh] overflow-y-auto w-full max-w-sm space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div>
          <h3 className="text-lg font-black text-slate-900">Xác nhận đã hoàn tiền</h3>
          <p className="mt-1 text-xs text-slate-500">
            Hoàn {formatVnd(row.refundAmount)} cho {row.candidate?.name || "ứng viên"}. Chỉ bấm sau khi đã chuyển khoản.
          </p>
        </div>
        <div>
          <label htmlFor="lp-refund-ref" className="mb-1 block text-xs font-bold text-slate-700">
            Mã chuyển khoản hoàn *
          </label>
          <input
            id="lp-refund-ref"
            value={transferRef}
            maxLength={100}
            onChange={(e) => setTransferRef(e.target.value)}
            placeholder="Ví dụ: FT2611240001"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-violet-500 focus:outline-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} data-button-surface="none" className={`${ACTION_BTN.md} ${ACTION_BTN.secondary}`}>
            Đóng
          </button>
          <button
            type="submit"
            disabled={saving || !refOk}
            data-button-surface="none" className={`${ACTION_BTN.md} ${ACTION_BTN.primary}`}
          >
            {saving ? "Đang lưu…" : "Xác nhận"}
          </button>
        </div>
      </form>
    </div>
  );
}

const ATTENTION_KIND = {
  cancel_request: { label: "Mentee xin dừng", tone: "border-violet-200 bg-violet-50 text-violet-800" },
  supplementary_dispute: { label: "Khiếu nại buổi bổ sung", tone: "border-rose-200 bg-rose-50 text-rose-800" },
  mentor_stalled: { label: "Mentor chưa xử lý", tone: "border-slate-300 bg-slate-50 text-slate-700" },
};

/** Tab «Cần xử lý»: mỗi dòng một việc, kèm thao tác tương ứng. */
function AttentionList({ items, loading, searchTerm, onCancel, onChanged }) {
  const [rejecting, setRejecting] = useState(null);
  const [resolving, setResolving] = useState(null);
  const q = searchTerm.trim().toLowerCase();
  const shown = q
    ? items.filter((i) => [i.candidate?.name, i.candidate?.email, i.mentor?.name, i.reason].some((v) => String(v || "").toLowerCase().includes(q)))
    : items;

  if (loading) return <p className="py-16 text-center text-xs font-bold uppercase tracking-widest text-slate-500">Đang tải…</p>;
  if (shown.length === 0) {
    return (
      <div className="glass-card py-16 text-center [&:hover]:transform-none">
        <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-slate-400" />
        <p className="text-sm font-semibold text-slate-600">Không có lộ trình nào cần xử lý.</p>
      </div>
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {shown.map((item) => {
          const kind = ATTENTION_KIND[item.kind];
          const key = `${item.kind}-${item.learningPathId}-${item.session?.id || ""}`;
          return (
            <li key={key} className="glass-card flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between [&:hover]:transform-none">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill icon={Route} label={kind.label} toneClass={kind.tone} />
                  <span className="text-[11px] text-slate-500">{formatDateTime(item.since)}</span>
                </div>
                <p className="text-sm font-black text-slate-900">
                  {item.candidate?.name || "Ứng viên"} <span className="font-medium text-slate-500">với</span> {item.mentor?.name || "Mentor"}
                </p>
                <p className="text-xs text-slate-500">
                  Lộ trình {formatVnd(item.totalAmount)}
                  {item.session ? ` · Buổi ${item.session.order}${item.session.attempt > 1 ? ` (lần ${item.session.attempt})` : ""}: ${item.session.title}` : ""}
                  {item.kind === "supplementary_dispute" && item.session ? ` · giá ${formatVnd(item.session.shareAmount)}` : ""}
                </p>
                {item.reason && <p className="text-sm leading-relaxed text-slate-700">{item.reason}</p>}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                {item.kind === "supplementary_dispute" ? (
                  <button type="button" onClick={() => setResolving(item)} data-button-surface="none" className={`${ACTION_BTN.sm} ${ACTION_BTN.primary}`}>
                    Xử lý khiếu nại
                  </button>
                ) : null}
                {item.kind === "cancel_request" && (
                  <button type="button" onClick={() => setRejecting(item)} data-button-surface="none" className={`${ACTION_BTN.sm} ${ACTION_BTN.secondary}`}>
                    Từ chối
                  </button>
                )}
                <button type="button" onClick={() => onCancel(item)} data-button-surface="none" className={`${ACTION_BTN.sm} ${ACTION_BTN.danger}`}>
                  <Ban size={12} /> Hủy lộ trình
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {rejecting && (
        <NoteDialog
          title="Từ chối yêu cầu dừng"
          subtitle={`${rejecting.candidate?.name || "Mentee"} sẽ nhận ghi chú này; lộ trình học tiếp.`}
          placeholder="Ví dụ: Mentee còn 1 buổi đã đặt, đã trao đổi và mentee đồng ý học nốt."
          actions={[{ label: "Từ chối yêu cầu", tone: "primary", run: (note) => adminApi.rejectLearningPathCancelRequest(rejecting.learningPathId, note), success: "Đã từ chối yêu cầu dừng." }]}
          onClose={() => setRejecting(null)}
          onDone={async () => {
            setRejecting(null);
            await onChanged();
          }}
        />
      )}
      {resolving && (
        <NoteDialog
          title="Xử lý khiếu nại buổi bổ sung"
          subtitle={`Miễn phí: buổi mở đặt lịch, giá 0đ, mentor không nhận thêm. Giữ: mentee trả ${formatVnd(resolving.session?.shareAmount)} hoặc xin dừng lộ trình.`}
          placeholder="Ghi chú gửi cả mentee và mentor."
          actions={[
            { label: "Giữ đề xuất", tone: "secondary", run: (note) => adminApi.resolveLearningPathDispute(resolving.learningPathId, resolving.session.id, "keep", note), success: "Đã giữ đề xuất buổi bổ sung." },
            { label: "Miễn phí buổi bổ sung", tone: "primary", run: (note) => adminApi.resolveLearningPathDispute(resolving.learningPathId, resolving.session.id, "waive", note), success: "Đã miễn phí buổi bổ sung." },
          ]}
          onClose={() => setResolving(null)}
          onDone={async () => {
            setResolving(null);
            await onChanged();
          }}
        />
      )}
    </>
  );
}

/** Hộp nhập ghi chú (≥ 5 ký tự) với một hoặc nhiều nút quyết định. */
function NoteDialog({ title, subtitle, placeholder, actions, onClose, onDone }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const noteOk = note.trim().length >= 5;

  const run = async (action) => {
    if (!noteOk) return;
    setSaving(true);
    const res = await tryApi(() => action.run(note.trim()), { fallback: "Không lưu được.", successMessage: action.success });
    setSaving(false);
    if (res.success) onDone();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div>
          <h3 className="text-lg font-black text-slate-900">{title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">{subtitle}</p>
        </div>
        <div>
          <label htmlFor="lp-attention-note" className="mb-1 block text-xs font-bold text-slate-700">
            Ghi chú *
          </label>
          <textarea
            id="lp-attention-note"
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={placeholder}
            className="w-full rounded-xl border border-slate-200 p-3 text-xs focus:border-violet-500 focus:outline-none"
          />
          {note && !noteOk && <p className="mt-1 text-[11px] text-rose-600">Ghi chú ít nhất 5 ký tự.</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} data-button-surface="none" className={`${ACTION_BTN.md} ${ACTION_BTN.secondary}`}>
            Đóng
          </button>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              disabled={saving || !noteOk}
              onClick={() => void run(action)}
              data-button-surface="none"
              className={`${ACTION_BTN.md} ${ACTION_BTN[action.tone]}`}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
