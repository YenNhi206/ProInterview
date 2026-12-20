/**
 * Ứng viên báo sai kết quả phân tích CV (đề xuất bd, REQ AIS-05).
 *
 * Phân tích CV (service Python) trả kết quả thẳng cho ứng viên, không có bản nháp chờ duyệt. Cổng con người
 * ở đây là sau khi ra kết quả: ứng viên báo sai → Report `cv_analysis` + ModerationItem `cv_analysis_report`
 * trong hàng đợi kiểm định. Item chụp lại kết quả và phiên bản prompt Python (`meta.promptVersion`) lúc bị báo,
 * nên moderator biết lỗi thuộc bản prompt nào.
 *
 * Moderator xử lý: `confirm_ai_error` (AI sai, bắt buộc ghi nhận xét gửi ứng viên) hoặc `dismiss`.
 */
import Joi from "joi";
import mongoose from "mongoose";
import { CVAnalysis } from "../models/CVAnalysis.js";
import { Report, CV_ANALYSIS_REPORT_TARGET_TYPE, CV_ANALYSIS_REPORT_REASON_CODES } from "../models/Report.js";
import { ModerationItem, CV_ANALYSIS_REPORT_ITEM_TYPE } from "../models/ModerationItem.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { logger } from "../config/logger.js";
import { notifyPlatformModerators } from "./moderatorNotifyService.js";

export const CV_REPORT_ACTIONS = ["dismiss", "confirm_ai_error"];

const bodySchema = Joi.object({
  targetType: Joi.string().valid(CV_ANALYSIS_REPORT_TARGET_TYPE).required(),
  targetId: Joi.string().hex().length(24).required(),
  reasonCode: Joi.string().valid(...CV_ANALYSIS_REPORT_REASON_CODES).required(),
  note: Joi.string().allow("").trim().max(500).default(""),
}).unknown(false);

/** Ảnh chụp kết quả lúc bị báo: ứng viên phân tích lại thì bản ghi cũ vẫn giữ để đối chiếu. */
export function buildCvSnapshot(analysis) {
  const match = analysis.result?.match ?? null;
  return {
    mode: analysis.mode ?? "",
    field: analysis.field ?? "",
    tier: analysis.tier ?? "",
    score: match?.score ?? null,
    scores: analysis.result?.scores ?? null,
    matchedKeywords: (match?.matchedKeywords ?? []).slice(0, 30),
    missingKeywords: (match?.missingKeywords ?? []).slice(0, 30),
    cvFileName: analysis.cvFileName ?? "",
    jdFileName: analysis.jdFileName ?? "",
    promptVersion: analysis.meta?.promptVersion ?? "",
    llmModel: analysis.meta?.llmModel ?? "",
    analyzedAt: analysis.completedAt ?? analysis.createdAt ?? null,
  };
}

/** POST /api/reports { targetType: "cv_analysis", targetId, reasonCode, note } */
export async function createCvAnalysisReport(uid, body) {
  const { error, value } = bodySchema.validate(body ?? {}, { abortEarly: false });
  if (error) return { ok: false, status: 400, error: error.details.map((d) => d.message).join("; ") };
  const { targetId, reasonCode, note } = value;

  const analysis = await CVAnalysis.findById(targetId).lean();
  if (!analysis) return { ok: false, status: 404, error: "Không tìm thấy lượt phân tích CV." };
  if (String(analysis.userId) !== uid) return { ok: false, status: 403, error: "Chỉ báo cáo lượt phân tích CV của chính bạn." };
  if (analysis.status && analysis.status !== "completed") {
    return { ok: false, status: 400, error: "Lượt phân tích này chưa có kết quả." };
  }

  let report;
  try {
    report = await Report.create({
      reportedBy: uid,
      targetType: CV_ANALYSIS_REPORT_TARGET_TYPE,
      targetId,
      reasonCode,
      description: note,
    });
  } catch (err) {
    if (err?.code === 11000) return { ok: false, status: 409, error: "Bạn đã báo cáo kết quả phân tích này rồi." };
    throw err;
  }

  let item;
  try {
    item = await ModerationItem.create({
      type: CV_ANALYSIS_REPORT_ITEM_TYPE,
      priority: "normal",
      refs: { cvAnalysisId: analysis._id, reportId: report._id, userId: report.reportedBy },
      snapshot: { cvAnalysis: buildCvSnapshot(analysis) },
    });
  } catch (err) {
    // Không để report mồ côi (không có item thì moderator không thấy): xóa để ứng viên gửi lại.
    await Report.deleteOne({ _id: report._id }).catch(() => {});
    throw err;
  }
  notifyPlatformModerators({
    type: "moderation_report",
    title: "Ứng viên báo cáo kết quả phân tích CV",
    body: "Có báo cáo mới trong hàng đợi kiểm định, cần bạn xem xét.",
    actionUrl: "/moderator/queue",
  });
  logger.info("cv_analysis_reported", { analysisId: targetId, reasonCode, promptVersion: analysis.meta?.promptVersion ?? "" });
  return { ok: true, reportId: String(report._id), moderationItemId: String(item._id) };
}

const RESOLVED_MESSAGE = {
  confirm_ai_error: "Đội ngũ kiểm định xác nhận kết quả phân tích CV có sai sót. Cảm ơn bạn đã báo, phản hồi này được dùng để cải thiện AI.",
  dismiss: "Đội ngũ kiểm định đã xem kết quả phân tích CV bạn báo và thấy kết quả phù hợp.",
};

/**
 * Đóng item `cv_analysis_report` (gọi từ `moderationQueueService.resolveItem` sau khi đã kiểm quyền nhận item).
 * @param {import("mongoose").Document} item
 */
export async function resolveCvAnalysisItem(item, { action, note }, moderatorId) {
  if (!CV_REPORT_ACTIONS.includes(action)) {
    return { ok: false, status: 400, error: "Báo cáo phân tích CV chỉ xử lý bằng confirm_ai_error hoặc dismiss." };
  }
  if (action === "confirm_ai_error" && !String(note ?? "").trim()) {
    return { ok: false, status: 400, error: "Ghi rõ AI sai ở đâu trước khi xác nhận (gửi kèm cho ứng viên)." };
  }
  const status = action === "dismiss" ? "dismissed" : "resolved";
  const now = new Date();
  const closed = await ModerationItem.findOneAndUpdate(
    { _id: item._id, status: { $nin: ["resolved", "dismissed"] } },
    { $set: { status, assignee: item.assignee ?? moderatorId, resolution: { action, note, by: moderatorId, at: now } } },
    { returnDocument: "after" },
  ).lean();
  if (!closed) return { ok: false, status: 409, error: "Mục này đã được xử lý." };

  const report = item.refs?.reportId
    ? await Report.findByIdAndUpdate(
        item.refs.reportId,
        { $set: { status, resolvedBy: moderatorId, resolvedAt: now, resolution: note || RESOLVED_MESSAGE[action] } },
        { returnDocument: "after" },
      ).lean()
    : null;

  const reporterId = report?.reportedBy ?? item.refs?.userId;
  if (reporterId && mongoose.isValidObjectId(reporterId)) {
    const analysisId = item.refs?.cvAnalysisId ? String(item.refs.cvAnalysisId) : "";
    const mode = item.snapshot?.cvAnalysis?.mode === "field" ? "field" : "jd";
    await deliverNotification(reporterId, {
      type: "feedback",
      title: "Báo cáo phân tích CV đã được xử lý",
      body: note ? `${RESOLVED_MESSAGE[action]} Nhận xét: ${note}` : RESOLVED_MESSAGE[action],
      metadata: { actionUrl: analysisId ? `/cv-analysis/${mode}/result/${analysisId}` : "/cv-analysis" },
    }).catch((err) => logger.warn("cv_report_notify_failed", { itemId: String(item._id), error: err?.message }));
  }
  return { ok: true, item: closed };
}
