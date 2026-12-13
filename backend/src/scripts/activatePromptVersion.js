/**
 * AI-02: bật một PromptVersion làm bản active của key (bản cũ tự tắt). Có hiệu lực không cần deploy:
 * instance hiện tại xóa cache ngay, instance khác nhận version mới chậm nhất sau 60 giây.
 *
 *   node src/scripts/activatePromptVersion.js <key> <version> --by <email moderator> --note "lý do"
 *   ví dụ: node src/scripts/activatePromptVersion.js evaluation eval-v2 --by mod@x.vn --note "rollback khẩn"
 *
 * Đề xuất bd: `--by` (tài khoản Platform Moderator chịu trách nhiệm) và `--note` là bắt buộc. Lần bật ghi
 * `via: "script"` và hiện là "bật ngoài luồng duyệt" ở trang Kiểm soát AI. Đường thường là duyệt đề xuất ở
 * /moderator/ai-improvements (có backtest).
 *
 * Template phải đủ phần, đủ biến (activate() render thử trước khi bật); thiếu thì từ chối.
 * DB khác .env (production): đặt TARGET_MONGO_URI trước khi chạy.
 * Gọi trực tiếp bằng node (không qua npm) để tham số không bị PowerShell/npm nuốt.
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { connectDatabase } from "../db/connect.js";
import { activate } from "../services/promptVersionService.js";
import { User } from "../models/User.js";

const USAGE = 'Cách dùng: node src/scripts/activatePromptVersion.js <key> <version> --by <email moderator> --note "lý do"';

function takeFlag(args, name) {
  const i = args.indexOf(name);
  if (i === -1) return "";
  const value = args[i + 1] ?? "";
  args.splice(i, 2);
  return value.trim();
}

export function parseArgs(argv) {
  const args = [...argv];
  const note = takeFlag(args, "--note");
  const by = takeFlag(args, "--by").toLowerCase();
  const [key, version] = args;
  return { key, version, note, by };
}

/** Thiếu tham số → thông báo lỗi; đủ → null. */
export function argsError({ key, version, note, by }) {
  if (!key || !version) return USAGE;
  if (!by) return `Thiếu --by: email tài khoản Platform Moderator chịu trách nhiệm lần bật này.\n${USAGE}`;
  if (!note) return `Thiếu --note: lý do bật (ghi vào lịch sử prompt).\n${USAGE}`;
  return null;
}

/** Người bật phải là Platform Moderator (admin không đi vòng cổng moderator). */
export async function resolveOperator(email) {
  const user = await User.findOne({ email }).select("_id role email").lean();
  if (!user) throw new Error(`Không tìm thấy tài khoản ${email}.`);
  if (user.role !== "moderator") throw new Error(`${email} không phải Platform Moderator, không bật prompt được.`);
  return user;
}

async function main() {
  // Nạp .env chỉ khi chạy từ dòng lệnh: import module này (test) không bị .env ghi đè biến môi trường.
  await import("../config/loadEnv.js");
  const parsed = parseArgs(process.argv.slice(2));
  const error = argsError(parsed);
  if (error) {
    console.error(error);
    process.exit(1);
  }
  const { key, version, note, by } = parsed;
  const uri = process.env.TARGET_MONGO_URI?.trim() || process.env.MONGO_URI;
  if (!uri) {
    console.error("Thiếu MONGO_URI (hoặc TARGET_MONGO_URI).");
    process.exit(1);
  }
  const host = uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];
  console.log(`[PromptVersion] kết nối tới: ${host}`);
  await connectDatabase(uri);
  const operator = await resolveOperator(by);
  const doc = await activate(key, version, { by: operator._id, via: "script", note: `Bật bằng script: ${note}` });
  console.log(`Đã bật ${doc.key}/${doc.version} lúc ${doc.activatedAt?.toISOString?.() ?? doc.activatedAt}.`);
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
