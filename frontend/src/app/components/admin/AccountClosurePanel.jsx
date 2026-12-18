import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { AlertTriangle, Ban, ChevronDown, RefreshCw } from "lucide-react";
import { financeRequest } from "../../api/financeOperationsApi.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import MoneyInput from "../shared/MoneyInput.jsx";
import { adminGlassTable } from "./AdminPageShell.jsx";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const INPUT = `mt-1.5 block w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20 ${LIGHT}:border-slate-200 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`;
const LABEL = `block text-sm font-semibold text-slate-200 ${LIGHT}:text-slate-700`;

function Fact({ label, value }) {
  return (
    <div className={`rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50`}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`mt-1 text-lg font-extrabold tabular-nums ${TEXT_STRONG}`}>{value}</p>
    </div>
  );
}

/** Vùng nguy hiểm: xem ràng buộc, giải ngân số dư cố vấn, rồi đóng tài khoản vĩnh viễn. */
export function AccountClosurePanel({ userId, onClosed }) {
  const [open, setOpen] = useState(false);
  const [impact, setImpact] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      setImpact((await financeRequest(`/api/admin/users/${userId}/impact`)).impact);
    } catch (err) {
      setError(err.message);
    }
  }, [userId]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const act = async (kind) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (kind === "close") {
        await financeRequest(`/api/admin/users/${userId}/close`, "POST", { confirmUserId: userId, reason });
        setMessage("Đã đóng tài khoản và đăng xuất mọi phiên.");
        onClosed?.();
      } else {
        await financeRequest(`/api/admin/mentors/${impact.mentor.mentorId}/payouts`, "POST", { amount: Number(amount), reason });
        setMessage("Đã tạo yêu cầu giải ngân. Mở mục Rút tiền cố vấn để duyệt và ghi nhận chuyển khoản.");
        setAmount("");
      }
      await load();
    } catch (err) {
      await load();
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const closed = Boolean(impact?.user?.accountClosedAt);
  const emailOk = impact && confirm.trim().toLowerCase() === impact.user.email;
  const canSubmit = impact && !busy && impact.canClose && reason.trim().length >= 3 && emailOk;

  return (
    <section className={`${adminGlassTable} border-rose-500/25 ${LIGHT}:border-rose-200`}>
      <button
        type="button"
        data-button-surface="none"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 p-5 text-left sm:p-6"
      >
        <span className="flex items-center gap-3">
          <span className={`flex size-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-600`}>
            <AlertTriangle size={20} aria-hidden />
          </span>
          <span>
            <span className={`block font-headline text-lg font-extrabold ${TEXT_STRONG}`}>Đóng tài khoản vĩnh viễn</span>
            <span className={`block text-xs ${TEXT_MUTED}`}>
              Khác với khóa: không mở lại được, thông tin cá nhân bị ẩn danh. Chỉ dùng khi người dùng yêu cầu hoặc vi phạm nghiêm trọng.
            </span>
          </span>
        </span>
        <ChevronDown size={20} className={`shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open ? (
        <div className={`space-y-5 border-t border-white/10 p-5 sm:p-6 ${LIGHT}:border-slate-100`}>
          <div className="flex items-center justify-between gap-3">
            <p className={`text-sm font-bold ${TEXT_STRONG}`}>Những gì đang ràng buộc tài khoản</p>
            <button
              type="button"
              onClick={() => void load()}
              className={`inline-flex items-center gap-1.5 text-xs font-bold text-violet-300 hover:underline ${LIGHT}:text-violet-700`}
            >
              <RefreshCw size={13} aria-hidden /> Kiểm tra lại
            </button>
          </div>

          {error ? (
            <p role="alert" className={`rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300 ${LIGHT}:border-rose-200 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-700`}>
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" className={`rounded-xl border border-[#93f72b]/30 bg-[#93f72b]/10 px-4 py-3 text-sm text-[#93f72b] ${LIGHT}:text-[#3f6212]`}>
              {message}
            </p>
          ) : null}
          {!impact && !error ? <p className={`text-sm ${TEXT_MUTED}`}>Đang kiểm tra các ràng buộc…</p> : null}

          {impact ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <Fact label="Khóa học đã mua" value={impact.asStudent.activeEnrollments} />
                <Fact label="Buổi hẹn chưa kết thúc" value={impact.asStudent.unusedPaidBookings} />
                <Fact label="Giao dịch còn vướng" value={impact.asStudent.heldPayments} />
              </div>

              {impact.mentor ? (
                <div className={`space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50`}>
                  <p className={`text-sm font-bold ${TEXT_STRONG}`}>Ví cố vấn</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Fact label="Đang giữ" value={formatVnd(impact.mentor.finance.clearingBalance)} />
                    <Fact label="Khả dụng" value={formatVnd(impact.mentor.finance.availableBalance)} />
                    <Fact label="Chờ rút" value={formatVnd(impact.mentor.finance.pendingBalance)} />
                  </div>
                  <p className={`text-sm ${TEXT_MUTED}`}>
                    {impact.mentor.payoutAccount
                      ? `Tài khoản nhận: ${impact.mentor.payoutAccount.bankName} · ${impact.mentor.payoutAccount.maskedNumber} · ${impact.mentor.payoutAccount.accountName}`
                      : "Cố vấn chưa lưu tài khoản nhận tiền."}
                  </p>
                  {impact.mentor.finance.availableBalance > 0 && !closed ? (
                    <div className="flex flex-wrap items-end gap-3">
                      <label className={`${LABEL} min-w-[12rem] flex-1`}>
                        Số tiền giải ngân (cần nhập lý do bên dưới)
                        <MoneyInput
                          min={1}
                          max={impact.mentor.finance.availableBalance}
                          value={amount}
                          onValueChange={setAmount}
                          placeholder={`Tối đa ${formatVnd(impact.mentor.finance.availableBalance)}`}
                          inputClassName={INPUT}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy || reason.trim().length < 3 || !Number(amount)}
                        onClick={() => void act("payout")}
                        className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-500 disabled:opacity-40"
                      >
                        Tạo yêu cầu giải ngân
                      </button>
                    </div>
                  ) : null}
                  <Link className={`inline-block text-sm font-bold text-violet-300 hover:underline ${LIGHT}:text-violet-700`} to="/admin/payouts">
                    Xem yêu cầu rút tiền →
                  </Link>
                </div>
              ) : null}

              {impact.blockers.length > 0 ? (
                <div className={`rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200 ${LIGHT}:border-amber-300 ${LIGHT}:bg-amber-50 ${LIGHT}:text-amber-900`}>
                  <p className="font-bold">Cần xử lý trước khi đóng:</p>
                  <ul className="mt-1 list-inside list-disc space-y-0.5">
                    {impact.blockers.map((b) => (
                      <li key={b.code}>{b.message}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                !closed && <p className={`text-sm font-semibold text-[#93f72b] ${LIGHT}:text-[#3f6212]`}>Không còn ràng buộc, có thể đóng tài khoản.</p>
              )}

              {closed ? (
                <p className={`text-sm font-bold ${TEXT_MUTED}`}>Tài khoản đã đóng.</p>
              ) : (
                <div className="space-y-4">
                  <label className={LABEL}>
                    Lý do (ghi vào nhật ký, tối thiểu 3 ký tự)
                    <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={INPUT} />
                  </label>
                  <label className={LABEL}>
                    Gõ <strong className="select-all text-rose-400">{impact.user.email}</strong> để xác nhận
                    <input value={confirm} onChange={(e) => setConfirm(e.target.value)} className={INPUT} autoComplete="off" />
                  </label>
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={() => void act("close")}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Ban size={16} aria-hidden /> Đóng tài khoản vĩnh viễn
                  </button>
                </div>
              )}
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
