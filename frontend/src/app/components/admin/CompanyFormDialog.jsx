import { useState } from "react";
import { Building2 } from "lucide-react";
import { companyApi } from "../../api/companyApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { COMPANY_SIZE_OPTIONS } from "../../utils/admin/companyDisplay.js";
import { AppSelect } from "../ui/AppSelect.jsx";
import {
  AdminDialogShell,
  DIALOG_BTN_GHOST,
  DIALOG_BTN_PRIMARY,
  DIALOG_INPUT,
  DIALOG_LABEL,
} from "./AdminDialogShell.jsx";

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
    <AdminDialogShell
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
            {/* AppSelect thay <select> gốc: danh sách mở ra theo theme của hộp thoại, không dùng giao diện mặc định của trình duyệt. */}
            <AppSelect
              id="company-size"
              theme="dark"
              size="md"
              value={form.size}
              onValueChange={(size) => setForm((f) => ({ ...f, size }))}
              options={sizeOptions.map((o) => ({ value: o.id, label: o.label }))}
              triggerClassName="mt-1.5 w-full rounded-xl"
            />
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
    </AdminDialogShell>
  );
}

function pick(c) {
  const out = {};
  for (const k of Object.keys(EMPTY)) out[k] = c?.[k] ?? "";
  return out;
}
