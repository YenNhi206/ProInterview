/**
 * Gộp lại số lần áp dụng của câu ngân hàng (`usageCount`, `lastUsedAt`, `sampleSessionIds`) từ các buổi phỏng vấn
 * đã tạo. Buổi theo kịch bản (IV-08) tạo trước khi có `recordQuestionUsage` không ghi các field này, nên tab
 * "Đã áp dụng" trên `/moderator/questions` trống. Chỉ tăng, không giảm; chạy lại được.
 *
 *   npm run db:backfill-question-usage:dry   # đếm, không ghi
 *   npm run db:backfill-question-usage
 *
 * DB khác .env: đặt TARGET_MONGO_URI.
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { connectDatabase } from "../db/connect.js";
import { backfillQuestionUsage } from "../services/questionUsageService.js";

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
  console.log(`[question-usage] kết nối tới: ${host}`);
  await connectDatabase(uri);
  const r = await backfillQuestionUsage({ dryRun, log: console.log });
  console.log(
    `[question-usage] ${r.questions} câu xuất hiện trong ${r.sessions} buổi; ${r.changed} câu ${dryRun ? "sẽ được cập nhật (dry run, không ghi)" : "đã cập nhật"}.`,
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
