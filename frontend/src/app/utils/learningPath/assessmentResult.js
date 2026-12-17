/**
 * M-02 / LP-21: đánh giá đầu vào sau buổi 0đ (API `PUT /api/learning-paths/:id/assessment`).
 * Ở form, `score` là chuỗi của <select>: "" = chưa chọn, "null" = chưa đủ dữ liệu, "0".."5" = mức.
 */
export const ASSESSMENT_MAX_SCORES = 10;

/** Dòng ban đầu: đánh giá đã lưu; chưa có thì năng lực gợi ý (LP-23) chưa đạt, tối đa 10. */
export function initialAssessmentRows(saved, hints) {
  if (saved?.scores?.length) {
    return saved.scores.map((r) => ({ shrmKey: r.shrmKey, score: r.score === null || r.score === undefined ? "null" : String(r.score), note: r.note || "" }));
  }
  const seen = new Set();
  const rows = [];
  for (const hint of hints?.items || []) {
    if (!hint?.shrmKey || hint.status === "met" || seen.has(hint.shrmKey)) continue;
    seen.add(hint.shrmKey);
    rows.push({ shrmKey: hint.shrmKey, score: "", note: "" });
    if (rows.length >= ASSESSMENT_MAX_SCORES) break;
  }
  return rows;
}

/** Lỗi chặn lưu (cùng điều kiện backend). */
export function assessmentErrors(rows) {
  const list = rows || [];
  if (!list.length) return ["Chọn ít nhất 1 năng lực để chấm."];
  if (list.length > ASSESSMENT_MAX_SCORES) return [`Chấm tối đa ${ASSESSMENT_MAX_SCORES} năng lực.`];
  const missing = list.filter((r) => r.score === "" || r.score === undefined);
  return missing.length ? [`Còn ${missing.length} năng lực chưa chọn mức (chọn "Chưa đủ dữ liệu" nếu chưa quan sát được, hoặc bỏ dòng đó).`] : [];
}

export function assessmentPayload(rows, summary) {
  return {
    scores: (rows || []).map((r) => ({
      shrmKey: r.shrmKey,
      score: r.score === "null" ? null : Number(r.score),
      note: String(r.note || "").trim(),
    })),
    summary: String(summary || "").trim(),
  };
}

/** "3 · Đạt" theo nhãn mức của bộ tiêu chí; `null` → nhãn "chưa đủ dữ liệu". */
export function scoreLabel(score, framework) {
  if (score === null || score === undefined) return framework?.nullLabel || "Chưa đủ dữ liệu";
  const label = framework?.levels?.find((l) => l.score === score)?.label;
  return label ? `${score} · ${label}` : String(score);
}
