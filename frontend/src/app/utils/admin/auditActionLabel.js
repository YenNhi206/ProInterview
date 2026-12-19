/**
 * Tên tiếng Việt cho thao tác trong Nhật ký thao tác (`/admin/audit-log`).
 *
 * Nhật ký lưu `method` + `path` thật của request (đã bỏ query), ví dụ `PATCH /api/moderator/queue/6b1f…/claim`.
 * Mỗi mục dưới đây khớp theo method và mẫu đường dẫn, `:id` là một đoạn bất kỳ. Thêm route ghi mới vào
 * `routes/admin.js`, `moderator.js`, `company.js` (hoặc route có `mentorAuditLog`) thì thêm một dòng ở đây;
 * thiếu dòng thì trang vẫn hiện method + path như cũ.
 */

const ACTIONS = [
  // Admin: người dùng, đối tác
  ["PATCH", "/api/users/:id/role", "Đổi vai trò người dùng"],
  ["PATCH", "/api/admin/users/:id/status", "Đổi trạng thái tài khoản"],
  ["POST", "/api/admin/users/:id/close", "Đóng tài khoản người dùng"],
  ["PATCH", "/api/admin/mentors/:id/status", "Đổi trạng thái hồ sơ mentor"],
  ["PATCH", "/api/admin/mentors/:id/reject", "Từ chối hồ sơ mentor"],
  ["PATCH", "/api/admin/mentors/:id/commission", "Đổi tỉ lệ phí của mentor"],
  ["POST", "/api/admin/mentors/:id/approve-price", "Duyệt đổi giá của mentor"],
  ["POST", "/api/admin/mentors/:id/reject-price", "Từ chối đổi giá của mentor"],
  ["POST", "/api/admin/companies", "Tạo công ty đối tác"],
  ["PATCH", "/api/admin/companies/:id", "Sửa thông tin công ty"],
  ["PATCH", "/api/admin/companies/:id/status", "Khóa / mở khóa công ty"],
  ["POST", "/api/admin/companies/:id/invites", "Mời Company Moderator"],
  ["POST", "/api/admin/companies/:id/invites/:id/revoke", "Thu hồi lời mời công ty"],
  ["PATCH", "/api/admin/reports/:id", "Xử lý báo cáo vi phạm"],
  ["PATCH", "/api/admin/reviews/:id/visibility", "Ẩn / hiện đánh giá"],
  ["PATCH", "/api/admin/settings", "Đổi cấu hình hệ thống"],

  // Admin: tiền
  ["POST", "/api/admin/finance/release-earnings", "Giải ngân thu nhập đã qua thời gian giữ"],
  ["POST", "/api/admin/mentors/:id/payouts", "Tạo khoản chi cho mentor"],
  ["PATCH", "/api/admin/payouts/:id/approve", "Duyệt yêu cầu rút tiền"],
  ["PATCH", "/api/admin/payouts/:id/mark-paid", "Xác nhận đã chuyển tiền rút"],
  ["PATCH", "/api/admin/payouts/:id/reject", "Từ chối yêu cầu rút tiền"],
  ["PATCH", "/api/admin/bookings/:id/status", "Đổi trạng thái booking"],
  ["PATCH", "/api/admin/bookings/:id/confirm-transfer-payment", "Xác nhận chuyển khoản booking"],
  ["PATCH", "/api/admin/bookings/:id/confirm-refund", "Xác nhận hoàn tiền booking"],
  ["PATCH", "/api/admin/enrollments/:id/confirm-transfer-payment", "Xác nhận chuyển khoản khóa học"],
  ["POST", "/api/admin/cart-orders/:id/confirm-transfer", "Xác nhận chuyển khoản đơn giỏ hàng"],
  ["PATCH", "/api/admin/payments/:id/confirm-subscription-transfer", "Xác nhận chuyển khoản gói Pro / Elite"],
  ["PATCH", "/api/admin/payments/:id/confirm-learning-path-transfer", "Xác nhận chuyển khoản lộ trình"],
  ["PATCH", "/api/admin/payments/:id/confirm-learning-path-refund", "Xác nhận hoàn tiền lộ trình"],
  ["POST", "/api/admin/learning-paths/:id/cancel", "Hủy lộ trình học"],
  ["POST", "/api/admin/learning-paths/:id/cancel-request/reject", "Từ chối yêu cầu dừng lộ trình"],
  ["POST", "/api/admin/learning-paths/:id/sessions/:id/dispute/resolve", "Xử lý khiếu nại buổi bổ sung"],
  ["PATCH", "/api/admin/payments/:id/confirm-company-practice-transfer", "Xác nhận chuyển khoản gói luyện công ty"],
  ["PATCH", "/api/admin/payments/:id/confirm-company-practice-refund", "Xác nhận hoàn tiền gói luyện công ty"],
  ["POST", "/api/admin/company-practices/:id/cancel", "Hủy gói luyện công ty"],
  ["POST", "/api/admin/company-practices/:id/rounds/:id/resolve", "Xử lý vòng luyện quá hạn"],
  ["PATCH", "/api/admin/payments/:id/refund-held", "Hoàn khoản tiền đang giữ"],
  ["POST", "/api/admin/payments/normalize-transfer-refs", "Chuẩn hóa mã chuyển khoản"],

  // Platform Moderator
  ["PATCH", "/api/moderator/courses/:id/approve", "Duyệt khóa học"],
  ["PATCH", "/api/moderator/courses/:id/reject", "Từ chối khóa học"],
  ["PATCH", "/api/moderator/courses/:id/archive", "Lưu trữ khóa học"],
  ["POST", "/api/moderator/interview-scripts", "Tạo kịch bản phỏng vấn"],
  ["PATCH", "/api/moderator/interview-scripts/:id", "Sửa kịch bản phỏng vấn"],
  ["POST", "/api/moderator/interview-scripts/:id/submit", "Gửi duyệt kịch bản phỏng vấn"],
  ["POST", "/api/moderator/interview-scripts/:id/approve", "Duyệt kịch bản phỏng vấn"],
  ["POST", "/api/moderator/interview-scripts/:id/return", "Trả lại kịch bản phỏng vấn"],
  ["POST", "/api/moderator/interview-scripts/:id/archive", "Lưu trữ kịch bản phỏng vấn"],
  ["POST", "/api/moderator/questions", "Thêm câu hỏi vào ngân hàng"],
  ["POST", "/api/moderator/questions/bulk", "Thêm nhiều câu hỏi vào ngân hàng"],
  ["POST", "/api/moderator/questions/generate", "Sinh câu hỏi nháp bằng AI"],
  ["PATCH", "/api/moderator/questions/:id", "Sửa câu hỏi ngân hàng"],
  ["PATCH", "/api/moderator/questions/:id/approve", "Duyệt câu hỏi ngân hàng"],
  ["PATCH", "/api/moderator/questions/:id/deprecate", "Khai tử câu hỏi ngân hàng"],
  ["PATCH", "/api/moderator/queue/:id/claim", "Nhận mục kiểm định"],
  ["PATCH", "/api/moderator/queue/:id/resolve", "Xử lý mục kiểm định"],
  ["POST", "/api/moderator/session-reviews/:id/finalize", "Chốt kết quả buổi phỏng vấn AI"],
  ["PATCH", "/api/moderator/jobs/:id/visibility", "Ẩn / hiện tin tuyển dụng"],
  ["POST", "/api/moderator/prompts/:id/examples/remove", "Gỡ ví dụ khỏi prompt"],
  ["PATCH", "/api/moderator/ai-improvements/:id", "Xử lý đề xuất cải tiến AI"],
  ["POST", "/api/moderator/ai-improvements/:id/backtest", "Chạy kiểm thử đề xuất cải tiến AI"],
  ["POST", "/api/moderator/company-questions/bulk", "Duyệt hàng loạt câu hỏi công ty"],
  ["POST", "/api/moderator/company-questions/:id/approve", "Duyệt câu hỏi công ty"],
  ["POST", "/api/moderator/company-questions/:id/reject", "Từ chối câu hỏi công ty"],
  ["POST", "/api/moderator/rubrics/:id/approve", "Duyệt rubric"],
  ["POST", "/api/moderator/rubrics/:id/reject", "Từ chối rubric"],
  ["POST", "/api/moderator/rubrics/:id/ai-review", "Nhờ AI rà soát rubric"],

  // Company Moderator
  ["POST", "/api/company/questions", "Thêm câu hỏi công ty"],
  ["POST", "/api/company/questions/generate", "Sinh câu hỏi công ty bằng AI"],
  ["POST", "/api/company/questions/upload", "Tải lên câu hỏi công ty"],
  ["POST", "/api/company/questions/batch-approve", "Duyệt hàng loạt câu hỏi công ty"],
  ["POST", "/api/company/questions/batch-reject", "Từ chối hàng loạt câu hỏi công ty"],
  ["PATCH", "/api/company/questions/:id", "Sửa câu hỏi công ty"],
  ["POST", "/api/company/questions/:id/approve", "Duyệt câu hỏi công ty"],
  ["POST", "/api/company/questions/:id/reject", "Từ chối câu hỏi công ty"],
  ["POST", "/api/company/rubrics", "Tạo rubric"],
  ["PATCH", "/api/company/rubrics/:id", "Sửa rubric"],
  ["POST", "/api/company/rubrics/:id/submit", "Gửi duyệt rubric"],
  ["POST", "/api/company/jobs", "Đăng tin tuyển dụng"],
  ["PATCH", "/api/company/jobs/:id", "Sửa tin tuyển dụng"],
  ["PATCH", "/api/company/jobs/:id/status", "Đổi trạng thái tin tuyển dụng"],
  ["PUT", "/api/company/jobs/:id/practice-program", "Khai báo gói luyện phỏng vấn"],
  ["POST", "/api/company/jobs/:id/practice-program/copy", "Sao chép gói luyện phỏng vấn"],
  ["POST", "/api/company/practices/:id/rounds/:id/schedule", "Xếp lịch vòng luyện"],
  ["PATCH", "/api/company/practices/:id/rounds/:id/outcome", "Ghi kết quả vòng luyện"],
  ["POST", "/api/company/practices/:id/rounds/:id/no-show", "Ghi vắng mặt vòng luyện"],
  ["POST", "/api/company/practices/:id/rounds/:id/guest-link", "Tạo link khách cho vòng luyện"],
  ["PUT", "/api/company/practice-finance/payout-account", "Đổi tài khoản nhận tiền của công ty"],
  ["POST", "/api/company/practice-finance/payouts", "Công ty gửi yêu cầu rút tiền"],
  ["PATCH", "/api/company/applications/:id/status", "Đổi trạng thái đơn ứng tuyển"],

  // Mentor (chỉ thao tác tiền được ghi)
  ["POST", "/api/mentor/payout", "Gửi yêu cầu rút tiền"],
  ["PATCH", "/api/mentor/payout-account", "Đổi tài khoản nhận tiền"],
  ["POST", "/api/mentor/request-price-change", "Yêu cầu đổi giá buổi tư vấn"],
];

function toMatcher(pattern) {
  const body = pattern
    .split("/")
    .map((part) => (part.startsWith(":") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${body}/?$`);
}

/** Mẫu cụ thể (ít đoạn `:id`) xét trước, để `/questions/bulk` không bị `/questions/:id` bắt. */
const MATCHERS = ACTIONS.map(([method, pattern, label]) => ({
  method,
  re: toMatcher(pattern),
  label,
  params: (pattern.match(/:/g) || []).length,
})).sort((a, b) => a.params - b.params);

/** Tên tiếng Việt của thao tác, hoặc `""` nếu chưa có trong danh sách. */
export function auditActionLabel(method, path) {
  const m = String(method || "").toUpperCase();
  const p = String(path || "").split("?")[0];
  const hit = MATCHERS.find((x) => x.method === m && x.re.test(p));
  return hit ? hit.label : "";
}

export const AUDIT_ACTION_PATTERNS = ACTIONS;

/** Nhóm lọc, khớp `GROUP_FILTERS` trong `backend/src/controllers/adminAuditController.js`. */
export const AUDIT_GROUP_OPTIONS = [
  { value: "", label: "Mọi nhóm thao tác" },
  { value: "money", label: "Tiền (thu, hoàn, rút, giải ngân)" },
  { value: "people", label: "Người dùng & đối tác" },
  { value: "content", label: "Kiểm định nội dung" },
  { value: "company", label: "Hoạt động công ty" },
  { value: "system", label: "Cấu hình & booking" },
];

/** "Thành công", "Thành công · <kết quả>" hoặc "Thất bại: <lý do>" thay cho mã HTTP. */
export function auditResultText(details = {}) {
  if (details.success) return details.summary ? `Thành công · ${details.summary}` : "Thành công";
  if (details.error) return `Thất bại: ${details.error}`;
  const code = Number(details.statusCode);
  if (code === 401 || code === 403) return "Thất bại: không có quyền";
  if (code === 404) return "Thất bại: không tìm thấy dữ liệu";
  if (code === 409) return "Thất bại: trạng thái đã thay đổi, cần tải lại";
  if (code >= 500) return "Thất bại: lỗi hệ thống";
  return "Thất bại: dữ liệu gửi lên không hợp lệ";
}
