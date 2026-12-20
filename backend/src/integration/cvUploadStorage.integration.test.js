/** Kho CV: Cloudinary lỗi thì production báo lỗi, không lưu tạm trên đĩa Render rồi mất ở lần deploy sau. */
import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { v2 as cloudinary } from "cloudinary";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

const UPLOAD_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public/uploads");
const KEYS = ["NODE_ENV", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
const realUpload = cloudinary.uploader.upload_stream;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
let harness, createCv, CVDocument, formatApiError, seq = 0;
/** Kết quả từng lần gọi Cloudinary: "ok" | "fail" */
let replies, calls;

const file = () => {
  const buffer = Buffer.from("Kinh nghiệm: Frontend. Học vấn: FPT. Kỹ năng: React.");
  return { originalname: `storage_${process.pid}.txt`, mimetype: "text/plain", buffer, size: buffer.length };
};
const onDisk = async () => (await fs.readdir(UPLOAD_ROOT).catch(() => [])).filter((f) => f.endsWith(`storage_${process.pid}.txt`));

before(async () => {
  harness = await startMongoHarness();
  ({ createCv } = await import("../services/cvDocumentService.js"));
  ({ CVDocument } = await import("../models/CVDocument.js"));
  ({ formatApiError } = await import("../utils/apiErrors.js"));
  cloudinary.uploader.upload_stream = (options, cb) => ({
    end: () => {
      calls += 1;
      if (replies.shift() === "ok") cb(null, { secure_url: `https://res.cloudinary.com/t/raw/upload/v1/prointerview/cv/${options.public_id}`, public_id: options.public_id });
      else cb(new Error("Cloudinary 500"));
    },
  });
});

after(async () => {
  cloudinary.uploader.upload_stream = realUpload;
  if (harness) await stopMongoHarness(harness);
});

beforeEach(() => {
  calls = 0;
  seq += 1;
  Object.assign(process.env, { NODE_ENV: "production", CLOUDINARY_CLOUD_NAME: "t", CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" });
});

afterEach(async () => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  for (const f of await onDisk()) await fs.rm(path.join(UPLOAD_ROOT, f), { force: true });
});

const userId = () => String(seq).padStart(24, "a");

describe("Lưu tệp CV vào kho", () => {
  it("lỗi một lần thì thử lại và lưu được", async () => {
    replies = ["fail", "ok"];
    const cv = await createCv(userId(), {}, file());
    assert.equal(calls, 2);
    assert.match(cv.rawUrl, /^https:\/\/res\.cloudinary\.com\/t\//);
    assert.deepEqual(await onDisk(), []);
  });

  it("production: lỗi hai lần hoặc chưa cấu hình thì báo lỗi đọc được, không tạo CV, không ghi đĩa", async () => {
    const id = userId();
    const rejects503 = () => assert.rejects(createCv(id, {}, file()), (err) => {
      assert.deepEqual(formatApiError(err), { status: 503, error: "Chưa lưu được tệp CV, vui lòng thử lại sau ít phút." });
      return true;
    });
    replies = ["fail", "fail"];
    await rejects503();
    assert.equal(calls, 2);
    delete process.env.CLOUDINARY_API_KEY;
    await rejects503();
    assert.equal(await CVDocument.countDocuments({ userId: id }), 0);
    assert.deepEqual(await onDisk(), []);
  });

  it("máy dev: vẫn ghi đĩa khi Cloudinary lỗi", async () => {
    process.env.NODE_ENV = "test";
    replies = ["fail", "fail"];
    const cv = await createCv(userId(), {}, file());
    assert.match(cv.rawUrl, /^\/uploads\/cv_/);
    assert.equal((await onDisk()).length, 1);
  });
});
