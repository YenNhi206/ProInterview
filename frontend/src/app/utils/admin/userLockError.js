import { toast } from "sonner";

/**
 * Lỗi khi admin khóa / mở người dùng. Người dùng là cố vấn đang hoạt động → server trả 409 kèm `mentorId`
 * (phải khóa ở trang Cố vấn để hủy lịch, hoàn tiền, xử lý lộ trình): hiện lỗi kèm nút mở trang Cố vấn.
 */
export function toastUserLockError(res, navigate, fallback) {
  const message = res?.error || fallback;
  if (res?.mentorId) {
    toast.error(message, {
      duration: 8000,
      action: { label: "Mở trang Cố vấn", onClick: () => navigate(`/admin/mentors/${res.mentorId}`) },
    });
  } else {
    toast.error(message);
  }
}
