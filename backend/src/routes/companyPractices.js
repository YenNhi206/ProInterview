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
import { requireVerifiedEmail } from "../middleware/requireVerifiedEmail.js";
import { requireRole } from "../middleware/requireRole.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import * as practices from "../services/companyPracticeService.js";
import * as payments from "../services/companyPracticePaymentService.js";
import * as rounds from "../services/companyPracticeRoundsService.js";
import { User } from "../models/User.js";

export const companyPracticesRouter = Router();

/**
 * CP-07 (Q19): người nội bộ của công ty vào phòng bằng link khách, không cần tài khoản.
 * Đăng ký trước `authJwt` để route này công khai. Token sai / hết hạn / đã tạo lại → 403.
 */
const guestLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Thử quá nhiều lần. Vui lòng thử lại sau." },
});

companyPracticesRouter.get("/guest-meeting", guestLimit, asyncHandler(async (req, res) => {
  const { round, meeting } = await rounds.guestRoundMeeting(req.query.token, { name: req.query.name });
  res.json({ success: true, round, meeting });
}));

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

companyPracticesRouter.post("/:id/checkout", mutationLimit, requireVerifiedEmail(), asyncHandler(async (req, res) => {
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

// CP-07: khung giờ trống, đặt lịch vòng đang mở (tuần tự, Q8), vào phòng JaaS của vòng.
companyPracticesRouter.get("/:id/rounds/:rid/slots", asyncHandler(async (req, res) => {
  res.json({ success: true, ...(await rounds.listRoundSlots(req.userId, req.params.id, req.params.rid, { days: req.query.days })) });
}));

companyPracticesRouter.post("/:id/rounds/:rid/schedule", mutationLimit, asyncHandler(async (req, res) => {
  res.json({ success: true, round: await rounds.scheduleRound(req.userId, req.params.id, req.params.rid, req.body) });
}));

companyPracticesRouter.get("/:id/rounds/:rid/meeting", asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select("name email avatar").lean();
  const { round, meeting } = await rounds.candidateRoundMeeting({ _id: req.userId, ...user }, req.params.id, req.params.rid);
  res.json({ success: true, round, meeting });
}));
