import { adminAuditLog } from "../middleware/adminAuditLog.js";
import { AdminAuditController } from "../controllers/adminAuditController.js";
import { AdminAccountController } from "../controllers/adminAccountController.js";
import { Router } from "express";
import { confirmCartOrderPayment } from "../services/cartService.js";
import { authJwt } from "../middleware/authJwt.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { AdminController } from "../controllers/adminController.js";
import { AdminCostDashboardController } from "../controllers/adminCostDashboardController.js";
import { AdminCompanyController } from "../controllers/adminCompanyController.js";
import { upload } from "../middleware/upload.js";
import { adminConfirmLearningPathTransfer, listLearningPathTransfersForAdmin } from "../services/learningPathPaymentService.js";
import { adminConfirmCompanyPracticeTransfer, listCompanyPracticeTransfersForAdmin } from "../services/companyPracticePaymentService.js";
import * as practiceAdmin from "../services/companyPracticeAdminService.js";
import { cancelLearningPathByAdmin, confirmLearningPathRefund, previewLearningPathCancel, rejectCancelRequestByAdmin } from "../services/learningPathCancelService.js";
import { resolveSupplementaryDispute } from "../services/learningPathSupplementaryService.js";
import { listLearningPathAttention } from "../services/learningPathAttentionService.js";
import { getRevenueBySource, resolveRevenuePeriod } from "../services/revenueAnalyticsService.js";
import { listAdminTransactions } from "../services/adminTransactionsService.js";
import { getSystemSettings, systemSettingsSchema, updateSystemSettings } from "../services/systemSettingsService.js";

export const adminRouter = Router();

adminRouter.use(authJwt, requireAdmin, adminAuditLog);
adminRouter.get("/audit-log", asyncHandler(AdminAuditController.getAuditLog));
adminRouter.get("/users/:id/impact", asyncHandler(AdminAccountController.impact));
adminRouter.post("/users/:id/close", asyncHandler(AdminAccountController.close));
adminRouter.post("/mentors/:id/payouts", asyncHandler(AdminAccountController.payout));
adminRouter.get("/finance/reconciliation", asyncHandler(AdminAccountController.reconciliation));
adminRouter.post("/finance/release-earnings", asyncHandler(AdminAccountController.release));
adminRouter.get("/payments/held", asyncHandler(AdminAccountController.held));
adminRouter.patch("/payments/:id/refund-held", asyncHandler(AdminAccountController.refundHeld));
adminRouter.post("/cart-orders/:id/confirm-transfer", asyncHandler(async (req, res) => {
  const result = await confirmCartOrderPayment(req.params.id, {
    force: Boolean(req.body?.force), forceNote: req.body?.forceNote,
    amount: req.body?.amount, adminUserId: req.userId,
  });
  res.json({ success: true, order: result.order });
}));

adminRouter.get("/stats", asyncHandler(AdminController.getStats));
// Trang tổng quan admin: việc đang chờ xử lý + quy mô nền tảng.
adminRouter.get("/overview", asyncHandler(async (_req, res) => {
  const { getAdminOverview } = await import("../services/adminOverviewService.js");
  res.json({ success: true, overview: await getAdminOverview() });
}));
adminRouter.get("/cost-dashboard", asyncHandler(AdminCostDashboardController.getCostDashboard));
adminRouter.get("/cost-dashboard/cache-metrics", asyncHandler(AdminCostDashboardController.getCacheMetrics));
adminRouter.get("/reports", asyncHandler(AdminController.getReports));
adminRouter.patch("/reports/:id", asyncHandler(AdminController.updateReport));
adminRouter.get("/reviews", asyncHandler(AdminController.getReviews));
adminRouter.patch("/reviews/:id/visibility", asyncHandler(AdminController.setReviewVisibility));
adminRouter.get("/mentors", asyncHandler(AdminController.getAllMentors));
adminRouter.get("/mentors/:id", asyncHandler(AdminController.getMentorById));
adminRouter.patch("/mentors/:id/status", asyncHandler(AdminController.toggleMentorStatus));
adminRouter.patch("/mentors/:id/reject", asyncHandler(AdminController.rejectMentorApplication));
adminRouter.patch("/mentors/:id/commission", asyncHandler(AdminController.updateMentorCommission));
adminRouter.post("/mentors/:id/approve-price", asyncHandler(AdminController.approveMentorPrice));
adminRouter.post("/mentors/:id/reject-price", asyncHandler(AdminController.rejectMentorPrice));


adminRouter.get("/users", asyncHandler(AdminController.getAllUsers));
adminRouter.get("/users/:id", asyncHandler(AdminController.getUserById));
adminRouter.patch("/users/:id/status", asyncHandler(AdminController.toggleUserStatus));


adminRouter.get("/bookings", asyncHandler(AdminController.getAllBookings));
// A-03: ảnh check-in webcam của mentor + buổi đã tới giờ chưa check-in (đặt trước `/bookings/:id`).
adminRouter.get("/bookings/check-ins", asyncHandler(async (_req, res) => {
  const { listBookingCheckInsForAdmin } = await import("../services/adminBookingCheckInsService.js");
  res.json({ success: true, ...(await listBookingCheckInsForAdmin()) });
}));
adminRouter.get("/bookings/:id", asyncHandler(AdminController.getBookingById));
adminRouter.get("/system/overview", asyncHandler(AdminController.getSystemOverview));
// IV-18: cấu hình hệ thống Admin chỉnh được (ngưỡng im lặng phòng phỏng vấn AI). adminAuditLog ghi PATCH.
adminRouter.get("/settings", asyncHandler(async (_req, res) => {
  res.json({ success: true, settings: await getSystemSettings(), schema: systemSettingsSchema() });
}));
adminRouter.patch("/settings", asyncHandler(async (req, res) => {
  const result = await updateSystemSettings(req.body, req.userId);
  if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
  res.json({ success: true, settings: result.settings, schema: systemSettingsSchema() });
}));
adminRouter.get("/content/stats", asyncHandler(AdminController.getContentStats));
adminRouter.get("/finance/courses", asyncHandler(AdminController.getCourseFinanceSummary));
adminRouter.get("/finance/subscriptions", asyncHandler(AdminController.getSubscriptionFinanceSummary));
adminRouter.get("/finance/platform-summary", asyncHandler(AdminController.getPlatformFinanceSummary));
adminRouter.patch(
  "/bookings/:id/confirm-transfer-payment",
  asyncHandler(AdminController.confirmBookingTransferPayment),
);
adminRouter.patch("/bookings/:id/confirm-refund", asyncHandler(AdminController.confirmBookingRefund));
adminRouter.get("/enrollments/course-payments", asyncHandler(AdminController.getCoursePaymentEnrollments));
// A-04: chuyển khoản khóa học, một dòng = một lần trả (mua lẻ hoặc cả đơn giỏ hàng) — ?status=pending | paid.
adminRouter.get("/payments/course-transfers", asyncHandler(async (req, res) => {
  const { listCourseTransfersForAdmin } = await import("../services/adminCoursePaymentsService.js");
  res.json({ success: true, ...(await listCourseTransfersForAdmin({ status: req.query.status })) });
}));
adminRouter.patch(
  "/enrollments/:id/confirm-transfer-payment",
  asyncHandler(AdminController.confirmEnrollmentTransferPayment),
);
adminRouter.post("/payments/normalize-transfer-refs", asyncHandler(AdminController.normalizeTransferReferences));
// A-04: chuyển khoản gói Pro/Elite — ?status=pending | expired | paid (`subscription-pending` giữ cho client cũ, luôn là pending).
const listSubscriptionTransfers = (forced) => asyncHandler(async (req, res) => {
  const { listSubscriptionTransfersForAdmin } = await import("../services/adminSubscriptionTransfersService.js");
  res.json({ success: true, ...(await listSubscriptionTransfersForAdmin({ status: forced || req.query.status })) });
});
adminRouter.get("/payments/subscription-transfers", listSubscriptionTransfers());
adminRouter.get("/payments/subscription-pending", listSubscriptionTransfers("pending"));
// A-04: sao kê SePay của một giao dịch (khớp vào giao dịch hoặc cùng mã PI mà không khớp được).
adminRouter.get("/payments/:id/sepay-events", asyncHandler(async (req, res) => {
  const { listSepayEventsForPayment } = await import("../services/adminSepayEventsService.js");
  const result = await listSepayEventsForPayment(req.params.id);
  if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
  res.json({ success: true, payment: result.payment, events: result.events });
}));
adminRouter.get("/sepay-events", asyncHandler(async (req, res) => {
  const { listSepayEventsByRef } = await import("../services/adminSepayEventsService.js");
  const result = await listSepayEventsByRef(req.query.ref);
  if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
  res.json({ success: true, events: result.events });
}));
adminRouter.patch(
  "/payments/:id/confirm-subscription-transfer",
  asyncHandler(AdminController.confirmSubscriptionTransferPayment),
);
// CP-06: đối soát tay chuyển khoản gói luyện công ty (trọn gói, Payment type company_practice).
adminRouter.get("/payments/company-practice-transfers", asyncHandler(async (req, res) => {
  const { payments, stats } = await listCompanyPracticeTransfersForAdmin({ status: req.query.status, limit: req.query.limit });
  res.json({ success: true, payments, stats });
}));
adminRouter.patch("/payments/:id/confirm-company-practice-transfer", asyncHandler(async (req, res) => {
  const result = await adminConfirmCompanyPracticeTransfer(req.params.id, {
    adminUserId: req.userId,
    force: Boolean(req.body?.force),
    forceNote: String(req.body?.forceNote || "").trim(),
    amount: req.body?.amount,
  });
  if (!result.ok) return res.status(result.status || 400).json({ success: false, error: result.error });
  res.json({ success: true, payment: result.payment, practice: result.practice, idempotent: Boolean(result.idempotent) });
}));
// CP-09b: gói luyện công ty — danh sách, huỷ và hoàn tiền, xử lý vòng gắn cờ Q17, xác nhận đã chuyển khoản hoàn.
adminRouter.get("/company-practices", asyncHandler(async (req, res) => {
  const { practices, stats } = await practiceAdmin.listPracticesForAdmin(req.query);
  res.json({ success: true, practices, stats });
}));
adminRouter.get("/company-practices/:id", asyncHandler(async (req, res) => {
  res.json({ success: true, practice: await practiceAdmin.getPracticeForAdmin(req.params.id) });
}));
adminRouter.post("/company-practices/:id/cancel", asyncHandler(async (req, res) => {
  const { practice, refundAmount } = await practiceAdmin.cancelPracticeByAdmin(req.params.id, { adminUserId: req.userId, reason: req.body?.reason });
  res.json({ success: true, practice, refundAmount });
}));
adminRouter.post("/company-practices/:id/rounds/:rid/resolve", asyncHandler(async (req, res) => {
  const { practice, refundAmount } = await practiceAdmin.resolveFlaggedRound(req.params.id, req.params.rid, {
    action: req.body?.action, reason: req.body?.reason, adminUserId: req.userId,
  });
  res.json({ success: true, practice, refundAmount });
}));
adminRouter.patch("/payments/:id/confirm-company-practice-refund", asyncHandler(async (req, res) => {
  res.json({ success: true, payment: await practiceAdmin.confirmCompanyPracticeRefund(req.params.id, { adminUserId: req.userId, transferRef: req.body?.transferRef }) });
}));
// LP-11: đối soát tay chuyển khoản lộ trình (trọn gói, Payment type learning_path).
adminRouter.get("/payments/learning-path-transfers", asyncHandler(async (req, res) => {
  const { payments, stats } = await listLearningPathTransfersForAdmin({ status: req.query.status, limit: req.query.limit });
  res.json({ success: true, payments, stats });
}));
adminRouter.patch("/payments/:id/confirm-learning-path-transfer", asyncHandler(async (req, res) => {
  const result = await adminConfirmLearningPathTransfer(req.params.id, {
    adminUserId: req.userId,
    force: Boolean(req.body?.force),
    forceNote: String(req.body?.forceNote || "").trim(),
    amount: req.body?.amount,
  });
  if (!result.ok) return res.status(result.status || 400).json({ success: false, error: result.error });
  res.json({ success: true, payment: result.payment, learningPath: result.learningPath, idempotent: Boolean(result.idempotent) });
}));
// LP-15: admin hủy lộ trình đang học, hoàn phần chưa học (T − phần các buổi đã học), rồi xác nhận đã chuyển khoản hoàn.
const sendResult = (res, result, extra = (r) => r) => {
  if (!result.ok) return res.status(result.status || 400).json({ success: false, error: result.error });
  const { ok, ...rest } = result;
  return res.json({ success: true, ...extra(rest) });
};
adminRouter.get("/learning-paths/:id/cancel-preview", asyncHandler(async (req, res) => sendResult(res, await previewLearningPathCancel(req.params.id))));
adminRouter.post("/learning-paths/:id/cancel", asyncHandler(async (req, res) =>
  sendResult(res, await cancelLearningPathByAdmin(req.params.id, { adminUserId: req.userId, reason: req.body?.reason }))));
// Lộ trình cần Admin quyết định: mentee xin dừng, khiếu nại buổi bổ sung, mentor không ghi kết quả / không đề xuất buổi bổ sung.
adminRouter.get("/learning-paths/attention", asyncHandler(async (_req, res) => {
  res.json({ success: true, items: await listLearningPathAttention() });
}));
adminRouter.post("/learning-paths/:id/cancel-request/reject", asyncHandler(async (req, res) =>
  sendResult(res, await rejectCancelRequestByAdmin(req.params.id, { note: req.body?.note }))));
adminRouter.post("/learning-paths/:id/sessions/:sid/dispute/resolve", asyncHandler(async (req, res) => {
  const { learningPath } = await resolveSupplementaryDispute(req.params.id, req.params.sid, {
    decision: req.body?.decision, note: req.body?.note, adminUserId: req.userId,
  });
  res.json({ success: true, learningPath });
}));
adminRouter.patch("/payments/:id/confirm-learning-path-refund", asyncHandler(async (req, res) =>
  sendResult(res, await confirmLearningPathRefund(req.params.id, { adminUserId: req.userId, transferRef: req.body?.transferRef }))));
adminRouter.patch("/bookings/:id/status", asyncHandler(AdminController.updateBookingStatus));
// A-01: sổ giao dịch thống nhất (tiền vào từ Payment, tiền ra từ PayoutRequest).
adminRouter.get("/transactions", asyncHandler(async (req, res) => res.json({ success: true, ...(await listAdminTransactions(req.query)) })));
adminRouter.get("/payouts", asyncHandler(AdminController.getPayoutRequests));
adminRouter.patch("/payouts/:id/approve", asyncHandler(AdminAccountController.approve));
adminRouter.patch("/payouts/:id/mark-paid", asyncHandler(AdminAccountController.paid));
adminRouter.patch("/payouts/:id/reject", asyncHandler(AdminAccountController.reject));
// Duyệt khóa học đã chuyển sang `/api/moderator/courses/*` (routes/moderator.js) —
// kiểm định nội dung thuộc moderator, không còn là quyền của admin.
adminRouter.get("/analytics/user-behavior", asyncHandler(AdminController.getPlatformBehavior));
adminRouter.get("/analytics/users/:id/journey", asyncHandler(AdminController.getUserJourney));
// N-08: doanh thu theo nguồn (booking, khóa, gói, lộ trình) — ?days=30 hoặc ?month=YYYY-MM.
adminRouter.get("/analytics/revenue", asyncHandler(async (req, res) => {
  const resolved = resolveRevenuePeriod({ days: req.query.days, month: req.query.month });
  if (!resolved.ok) return res.status(400).json({ success: false, error: resolved.error });
  res.json({ success: true, revenue: await getRevenueBySource(resolved.period) });
}));

// ----- Quản lý đối tác doanh nghiệp / Công ty (CO-01 & CO-02) -----
adminRouter.get("/companies", asyncHandler(AdminCompanyController.list));
adminRouter.post("/companies", asyncHandler(AdminCompanyController.create));
adminRouter.get("/companies/:id", asyncHandler(AdminCompanyController.getById));
adminRouter.patch("/companies/:id", asyncHandler(AdminCompanyController.update));
adminRouter.patch("/companies/:id/status", asyncHandler(AdminCompanyController.toggleStatus));
adminRouter.post("/companies/:id/invites", asyncHandler(AdminCompanyController.inviteModerator));
adminRouter.get("/companies/:id/invites", asyncHandler(AdminCompanyController.listInvites));
adminRouter.post("/companies/:id/invites/:inviteId/revoke", asyncHandler(AdminCompanyController.revokeInvite));
