import React, { useMemo } from "react";
import { useAdminNavCounts } from "../../hooks/useAdminNavCounts.js";
import {
  LayoutDashboard,
  Calendar,
  Camera,
  LifeBuoy,
  UserPlus,
  Crown,
  Route,
  BookOpen,
  Banknote,
  Scale,
  ArrowLeftRight,
  Users,
  Building2,
  GraduationCap,
  Star,
  LineChart,
  User,
  Settings,
  Presentation,
} from "lucide-react";
import { WorkspaceNav } from "./WorkspaceNav.jsx";

export const ADMIN_MAIN_NAV = [
  { section: "Vận hành" },
  {
    title: "Lịch hẹn & thanh toán",
    url: "/admin/bookings",
    icon: Calendar,
    customActive: (p) => p.startsWith("/admin/bookings") && !p.startsWith("/admin/bookings/check-ins"),
  },
  { title: "Check-in mentor", url: "/admin/bookings/check-ins", icon: Camera },
  { title: "Hỗ trợ", url: "/admin/support", icon: LifeBuoy },
  { title: "Duyệt cố vấn", url: "/admin/mentors/pending", icon: UserPlus },
  { section: "Tài chính" },
  { title: "Giao dịch", url: "/admin/transactions", icon: ArrowLeftRight },
  { title: "Rút tiền", url: "/admin/payouts", icon: Banknote },
  { title: "Giải ngân & đối soát", url: "/admin/finance/operations", icon: Scale },
  // Chỉ dùng khi SePay không tự khớp: admin xác nhận chuyển khoản / hoàn tiền theo từng sản phẩm.
  { section: "Xác nhận chuyển khoản" },
  { title: "Gói Pro/Elite", url: "/admin/subscription-payments", icon: Crown },
  { title: "Khóa học", url: "/admin/course-payments", icon: BookOpen },
  { title: "Lộ trình học", url: "/admin/learning-path-payments", icon: Route },
  { title: "Gói luyện công ty", url: "/admin/company-practices", icon: Presentation },
  { section: "Người dùng & Đối tác" },
  { title: "Người dùng", url: "/admin/users", icon: Users },
  { title: "Đối tác doanh nghiệp", url: "/admin/companies", icon: Building2 },
  {
    title: "Cố vấn",
    url: "/admin/mentors",
    icon: GraduationCap,
    customActive: (p) => p.startsWith("/admin/mentors") && !p.startsWith("/admin/mentors/pending"),
  },
  { section: "Nội dung & Báo cáo" },
  { title: "Đánh giá", url: "/admin/reviews", icon: Star },
  { title: "Phân tích", url: "/admin/analytics", icon: LineChart },
  { title: "Nhật ký admin", url: "/admin/audit-log", icon: BookOpen },
];

export const ADMIN_SECONDARY_NAV = [
  { title: "Hồ sơ", url: "/profile", icon: User },
  { title: "Cài đặt", url: "/settings", icon: Settings },
];

/** Mục menu có số việc chờ admin (chỉ việc không tự xong; đối soát chuyển khoản do SePay tự khớp nên không đếm): url → [khóa trong useAdminNavCounts, chữ đọc cho trình đọc màn hình]. */
const NAV_COUNT_KEYS = {
  "/admin/support": ["support", "báo cáo chưa xử lý"],
  "/admin/mentors/pending": ["pendingMentors", "hồ sơ chờ duyệt"],
  "/admin/payouts": ["pendingPayouts", "yêu cầu rút tiền cần xử lý"],
};

export function AdminWorkspaceNav() {
  const counts = useAdminNavCounts();
  const mainNav = useMemo(
    () =>
      ADMIN_MAIN_NAV.map((item) => {
        const entry = NAV_COUNT_KEYS[item.url];
        if (!entry) return item;
        const count = counts[entry[0]] || 0;
        return { ...item, count, countLabel: `${count} ${entry[1]}` };
      }),
    [counts],
  );
  return (
    <WorkspaceNav
      homeUrl="/admin"
      heading="Quản trị hệ thống"
      badge="ADMIN"
      label="Quản trị"
      mainNav={mainNav}
      secondaryNav={ADMIN_SECONDARY_NAV}
      separatorIndex={-1}
    />
  );
}
