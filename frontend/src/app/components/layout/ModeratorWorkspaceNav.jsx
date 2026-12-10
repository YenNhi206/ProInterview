import { Inbox, Library, ListOrdered, Building2, Sliders, BarChart3, GraduationCap, User, Settings, Flag, Sparkles, ClipboardCheck } from "lucide-react";
import { WorkspaceNav } from "./WorkspaceNav.jsx";

const MODERATOR_MAIN_NAV = [
  // end: false — `/moderator/queue/:id` vẫn tô sáng mục hàng đợi.
  { title: "Hàng đợi kiểm định", url: "/moderator/queue", icon: Inbox, end: false },
  // IV-12: end: false — `/moderator/session-reviews/:id` vẫn tô sáng mục này.
  { title: "Duyệt buổi phỏng vấn", url: "/moderator/session-reviews", icon: ClipboardCheck, end: false },
  { title: "Ngân hàng câu hỏi", url: "/moderator/questions", icon: Library },
  { title: "Kịch bản phỏng vấn", url: "/moderator/interview-scripts", icon: ListOrdered },
  { title: "Câu hỏi doanh nghiệp", url: "/moderator/company-questions", icon: Building2 },
  { title: "Báo cáo tin tuyển dụng", url: "/moderator/job-reports", icon: Flag },
  { title: "Duyệt Rubric", url: "/moderator/rubrics", icon: Sliders },
  { title: "Chất lượng AI", url: "/moderator/quality", icon: BarChart3 },
  { title: "Cải tiến AI", url: "/moderator/ai-improvements", icon: Sparkles },
  { title: "Duyệt khóa học", url: "/moderator/courses", icon: GraduationCap },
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
      separatorIndex={7}
    />
  );
}
