import { QuestionBank, QUESTION_STAGES } from "../models/QuestionBank.js";
import { InterviewScript } from "../models/InterviewScript.js";
import { RoleSkillProfile } from "../models/RoleSkillProfile.js";
import { Skill } from "../models/Skill.js";
import { questionFitsRole } from "../utils/questionRolePool.js";

/** Field câu trả về cho tab "Theo kịch bản" (đủ để hiện dòng câu, không kèm lịch sử). */
const OVERVIEW_QUESTION_FIELDS =
  "text seedId stage questionType difficulty skillKeys competencyId roleCategory seniority status source scored " +
  "usageCount lastUsedAt flagCount createdAt review.at review.by";

/**
 * Ngân hàng câu chung của một vai trò, xếp theo kịch bản (tab "Theo kịch bản" trên `/moderator/questions`).
 *
 * - `script`: kịch bản đang dùng (`approved`); chưa có thì bản mới nhất (nháp / chờ duyệt) để moderator vẫn
 *   thấy câu xếp theo phần, kèm `scriptInUse: false`.
 * - `questions`: câu chung (`orgId: null`, có phần) thuộc pool của vai trò theo đúng điều kiện plan builder
 *   (`questionFitsRole`), mọi trạng thái. `servable` = câu sẽ được chọn vào buổi (đã duyệt, đúng cấp độ).
 *   Câu doanh nghiệp không nằm ở đây (duyệt ở `/moderator/company-questions`).
 * - `skills`: kỹ năng của hồ sơ vai trò theo thứ tự hồ sơ, kèm tên (gom câu kỹ thuật theo kỹ năng).
 */
export async function getRoleQuestionOverview({ roleCategory, level = "fresher" }) {
  const [approved, latest, profile] = await Promise.all([
    InterviewScript.findOne({ roleCategory, level, status: "approved" }).lean(),
    InterviewScript.findOne({ roleCategory, level, status: { $in: ["draft", "pending_review"] } }).sort({ version: -1 }).lean(),
    RoleSkillProfile.findOne({ roleCategory, level, status: "active" }).lean(),
  ]);
  const script = approved ?? latest ?? null;
  const profileKeys = new Set((profile?.skills ?? []).map((s) => s.skillKey));

  const candidates = await QuestionBank.find({ orgId: null, stage: { $ne: null }, roleCategory: { $in: [roleCategory, ""] } })
    .select(OVERVIEW_QUESTION_FIELDS)
    .populate("review.by", "name")
    .sort({ seedId: 1, createdAt: 1 })
    .lean();
  const questions = candidates
    .filter((q) => questionFitsRole(q, roleCategory, profileKeys))
    .map((q) => ({ ...q, servable: q.status === "approved" && q.seniority === level }));

  const skillDocs = profile ? await Skill.find({ key: { $in: [...profileKeys] } }, { key: 1, name: 1 }).lean() : [];
  const nameOf = new Map(skillDocs.map((s) => [s.key, s.name]));
  const skills = (profile?.skills ?? []).map((s) => ({
    skillKey: s.skillKey,
    name: nameOf.get(s.skillKey) ?? s.skillKey,
    isCore: Boolean(s.isCore),
    weight: s.weight ?? null,
  }));

  return {
    ok: true,
    roleCategory,
    level,
    scriptInUse: Boolean(approved),
    script: script
      ? {
          _id: script._id,
          title: script.title ?? "",
          version: script.version,
          status: script.status,
          approvedAt: script.approvedAt ?? null,
          updatedAt: script.updatedAt ?? null,
          stages: [...(script.stages ?? [])].sort((a, b) => a.order - b.order),
        }
      : null,
    hasProfile: Boolean(profile),
    skills,
    stageOrder: QUESTION_STAGES,
    questions,
  };
}
