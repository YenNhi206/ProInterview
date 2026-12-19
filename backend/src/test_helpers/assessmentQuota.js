/**
 * Trước 19/12/2026 (LP-06) mỗi ứng viên chỉ có 1 buổi 0đ chưa xong và 2 buổi 0đ trong 30 ngày; giới hạn đã bỏ.
 * Các test cũ vẫn gọi helper này trước khi dựng buổi 0đ mới; giữ lại vì nó cũng gỡ buổi 0đ còn mở của ứng viên,
 * tránh trùng giờ giữa các lộ trình dựng liên tiếp:
 * - buổi còn mở → `cancelled` (giữ nguyên buổi đã xong);
 * - lùi `createdAt` của mọi buổi 0đ ra ngoài cửa sổ 30 ngày.
 * Ghi thẳng qua driver vì Mongoose không cho `$set` `createdAt` khi bật `timestamps`.
 */
import mongoose from "mongoose";

const OPEN = ["pending", "confirmed", "in_progress", "rescheduled"];

export async function resetAssessmentQuota(userId) {
  const Booking = mongoose.model("Booking");
  const filter = { userId: new mongoose.Types.ObjectId(String(userId)), sessionType: "assessment" };
  await Booking.collection.updateMany({ ...filter, status: { $in: OPEN } }, { $set: { status: "cancelled", cancelledBy: "system" } });
  await Booking.collection.updateMany(filter, { $set: { createdAt: new Date(Date.now() - 31 * 86_400_000) } });
}
