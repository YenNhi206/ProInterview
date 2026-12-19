import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Ban,
  Banknote,
  CheckCircle2,
  Clock,
  Eye,
  MoreHorizontal,
  RotateCcw,
  ShieldCheck,
  UserX,
  Wand2,
} from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { parseBookingSlotMs } from "../../utils/booking/bookingSchedule.js";
import { buildAdminTransferConfirmBody } from "../../utils/admin/adminTransferConfirm.js";
import { AdminBookingStatusStack } from "../../components/admin/AdminStatusPill.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import {
  AdminPageHeader,
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid4,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import {
  ActionDialog,
  LIME_TEXT,
  ROSE_TEXT,
  ROW_BORDER,
  ROW_BTN,
  StatCard,
  TEXT_MUTED,
  TEXT_STRONG,
  VIOLET_TEXT,
  copyText,
  fmtDateTime,
} from "../../components/admin/AdminTransferKit.jsx";

/** Giới hạn của `GET /api/admin/bookings` (500 lịch hẹn mới nhất). */
const LIST_LIMIT = 500;
const ACTIVE = ["pending", "confirmed", "in_progress"];
const NO_SHOW_GRACE_MS = 15 * 60 * 1000;

const FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "stale", label: "Quá giờ cần rà soát" },
  { id: "pending", label: "Chờ tiền về" },
  { id: "paid", label: "Đã thu" },
  { id: "refund_pending", label: "Chờ hoàn tiền" },
];

const pay = (b) => String(b?.paymentStatus || "").toLowerCase();
const amountOf = (b) => Math.round(Number(b?.totalAmount ?? b?.price ?? 0));
const isLearningPath = (b) => b?.paymentMethod === "learning_path" || Boolean(b?.learningPathId) || b?.sessionType === "assessment";
const startMs = (b) => parseBookingSlotMs(b?.date, b?.timeSlot);
const isStale = (b) => Boolean(b?.staleFlaggedAt) && ACTIVE.includes(b?.status);
const hasRefundAccount = (b) => Boolean(String(b?.refundReceiveAccountNumber || "").trim() && String(b?.refundReceiveBankName || "").trim());

function paymentChannel(b) {
  if (b?.sessionType === "assessment") return "Buổi đánh giá 0đ";
  if (isLearningPath(b)) return "Lộ trình học";
  if (b?.paymentMethod === "transfer") return "Chuyển khoản";
  return amountOf(b) <= 0 ? "Miễn phí" : "Khác";
}

/** Thao tác trạng thái hợp lệ cho một buổi, cùng luật với `PATCH /api/admin/bookings/:id/status`. */
function statusActions(b) {
  if (!["confirmed", "in_progress"].includes(b.status)) return [];
  const start = startMs(b);
  const started = Number.isFinite(start) && Date.now() >= start;
  const out = [];
  if (started && !isLearningPath(b) && (pay(b) === "paid" || amountOf(b) <= 0)) out.push("completed");
  if (Number.isFinite(start) && Date.now() >= start + NO_SHOW_GRACE_MS) out.push("no_show");
  return out;
}

function Person({ name, email, fallback }) {
  return (
    <div className="min-w-0 max-w-[11rem]">
      <p className={`truncate font-semibold ${TEXT_STRONG}`} title={name || ""}>{name || fallback}</p>
      {email ? <p className={`truncate text-xs ${TEXT_MUTED}`} title={email}>{email}</p> : null}
    </div>
  );
}

function RefundAccount({ booking }) {
  if (!hasRefundAccount(booking)) return <p className={`text-xs font-semibold ${ROSE_TEXT}`}>Học viên chưa khai báo tài khoản nhận hoàn.</p>;
  const number = String(booking.refundReceiveAccountNumber);
  return (
    <>
      <p className={`font-semibold ${TEXT_STRONG}`}>{booking.refundReceiveBankName}</p>
      <button type="button" data-button-surface="none" onClick={() => void copyText(number, "Đã sao chép số tài khoản.")} className={`font-mono text-xs font-semibold hover:underline ${TEXT_STRONG}`}>
        {number}
      </button>
      <p className={`text-xs ${TEXT_MUTED}`}>{booking.refundReceiveAccountHolder || "—"}</p>
    </>
  );
}

export function AdminBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [menuId, setMenuId] = useState("");
  const [action, setAction] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getBookings(), { fallback: "Không tải được danh sách lịch hẹn." });
    if (res.success) setBookings(res.bookings || []);
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!menuId) return undefined;
    const close = () => setMenuId("");
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuId]);

  /** Lỗi hiện trong hộp thoại; thành công thì đóng, báo và tải lại. */
  const run = async (call, successMessage) => {
    const res = await tryApi(call, { silent: true });
    if (!res.success) return res.error || "Không xử lý được yêu cầu.";
    toast.success(typeof successMessage === "function" ? successMessage(res) : successMessage);
    setAction(null);
    await load();
    return "";
  };

  const summary = useMemo(() => {
    const sum = (rows, f = amountOf) => rows.reduce((s, b) => s + f(b), 0);
    const transfer = bookings.filter((b) => b.paymentMethod === "transfer");
    const waiting = transfer.filter((b) => pay(b) === "pending" && b.status !== "cancelled");
    const paid = transfer.filter((b) => pay(b) === "paid");
    const refund = bookings.filter((b) => pay(b) === "refund_pending");
    const stale = bookings.filter(isStale);
    return {
      stale: stale.length,
      waiting: { count: waiting.length, amount: sum(waiting), submitted: waiting.filter((b) => b.transferSubmittedAt).length },
      paid: { count: paid.length, amount: sum(paid) },
      refund: { count: refund.length, amount: sum(refund, (b) => Number(b.cancelRefundAmountVnd || 0)), noAccount: refund.filter((b) => !hasRefundAccount(b)).length },
    };
  }, [bookings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (filter === "stale" && !isStale(b)) return false;
      if (filter === "pending" && !(b.paymentMethod === "transfer" && pay(b) === "pending" && b.status !== "cancelled")) return false;
      if (filter === "paid" && pay(b) !== "paid") return false;
      if (filter === "refund_pending" && pay(b) !== "refund_pending") return false;
      if (!q) return true;
      return [b.userId?.name, b.userId?.email, b.mentorId?.name, b.paymentRef].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [bookings, filter, search]);

  // Nhiều buổi chung một mã PI (đặt nhiều buổi một lần): xác nhận một lần cho cả đơn.
  const refGroups = useMemo(() => {
    const map = new Map();
    for (const b of bookings) {
      const ref = String(b.paymentRef || "").trim();
      if (!ref || pay(b) !== "pending") continue;
      const g = map.get(ref) ?? { count: 0, total: 0 };
      map.set(ref, { count: g.count + 1, total: g.total + amountOf(b) });
    }
    return map;
  }, [bookings]);

  const when = (b) => `${b.date || "—"} lúc ${b.timeSlot || "—"}`;
  const who = (b) => `${b.userId?.name || "học viên"} với ${b.mentorId?.name || "cố vấn"}`;

  const openConfirmTransfer = (b) => {
    const group = refGroups.get(String(b.paymentRef || "").trim());
    setAction({
      title: `Xác nhận đã nhận ${formatVnd(group?.count > 1 ? group.total : amountOf(b))}`,
      description: `Chỉ xác nhận khi sao kê đã có tiền với mã ${b.paymentRef || "—"} mà SePay không tự khớp.`,
      details: (
        <>
          <p className={TEXT_STRONG}>{who(b)}</p>
          <p className={TEXT_MUTED}>Buổi {when(b)}{b.transferSubmittedAt ? ` · học viên báo đã chuyển ${fmtDateTime(b.transferSubmittedAt)}` : ""}</p>
        </>
      ),
      warning: group?.count > 1 ? `Mã này gồm ${group.count} buổi, xác nhận một lần cho cả đơn ${formatVnd(group.total)}.` : "",
      field: { label: "Ghi chú đối soát (tùy chọn)", placeholder: "Ví dụ: sao kê VCB 14:05, nội dung thiếu mã", minLength: 0 },
      confirmLabel: "Xác nhận đã nhận tiền",
      onSubmit: (note) => run(
        () => adminApi.confirmBookingTransferPayment(String(b._id), buildAdminTransferConfirmBody(note)),
        (res) => (Number(res.confirmedCount) > 1 ? `Đã xác nhận ${res.confirmedCount} buổi trong đơn.` : "Đã xác nhận thanh toán, buổi được duyệt."),
      ),
    });
  };

  const openConfirmBooking = (b) => setAction({
    title: "Xác nhận buổi hẹn",
    description: `Buổi ${when(b)} của ${who(b)} đã thanh toán, xác nhận để cố vấn chuẩn bị.`,
    confirmLabel: "Xác nhận buổi",
    onSubmit: () => run(() => adminApi.updateBookingStatus(b._id, "confirmed"), "Đã xác nhận buổi hẹn."),
  });

  const openRefund = (b) => setAction({
    title: `Đã hoàn ${formatVnd(b.cancelRefundAmountVnd)}`,
    description: `Chuyển khoản hoàn cho ${b.userId?.name || "học viên"} trước, rồi mới xác nhận. Học viên nhận thông báo đã hoàn.`,
    details: <RefundAccount booking={b} />,
    blocked: hasRefundAccount(b) ? "" : "Chưa có tài khoản nhận hoàn. Chờ học viên điền trên trang buổi hẹn rồi mới chuyển.",
    confirmLabel: "Đã chuyển khoản hoàn",
    onSubmit: () => run(() => adminApi.confirmBookingRefund(String(b._id)), "Đã ghi nhận hoàn tiền."),
  });

  const openStatus = (b, next) => {
    const paid = pay(b) === "paid" && amountOf(b) > 0 && !isLearningPath(b);
    const lp = isLearningPath(b);
    if (next === "completed") {
      setAction({
        title: "Chốt hoàn thành buổi",
        description: `Buổi ${when(b)} của ${who(b)}. Cố vấn được ghi thu nhập (giữ ${7} ngày trước khi rút).`,
        warning: b.mentorCheckInAt ? "" : "Cố vấn chưa check-in webcam cho buổi này. Chỉ chốt khi đã xác minh buổi thực sự diễn ra.",
        confirmLabel: "Chốt hoàn thành",
        onSubmit: () => run(() => adminApi.updateBookingStatus(b._id, "completed"), "Đã chốt hoàn thành."),
      });
    } else if (next === "no_show") {
      setAction({
        title: "Ghi nhận cố vấn vắng mặt",
        description: `Buổi ${when(b)} của ${who(b)}. Cố vấn bị ghi một lần vắng mặt.`,
        warning: lp
          ? "Buổi lộ trình: không hoàn tiền riêng, buổi mở lại để học viên đặt lại."
          : paid ? `Học viên được hoàn 100% (${formatVnd(amountOf(b))}) sau khi điền tài khoản nhận hoàn.` : "",
        field: { label: "Ghi chú (tùy chọn)", placeholder: "Căn cứ xác minh", minLength: 0 },
        confirmLabel: "Ghi vắng mặt",
        danger: true,
        onSubmit: (reason) => run(() => adminApi.updateBookingStatus(b._id, "no_show", reason), "Đã ghi nhận cố vấn vắng mặt."),
      });
    } else if (next === "cancelled") {
      setAction({
        title: "Hủy buổi hẹn",
        description: `Buổi ${when(b)} của ${who(b)}. Học viên và cố vấn nhận thông báo kèm lý do.`,
        warning: lp
          ? "Buổi lộ trình: không hoàn tiền riêng, buổi mở lại để học viên đặt lại."
          : paid ? `Học viên được hoàn 100% (${formatVnd(amountOf(b))}) sau khi điền tài khoản nhận hoàn.` : "Buổi chưa thanh toán nên không phát sinh hoàn tiền.",
        blocked: pay(b) === "pending" && b.transferSubmittedAt ? "Học viên đã báo chuyển khoản. Đối soát sao kê trước khi hủy." : "",
        field: { label: "Lý do hủy", placeholder: "Ví dụ: cố vấn báo ốm, đã thống nhất với học viên", minLength: 5 },
        confirmLabel: "Hủy buổi",
        danger: true,
        onSubmit: (reason) => run(() => adminApi.updateBookingStatus(b._id, "cancelled", reason), "Đã hủy buổi hẹn."),
      });
    }
  };

  const openNormalize = () => setAction({
    title: "Chuẩn hóa mã chuyển khoản",
    description: "Dọn mã thanh toán cũ bị nối nhiều đoạn (paymentRef / providerRef) để sao kê dễ đối soát. Chạy trên toàn bộ dữ liệu.",
    confirmLabel: "Chạy chuẩn hóa",
    onSubmit: () => run(
      () => adminApi.normalizeTransferRefs({ dryRun: false }),
      (res) => `Chuẩn hóa xong: ${Number(res.totalChanged || 0)}/${Number(res.totalScanned || 0)} bản ghi được cập nhật.`,
    ),
  });

  const quick = (next) => setFilter(filter === next ? "all" : next);
  const capped = bookings.length >= LIST_LIMIT;

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader title="Lịch hẹn & thanh toán" subtitle="Đối soát tiền buổi hẹn, xử lý buổi quá giờ và hoàn tiền cho học viên." />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" data-button-surface="none" onClick={openNormalize} title="Dọn mã chuyển khoản cũ bị nối dài" className={`${ROW_BTN} ${TEXT_MUTED}`}>
            <Wand2 size={14} aria-hidden /> Chuẩn hóa mã
          </button>
          <AdminPageToolbar loading={loading} onRefresh={() => void load()} searchTerm={search} onSearchChange={setSearch} searchPlaceholder="Học viên, cố vấn, mã PI…" />
        </div>
      </motion.div>

      <div className={adminStatGrid4}>
        <StatCard label="Quá giờ cần rà soát" value={String(summary.stale)} hint="Đã qua giờ, chưa kết thúc" icon={AlertTriangle} tone={ROSE_TEXT} active={filter === "stale"} onClick={() => quick("stale")} />
        <StatCard label="Chờ tiền về" value={String(summary.waiting.count)} hint={`${formatVnd(summary.waiting.amount)} · ${summary.waiting.submitted} đã báo chuyển`} icon={Clock} tone={VIOLET_TEXT} active={filter === "pending"} onClick={() => quick("pending")} />
        <StatCard label="Đã thu (chuyển khoản)" value={formatVnd(summary.paid.amount)} hint={`${summary.paid.count} buổi`} icon={CheckCircle2} tone={LIME_TEXT} active={filter === "paid"} onClick={() => quick("paid")} />
        <StatCard label="Chờ hoàn tiền" value={String(summary.refund.count)} hint={`${formatVnd(summary.refund.amount)}${summary.refund.noAccount ? ` · ${summary.refund.noAccount} chưa có tài khoản` : ""}`} icon={RotateCcw} tone={VIOLET_TEXT} active={filter === "refund_pending"} onClick={() => quick("refund_pending")} />
      </div>

      <AdminListFilterBar
        countText={loading ? "Đang tải…" : `${filtered.length} / ${bookings.length} lịch hẹn${capped ? " gần nhất" : ""}`}
        showReset={filter !== "all"}
        onReset={() => setFilter("all")}
      >
        <AdminFilterSelect id="booking-filter" label="Lọc" value={filter} options={FILTERS} onChange={setFilter} />
      </AdminListFilterBar>

      <div className={adminGlassTable}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr>
                <th className={adminThCell}>Học viên</th>
                <th className={adminThCell}>Cố vấn</th>
                <th className={adminThCell}>Buổi</th>
                <th className={`${adminThCell} text-center`}>Trạng thái</th>
                <th className={`${adminThCell} text-right`}>Thanh toán</th>
                <th className={`${adminThCell} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filtered.length === 0 ? (
                <tr><td colSpan={6} className={`${adminTdCell} py-10 text-center ${TEXT_MUTED}`}>{bookings.length ? "Không có lịch hẹn phù hợp." : "Chưa có lịch hẹn."}</td></tr>
              ) : null}
              {filtered.map((b) => {
                const p = pay(b);
                const group = refGroups.get(String(b.paymentRef || "").trim());
                const actions = statusActions(b);
                const canCancel = ACTIVE.includes(b.status);
                const waitingTransfer = b.status === "pending" && b.paymentMethod === "transfer" && p === "pending";
                const canConfirm = b.status === "pending" && (p === "paid" || amountOf(b) <= 0);
                return (
                  <tr key={b._id} className={ROW_BORDER}>
                    <td className={adminTdCell}><Person name={b.userId?.name} email={b.userId?.email} fallback="Người dùng đã xóa" /></td>
                    <td className={adminTdCell}><Person name={b.mentorId?.name} fallback="Cố vấn đã xóa" /></td>
                    <td className={`${adminTdCell} whitespace-nowrap`}>
                      <p className={`font-semibold ${TEXT_STRONG}`}>{b.date || "—"}</p>
                      <p className={`text-xs ${TEXT_MUTED}`}>{b.timeSlot || "—"}</p>
                      {waitingTransfer && b.transferSubmittedAt ? <p className={`mt-1 text-xs font-semibold ${VIOLET_TEXT}`}>Đã báo chuyển {fmtDateTime(b.transferSubmittedAt)}</p> : null}
                    </td>
                    <td className={`${adminTdCell} align-top`}>
                      <AdminBookingStatusStack bookingStatus={b.status} paymentStatus={p} paymentMethod={b.paymentMethod} mentorCancelResolution={b.mentorCancelResolution} />
                      {isStale(b) ? <p className={`mt-1 text-center text-xs font-semibold ${ROSE_TEXT}`}>Quá giờ · cần rà soát</p> : null}
                    </td>
                    <td className={`${adminTdCell} text-right`}>
                      <p className={`whitespace-nowrap font-extrabold tabular-nums ${TEXT_STRONG}`}>{formatVnd(amountOf(b))}</p>
                      <p className={`whitespace-nowrap text-xs ${TEXT_MUTED}`}>{paymentChannel(b)}</p>
                      {b.paymentRef ? (
                        <button type="button" data-button-surface="none" onClick={() => void copyText(b.paymentRef)} className={`ml-auto block max-w-[9rem] truncate font-mono text-xs font-semibold hover:underline ${VIOLET_TEXT}`} title={b.paymentRef}>
                          {b.paymentRef}
                        </button>
                      ) : null}
                      {group?.count > 1 ? <p className={`text-xs ${TEXT_MUTED}`}>{group.count} buổi chung mã</p> : null}
                      {p === "refund_pending" ? <p className={`whitespace-nowrap text-xs font-semibold ${ROSE_TEXT}`}>Hoàn {formatVnd(b.cancelRefundAmountVnd)}</p> : null}
                    </td>
                    <td className={`${adminTdCell} text-right`}>
                      <div className="relative inline-flex items-center justify-end gap-1.5">
                        {waitingTransfer ? (
                          <button type="button" data-button-surface="none" onClick={() => openConfirmTransfer(b)} className={ROW_BTN} title="Sao kê có tiền mà SePay không tự khớp">
                            <ShieldCheck size={14} aria-hidden /> Xác nhận tiền
                          </button>
                        ) : null}
                        {canConfirm ? (
                          <button type="button" data-button-surface="none" onClick={() => openConfirmBooking(b)} className={ROW_BTN}>
                            <CheckCircle2 size={14} aria-hidden /> Xác nhận
                          </button>
                        ) : null}
                        {p === "refund_pending" && Number(b.cancelRefundAmountVnd) > 0 ? (
                          <button type="button" data-button-surface="none" onClick={() => openRefund(b)} className={ROW_BTN}>
                            <Banknote size={14} aria-hidden /> Đã hoàn
                          </button>
                        ) : null}
                        <Link to={`/admin/bookings/${b._id}`} title="Xem chi tiết" aria-label="Xem chi tiết" className={`inline-flex size-8 items-center justify-center rounded-xl border border-white/10 ${TEXT_MUTED} transition hover:bg-white/5 [html[data-workspace-theme=light]_&]:border-slate-300`}>
                          <Eye size={15} aria-hidden />
                        </Link>
                        {canCancel ? (
                          <button
                            type="button"
                            data-button-surface="none"
                            title="Thao tác khác"
                            aria-label="Thao tác khác"
                            onClick={(e) => { e.stopPropagation(); setMenuId((cur) => (cur === b._id ? "" : String(b._id))); }}
                            className={`inline-flex size-8 items-center justify-center rounded-xl border border-white/10 ${TEXT_MUTED} transition hover:bg-white/5 [html[data-workspace-theme=light]_&]:border-slate-300`}
                          >
                            <MoreHorizontal size={15} aria-hidden />
                          </button>
                        ) : null}
                        {menuId === String(b._id) ? (
                          <div
                            className="absolute right-0 top-full z-30 mt-1 min-w-[12rem] rounded-xl border border-white/10 bg-[#140b2a] py-1 text-left shadow-2xl [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-white"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {actions.includes("completed") ? (
                              <MenuItem icon={CheckCircle2} label="Chốt hoàn thành" onClick={() => { setMenuId(""); openStatus(b, "completed"); }} />
                            ) : null}
                            {actions.includes("no_show") ? (
                              <MenuItem icon={UserX} label="Cố vấn vắng mặt" onClick={() => { setMenuId(""); openStatus(b, "no_show"); }} />
                            ) : null}
                            <MenuItem icon={Ban} label="Hủy buổi" danger onClick={() => { setMenuId(""); openStatus(b, "cancelled"); }} />
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ActionDialog action={action} onClose={() => setAction(null)} />
    </div>
  );
}

function MenuItem({ icon: Icon, label, onClick, danger = false }) {
  return (
    <button
      type="button"
      data-button-surface="none"
      onClick={onClick}
      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold transition hover:bg-violet-500/15 ${danger ? ROSE_TEXT : TEXT_STRONG}`}
    >
      <Icon size={14} aria-hidden /> {label}
    </button>
  );
}
