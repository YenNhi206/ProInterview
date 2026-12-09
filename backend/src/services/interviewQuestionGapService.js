/**
 * IV-05: gom `plan.questionGaps` của các buổi phỏng vấn theo kịch bản (IV-07, IV-08) lên màn Platform
 * Moderator, để biết cần bổ sung câu cho kỹ năng / phần / độ khó nào.
 *
 * Mỗi nhóm = `{ roleCategory, stage, skillKey, difficulty, reason }`. `sessionCount` đếm buổi (một buổi
 * thiếu cùng chỗ nhiều lần chỉ tính 1), `occurrences` đếm số lần. `approvedQuestionCount` là số câu chung
 * đã duyệt hiện có cho đúng chỗ đó (để thấy chỗ nào đã được bổ sung sau lần thiếu cuối).
 */
import { InterviewSession } from "../models/InterviewSession.js";
import { QuestionBank } from "../models/QuestionBank.js";
import { Skill } from "../models/Skill.js";

export const DEFAULT_GAP_DAYS = 30;
const MAX_GROUPS = 200;

/** Điều kiện đếm câu chung đã duyệt cho một nhóm thiếu câu. */
function approvedFilterFor({ roleCategory, stage, skillKey, difficulty }) {
  const filter = { status: "approved", orgId: null, stage, roleCategory: { $in: [roleCategory, ""] } };
  if (skillKey) filter.skillKeys = skillKey;
  if (difficulty) filter.difficulty = difficulty;
  return filter;
}

/**
 * @param {{ days?: number, roleCategory?: string, now?: Date }} [opts]
 * @returns {Promise<{ ok: true, since: Date, days: number, sessionCount: number, gaps: object[] }>}
 */
export async function listQuestionGaps({ days = DEFAULT_GAP_DAYS, roleCategory, now = new Date() } = {}) {
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const match = { "plan.questionGaps.0": { $exists: true }, createdAt: { $gte: since } };
  if (roleCategory) match["plan.roleCategory"] = roleCategory;

  const [groups, sessionCount] = await Promise.all([
    InterviewSession.aggregate([
      { $match: match },
      { $unwind: "$plan.questionGaps" },
      {
        $group: {
          _id: {
            roleCategory: "$plan.roleCategory",
            stage: "$plan.questionGaps.stage",
            skillKey: { $ifNull: ["$plan.questionGaps.skillKey", null] },
            difficulty: { $ifNull: ["$plan.questionGaps.difficulty", null] },
            reason: "$plan.questionGaps.reason",
          },
          sessions: { $addToSet: "$_id" },
          occurrences: { $sum: 1 },
          lastSeenAt: { $max: "$createdAt" },
        },
      },
      {
        $project: {
          _id: 0,
          roleCategory: "$_id.roleCategory",
          stage: "$_id.stage",
          skillKey: "$_id.skillKey",
          difficulty: "$_id.difficulty",
          reason: "$_id.reason",
          sessionCount: { $size: "$sessions" },
          occurrences: 1,
          lastSeenAt: 1,
        },
      },
      { $sort: { sessionCount: -1, lastSeenAt: -1, roleCategory: 1, stage: 1 } },
      { $limit: MAX_GROUPS },
    ]),
    InterviewSession.countDocuments(match),
  ]);

  const skillKeys = [...new Set(groups.map((g) => g.skillKey).filter(Boolean))];
  const skills = skillKeys.length ? await Skill.find({ key: { $in: skillKeys } }, { _id: 0, key: 1, name: 1 }).lean() : [];
  const skillName = new Map(skills.map((s) => [s.key, s.name]));
  const counts = await Promise.all(groups.map((g) => QuestionBank.countDocuments(approvedFilterFor(g))));

  const gaps = groups.map((g, i) => ({
    ...g,
    skillName: g.skillKey ? skillName.get(g.skillKey) ?? g.skillKey : "",
    approvedQuestionCount: counts[i],
  }));
  return { ok: true, since, days, sessionCount, gaps };
}
