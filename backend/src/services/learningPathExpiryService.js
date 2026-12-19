/**
 * Lộ trình đang chờ một bên: mentee (mentor đã gửi `proposed`, hoặc mentee đã chấp nhận mà chưa trả tiền
 * `pending_payment`) hoặc mentor (mentee yêu cầu sửa `revision_requested` mà mentor chưa gửi lại).
 * Chạy trong nhịp 20 phút của `jobs/bookingStaleSweepJob.js`:
 * - 48 giờ không phản hồi: nhắc bên đang được chờ 1 lần mỗi giai đoạn (`reminderSentAt`).
 * - 7 ngày không phản hồi: hủy lộ trình, đóng nhu cầu, hủy mã chuyển khoản còn treo, báo mentee và mentor.
 *   Mentee đã báo chuyển khoản, hoặc mã chuyển khoản còn hạn, thì chưa hủy (tiền có thể đang về).
 */
import { LearningPath } from "../models/LearningPath.js";
import { MentorshipRequest } from "../models/MentorshipRequest.js";
import { Mentor } from "../models/Mentor.js";
import { Payment } from "../models/Payment.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { isTransferPaymentExpired } from "../utils/transferPaymentExpiry.js";

export const LEARNING_PATH_REMIND_AFTER_MS = 48 * 60 * 60 * 1000;
export const LEARNING_PATH_EXPIRE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

const WAITING = {
  proposed: { since: "proposedAt", wait: "xác nhận", party: "mentee" },
  pending_payment: { since: "acceptedAt", wait: "thanh toán", party: "mentee" },
  // Lộ trình cũ chưa có `revisionRequestedAt` thì tính từ lần cập nhật cuối.
  revision_requested: { since: "revisionRequestedAt", fallbackSince: "updatedAt", wait: "gửi lại", party: "mentor" },
};

const money = (n) => `${Number(n || 0).toLocaleString("vi-VN")}₫`;

async function mentorUserId(mentorId) {
  return (await Mentor.findById(mentorId).select("userId").lean())?.userId || null;
}

async function remind(path, now) {
  const { wait, party } = WAITING[path.status];
  const changed = await LearningPath.updateOne(
    { _id: path._id, status: path.status, reminderSentAt: null },
    { $set: { reminderSentAt: now } },
  );
  if (!changed.modifiedCount) return false;
  if (party === "mentor") {
    const mentorUser = await mentorUserId(path.mentorId);
    if (mentorUser) {
      await deliverNotification(mentorUser, {
        type: "learning_path_reminder",
        title: "Mentee đang chờ bạn sửa lộ trình",
        body: "Mentee đã yêu cầu sửa lộ trình 2 ngày trước. Chỉnh lại và gửi lại; quá 7 ngày từ lúc mentee yêu cầu, lộ trình tự hủy.",
        mentorPrefKey: "booking_request",
        metadata: { learningPathId: path._id, actionUrl: `/mentor/learning-paths/${path._id}/edit` },
      }).catch(() => {});
    }
    return true;
  }
  await deliverNotification(path.candidateId, {
    type: "learning_path_reminder",
    title: `Lộ trình đang chờ bạn ${wait}`,
    body: path.status === "proposed"
      ? `Mentor đã gửi lộ trình trọn gói ${money(path.totalAmount)}. Chấp nhận hoặc yêu cầu sửa; quá 7 ngày từ lúc gửi, lộ trình tự hủy.`
      : `Bạn đã chấp nhận lộ trình ${money(path.totalAmount)} nhưng chưa thanh toán. Quá 7 ngày từ lúc chấp nhận, lộ trình tự hủy.`,
    metadata: { learningPathId: path._id, mentorId: path.mentorId, actionUrl: `/learning-paths/${path._id}` },
  }).catch(() => {});
  return true;
}

async function expire(path, now) {
  const payment = path.status === "pending_payment"
    ? await Payment.findOne({ type: "learning_path", provider: "transfer", referenceId: path._id, status: "pending" }).lean()
    : null;
  if (payment && (payment.providerResponse?.submittedAt || !isTransferPaymentExpired(payment, now))) return false;

  const { wait, party } = WAITING[path.status];
  const reason = `Tự hủy: ${party} không ${wait} lộ trình trong 7 ngày.`;
  const changed = await LearningPath.updateOne(
    { _id: path._id, status: path.status },
    { $set: { status: "cancelled", cancelledAt: now, cancelReason: reason } },
  );
  if (!changed.modifiedCount) return false;
  if (payment) {
    await Payment.updateOne({ _id: payment._id, status: "pending" }, { $set: { status: "cancelled", failureReason: "learning_path_expired" } });
  }
  await MentorshipRequest.updateOne(
    { _id: path.mentorshipRequestId, status: { $in: ["selected", "assessing", "path_proposed"] } },
    { $set: { status: "closed" } },
  );

  await deliverNotification(path.candidateId, {
    type: "learning_path_cancelled",
    title: "Lộ trình đã tự hủy",
    body: party === "mentor"
      ? "Mentor không gửi lại lộ trình trong 7 ngày sau khi bạn yêu cầu sửa, nên lộ trình đã hủy và nhu cầu đã đóng. Bạn chưa trả tiền nên không mất phí; đăng nhu cầu mới để chọn mentor khác."
      : `Bạn không ${wait} lộ trình trong 7 ngày nên lộ trình đã hủy và nhu cầu đã đóng. Muốn học tiếp, đăng nhu cầu mới.`,
    metadata: { learningPathId: path._id, mentorId: path.mentorId, actionUrl: `/learning-paths/${path._id}` },
  }).catch(() => {});
  const mentorUser = await mentorUserId(path.mentorId);
  if (mentorUser) {
    await deliverNotification(mentorUser, {
      type: "learning_path_cancelled",
      title: "Lộ trình đã tự hủy",
      body: party === "mentor"
        ? "Bạn không gửi lại lộ trình trong 7 ngày sau khi mentee yêu cầu sửa, nên lộ trình đã hủy và nhu cầu đã đóng."
        : `Mentee không ${wait} lộ trình trong 7 ngày nên lộ trình đã hủy. Bạn không cần chờ thêm.`,
      metadata: { learningPathId: path._id, actionUrl: `/mentor/learning-paths/${path._id}/edit` },
    }).catch(() => {});
  }
  return true;
}

export async function sweepWaitingLearningPaths(now = new Date()) {
  const result = { reminded: 0, expired: 0 };
  const rows = await LearningPath.find({ status: { $in: Object.keys(WAITING) } })
    .select("candidateId mentorId mentorshipRequestId status totalAmount proposedAt acceptedAt revisionRequestedAt updatedAt reminderSentAt").lean();
  for (const path of rows) {
    const rule = WAITING[path.status];
    const since = path[rule.since] ?? (rule.fallbackSince ? path[rule.fallbackSince] : null);
    if (!since) continue;
    const age = now.getTime() - new Date(since).getTime();
    if (age >= LEARNING_PATH_EXPIRE_AFTER_MS) {
      if (await expire(path, now)) result.expired++;
    } else if (age >= LEARNING_PATH_REMIND_AFTER_MS && !path.reminderSentAt) {
      if (await remind(path, now)) result.reminded++;
    }
  }
  return result;
}
