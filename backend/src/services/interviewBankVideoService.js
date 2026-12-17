/**
 * IV-19: render trước video avatar cho câu `approved` của ngân hàng fresher (câu chung `orgId: null` có `stage`, IV-02),
 * lời dẫn đã duyệt (`config/interviewPromptLines.js`) và câu đào sâu đã duyệt (`config/interviewProbes.js`), × 2 giới tính.
 *
 * Video câu cache theo chữ câu + ảnh + giọng (`buildCacheKey`), dùng chung mọi buổi: render một lần thì buổi sau
 * vào phòng chỉ đọc cache, không gọi provider. Câu đã có cache không tốn credit khi chạy lại.
 * CostEvent ghi `metadata.videoScope: "interview_bank"` (cảnh báo render baseline không đếm scope này).
 */
import { QuestionBank } from "../models/QuestionBank.js";
import { INTERVIEW_PROMPT_LINES } from "../config/interviewPromptLines.js";
import { PROBE_LINES } from "../config/interviewProbes.js";
import { activeAvatarProviderName, hasCachedVideo } from "./avatarService.js";
import { calcAvatarVideoCost } from "./costCalculator.js";
import { WARM_GENDERS, warmCompanyQuestionTexts } from "./companyQuestionVideoService.js";

/** Lời dẫn chỉ hiện chữ trên màn hình, không phát nên không render video. */
const TEXT_ONLY_LINE_KEYS = new Set(["mic_issue"]);

/** Tốc độ đọc ước tính để tính thời lượng video (ElevenLabs tính theo giây). */
const WORDS_PER_SECOND = 2.5;

const unique = (texts) => [...new Set(texts.map((t) => String(t ?? "").trim()).filter(Boolean))];

/** Chữ cần render: câu ngân hàng fresher đã duyệt, lời dẫn và câu đào sâu đã duyệt. */
export async function listInterviewBankVideoTexts() {
  const questions = await QuestionBank.find({ status: "approved", orgId: null, stage: { $ne: null } }).select("text").lean();
  const lines = Object.entries(INTERVIEW_PROMPT_LINES)
    .filter(([key]) => !TEXT_ONLY_LINE_KEYS.has(key))
    .map(([, text]) => text);
  // IV-15: câu đào sâu đã duyệt cũng phát bằng video để cả buổi một giọng.
  lines.push(...Object.values(PROBE_LINES).map((p) => p.text));
  return { questions: unique(questions.map((q) => q.text)), lines: unique(lines) };
}

export function estimateVideoSeconds(text) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(3, Math.ceil(words / WORDS_PER_SECOND));
}

/**
 * Đếm video chưa có cache và chi phí ước tính để render chúng (không render).
 * @returns {Promise<{ total: number, cached: number, toRender: number, estimatedUsd: number, priceUnconfigured: boolean, provider: string }>}
 */
export async function planInterviewBankWarmup(texts, { hasCached = hasCachedVideo, provider = activeAvatarProviderName() } = {}) {
  const summary = { total: 0, cached: 0, toRender: 0, estimatedUsd: 0, priceUnconfigured: false, provider };
  for (const gender of WARM_GENDERS) {
    for (const text of unique(texts)) {
      summary.total += 1;
      if (await hasCached(text, { gender })) {
        summary.cached += 1;
        continue;
      }
      summary.toRender += 1;
      const cost = calcAvatarVideoCost(false, { provider, seconds: estimateVideoSeconds(text) });
      summary.estimatedUsd += cost.usd;
      if (cost.priceUnconfigured) summary.priceUnconfigured = true;
    }
  }
  summary.estimatedUsd = Math.round(summary.estimatedUsd * 100) / 100;
  return summary;
}

/** Render (hoặc xác nhận đã cache) video cho danh sách chữ, cả 2 giới tính, scope `interview_bank`. */
export function warmInterviewBankTexts(texts, { log = null } = {}) {
  return warmCompanyQuestionTexts(texts, { log, videoScope: "interview_bank" });
}
