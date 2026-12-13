/**
 * Nhãn và tính toán cho trang Kiểm soát AI và Dữ liệu dạy AI của Platform Moderator (đề xuất bd).
 * API: GET /api/moderator/ai-control, /prompts, /prompts/:key/examples, /ai-benchmark.
 */

/** Cổng con người của một điểm AI (`config/aiTouchpoints.js` ở backend). */
export const GATE = {
  before_use: { label: "Duyệt trước khi dùng", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" },
  before_visible: { label: "Người chốt trước khi hiện", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" },
  bounded: { label: "Chỉ chọn trong tập đã duyệt", className: "border-sky-500/30 bg-sky-500/10 text-sky-700" },
  after_report: { label: "Kiểm sau khi bị báo", className: "border-amber-500/30 bg-amber-500/10 text-amber-700" },
  none: { label: "Chưa có cổng", className: "border-rose-500/30 bg-rose-500/10 text-rose-700" },
};
export const gateOf = (type) => GATE[type] ?? GATE.none;

/** Kênh bật một bản prompt. */
export const CHANNEL = {
  proposal: { label: "Duyệt đề xuất", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" },
  rollback: { label: "Rollback đề xuất", className: "border-sky-500/30 bg-sky-500/10 text-sky-700" },
  sync: { label: "Bản gốc từ mã nguồn", className: "border-slate-400/40 bg-slate-500/10 text-slate-600" },
  script: { label: "Bật bằng script, ngoài luồng duyệt", className: "border-rose-500/30 bg-rose-500/10 text-rose-700" },
};
export const channelOf = (channel) => CHANNEL[channel] ?? CHANNEL.script;

export const DAY_OPTIONS = [7, 30, 90];

/** 0,1234 → "12,3%"; null → "—". */
export function formatRate(rate) {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return "—";
  return `${(rate * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

/** Chi phí USD: null = không đo được (service Python không ghi CostEvent). */
export function formatUsd(usd) {
  if (usd === null || usd === undefined) return "Chưa đo";
  if (usd === 0) return "$0";
  return `$${usd.toLocaleString("en-US", { minimumFractionDigits: usd < 1 ? 3 : 2, maximumFractionDigits: usd < 1 ? 3 : 2 })}`;
}

/** Mức cảnh báo tỉ lệ bị sửa: ≥ 30% đỏ, ≥ 15% vàng. Không đủ mẫu (< 5) thì không tô. */
export function correctionTone(correction) {
  if (!correction || !Number.isFinite(correction.rate) || (correction.sample ?? 0) < 5) return "neutral";
  if (correction.rate >= 0.3) return "high";
  if (correction.rate >= 0.15) return "medium";
  return "low";
}

/** "Mod A · 12/12/2026 09:30" hoặc mô tả không có người. */
export function activationWho(activation) {
  if (!activation) return "Chưa bật lần nào, đang chạy bản trong mã nguồn";
  if (activation.by?.name) return activation.by.name;
  if (activation.channel === "sync") return "Đồng bộ từ mã nguồn";
  return "Không ghi người bật";
}

/** Điểm AI cần moderator chú ý: không có cổng, có lần bật ngoài luồng duyệt, hoặc bị sửa nhiều. */
export function touchpointAlerts(t) {
  const alerts = [];
  if (t.gate?.type === "none") alerts.push("AI chạy không qua người kiểm.");
  const outside = (t.prompts ?? []).reduce((s, p) => s + (p.outsideReviewCount ?? 0), 0);
  if (outside) alerts.push(`${outside} lần bật prompt ngoài luồng duyệt.`);
  if (correctionTone(t.correction) === "high") alerts.push(`Bị sửa ${formatRate(t.correction.rate)} kết quả.`);
  if (t.key === "cv_analysis" && !t.externalPrompt?.version) alerts.push("Chưa ghi được phiên bản prompt của service Python.");
  return alerts;
}

/** Ô nhập lý do gỡ ví dụ: lỗi hoặc null (khớp DTO backend: 10–500 ký tự). */
export function removalReasonError(reason) {
  const text = String(reason ?? "").trim();
  if (text.length < 10) return "Ghi lý do gỡ ít nhất 10 ký tự.";
  if (text.length > 500) return "Lý do tối đa 500 ký tự.";
  return null;
}

const SOURCE_KIND = {
  few_shot: "Rút từ lượt kiểm duyệt",
  rubric_anchor: "Ví dụ neo từ rubric doanh nghiệp",
};

/** Mô tả nguồn một ví dụ dạy AI. */
export function exampleSourceText(source) {
  if (!source || source.type !== "proposal") return "Có sẵn trong bản gốc";
  const kind = SOURCE_KIND[source.kind] ?? "Đề xuất cải tiến";
  const evidence = source.kind === "rubric_anchor"
    ? `${source.companyCount ?? 0} doanh nghiệp`
    : `${source.evidenceCount ?? 0} lượt kiểm duyệt`;
  return `${kind} · ${evidence}`;
}

/** Tỉ lệ dạng 0..1 từ backtest → "%" (exact) hoặc số lệch (MAE). */
export function formatMae(mae) {
  return Number.isFinite(mae) ? mae.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) : "—";
}
