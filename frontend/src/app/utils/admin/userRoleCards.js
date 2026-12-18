import { formatVnd } from "../shared/formatVnd.js";
import { planDisplayName } from "../plans/planQueue.js";

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("vi-VN") : "");
const n = (v) => Number(v) || 0;

function quotaCard(key, label, used, limit) {
  return {
    key,
    label,
    value: `${used} / ${limit}`,
    used,
    limit,
    hint: used >= limit ? "Đã dùng hết lượt" : `Còn ${limit - used} lượt`,
  };
}

/**
 * Thẻ số liệu trang chi tiết người dùng (admin), theo vai trò: mỗi vai trò chỉ thấy số liệu mình thật sự dùng.
 * Dữ liệu lấy từ `user.roleStats` (GET /api/admin/users/:id); thiếu thì về 0, không bù số giả.
 * @returns {{ key: string, label: string, value: string, hint?: string, used?: number, limit?: number, to?: string }[]}
 */
export function userRoleCards(user) {
  const s = user?.roleStats || {};
  const role = user?.role;

  if (role === "mentor") {
    if (s.hasProfile === false) return [{ key: "missing", label: "Hồ sơ cố vấn", value: "Chưa có", hint: "Tài khoản cố vấn chưa có hồ sơ. Chạy đồng bộ hồ sơ cố vấn." }];
    const rating = n(s.rating);
    return [
      {
        key: "rating",
        label: "Đánh giá",
        value: n(s.reviewCount) ? `${rating.toFixed(1)} / 5` : "Chưa có",
        hint: n(s.reviewCount) ? `${s.reviewCount} lượt đánh giá` : "Chưa có học viên đánh giá",
      },
      {
        key: "sessions",
        label: "Buổi đã dạy",
        value: String(n(s.completedSessions)),
        hint: n(s.upcomingSessions) ? `${s.upcomingSessions} buổi sắp diễn ra` : "Không có buổi sắp tới",
      },
      {
        key: "paths",
        label: "Lộ trình · Khóa học",
        value: `${n(s.activeLearningPaths)} · ${n(s.publishedCourses)}`,
        hint: `${n(s.activeLearningPaths)} lộ trình đang chạy, ${n(s.publishedCourses)}/${n(s.totalCourses)} khóa đã xuất bản`,
      },
      {
        key: "wallet",
        label: "Ví khả dụng",
        value: formatVnd(n(s.availableBalance)),
        hint: `Đang giữ ${formatVnd(n(s.clearingBalance))} · Tổng đã nhận ${formatVnd(n(s.totalEarned))}`,
      },
    ];
  }

  if (role === "company_moderator") {
    const company = user.company;
    const companyCard = {
      key: "company",
      label: "Công ty phụ trách",
      value: company?.name || "Chưa gắn",
      hint: company ? (company.status === "suspended" ? "Công ty đang tạm ngưng" : "Công ty đang hoạt động") : "HR chưa thuộc công ty nào",
      to: "/admin/companies",
    };
    if (s.hasCompany === false) return [companyCard];
    return [
      companyCard,
      { key: "jobs", label: "Tin đang tuyển", value: String(n(s.publishedJobs)), hint: `Trên tổng ${n(s.totalJobs)} tin của công ty` },
      {
        key: "applications",
        label: "Đơn ứng tuyển",
        value: String(n(s.applications)),
        hint: n(s.newApplications) ? `${s.newApplications} đơn chưa xem` : "Không có đơn chờ xem",
      },
      { key: "practices", label: "Gói luyện đang chạy", value: String(n(s.activePractices)), hint: "Gói luyện công ty ứng viên đã thanh toán" },
    ];
  }

  if (role === "moderator") {
    return [
      { key: "inReview", label: "Đang xử lý", value: String(n(s.inReview)), hint: "Mục hàng đợi đang nhận", to: "/moderator/queue" },
      { key: "resolved", label: "Đã xử lý", value: String(n(s.resolvedItems)), hint: "Mục hàng đợi đã đóng" },
      { key: "sessions", label: "Buổi phỏng vấn đã chốt", value: String(n(s.finalizedSessions)), hint: "Kết quả AI đã duyệt cho ứng viên" },
      { key: "questions", label: "Câu hỏi đã duyệt", value: String(n(s.reviewedQuestions)), hint: "Câu trong ngân hàng câu hỏi" },
    ];
  }

  if (role === "admin") {
    return [
      { key: "actions", label: "Thao tác 30 ngày", value: String(n(s.actions30d)), hint: "Ghi trong nhật ký thao tác", to: "/admin/audit-log" },
      { key: "failed", label: "Thao tác lỗi 30 ngày", value: String(n(s.failed30d)), hint: "Bị từ chối hoặc lỗi máy chủ" },
      { key: "last", label: "Thao tác gần nhất", value: s.lastActionAt ? fmtDate(s.lastActionAt) : "Chưa có", hint: "Theo nhật ký thao tác" },
    ];
  }

  const quota = user?.quota || {};
  const paid = user?.plan && user.plan !== "free";
  return [
    {
      key: "plan",
      label: "Gói dịch vụ",
      value: planDisplayName(user?.plan),
      hint: paid
        ? user.planExpiresAt
          ? `${user.planActive ? "Còn hạn đến" : "Đã hết hạn"} ${fmtDate(user.planExpiresAt)}`
          : "Không giới hạn thời gian"
        : "Chưa mua gói trả phí",
    },
    quotaCard("cv", "Phân tích CV", n(quota.cvAnalysisUsed), quota.cvAnalysisLimit ?? 3),
    quotaCard("interview", "Phỏng vấn AI", n(quota.interviewUsed), quota.interviewLimit ?? 1),
    {
      key: "learning",
      label: "Lịch hẹn · Khóa học",
      value: `${n(s.bookingsCount)} · ${n(s.enrollmentsCount)}`,
      hint: `${n(s.activeLearningPaths)} lộ trình đang học, ${n(s.applications)} đơn ứng tuyển`,
    },
  ];
}
