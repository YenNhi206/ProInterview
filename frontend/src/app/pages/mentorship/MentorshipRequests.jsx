import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import {
  ListFilter,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  LockKeyhole,
  MessageSquare,
  Plus,
  RefreshCw,
  Upload,
  Users,
  Route,
  Video,
  Search,
  Award,
  Calendar,
  Send,
  AlertCircle,
  HelpCircle,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { mentorshipBackTarget } from "../../utils/mentor/mentorshipNavigation.js";
import { getUser } from "../../utils/auth/auth.js";
import {
  CUSTOMER_SHELL_GUTTER,
  CUSTOMER_SHELL_MAX,
} from "../../components/layout/customerShellLayout";
import {
  CUSTOMER_PAGE_TITLE_ACCENT,
  CUSTOMER_PAGE_TITLE_BASE,
  CUSTOMER_PAGE_TITLE_CLASS,
} from "../../components/layout/CustomerPageHeader";
import { AppSelect } from "../../components/ui/AppSelect";
import { useWorkspaceTheme } from "../../hooks/useWorkspaceTheme.js";
import {
  listMentorshipDocuments,
  listMentorshipRequests,
  getMentorshipRequest,
  createMentorshipRequest,
  sendMentorshipOffer,
  selectMentorshipOffer,
  withdrawMentorshipOffer,
  closeMentorshipRequest,
  downloadMentorshipFile,
  acceptMentorshipAssessment,
} from "../../api/mentorshipRequestsApi.js";
import { MentorPageShell } from "../../components/mentor/MentorPageShell.jsx";
import { getJob } from "../../api/jobsApi.js";
import { jdFileName, jobToJdText, readJobPostId } from "../../utils/jobs/jobDetail.js";
import { MentorStatPanel, MentorStatFrame } from "../../components/mentor/MentorStatFrames.jsx";
import { mentorRequestStats } from "../../utils/mentor/mentorRequestStats.js";
import "../../../styles/mentorship-requests.css";
import "../../../styles/mentorship-request-new-color.css";
import "../../../styles/mentorship-request-detail.css";
import MoneyInput from "../../components/shared/MoneyInput.jsx";

const TYPES = {
  mock_interview: "Phỏng vấn thử",
  cv_review: "Review CV",
  career_consulting: "Tư vấn nghề nghiệp",
};

const STATUS = {
  open: "Đang nhận đề nghị",
  selected: "Đã chọn Mentor",
  assessing: "Đang đánh giá đầu vào",
  path_proposed: "Đã đề xuất lộ trình",
  closed: "Đã đóng",
};

/** Nhu cầu một buổi giữ status `selected` sau khi đặt lịch: hiện theo booking cho rõ. */
function requestStatusLabel(request) {
  if (request?.requestKind === "session" && request?.status === "selected" && request?.bookingId) {
    return request.bookingPaid ? "Đã đặt lịch" : "Chờ thanh toán";
  }
  return STATUS[request?.status];
}

/** Trạng thái sau khi đã chọn Mentor (LP-05): vẫn hiện khung Mentor đã chọn và cho đặt lịch thường. */
const CHOSEN_STATUSES = ["selected", "assessing", "path_proposed"];
/** Mentee chọn khi đăng (backend `requestKind`). Nhu cầu cũ không có trường này là lộ trình. */
const REQUEST_KINDS = {
  session: {
    label: "Một buổi phỏng vấn",
    short: "Một buổi",
    hint: "Mentor đề xuất giờ, bạn chọn một giờ rồi thanh toán theo ngân sách đã đặt.",
  },
  learning_path: {
    label: "Lộ trình",
    short: "Lộ trình",
    hint: "Buổi đầu 0đ để mentor đánh giá, sau đó mentor gửi lộ trình nhiều buổi, bạn trả trọn gói.",
  },
};
/** Lý do rút đề nghị (backend `OFFER_WITHDRAW_REASONS`). */
/** Giờ đề xuất của đề nghị một buổi. */
const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const slotKeyOf = (slot) => `${slot.date} ${slot.timeSlot}`;
function slotDate(slot) {
  const [d, m, y] = String(slot.date).split("/").map(Number);
  return new Date(y, m - 1, d);
}
/** "T7 19/12" */
function slotDayLabel(slot) {
  return `${WEEKDAY_SHORT[slotDate(slot).getDay()]} ${String(slot.date).slice(0, 5)}`;
}
/** Nhóm giờ theo ngày, giữ thứ tự. */
function groupSlotsByDay(slots) {
  const days = new Map();
  for (const slot of slots || []) {
    if (!days.has(slot.date)) days.set(slot.date, []);
    days.get(slot.date).push(slot);
  }
  return [...days.entries()].map(([date, items]) => ({ date, items }));
}
/** Link sang checkout cho buổi đặt từ nhu cầu một buổi, cùng tham số trang đặt lịch vẫn gửi. */
function requestCheckoutUrl(request, offer, slot) {
  const price = Number(request.budget) > 0 ? Number(request.budget) : Number(offer.priceEstimate) || 0;
  const params = new URLSearchParams({
    type: "booking",
    mentorId: offer.mentorPublicId,
    price: String(price),
    sessionType: request.sessionType,
    slots: JSON.stringify([{ dateKey: slot.date, dayFull: `${slotDayLabel(slot)}/${String(slot.date).slice(6)}`, time: slot.timeSlot }]),
    position: request.position || "",
    note: request.description || "",
    cvFile: request.cvName || "",
    cvFileUrl: `/api/mentorship-requests/${request.id}/files/cv`,
    jdFile: request.jdName || "",
    jdFileUrl: request.jdName ? `/api/mentorship-requests/${request.id}/files/jd` : "",
    mentorshipRequestId: request.id,
  });
  return `/checkout?${params.toString()}`;
}

const WITHDRAW_REASONS = {
  schedule: "Lịch của tôi không còn phù hợp",
  expertise: "Nhu cầu không đúng chuyên môn của tôi",
  edit: "Tôi muốn sửa nội dung đề nghị",
  other: "Lý do khác",
};
function withdrawReasonText(offer) {
  if (!offer?.withdrawReason) return "";
  return offer.withdrawReason === "other" && offer.withdrawNote ? offer.withdrawNote : WITHDRAW_REASONS[offer.withdrawReason] || "";
}
const kindOf = (row) => (row?.requestKind === "session" ? "session" : "learning_path");

function RequestKindBadge({ kind }) {
  return (
    <span className={`mr-kind-badge mr-kind-badge--${kind === "session" ? "session" : "path"}`}>
      {REQUEST_KINDS[kind].short}
    </span>
  );
}

const ASSESSMENT_STATUS = {
  pending: "Chờ xác nhận",
  confirmed: "Đã hẹn",
  in_progress: "Đang diễn ra",
  completed: "Đã hoàn thành",
  cancelled: "Đã hủy",
  no_show: "Vắng mặt",
  rescheduled: "Đã dời lịch",
};

/** Buổi 0đ đã kết thúc không thành (hủy / vắng) → Mentor được hẹn lại. */
const assessmentClosed = (assessment) =>
  !assessment || ["cancelled", "no_show"].includes(assessment.status);

/** <input type="date"> trả YYYY-MM-DD; booking dùng DD/MM/YYYY. */
const toBookingDate = (value) => {
  const [y, m, d] = String(value || "").split("-");
  return y && m && d ? `${d}/${m}/${y}` : "";
};

/** Ngày / giờ hiện tại theo máy người dùng, dạng giá trị của <input type="date"> và <input type="time">. */
const pad2 = (n) => String(n).padStart(2, "0");
const todayInputValue = (now = new Date()) => `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
const nowTimeValue = (now = new Date()) => `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

const money = (value) => `${Number(value || 0).toLocaleString("vi-VN")}₫`;
const date = (value) => new Date(value).toLocaleDateString("vi-VN");


/** V4 C-07 "Review and pay": ứng viên đóng được yêu cầu tới trước khi trả tiền lộ trình (backend `REQUEST_CLOSABLE_STATUSES`). */
const CLOSABLE_REQUEST_STATUSES = ["open", "selected", "assessing", "path_proposed"];
function canCandidateCloseRequest(request) {
  if (!CLOSABLE_REQUEST_STATUSES.includes(request?.status)) return false;
  // Một buổi đã giữ giờ / đã trả tiền: hủy buổi ở Lịch hẹn, không đóng nhu cầu.
  if (request?.requestKind === "session" && request?.bookingId) return false;
  return !["active", "completed"].includes(request?.learningPath?.status);
}

export function MentorshipRequests() {
  const user = getUser();
  const mentor = user?.role === "mentor";
  const base = mentor ? "/mentor/requests" : "/mentor-requests";
  const { requestId } = useParams();
  useEffect(() => {
    setOfferSlots([]);
    setPickedSlot(null);
  }, [requestId]);
  const navigate = useNavigate();
  const location = useLocation();

  /** Tab danh sách của mentor; `?scope=mine` mở thẳng tab "Đề nghị của tôi" (link trong thông báo sau khi gửi đề nghị). */
  const scopeFromUrl = new URLSearchParams(location.search).get("scope") === "mine" ? "mine" : "open";
  const [scope, setScope] = useState(scopeFromUrl);
  useEffect(() => {
    setScope(scopeFromUrl);
  }, [scopeFromUrl]);
  /** Liên kết kèm thông báo thành công, ví dụ tới tab "Đề nghị của tôi". */
  const [noticeLink, setNoticeLink] = useState(null);
  const [rows, setRows] = useState([]);
  /** Số liệu đầu trang của mentor: luôn tính từ cả 2 danh sách, không đổi theo tab. */
  const [summaryRows, setSummaryRows] = useState({ open: [], mine: [] });
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState(null);
  /** Mentor: giờ chọn đề xuất trong form đề nghị (key "DD/MM/YYYY HH:mm"). */
  const [offerSlots, setOfferSlots] = useState([]);
  /** Mentee: giờ chọn trên thẻ đề nghị { offerId, slot }. */
  const [pickedSlot, setPickedSlot] = useState(null);
  /** Hộp rút đề nghị: lý do đã chọn + ghi chú khi chọn "Lý do khác". */
  const [withdrawReason, setWithdrawReason] = useState("");
  const [withdrawNote, setWithdrawNote] = useState("");
  const confirmationRef = useRef(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [sessionFilter, setSessionFilter] = useState("all");
  /** Ngày buổi đánh giá đang chọn: hôm nay thì giờ bắt đầu không được trước giờ hiện tại. */
  const [assessmentDate, setAssessmentDate] = useState("");

  // Link từ trang lộ trình (`#buoi-danh-gia`): cuộn tới khung buổi đánh giá 0đ sau khi tải xong yêu cầu.
  useEffect(() => {
    if (!request || location.hash !== "#buoi-danh-gia") return;
    document.getElementById("buoi-danh-gia")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [request, location.hash]);

  useEffect(() => {
    if (confirmation && confirmationRef.current && !confirmationRef.current.open) {
      confirmationRef.current.showModal();
    }
  }, [confirmation]);

  const [reload, setReload] = useState(0);
  const isNew = requestId === "new" && !mentor;
  const isListView = !requestId && !isNew;
  const listLoadedOnce = useRef(false);
  const backTarget = mentorshipBackTarget({
    returnTo: location.state?.returnTo,
    mentor,
    detail: !!requestId && !isNew,
  });
  const entryState = { returnTo: `${location.pathname}${location.search}` };
  const requestTitle = request?.title || location.state?.title || "";

  const [documentMode, setDocumentMode] = useState({ cv: "upload", jd: "upload" });
  const [sessionType, setSessionType] = useState("mock_interview");
  const [requestKind, setRequestKind] = useState("session");
  const [savedDocChoice, setSavedDocChoice] = useState({ cv: "", jd: "" });
  const [selectedFiles, setSelectedFiles] = useState({ cv: "", jd: "" });
  const { resolved: resolvedTheme } = useWorkspaceTheme(true);

  // JB-12: yêu cầu mentor gắn job (`/mentor-requests/new?jobPostId=`), JD lấy từ mô tả job.
  const jobPostId = isNew ? readJobPostId(new URLSearchParams(location.search)) : "";
  const [jobPost, setJobPost] = useState(null);
  const [jobPostError, setJobPostError] = useState("");
  useEffect(() => {
    if (!jobPostId) {
      setJobPost(null);
      setJobPostError("");
      return undefined;
    }
    let active = true;
    getJob(jobPostId).then((res) => {
      if (!active) return;
      if (res.success) {
        setJobPost(res.job);
        setJobPostError("");
        setDocumentMode((prev) => ({ ...prev, jd: "job" }));
      } else {
        setJobPost(null);
        setJobPostError(res.error || "Không tải được tin tuyển dụng.");
      }
    });
    return () => {
      active = false;
    };
  }, [jobPostId]);
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState("");
  const [documentsReload, setDocumentsReload] = useState(0);

  useEffect(() => {
    if (!isNew) return;
    let active = true;
    setDocumentsLoading(true);
    setDocumentsError("");
    listMentorshipDocuments()
      .then((body) => {
        if (active) setDocuments(body.documents || []);
      })
      .catch((err) => {
        if (active) setDocumentsError(err.message);
      })
      .finally(() => {
        if (active) setDocumentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isNew, documentsReload]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setNotice("");
    setRequest(null);
    setConfirmation(null);

    const fetchData = isNew
      ? Promise.resolve(null)
      : requestId
      ? getMentorshipRequest(requestId)
      : listMentorshipRequests(scope);

    fetchData
      .then((body) => {
        if (!active) return;
        if (requestId) {
          setRequest(body?.request || null);
        } else {
          setRows(body?.requests || []);
          listLoadedOnce.current = true;
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [requestId, scope, reload, isNew]);

  useEffect(() => {
    if (!mentor || requestId) return undefined;
    let active = true;
    Promise.all([listMentorshipRequests("open"), listMentorshipRequests("mine")])
      .then(([open, mine]) => {
        if (active) setSummaryRows({ open: open?.requests || [], mine: mine?.requests || [] });
      })
      .catch(() => {
        /* Lỗi tải đã hiện ở danh sách chính; ô số liệu giữ giá trị cũ. */
      });
    return () => {
      active = false;
    };
  }, [mentor, requestId, reload]);

  const action = async (fn, message, link = null) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setNoticeLink(null);
    try {
      const body = await fn();
      if (body?.request) setRequest(body.request);
      setNotice(message);
      setNoticeLink(link);
      setConfirmation(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const chosen = request?.offers?.find((offer) => offer.id === request.selectedOfferId);
  const ownOffer = mentor ? request?.offers?.[0] : null;
  /** Đề nghị đã rút được gửi lại đúng 1 lần (backend `resentAt`). */
  const canResendOffer = ownOffer?.status === "withdrawn" && !ownOffer?.resentAt;

  const submitNew = async (event) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (jobPost && documentMode.jd === "job") {
      form.set("jd", new File([jobToJdText(jobPost)], jdFileName(jobPost.title), { type: "text/plain" }));
    }
    for (const kind of ["cv", "jd"]) {
      if (documentMode[kind] === "saved") {
        if (!form.get(`${kind}Source`)) {
          setError(`Vui lòng chọn ${kind.toUpperCase()} đã lưu trước khi đăng nhu cầu.`);
          return;
        }
        continue;
      }
      if (form.get(`${kind}Source`)) continue;
      const file = form.get(kind);
      if (
        !file?.size ||
        file.size > 5 * 1024 * 1024 ||
        !/\.(pdf|doc|docx|txt)$/i.test(file.name)
      ) {
        setError("CV và JD phải là PDF, DOC, DOCX hoặc TXT, tối đa 5MB mỗi file.");
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      const body = await createMentorshipRequest(form);
      navigate(`${base}/${body.request.id}`, {
        replace: true,
        state: { returnTo: backTarget.to, title: body.request?.title },
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const submitOffer = (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (kindOf(request) === "session") {
      if (!offerSlots.length) {
        setError("Chọn ít nhất 1 khung giờ bạn có thể nhận buổi.");
        return;
      }
      const byKey = new Map((request.myOpenSlots || []).map((slot) => [slotKeyOf(slot), slot]));
      data.proposedSlots = offerSlots.map((key) => byKey.get(key)).filter(Boolean).map(({ date, timeSlot }) => ({ date, timeSlot }));
      data.availability = "";
    }
    action(
      () => sendMentorshipOffer(request.id, data),
      "Đã gửi đề nghị.",
      { to: `${base}?scope=mine`, label: "Xem trong Đề nghị của tôi" }
    );
  };
  const submitAssessment = (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const payload = {
      date: toBookingDate(data.get("date")),
      timeSlot: String(data.get("timeSlot") || ""),
      note: String(data.get("note") || ""),
    };
    if (!payload.date || !payload.timeSlot) {
      setError("Chọn ngày và giờ cho buổi đánh giá.");
      return;
    }
    const startsAt = new Date(`${data.get("date")}T${payload.timeSlot}`);
    if (!(startsAt.getTime() > Date.now())) {
      setError("Giờ này đã qua. Chọn giờ bắt đầu sau thời điểm hiện tại.");
      return;
    }
    action(
      () => acceptMentorshipAssessment(request.id, payload),
      "Đã hẹn buổi đánh giá 0đ. Mentee đã nhận thông báo."
    );
  };

  const canScheduleAssessment =
    mentor &&
    request &&
    kindOf(request) === "learning_path" &&
    ["selected", "assessing"].includes(request.status) &&
    request.canDownload &&
    assessmentClosed(request.assessment);

  // Filtered rows for list view
  const filteredRows = useMemo(() => {
    return (rows || []).filter((row) => {
      // Nhu cầu lộ trình không có loại hỗ trợ (sessionType chỉ là giá trị mặc định backend cần): lọc riêng bằng "Lộ trình".
      if (sessionFilter === "learning_path" && kindOf(row) !== "learning_path") return false;
      if (!["all", "learning_path"].includes(sessionFilter) && (kindOf(row) !== "session" || row.sessionType !== sessionFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchPos = (row.position || "").toLowerCase().includes(q);
        const matchTitle = (row.title || "").toLowerCase().includes(q);
        const matchDesc = (row.description || "").toLowerCase().includes(q);
        if (!matchPos && !matchTitle && !matchDesc) return false;
      }
      return true;
    })
      // Nhu cầu còn đang xử lý lên trước, đã đóng xuống cuối; trong mỗi nhóm mới đăng lên trước.
      .sort((a, b) =>
        (a.status === "closed") - (b.status === "closed") ||
        new Date(b.createdAt) - new Date(a.createdAt));
  }, [rows, sessionFilter, searchQuery]);

  const mentorStats = useMemo(() => mentorRequestStats(summaryRows.open, summaryRows.mine), [summaryRows]);

  const content = (
    <div className={`mr-page ${mentor ? "mr-page-mentor" : "mr-page-customer"} ${isNew ? "mr-page-new" : requestId ? "mr-page-detail" : ""}`}>
      {/* Top Header */}
      <header className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {!isListView && backTarget ? (
            <nav
              aria-label="Đường dẫn điều hướng"
              className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-400 [html[data-workspace-theme=light]_&]:text-[#6b6785]"
            >
              <Link
                to={backTarget.to}
                className="text-[#c4b5fd] underline-offset-4 transition-colors hover:text-white hover:underline [html[data-workspace-theme=light]_&]:text-[#6d28d9] [html[data-workspace-theme=light]_&]:hover:text-[#5b21b6]"
              >
                {backTarget.label}
              </Link>
              <span aria-hidden>›</span>
              <span aria-current="page" className="text-slate-200 [html[data-workspace-theme=light]_&]:text-[#23252f]">
                {isNew ? "Đăng nhu cầu" : "Chi tiết"}
              </span>
            </nav>
          ) : null}
          <h1 className={mentor ? "font-headline text-3xl font-black tracking-tight text-white sm:text-4xl" : `font-headline ${CUSTOMER_PAGE_TITLE_CLASS}`}>
            {isNew ? (
              <>
                <span className={CUSTOMER_PAGE_TITLE_BASE}>Đăng nhu cầu</span>{" "}
                <span className={CUSTOMER_PAGE_TITLE_ACCENT}>tìm Mentor</span>
              </>
            ) : requestId ? (
              <span className={mentor ? "text-white [html[data-workspace-theme=light]_&]:text-[#1a1b23]" : CUSTOMER_PAGE_TITLE_BASE}>Chi tiết nhu cầu</span>
            ) : mentor ? (
              <>
                Nhu cầu <span className="text-[#93f72b]">của mentee</span>
              </>
            ) : (
              <>
                <span className={CUSTOMER_PAGE_TITLE_BASE}>Yêu cầu</span>{" "}
                <span className={CUSTOMER_PAGE_TITLE_ACCENT}>của tôi</span>
              </>
            )}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
            {isNew
              ? "Chia sẻ mục tiêu nghề nghiệp và đính kèm hồ sơ để nhận đề nghị từ Mentor chuyên gia."
              : requestId
              ? mentor
                ? "Đọc mentee cần gì và tài liệu đính kèm. Nếu bạn giúp được, gửi đề nghị ở bên dưới."
                : "Xem các đề nghị mentor gửi và chọn người phù hợp với bạn."
              : mentor
              ? "Mentee đăng nhu cầu cần hỗ trợ. Chọn nhu cầu hợp với chuyên môn của bạn và gửi đề nghị."
              : "Đăng nhu cầu, nhận đề xuất giải pháp và lựa chọn Mentor phù hợp nhất."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!isNew && (
            <button
              type="button"
              data-button-surface="none"
              disabled={busy || loading}
              onClick={() => setReload((v) => v + 1)}
              aria-label="Làm mới danh sách"
              title="Làm mới"
              className="pi-refresh-icon-btn group"
            >
              <RefreshCw size={17} strokeWidth={1.85} className={`transition-transform duration-500 ${loading ? "animate-spin" : "group-hover:rotate-180"}`} aria-hidden="true" />
            </button>
          )}
          {!requestId && !mentor && (
            <Link
              to={`${base}/new`}
              state={entryState}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#b8ff78] bg-[#93f72b] px-5 text-xs font-bold text-[#131f00] shadow-[0_0_20px_rgba(147,247,43,0.28)] transition hover:bg-[#a8ff4e] [html[data-workspace-theme=light]_&]:border-[#7fd925]"
            >
              <Plus size={16} strokeWidth={2} />
              Đăng nhu cầu mới
            </Link>
          )}
        </div>
      </header>

      {/* Global Alerts */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-6 flex items-center justify-between gap-3 rounded-[16px] border border-rose-500/30 bg-rose-950/40 px-5 py-3.5 text-xs font-medium text-rose-200 backdrop-blur-xl [html[data-workspace-theme=light]_&]:border-rose-200 [html[data-workspace-theme=light]_&]:bg-rose-50 [html[data-workspace-theme=light]_&]:text-rose-700"
            role="alert"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle size={16} strokeWidth={1.85} className="text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-600" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setReload((v) => v + 1)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 [html[data-workspace-theme=light]_&]:border-rose-200 [html[data-workspace-theme=light]_&]:text-rose-700"
            >
              <RefreshCw size={12} /> Tải lại
            </button>
          </motion.div>
        )}
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-6 flex items-center gap-2.5 rounded-[16px] bg-[#93f72b] px-5 py-3.5 text-sm font-semibold text-[#142000]"
            role="status"
          >
            <CheckCircle2 size={16} strokeWidth={2} className="text-[#142000]" />
            <span>{notice}</span>
            {noticeLink ? (
              <Link
                to={noticeLink.to}
                className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#142000] px-3.5 py-1.5 text-xs font-bold text-[#93f72b] hover:bg-black"
              >
                {noticeLink.label}
                <ArrowRight size={13} strokeWidth={2.2} />
              </Link>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Loading Skeleton: chỉ lần tải đầu. Đổi tab ở danh sách thì tải tại chỗ (xem khối Requests Grid). */}
      {loading && !(isListView && listLoadedOnce.current) ? (
        <div className="flex flex-col items-center justify-center rounded-[24px] border border-white/10 bg-[#18113c]/80 p-16 text-center backdrop-blur-2xl [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white/95">
          <div className="relative mb-4">
            <RefreshCw size={32} strokeWidth={1.85} className="animate-spin text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]" />
          </div>
          <p className="text-sm font-semibold text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">Đang tải danh sách nhu cầu…</p>
        </div>
      ) : isNew ? (
        /* Create Request View (Candidate only) */
        <form className="mr-form mr-panel mr-new-form" onSubmit={submitNew} key={jobPost?.id || "no-job"}>
          <fieldset className="mr-kind-picker">
            <legend>
              <span className="mr-step" aria-hidden>1</span>
              Bạn cần gì từ mentor? <small>Chọn một</small>
            </legend>
            <input type="hidden" name="requestKind" value={requestKind} />
            <div className="mr-kind-options" role="radiogroup" aria-label="Loại nhu cầu">
              {Object.entries(REQUEST_KINDS).map(([key, kind]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={requestKind === key}
                  data-button-surface="none"
                  className={`mr-kind-option mr-kind-option--${key === "session" ? "session" : "path"}`}
                  onClick={() => setRequestKind(key)}
                >
                  <span className="mr-kind-icon" aria-hidden>
                    {key === "session" ? <Video size={20} strokeWidth={2} /> : <Route size={20} strokeWidth={2} />}
                  </span>
                  <span className="mr-kind-text">
                    <strong>{kind.label}</strong>
                    <span>{kind.hint}</span>
                  </span>
                  <span className="mr-kind-radio" aria-hidden />
                </button>
              ))}
            </div>
          </fieldset>
          {jobPost ? (
            <div className="mr-job-link flex items-start gap-3 rounded-[16px] border border-[#93f72b]/30 bg-[#93f72b]/10 p-4 [html[data-workspace-theme=light]_&]:border-[#8037f4]/25 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]">
              <Briefcase size={18} strokeWidth={1.85} className="mt-0.5 shrink-0 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]" />
              <div className="min-w-0 text-sm">
                <p className="font-bold text-white [html[data-workspace-theme=light]_&]:text-[#1e1b2e]">
                  Gắn với job: {jobPost.title}
                  {jobPost.company?.name ? ` · ${jobPost.company.name}` : ""}
                </p>
                <p className="mt-0.5 text-xs text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                  Mentor thấy job này và dựa vào năng lực job yêu cầu để đề xuất lộ trình.
                </p>
              </div>
              <input type="hidden" name="jobPostId" value={jobPost.id} />
            </div>
          ) : jobPostError ? (
            <p className="mr-document-hint" role="alert">
              {jobPostError} Yêu cầu sẽ được gửi không kèm job.
            </p>
          ) : null}
          <p className="mr-step-heading">
            <span className="mr-step" aria-hidden>2</span>
            Thông tin nhu cầu
          </p>
          <div className={requestKind === "session" ? "mr-form-grid" : "mr-form-single"}>
            <label>
              <span>Vị trí ứng tuyển</span>
              <input name="position" required maxLength={160} defaultValue={jobPost?.title || ""} placeholder="Ví dụ: Frontend Developer" />
            </label>
            {/* Lộ trình: mentor soạn nội dung sau buổi đánh giá, mentee không chọn hình thức; backend vẫn cần sessionType nên gửi mặc định. */}
            {requestKind !== "session" ? <input type="hidden" name="sessionType" value="mock_interview" /> : null}
            {requestKind === "session" ? (
            <label>
              <span>Hình thức hỗ trợ</span>
              <input type="hidden" name="sessionType" value={sessionType} />
              <AppSelect
                aria-label="Hình thức hỗ trợ"
                theme={resolvedTheme}
                size="default"
                value={sessionType}
                onValueChange={setSessionType}
                triggerClassName="min-h-[44px] w-full rounded-xl border border-white/12 bg-[#100a28]/90 px-3.5 text-sm font-medium text-white transition hover:border-[#8037f4]/50 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#faf8ff] [html[data-workspace-theme=light]_&]:text-[#1e1b2e]"
                options={Object.entries(TYPES).map(([key, label]) => ({ value: key, label }))}
              />
            </label>
            ) : null}
          </div>
          <label>
            <span>Bạn muốn Mentor giúp gì?</span>
            <textarea
              name="description"
              required
              minLength={20}
              maxLength={4000}
              rows={4}
              placeholder="Ví dụ: Luyện trả lời câu hỏi React, tối ưu kỹ năng đàm phán lương và góp ý cách trình bày dự án trong CV."
            />
          </label>
          {requestKind === "session" ? (
            <label>
              <span>Ngân sách cho buổi</span>
              <MoneyInput name="budget" required min={1000} max={100000000} placeholder="Ví dụ: 300.000" />
              <small className="mr-field-hint">
                Đây là số tiền bạn trả cho buổi 60 phút. Mentor thấy hợp lý sẽ gửi đề nghị; bạn chọn mentor, thanh toán rồi đặt giờ.
              </small>
            </label>
          ) : null}
          <details className="mr-optional">
            <summary>
              {requestKind === "session" ? "Thêm thời gian mong muốn" : "Thêm thời gian và ngân sách dự kiến"} <span>(Không bắt buộc)</span>
            </summary>
            <div className={requestKind === "session" ? "mr-form-single" : "mr-form-grid"}>
              <label>
                <span>Thời gian mong muốn</span>
                <input name="availability" maxLength={500} placeholder="Ví dụ: Tối thứ 3 hoặc thứ 5 sau 19:30" />
              </label>
              {requestKind !== "session" ? (
              <label>
                <span>Ngân sách dự kiến cho lộ trình</span>
                <MoneyInput name="budget" min={0} max={100000000} placeholder="Để trống nếu chưa xác định" />
                <small className="mr-field-hint">Mentor báo giá trọn gói sau buổi đánh giá 0đ. Bạn đồng ý thì mới thanh toán.</small>
              </label>
              ) : null}
            </div>
          </details>

          <div className="mr-document-section-heading">
            <h2 className="mr-step-heading text-base font-bold text-white sm:text-lg [html[data-workspace-theme=light]_&]:text-[#1e1b2e]">
              <span className="mr-step" aria-hidden>3</span>
              CV & JD mục tiêu
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
              <LockKeyhole size={14} strokeWidth={1.85} className="text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#8037f4]" />
              Chỉ chia sẻ với Mentor bạn chọn
            </span>
          </div>

          <div className="mr-form-grid">
            {["cv", "jd"].map((kind) => {
              const saved = documents.filter((doc) => doc.kind === kind);
              const tabs = [
                { key: "upload", label: "Tải file mới" },
                { key: "saved", label: `Chọn ${kind.toUpperCase()} đã lưu` },
                ...(kind === "jd" && jobPost ? [{ key: "job", label: "Lấy từ job" }] : []),
              ];
              return (
                <div className={`mr-upload mr-upload--${kind}`} key={kind}>
                  <div className="mr-document-heading">
                    <span className="mr-doc-tile" aria-hidden>
                      <FileText size={16} strokeWidth={2} />
                    </span>
                    <strong className="text-white [html[data-workspace-theme=light]_&]:text-[#1e1b2e]">{kind.toUpperCase()}</strong>
                  </div>
                  <div
                    className="relative mb-4 flex w-full items-center gap-1 border p-1 rounded-full border-white/10 bg-white/5"
                    role="group"
                    aria-label={`Nguồn ${kind.toUpperCase()}`}
                  >
                    {tabs.map((tab) => {
                      const isSelected = documentMode[kind] === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          data-button-surface="none"
                          aria-pressed={isSelected}
                          onClick={() => setDocumentMode((prev) => ({ ...prev, [kind]: tab.key }))}
                          data-on-brand={isSelected ? "" : undefined}
                          className={`relative flex-1 rounded-full px-3 py-2 text-center text-xs font-semibold transition-colors duration-200 select-none ${
                            isSelected
                              ? "font-bold text-white"
                              : "text-slate-400 hover:text-white hover:bg-white/5"
                          }`}
                        >
                          {isSelected ? (
                            <motion.div
                              layoutId={`mr-doc-tab-${kind}`}
                              className="absolute inset-0 rounded-full bg-[#8037f4]"
                              transition={{ type: "spring", stiffness: 450, damping: 35 }}
                            />
                          ) : null}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {kind === "jd" && jobPost && documentMode.jd === "job" ? (
                    <p className="mr-document-hint">
                      JD được tạo từ mô tả, kỹ năng và năng lực yêu cầu của job “{jobPost.title}”.
                    </p>
                  ) : documentMode[kind] === "upload" ? (
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-300 [html[data-workspace-theme=light]_&]:text-[#442268]">
                        Tệp từ máy tính
                      </span>
                      <div
                        className={`mr-file-dropzone relative flex items-center gap-3.5 rounded-xl border border-dashed px-4 py-3.5 transition ${
                          selectedFiles[kind]
                            ? "border-[#93f72b]/45 bg-[#93f72b]/[0.06] [html[data-workspace-theme=light]_&]:border-[#8037f4]/45 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]/60"
                            : "border-white/15 bg-white/[0.02] hover:border-[#8037f4]/50 hover:bg-white/[0.04] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:hover:border-[#8037f4]"
                        }`}
                      >
                        <Upload
                          size={18}
                          strokeWidth={1.85}
                          className={
                            selectedFiles[kind]
                              ? "shrink-0 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#8037f4]"
                              : "shrink-0 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#8037f4]"
                          }
                          aria-hidden
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-white [html[data-workspace-theme=light]_&]:text-[#1e1b2e]">
                            {selectedFiles[kind] || `Chọn tệp ${kind.toUpperCase()} từ máy tính`}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                            PDF, DOC, DOCX, TXT · tối đa 5MB
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
                          {selectedFiles[kind] ? "Đổi file" : "Chọn tệp"}
                        </span>
                        <input
                          name={kind}
                          type="file"
                          accept=".pdf,.doc,.docx,.txt"
                          required
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                          onChange={(e) => {
                            const fileName = e.target.files?.[0]?.name || "";
                            setSelectedFiles((prev) => ({ ...prev, [kind]: fileName }));
                          }}
                        />
                      </div>
                    </label>
                  ) : documentsLoading ? (
                    <p className="mr-document-hint" role="status">
                      Đang tải tài liệu của bạn…
                    </p>
                  ) : documentsError ? (
                    <div>
                      <p className="mr-document-hint" role="alert">
                        {documentsError}
                      </p>
                      <button
                        type="button"
                        data-button-surface="none"
                        className="mr-text-button"
                        onClick={() => setDocumentsReload((v) => v + 1)}
                      >
                        Thử tải lại
                      </button>
                    </div>
                  ) : saved.length ? (
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-300 [html[data-workspace-theme=light]_&]:text-[#442268]">
                        Chọn một phiên bản
                      </span>
                      <input type="hidden" name={`${kind}Source`} value={savedDocChoice[kind]} />
                      <AppSelect
                        aria-label={`Chọn ${kind.toUpperCase()} đã lưu`}
                        theme={resolvedTheme}
                        size="default"
                        value={savedDocChoice[kind]}
                        placeholder={`Chọn ${kind.toUpperCase()} đã tải trước đây…`}
                        onValueChange={(val) => setSavedDocChoice((prev) => ({ ...prev, [kind]: val }))}
                        triggerClassName="min-h-[44px] w-full rounded-xl border border-white/12 bg-[#100a28]/90 px-3.5 text-xs font-medium text-white transition hover:border-[#8037f4]/50 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#1e1b2e]"
                        options={saved.map((doc) => ({
                          value: doc.id,
                          label: `${doc.name} · ${doc.source} · ${date(doc.createdAt)}`,
                        }))}
                      />
                      <small className="mr-document-hint">
                        Yêu cầu mới sẽ giữ bản sao tài liệu bạn chọn (tối đa 5MB).
                      </small>
                    </label>
                  ) : (
                    <div>
                      <p className="mr-document-hint">
                        Chưa có {kind.toUpperCase()} đã lưu trong lịch sử phân tích của bạn.
                      </p>
                      <button
                        type="button"
                        data-button-surface="none"
                        className="mr-text-button"
                        onClick={() => setDocumentMode((prev) => ({ ...prev, [kind]: "upload" }))}
                      >
                        Tải file từ máy tính →
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mr-form-bottom">
            <p className="text-xs text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
              Mentor sẽ gửi đề nghị hỗ trợ dựa trên thông tin này.
            </p>
            <div className="mr-form-actions">
              <Link
                to={backTarget.to}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-bold text-slate-300 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#5b5772] [html[data-workspace-theme=light]_&]:hover:border-[#8037f4] [html[data-workspace-theme=light]_&]:hover:text-[#1e1b2e]"
              >
                Hủy bỏ
              </Link>
              <button
                data-button-surface="none"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#b8ff78] bg-[#93f72b] px-5 text-xs font-bold text-[#131f00] shadow-[0_0_20px_rgba(147,247,43,0.28)] transition hover:bg-[#a8ff4e] disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-[#7fd925]"
                disabled={
                  busy ||
                  ["cv", "jd"].some(
                    (kind) =>
                      documentMode[kind] === "saved" &&
                      (documentsLoading || !!documentsError || !documents.some((d) => d.kind === kind))
                  )
                }
              >
                {busy ? "Đang gửi…" : "Đăng nhu cầu"}
                <ArrowRight size={15} strokeWidth={2} />
              </button>
            </div>
          </div>
        </form>
      ) : request ? (
        /* Request Detail View */
        <>
          <div className="mr-detail-layout">
            <div className="mr-detail-main">
              {/* Overview Card */}
              <section className="mr-panel mr-detail-overview" aria-labelledby="request-detail-title">
                <div className="mr-meta">
                  <span className={`mr-status ${request.status}`}>
                    <span className="mr-status-dot" />
                    {requestStatusLabel(request)}
                  </span>
                  <span className="text-xs text-slate-400">Đăng ngày {date(request.createdAt)}</span>
                </div>
                {/* Tiêu đề là vị trí ứng tuyển: tiêu đề tự sinh cũ ghép sẵn "Phỏng vấn thử ·" kể cả nhu cầu lộ trình. */}
                <h2 id="request-detail-title" className="text-2xl font-black text-white">
                  {request.position || request.title}
                </h2>
                <div className="mr-detail-type">
                  <RequestKindBadge kind={kindOf(request)} />
                  {kindOf(request) === "session" ? (
                    <span className="mr-detail-session-type">{TYPES[request.sessionType]}</span>
                  ) : null}
                </div>
                {request.jobPost ? (
                  <p className="mt-2 text-sm text-slate-300">
                    Job mục tiêu:{" "}
                    {request.jobPost.isOpen ? (
                      <Link to={`/jobs/${request.jobPost.id}`} className="font-semibold text-[#93f72b] hover:underline">
                        {request.jobPost.title}
                      </Link>
                    ) : (
                      <span className="font-semibold text-slate-200">{request.jobPost.title} (đã đóng)</span>
                    )}
                    {request.jobPost.company?.name ? ` · ${request.jobPost.company.name}` : ""}
                  </p>
                ) : null}
                <div className="mr-detail-goal">
                  <h3>{mentor ? "Mentee cần hỗ trợ gì" : "Mục tiêu của bạn"}</h3>
                  <p className="mr-description">{request.description}</p>
                </div>
              </section>

              {/* Offers Section */}
              <section className="mr-panel mr-detail-offers">
                <div className="mr-section-heading">
                  <div>
                    <h2 className="text-xl font-bold text-white">
                      {mentor
                        ? "Đề nghị của bạn"
                        : `Đề nghị từ Mentor (${request.offers.filter((o) => o.status === "pending").length})`}
                    </h2>
                  </div>
                </div>

                {request.offers.length ? (
                  <div className="mr-offers">
                    {request.offers.map((offer) => (
                      <article
                        className={`mr-offer ${request.selectedOfferId === offer.id ? "selected" : ""}`}
                        key={offer.id}
                      >
                        <div className="mr-offer-top">
                          <div className="mr-avatar">{offer.mentorName.charAt(0)}</div>
                          <div>
                            <Link to={mentor ? "/profile" : `/mentors/${offer.mentorPublicId}`}>
                              {offer.mentorName}
                            </Link>
                            <p>{offer.mentorTitle}</p>
                          </div>
                          {/* Lộ trình: giá là trọn gói mentor đặt sau buổi đánh giá 0đ, giá một buổi trong hồ sơ dễ hiểu nhầm nên không hiện.
                              Một buổi: hiện đúng số tiền sẽ trả (ngân sách mentee, thiếu thì giá mentor), như requestCheckoutUrl. */}
                          {kindOf(request) === "session" ? (
                            <span className="mr-estimate">
                              {money(Number(request.budget) > 0 ? request.budget : offer.priceEstimate)}
                              <small>Phí / buổi 60 phút</small>
                            </span>
                          ) : null}
                        </div>
                        <p className="mr-description">{offer.message}</p>
                        {kindOf(request) === "session" && offer.proposedSlots?.length ? (
                          <div className="mr-offer-slots">
                            <span className="mr-offer-slots-label">
                              <Clock size={15} />
                              {!mentor && request.status === "open" && offer.status === "pending" ? "Chọn một giờ mentor đề xuất" : "Giờ mentor đề xuất"}
                            </span>
                            <div className="mr-slot-chips">
                              {offer.proposedSlots.map((slot) => {
                                const key = slotKeyOf(slot);
                                const pickable = !mentor && request.status === "open" && offer.status === "pending";
                                const on = pickedSlot?.offerId === offer.id && slotKeyOf(pickedSlot.slot) === key;
                                const taken = offer.status === "pending" && ["open", "selected"].includes(request.status) && !request.bookingId && !slot.available;
                                return pickable ? (
                                  <button
                                    type="button"
                                    key={key}
                                    className={`mr-slot-chip ${on ? "is-on" : ""}`}
                                    aria-pressed={on}
                                    disabled={taken}
                                    title={taken ? "Giờ này đã có người đặt" : undefined}
                                    onClick={() => setPickedSlot(on ? null : { offerId: offer.id, slot })}
                                  >
                                    {slotDayLabel(slot)} · {slot.timeSlot}
                                    {taken ? " (hết chỗ)" : ""}
                                  </button>
                                ) : (
                                  <span key={key} className={`mr-slot-chip is-static ${taken ? "is-taken" : ""}`}>
                                    {slotDayLabel(slot)} · {slot.timeSlot}
                                    {taken ? " (hết chỗ)" : ""}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="mr-offer-time">
                            <Clock size={15} className="text-[#93f72b]" />
                            <span>{offer.availability}</span>
                          </div>
                        )}
                        <div className="mr-offer-bottom">
                          <span className="text-xs text-slate-400">
                            {offer.status === "withdrawn"
                              ? [
                                  mentor ? "Đã rút đề nghị" : "Mentor đã rút đề nghị",
                                  withdrawReasonText(offer),
                                  mentor && offer.resentAt ? "đã dùng lượt gửi lại" : "",
                                ].filter(Boolean).join(" · ")
                              : request.selectedOfferId === offer.id
                              ? "✓ Đề nghị đã được chọn"
                              : request.selectedOfferId
                              ? "Mentee đã chọn đề nghị khác"
                              : offer.resentAt
                              ? mentor
                                ? `Gửi lại ngày ${date(offer.resentAt)}`
                                : date(offer.resentAt)
                              : date(offer.createdAt)}
                          </span>
                          {!mentor && request.status === "open" && offer.status === "pending" && (() => {
                            const slotted = kindOf(request) === "session" && offer.proposedSlots?.some((slot) => slot.available);
                            const slot = pickedSlot?.offerId === offer.id ? pickedSlot.slot : null;
                            return (
                              <button
                                data-button-surface="none"
                                className="mr-primary"
                                onClick={() => setConfirmation({ offer, slot })}
                                disabled={busy || (slotted && !slot)}
                                title={slotted && !slot ? "Chọn một giờ trước" : undefined}
                              >
                                {slotted ? "Chọn giờ này và thanh toán" : "Chọn Mentor này"} <ArrowRight size={15} />
                              </button>
                            );
                          })()}
                          {mentor && request.status === "open" && offer.status === "pending" && (
                            <button
                              data-button-surface="none"
                              className="mr-secondary"
                              onClick={() => {
                                setWithdrawReason("");
                                setWithdrawNote("");
                                setConfirmation({ withdraw: offer });
                              }}
                              disabled={busy}
                            >
                              Rút đề nghị
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="mr-empty">
                    <Users size={30} className="text-[#93f72b]" />
                    <h3 className="text-base font-bold text-white">
                      {mentor ? "Bạn chưa gửi đề nghị" : "Chưa có đề nghị nào từ Mentor"}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {mentor
                        ? "Điền form bên dưới: bạn giúp mentee được gì và rảnh lúc nào."
                        : "Các Mentor uy tín trên hệ thống đang xem xét yêu cầu và sẽ gửi đề nghị sớm nhất cho bạn."}
                    </p>
                    {!mentor && (
                      <Link to="/mentors" className="mr-text-button font-bold text-[#93f72b]">
                        Chủ động tìm Mentor ngay →
                      </Link>
                    )}
                  </div>
                )}

                {/* Offer Submission Form for Mentor */}
                {mentor && request.status === "open" && (!ownOffer || canResendOffer) && (
                  <form className="mr-offer-form" onSubmit={submitOffer} key={ownOffer?.id || "new-offer"}>
                    <div className="flex items-center gap-2 mb-2">
                      <Send size={16} className="text-[#93f72b]" />
                      <h3 className="text-base font-bold text-white">{canResendOffer ? "Gửi lại đề nghị" : "Gửi đề nghị"}</h3>
                    </div>
                    {kindOf(request) === "session" && Number(request.budget) > 0 ? (
                      <div className="mr-price-check">
                        <span>Mentee trả cho buổi 60 phút: <strong>{money(request.budget)}</strong></span>
                        <p>Gửi đề nghị là bạn đồng ý nhận buổi với mức này.</p>
                      </div>
                    ) : null}
                    {canResendOffer ? (
                      <p className="mr-muted">
                        Bạn chỉ gửi lại được 1 lần cho nhu cầu này. Đề nghị mới thay cho đề nghị đã rút, mentee sẽ nhận thông báo.
                      </p>
                    ) : null}
                    <label>
                      Bạn sẽ giúp mentee thế nào?
                      <textarea
                        name="message"
                        required
                        minLength={20}
                        maxLength={3000}
                        rows={4}
                        defaultValue={canResendOffer ? ownOffer.message : undefined}
                        placeholder="Ví dụ: Mình làm Business Analyst 5 năm. Buổi này mình sẽ hỏi thử 5–6 câu hay gặp, góp ý cách trả lời và chỉ chỗ cần sửa trong CV."
                      />
                    </label>
                    {kindOf(request) === "session" ? (
                      <fieldset className="mr-slot-picker">
                        <legend>
                          Chọn 1–3 giờ bạn nhận được buổi
                          <small>{offerSlots.length}/3 đã chọn · lịch trống 14 ngày tới</small>
                        </legend>
                        {request.myOpenSlots?.length ? (
                          <div className="mr-slot-days">
                            {groupSlotsByDay(request.myOpenSlots).map(({ date: day, items }) => (
                              <div className="mr-slot-day" key={day}>
                                <span className="mr-slot-day-label">{slotDayLabel(items[0])}</span>
                                <div className="mr-slot-chips">
                                  {items.map((slot) => {
                                    const key = slotKeyOf(slot);
                                    const on = offerSlots.includes(key);
                                    return (
                                      <button
                                        type="button"
                                        key={key}
                                        className={`mr-slot-chip ${on ? "is-on" : ""}`}
                                        aria-pressed={on}
                                        disabled={!on && offerSlots.length >= 3}
                                        onClick={() =>
                                          setOfferSlots((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
                                        }
                                      >
                                        {slot.timeSlot}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="mr-slot-empty">
                            Bạn chưa có giờ trống trong 14 ngày tới. <Link to="/mentor/schedule">Mở lịch trống</Link> rồi quay lại gửi đề nghị.
                          </p>
                        )}
                      </fieldset>
                    ) : null}
                    {kindOf(request) === "session" ? (
                    <label>
                      Lời dặn cho mentee trước buổi (không bắt buộc)
                      <textarea
                        name="prepNote"
                        maxLength={2000}
                        rows={3}
                        defaultValue={canResendOffer ? ownOffer.prepNote : undefined}
                        placeholder="Ví dụ: Em chọn sẵn 1 dự án muốn kể theo STAR và chuẩn bị 1 câu hỏi về quy trình tuyển dụng."
                      />
                      <span className="mr-field-hint">Mentee thấy lời dặn này ở trang buổi hẹn sau khi đặt lịch.</span>
                    </label>
                    ) : (
                    <label>
                      Bạn rảnh lúc nào?
                      <input
                        name="availability"
                        required
                        maxLength={500}
                        defaultValue={canResendOffer ? ownOffer.availability : undefined}
                        placeholder="Ví dụ: Tối thứ 5 từ 19:30 - 20:30 (giờ Việt Nam)"
                      />
                    </label>
                    )}
                    <p className="mr-muted">
                      {kindOf(request) === "session"
                        ? "Mỗi đề nghị là 1 buổi 60 phút. Mentee chọn một giờ bạn đề xuất rồi thanh toán; giờ đó thành lịch hẹn của bạn."
                        : "Mentee cần lộ trình. Nếu được chọn, bạn hẹn buổi đánh giá 0đ rồi soạn lộ trình và đặt giá trọn gói."}
                    </p>
                    <button data-button-surface="none" className="mr-primary" disabled={busy || (kindOf(request) === "session" && !offerSlots.length)}>
                      {busy ? "Đang gửi…" : canResendOffer ? "Gửi lại đề nghị" : "Gửi đề nghị"}
                      <ArrowRight size={16} />
                    </button>
                  </form>
                )}
              </section>
            </div>

            {/* Sidebar */}
            <aside className="mr-detail-sidebar" aria-label="Thông tin và tài liệu của nhu cầu">
              {kindOf(request) === "learning_path" && CHOSEN_STATUSES.includes(request.status) && chosen && (request.assessment || canScheduleAssessment || !mentor || request.canDownload) && (
                <section className="mr-panel mr-detail-assessment" id="buoi-danh-gia">
                  <div className="mr-detail-section-label">
                    <ClipboardCheck size={17} className="text-[#93f72b]" />
                    <h2 className="text-sm font-bold text-white">Buổi đánh giá 0đ</h2>
                  </div>
                  {request.assessment && (
                    <div className="mr-assessment-current">
                      <p className="text-xs text-slate-300">
                        <strong className="text-white">{request.assessment.timeSlot} · {request.assessment.date}</strong>{" "}
                        <span className="mr-muted">
                          ({request.assessment.durationMinutes} phút · {ASSESSMENT_STATUS[request.assessment.status] || request.assessment.status})
                        </span>
                      </p>
                      {!assessmentClosed(request.assessment) && (
                        <Link
                          className="mr-secondary mt-2 inline-flex"
                          to={
                            mentor
                              ? `/mentor/meeting-detail/${request.assessment.bookingId}`
                              : `/session/${request.assessment.bookingId}`
                          }
                        >
                          Xem buổi đánh giá <ArrowRight size={15} />
                        </Link>
                      )}
                      {request.assessment.status === "completed" && (
                        <p className="mr-muted text-xs mt-2">
                          {mentor
                            ? "Bước tiếp theo: soạn lộ trình cho mentee."
                            : "Mentor sẽ đề xuất lộ trình dựa trên buổi đánh giá."}
                        </p>
                      )}
                    </div>
                  )}
                  {/* Mentee: buổi 0đ do mentor hẹn; không có bước tự đặt và trả tiền. */}
                  {!mentor && ["selected", "assessing"].includes(request.status) && assessmentClosed(request.assessment) && (
                    <p className="mr-muted text-xs">
                      {request.assessment
                        ? "Buổi đánh giá trước không diễn ra. Mentor sẽ hẹn lại một buổi miễn phí, bạn sẽ nhận thông báo khi có lịch."
                        : "Mentor sẽ hẹn một buổi đánh giá đầu vào miễn phí (0đ) để hai bên xem có phù hợp không. Bạn sẽ nhận thông báo khi có lịch; sau buổi này mentor mới đề xuất lộ trình."}
                    </p>
                  )}
                  {canScheduleAssessment && (
                    <form className="mr-assessment-form mt-3" onSubmit={submitAssessment}>
                      <p className="mr-muted text-xs mb-3">
                        {request.assessment
                          ? "Buổi trước không diễn ra. Hẹn lại buổi đánh giá miễn phí cho mentee."
                          : "Hẹn một buổi đánh giá đầu vào miễn phí để hiểu năng lực mentee trước khi đề xuất lộ trình."}
                      </p>
                      <div className="mr-form-grid">
                        <label>
                          Ngày
                          <input
                            name="date"
                            type="date"
                            required
                            min={todayInputValue()}
                            value={assessmentDate}
                            onChange={(e) => setAssessmentDate(e.target.value)}
                          />
                        </label>
                        <label>
                          Giờ bắt đầu
                          <input
                            name="timeSlot"
                            type="time"
                            required
                            min={assessmentDate && assessmentDate === todayInputValue() ? nowTimeValue() : undefined}
                          />
                        </label>
                      </div>
                      <label>
                        Lời dặn cho mentee trước buổi
                        <textarea
                          name="note"
                          rows={2}
                          maxLength={1000}
                          placeholder="Ví dụ: Chuẩn bị 1 dự án muốn trình bày"
                        />
                        <span className="mr-field-hint">Mentee thấy lời dặn này ở trang buổi hẹn. Bạn sửa được sau ở trang chi tiết buổi hẹn.</span>
                      </label>
                      <button data-button-surface="none" className="mr-primary" disabled={busy}>
                        {busy ? "Đang tạo…" : "Tạo buổi đánh giá 0đ"}
                        <ArrowRight size={16} />
                      </button>
                    </form>
                  )}
                  {/* LP-20: Mentor được chọn soạn / mở lộ trình của yêu cầu này. */}
                  {mentor && request.canDownload && (
                    request.learningPath ? (
                      <Link
                        className="mr-secondary mt-3 inline-flex"
                        to={`/mentor/learning-paths/${request.learningPath.id}/edit`}
                      >
                        Mở lộ trình <ArrowRight size={15} />
                      </Link>
                    ) : (
                      kindOf(request) === "learning_path" && ["selected", "assessing"].includes(request.status) && (
                        <Link
                          className={`${
                            request.assessment?.status === "completed" ? "mr-primary" : "mr-secondary"
                          } mt-3 inline-flex`}
                          to={`/mentor/learning-paths/new?requestId=${request.id}`}
                        >
                          Soạn lộ trình <ArrowRight size={15} />
                        </Link>
                      )
                    )
                  )}
                  {/* LP-18: ứng viên thấy lộ trình mentor đã gửi (backend không trả bản nháp cho ứng viên). */}
                  {!mentor && request.learningPath && (
                    <Link className="mr-primary mt-3 inline-flex" to="/learning-paths">
                      Xem lộ trình mentor gửi <ArrowRight size={15} />
                    </Link>
                  )}
                </section>
              )}

              {CHOSEN_STATUSES.includes(request.status) && chosen && (
                <section className="mr-panel mr-detail-booking">
                  <div className="mr-detail-section-label">
                    <CheckCircle2 size={17} className="text-[#93f72b]" />
                    <h2 className="text-sm font-bold text-white">Mentor đã chọn</h2>
                  </div>
                  <div className="mr-detail-chosen">
                    <div className="mr-avatar">{chosen.mentorName.charAt(0)}</div>
                    <div>
                      <strong className="text-white">{chosen.mentorName}</strong>
                      <p className="text-xs text-slate-400">{chosen.mentorTitle}</p>
                    </div>
                  </div>
                  {request.bookingId && !request.bookingPaid ? (
                    mentor ? (
                      <p className="mr-muted">Mentee đã chọn giờ, đang chờ chuyển khoản. Lịch hẹn được xác nhận khi thanh toán xong.</p>
                    ) : (
                      <div className="mr-pay-pending">
                        <strong>Chờ thanh toán</strong>
                        <p>
                          Giờ hẹn đang được giữ nhưng bạn chưa chuyển khoản
                          {request.bookingPaymentExpiresAt
                            ? ` (hạn đến ${new Date(request.bookingPaymentExpiresAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })})`
                            : ""}
                          . Quá hạn thì giờ được trả lại và bạn chọn giờ khác.
                        </p>
                        <Link className="mr-primary" to="/payment-history?status=pending">
                          Tiếp tục thanh toán <ArrowRight size={16} />
                        </Link>
                      </div>
                    )
                  ) : request.bookingId ? (
                    <Link
                      className="mr-primary"
                      to={
                        mentor
                          ? `/mentor/meeting-detail/${request.bookingId}`
                          : `/session/${request.bookingId}`
                      }
                    >
                      Xem lịch hẹn <ArrowRight size={16} />
                    </Link>
                  ) : kindOf(request) === "session" ? (
                    mentor ? (
                      <p className="mr-muted">Bước tiếp theo: mentee đặt lịch và chuyển khoản. Bạn nhận thông báo khi có lịch.</p>
                    ) : (
                      <div className="mr-chosen-pay">
                        {chosen.proposedSlots?.some((slot) => slot.available) ? (
                          <>
                            <p className="mr-muted">Chọn giờ mentor đề xuất để thanh toán:</p>
                            <div className="mr-slot-chips">
                              {chosen.proposedSlots.filter((slot) => slot.available).map((slot) => (
                                <Link key={slotKeyOf(slot)} className="mr-slot-chip mr-slot-chip--pay" to={requestCheckoutUrl(request, chosen, slot)}>
                                  {slotDayLabel(slot)} · {slot.timeSlot} <ArrowRight size={14} />
                                </Link>
                              ))}
                            </div>
                            <Link className="mr-text-button" to={`/booking/${chosen.mentorPublicId}?mentorshipRequestId=${request.id}`}>
                              Chọn giờ khác trong lịch của mentor →
                            </Link>
                          </>
                        ) : (
                          <Link className="mr-primary" to={`/booking/${chosen.mentorPublicId}?mentorshipRequestId=${request.id}`}>
                            Đặt lịch và thanh toán <ArrowRight size={16} />
                          </Link>
                        )}
                      </div>
                    )
                  ) : (
                    <p className="mr-muted">
                      {mentor
                        ? "Bước tiếp theo: hẹn buổi đánh giá 0đ với mentee, sau đó soạn lộ trình."
                        : "Bước tiếp theo: buổi đánh giá 0đ do mentor hẹn, sau đó mentor gửi lộ trình để bạn xem và thanh toán trọn gói."}
                    </p>
                  )}
                </section>
              )}

              <section className="mr-panel mr-detail-information">
                <div className="mr-detail-section-label">
                  <Clock size={17} className="text-[#93f72b]" />
                  <h2 className="text-sm font-bold text-white">Thông tin nhu cầu</h2>
                </div>
                <dl className="mr-detail-dl">
                  <div>
                    <dt>Thời gian mong muốn</dt>
                    <dd>{request.availability || "Linh hoạt trao đổi"}</dd>
                  </div>
                  <div>
                    <dt>{kindOf(request) === "session" ? "Ngân sách / buổi" : "Ngân sách lộ trình"}</dt>
                    <dd className={request.budget == null ? "" : "mr-detail-amount"}>
                      {request.budget == null ? "Chưa xác định" : money(request.budget)}
                    </dd>
                  </div>
                  {kindOf(request) === "session" ? (
                    <div>
                      <dt>{mentor ? "Loại hỗ trợ" : "Hình thức"}</dt>
                      <dd className="font-semibold text-[#93f72b]">{TYPES[request.sessionType]}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Loại nhu cầu</dt>
                    <dd className="font-semibold">{REQUEST_KINDS[kindOf(request)].label}</dd>
                  </div>
                </dl>

                <div className="mr-detail-documents">
                  <div className="mr-detail-section-label">
                    <FileText size={17} className="text-[#93f72b]" />
                    <h2 className="text-sm font-bold text-white">Tài liệu của {mentor ? "mentee" : "bạn"}</h2>
                  </div>
                  {request.canDownload ? (
                    <div className="mr-detail-file-list">
                      {["cv", "jd"].map((kind) => (
                        <button
                          type="button"
                          data-button-surface="none"
                          key={kind}
                          onClick={() =>
                            action(
                              () =>
                                downloadMentorshipFile(
                                  request.id,
                                  kind,
                                  request[`${kind}Name`]
                                ),
                              "Đã tải tài liệu."
                            )
                          }
                          disabled={busy}
                          aria-label={`Tải ${kind.toUpperCase()}: ${request[`${kind}Name`]}`}
                        >
                          <span className="mr-file-kind">{kind.toUpperCase()}</span>
                          <span className="mr-file-name" title={request[`${kind}Name`]}>
                            {request[`${kind}Name`]}
                          </span>
                          <Download size={15} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="mr-muted">Mentee sẽ chia sẻ CV/JD khi chọn đề nghị của bạn.</p>
                  )}
                  <p className="mr-detail-private">
                    <LockKeyhole size={13} className="text-[#93f72b]" />
                    <span>Chỉ mentee và mentor được chọn mới tải được tài liệu này.</span>
                  </p>
                </div>
              </section>

              {request.status === "open" && (
                <div className="mr-detail-tip">
                  <MessageSquare size={16} className="text-[#93f72b]" />
                  <p>
                    {mentor
                      ? "Mẹo: nói rõ bạn giúp được gì và rảnh lúc nào, mentee sẽ dễ chọn bạn hơn."
                      : "Khi nhận được đề nghị, bạn có thể xem xét profile, lịch rảnh và chi phí trước khi quyết định chọn."}
                  </p>
                </div>
              )}

              {!mentor && canCandidateCloseRequest(request) && (
                <button
                  type="button"
                  data-button-surface="none"
                  className="mr-close-request"
                  onClick={() => setConfirmation({ close: true })}
                >
                  {request.status === "open"
                    ? "Ngừng nhận đề nghị"
                    : request.requestKind === "session" ? "Đóng yêu cầu" : "Đóng yêu cầu (trước khi thanh toán)"}
                </button>
              )}
            </aside>
          </div>

          {confirmation && (
            <dialog
              ref={confirmationRef}
              className="mr-confirm"
              aria-label="Xác nhận lựa chọn"
              onCancel={(e) => {
                if (busy) e.preventDefault();
                else setConfirmation(null);
              }}
            >
              <h3>
                {confirmation.withdraw
                  ? "Rút đề nghị?"
                  : confirmation.close
                  ? "Đóng yêu cầu này?"
                  : `Chọn ${confirmation.offer.mentorName}?`}
              </h3>
              {confirmation.withdraw ? (
                <>
                  <p>
                    {confirmation.withdraw.resentAt
                      ? "Bạn đã dùng lượt gửi lại cho nhu cầu này. Rút lần này thì không gửi đề nghị lại được nữa."
                      : "Sau khi rút, bạn còn gửi lại được 1 lần nếu nhu cầu vẫn mở. Mentee sẽ thấy lý do bạn chọn."}
                  </p>
                  <fieldset className="mr-withdraw-reasons">
                    <legend>Lý do rút</legend>
                    {Object.entries(WITHDRAW_REASONS).map(([key, label]) => (
                      <label key={key} className={withdrawReason === key ? "is-checked" : ""}>
                        <input
                          type="radio"
                          name="withdrawReason"
                          value={key}
                          checked={withdrawReason === key}
                          onChange={() => setWithdrawReason(key)}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                    {withdrawReason === "other" ? (
                      <textarea
                        value={withdrawNote}
                        onChange={(e) => setWithdrawNote(e.target.value)}
                        maxLength={300}
                        rows={3}
                        placeholder="Ghi ngắn lý do, ví dụ: Tháng này tôi đi công tác"
                        aria-label="Lý do khác"
                        autoFocus
                      />
                    ) : null}
                  </fieldset>
                </>
              ) : (
              <p>
                {confirmation.close
                  ? request.status === "open"
                    ? "Yêu cầu sẽ ngừng nhận đề nghị mới. Hành động này không tạo hoặc hủy lịch hẹn."
                    : "Yêu cầu sẽ đóng, buổi đánh giá 0đ chưa diễn ra và lộ trình chưa thanh toán (nếu có) sẽ bị hủy, Mentor nhận thông báo. Buổi 0đ đã hẹn vẫn tính vào lượt 0đ của bạn."
                  : confirmation.slot
                  ? `Giờ hẹn ${slotDayLabel(confirmation.slot)} · ${confirmation.slot.timeSlot}, 60 phút, phí ${money(Number(request.budget) > 0 ? request.budget : confirmation.offer.priceEstimate)}. Yêu cầu ngừng nhận đề nghị mới, CV/JD được chia sẻ với mentor này, rồi bạn chuyển sang thanh toán. Lịch hẹn chỉ giữ khi bạn thanh toán.`
                  : "Yêu cầu sẽ ngừng nhận đề nghị mới và chia sẻ CV/JD với Mentor này. Bạn sẽ chọn giờ và thanh toán ở bước tiếp theo."}
              </p>
              )}
              <div>
                <button
                  data-button-surface="none"
                  className="mr-secondary"
                  disabled={busy}
                  onClick={() => setConfirmation(null)}
                >
                  Quay lại
                </button>
                {confirmation.withdraw ? (
                  <button
                    data-button-surface="none"
                    className="mr-danger"
                    disabled={busy || !withdrawReason || (withdrawReason === "other" && withdrawNote.trim().length < 3)}
                    onClick={() =>
                      action(
                        () =>
                          withdrawMentorshipOffer(request.id, confirmation.withdraw.id, {
                            reason: withdrawReason,
                            note: withdrawReason === "other" ? withdrawNote.trim() : "",
                          }),
                        confirmation.withdraw.resentAt
                          ? "Đã rút đề nghị. Bạn đã dùng lượt gửi lại nên không gửi lại được nữa."
                          : "Đã rút đề nghị. Bạn còn 1 lần gửi lại nếu đổi ý."
                      )
                    }
                  >
                    {busy ? "Đang xử lý…" : "Rút đề nghị"}
                  </button>
                ) : (
                <button
                  data-button-surface="none"
                  className="mr-primary"
                  disabled={busy}
                  onClick={() => {
                    if (confirmation.slot) {
                      const { offer, slot } = confirmation;
                      action(async () => {
                        const body = await selectMentorshipOffer(request.id, offer.id);
                        navigate(requestCheckoutUrl(body.request || request, offer, slot));
                        return body;
                      }, "Đã chọn Mentor. Đang chuyển sang thanh toán…");
                      return;
                    }
                    action(
                      () =>
                        confirmation.close
                          ? closeMentorshipRequest(request.id)
                          : selectMentorshipOffer(request.id, confirmation.offer.id),
                      confirmation.close
                        ? "Đã đóng yêu cầu."
                        : "Đã chọn Mentor. Tiếp tục chọn lịch khi bạn sẵn sàng."
                    );
                  }}
                >
                  {busy ? "Đang xử lý…" : confirmation.slot ? "Xác nhận và thanh toán" : "Xác nhận"}
                </button>
                )}
              </div>
            </dialog>
          )}
        </>
      ) : !requestId ? (
        /* List View */
        <>
          {/* Bento KPI Summary Frames (Mentor only) */}
          {mentor && (
            <MentorStatPanel className="mb-8">
              <MentorStatFrame
                index={1}
                value={mentorStats.openCount}
                title="Nhu cầu đang mở"
                subtitle="Mentee đang tìm mentor"
                cornerIcon={Briefcase}
                accent="lime"
                compact
              />
              <MentorStatFrame
                index={2}
                value={mentorStats.waiting}
                title="Đề nghị chờ phản hồi"
                subtitle="Bạn đã gửi, mentee chưa chọn"
                cornerIcon={Send}
                accent="purple"
                compact
              />
              <MentorStatFrame
                index={3}
                value={mentorStats.chosen}
                title="Được mentee chọn"
                subtitle="Đề nghị của bạn được nhận"
                cornerIcon={CheckCircle2}
                accent="purple"
                compact
              />
            </MentorStatPanel>
          )}

          {/* Thanh lọc: hàng 1 = tab (mentor) + ô tìm kiếm; hàng 2 = biểu tượng lọc + loại hỗ trợ. Chữ không xuống dòng. */}
          <div className="mb-6 rounded-2xl border border-white/10 bg-[#160f26]/85 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {mentor && (
                <div className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Danh sách">
                  {[
                    ["open", "Nhu cầu đang mở", summaryRows.open.length],
                    ["mine", "Đề nghị của tôi", summaryRows.mine.length],
                  ].map(([val, label, count]) => {
                    const active = scope === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setScope(val)}
                        className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                          active ? "bg-[#93f72b] text-slate-950" : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {label}
                        <span
                          className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-black tabular-nums ${
                            active ? "bg-slate-950/15 text-slate-950" : "bg-white/10 text-slate-400"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="relative w-full sm:max-w-xs">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm vị trí, từ khóa..."
                  aria-label="Tìm nhu cầu"
                  /* .mr-page input đặt padding 11px 14px (độ ưu tiên cao hơn pl-9) → chữ đè kính lúp; ghi đè bằng style. */
                  style={{ paddingLeft: "2.25rem", paddingRight: "2rem", paddingTop: "0.5rem", paddingBottom: "0.5rem" }}
                  className="w-full rounded-xl border border-white/10 bg-[#120a20] text-xs text-white placeholder-slate-500 transition focus:border-[#93f72b] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
              <ListFilter size={15} className="mr-0.5 shrink-0 text-slate-500" aria-label="Lọc theo loại hỗ trợ" />
              {[
                ["all", "Tất cả"],
                ["learning_path", "Lộ trình"],
                ["mock_interview", "Phỏng vấn thử"],
                ["cv_review", "Review CV"],
                ["career_consulting", "Tư vấn nghề nghiệp"],
              ].map(([key, label]) => {
                const active = sessionFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSessionFilter(key)}
                    className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? "border border-[#93f72b] bg-[#93f72b] text-[#142000]"
                        : "border border-white/10 bg-transparent text-slate-400 hover:border-white/20 hover:text-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Đổi tab: giữ danh sách cũ (mờ) tại chỗ trong lúc tải, không thay cả trang bằng khung tải → không nhảy. */}
          <div className={`transition-opacity duration-200 ${loading ? "pointer-events-none opacity-50" : ""}`} aria-busy={loading}>
          {/* Requests Grid */}
          {filteredRows.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredRows.map((row) => {
                const sessionLabel = TYPES[row.sessionType] || row.sessionType;
                const isMock = row.sessionType === "mock_interview";
                const isCv = row.sessionType === "cv_review";

                return (
                  <Link
                    to={`${base}/${row.id}`}
                    state={{ ...entryState, title: row.title }}
                    key={row.id}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#181128]/95 to-[#120a20]/95 p-6 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-[#93f72b]/50 hover:shadow-[0_0_30px_rgba(147,247,43,0.15)]"
                  >
                    {/* Top hairline light */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

                    <div>
                      {/* Đầu card: một viên màu (Một buổi / Lộ trình) + loại hỗ trợ chữ thường bên trái, trạng thái bên phải. */}
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <RequestKindBadge kind={kindOf(row)} />
                          {/* Lộ trình không có loại hỗ trợ: sessionType chỉ là mặc định backend cần, không in ra. */}
                          {kindOf(row) === "session" ? (
                            <span className="mr-card-type inline-flex items-center gap-1.5 truncate text-xs font-semibold text-slate-300">
                              {isMock ? <Users size={13} /> : isCv ? <FileText size={13} /> : <Briefcase size={13} />}
                              {sessionLabel}
                            </span>
                          ) : null}
                        </div>
                        <span className="mr-card-status inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                          <span className={`h-1.5 w-1.5 rounded-full ${row.status === "closed" ? "bg-slate-400" : "bg-[#93f72b]"}`} />
                          {requestStatusLabel(row)}
                        </span>
                      </div>

                      {/* Tiêu đề tự sinh là "Loại · Vị trí": loại đã ở dòng trên nên chỉ hiện vị trí. */}
                      <h2 className="text-lg font-bold text-white transition-colors group-hover:text-[#93f72b] line-clamp-2">
                        {row.position || row.title}
                      </h2>

                      {/* Description Preview */}
                      <p className="mt-2 text-xs leading-relaxed text-slate-400 line-clamp-2">
                        {row.description}
                      </p>
                    </div>

                    {/* Footer Info & Action */}
                    <div className="mt-5 border-t border-white/10 pt-4">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="flex min-w-0 items-center gap-1.5 text-slate-400">
                          <Clock size={13} className="shrink-0 text-[#93f72b]" />
                          <span className="shrink-0">Đăng {date(row.createdAt)}</span>
                          {row.availability ? (
                            <>
                              <span className="text-slate-600">·</span>
                              <span className="truncate">Giờ mong muốn: {row.availability}</span>
                            </>
                          ) : null}
                        </span>
                        <div className="text-right">
                          <span className="text-xs text-slate-400">{"Ngân sách: "}</span>
                          <strong className="text-sm font-bold text-[#93f72b]">
                            {row.budget == null ? "Chưa xác định" : money(row.budget)}
                          </strong>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.03] px-3.5 py-2.5 text-xs font-bold text-[#93f72b] transition group-hover:border-[#93f72b]/30 group-hover:bg-[#93f72b]/10">
                        <span>
                          {mentor
                            ? scope === "mine" ? "Xem đề nghị của bạn" : "Xem chi tiết và gửi đề nghị"
                            : `${row.offerCount ?? 0} đề nghị từ Mentor`}
                        </span>
                        <ArrowRight
                          size={14}
                          className="transition-transform duration-200 group-hover:translate-x-1"
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            /* Luxury Empty State */
            <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#140c24]/85 px-6 py-16 text-center shadow-[0_16px_40px_rgba(0,0,0,0.4)] backdrop-blur-xl">
              {/* Radial background glow */}

              <div className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#93f72b]">
                <MessageSquare size={28} className="text-[#142000]" />
              </div>

              <h2 className="font-headline text-xl font-bold text-white">
                {searchQuery || sessionFilter !== "all"
                  ? "Không có nhu cầu nào khớp bộ lọc"
                  : mentor
                  ? scope === "mine"
                    ? "Bạn chưa gửi đề nghị nào"
                    : "Chưa có nhu cầu nào đang mở"
                  : "Bạn chưa đăng nhu cầu nào"}
              </h2>

              <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
                {searchQuery || sessionFilter !== "all"
                  ? "Thử từ khóa khác, hoặc chọn 'Tất cả' để xem hết."
                  : mentor
                  ? scope === "mine"
                    ? "Vào tab 'Nhu cầu đang mở', chọn một nhu cầu hợp với bạn và gửi đề nghị."
                    : "Khi mentee đăng nhu cầu mới, nhu cầu sẽ hiện ở đây."
                  : "Hãy đính kèm CV, JD mục tiêu và mô tả ngắn để các chuyên gia phù hợp chủ động đề xuất hỗ trợ."}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {searchQuery || sessionFilter !== "all" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSessionFilter("all");
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#93f72b] px-5 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_20px_rgba(147,247,43,0.35)] transition hover:bg-[#a8ff4e]"
                  >
                    Đặt lại bộ lọc
                  </button>
                ) : mentor ? (
                  scope === "mine" ? (
                    <button
                      type="button"
                      onClick={() => setScope("open")}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#93f72b] px-5 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_20px_rgba(147,247,43,0.35)] transition hover:bg-[#a8ff4e]"
                    >
                      Xem nhu cầu đang mở →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReload((v) => v + 1)}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-xs font-bold text-white transition hover:border-[#93f72b]/50 hover:text-[#93f72b]"
                    >
                      <RefreshCw size={13} />
                      Làm mới danh sách
                    </button>
                  )
                ) : (
                  <Link
                    to={`${base}/new`}
                    state={entryState}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#93f72b] px-5 py-2.5 text-xs font-bold text-slate-950 shadow-[0_0_20px_rgba(147,247,43,0.35)] transition hover:bg-[#a8ff4e]"
                  >
                    <Plus size={16} />
                    Đăng nhu cầu đầu tiên
                  </Link>
                )}
              </div>
            </div>
          )}
          </div>
        </>
      ) : null}
    </div>
  );

  return mentor ? (
    <MentorPageShell mentorRole className="p-4 sm:p-6 lg:p-8">
      {content}
    </MentorPageShell>
  ) : (
    <div className="w-full bg-transparent text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
      <div className={`${CUSTOMER_SHELL_GUTTER} pb-20 pt-8 sm:pt-12`}>
        <div className={CUSTOMER_SHELL_MAX}>{content}</div>
      </div>
    </div>
  );
}
