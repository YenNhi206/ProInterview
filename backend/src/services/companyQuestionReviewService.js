/**
 * CO-16 (quyết định CO-16 ngày 23/11/2026): Platform Moderator duyệt tầng hai câu doanh nghiệp.
 *
 *   draft → pending_platform_review (Company Mod duyệt, CO-05)
 *   pending_platform_review → approved | rejected (Platform Mod, file này)
 *
 * Chỉ câu `approved` mới vào phỏng vấn. Luồng này tách khỏi ngân hàng câu chung
 * (`/api/moderator/questions`, chỉ đọc `orgId: null`). Video avatar (CO-06) render lúc Platform Mod
 * duyệt, không render lúc Company Mod duyệt.
 */
import mongoose from "mongoose";
import { QuestionBank } from "../models/QuestionBank.js";
import { User } from "../models/User.js";
import { Company } from "../models/Company.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { logger } from "../config/logger.js";
import {
  scheduleCompanyQuestionVideoWarm,
  scheduleCompanyQuestionVideoWarmByIds,
} from "./companyQuestionVideoService.js";

export const PLATFORM_REVIEW_STATUS = "pending_platform_review";
/** Tab của trang `/moderator/company-questions`. */
export const COMPANY_QUESTION_REVIEW_TABS = [PLATFORM_REVIEW_STATUS, "approved", "rejected"];
/** Câu Platform Mod đã từ chối (phân biệt với câu công ty tự ngừng dùng, cũng ở status `rejected`). */
const PLATFORM_REJECTED_FILTER = { "moderation.lastAction": "reject" };
export const COMPANY_QUESTION_BATCH_MAX = 100;
const REASON_MAX_LENGTH = 500;

const COMPANY_QUESTION_FILTER = { orgId: { $ne: null } };

/**
 * Phiên bản câu Platform Mod đang xem (`updatedAt` lúc tải danh sách). Công ty sửa được câu đang chờ duyệt, nên
 * không kiểm thì Platform Mod duyệt nội dung mình chưa đọc. Không gửi → không kiểm (tương thích client cũ).
 * Trả `{ filter }` để ghép vào điều kiện cập nhật, hoặc `{ error }` khi giá trị không phải thời điểm hợp lệ.
 */
function versionFilter(expectedUpdatedAt) {
  if (expectedUpdatedAt == null || expectedUpdatedAt === "") return { filter: {} };
  const at = new Date(expectedUpdatedAt);
  if (Number.isNaN(at.getTime())) return { error: "Phiên bản câu hỏi không hợp lệ." };
  return { filter: { updatedAt: at } };
}

const CHANGED_MESSAGE = "Doanh nghiệp vừa sửa câu hỏi này. Vui lòng tải lại trang và đọc bản mới trước khi duyệt.";

/** Báo Company Moderator của từng công ty: một thông báo cho mỗi công ty trong lô. */
async function notifyCompanies(docs, action, reason = "") {
  const byCompany = new Map();
  for (const d of docs) {
    if (!d?.orgId) continue;
    const key = String(d.orgId);
    if (!byCompany.has(key)) byCompany.set(key, []);
    byCompany.get(key).push(d);
  }
  for (const [companyId, list] of byCompany) {
    const mods = await User.find({ role: "company_moderator", companyId }).select("_id").lean();
    const first = String(list[0].text || "").slice(0, 80);
    const subject = list.length === 1 ? `Câu hỏi "${first}${list[0].text?.length > 80 ? "…" : ""}"` : `${list.length} câu hỏi`;
    const payload = action === "approve"
      ? {
          type: "company_question_approved",
          title: "Câu hỏi đã được duyệt",
          body: `${subject} đã được Platform Moderator duyệt và được dùng trong phỏng vấn.`,
        }
      : {
          type: "company_question_rejected",
          title: "Câu hỏi bị từ chối",
          body: `${subject} bị Platform Moderator từ chối. Lý do: ${reason}`,
        };
    for (const m of mods) {
      await deliverNotification(m._id, {
        ...payload,
        metadata: { companyId: list[0].orgId, actionUrl: "/company/questions" },
      }).catch((err) => logger.warn("company_question_review_notify_failed", { companyId, error: err?.message }));
    }
  }
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function fail(status, error) {
  return { ok: false, status, error };
}

function cleanReason(raw) {
  return String(raw ?? "").trim().slice(0, REASON_MAX_LENGTH);
}

/**
 * Danh sách câu doanh nghiệp theo trạng thái, kèm tên công ty và job.
 * @returns {Promise<{ok: true, questions: object[], counts: object, pagination: object} | {ok: false, status: number, error: string}>}
 */
export async function listCompanyQuestionsForReview({
  status = PLATFORM_REVIEW_STATUS,
  companyId,
  jobPostId,
  roleCategory,
  competencyId,
  q,
  page = 1,
  limit = 20,
} = {}) {
  if (!COMPANY_QUESTION_REVIEW_TABS.includes(status)) return fail(400, "Trạng thái không hợp lệ.");
  if (companyId && !mongoose.isValidObjectId(companyId)) return fail(400, "Mã công ty không hợp lệ.");
  if (jobPostId && !mongoose.isValidObjectId(jobPostId)) return fail(400, "Mã tin tuyển dụng không hợp lệ.");

  const scope = { ...COMPANY_QUESTION_FILTER };
  if (companyId) scope.orgId = new mongoose.Types.ObjectId(String(companyId));
  if (jobPostId) scope.jobPostId = new mongoose.Types.ObjectId(String(jobPostId));
  if (roleCategory) scope.roleCategory = String(roleCategory);
  if (competencyId) scope.competencyId = String(competencyId);
  if (q) scope.text = { $regex: escapeRegex(String(q).slice(0, 100)), $options: "i" };

  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(100, Math.max(1, Number(limit) || 20));
  // Tab "Bị từ chối" chỉ lấy câu Platform Mod từ chối (`lastAction: "reject"`); câu công ty tự ngừng dùng cũng ở
  // status `rejected` (lastAction "deprecate" hoặc trống ở dữ liệu cũ) nhưng không phải quyết định của Platform Mod.
  const filter = { ...scope, status, ...(status === "rejected" ? PLATFORM_REJECTED_FILTER : {}) };

  const [questions, total, countRows, companyIds] = await Promise.all([
    QuestionBank.find(filter)
      .select("text roleCategory competencyId layer seniority status orgId jobPostId moderation review history createdAt updatedAt")
      // Chờ duyệt: cũ nhất trước (xếp hàng); tab khác: mới cập nhật trước.
      .sort(status === PLATFORM_REVIEW_STATUS ? { updatedAt: 1 } : { updatedAt: -1 })
      .skip((p - 1) * l)
      .limit(l)
      .populate("orgId", "name slug logo")
      .populate("jobPostId", "title status level")
      .lean(),
    QuestionBank.countDocuments(filter),
    QuestionBank.aggregate([
      {
        $match: {
          ...scope,
          $or: [
            { status: { $in: COMPANY_QUESTION_REVIEW_TABS.filter((s) => s !== "rejected") } },
            { status: "rejected", ...PLATFORM_REJECTED_FILTER },
          ],
        },
      },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]),
    // Ô lọc công ty: chỉ công ty có câu doanh nghiệp, không phụ thuộc bộ lọc đang chọn.
    QuestionBank.distinct("orgId", COMPANY_QUESTION_FILTER),
  ]);
  const companies = await Company.find({ _id: { $in: companyIds.filter(Boolean) } })
    .select("name")
    .sort({ name: 1 })
    .lean();

  const counts = Object.fromEntries(COMPANY_QUESTION_REVIEW_TABS.map((s) => [s, 0]));
  for (const row of countRows) counts[row._id] = row.n;

  return {
    ok: true,
    questions: questions.map(({ orgId, jobPostId: job, history, ...rest }) => ({
      ...rest,
      company: orgId ? { _id: orgId._id, name: orgId.name, slug: orgId.slug, logo: orgId.logo } : null,
      jobPost: job ? { _id: job._id, title: job.title, status: job.status, level: job.level } : null,
      // Lần sửa gần nhất của Company Mod: Platform Mod thấy câu đã bị đổi gì.
      lastEdit: [...(history ?? [])].reverse().find((h) => h.action === "edit") ?? null,
    })),
    counts,
    companies: companies.map((c) => ({ _id: c._id, name: c.name })),
    pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
  };
}

/** Platform Mod duyệt một câu: `pending_platform_review` → `approved`, rồi render video (CO-06). */
export async function approveCompanyQuestion(id, { note = "", expectedUpdatedAt } = {}, moderatorId) {
  if (!mongoose.isValidObjectId(id)) return fail(400, "Mã câu hỏi không hợp lệ.");
  const version = versionFilter(expectedUpdatedAt);
  if (version.error) return fail(400, version.error);
  const reason = cleanReason(note);
  const now = new Date();
  const doc = await QuestionBank.findOneAndUpdate(
    { _id: id, ...COMPANY_QUESTION_FILTER, status: PLATFORM_REVIEW_STATUS, ...version.filter },
    {
      $set: {
        status: "approved",
        review: { by: moderatorId, at: now, note: reason },
        moderation: { reviewedBy: moderatorId, reviewedAt: now, reason, lastAction: "approve" },
      },
      $push: { history: { action: "approve", actorId: moderatorId, reason: reason || "Platform Moderator duyệt", at: now } },
    },
    { returnDocument: "after" },
  ).lean();
  if (!doc) return notReviewable(id);

  scheduleCompanyQuestionVideoWarm([doc]);
  await notifyCompanies([doc], "approve");
  return { ok: true, question: doc };
}

/** Platform Mod từ chối một câu (bắt buộc lý do để công ty biết sửa gì). */
export async function rejectCompanyQuestion(id, { reason, expectedUpdatedAt } = {}, moderatorId) {
  if (!mongoose.isValidObjectId(id)) return fail(400, "Mã câu hỏi không hợp lệ.");
  const version = versionFilter(expectedUpdatedAt);
  if (version.error) return fail(400, version.error);
  const text = cleanReason(reason);
  if (!text) return fail(400, "Vui lòng nhập lý do từ chối để công ty biết và chỉnh sửa lại.");
  const now = new Date();
  const doc = await QuestionBank.findOneAndUpdate(
    { _id: id, ...COMPANY_QUESTION_FILTER, status: PLATFORM_REVIEW_STATUS, ...version.filter },
    {
      $set: {
        status: "rejected",
        review: { by: moderatorId, at: now, note: text },
        moderation: { reviewedBy: moderatorId, reviewedAt: now, reason: text, lastAction: "reject" },
      },
      $push: { history: { action: "reject", actorId: moderatorId, reason: text, at: now } },
    },
    { returnDocument: "after" },
  ).lean();
  if (!doc) return notReviewable(id);
  await notifyCompanies([doc], "reject", text);
  return { ok: true, question: doc };
}

/** Duyệt / từ chối hàng loạt; chỉ đổi câu đang chờ Platform Mod, câu khác bỏ qua. */
export async function bulkReviewCompanyQuestions({ ids, action, reason, versions } = {}, moderatorId) {
  if (!["approve", "reject"].includes(action)) return fail(400, "Thao tác không hợp lệ.");
  if (!Array.isArray(ids) || ids.length === 0) return fail(400, "Vui lòng chọn ít nhất một câu hỏi.");
  if (ids.length > COMPANY_QUESTION_BATCH_MAX) {
    return fail(400, `Mỗi lần tối đa ${COMPANY_QUESTION_BATCH_MAX} câu.`);
  }
  if (ids.some((id) => !mongoose.isValidObjectId(id))) return fail(400, "Mã câu hỏi không hợp lệ.");
  const text = cleanReason(reason);
  if (action === "reject" && !text) {
    return fail(400, "Vui lòng nhập lý do từ chối để công ty biết và chỉnh sửa lại.");
  }

  const now = new Date();
  const status = action === "approve" ? "approved" : "rejected";
  const filter = { _id: { $in: ids }, ...COMPANY_QUESTION_FILTER, status: PLATFORM_REVIEW_STATUS };
  // Lấy id trước khi cập nhật để chỉ warm đúng câu vừa được duyệt.
  // `versions`: { id: updatedAt } của các câu đang xem; câu công ty vừa sửa (lệch phiên bản) bị bỏ qua, trả về `changed`.
  const versionOf = versions && typeof versions === "object" && !Array.isArray(versions) ? versions : {};
  const found = await QuestionBank.find(filter).select("_id updatedAt").lean();
  const changed = [];
  const conditions = [];
  for (const d of found) {
    const expected = versionOf[String(d._id)];
    if (expected == null || expected === "") {
      conditions.push({ _id: d._id });
      continue;
    }
    const at = new Date(expected);
    if (Number.isNaN(at.getTime()) || at.getTime() !== new Date(d.updatedAt).getTime()) {
      changed.push(String(d._id));
      continue;
    }
    conditions.push({ _id: d._id, updatedAt: at });
  }
  const targetIds = conditions.map((c) => c._id);
  if (targetIds.length === 0) return { ok: true, updated: 0, skipped: ids.length, changed };

  const res = await QuestionBank.updateMany(
    { $or: conditions, status: PLATFORM_REVIEW_STATUS },
    {
      $set: {
        status,
        review: { by: moderatorId, at: now, note: text },
        moderation: { reviewedBy: moderatorId, reviewedAt: now, reason: text, lastAction: action },
      },
      $push: {
        history: {
          action,
          actorId: moderatorId,
          reason: text || (action === "approve" ? "Platform Moderator duyệt hàng loạt" : ""),
          at: now,
        },
      },
    },
  );

  if (action === "approve") {
    // Không truyền companyId: lô có thể gồm câu nhiều công ty. Hàm warm tự lọc `approved`.
    scheduleCompanyQuestionVideoWarmByIds(targetIds, { $ne: null });
  }
  const done = await QuestionBank.find({ _id: { $in: targetIds }, status, "moderation.reviewedAt": now })
    .select("_id orgId text").lean();
  await notifyCompanies(done, action, text);
  return { ok: true, updated: res.modifiedCount, skipped: ids.length - res.modifiedCount, changed };
}

async function notReviewable(id) {
  const current = await QuestionBank.findOne({ _id: id, ...COMPANY_QUESTION_FILTER }).select("status").lean();
  if (!current) return fail(404, "Không tìm thấy câu hỏi doanh nghiệp.");
  if (current.status === PLATFORM_REVIEW_STATUS) return fail(409, CHANGED_MESSAGE);
  return fail(409, "Câu hỏi không ở trạng thái chờ Platform Moderator duyệt.");
}
