/**
 * Mã đơn chuyển khoản phía trình duyệt: `PI` + 12 chữ số, cùng dạng `generatePiOrderRef()` ở backend
 * (`backend/src/utils/orderRef.js`). Dùng cho đặt lịch mentor và gói Pro/Elite, nơi backend nhận `orderNum`
 * từ client. Mọi loại thanh toán cùng một độ dài để SePay đọc mã thống nhất.
 */
export function generatePiOrderRef() {
  const digits = new Uint8Array(12);
  globalThis.crypto.getRandomValues(digits);
  // Chữ số đầu 1–9 để luôn đủ 12 chữ số; độ lệch của `% 10` không đáng kể với mã đơn.
  return `PI${1 + (digits[0] % 9)}${Array.from(digits.slice(1), (d) => d % 10).join("")}`;
}
