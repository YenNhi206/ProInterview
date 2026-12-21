/**
 * Mã hoá đối xứng (AES-256-GCM) cho bí mật cần đọc lại được nhưng không được để lộ khi DB bị lộ,
 * ví dụ token link khách của vòng luyện công ty (chỉ hash thì không hiện lại được link cho HR).
 *
 * Khoá lấy từ `GUEST_LINK_SECRET`, trống thì từ `JWT_SECRET` (bắt buộc ở production). Đổi khoá thì bản mã cũ
 * không giải được nữa: `openSecret` trả "" và nơi gọi coi như chưa có (HR tạo lại link).
 * Định dạng: `v1.<iv>.<tag>.<ciphertext>` (base64url).
 */
import crypto from "crypto";

function key() {
  const raw = String(process.env.GUEST_LINK_SECRET || process.env.JWT_SECRET || "").trim();
  if (!raw) throw new Error("Thiếu GUEST_LINK_SECRET / JWT_SECRET để mã hoá.");
  return crypto.createHash("sha256").update(`secretBox:${raw}`).digest();
}

export function sealSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

/** Giải mã; sai khoá / hỏng / rỗng → "". */
export function openSecret(sealed) {
  const parts = String(sealed || "").split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return "";
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(parts[1], "base64url"));
    decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}
