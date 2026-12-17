import React, { useEffect, useMemo, useState } from "react";
import { ClipboardList, Plus, Trash2 } from "lucide-react";
import { recordLearningPathAssessment } from "../../api/learningPathsApi.js";
import { competencyOptions, shrmLabel } from "../../utils/learningPath/learningPathEditor.js";
import {
  ASSESSMENT_MAX_SCORES, assessmentErrors, assessmentPayload, initialAssessmentRows, scoreLabel,
} from "../../utils/learningPath/assessmentResult.js";

/**
 * M-02 / LP-21: đánh giá đầu vào sau buổi 0đ, chấm theo bộ tiêu chí LP-01 (thang 0–5).
 * Mentor tự chọn năng lực cần chấm; lần đầu điền sẵn năng lực gợi ý (LP-23). Lưu qua `PUT /:id/assessment`.
 */
export function AssessmentResultPanel({ path, assessmentStatus, editable, framework, hints, onSaved }) {
  const saved = path?.assessmentResult ?? null;
  const [rows, setRows] = useState(() => initialAssessmentRows(saved, null));
  const [summary, setSummary] = useState(saved?.summary || "");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Chưa ghi lần nào và gợi ý vừa tải xong: điền sẵn (nếu mentor chưa tự sửa).
  useEffect(() => {
    if (!saved && !touched && hints) setRows(initialAssessmentRows(null, hints));
  }, [hints, saved, touched]);

  const options = useMemo(() => competencyOptions(framework), [framework]);
  const unused = options.filter((o) => !rows.some((r) => r.shrmKey === o.key));
  const levels = framework?.levels || [0, 1, 2, 3, 4, 5].map((score) => ({ score }));
  const completed = assessmentStatus === "completed";
  const canEdit = editable && completed && Boolean(path?.id);

  const change = (updater) => { setTouched(true); setNotice(""); setRows(updater); };

  async function onSave() {
    const problems = assessmentErrors(rows);
    if (problems.length) { setError(problems.join(" ")); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const { learningPath } = await recordLearningPathAssessment(path.id, assessmentPayload(rows, summary));
      setTouched(false);
      setRows(initialAssessmentRows(learningPath.assessmentResult, null));
      setNotice("Đã lưu đánh giá đầu vào.");
      onSaved?.(learningPath);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mr-panel lp-block lp-assessment" aria-labelledby="lp-assessment-title">
      <div className="lp-block-heading">
        <div>
          <span className="mr-eyebrow"><ClipboardList size={13} aria-hidden /> Buổi 0đ</span>
          <h2 id="lp-assessment-title">Đánh giá đầu vào</h2>
        </div>
        {saved?.recordedAt && (
          <span className="lp-counter">Ghi lúc {new Date(saved.recordedAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}</span>
        )}
      </div>

      {!path?.id ? (
        <p className="lp-field-hint">Lưu bản nháp lộ trình trước, rồi ghi đánh giá đầu vào sau buổi 0đ.</p>
      ) : canEdit ? (
        <>
          <p className="lp-field-hint">
            Chấm mức hiện tại của mentee theo thang 0–5 của bộ tiêu chí (đạt từ mức {framework?.passThreshold ?? 3}).
            Mentee thấy đánh giá này khi bạn gửi lộ trình.
          </p>
          {rows.length > 0 ? (
            <ul className="lp-assess-list">
              {rows.map((row, i) => (
                <li key={row.shrmKey} className="lp-assess-row">
                  <strong>{shrmLabel(row.shrmKey, framework)}</strong>
                  <label className="sr-only" htmlFor={`lp-assess-score-${row.shrmKey}`}>Mức của {shrmLabel(row.shrmKey, framework)}</label>
                  <select
                    id={`lp-assess-score-${row.shrmKey}`}
                    value={row.score}
                    onChange={(e) => change((prev) => prev.map((r, j) => (j === i ? { ...r, score: e.target.value } : r)))}
                  >
                    <option value="">— Chọn mức —</option>
                    <option value="null">{framework?.nullLabel || "Chưa đủ dữ liệu"}</option>
                    {levels.map((l) => <option key={l.score} value={String(l.score)}>{l.score}{l.label ? ` · ${l.label}` : ""}</option>)}
                  </select>
                  <input
                    aria-label={`Ghi chú cho ${shrmLabel(row.shrmKey, framework)}`}
                    maxLength={1000}
                    value={row.note}
                    placeholder="Ghi chú (tùy chọn)"
                    onChange={(e) => change((prev) => prev.map((r, j) => (j === i ? { ...r, note: e.target.value } : r)))}
                  />
                  <button
                    type="button"
                    data-button-surface="none"
                    className="lp-icon-btn is-danger"
                    aria-label={`Bỏ ${shrmLabel(row.shrmKey, framework)}`}
                    title="Bỏ năng lực này"
                    onClick={() => change((prev) => prev.filter((_, j) => j !== i))}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="lp-empty-sessions">Chưa chọn năng lực nào. Thêm năng lực bạn đã quan sát được trong buổi 0đ.</p>
          )}

          {rows.length < ASSESSMENT_MAX_SCORES && unused.length > 0 && (
            <label className="lp-assess-add">
              <span><Plus size={13} aria-hidden /> Thêm năng lực</span>
              <select
                value=""
                onChange={(e) => {
                  const key = e.target.value;
                  if (key) change((prev) => [...prev, { shrmKey: key, score: "", note: "" }]);
                }}
              >
                <option value="">— Chọn năng lực —</option>
                {unused.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
            </label>
          )}

          <label>Nhận xét chung
            <textarea
              rows={3}
              maxLength={2000}
              value={summary}
              onChange={(e) => { setTouched(true); setNotice(""); setSummary(e.target.value); }}
              placeholder="Ví dụ: Nền tảng Node.js tốt, cần luyện trình bày dự án theo STAR."
            />
          </label>

          {error && <p className="lp-assess-error" role="alert">{error}</p>}
          {notice && <p className="lp-assess-notice" role="status">{notice}</p>}
          <div className="lp-picker-actions">
            <button type="button" data-button-surface="none" className="mr-primary" disabled={busy || rows.length === 0} onClick={onSave}>
              {busy ? "Đang lưu…" : saved ? "Cập nhật đánh giá" : "Lưu đánh giá đầu vào"}
            </button>
          </div>
        </>
      ) : saved ? (
        <>
          <dl className="lp-feedback-scores lp-assess-readonly">
            {saved.scores.map((r) => (
              <div key={r.shrmKey}>
                <dt>{shrmLabel(r.shrmKey, framework)}</dt>
                <dd>{scoreLabel(r.score, framework)}{r.note ? ` · ${r.note}` : ""}</dd>
              </div>
            ))}
          </dl>
          {saved.summary && <p className="lp-shares">{saved.summary}</p>}
          {editable && !completed && <p className="lp-field-hint">Buổi 0đ chưa hoàn thành nên chưa sửa được đánh giá.</p>}
        </>
      ) : (
        <p className="lp-field-hint">
          {editable ? "Ghi được sau khi buổi đánh giá 0đ hoàn thành." : "Mentor chưa ghi đánh giá đầu vào cho lộ trình này."}
        </p>
      )}
    </section>
  );
}
