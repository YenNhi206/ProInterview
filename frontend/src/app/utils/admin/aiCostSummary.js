/**
 * Mục "Chi phí AI" ở /admin/analytics (AIS-08): tóm tắt `GET /api/admin/cost-dashboard`.
 *
 * - Ngày trong API là ngày UTC (`$dateToString` mặc định UTC), nên "hôm nay" so theo ngày UTC hiện tại.
 *   Không dùng `todayCostUsd` của API: field đó lấy ngày cuối cùng có dữ liệu, hôm nay chưa có lời gọi AI
 *   thì vẫn hiện số của hôm trước.
 * - Chi phí 0 USD mà có lượt gọi (thường là video ElevenLabs chưa cấu hình giá, AI-16) không phải "miễn phí":
 *   trả `unpricedKinds` để giao diện ghi chú.
 */

export const AI_COST_KIND_LABELS = Object.freeze({
  llm_call: "Gọi LLM (chấm điểm, sinh câu, gợi ý)",
  tts_elevenlabs: "Giọng đọc ElevenLabs",
  avatar_video_did: "Video avatar D-ID",
  avatar_video_elevenlabs: "Video avatar ElevenLabs",
  rubric_scoring: "Chấm rubric doanh nghiệp",
  course_prescreen: "AI sàng lọc khóa học",
});

export function aiCostKindLabel(kind) {
  return AI_COST_KIND_LABELS[kind] || kind || "Khác";
}

const round4 = (n) => Math.round((Number(n) || 0) * 10_000) / 10_000;

/** Ngày UTC dạng YYYY-MM-DD, cùng định dạng khóa ngày của API. */
export function utcDayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

/**
 * @param {{ byDayAndKind?: { day: string, kind: string, costUsd: number, count: number }[],
 *   kindThresholds?: { kind: string, costUsd: number, count: number, maxDailyUsd: number, maxDailyCount: number, exceeded: boolean }[] } | null} dashboard
 * @param {{ now?: Date | number }} [options]
 */
export function summarizeAiCost(dashboard, { now = Date.now() } = {}) {
  const rows = Array.isArray(dashboard?.byDayAndKind) ? dashboard.byDayAndKind : [];
  const todayKey = utcDayKey(now);
  const yesterdayKey = utcDayKey(new Date(now).getTime() - 86_400_000);

  const kinds = new Map();
  let totalUsd = 0;
  let totalCount = 0;
  let todayUsd = 0;
  let yesterdayUsd = 0;
  for (const r of rows) {
    const cost = Number(r.costUsd) || 0;
    const count = Number(r.count) || 0;
    totalUsd += cost;
    totalCount += count;
    if (r.day === todayKey) todayUsd += cost;
    if (r.day === yesterdayKey) yesterdayUsd += cost;
    const k = kinds.get(r.kind) || { kind: r.kind, costUsd: 0, count: 0 };
    k.costUsd += cost;
    k.count += count;
    kinds.set(r.kind, k);
  }

  const byKind = [...kinds.values()]
    .map((k) => ({
      ...k,
      costUsd: round4(k.costUsd),
      label: aiCostKindLabel(k.kind),
      sharePct: totalUsd > 0 ? Math.round((k.costUsd / totalUsd) * 100) : 0,
    }))
    .sort((a, b) => b.costUsd - a.costUsd || b.count - a.count);

  const thresholds = (Array.isArray(dashboard?.kindThresholds) ? dashboard.kindThresholds : []).map((t) => ({
    ...t,
    label: aiCostKindLabel(t.kind),
  }));

  return {
    totalUsd: round4(totalUsd),
    totalCount,
    todayUsd: round4(todayUsd),
    yesterdayUsd: round4(yesterdayUsd),
    /** Hôm nay gấp hơn 2 lần hôm qua (cùng quy tắc cảnh báo Slack của costLedgerService). */
    spike: yesterdayUsd > 0 && todayUsd > yesterdayUsd * 2,
    byKind,
    unpricedKinds: byKind.filter((k) => k.count > 0 && k.costUsd === 0).map((k) => k.label),
    thresholds,
    exceededThresholds: thresholds.filter((t) => t.exceeded),
  };
}

/** USD: dưới 1 đô hiện 4 chữ số thập phân (chi phí mỗi lời gọi rất nhỏ), từ 1 đô trở lên hiện 2. */
export function formatUsd(value) {
  const n = Number(value) || 0;
  const digits = Math.abs(n) > 0 && Math.abs(n) < 1 ? 4 : 2;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: digits })}`;
}
