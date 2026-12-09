import mongoose from "mongoose";
import { isValidCompetencyKey } from "../services/competencyFramework.js";
import { isValidRoleCategory } from "../services/roleCategories.js";

const { Schema } = mongoose;

export const SKILL_TYPES = ["technical", "competency"];
export const SKILL_STATUSES = ["active", "archived"];
export const SKILL_KEY_PATTERN = /^[a-z][a-z0-9_]*$/;

/**
 * Một kỹ năng dùng để gắn câu hỏi và khớp CV/JD trong phỏng vấn AI (IV-01, GĐ 8).
 *
 * - `technical`: kỹ năng chuyên môn (ví dụ `be_rest_api`), có `aliases[]` để khớp chữ trong CV/JD.
 * - `competency`: năng lực SHRM/DDI; `key` phải là key của bộ tiêu chí LP-01 (`config/competencies.json`).
 * - `aliases` lưu chữ thường, đã chuẩn hóa NFC. Cùng một alias có thể thuộc nhiều skill ở các vai trò khác nhau
 *   (`api`, `sql`, `rest`), nên khớp alias luôn làm trong phạm vi `RoleSkillProfile` của vai trò
 *   (`utils/skillAliasMatcher.js`), không tra toàn bảng.
 * - Đồng bộ từ `data/interview/fresher/skills.json` bằng `npm run db:sync-interview-skills`.
 */
const skillSchema = new Schema(
  {
    key: { type: String, required: true, trim: true, match: SKILL_KEY_PATTERN },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: SKILL_TYPES, required: true },
    aliases: { type: [{ type: String, trim: true, lowercase: true }], default: [] },
    roleCategories: { type: [{ type: String, trim: true }], default: [] },
    status: { type: String, enum: SKILL_STATUSES, default: "active" },
  },
  { collection: "skills", timestamps: true },
);

skillSchema.index({ key: 1 }, { unique: true });
skillSchema.index({ roleCategories: 1, status: 1 });

skillSchema.pre("validate", function checkSkillRefs() {
  if (this.type === "competency" && !isValidCompetencyKey(this.key)) {
    this.invalidate("key", `Năng lực "${this.key}" không có trong bộ tiêu chí LP-01.`);
  }
  for (const role of this.roleCategories ?? []) {
    if (!isValidRoleCategory(role)) this.invalidate("roleCategories", `Nhóm vị trí "${role}" không hợp lệ.`);
  }
  this.aliases = [...new Set((this.aliases ?? []).map((a) => a.normalize("NFC")).filter(Boolean))];
});

export const Skill = mongoose.models.Skill || mongoose.model("Skill", skillSchema);
