/**
 * IV-18: đọc / ghi cấu hình hệ thống (`SystemSetting`) theo danh mục `config/systemSettings.js`.
 * Kết quả service `{ ok, status?, error?, ...data }`.
 */
import { SystemSetting } from "../models/SystemSetting.js";
import { SYSTEM_SETTINGS, SYSTEM_SETTING_GROUPS, defaultSettings, settingKey } from "../config/systemSettings.js";

/** Giá trị đã lưu hợp lệ thì dùng, ngược lại (khóa thiếu, giá trị lỗi) dùng mặc định. */
function coerce(def, stored) {
  return Number.isInteger(stored) && stored >= def.min && stored <= def.max ? stored : def.default;
}

/** Mọi nhóm cấu hình: `{ interview: { silenceCheckAfterSec, ... } }`. */
export async function getSystemSettings() {
  const docs = await SystemSetting.find({}, { _id: 0, key: 1, value: 1 }).lean();
  const stored = new Map(docs.map((d) => [d.key, d.value]));
  return Object.fromEntries(
    SYSTEM_SETTING_GROUPS.map((group) => [
      group,
      Object.fromEntries(
        Object.entries(SYSTEM_SETTINGS[group]).map(([name, def]) => [name, coerce(def, stored.get(settingKey(group, name)))]),
      ),
    ]),
  );
}

/** Ngưỡng xử lý im lặng cho buổi phỏng vấn mới (spec mục 6.3). DB lỗi thì dùng mặc định, không chặn tạo buổi. */
export async function getInterviewSilenceSettings() {
  try {
    return (await getSystemSettings()).interview;
  } catch {
    return defaultSettings("interview");
  }
}

/** Danh mục cho FE: nhãn, khoảng, mặc định của từng khóa. */
export function systemSettingsSchema() {
  return Object.fromEntries(
    SYSTEM_SETTING_GROUPS.map((group) => [
      group,
      Object.entries(SYSTEM_SETTINGS[group]).map(([name, def]) => ({ name, label: def.label, min: def.min, max: def.max, default: def.default })),
    ]),
  );
}

/** Lỗi của bản sửa (tiếng Việt); rỗng là hợp lệ. */
export function settingsPatchErrors(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return ["Dữ liệu cấu hình không hợp lệ."];
  const errors = [];
  let count = 0;
  for (const [group, values] of Object.entries(patch)) {
    // Chỉ khóa khai báo trong danh mục: `SYSTEM_SETTINGS.constructor`, `defs.toString` là thuộc tính có sẵn của object.
    const defs = Object.hasOwn(SYSTEM_SETTINGS, group) ? SYSTEM_SETTINGS[group] : null;
    if (!defs) {
      errors.push(`Nhóm cấu hình "${group}" không tồn tại.`);
      continue;
    }
    if (!values || typeof values !== "object" || Array.isArray(values)) {
      errors.push(`Nhóm "${group}" phải là object.`);
      continue;
    }
    for (const [name, value] of Object.entries(values)) {
      const def = Object.hasOwn(defs, name) ? defs[name] : null;
      count += 1;
      if (!def) errors.push(`Khóa "${group}.${name}" không tồn tại.`);
      else if (!Number.isInteger(value) || value < def.min || value > def.max) {
        errors.push(`"${def.label}" phải là số nguyên từ ${def.min} đến ${def.max}.`);
      }
    }
  }
  if (!errors.length && count === 0) errors.push("Chưa có giá trị nào để lưu.");
  return errors;
}

/** Ghi các khóa trong `patch` (`{ interview: { maxReprompts: 1 } }`); khóa không gửi giữ nguyên. */
export async function updateSystemSettings(patch, userId) {
  const errors = settingsPatchErrors(patch);
  if (errors.length) return { ok: false, status: 400, error: errors.join(" ") };
  const ops = Object.entries(patch).flatMap(([group, values]) =>
    Object.entries(values).map(([name, value]) => ({
      updateOne: {
        filter: { key: settingKey(group, name) },
        update: { $set: { value, updatedBy: userId ?? null } },
        upsert: true,
      },
    })),
  );
  await SystemSetting.bulkWrite(ops);
  return { ok: true, settings: await getSystemSettings() };
}
