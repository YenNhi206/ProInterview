/** Nhãn hiển thị tiếng Việt cho route / action analytics. */

const ROUTE_LABELS = {
  "/": "Trang chủ",
  "/pricing": "Bảng giá",
  "/dashboard": "Bảng điều khiển",
  "/cv-analysis": "Phân tích CV",
  "/cv-analysis/history": "Lịch sử phân tích CV",
  "/interview": "Phỏng vấn AI",
  "/interview/room": "Phòng phỏng vấn",
  "/interview/feedback": "Kết quả phỏng vấn",
  "/interview/trial": "Phỏng vấn thử miễn phí",
  "/interview/trial/done": "Kết quả phỏng vấn thử",
  "/mentors": "Danh sách cố vấn",
  "/booking": "Đặt lịch",
  "/checkout": "Thanh toán",
  "/courses": "Khóa học",
  "/my-courses": "Khóa của tôi",
  "/profile": "Hồ sơ",
  "/settings": "Cài đặt",
  "/my-bookings": "Lịch hẹn của tôi",
  "/payment-return": "Kết quả thanh toán",
  "/payment-success": "Thanh toán thành công",
  "/payment-failure": "Thanh toán thất bại",
  "/jobs": "Việc làm",
  "/learning-paths": "Lộ trình học",
  "/mentor-requests": "Yêu cầu cố vấn",
  "/cvs": "Kho CV",
  "/my-applications": "Đơn ứng tuyển của tôi",
  "/company-practices": "Luyện phỏng vấn công ty",
  "/payment-history": "Lịch sử thanh toán",
  "/cart": "Giỏ hàng",
  "/cv-analysis/best-fit": "Gợi ý việc phù hợp CV",
};

/** Tiền tố → nhãn cho trang có id trong đường dẫn (xét theo thứ tự, tiền tố dài trước). */
const PREFIX_LABELS = [
  ["/cv-analysis/jd/result/", "Kết quả phân tích CV theo JD"],
  ["/cv-analysis/field/result/", "Kết quả phân tích CV theo lĩnh vực"],
  ["/cv-analysis/jd", "Phân tích CV theo JD"],
  ["/cv-analysis/field", "Phân tích CV theo lĩnh vực"],
  ["/cv-analysis/", "Phân tích CV"],
  ["/interview/", "Phỏng vấn AI"],
  ["/jobs/", "Chi tiết việc làm"],
  ["/learning-paths/", "Chi tiết lộ trình"],
  ["/mentor-requests/", "Chi tiết yêu cầu cố vấn"],
  ["/cvs/", "Sửa CV"],
  ["/company-practices/", "Chi tiết gói luyện công ty"],
  ["/practice-meeting/", "Phòng luyện phỏng vấn công ty"],
  ["/meeting/", "Phòng họp với cố vấn"],
  ["/review/", "Đánh giá buổi học"],
  ["/company/", "Khu công ty"],
  ["/moderator/", "Khu kiểm định"],
];

const ACTION_LABELS = {
  cv_analyze_start: "Bắt đầu phân tích CV",
  cv_analyze_done: "Hoàn thành phân tích CV",
  interview_start: "Bắt đầu phỏng vấn AI",
  interview_complete: "Hoàn thành phỏng vấn AI",
  checkout_open: "Mở trang thanh toán",
  booking_submit: "Gửi đặt lịch",
  course_enroll: "Mua khóa học",
  plan_upgrade: "Nâng cấp gói thành công",
  plan_checkout_start: "Bắt đầu thanh toán gói",
  course_complete: "Hoàn thành khóa học",
};

export function labelRoute(route) {
  const path = String(route || "").split("?")[0].split("#")[0];
  if (ROUTE_LABELS[path]) return ROUTE_LABELS[path];

  for (const [prefix, label] of PREFIX_LABELS) if (path.startsWith(prefix)) return label;
  if (path.startsWith("/mentors/")) return "Hồ sơ cố vấn";
  if (path.startsWith("/booking/")) return "Chi tiết đặt lịch";
  if (path.startsWith("/session/")) return "Chi tiết buổi học";
  if (path.startsWith("/courses/") && path.endsWith("/learn")) return "Học khóa học";
  if (path.startsWith("/courses/")) return "Chi tiết khóa học";
  if (path.startsWith("/mentor/")) return "Khu vực cố vấn";
  if (path.startsWith("/admin/")) return "Admin";

  return path || "Không xác định";
}

export function labelAction(action) {
  return ACTION_LABELS[action] || action || "Hành động";
}

export function formatDurationMs(ms) {
  const n = Number(ms) || 0;
  if (n < 1000) return "< 1 giây";
  const sec = Math.round(n / 1000);
  if (sec < 60) return `${sec} giây`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  if (min < 60) return rem > 0 ? `${min} phút ${rem} giây` : `${min} phút`;
  const hr = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${hr} giờ ${m} phút` : `${hr} giờ`;
}

/**
 * Gộp các dòng "trang dùng nhiều" có cùng nhãn (vd. mọi `/learning-paths/<id>` thành "Chi tiết lộ trình"),
 * sắp theo tổng thời gian, lấy `limit` dòng đầu. `uniqueUsers` lấy lớn nhất (không cộng vì có thể trùng người).
 */
export function groupTopRoutes(routes, limit = 5) {
  const byLabel = new Map();
  for (const r of routes || []) {
    const label = labelRoute(r.route);
    const cur = byLabel.get(label) || { label, visits: 0, totalMs: 0, uniqueUsers: 0 };
    cur.visits += Number(r.visits) || 0;
    cur.totalMs += Number(r.totalMs) || 0;
    cur.uniqueUsers = Math.max(cur.uniqueUsers, Number(r.uniqueUsers) || 0);
    byLabel.set(label, cur);
  }
  return [...byLabel.values()]
    .map((g) => ({ ...g, avgMs: g.visits > 0 ? g.totalMs / g.visits : 0 }))
    .sort((a, b) => b.totalMs - a.totalMs)
    .slice(0, limit);
}
