import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import {
  AlertTriangle, Ban, CheckCircle2, Clock, Hourglass, Presentation, RotateCcw, ShieldCheck, Undo2, Wallet,
} from "lucide-react";
import { adminPracticeApi } from "../../api/companyPracticesApi.js";
import { PRACTICE_STATUS, ROUND_OUTCOME, ROUND_STATUS } from "../../utils/practice/practiceView.js";
import { RoundHistory } from "../../components/practice/RoundHistory.jsx";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { SepayStatementButton, SepayStatementDialog } from "../../components/admin/SepayStatementDialog.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import {
  AdminPageHeader,
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import {
  ActionDialog, LIME_TEXT, PersonCell, ROSE_TEXT, ROW_BORDER, ROW_BTN, RefCell, StatCard, TEXT_MUTED, TEXT_STRONG, TONE,
  VIOLET_TEXT, fmtDateTime, paidViaLabel,
} from "../../components/admin/AdminTransferKit.jsx";

/**
 * CP-14 (A-06): Admin quản lý gói luyện công ty.
 *   - Chờ tiền về / Hết hạn / Đã nhận / Hoàn tiền: chuyển khoản trọn gói (CP-06), từ
 *     `GET /api/admin/payments/company-practice-transfers?status=`.
 *   - Gói luyện: danh sách, lọc vòng gắn cờ quá 48 giờ (Q17); hủy gói và hoàn (CP-09b); xử lý vòng gắn cờ.
 * Duyệt rút tiền của công ty dùng chung trang Rút tiền (`/admin/payouts`, dòng có nhãn "Công ty").
 */

const LIGHT = "[html[data-workspace-theme=light]_&]";
const CARD = `glass-card rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-xl backdrop-blur-md ${LIGHT}:border-slate-200 ${LIGHT}:bg-white`;
const TRANSFER_TABS = ["pending", "expired", "paid", "refund"];
const PRACTICE_STATUS_FILTERS = [
  { id: "all", label: "Mọi trạng thái" },
  { id: "pending_payment", label: "Chờ thanh toán" },
  { id: "active", label: "Đang luyện" },
  { id: "completed", label: "Đã hoàn thành" },
  { id: "cancelled", label: "Đã hủy" },
];
const FLAG_FILTERS = [
  { id: "all", label: "Mọi gói" },
  { id: "flagged", label: "Có vòng quá 48 giờ" },
];
const PRACTICE_TONE = { pending_payment: TONE.wait, active: TONE.ok, completed: TONE.muted, cancelled: TONE.muted };

const practiceLabel = (s) => (PRACTICE_STATUS[s] || s || "").replace("huỷ", "hủy");
const roundLabel = (s) => (ROUND_STATUS[s] || s || "").replace("huỷ", "hủy");
/** Tên vòng do công ty đặt có thể đã mở đầu bằng "Vòng N": không lặp lại. */
const roundTitle = (r) => (/^vòng\s*\d/i.test(r.name || "") ? r.name : `Vòng ${r.order}: ${r.name || ""}`);

function transferStatusOf(row) {
  if (row.status === "paid") {
    return {
      pill: { label: paidViaLabel(row.confirmedVia), icon: CheckCircle2, tone: TONE.ok },
      sub: `Nhận ${fmtDateTime(row.paidAt)}${row.forceNote ? ` · ${row.forceNote}` : ""}`,
    };
  }
  if (row.status === "refund_pending") {
    return { pill: { label: "Chờ hoàn tiền", icon: Undo2, tone: TONE.alert }, sub: row.practice?.cancelReason || `Nhận ${fmtDateTime(row.paidAt)}` };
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
      sub: `Hết hạn ${fmtDateTime(row.paymentExpiresAt)}${row.submittedAt ? " · đã báo chuyển" : ""}`,
    };
  }
  return row.status === "submitted"
    ? { pill: { label: "Đã báo chuyển", icon: Clock, tone: TONE.wait }, sub: `Báo ${fmtDateTime(row.submittedAt)} · hạn ${fmtDateTime(row.paymentExpiresAt)}` }
    : { pill: { label: "Chờ tiền về", icon: Clock, tone: TONE.wait }, sub: `Hạn ${fmtDateTime(row.paymentExpiresAt)}` };
}

function practiceDetails(row) {
  return (
    <>
      <p className={`font-semibold ${TEXT_STRONG}`}>{row.candidate?.name || row.candidate?.email || "Ứng viên"}</p>
      <p className={TEXT_MUTED}>{row.practice?.jobTitle || "Gói luyện"} · {row.company?.name || "Công ty"}</p>
      <p className={TEXT_MUTED}>
        Mã chuyển khoản <span className={`font-mono font-semibold ${TEXT_STRONG}`}>{row.orderRef || "—"}</span>
      </p>
    </>
  );
}

export function AdminCompanyPractices() {
  const [tab, setTab] = useState("pending");
  const [statusFilter, setStatusFilter] = useState("all");
  const [flagFilter, setFlagFilter] = useState("all");
  const [search, setSearch] = useState("");
  // `tab`: tab mà `rows` thuộc về. Đổi tab thì dòng cũ (thanh toán) không được vẽ bằng khung gói luyện và ngược lại.
  const [data, setData] = useState({ loading: true, error: "", rows: [], tab: null });
  const [stats, setStats] = useState(null);
  const [flaggedCount, setFlaggedCount] = useState(0);
  const requestRef = useRef(0);
  const [action, setAction] = useState(null);
  const [statementId, setStatementId] = useState("");

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setData((d) => ({ ...d, loading: true }));
    const practiceQuery = {
      ...(flagFilter === "flagged" ? { flagged: 1 } : {}),
      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
    };
    const [transfers, practices] = await Promise.all([
      adminPracticeApi.transfers(TRANSFER_TABS.includes(tab) ? tab : "pending"),
      adminPracticeApi.list(tab === "practices" ? practiceQuery : { flagged: 1, limit: 1 }),
    ]);
    if (requestId !== requestRef.current) return; // đã đổi tab / bộ lọc, bỏ kết quả cũ
    if (transfers.success) setStats(transfers.stats || null);
    if (practices.success) setFlaggedCount(practices.stats?.flaggedRoundCount || 0);
    const main = tab === "practices" ? practices : transfers;
    setData({
      loading: false,
      error: main.success ? "" : main.error || "Không tải được dữ liệu.",
      rows: (tab === "practices" ? main.practices : main.payments) || [],
      tab,
    });
  }, [tab, flagFilter, statusFilter]);
  useEffect(() => { void load(); }, [load]);

  const rows = data.tab === tab ? data.rows : [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => [r.candidate?.name, r.candidate?.email, r.company?.name, r.jobTitle, r.practice?.jobTitle, r.orderRef, r.payment?.orderRef]
      .some((v) => String(v || "").toLowerCase().includes(q)));
  }, [rows, search]);

  const done = (message) => {
    setAction(null);
    toast.success(message);
    void load();
  };

  const confirmTransfer = (row) => {
    const normal = row.status === "submitted";
    setAction({
      title: `Xác nhận đã nhận ${formatVnd(row.amount)}`,
      description: "Chỉ xác nhận khi sao kê có khoản chuyển đúng mã và đúng số tiền. Gói chuyển sang đang luyện và mở vòng 1 ngay.",
      details: practiceDetails(row),
      warning: row.status === "expired"
        ? `Mã đã hết hạn lúc ${fmtDateTime(row.paymentExpiresAt)}. Chỉ xác nhận khi tiền tới muộn, và ghi lại lý do.`
        : normal ? "" : "Ứng viên chưa bấm «Tôi đã chuyển khoản». Ghi lại căn cứ đối soát.",
      field: normal ? null : { label: "Lý do (bắt buộc)", placeholder: "VD: Sao kê MB 18/12 nhận đủ tiền, đúng mã", minLength: 3 },
      confirmLabel: "Kích hoạt gói",
      onSubmit: async (note) => {
        const res = await adminPracticeApi.confirmTransfer(row.paymentId, normal ? { amount: row.amount } : { force: true, forceNote: note, amount: row.amount });
        if (!res.success) return res.error || "Không xác nhận được.";
        done(`Đã kích hoạt gói luyện cho ${row.candidate?.name || "ứng viên"}.`);
        return "";
      },
    });
  };

  const confirmRefund = (row) => setAction({
    title: `Xác nhận đã hoàn ${formatVnd(row.refundAmount)}`,
    description: "Chỉ xác nhận sau khi đã chuyển khoản hoàn cho ứng viên.",
    details: practiceDetails(row),
    field: { label: "Mã giao dịch chuyển khoản hoàn", placeholder: "VD: FT26353XXXX", minLength: 3 },
    confirmLabel: "Đã hoàn tiền",
    onSubmit: async (ref) => {
      const res = await adminPracticeApi.confirmRefund(row.paymentId, ref);
      if (!res.success) return res.error || "Không ghi nhận được.";
      done("Đã ghi nhận hoàn tiền.");
      return "";
    },
  });

  const cancelPractice = (p) => setAction({
    title: "Hủy gói luyện",
    description: p.cancelPreview
      ? `Hoàn cho ứng viên ${formatVnd(p.cancelPreview.refundAmount)} (giá gói trừ ${formatVnd(p.cancelPreview.consumedAmount)} của các vòng đã xong). Các vòng chưa xong bị hủy.`
      : "Gói chưa thanh toán: hủy, không hoàn tiền.",
    details: (
      <>
        <p className={`font-semibold ${TEXT_STRONG}`}>{p.jobTitle} · {p.company?.name}</p>
        <p className={TEXT_MUTED}>{p.candidate?.name} · {formatVnd(p.totalAmount)}</p>
      </>
    ),
    field: { label: "Lý do hủy (ít nhất 5 ký tự)", placeholder: "VD: Ứng viên xin hủy vì đã nhận việc", minLength: 5 },
    confirmLabel: "Hủy gói",
    danger: true,
    onSubmit: async (reason) => {
      const res = await adminPracticeApi.cancel(p.id, reason);
      if (!res.success) return res.error || "Không hủy được.";
      done(res.refundAmount ? `Đã hủy gói, chờ hoàn ${formatVnd(res.refundAmount)} (tab Hoàn tiền).` : "Đã hủy gói.");
      return "";
    },
  });

  const resolveRound = (p, r, kind) => setAction({
    title: kind === "reopen" ? `Mở lại vòng ${r.order}` : `Hủy vòng ${r.order} và hoàn tiền`,
    description: kind === "reopen"
      ? "Coi là công ty vắng: vòng về chờ xếp lịch để công ty xếp lại, công ty không nhận thêm tiền."
      : `Hoàn ${formatVnd(r.shareAmount)} cho ứng viên và mở vòng sau. Công ty không nhận tiền vòng này.`,
    details: (
      <>
        <p className={`font-semibold ${TEXT_STRONG}`}>{p.jobTitle} · {p.company?.name}</p>
        <p className={TEXT_MUTED}>{roundTitle(r)}{r.date ? ` · ${r.timeSlot} ${r.date}` : ""}</p>
      </>
    ),
    field: { label: "Lý do (ít nhất 5 ký tự)", placeholder: "VD: Công ty không ghi kết quả sau 48 giờ", minLength: 5 },
    confirmLabel: kind === "reopen" ? "Mở lại vòng" : "Hủy vòng",
    danger: kind !== "reopen",
    onSubmit: async (reason) => {
      const res = await adminPracticeApi.resolveRound(p.id, r.id, kind, reason);
      if (!res.success) return res.error || "Không xử lý được.";
      done(kind === "reopen" ? "Đã mở lại vòng." : `Đã hủy vòng, chờ hoàn ${formatVnd(res.refundAmount)}.`);
      return "";
    },
  });

  const s = stats;
  const isTransfers = tab !== "practices";
  const filtersActive = statusFilter !== "all" || flagFilter !== "all";

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader title="Gói luyện công ty" subtitle="Đối soát chuyển khoản, hủy và hoàn tiền, xử lý vòng quá 48 giờ chưa có kết quả." />
        <AdminPageToolbar
          loading={data.loading}
          onRefresh={() => void load()}
          searchTerm={search}
          onSearchChange={setSearch}
          searchPlaceholder="Ứng viên, công ty, vị trí, mã PI…"
        />
      </motion.div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Chờ tiền về"
          value={String(s?.pending.count ?? 0)}
          hint={s?.pending.submitted ? `${s.pending.submitted} đã báo chuyển` : formatVnd(s?.pending.amount ?? 0)}
          icon={Clock}
          tone={VIOLET_TEXT}
          active={tab === "pending"}
          onClick={() => setTab("pending")}
        />
        <StatCard
          label="Hết hạn"
          value={String(s?.expired.count ?? 0)}
          hint="Xác nhận cần lý do"
          icon={Hourglass}
          tone={TEXT_MUTED}
          active={tab === "expired"}
          onClick={() => setTab("expired")}
        />
        <StatCard
          label="Đã nhận"
          value={formatVnd(s?.paid.amount ?? 0)}
          hint={`${s?.paid.count ?? 0} gói, gồm gói đã hoàn`}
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
        <StatCard
          label="Gói luyện"
          value={String(flaggedCount)}
          hint="vòng quá 48 giờ"
          icon={flaggedCount ? AlertTriangle : Presentation}
          tone={flaggedCount ? ROSE_TEXT : VIOLET_TEXT}
          active={tab === "practices"}
          onClick={() => setTab("practices")}
        />
      </div>

      {isTransfers ? null : (
        <AdminListFilterBar
          countText={data.loading ? "Đang tải…" : `${filtered.length} gói`}
          showReset={filtersActive}
          onReset={() => { setStatusFilter("all"); setFlagFilter("all"); }}
        >
          <AdminFilterSelect id="cp-status-filter" label="Trạng thái" value={statusFilter} options={PRACTICE_STATUS_FILTERS} onChange={setStatusFilter} />
          <AdminFilterSelect id="cp-flag-filter" label="Vòng" value={flagFilter} options={FLAG_FILTERS} onChange={setFlagFilter} />
        </AdminListFilterBar>
      )}

      {data.error ? <p className={`rounded-xl border p-3 text-sm ${TONE.alert}`} role="alert">{data.error}</p> : null}

      {isTransfers ? (
        <div className={adminGlassTable}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-sm">
              <thead>
                <tr>
                  <th className={adminThCell}>Ứng viên</th>
                  <th className={adminThCell}>Gói luyện</th>
                  <th className={`${adminThCell} whitespace-nowrap`}>Mã chuyển khoản</th>
                  <th className={adminThCell}>Trạng thái</th>
                  <th className={`${adminThCell} text-right`}>Số tiền</th>
                  <th className={`${adminThCell} text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {!data.loading && filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className={`${adminTdCell} py-12 text-center`}>
                      <Wallet className={`mx-auto mb-2 size-8 ${TEXT_MUTED}`} aria-hidden />
                      <p className={`text-sm ${TEXT_MUTED}`}>
                        {rows.length ? "Không có giao dịch phù hợp." : {
                          pending: "Không có gói nào đang chờ tiền về.",
                          expired: "Không có giao dịch hết hạn cần xem.",
                          paid: "Chưa nhận khoản nào.",
                          refund: "Không có khoản hoàn tiền nào.",
                        }[tab]}
                      </p>
                    </td>
                  </tr>
                )}
                {filtered.map((row) => {
                  const st = transferStatusOf(row);
                  const refunded = Number(row.refundAmount) > 0;
                  return (
                    <tr key={row.paymentId} className={ROW_BORDER}>
                      <td className={adminTdCell}><PersonCell person={row.candidate} /></td>
                      <td className={adminTdCell}>
                        <div className="min-w-0 max-w-[12rem]">
                          <p className={`flex items-center gap-1.5 font-semibold ${TEXT_STRONG}`}>
                            <Presentation size={14} className={`shrink-0 ${VIOLET_TEXT}`} aria-hidden />
                            <span className="truncate" title={row.practice?.jobTitle}>{row.practice?.jobTitle || "Gói luyện"}</span>
                          </p>
                          <p className={`truncate text-xs ${TEXT_MUTED}`}>{row.company?.name || "—"}</p>
                        </div>
                      </td>
                      <td className={adminTdCell}>
                        <RefCell orderRef={row.orderRef} createdAt={row.createdAt} />
                      </td>
                      <td className={adminTdCell}>
                        <StatusPill icon={st.pill.icon} label={st.pill.label} toneClass={st.pill.tone} />
                        <p className={`mt-1 max-w-[10rem] truncate text-xs ${TEXT_MUTED}`} title={st.sub}>{st.sub}</p>
                      </td>
                      <td className={`${adminTdCell} whitespace-nowrap text-right tabular-nums`}>
                        <p className={`font-extrabold ${row.status === "expired" ? TEXT_MUTED : TEXT_STRONG}`}>{formatVnd(row.amount)}</p>
                        {refunded ? <p className={`text-xs font-semibold ${ROSE_TEXT}`}>Hoàn {formatVnd(row.refundAmount)}</p> : null}
                      </td>
                      <td className={`${adminTdCell} text-right`}>
                        <div className="inline-flex items-center gap-2">
                          {(tab === "pending" || tab === "expired") && (
                            <button type="button" data-button-surface="none" onClick={() => confirmTransfer(row)} className={ROW_BTN}>
                              <ShieldCheck size={14} aria-hidden /> Xác nhận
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
      ) : (
        <ul className="grid gap-4">
          {!data.loading && filtered.length === 0 && (
            <li className={`${CARD} py-12 text-center`}>
              <Presentation className={`mx-auto mb-2 size-8 ${TEXT_MUTED}`} aria-hidden />
              <p className={`text-sm ${TEXT_MUTED}`}>{rows.length ? "Không có gói phù hợp." : "Không có gói luyện nào."}</p>
            </li>
          )}
          {filtered.map((p) => (
            <li key={p.id} className={CARD}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={`flex items-center gap-1.5 font-bold ${TEXT_STRONG}`}>
                    <Presentation size={16} className={`shrink-0 ${VIOLET_TEXT}`} aria-hidden />
                    <span className="truncate">{p.jobTitle || "Gói luyện"}</span>
                  </p>
                  <p className={`mt-0.5 text-xs ${TEXT_MUTED}`}>
                    {p.company?.name || "Công ty"}{p.company?.status === "suspended" ? " (bị khóa)" : ""} ·{" "}
                    {p.candidate ? <Link to={`/admin/users/${p.candidate.id}`} className="hover:underline">{p.candidate.name || p.candidate.email}</Link> : "—"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right tabular-nums">
                    <p className={`font-extrabold ${TEXT_STRONG}`}>{formatVnd(p.totalAmount)}</p>
                    {p.payment?.refundAmount ? <p className={`text-xs font-semibold ${ROSE_TEXT}`}>Hoàn {formatVnd(p.payment.refundAmount)}</p> : null}
                  </div>
                  <StatusPill label={practiceLabel(p.status)} toneClass={PRACTICE_TONE[p.status] || TONE.muted} />
                </div>
              </div>

              <ol className="mt-4 space-y-1.5">
                {(p.rounds || []).map((r) => {
                  const flagged = r.status === "scheduled" && r.staleFlaggedAt;
                  return (
                    <li key={r.id} className={`rounded-xl border px-3 py-2 text-xs ${flagged ? TONE.alert : `border-white/5 bg-white/[0.02] ${LIGHT}:border-slate-100 ${LIGHT}:bg-slate-50`}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={flagged ? "" : TEXT_MUTED}>
                          {flagged ? <AlertTriangle className="mr-1 inline size-3.5" aria-hidden /> : null}
                          <span className={`font-semibold ${flagged ? "" : TEXT_STRONG}`}>{roundTitle(r)}</span>
                          {" · "}{roundLabel(r.status)}{r.outcome ? ` · ${ROUND_OUTCOME[r.outcome]}` : ""}{r.date ? ` · ${r.timeSlot} ${r.date}` : ""}
                          {flagged ? " · quá 48 giờ chưa có kết quả" : ""}
                        </span>
                        {flagged && (
                          <span className="flex gap-2">
                            <button type="button" data-button-surface="none" className={ROW_BTN} onClick={() => resolveRound(p, r, "reopen")}>
                              <RotateCcw size={13} aria-hidden /> Mở lại
                            </button>
                            <button type="button" data-button-surface="none" className={ROW_BTN} onClick={() => resolveRound(p, r, "cancel_round")}>
                              <Ban size={13} aria-hidden /> Hủy vòng, hoàn {formatVnd(r.shareAmount)}
                            </button>
                          </span>
                        )}
                      </div>
                      <RoundHistory events={r.events} />
                    </li>
                  );
                })}
              </ol>

              {["active", "pending_payment"].includes(p.status) && (
                <div className="mt-4 flex justify-end">
                  <button type="button" data-button-surface="none" className={`${ROW_BTN} ${ROSE_TEXT}`} onClick={() => cancelPractice(p)}>
                    <Ban size={14} aria-hidden /> Hủy gói{p.cancelPreview ? ` (hoàn ${formatVnd(p.cancelPreview.refundAmount)})` : ""}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ActionDialog action={action} onClose={() => setAction(null)} />
      <SepayStatementDialog paymentId={statementId} onClose={() => setStatementId("")} />
    </div>
  );
}
