import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Download, FileText, Loader2, Plus, RefreshCw, Save, Sparkles, Trash2, Wand2 } from "lucide-react";
import { cvsApi } from "../../api/cvsApi.js";
import { saveBlob } from "../../utils/shared/saveBlob.js";
import { tryApi, toastApiError, toastApiSuccess } from "../../utils/shared/apiToast.js";
import {
  appendBullet,
  applyBulletSuggestion,
  applyExtractedContent,
  emptyCertification,
  emptyEducation,
  emptyExperience,
  emptyProject,
  extractBulletSuggestions,
  extractedSectionsLabel,
  findSuggestionTarget,
  isContentChanged,
  isContentEmpty,
  isSuggestionUsed,
  normalizeCvContent,
  pdfFileName,
  replaceInProject,
  splitList,
  toSavePayload,
} from "../../utils/cv/cvEditor.js";
import "../../../styles/mentorship-requests.css";
import "../../../styles/cv-vault.css";
import { PageBreadcrumb } from "../../components/shared/PageBreadcrumb.jsx";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";

/**
 * PR-13: trình sửa CV `/cvs/:id/edit` — sửa theo mục, áp gợi ý AI vào bullet, lưu (mỗi lần lưu nội dung
 * backend tăng `version`, PR-02), tải PDF (PR-09). Logic thuần ở `utils/cv/cvEditor.js`.
 */
export function CvEditor() {
  const { id } = useParams();
  // Mở từ trang kết quả phân tích: `?analysisId=` chọn sẵn lần phân tích đó trong khung gợi ý.
  const [searchParams] = useSearchParams();
  const preferredAnalysisId = searchParams.get("analysisId") || "";
  const [cv, setCv] = useState(null);
  const [saved, setSaved] = useState(null); // nội dung + tiêu đề đã lưu, để biết còn thay đổi chưa lưu
  const [draft, setDraft] = useState(null);
  const [meta, setMeta] = useState({ title: "", targetRole: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [suggestionGroups, setSuggestionGroups] = useState([]);
  const [groupId, setGroupId] = useState("");
  // key gợi ý → { expIndex, bulletIndex, previous } (previous = null khi gợi ý được thêm thành câu mới)
  // hoặc { projIndex, previous } khi câu nằm trong mô tả dự án. Mở lại trang thì nhận ra bằng `usedKeys`.
  const [applied, setApplied] = useState(() => new Map());
  const [dismissed, setDismissed] = useState(() => new Set());
  // Mục kinh nghiệm đang mở (mặc định mục đầu); các mục khác gập lại cho trang ngắn.
  const [openExps, setOpenExps] = useState(() => new Set([0]));
  const toggleExp = (i) =>
    setOpenExps((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const [res, analyses] = await Promise.all([cvsApi.get(id), cvsApi.listAnalyses()]);
    if (res.success && res.cv) {
      const content = normalizeCvContent(res.cv.content);
      // CV tải tệp lên có kỹ năng tách sẵn ở `cv.skills`, `content.skills` còn rỗng: lấy làm giá trị ban đầu
      // để lần lưu đầu không xóa mất kỹ năng (khi lưu gửi cả hai, xem `save`).
      if (content.skills.length === 0 && Array.isArray(res.cv.skills)) content.skills = res.cv.skills.map(String);
      setCv(res.cv);
      setDraft(content);
      setMeta({ title: res.cv.title || "", targetRole: res.cv.targetRole || "" });
      setSaved({ content, title: res.cv.title || "", targetRole: res.cv.targetRole || "" });
    } else {
      setError(res.error || "Không tải được CV.");
    }
    if (analyses.success) {
      const groups = extractBulletSuggestions(analyses.list || analyses.analyses || []);
      setSuggestionGroups(groups);
      const preferred = groups.find((g) => g.analysisId === preferredAnalysisId);
      setGroupId((cur) => cur || preferred?.analysisId || groups[0]?.analysisId || "");
    }
    setLoading(false);
  }, [id, preferredAnalysisId]);

  useEffect(() => {
    load();
  }, [load]);

  const dirty = Boolean(
    saved &&
      draft &&
      (isContentChanged(saved.content, draft) ||
        meta.title.trim() !== saved.title.trim() ||
        meta.targetRole.trim() !== saved.targetRole.trim()),
  );

  // Cảnh báo khi đóng tab lúc còn thay đổi chưa lưu.
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const save = async () => {
    if (!meta.title.trim()) {
      toastApiError("Tên CV không được để trống.");
      return null;
    }
    setSaving(true);
    const content = toSavePayload(draft);
    const res = await tryApi(
      // `skills` cấp ngoài cũng gửi: PDF (PR-09) ưu tiên `cv.skills` hơn `content.skills`.
      () => cvsApi.update(id, { title: meta.title.trim(), targetRole: meta.targetRole.trim(), content, skills: content.skills }),
      { fallback: "Không lưu được CV." },
    );
    setSaving(false);
    if (!res.success) return null;
    const next = normalizeCvContent(res.cv?.content ?? content);
    setCv(res.cv);
    setDraft(next);
    setSaved({ content: next, title: res.cv?.title ?? meta.title.trim(), targetRole: res.cv?.targetRole ?? meta.targetRole.trim() });
    toastApiSuccess(`Đã lưu CV (bản ${res.cv?.version ?? ""}).`);
    return res;
  };

  // PR-08: tách tệp CV gốc thành từng mục và điền vào bản nháp; chưa lưu cho tới khi bấm Lưu.
  const fillFromFile = async () => {
    setExtracting(true);
    const res = await tryApi(() => cvsApi.extractContent(id), { fallback: "Không tách được nội dung từ tệp CV." });
    setExtracting(false);
    if (!res.success || !res.extracted?.content) return;
    setDraft((d) => applyExtractedContent(d, res.extracted.content));
    const label = extractedSectionsLabel(res.extracted.sections);
    toastApiSuccess(`Đã điền ${label || "nội dung"} từ tệp gốc. Kiểm tra lại rồi bấm Lưu.`);
  };

  const downloadPdf = async () => {
    // PDF xuất từ bản đã lưu trên server, nên lưu trước nếu còn thay đổi.
    if (dirty && !(await save())) return;
    setDownloading(true);
    const res = await tryApi(() => cvsApi.downloadPdf(id), { fallback: "Không tải được PDF." });
    setDownloading(false);
    if (!res.success) return;
    saveBlob(res.blob, pdfFileName(meta.title));
  };

  const update = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const setPersonal = (key, value) => setDraft((d) => ({ ...d, personalInfo: { ...d.personalInfo, [key]: value } }));
  const listOps = (key, makeEmpty) => ({
    add: () => setDraft((d) => ({ ...d, [key]: [...d[key], makeEmpty()] })),
    remove: (i) => setDraft((d) => ({ ...d, [key]: d[key].filter((_, j) => j !== i) })),
    move: (i, delta) =>
      setDraft((d) => {
        const list = [...d[key]];
        const j = i + delta;
        if (j < 0 || j >= list.length) return d;
        [list[i], list[j]] = [list[j], list[i]];
        return { ...d, [key]: list };
      }),
    set: (i, field, value) => setDraft((d) => ({ ...d, [key]: d[key].map((x, j) => (j === i ? { ...x, [field]: value } : x)) })),
  });
  const exps = listOps("experiences", emptyExperience);
  const edus = listOps("educations", emptyEducation);
  const projs = listOps("projects", emptyProject);
  const certs = listOps("certifications", emptyCertification);

  const setBullet = (ei, bi, value) =>
    setDraft((d) => ({
      ...d,
      experiences: d.experiences.map((e, i) => (i === ei ? { ...e, bullets: e.bullets.map((b, j) => (j === bi ? value : b)) } : e)),
    }));
  const addBulletLine = (ei) =>
    setDraft((d) => ({ ...d, experiences: d.experiences.map((e, i) => (i === ei ? { ...e, bullets: [...e.bullets, ""] } : e)) }));
  const removeBullet = (ei, bi) =>
    setDraft((d) => ({
      ...d,
      experiences: d.experiences.map((e, i) => (i === ei ? { ...e, bullets: e.bullets.filter((_, j) => j !== bi) } : e)),
    }));

  const group = suggestionGroups.find((g) => g.analysisId === groupId) || null;

  /** Cuộn tới một phần tử và nháy viền để người dùng thấy chỗ vừa đổi. */
  const flash = (elementId) => {
    const bullet = /^cv-bullet-(\d+)-/.exec(elementId);
    if (bullet) setOpenExps((s) => (s.has(Number(bullet[1])) ? s : new Set(s).add(Number(bullet[1]))));
    setTimeout(() => {
      const el = document.getElementById(elementId);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.remove("cv-flash");
      void el.offsetWidth;
      el.classList.add("cv-flash");
      setTimeout(() => el.classList.remove("cv-flash"), 1800);
    }, 60);
  };

  const applySuggestion = (item, key, target) => {
    if (target.projIndex != null) {
      setDraft((d) => replaceInProject(d, target.projIndex, target.previous, item.rewritten));
      setApplied((m) => new Map(m).set(key, { projIndex: target.projIndex, previous: target.previous, rewritten: item.rewritten }));
      flash(`cv-project-${target.projIndex}`);
      return;
    }
    const exp = draft.experiences[target.expIndex];
    if (!exp) return;
    const bulletIndex = target.bulletIndex ?? exp.bullets.length;
    const previous = target.bulletIndex == null ? null : exp.bullets[target.bulletIndex] ?? "";
    setDraft((d) => (target.bulletIndex == null ? appendBullet(d, target.expIndex, item.rewritten) : applyBulletSuggestion(d, target, item.rewritten)));
    setApplied((m) => new Map(m).set(key, { expIndex: target.expIndex, bulletIndex, previous }));
    flash(`cv-bullet-${target.expIndex}-${bulletIndex}`);
  };

  const undoSuggestion = (key) => {
    const entry = applied.get(key);
    if (!entry) return;
    if (entry.projIndex != null) setDraft((d) => replaceInProject(d, entry.projIndex, entry.rewritten, entry.previous));
    else if (entry.previous == null) removeBullet(entry.expIndex, entry.bulletIndex);
    else setBullet(entry.expIndex, entry.bulletIndex, entry.previous);
    setApplied((m) => {
      const next = new Map(m);
      next.delete(key);
      return next;
    });
  };

  const toggleDismiss = (key) =>
    setDismissed((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // Gợi ý mà câu đề xuất đã có trong CV, kể cả áp từ lần sửa trước: coi như đã xử lý.
  const usedKeys = useMemo(() => {
    const keys = new Set();
    if (!group || !draft) return keys;
    group.items.forEach((item, idx) => {
      if (isSuggestionUsed(draft, item.rewritten)) keys.add(`${group.analysisId}-${idx}`);
    });
    return keys;
  }, [group, draft]);

  // Câu trong CV còn gợi ý chưa xử lý: "expIndex-bulletIndex" → key gợi ý (để gắn nhãn cạnh câu).
  const pendingByBullet = useMemo(() => {
    const map = new Map();
    if (!group || !draft) return map;
    group.items.forEach((item, idx) => {
      const key = `${group.analysisId}-${idx}`;
      if (applied.has(key) || usedKeys.has(key) || dismissed.has(key)) return;
      const m = findSuggestionTarget(draft, item.original);
      if (m && m.projIndex == null && !map.has(`${m.expIndex}-${m.bulletIndex}`)) map.set(`${m.expIndex}-${m.bulletIndex}`, key);
    });
    return map;
  }, [group, draft, applied, usedKeys, dismissed]);

  if (loading) {
    return (
      <div className="mr-page cv-vault">
        <div className="mr-loading" role="status">Đang tải CV…</div>
      </div>
    );
  }

  if (error || !draft) {
    return (
      <div className="mr-page cv-vault">
        <PageBreadcrumb className="mb-4" items={[{ label: "Kho CV", to: "/cvs" }]} current="Sửa CV" />
        <div className="mr-error" role="alert">
          {error || "Không tải được CV."}
          <button type="button" data-button-surface="none" onClick={load}><RefreshCw size={14} /> Tải lại</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mr-page cv-vault cv-editor">
      <PageBreadcrumb className="mb-4" items={[{ label: "Kho CV", to: "/cvs" }]} current={cv?.title ? `Sửa ${cv.title}` : "Sửa CV"} />

      <header className="mr-heading">
        <div>
          <h1>Sửa CV</h1>
          <p>
            Bản {cv?.version || 1}
            {dirty ? " · Có thay đổi chưa lưu" : " · Đã lưu"}
            {cv?.fileName ? ` · Tệp gốc: ${cv.fileName} (nội dung sửa ở đây không đổi tệp gốc)` : ""}
          </p>
        </div>
        <div className="cv-editor-actions">
          {cv?.fileUrl && !isContentEmpty(draft) && (
            <button
              type="button"
              data-button-surface="none"
              className="mr-secondary"
              disabled={extracting || saving}
              onClick={fillFromFile}
              title="Thay nội dung đang sửa bằng nội dung tách từ tệp gốc (chưa lưu cho tới khi bấm Lưu)"
            >
              {extracting ? <Loader2 size={15} className="cv-spin" /> : <FileText size={15} />} Lấy lại từ tệp gốc
            </button>
          )}
          <button type="button" data-button-surface="none" className="mr-secondary" disabled={downloading || saving} onClick={downloadPdf}>
            {downloading ? <Loader2 size={15} className="cv-spin" /> : <Download size={15} />}
            {dirty ? "Lưu và tải PDF" : "Tải PDF"}
          </button>
          <button type="button" data-button-surface="none" className="mr-primary" disabled={saving || !dirty} onClick={save}>
            {saving ? <Loader2 size={15} className="cv-spin" /> : <Save size={15} />} Lưu
          </button>
        </div>
      </header>

      <div className="cv-editor-layout">
        <div className="cv-editor-main">
          {cv?.fileUrl && isContentEmpty(draft) && (
            <section className="mr-panel cv-editor-extract">
              <div>
                <h3>Lấy nội dung từ tệp gốc</h3>
                <p className="mr-muted">
                  CV này mới có tệp {cv.fileName || "tải lên"}. AI tách tệp thành từng mục (thông tin cá nhân, kinh nghiệm, học vấn,
                  kỹ năng, …) để bạn sửa. Kết quả chỉ được lưu khi bạn bấm Lưu.
                </p>
              </div>
              <button type="button" data-button-surface="none" className="mr-primary" disabled={extracting || saving} onClick={fillFromFile}>
                {extracting ? <Loader2 size={15} className="cv-spin" /> : <FileText size={15} />}
                {extracting ? "Đang tách nội dung…" : "Lấy nội dung"}
              </button>
            </section>
          )}
          <section className="mr-panel">
            <h3>Thông tin CV</h3>
            <div className="mr-form-grid">
              <label>
                Tên CV *
                <input value={meta.title} maxLength={120} onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))} />
              </label>
              <label>
                Vị trí mục tiêu
                <input value={meta.targetRole} maxLength={120} onChange={(e) => setMeta((m) => ({ ...m, targetRole: e.target.value }))} placeholder="Ví dụ: Frontend Developer" />
              </label>
            </div>
          </section>

          <section className="mr-panel">
            <h3>Thông tin cá nhân</h3>
            <div className="mr-form-grid">
              {[
                ["fullName", "Họ và tên"],
                ["email", "Email"],
                ["phone", "Số điện thoại"],
                ["location", "Địa chỉ"],
                ["website", "Website"],
                ["linkedin", "LinkedIn"],
                ["github", "GitHub"],
              ].map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input value={draft.personalInfo[key]} maxLength={200} onChange={(e) => setPersonal(key, e.target.value)} />
                </label>
              ))}
            </div>
          </section>

          <section className="mr-panel">
            <h3>Tóm tắt</h3>
            <label className="cv-editor-full">
              <span className="sr-only">Tóm tắt</span>
              <textarea rows={4} maxLength={2000} value={draft.summary} onChange={(e) => update({ summary: e.target.value })} placeholder="2–3 câu về kinh nghiệm và thế mạnh của bạn" />
            </label>
          </section>

          <section className="mr-panel">
            <SectionHeading
              title="Kinh nghiệm làm việc"
              onAdd={() => {
                setOpenExps((s) => new Set(s).add(draft.experiences.length));
                exps.add();
              }}
              addLabel="Thêm kinh nghiệm"
            />
            {draft.experiences.length === 0 && <p className="mr-muted">Chưa có kinh nghiệm.</p>}
            {draft.experiences.map((exp, i) => {
              const open = openExps.has(i);
              const pendingCount = exp.bullets.filter((_, bi) => pendingByBullet.has(`${i}-${bi}`)).length;
              const dates = [exp.startDate, exp.isCurrent ? "nay" : exp.endDate].filter(Boolean).join(" – ");
              return (
              <div key={i} className={`cv-editor-item${open ? "" : " is-collapsed"}`}>
                <ItemToolbar
                  label={exp.position || exp.company || `Kinh nghiệm ${i + 1}`}
                  index={i}
                  count={draft.experiences.length}
                  ops={exps}
                  open={open}
                  onToggle={() => toggleExp(i)}
                  summary={[exp.position && exp.company ? exp.company : "", dates, `${exp.bullets.filter((b) => b.trim()).length} câu`].filter(Boolean).join(" · ")}
                  badge={pendingCount ? `${pendingCount} gợi ý AI` : ""}
                />
                {open && (<>
                <div className="mr-form-grid">
                  <label>Công ty<input value={exp.company} maxLength={150} onChange={(e) => exps.set(i, "company", e.target.value)} /></label>
                  <label>Vị trí<input value={exp.position} maxLength={150} onChange={(e) => exps.set(i, "position", e.target.value)} /></label>
                  <label>Bắt đầu<input value={exp.startDate} maxLength={30} placeholder="06/2024" onChange={(e) => exps.set(i, "startDate", e.target.value)} /></label>
                  <label>
                    Kết thúc
                    <input value={exp.isCurrent ? "" : exp.endDate} maxLength={30} placeholder="12/2025" disabled={exp.isCurrent} onChange={(e) => exps.set(i, "endDate", e.target.value)} />
                  </label>
                </div>
                <label className="cv-editor-check">
                  <input type="checkbox" checked={exp.isCurrent} onChange={(e) => exps.set(i, "isCurrent", e.target.checked)} /> Đang làm ở đây
                </label>
                <label className="cv-editor-full">
                  Mô tả ngắn
                  <textarea className="cv-autosize" rows={1} maxLength={1000} value={exp.description} onChange={(e) => exps.set(i, "description", e.target.value)} />
                </label>
                <div className="cv-editor-bullets">
                  <span className="cv-editor-label">Thành tích / công việc chính</span>
                  {exp.bullets.map((b, bi) => {
                    const pendingKey = pendingByBullet.get(`${i}-${bi}`);
                    return (
                      <div key={bi} className={`cv-editor-bullet${pendingKey ? " has-suggestion" : ""}`}>
                        <span aria-hidden="true">•</span>
                        <textarea id={`cv-bullet-${i}-${bi}`} className="cv-autosize" rows={1} maxLength={500} value={b} aria-label={`Bullet ${bi + 1}`} onChange={(e) => setBullet(i, bi, e.target.value)} />
                        <div className="cv-editor-bullet-tools">
                          {pendingKey ? (
                            <button type="button" data-button-surface="none" className="cv-icon-button cv-ai-dot" title="Có gợi ý AI cho câu này — bấm để xem" aria-label="Xem gợi ý AI cho câu này" onClick={() => flash(`cv-sug-${pendingKey}`)}>
                              <Sparkles size={13} />
                            </button>
                          ) : null}
                          <button type="button" data-button-surface="none" className="cv-icon-button" aria-label="Xóa bullet" onClick={() => removeBullet(i, bi)}><Trash2 size={13} /></button>
                        </div>
                      </div>
                    );
                  })}
                  <button type="button" data-button-surface="none" className="mr-text-button" onClick={() => addBulletLine(i)}><Plus size={13} /> Thêm câu</button>
                </div>
                </>)}
              </div>
              );
            })}
          </section>

          <section className="mr-panel">
            <SectionHeading title="Học vấn" onAdd={edus.add} addLabel="Thêm học vấn" />
            {draft.educations.length === 0 && <p className="mr-muted">Chưa có học vấn.</p>}
            {draft.educations.map((edu, i) => (
              <div key={i} className="cv-editor-item">
                <ItemToolbar label={edu.institution || `Học vấn ${i + 1}`} index={i} count={draft.educations.length} ops={edus} />
                <div className="mr-form-grid">
                  <label>Trường<input value={edu.institution} maxLength={150} onChange={(e) => edus.set(i, "institution", e.target.value)} /></label>
                  <label>Bằng cấp<input value={edu.degree} maxLength={100} onChange={(e) => edus.set(i, "degree", e.target.value)} /></label>
                  <label>Chuyên ngành<input value={edu.fieldOfStudy} maxLength={100} onChange={(e) => edus.set(i, "fieldOfStudy", e.target.value)} /></label>
                  <label>GPA<input value={edu.gpa} maxLength={20} onChange={(e) => edus.set(i, "gpa", e.target.value)} /></label>
                  <label>Bắt đầu<input value={edu.startDate} maxLength={30} onChange={(e) => edus.set(i, "startDate", e.target.value)} /></label>
                  <label>Kết thúc<input value={edu.endDate} maxLength={30} onChange={(e) => edus.set(i, "endDate", e.target.value)} /></label>
                </div>
              </div>
            ))}
          </section>

          <section className="mr-panel">
            <h3>Kỹ năng</h3>
            <ListInput value={draft.skills} onChange={(skills) => update({ skills })} placeholder="React, Node.js, MongoDB" label="Kỹ năng (cách nhau bằng dấu phẩy)" />
          </section>

          <section className="mr-panel">
            <SectionHeading title="Dự án" onAdd={projs.add} addLabel="Thêm dự án" />
            {draft.projects.length === 0 && <p className="mr-muted">Chưa có dự án.</p>}
            {draft.projects.map((p, i) => (
              <div key={i} className="cv-editor-item">
                <ItemToolbar label={p.name || `Dự án ${i + 1}`} index={i} count={draft.projects.length} ops={projs} />
                <div className="mr-form-grid">
                  <label>Tên dự án<input value={p.name} maxLength={150} onChange={(e) => projs.set(i, "name", e.target.value)} /></label>
                  <label>Vai trò<input value={p.role} maxLength={100} onChange={(e) => projs.set(i, "role", e.target.value)} /></label>
                  <label>Link<input value={p.link} maxLength={300} onChange={(e) => projs.set(i, "link", e.target.value)} /></label>
                </div>
                <ListInput value={p.technologies} onChange={(v) => projs.set(i, "technologies", v)} placeholder="React, Express" label="Công nghệ" />
                <label className="cv-editor-full">
                  Mô tả
                  <textarea id={`cv-project-${i}`} rows={3} maxLength={1500} value={p.description} onChange={(e) => projs.set(i, "description", e.target.value)} />
                </label>
              </div>
            ))}
          </section>

          <section className="mr-panel">
            <SectionHeading title="Chứng chỉ" onAdd={certs.add} addLabel="Thêm chứng chỉ" />
            {draft.certifications.length === 0 && <p className="mr-muted">Chưa có chứng chỉ.</p>}
            {draft.certifications.map((c, i) => (
              <div key={i} className="cv-editor-item">
                <ItemToolbar label={c.name || `Chứng chỉ ${i + 1}`} index={i} count={draft.certifications.length} ops={certs} />
                <div className="mr-form-grid">
                  <label>Tên<input value={c.name} maxLength={150} onChange={(e) => certs.set(i, "name", e.target.value)} /></label>
                  <label>Đơn vị cấp<input value={c.issuer} maxLength={150} onChange={(e) => certs.set(i, "issuer", e.target.value)} /></label>
                  <label>Ngày cấp<input value={c.issueDate} maxLength={30} onChange={(e) => certs.set(i, "issueDate", e.target.value)} /></label>
                </div>
              </div>
            ))}
          </section>
        </div>

        <aside className="cv-editor-aside">
          <SuggestionPanel
            groups={suggestionGroups}
            groupId={groupId}
            onGroupChange={setGroupId}
            group={group}
            draft={draft}
            applied={applied}
            usedKeys={usedKeys}
            dismissed={dismissed}
            needsContent={isContentEmpty(draft)}
            canExtract={Boolean(cv?.fileUrl)}
            extracting={extracting}
            onExtract={fillFromFile}
            onApply={applySuggestion}
            onUndo={undoSuggestion}
            onDismiss={toggleDismiss}
            onLocate={flash}
          />
        </aside>
      </div>
    </div>
  );
}

function SectionHeading({ title, onAdd, addLabel }) {
  return (
    <div className="cv-editor-section-heading">
      <h3>{title}</h3>
      <button type="button" data-button-surface="none" className="mr-secondary" onClick={onAdd}><Plus size={14} /> {addLabel}</button>
    </div>
  );
}

function ItemToolbar({ label, index, count, ops, open, onToggle, summary, badge }) {
  return (
    <div className="cv-editor-item-toolbar">
      {onToggle ? (
        <button type="button" data-button-surface="none" className="cv-item-toggle" aria-expanded={open} onClick={onToggle}>
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          <span>
            <strong>{label}</strong>
            {summary ? <small>{summary}</small> : null}
          </span>
          {badge ? <em className="cv-item-badge"><Sparkles size={11} /> {badge}</em> : null}
        </button>
      ) : (
        <strong>{label}</strong>
      )}
      <div>
        <button type="button" data-button-surface="none" className="cv-icon-button" aria-label="Chuyển lên" disabled={index === 0} onClick={() => ops.move(index, -1)}><ArrowUp size={13} /></button>
        <button type="button" data-button-surface="none" className="cv-icon-button" aria-label="Chuyển xuống" disabled={index === count - 1} onClick={() => ops.move(index, 1)}><ArrowDown size={13} /></button>
        <button
          type="button"
          data-button-surface="none"
          className="cv-icon-button cv-danger"
          aria-label={`Xóa ${label}`}
          onClick={async () => {
            if (await confirmDialog({ title: `Xóa "${label}"?`, message: "Mục này sẽ bị xóa khỏi CV.", confirmLabel: "Xóa", tone: "danger" })) ops.remove(index);
          }}
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

/** Ô nhập danh sách cách nhau dấu phẩy; giữ nguyên chữ đang gõ, chỉ tách khi rời ô. */
function ListInput({ value, onChange, placeholder, label }) {
  const [text, setText] = useState(value.join(", "));
  const joined = value.join(", ");
  useEffect(() => setText(joined), [joined]);
  return (
    <label className="cv-editor-full">
      {label}
      <input value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onBlur={() => onChange(splitList(text))} />
    </label>
  );
}

/**
 * Khung "Gợi ý AI": mỗi gợi ý là một câu trong CV kèm câu AI đề xuất. Thay / thêm / bỏ qua từng câu, hoàn tác được;
 * chỉ đổi bản nháp, bấm Lưu mới ghi.
 */
function SuggestionPanel({
  groups,
  groupId,
  onGroupChange,
  group,
  draft,
  applied,
  usedKeys,
  dismissed,
  needsContent,
  canExtract,
  extracting,
  onExtract,
  onApply,
  onUndo,
  onDismiss,
  onLocate,
}) {
  const [view, setView] = useState("todo");
  const items = (group?.items || []).map((item, idx) => ({ item, key: `${group.analysisId}-${idx}` }));
  const isDone = ({ key }) => applied.has(key) || usedKeys.has(key) || dismissed.has(key);
  const todo = items.filter((x) => !isDone(x));
  const done = items.filter(isDone);
  const shown = view === "todo" ? todo : done;
  const percent = items.length ? Math.round((done.length / items.length) * 100) : 0;

  return (
    <section className="mr-panel cv-sug-panel">
      <div className="cv-sug-head">
        <h3><Sparkles size={15} /> Gợi ý AI</h3>
        {items.length > 0 && <span className="cv-sug-progress-text">{done.length}/{items.length} đã xử lý</span>}
      </div>

      {groups.length === 0 ? (
        <div className="cv-sug-empty">
          <p>Chưa có gợi ý cho CV này.</p>
          <p className="mr-muted">Phân tích CV với một mô tả công việc, AI sẽ đề xuất cách viết lại từng câu kinh nghiệm.</p>
          <Link to="/cv-analysis" className="mr-secondary">Phân tích CV</Link>
        </div>
      ) : (
        <>
          {items.length > 0 && (
            <div className="cv-sug-progress" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
          )}
          {groups.length > 1 ? (
            <label className="cv-sug-source">
              Gợi ý từ lần phân tích
              <select value={groupId} onChange={(e) => onGroupChange(e.target.value)}>
                {groups.map((g) => (
                  <option key={g.analysisId} value={g.analysisId}>
                    {g.label}{g.createdAt ? ` · ${new Date(g.createdAt).toLocaleDateString("vi-VN")}` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="cv-sug-source-text mr-muted">Từ: {group?.label}</p>
          )}

          {needsContent && (
            <div className="cv-sug-step">
              <strong>Bước 1: lấy nội dung CV</strong>
              <p>AI cần biết từng câu trong CV để thay đúng chỗ. Lấy nội dung từ tệp gốc trước, rồi bấm “Thay câu này” ở từng gợi ý.</p>
              {canExtract ? (
                <button type="button" data-button-surface="none" className="mr-primary" disabled={extracting} onClick={onExtract}>
                  {extracting ? <Loader2 size={14} className="cv-spin" /> : <FileText size={14} />}
                  {extracting ? "Đang lấy nội dung…" : "Lấy nội dung CV"}
                </button>
              ) : (
                <p className="mr-muted">Thêm kinh nghiệm ở cột bên trái trước.</p>
              )}
            </div>
          )}

          <div className="cv-sug-tabs" role="tablist" aria-label="Lọc gợi ý">
            {[
              { id: "todo", label: "Cần xem", n: todo.length },
              { id: "done", label: "Đã xử lý", n: done.length },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={view === t.id}
                data-button-surface="none"
                className={view === t.id ? "is-active" : ""}
                onClick={() => setView(t.id)}
              >
                {t.label} <span>{t.n}</span>
              </button>
            ))}
          </div>

          <div className="cv-sug-list">
            {shown.length === 0 ? (
              <p className="mr-muted cv-sug-none">
                {view === "todo" ? "Đã xem hết gợi ý. Bấm Lưu để giữ thay đổi." : "Chưa xử lý gợi ý nào."}
              </p>
            ) : (
              shown.map(({ item, key }) => (
                <SuggestionCard
                  key={key}
                  cardKey={key}
                  item={item}
                  draft={draft}
                  appliedEntry={applied.get(key)}
                  isUsed={usedKeys.has(key)}
                  isDismissed={dismissed.has(key)}
                  needsContent={needsContent}
                  onApply={(target) => onApply(item, key, target)}
                  onUndo={() => onUndo(key)}
                  onDismiss={() => onDismiss(key)}
                  onLocate={onLocate}
                />
              ))
            )}
          </div>
          <p className="mr-muted cv-sug-foot">Thay đổi chỉ nằm trong bản đang sửa. Bấm <b>Lưu</b> để giữ lại.</p>
        </>
      )}
    </section>
  );
}

function SuggestionCard({ cardKey, item, draft, appliedEntry, isUsed, isDismissed, needsContent, onApply, onUndo, onDismiss, onLocate }) {
  const match = useMemo(() => findSuggestionTarget(draft, item.original), [draft, item.original]);
  const [expIndex, setExpIndex] = useState(0);
  const expName = (i) => draft.experiences[i]?.position || draft.experiences[i]?.company || `Kinh nghiệm ${i + 1}`;
  const elementId = (t) => (t.projIndex != null ? `cv-project-${t.projIndex}` : `cv-bullet-${t.expIndex}-${t.bulletIndex}`);
  const targetName = (t) => (t.projIndex != null ? draft.projects[t.projIndex]?.name || `Dự án ${t.projIndex + 1}` : expName(t.expIndex));

  return (
    <article id={`cv-sug-${cardKey}`} className={`cv-sug-card${appliedEntry || isUsed ? " is-applied" : ""}${isDismissed ? " is-dismissed" : ""}`}>
      <div className="cv-sug-label">
        <span>Câu hiện tại</span>
        {match && !appliedEntry && !isUsed ? (
          <button type="button" data-button-surface="none" className="cv-sug-link" onClick={() => onLocate(elementId(match))}>
            Xem trong CV
          </button>
        ) : null}
      </div>
      <p className="cv-sug-before">{item.original || "Câu mới (CV chưa có)"}</p>

      <div className="cv-sug-label is-ai"><Sparkles size={12} /> AI đề xuất</div>
      <p className="cv-sug-after">{item.rewritten}</p>

      {item.reasoning ? (
        <details className="cv-sug-why">
          <summary>Vì sao nên sửa?</summary>
          <p>{item.reasoning}</p>
        </details>
      ) : null}

      <div className="cv-sug-actions">
        {appliedEntry ? (
          <>
            <span className="cv-sug-status">✓ Đã đưa vào “{targetName(appliedEntry)}”</span>
            <button type="button" data-button-surface="none" className="cv-sug-link" onClick={() => onLocate(elementId(appliedEntry))}>Xem</button>
            <button type="button" data-button-surface="none" className="cv-sug-link" onClick={onUndo}>Hoàn tác</button>
          </>
        ) : isUsed ? (
          <span className="cv-sug-status">✓ Câu này đã có trong CV</span>
        ) : isDismissed ? (
          <>
            <span className="cv-sug-status is-muted">Đã bỏ qua</span>
            <button type="button" data-button-surface="none" className="cv-sug-link" onClick={onDismiss}>Xem lại</button>
          </>
        ) : needsContent ? (
          <span className="mr-muted">Lấy nội dung CV (bước 1) để áp dụng.</span>
        ) : match ? (
          <>
            <button type="button" data-button-surface="none" className="mr-primary cv-sug-main" onClick={() => onApply(match)}>
              <Wand2 size={13} /> Thay câu này
            </button>
            <button type="button" data-button-surface="none" className="cv-sug-link" onClick={onDismiss}>Bỏ qua</button>
          </>
        ) : draft.experiences.length ? (
          <div className="cv-sug-append">
            <span className="mr-muted">Câu gốc không có trong CV. Thêm làm câu mới vào:</span>
            <div>
              <select value={expIndex} onChange={(e) => setExpIndex(Number(e.target.value))} aria-label="Chọn kinh nghiệm để thêm câu">
                {draft.experiences.map((_, i) => (
                  <option key={i} value={i}>{expName(i)}</option>
                ))}
              </select>
              <button type="button" data-button-surface="none" className="mr-secondary" onClick={() => onApply({ expIndex, bulletIndex: null })}>
                <Plus size={13} /> Thêm
              </button>
            </div>
            <button type="button" data-button-surface="none" className="cv-sug-link" onClick={onDismiss}>Bỏ qua</button>
          </div>
        ) : (
          <span className="mr-muted">Thêm một kinh nghiệm ở cột trái để áp dụng.</span>
        )}
      </div>
    </article>
  );
}
