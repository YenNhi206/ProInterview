/**
 * IV-01: đồng bộ Skill và RoleSkillProfile của phỏng vấn AI fresher từ `data/interview/fresher/`.
 * Chạy lại nhiều lần không tạo bản trùng; file dữ liệu là nguồn đúng.
 *
 * Tên không bắt đầu bằng `seed` vì script seed bị `_devOnlyGuard` chặn ở production (dữ liệu này cần trên
 * staging và production).
 * Chạy thử (không ghi DB): npm run db:sync-interview-skills:dry · Chạy thật: npm run db:sync-interview-skills
 * DB khác .env: đặt TARGET_MONGO_URI, ví dụ PowerShell:
 *   $env:TARGET_MONGO_URI="mongodb+srv://..."; npm run db:sync-interview-skills:dry
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { connectDatabase } from "../db/connect.js";
import { syncFresherSkills } from "../services/interviewSkillCatalogService.js";

async function main() {
  // Nạp .env chỉ khi chạy từ dòng lệnh (bẫy loadEnv trong CLAUDE.md).
  await import("../config/loadEnv.js");
  const uri = process.env.TARGET_MONGO_URI?.trim() || process.env.MONGO_URI;
  if (!uri) {
    console.error("Thiếu MONGO_URI (hoặc TARGET_MONGO_URI).");
    process.exit(1);
  }
  const host = uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];
  console.log(`[InterviewSkills] kết nối tới: ${host}${process.env.TARGET_MONGO_URI ? " (TARGET_MONGO_URI)" : " (MONGO_URI trong .env)"}`);
  const dryRun =
    process.argv.includes("--dry-run") || process.env.DRY_RUN === "1" || process.env.npm_config_dry_run === "true";
  await connectDatabase(uri);
  await syncFresherSkills({ dryRun });
  console.log(dryRun ? "DRY RUN (không ghi DB)." : "Đã đồng bộ.");
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (e) => {
    console.error(e.message ?? e);
    try {
      await mongoose.disconnect();
    } catch {}
    process.exit(1);
  });
}
