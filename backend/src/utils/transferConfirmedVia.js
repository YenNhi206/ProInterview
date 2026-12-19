/**
 * A-04: kênh ghi nhận một khoản chuyển khoản đã thu, cho các trang xác nhận chuyển khoản của admin.
 *
 * Webhook SePay gọi cùng hàm xác nhận như admin, với `force` và ghi chú `SePay webhook #<id> amount=<số>`
 * (`sepayWebhookService.js`), không có người xác nhận. Vì vậy không suy ra kênh từ cờ `force`:
 *   - ghi chú webhook → `sepay`;
 *   - có người xác nhận, hoặc có ghi chú khác (dữ liệu seed / admin cũ không ghi người) → `admin`;
 *   - không có gì → "" (dữ liệu cũ, FE hiện «Đã thanh toán»).
 */
const SEPAY_NOTE = /^SePay webhook/i;

export function isSepayWebhookNote(note) {
  return SEPAY_NOTE.test(String(note || ""));
}

export function confirmedViaOf({ note, confirmedBy, force } = {}) {
  if (isSepayWebhookNote(note)) return "sepay";
  if (confirmedBy || force || String(note || "").trim()) return "admin";
  return "";
}

/** Payment chuyển khoản → `{ confirmedVia, note }`; `note` bỏ ghi chú tự sinh của webhook. */
export function paymentConfirmation(payment) {
  const pr = payment?.providerResponse && typeof payment.providerResponse === "object" ? payment.providerResponse : {};
  if (!payment?.paidAt && payment?.status !== "success") return { confirmedVia: "", note: "" };
  const note = String(pr.forceNote || "");
  return {
    confirmedVia: confirmedViaOf({ note, confirmedBy: pr.confirmedByUserId, force: pr.forceConfirm }),
    note: isSepayWebhookNote(note) ? "" : note,
  };
}
