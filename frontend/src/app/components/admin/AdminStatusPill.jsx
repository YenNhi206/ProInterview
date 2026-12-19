import { AlertCircle, CheckCircle, Clock, XCircle } from "lucide-react";
import { labelPaymentStatus } from "../../utils/admin/adminPaymentUi.js";

const PILL =
  "inline-flex w-fit max-w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold leading-none admin-shimmer-badge transition-all duration-300 hover:scale-105 cursor-default";

function StatusRow({ caption, children }) {
  return (
    <div className="flex w-full flex-col items-center gap-1">
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{caption}</p>
      {children}
    </div>
  );
}

/** Một badge trạng thái, dùng xếp dọc, không gom chung một khối. */
export function StatusPill({ icon: Icon, label, toneClass }) {
  return (
    <span className={`${PILL} ${toneClass}`}>
      {Icon ? <Icon size={12} className="shrink-0 opacity-90" aria-hidden /> : null}
      {label}
    </span>
  );
}

const LIME_SOFT =
  "border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b]/25 [html[data-workspace-theme=light]_&]:text-[#131f00]";
const LIME_SOLID =
  "border-[#93f72b]/50 bg-[#93f72b]/20 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#131f00]";
const PURPLE_SOFT =
  "border-violet-400/35 bg-violet-500/12 text-violet-300 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]";
const PURPLE_STRONG =
  "border-[#8037f4]/50 bg-[#8037f4]/25 text-violet-200 [html[data-workspace-theme=light]_&]:border-[#8037f4] [html[data-workspace-theme=light]_&]:bg-[#8037f4] [html[data-workspace-theme=light]_&]:text-white";
const ROSE_CANCEL =
  "border-rose-500/30 bg-rose-500/10 text-rose-400 [html[data-workspace-theme=light]_&]:border-rose-300 [html[data-workspace-theme=light]_&]:bg-rose-50 [html[data-workspace-theme=light]_&]:text-rose-700";

const BOOKING_TONES = {
  pending: { Icon: Clock, label: "Chờ duyệt buổi", tone: PURPLE_SOFT },
  confirmed: { Icon: CheckCircle, label: "Đã duyệt buổi", tone: LIME_SOFT },
  paid: { Icon: CheckCircle, label: "Đã duyệt buổi", tone: LIME_SOFT },
  cancelled: { Icon: XCircle, label: "Đã hủy", tone: ROSE_CANCEL },
  in_progress: { Icon: AlertCircle, label: "Đang diễn ra", tone: PURPLE_STRONG },
  completed: { Icon: CheckCircle, label: "Hoàn thành", tone: LIME_SOLID },
  no_show: { Icon: XCircle, label: "Không tham gia", tone: ROSE_CANCEL },
};

const PAYMENT_TONES = {
  pending: { Icon: Clock, label: "Chờ đối soát", tone: PURPLE_SOFT },
  paid: { Icon: CheckCircle, label: "Đã thanh toán", tone: LIME_SOLID },
  refund_pending: { Icon: Clock, label: "Chờ hoàn tiền", tone: PURPLE_STRONG },
  refunded: { Icon: CheckCircle, label: "Đã hoàn tiền", tone: "border-white/15 bg-white/5 text-slate-300 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-slate-100 [html[data-workspace-theme=light]_&]:text-slate-700" },
  partial_refund: { Icon: AlertCircle, label: "Hoàn một phần", tone: PURPLE_SOFT },
};

/** Buổi chưa kết thúc mà đã quá giờ (job gắn `staleFlaggedAt`): không hiện "Đang diễn ra" như buổi thật đang học. */
const OVERDUE = { Icon: AlertCircle, label: "Quá giờ, chưa chốt", tone: ROSE_CANCEL };

export function BookingStatusPill({ status, overdue = false }) {
  const key = String(status || "").toLowerCase();
  const cfg = (overdue && ["pending", "confirmed", "in_progress"].includes(key) ? OVERDUE : null) || BOOKING_TONES[key] || {
    Icon: AlertCircle,
    label: status || "—",
    tone: "border-slate-200 bg-slate-100 text-slate-600",
  };
  return <StatusPill icon={cfg.Icon} label={cfg.label} toneClass={cfg.tone} />;
}

export function PaymentStatusPill({ status }) {
  const key = String(status || "").toLowerCase();
  const cfg = PAYMENT_TONES[key] || {
    Icon: AlertCircle,
    label: labelPaymentStatus(key),
    tone: "border-slate-200 bg-slate-50 text-slate-600",
  };
  return <StatusPill icon={cfg.Icon} label={cfg.label} toneClass={cfg.tone} />;
}

/**
 * Cột trạng thái lịch hẹn: 2 dòng độc lập
 * - Buổi hẹn (admin/mentor duyệt lịch)
 * - Thanh toán (SePay đối soát tiền CK)
 */
export function AdminBookingStatusStack({
  bookingStatus,
  paymentStatus,
  paymentMethod = "transfer",
  mentorCancelResolution = "",
  overdue = false,
}) {
  const showPayment = paymentMethod === "transfer" && paymentStatus;
  const extra =
    String(mentorCancelResolution || "") === "awaiting_user" ? (
      <StatusRow caption="Hủy / đổi lịch">
        <StatusPill
          icon={Clock}
          label="Chờ học viên chọn"
          toneClass="border-violet-200 bg-violet-50 text-violet-700"
        />
      </StatusRow>
    ) : null;

  return (
    <div className="mx-auto flex min-w-[10.5rem] flex-col items-center gap-2.5 py-0.5">
      <StatusRow caption="Buổi hẹn">
        <BookingStatusPill status={bookingStatus} overdue={overdue} />
      </StatusRow>
      {showPayment ? (
        <StatusRow caption="Thanh toán">
          <PaymentStatusPill status={paymentStatus} />
        </StatusRow>
      ) : null}
      {extra}
    </div>
  );
}
