import { FileQuestion, ClipboardList, Briefcase, Users, User, Settings, Presentation, Wallet } from "lucide-react";
import { WorkspaceNav } from "./WorkspaceNav.jsx";

/** Role cũ `enterprise` giữ tạm tới khi N-02/N-03 đổi tên và migrate xong — sau đó bỏ khỏi mảng. */
export const COMPANY_ROLES = ["company_moderator", "enterprise"];

/** Trang tổng quan mở bằng logo ở đầu sidebar (homeUrl), không cần mục riêng. */
export const COMPANY_MAIN_NAV = [
  { title: "Câu hỏi phỏng vấn", url: "/company/questions", icon: FileQuestion },
  { title: "Rubric chấm điểm", url: "/company/rubrics", icon: ClipboardList },
  { title: "Tin tuyển dụng", url: "/company/jobs", icon: Briefcase },
  { title: "Đơn ứng tuyển", url: "/company/applications", icon: Users },
  { title: "Gói luyện phỏng vấn", url: "/company/practices", icon: Presentation },
  { title: "Số dư gói luyện", url: "/company/practice-finance", icon: Wallet },
];

const COMPANY_SECONDARY_NAV = [
  { title: "Hồ sơ", url: "/profile", icon: User },
  { title: "Cài đặt", url: "/settings", icon: Settings },
];

export function CompanyWorkspaceNav() {
  return (
    <WorkspaceNav
      homeUrl="/company/overview"
      heading="Không gian Công ty"
      badge="COMPANY MOD"
      label="Doanh nghiệp"
      mainNav={COMPANY_MAIN_NAV}
      secondaryNav={COMPANY_SECONDARY_NAV}
      separatorIndex={2}
    />
  );
}
