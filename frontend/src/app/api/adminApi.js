import { authFetch, hasAuthCredentials } from "../utils/auth/auth.js";
import { authedFetch, ERROR_MESSAGES, normalizeApiError } from "./authedJson.js";

export const adminApi = {
  getStats: () => authedFetch("/api/admin/stats"),
  /** Trang tổng quan: việc đang chờ admin (`todo`) + quy mô nền tảng (`platform`). */
  getOverview: () => authedFetch("/api/admin/overview"),
  getMentors: () => authedFetch("/api/admin/mentors"),
  getMentorById: (id) => authedFetch(`/api/admin/mentors/${encodeURIComponent(id)}`),
  /**
   * Khóa (`isActive: false`) bắt buộc `reason`; `mode`: `after_obligations` (ngừng nhận học viên mới, tự khóa khi dạy xong)
   * hoặc `immediate` (khóa ngay, hủy + hoàn tiền buổi chưa bắt đầu). `isActive: true` cũng dùng để hủy lệnh chờ khóa.
   */
  updateMentorStatus: (id, isActive, reason = "", mode = "immediate") =>
    authedFetch(`/api/admin/mentors/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(isActive ? { isActive } : { isActive, reason, mode }),
    }),
  rejectMentorApplication: (id, reason) =>
    authedFetch(`/api/admin/mentors/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    }),
  updateMentorCommission: (id, payload = {}) =>
    authedFetch(`/api/admin/mentors/${id}/commission`, {
      method: "PATCH",
      body: JSON.stringify(payload ?? {}),
    }),
  approveMentorPrice: (id) =>
    authedFetch(`/api/admin/mentors/${id}/approve-price`, {
      method: "POST",
    }),
  rejectMentorPrice: (id, reason = "") =>
    authedFetch(`/api/admin/mentors/${id}/reject-price`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  getUsers: () => authedFetch("/api/admin/users?limit=1000"),
  getUserById: (id) => authedFetch(`/api/admin/users/${encodeURIComponent(id)}`),
  /** Khóa (`isActive: false`) bắt buộc `reason`; không tự khóa mình, không khóa admin, cố vấn đang hoạt động → 409 kèm `mentorId`. */
  updateUserStatus: (id, isActive, reason = "") =>
    authedFetch(`/api/admin/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(isActive ? { isActive } : { isActive, reason }),
    }),
  /** Ràng buộc của tài khoản (buổi đã trả, gói còn hạn, …), chỉ đọc. */
  getUserImpact: (id) => authedFetch(`/api/admin/users/${encodeURIComponent(id)}/impact`),
  /** Cấp / thu hồi Platform Moderator (`customer` ↔ `moderator`). Route nằm ở /api/users, không phải /api/admin. */
  setUserRole: (id, role) =>
    authedFetch(`/api/users/${encodeURIComponent(id)}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }),

  getBookings: () => authedFetch("/api/admin/bookings"),
  /** A-03: ảnh check-in webcam của mentor (`checkIns`, `total`) + buổi đã tới giờ chưa check-in (`missing`). */
  getBookingCheckIns: () => authedFetch("/api/admin/bookings/check-ins"),
  getBookingById: (id) => authedFetch(`/api/admin/bookings/${encodeURIComponent(id)}`),
  getSystemOverview: () => authedFetch("/api/admin/system/overview"),
  /** IV-18: cấu hình Admin chỉnh được → `{ settings, schema }`. */
  getSettings: () => authedFetch("/api/admin/settings"),
  /** Body `{ interview: { silenceCheckAfterSec?, repromptWaitSec?, maxReprompts? } }`. */
  updateSettings: (patch) => authedFetch("/api/admin/settings", { method: "PATCH", body: JSON.stringify(patch) }),
  getContentStats: () => authedFetch("/api/admin/content/stats"),
  updateBookingStatus: (id, status, reason = "") =>
    authedFetch(`/api/admin/bookings/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason }),
    }),
  /** Ngoại lệ khi SePay không khớp — mặc định dùng webhook SePay. */
  confirmBookingTransferPayment: (id, body = {}) =>
    authedFetch(`/api/admin/bookings/${id}/confirm-transfer-payment`, {
      method: "PATCH",
      body: JSON.stringify(body ?? {}),
    }),
  confirmBookingRefund: (id) =>
    authedFetch(`/api/admin/bookings/${id}/confirm-refund`, {
      method: "PATCH",
      body: JSON.stringify({}),
    }),
  getCoursePaymentEnrollments: () => authedFetch("/api/admin/enrollments/course-payments"),
  /** A-04: chuyển khoản khóa học theo lần trả (mua lẻ / đơn giỏ hàng) — status: pending | paid. */
  getCourseTransfers: (status = "pending") =>
    authedFetch(`/api/admin/payments/course-transfers?status=${encodeURIComponent(status)}`),
  getCourseFinanceSummary: () => authedFetch("/api/admin/finance/courses"),
  getSubscriptionFinanceSummary: () => authedFetch("/api/admin/finance/subscriptions"),
  getPlatformFinanceSummary: (params = {}) => {
    const q = new URLSearchParams();
    if (params.month) q.set("month", params.month);
    const qs = q.toString();
    return authedFetch(`/api/admin/finance/platform-summary${qs ? `?${qs}` : ""}`);
  },
  confirmEnrollmentTransferPayment: (id, body = {}) =>
    authedFetch(`/api/admin/enrollments/${id}/confirm-transfer-payment`, {
      method: "PATCH",
      body: JSON.stringify(body ?? {}),
    }),
  confirmCartOrderPayment: (id, body) => authedFetch(`/api/admin/cart-orders/${id}/confirm-transfer`, {
    method: "POST", body: JSON.stringify(body),
  }),
  normalizeTransferRefs: (body = {}) =>
    authedFetch("/api/admin/payments/normalize-transfer-refs", {
      method: "POST",
      body: JSON.stringify(body ?? {}),
    }),
  /** A-04: sao kê SePay của một Payment (đã khớp hoặc cùng mã PI). */
  /** A-04: sao kê SePay theo mã PI (trang không có Payment theo dòng, vd. ghi danh khóa học). */
  getSepayEventsByRef: (ref) => authedFetch(`/api/admin/sepay-events?ref=${encodeURIComponent(ref)}`),
  getPaymentSepayEvents: (paymentId) => authedFetch(`/api/admin/payments/${encodeURIComponent(paymentId)}/sepay-events`),
  /** A-04: chuyển khoản gói Pro/Elite — status: pending | expired | paid. */
  getSubscriptionTransfers: (status = "pending") =>
    authedFetch(`/api/admin/payments/subscription-transfers?status=${encodeURIComponent(status)}`),
  confirmSubscriptionTransferPayment: (paymentId, body = {}) =>
    authedFetch(`/api/admin/payments/${paymentId}/confirm-subscription-transfer`, {
      method: "PATCH",
      body: JSON.stringify(body ?? {}),
    }),
  /** LP-11: chuyển khoản lộ trình — status: pending | expired | paid. */
  getLearningPathTransfers: (status = "open") =>
    authedFetch(`/api/admin/payments/learning-path-transfers?status=${encodeURIComponent(status)}`),
  /** LP-11: body `{ force?, forceNote?, amount? }`; giao dịch đã hết hạn cần `force` + lý do. */
  confirmLearningPathTransfer: (paymentId, body = {}) =>
    authedFetch(`/api/admin/payments/${paymentId}/confirm-learning-path-transfer`, {
      method: "PATCH",
      body: JSON.stringify(body ?? {}),
    }),
  /** LP-15: xem trước tiền hoàn khi hủy lộ trình (T − phần các buổi đã học). */
  previewCancelLearningPath: (pathId) => authedFetch(`/api/admin/learning-paths/${pathId}/cancel-preview`),
  /** LP-15: hủy lộ trình đang học; body `{ reason }` (≥ 5 ký tự). */
  cancelLearningPath: (pathId, reason) =>
    authedFetch(`/api/admin/learning-paths/${pathId}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }),
  /** Lộ trình cần Admin quyết định: mentee xin dừng, khiếu nại buổi bổ sung, mentor không ghi kết quả. */
  getLearningPathAttention: () => authedFetch("/api/admin/learning-paths/attention"),
  rejectLearningPathCancelRequest: (pathId, note) =>
    authedFetch(`/api/admin/learning-paths/${pathId}/cancel-request/reject`, { method: "POST", body: JSON.stringify({ note }) }),
  /** `decision`: `waive` (miễn phí buổi bổ sung) | `keep` (giữ đề xuất). */
  resolveLearningPathDispute: (pathId, sessionId, decision, note) =>
    authedFetch(`/api/admin/learning-paths/${pathId}/sessions/${sessionId}/dispute/resolve`, {
      method: "POST",
      body: JSON.stringify({ decision, note }),
    }),
  /** LP-15: xác nhận đã chuyển khoản hoàn; body `{ transferRef }`. */
  confirmLearningPathRefund: (paymentId, transferRef) =>
    authedFetch(`/api/admin/payments/${paymentId}/confirm-learning-path-refund`, {
      method: "PATCH",
      body: JSON.stringify({ transferRef }),
    }),
  /** Sổ giao dịch (A-01): `kind`, `stage` (open|waiting|done|refund|held|closed|all), `q`, `from`, `to` (YYYY-MM-DD). */
  getTransactions: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)).toString();
    return authedFetch(`/api/admin/transactions${qs ? `?${qs}` : ""}`);
  },
  getPayouts: () => authedFetch("/api/admin/payouts"),
  approvePayout: (id, note = "") =>
    authedFetch(`/api/admin/payouts/${id}/approve`, {
      method: "PATCH",
      body: JSON.stringify({ note }),
    }),
  rejectPayout: (id, reason = "") =>
    authedFetch(`/api/admin/payouts/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    }),
  markPayoutPaid: (id, body = {}) =>
    authedFetch(`/api/admin/payouts/${id}/mark-paid`, {
      method: "PATCH",
      body: JSON.stringify(body ?? {}),
    }),
  // Duyệt khóa học đã chuyển sang moderatorApi.js (`/api/moderator/courses/*`) —
  // admin không còn quyền kiểm duyệt nội dung.
  getReports: (params = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.set("status", params.status);
    if (params.open) q.set("open", "true");
    if (params.closed) q.set("closed", "true");
    if (params.targetType) q.set("targetType", params.targetType);
    if (params.page) q.set("page", String(params.page));
    if (params.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return authedFetch(`/api/admin/reports${qs ? `?${qs}` : ""}`);
  },
  updateReportStatus: (id, body) =>
    authedFetch(`/api/admin/reports/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  getReviews: (params = {}) => {
    const q = new URLSearchParams();
    if (params.targetType) q.set("targetType", params.targetType);
    if (params.limit) q.set("limit", String(params.limit));
    if (params.page) q.set("page", String(params.page));
    if (params.visible) q.set("visible", params.visible);
    if (params.rating) q.set("rating", params.rating);
    if (params.q) q.set("q", params.q);
    const qs = q.toString();
    return authedFetch(`/api/admin/reviews${qs ? `?${qs}` : ""}`);
  },
  setReviewVisibility: (id, isVisible) =>
    authedFetch(`/api/admin/reviews/${encodeURIComponent(id)}/visibility`, {
      method: "PATCH",
      body: JSON.stringify({ isVisible }),
    }),
  getUserBehavior: (days = 7) =>
    authedFetch(`/api/admin/analytics/user-behavior?days=${encodeURIComponent(days)}`),
  /** N-08: doanh thu theo nguồn. `{ days }` (1–366, mặc định 30) hoặc `{ month: "YYYY-MM" }`. */
  /** AIS-08: chi phí AI theo ngày và loại (`CostEvent`), `days` 1–90. */
  getAiCostDashboard: (days = 14) => authedFetch(`/api/admin/cost-dashboard?days=${encodeURIComponent(days)}`),
  getRevenueBySource: (params = {}) => {
    const q = new URLSearchParams();
    if (params.month) q.set("month", String(params.month));
    else if (params.days) q.set("days", String(params.days));
    const qs = q.toString();
    return authedFetch(`/api/admin/analytics/revenue${qs ? `?${qs}` : ""}`);
  },
  getUserJourney: (userId, params = {}) => {
    const q = new URLSearchParams();
    if (params.days) q.set("days", String(params.days));
    if (params.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return authedFetch(
      `/api/admin/analytics/users/${encodeURIComponent(userId)}/journey${qs ? `?${qs}` : ""}`,
    );
  },
};
