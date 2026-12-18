import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import { BookOpen, CheckCircle2, Clock, Copy, Hourglass, ShieldCheck, ShoppingCart, Tag } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { SepayStatementButton, SepayStatementDialog, isPiOrderRef } from "../../components/admin/SepayStatementDialog.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import {
  AdminPageHeader,
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid2,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog.jsx";

/**
 * A-04: xác nhận chuyển khoản khóa học khi SePay không tự khớp.
 * Một dòng = một lần trả (`GET /api/admin/payments/course-transfers?status=`): khóa mua lẻ, hoặc cả đơn giỏ hàng.
 */

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const VIOLET_TEXT = `text-violet-300 ${LIGHT}:text-[#6d28d9]`;
const LIME_TEXT = `text-[#93f72b] ${LIGHT}:text-[#3f6212]`;
const INPUT = `mt-2 block w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white outline-none focus:border-violet-500/50 ${LIGHT}:border-slate-300 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`;
const DIALOG = `border border-white/10 bg-[#0d061a] text-white shadow-2xl backdrop-blur-2xl sm:max-w-md ${LIGHT}:border-slate-200 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`;
const BOX = `rounded-xl border border-white/10 bg-white/[0.04] p-3 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50`;
const BTN_LIME = "rounded-xl border border-[#7fd925] bg-[#93f72b] px-5 py-2 text-sm font-bold text-[#131f00] transition hover:bg-[#a8ff4e] disabled:opacity-50";
const BTN_GHOST = `rounded-xl border border-white/10 px-4 py-2 text-sm font-semibold ${TEXT_MUTED} transition hover:bg-white/5 disabled:opacity-50 ${LIGHT}:border-slate-300`;

const TONE = {
  wait: `border-violet-400/40 bg-violet-500/15 text-violet-200 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`,
  ok: `border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`,
  muted: `border-white/15 bg-white/5 text-slate-400 ${LIGHT}:border-slate-300 ${LIGHT}:bg-slate-100 ${LIGHT}:text-slate-600`,
};
const KIND_FILTERS = [
  { id: "all", label: "Mọi kiểu mua" },
  { id: "single", label: "Mua lẻ" },
  { id: "cart", label: "Giỏ hàng" },
];
const MIN_NOTE = 3;
const PAID_LABEL = { sepay: "SePay tự khớp", admin: "Admin xác nhận" };

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "");

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Đã sao chép mã chuyển khoản.");
  } catch {
    toast.error("Không sao chép được.");
  }
}

function StatCard({ label, value, hint, icon: Icon, tone, active, onClick }) {
  return (
    <button
      type="button"
      data-button-surface="none"
      onClick={onClick}
      aria-pressed={active}
      className={`glass-card flex w-full items-start justify-between gap-2 rounded-2xl border bg-white/[0.03] p-5 text-left shadow-xl backdrop-blur-md transition-all hover:border-violet-500/40 ${
        active ? `border-[#93f72b]/60 ring-1 ring-[#93f72b]/40 ${LIGHT}:border-[#8037f4] ${LIGHT}:ring-[#8037f4]/30` : "border-white/10"
      }`}
    >
      <div className="min-w-0">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <p className={`text-xl font-extrabold tabular-nums tracking-tight ${TEXT_STRONG}`}>{value}</p>
        <p className={`mt-1 text-xs ${TEXT_MUTED}`}>{hint}</p>
      </div>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] ${tone}`}>
        <Icon size={18} strokeWidth={2.2} aria-hidden />
      </span>
    </button>
  );
}

function statusOf(row) {
  if (row.status === "paid") {
    return {
      pill: { label: PAID_LABEL[row.confirmedVia] || "Đã thanh toán", icon: CheckCircle2, tone: TONE.ok },
      sub: `Nhận ${fmtDateTime(row.paidAt)}${row.note ? ` · ${row.note}` : ""}`,
    };
  }
  if (row.expired) {
    return {
      pill: { label: "Quá hạn", icon: Hourglass, tone: TONE.muted },
      sub: `Hết hạn ${fmtDateTime(row.paymentExpiresAt)}${row.submittedAt ? " · đã báo chuyển" : ""}`,
    };
  }
  return row.submittedAt
    ? { pill: { label: "Đã báo chuyển", icon: Clock, tone: TONE.wait }, sub: `Báo ${fmtDateTime(row.submittedAt)} · hạn ${fmtDateTime(row.paymentExpiresAt)}` }
    : { pill: { label: "Chờ tiền về", icon: Clock, tone: TONE.wait }, sub: `Hạn ${fmtDateTime(row.paymentExpiresAt)}` };
}

function ItemsCell({ row }) {
  const [first, ...rest] = row.items;
  const all = row.items.map((it) => it.title).join("\n");
  return (
    <div className="min-w-0 max-w-[12rem]" title={all}>
      <p className={`flex items-center gap-1.5 font-semibold ${TEXT_STRONG}`}>
        {row.kind === "cart"
          ? <ShoppingCart size={14} className={`shrink-0 ${VIOLET_TEXT}`} aria-hidden />
          : <BookOpen size={14} className={`shrink-0 ${VIOLET_TEXT}`} aria-hidden />}
        <span className="truncate">{first?.title || "Khóa học"}</span>
      </p>
      <p className={`mt-0.5 truncate text-xs ${TEXT_MUTED}`}>
        {rest.length ? `+${rest.length} khóa khác · giỏ hàng` : first?.mentorName || "Mua lẻ"}
        {row.couponCode ? (
          <span className="ml-1 inline-flex items-center gap-1"><Tag size={11} aria-hidden />{row.couponCode}</span>
        ) : null}
      </p>
    </div>
  );
}

export function AdminCoursePayments() {
  const [tab, setTab] = useState("pending");
  const [kind, setKind] = useState("all");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Sao kê SePay theo mã PI (đơn giỏ hàng dùng mã chung của cả đơn). */
  const [statement, setStatement] = useState(null);

  const load = useCallback(async (status) => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getCourseTransfers(status), { fallback: "Không tải được học phí khóa học." });
    if (res.success) {
      setRows(res.payments || []);
      setStats(res.stats || null);
    }
    setLoading(false);
  }, []);
  useEffect(() => { void load(tab); }, [load, tab]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (kind !== "all" && r.kind !== kind) return false;
      if (!q) return true;
      return [r.user?.name, r.user?.email, r.orderRef, r.couponCode, ...r.items.map((it) => it.title), ...r.items.map((it) => it.mentorName)]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [rows, kind, search]);

  const openConfirm = (row) => {
    setDialog(row);
    setNote("");
    setError("");
  };

  const late = Boolean(dialog?.expired);
  const noteOk = !late || note.trim().length >= MIN_NOTE;

  const confirm = async () => {
    const row = dialog;
    const forceNote = note.trim() || "Admin xác nhận sau khi đối chiếu sao kê (SePay không tự khớp)";
    setBusy(true);
    setError("");
    const res = await tryApi(
      () => row.kind === "cart"
        ? adminApi.confirmCartOrderPayment(row.id, { force: true, forceNote, amount: row.amount })
        : adminApi.confirmEnrollmentTransferPayment(row.id, { force: true, forceNote }),
      { silent: true },
    );
    setBusy(false);
    if (!res.success) {
      setError(res.error || "Không xác nhận được.");
      return;
    }
    const n = row.items.length;
    toast.success(`Đã mở ${n > 1 ? `${n} khóa` : "khóa học"} cho ${row.user?.name || "ứng viên"}.`);
    setDialog(null);
    await load(tab);
  };

  const s = stats;

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader
          kicker="Xác nhận chuyển khoản"
          title="Khóa học"
          subtitle="SePay tự mở khóa khi khớp mã và số tiền. Đơn giỏ hàng chung một mã, xác nhận một lần cho cả đơn."
        />
        <AdminPageToolbar
          loading={loading}
          onRefresh={() => void load(tab)}
          searchTerm={search}
          onSearchChange={setSearch}
          searchPlaceholder="Tên, email, mã PI, khóa học, mentor…"
        />
      </motion.div>

      <div className={adminStatGrid2}>
        <StatCard
          label="Chờ tiền về"
          value={String(s?.pending.count ?? 0)}
          hint={`${formatVnd(s?.pending.amount ?? 0)}${s?.pending.submitted ? ` · ${s.pending.submitted} đã báo chuyển` : ""}`}
          icon={Clock}
          tone={VIOLET_TEXT}
          active={tab === "pending"}
          onClick={() => setTab("pending")}
        />
        <StatCard
          label="Đã nhận"
          value={formatVnd(s?.paid.amount ?? 0)}
          hint={`${s?.paid.count ?? 0} lần thanh toán · SePay và admin xác nhận`}
          icon={CheckCircle2}
          tone={LIME_TEXT}
          active={tab === "paid"}
          onClick={() => setTab("paid")}
        />
      </div>

      <AdminListFilterBar
        countText={loading ? "Đang tải…" : `${filtered.length} lần thanh toán`}
        showReset={kind !== "all"}
        onReset={() => setKind("all")}
      >
        <AdminFilterSelect id="course-kind-filter" label="Kiểu mua" value={kind} options={KIND_FILTERS} onChange={setKind} />
      </AdminListFilterBar>

      <div className={adminGlassTable}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr>
                <th className={adminThCell}>Ứng viên</th>
                <th className={adminThCell}>Khóa học</th>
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
                    <BookOpen className={`mx-auto mb-2 size-8 ${TEXT_MUTED}`} aria-hidden />
                    <p className={`text-sm ${TEXT_MUTED}`}>
                      {rows.length
                        ? "Không có thanh toán phù hợp."
                        : tab === "pending"
                          ? "Không có khóa học nào đang chờ tiền về."
                          : "Chưa có học phí khóa học nào."}
                    </p>
                  </td>
                </tr>
              )}
              {filtered.map((row) => {
                const st = statusOf(row);
                const pi = isPiOrderRef(row.orderRef);
                return (
                  <tr key={`${row.kind}-${row.id}`} className="border-t border-white/5 [html[data-workspace-theme=light]_&]:border-slate-100">
                    <td className={adminTdCell}>
                      <div className="flex min-w-0 items-center">
                        <div className="min-w-0 max-w-[10rem]">
                          {row.user ? (
                            <Link to={`/admin/users/${row.user.id}`} className={`block truncate font-semibold hover:underline ${TEXT_STRONG}`}>{row.user.name || row.user.email}</Link>
                          ) : (
                            <p className={`font-semibold ${TEXT_STRONG}`}>—</p>
                          )}
                          <p className={`truncate text-xs ${TEXT_MUTED}`} title={row.user?.email || ""}>{row.user?.email || ""}</p>
                        </div>
                      </div>
                    </td>
                    <td className={adminTdCell}><ItemsCell row={row} /></td>
                    <td className={adminTdCell}>
                      {row.orderRef ? (
                        <button
                          type="button"
                          data-button-surface="none"
                          title="Sao chép mã"
                          onClick={() => void copyText(row.orderRef)}
                          className={`group inline-flex max-w-[12rem] items-center gap-1.5 font-mono text-xs font-semibold ${TEXT_STRONG} hover:underline`}
                        >
                          <span className="truncate">{row.orderRef}</span>
                          <Copy size={12} className={`shrink-0 opacity-60 group-hover:opacity-100 ${VIOLET_TEXT}`} aria-hidden />
                        </button>
                      ) : "—"}
                      <p className={`mt-0.5 whitespace-nowrap text-xs ${TEXT_MUTED}`}>Tạo {fmtDateTime(row.createdAt)}</p>
                    </td>
                    <td className={adminTdCell}>
                      <StatusPill icon={st.pill.icon} label={st.pill.label} toneClass={st.pill.tone} />
                      <p className={`mt-1 max-w-[10rem] truncate text-xs ${TEXT_MUTED}`} title={st.sub}>{st.sub}</p>
                    </td>
                    <td className={`${adminTdCell} whitespace-nowrap text-right font-extrabold tabular-nums ${row.expired ? TEXT_MUTED : TEXT_STRONG}`}>
                      {formatVnd(row.amount)}
                    </td>
                    <td className={`${adminTdCell} text-right`}>
                      <div className="inline-flex items-center gap-2">
                        {row.status !== "paid" && (
                          <button
                            type="button"
                            data-button-surface="none"
                            onClick={() => openConfirm(row)}
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold"
                          >
                            <ShieldCheck size={14} aria-hidden /> Xác nhận
                          </button>
                        )}
                        {pi ? <SepayStatementButton onClick={() => setStatement({ ref: row.orderRef, amount: row.amount })} /> : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <SepayStatementDialog orderRef={statement?.ref || ""} expectedAmount={statement?.amount || 0} onClose={() => setStatement(null)} />

      <Dialog open={Boolean(dialog)} onOpenChange={(open) => !open && !busy && setDialog(null)}>
        <DialogContent className={DIALOG}>
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold">Xác nhận đã nhận {formatVnd(dialog?.amount ?? 0)}</DialogTitle>
            <DialogDescription className={`text-xs ${TEXT_MUTED}`}>
              Chỉ xác nhận khi sao kê có khoản chuyển đúng mã và đúng số tiền. Khóa học mở ngay và mentor được ghi thu nhập, không hoàn tác được ở trang này.
            </DialogDescription>
          </DialogHeader>
          {dialog ? (
            <div className={`${BOX} space-y-2 text-sm`}>
              <p className={`font-semibold ${TEXT_STRONG}`}>{dialog.user?.name || dialog.user?.email}</p>
              <ul className="space-y-1">
                {dialog.items.map((it) => (
                  <li key={it.enrollmentId} className="flex items-baseline justify-between gap-3">
                    <span className={`min-w-0 truncate ${TEXT_MUTED}`} title={it.title}>{it.title}</span>
                    <span className={`shrink-0 tabular-nums ${TEXT_STRONG}`}>{formatVnd(it.price)}</span>
                  </li>
                ))}
              </ul>
              <p className={TEXT_MUTED}>
                Mã chuyển khoản <span className={`font-mono font-semibold ${TEXT_STRONG}`}>{dialog.orderRef || "—"}</span>
                {dialog.couponCode ? ` · mã giảm ${dialog.couponCode}` : ""}
              </p>
            </div>
          ) : null}
          {late ? (
            <p className={`rounded-xl border border-violet-400/30 bg-violet-500/10 p-3 text-xs ${VIOLET_TEXT} ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc]`}>
              Đơn đã quá hạn lúc {fmtDateTime(dialog?.paymentExpiresAt)}. Chỉ xác nhận khi tiền tới muộn, và ghi lại lý do.
            </p>
          ) : null}
          <label className={`block text-xs font-medium ${TEXT_MUTED}`}>
            {late ? "Lý do (bắt buộc)" : "Ghi chú (tùy chọn)"}
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder={late ? "VD: Sao kê MB 18/12 nhận đủ tiền, tới sau hạn 10 phút" : "VD: Đối chiếu sao kê MB 18/12"}
              className={INPUT}
            />
          </label>
          {error ? <p className="text-xs font-semibold text-rose-400">{error}</p> : null}
          <DialogFooter className="gap-2 sm:gap-2">
            <button type="button" data-button-surface="none" disabled={busy} onClick={() => setDialog(null)} className={BTN_GHOST}>Hủy</button>
            <button type="button" data-button-surface="none" disabled={busy || !noteOk} onClick={() => void confirm()} className={BTN_LIME}>
              {busy ? "Đang xác nhận…" : dialog?.items.length > 1 ? `Mở ${dialog.items.length} khóa` : "Mở khóa học"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
