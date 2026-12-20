import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ChevronUp, Copy, Download, ExternalLink, FileText, PencilLine, Loader2, Plus, RefreshCw, Star, Trash2, Upload } from "lucide-react";
import { cvsApi } from "../../api/cvsApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { CV_ACCEPT_ATTR, cvFileError, defaultCvTitle, findDuplicateCv, formatFileSize, sortCvs } from "../../utils/cv/cvVault.js";
import { isContentEmpty, pdfFileName } from "../../utils/cv/cvEditor.js";
import { saveBlob } from "../../utils/shared/saveBlob.js";
import "../../../styles/mentorship-requests.css";
import "../../../styles/cv-vault.css";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { CvHubTabs } from "../../components/cv/CvHubTabs.jsx";
import { CUSTOMER_SHELL_GUTTER, CUSTOMER_SHELL_MAX } from "../../components/layout/customerShellLayout";
import {
  CUSTOMER_PAGE_TITLE_CLASS,
  CUSTOMER_PAGE_TITLE_BASE,
  CUSTOMER_PAGE_TITLE_ACCENT,
} from "../../components/layout/CustomerPageHeader.jsx";

const date = (value) => (value ? new Date(value).toLocaleDateString("vi-VN") : "");

/**
 * PR-11: kho CV của ứng viên — tải lên, nhân bản, đặt mặc định, xóa (API `/api/cvs`, PR-02).
 * CV mặc định dùng cho ứng tuyển và hồ sơ (PR-10); sửa nội dung CV ở `/cvs/:id/edit` (PR-13).
 */
export function CvVault() {
  const [cvs, setCvs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [reload, setReload] = useState(0);
  // Khung tải lên mở sẵn khi kho chưa đủ 2 CV (so sánh CV cần ít nhất 2); người dùng bấm thì theo lựa chọn của họ.
  const [uploadOpen, setUploadOpen] = useState(null);
  const showUpload = uploadOpen ?? (!loading && cvs.length < 2);
  const canCompare = cvs.length >= 2;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    cvsApi.list().then((res) => {
      if (!active) return;
      if (res.success) setCvs(sortCvs(res.items || res.cvs || []));
      else setError(res.error);
      setLoading(false);
    });
    return () => { active = false; };
  }, [reload]);

  const run = async (id, fn, successMessage) => {
    setBusyId(id);
    const res = await tryApi(fn, { fallback: "Không thực hiện được thao tác.", successMessage });
    setBusyId("");
    if (res.success) setReload((v) => v + 1);
    return res;
  };

  /** PDF xuất từ nội dung đã sửa trên web; tệp gốc lúc tải lên không đổi. */
  const downloadEdited = async (cv) => {
    setBusyId(cv.id);
    const res = await tryApi(() => cvsApi.downloadPdf(cv.id), { fallback: "Không tải được PDF." });
    setBusyId("");
    if (res.success) saveBlob(res.blob, pdfFileName(cv.title));
  };

  const remove = async (cv) => {
    const extra = cv.isDefault && cvs.length > 1 ? " CV mới cập nhật gần nhất sẽ thành CV mặc định." : "";
    if (!(await confirmDialog({
      title: "Xóa CV?",
      message: `"${cv.title}" sẽ bị xóa khỏi kho CV, không khôi phục được.${extra} Doanh nghiệp bạn đã nộp đơn hoặc mua gói luyện vẫn xem được CV này.`,
      confirmLabel: "Xóa CV",
      tone: "danger",
    }))) return;
    run(cv.id, () => cvsApi.remove(cv.id), "Đã xóa CV.");
  };

  return (
    <div className={`${CUSTOMER_SHELL_GUTTER} pb-24 pt-8 sm:pt-12`}>
    <div className={`${CUSTOMER_SHELL_MAX} mr-page cv-vault cv-vault-shell`}>
      <CvHubTabs active="vault" className="mb-5" />
      <header className="cv-vault-header mb-6">
        <div>
          <h1 className={`font-headline ${CUSTOMER_PAGE_TITLE_CLASS} tracking-tight`}>
            <span className={CUSTOMER_PAGE_TITLE_BASE}>Kho</span>{" "}
            <span className={CUSTOMER_PAGE_TITLE_ACCENT}>CV của tôi</span>
          </h1>
          <p className="mt-2 text-sm sm:text-base font-medium text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
            Lưu nhiều bản CV cho từng vị trí. CV mặc định được dùng khi ứng tuyển.
          </p>
        </div>
        <div className="cv-vault-actions">
          <button type="button" data-button-surface="none" className="mr-secondary" onClick={() => setUploadOpen(!showUpload)} aria-expanded={showUpload}>
            {showUpload ? <ChevronUp size={15} aria-hidden /> : <Plus size={15} aria-hidden />}
            {showUpload ? "Thu gọn" : "Tải CV mới"}
          </button>
          <button type="button" data-button-surface="none" className="pi-refresh-icon-btn group" disabled={loading} onClick={() => setReload((v) => v + 1)} aria-label="Làm mới kho CV" title="Làm mới">
            <RefreshCw size={17} strokeWidth={1.85} className={`transition-transform duration-500 ${loading ? "animate-spin" : "group-hover:rotate-180"}`} aria-hidden="true" />
          </button>
        </div>
      </header>
      {!loading && !canCompare && (
        <p className="cv-vault-hint">Thêm ít nhất 2 CV để dùng tab <strong>So sánh CV</strong>: hệ thống chọn ra CV hợp với tin tuyển dụng nhất.</p>
      )}

      {showUpload && <UploadPanel cvs={cvs} onUploaded={() => setReload((v) => v + 1)} />}

      {error && (
        <div className="mr-error" role="alert">
          {error}
          <button data-button-surface="none" onClick={() => setReload((v) => v + 1)}><RefreshCw size={14} /> Tải lại</button>
        </div>
      )}

      {loading ? (
        <div className="mr-loading" role="status">Đang tải kho CV…</div>
      ) : cvs.length ? (
        <div className="mr-list">
          {cvs.map((cv) => {
            const busy = busyId === cv.id;
            return (
              <article key={cv.id} className={`mr-list-item cv-card${cv.isDefault ? " is-default" : ""}`}>
                <div className="mr-meta">
                  {cv.isDefault ? <span className="mr-status selected"><Star size={11} /> Mặc định</span> : <span className="mr-status">Bản {cv.version || 1}</span>}
                  <span>Cập nhật {date(cv.updatedAt)}</span>
                </div>
                <h2>{cv.title}</h2>
                <p className="mr-row-position">{cv.targetRole || "Chưa đặt vị trí mục tiêu"}</p>
                <p className="cv-file">
                  <FileText size={14} />
                  <span title={cv.fileName}>{cv.fileName || "CV soạn trên ProInterview"}</span>
                  {cv.fileSize ? <small>{formatFileSize(cv.fileSize)}</small> : null}
                </p>
                <div className="cv-actions">
                  <Link className="mr-secondary" to={`/cvs/${cv.id}/edit`}>
                    <PencilLine size={14} /> Sửa nội dung
                  </Link>
                  {!isContentEmpty(cv.content) && (
                    <button type="button" data-button-surface="none" className="mr-secondary" disabled={busy} onClick={() => downloadEdited(cv)}>
                      <Download size={14} /> {cv.fileUrl ? "Tải PDF bản đã sửa" : "Tải PDF"}
                    </button>
                  )}
                  {cv.fileUrl && (
                    <a className="mr-secondary" href={cv.fileUrl} target="_blank" rel="noreferrer" title="Tệp lúc tải lên, không gồm phần bạn sửa trên web">
                      <ExternalLink size={14} /> Xem tệp gốc
                    </a>
                  )}
                  {!cv.isDefault && (
                    <button type="button" data-button-surface="none" className="mr-secondary" disabled={busy} onClick={() => run(cv.id, () => cvsApi.setDefault(cv.id), "Đã đặt làm CV mặc định.")}>
                      <Star size={14} /> Đặt mặc định
                    </button>
                  )}
                  <button type="button" data-button-surface="none" className="mr-secondary" disabled={busy} onClick={() => run(cv.id, () => cvsApi.duplicate(cv.id), "Đã nhân bản CV.")}>
                    <Copy size={14} /> Nhân bản
                  </button>
                  <button type="button" data-button-surface="none" className="mr-secondary cv-danger" disabled={busy} onClick={() => remove(cv)} aria-label={`Xóa ${cv.title}`}>
                    <Trash2 size={14} /> Xóa
                  </button>
                  {busy && <Loader2 size={15} className="cv-spin" aria-label="Đang xử lý" />}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        !error && (
          <div className="mr-empty mr-panel">
            <FileText size={30} />
            <h2>Kho CV đang trống</h2>
            <p>Tải lên CV đầu tiên ở trên. CV đầu tiên sẽ tự thành CV mặc định.</p>
            <Link to="/cv-analysis" className="mr-text-button">Hoặc phân tích CV với JD →</Link>
          </div>
        )
      )}
    </div>
    </div>
  );
}

function UploadPanel({ cvs, onUploaded }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  /** Tên do hệ thống điền theo tệp; người dùng tự gõ tên khác thì không ghi đè nữa. */
  const [autoTitle, setAutoTitle] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [fileError, setFileError] = useState("");
  const [uploading, setUploading] = useState(false);

  const [dragging, setDragging] = useState(false);
  const pick = (f) => {
    setFile(f || null);
    setFileError(f ? cvFileError(f) || "" : "");
    if (f && (!title.trim() || title === autoTitle)) {
      const next = defaultCvTitle(f.name);
      setTitle(next);
      setAutoTitle(next);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const err = cvFileError(file);
    if (err) { setFileError(err); return; }
    const duplicate = findDuplicateCv(file, cvs);
    if (duplicate && !(await confirmDialog({
      title: "Tệp này đã có trong kho CV",
      message: `"${file.name}" trùng với CV "${duplicate.title}" bạn đã tải lên. Tải lên nữa thì kho sẽ có hai CV từ cùng một tệp.`,
      confirmLabel: "Vẫn tải lên",
      cancelLabel: "Không tải",
      tone: "primary",
    }))) return;
    setUploading(true);
    const res = await tryApi(() => cvsApi.upload({ file, title, targetRole }), {
      fallback: "Không tải lên được CV.",
      successMessage: "Đã thêm CV vào kho.",
    });
    setUploading(false);
    if (res.success) {
      setFile(null); setTitle(""); setAutoTitle(""); setTargetRole(""); setFileError("");
      if (inputRef.current) inputRef.current.value = "";
      onUploaded();
    }
  };

  return (
    <form className="mr-panel cv-upload" onSubmit={submit}>
      <div className="mr-form-grid">
        <div className="cv-drop-wrap">
          <span className="cv-drop-label">Tệp CV</span>
          <label
            className={`cv-drop${dragging ? " is-drag" : ""}${file ? " has-file" : ""}${fileError ? " has-error" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
          >
            <input ref={inputRef} type="file" className="sr-only" accept={CV_ACCEPT_ATTR} onChange={(e) => pick(e.target.files?.[0])} aria-invalid={Boolean(fileError)} />
            {file ? <FileText size={20} aria-hidden /> : <Upload size={20} aria-hidden />}
            <span>
              <strong>{file ? file.name : "Chọn tệp hoặc kéo thả vào đây"}</strong>
              <small>{file ? `${formatFileSize(file.size)} · bấm để chọn tệp khác` : "PDF, DOCX, DOC, TXT · tối đa 5 MB"}</small>
            </span>
          </label>
          {fileError && <span className="cv-field-error" role="alert">{fileError}</span>}
        </div>
        <label>
          Tên CV
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Ví dụ: CV Frontend – bản tiếng Anh" />
        </label>
        <label>
          Vị trí mục tiêu (không bắt buộc)
          <input value={targetRole} onChange={(e) => setTargetRole(e.target.value)} maxLength={120} placeholder="Ví dụ: Frontend Developer" />
        </label>
        <div className="cv-upload-submit">
          <button type="submit" data-button-surface="none" className="mr-primary" disabled={uploading || !file || Boolean(fileError)}>
            {uploading ? <Loader2 size={15} className="cv-spin" /> : <Upload size={15} />}
            {uploading ? "Đang tải lên…" : "Tải lên CV"}
          </button>
        </div>
      </div>
      <p className="mr-muted">Hệ thống kiểm tra tệp có đúng là CV không; ảnh, hóa đơn hay tài liệu khác sẽ bị từ chối.</p>
    </form>
  );
}
