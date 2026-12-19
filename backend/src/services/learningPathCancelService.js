/**
 * LP-15 (A-04): admin hủy lộ trình đang học và hoàn phần chưa học qua luồng hoàn tiền có sẵn
 * (Payment `refund_pending` → admin chuyển khoản → xác nhận, giống hoàn tiền booking).
 *
 * Quy tắc (DESIGN.md mục chia tiền; quyết định ghi ở DECISIONS.md ngày 24/11/2026):
 * - Chỉ admin hủy (REQ A-04 "xử lý hoàn tiền"), chỉ lộ trình `active` (đã thanh toán).
 * - Tiền hoàn = T − tổng `shareAmount` của các buổi gốc (attempt 1) **đã học**. "Đã học" = buổi `done`, hoặc booking
 *   của buổi đã `completed` (mentor đã được ghi thu nhập, LP-14) dù mentor chưa ghi kết quả. Mentor giữ phần đã nhận.
 * - Buổi chưa học (kể cả đã đặt lịch) bị hủy: booking `cancelled` (không hoàn từng buổi, LP-22), buổi `cancelled`.
 * - Không hoàn trùng: lộ trình chuyển `active → cancelled` bằng một lệnh có điều kiện; xác nhận hoàn chỉ từ `refund_pending`.
 * - A-04: buổi bổ sung có phí (attempt ≥ 3, thu riêng ngoài T) đã thanh toán mà chưa học → hoàn 100% giao dịch của buổi
 *   đó (Payment `learning_path` trỏ LearningPathSession). Buổi bổ sung đã học thì mentor giữ như buổi thường.
 * - Không hủy khi có buổi đang diễn ra (booking `in_progress`, hoặc `confirmed` đã tới giờ bắt đầu mà chưa qua giờ kết
 *   thúc + thời gian chờ tự hoàn thành): hủy lúc đó thì mentor mất tiền buổi đang dạy. Admin chờ buổi kết thúc rồi hủy.
 */
import mongoose from "mongoose";
import { LearningPath } from "../models/LearningPath.js";
import { LearningPathSession } from "../models/LearningPathSession.js";
import { Booking } from "../models/Booking.js";
import { Payment } from "../models/Payment.js";
import { Mentor } from "../models/Mentor.js";
import { MentorshipRequest, REQUEST_MENTOR_CHOSEN_STATUSES } from "../models/MentorshipRequest.js";
import { deliverNotification, notifyActiveAdmins } from "./notificationDeliveryService.js";
import { httpError } from "../utils/apiErrors.js";
import { learningPathDTO, loadPathForCandidate } from "./learningPathsService.js";
import { isBookingAtOrPastStart, isBookingPastAutoCompleteGrace } from "../utils/bookingSchedule.js";
import { computeLearningPathRefund } from "../utils/learningPathMoney.js";

const OPEN_BOOKING_STATUSES = ["pending", "confirmed", "in_progress"];
/**
 * Buổi đang diễn ra: đã vào phòng (`in_progress`), hoặc `confirmed` trong khoảng [giờ bắt đầu, giờ kết thúc + 30 phút]
 * (sau mốc đó booking được tự hoàn thành và tính là đã học).
 */
export function isLiveLearningPathBooking(booking) {
  if (booking?.status === "in_progress") return true;
  return booking?.status === "confirmed" && isBookingAtOrPastStart(booking) && !isBookingPastAutoCompleteGrace(booking);
}

const isSupplementary = (s) => Number(s?.attempt) >= 3;

/**
 * Lộ trình đã xong hoặc đã hủy sau khi thu tiền: đóng nhu cầu mentor (`path_proposed` → `closed`). Trước đây nhu cầu
 * treo ở "đã đề xuất lộ trình" nên trông như còn đang học, và khi mentor tạm ngừng nhận học viên thì bị trả về `open`.
 */
export async function closeRequestOfFinishedPath(path) {
  if (!path?.mentorshipRequestId) return;
  await MentorshipRequest.updateOne(
    { _id: path.mentorshipRequestId, status: { $in: REQUEST_MENTOR_CHOSEN_STATUSES } },
    { $set: { status: "closed" } },
  );
}

const formatVnd = (n) => `${Math.round(Number(n) || 0).toLocaleString("vi-VN")}đ`;

function fail(status, error) {
  return { ok: false, status, error };
}

/**
 * Buổi gốc đã học và tiền hoàn của một lộ trình (không ghi DB).
 * @returns {Promise<{ ok: true, path, learnedSessionIds: string[], learnedShare: number, refundAmount: number,
 *   openBookingIds: string[], payment } | { ok: false, status: number, error: string }>}
 */
export async function computeLearningPathCancel(pathId) {
  if (!mongoose.isValidObjectId(pathId)) return fail(400, "Mã lộ trình không hợp lệ.");
  const path = await LearningPath.findById(pathId).lean();
  if (!path) return fail(404, "Không tìm thấy lộ trình.");
  if (path.status !== "active") {
    return fail(409, path.status === "cancelled" ? "Lộ trình đã bị hủy." : "Chỉ hủy được lộ trình đang học (đã thanh toán).");
  }

  const sessions = await LearningPathSession.find({ pathId: path._id }).lean();
  const bookingIds = sessions.map((s) => s.bookingId).filter(Boolean);
  const bookings = bookingIds.length
    ? await Booking.find({ _id: { $in: bookingIds } }).select("status date timeSlot durationMinutes").lean()
    : [];
  const bookingStatus = new Map(bookings.map((b) => [String(b._id), b.status]));
  const isLearned = (s) => s.status === "done" || bookingStatus.get(String(s.bookingId)) === "completed";

  // Một công thức cho cả hệ thống (LP-09): buổi đã học tính như `done`, chỉ buổi gốc trừ vào T.
  const { refundAmount, consumedAmount: learnedShare } = computeLearningPathRefund(
    path.totalAmount,
    sessions.map((s) => ({ attempt: s.attempt, shareAmount: s.shareAmount, status: isLearned(s) ? "done" : s.status })),
  );
  const openBookingIds = bookings.filter((b) => OPEN_BOOKING_STATUSES.includes(b.status)).map((b) => String(b._id));
  const liveBookings = bookings.filter(isLiveLearningPathBooking);
  const payment = await Payment.findOne({ type: "learning_path", referenceId: path._id, status: "success" })
    .select("amount providerRef status")
    .lean();
  const unlearnedSupplementaryIds = sessions.filter((s) => Number(s.attempt) >= 3 && !isLearned(s)).map((s) => s._id);
  const supplementaryPayments = unlearnedSupplementaryIds.length
    ? await Payment.find({ type: "learning_path", referenceModel: "LearningPathSession", referenceId: { $in: unlearnedSupplementaryIds }, status: "success" })
      .select("amount")
      .lean()
    : [];
  const supplementaryRefund = supplementaryPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  // Buổi bổ sung chưa trả: giao dịch CK đang chờ phải hủy theo lộ trình, nếu không mã QR vẫn nhận tiền.
  const unpaidSupplementaryIds = sessions.filter((s) => isSupplementary(s) && s.status === "pending_payment").map((s) => s._id);
  const pendingSupplementaryPayments = unpaidSupplementaryIds.length
    ? await Payment.find({ type: "learning_path", referenceModel: "LearningPathSession", referenceId: { $in: unpaidSupplementaryIds }, status: "pending" })
      .select("providerRef providerResponse")
      .lean()
    : [];

  return {
    ok: true,
    path,
    learnedSessionIds: sessions.filter(isLearned).map((s) => String(s._id)),
    learnedShare,
    refundAmount,
    openBookingIds,
    liveBookings,
    payment,
    supplementaryPayments,
    supplementaryRefund,
    pendingSupplementaryPayments,
    submittedSupplementaryPayment: pendingSupplementaryPayments.find((p) => p.providerResponse?.submittedAt) ?? null,
  };
}

/** Xem trước cho admin: bao nhiêu buổi đã học, hoàn bao nhiêu, hủy mấy buổi đã đặt. */
export async function previewLearningPathCancel(pathId) {
  const c = await computeLearningPathCancel(pathId);
  if (!c.ok) return c;
  return {
    ok: true,
    preview: {
      learningPathId: String(c.path._id),
      totalAmount: c.path.totalAmount,
      learnedSessions: c.learnedSessionIds.length,
      learnedShare: c.learnedShare,
      refundAmount: c.refundAmount,
      /** A-04: tiền buổi bổ sung đã trả mà chưa học, hoàn riêng trên từng giao dịch. */
      supplementaryRefund: c.supplementaryRefund,
      openBookings: c.openBookingIds.length,
      /** Số buổi đang diễn ra: > 0 thì chưa hủy được. */
      liveBookings: c.liveBookings.length,
      liveBookingTimes: c.liveBookings.map((b) => ({ date: b.date, timeSlot: b.timeSlot })),
      hasPayment: Boolean(c.payment),
      /** Mentee đã báo chuyển khoản buổi bổ sung: chưa hủy được tới khi đối soát xong giao dịch đó. */
      supplementaryTransferSubmitted: Boolean(c.submittedSupplementaryPayment),
      cancelRequest: c.path.cancelRequest?.requestedAt && !c.path.cancelRequest.rejectedAt ? c.path.cancelRequest : null,
    },
  };
}

/**
 * Admin hủy lộ trình `active`. Trả `{ ok, learningPath, refundAmount, payment }`.
 * Hai admin bấm cùng lúc: chỉ một lần thành công (lệnh `active → cancelled` có điều kiện), lần kia 409.
 */
export async function cancelLearningPathByAdmin(pathId, { adminUserId, reason } = {}) {
  const text = String(reason ?? "").trim();
  if (text.length < 5) return fail(400, "Nhập lý do hủy lộ trình (ít nhất 5 ký tự).");

  const c = await computeLearningPathCancel(pathId);
  if (!c.ok) return c;
  if (!c.payment) return fail(409, "Không tìm thấy giao dịch đã thanh toán của lộ trình này.");
  if (c.liveBookings.length) {
    const b = c.liveBookings[0];
    return fail(409, `Lộ trình đang có buổi diễn ra (${b.timeSlot} ngày ${b.date}). Chờ buổi kết thúc rồi hủy để mentor được tính tiền buổi này.`);
  }
  if (c.submittedSupplementaryPayment) {
    return fail(409, `Mentee đã báo chuyển khoản buổi bổ sung (mã ${c.submittedSupplementaryPayment.providerRef}). Xác nhận giao dịch đó ở tab «Chờ xác nhận» trước khi hủy lộ trình.`);
  }

  const now = new Date();
  const claimed = await LearningPath.findOneAndUpdate(
    { _id: c.path._id, status: "active" },
    { $set: { status: "cancelled", cancelledAt: now, cancelReason: text.slice(0, 1000) } },
    { returnDocument: "after" },
  ).lean();
  if (!claimed) return fail(409, "Lộ trình vừa được cập nhật bởi thao tác khác. Vui lòng tải lại.");

  // Buổi chưa học: hủy booking đang mở (không hoàn từng buổi, LP-22) và đánh dấu buổi đã hủy.
  if (c.openBookingIds.length) {
    await Booking.updateMany(
      { _id: { $in: c.openBookingIds }, status: { $in: OPEN_BOOKING_STATUSES } },
      { $set: { status: "cancelled", cancelledBy: "system", cancelledAt: now, cancelReason: "Lộ trình bị hủy" } },
    );
  }
  await LearningPathSession.updateMany(
    { pathId: c.path._id, _id: { $nin: c.learnedSessionIds }, status: { $ne: "done" } },
    { $set: { status: "cancelled" } },
  );

  const payment = await Payment.findOneAndUpdate(
    { _id: c.payment._id, status: "success" },
    {
      $set: {
        ...(c.refundAmount > 0 && { status: "refund_pending" }),
        refundAmount: c.refundAmount,
        "providerResponse.cancelRequestedAt": now,
        "providerResponse.cancelRequestedBy": adminUserId ? String(adminUserId) : "",
        "providerResponse.cancelReason": text,
        "providerResponse.learnedShare": c.learnedShare,
      },
    },
    { returnDocument: "after" },
  ).lean();

  if (c.pendingSupplementaryPayments.length) {
    await Payment.updateMany(
      { _id: { $in: c.pendingSupplementaryPayments.map((p) => p._id) }, status: "pending" },
      { $set: { status: "cancelled", failureReason: "learning_path_cancelled" } },
    );
  }
  // Lộ trình kết thúc thì nhu cầu mentor cũng kết thúc (không còn ở "đã đề xuất lộ trình").
  await closeRequestOfFinishedPath(claimed);

  for (const sp of c.supplementaryPayments) {
    await Payment.updateOne(
      { _id: sp._id, status: "success" },
      {
        $set: {
          status: "refund_pending",
          refundAmount: sp.amount,
          "providerResponse.cancelRequestedAt": now,
          "providerResponse.cancelRequestedBy": adminUserId ? String(adminUserId) : "",
          "providerResponse.cancelReason": text,
        },
      },
    );
  }

  await notifyCancelled(claimed, c.refundAmount + c.supplementaryRefund, text);
  return { ok: true, learningPath: claimed, refundAmount: c.refundAmount, supplementaryRefund: c.supplementaryRefund, payment };
}

/**
 * Admin xác nhận đã chuyển khoản hoàn cho ứng viên. `refund_pending` → `refunded` (hoàn toàn bộ) hoặc `partial_refund`.
 * Chỉ đi được một lần (lọc theo `refund_pending`).
 */
export async function confirmLearningPathRefund(paymentId, { adminUserId, transferRef } = {}) {
  if (!mongoose.isValidObjectId(paymentId)) return fail(400, "Mã giao dịch không hợp lệ.");
  const ref = String(transferRef ?? "").trim();
  if (ref.length < 3) return fail(400, "Nhập mã chuyển khoản hoàn (ít nhất 3 ký tự).");

  const current = await Payment.findOne({ _id: paymentId, type: "learning_path" }).lean();
  if (!current) return fail(404, "Không tìm thấy giao dịch lộ trình.");
  if (current.status !== "refund_pending") return fail(409, "Giao dịch không ở trạng thái chờ hoàn tiền.");

  const fullRefund = Number(current.refundAmount) >= Number(current.amount);
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "refund_pending" },
    {
      $set: {
        status: fullRefund ? "refunded" : "partial_refund",
        refundedAt: new Date(),
        "providerResponse.refundTransferRef": ref,
        "providerResponse.refundConfirmedBy": adminUserId ? String(adminUserId) : "",
      },
    },
    { returnDocument: "after" },
  ).lean();
  if (!payment) return fail(409, "Giao dịch vừa được xác nhận bởi thao tác khác.");

  const pathId = payment.referenceModel === "LearningPathSession"
    ? (await LearningPathSession.findById(payment.referenceId).select("pathId").lean())?.pathId ?? payment.referenceId
    : payment.referenceId;
  await deliverNotification(payment.userId, {
    type: "learning_path_cancelled",
    title: "Đã hoàn tiền lộ trình",
    body: `ProInterview đã chuyển khoản hoàn ${formatVnd(payment.refundAmount)} cho lộ trình đã hủy.`,
    metadata: { learningPathId: pathId, actionUrl: `/learning-paths/${pathId}` },
  }).catch(() => {});
  return { ok: true, payment };
}

async function notifyCancelled(path, refundAmount, reason) {
  const refundText = refundAmount > 0 ? ` Bạn sẽ được hoàn ${formatVnd(refundAmount)} cho phần chưa học.` : "";
  await deliverNotification(path.candidateId, {
    type: "learning_path_cancelled",
    title: "Lộ trình đã bị hủy",
    body: `Lộ trình học của bạn đã bị hủy. Lý do: ${reason}.${refundText}`,
    metadata: { learningPathId: path._id, actionUrl: `/learning-paths/${path._id}` },
  }).catch(() => {});
  const mentor = await Mentor.findById(path.mentorId).select("userId").lean();
  if (mentor?.userId) {
    await deliverNotification(mentor.userId, {
      type: "learning_path_cancelled",
      title: "Lộ trình đã bị hủy",
      body: `Một lộ trình bạn đang dạy đã bị hủy. Lý do: ${reason}. Bạn giữ thu nhập các buổi đã dạy; buổi đã đặt chưa diễn ra bị hủy.`,
      mentorPrefKey: "booking_request",
      metadata: { learningPathId: path._id, actionUrl: `/mentor/learning-paths/${path._id}/edit` },
    }).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Mentee xin dừng lộ trình đang học. Trước đây mentee chỉ có cách liên hệ Admin ngoài hệ thống; nay gửi yêu cầu kèm
// lý do, Admin thấy ở tab «Cần xử lý» rồi hủy (LP-15, công thức hoàn như trên) hoặc từ chối kèm ghi chú.
// ---------------------------------------------------------------------------

const ADMIN_LP_ATTENTION_URL = "/admin/learning-path-payments?tab=attention";
const CANCEL_REQUEST_MIN_REASON = 10;

const hasOpenCancelRequest = (path) => Boolean(path?.cancelRequest?.requestedAt && !path.cancelRequest.rejectedAt);

/** Mentee xem trước: nếu Admin hủy bây giờ thì được hoàn bao nhiêu. */
export async function previewCancelForCandidate(actor, pathId) {
  const path = await loadPathForCandidate(actor, pathId);
  const c = await computeLearningPathCancel(path._id);
  if (!c.ok) throw httpError(c.status, c.error);
  return {
    totalAmount: c.path.totalAmount,
    learnedSessions: c.learnedSessionIds.length,
    learnedShare: c.learnedShare,
    refundAmount: c.refundAmount,
    supplementaryRefund: c.supplementaryRefund,
  };
}

/** `POST /api/learning-paths/:id/cancel-request`: mentee gửi yêu cầu dừng lộ trình `active`. */
export async function requestCancelByCandidate(actor, pathId, body = {}) {
  const path = await loadPathForCandidate(actor, pathId);
  if (path.status !== "active") throw httpError(409, "Chỉ xin dừng được lộ trình đang học (đã thanh toán).");
  if (hasOpenCancelRequest(path)) throw httpError(409, "Bạn đã gửi yêu cầu dừng lộ trình. Admin đang xem xét.");
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 2000) : "";
  if (reason.length < CANCEL_REQUEST_MIN_REASON) throw httpError(400, `Nhập lý do (ít nhất ${CANCEL_REQUEST_MIN_REASON} ký tự).`);

  const now = new Date();
  const claimed = await LearningPath.findOneAndUpdate(
    {
      _id: path._id,
      status: "active",
      $or: [{ cancelRequest: null }, { "cancelRequest.requestedAt": null }, { "cancelRequest.rejectedAt": { $ne: null } }],
    },
    { $set: { cancelRequest: { reason, requestedAt: now, rejectedAt: null, rejectNote: "" } } },
    { returnDocument: "after" },
  ).lean();
  if (!claimed) throw httpError(409, "Lộ trình vừa đổi trạng thái. Vui lòng tải lại trang.");

  await notifyActiveAdmins({
    type: "system",
    title: "Mentee xin dừng lộ trình",
    body: `Một mentee xin dừng lộ trình đang học. Lý do: ${reason.slice(0, 200)}`,
    metadata: { learningPathId: path._id, actionUrl: ADMIN_LP_ATTENTION_URL },
  }).catch(() => {});
  const mentor = await Mentor.findById(path.mentorId).select("userId").lean();
  if (mentor?.userId) {
    await deliverNotification(mentor.userId, {
      type: "learning_path_cancelled",
      title: "Mentee xin dừng lộ trình",
      body: "Mentee đã gửi yêu cầu dừng lộ trình. Admin sẽ xem xét; bạn giữ thu nhập các buổi đã dạy nếu lộ trình bị hủy.",
      mentorPrefKey: "booking_request",
      metadata: { learningPathId: path._id, actionUrl: `/mentor/learning-paths/${path._id}/edit` },
    }).catch(() => {});
  }
  return { learningPath: await learningPathDTO(claimed) };
}

/** `POST /api/admin/learning-paths/:id/cancel-request/reject`: Admin từ chối yêu cầu dừng, lộ trình học tiếp. */
export async function rejectCancelRequestByAdmin(pathId, { note } = {}) {
  if (!mongoose.isValidObjectId(pathId)) return fail(400, "Mã lộ trình không hợp lệ.");
  const text = String(note ?? "").trim();
  if (text.length < 5) return fail(400, "Nhập lý do từ chối (ít nhất 5 ký tự) để mentee biết.");
  const path = await LearningPath.findOneAndUpdate(
    { _id: pathId, status: "active", "cancelRequest.requestedAt": { $ne: null }, "cancelRequest.rejectedAt": null },
    { $set: { "cancelRequest.rejectedAt": new Date(), "cancelRequest.rejectNote": text.slice(0, 1000) } },
    { returnDocument: "after" },
  ).lean();
  if (!path) return fail(409, "Lộ trình không có yêu cầu dừng đang chờ.");
  await deliverNotification(path.candidateId, {
    type: "learning_path_cancelled",
    title: "Admin chưa đồng ý dừng lộ trình",
    body: `Yêu cầu dừng lộ trình của bạn chưa được chấp nhận. Lý do: ${text}. Lộ trình vẫn tiếp tục.`,
    metadata: { learningPathId: path._id, actionUrl: `/learning-paths/${path._id}` },
  }).catch(() => {});
  return { ok: true, learningPath: path };
}
