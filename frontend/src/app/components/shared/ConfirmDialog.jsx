import { useEffect, useRef, useState } from "react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { AlertTriangle, HelpCircle, X } from "lucide-react";

/**
 * Hộp xác nhận dùng chung thay cho `window.confirm` (hộp thoại mặc định của trình duyệt, lệch giao diện app).
 *
 *   if (!(await confirmDialog({ title: "Xóa CV?", message: "...", confirmLabel: "Xóa", tone: "danger" }))) return;
 *
 * `ConfirmDialogHost` gắn một lần ở `App.jsx`. Hộp render qua portal (ngoài shell của trang) nên tự viết
 * lớp màu sáng theo `docs/UI_STYLE_GUIDE.md` mục 11.
 */

let openRequest = null;

/** Trả về Promise<boolean>: true khi bấm nút xác nhận, false khi hủy / Esc / bấm ra ngoài / nút X. */
export function confirmDialog(options = {}) {
  const opts = typeof options === "string" ? { message: options } : options;
  // Host chưa gắn (ví dụ trang render ngoài App): vẫn hỏi được, không chặn thao tác.
  if (!openRequest) return Promise.resolve(window.confirm(opts.message || opts.title || "Xác nhận?"));
  return new Promise((resolve) => openRequest({ ...opts, resolve }));
}

const LIGHT = "[html[data-workspace-theme=light]_&]";

const BUTTON_BASE =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold transition-colors "
  + "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b] "
  + `${LIGHT}:focus-visible:outline-[#6d28d9]`;

const CANCEL_CLASS =
  `${BUTTON_BASE} border border-white/15 bg-white/5 text-white hover:border-violet-400/60 hover:bg-white/10 `
  + `${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white ${LIGHT}:text-[#23252f] ${LIGHT}:hover:bg-[#efe9fc]`;

const CONFIRM_CLASS = {
  danger:
    `${BUTTON_BASE} border border-red-400/40 bg-transparent text-red-300 hover:bg-red-500/10 `
    + `${LIGHT}:border-red-200 ${LIGHT}:text-red-700 ${LIGHT}:hover:bg-red-50`,
  primary:
    `${BUTTON_BASE} border border-[#b8ff78] bg-[#93f72b] text-[#131f00] hover:bg-[#a8ff4e] `
    + `${LIGHT}:border-[#7fd925]`,
};

export function ConfirmDialogHost() {
  const [request, setRequest] = useState(null);
  const [open, setOpen] = useState(false);
  const resolveRef = useRef(null);

  useEffect(() => {
    openRequest = (next) => {
      // Mở hộp mới khi hộp cũ còn treo: coi hộp cũ là hủy để Promise cũ không treo mãi.
      resolveRef.current?.(false);
      resolveRef.current = next.resolve;
      setRequest(next);
      setOpen(true);
    };
    return () => {
      openRequest = null;
      resolveRef.current?.(false);
      resolveRef.current = null;
    };
  }, []);

  const settle = (value) => {
    resolveRef.current?.(value);
    resolveRef.current = null;
    setOpen(false);
  };

  const tone = request?.tone === "danger" ? "danger" : "primary";
  const Icon = tone === "danger" ? AlertTriangle : HelpCircle;
  const title = request?.title || "Xác nhận thao tác";

  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={(next) => { if (!next) settle(false); }}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay
          onClick={() => settle(false)}
          className="fixed inset-0 z-[100] bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        />
        <AlertDialogPrimitive.Content
          className={`fixed left-1/2 top-1/2 z-[101] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto rounded-[24px] border border-white/10 bg-[#18113c] p-5 shadow-2xl sm:p-6 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white`}
        >
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={
                tone === "danger"
                  ? `mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-red-400/30 bg-red-500/10 text-red-300 ${LIGHT}:border-red-200 ${LIGHT}:bg-red-50 ${LIGHT}:text-red-700`
                  : `mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-violet-400/30 bg-violet-400/10 text-[#c4b5fd] ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`
              }
            >
              <Icon size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <AlertDialogPrimitive.Title className={`text-lg font-black text-white ${LIGHT}:text-[#23252f]`}>
                {title}
              </AlertDialogPrimitive.Title>
              <AlertDialogPrimitive.Description
                className={`mt-1.5 whitespace-pre-line text-sm text-slate-300 ${LIGHT}:text-[#5b5772]`}
              >
                {request?.message || ""}
              </AlertDialogPrimitive.Description>
            </div>
            <button
              type="button"
              data-button-surface="none"
              aria-label="Đóng"
              onClick={() => settle(false)}
              className={`-mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/10 hover:text-white ${LIGHT}:text-[#5b5772] ${LIGHT}:hover:bg-[#efe9fc] ${LIGHT}:hover:text-[#23252f]`}
            >
              <X size={18} />
            </button>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialogPrimitive.Cancel asChild>
              <button type="button" data-button-surface="none" className={CANCEL_CLASS}>
                {request?.cancelLabel || "Hủy"}
              </button>
            </AlertDialogPrimitive.Cancel>
            <button
              type="button"
              data-button-surface="none"
              autoFocus
              onClick={() => settle(true)}
              className={CONFIRM_CLASS[tone]}
            >
              {request?.confirmLabel || "Xác nhận"}
            </button>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
