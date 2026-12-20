import { Inbox, Library, ListOrdered, Building2, Sliders, BarChart3, GraduationCap, User, Settings, Flag, Sparkles, ClipboardCheck, ShieldCheck, Database } from "lucide-react";
import { WorkspaceNav } from "./WorkspaceNav.jsx";

/**
 * Chia nhóm theo việc (cùng cách thanh bên admin dùng `{ section }`):
 * - Cần xử lý: người dùng gửi lên, chờ moderator quyết.
 * - Nội dung phỏng vấn: câu hỏi và kịch bản của nền tảng.
 * - Giám sát AI: con người kiểm soát AI (đề xuất bd).
 */
const MODERATOR_MAIN_NAV = [
  { section: "Cần xử lý" },
  // end: false — `/moderator/queue/:id` vẫn tô sáng mục hàng đợi.
  { title: "Hàng đợi kiểm định", url: "/moderator/queue", icon: Inbox, end: false },
  // IV-12: end: false — `/moderator/session-reviews/:id` vẫn tô sáng mục này.
  { title: "Duyệt buổi phỏng vấn", url: "/moderator/session-reviews", icon: ClipboardCheck, end: false },
  { title: "Câu hỏi doanh nghiệp", url: "/moderator/company-questions", icon: Building2 },
  { title: "Duyệt Rubric", url: "/moderator/rubrics", icon: Sliders },
  { title: "Báo cáo tin tuyển dụng", url: "/moderator/job-reports", icon: Flag },
  { title: "Duyệt khóa học", url: "/moderator/courses", icon: GraduationCap },
  { section: "Nội dung phỏng vấn" },
  { title: "Ngân hàng câu hỏi", url: "/moderator/questions", icon: Library },
  { title: "Kịch bản phỏng vấn", url: "/moderator/interview-scripts", icon: ListOrdered },
  { section: "Giám sát AI" },
  // Đề xuất bd: mọi điểm AI và cổng con người; ví dụ AI học được và bộ chuẩn.
  { title: "Kiểm soát AI", url: "/moderator/ai-control", icon: ShieldCheck },
  { title: "Chất lượng AI", url: "/moderator/quality", icon: BarChart3 },
  { title: "Cải tiến AI", url: "/moderator/ai-improvements", icon: Sparkles },
  { title: "Dữ liệu dạy AI", url: "/moderator/ai-training-data", icon: Database },
];

const MODERATOR_SECONDARY_NAV = [
  { title: "Hồ sơ", url: "/profile", icon: User },
  { title: "Cài đặt", url: "/settings", icon: Settings },
];

export function ModeratorWorkspaceNav() {
  return (
    <WorkspaceNav
      homeUrl="/moderator/queue"
      heading="Khu Kiểm duyệt"
      badge="PLATFORM MOD"
      label="Kiểm duyệt"
      mainNav={MODERATOR_MAIN_NAV}
      secondaryNav={MODERATOR_SECONDARY_NAV}
      separatorIndex={-1}
    />
  );
}
