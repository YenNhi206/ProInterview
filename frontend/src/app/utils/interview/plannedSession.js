/**
 * IV-08: buổi phỏng vấn theo kịch bản (câu do server chọn từ ngân hàng đã duyệt).
 * Video avatar chỉ chứa chữ câu hỏi (cache dùng chung giữa các buổi); lời dẫn chuyển phần phát riêng trước câu.
 */

/** Lời dẫn đọc trước câu (câu đầu buổi, câu đầu mỗi phần); không có → "". */
export function transitionLineOf(question) {
  return typeof question === "object" && question ? String(question.transitionLine ?? "").trim() : "";
}

/** Mốc thời gian trả lời (giây) của câu: theo kịch bản nếu có, không thì mốc cũ. */
export function answerTimeLimitOf(question, fallback) {
  const sec = Number(question?.answerTimeSec);
  return Number.isFinite(sec) && sec > 0 ? sec : fallback;
}

/** Mức lương ứng viên nhập (triệu đồng/tháng): số dương, nhận cả "12,5". Sai → null. */
export function parseSalaryInput(value) {
  const text = String(value ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return n > 0 && n <= 1000 ? n : null;
}

/**
 * Khoảng lương theo mốc của vai trò (cùng luật `salaryBandFor` ở backend).
 * @returns {{ salaryBand: "basic"|"standard"|"advanced", outOfRange: boolean } | null}
 */
export function salaryBandOf(salaryBands, salary) {
  if (!salaryBands || salary == null) return null;
  if (salary < salaryBands.basicMax) return { salaryBand: "basic", outOfRange: false };
  if (salary <= salaryBands.standardMax) return { salaryBand: "standard", outOfRange: false };
  return { salaryBand: "advanced", outOfRange: salary > salaryBands.advancedMax };
}

export const SALARY_BAND_LABELS = {
  basic: "Cơ bản",
  standard: "Tiêu chuẩn",
  advanced: "Nâng cao",
};

/** Lý do hiển thị cho kỹ năng sẽ được hỏi; kỹ năng không khớp CV/JD là kỹ năng chính của vị trí. */
export function skillReasonLabel(skill) {
  return skill?.reason || "Kỹ năng chính của vị trí";
}

/** Số câu đầu buổi được tạo video avatar khi chạy dev, nếu không đặt `VITE_INTERVIEW_PREGEN_LIMIT`. */
export const DEV_PREGEN_LIMIT = 3;

/**
 * Chỉ số câu cần tạo video trước khi vào phòng. Video được tạo cho mọi câu ngay lúc vào phòng (trừ credit D-ID /
 * ElevenLabs), nên khi test ở dev chỉ tạo N câu đầu; câu sau đọc bằng giọng trình duyệt.
 * Chỉ áp dụng ở dev: bản build production luôn tạo đủ câu, bỏ qua `VITE_INTERVIEW_PREGEN_LIMIT` dù có đặt.
 * - `limitRaw` (giá trị `VITE_INTERVIEW_PREGEN_LIMIT`): số nguyên > 0 → N câu đầu; `0` hoặc `all` → đủ câu;
 *   trống / sai → `DEV_PREGEN_LIMIT`.
 * @returns {number[] | null} null = mọi câu của buổi
 */
export function pregenQuestionIndexes(total, limitRaw, isDev) {
  if (!isDev) return null;
  const raw = String(limitRaw ?? "").trim().toLowerCase();
  if (raw === "0" || raw === "all") return null;
  const limit = /^\d+$/.test(raw) ? Number(raw) : DEV_PREGEN_LIMIT;
  const count = Math.max(0, Number(total) || 0);
  if (limit >= count) return null;
  return Array.from({ length: limit }, (_, i) => i);
}

/** Key của một đoạn lời dẫn trong lớp video câu nhắc (`PromptVideoLayer`). */
export const transitionVideoKey = (questionIndex, partIndex) => `transition:${questionIndex}:${partIndex}`;
/** Key video câu đào sâu (IV-15) trong lớp video câu nhắc. */
export const probeVideoKey = (probeKey) => `probe:${probeKey}`;

/**
 * Gộp video câu nhắc, video lời dẫn từng câu và video câu đào sâu (từ `room-config`) thành một map key → link cho
 * `PromptVideoLayer`. Đoạn chưa có video bị bỏ (phòng đọc đoạn đó bằng giọng trình duyệt).
 */
export function roomVideoMap({ promptVideos, transitionVideos, probeVideos } = {}) {
  const map = { ...(promptVideos ?? {}) };
  for (const [qIndex, parts] of Object.entries(transitionVideos ?? {})) {
    (Array.isArray(parts) ? parts : []).forEach((p, k) => { if (p?.url) map[transitionVideoKey(qIndex, k)] = p.url; });
  }
  for (const [key, url] of Object.entries(probeVideos ?? {})) if (url) map[probeVideoKey(key)] = url;
  return map;
}

/**
 * IV-19: đọc lời dẫn trước câu `questionIndex` bằng video avatar (cùng giọng với câu hỏi). Phát lần lượt từng đoạn có
 * video; gặp đoạn chưa có video hoặc phát lỗi thì đọc phần còn lại bằng giọng trình duyệt. Không có đoạn nào → đọc
 * cả `fallbackText`.
 * @param {{ parts?: {text: string, url?: string|null}[], fallbackText: string, questionIndex: number,
 *   playVideo: (key: string) => Promise<boolean>, speak: (text: string) => Promise<void>, stillHere?: () => boolean }} args
 * @returns {Promise<"video"|"mixed"|"tts"|"cancelled">}
 */
export async function playTransitionLine({ parts, fallbackText, questionIndex, playVideo, speak, stillHere = () => true }) {
  const list = Array.isArray(parts) ? parts.filter((p) => p?.text) : [];
  if (!list.length) {
    await speak(fallbackText);
    return "tts";
  }
  let k = 0;
  for (; k < list.length; k += 1) {
    if (!list[k].url) break;
    const ok = await playVideo(transitionVideoKey(questionIndex, k));
    if (!stillHere()) return "cancelled";
    if (!ok) break;
  }
  if (k === list.length) return "video";
  await speak(list.slice(k).map((p) => p.text).join(" "));
  return k === 0 ? "tts" : "mixed";
}
