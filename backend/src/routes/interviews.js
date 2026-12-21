import { Router } from "express";
import multer from "multer";
import { authJwt } from "../middleware/authJwt.js";
import { analyzeFaceLimiter } from "../middleware/rateLimiters.js";
import { InterviewsController } from "../controllers/interviewsController.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { UPLOAD_MULTER_CHARSET } from "../utils/uploadFileName.js";

const upload = multer({ storage: multer.memoryStorage(), ...UPLOAD_MULTER_CHARSET, limits: { fileSize: 10 * 1024 * 1024 } });

export const interviewsRouter = Router();

// Public — 3 câu hỏi baseline cố định cho free trial (không cần đăng nhập)
interviewsRouter.get("/baseline-questions", asyncHandler(InterviewsController.getBaselineQuestions));

// IV-08: vị trí có kịch bản đã duyệt + xem trước kế hoạch buổi (không trừ lượt)
interviewsRouter.get("/roles", authJwt, asyncHandler(InterviewsController.listInterviewRoles));
interviewsRouter.post("/sessions/plan-preview", authJwt, asyncHandler(InterviewsController.previewPlan));

// Session lifecycle
interviewsRouter.post("/sessions", authJwt, asyncHandler(InterviewsController.createSession));
interviewsRouter.patch("/sessions/:id", authJwt, asyncHandler(InterviewsController.updateAnswer));
interviewsRouter.post("/sessions/:id/complete", authJwt, asyncHandler(InterviewsController.completeSession));
interviewsRouter.post("/sessions/:id/evaluate", authJwt, asyncHandler(InterviewsController.evaluateSession));
interviewsRouter.get("/sessions", authJwt, asyncHandler(InterviewsController.list));
// IV-15: câu đào sâu đã duyệt (gói Pro)
interviewsRouter.post("/sessions/:id/probe", authJwt, asyncHandler(InterviewsController.selectProbe));
interviewsRouter.patch("/sessions/:id/probe", authJwt, asyncHandler(InterviewsController.saveProbeAnswer));
interviewsRouter.get("/sessions/:id/room-config", authJwt, asyncHandler(InterviewsController.getRoomConfig));
interviewsRouter.get("/sessions/:id", authJwt, asyncHandler(InterviewsController.getById));
// Middleware: validate image size trước khi gọi Vision API (tránh lạm dụng credits)
const validateFaceImage = (req, res, next) => {
  const b64 = req.body?.imageBase64;
  if (b64 && b64.length > 1_400_000) {
    // base64 > 1.4 M chars ≈ image > ~1 MB — từ chối
    return res.status(413).json({ success: true, emotion: null, reason: "image_too_large" });
  }
  next();
};

interviewsRouter.post(
  "/sessions/:id/analyze-face",
  authJwt,
  analyzeFaceLimiter,
  validateFaceImage,
  asyncHandler(InterviewsController.analyzeFace),
);

// IV-09: 2 endpoint sinh câu bằng LLM đã ngừng (quyết định IV-00), trả 410.
interviewsRouter.post("/generate-questions", authJwt, asyncHandler(InterviewsController.retiredQuestionGeneration));
interviewsRouter.post(
  "/sessions/:id/generate-followup-questions",
  authJwt,
  asyncHandler(InterviewsController.retiredQuestionGeneration),
);
interviewsRouter.post(
  "/extract-cv-text",
  authJwt,
  upload.single("file"),
  asyncHandler(InterviewsController.extractCvText),
);
