/**
 * N-01 (BR-01, đề xuất al): tài khoản liên kết Google (`googleId`) chưa có `isEmailVerified` → ghi `true`.
 * Trước thay đổi này đăng nhập Google không ghi cờ xác minh; middleware `requireVerifiedEmail` đã coi tài khoản Google
 * là đã xác minh, script chỉ để trang Cài đặt và báo cáo hiện đúng. Chạy lại nhiều lần không lỗi.
 *
 * Chạy thử (không ghi DB): npm run db:mark-google-verified:dry · Chạy thật: npm run db:mark-google-verified
 * DB khác .env (production), PowerShell: $env:TARGET_MONGO_URI="mongodb+srv://..."; npm run db:mark-google-verified:dry
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { connectDatabase } from "../db/connect.js";
import { User } from "../models/User.js";
import { mongoHost } from "./migrateEnterpriseRole.js";

const FILTER = { googleId: { $exists: true, $nin: [null, ""] }, isEmailVerified: { $ne: true } };

/** @returns {Promise<{ found: number, updated: number }>} */
export async function markGoogleEmailsVerified({ dryRun = false } = {}) {
  const found = await User.countDocuments(FILTER);
  if (dryRun || found === 0) return { found, updated: 0 };
  const result = await User.updateMany(FILTER, { $set: { isEmailVerified: true } });
  return { found, updated: result.modifiedCount };
}

async function main() {
  await import("../config/loadEnv.js");
  const uri = process.env.TARGET_MONGO_URI?.trim() || process.env.MONGO_URI;
  if (!uri) {
    console.error("Thiếu MONGO_URI (hoặc TARGET_MONGO_URI).");
    process.exit(1);
  }
  const source = process.env.TARGET_MONGO_URI?.trim() ? "TARGET_MONGO_URI" : "MONGO_URI trong .env";
  const dryRun =
    process.argv.includes("--dry-run") || process.env.DRY_RUN === "1" || process.env.npm_config_dry_run === "true";
  console.log(`[markGoogleEmailsVerified] kết nối tới: ${mongoHost(uri)} (${source}) · ${dryRun ? "DRY RUN" : "GHI THẬT"}`);

  await connectDatabase(uri);
  const { found, updated } = await markGoogleEmailsVerified({ dryRun });
  if (found === 0) console.log("[markGoogleEmailsVerified] Không còn tài khoản Google chưa đánh dấu xác minh.");
  else if (dryRun) console.log(`[markGoogleEmailsVerified] DRY RUN (không ghi DB): ${found} tài khoản Google sẽ được đánh dấu đã xác minh.`);
  else console.log(`[markGoogleEmailsVerified] Đã đánh dấu ${updated}/${found} tài khoản Google đã xác minh email.`);
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (err) => {
    console.error("[markGoogleEmailsVerified] Lỗi:", err);
    try {
      await mongoose.disconnect();
    } catch {
      /* bỏ qua */
    }
    process.exit(1);
  });
}
