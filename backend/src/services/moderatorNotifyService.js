/**
 * Thông báo việc mới cho Platform Moderator (role `moderator`): câu hỏi / rubric doanh nghiệp gửi duyệt,
 * khóa học gửi duyệt, buổi phỏng vấn AI chờ chốt, báo cáo của người dùng, kịch bản phỏng vấn gửi duyệt.
 *
 * Gộp: moderator còn một thông báo CHƯA ĐỌC cùng loại (và cùng `groupKey` nếu có) thì không gửi thêm,
 * để hàng chục câu hỏi hay buổi phỏng vấn không thành hàng chục thông báo. Đọc xong, việc mới sẽ báo lại.
 * Lỗi gửi chỉ ghi log, không làm hỏng luồng chính.
 */
import { Notification } from "../models/Notification.js";
import { User } from "../models/User.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { logger } from "../config/logger.js";

/** Loại thông báo → khóa cài đặt của moderator (`constants/notificationPrefs.js`). */
export const MODERATOR_WORK_PREF_KEY = {
  moderation_company_question: "company_content_submitted",
  moderation_rubric: "company_content_submitted",
  moderation_course: "course_submitted",
  moderation_session_review: "session_review_pending",
  moderation_report: "user_report_submitted",
  moderation_interview_script: "interview_script_submitted",
};

/**
 * @param {{ type: keyof typeof MODERATOR_WORK_PREF_KEY, title: string, body: string, actionUrl: string,
 *   metadata?: object, groupKey?: string, excludeUserId?: unknown }} payload
 *   `groupKey`: khóa gộp thêm (vd. id công ty); `excludeUserId`: không báo cho chính người vừa thao tác.
 * @returns {Promise<number>} số moderator đã nhận
 */
export async function notifyPlatformModerators({ type, title, body, actionUrl, metadata = {}, groupKey = "", excludeUserId = null }) {
  try {
    const mods = await User.find({ role: "moderator", isActive: { $ne: false } }).select("_id").lean();
    let sent = 0;
    for (const m of mods) {
      if (excludeUserId && String(m._id) === String(excludeUserId)) continue;
      const pending = await Notification.exists({
        userId: m._id,
        type,
        isRead: false,
        ...(groupKey ? { "metadata.groupKey": groupKey } : {}),
      });
      if (pending) continue;
      const res = await deliverNotification(m._id, {
        type,
        moderatorPrefKey: MODERATOR_WORK_PREF_KEY[type],
        title,
        body,
        metadata: { ...metadata, ...(groupKey ? { groupKey } : {}), actionUrl },
      });
      if (res?.delivered) sent += 1;
    }
    return sent;
  } catch (err) {
    logger.warn("moderator_notify_failed", { type, error: err?.message });
    return 0;
  }
}
