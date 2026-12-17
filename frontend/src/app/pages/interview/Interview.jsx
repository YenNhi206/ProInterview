import React, { useState, useEffect, useRef } from "react";
import { MentorPageShell } from "../../components/mentor/MentorPageShell";
import { useNavigate, useSearchParams } from "react-router";
import {
  BrowserCompatibilityWarning,
  checkSTTSupport,
} from "../../components/interview/BrowserCompatibilityWarning";
import { AiLoadingState } from "../../components/shared/AiLoadingState";
import { AppSelect } from "../../components/ui/AppSelect";
import { InterviewStepBar } from "../../components/interview/InterviewStepBar";
import { InterviewPageTabs } from "../../components/interview/InterviewPageTabs";
import { InterviewHistoryPanel } from "../../components/interview/InterviewHistoryPanel.jsx";
import {
  Check,
  Upload,
  Mars,
  Venus,
  ArrowRight,
  Mic,
  CloudUpload,
  FileStack,
  AlertCircle,
  ChevronDown,
  FileText,
  Briefcase,
  Shuffle,
} from "lucide-react";
import { getRecentJobs } from "../../api/jobsApi.js";
import { initialSelectedJobId, recentJobsForCard, shouldShowRecentJobsCard } from "../../utils/jobs/recentJobsCard.js";
import { getLatestCVAnalysisAsync, getUploadedCV, saveUploadedCV } from "../../utils/shared/history.js";
import { getUser, hasAuthCredentials, isLoggedIn } from "../../utils/auth/auth.js";
import { hasCameraConsent } from "../../utils/interview/cameraConsent.js";
import { CameraConsentDialog } from "../../components/interview/CameraConsentDialog";
import { buildLoginPath } from "../../utils/auth/authGate.js";
import { trackAction } from "../../utils/analytics/analyticsApi.js";
import {
  extractCvTextFromFile,
  createInterviewSession,
  pregenerateInterviewVideos,
  saveCameraConsent,
  getInterviewRoles,
  previewInterviewPlan,
} from "../../api/interviewsApi.js";
import { parseSalaryInput, pregenQuestionIndexes, salaryBandOf, SALARY_BAND_LABELS, skillReasonLabel } from "../../utils/interview/plannedSession.js";
import { fetchCvAnalysisById } from "../../api/cvApi.js";
import { CV_JD_CARD_CLASS } from "../../components/cv/CvJdAnalysisFrame";
import { CUSTOMER_SHELL_GUTTER, CUSTOMER_SHELL_MAX } from "../../components/layout/customerShellLayout";
import {
  CustomerPageHeader,
  CUSTOMER_PAGE_TITLE_CLASS,
  CUSTOMER_PAGE_TITLE_BASE,
  CUSTOMER_PAGE_TITLE_ACCENT,
  CUSTOMER_PAGE_SUBTITLE_CLASS,
} from "../../components/layout/CustomerPageHeader";

const CTA_LIME =
  "bg-[#93f72b] text-slate-950 font-extrabold shadow-[0_6px_20px_-4px_rgba(147,247,43,0.35)] hover:brightness-110 active:scale-[0.99] transition-all";

const INTERVIEW_SETUP_DRAFT_KEY = "prointerview_setup_draft";

function saveInterviewSetupDraft(draft) {
  try {
    sessionStorage.setItem(INTERVIEW_SETUP_DRAFT_KEY, JSON.stringify(draft));
  } catch (_) {}
}

/** Stroke Lucide chuẩn UI, đồng bộ toàn trang */
const IS = { strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" };

/** Khung card trong suốt khớp nền ambient, sắc nét không bị mờ đục */
const INTERVIEW_CARD_DARK =
  "w-full overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#18113c]/80 backdrop-blur-xl [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white/90 [html[data-workspace-theme=light]_&]:shadow-sm";

/** Chiều cao cố định ô chi tiết bước 1 */
const SOURCE_DETAIL_PANEL_CLASS =
  "flex h-[15rem] flex-col rounded-xl border border-white/15 bg-white/[0.05] px-4 py-4 sm:h-[16rem] sm:px-5 sm:py-5 md:h-[18rem] lg:h-[20rem] backdrop-blur-sm [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm";

/** Ô xem trước HR, cao hơn để video lớn hơn */
const HR_PREVIEW_PANEL_CLASS =
  "flex h-[16rem] flex-col rounded-xl border border-white/15 bg-white/[0.05] px-4 py-3 sm:h-[18rem] sm:px-5 md:h-[20rem] lg:h-[22rem] backdrop-blur-sm [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm";

function formatCvAnalysisDate(value) {
  if (!value) return "";
  try {
    return new Date(value).toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

/** Ô chi tiết, thông tin phân tích CV gần nhất */
function AnalyzedCvDetailPanel({ cv }) {
  const title = cv.position || cv.cvFile || cv.cvFileName || "Phân tích gần nhất";
  const cvName = cv.cvFileName || cv.cvFile;
  const jdName = cv.jdFileName || cv.jdFile;
  const when = formatCvAnalysisDate(cv.createdAt || cv.date);

  return (
    <div className="flex h-full min-h-0 flex-col space-y-3 overflow-y-auto text-sm text-slate-300">
      <p className="shrink-0 text-xs font-bold uppercase tracking-wide text-[#93f72b]">Phân tích CV gần nhất</p>
      <div>
        <p className="text-base font-bold text-white">{title}</p>
        {cv.company ? <p className="mt-0.5 text-xs text-slate-400">{cv.company}</p> : null}
      </div>
      <dl className="grid gap-2 text-xs sm:grid-cols-2 sm:text-sm">
        {cv.matchScore != null && cv.matchScore > 0 && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            <dt className="font-medium text-slate-400">Độ khớp JD</dt>
            <dd className="font-bold text-[#93f72b]">{cv.matchScore}%</dd>
          </div>
        )}
        {when && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            <dt className="font-medium text-slate-400">Ngày phân tích</dt>
            <dd className="font-semibold text-white">{when}</dd>
          </div>
        )}
        {cvName && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 sm:col-span-2">
            <dt className="font-medium text-slate-400">File CV</dt>
            <dd className="truncate text-white">{cvName}</dd>
          </div>
        )}
        {jdName && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 sm:col-span-2">
            <dt className="font-medium text-slate-400">File JD</dt>
            <dd className="truncate text-white">{jdName}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

/** Ô chi tiết, upload CV mới */
function UploadCvDetailPanel({ cvUploaded, uploadedFile, onPickFile }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <p className="mb-3 shrink-0 text-xs font-bold uppercase tracking-wide text-[#93f72b]">Tải file CV</p>
      {cvUploaded && uploadedFile ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#93f72b]/20 text-[#93f72b] shadow-[0_2px_8px_rgba(147,247,43,0.2)]">
            <Check className="h-6 w-6" {...IS} strokeWidth={2.5} />
          </div>
          <p className="text-sm font-semibold text-white">{uploadedFile.name}</p>
          <p className="text-xs text-slate-400">
            {(uploadedFile.size / 1024 / 1024).toFixed(2)} MB
          </p>
          <button data-button-surface="none"
            type="button"
            onClick={onPickFile}
            className="mt-1 text-xs font-bold text-[#93f72b] hover:underline"
          >
            Đổi file khác
          </button>
        </div>
      ) : (
        <button data-button-surface="none"
          type="button"
          onClick={onPickFile}
          className="group flex min-h-0 flex-1 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/20 bg-white/[0.02] text-center transition-all hover:border-[#93f72b]/60 hover:bg-white/[0.06]"
        >
          <Upload className="h-8 w-8 text-slate-400 transition-colors group-hover:text-[#93f72b]" {...IS} />
          <p className="text-sm font-semibold text-white">Chọn file CV</p>
          <p className="text-xs text-slate-400">PDF, DOC, DOCX · tối đa 5 MB</p>
        </button>
      )}
    </div>
  );
}

/** Bước 2, video xem trước trong ô riêng (sau khi chọn HR) */
function HrPreviewPanel({ hrGender }) {
  if (!hrGender) return null;
  const preview = HR_PREVIEWS[hrGender];

  return (
    <div className={HR_PREVIEW_PANEL_CLASS}>
      <p className="mb-2 shrink-0 text-xs font-semibold text-slate-300">
        Xem trước, <span className="font-bold text-[#93f72b]">{preview.name}</span>
      </p>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
        <video
          key={hrGender}
          src={preview.video}
          autoPlay
          loop
          muted
          playsInline
          disablePictureInPicture
          controlsList="nodownload noplaybackrate"
          className="h-full w-auto max-w-full rounded-md object-contain"
        />
      </div>
    </div>
  );
}

/** Một ô dài chung, chỉ hiện sau khi đã chọn A hoặc B */
function SourceDetailPanel({ option, latestCV, cvUploaded, uploadedFile, onPickFile }) {
  if (option !== "A" && option !== "B") return null;

  return (
    <div className={SOURCE_DETAIL_PANEL_CLASS}>
      <div className="min-h-0 flex-1">
        {option === "A" && latestCV && <AnalyzedCvDetailPanel cv={latestCV} />}
        {option === "B" && (
          <UploadCvDetailPanel
            cvUploaded={cvUploaded}
            uploadedFile={uploadedFile}
            onPickFile={onPickFile}
          />
        )}
      </div>
    </div>
  );
}

function SelectOptionRing({ selected }) {
  return (
    <div
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
        selected
          ? "border-[#93f72b] bg-[#93f72b] shadow-[0_4px_12px_rgba(147,247,43,0.35)]"
          : "border-white/30 bg-white/5 group-hover:border-white/50"
      }`}
      aria-hidden
    >
      {selected ? (
        <Check className="h-3.5 w-3.5 text-black" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <span className="h-2 w-2 rounded-full bg-white/20 group-hover:bg-white/40" />
      )}
    </div>
  );
}

const HR_PREVIEWS = {
  male: {
    name: "HR Nam",
    subtitle: "David · Người phỏng vấn AI",
    video: "https://res.cloudinary.com/dee4bvivu/video/upload/v1774336646/Male_jioqsx.mp4",
  },
  female: {
    name: "HR Nữ",
    subtitle: "Sarah · AI Interviewer",
    video: "https://res.cloudinary.com/dee4bvivu/video/upload/v1774336640/Female_delxmy.mp4",
  },
};

/**
 * JB-21: "Luyện theo job bạn quan tâm gần đây". Chọn job → buổi có câu của doanh nghiệp đó (JB-06);
 * "Ngẫu nhiên" → server chọn một doanh nghiệp cùng vị trí.
 */
function RecentJobsCard({ jobs, selectedJobId, onSelect, optBase, optOn, optIdle }) {
  const selectedFromUrlOnly = Boolean(selectedJobId) && !jobs.some((j) => String(j.id) === selectedJobId);
  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <Briefcase className="h-4 w-4 text-[#93f72b]" {...IS} />
          Luyện theo job bạn quan tâm gần đây
        </h3>
        <p className="mt-0.5 text-xs text-slate-400">
          Chọn một job để buổi phỏng vấn có thêm tối đa 2 câu hỏi của doanh nghiệp đó. Bỏ qua thì hệ thống chọn ngẫu nhiên.
        </p>
      </div>
      <div className="grid gap-2" role="radiogroup" aria-label="Chọn job để luyện">
        <button data-button-surface="none"
          type="button"
          role="radio"
          aria-checked={!selectedJobId}
          onClick={() => onSelect("")}
          className={`${optBase} py-3 ${!selectedJobId ? optOn : optIdle}`}
        >
          <div className="flex items-center gap-3">
            <SelectOptionRing selected={!selectedJobId} />
            <Shuffle className="h-4 w-4 shrink-0 text-slate-300" {...IS} />
            <span className="text-sm font-semibold text-white">Ngẫu nhiên</span>
          </div>
        </button>
        {selectedFromUrlOnly && (
          <button data-button-surface="none" type="button" role="radio" aria-checked className={`${optBase} py-3 ${optOn}`}>
            <div className="flex items-center gap-3">
              <SelectOptionRing selected />
              <span className="text-sm font-semibold text-white">Job bạn vừa chọn ở trang việc làm</span>
            </div>
          </button>
        )}
        {jobs.map((job) => {
          const selected = String(job.id) === selectedJobId;
          return (
            <button data-button-surface="none"
              key={job.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onSelect(String(job.id))}
              className={`${optBase} py-3 ${selected ? optOn : optIdle}`}
            >
              <div className="flex items-start gap-3">
                <SelectOptionRing selected={selected} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{job.title}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {[job.company?.name, job.roleCategoryName].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** IV-08: bước 1, chọn vị trí có kịch bản đã duyệt và mức lương mong muốn (quyết định độ khó câu kỹ thuật). */
function RoleSalaryPanel({ roles, roleCategory, onRoleChange, salaryInput, onSalaryChange }) {
  const role = roles.find((r) => r.key === roleCategory);
  const salary = parseSalaryInput(salaryInput);
  const band = role ? salaryBandOf(role.salaryBands, salary) : null;
  const fieldClass =
    "w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-white focus:border-[#93f72b] focus:outline-none focus:ring-1 focus:ring-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#1a1b23] [html[data-workspace-theme=light]_&]:focus:border-[#8037f4] [html[data-workspace-theme=light]_&]:focus:ring-[#8037f4]";
  return (
    <div className="space-y-3 rounded-xl border border-white/15 bg-white/[0.05] p-4 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-bold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">
          <Briefcase className="h-4 w-4 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]" {...IS} />
          Vị trí và mức lương mong muốn
        </h3>
        <p className="mt-0.5 text-xs text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
          Câu hỏi lấy từ bộ câu đã được chuyên gia duyệt cho vị trí fresher. Mức lương quyết định độ khó câu chuyên môn.
        </p>
      </div>
      {roles.length === 0 ? (
        <p className="text-xs text-amber-300 [html[data-workspace-theme=light]_&]:text-amber-700">Chưa có vị trí nào sẵn sàng cho phỏng vấn AI. Vui lòng quay lại sau.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="interview-role-select" className="block text-xs font-semibold text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">Vị trí</label>
            <AppSelect
              id="interview-role-select"
              size="md"
              value={roleCategory}
              onValueChange={onRoleChange}
              placeholder="Chọn vị trí"
              options={roles.map((r) => ({ value: r.key, label: `${r.name} (fresher)` }))}
            />
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">Mức lương mong muốn (triệu đồng/tháng)</span>
            <input
              type="text"
              inputMode="decimal"
              value={salaryInput}
              onChange={(e) => onSalaryChange(e.target.value)}
              placeholder="Ví dụ: 12"
              className={fieldClass}
            />
          </label>
        </div>
      )}
      {salaryInput.trim() && salary == null && (
        <p className="text-xs text-rose-300 [html[data-workspace-theme=light]_&]:text-rose-600">Nhập mức lương là một số, ví dụ 12 hoặc 12,5.</p>
      )}
      {band && (
        <p className="text-xs text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
          Mức câu hỏi chuyên môn: <span className="font-semibold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">{SALARY_BAND_LABELS[band.salaryBand]}</span>
        </p>
      )}
      {band?.outOfRange && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="text-xs leading-relaxed text-amber-200 [html[data-workspace-theme=light]_&]:text-amber-800">
            Mức lương này cao hơn khoảng thường gặp của vị trí fresher (tới {role.salaryBands.advancedMax} triệu). Buổi phỏng vấn vẫn dùng bộ câu fresher ở mức nâng cao.
          </p>
        </div>
      )}
    </div>
  );
}

/** IV-08: bước 2, "Kỹ năng sẽ được hỏi" kèm lý do (khớp CV/JD ở server). */
function SkillsToAskPanel({ preview, loading }) {
  if (!preview && !loading) return null;
  return (
    <div className="space-y-3 rounded-xl border border-white/15 bg-white/[0.05] p-4 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">Kỹ năng sẽ được hỏi</h3>
        {preview && (
          <span className="text-xs text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
            {preview.scoredQuestionCount} câu chấm điểm
            {preview.companyQuestionCount ? `, gồm ${preview.companyQuestionCount} câu của doanh nghiệp` : ""}
          </span>
        )}
      </div>
      {loading ? (
        <p className="text-xs text-slate-400">Đang cập nhật...</p>
      ) : preview.skillsToAsk.length === 0 ? (
        <p className="text-xs text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">Buổi phỏng vấn hỏi các kỹ năng chính của vị trí.</p>
      ) : (
        <ul className="space-y-2">
          {preview.skillsToAsk.map((s) => (
            <li key={s.skillKey} className="flex items-start justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-slate-50">
              <span className="text-sm font-semibold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">{s.name}</span>
              <span className="shrink-0 text-xs text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]">{skillReasonLabel(s)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Interview() {
  const navigate = useNavigate();
  // JB-06: `/interview?jobPostId=…` (trang job JB-12, thẻ "job quan tâm gần đây" JB-21) → buổi có câu của job đó;
  // không có thì server tự chọn ngẫu nhiên một doanh nghiệp cùng vị trí.
  const [searchParams, setSearchParams] = useSearchParams();
  // C-09: tab "Lịch sử" (`?tab=history`) chỉ cho ứng viên đã đăng nhập; khách và role khác chỉ thấy luồng phỏng vấn.
  const canSeeHistory = hasAuthCredentials() && getUser()?.role === "customer";
  const activeTab = canSeeHistory && searchParams.get("tab") === "history" ? "history" : "analysis";
  const changeTab = (tab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === "history") next.set("tab", "history");
    else next.delete("tab");
    setSearchParams(next, { replace: true });
  };
  // JB-21: job chọn trên thẻ "job quan tâm gần đây" (hoặc chọn sẵn từ URL); rỗng = ngẫu nhiên.
  const [selectedJobId, setSelectedJobId] = useState(() => initialSelectedJobId(searchParams.get("jobPostId")));
  const [recentJobs, setRecentJobs] = useState([]);
  const jobPostId = selectedJobId;

  const [option, setOption] = useState(null);
  const [cvUploaded, setCvUploaded] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [hrGender, setHrGender] = useState(null);
  const [flowStep, setFlowStep] = useState(1);
  const [loadingStep, setLoadingStep] = useState(null); // null | "extracting_cv" | "generating_questions" | "creating_session"
  const [extractWarning, setExtractWarning] = useState("");
  const [showBrowserWarning, setShowBrowserWarning] = useState(false);
  const cvFileInputRef = useRef(null);

  const [latestCV, setLatestCV] = useState(null);

  // IV-08: vị trí + mức lương; chữ CV/JD đọc một lần ở bước 1, dùng cho xem trước và tạo buổi.
  const [roles, setRoles] = useState([]);
  const [roleCategory, setRoleCategory] = useState("");
  const [salaryInput, setSalaryInput] = useState("");
  const [setupTexts, setSetupTexts] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const salary = parseSalaryInput(salaryInput);

  // JD optional input
  const [jdExpanded, setJdExpanded]   = useState(false);
  const [jdInputText, setJdInputText] = useState("");
  const [jdFile, setJdFile]           = useState(null);
  const jdFileInputRef = useRef(null);

  useEffect(() => {
    if (!checkSTTSupport()) setShowBrowserWarning(true);
  }, []);

  // JB-21: tối đa 3 job xem gần đây có câu doanh nghiệp (JB-20). Chỉ ứng viên đăng nhập; lỗi thì ẩn thẻ.
  useEffect(() => {
    if (!hasAuthCredentials() || getUser()?.role !== "customer") return undefined;
    let cancelled = false;
    getRecentJobs().then((res) => {
      if (!cancelled && res.success) setRecentJobs(recentJobsForCard(res.jobs));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hasAuthCredentials()) return undefined;
    let cancelled = false;
    getInterviewRoles().then((res) => {
      if (!cancelled && res.success) setRoles(res.roles);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadLatest = async () => {
      const cv = await getLatestCVAnalysisAsync();
      if (!cancelled) setLatestCV(cv);
    };
    loadLatest();
    const onSaved = () => loadLatest();
    window.addEventListener("cv-analysis-saved", onSaved);
    return () => {
      cancelled = true;
      window.removeEventListener("cv-analysis-saved", onSaved);
    };
  }, []);

  useEffect(() => {
    if (!isLoggedIn()) return;
    try {
      const raw = sessionStorage.getItem(INTERVIEW_SETUP_DRAFT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(INTERVIEW_SETUP_DRAFT_KEY);
      const draft = JSON.parse(raw);
      if (draft.option === "A" || draft.option === "B") setOption(draft.option);
      if (draft.option === "B") {
        const saved = getUploadedCV();
        if (saved?.name) setCvUploaded(true);
      }
      if (draft.step === 2) setFlowStep(2);
    } catch (_) {}
  }, []);

  const storedCV = getUploadedCV();

  const openCvFilePicker = () => {
    cvFileInputRef.current?.click();
  };

  const handleJdFileUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setJdFile(file);
    setJdInputText("");
  };

  const handleSelectAnalyzedCv = () => {
    if (!latestCV) return;
    if (!isLoggedIn()) {
      saveInterviewSetupDraft({ option: "A", step: 1 });
      navigate(buildLoginPath("/interview"));
      return;
    }
    setOption("A");
  };

  const handleSelectUploadCv = () => {
    if (!isLoggedIn()) {
      saveInterviewSetupDraft({ option: "B", step: 1 });
      navigate(buildLoginPath("/interview"));
      return;
    }
    setOption("B");
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      e.target.value = "";
      return;
    }
    if (!isLoggedIn()) {
      saveInterviewSetupDraft({ option: "B", step: 1 });
      navigate(buildLoginPath("/interview"));
      e.target.value = "";
      return;
    }
    setOption("B");
    setUploadedFile(file);
    setCvUploaded(true);
    saveUploadedCV({ name: file.name, size: file.size, type: file.type });
    e.target.value = "";
  };

  const canProceedSetup =
    ((option === "A" && Boolean(latestCV)) || (option === "B" && cvUploaded)) && Boolean(roleCategory) && salary != null;
  const canStart = canProceedSetup && Boolean(hrGender) && Boolean(preview) && !previewLoading;

  const changeRole = (key) => {
    setRoleCategory(key);
    setPreview(null);
  };
  const changeSalary = (value) => {
    setSalaryInput(value);
    setPreview(null);
  };

  /** Đọc chữ CV và JD (ưu tiên JD người dùng dán / tải lên, rồi JD lưu kèm phân tích CV). */
  const readCvJdTexts = async () => {
    let cvText = "";
    let jdText = jdInputText.trim();
    if (option === "A" && latestCV) {
      // API danh sách bỏ cvText cho nhẹ, cần gọi chi tiết để có chữ CV đầy đủ.
      const analysisId = latestCV.id || latestCV.analysisId;
      if (analysisId) {
        setLoadingStep("extracting_cv");
        try {
          const full = await fetchCvAnalysisById(analysisId);
          if (full.success && full.analysis?.cvText?.trim()) {
            cvText = full.analysis.cvText;
            if (!jdText && !jdFile && full.analysis?.jdText?.trim()) jdText = full.analysis.jdText;
          }
        } catch {
          // dùng tóm tắt từ khóa bên dưới
        }
      }
      if (!cvText) {
        cvText = [
          latestCV.position && `Vị trí ứng tuyển: ${latestCV.position}`,
          latestCV.matchedKeywords?.length && `Kỹ năng: ${latestCV.matchedKeywords.join(", ")}`,
        ]
          .filter(Boolean)
          .join("\n\n");
      }
    } else if (option === "B" && uploadedFile) {
      setLoadingStep("extracting_cv");
      const extracted = await extractCvTextFromFile(uploadedFile);
      if (extracted.success && extracted.text) {
        cvText = extracted.text;
      } else {
        setExtractWarning(
          extracted.error || "Không đọc được CV. Buổi phỏng vấn sẽ hỏi các kỹ năng chính của vị trí.",
        );
      }
    }
    if (jdFile && !jdInputText.trim()) {
      setLoadingStep("extracting_jd");
      const jdExtracted = await extractCvTextFromFile(jdFile);
      if (jdExtracted.success && jdExtracted.text) jdText = jdExtracted.text;
    }
    return { cvText, jdText };
  };

  const runPreview = async (texts, jobId) => {
    const res = await previewInterviewPlan({
      roleCategory,
      salary,
      cvText: texts.cvText,
      jdText: texts.jdText,
      ...(jobId && { jobPostId: jobId }),
    });
    if (res.success) {
      setPreview(res.preview);
      return true;
    }
    setPreview(null);
    setExtractWarning(res.error || "Không chuẩn bị được buổi phỏng vấn. Vui lòng thử lại.");
    return false;
  };

  const handleContinueToHr = async () => {
    if (!canProceedSetup || loadingStep) return;
    if (!isLoggedIn()) {
      navigate(buildLoginPath("/interview"));
      return;
    }
    setExtractWarning("");
    try {
      const texts = await readCvJdTexts();
      setSetupTexts(texts);
      setLoadingStep("generating_questions");
      const ok = await runPreview(texts, jobPostId);
      if (ok) setFlowStep(2);
    } catch {
      setExtractWarning("Không thể kết nối tới máy chủ. Vui lòng thử lại.");
    } finally {
      setLoadingStep(null);
    }
  };

  // Đổi job ở bước 2 thì kỹ năng nhóm "JD yêu cầu" và câu doanh nghiệp đổi theo: xem trước lại.
  const previewedJobRef = useRef(jobPostId);
  useEffect(() => {
    if (flowStep !== 2 || !setupTexts || previewedJobRef.current === jobPostId) return undefined;
    previewedJobRef.current = jobPostId;
    let cancelled = false;
    setPreviewLoading(true);
    runPreview(setupTexts, jobPostId).finally(() => {
      if (!cancelled) setPreviewLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [jobPostId, flowStep, setupTexts]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Bước xác nhận camera trước khi vào room — đã đồng ý (đúng version) thì bỏ qua. */
  const [showCameraConsent, setShowCameraConsent] = useState(false);
  const [savingCameraConsent, setSavingCameraConsent] = useState(false);

  const handleStart = () => {
    if (!canStart || loadingStep) return;
    if (!isLoggedIn()) {
      navigate(buildLoginPath("/interview"));
      return;
    }
    if (!hasCameraConsent(getUser())) {
      setShowCameraConsent(true);
      return;
    }
    startInterview();
  };

  const handleCameraConsentChoice = async (accepted) => {
    setSavingCameraConsent(true);
    const res = await saveCameraConsent(accepted);
    setSavingCameraConsent(false);
    setShowCameraConsent(false);
    if (accepted && !res.success) {
      setExtractWarning("Không lưu được lựa chọn camera — buổi phỏng vấn sẽ chạy không dùng camera.");
    }
    startInterview();
  };

  const startInterview = async () => {
    if (!canStart || loadingStep) return;
    if (!isLoggedIn()) {
      navigate(buildLoginPath("/interview"));
      return;
    }
    setExtractWarning("");

    trackAction("interview_start", "/interview");
    // Clear stale session data from previous interview before starting new one
    sessionStorage.removeItem("prointerview_questions");
    sessionStorage.removeItem("prointerview_sessionId");
    sessionStorage.removeItem("prointerview_transcripts");
    sessionStorage.removeItem("prointerview_question_objects");

    let questions = null;
    const { cvText = "", jdText = "" } = setupTexts ?? {};
    const position = option === "A" ? (latestCV?.position || "") : "";

    // Tạo session trước khi vào phòng; sessionId được truyền vào InterviewRoom để lưu từng câu trả lời.
    setLoadingStep("creating_session");
    let sessionId = null;
    if (hasAuthCredentials()) {
      try {
        // IV-08: server chọn câu theo kịch bản đã duyệt; `seed` của bản xem trước giữ đúng bộ kỹ năng đã hiện.
        // cvText/jdText chỉ dùng để khớp kỹ năng, không lưu vào buổi.
        const created = await createInterviewSession(hrGender, {
          roleCategory,
          salary,
          seed: preview?.seed,
          ...(jobPostId && { jobPostId }),
          cvText, jdText, position,
        });
        if (created.success) {
          sessionId = created.sessionId;
          questions = created.questions;
        } else {
          // InterviewRoom luôn yêu cầu sessionId hợp lệ (bounce về /interview nếu thiếu) — báo lỗi
          // ngay tại đây (vd hết quota free) thay vì âm thầm điều hướng vào room rồi bị đẩy ngược lại.
          setExtractWarning(created.error || "Không thể tạo phiên phỏng vấn. Vui lòng thử lại.");
          setLoadingStep(null);
          return;
        }
      } catch {
        setExtractWarning("Không thể kết nối tới máy chủ để tạo phiên phỏng vấn. Vui lòng thử lại.");
        setLoadingStep(null);
        return;
      }
    }

    // Bước cuối: pre-generate video HR cho các câu của buổi (cache theo chữ, dùng chung toàn hệ thống).
    // Timeout: render chậm (chưa có cache) thì câu thiếu video dùng giọng trình duyệt thay vì chặn ứng viên.
    let videoUrls = null;
    if (sessionId) {
      try {
        const configRes = await fetch("/api/ai/config");
        const configBody = configRes.ok ? await configRes.json().catch(() => ({})) : {};
        // AI-15: `videoEnabled` theo provider đang chạy (D-ID hoặc ElevenLabs); `did` là tên cũ.
        const avatarCfg = configBody?.providers?.avatar ?? {};
        const didEnabled = (avatarCfg.videoEnabled ?? avatarCfg.did) === true;

        if (didEnabled) {
          // IV-08: video theo ID câu của buổi (lời dẫn + câu). Câu đã warmup (IV-19) trúng cache, gần như tức thì;
          // quá giờ thì câu thiếu video dùng giọng trình duyệt.
          setLoadingStep("pregenerating_videos");
          const pregenTimeout = new Promise((resolve) =>
            setTimeout(() => resolve({ success: false, timedOut: true }), 150_000)
          );
          // Chỉ ở dev: tạo video N câu đầu (mặc định 3) để test không tốn credit cho câu chưa tới; câu sau đọc bằng
          // giọng trình duyệt. Bản build production luôn tạo đủ câu.
          const questionIndexes = pregenQuestionIndexes(
            questions?.length ?? 0,
            import.meta.env.VITE_INTERVIEW_PREGEN_LIMIT,
            import.meta.env.DEV,
          );
          const pregenResult = await Promise.race([
            pregenerateInterviewVideos(sessionId, { gender: hrGender, ...(questionIndexes && { questionIndexes }) }),
            pregenTimeout,
          ]);
          if (pregenResult.success && pregenResult.videoUrls?.some(Boolean)) {
            videoUrls = (questions ?? []).map((_, i) => pregenResult.videoUrls[i] ?? null);
          }
        }
      } catch {
        // D-ID chưa set hoặc lỗi mạng — phỏng vấn vẫn chạy với TTS fallback
      }
    }

    setLoadingStep(null);

    const interviewData = {
      option,
      hrGender,
      questions,
      sessionId,
      videoUrls,
      // IV-08: buổi theo kịch bản đủ câu từ đầu, không sinh câu giữa buổi.
      cvText, jdText, position,
      personalizedPending: false,
      ...(option === "A" && { useLatestAnalysis: true, latestCV }),
      ...(option === "B" && { storedCV }),
    };

    sessionStorage.setItem("prointerview_hr_gender", hrGender);
    navigate("/interview/room", { state: interviewData });
  };

  const optBase =
    "group relative w-full rounded-xl border-2 p-4 text-left transition-all duration-200 sm:p-5";
  const optIdle =
    "cursor-pointer border-white/20 bg-white/[0.06] hover:border-[#8037f4]/70 hover:bg-white/[0.1] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm [html[data-workspace-theme=light]_&]:hover:border-[#8037f4]/40 [html[data-workspace-theme=light]_&]:hover:bg-slate-50";
  const optOn =
    "border-[#93f72b] bg-[#93f72b]/10 ring-1 ring-[#93f72b]/50 shadow-[0_4px_16px_rgba(147,247,43,0.18)] [html[data-workspace-theme=light]_&]:border-[#8037f4] [html[data-workspace-theme=light]_&]:bg-[#8037f4]/[0.08] [html[data-workspace-theme=light]_&]:ring-[#8037f4]/30";

  return (
    <MentorPageShell bottomPad="pb-16">
      {/* ── Browser STT compatibility warning ─────────────────── */}
      {showBrowserWarning && (
        <BrowserCompatibilityWarning
          onProceed={() => setShowBrowserWarning(false)}
          onCancel={() => navigate("/")}
        />
      )}

      {/* ── Loading step overlay ───────────────────────────────── */}
      {loadingStep && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-md">
          <div className="mx-4 w-full max-w-md rounded-2xl border border-white/10 bg-[#160d33] p-6 shadow-2xl sm:p-8">
            <p className="mb-5 text-center text-base font-bold text-white">
              Quá trình này có thể diễn ra trong ít phút
            </p>
            <AiLoadingState currentStep={loadingStep} />
            <p className="mt-4 text-center text-[11px] text-slate-400">
              Vui lòng không tắt hoặc tải lại trang trong lúc chuẩn bị, để tránh mất lượt sử dụng của bạn.
            </p>
          </div>
        </div>
      )}

      <div className={`relative flex min-h-0 flex-col bg-transparent pb-8 pt-8 sm:pt-10 ${CUSTOMER_SHELL_GUTTER}`}>
        <div className={`${CUSTOMER_SHELL_MAX} mx-auto flex w-full max-w-3xl flex-col`}>
          <CustomerPageHeader
            className="mb-5 w-full text-center"
            title={
              <>
                <span className={CUSTOMER_PAGE_TITLE_BASE}>Luyện phỏng vấn với AI</span>{" "}
                <span className={CUSTOMER_PAGE_TITLE_ACCENT}>
                  từ CV của bạn
                </span>
              </>
            }
            titleClassName={`${CUSTOMER_PAGE_TITLE_CLASS} text-center`}
            subtitle="Từ CV của bạn, ProInterview tạo buổi phỏng vấn thử với HR AI và góp ý sau từng câu trả lời để bạn tự tin hơn trước buổi thật."
            subtitleClassName={`${CUSTOMER_PAGE_SUBTITLE_CLASS} max-w-none lg:whitespace-nowrap`}
          />

          <div className={INTERVIEW_CARD_DARK}>
            {canSeeHistory ? <InterviewPageTabs activeTab={activeTab} onTabChange={changeTab} /> : null}
            {activeTab === "history" ? (
              <div className="px-4 py-5 sm:px-6 sm:py-6">
                <InterviewHistoryPanel embedded />
              </div>
            ) : (
            <div className="px-4 py-5 sm:px-6 sm:py-6">
              <InterviewStepBar current={flowStep} />

                {flowStep === 1 && (
                  <section className="space-y-5">
                    <input
                      ref={cvFileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx"
                      className="hidden"
                      aria-hidden
                      tabIndex={-1}
                      onChange={handleFileUpload}
                    />
                    <input
                      ref={jdFileInputRef}
                      type="file"
                      accept=".pdf"
                      className="hidden"
                      aria-hidden
                      tabIndex={-1}
                      onChange={handleJdFileUpload}
                    />
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">Bước 1: Chọn nguồn CV</h2>
                      <p className="mt-0.5 text-xs sm:text-sm text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                        Hệ thống đọc CV của bạn để chọn kỹ năng cần hỏi trong bộ câu đã được duyệt.
                      </p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <button data-button-surface="none"
                        type="button"
                        aria-pressed={option === "A"}
                        onClick={handleSelectAnalyzedCv}
                        disabled={!latestCV}
                        className={`${optBase} ${option === "A" ? optOn : optIdle} ${!latestCV ? "cursor-not-allowed opacity-60" : ""}`}
                      >
                        <div className="flex items-start gap-3">
                          <SelectOptionRing selected={option === "A"} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <FileStack className="h-5 w-5 shrink-0 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]" {...IS} />
                              <p className="font-bold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">CV đã phân tích</p>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                              {latestCV ? "Kết quả CV + JD đã lưu trên hệ thống" : "Cần phân tích CV trước"}
                            </p>
                          </div>
                        </div>
                      </button>

                      <button data-button-surface="none"
                        type="button"
                        aria-pressed={option === "B"}
                        onClick={handleSelectUploadCv}
                        className={`${optBase} ${option === "B" ? optOn : optIdle}`}
                      >
                        <div className="flex items-start gap-3">
                          <SelectOptionRing selected={option === "B"} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <CloudUpload className="h-5 w-5 shrink-0 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]" {...IS} />
                              <p className="font-bold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">Tải CV mới</p>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">Chọn thẻ, rồi upload file trong ô bên dưới</p>
                          </div>
                        </div>
                      </button>
                    </div>

                    {!latestCV && (
                      <p className="text-xs text-slate-400">
                        Chưa có phân tích CV.{" "}
                        <button data-button-surface="none"
                          type="button"
                          onClick={() => navigate("/cv-analysis")}
                          className="font-semibold text-[#93f72b] hover:underline"
                        >
                          Phân tích CV trước
                        </button>
                        {" "}hoặc chọn Tải CV mới.
                      </p>
                    )}

                    <SourceDetailPanel
                      option={option}
                      latestCV={latestCV}
                      cvUploaded={cvUploaded}
                      uploadedFile={uploadedFile}
                      onPickFile={openCvFilePicker}
                    />

                    <RoleSalaryPanel
                      roles={roles}
                      roleCategory={roleCategory}
                      onRoleChange={changeRole}
                      salaryInput={salaryInput}
                      onSalaryChange={changeSalary}
                    />

                    {/* JD optional, giúp câu hỏi sát yêu cầu công ty hơn */}
                    <div className="overflow-hidden rounded-xl border border-white/15 bg-white/[0.05] transition-all [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
                      <button data-button-surface="none"
                        type="button"
                        onClick={() => setJdExpanded(v => !v)}
                        className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-white/[0.08] [html[data-workspace-theme=light]_&]:hover:bg-slate-50"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-violet-400/40 bg-violet-500/20 text-[11px] font-bold text-[#c084fc] [html[data-workspace-theme=light]_&]:border-violet-300 [html[data-workspace-theme=light]_&]:bg-violet-100 [html[data-workspace-theme=light]_&]:text-violet-700">
                          JD
                        </span>
                        <span className="flex-1 text-sm font-medium text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">
                          Thêm mô tả công việc
                          {(jdFile || jdInputText.trim()) ? (
                            <span className="ml-1.5 text-xs font-normal text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]">
                              ✓ {jdFile ? jdFile.name : `${jdInputText.trim().slice(0, 30)}…`}
                            </span>
                          ) : (
                            <span className="ml-1 text-xs font-normal text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">(tùy chọn)</span>
                          )}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772] transition-transform ${jdExpanded ? "rotate-180" : ""}`}
                          strokeWidth={1.75}
                        />
                      </button>

                      {jdExpanded && (
                        <div className="space-y-2.5 border-t border-white/10 bg-black/20 px-4 pb-4 pt-3 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-slate-50/70">
                          <p className="text-xs text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                            Dán nội dung JD hoặc upload file: kỹ năng JD yêu cầu được ưu tiên hỏi trước.
                          </p>
                          <textarea
                            value={jdInputText}
                            onChange={e => { setJdInputText(e.target.value); if (e.target.value.trim()) setJdFile(null); }}
                            placeholder="Dán mô tả công việc (Job Description) vào đây..."
                            rows={5}
                            className="w-full resize-none rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:border-[#93f72b] focus:outline-none focus:ring-1 focus:ring-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#1a1b23] [html[data-workspace-theme=light]_&]:placeholder:text-slate-400 [html[data-workspace-theme=light]_&]:focus:border-[#8037f4] [html[data-workspace-theme=light]_&]:focus:ring-[#8037f4]"
                          />
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">hoặc</span>
                            <button data-button-surface="none"
                              type="button"
                              onClick={() => jdFileInputRef.current?.click()}
                              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#1a1b23] [html[data-workspace-theme=light]_&]:hover:bg-slate-100"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]" strokeWidth={1.75} />
                              {jdFile ? jdFile.name : "Upload file JD (PDF)"}
                            </button>
                            {jdFile && (
                              <button data-button-surface="none"
                                type="button"
                                onClick={() => setJdFile(null)}
                                className="text-xs text-slate-400 hover:text-rose-400"
                              >
                                ✕ Xoá
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {extractWarning && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <p className="text-xs leading-relaxed text-amber-200 [html[data-workspace-theme=light]_&]:text-amber-800">{extractWarning}</p>
                      </div>
                    )}

                    <button data-button-surface="none"
                      type="button"
                      onClick={handleContinueToHr}
                      disabled={!canProceedSetup}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold transition-all ${
                        canProceedSetup
                          ? CTA_LIME
                          : "cursor-not-allowed border border-white/10 bg-white/[0.06] text-slate-400 font-bold [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-slate-100 [html[data-workspace-theme=light]_&]:text-slate-400"
                      }`}
                    >
                      Tiếp tục
                      <ArrowRight className="h-4 w-4" {...IS} />
                    </button>
                  </section>
                )}

                {flowStep === 2 && (
                  <section className="space-y-5">
                    <div>
                      <h2 className="text-sm sm:text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">Bước 2: Chọn HR AI</h2>
                      <p className="mt-0.5 text-xs sm:text-sm text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">Chọn một HR, có thể xem video ngắn bên dưới trước khi bắt đầu.</p>
                    </div>

                    <SkillsToAskPanel preview={preview} loading={previewLoading} />

                    <div className="grid items-stretch gap-3 sm:grid-cols-2">
                      {(["male", "female"]).map((g) => {
                        const preview = HR_PREVIEWS[g];
                        const Icon = g === "male" ? Mars : Venus;
                        return (
                          <button data-button-surface="none"
                            key={g}
                            type="button"
                            aria-pressed={hrGender === g}
                            onClick={() => setHrGender(g)}
                            className={`${optBase} h-full ${hrGender === g ? optOn : optIdle}`}
                          >
                            <div className="flex items-start gap-3">
                              <SelectOptionRing selected={hrGender === g} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <Icon className="h-5 w-5 shrink-0 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]" {...IS} />
                                  <p className="font-bold text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]">{preview.name}</p>
                                </div>
                                <p className="mt-0.5 text-xs text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">{preview.subtitle}</p>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <HrPreviewPanel hrGender={hrGender} />

                    {shouldShowRecentJobsCard(recentJobs, selectedJobId) && (
                      <RecentJobsCard
                        jobs={recentJobs}
                        selectedJobId={selectedJobId}
                        onSelect={setSelectedJobId}
                        optBase={optBase}
                        optOn={optOn}
                        optIdle={optIdle}
                      />
                    )}

                    {extractWarning && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                        <p className="text-xs leading-relaxed text-amber-200">
                          {extractWarning}
                          {extractWarning.includes("hết lượt") && (
                            <>
                              {" "}
                              <button data-button-surface="none"
                                type="button"
                                onClick={() => navigate("/pricing")}
                                className="font-semibold text-[#93f72b] hover:underline"
                              >
                                Nâng cấp Pro
                              </button>
                            </>
                          )}
                        </p>
                      </div>
                    )}

                    <button data-button-surface="none"
                      type="button"
                      onClick={handleStart}
                      disabled={!canStart || Boolean(loadingStep)}
                      className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold transition-all ${
                        canStart && !loadingStep
                          ? CTA_LIME
                          : "cursor-not-allowed border border-white/10 bg-white/[0.06] text-slate-400 font-bold [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-slate-100 [html[data-workspace-theme=light]_&]:text-slate-400"
                      }`}
                    >
                      {loadingStep ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                          {loadingStep === "extracting_cv" && "Đang đọc CV..."}
                          {loadingStep === "extracting_jd" && "Đang đọc JD..."}
                          {loadingStep === "generating_questions" && "Đang chọn câu hỏi..."}
                          {loadingStep === "creating_session" && "Đang chuẩn bị..."}
                          {loadingStep === "pregenerating_videos" && "Đang tạo video HR..."}
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4" {...IS} />
                          {canStart ? "Bắt đầu phỏng vấn" : "Chọn HR để bắt đầu"}
                        </>
                      )}
                    </button>
                  </section>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <CameraConsentDialog
        open={showCameraConsent}
        saving={savingCameraConsent}
        onAccept={() => handleCameraConsentChoice(true)}
        onDecline={() => handleCameraConsentChoice(false)}
        onOpenChange={(open) => { if (!open && !savingCameraConsent) setShowCameraConsent(false); }}
      />
    </MentorPageShell>
  );
}
