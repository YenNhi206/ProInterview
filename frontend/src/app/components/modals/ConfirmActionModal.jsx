import { useState, useEffect } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";

/**
 * Modal thay thế hoàn toàn window.confirm() và window.prompt() của trình duyệt.
 * Đồng bộ giao diện sáng/tối chuẩn ProInterview, hỗ trợ input text/textarea tùy chọn.
 */
export function ConfirmActionModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = "Xác nhận",
  cancelText = "Hủy",
  variant = "danger", // 'danger' | 'warning' | 'success' | 'info'
  icon: CustomIcon,
  hasInput = false,
  inputLabel = "Lý do (tùy chọn):",
  inputPlaceholder = "Nhập nội dung...",
  inputRequired = false,
  initialValue = "",
  loading = false,
}) {
  const [inputValue, setInputValue] = useState(initialValue);

  useEffect(() => {
    if (open) {
      setInputValue(initialValue);
    }
  }, [open, initialValue]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (loading) return;
    if (hasInput && inputRequired && !inputValue.trim()) return;
    onConfirm(hasInput ? inputValue : undefined);
  };

  const getVariantStyles = () => {
    switch (variant) {
      case "danger":
        return {
          iconBg: "bg-rose-500/15 text-rose-400 [html[data-workspace-theme=light]_&]:bg-rose-50 [html[data-workspace-theme=light]_&]:text-rose-600",
          icon: CustomIcon || XCircle,
          confirmBtn: "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/25 cursor-pointer",
        };
      case "warning":
        return {
          iconBg: "bg-amber-500/15 text-amber-400 [html[data-workspace-theme=light]_&]:bg-amber-50 [html[data-workspace-theme=light]_&]:text-amber-600",
          icon: CustomIcon || AlertTriangle,
          confirmBtn: "bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/25 cursor-pointer",
        };
      case "success":
        return {
          iconBg: "bg-emerald-500/15 text-emerald-400 [html[data-workspace-theme=light]_&]:bg-emerald-50 [html[data-workspace-theme=light]_&]:text-emerald-600",
          icon: CustomIcon || CheckCircle2,
          confirmBtn: "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/25 cursor-pointer",
        };
      case "info":
      default:
        return {
          iconBg: "bg-indigo-500/15 text-indigo-400 [html[data-workspace-theme=light]_&]:bg-indigo-50 [html[data-workspace-theme=light]_&]:text-indigo-600",
          icon: CustomIcon || Info,
          confirmBtn: "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/25 cursor-pointer",
        };
    }
  };

  const { iconBg, icon: IconComponent, confirmBtn } = getVariantStyles();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      onClick={() => !loading && onClose()}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl transition-all [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => !loading && onClose()}
          className="absolute right-4 top-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer [html[data-workspace-theme=light]_&]:text-slate-400 [html[data-workspace-theme=light]_&]:hover:bg-slate-100 [html[data-workspace-theme=light]_&]:hover:text-slate-700"
          aria-label="Đóng"
        >
          <X className="size-4" />
        </button>

        <div className="flex items-start gap-3.5 mb-4">
          <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
            <IconComponent className="size-5" />
          </div>
          <div className="min-w-0 flex-1 pr-6">
            <h3 className="text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-slate-900 leading-snug">
              {title}
            </h3>
            {description && (
              <p className="mt-1 text-xs text-slate-400 [html[data-workspace-theme=light]_&]:text-slate-600 leading-relaxed whitespace-pre-line">
                {description}
              </p>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {hasInput && (
            <div>
              {inputLabel && (
                <label className="mb-1.5 block text-xs font-semibold text-slate-300 [html[data-workspace-theme=light]_&]:text-slate-700">
                  {inputLabel} {inputRequired && <span className="text-rose-400">*</span>}
                </label>
              )}
              <textarea
                rows={3}
                required={inputRequired}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={inputPlaceholder}
                disabled={loading}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs font-medium text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500/25 transition-all [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-slate-900 [html[data-workspace-theme=light]_&]:placeholder:text-slate-400"
                autoFocus
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-transparent px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-slate-100 [html[data-workspace-theme=light]_&]:text-slate-700 [html[data-workspace-theme=light]_&]:hover:bg-slate-200"
            >
              {cancelText}
            </button>
            <button
              type="submit"
              disabled={loading || (hasInput && inputRequired && !inputValue.trim())}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-md transition-all disabled:opacity-50 ${confirmBtn}`}
            >
              {loading && <Loader2 className="size-3.5 animate-spin" />}
              {confirmText}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
