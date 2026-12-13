import { QuestionBank } from "../models/QuestionBank.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { logger } from "../config/logger.js";

/** Số buổi gần nhất giữ trong `QuestionBank.sampleSessionIds` (moderator xem câu trả lời mẫu). */
export const SAMPLE_SESSION_LIMIT = 20;

/**
 * Ghi nhận câu ngân hàng đã được áp dụng vào một buổi phỏng vấn: `usageCount + 1`, `lastUsedAt`, thêm buổi
 * vào `sampleSessionIds`. Gọi sau khi tạo buổi theo kịch bản (IV-08). Lỗi chỉ ghi log, không chặn tạo buổi.
 * @param {{ _id: any, createdAt?: Date, questions?: { questionBankId?: any }[] }} session
 */
export async function recordQuestionUsage(session) {
  const ids = [...new Set((session?.questions ?? []).map((q) => q.questionBankId).filter(Boolean).map(String))];
  if (!ids.length) return { updated: 0 };
  const at = session.createdAt ?? new Date();
  try {
    const res = await QuestionBank.updateMany(
      { _id: { $in: ids } },
      {
        $inc: { usageCount: 1 },
        $max: { lastUsedAt: at },
        $push: { sampleSessionIds: { $each: [session._id], $slice: -SAMPLE_SESSION_LIMIT } },
      },
    );
    return { updated: res.modifiedCount };
  } catch (err) {
    logger.warn("question_usage_record_failed", { sessionId: String(session._id), error: err?.message });
    return { updated: 0 };
  }
}

/**
 * Gộp lại số lần áp dụng từ `InterviewSession.questions[].questionBankId` cho buổi tạo trước khi có
 * `recordQuestionUsage`. Chỉ tăng, không giảm: `usageCount` lấy số lớn hơn giữa số đã lưu và số đếm được,
 * `lastUsedAt` lấy ngày mới hơn, `sampleSessionIds` gộp và giữ 20 buổi mới nhất. Chạy lại được.
 * @returns {Promise<{ questions: number, changed: number, sessions: number }>}
 */
export async function backfillQuestionUsage({ dryRun = false, log = () => {} } = {}) {
  const rows = await InterviewSession.aggregate([
    { $match: { "questions.questionBankId": { $type: "objectId" } } },
    { $project: { createdAt: 1, ids: { $setUnion: [{ $ifNull: ["$questions.questionBankId", []] }, []] } } },
    { $unwind: "$ids" },
    { $match: { ids: { $type: "objectId" } } },
    { $sort: { createdAt: 1 } },
    { $group: { _id: "$ids", count: { $sum: 1 }, lastUsedAt: { $max: "$createdAt" }, sessionIds: { $push: "$_id" } } },
  ]);
  const sessions = new Set(rows.flatMap((r) => r.sessionIds.map(String))).size;
  const existing = new Map(
    (await QuestionBank.find({ _id: { $in: rows.map((r) => r._id) } }, { usageCount: 1, lastUsedAt: 1, sampleSessionIds: 1 }).lean()).map((q) => [
      String(q._id),
      q,
    ]),
  );

  const ops = [];
  for (const r of rows) {
    const q = existing.get(String(r._id));
    if (!q) continue;
    const usageCount = Math.max(q.usageCount ?? 0, r.count);
    const lastUsedAt = q.lastUsedAt && q.lastUsedAt > r.lastUsedAt ? q.lastUsedAt : r.lastUsedAt;
    const merged = [...new Set([...(q.sampleSessionIds ?? []).map(String), ...r.sessionIds.map(String)])];
    const byTime = new Map(r.sessionIds.map((id, i) => [String(id), i]));
    // Buổi đã lưu trước (không có trong lần đếm) đứng trước, buổi đếm được theo thứ tự thời gian.
    merged.sort((a, b) => (byTime.get(a) ?? -1) - (byTime.get(b) ?? -1));
    const sampleSessionIds = merged.slice(-SAMPLE_SESSION_LIMIT);
    const same =
      usageCount === (q.usageCount ?? 0) &&
      String(lastUsedAt) === String(q.lastUsedAt) &&
      sampleSessionIds.join() === (q.sampleSessionIds ?? []).map(String).join();
    if (same) continue;
    log(`  ${r._id}: dùng ${q.usageCount ?? 0} → ${usageCount}`);
    ops.push({ updateOne: { filter: { _id: r._id }, update: { $set: { usageCount, lastUsedAt, sampleSessionIds } } } });
  }
  if (!dryRun && ops.length) await QuestionBank.bulkWrite(ops, { ordered: false });
  return { questions: rows.length, changed: ops.length, sessions };
}
