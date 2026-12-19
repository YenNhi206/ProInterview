/**
 * moderationQueueService.js — hàng đợi kiểm định của moderator (spec S1 §2.2, §2.3, §3).
 *  - Tạo item: report AI (question_report / evaluation_report), chấm thiếu tiêu chí (evaluation_incomplete).
 *  - Đọc / nhận / xử lý item: /api/moderator/queue*.
 */
import mongoose from "mongoose";
import {
  ModerationItem,
  PRIORITY_RANK,
  HITL_QUEUE_TYPES,
  QUEUE_ITEM_TYPES,
  JOB_POST_REPORT_ITEM_TYPE,
  SESSION_REVIEW_ITEM_TYPE,
  CV_ANALYSIS_REPORT_ITEM_TYPE,
} from "../models/ModerationItem.js";
import { resolveCvAnalysisItem } from "./cvAnalysisReportService.js";
import { setJobVisibility, closeJobReport } from "./jobPostModerationService.js";
import { Report } from "../models/Report.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { QuestionBank } from "../models/QuestionBank.js";
import { deprecateQuestion, editQuestion } from "./questionBankService.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { logger } from "../config/logger.js";
import { notifyPlatformModerators } from "./moderatorNotifyService.js";
import { scheduleCompetencyRecompute } from "./competencyProfileService.js";

/** Chụp câu hỏi / transcript / điểm AI của 1 câu tại thời điểm tạo item. */
export function buildSessionSnapshot(session, questionIndex) {
  const question = session?.questions?.[questionIndex];
  const answer = (session?.answers ?? []).find((a) => a.questionIndex === questionIndex);
  // IV-11: buổi mới không có `feedback`; lấy bản chốt, chưa chốt thì bản nháp AI (moderator được xem).
  const source = session?.feedback?.perQuestion?.length ? session.feedback : session?.finalEvaluation ?? session?.aiDraftEvaluation ?? null;
  const evaluation = (source?.perQuestion ?? []).find((q) => q.questionIndex === questionIndex) ?? null;
  return {
    questionText: question?.question || answer?.questionText || "",
    transcript: answer?.transcript || "",
    aiEvaluation: evaluation
      ? {
          scores: evaluation.scores ?? null,
          overall: evaluation.overall5 ?? null,
          shrmLevel: evaluation.shrmLevel ?? "",
          promptVersion: source?.promptVersion ?? "",
          ...(answer?.incompleteFields?.length ? { incompleteFields: answer.incompleteFields } : {}),
        }
      : null,
  };
}

/** Report AI → loại item. Loại khác phải map riêng (JB-04: tin tuyển dụng ở `jobPostModerationService`). */
const AI_REPORT_ITEM_TYPE = { interview_question: "question_report", interview_evaluation: "evaluation_report" };

/** Report AI → 1 ModerationItem. reasonCode "offensive" luôn priority high. */
export async function createItemForReport({ report, session }) {
  const type = AI_REPORT_ITEM_TYPE[report.targetType];
  if (!type) throw new Error(`createItemForReport chỉ nhận report AI, nhận targetType "${report.targetType}".`);
  const priority = report.reasonCode === "offensive" ? "high" : "normal";
  const created = await ModerationItem.create({
    type,
    priority,
    refs: {
      sessionId: session._id,
      questionIndex: report.questionIndex,
      questionBankId: session.questions?.[report.questionIndex]?.questionBankId ?? null,
      reportId: report._id,
      userId: report.reportedBy,
    },
    snapshot: buildSessionSnapshot(session, report.questionIndex),
  });
  notifyReportSubmitted("Ứng viên báo cáo kết quả phỏng vấn AI", priority);
  return created;
}

/** Báo Platform Moderator có báo cáo mới trong hàng đợi kiểm định (gộp khi chưa đọc). */
function notifyReportSubmitted(title, priority = "normal") {
  notifyPlatformModerators({
    type: "moderation_report",
    title: priority === "high" ? `${title} (ưu tiên cao)` : title,
    body: "Có báo cáo mới trong hàng đợi kiểm định, cần bạn xem xét.",
    actionUrl: "/moderator/queue",
  });
}

/**
 * evaluation_incomplete — idempotent theo (session, câu): upsert, gọi evaluate nhiều lần vẫn 1 item.
 * Upsert không chạy pre("validate") nên tự set priorityRank.
 */
export async function upsertIncompleteEvaluationItem({ session, questionIndex }) {
  const filter = { type: "evaluation_incomplete", "refs.sessionId": session._id, "refs.questionIndex": questionIndex };
  // type / refs.sessionId / refs.questionIndex đã nằm trong filter (upsert tự chép vào doc mới) —
  // set refs còn lại bằng dotted path để không đụng path "refs".
  const update = {
    $setOnInsert: {
      status: "open",
      priority: "high",
      priorityRank: PRIORITY_RANK.high,
      "refs.questionBankId": session.questions?.[questionIndex]?.questionBankId ?? null,
      "refs.reportId": null,
      "refs.userId": session.userId,
      snapshot: buildSessionSnapshot(session, questionIndex),
    },
  };
  try {
    return await ModerationItem.findOneAndUpdate(filter, update, { upsert: true, returnDocument: "after" });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    return ModerationItem.findOne(filter);
  }
}

// ── Đọc hàng đợi ──────────────────────────────────────────────────────────────────────────────

/**
 * Mặc định chỉ item còn mở (open + in_review); xếp theo thời gian tạo, cũ nhất trước (DECISIONS.md #16).
 * `priority` vẫn được ghi trên item và lọc được qua query, nhưng không còn quyết định thứ tự.
 */
export async function listQueue({ type, status, priority, assignee, page = 1, limit = 20 }, moderatorId) {
  const filter = { status: status ?? { $in: ["open", "in_review"] } };
  // Không chỉ định `type` → chỉ 3 loại phỏng vấn. Lọc rõ được `job_post_report` (JB-04, màn JB-17);
  // `course_prescreen` (AI-08) không xử lý qua hàng đợi này.
  filter.type = type && QUEUE_ITEM_TYPES.includes(type) ? type : { $in: HITL_QUEUE_TYPES };
  if (priority) filter.priority = priority;
  if (assignee === "me") filter.assignee = moderatorId;
  if (assignee === "unassigned") filter.assignee = null;
  const [items, total] = await Promise.all([
    ModerationItem.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("assignee", "name email")
      .lean(),
    ModerationItem.countDocuments(filter),
  ]);
  return { ok: true, items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

/** Item + report gốc + câu trong bank + điểm moderator hiện tại (nếu đã chấm lại). */
export async function getQueueItem(id) {
  const item = await ModerationItem.findOne({ _id: id, type: { $in: QUEUE_ITEM_TYPES } }).populate("assignee", "name email").lean();
  if (!item) return { ok: false, status: 404, error: "Không tìm thấy mục kiểm định." };
  const [report, question, session] = await Promise.all([
    item.refs?.reportId ? Report.findById(item.refs.reportId).populate("reportedBy", "name email").lean() : null,
    item.refs?.questionBankId ? QuestionBank.findById(item.refs.questionBankId).select("-history -sampleSessionIds").lean() : null,
    item.refs?.sessionId ? InterviewSession.findById(item.refs.sessionId).select("answers").lean() : null,
  ]);
  const answer = (session?.answers ?? []).find((a) => a.questionIndex === item.refs?.questionIndex);
  return { ok: true, item, report, question, moderatorOverride: answer?.moderatorOverride ?? null };
}

// ── Nhận / xử lý ─────────────────────────────────────────────────────────────────────────────

const CLOSED = ["resolved", "dismissed"];

/** Gán cho mình + in_review. Đang được moderator khác nhận → 409. */
export async function claimItem(id, moderatorId) {
  const item = await ModerationItem.findOneAndUpdate(
    { _id: id, type: { $in: QUEUE_ITEM_TYPES }, status: { $nin: CLOSED }, assignee: { $in: [null, moderatorId] } },
    { $set: { assignee: moderatorId, status: "in_review" } },
    { returnDocument: "after" },
  ).lean();
  if (item) return { ok: true, item };
  const existing = await ModerationItem.findOne({ _id: id, type: { $in: QUEUE_ITEM_TYPES } }).select("status assignee").lean();
  if (!existing) return { ok: false, status: 404, error: "Không tìm thấy mục kiểm định." };
  if (CLOSED.includes(existing.status)) return { ok: false, status: 409, error: "Mục này đã được xử lý." };
  return { ok: false, status: 409, error: "Mục này đang được moderator khác xử lý." };
}

const RESOLVED_MESSAGE = {
  dismiss: "Đội kiểm định đã xem xét báo cáo của bạn và giữ nguyên kết quả.",
  hide_job: "Tin tuyển dụng bạn báo cáo đã bị ẩn. Cảm ơn bạn!",
  deprecate_question: "Câu hỏi bạn báo cáo đã bị loại khỏi ngân hàng câu hỏi. Cảm ơn bạn!",
  edit_question: "Câu hỏi bạn báo cáo đã được chỉnh sửa. Cảm ơn bạn!",
  override_score: "Điểm câu trả lời của bạn đã được moderator chấm lại.",
};

/** Moderator chấm lại — lưu song song, KHÔNG đụng điểm AI gốc ở feedback.perQuestion. */
async function writeModeratorOverride(item, payload, note, moderatorId) {
  const { sessionId, questionIndex } = item.refs ?? {};
  if (!sessionId || questionIndex === null || questionIndex === undefined) {
    return { ok: false, status: 400, error: "Mục này không gắn với câu trả lời nào để chấm lại." };
  }
  const s = payload.scores;
  const override = {
    scores: s,
    overall: payload.overall ?? Math.round(((s.clarity + s.structure + s.relevance + s.credibility) / 4) * 10) / 10,
    shrmLevel: payload.shrmLevel,
    note,
    by: moderatorId,
    at: new Date(),
  };
  const set = await InterviewSession.updateOne(
    { _id: sessionId, "answers.questionIndex": questionIndex },
    { $set: { "answers.$.moderatorOverride": override } },
  );
  if (set.matchedCount === 0) {
    const pushed = await InterviewSession.updateOne(
      { _id: sessionId, "answers.questionIndex": { $ne: questionIndex } },
      { $push: { answers: { questionIndex, transcript: "", moderatorOverride: override } } },
    );
    if (pushed.matchedCount === 0) return { ok: false, status: 404, error: "Không tìm thấy phiên phỏng vấn." };
  }
  return { ok: true, override };
}

/**
 * Xử lý item: dismiss | deprecate_question | edit_question | override_score.
 * Xong thì đóng item, cập nhật Report gốc và báo cho người đã báo (hoặc chủ session khi chấm lại
 * một evaluation_incomplete).
 */
export async function resolveItem(id, { action, note = "", payload = {} }, moderatorId) {
  if (!mongoose.isValidObjectId(id)) return { ok: false, status: 400, error: "id không hợp lệ." };
  const item = await ModerationItem.findOne({ _id: id, type: { $in: QUEUE_ITEM_TYPES } });
  if (!item) return { ok: false, status: 404, error: "Không tìm thấy mục kiểm định." };
  if (CLOSED.includes(item.status)) return { ok: false, status: 409, error: "Mục này đã được xử lý." };
  if (item.assignee && String(item.assignee) !== String(moderatorId)) {
    return { ok: false, status: 409, error: "Mục này đang được moderator khác xử lý." };
  }

  // IV-12: buổi cần duyệt chỉ đóng bằng chốt kết quả (ghi finalEvaluation, báo ứng viên).
  if (item.type === SESSION_REVIEW_ITEM_TYPE) {
    return { ok: false, status: 400, error: "Buổi phỏng vấn cần duyệt được đóng bằng chốt kết quả (session-reviews/:id/finalize)." };
  }
  // JB-04: báo cáo tin tuyển dụng chỉ nhận `dismiss` / `hide_job`; item phỏng vấn không nhận `hide_job`.
  const isJobItem = item.type === JOB_POST_REPORT_ITEM_TYPE;
  if (isJobItem && !["dismiss", "hide_job"].includes(action)) {
    return { ok: false, status: 400, error: "Báo cáo tin tuyển dụng chỉ xử lý bằng dismiss hoặc hide_job." };
  }
  if (!isJobItem && action === "hide_job") {
    return { ok: false, status: 400, error: "hide_job chỉ dùng cho báo cáo tin tuyển dụng." };
  }
  if (isJobItem) return resolveJobItem(item, { action, note }, moderatorId);
  // Đề xuất bd: báo sai phân tích CV chỉ nhận `confirm_ai_error` / `dismiss`.
  if (item.type === CV_ANALYSIS_REPORT_ITEM_TYPE) return resolveCvAnalysisItem(item, { action, note }, moderatorId);
  if (action === "confirm_ai_error") {
    return { ok: false, status: 400, error: "confirm_ai_error chỉ dùng cho báo cáo phân tích CV." };
  }

  // Đóng item có điều kiện TRƯỚC khi làm thao tác: hai moderator (hoặc hai lần bấm) cùng xử lý thì chỉ một lần
  // thắng, thao tác (khai tử / sửa câu / chấm lại) và thông báo không chạy hai lần. Thao tác lỗi thì mở lại item.
  const now = new Date();
  const previous = { status: item.status, assignee: item.assignee ?? null, resolution: item.toObject().resolution ?? null };
  const closedStatus = action === "dismiss" ? "dismissed" : "resolved";
  const closed = await ModerationItem.findOneAndUpdate(
    { _id: item._id, status: { $nin: CLOSED }, assignee: { $in: [null, moderatorId] } },
    {
      $set: {
        status: closedStatus,
        assignee: item.assignee ?? moderatorId,
        resolution: { action, note, by: moderatorId, at: now },
      },
    },
    { returnDocument: "after" },
  );
  if (!closed) {
    const current = await ModerationItem.findById(item._id).select("status").lean();
    if (current && CLOSED.includes(current.status)) return { ok: false, status: 409, error: "Mục này đã được xử lý." };
    return { ok: false, status: 409, error: "Mục này đang được moderator khác xử lý." };
  }
  const reopen = () =>
    ModerationItem.updateOne(
      { _id: item._id, status: closedStatus, "resolution.at": now },
      { $set: { status: previous.status, assignee: previous.assignee, resolution: previous.resolution } },
    );

  let outcome = { ok: true };
  try {
    if (action === "deprecate_question" || action === "edit_question") {
      const bankId = item.refs?.questionBankId;
      outcome = !bankId
        ? { ok: false, status: 400, error: "Mục này không gắn với câu hỏi nào trong ngân hàng." }
        : action === "deprecate_question"
          ? await deprecateQuestion(bankId, { reason: payload.reason || note || "Moderator khai tử từ hàng đợi" }, moderatorId, { allowCompany: true })
          : await editQuestion(bankId, { ...payload, reason: note || "Sửa từ hàng đợi kiểm định" }, moderatorId, { allowCompany: true });
    } else if (action === "override_score") {
      outcome = await writeModeratorOverride(item, payload, note, moderatorId);
    }
  } catch (err) {
    await reopen().catch(() => {});
    throw err;
  }
  if (!outcome.ok) {
    await reopen();
    return outcome;
  }
  if (action === "override_score") {
    // PR-06: điểm moderator thay điểm AI trong hồ sơ năng lực của chủ buổi.
    const owner = await InterviewSession.findById(item.refs.sessionId).select("userId").lean();
    if (owner?.userId) scheduleCompetencyRecompute(owner.userId);
  }

  let notifyUserId = null;
  if (item.refs?.reportId) {
    const report = await Report.findByIdAndUpdate(
      item.refs.reportId,
      {
        $set: {
          status: action === "dismiss" ? "dismissed" : "resolved",
          resolvedBy: moderatorId,
          resolvedAt: now,
          resolution: note || RESOLVED_MESSAGE[action],
        },
      },
      { returnDocument: "after" },
    ).lean();
    notifyUserId = report?.reportedBy ?? null;
  } else if (action === "override_score") {
    notifyUserId = item.refs?.userId ?? null;
  }

  if (notifyUserId) {
    const sessionId = item.refs?.sessionId ? String(item.refs.sessionId) : "";
    await deliverNotification(notifyUserId, {
      type: "feedback",
      title: action === "override_score" ? "Kết quả phỏng vấn đã được kiểm định" : "Báo cáo của bạn đã được xử lý",
      body: RESOLVED_MESSAGE[action],
      // Notification.metadata chỉ lưu actionUrl (schema) — sessionId đi kèm trong link.
      metadata: { actionUrl: sessionId ? `/interview/feedback?sessionId=${sessionId}` : "/interview" },
    }).catch((err) => logger.warn("moderation_notify_failed", { itemId: String(item._id), error: err?.message }));
  }

  return { ok: true, item: closed.toObject(), ...(outcome.override && { moderatorOverride: outcome.override }) };
}

/**
 * JB-04: xử lý báo cáo tin tuyển dụng. `hide_job` ẩn tin (lý do = `note`) rồi đóng item này cùng mọi báo cáo
 * đang mở khác của tin; tin đã bị ẩn từ trước thì chỉ đóng item. `dismiss` giữ nguyên tin.
 */
async function resolveJobItem(item, { action, note }, moderatorId) {
  const jobPostId = item.refs?.jobPostId;
  if (!jobPostId) return { ok: false, status: 400, error: "Mục này không gắn với tin tuyển dụng nào." };
  if (action === "hide_job") {
    try {
      await setJobVisibility(jobPostId, { hidden: true, reason: note }, moderatorId, { exceptItemId: item._id });
    } catch (error) {
      // Tin đã bị ẩn (bởi báo cáo khác / thao tác trực tiếp) thì vẫn đóng được item này.
      if (!(error?.status === 409 && /đã bị ẩn/.test(error.message))) {
        if (error?.status === 404 || error?.status === 409) {
          // Tin đã đóng / bị xóa sau khi bị báo cáo: không còn gì để ẩn — moderator đóng báo cáo bằng dismiss.
          return { ok: false, status: 409, error: "Tin này không còn đang đăng (đã đóng hoặc đã xóa), không ẩn được. Hãy đóng báo cáo bằng dismiss." };
        }
        return { ok: false, status: error?.status || 500, error: error?.message || "Không ẩn được tin." };
      }
    }
  }
  const closed = await ModerationItem.findOneAndUpdate(
    { _id: item._id, status: { $nin: CLOSED } },
    {
      $set: {
        status: action === "dismiss" ? "dismissed" : "resolved",
        assignee: item.assignee ?? moderatorId,
        resolution: { action, note, by: moderatorId, at: new Date() },
      },
    },
    { returnDocument: "after" },
  ).lean();
  if (!closed) return { ok: false, status: 409, error: "Mục này đã được xử lý." };
  if (item.refs?.reportId) {
    await closeJobReport(item.refs.reportId, { status: action === "dismiss" ? "dismissed" : "resolved", moderatorId, note, jobPostId });
  }
  return { ok: true, item: closed };
}
