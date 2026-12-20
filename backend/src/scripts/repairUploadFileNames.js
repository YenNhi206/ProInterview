/**
 * Sửa tên tệp có dấu tiếng Việt bị vỡ ("LeÌ Phuì…") do multer đọc tên theo latin1 trước khi thêm
 * `UPLOAD_MULTER_CHARSET` (utils/uploadFileName.js). Chỉ đổi tên chắc chắn bị vỡ; chạy lại nhiều lần không lỗi.
 * Phạm vi: CVDocument.fileName, Application.snapshot.cv.fileName, MentorshipRequest.cvName / jdName.
 *
 * Chạy thử (không ghi DB): npm run db:repair-upload-filenames:dry · Chạy thật: npm run db:repair-upload-filenames
 * DB khác .env (production), PowerShell: $env:TARGET_MONGO_URI="mongodb+srv://..."; npm run db:repair-upload-filenames:dry
 */
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { connectDatabase } from "../db/connect.js";
import { CVDocument } from "../models/CVDocument.js";
import { Application } from "../models/Application.js";
import { MentorshipRequest } from "../models/MentorshipRequest.js";
import { repairUploadFileName } from "../utils/uploadFileName.js";
import { mongoHost } from "./migrateEnterpriseRole.js";

// Tên vỡ luôn có ký tự U+0080–U+00FF; lọc sơ bộ ở DB rồi kiểm chính xác bằng repairUploadFileName.
const SUSPECT = /[\x80-\xff]/; // \x thay vì \u: regex chạy ở MongoDB (PCRE)

const TARGETS = [
  { label: "CVDocument.fileName", model: CVDocument, paths: ["fileName"] },
  { label: "Application.snapshot.cv.fileName", model: Application, paths: ["snapshot.cv.fileName"] },
  { label: "MentorshipRequest.cvName/jdName", model: MentorshipRequest, paths: ["cvName", "jdName"] },
];

const readPath = (doc, path) => path.split(".").reduce((v, k) => (v == null ? v : v[k]), doc);

/** @returns {Promise<Array<{ label: string, found: number, updated: number, samples: string[] }>>} */
export async function repairUploadFileNames({ dryRun = false } = {}) {
  const report = [];
  for (const { label, model, paths } of TARGETS) {
    const docs = await model
      .find({ $or: paths.map((p) => ({ [p]: SUSPECT })) })
      .select(paths.join(" "))
      .lean();
    const ops = [];
    const samples = [];
    for (const doc of docs) {
      const $set = {};
      for (const p of paths) {
        const before = readPath(doc, p);
        const after = repairUploadFileName(before);
        if (typeof before === "string" && after !== before) {
          $set[p] = after;
          if (samples.length < 5) samples.push(`${before} → ${after}`);
        }
      }
      if (Object.keys($set).length) ops.push({ updateOne: { filter: { _id: doc._id }, update: { $set } } });
    }
    let updated = 0;
    // Ghi thẳng collection: không chạy lại validator / hook của cả document, chỉ đổi đúng trường tên tệp.
    if (!dryRun && ops.length) updated = (await model.collection.bulkWrite(ops, { ordered: false })).modifiedCount;
    report.push({ label, found: ops.length, updated, samples });
  }
  return report;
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
  console.log(`[repairUploadFileNames] kết nối tới: ${mongoHost(uri)} (${source}) · ${dryRun ? "DRY RUN" : "GHI THẬT"}`);

  await connectDatabase(uri);
  for (const { label, found, updated, samples } of await repairUploadFileNames({ dryRun })) {
    const done = dryRun ? `${found} bản ghi sẽ được sửa (không ghi DB)` : `đã sửa ${updated}/${found} bản ghi`;
    console.log(`[repairUploadFileNames] ${label}: ${done}`);
    for (const s of samples) console.log(`    ${s}`);
  }
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(async (err) => {
    console.error("[repairUploadFileNames] Lỗi:", err);
    try {
      await mongoose.disconnect();
    } catch {
      /* bỏ qua */
    }
    process.exit(1);
  });
}
