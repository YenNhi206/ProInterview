/**
 * A-04: trang admin «Xác nhận chuyển khoản · Khóa học» (`GET /api/admin/payments/course-transfers?status=`).
 *
 * - Một dòng = một lần trả tiền: ghi danh mua lẻ, hoặc cả đơn giỏ hàng (nhiều khóa chung một mã PI).
 * - `pending`: đang chờ tiền (job dọn ghi danh / đơn quá hạn mỗi 20 phút, `expired` báo dòng đã quá hạn
 *   mà chưa bị dọn). `paid`: đã nhận, 300 lần trả mới nhất.
 * - Bỏ ghi danh mẫu của `seedMentorCoursesUIDemo.js` (`ui-mentor-courses-demo-…`) và `seedMentorCommissionSamples.js`
 *   (`COMMISSION_SAMPLE-…`): không có tiền thật.
 * - `confirmedVia` rỗng: dữ liệu cũ không ghi kênh, FE hiện «Đã thanh toán».
 * - Kênh xác nhận: webhook SePay gọi cùng hàm xác nhận với `force` và ghi chú «SePay webhook #…», nên
 *   không suy ra từ cờ `force`: ghi chú SePay → `sepay`; có người xác nhận hoặc ghi chú khác → `admin`.
 */
import mongoose from "mongoose";
import { isTransferPaymentExpired, resolvePaymentExpiresAt } from "../utils/transferPaymentExpiry.js";

export const COURSE_TRANSFER_FILTERS = Object.freeze(["pending", "paid"]);
const DEMO_REF = /^(ui-mentor-courses-demo|COMMISSION_SAMPLE)/i;
const SEPAY_NOTE = /^SePay webhook/i;
const PAID_LIMIT = 300;

export function confirmedViaOf({ note, confirmedBy, force }) {
  if (SEPAY_NOTE.test(String(note || ""))) return "sepay";
  if (confirmedBy || force || String(note || "").trim()) return "admin";
  return "";
}

function userOf(u) {
  return u && typeof u === "object" ? { id: String(u._id), name: u.name || "", email: u.email || "" } : null;
}

function itemOf(e) {
  const c = e.courseId && typeof e.courseId === "object" ? e.courseId : null;
  return {
    enrollmentId: String(e._id),
    courseId: c ? String(c._id) : String(e.courseId || ""),
    title: c?.title || "Khóa học",
    mentorName: c?.mentorId?.name || "",
    price: Math.round(Number(e.pricePaid) || 0),
  };
}

function singleRow(e, now) {
  const note = e.transferForceNote || "";
  return {
    id: String(e._id),
    kind: "single",
    orderRef: e.paymentRef || "",
    amount: Math.round(Number(e.pricePaid) || 0),
    items: [itemOf(e)],
    user: userOf(e.userId),
    status: e.paymentStatus === "paid" ? "paid" : "pending",
    createdAt: e.createdAt,
    paymentExpiresAt: resolvePaymentExpiresAt(e),
    expired: e.paymentStatus !== "paid" && isTransferPaymentExpired(e, now),
    submittedAt: e.transferSubmittedAt || null,
    paidAt: e.paidAt || e.transferConfirmedAt || null,
    confirmedVia: e.paymentStatus === "paid" ? confirmedViaOf({ note, confirmedBy: e.transferConfirmedBy, force: e.transferForceConfirm }) : "",
    note: SEPAY_NOTE.test(note) ? "" : note,
  };
}

function cartRow(order, enrollments, now) {
  const byId = new Map(enrollments.map((e) => [String(e._id), e]));
  const first = enrollments[0];
  const note = order.paymentNote || "";
  const paid = order.status === "paid" || Boolean(order.fulfilledAt);
  return {
    id: String(order._id),
    kind: "cart",
    orderRef: order.orderRef || "",
    amount: Math.round(Number(order.totalAmount) || 0),
    items: order.items.map((it) => {
      const e = byId.get(String(it.enrollmentId));
      return e ? itemOf(e) : { enrollmentId: String(it.enrollmentId), courseId: String(it.courseId), title: it.title, mentorName: "", price: it.price };
    }),
    couponCode: order.couponCode || "",
    user: userOf(first?.userId),
    status: paid ? "paid" : "pending",
    createdAt: order.createdAt,
    paymentExpiresAt: order.paymentExpiresAt || null,
    expired: !paid && (order.status === "expired" || (order.paymentExpiresAt && new Date(order.paymentExpiresAt) <= now)),
    submittedAt: enrollments.map((e) => e.transferSubmittedAt).filter(Boolean).sort().at(-1) || null,
    paidAt: order.paidAt || null,
    confirmedVia: paid ? confirmedViaOf({ note, confirmedBy: order.confirmedBy }) : "",
    note: SEPAY_NOTE.test(note) ? "" : note,
  };
}

async function rowsFor(status, now) {
  const Enrollment = mongoose.model("Enrollment");
  const CartOrder = mongoose.model("CartOrder");
  const query = { pricePaid: { $gt: 0 }, paymentMethod: "transfer", paymentStatus: status, paymentRef: { $not: DEMO_REF } };
  let cursor = Enrollment.find(query)
    .populate("userId", "name email")
    .populate({ path: "courseId", select: "title mentorId", populate: { path: "mentorId", select: "name" } })
    .sort(status === "paid" ? { paidAt: -1, _id: -1 } : { createdAt: -1, _id: -1 });
  if (status === "paid") cursor = cursor.limit(PAID_LIMIT * 3);
  const enrollments = await cursor.lean();

  const cartIds = [...new Set(enrollments.filter((e) => e.cartOrderId).map((e) => String(e.cartOrderId)))];
  const orders = cartIds.length ? await CartOrder.find({ _id: { $in: cartIds } }).lean() : [];
  const orderById = new Map(orders.map((o) => [String(o._id), o]));
  const grouped = new Map();
  const rows = [];
  for (const e of enrollments) {
    if (!e.cartOrderId) {
      rows.push(singleRow(e, now));
      continue;
    }
    const key = String(e.cartOrderId);
    if (!grouped.has(key)) {
      grouped.set(key, []);
      rows.push({ cartKey: key });
    }
    grouped.get(key).push(e);
  }
  const out = rows
    .map((r) => {
      if (!r.cartKey) return r;
      const order = orderById.get(r.cartKey);
      return order ? cartRow(order, grouped.get(r.cartKey), now) : singleRow(grouped.get(r.cartKey)[0], now);
    });
  return status === "paid" ? out.slice(0, PAID_LIMIT) : out;
}

export async function listCourseTransfersForAdmin({ status = "pending", now = new Date() } = {}) {
  const Enrollment = mongoose.model("Enrollment");
  const filter = COURSE_TRANSFER_FILTERS.includes(status) ? status : "pending";
  const base = { pricePaid: { $gt: 0 }, paymentMethod: "transfer", paymentRef: { $not: DEMO_REF } };
  const [payments, pending, paidAgg] = await Promise.all([
    rowsFor(filter, now),
    filter === "pending" ? null : rowsFor("pending", now),
    Enrollment.aggregate([
      { $match: { ...base, paymentStatus: "paid" } },
      { $group: { _id: { $ifNull: ["$cartOrderId", "$_id"] }, amount: { $sum: "$pricePaid" } } },
      { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$amount" } } },
    ]),
  ]);
  const open = filter === "pending" ? payments : pending;
  return {
    payments,
    stats: {
      pending: {
        count: open.length,
        amount: open.reduce((s, r) => s + r.amount, 0),
        submitted: open.filter((r) => r.submittedAt).length,
      },
      paid: { count: paidAgg[0]?.count || 0, amount: paidAgg[0]?.amount || 0 },
    },
  };
}
