import { CVAnalysis, CV_ANALYSIS_DONE_FILTER } from "../models/CVAnalysis.js";
import { User } from "../models/User.js";
import { validateSaveAnalysis, formatValidationError } from "../dto/cvAnalysis.dto.js";
import { logger } from "../config/logger.js";
import { enforceExpiry } from "../utils/planGuard.js";
import { warmAnalyzer } from "../services/cvAnalyzerWake.js";
import { cvAttachmentFileUrl } from "../utils/cloudinaryRawFile.js";

/**
 * cvFileUrl/jdFileUrl lưu DB là path tương đối (/uploads/...) hoặc link Cloudinary không mở trực tiếp được —
 * đổi thành URL đầy đủ, có chữ ký, trước khi trả FE. `result._ui` giữ bản sao mà FE ưu tiên đọc nên đổi cùng.
 */
function withResolvedFileUrls(analysis) {
  if (!analysis) return analysis;
  const doc = analysis.toObject ? analysis.toObject() : { ...analysis };
  const withUrls = (o) => ({
    ...o,
    ...(o.cvFileUrl ? { cvFileUrl: cvAttachmentFileUrl(o.cvFileUrl) } : {}),
    ...(o.jdFileUrl ? { jdFileUrl: cvAttachmentFileUrl(o.jdFileUrl) } : {}),
  });
  const out = withUrls(doc);
  if (out.result?._ui) out.result = { ...out.result, _ui: withUrls(out.result._ui) };
  return out;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Normalize skill item: string "React" → { name: "React" } */
function normalizeSkillItem(item) {
  return typeof item === "string" ? { name: item } : item;
}

// Python skill extractor đôi khi trả về cả cụm câu dài thay vì tên skill ngắn
// gọn (JD định dạng lạ). Cắt bớt trước khi validate để không mất cả bản phân
// tích chỉ vì một skill lỗi — giới hạn phải khớp skillItemSchema (dto/cvAnalysis.dto.js).
const MAX_SKILL_NAME_LEN = 100;

function truncateSkillItem(item) {
  if (typeof item === "string") return item.slice(0, MAX_SKILL_NAME_LEN);
  if (item && typeof item === "object" && typeof item.name === "string") {
    return { ...item, name: item.name.slice(0, MAX_SKILL_NAME_LEN) };
  }
  return item;
}

function sanitizeSkillsPayload(body) {
  const skills = body?.result?.skills;
  if (!skills) return body;
  if (Array.isArray(skills.cv)) skills.cv = skills.cv.map(truncateSkillItem);
  if (Array.isArray(skills.jd)) skills.jd = skills.jd.map(truncateSkillItem);
  return body;
}

/**
 * Transform flat frontend payload → nested DB schema.
 *
 * Frontend (DTO-validated):          DB (CVAnalysisResultSchema):
 *   result.matchScore          →      result.match.score
 *   result.matchedKeywords     →      result.match.matchedKeywords
 *   result.missingKeywords     →      result.match.missingKeywords
 *   result.skills.cv[]         →      normalized to { name, category, ... }
 */
function transformToDb(value) {
  const { matchScore, matchedKeywords, missingKeywords, skills, scores, suggestions, _ui } =
    value.result;

  const normalizedSkills = skills
    ? {
        cv:      (skills.cv ?? []).map(normalizeSkillItem),
        jd:      (skills.jd ?? []).map(normalizeSkillItem),
        matched: skills.matched ?? [],
        missing: skills.missing ?? [],
      }
    : undefined;

  const ui = value.result?._ui;
  return {
    cvFileName:  value.cvFileName,
    cvFileId:    value.cvFileId,
    cvFileUrl:   value.cvFileUrl || ui?.cvFileUrl || undefined,
    cvText:      ui?.cvText ? String(ui.cvText).slice(0, 120_000) : undefined,
    jdFileName:  value.jdFileName,
    jdFileId:    value.jdFileId,
    jdFileUrl:   value.jdFileUrl || ui?.jdFileUrl || undefined,
    jdText:      ui?.jdText ? String(ui.jdText).slice(0, 120_000) : undefined,
    field:       value.field || undefined,
    position:    value.position || undefined,
    mode:        value.mode,
    tier:        value.tier,
    planAtTime:  value.planAtTime,
    meta:        value.meta,
    result: {
      ...(normalizedSkills && { skills: normalizedSkills }),
      match: {
        score:           matchScore,
        matchedKeywords: matchedKeywords ?? [],
        missingKeywords: missingKeywords ?? [],
      },
      ...(scores      && { scores }),
      ...(suggestions && { suggestions }),
      ...(_ui         && { _ui }),
    },
  };
}

// ── Controller ────────────────────────────────────────────────────────────────

export const CVController = {
  /** Lấy quota còn lại */
  getQuota: async (req, res) => {
    warmAnalyzer(); // trang phân tích CV gọi quota lúc mở
    try {
      let user = await User.findById(req.userId).select("quota plan planExpiresAt");
      if (!user) return res.status(404).json({ success: false, error: "Người dùng không tồn tại" });

      user = await enforceExpiry(user);
      res.json({ success: true, quota: user.quota });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /** Lưu bản phân tích CV (kết quả từ Python / FE) */
  createAnalysis: async (req, res) => {
    const userId = req.userId;

    // ── Step 1: Validate schema + business rules qua DTO ──────────────────
    sanitizeSkillsPayload(req.body);
    const { error, value, businessErrors } = validateSaveAnalysis(req.body);

    if (error) {
      const details = formatValidationError(error);
      logger.warn("cv_analysis_schema_invalid", { userId, details });
      return res.status(400).json({
        success: false,
        error: "schema_invalid",
        details,
      });
    }

    if (businessErrors) {
      logger.warn("cv_analysis_business_rule_violation", { userId, businessErrors });
      return res.status(400).json({
        success: false,
        error: "business_rule_violation",
        details: businessErrors,
      });
    }

    // ── Step 2 (N-11): bản ghi đã mở ở POST /api/cv/analyze* — ghi đè vào đó, không tạo bản ghi thứ hai ──
    let run = null;
    if (value.analysisId) {
      run = await CVAnalysis.findOne({ _id: value.analysisId, userId }).select("mode status quotaCharged meta").lean();
      if (!run) {
        return res.status(404).json({ success: false, error: "Không tìm thấy bản phân tích để cập nhật." });
      }
      if (run.mode !== value.mode) {
        return res.status(400).json({ success: false, error: "Chế độ phân tích không khớp với bản ghi đang cập nhật." });
      }
      if (run.status === "failed") {
        return res.status(409).json({ success: false, error: "Lần phân tích này bị lỗi nên không có kết quả để lưu. Vui lòng phân tích lại." });
      }
    }

    // ── Step 3: Kiểm tra quota (với auto-downgrade nếu plan hết hạn) ─────
    // Bản ghi đã trừ lượt lúc Python trả kết quả (`quotaCharged`) thì không trừ lần nữa.
    const needsCharge = !run?.quotaCharged;
    let user = await User.findById(userId).select("quota plan planExpiresAt").catch(() => null);
    if (!user) {
      return res.status(404).json({ success: false, error: "Người dùng không tồn tại" });
    }

    user = await enforceExpiry(user);

    if (needsCharge) {
      // Atomic: chỉ increment nếu used < limit — tránh race condition
      const updatedUser = await User.findOneAndUpdate(
        { _id: userId, "quota.cvAnalysisUsed": { $lt: user.quota?.cvAnalysisLimit ?? 3 } },
        { $inc: { "quota.cvAnalysisUsed": 1 } },
        { new: true }
      );
      if (!updatedUser) {
        logger.warn("cv_analysis_quota_exceeded", {
          userId,
          used:  user.quota?.cvAnalysisUsed,
          limit: user.quota?.cvAnalysisLimit,
        });
        return res.status(403).json({
          success: false,
          error: "quota_exceeded",
          message: "Bạn đã hết lượt phân tích CV. Vui lòng nâng cấp gói.",
        });
      }
    }

    // ── Step 4: Transform payload → DB schema ─────────────────────────────
    const dbPayload = transformToDb(value);

    // ── Step 5: Persist ───────────────────────────────────────────────────
    try {
      let analysis;
      if (run) {
        // Thời gian đo ở server (N-11) đáng tin hơn số FE gửi; giữ số server nếu có.
        const meta = {
          ...(run.meta || {}),
          ...(dbPayload.meta || {}),
          ...(run.meta?.processingTimeMs != null ? { processingTimeMs: run.meta.processingTimeMs } : {}),
        };
        analysis = await CVAnalysis.findOneAndUpdate(
          { _id: run._id, userId },
          {
            $set: { ...dbPayload, meta, status: "completed", completedAt: new Date(), quotaCharged: true },
            $unset: { error: "" },
          },
          { new: true, runValidators: true },
        );
      } else {
        analysis = await CVAnalysis.create({
          userId,
          ...dbPayload,
          status:       "completed",
          completedAt:  new Date(),
          quotaCharged: true,
        });
      }

      logger.info("cv_analysis_created", {
        userId,
        analysisId:  String(analysis._id),
        updatedRun:  Boolean(run),
        mode:        analysis.mode,
        tier:        analysis.tier,
        matchScore:  analysis.result?.match?.score,
      });

      return res.status(run ? 200 : 201).json({ success: true, analysis: withResolvedFileUrls(analysis) });
    } catch (err) {
      // Rollback quota vì lưu thất bại nhưng quota đã bị tăng ở bước 3
      if (needsCharge) {
        await User.findByIdAndUpdate(userId, { $inc: { "quota.cvAnalysisUsed": -1 } })
          .catch((e) => logger.error("cv_quota_rollback_failed", { userId, error: e.message }));
      }
      logger.error("cv_analysis_create_failed", { userId, error: err.message });
      return res.status(500).json({ success: false, error: err.message });
    }
  },

  /** Danh sách lịch sử */
  list: async (req, res) => {
    try {
      // N-11: bản ghi đang chạy / lỗi không hiện trong lịch sử.
      const list = await CVAnalysis.find({ userId: req.userId, ...CV_ANALYSIS_DONE_FILTER })
        .sort({ createdAt: -1 })
        .select("-cvText -jdText"); // loại raw text để giảm payload
      res.json({ success: true, list: list.map(withResolvedFileUrls) });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /** Chi tiết 1 bản ghi */
  getAnalysis: async (req, res) => {
    try {
      const analysis = await CVAnalysis.findOne({ _id: req.params.id, userId: req.userId });
      if (!analysis) return res.status(404).json({ success: false, error: "Không tìm thấy" });
      res.json({ success: true, analysis: withResolvedFileUrls(analysis) });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  /** Xóa bản ghi */
  deleteAnalysis: async (req, res) => {
    try {
      const deleted = await CVAnalysis.findOneAndDelete({ _id: req.params.id, userId: req.userId });
      if (!deleted) return res.status(404).json({ success: false, error: "Không tìm thấy để xóa" });
      // Hoàn lại 1 lượt quota (chỉ khi used > 0 để tránh âm).
      await User.findOneAndUpdate(
        { _id: req.userId, "quota.cvAnalysisUsed": { $gt: 0 } },
        { $inc: { "quota.cvAnalysisUsed": -1 } },
      ).catch((e) => logger.error("cv_quota_refund_failed", { userId: req.userId, error: e.message }));
      res.json({ success: true, message: "Đã xóa bản phân tích CV" });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },

  submitFeedback: async (req, res) => {
    try {
      const { rating } = req.body;
      if (!["helpful", "not_helpful"].includes(rating)) {
        return res.status(400).json({ success: false, error: "rating phải là helpful hoặc not_helpful" });
      }
      const doc = await CVAnalysis.findOneAndUpdate(
        { _id: req.params.id, userId: req.userId },
        { "feedback.rating": rating, "feedback.submittedAt": new Date() },
        { new: true, select: "feedback" }
      );
      if (!doc) return res.status(404).json({ success: false, error: "Không tìm thấy" });
      res.json({ success: true, feedback: doc.feedback });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  },
};
