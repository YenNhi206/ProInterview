/**
 * IV-06: khớp CV/JD → kỹ năng của vai trò đã chọn, xếp ưu tiên A/B/C kèm bằng chứng (spec mục 3.3).
 *
 * - Chỉ khớp trong `RoleSkillProfile` của vai trò (alias trùng giữa vai trò như `express`, `rest`, `sql` ra đúng
 *   kỹ năng của vai trò, `utils/skillAliasMatcher.js`).
 * - A: có trong CV và JD (hoặc tin tuyển dụng); B: JD yêu cầu, CV không có; C: chỉ có trong CV.
 * - Không dùng bộ trích của `cv_jd_matching` (không trả vị trí, thiếu nhiều kỹ năng fresher — DECISIONS IV-00).
 * - Không gọi LLM, không gọi dịch vụ ngoài: chỉ regex trên chữ, chạy trong vài mili giây (NFR-01).
 */
import mongoose from "mongoose";
import { buildRoleAliasIndex, findSkillEvidence } from "../utils/skillAliasMatcher.js";
import { RoleSkillProfile } from "../models/RoleSkillProfile.js";
import { Skill } from "../models/Skill.js";
import { CVDocument } from "../models/CVDocument.js";
import { JobPost } from "../models/JobPost.js";

export const SKILL_PRIORITIES = ["A", "B", "C"];
export const PRIORITY_REASONS = {
  A: "Có trong CV và JD",
  B: "JD yêu cầu",
  C: "Có trong CV",
};
/** Số đoạn bằng chứng tối đa mỗi phía (CV, JD) cho một kỹ năng. */
export const MAX_EVIDENCE_PER_SIDE = 2;
const MAX_TEXT_CHARS = 50_000;

const isJdSide = (source) => source === "jd" || source === "job";

/**
 * Nguồn chữ của một CVDocument: kỹ năng, dự án (tên, mô tả, công nghệ), kinh nghiệm, tóm tắt.
 * @returns {{ source: "cv", field: string, text: string }[]}
 */
export function cvDocumentSources(cv) {
  const c = cv?.content ?? {};
  const out = [];
  const push = (field, text) => {
    const t = String(text ?? "").trim();
    if (t) out.push({ source: "cv", field, text: t });
  };
  push("skills", [...new Set([...(cv?.skills ?? []), ...(c.skills ?? [])])].join(", "));
  (c.projects ?? []).forEach((p, i) => {
    push(`projects[${i}]`, [p.name, p.role, p.description].filter(Boolean).join("\n"));
    push(`projects[${i}].technologies`, (p.technologies ?? []).join(", "));
  });
  (c.experiences ?? []).forEach((x, i) => {
    push(`experiences[${i}]`, [x.position, x.description, ...(x.bullets ?? [])].filter(Boolean).join("\n"));
  });
  push("summary", c.summary);
  return out;
}

/** Nguồn chữ của một JobPost: kỹ năng yêu cầu và mô tả. */
export function jobPostSources(job) {
  const out = [];
  const required = (job?.requiredSkills ?? []).join(", ").trim();
  if (required) out.push({ source: "job", field: "requiredSkills", text: required });
  const description = String(job?.description ?? "").trim();
  if (description) out.push({ source: "job", field: "description", text: description });
  return out;
}

/**
 * Hàm thuần: khớp các nguồn chữ với kỹ năng của vai trò.
 * @param {{ profile: { skills: { skillKey, weight, isCore }[] }, skills: object[],
 *   sources: { source: "cv"|"jd"|"job", field: string, text: string }[] }} input
 * @returns {{ matchedSkills: object[], hasJd: boolean }} `matchedSkills` sắp A → B → C, trong cùng nhóm theo
 *   trọng số giảm dần. Mỗi kỹ năng có `evidence[]` {source, field, text, matched}.
 */
export function matchCvJdSkills({ profile, skills, sources }) {
  const index = buildRoleAliasIndex(profile, skills);
  const weights = new Map((profile?.skills ?? []).map((s, order) => [s.skillKey, { ...s, order }]));
  const names = new Map((skills ?? []).map((s) => [s.key, s.name]));
  const hits = new Map();

  for (const src of sources ?? []) {
    const text = String(src.text ?? "").slice(0, MAX_TEXT_CHARS);
    for (const [skillKey, matches] of findSkillEvidence(text, index)) {
      const hit = hits.get(skillKey) ?? { cv: [], jd: [] };
      const side = isJdSide(src.source) ? hit.jd : hit.cv;
      for (const m of matches) {
        if (side.length >= MAX_EVIDENCE_PER_SIDE) break;
        if (side.some((x) => x.text === m.snippet)) continue;
        side.push({ source: src.source, field: src.field, text: m.snippet, matched: m.matched });
      }
      hits.set(skillKey, hit);
    }
  }

  const matchedSkills = [...hits.entries()].map(([skillKey, { cv, jd }]) => {
    const priority = cv.length && jd.length ? "A" : jd.length ? "B" : "C";
    const w = weights.get(skillKey);
    return {
      skillKey,
      name: names.get(skillKey) ?? skillKey,
      priority,
      reason: PRIORITY_REASONS[priority],
      sources: [...new Set([...cv, ...jd].map((e) => e.source))],
      weight: w?.weight ?? 0,
      isCore: Boolean(w?.isCore),
      evidence: [...cv, ...jd],
    };
  });
  matchedSkills.sort(
    (a, b) =>
      SKILL_PRIORITIES.indexOf(a.priority) - SKILL_PRIORITIES.indexOf(b.priority) ||
      b.weight - a.weight ||
      Number(b.isCore) - Number(a.isCore) ||
      (weights.get(a.skillKey)?.order ?? 0) - (weights.get(b.skillKey)?.order ?? 0),
  );
  return { matchedSkills, hasJd: (sources ?? []).some((s) => isJdSide(s.source)) };
}

/**
 * Khớp cho một buổi phỏng vấn: đọc hồ sơ vai trò, CV (CVDocument của chính ứng viên hoặc chữ CV dán vào),
 * JD (chữ dán vào hoặc tin tuyển dụng đang mở). Kết quả `{ ok, matchedSkills, hasJd }` hoặc lỗi tiếng Việt.
 */
export async function matchSkillsForInterview({ userId, roleCategory, level = "fresher", cvId, cvText, jdText, jobPostId }) {
  const profile = await RoleSkillProfile.findOne({ roleCategory, level, status: "active" }).lean();
  if (!profile) return { ok: false, status: 409, error: "Vai trò này chưa có hồ sơ kỹ năng cho phỏng vấn." };
  const skills = await Skill.find({ key: { $in: profile.skills.map((s) => s.skillKey) }, status: "active" }).lean();

  const sources = [];
  if (cvId) {
    if (!mongoose.isValidObjectId(cvId)) return { ok: false, status: 400, error: "cvId không hợp lệ." };
    const cv = await CVDocument.findOne({ _id: cvId, userId }).lean();
    if (!cv) return { ok: false, status: 404, error: "Không tìm thấy CV." };
    sources.push(...cvDocumentSources(cv));
  }
  if (cvText?.trim()) sources.push({ source: "cv", field: "text", text: cvText });
  if (jobPostId) {
    if (!mongoose.isValidObjectId(jobPostId)) return { ok: false, status: 400, error: "jobPostId không hợp lệ." };
    const job = await JobPost.findOne({ _id: jobPostId, status: "published" }).lean();
    if (!job) return { ok: false, status: 404, error: "Không tìm thấy tin tuyển dụng đang mở." };
    sources.push(...jobPostSources(job));
  }
  if (jdText?.trim()) sources.push({ source: "jd", field: "text", text: jdText });

  return { ok: true, ...matchCvJdSkills({ profile, skills, sources }) };
}
