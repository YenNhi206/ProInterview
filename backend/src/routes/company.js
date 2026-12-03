import { Router } from "express";
import { authJwt } from "../middleware/authJwt.js";
import { requireCompanyModerator } from "../middleware/requireCompanyModerator.js";
import { companyModeratorAuditLog } from "../middleware/adminAuditLog.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { companyQuestionGenLimiter } from "../middleware/rateLimiters.js";
import { CompanyWorkspaceController } from "../controllers/companyWorkspaceController.js";
import { CompanyJobsController } from "../controllers/companyJobsController.js";
import {
  listCompanyApplications,
  getCompanyApplication,
  changeCompanyApplicationStatus,
} from "../services/applicationsService.js";
import * as practiceCompany from "../services/companyPracticeCompanyService.js";
import * as practiceRounds from "../services/companyPracticeRoundsService.js";
import * as practiceOutcome from "../services/companyPracticeOutcomeService.js";
import * as practiceFinance from "../services/companyPayoutService.js";
import { User } from "../models/User.js";

export const companyRouter = Router();

// Mọi route ở đây bắt buộc qua authJwt và requireCompanyModerator (CO-03).
// Thao tác ghi (POST/PATCH/...) được ghi vào nhật ký `company_moderator_action`, xem ở /admin/audit-log.
companyRouter.use(authJwt, requireCompanyModerator, companyModeratorAuditLog);

// Thông tin công ty & Dashboard tóm tắt
companyRouter.get("/profile", asyncHandler(CompanyWorkspaceController.getProfile));
companyRouter.get("/dashboard", asyncHandler(CompanyWorkspaceController.getDashboardStats));

// CO-05: Quản lý ngân hàng câu hỏi công ty
companyRouter.get("/questions", asyncHandler(CompanyWorkspaceController.listQuestions));
companyRouter.post("/questions", asyncHandler(CompanyWorkspaceController.createQuestion));
companyRouter.post("/questions/generate", companyQuestionGenLimiter, asyncHandler(CompanyWorkspaceController.generateQuestions));
companyRouter.post("/questions/upload", asyncHandler(CompanyWorkspaceController.uploadQuestions));
companyRouter.post("/questions/batch-approve", asyncHandler(CompanyWorkspaceController.batchApproveQuestions));
companyRouter.post("/questions/batch-reject", asyncHandler(CompanyWorkspaceController.batchRejectQuestions));
companyRouter.patch("/questions/:id", asyncHandler(CompanyWorkspaceController.editQuestion));
companyRouter.post("/questions/:id/approve", asyncHandler(CompanyWorkspaceController.approveQuestion));
companyRouter.post("/questions/:id/reject", asyncHandler(CompanyWorkspaceController.rejectQuestion));

// CO-07: Quản lý Rubric đánh giá
companyRouter.get("/rubrics", asyncHandler(CompanyWorkspaceController.listRubrics));
companyRouter.post("/rubrics", asyncHandler(CompanyWorkspaceController.createRubric));
companyRouter.get("/rubrics/:id", asyncHandler(CompanyWorkspaceController.getRubricById));
companyRouter.patch("/rubrics/:id", asyncHandler(CompanyWorkspaceController.updateRubric));
companyRouter.post("/rubrics/:id/submit", asyncHandler(CompanyWorkspaceController.submitRubric));

// JB-01: Tin tuyển dụng (tạo / sửa bản nháp, đăng, đóng). Không cần duyệt trước khi đăng (quyết định 8).
companyRouter.get("/jobs", asyncHandler(CompanyJobsController.list));
companyRouter.post("/jobs", asyncHandler(CompanyJobsController.create));
companyRouter.get("/jobs/:id", asyncHandler(CompanyJobsController.get));
companyRouter.patch("/jobs/:id", asyncHandler(CompanyJobsController.update));
companyRouter.patch("/jobs/:id/status", asyncHandler(CompanyJobsController.changeStatus));

// CP-04 (CM-05): quy trình luyện phỏng vấn của job (vòng, giá, lịch). Bật bán cần giá > 0, ≥ 1 vòng, đã khai báo lịch.
companyRouter.get("/jobs/:id/practice-program", asyncHandler(async (req, res) => {
  res.json({ success: true, program: await practiceCompany.getPracticeProgram(req.companyId, req.params.id) });
}));
companyRouter.put("/jobs/:id/practice-program", asyncHandler(async (req, res) => {
  res.json({ success: true, program: await practiceCompany.savePracticeProgram(req.companyId, req.userId, req.params.id, req.body) });
}));
companyRouter.post("/jobs/:id/practice-program/copy", asyncHandler(async (req, res) => {
  res.json({ success: true, program: await practiceCompany.copyPracticeProgram(req.companyId, req.userId, req.params.id, req.body) });
}));

// CP-08 (CM-06): gói luyện của công ty, ghi kết quả vòng, ghi vắng mặt (Q13).
companyRouter.get("/practices", asyncHandler(async (req, res) => {
  const { practices, pagination, counts } = await practiceOutcome.listCompanyPractices(req.companyId, req.query);
  res.json({ success: true, practices, pagination, counts });
}));
companyRouter.get("/practices/:id", asyncHandler(async (req, res) => {
  res.json({ success: true, practice: await practiceOutcome.getCompanyPractice(req.companyId, req.params.id) });
}));
// HR xếp / đổi lịch vòng → ứng viên xác nhận (đề xuất (au)).
companyRouter.post("/practices/:id/rounds/:rid/schedule", asyncHandler(async (req, res) => {
  res.json({ success: true, round: await practiceRounds.proposeRoundSchedule(req.companyId, req.userId, req.params.id, req.params.rid, req.body) });
}));
companyRouter.patch("/practices/:id/rounds/:rid/outcome", asyncHandler(async (req, res) => {
  res.json({ success: true, practice: await practiceOutcome.recordRoundOutcome(req.companyId, req.userId, req.params.id, req.params.rid, req.body) });
}));
companyRouter.post("/practices/:id/rounds/:rid/no-show", asyncHandler(async (req, res) => {
  res.json({ success: true, practice: await practiceOutcome.recordRoundNoShow(req.companyId, req.userId, req.params.id, req.params.rid, req.body) });
}));

// CP-09a (CM-06): số dư gói luyện, tài khoản nhận, yêu cầu rút tiền.
companyRouter.get("/practice-finance", asyncHandler(async (req, res) => {
  res.json({ success: true, finance: await practiceFinance.getCompanyPracticeFinance(req.companyId) });
}));
companyRouter.put("/practice-finance/payout-account", asyncHandler(async (req, res) => {
  res.json({ success: true, finance: await practiceFinance.updateCompanyPayoutAccount(req.companyId, req.body) });
}));
companyRouter.post("/practice-finance/payouts", asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, payout: await practiceFinance.requestCompanyPayout(req.companyId, req.userId, req.body) });
}));

// CP-07 (Q19): Company Moderator vào phòng vòng luyện với vai `company` (moderator phòng); tạo / tạo lại link khách.
companyRouter.get("/practices/:id/rounds/:rid/meeting", asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select("name email avatar").lean();
  const { round, meeting } = await practiceRounds.companyRoundMeeting(req.companyId, { _id: req.userId, ...user }, req.params.id, req.params.rid);
  res.json({ success: true, round, meeting });
}));
companyRouter.post("/practices/:id/rounds/:rid/guest-link", asyncHandler(async (req, res) => {
  res.json({ success: true, guestLink: await practiceRounds.issueGuestLink(req.companyId, req.userId, req.params.id, req.params.rid) });
}));

// JB-09: đơn ứng tuyển vào job của công ty. Chỉ đơn có đồng ý; đơn công ty khác → 404; đơn đã rút chỉ còn tên.
companyRouter.get("/applications", asyncHandler(async (req, res) => {
  const { applications, pagination, counts } = await listCompanyApplications(req.companyId, req.query);
  res.json({ success: true, applications, pagination, counts });
}));
companyRouter.get("/applications/:id", asyncHandler(async (req, res) => {
  res.json({ success: true, application: await getCompanyApplication(req.companyId, req.userId, req.params.id) });
}));
companyRouter.patch("/applications/:id/status", asyncHandler(async (req, res) => {
  res.json({ success: true, application: await changeCompanyApplicationStatus(req.companyId, req.userId, req.params.id, req.body) });
}));
