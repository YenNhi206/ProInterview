/**
 * IV-07: plan builder — chọn câu cho một buổi phỏng vấn AI có cấu trúc (spec mục 5,
 * `INTERVIEW_SCRIPTS_FRESHER.md` mục 2.2 và 5). **Không gọi LLM, không sinh câu mới.**
 *
 * - `buildInterviewPlan`: hàm thuần, nhận `rng`; cùng đầu vào + cùng seed ra cùng kế hoạch.
 * - `planInterviewSession`: đọc kịch bản `approved`, hồ sơ vai trò, câu đã duyệt, lịch sử 3 buổi gần nhất,
 *   câu doanh nghiệp (JB-06) rồi gọi hàm thuần; kiểm lần cuối mọi câu còn `approved`.
 *
 * Không còn luật "ưu tiên câu đã có video" (quyết định IV-00, thay bằng warmup IV-19).
 */
import { QuestionBank } from "../models/QuestionBank.js";
import { RoleSkillProfile } from "../models/RoleSkillProfile.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { getApprovedScript } from "./interviewScriptService.js";
import { selectCompanyQuestionsForSession } from "./companyInterviewQuestionService.js";
import { SALARY_BANDS } from "../models/InterviewScript.js";
import { createSeededRng, newSeed, shuffleWith } from "../utils/seededRng.js";
import mongoose from "mongoose";
import { JobPost } from "../models/JobPost.js";
import { Skill } from "../models/Skill.js";
import { COMPETENCY_LIBRARY } from "./competencyFramework.js";
import { isValidRoleCategory } from "./roleCategories.js";
import { matchSkillsForInterview } from "./interviewSkillMatchingService.js";
import { transitionLineFor } from "../config/interviewPromptLines.js";

export const PLAN_TIERS = ["free", "pro"];
export const DIFFICULTY_ORDER = ["basic", "standard", "advanced"];
export const RECENT_SESSION_LIMIT = 3;
export const PLAN_VERSION = "iv07-v1";

const rankOf = (d) => DIFFICULTY_ORDER.indexOf(d);
const idOf = (q) => String(q._id);
const byStableKey = (a, b) => String(a.seedId ?? a._id).localeCompare(String(b.seedId ?? b._id));
const PRIORITY_ORDER = { A: 0, B: 1, C: 2 };

export const GAP_REASONS = {
  noQuestionForSkill: "Chưa có câu kỹ thuật đã duyệt cho kỹ năng này",
  difficultyFallback: "Thiếu câu đúng độ khó, đã dùng câu lệch một mức",
  stageShort: "Thiếu câu đã duyệt cho phần này",
  skillReused: "Không đủ kỹ năng khác nhau, phải hỏi lại kỹ năng đã hỏi",
};

/**
 * Mức lương mong muốn (triệu đồng/tháng) → khoảng lương theo `RoleSkillProfile.salaryBands`
 * (`INTERVIEW_SCRIPTS_FRESHER.md` mục 5): dưới `basicMax` → basic; tới `standardMax` → standard;
 * tới `advancedMax` → advanced; trên nữa → advanced kèm `outOfRange` (FE hiện thông báo ngoài phạm vi fresher).
 */
export function salaryBandFor(salaryBands, salary) {
  const s = Number(salary);
  if (!Number.isFinite(s) || s < 0) return null;
  if (s < salaryBands.basicMax) return { salaryBand: "basic", outOfRange: false };
  if (s <= salaryBands.standardMax) return { salaryBand: "standard", outOfRange: false };
  return { salaryBand: "advanced", outOfRange: s > salaryBands.advancedMax };
}

/** Mức lệch một bậc: lùi trước, rồi tiến (spec mục 5). */
function adjacentDifficulties(d) {
  const r = rankOf(d);
  return [DIFFICULTY_ORDER[r - 1], DIFFICULTY_ORDER[r + 1]].filter(Boolean);
}

/**
 * @typedef {object} PlanInput
 * @property {object} script InterviewScript `approved`
 * @property {object} profile RoleSkillProfile (skills[] {skillKey, weight, isCore}, priorityCompetencies[])
 * @property {"free"|"pro"} tier
 * @property {"basic"|"standard"|"advanced"} salaryBand
 * @property {object[]} [matchedSkills] kết quả IV-06 (skillKey, priority, reason, ...)
 * @property {object[]} questions câu ứng viên (chỉ câu `approved` được dùng)
 * @property {object[]} [companyItems] kết quả `selectCompanyQuestionsForSession` (JB-06)
 * @property {Iterable<string>} [recentQuestionIds] câu đã gặp trong 3 buổi gần nhất
 * @property {Iterable<string>} [recentCompetencyIds] năng lực phần hành vi đã gặp trong 3 buổi gần nhất
 * @property {() => number} rng
 */

/**
 * Hàm thuần: dựng kế hoạch buổi. Trả `{ questions, questionGaps, skillsToAsk }`; `questions` theo thứ tự hỏi,
 * mỗi câu có `questionBankId` của câu đã duyệt.
 * @param {PlanInput} input
 */
export function buildInterviewPlan({
  script,
  profile,
  tier,
  salaryBand,
  matchedSkills = [],
  questions = [],
  companyItems = [],
  recentQuestionIds = [],
  recentCompetencyIds = [],
  rng,
}) {
  const role = script.roleCategory;
  const profileSkills = new Map((profile?.skills ?? []).map((s, i) => [s.skillKey, { ...s, order: i }]));
  const recent = new Set([...recentQuestionIds].map(String));
  const recentComps = new Set(recentCompetencyIds);
  const chosen = new Set();
  const gaps = [];
  const items = [];

  // Câu dùng được: đã duyệt, có phần, đúng vai trò hoặc câu chung; mọi kỹ năng của câu thuộc hồ sơ vai trò
  // (câu Git dùng chung không vào buổi Tester).
  const pool = questions
    .filter(
      (q) =>
        q.status === "approved" &&
        q.stage &&
        (q.roleCategory === role || !q.roleCategory) &&
        (q.skillKeys ?? []).every((k) => profileSkills.has(k)),
    )
    .sort(byStableKey);
  const inStage = (stage) => pool.filter((q) => q.stage === stage && !chosen.has(idOf(q)));

  /**
   * Chọn trong các nhóm theo thứ tự ưu tiên: nhóm đầu tiên còn câu chưa gặp gần đây; không có thì nhóm đầu
   * tiên còn câu (chấp nhận câu đã gặp). `mode: "first"` lấy câu đầu theo thứ tự ổn định (OP-01 trước OP-02).
   */
  const pickFrom = (groups, mode = "random") => {
    for (const freshOnly of [true, false]) {
      for (const g of groups) {
        const items2 = g.items.filter((q) => !chosen.has(idOf(q)) && (!freshOnly || !recent.has(idOf(q))));
        if (!items2.length) continue;
        const q = mode === "first" ? items2[0] : shuffleWith(items2, rng)[0];
        return { q, group: g };
      }
    }
    return null;
  };

  const take = (stageDef, q, extra = {}) => {
    chosen.add(idOf(q));
    items.push({
      stage: stageDef.stage,
      questionBankId: q._id,
      seedId: q.seedId ?? null,
      text: q.text,
      questionType: q.questionType ?? null,
      difficulty: q.difficulty ?? null,
      skillKeys: q.skillKeys ?? [],
      competencyId: q.competencyId ?? "",
      scored: stageDef.scored !== false && q.scored !== false,
      scoreWeight: q.scoreWeight ?? 1,
      answerTimeSec: q.answerTimeSec ?? stageDef.answerTimeSec,
      source: "bank",
      ...extra,
    });
  };

  const count = (stageDef) => stageDef.questionCount?.[tier] ?? 0;
  const slotsOf = (stageDef) => {
    const rule = stageDef.difficultyRule?.[salaryBand];
    if (!rule) return [];
    return [...(rule.free ?? []), ...(tier === "pro" ? (rule.proExtra ?? []) : [])];
  };

  // Thứ tự kỹ năng: A → B → C theo IV-06, rồi kỹ năng còn lại của vai trò (lõi trước, trọng số cao trước).
  const matched = [...matchedSkills]
    .filter((m) => profileSkills.has(m.skillKey))
    .sort((a, b) => (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9));
  const matchedKeys = new Set(matched.map((m) => m.skillKey));
  const reasonOf = new Map(matched.map((m) => [m.skillKey, m.reason ?? ""]));
  const fallbackSkills = [...profileSkills.values()]
    .filter((s) => !matchedKeys.has(s.skillKey))
    .sort((a, b) => Number(b.isCore) - Number(a.isCore) || b.weight - a.weight || a.order - b.order)
    .map((s) => s.skillKey);
  const skillQueue = [...matched.map((m) => m.skillKey), ...fallbackSkills];

  const handlers = {
    technical(stageDef) {
      const techPool = inStage("technical");
      for (const m of matched) {
        if (!techPool.some((q) => q.skillKeys.includes(m.skillKey))) {
          gaps.push({ stage: "technical", skillKey: m.skillKey, difficulty: null, reason: GAP_REASONS.noQuestionForSkill });
        }
      }
      const usedSkills = new Set();
      const picked = [];
      for (const slot of slotsOf(stageDef)) {
        const groupsFor = (skills) =>
          skills.flatMap((skill) =>
            [slot.difficulty, ...adjacentDifficulties(slot.difficulty)].map((d) => ({
              skill,
              difficulty: d,
              items: techPool.filter((q) => q.skillKeys.includes(skill) && q.difficulty === d),
            })),
          );
        let hit = pickFrom(groupsFor(skillQueue.filter((s) => !usedSkills.has(s))));
        let reused = false;
        if (!hit) {
          hit = pickFrom(groupsFor(skillQueue));
          reused = Boolean(hit);
        }
        if (!hit) {
          gaps.push({ stage: "technical", skillKey: null, difficulty: slot.difficulty, reason: GAP_REASONS.stageShort });
          continue;
        }
        const { q, group } = hit;
        if (group.difficulty !== slot.difficulty) {
          gaps.push({ stage: "technical", skillKey: group.skill, difficulty: slot.difficulty, reason: GAP_REASONS.difficultyFallback });
        }
        if (reused) gaps.push({ stage: "technical", skillKey: group.skill, difficulty: slot.difficulty, reason: GAP_REASONS.skillReused });
        q.skillKeys.forEach((k) => usedSkills.add(k));
        chosen.add(idOf(q));
        picked.push({ q, skill: group.skill });
      }
      // Câu đầu dễ hơn hoặc bằng câu sau (mục 2.2).
      picked.sort((a, b) => rankOf(a.q.difficulty) - rankOf(b.q.difficulty));
      for (const { q, skill } of picked) {
        chosen.delete(idOf(q));
        take(stageDef, q, { skillKey: skill, reason: reasonOf.get(skill) || "Kỹ năng chính của vị trí" });
      }
    },

    behavioral(stageDef) {
      const comps = profile?.priorityCompetencies ?? [];
      const usedComps = new Set();
      const compRank = (c) => [usedComps.has(c) ? 2 : recentComps.has(c) ? 1 : 0, comps.includes(c) ? comps.indexOf(c) : 99];
      const cmp = (a, b) => {
        const [x1, y1] = compRank(a);
        const [x2, y2] = compRank(b);
        return x1 - x2 || y1 - y2;
      };
      for (const slot of slotsOf(stageDef)) {
        const types = slot.questionType ? [slot.questionType] : ["behavioral", "situational"];
        const behPool = inStage("behavioral");
        const groups = [];
        for (const d of [slot.difficulty, ...adjacentDifficulties(slot.difficulty)]) {
          for (const t of types) {
            const list = behPool.filter((q) => q.difficulty === d && q.questionType === t);
            const competencies = [...new Set(list.map((q) => q.competencyId))].sort(cmp);
            for (const c of competencies) groups.push({ difficulty: d, items: list.filter((q) => q.competencyId === c) });
          }
        }
        const hit = pickFrom(groups);
        if (!hit) {
          gaps.push({ stage: "behavioral", skillKey: null, difficulty: slot.difficulty, reason: GAP_REASONS.stageShort });
          continue;
        }
        if (hit.group.difficulty !== slot.difficulty) {
          gaps.push({ stage: "behavioral", skillKey: null, difficulty: slot.difficulty, reason: GAP_REASONS.difficultyFallback });
        }
        usedComps.add(hit.q.competencyId);
        take(stageDef, hit.q);
      }
    },

    cv_experience(stageDef) {
      // Câu CV chỉ hỏi kỹ năng có trong CV (A, C); không có thì câu CV chung (CV-GEN).
      const cvSkills = matched.filter((m) => m.priority === "A" || m.priority === "C").map((m) => m.skillKey);
      const cvPool = inStage("cv_experience");
      for (let i = 0; i < count(stageDef); i++) {
        const groups = [
          ...cvSkills.map((skill) => ({ skill, items: cvPool.filter((q) => q.skillKeys.includes(skill)) })),
          { skill: null, items: cvPool.filter((q) => (q.skillKeys ?? []).length === 0) },
        ];
        const hit = pickFrom(groups, "first");
        if (!hit) {
          gaps.push({ stage: "cv_experience", skillKey: null, difficulty: null, reason: GAP_REASONS.stageShort });
          continue;
        }
        take(stageDef, hit.q, hit.group.skill ? { skillKey: hit.group.skill, reason: reasonOf.get(hit.group.skill) } : {});
      }
    },

    company(stageDef) {
      for (const c of companyItems.slice(0, count(stageDef))) {
        items.push({
          stage: "company",
          questionBankId: c.question._id,
          seedId: null,
          text: c.question.text,
          questionType: null,
          difficulty: null,
          skillKeys: [],
          competencyId: c.question.competencyId ?? "",
          scored: stageDef.scored !== false,
          scoreWeight: 1,
          answerTimeSec: stageDef.answerTimeSec,
          source: "company",
          companyId: c.companyId,
          jobPostId: c.jobPostId,
          rubricId: c.rubricId,
        });
      }
    },
  };

  /** Mở đầu, kết thúc và phần không có luật riêng: câu đầu theo thứ tự ổn định, tránh câu đã gặp. */
  const generic = (stageDef) => {
    for (let i = 0; i < count(stageDef); i++) {
      const hit = pickFrom([{ items: inStage(stageDef.stage) }], "first");
      if (!hit) {
        gaps.push({ stage: stageDef.stage, skillKey: null, difficulty: null, reason: GAP_REASONS.stageShort });
        continue;
      }
      take(stageDef, hit.q);
    }
  };

  for (const stageDef of [...(script.stages ?? [])].sort((a, b) => a.order - b.order)) {
    const before = items.length;
    (handlers[stageDef.stage] ?? generic)(stageDef);
    // Lời dẫn chuyển phần gắn vào câu đầu của phần (phần không có câu thì bỏ lời dẫn).
    if (items.length > before) items[before].transitionLineKey = stageDef.transitionLineKey || "";
  }

  const askedSkills = new Set(items.filter((q) => q.stage === "technical" || q.stage === "cv_experience").map((q) => q.skillKey).filter(Boolean));
  const skillsToAsk = skillQueue
    .filter((k) => askedSkills.has(k))
    .map((k) => ({ skillKey: k, reason: reasonOf.get(k) || "Kỹ năng chính của vị trí" }));
  return { questions: items, questionGaps: gaps, skillsToAsk };
}

/**
 * Dựng kế hoạch cho một ứng viên (đọc DB). Kết quả `{ ok, plan, questions }` hoặc lỗi tiếng Việt.
 * @param {{ userId, roleCategory: string, level?: string, tier: "free"|"pro", salary?: number,
 *   salaryBand?: string, matchedSkills?: object[], jobPostId?: any, seed?: number, now?: Date }} input
 */
export async function planInterviewSession({
  userId,
  roleCategory,
  level = "fresher",
  tier,
  salary,
  salaryBand,
  matchedSkills = [],
  jobPostId = null,
  seed = newSeed(),
  now = new Date(),
}) {
  if (!PLAN_TIERS.includes(tier)) return { ok: false, status: 400, error: "Gói không hợp lệ." };
  const scriptRes = await getApprovedScript(roleCategory, level);
  if (!scriptRes.ok) return scriptRes;
  const script = scriptRes.script;
  const profile = await RoleSkillProfile.findOne({ roleCategory, level, status: "active" }).lean();
  if (!profile) return { ok: false, status: 409, error: "Vai trò này chưa có hồ sơ kỹ năng cho phỏng vấn." };

  let band = salaryBand;
  let outOfRange = false;
  if (!band) {
    const r = salaryBandFor(profile.salaryBands, salary);
    if (!r) return { ok: false, status: 400, error: "Mức lương mong muốn không hợp lệ." };
    ({ salaryBand: band, outOfRange } = r);
  }
  if (!SALARY_BANDS.includes(band)) return { ok: false, status: 400, error: "Khoảng lương không hợp lệ." };

  const rng = createSeededRng(seed);
  const [questions, recentSessions] = await Promise.all([
    QuestionBank.find({ status: "approved", orgId: null, stage: { $ne: null }, seniority: level, roleCategory: { $in: [roleCategory, ""] } })
      .select("text seedId stage questionType difficulty skillKeys competencyId roleCategory answerTimeSec scored scoreWeight status")
      .lean(),
    userId
      ? InterviewSession.find({ userId }).sort({ createdAt: -1 }).limit(RECENT_SESSION_LIMIT).select("questions.questionBankId").lean()
      : [],
  ]);
  const recentQuestionIds = new Set(recentSessions.flatMap((s) => (s.questions ?? []).map((q) => q.questionBankId).filter(Boolean).map(String)));
  const recentCompetencyIds = questions.filter((q) => q.stage === "behavioral" && recentQuestionIds.has(String(q._id))).map((q) => q.competencyId);

  const hasCompanyStage = (script.stages ?? []).some((s) => s.stage === "company" && (s.questionCount?.[tier] ?? 0) > 0);
  const companyItems = hasCompanyStage
    ? await selectCompanyQuestionsForSession({ jobPostId, roleCategoryKeys: [roleCategory], rng, now })
    : [];

  const built = buildInterviewPlan({
    script,
    profile,
    tier,
    salaryBand: band,
    matchedSkills,
    questions,
    companyItems,
    recentQuestionIds,
    recentCompetencyIds,
    rng,
  });

  // Kiểm lần cuối (spec mục 5 bước 6): mọi câu trong kế hoạch còn `approved` lúc tạo buổi.
  const ids = [...new Set(built.questions.map((q) => String(q.questionBankId)))];
  const stillApproved = await QuestionBank.countDocuments({ _id: { $in: ids }, status: "approved" });
  if (stillApproved !== ids.length) {
    return { ok: false, status: 409, error: "Có câu hỏi vừa bị gỡ duyệt, vui lòng tạo lại buổi phỏng vấn." };
  }

  return {
    ok: true,
    plan: {
      version: PLAN_VERSION,
      seed,
      scriptId: script._id,
      scriptVersion: script.version,
      roleCategory,
      level,
      tier,
      salary: salary ?? null,
      salaryBand: band,
      outOfRange,
      matchedSkills,
      skillsToAsk: built.skillsToAsk,
      questionGaps: built.questionGaps,
    },
    questions: built.questions,
  };
}

const LAYER_BY_STAGE = { technical: "theory", cv_experience: "project" };

/**
 * IV-08: câu của kế hoạch → `InterviewSession.questions[]`. Chụp lại chữ và cấu trúc câu lúc tạo buổi,
 * gắn lời dẫn chuyển phần (`config/interviewPromptLines.js`).
 */
export function toSessionQuestions(planQuestions) {
  return planQuestions.map((q, i) => {
    const base = {
      id: `q${i + 1}`,
      question: q.text,
      questionBankId: q.questionBankId,
      layer: LAYER_BY_STAGE[q.stage] ?? "behavior",
      seniority: "fresher",
      competencyId: q.competencyId ?? "",
      competencyName: q.competencyId ? (COMPETENCY_LIBRARY[q.competencyId]?.nameVi ?? "") : "",
      source: q.source === "company" ? "company" : "plan",
      stage: q.stage,
      questionType: q.questionType ?? null,
      difficulty: q.difficulty ?? null,
      skillKeys: q.skillKeys ?? [],
      skillKey: q.skillKey ?? null,
      skillReason: q.reason ?? "",
      scored: q.scored !== false,
      scoreWeight: q.scoreWeight ?? 1,
      answerTimeSec: q.answerTimeSec,
      transitionLineKey: q.transitionLineKey ?? "",
    };
    return { ...base, transitionLine: transitionLineFor(base, i) };
  });
}

/**
 * IV-08: từ dữ liệu ứng viên nhập ở màn cài đặt → kế hoạch buổi. Dùng chung cho xem trước (`/sessions/plan-preview`)
 * và tạo buổi; cùng `seed` thì xem trước và tạo buổi ra cùng bộ câu.
 * Job không còn mở thì bỏ qua job (như JB-06), không chặn buổi.
 */
export async function prepareInterviewSession({
  userId,
  tier,
  roleCategory,
  salary,
  salaryBand,
  cvId,
  cvText = "",
  jdText = "",
  jobPostId = null,
  seed,
  now = new Date(),
}) {
  if (!roleCategory || !isValidRoleCategory(roleCategory)) {
    return { ok: false, status: 400, error: "Vị trí phỏng vấn không hợp lệ." };
  }
  if (jobPostId && !mongoose.isValidObjectId(jobPostId)) {
    return { ok: false, status: 400, error: "Mã tin tuyển dụng không hợp lệ." };
  }
  if (seed !== undefined && seed !== null && !(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32)) {
    return { ok: false, status: 400, error: "Seed không hợp lệ." };
  }
  if (salary === null || salary === "") salary = undefined;
  if (salary !== undefined) salary = Number(salary);
  if (salary === undefined && !salaryBand) {
    return { ok: false, status: 400, error: "Vui lòng nhập mức lương mong muốn." };
  }
  const openJobId = jobPostId && (await JobPost.exists({ _id: jobPostId, status: "published" })) ? jobPostId : null;

  const match = await matchSkillsForInterview({ userId, roleCategory, cvId, cvText, jdText, jobPostId: openJobId });
  if (!match.ok) return match;
  const matchedSkills = match.matchedSkills.map(({ skillKey, name, priority, reason, sources, evidence }) => ({
    skillKey,
    name,
    priority,
    reason,
    sources,
    evidence,
  }));

  const planned = await planInterviewSession({
    userId,
    roleCategory,
    tier,
    salary,
    salaryBand,
    matchedSkills,
    jobPostId: openJobId,
    ...(seed !== undefined && seed !== null && { seed }),
    now,
  });
  if (!planned.ok) return planned;

  const keys = planned.plan.skillsToAsk.map((s) => s.skillKey);
  const names = new Map((await Skill.find({ key: { $in: keys } }).select("key name").lean()).map((s) => [s.key, s.name]));
  const plan = {
    ...planned.plan,
    hasJd: match.hasJd,
    jobPostId: openJobId,
    skillsToAsk: planned.plan.skillsToAsk.map((s) => ({ ...s, name: names.get(s.skillKey) ?? s.skillKey })),
  };
  const companyQuestions = planned.questions
    .filter((q) => q.source === "company")
    .map((q) => ({ questionId: q.questionBankId, companyId: q.companyId, jobPostId: q.jobPostId ?? null, rubricId: q.rubricId ?? null }));
  return { ok: true, plan, questions: toSessionQuestions(planned.questions), companyQuestions };
}
