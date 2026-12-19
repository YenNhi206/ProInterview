/**
 * Lộ trình đang học kẹt ở bước của mentor. Trước đây không có nhắc nào: mentor đã được ghi thu nhập khi kết thúc buổi
 * (LP-14) nên không còn động lực ghi kết quả, và buổi kế tiếp của mentee bị khóa mãi.
 *
 * Hai trường hợp, xét trên buổi của lộ trình `active`:
 *   - `outcome`: booking của buổi đã `completed` mà buổi vẫn `scheduled` (chưa ghi kết quả).
 *   - `supplementary`: lần học lại mới nhất `not_passed` (attempt ≥ 2) mà mentor chưa đề xuất buổi bổ sung có phí.
 *     Đã dùng hết SUPPLEMENTARY_MAX_PER_PATH buổi bổ sung thì mentor không đề xuất được nữa → báo Admin ngay.
 *
 * Mốc: sau FOLLOW_UP_REMIND_AFTER_MS nhắc mentor (1 lần, `mentorReminderSentAt`); sau FOLLOW_UP_ESCALATE_AFTER_MS
 * báo Admin (1 lần, `adminEscalatedAt`), Admin xem ở tab «Cần xử lý» và hủy lộ trình nếu cần.
 * Chạy trong nhịp 20 phút của `jobs/bookingStaleSweepJob.js`.
 */
import { Booking } from "../models/Booking.js";
import { LearningPath } from "../models/LearningPath.js";
import { LearningPathSession } from "../models/LearningPathSession.js";
import { Mentor } from "../models/Mentor.js";
import { deliverNotification, notifyActiveAdmins } from "./notificationDeliveryService.js";
import { needsSupplementarySession } from "../utils/learningPathOutcome.js";
import { SUPPLEMENTARY_MAX_PER_PATH, supplementaryCount } from "./learningPathSupplementaryService.js";

export const FOLLOW_UP_REMIND_AFTER_MS = 24 * 60 * 60 * 1000;
export const FOLLOW_UP_ESCALATE_AFTER_MS = 72 * 60 * 60 * 1000;
const ADMIN_LP_ATTENTION_URL = "/admin/learning-path-payments?tab=attention";

const msSince = (date, now) => (date ? now.getTime() - new Date(date).getTime() : -1);

/**
 * Buổi đang chờ mentor của các lộ trình `active`, kèm mốc bắt đầu chờ (không ghi DB).
 * @returns {Promise<Array<{ session: object, path: object, kind: "outcome"|"supplementary", since: Date, maxedOut: boolean }>>}
 */
export async function findSessionsWaitingForMentor() {
  const paths = await LearningPath.find({ status: "active" }).select("candidateId mentorId status totalAmount").lean();
  if (!paths.length) return [];
  const pathById = new Map(paths.map((p) => [String(p._id), p]));
  const sessions = await LearningPathSession.find({ pathId: { $in: paths.map((p) => p._id) } }).lean();
  const byPath = new Map();
  for (const s of sessions) {
    const key = String(s.pathId);
    if (!byPath.has(key)) byPath.set(key, []);
    byPath.get(key).push(s);
  }

  const scheduled = sessions.filter((s) => s.status === "scheduled" && s.bookingId);
  const bookings = scheduled.length
    ? await Booking.find({ _id: { $in: scheduled.map((s) => s.bookingId) }, status: "completed" }).select("completedAt updatedAt").lean()
    : [];
  const completedAtById = new Map(bookings.map((b) => [String(b._id), b.completedAt ?? b.updatedAt]));

  const rows = [];
  for (const s of scheduled) {
    const since = completedAtById.get(String(s.bookingId));
    if (since) rows.push({ session: s, path: pathById.get(String(s.pathId)), kind: "outcome", since, maxedOut: false });
  }
  for (const [pathId, list] of byPath) {
    for (const s of list) {
      if (!needsSupplementarySession(list, s._id)) continue;
      rows.push({
        session: s,
        path: pathById.get(pathId),
        kind: "supplementary",
        since: s.doneAt ?? s.updatedAt,
        maxedOut: supplementaryCount(list) >= SUPPLEMENTARY_MAX_PER_PATH,
      });
    }
  }
  return rows;
}

async function remindMentor({ session, path, kind }, now) {
  const changed = await LearningPathSession.updateOne(
    { _id: session._id, mentorReminderSentAt: null },
    { $set: { mentorReminderSentAt: now } },
  );
  if (!changed.modifiedCount) return false;
  const mentor = await Mentor.findById(path.mentorId).select("userId").lean();
  if (!mentor?.userId) return true;
  await deliverNotification(mentor.userId, {
    type: "learning_path_reminder",
    title: kind === "outcome" ? `Ghi kết quả buổi ${session.order}` : `Đề xuất buổi bổ sung cho buổi ${session.order}`,
    body: kind === "outcome"
      ? `Buổi "${session.title}" đã kết thúc nhưng chưa có kết quả. Mentee chưa đặt được buổi tiếp theo tới khi bạn ghi đạt / chưa đạt.`
      : `Buổi "${session.title}" chưa đạt sau lần học lại. Đề xuất buổi bổ sung để mentee học tiếp.`,
    mentorPrefKey: "booking_request",
    metadata: { learningPathId: path._id, learningPathSessionId: session._id, actionUrl: `/mentor/learning-paths/${path._id}/edit` },
  }).catch(() => {});
  return true;
}

async function escalateToAdmins({ session, path, kind, maxedOut }, now) {
  const changed = await LearningPathSession.updateOne(
    { _id: session._id, adminEscalatedAt: null },
    { $set: { adminEscalatedAt: now } },
  );
  if (!changed.modifiedCount) return false;
  const body = kind === "outcome"
    ? `Mentor chưa ghi kết quả buổi ${session.order} sau 3 ngày; mentee không đặt được buổi tiếp theo.`
    : maxedOut
      ? `Buổi ${session.order} vẫn chưa đạt sau ${SUPPLEMENTARY_MAX_PER_PATH} buổi bổ sung; mentor không đề xuất thêm được. Cần Admin quyết định (hủy lộ trình và hoàn phần chưa học).`
      : `Mentor chưa đề xuất buổi bổ sung cho buổi ${session.order} sau 3 ngày; mentee không học tiếp được.`;
  await notifyActiveAdmins({
    type: "system",
    title: "Lộ trình đang kẹt ở bước của mentor",
    body,
    metadata: { learningPathId: path._id, actionUrl: ADMIN_LP_ATTENTION_URL },
  }).catch(() => {});
  return true;
}

export async function sweepLearningPathFollowUps(now = new Date()) {
  const result = { reminded: 0, escalated: 0 };
  for (const row of await findSessionsWaitingForMentor()) {
    const age = msSince(row.since, now);
    if (age < 0) continue;
    // Hết lượt buổi bổ sung: nhắc mentor vô ích, báo Admin ngay.
    if (row.maxedOut) {
      if (!row.session.adminEscalatedAt && await escalateToAdmins(row, now)) result.escalated++;
      continue;
    }
    if (age >= FOLLOW_UP_ESCALATE_AFTER_MS && !row.session.adminEscalatedAt) {
      if (await escalateToAdmins(row, now)) result.escalated++;
    } else if (age >= FOLLOW_UP_REMIND_AFTER_MS && !row.session.mentorReminderSentAt) {
      if (await remindMentor(row, now)) result.reminded++;
    }
  }
  return result;
}
