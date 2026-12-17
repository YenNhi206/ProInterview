import { useState } from "react";
import { createPortal } from "react-dom";
import { Building2, X } from "lucide-react";
import { companyApi } from "../../api/companyApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { COMPANY_SIZE_OPTIONS } from "../../utils/admin/companyDisplay.js";

const LIGHT = "[html[data-workspace-theme=light]_&]";
export const DIALOG_PANEL = `relative z-10 max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-2xl border border-white/10 bg-[#1a1530] p-6 shadow-2xl ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white`;
export const DIALOG_LABEL = "block text-[11px] font-black uppercase tracking-widest text-slate-400";
export const DIALOG_INPUT = `mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-violet-400 ${LIGHT}:border-slate-200 ${LIGHT}:bg-slate-50 ${LIGHT}:text-slate-900`;
export const DIALOG_BTN_GHOST = `inline-flex h-10 items-center rounded-full border border-white/15 bg-white/5 px-5 text-sm font-bold text-white hover:bg-white/10 disabled:opacity-50 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white ${LIGHT}:text-[#23252f] ${LIGHT}:hover:bg-[#efe9fc]`;
export const DIALOG_BTN_PRIMARY = `inline-flex h-10 items-center gap-2 rounded-full border border-[#93f72b]/40 bg-[#93f72b]/15 px-5 text-sm font-bold text-[#93f72b] hover:bg-[#93f72b] hover:text-[#131f00] disabled:opacity-40 ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b] ${LIGHT}:text-[#131f00]`;

/** Khung hộp thoại dùng chung cho trang Đối tác doanh nghiệp. */
export function CompanyDialogShell({ titleId, icon: Icon, title, subtitle, busy, onClose, maxWidth = "max-w-lg", children }) {
  // Portal ra body: trong khung admin, CSS nền tối ghi đè màu nền sáng của hộp thoại.
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={`${DIALOG_PANEL} ${maxWidth}`}>
        <button
          type="button"
          aria-label="Đóng"
          disabled={busy}
          onClick={onClose}
          className={`absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:text-white ${LIGHT}:hover:text-slate-900`}
        >
          <X className="size-5" />
        </button>
        <div className="flex items-start gap-3">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/40 bg-violet-500/10 text-violet-300 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 pr-6">
            <h3 id={titleId} className={`text-lg font-black text-white ${LIGHT}:text-slate-900`}>{title}</h3>
            {subtitle ? <p className={`mt-1 text-sm text-slate-300 ${LIGHT}:text-slate-600`}>{subtitle}</p> : null}
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const EMPTY = { name: "", industry: "", size: "", website: "", address: "", taxCode: "", description: "" };

/**
 * Thêm công ty mới (`company` null) hoặc sửa thông tin công ty có sẵn.
 * @param {{ company?: object | null, onClose: () => void, onSaved: (company: object) => void }} props
 */
export function CompanyFormDialog({ company = null, onClose, onSaved }) {
  const editing = Boolean(company?._id);
  const [form, setForm] = useState(() => (editing ? { ...EMPTY, ...pick(company) } : EMPTY));
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Giá trị quy mô cũ không có trong danh sách vẫn phải chọn được, không thì lưu sẽ xóa mất.
  const sizeOptions = COMPANY_SIZE_OPTIONS.some((o) => o.id === form.size)
    ? COMPANY_SIZE_OPTIONS
    : [...COMPANY_SIZE_OPTIONS, { id: form.size, label: form.size }];

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setBusy(true);
    const res = await tryApi(
      () => (editing ? companyApi.updateCompany(company._id, form) : companyApi.createCompany(form)),
      {
        fallback: editing ? "Không lưu được thông tin công ty." : "Không tạo được công ty.",
        successMessage: editing ? "Đã lưu thông tin công ty." : "Đã thêm công ty.",
      },
    );
    setBusy(false);
    if (res.success) onSaved(res.company);
  };

  return (
    <CompanyDialogShell
      titleId="company-form-title"
      icon={Building2}
      title={editing ? `Sửa thông tin ${company.name}` : "Thêm đối tác doanh nghiệp"}
      subtitle={editing ? null : "Sau khi thêm, mời 1 HR (Company Moderator) để công ty soạn câu hỏi, rubric và đăng tin tuyển dụng."}
      busy={busy}
      onClose={onClose}
    >
      <form onSubmit={submit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="company-name" className={DIALOG_LABEL}>Tên công ty *</label>
          <input id="company-name" required maxLength={150} value={form.name} onChange={set("name")} placeholder="Ví dụ: VNG Corporation" className={DIALOG_INPUT} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="company-industry" className={DIALOG_LABEL}>Lĩnh vực</label>
            <input id="company-industry" maxLength={120} value={form.industry} onChange={set("industry")} placeholder="CNTT, Tài chính, Bán lẻ…" className={DIALOG_INPUT} />
          </div>
          <div>
            <label htmlFor="company-size" className={DIALOG_LABEL}>Quy mô</label>
            <select id="company-size" value={form.size} onChange={set("size")} className={DIALOG_INPUT}>
              {sizeOptions.map((o) => (
                <option key={o.id || "none"} value={o.id} className="bg-[#1a1530] text-white [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-slate-900">
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="company-website" className={DIALOG_LABEL}>Website</label>
            <input id="company-website" maxLength={200} value={form.website} onChange={set("website")} placeholder="company.com" className={DIALOG_INPUT} />
          </div>
          <div>
            <label htmlFor="company-tax" className={DIALOG_LABEL}>Mã số thuế</label>
            <input id="company-tax" maxLength={20} value={form.taxCode} onChange={set("taxCode")} placeholder="0312345678" className={DIALOG_INPUT} />
          </div>
        </div>
        <div>
          <label htmlFor="company-address" className={DIALOG_LABEL}>Địa chỉ trụ sở</label>
          <input id="company-address" maxLength={250} value={form.address} onChange={set("address")} placeholder="Quận 1, TP. Hồ Chí Minh" className={DIALOG_INPUT} />
        </div>
        <div>
          <label htmlFor="company-desc" className={DIALOG_LABEL}>Giới thiệu ngắn</label>
          <textarea id="company-desc" rows={3} maxLength={1000} value={form.description} onChange={set("description")} className={`${DIALOG_INPUT} resize-y`} />
        </div>
        <div className="flex justify-end gap-3 pt-1">
          <button type="button" disabled={busy} onClick={onClose} className={DIALOG_BTN_GHOST}>Hủy</button>
          <button type="submit" disabled={busy || !form.name.trim()} className={DIALOG_BTN_PRIMARY}>
            {busy ? "Đang lưu…" : editing ? "Lưu thay đổi" : "Thêm công ty"}
          </button>
        </div>
      </form>
    </CompanyDialogShell>
  );
}

function pick(c) {
  const out = {};
  for (const k of Object.keys(EMPTY)) out[k] = c?.[k] ?? "";
  return out;
}
