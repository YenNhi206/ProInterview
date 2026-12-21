/**
 * Link tải có chữ ký cho tệp tài liệu (PDF, DOCX…) lưu ở Cloudinary dạng `raw`.
 *
 * Cloudinary mặc định chặn giao tệp PDF / ZIP qua link công khai `res.cloudinary.com/.../raw/upload/...`
 * (401 "deny or ACL failure"), nên DB vẫn lưu link gốc, còn lúc đọc hoặc trả cho FE thì đổi sang link
 * API có chữ ký và hạn dùng. Không lưu link đã ký vào DB: link hết hạn.
 */
import { v2 as cloudinary } from "cloudinary";
import { resolveStoredUploadUrl } from "./resolveStoredUploadUrl.js";

/** Kho CV (`CVDocument.fileUrl`): link do server tự ghi. */
export const CV_VAULT_FOLDERS = Object.freeze(["prointerview/cv"]);
/**
 * CV / JD đính kèm booking và bản phân tích: link do client gửi lên, nên không ký thư mục kho CV
 * (tên tệp ở đó đoán được, ký hộ là lộ CV của người khác).
 */
export const CV_ATTACHMENT_FOLDERS = Object.freeze(["prointerview/cv-files", "prointerview/jd-files"]);

/** Đủ cho một lần mở trang; hết hạn thì tải lại trang là có link mới. */
export const SIGNED_FILE_TTL_SECONDS = 6 * 60 * 60;

/** `public_id` của tệp raw thuộc đúng tài khoản Cloudinary của hệ thống và thư mục cho phép; khác → null. */
function rawPublicId(url, folders) {
  const cloud = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  if (!cloud) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.hostname !== "res.cloudinary.com" || u.port || u.username || u.password) return null;
    const prefix = `/${cloud}/raw/upload/`;
    if (!u.pathname.startsWith(prefix)) return null;
    const id = decodeURIComponent(u.pathname.slice(prefix.length).replace(/^v\d+\//, ""));
    if (id.split("/").includes("..")) return null;
    return folders.some((f) => id.startsWith(`${f}/`)) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Link tải có chữ ký. Link không thuộc `folders` (tệp `/uploads`, link ngoài, thư mục khác) hoặc
 * chưa cấu hình Cloudinary → trả nguyên `url`.
 * @param {string} url
 * @param {readonly string[]} folders
 * @param {number} [ttlSeconds]
 */
export function signedRawFileUrl(url, folders, ttlSeconds = SIGNED_FILE_TTL_SECONDS) {
  const raw = typeof url === "string" ? url.trim() : "";
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!raw || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) return raw;
  const publicId = rawPublicId(raw, folders);
  if (!publicId) return raw;
  return cloudinary.utils.private_download_url(publicId, "", {
    cloud_name: CLOUDINARY_CLOUD_NAME.trim(),
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    resource_type: "raw",
    type: "upload",
    expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
  });
}

/** Link CV trong kho trả cho FE (chủ CV, hoặc công ty ứng viên đã gửi đơn / mua gói). */
export const cvVaultFileUrl = (url) => signedRawFileUrl(resolveStoredUploadUrl(url), CV_VAULT_FOLDERS);

/** Link CV / JD đính kèm booking và bản phân tích trả cho FE. */
export const cvAttachmentFileUrl = (url) => signedRawFileUrl(resolveStoredUploadUrl(url), CV_ATTACHMENT_FOLDERS);
