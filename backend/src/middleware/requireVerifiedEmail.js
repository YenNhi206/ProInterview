/**
 * BR-01 (đề xuất al, N-01): chặn thanh toán và gửi yêu cầu mentor khi tài khoản chưa xác minh email.
 * Các tính năng khác không chặn (Cài đặt vẫn nhắc xác minh).
 *
 * - Dùng SAU `authJwt`.
 * - Tài khoản liên kết Google coi như đã xác minh (Google đã xác minh email; đăng nhập Google cũng ghi `isEmailVerified`).
 * - Server chưa cấu hình gửi mail (`MAIL_USER` / `MAIL_PASS`) thì không chặn: người dùng không có cách nào nhận link
 *   xác minh, chặn lúc đó là khóa luôn việc thanh toán.
 * - Lỗi 403 có `code: "email_not_verified"` để FE hiện nút gửi lại link xác minh.
 */
import { User } from "../models/User.js";
import { isMailConfigured } from "../services/emailService.js";

export const EMAIL_NOT_VERIFIED_CODE = "email_not_verified";

const MESSAGE = {
  payment: "Bạn cần xác minh email trước khi thanh toán. Mở link trong email xác minh, hoặc gửi lại link ở Cài đặt → Bảo mật & Thiết bị.",
  mentor_request: "Bạn cần xác minh email trước khi gửi yêu cầu mentor. Mở link trong email xác minh, hoặc gửi lại link ở Cài đặt → Bảo mật & Thiết bị.",
};

/** @returns {Promise<boolean>} true khi tài khoản được dùng tính năng cần email đã xác minh. */
export async function hasVerifiedEmail(userId) {
  if (!isMailConfigured()) return true;
  const user = await User.findById(userId).select("isEmailVerified googleId").lean();
  if (!user) return true; // để handler phía sau trả 404 / 401 như cũ
  return Boolean(user.isEmailVerified || user.googleId);
}

/** Lỗi 403 dùng chung cho middleware và chỗ kiểm tra trong controller (ghi danh khóa có phí). */
export function emailNotVerifiedBody(action = "payment") {
  return { success: false, code: EMAIL_NOT_VERIFIED_CODE, error: MESSAGE[action] ?? MESSAGE.payment };
}

/** @param {"payment" | "mentor_request"} action */
export function requireVerifiedEmail(action = "payment") {
  return async (req, res, next) => {
    try {
      if (await hasVerifiedEmail(req.userId)) return next();
      return res.status(403).json(emailNotVerifiedBody(action));
    } catch (error) {
      return next(error);
    }
  };
}
