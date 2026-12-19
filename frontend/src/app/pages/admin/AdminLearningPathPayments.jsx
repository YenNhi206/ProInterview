import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { AlertTriangle, Ban, CheckCircle2, Clock, Hourglass, Route, ShieldCheck, Undo2, Wallet } from "lucide-react";
import { tryApi } from "../../utils/shared/apiToast.js";
import { adminApi } from "../../api/adminApi.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { SepayStatementButton, SepayStatementDialog } from "../../components/admin/SepayStatementDialog.jsx";
import {
  ActionDialog, LIME_TEXT, PersonCell, ROSE_TEXT, ROW_BORDER, ROW_BTN, RefCell, StatCard, TEXT_MUTED, TEXT_STRONG, TONE,
  VIOLET_TEXT, fmtDateTime, paidViaLabel,
} from "../../components/admin/AdminTransferKit.jsx";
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

/**
 * LP-11 / LP-15 / A-04: xác nhận chuyển khoản lộ trình học (trọn gói và buổi bổ sung có phí).
 * API: GET /api/admin/payments/learning-path-transfers?status=open|paid|refund,
 *      PATCH /api/admin/payments/:id/confirm-learning-path-transfer,
 *      GET /api/admin/learning-paths/:id/cancel-preview, POST /api/admin/learning-paths/:id/cancel,
 *      PATCH /api/admin/payments/:id/confirm-learning-path-refund.
 * - Chờ xác nhận (`open`): khoản SePay không tự khớp, gồm mã còn hạn và mã đã hết hạn mà tiền về muộn (một tab,
 *   nhãn trên từng dòng). Ứng viên đã báo «Đã chuyển» thì xác nhận thường; còn lại cần lý do đối soát.
 * - Cần xử lý (GET /api/admin/learning-paths/attention): mentee xin dừng lộ trình (hủy hoặc từ chối), khiếu nại
 *   buổi bổ sung (miễn phí hoặc giữ đề xuất), lộ trình kẹt vì mentor không ghi kết quả / không đề xuất buổi bổ sung.
 */

const TABS = ["attention", "open", "paid", "refund"];

const ATTENTION_KIND = {
  cancel_request: { label: "Mentee xin dừng", tone: TONE.wait },
  supplementary_dispute: { label: "Khiếu nại buổi bổ sung", tone: TONE.alert },
  mentor_stalled: { label: "Mentor chưa xử lý", tone: TONE.muted },
};

const DISPUTE_CHOICES = { waive: "Miễn phí buổi bổ sung", keep: "Giữ đề xuất, mentee trả phí" };

const EMPTY_TEXT = {
  open: "Không có giao dịch nào chờ xác nhận.",
  paid: "Chưa nhận khoản nào.",
  refund: "Không có khoản hoàn tiền nào.",
};

/** Nhãn khoản thu: trọn gói lộ trình hay buổi bổ sung có phí. */
function itemLabel(row) {
  if (row.supplementary) return `Buổi bổ sung · buổi ${row.supplementary.order}, lần ${row.supplementary.attempt}`;
  return `Trọn gói · phiên bản ${row.learningPath?.version ?? 1}`;
}

function statusOf(row) {
  if (row.status === "paid") {
    return {
      pill: { label: paidViaLabel(row.confirmedVia), icon: CheckCircle2, tone: TONE.ok },
      sub: `Nhận ${fmtDateTime(row.paidAt)}${row.forceNote ? ` · ${row.forceNote}` : ""}`,
    };
  }
  if (row.status === "refund_pending") {
    return { pill: { label: "Chờ hoàn tiền", icon: Undo2, tone: TONE.alert }, sub: row.learningPath?.cancelReason || `Nhận ${fmtDateTime(row.paidAt)}` };
  }
  if (row.status === "refunded" || row.status === "partial_refund") {
    return {
      pill: { label: row.status === "refunded" ? "Đã hoàn toàn bộ" : "Đã hoàn một phần", icon: Undo2, tone: TONE.muted },
      sub: `Hoàn ${fmtDateTime(row.refundedAt)}${row.refundTransferRef ? ` · ${row.refundTransferRef}` : ""}`,
    };
  }
  if (row.status === "expired") {
    return {
      pill: { label: "Hết hạn", icon: Hourglass, tone: TONE.muted },
      sub: `Hết hạn ${fmtDateTime(row.paymentExpiresAt)}${row.submittedAt ? " · đã báo chuyển" : ""} · chỉ xác nhận khi sao kê đúng mã và số tiền`,
    };
  }
  return row.status === "submitted"
    ? { pill: { label: "Đã báo chuyển", icon: Clock, tone: TONE.wait }, sub: `Báo ${fmtDateTime(row.submittedAt)} · hạn ${fmtDateTime(row.paymentExpiresAt)}` }
    : { pill: { label: "Chờ tiền về", icon: Clock, tone: TONE.wait }, sub: `Hạn ${fmtDateTime(row.paymentExpiresAt)}` };
}

function rowDetails(row) {
  return (
    <>
      <p className={`font-semibold ${TEXT_STRONG}`}>{row.candidate?.name || row.candidate?.email || "Ứng viên"}</p>
      <p className={TEXT_MUTED}>Mentor {row.mentor?.name || "—"} · {itemLabel(row)}</p>
      <p className={TEXT_MUTED}>
        Mã chuyển khoản <span className={`font-mono font-semibold ${TEXT_STRONG}`}>{row.orderRef || "—"}</span>
      </p>
    </>
  );
}

/** Dòng mô tả của một việc ở thẻ «Cần xử lý». */
function attentionDetails(item) {
  return (
    <>
      <p className={`font-semibold ${TEXT_STRONG}`}>
        {item.candidate?.name || "Ứng viên"} <span className={`font-normal ${TEXT_MUTED}`}>với</span> {item.mentor?.name || "Mentor"}
      </p>
      <p className={`text-xs ${TEXT_MUTED}`}>
        Lộ trình {formatVnd(item.totalAmount)}
        {item.session ? ` · Buổi ${item.session.order}${item.session.attempt > 1 ? ` (lần ${item.session.attempt})` : ""}: ${item.session.title}` : ""}
        {item.kind === "supplementary_dispute" && item.session ? ` · giá ${formatVnd(item.session.shareAmount)}` : ""}
      </p>
    </>
  );
}

export function AdminLearningPathPayments() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => (TABS.includes(searchParams.get("tab")) ? searchParams.get("tab") : "open"));
  const [attention, setAttention] = useState([]);
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [action, setAction] = useState(null);
  const [statementId, setStatementId] = useState("");
  const [previewingId, setPreviewingId] = useState("");

  const load = useCallback(async (status) => {
    setLoading(true);
    // Việc cần xử lý luôn tải lại để hiện số trên thẻ; tab «Cần xử lý» vẫn cần số liệu giao dịch cho các thẻ khác.
    const attentionRes = await tryApi(() => adminApi.getLearningPathAttention(), { fallback: "Không tải được việc cần xử lý." });
    if (attentionRes.success) setAttention(attentionRes.items || []);
    const res = await tryApi(() => adminApi.getLearningPathTransfers(status === "attention" ? "open" : status), {
      fallback: "Không tải được giao dịch lộ trình.",
    });
    if (res.success) {
      setRows(status === "attention" ? [] : res.payments || []);
      setStats(res.stats || null);
    }
    setLoading(false);
  }, []);
  useEffect(() => { void load(tab); }, [load, tab]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => [r.candidate?.name, r.candidate?.email, r.mentor?.name, r.orderRef]
      .some((v) => String(v || "").toLowerCase().includes(q)));
  }, [rows, search]);
  const attentionShown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return attention;
    return attention.filter((i) => [i.candidate?.name, i.candidate?.email, i.mentor?.name, i.reason]
      .some((v) => String(v || "").toLowerCase().includes(q)));
  }, [attention, search]);

  const done = (message) => {
    setAction(null);
    toast.success(message);
    void load(tab);
  };

  const confirmTransfer = (row) => {
    const normal = row.status === "submitted";
    setAction({
      title: `Xác nhận đã nhận ${formatVnd(row.amount)}`,
      description: row.supplementary
        ? "Chỉ xác nhận khi sao kê có khoản chuyển đúng mã và đúng số tiền. Buổi bổ sung mở đặt lịch ngay."
        : "Chỉ xác nhận khi sao kê có khoản chuyển đúng mã và đúng số tiền. Lộ trình chuyển sang đang học ngay.",
      details: rowDetails(row),
      warning: row.status === "expired"
        ? `Mã đã hết hạn lúc ${fmtDateTime(row.paymentExpiresAt)}. Chỉ xác nhận khi tiền tới muộn, và ghi lại lý do.`
        : normal ? "" : "Ứng viên chưa bấm «Tôi đã chuyển khoản». Ghi lại căn cứ đối soát.",
      field: normal ? null : { label: "Lý do (bắt buộc)", placeholder: "VD: Sao kê MB 18/12 nhận đủ tiền, đúng mã", minLength: 3 },
      confirmLabel: row.supplementary ? "Mở buổi bổ sung" : "Kích hoạt lộ trình",
      onSubmit: async (note) => {
        const body = normal ? { amount: row.amount } : { force: true, forceNote: note, amount: row.amount };
        const res = await tryApi(() => adminApi.confirmLearningPathTransfer(row.paymentId, body), { silent: true });
        if (!res.success) return res.error || "Không xác nhận được.";
        done(row.supplementary ? "Đã mở buổi bổ sung." : `Đã kích hoạt lộ trình cho ${row.candidate?.name || "ứng viên"}.`);
        return "";
      },
    });
  };

  /** LP-15: tính tiền hoàn trước, rồi mới mở hộp hủy. Có buổi đang diễn ra thì chặn (mentor sẽ mất tiền buổi đang dạy). */
  const cancelPath = async (row, defaultReason = "") => {
    setPreviewingId(row.paymentId || row.learningPathId);
    const res = await tryApi(() => adminApi.previewCancelLearningPath(row.learningPathId), { fallback: "Không tính được tiền hoàn." });
    setPreviewingId("");
    if (!res.success) return;
    const p = res.preview;
    const live = p.liveBookings > 0 ? p.liveBookingTimes?.[0] : null;
    setAction({
      title: "Hủy lộ trình",
      description: `Hoàn cho ứng viên ${formatVnd(p.refundAmount)}: tổng ${formatVnd(p.totalAmount)} trừ ${formatVnd(p.learnedShare)} của ${p.learnedSessions} buổi đã học (mentor giữ).${
        p.openBookings > 0 ? ` ${p.openBookings} buổi đã đặt lịch chưa học bị hủy, mentor được thông báo.` : ""}${
        p.supplementaryRefund > 0 ? ` Hoàn thêm ${formatVnd(p.supplementaryRefund)} buổi bổ sung đã trả mà chưa học (giao dịch riêng).` : ""}`,
      details: rowDetails(row),
      blocked: live
        ? `Lộ trình đang có buổi diễn ra${live.timeSlot ? ` (${live.timeSlot} ngày ${live.date})` : ""}. Chờ buổi kết thúc rồi hủy để mentor được tính tiền buổi này.`
        : p.supplementaryTransferSubmitted
          ? "Mentee đã báo chuyển khoản buổi bổ sung. Xác nhận giao dịch đó ở thẻ «Chờ xác nhận» trước khi hủy."
          : "",
      field: { label: "Lý do hủy (ít nhất 5 ký tự)", placeholder: "VD: Ứng viên xin dừng vì chuyển công tác, đã xác nhận qua email", minLength: 5, defaultValue: defaultReason.slice(0, 1000) },
      confirmLabel: "Hủy lộ trình",
      danger: true,
      onSubmit: async (reason) => {
        const r = await tryApi(() => adminApi.cancelLearningPath(row.learningPathId, reason), { silent: true });
        if (!r.success) return r.error || "Không hủy được lộ trình.";
        done(p.refundAmount > 0 ? `Đã hủy lộ trình, chờ hoàn ${formatVnd(p.refundAmount)} (tab Chờ hoàn tiền).` : "Đã hủy lộ trình.");
        return "";
      },
    });
  };

  const confirmRefund = (row) => setAction({
    title: `Xác nhận đã hoàn ${formatVnd(row.refundAmount)}`,
    description: "Chỉ xác nhận sau khi đã chuyển khoản hoàn cho ứng viên.",
    details: rowDetails(row),
    field: { label: "Mã giao dịch chuyển khoản hoàn", placeholder: "VD: FT2611240001", minLength: 3 },
    confirmLabel: "Đã hoàn tiền",
    onSubmit: async (ref) => {
      const res = await tryApi(() => adminApi.confirmLearningPathRefund(row.paymentId, ref), { silent: true });
      if (!res.success) return res.error || "Không ghi nhận được.";
      done("Đã ghi nhận hoàn tiền.");
      return "";
    },
  });

  const rejectCancelRequest = (item) => setAction({
    title: "Từ chối yêu cầu dừng",
    description: `${item.candidate?.name || "Mentee"} nhận ghi chú này; lộ trình học tiếp.`,
    details: attentionDetails(item),
    field: { label: "Ghi chú gửi mentee (ít nhất 5 ký tự)", placeholder: "VD: Mentee còn 1 buổi đã đặt, đã trao đổi và mentee đồng ý học nốt.", minLength: 5 },
    confirmLabel: "Từ chối yêu cầu",
    onSubmit: async (note) => {
      const res = await tryApi(() => adminApi.rejectLearningPathCancelRequest(item.learningPathId, note), { silent: true });
      if (!res.success) return res.error || "Không lưu được.";
      done("Đã từ chối yêu cầu dừng.");
      return "";
    },
  });

  const resolveDispute = (item) => setAction({
    title: "Xử lý khiếu nại buổi bổ sung",
    description: `Miễn phí: buổi mở đặt lịch, giá 0đ, mentor không nhận thêm. Giữ: mentee trả ${formatVnd(item.session?.shareAmount)} hoặc xin dừng lộ trình.`,
    details: attentionDetails(item),
    choices: Object.values(DISPUTE_CHOICES),
    field: { label: "Ghi chú gửi cả mentee và mentor (ít nhất 5 ký tự)", placeholder: "VD: Mentor đã xác nhận buổi trước bị gián đoạn do mạng.", minLength: 5 },
    confirmLabel: "Lưu quyết định",
    onSubmit: async (note, choice) => {
      const decision = choice === DISPUTE_CHOICES.waive ? "waive" : "keep";
      const res = await tryApi(() => adminApi.resolveLearningPathDispute(item.learningPathId, item.session.id, decision, note), { silent: true });
      if (!res.success) return res.error || "Không lưu được.";
      done(decision === "waive" ? "Đã miễn phí buổi bổ sung." : "Đã giữ đề xuất buổi bổ sung.");
      return "";
    },
  });

  const s = stats;

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader title="Lộ trình học" subtitle="Xác nhận tay khi sao kê có tiền mà SePay không tự khớp." />
        <AdminPageToolbar
          loading={loading}
          onRefresh={() => void load(tab)}
          searchTerm={search}
          onSearchChange={setSearch}
          searchPlaceholder="Ứng viên, mentor, mã PI…"
        />
      </motion.div>

      <div className={adminStatGrid4}>
        <StatCard
          label="Cần xử lý"
          value={String(attention.length)}
          hint="Xin dừng, khiếu nại, mentor chưa xử lý"
          icon={AlertTriangle}
          tone={attention.length ? ROSE_TEXT : TEXT_MUTED}
          active={tab === "attention"}
          onClick={() => setTab("attention")}
        />
        <StatCard
          label="Chờ xác nhận"
          value={String((s?.pending.count ?? 0) + (s?.expired.count ?? 0))}
          hint={[
            s?.pending.submitted ? `${s.pending.submitted} đã báo chuyển` : "",
            s?.expired.count ? `${s.expired.count} mã hết hạn` : "",
          ].filter(Boolean).join(" · ") || formatVnd(s?.pending.amount ?? 0)}
          icon={Clock}
          tone={VIOLET_TEXT}
          active={tab === "open"}
          onClick={() => setTab("open")}
        />
        <StatCard
          label="Đã nhận"
          value={formatVnd(s?.paid.amount ?? 0)}
          hint={`${s?.paid.count ?? 0} khoản, gồm khoản đã hoàn`}
          icon={CheckCircle2}
          tone={LIME_TEXT}
          active={tab === "paid"}
          onClick={() => setTab("paid")}
        />
        <StatCard
          label="Chờ hoàn tiền"
          value={String(s?.refund.count ?? 0)}
          hint={formatVnd(s?.refund.amount ?? 0)}
          icon={Undo2}
          tone={s?.refund.count ? ROSE_TEXT : TEXT_MUTED}
          active={tab === "refund"}
          onClick={() => setTab("refund")}
        />
      </div>

      {tab === "attention" ? (
        <div className={adminGlassTable}>
          {!loading && attentionShown.length === 0 ? (
            <div className="py-12 text-center">
              <CheckCircle2 className={`mx-auto mb-2 size-8 ${TEXT_MUTED}`} aria-hidden />
              <p className={`text-sm ${TEXT_MUTED}`}>{attention.length ? "Không có việc phù hợp." : "Không có lộ trình nào cần xử lý."}</p>
            </div>
          ) : (
            <ul>
              {attentionShown.map((item, index) => {
                const kind = ATTENTION_KIND[item.kind] || ATTENTION_KIND.mentor_stalled;
                return (
                  <li
                    key={`${item.kind}-${item.learningPathId}-${item.session?.id || ""}`}
                    className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between ${index ? ROW_BORDER : ""}`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill icon={Route} label={kind.label} toneClass={kind.tone} />
                        <span className={`text-xs ${TEXT_MUTED}`}>{fmtDateTime(item.since)}</span>
                      </div>
                      {attentionDetails(item)}
                      {item.reason ? <p className={`text-sm ${TEXT_STRONG}`}>{item.reason}</p> : null}
                    </div>
                    <div className="inline-flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                      {item.kind === "supplementary_dispute" && (
                        <button type="button" data-button-surface="none" onClick={() => resolveDispute(item)} className={ROW_BTN}>
                          <ShieldCheck size={14} aria-hidden /> Xử lý khiếu nại
                        </button>
                      )}
                      {item.kind === "cancel_request" && (
                        <button type="button" data-button-surface="none" onClick={() => rejectCancelRequest(item)} className={ROW_BTN}>
                          Từ chối
                        </button>
                      )}
                      <button
                        type="button"
                        data-button-surface="none"
                        disabled={previewingId === item.learningPathId}
                        onClick={() => void cancelPath(
                          { ...item, amount: item.totalAmount },
                          item.kind === "cancel_request" ? `Mentee xin dừng: ${item.reason || ""}` : "",
                        )}
                        className={`${ROW_BTN} ${ROSE_TEXT} disabled:opacity-50`}
                      >
                        <Ban size={14} aria-hidden /> {previewingId === item.learningPathId ? "Đang tính…" : "Hủy lộ trình"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
      <div className={adminGlassTable}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr>
                <th className={adminThCell}>Ứng viên</th>
                <th className={adminThCell}>Lộ trình</th>
                <th className={`${adminThCell} whitespace-nowrap`}>Mã chuyển khoản</th>
                <th className={adminThCell}>Trạng thái</th>
                <th className={`${adminThCell} text-right`}>Số tiền</th>
                <th className={`${adminThCell} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className={`${adminTdCell} py-12 text-center`}>
                    <Wallet className={`mx-auto mb-2 size-8 ${TEXT_MUTED}`} aria-hidden />
                    <p className={`text-sm ${TEXT_MUTED}`}>{rows.length ? "Không có giao dịch phù hợp." : EMPTY_TEXT[tab]}</p>
                  </td>
                </tr>
              )}
              {filtered.map((row) => {
                const st = statusOf(row);
                const canCancel = row.status === "paid" && !row.supplementary && row.learningPath?.status === "active";
                return (
                  <tr key={row.paymentId} className={ROW_BORDER}>
                    <td className={adminTdCell}><PersonCell person={row.candidate} /></td>
                    <td className={adminTdCell}>
                      <div className="min-w-0 max-w-[12rem]">
                        <p className={`flex items-center gap-1.5 font-semibold ${TEXT_STRONG}`}>
                          <Route size={14} className={`shrink-0 ${VIOLET_TEXT}`} aria-hidden />
                          <span className="truncate">{row.mentor?.name || "Mentor"}</span>
                        </p>
                        <p className={`truncate text-xs ${row.supplementary ? VIOLET_TEXT : TEXT_MUTED}`}>{itemLabel(row)}</p>
                      </div>
                    </td>
                    <td className={adminTdCell}><RefCell orderRef={row.orderRef} createdAt={row.createdAt} /></td>
                    <td className={adminTdCell}>
                      <StatusPill icon={st.pill.icon} label={st.pill.label} toneClass={st.pill.tone} />
                      <p className={`mt-1 max-w-[10rem] truncate text-xs ${TEXT_MUTED}`} title={st.sub}>{st.sub}</p>
                    </td>
                    <td className={`${adminTdCell} whitespace-nowrap text-right tabular-nums`}>
                      <p className={`font-extrabold ${row.status === "expired" ? TEXT_MUTED : TEXT_STRONG}`}>{formatVnd(row.amount)}</p>
                      {row.refundAmount > 0 ? <p className={`text-xs font-semibold ${ROSE_TEXT}`}>Hoàn {formatVnd(row.refundAmount)}</p> : null}
                    </td>
                    <td className={`${adminTdCell} text-right`}>
                      <div className="inline-flex items-center gap-2">
                        {tab === "open" && (
                          <button type="button" data-button-surface="none" onClick={() => confirmTransfer(row)} className={ROW_BTN}>
                            <ShieldCheck size={14} aria-hidden /> Xác nhận
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            data-button-surface="none"
                            disabled={previewingId === row.paymentId}
                            onClick={() => void cancelPath(row)}
                            className={`${ROW_BTN} ${ROSE_TEXT} disabled:opacity-50`}
                          >
                            <Ban size={14} aria-hidden /> {previewingId === row.paymentId ? "Đang tính…" : "Hủy"}
                          </button>
                        )}
                        {row.status === "refund_pending" && (
                          <button type="button" data-button-surface="none" onClick={() => confirmRefund(row)} className={ROW_BTN}>
                            <Undo2 size={14} aria-hidden /> Đã hoàn
                          </button>
                        )}
                        <SepayStatementButton onClick={() => setStatementId(row.paymentId)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      <ActionDialog action={action} onClose={() => setAction(null)} />
      <SepayStatementDialog paymentId={statementId} onClose={() => setStatementId("")} />
    </div>
  );
}
