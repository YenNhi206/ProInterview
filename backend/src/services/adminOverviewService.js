import { Booking, Company, Mentor, Payment, PayoutRequest, Report, SepayWebhookEvent, User } from "../models/index.js";
import { MODERATOR_REPORT_TARGET_TYPES } from "../models/Report.js";
import { reconcileMentorClearingBalances } from "./mentorEarningsService.js";

/** Trạng thái booking còn chạy mà job đã gắn cờ quá giờ (cùng điều kiện lọc "Quá giờ cần rà soát" ở trang lịch hẹn). */
const LIVE_BOOKING_STATUSES = ["pending", "confirmed", "in_progress"];

const sumBy = (field) => ({ $sum: { $ifNull: [field, 0] } });
async function countAndSum(Model, match, field) {
  const [row] = await Model.aggregate([{ $match: match }, { $group: { _id: null, count: { $sum: 1 }, amount: sumBy(field) } }]);
  return { count: row?.count || 0, amount: Math.round(row?.amount || 0) };
}

/**
 * Trang tổng quan admin: việc đang chờ admin xử lý + quy mô nền tảng.
 * Mỗi số đếm dùng đúng điều kiện lọc của trang xử lý tương ứng, để bấm vào thấy đúng số đó.
 */
export async function getAdminOverview(now = new Date()) {
  const [
    pendingMentors,
    openReports,
    payouts,
    refunds,
    held,
    submittedTransfers,
    staleBookings,
    unmatchedSepay,
    reconciliation,
    customers,
    mentors,
    companies,
    bookings,
  ] = await Promise.all([
    // Cùng điều kiện `isPendingMentorApplication` (frontend) của trang Duyệt cố vấn.
    Mentor.countDocuments({ isActive: { $ne: true }, isVerified: { $ne: true }, "adminReview.status": { $ne: "rejected" } }),
    Report.countDocuments({ targetType: { $nin: MODERATOR_REPORT_TARGET_TYPES }, status: { $in: ["pending", "reviewing"] } }),
    countAndSum(PayoutRequest, { status: { $in: ["pending", "approved", "processing"] } }, "$amount"),
    countAndSum(Payment, { status: "refund_pending" }, "$refundAmount"),
    countAndSum(Payment, { status: "held_inactive_account" }, "$amount"),
    // Người dùng đã bấm "Tôi đã chuyển khoản" mà SePay chưa khớp, mã còn hạn: admin cần kiểm sao kê.
    countAndSum(Payment, {
      status: "pending",
      "providerResponse.submittedAt": { $ne: null },
      $or: [{ paymentExpiresAt: null }, { paymentExpiresAt: { $gt: now } }],
    }, "$amount"),
    Booking.countDocuments({ staleFlaggedAt: { $ne: null }, status: { $in: LIVE_BOOKING_STATUSES } }),
    countAndSum(SepayWebhookEvent, { status: "unmatched" }, "$transferAmount"),
    reconcileMentorClearingBalances(),
    User.countDocuments({ role: "customer", email: { $not: /\.uimock@demo\.local$/i } }),
    Mentor.countDocuments({ isVerified: true, status: { $ne: "closed" } }),
    Company.countDocuments({}),
    Booking.countDocuments({}),
  ]);

  return {
    todo: {
      pendingMentors,
      openReports,
      payouts,
      refunds,
      held,
      submittedTransfers,
      staleBookings,
      unmatchedSepay,
      walletMismatches: (reconciliation.mismatches?.length || 0) + (reconciliation.payoutMismatches?.length || 0),
      failedClearances: reconciliation.alerts?.staleFailedClearances || 0,
    },
    platform: { customers, mentors, companies, bookings },
  };
}
