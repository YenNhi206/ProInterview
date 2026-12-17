import { Enrollment } from "../models/Enrollment.js";
import { CartOrder } from "../models/CartOrder.js";
import { Cart } from "../models/Cart.js";

/**
 * Điều kiện bắt buộc để mentor gỡ khóa học (status → "archived").
 * Khóa bán "truy cập trọn đời", nên:
 * - Chưa có học viên → mode "delete": gỡ hẳn khỏi marketplace.
 * - Đã có học viên  → mode "stop_selling": ẩn khỏi marketplace, không nhận mua mới,
 *   học viên cũ vẫn học tiếp (quyền học không phụ thuộc status khóa).
 * Trả về từng điều kiện để UI hiển thị checklist; canArchive = tất cả đều ok.
 */
export async function getCourseArchiveEligibility(course, now = new Date()) {
  const courseId = course._id;

  const [learners, pendingEnrollments, openOrders] = await Promise.all([
    Enrollment.countDocuments({ courseId, paymentStatus: "paid" }),
    Enrollment.countDocuments({ courseId, paymentStatus: "pending", paymentExpiresAt: { $gt: now } }),
    CartOrder.countDocuments({
      "items.courseId": courseId,
      status: { $in: ["preparing", "pending"] },
      paymentExpiresAt: { $gt: now },
    }),
  ]);
  const pendingPayments = Math.max(pendingEnrollments, openOrders);
  const inReview = course.status === "pending_review" || course.status === "pending_update";

  const checks = [
    {
      key: "not_archived",
      ok: course.status !== "archived",
      label: "Khóa học chưa bị gỡ trước đó",
      detail: course.status === "archived" ? "Khóa học đã được gỡ khỏi trang Khám phá." : "",
    },
    {
      key: "not_in_review",
      ok: !inReview,
      label: "Không có yêu cầu đang chờ admin duyệt",
      detail: inReview ? "Hãy đợi admin duyệt xong rồi mới gỡ." : "",
    },
    {
      key: "no_pending_payments",
      ok: pendingPayments === 0,
      label: "Không có giao dịch đang chờ thanh toán",
      detail:
        pendingPayments > 0
          ? `Có ${pendingPayments} giao dịch chưa hoàn tất. Hãy đợi giao dịch thanh toán xong hoặc hết hạn.`
          : "",
    },
  ];

  return {
    canArchive: checks.every((c) => c.ok),
    mode: learners > 0 ? "stop_selling" : "delete",
    learners,
    pendingPayments,
    checks,
  };
}

/** Gỡ khóa đã lưu trữ khỏi giỏ hàng của khách để không ai thanh toán được nữa. */
export async function removeArchivedCourseFromCarts(courseId) {
  await Cart.updateMany({ courseIds: courseId }, { $pull: { courseIds: courseId } });
}

/**
 * Platform Moderator gỡ khóa (vd. vi phạm nội dung): hủy mọi đơn đang chờ thanh toán có khóa này, kể cả mã CK còn
 * hạn — gỡ vi phạm không chờ 15 phút. Tiền về sau đó không khớp đơn nào (SePay `unmatched`) → Admin đối soát / hoàn.
 * Đơn giỏ hàng hủy cả đơn (một QR cho cả đơn), các khóa khác trả lại giỏ. Báo người mua.
 * Mentor tự gỡ thì không dùng hàm này: `getCourseArchiveEligibility` chặn khi còn giao dịch chờ.
 */
export async function voidPendingPurchasesForCourse(course) {
  const { Payment } = await import("../models/Payment.js");
  const { releaseCouponReservation } = await import("./couponService.js");
  const { deliverNotification } = await import("./notificationDeliveryService.js");
  const courseId = course._id;
  const title = course.title || "khóa học";
  const notice = (submitted) =>
    `Khóa "${title}" vừa bị gỡ khỏi nền tảng nên đơn chờ thanh toán của bạn đã bị hủy.` +
    (submitted ? " Bạn đã báo chuyển khoản: Admin sẽ đối soát và hoàn tiền." : " Nếu bạn đã chuyển tiền, vui lòng liên hệ hỗ trợ để được hoàn.");
  let orders = 0;
  let enrollments = 0;

  const openOrders = await CartOrder.find({ "items.courseId": courseId, status: { $in: ["preparing", "pending"] } }).lean();
  for (const o of openOrders) {
    const voided = await CartOrder.findOneAndUpdate(
      { _id: o._id, status: { $in: ["preparing", "pending"] } },
      { $set: { status: "expired", active: false } },
      { returnDocument: "after" },
    ).lean();
    if (!voided) continue;
    orders += 1;
    const enrollmentIds = (voided.items || []).map((i) => i.enrollmentId);
    const submitted = await Payment.exists({
      referenceId: { $in: enrollmentIds }, provider: "transfer", status: "pending", "providerResponse.submittedAt": { $exists: true, $ne: null },
    });
    if (voided.couponCode) await releaseCouponReservation(voided.couponCode, voided.userId, voided._id);
    await Payment.updateMany(
      { referenceId: { $in: enrollmentIds }, provider: "transfer", status: "pending" },
      { $set: { status: "cancelled", failureReason: "course_archived" } },
    );
    await Enrollment.deleteMany({ cartOrderId: voided._id, paymentStatus: "pending" });
    const others = (voided.items || []).map((i) => i.courseId).filter((id) => String(id) !== String(courseId));
    if (others.length) {
      await Cart.updateOne({ userId: voided.userId }, { $addToSet: { courseIds: { $each: others } } }, { upsert: true });
    }
    await deliverNotification(voided.userId, {
      type: "system",
      title: "Đơn hàng khóa học đã bị hủy",
      body: `${notice(Boolean(submitted))}${others.length ? " Các khóa còn lại đã được trả về giỏ hàng." : ""}`,
      metadata: { actionUrl: "/cart" },
    }).catch(() => {});
  }

  const singles = await Enrollment.find({ courseId, cartOrderId: null, paymentStatus: "pending" }).lean();
  for (const e of singles) {
    const removed = await Enrollment.deleteOne({ _id: e._id, paymentStatus: "pending" });
    if (removed.deletedCount !== 1) continue;
    enrollments += 1;
    const submitted = await Payment.exists({
      referenceId: e._id, provider: "transfer", status: "pending", "providerResponse.submittedAt": { $exists: true, $ne: null },
    });
    await Payment.updateMany(
      { referenceId: e._id, provider: "transfer", status: "pending" },
      { $set: { status: "cancelled", failureReason: "course_archived" } },
    );
    if (e.couponCode) await releaseCouponReservation(e.couponCode, e.userId, e._id);
    await deliverNotification(e.userId, {
      type: "system",
      title: "Đơn mua khóa học đã bị hủy",
      body: notice(Boolean(submitted) || Boolean(e.transferSubmittedAt)),
      metadata: { actionUrl: "/payment-history" },
    }).catch(() => {});
  }
  return { orders, enrollments };
}
