import { Router } from "express";
import path from "node:path";
import multer from "multer";
import { UPLOAD_MULTER_CHARSET } from "../utils/uploadFileName.js";
import { authJwt } from "../middleware/authJwt.js";
import { httpError } from "../utils/apiErrors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { cvAnalyzeLimiter } from "../middleware/rateLimiters.js";
import { requireCvAnalysisQuota } from "../utils/planGuard.js";
import { createStepTimer } from "../utils/stepTimer.js";
import { startAnalysisRun, finishAnalysisRun, logAnalysisTiming } from "../services/cvAnalysisRunService.js";
import { bestFitCvs } from "../services/cvBestFitService.js";
import { logger } from "../config/logger.js";
import { analyzerFetch, ensureAnalyzerAwake, markAnalyzerDown, ANALYZER_WAKING_MESSAGE } from "../services/cvAnalyzerWake.js";

export const cvMatchRouter = Router();

/** Khớp chữ "tối đa 10MB" ở trang phân tích. Tệp nằm trong RAM nên phải chặn, nếu không một tệp lớn làm sập server. */
const MAX_FILE_MB = 10;
const FILE_EXTS = new Set([".pdf", ".docx", ".txt"]);

const upload = multer({
  storage: multer.memoryStorage(),
  ...UPLOAD_MULTER_CHARSET,
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) =>
    FILE_EXTS.has(path.extname(file.originalname || "").toLowerCase())
      ? cb(null, true)
      : cb(httpError(400, "Chỉ nhận tệp PDF, DOCX hoặc TXT.")),
});

/** Nhận tệp cho các route phân tích; lỗi tệp trả 400 tiếng Việt. */
const uploadFiles = (...names) => {
  const handler = upload.fields(names.map((name) => ({ name, maxCount: 1 })));
  return (req, res, next) =>
    handler(req, res, (err) => {
      if (!(err instanceof multer.MulterError)) return next(err);
      return next(httpError(400, err.code === "LIMIT_FILE_SIZE" ? `Tệp quá lớn, tối đa ${MAX_FILE_MB}MB mỗi tệp.` : "Tệp tải lên không hợp lệ."));
    });
};

const FIELD_AI_DOWN_MESSAGE = "AI đang bận nên chưa chấm được CV. Bạn chưa bị trừ lượt, vui lòng thử lại sau ít phút.";

/**
 * Gọi Python. Trả `{ status, data }` khi Python phản hồi JSON, hoặc `{ status, error, logError }` khi không gọi
 * được / phản hồi không phải JSON (`status` là mã Express trả cho FE).
 */
async function callAnalyzer(endpoint, files, extraFields) {
  const form = new FormData();
  for (const [field, file] of Object.entries(files)) {
    const blob = new Blob([file.buffer], { type: file.mimetype || "application/octet-stream" });
    form.append(field, blob, file.originalname);
  }
  for (const [key, value] of Object.entries(extraFields)) {
    if (value != null && value !== "") form.append(key, String(value));
  }

  if (!(await ensureAnalyzerAwake())) {
    return { status: 503, error: ANALYZER_WAKING_MESSAGE, logError: "analyzer_wake_timeout" };
  }

  let response;
  try {
    response = await analyzerFetch(endpoint, { method: "POST", body: form });
  } catch (err) {
    markAnalyzerDown();
    logger.error("cv_analyze_python_unreachable", { endpoint, error: err?.message });
    return {
      status: 503,
      error: "Không kết nối được dịch vụ phân tích CV. Vui lòng thử lại sau ít phút.",
      logError: `fetch_failed: ${err?.message || err}`,
    };
  }

  const text = await response.text();
  // Đề xuất bd: Python gửi dấu vân tay prompt trong mọi phản hồi.
  const promptVersion = response.headers.get("x-prompt-version") || "";
  try {
    return { status: response.status, data: text ? JSON.parse(text) : {}, promptVersion };
  } catch (parseErr) {
    markAnalyzerDown();
    logger.error("cv_analyze_python_non_json", { endpoint, status: response.status, body: text?.slice(0, 200), error: parseErr?.message });
    return {
      status: 503,
      error: ANALYZER_WAKING_MESSAGE,
      logError: `non_json_http_${response.status}`,
      promptVersion,
    };
  }
}

function pythonErrorText(data, status) {
  const detail = data?.detail ?? data?.error ?? data?.message;
  if (typeof detail === "string" && detail) return detail;
  if (detail) return JSON.stringify(detail);
  return `http_${status}`;
}

/**
 * N-11: mở bản ghi `CVAnalysis` (`processing`) trước khi gọi Python, ghi `completed` / `failed` kèm
 * `meta.processingTimeMs` sau, log `cv_analysis_timing`. Phản hồi luôn kèm `analysisId` để FE ghi kết quả
 * đầy đủ vào đúng bản ghi này (`POST /api/cv/analyses { analysisId }`) hoặc gửi lại khi thử bậc thấp hơn.
 */
async function proxyToAnalyzer(endpoint, files, req, res, extraFields = {}) {
  const timing = createStepTimer();
  const analysisId = await timing.step("dbStartMs", () =>
    startAnalysisRun({
      userId: req.userId,
      analysisId: req.body?.analysisId,
      endpoint,
      cvFileName: files.resume?.originalname,
      jdFileName: files.jd?.originalname,
      field: extraFields.field,
    }),
  );

  let result = await timing.step("pythonMs", () => callAnalyzer(endpoint, files, extraFields));
  // Theo ngành mà LLM lỗi: Python trả điểm suy ra từ số kỹ năng, không phải AI đọc CV. Báo lỗi, không trừ lượt.
  if (endpoint === "/analyze/field" && result.data?.fallback === true) {
    result = { status: 503, error: FIELD_AI_DOWN_MESSAGE, logError: "llm_fallback", promptVersion: result.promptVersion };
  }
  const ok = !result.error && result.status >= 200 && result.status < 300;
  const errorText = result.error ? result.logError || result.error : ok ? "" : pythonErrorText(result.data, result.status);
  const finished = await timing.step("dbFinishMs", () =>
    finishAnalysisRun(analysisId, {
      userId: req.userId,
      ok,
      durationMs: timing.elapsed(),
      raw: result.data,
      error: errorText,
      httpStatus: result.status,
      promptVersion: result.promptVersion,
    }),
  );
  const succeeded = ok && finished.ok;
  logAnalysisTiming(
    timing.summary({
      ok: succeeded,
      analysisId,
      userId: String(req.userId),
      endpoint,
      httpStatus: result.status,
      ...(succeeded ? {} : { error: finished.quotaExceeded ? "quota_exceeded" : errorText.slice(0, 200) }),
      cvBytes: files.resume?.buffer?.length ?? 0,
      jdBytes: files.jd?.buffer?.length ?? 0,
    }),
  );

  if (finished.quotaExceeded) {
    return res.status(403).json({
      success: false,
      error: "quota_exceeded",
      message: "Bạn đã hết lượt phân tích CV. Vui lòng nâng cấp gói.",
      analysisId,
    });
  }
  if (result.error) return res.status(result.status).json({ success: false, error: result.error, analysisId });

  // Surface LLM key errors as 502 with actionable message
  if (result.status === 502 && result.data?.detail) {
    return res.status(502).json({ success: false, error: pythonErrorText(result.data, 502), analysisId });
  }

  const body = result.data && typeof result.data === "object" && !Array.isArray(result.data) ? result.data : { data: result.data };
  res.status(result.status).json({ ...body, analysisId });
}

// POST /api/cv/analyze — skill matching (không cần Ollama)
cvMatchRouter.post(
  "/analyze",
  authJwt,
  cvAnalyzeLimiter,
  requireCvAnalysisQuota,
  uploadFiles("resume", "jd"),
  asyncHandler(async (req, res) => {
    const resume = req.files?.["resume"]?.[0];
    const jd = req.files?.["jd"]?.[0];
    if (!resume || !jd) return res.status(400).json({ success: false, error: "Cần tải lên cả CV và JD (PDF, DOCX hoặc TXT)" });
    await proxyToAnalyzer("/analyze", { resume, jd }, req, res);
  }),
);

// POST /api/cv/analyze/full — skill matching + Ollama scoring
cvMatchRouter.post(
  "/analyze/full",
  authJwt,
  cvAnalyzeLimiter,
  requireCvAnalysisQuota,
  uploadFiles("resume", "jd"),
  asyncHandler(async (req, res) => {
    const resume = req.files?.["resume"]?.[0];
    const jd = req.files?.["jd"]?.[0];
    if (!resume || !jd) return res.status(400).json({ success: false, error: "Cần tải lên cả CV và JD (PDF, DOCX hoặc TXT)" });
    await proxyToAnalyzer("/analyze/full", { resume, jd }, req, res);
  }),
);

// POST /api/cv/analyze/suggestions — full pipeline + suggestions
cvMatchRouter.post(
  "/analyze/suggestions",
  authJwt,
  cvAnalyzeLimiter,
  requireCvAnalysisQuota,
  uploadFiles("resume", "jd"),
  asyncHandler(async (req, res) => {
    const resume = req.files?.["resume"]?.[0];
    const jd = req.files?.["jd"]?.[0];
    if (!resume || !jd) return res.status(400).json({ success: false, error: "Cần tải lên cả CV và JD (PDF, DOCX hoặc TXT)" });
    await proxyToAnalyzer("/analyze/suggestions", { resume, jd }, req, res);
  }),
);

// POST /api/cv/analyze/field — CV + ngành nghề (không JD)
cvMatchRouter.post(
  "/analyze/field",
  authJwt,
  cvAnalyzeLimiter,
  requireCvAnalysisQuota,
  uploadFiles("resume"),
  asyncHandler(async (req, res) => {
    const resume = req.files?.["resume"]?.[0];
    const field = req.body?.field || "IT / Công nghệ";
    if (!resume) return res.status(400).json({ success: false, error: "Cần tải lên CV (PDF, DOCX hoặc TXT)" });
    await proxyToAnalyzer("/analyze/field", { resume }, req, res, { field });
  }),
);

// PR-05: POST /api/cv/best-fit — xếp hạng 2–5 CV trong kho với một JD (jdText hoặc jobPostId).
// Cần còn lượt phân tích CV (gọi LLM) nhưng không trừ lượt.
cvMatchRouter.post(
  "/best-fit",
  authJwt,
  cvAnalyzeLimiter,
  requireCvAnalysisQuota,
  asyncHandler(async (req, res) => {
    const bestFit = await bestFitCvs(req.userId, req.body);
    res.json({ success: true, bestFit });
  }),
);
