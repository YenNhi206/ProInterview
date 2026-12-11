/**
 * IV-19: render trước video avatar cho câu đã duyệt của ngân hàng fresher và lời dẫn (× 2 giới tính), để buổi phỏng
 * vấn vào phòng không phải render câu nào. Câu đã có cache chỉ đọc cache, không tốn credit. Chạy lại nhiều lần được.
 *
 * Xem trước (không render, báo số video cần render và chi phí ước tính): npm run warmup:interview-videos:dry
 * Chạy thật: npm run warmup:interview-videos
 * DB khác .env: đặt TARGET_MONGO_URI (PowerShell: $env:TARGET_MONGO_URI="..."; npm run warmup:interview-videos:dry)
 * Chạy lại sau khi: duyệt thêm câu ngân hàng, sửa lời dẫn trong config/interviewPromptLines.js, đổi provider video.
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { connectDatabase } from "../db/connect.js";
import { isCompanyVideoWarmEnabled, WARM_GENDERS } from "../services/companyQuestionVideoService.js";
import {
  listInterviewBankVideoTexts,
  planInterviewBankWarmup,
  warmInterviewBankTexts,
} from "../services/interviewBankVideoService.js";

async function main() {
  // Nạp .env trong main(): test import module này không bị .env ghi đè biến môi trường.
  await import("../config/loadEnv.js");
  const uri = process.env.TARGET_MONGO_URI?.trim() || process.env.MONGO_URI;
  if (!uri) {
    console.error("Thiếu MONGO_URI (hoặc TARGET_MONGO_URI).");
    process.exit(1);
  }
  const dryRun =
    process.argv.includes("--dry-run") || process.env.DRY_RUN === "1" || process.env.npm_config_dry_run === "true";
  if (!dryRun && !isCompanyVideoWarmEnabled()) {
    console.error("Chưa cấu hình provider video hoặc đang bật MOCK_AI — không render được.");
    process.exit(1);
  }

  const host = uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];
  console.log(`[IV-19] kết nối tới: ${host}`);
  await connectDatabase(uri);

  const { questions, lines } = await listInterviewBankVideoTexts();
  const texts = [...questions, ...lines];
  console.log(
    `[IV-19] ${questions.length} câu ngân hàng + ${lines.length} lời dẫn = ${texts.length} chữ × ${WARM_GENDERS.length} giới tính = ${texts.length * WARM_GENDERS.length} video.`,
  );
  const plan = await planInterviewBankWarmup(texts);
  const price = plan.priceUnconfigured
    ? "chưa tính được (đặt ELEVENLABS_VIDEO_CREDITS_PER_SECOND)"
    : `~${plan.estimatedUsd} USD`;
  console.log(`[IV-19] provider ${plan.provider}: đã có cache ${plan.cached}, cần render ${plan.toRender}, chi phí ước tính ${price}.`);

  if (dryRun) {
    console.log("DRY RUN: không render.");
  } else if (plan.toRender === 0) {
    console.log("[IV-19] mọi video đã có cache, không cần render.");
  } else {
    const s = await warmInterviewBankTexts(texts, { log: (line) => console.log(`[IV-19] ${line}`) });
    console.log(`[IV-19] xong: render mới ${s.renders}, trúng cache ${s.cacheHits}, lỗi ${s.errors}.`);
    if (s.errors > 0) process.exitCode = 2;
  }
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (e) => {
    console.error(e);
    try {
      await mongoose.disconnect();
    } catch {}
    process.exit(1);
  });
}
