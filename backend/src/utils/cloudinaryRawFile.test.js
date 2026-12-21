import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { cvAttachmentFileUrl, cvVaultFileUrl, SIGNED_FILE_TTL_SECONDS } from "./cloudinaryRawFile.js";

const KEYS = { CLOUDINARY_CLOUD_NAME: "pi-test", CLOUDINARY_API_KEY: "key", CLOUDINARY_API_SECRET: "secret" };
const BASE = "https://res.cloudinary.com/pi-test/raw/upload/v12/prointerview";
const saved = {};

describe("link có chữ ký cho tệp CV", () => {
  before(() => { for (const k of Object.keys(KEYS)) { saved[k] = process.env[k]; process.env[k] = KEYS[k]; } });
  after(() => { for (const k of Object.keys(KEYS)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

  it("ký tệp trong kho CV: đúng public_id, có hạn, không lộ secret", () => {
    const signed = cvVaultFileUrl(`${BASE}/cv/cv_1_CV%20A.pdf`);
    const u = new URL(signed);
    assert.equal(u.origin + u.pathname, "https://api.cloudinary.com/v1_1/pi-test/raw/download");
    assert.equal(u.searchParams.get("public_id"), "prointerview/cv/cv_1_CV A.pdf");
    assert.ok(u.searchParams.get("signature"));
    const ttl = Number(u.searchParams.get("expires_at")) - Date.now() / 1000;
    assert.ok(ttl > SIGNED_FILE_TTL_SECONDS - 10 && ttl <= SIGNED_FILE_TTL_SECONDS);
    assert.ok(!signed.includes("secret"));
  });

  it("tệp đính kèm (link do client gửi): ký cv-files / jd-files, không ký hộ tệp trong kho CV", () => {
    assert.match(cvAttachmentFileUrl(`${BASE}/cv-files/a.pdf`), /signature=/);
    assert.match(cvAttachmentFileUrl(`${BASE}/jd-files/a.pdf`), /signature=/);
    const vault = `${BASE}/cv/cv_1_a.pdf`;
    assert.equal(cvAttachmentFileUrl(vault), vault);
    for (const sneaky of [`${BASE}/cv-files/%2E%2E%2Fcv/cv_1_a.pdf`, `${BASE}/cv-files/..%2Fcv%2Fcv_1_a.pdf`]) {
      assert.doesNotMatch(cvAttachmentFileUrl(sneaky), /signature=/);
    }
  });

  it("link ngoài, tài khoản Cloudinary khác, link rỗng: giữ nguyên", () => {
    for (const url of ["", "https://example.com/a.pdf", "https://res.cloudinary.com/khac/raw/upload/v1/prointerview/cv/a.pdf"]) {
      assert.equal(cvVaultFileUrl(url), url);
    }
  });

  it("chưa cấu hình Cloudinary: giữ nguyên link", () => {
    delete process.env.CLOUDINARY_API_SECRET;
    const url = `${BASE}/cv/a.pdf`;
    assert.equal(cvVaultFileUrl(url), url);
    process.env.CLOUDINARY_API_SECRET = KEYS.CLOUDINARY_API_SECRET;
  });
});
