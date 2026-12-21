/** Mã đơn chuyển khoản (PI…) — dùng chung enrollment, booking, SePay. */
import crypto from "node:crypto";

/**
 * Sinh mã đơn CK mới: `PI` + 12 chữ số, khớp `parsePiOrderFromText` (PI\d{5,12}).
 * Dùng cho giỏ hàng và lộ trình (LP-10); loại thanh toán mới cũng sinh mã ở đây.
 */
/**
 * Mã PI trong một chuỗi. Không dùng `\b` trước `PI`: ngân hàng (TPBank qua SePay) ghép số giao dịch
 * dính liền phía trước, ví dụ `163159778084PI697336245158 ...`, nên `\bPI` không khớp.
 * Chỉ chặn chữ cái đứng trước (tránh `API123456`) và chữ số đứng sau (không cắt cụt mã dài hơn).
 */
const PI_ORDER_RE = /(?<![A-Za-z])(PI\d{5,12})(?!\d)/i;

export function generatePiOrderRef() {
  return `PI${crypto.randomInt(100_000_000_000, 999_999_999_999)}`;
}

export function extractOrderPart(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  return s.split("|")[0].trim().slice(0, 120);
}

export function normalizePiOrderRef(value) {
  const part = extractOrderPart(value);
  const m = part.match(PI_ORDER_RE);
  return m ? m[1].toUpperCase() : part.toUpperCase();
}

/**
 * Trích mã PI từ nội dung CK SePay (content, code, description, …).
 * Truyền `content` trước `code`: trường `code` của SePay có thể bị cắt theo độ dài mã cấu hình
 * trên SePay (thấy thật: `PI6973362451` cho đơn `PI697336245158`), nên không khớp được đơn nào.
 */
export function parsePiOrderFromText(...texts) {
  for (const raw of texts) {
    const s = String(raw ?? "");
    const m = s.match(PI_ORDER_RE);
    if (m) return m[1].toUpperCase();
  }
  return "";
}

export function orderRefsMatch(storedRef, targetRef) {
  const a = normalizePiOrderRef(storedRef);
  const b = normalizePiOrderRef(targetRef);
  if (!a || !b) return false;
  return a === b;
}
