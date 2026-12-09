import mongoose from "mongoose";
import { isValidCompetencyKey } from "../services/competencyFramework.js";
import { isValidRoleCategory } from "../services/roleCategories.js";

const { Schema } = mongoose;

export const ROLE_SKILL_LEVELS = ["fresher"];
export const ROLE_SKILL_PROFILE_STATUSES = ["active", "archived"];

/**
 * Hồ sơ kỹ năng của một vai trò ở một cấp (IV-01, GĐ 8). Capstone chỉ có cấp `fresher`.
 *
 * - `skills[]`: kỹ năng kỹ thuật của vai trò (key của `Skill` loại `technical`), `weight` tổng bằng 1,
 *   `isCore` là kỹ năng lõi (plan builder ưu tiên khi không có JD).
 * - `priorityCompetencies[]`: năng lực SHRM/DDI ưu tiên cho phần hành vi, theo thứ tự ưu tiên (key LP-01).
 * - `salaryBands` (triệu đồng/tháng, quyết định IV-00 thay Q2): mức lương `s` dưới `basicMax` → `basic`;
 *   từ `basicMax` tới `standardMax` → `standard`; trên `standardMax` tới `advancedMax` → `advanced`;
 *   trên `advancedMax` là ngoài phạm vi fresher, vẫn dùng `advanced` kèm thông báo.
 * - Mỗi `{roleCategory, level}` một bản. Đồng bộ từ `data/interview/fresher/roles.json`
 *   bằng `npm run db:sync-interview-skills`.
 */
const profileSkillSchema = new Schema(
  {
    skillKey: { type: String, required: true, trim: true },
    weight: { type: Number, required: true, min: 0, max: 1 },
    isCore: { type: Boolean, default: false },
  },
  { _id: false },
);

const salaryBandsSchema = new Schema(
  {
    basicMax: { type: Number, required: true, min: 0 },
    standardMax: { type: Number, required: true, min: 0 },
    advancedMax: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const roleSkillProfileSchema = new Schema(
  {
    roleCategory: { type: String, required: true, trim: true },
    level: { type: String, enum: ROLE_SKILL_LEVELS, required: true, default: "fresher" },
    skills: { type: [profileSkillSchema], default: [] },
    priorityCompetencies: { type: [{ type: String, trim: true }], default: [] },
    salaryBands: { type: salaryBandsSchema, required: true },
    status: { type: String, enum: ROLE_SKILL_PROFILE_STATUSES, default: "active" },
  },
  { collection: "role_skill_profiles", timestamps: true },
);

roleSkillProfileSchema.index({ roleCategory: 1, level: 1 }, { unique: true });

roleSkillProfileSchema.pre("validate", function checkProfile() {
  if (this.roleCategory && !isValidRoleCategory(this.roleCategory)) {
    this.invalidate("roleCategory", `Nhóm vị trí "${this.roleCategory}" không hợp lệ.`);
  }
  for (const key of this.priorityCompetencies ?? []) {
    if (!isValidCompetencyKey(key)) this.invalidate("priorityCompetencies", `Năng lực "${key}" không có trong bộ tiêu chí LP-01.`);
  }
  const keys = (this.skills ?? []).map((s) => s.skillKey);
  if (new Set(keys).size !== keys.length) this.invalidate("skills", "Một kỹ năng chỉ được khai báo một lần trong vai trò.");
  const b = this.salaryBands;
  if (b && !(b.basicMax < b.standardMax && b.standardMax < b.advancedMax)) {
    this.invalidate("salaryBands", "Mốc lương phải tăng dần: basicMax < standardMax < advancedMax.");
  }
});

export const RoleSkillProfile =
  mongoose.models.RoleSkillProfile || mongoose.model("RoleSkillProfile", roleSkillProfileSchema);
