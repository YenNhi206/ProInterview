import { Router } from "express";
import { authJwt } from "../middleware/authJwt.js";
import { requireModerator } from "../middleware/requireRole.js";
import { moderatorAuditLog } from "../middleware/adminAuditLog.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { companyQuestionGenLimiter } from "../middleware/rateLimiters.js";
import { AdminController } from "../controllers/adminController.js";
import { ModeratorController } from "../controllers/moderatorController.js";
import { ModeratorRubricController } from "../controllers/moderatorRubricController.js";
import { ModeratorCompanyQuestionController } from "../controllers/moderatorCompanyQuestionController.js";

/**
 * Moderator — lớp kiểm định chất lượng, tách khỏi vận hành của admin.
 *
 * Duyệt khóa học chuyển hẳn từ `/api/admin/courses/*` sang đây: admin KHÔNG còn
 * duyệt được nữa (xem requireRole.js — cổng này không cho admin đi vòng).
 * Handler tái dùng AdminController vì logic duyệt không đổi, chỉ đổi người có quyền.
 *
 * `moderatorAuditLog` ghi `type: "moderator_action"` theo req.userId nên thao tác của moderator
 * vẫn hiện trong trang /admin/audit-log (lọc `?actor=moderator`), tách riêng khỏi thao tác admin.
 */
export const moderatorRouter = Router();

moderatorRouter.use(authJwt, requireModerator, moderatorAuditLog);

// Thống kê nội dung — moderator cần để xếp thứ tự hàng đợi duyệt.
// Admin vẫn giữ bản của mình ở /api/admin/content/stats (dùng ở trang Phỏng vấn AI).
moderatorRouter.get("/content/stats", asyncHandler(AdminController.getContentStats));

// ── Duyệt khóa học ────────────────────────────────────────────────────────────
moderatorRouter.get("/courses/pending", asyncHandler(AdminController.getPendingCourses));
moderatorRouter.get("/courses/published", asyncHandler(AdminController.getPublishedCourses));
moderatorRouter.patch("/courses/:id/approve", asyncHandler(AdminController.approveCourse));
moderatorRouter.patch("/courses/:id/reject", asyncHandler(AdminController.rejectCourse));
moderatorRouter.patch("/courses/:id/archive", asyncHandler(AdminController.archiveCourse));

// ── Ngân hàng câu hỏi (HITL — spec S1 §3) ────────────────────────────────────
// "/questions/bulk" phải đứng trước "/questions/:id" để không bị bắt nhầm làm :id.
// IV-02: danh mục kỹ năng (IV-01) cho bộ lọc / form sửa câu.
moderatorRouter.get("/skills", asyncHandler(ModeratorController.listInterviewSkills));
// IV-04: kịch bản phỏng vấn AI (soạn → gửi duyệt → duyệt / trả lại; lưu trữ).
moderatorRouter.get("/interview-scripts", asyncHandler(ModeratorController.listInterviewScripts));
// IV-05: "Thiếu câu theo skill" gom từ `plan.questionGaps`; đứng trước "/:id".
moderatorRouter.get("/interview-scripts/question-gaps", asyncHandler(ModeratorController.listQuestionGaps));
moderatorRouter.post("/interview-scripts", asyncHandler(ModeratorController.createInterviewScript));
moderatorRouter.get("/interview-scripts/:id", asyncHandler(ModeratorController.getInterviewScript));
moderatorRouter.patch("/interview-scripts/:id", asyncHandler(ModeratorController.updateInterviewScript));
moderatorRouter.post("/interview-scripts/:id/submit", asyncHandler(ModeratorController.submitInterviewScript));
moderatorRouter.post("/interview-scripts/:id/approve", asyncHandler(ModeratorController.approveInterviewScript));
moderatorRouter.post("/interview-scripts/:id/return", asyncHandler(ModeratorController.returnInterviewScript));
moderatorRouter.post("/interview-scripts/:id/archive", asyncHandler(ModeratorController.archiveInterviewScript));
moderatorRouter.get("/questions", asyncHandler(ModeratorController.listQuestions));
// Ngân hàng câu theo kịch bản của một vai trò; đứng trước "/questions/:id".
moderatorRouter.get("/questions/overview", asyncHandler(ModeratorController.getQuestionBankOverview));
moderatorRouter.post("/questions/bulk", asyncHandler(ModeratorController.bulkQuestions));
// IV-03: AI sinh câu nháp mở rộng theo kỹ năng (dùng chung giới hạn tần suất với CO-04).
moderatorRouter.post("/questions/generate", companyQuestionGenLimiter, asyncHandler(ModeratorController.generateBankQuestions));
moderatorRouter.post("/questions", asyncHandler(ModeratorController.createQuestion));
moderatorRouter.get("/questions/:id", asyncHandler(ModeratorController.getQuestion));
moderatorRouter.patch("/questions/:id", asyncHandler(ModeratorController.editQuestion));
moderatorRouter.patch("/questions/:id/approve", asyncHandler(ModeratorController.approveQuestion));
moderatorRouter.patch("/questions/:id/deprecate", asyncHandler(ModeratorController.deprecateQuestion));

// ── Hàng đợi kiểm định ───────────────────────────────────────────────────────
moderatorRouter.get("/queue", asyncHandler(ModeratorController.listQueue));
moderatorRouter.get("/queue/:id", asyncHandler(ModeratorController.getQueueItem));
moderatorRouter.patch("/queue/:id/claim", asyncHandler(ModeratorController.claimQueueItem));
moderatorRouter.patch("/queue/:id/resolve", asyncHandler(ModeratorController.resolveQueueItem));

// ── IV-12: duyệt và chốt kết quả buổi phỏng vấn AI ───────────────────────────
// `:id` là id ModerationItem `session_review`; nhận buổi bằng PATCH /queue/:id/claim (một buổi một người giữ).
moderatorRouter.get("/session-reviews", asyncHandler(ModeratorController.listSessionReviews));
moderatorRouter.get("/session-reviews/:id", asyncHandler(ModeratorController.getSessionReview));
moderatorRouter.post("/session-reviews/:id/finalize", asyncHandler(ModeratorController.finalizeSessionReview));

// ── JB-04: tin tuyển dụng bị báo cáo, ẩn / bỏ ẩn ────────────────────────────
// Báo cáo tin nằm trong hàng đợi với `type=job_post_report` (GET /queue?type=job_post_report), xử lý bằng
// PATCH /queue/:id/resolve { action: "hide_job" | "dismiss", note }.
moderatorRouter.get("/jobs", asyncHandler(ModeratorController.listJobs));
moderatorRouter.patch("/jobs/:id/visibility", asyncHandler(ModeratorController.setJobVisibility));

// ── Quality dashboard ────────────────────────────────────────────────────────
moderatorRouter.get("/quality/stats", asyncHandler(ModeratorController.qualityStats));

// ── Đề xuất bd: Kiểm soát AI (mọi điểm AI + cổng con người), lịch sử prompt, dữ liệu dạy AI ──
moderatorRouter.get("/ai-control", asyncHandler(ModeratorController.aiControl));
moderatorRouter.get("/prompts", asyncHandler(ModeratorController.listPrompts));
moderatorRouter.get("/prompts/:key/examples", asyncHandler(ModeratorController.getPromptExamples));
// Gỡ ví dụ không sửa bản đang chạy: tạo version mới + đề xuất `example_removal` chờ duyệt ở /ai-improvements.
moderatorRouter.post("/prompts/:key/examples/remove", asyncHandler(ModeratorController.removePromptExamples));
moderatorRouter.get("/ai-benchmark", asyncHandler(ModeratorController.aiBenchmark));

// ── AI-05: Learning from Reviews — duyệt / từ chối / rollback đề xuất cải tiến AI ──
moderatorRouter.get("/ai-improvements", asyncHandler(ModeratorController.listAiImprovements));
moderatorRouter.get("/ai-improvements/:id", asyncHandler(ModeratorController.getAiImprovement));
moderatorRouter.patch("/ai-improvements/:id", asyncHandler(ModeratorController.reviewAiImprovement));
moderatorRouter.post("/ai-improvements/:id/backtest", asyncHandler(ModeratorController.backtestAiImprovement));

// ── CO-08: Phê duyệt Rubric doanh nghiệp ─────────────────────────────────────
// ── Câu hỏi doanh nghiệp: duyệt tầng hai (CO-16), tách khỏi ngân hàng câu chung ở trên ──
moderatorRouter.get("/company-questions", asyncHandler(ModeratorCompanyQuestionController.list));
moderatorRouter.post("/company-questions/bulk", asyncHandler(ModeratorCompanyQuestionController.bulk));
moderatorRouter.post("/company-questions/:id/approve", asyncHandler(ModeratorCompanyQuestionController.approve));
moderatorRouter.post("/company-questions/:id/reject", asyncHandler(ModeratorCompanyQuestionController.reject));

moderatorRouter.get("/rubrics", asyncHandler(ModeratorRubricController.list));
moderatorRouter.get("/rubrics/:id", asyncHandler(ModeratorRubricController.getById));
moderatorRouter.post("/rubrics/:id/approve", asyncHandler(ModeratorRubricController.approve));
moderatorRouter.post("/rubrics/:id/reject", asyncHandler(ModeratorRubricController.reject));
moderatorRouter.post("/rubrics/:id/ai-review", asyncHandler(ModeratorRubricController.aiReview)); // CO-09
