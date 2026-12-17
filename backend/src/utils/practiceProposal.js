/**
 * Gói luyện công ty (A-04): lịch HR xếp chỉ "mất vòng nếu ứng viên không trả lời" khi HR báo trước đủ lâu.
 *
 * Trước đây HR được xếp lịch chỉ trước 60 phút; ứng viên không mở app kịp thì tới giờ vòng thành `done` +
 * `not_passed`, công ty vẫn được ghi tiền. Nay: lịch gửi trước giờ bắt đầu ≥ PRACTICE_FORFEIT_NOTICE_HOURS mới phạt;
 * lịch gửi sát hơn mà không được trả lời thì vòng quay về `open` để HR xếp lại (`expireUnansweredProposals`).
 */
import { parseBookingStartMs } from "./bookingSchedule.js";

export const PRACTICE_FORFEIT_NOTICE_HOURS = 24;

/**
 * Lịch đang chờ trả lời có bị huỷ (không hoàn tiền) khi tới giờ mà ứng viên chưa trả lời không.
 * Thiếu `proposedAt` (dữ liệu cũ) thì coi như báo sát giờ, không phạt.
 */
export function proposalForfeitsIfUnanswered(round) {
  if (!round?.proposedAt) return false;
  // Công ty dời lịch đã chốt: ứng viên không có lỗi nên không mất vòng.
  if (round.movedByCompany) return false;
  const start = parseBookingStartMs(round.date, round.timeSlot);
  const proposedMs = new Date(round.proposedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(proposedMs)) return false;
  return start - proposedMs >= PRACTICE_FORFEIT_NOTICE_HOURS * 3_600_000;
}
