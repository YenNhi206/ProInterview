/**
 * Chặn ứng viên có 2 buổi chồng giờ nhau, kể cả với 2 mentor khác nhau.
 * Dùng ở mọi chỗ tạo hoặc dời giờ booking của ứng viên: đặt lịch thường (`createBooking`), mentor hẹn buổi 0đ
 * (`acceptAssessment`), đặt buổi lộ trình (`scheduleLearningPathSession`), ứng viên chọn giờ mới sau khi mentor hủy
 * (`resolveMentorCancelBooking`), mentor dời lịch (`rescheduleMentorBooking`), ứng viên đặt lịch vòng luyện của công ty (CP-07).
 *
 * CP-03: xét cả vòng luyện công ty `scheduled` (`CompanyPracticeRound`, không phải Booking — quyết định F1), nên
 * ứng viên có vòng công ty 19:00 không đặt được mentor 19:30 và ngược lại.
 *
 * Trùng là chồng khoảng [giờ bắt đầu, giờ bắt đầu + thời lượng); buổi nối tiếp (19:00–20:00 rồi 20:00) không trùng.
 * Đặt với mentor khác ở giờ không trùng vẫn được.
 *
 * Không có index nào biểu diễn được "chồng khoảng", nên hai request cùng lúc của cùng một ứng viên vẫn có thể lọt
 * (cửa sổ vài mili giây). Trùng đúng cùng mentor + cùng giờ vẫn do unique index `mentorId + date + timeSlot` chặn.
 */
import mongoose from "mongoose";
import { Booking } from "../models/Booking.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { bookingsOverlap } from "../utils/bookingSchedule.js";
import { isTransferPaymentExpired } from "../utils/transferPaymentExpiry.js";

/** Booking còn giữ giờ của ứng viên. */
const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed", "in_progress"];

/** Đơn chuyển khoản chưa trả đã quá hạn: coi như đã chết, không giữ giờ (job / lần đặt sau sẽ đánh hết hạn). */
function isDeadTransferHold(booking) {
  return (
    booking.status === "pending" &&
    booking.paymentStatus === "pending" &&
    String(booking.paymentMethod || "").toLowerCase() === "transfer" &&
    isTransferPaymentExpired(booking)
  );
}

/**
 * Lịch đang giữ giờ của ứng viên (Booking hoạt động hoặc vòng luyện công ty `scheduled`) chồng với khung
 * `{ date, timeSlot, durationMinutes }`, hoặc `null`. Kết quả có `date`, `timeSlot`, `durationMinutes`, `kind`
 * (`booking` | `company_practice_round`).
 * @param {string|import("mongoose").Types.ObjectId} userId
 * @param {{ date: string, timeSlot: string, durationMinutes?: number, excludeBookingId?: unknown, excludeRoundId?: unknown }} slot
 */
export async function findCandidateBookingConflict(
  userId,
  { date, timeSlot, durationMinutes = 60, excludeBookingId = null, excludeRoundId = null },
) {
  if (!mongoose.isValidObjectId(String(userId || ""))) return null;
  const filter = { userId, status: { $in: ACTIVE_BOOKING_STATUSES } };
  if (excludeBookingId) filter._id = { $ne: excludeBookingId };
  // Vòng HR đã xếp nhưng ứng viên chưa trả lời (`proposed`) cũng giữ giờ của ứng viên.
  const roundFilter = { candidateId: userId, status: { $in: ["proposed", "scheduled"] } };
  if (excludeRoundId) roundFilter._id = { $ne: excludeRoundId };
  const [rows, rounds] = await Promise.all([
    Booking.find(filter)
      .select("date timeSlot durationMinutes status paymentStatus paymentMethod paymentExpiresAt createdAt")
      .lean(),
    CompanyPracticeRound.find(roundFilter).select("date timeSlot durationMinutes").lean(),
  ]);
  const wanted = { date, timeSlot, durationMinutes };
  const booking = rows.find((row) => !isDeadTransferHold(row) && bookingsOverlap(row, wanted));
  if (booking) return { ...booking, kind: "booking" };
  const round = rounds.find((row) => bookingsOverlap(row, wanted));
  return round ? { ...round, kind: "company_practice_round" } : null;
}

/** Thông báo cho chính ứng viên (được xem lịch của mình). */
export function candidateConflictMessage(conflict) {
  const minutes = Number(conflict?.durationMinutes) > 0 ? Number(conflict.durationMinutes) : 60;
  return `Bạn đã có lịch hẹn khác lúc ${conflict.timeSlot} ngày ${conflict.date} (${minutes} phút) trùng khung giờ này. Vui lòng chọn giờ khác.`;
}

/** Thông báo cho mentor: không lộ lịch của ứng viên với mentor khác. */
export const MENTEE_BUSY_MESSAGE = "Mentee đã có lịch hẹn khác trùng khung giờ này. Vui lòng chọn giờ khác.";
