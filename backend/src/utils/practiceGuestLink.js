/**
 * Link khách của vòng luyện công ty (Q19): dựng URL và xem lại link hiện tại cho Company Moderator.
 * Token lưu 2 dạng: `tokenHash` (tra khi khách vào phòng) và `tokenEnc` (mã hoá, chỉ để HR xem lại link).
 */
import { openSecret } from "./secretBox.js";

function frontendBase() {
  return (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
}

export function guestLinkUrl(token) {
  return `${frontendBase()}/practice-meeting/guest?token=${encodeURIComponent(token)}`;
}

/**
 * Link khách còn dùng được của vòng → `{ url, expiresAt, issuedAt }`, ngược lại null (chưa tạo, đã hết hạn,
 * vòng không còn `scheduled`, link tạo trước khi có `tokenEnc`, hoặc đã đổi khoá).
 */
export function currentGuestLink(round, now = Date.now()) {
  const g = round?.guestLink;
  if (round?.status !== "scheduled" || !g?.tokenEnc || !g.expiresAt) return null;
  if (new Date(g.expiresAt).getTime() <= now) return null;
  const token = openSecret(g.tokenEnc);
  if (!token) return null;
  return { url: guestLinkUrl(token), expiresAt: g.expiresAt, issuedAt: g.issuedAt ?? null };
}
