/** Script bù sổ giao dịch: booking / ghi danh đã thu tiền mà thiếu Payment thì tạo Payment; chạy lại không trùng. */
import { before, after, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();
let harness, models, backfill;

before(async () => {
  harness = await startMongoHarness();
  models = await import("../models/index.js");
  ({ backfillPaymentLedger: backfill } = await import("../scripts/backfillPaymentLedger.js"));
});
after(async () => { if (harness) await stopMongoHarness(harness); });

it("tạo Payment cho khoản đã thu thiếu sổ, bỏ khoản đã có sổ / 0đ / lộ trình; dry run không ghi", async () => {
  const userId = new mongoose.Types.ObjectId();
  const coll = (name) => mongoose.connection.db.collection(name);
  const paidAt = new Date("2026-05-17T10:17:43Z");
  const enr = await coll("enrollments").insertOne({ userId, courseId: new mongoose.Types.ObjectId(), pricePaid: 19_981, paymentStatus: "paid", paymentRef: "PI734540", paidAt, createdAt: paidAt });
  const hasLedger = await coll("enrollments").insertOne({ userId, courseId: new mongoose.Types.ObjectId(), pricePaid: 50_000, paymentStatus: "paid", paymentRef: "PI000001", createdAt: paidAt });
  await models.Payment.create({ userId, type: "course", referenceModel: "Enrollment", referenceId: hasLedger.insertedId, amount: 50_000, provider: "transfer", providerRef: "PI000001", status: "success" });
  await coll("enrollments").insertOne({ userId, courseId: new mongoose.Types.ObjectId(), pricePaid: 0, paymentStatus: "paid", createdAt: paidAt });
  const bk = await coll("bookings").insertOne({ userId, mentorId: new mongoose.Types.ObjectId(), totalAmount: 300_000, paymentStatus: "partial_refund", cancelRefundAmountVnd: 150_000, paymentRef: "PI000002", createdAt: paidAt });
  await coll("bookings").insertOne({ userId, mentorId: new mongoose.Types.ObjectId(), totalAmount: 300_000, paymentStatus: "paid", paymentMethod: "learning_path", createdAt: paidAt });

  const dry = await backfill(models, { dryRun: true });
  assert.equal(dry.enrollments, 1);
  assert.equal(dry.bookings, 1);
  assert.equal(await models.Payment.countDocuments(), 1, "dry run không ghi");

  const real = await backfill(models, { dryRun: false });
  assert.equal(real.created, 2);
  const course = await models.Payment.findOne({ referenceId: enr.insertedId }).lean();
  assert.equal(course.status, "success");
  assert.equal(course.amount, 19_981);
  assert.equal(course.providerRef, "PI734540");
  assert.equal(course.paidAt.toISOString(), paidAt.toISOString());
  const booking = await models.Payment.findOne({ referenceId: bk.insertedId }).lean();
  assert.equal(booking.status, "partial_refund");
  assert.equal(booking.refundAmount, 150_000);

  assert.equal((await backfill(models, { dryRun: false })).created, 0, "chạy lại không tạo trùng");
});
