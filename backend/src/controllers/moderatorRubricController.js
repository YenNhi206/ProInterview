import mongoose from "mongoose";
import { CompanyRubric } from "../models/CompanyRubric.js";
import { User } from "../models/User.js";
import { JobPost } from "../models/JobPost.js";
import { reviewRubric } from "../services/rubricReviewService.js";
import { deliverNotification } from "../services/notificationDeliveryService.js";
import { logger } from "../config/logger.js";

const RUBRIC_STATUSES = ["draft", "pending_review", "approved", "rejected", "archived"];
const COMMENT_MAX_LENGTH = 1000;

function badId(res) {
  return res.status(400).json({ success: false, error: "Mã rubric không hợp lệ." });
}

/** Rubric không ở `pending_review` (người khác vừa xử lý, hoặc công ty chưa gửi duyệt) → 404 / 409. */
async function notReviewable(res, id) {
  const current = await CompanyRubric.findById(id).select("status").lean();
  if (!current) return res.status(404).json({ success: false, error: "Không tìm thấy rubric." });
  return res.status(409).json({ success: false, error: "Rubric không ở trạng thái chờ duyệt." });
}

/** Báo kết quả duyệt cho mọi Company Moderator của công ty (không tắt được: kết quả công ty cần biết). */
async function notifyCompany(rubric, { type, title, body, actionUrl = "/company/rubrics" }) {
  const mods = await User.find({ role: "company_moderator", companyId: rubric.companyId }).select("_id").lean();
  for (const m of mods) {
    await deliverNotification(m._id, {
      type,
      title,
      body,
      metadata: { rubricId: rubric._id, companyId: rubric.companyId, actionUrl },
    }).catch((err) => logger.warn("rubric_review_notify_failed", { rubricId: String(rubric._id), error: err?.message }));
  }
}

/**
 * Bản mới thay bản cũ: tin (chưa đóng) và quy trình gói luyện đang gắn bản cũ chuyển sang bản mới. Nếu không,
 * phỏng vấn AI bỏ câu doanh nghiệp của tin (chỉ lấy rubric `approved`) mà không ai biết.
 * Gói luyện đã bán giữ rubric lúc mua (`CompanyPracticeRound.rubricId`).
 */
async function repointJobsToRubric(rubric, previousIds) {
  if (!previousIds.length) return 0;
  const jobScope = { companyId: rubric.companyId, status: { $in: ["draft", "published", "hidden"] } };
  const jobs = await JobPost.updateMany({ ...jobScope, rubricId: { $in: previousIds } }, { $set: { rubricId: rubric._id } });
  await JobPost.updateMany(
    { ...jobScope, "practiceProgram.rounds.rubricId": { $in: previousIds } },
    { $set: { "practiceProgram.rounds.$[r].rubricId": rubric._id } },
    { arrayFilters: [{ "r.rubricId": { $in: previousIds } }] },
  );
  return jobs.modifiedCount ?? 0;
}

/**
 * Câu nhắc gắn rubric: tin còn sửa được, cùng vị trí, chưa gắn rubric nào. Chỉ nhắc, không tự gắn: gắn rubric đổi
 * cách chấm của tin đang đăng nên để công ty quyết định. Không có tin nào → "".
 */
async function unattachedJobsReminder(rubric) {
  const jobs = await JobPost.find({
    companyId: rubric.companyId, roleCategory: rubric.roleCategory, status: { $in: ["draft", "published"] }, rubricId: null,
  }).select("title").sort({ updatedAt: -1 }).lean();
  if (!jobs.length) return "";
  const names = jobs.slice(0, 3).map((j) => `"${j.title}"`).join(", ");
  return ` Có ${jobs.length} tin cùng vị trí chưa gắn rubric: ${names}${jobs.length > 3 ? "…" : ""}. Bấm Sửa ở tin để gắn.`;
}

export const ModeratorRubricController = {
  // Danh sách rubric cần duyệt hoặc đã duyệt
  async list(req, res) {
    const { status = "pending_review", roleCategory, companyId } = req.query;
    const filter = {};

    if (status) {
      if (!RUBRIC_STATUSES.includes(String(status))) {
        return res.status(400).json({ success: false, error: "Trạng thái rubric không hợp lệ." });
      }
      filter.status = String(status);
    }
    if (roleCategory) filter.roleCategory = String(roleCategory);
    if (companyId) {
      if (!mongoose.isValidObjectId(companyId)) {
        return res.status(400).json({ success: false, error: "Mã công ty không hợp lệ." });
      }
      filter.companyId = companyId;
    }

    const rubrics = await CompanyRubric.find(filter)
      .populate("companyId", "name slug logo industry")
      .populate("createdBy", "name email")
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean();

    return res.json({ success: true, rubrics });
  },

  async getById(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return badId(res);
    const rubric = await CompanyRubric.findById(req.params.id)
      .populate("companyId", "name slug logo industry website description")
      .populate("createdBy", "name email")
      .populate("moderationNote.reviewedBy", "name email")
      .lean();

    if (!rubric) {
      return res.status(404).json({ success: false, error: "Không tìm thấy rubric." });
    }

    return res.json({ success: true, rubric });
  },

  /**
   * CO-08: Duyệt rubric. Chỉ duyệt được rubric `pending_review` (đã qua kiểm đủ 6 mức lúc công ty gửi duyệt).
   * Duyệt bản mới trước rồi mới lưu trữ bản `approved` cũ của cùng companyId + roleCategory, để không có lúc
   * vị trí không còn rubric nào đã duyệt. Mỗi roleCategory của mỗi công ty chỉ còn đúng 1 rubric approved.
   */
  async approve(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return badId(res);
    const comment = String(req.body?.comment ?? "").trim().slice(0, COMMENT_MAX_LENGTH);

    const rubric = await CompanyRubric.findOneAndUpdate(
      { _id: req.params.id, status: "pending_review" },
      { $set: { status: "approved", moderationNote: { reviewedBy: req.userId, reviewedAt: new Date(), comment } } },
      { returnDocument: "after" },
    );
    if (!rubric) return notReviewable(res, req.params.id);

    const previous = await CompanyRubric.find(
      { companyId: rubric.companyId, roleCategory: rubric.roleCategory, _id: { $ne: rubric._id }, status: "approved" },
      { _id: 1 },
    ).lean();
    const previousIds = previous.map((r) => r._id);
    await CompanyRubric.updateMany({ _id: { $in: previousIds }, status: "approved" }, { $set: { status: "archived" } });
    const movedJobs = await repointJobsToRubric(rubric, previousIds);

    const reminder = await unattachedJobsReminder(rubric);
    await notifyCompany(rubric, {
      type: "rubric_approved",
      actionUrl: reminder ? "/company/jobs" : undefined,
      title: "Rubric đã được duyệt",
      body: `Rubric "${rubric.title}" đã được Platform Moderator duyệt và được dùng để chấm điểm.${movedJobs ? ` ${movedJobs} tin tuyển dụng đang gắn bản cũ đã chuyển sang bản này.` : ""}${reminder}`,
    });
    return res.json({ success: true, message: "Đã phê duyệt rubric thành công.", rubric });
  },

  /** Từ chối rubric đang chờ duyệt (bắt buộc lý do). Rubric đã duyệt không từ chối được. */
  async reject(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) return badId(res);
    const comment = String(req.body?.comment ?? "").trim().slice(0, COMMENT_MAX_LENGTH);
    if (!comment) {
      return res.status(400).json({
        success: false,
        error: "Vui lòng nhập lý do từ chối để công ty biết và chỉnh sửa lại.",
      });
    }

    const rubric = await CompanyRubric.findOneAndUpdate(
      { _id: req.params.id, status: "pending_review" },
      { $set: { status: "rejected", moderationNote: { reviewedBy: req.userId, reviewedAt: new Date(), comment } } },
      { returnDocument: "after" },
    );
    if (!rubric) return notReviewable(res, req.params.id);

    await notifyCompany(rubric, {
      type: "rubric_rejected",
      title: "Rubric bị từ chối",
      body: `Rubric "${rubric.title}" chưa được duyệt. Lý do: ${comment.length > 200 ? `${comment.slice(0, 197)}…` : comment}`,
    });
    return res.json({
      success: true,
      message: "Đã từ chối rubric kèm ghi chú.",
      rubric,
    });
  },
  /**
   * CO-09: chạy (lại) AI kiểm tra rubric và trả `aiReview`. Rubric không đổi nội dung thì dùng lại kết quả
   * cũ, trừ khi `force: true`. Chỉ là gợi ý, không đổi trạng thái rubric.
   */
  async aiReview(req, res) {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: "Mã rubric không hợp lệ." });
    }
    const aiReview = await reviewRubric(req.params.id, { force: req.body?.force === true, userId: req.userId });
    if (!aiReview) {
      return res.status(404).json({ success: false, error: "Không tìm thấy rubric." });
    }
    return res.json({ success: true, aiReview });
  },
};
