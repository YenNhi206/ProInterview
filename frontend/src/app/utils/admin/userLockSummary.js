import { planDisplayName } from "../plans/planQueue.js";
import { roleLabel } from "../auth/roleLabels.js";

/**
 * Hệ quả khi admin khóa tài khoản, để đọc trước khi bấm.
 * @param {object} user dòng của `GET /api/admin/users` (role, company, plan, planActive)
 * @param {object | null} impact `GET /api/admin/users/:id/impact` (asStudent …), có thể chưa tải xong
 * @returns {{ text: string, warn: boolean }[]}
 */
export function userLockConsequences(user, impact) {
  const lines = [{ text: "Đăng xuất khỏi mọi thiết bị, không đăng nhập lại được cho tới khi mở khóa.", warn: false }];
  if (user?.role === "company_moderator") {
    const name = user.company?.name || "công ty";
    lines.push({
      text: `${name} mất HR: gói luyện ngừng bán, gói đang chạy không có người xếp lịch. Mời HR mới ở trang Đối tác doanh nghiệp.`,
      warn: true,
    });
  }
  if (user?.role === "moderator") {
    lines.push({ text: `Hàng đợi kiểm duyệt không còn người xử lý (${roleLabel("moderator")} duy nhất).`, warn: true });
  }
  const s = impact?.asStudent;
  if (s?.unusedPaidBookings) {
    lines.push({
      text: `Còn ${s.unusedPaidBookings} buổi hẹn đã thanh toán chưa diễn ra: không tự hủy hay hoàn tiền, cố vấn vẫn chờ ở phòng họp.`,
      warn: true,
    });
  }
  if (s?.activeLearningPaths) {
    lines.push({
      text: `Đang có ${s.activeLearningPaths} lộ trình học (đang học hoặc chờ thanh toán): cố vấn không liên lạc được với học viên trong lúc khóa.`,
      warn: true,
    });
  }
  if (s?.heldPayments) lines.push({ text: `Còn ${s.heldPayments} khoản thanh toán đang chờ hoặc chờ hoàn.`, warn: true });
  if (s?.activeEnrollments) lines.push({ text: `Mất quyền vào ${s.activeEnrollments} khóa học đã mua trong lúc bị khóa.`, warn: false });
  if (user?.planActive) {
    lines.push({ text: `Gói ${planDisplayName(user.plan)} vẫn tính hạn trong lúc bị khóa (không hoàn).`, warn: false });
  }
  return lines;
}
