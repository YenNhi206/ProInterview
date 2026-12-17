import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, Mail, MailCheck } from "lucide-react";
import { companyApi } from "../../api/companyApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { confirmDialog } from "../shared/ConfirmDialog.jsx";
import {
  CompanyDialogShell,
  DIALOG_BTN_GHOST,
  DIALOG_BTN_PRIMARY,
  DIALOG_INPUT,
  DIALOG_LABEL,
} from "./CompanyFormDialog.jsx";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const NOTE_BOX = `mt-5 space-y-2 rounded-xl border border-violet-400/30 bg-violet-500/10 px-4 py-3 text-xs text-violet-100 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#4c1d95]`;
const fmtDate = (d) => new Date(d).toLocaleDateString("vi-VN");

/**
 * Mời Company Moderator cho công ty (CO-02). Quyết định 7: mỗi công ty 1 HR,
 * nên hiện HR đang giữ và lời mời chờ nhận để admin biết vì sao không mời thêm được.
 * Server tự gửi email chứa liên kết; gửi lỗi (hoặc HR không thấy thư) thì admin sao chép liên kết gửi tay.
 * "Gửi lại" tạo lời mời mới cho cùng email (mã cũ chỉ lưu hash nên không gửi lại được), lời mời cũ bị thu hồi.
 */
export function CompanyInviteDialog({ company, onClose, onChanged }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [ctx, setCtx] = useState({ loading: true, moderators: [], pending: [] });
  const [revokingId, setRevokingId] = useState("");

  const loadContext = useCallback(async () => {
    setCtx((s) => ({ ...s, loading: true }));
    const res = await tryApi(() => companyApi.getCompany(company._id), { fallback: "Không tải được HR hiện tại của công ty." });
    const now = Date.now();
    setCtx({
      loading: false,
      moderators: res.success ? (res.moderators || []).filter((m) => m.isActive !== false) : [],
      pending: res.success
        ? (res.invites || []).filter((i) => i.status === "pending" && new Date(i.expiresAt).getTime() > now)
        : [],
    });
  }, [company._id]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const send = async (e, resendTo) => {
    e?.preventDefault?.();
    const clean = (resendTo || email).trim();
    if (!clean) return;
    setBusy(true);
    const res = await tryApi(() => companyApi.inviteModerator(company._id, clean), { fallback: "Không tạo được lời mời." });
    setBusy(false);
    if (res.success) {
      setResult(res);
      onChanged?.();
    } else {
      // 409 khi công ty đã có HR hoặc lời mời chờ nhận cho người khác: tải lại để hiện lý do.
      void loadContext();
    }
  };

  const revoke = async (invite) => {
    const ok = await confirmDialog({
      title: "Thu hồi lời mời?",
      message: `Liên kết mời gửi tới ${invite.email} sẽ không dùng được nữa.`,
      confirmLabel: "Thu hồi",
      tone: "danger",
    });
    if (!ok) return;
    setRevokingId(invite._id);
    const res = await tryApi(() => companyApi.revokeInvite(company._id, invite._id), {
      fallback: "Không thu hồi được lời mời.",
      successMessage: "Đã thu hồi lời mời.",
    });
    setRevokingId("");
    if (res.success) onChanged?.();
    await loadContext();
  };

  const copy = async () => {
    if (!result?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(result.inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const hasHolder = ctx.moderators.length > 0 || ctx.pending.length > 0;

  return (
    <CompanyDialogShell
      titleId="company-invite-title"
      icon={Mail}
      title="Mời HR (Company Moderator)"
      subtitle={
        <>
          HR của <strong className={`text-white ${LIGHT}:text-slate-900`}>{company.name}</strong> soạn câu hỏi, rubric và đăng tin tuyển dụng.
        </>
      }
      busy={busy}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      {!result && hasHolder ? (
        <div className={NOTE_BOX}>
          <p className="font-bold">Mỗi công ty chỉ có 1 HR.</p>
          {ctx.moderators.map((m) => (
            <p key={m._id}>
              Đang giữ: <strong>{m.name || m.email}</strong> ({m.email}). Chỉ mời lại được đúng email này; muốn đổi người thì khóa tài khoản
              này ở trang Người dùng trước.
            </p>
          ))}
          {ctx.pending.map((i) => (
            <div key={i._id} className="flex items-center justify-between gap-2">
              <span>
                Chờ nhận: <strong>{i.email}</strong> (hết hạn {fmtDate(i.expiresAt)})
              </span>
              <span className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  disabled={busy || revokingId === i._id}
                  onClick={() => void send(null, i.email)}
                  title="Tạo liên kết mới và gửi lại email; liên kết cũ hết hiệu lực"
                  className={`rounded-full border border-violet-300/40 px-3 py-1 font-bold hover:bg-violet-500/15 disabled:opacity-50 ${LIGHT}:border-[#c4b5fd] ${LIGHT}:hover:bg-white`}
                >
                  Gửi lại
                </button>
                <button
                  type="button"
                  disabled={busy || revokingId === i._id}
                  onClick={() => void revoke(i)}
                  className={`rounded-full border border-rose-400/40 px-3 py-1 font-bold text-rose-300 hover:bg-rose-500/10 disabled:opacity-50 ${LIGHT}:border-rose-200 ${LIGHT}:text-rose-700 ${LIGHT}:hover:bg-rose-50`}
                >
                  {revokingId === i._id ? "Đang thu hồi…" : "Thu hồi"}
                </button>
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {!result ? (
        <form onSubmit={send} className="mt-5 space-y-4">
          <div>
            <label htmlFor="company-invite-email" className={DIALOG_LABEL}>Email HR *</label>
            <input
              id="company-invite-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hr@company.com"
              className={DIALOG_INPUT}
            />
            <p className="mt-1.5 text-xs text-slate-400">
              Hệ thống gửi email chứa liên kết tạo tài khoản (hiệu lực 7 ngày). Email chưa dùng cho tài khoản ứng viên, cố vấn hay công ty khác.
            </p>
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" disabled={busy} onClick={onClose} className={DIALOG_BTN_GHOST}>Đóng</button>
            <button type="submit" disabled={busy || ctx.loading || !email.trim()} className={DIALOG_BTN_PRIMARY}>
              {busy ? "Đang gửi…" : "Gửi lời mời"}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-5 space-y-4">
          <div
            className={
              result.emailSent
                ? `rounded-xl border border-[#93f72b]/35 bg-[#93f72b]/10 p-4 ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#f3fde6]`
                : `rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 ${LIGHT}:border-amber-300 ${LIGHT}:bg-amber-50`
            }
          >
            {result.emailSent ? (
              <p className={`flex items-center gap-2 text-sm font-bold text-[#93f72b] ${LIGHT}:text-[#3f6212]`}>
                <MailCheck className="size-4" aria-hidden /> Đã gửi email lời mời tới {result.invite?.email}
              </p>
            ) : (
              <p className={`flex items-center gap-2 text-sm font-bold text-amber-300 ${LIGHT}:text-amber-800`}>
                <AlertTriangle className="size-4" aria-hidden /> Đã tạo lời mời nhưng chưa gửi được email
              </p>
            )}
            <p className={`mt-1 text-xs text-slate-300 ${LIGHT}:text-slate-600`}>
              {result.emailSent
                ? "HR không thấy thư thì nhắc kiểm tra mục Thư rác, hoặc gửi tay liên kết dưới đây."
                : `${result.emailError || "Máy chủ gửi email lỗi."} Sao chép liên kết và gửi tay cho HR.`}{" "}
              Liên kết hết hạn ngày {fmtDate(result.expiresAt)}.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <input
                readOnly
                value={result.inviteUrl}
                onFocus={(e) => e.target.select()}
                aria-label="Liên kết mời"
                className={`${DIALOG_INPUT} mt-0 font-mono text-xs`}
              />
              <button type="button" onClick={() => void copy()} className={`${DIALOG_BTN_GHOST} shrink-0 gap-1.5 px-4`}>
                {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                {copied ? "Đã chép" : "Sao chép"}
              </button>
            </div>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className={DIALOG_BTN_PRIMARY}>Xong</button>
          </div>
        </div>
      )}
    </CompanyDialogShell>
  );
}
