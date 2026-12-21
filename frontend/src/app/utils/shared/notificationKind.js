import { Banknote, Bell, BookOpen, ClipboardCheck, Flag, Briefcase, Building2, CalendarDays, CalendarX2, CreditCard, EyeOff, MessageSquare, Presentation, Route, ShieldCheck, Sparkles, UserPlus } from "lucide-react";

/**
 * Icon, nhãn và tông màu cho một loại thông báo (`Notification.type` ở backend).
 * Loại mới phải khớp enum trong `backend/src/models/Notification.js` (N-06).
 */
export function notificationKind(type = "") {
  // Loại mới (N-06) đặt trước nhánh `includes("booking")` để không bị nhận nhầm.
  if (type === "learning_path_cancelled") return { icon: Route, label: "Lộ trình", tone: "coral" };
  if (type.startsWith("learning_path")) return { icon: Route, label: "Lộ trình", tone: "violet" };
  if (type === "job_post_hidden") return { icon: EyeOff, label: "Việc làm", tone: "coral" };
  if (type.startsWith("application") || type.startsWith("job_post")) return { icon: Briefcase, label: "Việc làm", tone: "blue" };
  // CP-11: gói luyện quy trình phỏng vấn công ty (đặt trước nhánh `company`).
  if (type === "company_practice_cancelled" || type === "company_practice_round_flagged") return { icon: Presentation, label: "Luyện với doanh nghiệp", tone: "coral" };
  if (type === "company_practice_payout") return { icon: Banknote, label: "Rút tiền", tone: "amber" };
  if (type.startsWith("company_practice")) return { icon: Presentation, label: "Luyện với doanh nghiệp", tone: "teal" };
  if (type === "company_question_rejected") return { icon: ShieldCheck, label: "Câu hỏi", tone: "coral" };
  if (type === "company_question_approved") return { icon: ShieldCheck, label: "Câu hỏi", tone: "green" };
  if (type.startsWith("company")) return { icon: Building2, label: "Công ty", tone: "teal" };
  if (type === "rubric_rejected") return { icon: ShieldCheck, label: "Rubric", tone: "coral" };
  if (type.startsWith("rubric")) return { icon: ShieldCheck, label: "Rubric", tone: "green" };
  if (type === "moderation_report") return { icon: Flag, label: "Báo cáo", tone: "coral" };
  if (type.startsWith("moderation_")) return { icon: ClipboardCheck, label: "Chờ duyệt", tone: "violet" };
  if (type.startsWith("ai_improvement")) return { icon: Sparkles, label: "Cải tiến AI", tone: "amber" };
  if (type === "mentor_application_submitted") return { icon: UserPlus, label: "Duyệt mentor", tone: "violet" };
  if (type === "payout_requested") return { icon: Banknote, label: "Rút tiền", tone: "amber" };
  if (type === "booking_cancelled") return { icon: CalendarX2, label: "Lịch hẹn", tone: "coral" };
  if (type.includes("booking")) return { icon: CalendarDays, label: "Lịch hẹn", tone: "violet" };
  if (type.startsWith("payment")) return { icon: CreditCard, label: "Thanh toán", tone: type === "payment_failed" ? "coral" : "green" };
  if (type.startsWith("course") || type === "certificate_ready") return { icon: BookOpen, label: "Khóa học", tone: "blue" };
  if (type === "interview_feedback_ready") return { icon: ShieldCheck, label: "Phỏng vấn AI", tone: "green" };
  if (type === "feedback" || type === "new_review") return { icon: MessageSquare, label: "Nhận xét", tone: "teal" };
  return { icon: Bell, label: "Cập nhật", tone: "amber" };
}
