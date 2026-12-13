/**
 * A-04: cấp quyền admin cho một tài khoản đã đăng ký, chạy trên server. Thay cho đăng ký admin bằng mã mời
 * `ADMIN_INVITE_CODE` (production đã tắt: một mã chung, không hết hạn, không giới hạn số admin, không ghi log).
 *
 * Người cần làm admin đăng ký tài khoản thường trước, rồi người giữ quyền truy cập DB chạy:
 *   PowerShell:  $env:ADMIN_EMAIL="ten@congty.vn"; npm run admin:grant:dry   (xem trước, không ghi DB)
 *                $env:ADMIN_EMAIL="ten@congty.vn"; npm run admin:grant       (ghi thật)
 * DB khác .env (production): đặt thêm TARGET_MONGO_URI. Mỗi lần cấp ghi một `SecurityLog` `admin_action`.
 */
import os from "node:os";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { connectDatabase } from "../db/connect.js";
import { User } from "../models/User.js";
import { SecurityLog } from "../models/SecurityLog.js";
import { mongoHost } from "./migrateEnterpriseRole.js";

/**
 * @returns {Promise<{ ok: boolean, error?: string, userId?: string, previousRole?: string, alreadyAdmin?: boolean, dryRun?: boolean }>}
 */
export async function grantAdminRole(email, { dryRun = false, operator = "" } = {}) {
  const normalized = String(email ?? "").trim().toLowerCase();
  if (!normalized) return { ok: false, error: "Thiếu email (đặt ADMIN_EMAIL)." };
  const user = await User.findOne({ email: normalized }).select("_id role isActive accountClosedAt").lean();
  if (!user) return { ok: false, error: `Không có tài khoản ${normalized}. Người đó cần đăng ký tài khoản thường trước.` };
  if (user.isActive === false || user.accountClosedAt) return { ok: false, error: "Tài khoản đang bị khóa hoặc đã đóng." };
  if (user.role === "admin") return { ok: true, alreadyAdmin: true, userId: String(user._id), previousRole: "admin" };
  if (dryRun) return { ok: true, dryRun: true, userId: String(user._id), previousRole: user.role };

  // Đổi role thì phiên cũ hết hiệu lực (như đổi role qua API), người dùng đăng nhập lại để nhận quyền mới.
  await User.updateOne({ _id: user._id }, { $set: { role: "admin" }, $inc: { tokenVersion: 1 } });
  await SecurityLog.create({
    userId: user._id,
    type: "admin_action",
    details: { action: "grant_admin_via_script", previousRole: user.role, operator, host: os.hostname() },
  });
  return { ok: true, userId: String(user._id), previousRole: user.role };
}

async function main() {
  await import("../config/loadEnv.js");
  const uri = process.env.TARGET_MONGO_URI?.trim() || process.env.MONGO_URI;
  if (!uri) {
    console.error("Thiếu MONGO_URI (hoặc TARGET_MONGO_URI).");
    process.exit(1);
  }
  const dryRun =
    process.argv.includes("--dry-run") || process.env.DRY_RUN === "1" || process.env.npm_config_dry_run === "true";
  const email = process.env.ADMIN_EMAIL || process.argv.slice(2).find((a) => a.includes("@"));
  console.log(`[grantAdmin] kết nối tới: ${mongoHost(uri)} · ${dryRun ? "DRY RUN" : "GHI THẬT"}`);
  await connectDatabase(uri);
  const res = await grantAdminRole(email, { dryRun, operator: os.userInfo().username });
  if (!res.ok) console.error(`[grantAdmin] ${res.error}`);
  else if (res.alreadyAdmin) console.log("[grantAdmin] Tài khoản đã là admin, không đổi gì.");
  else if (res.dryRun) console.log(`[grantAdmin] DRY RUN: sẽ đổi role ${res.previousRole} → admin.`);
  else console.log(`[grantAdmin] Đã đổi role ${res.previousRole} → admin. Người dùng cần đăng nhập lại.`);
  await mongoose.disconnect();
  if (!res.ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (err) => {
    console.error("[grantAdmin] Lỗi:", err);
    try {
      await mongoose.disconnect();
    } catch {}
    process.exit(1);
  });
}
