/**
 * /api/company-practices — gói luyện quy trình phỏng vấn công ty của ứng viên (đơn V4, C-11).
 * Mua gói ở `POST /api/jobs/:id/practice` (CP-05).
 *
 * CP-06: thanh toán trọn gói qua đường ray CK + SePay (checkout, submit-transfer); ứng viên bỏ gói chưa thanh toán.
 * CP-07: đặt lịch vòng đang mở, vào phòng.
 */
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authJwt } from "../middleware/authJwt.js";
import { requireRole } from "../middleware/requireRole.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import * as practices from "../services/companyPracticeService.js";
import * as payments from "../services/companyPracticePaymentService.js";

export const companyPracticesRouter = Router();
companyPracticesRouter.use(authJwt, requireRole("customer"));

const mutationLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.userId,
  message: { success: false, error: "Bạn thao tác quá nhiều. Vui lòng thử lại sau." },
});

companyPracticesRouter.get("/me", asyncHandler(async (req, res) => {
  res.json({ success: true, practices: await practices.listMyPractices(req.userId) });
}));

companyPracticesRouter.get("/:id", asyncHandler(async (req, res) => {
  res.json({ success: true, practice: await practices.getMyPractice(req.userId, req.params.id) });
}));

companyPracticesRouter.post("/:id/checkout", mutationLimit, asyncHandler(async (req, res) => {
  const { practice, payment } = await payments.checkoutCompanyPractice(req.userId, req.params.id);
  res.json({ success: true, practice, payment });
}));

companyPracticesRouter.patch("/:id/submit-transfer", mutationLimit, asyncHandler(async (req, res) => {
  const { practice, payment } = await payments.submitCompanyPracticeTransfer(req.userId, req.params.id);
  res.json({ success: true, practice, payment });
}));

companyPracticesRouter.post("/:id/cancel", mutationLimit, asyncHandler(async (req, res) => {
  res.json({ success: true, practice: await practices.cancelUnpaidPractice(req.userId, req.params.id) });
}));
