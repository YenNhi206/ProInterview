/**
 * Quy tắc mật khẩu dùng chung cho mọi luồng đặt mật khẩu (đăng ký, đặt lại, đổi, nhận lời mời công ty).
 *
 * - Mật khẩu luôn được trim trước khi hash và trước khi so sánh (loginUser trim), nếu không người đặt
 *   mật khẩu có khoảng trắng đầu/cuối sẽ không đăng nhập được.
 * - bcrypt chỉ dùng 72 byte đầu, nên chặn mật khẩu dài hơn 72 byte (UTF-8).
 */
export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_BYTES = 72;

/** Lỗi độ dài mật khẩu (đã trim) hoặc null. `label`: "Mật khẩu" / "Mật khẩu mới". */
export function passwordLengthError(password, label = "Mật khẩu") {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `${label} cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return `${label} dài tối đa ${MAX_PASSWORD_BYTES} byte (khoảng ${MAX_PASSWORD_BYTES} ký tự không dấu).`;
  }
  return null;
}
