/**
 * Thông báo các mốc của gói luyện công ty (CP-11, A-06). Loại thông báo ở `NOTIFICATION_TYPE_GROUPS.companyPractice`
 * (`models/Notification.js`); FE chọn icon theo tiền tố `company_practice_`.
 *
 * Lỗi gửi chỉ ghi log, không làm hỏng luồng chính (gọi kèm `.catch`).
 */
import { User } from "../models/User.js";
import { deliverNotification } from "./notificationDeliveryService.js";
import { logger } from "../config/logger.js";

const vnd = (n) => `${Math.round(Number(n) || 0).toLocaleString("vi-VN")}₫`;

async function companyModerators(companyId) {
  return User.find({ role: "company_moderator", companyId }).select("_id").lean();
}

async function admins() {
  return User.find({ role: "admin" }).select("_id").lean();
}

async function sendAll(userIds, payload, ctx) {
  for (const id of userIds) {
    await deliverNotification(id, payload).catch((err) =>
      logger.warn("company_practice_notify_failed", { ...ctx, userId: String(id), error: err?.message }),
    );
  }
}

const candidateUrl = (practice) => `/company-practices/${practice._id}`;
const companyUrl = (practice) => `/company/practices/${practice._id}`;

/**
* @param {"purchased"|"paid"|"scheduled"|"reminder"|"result"|"flagged"|"cancelled"|"round_cancelled"|"payout_requested"|"payout_paid"|"payout_rejected"} event
 * @param {{ practice?: object, round?: object, payout?: object, companyId?: unknown, note?: string }} ctx
 */
export async function notifyCompanyPractice(event, ctx = {}) {
  const { practice, round } = ctx;
  const meta = practice
    ? { companyPracticeId: practice._id, jobPostId: practice.jobPostId, companyId: practice.companyId, ...(round ? { companyPracticeRoundId: round._id } : {}) }
    : {};
  const logCtx = { event, practiceId: practice ? String(practice._id) : "", roundId: round ? String(round._id) : "" };
  const mods = practice ? (await companyModerators(practice.companyId)).map((u) => u._id) : [];
  const roundLabel = round ? `vòng ${round.order} "${round.name}"` : "";

  switch (event) {
    case "purchased":
      await sendAll(mods, {
        type: "company_practice_purchased",
        title: "Có ứng viên đăng ký gói luyện",
        body: `Một ứng viên vừa đăng ký gói luyện "${practice.jobTitle}" (${vnd(practice.totalAmount)}), đang chờ thanh toán.`,
        metadata: { ...meta, actionUrl: companyUrl(practice) },
      }, logCtx);
      return;
    case "paid":
      await sendAll([practice.candidateId], {
        type: "company_practice_paid",
        title: "Đã nhận thanh toán gói luyện",
        body: `Gói luyện "${practice.jobTitle}" (${vnd(practice.totalAmount)}) đã được kích hoạt. Bạn có thể đặt lịch vòng 1.`,
        metadata: { ...meta, actionUrl: candidateUrl(practice) },
      }, logCtx);
      await sendAll(mods, {
        type: "company_practice_paid",
        title: "Ứng viên đã thanh toán gói luyện",
        body: `Gói luyện "${practice.jobTitle}" đã được thanh toán. Ứng viên sẽ đặt lịch vòng 1 theo khung giờ công ty mở.`,
        metadata: { ...meta, actionUrl: companyUrl(practice) },
      }, logCtx);
      return;
    case "scheduled":
      await sendAll(mods, {
        type: "company_practice_round_scheduled",
        title: "Ứng viên đã đặt lịch vòng luyện",
        body: `${roundLabel} của gói "${practice.jobTitle}" lúc ${round.timeSlot} ngày ${round.date} (${round.durationMinutes} phút).`,
        metadata: { ...meta, actionUrl: companyUrl(practice) },
      }, logCtx);
      return;
    case "reminder": {
      const body = `${roundLabel} của gói "${practice.jobTitle}" bắt đầu lúc ${round.timeSlot} ngày ${round.date} (khoảng 1 giờ nữa).`;
      await sendAll([practice.candidateId], {
        type: "company_practice_round_reminder",
        title: "Vòng luyện sắp bắt đầu",
        body,
        customerPrefKey: "interview_reminder",
        metadata: { ...meta, actionUrl: candidateUrl(practice) },
      }, logCtx);
      await sendAll(mods, {
        type: "company_practice_round_reminder",
        title: "Vòng luyện sắp bắt đầu",
        body: `${body} Gửi link khách cho người phỏng vấn nếu cần.`,
        metadata: { ...meta, actionUrl: companyUrl(practice) },
      }, logCtx);
      return;
    }
    case "result":
      await sendAll([practice.candidateId], {
        type: "company_practice_round_result",
        title: "Đã có kết quả vòng luyện",
        body: `${roundLabel} của gói "${practice.jobTitle}": ${round.outcome === "passed" ? "Đạt" : "Chưa đạt"}. Xem nhận xét của doanh nghiệp.`,
        metadata: { ...meta, actionUrl: candidateUrl(practice) },
      }, logCtx);
      return;
    case "company_no_show":
      await sendAll([practice.candidateId], {
        type: "company_practice_round_result",
        title: "Doanh nghiệp vắng mặt ở vòng luyện",
        body: `${roundLabel} của gói "${practice.jobTitle}" chưa diễn ra do doanh nghiệp vắng mặt. Vòng đã mở lại, bạn đặt lịch lại miễn phí.`,
        metadata: { ...meta, actionUrl: candidateUrl(practice) },
      }, logCtx);
      if (ctx.by === "admin") {
        await sendAll(mods, {
          type: "company_practice_round_result",
          title: "Admin ghi nhận công ty vắng mặt",
          body: `${roundLabel} của gói "${practice.jobTitle}" được Admin mở lại để ứng viên đặt lịch lại (công ty không nhận thêm tiền).`,
          metadata: { ...meta, actionUrl: companyUrl(practice) },
        }, logCtx);
      }
      return;
    case "flagged": {
      const body = `${roundLabel} của gói "${practice.jobTitle}" (${round.timeSlot} ngày ${round.date}) đã quá 48 giờ mà chưa có kết quả.`;
      await sendAll(mods, {
        type: "company_practice_round_flagged",
        title: "Vòng luyện chưa ghi kết quả",
        body: `${body} Vui lòng ghi kết quả.`,
        metadata: { ...meta, actionUrl: companyUrl(practice) },
      }, logCtx);
      await sendAll((await admins()).map((u) => u._id), {
        type: "company_practice_round_flagged",
        title: "Vòng luyện công ty bị gắn cờ",
        body: `${body} Cần Admin xử lý (mở lại vòng hoặc huỷ vòng và hoàn tiền).`,
        metadata: { ...meta, actionUrl: "/admin/company-practices?flagged=1" },
      }, logCtx);
      return;
    }
    case "cancelled":
    case "round_cancelled": {
      const what = event === "cancelled" ? `Gói luyện "${practice.jobTitle}"` : `${roundLabel} của gói "${practice.jobTitle}"`;
      const refund = Number(ctx.refundAmount) > 0 ? ` Số tiền hoàn: ${vnd(ctx.refundAmount)}.` : "";
      const note = ctx.note ? ` Lý do: ${ctx.note}.` : "";
      await sendAll([practice.candidateId], {
        type: "company_practice_cancelled",
        title: event === "cancelled" ? "Gói luyện đã bị huỷ" : "Vòng luyện đã bị huỷ",
        body: `${what} đã bị huỷ.${note}${refund}`,
        metadata: { ...meta, actionUrl: candidateUrl(practice) },
      }, logCtx);
      await sendAll(mods, {
        type: "company_practice_cancelled",
        title: event === "cancelled" ? "Gói luyện đã bị huỷ" : "Vòng luyện đã bị huỷ",
        body: `${what} đã bị Admin huỷ.${note}`,
        metadata: { ...meta, actionUrl: companyUrl(practice) },
      }, logCtx);
      return;
    }
    case "payout_requested":
      await sendAll((await admins()).map((u) => u._id), {
        type: "company_practice_payout",
        title: "Công ty gửi yêu cầu rút tiền",
        body: `Có yêu cầu rút ${vnd(ctx.payout?.amount)} từ số dư gói luyện của công ty.`,
        metadata: { companyId: ctx.companyId, payoutRequestId: ctx.payout?._id, actionUrl: "/admin/payouts" },
      }, logCtx);
      return;
    case "payout_paid":
    case "payout_rejected":
      await sendAll((await companyModerators(ctx.companyId)).map((u) => u._id), {
        type: "company_practice_payout",
        title: event === "payout_paid" ? "Đã chuyển tiền rút" : "Yêu cầu rút tiền bị từ chối",
        body: event === "payout_paid"
          ? `Admin đã chuyển ${vnd(ctx.payout?.amount)} vào tài khoản nhận của công ty.`
          : `Yêu cầu rút ${vnd(ctx.payout?.amount)} bị từ chối; số tiền đã trả lại số dư khả dụng.${ctx.note ? ` Lý do: ${ctx.note}.` : ""}`,
        metadata: { companyId: ctx.companyId, payoutRequestId: ctx.payout?._id, actionUrl: "/company/practice-finance" },
      }, logCtx);
      return;
    default:
      logger.warn("company_practice_notify_unknown_event", logCtx);
  }
}
