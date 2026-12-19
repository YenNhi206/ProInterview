import { User, toPublicUser } from "../models/User.js";
import { Mentor } from "../models/Mentor.js";
import { activateMentorCommissionPolicy } from "./mentorCommissionService.js";

/**
 * Role admin được phép gán cho user khác. Cố ý KHÔNG có `admin` — nâng quyền quản trị
 * phải làm thủ công ở DB, tránh một admin bị chiếm tài khoản tự nhân bản quyền.
 * Không có `company_moderator`: HR công ty chỉ vào qua lời mời của Admin (V4 A-02, CO-02) để có `companyId`
 * và đồng ý điều khoản rubric; gán role thẳng tạo tài khoản không thuộc công ty nào.
 */
export const ASSIGNABLE_ROLES = ["customer", "mentor", "moderator"];

/**
 * Admin đặt role cho user khác (không đụng tài khoản admin).
 * Bỏ qua mã mời mentor — dùng khi vận hành / duyệt tay.
 */
export async function setRoleByAdmin(adminId, targetUserId, newRole) {
  const r = typeof newRole === "string" ? newRole.trim().toLowerCase() : "";
  if (!ASSIGNABLE_ROLES.includes(r)) {
    return {
      ok: false,
      status: 400,
      error: `Chỉ được đặt role ${ASSIGNABLE_ROLES.map((x) => `\`${x}\``).join(", ")} (không đổi admin qua API này).`,
    };
  }

  if (String(adminId) === String(targetUserId)) {
    return {
      ok: false,
      status: 403,
      error: "Không đổi role chính mình qua endpoint quản trị này.",
    };
  }

  const target = await User.findById(targetUserId);
  if (!target) {
    return { ok: false, status: 404, error: "Không tìm thấy người dùng." };
  }
  if (target.role === "admin") {
    return {
      ok: false,
      status: 403,
      error: "Không thay đổi role tài khoản quản trị qua API này.",
    };
  }
  if (target.accountClosedAt) {
    return { ok: false, status: 409, error: "Tài khoản đã đóng vĩnh viễn." };
  }
  if (target.role === "company_moderator") {
    return {
      ok: false,
      status: 409,
      error: "Tài khoản HR công ty được quản lý ở trang Công ty (khóa tài khoản hoặc mời người khác), không đổi role ở đây.",
    };
  }

  // Cố vấn đang dạy: đổi role sẽ tắt hồ sơ cố vấn mà không hủy lịch, hoàn tiền hay xử lý lộ trình.
  // Khóa ở trang Cố vấn trước (giống khóa tài khoản ở trang Người dùng).
  if (target.role === "mentor" && r !== "mentor") {
    const m = await Mentor.findOne({ userId: target._id }).select("_id isVerified isActive status").lean();
    if (m && m.isVerified && m.isActive !== false && (m.status ?? "active") === "active") {
      return {
        ok: false,
        status: 409,
        error: "Tài khoản này là cố vấn đang hoạt động. Khóa ở trang Cố vấn trước để xử lý lịch hẹn, hoàn tiền và lộ trình đang học.",
        mentorId: String(m._id),
      };
    }
  }

  // Hệ thống chỉ có đúng 1 Platform Moderator (DECISIONS.md #15). Chặn ở đây (đường cấp role
  // duy nhất qua API); không dùng unique index vì seed/test vẫn tạo nhiều moderator trực tiếp.
  if (r === "moderator" && target.role !== "moderator") {
    const existing = await User.findOne({ role: "moderator", _id: { $ne: target._id } })
      .select("email")
      .lean();
    if (existing) {
      return {
        ok: false,
        status: 409,
        error: `Hệ thống chỉ có 1 Platform Moderator (hiện là ${existing.email}). Đổi role tài khoản đó trước khi cấp cho người khác.`,
      };
    }
  }

  const previousRole = target.role;
  target.role = r;
  await target.save();

  // Rời khỏi role mentor sang BẤT KỲ role nào khác → ngừng nhận booking.
  if (r !== "mentor" && previousRole === "mentor") {
    await Mentor.updateMany(
      { userId: target._id },
      { $set: { isActive: false, available: false } },
    ).catch(() => {});
  }
  if (r === "mentor" && previousRole !== "mentor") {
    await Mentor.updateMany(
      { userId: target._id },
      {
        $set: {
          isActive: true,
          available: true,
          isVerified: true,
          verifiedAt: new Date(),
          "adminReview.status": "approved",
          "adminReview.reason": "",
          "adminReview.reviewedAt": new Date(),
        },
      },
    ).catch(() => {});
    let mentorDoc = await Mentor.findOne({ userId: target._id }).select("_id").lean();
    if (!mentorDoc?._id) {
      // post-save hook may have failed; create mentor profile directly as fallback
      try {
        const { createMentorProfileForUser } = await import("./mentorProfileService.js");
        const created = await createMentorProfileForUser(target);
        if (created?._id) {
          await Mentor.updateOne(
            { _id: created._id },
            {
              $set: {
                isActive: true,
                available: true,
                isVerified: true,
                verifiedAt: new Date(),
                "adminReview.status": "approved",
                "adminReview.reason": "",
                "adminReview.reviewedAt": new Date(),
              },
            },
          ).catch(() => {});
          mentorDoc = { _id: created._id };
        }
      } catch {}
    }
    if (mentorDoc?._id) {
      await activateMentorCommissionPolicy(mentorDoc._id).catch(() => {});
    }
  }

  return { ok: true, user: toPublicUser(target) };
}
