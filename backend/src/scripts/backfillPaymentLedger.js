/**
 * Bù sổ giao dịch: booking và ghi danh khóa học đã thu tiền mà không có bản ghi `Payment`, nên không hiện ở
 * trang Giao dịch admin (`/admin/transactions` chỉ đọc `Payment`). Gặp ở dữ liệu cũ hoặc DB đã bị script seed
 * xóa `payments` mà giữ booking / ghi danh.
 *
 * Mỗi bản ghi thiếu sinh một `Payment` (`provider: transfer`) cùng số tiền, mốc trả, trạng thái hoàn tiền;
 * `providerResponse.backfilled = true`. Bỏ qua buổi 0đ, buổi lộ trình (đã trả qua Payment `learning_path`),
 * buổi đánh giá, và bản ghi đã có Payment. Chạy lại được.
 *
 *   npm run db:backfill-payment-ledger:dry   # đếm, không ghi
 *   npm run db:backfill-payment-ledger
 *
 * DB khác .env: đặt TARGET_MONGO_URI.
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";

/** paymentStatus của Booking / Enrollment → status của Payment. Chưa trả thì không bù. */
const STATUS_MAP = { paid: "success", refund_pending: "refund_pending", refunded: "refunded", partial_refund: "partial_refund" };
const PAID_STATUSES = Object.keys(STATUS_MAP);

/**
 * @param {{ Payment, Booking, Enrollment }} models
 * @returns {Promise<{ bookings: number, enrollments: number, created: number, rows: object[] }>}
 */
export async function backfillPaymentLedger({ Payment, Booking, Enrollment }, { dryRun = true } = {}) {
  const [bookings, enrollments] = await Promise.all([
    Booking.find({
      paymentStatus: { $in: PAID_STATUSES },
      totalAmount: { $gt: 0 },
      paymentMethod: { $ne: "learning_path" },
      sessionType: { $ne: "assessment" },
      learningPathSessionId: null,
    }).select("userId totalAmount paymentStatus paymentRef paidAt createdAt cancelRefundAmountVnd").lean(),
    Enrollment.find({ paymentStatus: { $in: PAID_STATUSES }, pricePaid: { $gt: 0 } })
      .select("userId pricePaid paymentStatus paymentRef paidAt createdAt refundAmount couponCode couponDiscountAmount").lean(),
  ]);
  const ids = [...bookings, ...enrollments].map((r) => r._id);
  const existing = new Set((await Payment.find({ referenceId: { $in: ids } }).distinct("referenceId")).map(String));
  const usedRefs = new Set((await Payment.find({ providerRef: { $in: [...bookings, ...enrollments].map((r) => r.paymentRef).filter(Boolean) } })
    .distinct("providerRef")));

  const rows = [];
  const push = (r, type, referenceModel, amount, refund) => {
    if (existing.has(String(r._id))) return;
    const ref = r.paymentRef && !usedRefs.has(r.paymentRef) ? r.paymentRef : undefined;
    if (ref) usedRefs.add(ref);
    rows.push({
      userId: r.userId,
      type,
      referenceModel,
      referenceId: r._id,
      amount,
      provider: "transfer",
      ...(ref ? { providerRef: ref } : {}),
      status: STATUS_MAP[r.paymentStatus],
      paidAt: r.paidAt ?? r.createdAt,
      ...(refund > 0 ? { refundAmount: refund } : {}),
      providerResponse: { channel: "bank_transfer", backfilled: true, backfilledAt: new Date().toISOString() },
      createdAt: r.createdAt,
    });
  };
  for (const b of bookings) push(b, "booking", "Booking", Math.round(Number(b.totalAmount)), Math.round(Number(b.cancelRefundAmountVnd) || 0));
  for (const e of enrollments) push(e, "course", "Enrollment", Math.round(Number(e.pricePaid)), Math.round(Number(e.refundAmount) || 0));

  if (!dryRun && rows.length) await Payment.insertMany(rows, { ordered: false });
  return {
    bookings: rows.filter((r) => r.type === "booking").length,
    enrollments: rows.filter((r) => r.type === "course").length,
    created: dryRun ? 0 : rows.length,
    rows,
  };
}

async function main() {
  // Nạp .env chỉ khi chạy từ dòng lệnh (test import file này không bị ghi đè biến môi trường).
  await import("../config/loadEnv.js");
  const uri = process.env.TARGET_MONGO_URI?.trim() || process.env.MONGO_URI;
  if (!uri) {
    console.error("Thiếu MONGO_URI (hoặc TARGET_MONGO_URI).");
    process.exit(1);
  }
  const dryRun = process.argv.includes("--dry-run");
  const host = uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];
  console.log(`[payment-ledger] kết nối tới: ${host}`);
  const { connectDatabase } = await import("../db/connect.js");
  await connectDatabase(uri);
  const models = await import("../models/index.js");
  const r = await backfillPaymentLedger(models, { dryRun });
  for (const row of r.rows) {
    console.log(`  ${row.type} ${row.referenceId} ${row.amount.toLocaleString("vi-VN")}đ ${row.status} ${row.providerRef || "(không mã)"}`);
  }
  console.log(
    `[payment-ledger] thiếu sổ: ${r.bookings} booking, ${r.enrollments} ghi danh khóa học; ${dryRun ? "dry run, không ghi" : `đã tạo ${r.created} Payment`}.`,
  );
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (e) => {
    console.error(e?.message || e);
    try {
      await mongoose.disconnect();
    } catch {}
    process.exit(1);
  });
}
