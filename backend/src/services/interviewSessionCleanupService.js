/**
 * N-07 (AIS-07, C-09): buổi phỏng vấn AI `in_progress` tạo quá 24 giờ → `abandoned`.
 *
 * - Chạy trong nhịp 20 phút của `jobs/bookingStaleSweepJob.js` (cùng cách JB-02 đóng job quá hạn).
 * - Cập nhật có điều kiện theo `status: "in_progress"`: chạy lại không đổi gì, buổi vừa `completed` không bị ghi đè.
 * - Buổi `abandoned` bị loại khỏi thống kê (`EXCLUDE_ABANDONED_SESSIONS`) và hồ sơ năng lực (chỉ đọc `completed`).
 *
 * Hoàn lượt (BR-11, đề xuất al): buổi bỏ dở **chưa có câu trả lời nào** (không câu nào có transcript) được hoàn
 * 1 lượt `quota.interviewUsed`, vì thường do AI / avatar lỗi giữa chừng. Điều kiện:
 * - buổi có `quotaCharge` (tạo sau thay đổi này; buổi cũ không biết trừ ở kỳ nào nên không hoàn);
 * - kỳ quota chưa đổi: `User.quota.resetAt` vẫn bằng `quotaCharge.resetAt` (reset tháng / mua gói đã đưa lượt về 0
 *   thì hoàn nữa thành cho thêm lượt) — không khớp thì ghi `refundSkipped: "period_changed"`;
 * - `interviewUsed > 0` (không xuống dưới 0) — bằng 0 thì ghi `refundSkipped: "nothing_used"`;
 * - giành buổi bằng `quotaCharge.refundedAt: null` trước khi trừ, nên chạy lại không hoàn hai lần.
 */
import { InterviewSession, INTERVIEW_ABANDON_AFTER_MS } from "../models/InterviewSession.js";
import { User } from "../models/User.js";

/** Không câu nào có transcript khác rỗng. */
const NO_REAL_ANSWER = { answers: { $not: { $elemMatch: { transcript: { $regex: /\S/ } } } } };

/**
 * Hoàn lượt cho buổi `abandoned` chưa xử lý hoàn (gồm cả buổi lần chạy trước dừng giữa chừng).
 * @returns {Promise<number>} số lượt đã hoàn
 */
async function refundUnansweredAbandoned() {
  const candidates = await InterviewSession.find({
    status: "abandoned",
    quotaCharge: { $exists: true },
    "quotaCharge.refundedAt": null,
    "quotaCharge.refundSkipped": { $in: ["", null] },
    ...NO_REAL_ANSWER,
  }).select("_id userId quotaCharge").lean();

  let refunded = 0;
  for (const s of candidates) {
    const claimed = await InterviewSession.findOneAndUpdate(
      { _id: s._id, "quotaCharge.refundedAt": null, "quotaCharge.refundSkipped": { $in: ["", null] } },
      { $set: { "quotaCharge.refundedAt": new Date() } },
      { returnDocument: "after" },
    ).lean();
    if (!claimed) continue;

    const res = await User.updateOne(
      { _id: s.userId, "quota.resetAt": s.quotaCharge.resetAt ?? null, "quota.interviewUsed": { $gt: 0 } },
      { $inc: { "quota.interviewUsed": -1 } },
    );
    if (res.modifiedCount) {
      refunded += 1;
    } else {
      const user = await User.findById(s.userId).select("quota.resetAt").lean();
      const samePeriod = user && String(user.quota?.resetAt ?? null) === String(s.quotaCharge.resetAt ?? null);
      await InterviewSession.updateOne(
        { _id: s._id },
        { $set: { "quotaCharge.refundedAt": null, "quotaCharge.refundSkipped": samePeriod ? "nothing_used" : "period_changed" } },
      );
    }
  }
  return refunded;
}

/** @returns {Promise<{ abandoned: number, refunded: number }>} */
export async function markAbandonedInterviewSessions(now = new Date()) {
  const cutoff = new Date(now.getTime() - INTERVIEW_ABANDON_AFTER_MS);
  const res = await InterviewSession.updateMany(
    { status: "in_progress", createdAt: { $lte: cutoff } },
    { $set: { status: "abandoned", abandonedAt: now } },
  );
  const abandoned = res.modifiedCount || 0;
  const refunded = await refundUnansweredAbandoned();
  return { abandoned, refunded };
}
