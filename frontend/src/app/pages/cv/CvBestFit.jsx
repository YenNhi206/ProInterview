import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, ChevronDown, FileText, Loader2, RefreshCw, Trophy, X } from "lucide-react";
import { cvsApi } from "../../api/cvsApi.js";
import { bestFitCvs } from "../../api/cvApi.js";
import { sortCvs } from "../../utils/cv/cvVault.js";
import {
  BEST_FIT_JD_MAX,
  BEST_FIT_MAX_CVS,
  bestFitInputError,
  cvContentText,
  setBestFitHandoff,
  toggleCvSelection,
  txtFileName,
} from "../../utils/cv/bestFit.js";
import "../../../styles/mentorship-requests.css";
import "../../../styles/cv-vault.css";
import "../../../styles/cv-best-fit.css";
import { CvHubTabs } from "../../components/cv/CvHubTabs.jsx";
import { CUSTOMER_SHELL_GUTTER, CUSTOMER_SHELL_MAX } from "../../components/layout/customerShellLayout";
import {
  CUSTOMER_PAGE_TITLE_CLASS,
  CUSTOMER_PAGE_TITLE_BASE,
  CUSTOMER_PAGE_TITLE_ACCENT,
} from "../../components/layout/CustomerPageHeader.jsx";

/** Dựng File của CV để đưa sang trang phân tích chi tiết: bản mà bảng xếp hạng đã dùng (`source` trong kết quả). */
async function cvToFile(cv, source) {
  if (cv.fileUrl && source !== "web") {
    const res = await fetch(cv.fileUrl);
    if (!res.ok) throw new Error("Không tải được tệp CV.");
    const blob = await res.blob();
    return new File([blob], cv.fileName || "cv.pdf", { type: cv.mimeType || blob.type || "application/pdf" });
  }
  const text = cvContentText(cv.content);
  if (!text) throw new Error("CV này chưa có nội dung để phân tích.");
  return new File([text], txtFileName(cv.title), { type: "text/plain" });
}

/** Mức điểm để tô màu: tốt (≥ 70), khá (≥ 50), thấp. */
function scoreTone(score) {
  if (score === null || score === undefined) return "none";
  if (score >= 70) return "good";
  if (score >= 50) return "fair";
  return "low";
}

/** Một CV trong bảng xếp hạng: CV hợp nhất mở sẵn chi tiết, CV khác bấm để xem. */
function RankCard({ r, cv, best, opening, onOpen }) {
  const [open, setOpen] = useState(best);
  const score = r.score === null || r.score === undefined ? null : Math.round(r.score);
  const tone = scoreTone(score);
  const hasDetail = !r.error && (r.reason || r.strengths?.length || r.gaps?.length || r.matchingSkills?.length || r.missingSkills?.length);
  return (
    <li className={`mr-panel cv-bf-rank tone-${tone}${best ? " is-best" : ""}`}>
      <div className="cv-bf-rank-head">
        <span className="cv-bf-rank-no" aria-label={`Hạng ${r.rank}`}>{best ? <Trophy size={18} aria-hidden /> : r.rank}</span>
        <div className="cv-bf-rank-title">
          <div className="cv-bf-rank-name">
            <h3>{r.title || cv?.title || "CV"}</h3>
            {best && <span className="cv-bf-badge"><CheckCircle2 size={12} aria-hidden /> Hợp nhất</span>}
          </div>
          {(cv?.targetRole || cv?.fileName) && (
            <span className="cv-bf-rank-sub">{[cv?.targetRole, cv?.fileName].filter(Boolean).join(" · ")}</span>
          )}
          {cv?.fileUrl && !r.error && r.source === "web" && (
            <span className="cv-bf-rank-sub">Chấm theo bản bạn đã sửa trên web, không phải tệp gốc.</span>
          )}
          <div className="cv-bf-bar" aria-hidden><span style={{ width: `${score ?? 0}%` }} /></div>
        </div>
        <span className="cv-bf-score">{score === null ? "—" : score}<small>/100</small></span>
      </div>

      {r.error && <p className="cv-bf-error">{r.error}</p>}

      {hasDetail && open && (
        <div className="cv-bf-detail">
          {r.reason && <p className="cv-bf-reason">{r.reason}</p>}
          {(r.strengths?.length > 0 || r.gaps?.length > 0) && (
            <div className="cv-bf-cols">
              {r.strengths?.length > 0 && (
                <div className="cv-bf-box is-good">
                  <h4><Check size={14} aria-hidden /> Điểm mạnh</h4>
                  <ul>{r.strengths.map((x) => <li key={x}>{x}</li>)}</ul>
                </div>
              )}
              {r.gaps?.length > 0 && (
                <div className="cv-bf-box is-gap">
                  <h4><AlertTriangle size={14} aria-hidden /> Còn thiếu</h4>
                  <ul>{r.gaps.map((x) => <li key={x}>{x}</li>)}</ul>
                </div>
              )}
            </div>
          )}
          {r.matchingSkills?.length > 0 && (
            <div className="cv-bf-skillrow">
              <span className="cv-bf-skilllabel">Kỹ năng khớp</span>
              <div className="cv-bf-skills">{r.matchingSkills.map((s) => <span key={`m-${s}`} className="is-match"><Check size={11} aria-hidden /> {s}</span>)}</div>
            </div>
          )}
          {r.missingSkills?.length > 0 && (
            <div className="cv-bf-skillrow">
              <span className="cv-bf-skilllabel">Kỹ năng thiếu</span>
              <div className="cv-bf-skills">{r.missingSkills.map((s) => <span key={`x-${s}`} className="is-missing"><X size={11} aria-hidden /> {s}</span>)}</div>
            </div>
          )}
        </div>
      )}

      <div className="cv-bf-rank-actions">
        {hasDetail ? (
          <button type="button" data-button-surface="none" className="cv-bf-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <ChevronDown size={15} aria-hidden className={open ? "rotate-180" : ""} /> {open ? "Thu gọn" : "Xem nhận xét"}
          </button>
        ) : <span />}
        <button
          type="button"
          data-button-surface="none"
          className={best ? "mr-primary" : "mr-secondary"}
          disabled={Boolean(opening) || Boolean(r.error)}
          onClick={onOpen}
        >
          {opening === r.cvId ? <Loader2 size={14} className="cv-spin" /> : null}
          Phân tích chi tiết <ArrowRight size={14} />
        </button>
      </div>
    </li>
  );
}

/**
 * PR-12: chọn 2–5 CV trong kho, dán JD, xếp hạng CV hợp nhất (`POST /api/cv/best-fit`, PR-05),
 * rồi mở phân tích chi tiết CV + JD (`/cv-analysis/jd`) với CV và JD đã điền sẵn.
 */
export function CvBestFit() {
  const navigate = useNavigate();
  const [cvs, setCvs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState([]);
  const [jdText, setJdText] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [opening, setOpening] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    cvsApi.list().then((res) => {
      if (!active) return;
      if (res.success) {
        const list = sortCvs(res.cvs || []);
        setCvs(list);
        // Chọn sẵn tối đa 3 CV mới nhất cho người có nhiều CV.
        setSelected((prev) => (prev.length ? prev : list.slice(0, Math.min(3, BEST_FIT_MAX_CVS)).map((c) => c.id)));
      } else setLoadError(res.error || "Không tải được kho CV.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [reload]);

  const resultRef = useRef(null);
  // Có kết quả thì cuộn xuống để người dùng thấy ngay CV hợp nhất.
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);

  const inputError = bestFitInputError(selected, jdText);
  const byId = new Map(cvs.map((c) => [c.id, c]));

  async function run() {
    if (running || inputError) return;
    setRunning(true);
    setError("");
    setResult(null);
    const res = await bestFitCvs({ cvIds: selected, jdText: jdText.trim() });
    setRunning(false);
    if (res.success) setResult(res.bestFit);
    else setError(res.error);
  }

  async function openDetail(cvId) {
    const cv = byId.get(cvId);
    if (!cv) return;
    setOpening(cvId);
    setError("");
    try {
      const cvFile = await cvToFile(cv, result?.ranking.find((r) => r.cvId === cvId)?.source);
      const jdFile = new File([jdText.trim()], "jd.txt", { type: "text/plain" });
      setBestFitHandoff({ cvFile, jdFile, cvTitle: cv.title });
      navigate("/cv-analysis/jd?from=best-fit");
    } catch (e) {
      setError(e.message || "Không mở được phân tích chi tiết.");
      setOpening("");
    }
  }

  return (
    <div className={`${CUSTOMER_SHELL_GUTTER} pb-24 pt-8 sm:pt-12`}>
    <div className={`${CUSTOMER_SHELL_MAX} mr-page cv-vault cv-vault-shell cv-best-fit`}>
      <CvHubTabs active="compare" className="mb-5" />
      <header className="cv-vault-header mb-6">
        <div>
          <h1 className={`font-headline ${CUSTOMER_PAGE_TITLE_CLASS} tracking-tight`}>
            <span className={CUSTOMER_PAGE_TITLE_BASE}>So sánh</span>{" "}
            <span className={CUSTOMER_PAGE_TITLE_ACCENT}>CV với JD</span>
          </h1>
          <p className="mt-2 text-sm sm:text-base font-medium text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
            Chọn 2–{BEST_FIT_MAX_CVS} CV, dán JD: hệ thống cho biết CV nào hợp nhất.
          </p>
        </div>
      </header>

      {loadError && (
        <div className="mr-error" role="alert">
          {loadError}
          <button data-button-surface="none" onClick={() => setReload((v) => v + 1)}><RefreshCw size={14} /> Tải lại</button>
        </div>
      )}

      {loading ? (
        <div className="mr-loading" role="status">Đang tải kho CV…</div>
      ) : cvs.length < 2 ? (
        <div className="mr-empty mr-panel">
          <FileText size={30} />
          <h2>Cần ít nhất 2 CV trong kho</h2>
          <p>Bạn đang có {cvs.length} CV. Tải thêm phiên bản CV để so sánh, hoặc phân tích một CV với JD.</p>
          <div className="cv-bf-empty-actions">
            <Link to="/cvs" className="mr-primary">Tải CV vào kho</Link>
            <Link to="/cv-analysis/jd" className="mr-text-button">Phân tích một CV với JD →</Link>
          </div>
        </div>
      ) : (
        <>
          <section className="mr-panel cv-bf-form" aria-labelledby="cv-bf-step1">
            <h2 id="cv-bf-step1"><span className="cv-bf-step">1</span> Chọn CV để so sánh <small>Đã chọn {selected.length}/{BEST_FIT_MAX_CVS}</small></h2>
            <ul className="cv-bf-pick">
              {cvs.map((cv) => {
                const checked = selected.includes(cv.id);
                const disabled = !checked && selected.length >= BEST_FIT_MAX_CVS;
                return (
                  <li key={cv.id}>
                    <label className={`cv-bf-option${checked ? " is-checked" : ""}${disabled ? " is-disabled" : ""}`}>
                      <input type="checkbox" className="sr-only" checked={checked} disabled={disabled || running} onChange={() => setSelected((s) => toggleCvSelection(s, cv.id))} />
                      <span className="cv-bf-check" aria-hidden>{checked ? <CheckCircle2 size={20} /> : null}</span>
                      <span className="cv-bf-option-text">
                        <strong>{cv.title}</strong>
                        <span>{cv.targetRole || "Chưa đặt vị trí"} · {cv.fileName || "CV soạn trên ProInterview"}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>

            <h2><span className="cv-bf-step">2</span> Dán mô tả công việc (JD)</h2>
            <label className="sr-only" htmlFor="cv-bf-jd">Mô tả công việc</label>
            <textarea
              id="cv-bf-jd"
              rows={7}
              maxLength={BEST_FIT_JD_MAX}
              value={jdText}
              disabled={running}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Dán nội dung tin tuyển dụng: vị trí, yêu cầu kỹ năng, kinh nghiệm, trách nhiệm…"
            />
            <div className="cv-bf-submit">
              <p className="cv-bf-hint">{inputError || "Không trừ lượt phân tích CV. Có thể mất tới 1 phút."}</p>
              <button type="button" data-button-surface="none" className="mr-primary" disabled={Boolean(inputError) || running} onClick={run}>
                {running ? <><Loader2 size={15} className="cv-spin" /> Đang xếp hạng…</> : <><Trophy size={15} /> Xếp hạng CV</>}
              </button>
            </div>
          </section>

          {error && <div className="mr-error" role="alert">{error}</div>}

          {result && (
            <section ref={resultRef} className="cv-bf-results" aria-labelledby="cv-bf-result-title" aria-live="polite">
              <div className="cv-bf-results-head">
                <h2 id="cv-bf-result-title"><Trophy size={18} aria-hidden /> Kết quả xếp hạng</h2>
                <span className="cv-bf-results-meta">{result.ranking.length} CV · điểm trên 100</span>
              </div>
              {result.mode === "skills" && result.bestCvId && (
                <p className="cv-bf-note">AI chưa chấm được lần này, kết quả xếp theo mức khớp kỹ năng.</p>
              )}
              <ol className="cv-bf-ranking">
                {result.ranking.map((r) => (
                  <RankCard
                    key={r.cvId}
                    r={r}
                    cv={byId.get(r.cvId)}
                    best={r.cvId === result.bestCvId}
                    opening={opening}
                    onOpen={() => openDetail(r.cvId)}
                  />
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
    </div>
  );
}
