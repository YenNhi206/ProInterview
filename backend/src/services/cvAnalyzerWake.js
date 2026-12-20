/**
 * Dịch vụ phân tích CV (Python) chạy trên Render gói free: không có request trong ~15 phút thì ngủ, lần gọi kế tiếp
 * phải chờ khởi động lại nên dễ quá giờ hoặc nhận trang lỗi HTML. Trước khi gọi Python thì đánh thức qua `/health`.
 */
import { logger } from "../config/logger.js";
import { httpError } from "../utils/apiErrors.js";

/** Vừa phản hồi trong khoảng này thì coi như đang thức (ngắn hơn 15 phút ngủ của Render). */
const AWAKE_MS = 10 * 60 * 1000;
/** Vercel cắt request sau 120 giây: chờ thức 60 giây, còn chỗ cho lần phân tích. */
const WAKE_BUDGET_MS = 60_000;
const RETRY_DELAY_MS = 3_000;

export const ANALYZER_WAKING_MESSAGE = "Dịch vụ phân tích CV đang khởi động. Vui lòng thử lại sau khoảng 1 phút.";

let lastAwakeAt = 0;
let pending = null;

/** Chỉ host trên Render mới ngủ; máy dev và test gọi thẳng. */
function canSleep(baseUrl) {
  try {
    return new URL(baseUrl).hostname.endsWith(".onrender.com");
  } catch {
    return false;
  }
}

async function ping(baseUrl, budgetMs, retryDelayMs) {
  const deadline = Date.now() + budgetMs;
  const startedAt = Date.now();
  let error = "";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())) });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.ok) {
        lastAwakeAt = Date.now();
        if (lastAwakeAt - startedAt > 5_000) logger.info("cv_analyzer_woke", { waitedMs: lastAwakeAt - startedAt });
        return true;
      }
      error = `http_${res.status}`;
    } catch (err) {
      error = err?.message || String(err);
    }
    await new Promise((r) => setTimeout(r, Math.min(retryDelayMs, Math.max(0, deadline - Date.now()))));
  }
  logger.error("cv_analyzer_wake_failed", { waitedMs: Date.now() - startedAt, error });
  return false;
}

/**
 * Chờ dịch vụ phân tích sẵn sàng. Nhiều request cùng lúc dùng chung một lần đánh thức.
 * @returns {Promise<boolean>} false khi hết thời gian chờ
 */
export function ensureAnalyzerAwake({ budgetMs = WAKE_BUDGET_MS, retryDelayMs = RETRY_DELAY_MS } = {}) {
  const baseUrl = process.env.CV_ANALYZER_URL || "";
  if (!canSleep(baseUrl) || Date.now() - lastAwakeAt < AWAKE_MS) return Promise.resolve(true);
  if (!pending) {
    pending = ping(baseUrl, budgetMs, retryDelayMs).finally(() => {
      pending = null;
    });
  }
  return pending;
}

/**
 * Gọi dịch vụ phân tích kèm khóa chung (`CV_ANALYZER_KEY`, đặt giống nhau ở backend và dịch vụ Python). Sai khóa là lỗi
 * cấu hình: ném lỗi để nơi gọi trả 503, không trả 401 về FE (FE hiểu 401 là hết phiên đăng nhập).
 */
export async function analyzerFetch(path, init = {}) {
  const key = String(process.env.CV_ANALYZER_KEY || "").trim();
  const res = await fetch(`${process.env.CV_ANALYZER_URL || "http://localhost:8000"}${path}`, {
    ...init,
    headers: { ...init.headers, ...(key ? { "X-Analyzer-Key": key } : {}) },
  });
  if (res.status === 401) throw new Error("analyzer_key_mismatch: CV_ANALYZER_KEY của backend và dịch vụ Python không khớp");
  return res;
}

/** Đánh thức sớm khi người dùng mở trang CV (không chờ kết quả, không ném lỗi). */
export function warmAnalyzer() {
  void ensureAnalyzerAwake();
}

/** Lần gọi vừa rồi hỏng: lần sau kiểm tra lại thay vì tin là đang thức. */
export function markAnalyzerDown() {
  lastAwakeAt = 0;
}

/**
 * Lỗi 503 giữ nguyên thông báo ở production (`formatApiError` chỉ giữ chữ khi lỗi có `error`). Dùng 503, không dùng
 * 502/504: proxy phía trước có thể thay nội dung hai mã đó bằng trang lỗi riêng, FE không đọc được lý do.
 */
export function analyzerUnavailable(message) {
  return Object.assign(httpError(503, message), { error: message });
}
