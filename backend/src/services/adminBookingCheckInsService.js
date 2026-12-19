import { Booking } from "../models/Booking.js";
import { isBookingAtOrPastStart } from "../utils/bookingSchedule.js";
import { resolveStoredUploadUrl } from "../utils/resolveStoredUploadUrl.js";

const LIMIT = 200;
const MISSING_SCAN = 500;

const populateBooking = (q) => q
  .populate({ path: "mentorId", select: "name avatar userId", populate: { path: "userId", select: "name avatar" } })
  .populate({ path: "userId", select: "name email" })
  .select("date timeSlot status paymentStatus paymentMethod sessionType mentorId userId mentorCheckInAt mentorCheckInImageUrl createdAt")
  .lean();

function view(b) {
  const mentor = b.mentorId || {};
  return {
    _id: b._id,
    date: b.date,
    timeSlot: b.timeSlot,
    status: b.status,
    paymentStatus: b.paymentStatus,
    sessionType: b.sessionType,
    mentor: { id: mentor._id ?? null, name: mentor.name || mentor.userId?.name || "", avatar: resolveStoredUploadUrl(mentor.avatar || mentor.userId?.avatar || "") },
    student: b.userId ? { id: b.userId._id, name: b.userId.name || "", email: b.userId.email || "" } : null,
    checkInAt: b.mentorCheckInAt ?? null,
    checkInImageUrl: resolveStoredUploadUrl(b.mentorCheckInImageUrl || ""),
  };
}

/**
 * A-03: trang Check-in mentor. Trước đây trang tải 500 booking mới nhất rồi lọc ở trình duyệt, nên check-in cũ hơn bị
 * mất và không có avatar mentor để so. Trả:
 * - `checkIns`: buổi mentor đã chụp webcam, mới nhất trước (tối đa 200), `total` là tổng thật;
 * - `missing`: buổi đã xác nhận / đang diễn ra, đã tới giờ mà mentor chưa check-in — không tự hoàn thành được
 *   (`maybeAutoCompleteStaleBooking` cần check-in), Admin cần rà soát.
 */
export async function listBookingCheckInsForAdmin() {
  const [rows, total, activeRows] = await Promise.all([
    populateBooking(Booking.find({ mentorCheckInAt: { $ne: null } }).sort({ mentorCheckInAt: -1 }).limit(LIMIT)),
    Booking.countDocuments({ mentorCheckInAt: { $ne: null } }),
    populateBooking(Booking.find({ status: { $in: ["confirmed", "in_progress"] }, mentorCheckInAt: null }).sort({ createdAt: -1 }).limit(MISSING_SCAN)),
  ]);
  const missing = activeRows.filter((b) => isBookingAtOrPastStart(b)).map(view);
  return { checkIns: rows.map(view), total, limit: LIMIT, missing };
}
