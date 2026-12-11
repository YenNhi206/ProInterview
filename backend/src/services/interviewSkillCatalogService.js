/**
 * IV-01: dữ liệu Skill và RoleSkillProfile cho phỏng vấn AI fresher.
 *
 * Nguồn: `data/interview/fresher/skills.json`, `roles.json`, `competencyMap.json` (chép từ
 * `docs/plan/INTERVIEW_SCRIPTS_FRESHER.md`). Đồng bộ vào DB bằng `npm run db:sync-interview-skills`
 * (chạy lại nhiều lần không tạo bản trùng; file dữ liệu là nguồn đúng, bản trong DB bị ghi đè theo file).
 */
import { readFileSync } from "node:fs";
import { Skill, SKILL_KEY_PATTERN, SKILL_TYPES } from "../models/Skill.js";
import { RoleSkillProfile } from "../models/RoleSkillProfile.js";
import { isValidCompetencyKey } from "./competencyFramework.js";
import { isValidRoleCategory } from "./roleCategories.js";

const DATA_DIR = new URL("../data/interview/fresher/", import.meta.url);
const readJson = (name, dir = DATA_DIR) => JSON.parse(readFileSync(new URL(name, dir), "utf8"));

export const MIN_TECHNICAL_SKILLS_PER_ROLE = 6;
export const MIN_COMPETENCIES_PER_ROLE = 3;

export function loadFresherSkillData(dir = DATA_DIR) {
  return {
    skills: readJson("skills.json", dir).skills,
    roles: readJson("roles.json", dir).roles,
    competencyMap: readJson("competencyMap.json", dir).map,
  };
}

/** CV mẫu có nhãn (`cv_samples/labels.json`) kèm nội dung văn bản. */
export function loadCvSamples(dir = DATA_DIR) {
  const sampleDir = new URL("cv_samples/", dir);
  return readJson("labels.json", sampleDir).samples.map((s) => ({
    ...s,
    text: readFileSync(new URL(s.file, sampleDir), "utf8"),
  }));
}

/** Đổi key năng lực của kịch bản sang key LP-01 (quyết định IV-00). Key đã là LP-01 thì giữ. */
export function toLp01CompetencyKey(key, competencyMap) {
  return competencyMap?.[key] ?? key;
}

/** Bản ghi Skill sẽ ghi vào DB: gộp `aliases` và `extraAliases` (chỉ file dữ liệu tách hai nhóm để dễ rà). */
export function toSkillDocs(skills) {
  return skills.map((s) => ({
    key: s.key,
    name: s.name,
    type: s.type,
    aliases: [...new Set([...(s.aliases ?? []), ...(s.extraAliases ?? [])].map((a) => a.normalize("NFC").toLowerCase().trim()))],
    roleCategories: s.roleCategories ?? [],
    status: s.status ?? "active",
  }));
}

export function toProfileDocs(roles, competencyMap) {
  return roles.map((r) => ({
    roleCategory: r.roleCategory,
    level: r.level ?? "fresher",
    skills: r.skills.map(({ skillKey, weight, isCore }) => ({ skillKey, weight, isCore: Boolean(isCore) })),
    priorityCompetencies: [...new Set(r.priorityCompetencies.map((k) => toLp01CompetencyKey(k, competencyMap)))],
    salaryBands: { ...r.salaryBands },
    status: r.status ?? "active",
  }));
}

/**
 * Kiểm dữ liệu trước khi ghi. Trả danh sách lỗi tiếng Việt (rỗng = hợp lệ).
 * Luật: key skill duy nhất, đúng mẫu; vai trò và năng lực có trong config; mỗi vai trò ≥ 6 skill kỹ thuật thuộc
 * vai trò đó, tổng trọng số = 1, ≥ 3 năng lực LP-01 có bản ghi Skill loại `competency`; mốc lương tăng dần.
 */
export function validateFresherSkillData({ skills, roles, competencyMap }) {
  const errors = [];
  const byKey = new Map();
  for (const s of skills) {
    if (!SKILL_KEY_PATTERN.test(s.key ?? "")) errors.push(`Skill key "${s.key}" sai mẫu.`);
    if (byKey.has(s.key)) errors.push(`Skill key "${s.key}" bị trùng.`);
    byKey.set(s.key, s);
    if (!SKILL_TYPES.includes(s.type)) errors.push(`Skill "${s.key}": loại "${s.type}" không hợp lệ.`);
    if (s.type === "competency" && !isValidCompetencyKey(s.key)) errors.push(`Skill "${s.key}": không có trong bộ tiêu chí LP-01.`);
    if (s.type === "technical" && ![...(s.aliases ?? []), ...(s.extraAliases ?? [])].length) errors.push(`Skill "${s.key}": chưa có alias.`);
    for (const r of s.roleCategories ?? []) if (!isValidRoleCategory(r)) errors.push(`Skill "${s.key}": nhóm vị trí "${r}" không hợp lệ.`);
  }
  for (const [from, to] of Object.entries(competencyMap ?? {})) {
    if (!isValidCompetencyKey(to)) errors.push(`Ánh xạ năng lực "${from}" → "${to}": "${to}" không có trong LP-01.`);
  }

  const seenRoles = new Set();
  for (const r of roles) {
    const label = `Vai trò "${r.roleCategory}"`;
    if (!isValidRoleCategory(r.roleCategory)) errors.push(`${label}: không có trong config/roleCategories.json.`);
    const roleKey = `${r.roleCategory}:${r.level ?? "fresher"}`;
    if (seenRoles.has(roleKey)) errors.push(`${label}: khai báo hai lần.`);
    seenRoles.add(roleKey);

    const technical = r.skills.filter((ps) => byKey.get(ps.skillKey)?.type === "technical");
    for (const ps of r.skills) {
      const skill = byKey.get(ps.skillKey);
      if (!skill) errors.push(`${label}: skill "${ps.skillKey}" chưa khai báo trong skills.json.`);
      else if (skill.type !== "technical") errors.push(`${label}: "${ps.skillKey}" không phải skill kỹ thuật.`);
      else if (!(skill.roleCategories ?? []).includes(r.roleCategory)) errors.push(`${label}: skill "${ps.skillKey}" thiếu vai trò này trong roleCategories.`);
    }
    if (technical.length < MIN_TECHNICAL_SKILLS_PER_ROLE) errors.push(`${label}: chỉ có ${technical.length} skill kỹ thuật (cần ≥ ${MIN_TECHNICAL_SKILLS_PER_ROLE}).`);
    const totalWeight = r.skills.reduce((sum, ps) => sum + ps.weight, 0);
    if (Math.abs(totalWeight - 1) > 1e-6) errors.push(`${label}: tổng trọng số ${totalWeight.toFixed(2)} (cần = 1).`);

    const competencies = [...new Set(r.priorityCompetencies.map((k) => toLp01CompetencyKey(k, competencyMap)))];
    if (competencies.length < MIN_COMPETENCIES_PER_ROLE) errors.push(`${label}: chỉ có ${competencies.length} năng lực (cần ≥ ${MIN_COMPETENCIES_PER_ROLE}).`);
    for (const c of competencies) {
      if (!isValidCompetencyKey(c)) errors.push(`${label}: năng lực "${c}" không có trong LP-01.`);
      const skill = byKey.get(c);
      if (!skill || skill.type !== "competency") errors.push(`${label}: năng lực "${c}" chưa có Skill loại competency.`);
      else if (!(skill.roleCategories ?? []).includes(r.roleCategory)) errors.push(`${label}: Skill năng lực "${c}" thiếu vai trò này trong roleCategories.`);
    }

    const b = r.salaryBands ?? {};
    if (!(b.basicMax < b.standardMax && b.standardMax < b.advancedMax)) errors.push(`${label}: mốc lương phải tăng dần.`);
  }
  return errors;
}

/**
 * Ghi Skill và RoleSkillProfile theo file dữ liệu (upsert theo `key` và `{roleCategory, level}`).
 * Bản trong DB không có trong file thì giữ nguyên, chỉ báo trong `untracked`.
 */
export async function syncFresherSkills({ dryRun = false, log = console.log, data = loadFresherSkillData() } = {}) {
  const errors = validateFresherSkillData(data);
  if (errors.length) {
    const err = new Error(`Dữ liệu kỹ năng fresher không hợp lệ:\n- ${errors.join("\n- ")}`);
    err.validationErrors = errors;
    throw err;
  }
  if (!dryRun) await Promise.all([Skill.init(), RoleSkillProfile.init()]);

  const summary = { skillsCreated: [], skillsUpdated: [], profilesCreated: [], profilesUpdated: [], untracked: [] };
  const skillDocs = toSkillDocs(data.skills);
  for (const doc of skillDocs) {
    const existing = await Skill.findOne({ key: doc.key }).lean();
    (existing ? summary.skillsUpdated : summary.skillsCreated).push(doc.key);
    if (!dryRun) {
      // Đi qua validate của model (kiểm key LP-01, nhóm vị trí) trước khi ghi.
      await new Skill(doc).validate();
      await Skill.updateOne({ key: doc.key }, { $set: doc }, { upsert: true, runValidators: true });
    }
  }

  for (const doc of toProfileDocs(data.roles, data.competencyMap)) {
    const filter = { roleCategory: doc.roleCategory, level: doc.level };
    const existing = await RoleSkillProfile.findOne(filter).lean();
    (existing ? summary.profilesUpdated : summary.profilesCreated).push(`${doc.roleCategory}:${doc.level}`);
    if (!dryRun) {
      await new RoleSkillProfile(doc).validate();
      await RoleSkillProfile.updateOne(filter, { $set: doc }, { upsert: true, runValidators: true });
    }
  }

  const fileKeys = new Set(skillDocs.map((d) => d.key));
  summary.untracked = (await Skill.find({}, { key: 1 }).lean()).map((s) => s.key).filter((k) => !fileKeys.has(k));
  log(
    `[InterviewSkills] skill: tạo ${summary.skillsCreated.length}, cập nhật ${summary.skillsUpdated.length}; ` +
      `hồ sơ vai trò: tạo ${summary.profilesCreated.length}, cập nhật ${summary.profilesUpdated.length}` +
      (summary.untracked.length ? `; skill trong DB không có trong file (giữ nguyên): ${summary.untracked.join(", ")}` : ""),
  );
  return summary;
}
