/**
 * Tên tệp tải lên có dấu tiếng Việt.
 *
 * Trình duyệt gửi `filename="..."` bằng byte UTF-8, còn multer 2 (busboy) mặc định đọc theo latin1, nên
 * "Lê Phương Anh.pdf" thành "LeÌ\u0082 PhuÌ\u009bÆ¡ng Anh.pdf". Mọi `multer({...})` phải trải `UPLOAD_MULTER_CHARSET`.
 */
export const UPLOAD_MULTER_CHARSET = Object.freeze({ defParamCharset: "utf8" });

/**
 * Sửa tên đã lưu bị đọc nhầm latin1 (dữ liệu trước bản sửa). Chỉ đổi khi chắc chắn là tên vỡ: mọi ký tự ≤ U+00FF,
 * có ký tự ngoài ASCII, và đọc lại theo UTF-8 không ra ký tự lỗi. Tên đúng như "Lê.pdf" ("ê" = 0xEA đứng một mình)
 * hay "Phương.pdf" (ký tự > U+00FF) giữ nguyên. Kết quả chuẩn hoá NFC (tệp từ macOS hay để dấu rời).
 * @param {unknown} name
 * @returns {string}
 */
export function repairUploadFileName(name) {
  const s = typeof name === "string" ? name : "";
  if (!/[\u0080-\u00ff]/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s;
  const decoded = Buffer.from(s, "latin1").toString("utf8");
  if (decoded.includes("\ufffd")) return s;
  return decoded.normalize("NFC");
}
