import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * Cấu hình hệ thống do Admin chỉnh (IV-18). Mỗi khóa một bản ghi; khóa và khoảng giá trị hợp lệ khai báo
 * ở `config/systemSettings.js`, đọc / ghi qua `services/systemSettingsService.js` (không ghi thẳng model).
 * Khóa chưa có bản ghi thì dùng giá trị mặc định trong file config.
 */
const systemSettingSchema = new Schema(
  {
    key: { type: String, required: true, trim: true },
    value: { type: Schema.Types.Mixed, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { collection: "system_settings", timestamps: true },
);

systemSettingSchema.index({ key: 1 }, { unique: true });

export const SystemSetting = mongoose.models.SystemSetting || mongoose.model("SystemSetting", systemSettingSchema);
