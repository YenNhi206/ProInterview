/**
 * Danh mục cấu hình hệ thống Admin chỉnh được (IV-18). Thêm khóa mới: khai báo ở đây (nhóm, mặc định,
 * khoảng hợp lệ, nhãn tiếng Việt); `GET/PATCH /api/admin/settings` tự nhận.
 *
 * Nhóm `interview`: ngưỡng xử lý im lặng trong phòng phỏng vấn AI (`SPEC_AI_INTERVIEW_REVAMP.md` mục 6.3).
 * Ngưỡng chụp vào `InterviewSession.plan.silence` lúc tạo buổi: đổi ngưỡng chỉ áp dụng cho buổi tạo sau.
 */
export const SYSTEM_SETTINGS = Object.freeze({
  interview: Object.freeze({
    silenceCheckAfterSec: Object.freeze({
      default: 10,
      min: 5,
      max: 60,
      label: "Im lặng bao lâu thì hỏi \"Bạn có nghe rõ không?\" (giây)",
    }),
    repromptWaitSec: Object.freeze({
      default: 8,
      min: 5,
      max: 60,
      label: "Chờ sau mỗi câu nhắc trước khi nhắc tiếp (giây)",
    }),
    maxReprompts: Object.freeze({
      default: 2,
      min: 0,
      max: 3,
      label: "Số lần nhắc tối đa trước khi chuyển câu",
    }),
  }),
});

export const SYSTEM_SETTING_GROUPS = Object.keys(SYSTEM_SETTINGS);

/** Khóa lưu trong `SystemSetting.key`, ví dụ `interview.silenceCheckAfterSec`. */
export const settingKey = (group, name) => `${group}.${name}`;

/** Giá trị mặc định của một nhóm. */
export function defaultSettings(group) {
  return Object.fromEntries(Object.entries(SYSTEM_SETTINGS[group] ?? {}).map(([name, def]) => [name, def.default]));
}
