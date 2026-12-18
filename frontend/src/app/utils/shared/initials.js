/**
 * Hai chữ viết tắt cho avatar. Bỏ ký tự không phải chữ / số và các từ trong ngoặc
 * ("Võ Thanh Tâm (mẫu)" → "VT", không phải "V(").
 */
export function initialsOf(name, fallback = "U") {
  const cleaned = String(name || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
