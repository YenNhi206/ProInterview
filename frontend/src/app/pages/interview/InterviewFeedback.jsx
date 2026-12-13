import React, { useState, useEffect } from "react";
import { MentorPageShell } from "../../components/mentor/MentorPageShell";
import { useNavigate, useLocation } from "react-router";
import {
  Star,
  TrendingUp as TrendUp,
  Check,
  AlertCircle as Warning,
  ChevronDown as CaretDown,
  ChevronUp as CaretUp,
  Mic as Microphone,
  LayoutGrid as SquaresFour,
  Lightbulb,
  Calendar,
  BookOpen,
  Eye,
  Volume2 as SpeakerHigh,
  MessageSquareText as ChatTeardropDots,
  Quote as Quotes,
  GraduationCap,
  Lock,
  Zap as Lightning,
  Activity,
  Smile,
  Focus,
  Wind,
  Flag,
  ShieldCheck,
  Hourglass,
} from "lucide-react";
import { ReportAiResultDialog } from "../../components/interview/ReportAiResultDialog";
import { PendingReviewScreen } from "../../components/interview/PendingReviewScreen";
import { ScrollReveal } from "../../components/shared/ScrollReveal";
import { CompanyQuestionBadge, CompanyRubricPanel } from "../../components/interview/CompanyRubricPanel";
import { companyRubricView } from "../../utils/interview/companyRubricFeedback.js";
import {
  SHRM_NO_DATA_LABEL,
  averageStarScores,
  effectiveEvaluation,
  evaluationSourceBadge,
  hasStarScores,
  reportableTargets,
  shrmLevelCounts,
} from "../../utils/interview/feedbackModeration.js";
import { CourseRecommendations } from "../../components/courses/CourseRecommendations";
import { BehavioralRadarChart, behaviorScoreColor, emotionLabel } from "../../components/interview/BehavioralRadarChart";
import { getPlans } from "../../utils/auth/auth.js";
import { evaluateInterviewSession, getInterviewSession } from "../../api/interviewsApi.js";
import {
  questionObjectsFromSession,
  resolveFeedbackSessionId,
  tabDataBelongsTo,
  transcriptsFromSession,
} from "../../utils/interview/feedbackSession.js";
import { CUSTOMER_SHELL_GUTTER } from "../../components/layout/customerShellLayout";

const IS = { strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" };

const CTA_LIME =
  "bg-gradient-to-r from-[#93f72b] to-[#93f72b] text-violet-950 shadow-[0_6px_20px_rgba(196,255,71,0.2)] transition-all hover:brightness-105";

const CTA_PURPLE =
  "bg-gradient-to-r from-[#8037f4] to-[#a66ff8] text-white shadow-[0_6px_20px_rgba(128,55,244,0.2)] transition-all hover:brightness-105";

const FREE_LIMIT = 3;

/** Dùng chung InterviewRoom (lưu lịch sử), điểm mẫu khớp trang feedback */
export const QUESTIONS_FEEDBACK = [
  {
    q: "Hãy giới thiệu về bản thân và điểm mạnh nổi bật nhất của bạn?",
    scores: { clarity: 4, structure: 4, relevance: 4.5, credibility: 3.5 },
    overall: 4.0,
    strengths: ["Giới thiệu rõ ràng, có cấu trúc", "Nêu được điểm mạnh liên quan đến JD"],
    improvements: ["Cần cụ thể hơn về thành tích có số liệu", "Phần kết luận chưa impact"],
    suggestion: "Thay vì nói 'tôi là người chăm chỉ', hãy nói: 'Trong 2 năm tại [Công ty X], tôi đã hoàn thành 95% sprint đúng deadline và được đánh giá performance 'Exceeds Expectations' 2 quý liên tiếp.'",
  },
  {
    q: "Tại sao bạn muốn ứng tuyển vào vị trí này tại công ty chúng tôi?",
    scores: { clarity: 4.5, structure: 3.5, relevance: 5, credibility: 4 },
    overall: 4.2,
    strengths: ["Nghiên cứu kỹ về công ty và vị trí", "Kết nối tốt giữa kinh nghiệm và yêu cầu JD"],
    improvements: ["Thêm ví dụ cụ thể về sản phẩm của công ty bạn đã dùng", "Phần 'tôi có thể đóng góp gì' còn sơ sài"],
    suggestion: "Thêm: 'Tôi đã dùng [Sản phẩm] trong 2 năm và nhận thấy [vấn đề X]. Với background frontend của mình, tôi có thể đóng góp vào cải thiện trải nghiệm [Y].'",
  },
  {
    q: "Hãy kể về một tình huống khó khăn nhất bạn đã gặp phải và cách bạn giải quyết nó?",
    scores: { clarity: 3.5, structure: 3, relevance: 3.5, credibility: 3 },
    overall: 3.3,
    strengths: ["Kể câu chuyện có thực tế", "Thể hiện được kỹ năng giải quyết vấn đề"],
    improvements: ["Chưa rõ STAR (Situation-Task-Action-Result)", "Kết quả chưa có số liệu cụ thể", "Câu chuyện hơi lan man"],
    suggestion: "Cấu trúc lại theo STAR: S - Bối cảnh dự án bị delay 2 sprint. T - Nhiệm vụ của bạn là gì. A - 3 hành động cụ thể bạn đã làm. R - Kết quả: dự án hoàn thành đúng deadline, team đạt KPI.",
  },
  {
    q: "Bạn thấy điểm yếu lớn nhất của mình là gì và bạn đang làm gì để cải thiện?",
    scores: { clarity: 4, structure: 3.5, relevance: 4, credibility: 3.5 },
    overall: 3.8,
    strengths: ["Trả lời thành thật và tự nhận thức tốt", "Có kế hoạch cải thiện cụ thể"],
    improvements: ["Điểm yếu nêu ra quá 'safe', nghe giả tạo", "Cần thêm ví dụ về cách bạn đang cải thiện"],
    suggestion: "Chọn điểm yếu thật nhưng không ảnh hưởng core của vị trí. Ví dụ: 'Tôi hay perfectionist nên đôi khi mất thêm thời gian. Gần đây tôi đang luyện timeboxing - đặt deadline cứng cho mỗi task.'",
  },
  {
    q: "Trong 5 năm tới, bạn muốn phát triển theo hướng nào?",
    scores: { clarity: 4.5, structure: 4, relevance: 4, credibility: 4.5 },
    overall: 4.3,
    strengths: ["Có vision rõ ràng và realistic", "Kết nối tốt với lộ trình phát triển của công ty"],
    improvements: ["Thêm milestone cụ thể theo từng năm", "Đề cập đến cách công ty này giúp đạt được mục tiêu"],
    suggestion: "Năm 1-2: Master [kỹ năng X] và contribute vào [project Y]. Năm 3-4: Lead một team nhỏ. Năm 5: Tech Lead hoặc Engineering Manager. Và đây là lý do công ty này là bước đi đúng nhất.",
  },
];

const RESULT_READY_SEEN_KEY = "prointerview_result_ready_seen";

/** Buổi đã hiện màn hình "Đã có kết quả" trên trình duyệt này chưa (chỉ hiện một lần mỗi buổi). */
function hasSeenResultReady(sessionId) {
  try {
    return JSON.parse(localStorage.getItem(RESULT_READY_SEEN_KEY) || "[]").includes(String(sessionId));
  } catch (_) {
    return false;
  }
}

function markResultReadySeen(sessionId) {
  try {
    const seen = JSON.parse(localStorage.getItem(RESULT_READY_SEEN_KEY) || "[]");
    const next = [String(sessionId), ...seen.filter((id) => id !== String(sessionId))].slice(0, 50);
    localStorage.setItem(RESULT_READY_SEEN_KEY, JSON.stringify(next));
  } catch (_) {
    // localStorage bị chặn: lần sau hiện lại màn hình, không ảnh hưởng xem kết quả
  }
}

function formatReviewedDate(value) {
  const at = value ? new Date(value) : null;
  return at && !Number.isNaN(at.getTime())
    ? at.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })
    : "";
}

const STAR_LABELS = ["clarity", "structure", "relevance", "credibility"];
const STAR_NAMES = {
  clarity: "Clarity (Rõ ràng)",
  structure: "Structure (STAR)",
  relevance: "Relevance (JD)",
  credibility: "Credibility (Thuyết phục)",
};

// Từ đệm phổ biến trong tiếng Việt và tiếng Anh
const FILLER_PATTERNS = [
  /\bừm+\b/gi, /\bừ+\b/gi, /\bà+\b/gi, /\bờ+\b/gi, /\bơ+\b/gi,
  /kiểu là/gi, /kiểu như/gi, /tức là/gi, /ý là/gi, /\bý kiến là\b/gi,
  /\bum+\b/gi, /\buh+\b/gi, /\blike,?\s/gi, /you know/gi,
  /thì là/gi, /\bnhỉ\b/gi, /\bnhé\b/gi,
];

function computeTranscriptMetrics(transcript = "", durationSeconds = 0) {
  const trimmed = transcript.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const wpm = durationSeconds > 0 ? Math.round((wordCount / durationSeconds) * 60) : 0;

  let fillerCount = 0;
  for (const p of FILLER_PATTERNS) {
    const m = trimmed.match(p);
    if (m) fillerCount += m.length;
  }
  const fillerRatio = wordCount > 0 ? fillerCount / wordCount : 0;

  // Score filler words: 5 = rất ít (<2%), 1 = nhiều (>15%)
  const fillerScore =
    fillerRatio < 0.02 ? 5.0 :
    fillerRatio < 0.05 ? 4.0 :
    fillerRatio < 0.10 ? 3.0 :
    fillerRatio < 0.15 ? 2.0 : 1.0;

  // Score pace: ideal 120–160 wpm; 0 nếu không có duration
  const paceScore = wpm === 0 ? 0 :
    (wpm >= 120 && wpm <= 160) ? 5.0 :
    (wpm >= 100 && wpm <= 180) ? 4.0 :
    (wpm >= 80  && wpm <= 200) ? 3.0 : 2.0;

  // Score answer length: ideal 100–250 words
  const lengthScore = wordCount === 0 ? 0 :
    (wordCount >= 100 && wordCount <= 250) ? 5.0 :
    (wordCount >= 60  && wordCount <= 300) ? 4.0 :
    (wordCount >= 30  && wordCount <= 350) ? 3.0 : 2.0;

  return { wordCount, wpm, fillerCount, fillerRatio, fillerScore, paceScore, lengthScore };
}

/* ── Coaching Voice Panel ──────────────────────────────────────
   Hiển thị ngay sau header: nhận xét AI dạng trích dẫn +
   3 insight cards (điểm mạnh / ưu tiên cải thiện / chiều yếu).
   Chỉ render khi có real feedback từ LLM.
──────────────────────────────────────────────────────────────── */
function CoachingVoicePanel({ overallComment, allQuestions, avgScores, review }) {
  if (!allQuestions?.length) return null;
  const sorted  = [...allQuestions].sort((a, b) => a.overall - b.overall);
  const worstQ  = sorted[0];
  const bestQ   = sorted[sorted.length - 1];
  const weakDim = Object.entries(avgScores).sort(([, a], [, b]) => a - b)[0];

  return (
    <div className="mb-6 overflow-hidden rounded-xl border border-violet-200/80 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-violet-100 bg-violet-50/60 px-5 py-3.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8037f4] to-[#a66ff8]">
          <GraduationCap className="h-4 w-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-bold text-violet-950">{review ? "Nhận xét của chuyên gia" : "Nhận xét từ HR AI Coach"}</p>
          <p className="text-xs text-violet-500">
            {review ? "Chuyên gia đã xem lại từng câu trả lời và chốt kết quả" : "Phân tích theo chuẩn SHRM/DDI Targeted Selection®"}
          </p>
        </div>
      </div>

      {/* Overall comment as blockquote */}
      {overallComment && (
        <div className="border-b border-violet-100 px-5 py-4">
          <div className="relative pl-6">
            <Quotes className="absolute left-0 top-0.5 h-5 w-5 text-violet-300" />
            <p className="text-sm leading-relaxed text-violet-900 italic">{overallComment}</p>
          </div>
        </div>
      )}

      {/* IV-13: điểm mạnh / cần cải thiện chuyên gia ghi cho cả buổi */}
      {(review?.strengths?.length > 0 || review?.improvements?.length > 0) && (
        <div className="grid gap-4 border-b border-violet-100 px-5 py-4 sm:grid-cols-2">
          {review.strengths?.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-bold text-green-700">Điểm mạnh</p>
              <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-violet-900">
                {review.strengths.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </div>
          )}
          {review.improvements?.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-bold text-orange-700">Cần cải thiện</p>
              <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-violet-900">
                {review.improvements.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 3 insight cards */}
      <div className="grid gap-3 p-5 sm:grid-cols-3">
        {/* Best */}
        <div className="rounded-lg border border-lime-200/80 bg-lime-50 p-3.5">
          <div className="mb-2 flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 text-green-600" />
            <p className="text-xs font-bold text-green-700">Điểm mạnh nổi bật</p>
          </div>
          <p className="line-clamp-3 text-xs leading-relaxed text-green-900">
            {bestQ?.strengths?.[0] ?? "Xem chi tiết bên dưới từng câu hỏi"}
          </p>
          {bestQ && (
            <p className="mt-2 text-[10px] font-semibold text-green-600">
              Câu {allQuestions.indexOf(bestQ) + 1} · {bestQ.overall.toFixed(1)}/5
            </p>
          )}
        </div>

        {/* Worst, priority improvement */}
        <div className="rounded-lg border border-orange-200/80 bg-orange-50 p-3.5">
          <div className="mb-2 flex items-center gap-1.5">
            <TrendUp className="h-3.5 w-3.5 text-orange-600" />
            <p className="text-xs font-bold text-orange-700">Ưu tiên cải thiện #1</p>
          </div>
          <p className="line-clamp-3 text-xs leading-relaxed text-orange-900">
            {worstQ?.improvements?.[0] ?? "Xem chi tiết từng câu hỏi bên dưới"}
          </p>
          {worstQ && (
            <p className="mt-2 text-[10px] font-semibold text-orange-600">
              Câu {allQuestions.indexOf(worstQ) + 1} · {worstQ.overall.toFixed(1)}/5 · Câu cần tập trung nhất
            </p>
          )}
        </div>

        {/* Weakest dimension */}
        <div className="rounded-lg border border-blue-200/80 bg-blue-50 p-3.5">
          <div className="mb-2 flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-blue-600" />
            <p className="text-xs font-bold text-blue-700">Chiều kỹ năng yếu nhất</p>
          </div>
          {weakDim ? (
            <>
              <p className="text-sm font-bold text-blue-900">{STAR_NAMES[weakDim[0]]}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-blue-700">
                {weakDim[0] === "structure"   && "Luyện STAR: Situation → Task → Action → Result có số liệu"}
                {weakDim[0] === "credibility" && "Thêm ví dụ thực tế với số liệu: %, thời gian, số người, doanh thu"}
                {weakDim[0] === "relevance"   && "Chú ý trả lời đúng trọng tâm câu hỏi, liên kết với yêu cầu JD"}
                {weakDim[0] === "clarity"     && "Mỗi câu 1 ý chính, tránh vòng vo và từ đệm kiểu như / tức là"}
              </p>
              <p className="mt-2 text-[10px] font-semibold text-blue-600">
                Điểm trung bình: {weakDim[1].toFixed(1)}/5
              </p>
            </>
          ) : (
            <p className="text-xs text-blue-700">Xem phân tích điểm số bên dưới</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Action Steps Panel ───────────────────────────────────────
   3 bước cụ thể sau buổi phỏng vấn, dựa trên điểm yếu thực.
──────────────────────────────────────────────────────────────── */
function ActionStepsPanel({ avgScores, worstQuestion }) {
  const weakDim = Object.entries(avgScores).sort(([, a], [, b]) => a - b)[0];
  const steps = [
    {
      num: "1", color: "blue",
      icon: <BookOpen className="h-4 w-4" />,
      title: weakDim ? `Luyện ${STAR_NAMES[weakDim[0]]}` : "Luyện STAR Framework",
      desc:
        weakDim?.[0] === "structure"
          ? "Chọn 3 tình huống thực tế từ kinh nghiệm, viết ra theo STAR (Situation → Task → Action → Result có số liệu). Đọc to mỗi ngày 5 phút."
          : weakDim?.[0] === "credibility"
          ? "Liệt kê 5 thành tích gần nhất, thêm số liệu vào từng thành tích: tăng X%, tiết kiệm Y ngày, ảnh hưởng Z người, tăng doanh thu W."
          : weakDim?.[0] === "relevance"
          ? "Đọc lại JD, gạch chân 5 keyword quan trọng. Khi trả lời câu hỏi, map câu chuyện vào đúng keyword đó rồi trả lời."
          : "Luyện trình bày 1–2 ý chính/câu, dùng cấu trúc rõ ràng. Loại bỏ từ đệm: tức là, kiểu như, ờ, à.",
    },
    {
      num: "2", color: "violet",
      icon: <Microphone className="h-4 w-4" />,
      title: "Luyện nói câu trả lời mẫu",
      desc: worstQuestion?.suggestion
        ? "Đọc lại câu trả lời mẫu (phần gợi ý) của câu điểm thấp nhất bên dưới. Tập nói to 3 lần theo cấu trúc đó, tự ghi âm và nghe lại để nhận ra điểm cần cải thiện."
        : "Đọc to gợi ý cải thiện từng câu hỏi bên dưới, luyện nói lại theo cấu trúc mới ít nhất 3 lần, ghi âm và nghe lại.",
    },
    {
      num: "3", color: "lime",
      icon: <Calendar className="h-4 w-4" />,
      title: "Phỏng vấn lại sau 3–5 ngày",
      desc: "Sau 3–5 ngày luyện tập, quay lại phỏng vấn AI để đo tiến bộ. Mỗi buổi cải thiện thêm 0.5 điểm là rất tốt. Lịch sử phỏng vấn được lưu tại Dashboard.",
    },
  ];

  const colorCls = {
    blue:   { wrap: "bg-blue-50 border-blue-200/80",     icon: "bg-blue-100 text-blue-700",     title: "text-blue-900",   desc: "text-blue-800"   },
    violet: { wrap: "bg-violet-50 border-violet-200/80", icon: "bg-violet-100 text-violet-700", title: "text-violet-900", desc: "text-violet-800" },
    lime:   { wrap: "bg-lime-50 border-lime-200/80",     icon: "bg-lime-100 text-lime-700",     title: "text-lime-900",   desc: "text-lime-800"   },
  };

  return (
    <div className="mb-6">
      <h2 className="mb-4 text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-violet-950">C. Lộ trình cải thiện</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {steps.map((s) => {
          const c = colorCls[s.color];
          return (
            <div key={s.num} className={`rounded-lg border p-4 ${c.wrap}`}>
              <div className="mb-3 flex items-center gap-2.5">
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${c.icon}`}>
                  {s.icon}
                </div>
                <p className={`text-sm font-bold ${c.title}`}>{s.title}</p>
              </div>
              <p className={`text-xs leading-relaxed ${c.desc}`}>{s.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function InterviewFeedback() {
  const navigate   = useNavigate();
  const location   = useLocation();
  const [expandedQ, setExpandedQ] = useState(null);
  const plans = getPlans();
  const isPro = plans.starterPro || plans.elitePro;

  // Buổi cần hiện: `?sessionId=` (link từ thông báo kiểm định) trước, rồi state, rồi buổi gần nhất của tab.
  // sessionStorage chỉ giữ câu hỏi / transcript của buổi gần nhất trong tab: buổi khác thì tải từ server.
  const [storedSessionId] = useState(() => sessionStorage.getItem("prointerview_sessionId"));
  const sessionId = resolveFeedbackSessionId({
    search: location.search,
    stateSessionId: location.state?.sessionId,
    storedSessionId,
  });
  const useTabData = tabDataBelongsTo(sessionId, storedSessionId);

  // Read transcripts recorded in InterviewRoom
  const [transcripts, setTranscripts] = useState(() => {
    if (!useTabData) return [];
    try {
      const raw = sessionStorage.getItem("prointerview_transcripts");
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return [];
  });

  // Read question objects (for question text mapping)
  const [questionObjects, setQuestionObjects] = useState(() => {
    if (!useTabData) return null;
    try {
      const raw = sessionStorage.getItem("prointerview_question_objects");
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return null;
  });

  // Real AI evaluation state, bắt đầu true để tránh flash empty content trước khi useEffect chạy
  const [evaluating,           setEvaluating]           = useState(true);
  const [evalError,            setEvalError]            = useState(null);
  const [retryKey,             setRetryKey]             = useState(0);
  const [realFeedback,         setRealFeedback]         = useState(null);
  // JB-06: user free xem được 3 câu baseline + câu doanh nghiệp (server trả `freeQuestionCount`).
  const [freeLimit,            setFreeLimit]            = useState(FREE_LIMIT);
  const [sessionMeta,          setSessionMeta]          = useState({ position: "", duration: 0, overallComment: "" });
  const [behavioralSummary,    setBehavioralSummary]    = useState(null);
  const [behavioralPerQuestion, setBehavioralPerQuestion] = useState([]);
  /** Câu đang mở hộp thoại "Báo sai" (index trong realFeedback), null = đóng. */
  const [reportingIdx,         setReportingIdx]         = useState(null);
  /** IV-11: buổi theo kịch bản chưa được moderator chốt kết quả. */
  const [pendingReview,        setPendingReview]        = useState(false);
  /** IV-13: nguồn kết quả — `finalized` (chuyên gia đã chốt) hoặc null (buổi cũ, chấm tự động). */
  const [evaluationSource,     setEvaluationSource]     = useState({ status: null, review: null });
  /** Buổi chuyên gia vừa chốt, ứng viên mở lần đầu → hiện màn hình "Đã có kết quả" trước khi xem điểm. */
  const [showResultReady,      setShowResultReady]      = useState(false);

  /** Gửi báo sai xong → câu đó hiện "Đang chờ kiểm định" ngay, không cần tải lại. */
  const markReported = (idx, targetType) => {
    setRealFeedback((prev) => prev?.map((q, i) => {
      if (i !== idx || q.openReports.includes(targetType)) return q;
      return { ...q, openReports: [...q.openReports, targetType], pending: true };
    }) ?? prev);
  };

  useEffect(() => {
    if (!sessionId) {
      setEvalError("Không tìm thấy phiên phỏng vấn. Vui lòng thử lại.");
      return;
    }

    setEvaluating(true);
    setEvalError(null);
    setPendingReview(false);
    setShowResultReady(false);
    setRealFeedback(null); // đổi buổi (bấm thông báo khác khi đang ở trang này) thì không giữ điểm buổi cũ

    // Buổi không phải của tab (mở từ thông báo): lấy câu hỏi + transcript của đúng buổi đó từ server, và KHÔNG gửi
    // transcript của tab làm dữ liệu dự phòng khi chấm — server tự dùng câu trả lời đã lưu của buổi.
    const readTab = (key, fallback) => {
      try {
        const raw = sessionStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    };
    const loadSession = useTabData
      ? Promise.resolve().then(() => {
          const qObjs = readTab("prointerview_question_objects", null);
          const tabTranscripts = readTab("prointerview_transcripts", []);
          setQuestionObjects(qObjs);
          setTranscripts(tabTranscripts);
          return { questionObjects: qObjs, answers: tabTranscripts, questions: qObjs };
        })
      : getInterviewSession(sessionId).then((r) => {
          if (!r.success) throw new Error(r.error || "Không tìm thấy phiên phỏng vấn.");
          const qObjs = questionObjectsFromSession(r.session);
          setQuestionObjects(qObjs);
          setTranscripts(transcriptsFromSession(r.session));
          return { questionObjects: qObjs, answers: [], questions: null };
        });

    loadSession
      .then(({ questionObjects: qObjs, answers: tabTranscripts, questions }) => {
        const answers = tabTranscripts.map((t, i) => ({
          questionIndex: i,
          transcript: t || "",
          questionText: qObjs?.[i]?.question || `Câu hỏi ${i + 1}`,
        }));
        const questionsPayload = questions
          ? questions.map(q => ({
              question:       q.question,
              layer:          q.layer,
              competencyName: q.competencyName,
              ddiKeyActionTargeted: q.ddiKeyActionTargeted,
              shrmRubricExcellent:  q.shrmRubricExcellent,
            }))
          : [];
        return evaluateInterviewSession(sessionId, answers, questionsPayload).then((res) => ({ res, qObjs }));
      })
      .then(({ res, qObjs: questionObjects }) => {
        if (res.success && res.evaluationStatus === "pending_review") {
          setPendingReview(true);
          setSessionMeta({
            position: res.inferredRole || "",
            duration: res.totalDurationSeconds ? Math.max(1, Math.round(res.totalDurationSeconds / 60)) : 0,
            overallComment: "",
          });
          return;
        }
        if (!res.success || !res.evaluation?.perQuestion?.length) {
          setEvalError(res.error || "AI chưa trả về kết quả đánh giá. Vui lòng thử lại.");
          return;
        }
        // Có điểm moderator chấm lại thì dùng điểm đó (scores/overall/shrmLevel), giữ aiOverall để so sánh.
        const mapped = res.evaluation.perQuestion.map(evalQ => ({
          q:             questionObjects?.[evalQ.questionIndex]?.question
                           ?? `Câu ${evalQ.questionIndex + 1}`,
          questionIndex: evalQ.questionIndex,
          strengths:     evalQ.strengths ?? [],
          improvements:  evalQ.improvements ?? [],
          suggestion:    evalQ.suggestion,
          ...effectiveEvaluation(evalQ),
          rubric:        companyRubricView(evalQ), // JB-14: chỉ câu doanh nghiệp, câu khác null
          responseStatus: evalQ.responseStatus ?? null, // IV-10
        }));
        setRealFeedback(mapped);
        setEvaluationSource({ status: res.evaluationStatus ?? null, review: res.review ?? null });
        if (res.evaluationStatus === "finalized" && !hasSeenResultReady(sessionId)) setShowResultReady(true);
        if (res.freeQuestionCount) setFreeLimit(res.freeQuestionCount);
        setEvalError(null);
        setSessionMeta({
          position:       res.inferredRole || "",
          duration:       res.totalDurationSeconds
                            ? Math.max(1, Math.round(res.totalDurationSeconds / 60))
                            : 0,
          overallComment: res.generalComment || "",
        });
        if (res.behavioralSummary) setBehavioralSummary(res.behavioralSummary);
        if (res.behavioralPerQuestion?.length) setBehavioralPerQuestion(res.behavioralPerQuestion);
      })
      .catch((err) => {
        setEvalError(useTabData
          ? "Không kết nối được máy chủ. Kiểm tra mạng và thử lại."
          : (err?.message || "Không tìm thấy phiên phỏng vấn."));
      })
      .finally(() => setEvaluating(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey, sessionId]);

  // Auto-expand câu điểm thấp nhất khi real feedback load xong
  useEffect(() => {
    if (!realFeedback?.length) return;
    const worstIdx = realFeedback.reduce(
      (minI, q, i, arr) => q.overall < arr[minI].overall ? i : minI,
      0
    );
    setExpandedQ(worstIdx);
  }, [realFeedback]);

  const allQuestions = realFeedback ?? [];
  const visibleQuestions = isPro ? allQuestions : allQuestions.slice(0, freeLimit);

  const hasAnyTranscript = transcripts.some((t) => t && t.trim().length > 0);

  // Compute real speaking metrics from transcript text
  const allMetrics = transcripts.map(t => computeTranscriptMetrics(t));
  const answeredMetrics = allMetrics.filter((_, i) => transcripts[i]?.trim().length > 0);
  const hasSpeakingData = answeredMetrics.length > 0;
  const avgWpm   = hasSpeakingData ? Math.round(answeredMetrics.reduce((s, m) => s + m.wpm, 0) / answeredMetrics.length) : 0;
  const avgFillerScore  = hasSpeakingData ? answeredMetrics.reduce((s, m) => s + m.fillerScore, 0) / answeredMetrics.length : 0;
  const avgLengthScore  = hasSpeakingData ? answeredMetrics.reduce((s, m) => s + m.lengthScore, 0) / answeredMetrics.length : 0;
  const totalFillers    = hasSpeakingData ? answeredMetrics.reduce((s, m) => s + m.fillerCount, 0) : 0;
  const avgWordCount    = hasSpeakingData ? Math.round(answeredMetrics.reduce((s, m) => s + m.wordCount, 0) / answeredMetrics.length) : 0;

  // Derive speaking tips from actual metrics
  const speakingTips = [];
  if (hasSpeakingData) {
    if (avgWpm > 160) speakingTips.push(`Giảm tốc độ nói xuống 130–150 từ/phút (hiện tại: ~${avgWpm} từ/phút)`);
    else if (avgWpm > 0 && avgWpm < 100) speakingTips.push(`Tăng tốc độ nói lên 120–140 từ/phút (hiện tại: ~${avgWpm} từ/phút)`);
    else if (avgWpm >= 100) speakingTips.push(`Tốc độ nói ổn định ~${avgWpm} từ/phút, duy trì trong khoảng 120–160`);
    if (totalFillers > 5) speakingTips.push(`Luyện bỏ từ đệm (phát hiện ${totalFillers} lần), thay bằng cách dừng ngắn`);
    if (avgWordCount < 60) speakingTips.push(`Mở rộng câu trả lời hơn, mục tiêu 100–200 từ mỗi câu (trung bình: ${avgWordCount} từ)`);
    else if (avgWordCount > 300) speakingTips.push(`Câu trả lời hơi dài (tb. ${avgWordCount} từ), tập trung vào điểm chính, tránh lan man`);
  }
  if (speakingTips.length === 0) speakingTips.push("Luyện cấu trúc STAR để câu trả lời rõ ràng và thuyết phục hơn");

  // SHRM level distribution from real evaluation
  // Câu thiếu mức SHRM (LLM trả lạ/thiếu) đếm vào `unknown`, hiện "Chưa đủ dữ liệu" (AI-13).
  const shrmDistribution = realFeedback ? shrmLevelCounts(allQuestions) : null;

  // IV-13: bản chốt chế độ manual không có điểm 4 tiêu chí → ẩn phần STAR (không giả 0).
  const starAverages = averageStarScores(visibleQuestions);
  const avgScores = starAverages ?? {};
  const sourceBadge = realFeedback ? evaluationSourceBadge(evaluationSource.status, evaluationSource.review) : null;
  const expertReviewed = evaluationSource.status === "finalized";

  const overallAvg = visibleQuestions.length
    ? visibleQuestions.reduce((sum, q) => sum + q.overall, 0) / visibleQuestions.length
    : 0;

  const starQuestions = allQuestions.filter(hasStarScores);
  const weakAreas = starQuestions.length
    ? STAR_LABELS
        .map(key => ({ label: STAR_NAMES[key], avg: starQuestions.reduce((s, q) => s + q.scores[key], 0) / starQuestions.length }))
        .sort((a, b) => a.avg - b.avg)
        .slice(0, 3)
        .map(a => `${a.label}, ${a.avg.toFixed(1)}/5`)
    : [];

  const weakScores = starQuestions.length
    ? STAR_LABELS
        .map(key => ({
          key,
          label: STAR_NAMES[key],
          avg: starQuestions.reduce((s, q) => s + q.scores[key], 0) / starQuestions.length,
        }))
        .sort((a, b) => a.avg - b.avg)
        .slice(0, 3)
    : [];

  const renderStars = (score, max = 5, onDark = false) => (
    <div className="flex items-center gap-0.5">
      {[...Array(max)].map((_, i) => (
        <Star
          key={i}
          className={`h-3.5 w-3.5 ${
            i < Math.floor(score)
              ? onDark
                ? "fill-[#b5e636] text-[#b5e636]"
                : "fill-[#b5e636] text-[#b5e636]"
              : i < score
                ? onDark
                  ? "fill-[#b5e636]/50 text-[#b5e636]"
                  : "fill-[#b5e636]/40 text-[#b5e636]"
                : onDark
                  ? "fill-white/15 text-white/25"
                  : "fill-violet-100 text-violet-200"
          }`}
        />
      ))}
      <span className={`ml-1.5 text-sm font-semibold ${onDark ? "text-white" : "text-violet-950"}`}>
        {score.toFixed(1)}
      </span>
    </div>
  );

  const scoreColor = (s) =>
    s >= 4 ? "bg-[#b5e636]" : s >= 3 ? "bg-violet-400" : "bg-violet-300";

  const scoreBadge = (s) =>
    s >= 4
      ? { cls: "bg-lime-50 text-violet-900 ring-1 ring-lime-200/80", label: "Tốt" }
      : s >= 3
        ? { cls: "bg-violet-100 text-violet-800", label: "Khá" }
        : { cls: "bg-violet-50 text-violet-700", label: "Cần cải thiện" };

  // Chưa có data và đang load hoặc lỗi → hiện full-screen state
  if (evaluating && !realFeedback) {
    return (
      <MentorPageShell bottomPad="pb-16">
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-violet-200 border-t-violet-600" />
          <p className="text-sm font-semibold text-white [html[data-workspace-theme=light]_&]:text-violet-950">Đang phân tích câu trả lời của bạn...</p>
          <p className="text-xs text-violet-200 [html[data-workspace-theme=light]_&]:text-violet-500">AI đánh giá theo chuẩn SHRM/DDI · mất 15–30 giây</p>
        </div>
      </MentorPageShell>
    );
  }

  if (pendingReview && !realFeedback) {
    return (
      <MentorPageShell bottomPad="pb-16">
        <PendingReviewScreen
          position={sessionMeta.position}
          durationMinutes={sessionMeta.duration}
          onNavigate={navigate}
        />
      </MentorPageShell>
    );
  }

  if (showResultReady && realFeedback) {
    return (
      <MentorPageShell bottomPad="pb-16">
        <PendingReviewScreen
          ready
          position={sessionMeta.position}
          durationMinutes={sessionMeta.duration}
          reviewedDate={formatReviewedDate(evaluationSource.review?.reviewedAt)}
          onNavigate={navigate}
          onViewResult={() => {
            markResultReadySeen(sessionId);
            setShowResultReady(false);
            window.scrollTo({ top: 0 });
          }}
        />
      </MentorPageShell>
    );
  }

  if (evalError && !realFeedback) {
    return (
      <MentorPageShell bottomPad="pb-16">
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-orange-100">
            <Warning className="h-8 w-8 text-orange-500" />
          </div>
          <div>
            <p className="text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-violet-950">Chưa lấy được kết quả đánh giá</p>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-violet-200 [html[data-workspace-theme=light]_&]:text-violet-600">{evalError}</p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setRetryKey(k => k + 1)}
              className="flex items-center gap-2 rounded-md bg-gradient-to-r from-[#6E35E8] to-[#8B4DFF] px-6 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:brightness-105"
            >
              Thử lại
            </button>
            <button
              type="button"
              onClick={() => navigate("/interview")}
              className="rounded-md border border-violet-200 bg-white px-5 py-2.5 text-sm font-medium text-violet-700 hover:bg-violet-50"
            >
              Phỏng vấn lại
            </button>
          </div>
        </div>
      </MentorPageShell>
    );
  }

  return (
    <MentorPageShell bottomPad="pb-16">
      {/* Re-evaluate spinner (khi retry với data cũ vẫn hiện) */}
      {evaluating && realFeedback && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white/80 backdrop-blur-sm">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-violet-200 border-t-violet-600" />
          <p className="text-sm font-semibold text-violet-950">Đang tải lại kết quả...</p>
        </div>
      )}

      <div className={`relative z-10 pb-8 pt-8 sm:pt-10 ${CUSTOMER_SHELL_GUTTER}`}>
        <div className="mx-auto w-full max-w-6xl">
          <ScrollReveal>
          <header className="mb-6">
            <h1 className="font-headline text-2xl font-extrabold tracking-tight text-white [html[data-workspace-theme=light]_&]:text-violet-950 sm:text-3xl">
              Kết quả phỏng vấn của bạn
            </h1>
            <p className="mt-1.5 text-sm text-violet-200 [html[data-workspace-theme=light]_&]:text-violet-600">
              {sessionMeta.position || "Phỏng vấn AI"}
              {sessionMeta.duration > 0 ? ` · ${sessionMeta.duration} phút` : ""} ·{" "}
              {isPro ? allQuestions.length : Math.min(freeLimit, allQuestions.length)}/{allQuestions.length} câu hỏi
              {!isPro && allQuestions.length > freeLimit && (
                <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white px-2 py-0.5 text-xs font-semibold text-[#6d28d9]">
                  <Lock className="h-3 w-3" /> {allQuestions.length - freeLimit} câu bị khóa
                </span>
              )}
            </p>
            {sourceBadge && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
                    sourceBadge.tone === "success" ? "bg-lime-100 text-lime-900 ring-1 ring-lime-300" : "bg-violet-100 text-violet-800"
                  }`}
                >
                  {sourceBadge.tone === "success" ? <ShieldCheck className="h-3.5 w-3.5" /> : null}
                  {sourceBadge.label}
                </span>
                {sourceBadge.detail ? <span className="text-violet-600">{sourceBadge.detail}</span> : null}
              </p>
            )}
          </header>
          </ScrollReveal>

      {/* ── Overall Score Banner ─────────────────────────── */}
      <ScrollReveal delay={0.1}>
      <div data-on-brand className="rounded-[20px] mb-6 overflow-hidden" style={{ background: "#8037f4" }}>
        {/* Top: big score + STAR */}
        <div className="p-6 text-white">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="flex-shrink-0 text-center">
              <div className="mb-1 text-sm text-white/80">
                Tổng điểm{!isPro && allQuestions.length > freeLimit && <span className="ml-1 text-xs text-white/55">({freeLimit} câu)</span>}
              </div>
              <div style={{ fontSize: "4rem", fontWeight: 800, lineHeight: 1 }}>{overallAvg.toFixed(1)}</div>
              <div className="text-sm text-white/80">/5 sao</div>
              <div className="mt-2 flex justify-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${i < Math.round(overallAvg) ? "fill-[#b5e636] text-[#b5e636]" : "fill-white/15 text-white/30"}`}
                  />
                ))}
              </div>
            </div>
            {starAverages && <div className="hidden sm:block w-px h-24 bg-white/20 flex-shrink-0" />}
            {starAverages && <div className="flex-1 grid grid-cols-2 gap-3 w-full">
              {STAR_LABELS.map((key) => (
                <div key={key} className="rounded-xl bg-white/10 px-4 py-3 backdrop-blur-sm">
                  <p className="mb-1 text-xs text-white/80">{STAR_NAMES[key]}</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-white/20 rounded-full overflow-hidden">
                      <div className="h-full bg-white rounded-full" style={{ width: `${(avgScores[key] / 5) * 100}%` }} />
                    </div>
                    <span className="text-white font-bold text-sm">{avgScores[key].toFixed(1)}</span>
                  </div>
                </div>
              ))}
            </div>}
          </div>
        </div>

        {/* Bottom: SHRM Distribution + Speaking Metrics */}
        <div className="bg-white/10 border-t border-white/10 px-6 py-4 grid sm:grid-cols-2 gap-4">
          {/* SHRM Level Distribution */}
          <div>
            <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-white/90">
              <Eye className="h-3.5 w-3.5" /> Phân bổ chất lượng SHRM/DDI
            </p>
            {shrmDistribution ? (
              <div className="space-y-2">
                {[
                  { key: "excellent", label: "Xuất sắc", color: "bg-[#b5e636]", cls: "bg-lime-50 text-violet-900" },
                  { key: "proficient", label: "Đạt yêu cầu", color: "bg-violet-300", cls: "bg-violet-100 text-violet-800" },
                  { key: "developing", label: "Cần cải thiện", color: "bg-violet-500/70", cls: "bg-violet-50 text-violet-700" },
                  ...(shrmDistribution.unknown > 0
                    ? [{ key: "unknown", label: SHRM_NO_DATA_LABEL, color: "bg-white/40", cls: "bg-white/80 text-violet-900" }]
                    : []),
                ].map(({ key, label, color, cls }) => {
                  const count = shrmDistribution[key];
                  const total = allQuestions.length || 1;
                  return (
                    <div key={key}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-white/92">{label}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${cls}`}>{count}/{total} câu</span>
                        </div>
                      </div>
                      <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${color}`} style={{ width: `${(count / total) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2 opacity-60">
                <p className="text-xs text-white/70 italic">Hoàn thành phỏng vấn với AI để xem phân tích SHRM.</p>
              </div>
            )}
          </div>

          {/* Real Speaking Metrics from Transcript */}
          <div>
            <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-white/90">
              <SpeakerHigh className="h-3.5 w-3.5" /> Phân tích lời nói (từ transcript)
            </p>
            {hasSpeakingData ? (
              <div className="space-y-2">
                {[
                  { label: "Tốc độ nói (wpm)", score: avgFillerScore > 0 ? Math.min(5, (avgWpm / 160) * 5) : 0, detail: avgWpm > 0 ? `~${avgWpm} từ/phút` : "—" },
                  { label: "Từ đệm",            score: avgFillerScore, detail: totalFillers > 0 ? `${totalFillers} lần phát hiện` : "Không phát hiện" },
                  { label: "Độ dài câu trả lời",score: avgLengthScore, detail: `TB ${avgWordCount} từ/câu` },
                ].map((item) => {
                  const badge = scoreBadge(item.score);
                  return (
                    <div key={item.label}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-white/92">{item.label}</span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${badge.cls}`}>{badge.label}</span>
                          <span className="text-white font-bold text-xs">{item.detail}</span>
                        </div>
                      </div>
                      <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${scoreColor(item.score)}`} style={{ width: `${(item.score / 5) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-white/60 italic">Trả lời bằng giọng nói để xem phân tích lời nói.</p>
            )}

            {/* Dynamic tips from real metrics */}
            <div className="mt-4 pt-3 border-t border-white/10">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-white/90">
                <ChatTeardropDots className="h-3.5 w-3.5" /> Gợi ý cải thiện
              </p>
              <ul className="space-y-1">
                {speakingTips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-[11px] text-white/82">
                    <span className="mt-0.5 flex-shrink-0 text-[#b5e636]">•</span>
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
      </ScrollReveal>

      {/* ── Coaching Voice Panel (real feedback only) ─────────── */}
      {realFeedback && (
        <ScrollReveal>
        <CoachingVoicePanel
          overallComment={sessionMeta.overallComment}
          allQuestions={allQuestions}
          avgScores={avgScores}
          review={expertReviewed ? evaluationSource.review ?? {} : null}
        />
        </ScrollReveal>
      )}

      {/* AI overall comment, fallback khi không có realFeedback */}
      {!realFeedback && sessionMeta.overallComment && (
        <ScrollReveal>
        <div className="mb-6 rounded-md border border-violet-200/80 bg-white [html[data-workspace-theme=light]_&]:bg-violet-50/50 px-5 py-4">
          <div className="mb-2 flex items-center gap-2">
            <ChatTeardropDots className="h-4 w-4 text-violet-600" />
            <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Nhận xét tổng quan từ AI</p>
          </div>
          <p className="text-sm leading-relaxed text-violet-900">{sessionMeta.overallComment}</p>
        </div>
        </ScrollReveal>
      )}

      {/* ── Behavioral Analysis Section ──────────────────────── */}
      {behavioralSummary && (
        <ScrollReveal>
        <div className="mb-6 overflow-hidden rounded-2xl border border-violet-200/80 bg-white shadow-sm">
          {/* Header */}
          <div className="border-b border-violet-100 bg-violet-50/60 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#8037f4]" />
              <h2 className="text-sm font-bold text-violet-950">Phân tích hành vi &amp; Ngôn ngữ cơ thể</h2>
              <span className="ml-auto rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-[#6d28d9]">
                Tin cậy tổng hợp: {behavioralSummary.overallConfidenceScore?.toFixed(1) ?? "—"}/5
              </span>
            </div>
          </div>

          <div className="grid gap-6 p-5 sm:grid-cols-2">
            {/* Left: Radar chart */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-violet-500">
                Biểu đồ 6 chiều hành vi
              </p>
              <BehavioralRadarChart summary={behavioralSummary} />
            </div>

            {/* Right: Metric cards */}
            <div className="flex flex-col gap-3">
              {/* 6 dimension cards */}
              {[
                {
                  icon: <Eye className="h-3.5 w-3.5" />,
                  label: "Giao tiếp mắt",
                  value: behavioralSummary.avgEyeContactScore,
                  display: `${((behavioralSummary.avgEyeContactScore ?? 0) * 100).toFixed(0)}%`,
                  tip: "Tỷ lệ thời gian nhìn vào camera (MediaPipe FaceMesh)",
                },
                {
                  icon: <Focus className="h-3.5 w-3.5" />,
                  label: "Tư thế đầu",
                  value: behavioralSummary.avgHeadStabilityScore,
                  display: `${((behavioralSummary.avgHeadStabilityScore ?? 0) * 100).toFixed(0)}%`,
                  tip: "Mức độ ổn định vị trí đầu trong suốt buổi",
                },
                {
                  icon: <SpeakerHigh className="h-3.5 w-3.5" />,
                  label: "Sự lưu loát",
                  value: (behavioralSummary.avgSilenceRatio ?? 0) < 0.10 ? 0.9
                       : (behavioralSummary.avgSilenceRatio ?? 0) < 0.25 ? 0.65 : 0.3,
                  display: `${((1 - (behavioralSummary.avgSilenceRatio ?? 0)) * 100).toFixed(0)}%`,
                  tip: `Trung bình ${((behavioralSummary.avgSilenceRatio ?? 0) * 100).toFixed(0)}% thời gian im lặng`,
                },
                {
                  icon: <Microphone className="h-3.5 w-3.5" />,
                  label: "Tự tin giọng nói",
                  value: (behavioralSummary.avgAmplitudeVariance ?? 0) > 0.07 ? 0.9
                       : (behavioralSummary.avgAmplitudeVariance ?? 0) > 0.03 ? 0.65 : 0.3,
                  display: (behavioralSummary.avgAmplitudeVariance ?? 0) > 0.07 ? "Biểu cảm"
                         : (behavioralSummary.avgAmplitudeVariance ?? 0) > 0.03 ? "Bình thường" : "Đơn điệu",
                  tip: "Độ biến thiên âm lượng, cao = giọng biểu cảm",
                },
                {
                  icon: <Wind className="h-3.5 w-3.5" />,
                  label: "Phản xạ trả lời",
                  value: (behavioralSummary.avgResponseLatencyMs ?? 0) < 3000 ? 0.9
                       : (behavioralSummary.avgResponseLatencyMs ?? 0) < 7000 ? 0.6 : 0.25,
                  display: behavioralSummary.avgResponseLatencyMs
                    ? `${(behavioralSummary.avgResponseLatencyMs / 1000).toFixed(1)}s`
                    : "—",
                  tip: "Thời gian bắt đầu trả lời sau khi HR hỏi xong",
                },
                {
                  icon: <ChatTeardropDots className="h-3.5 w-3.5" />,
                  label: "Từ dè dặt (hedge)",
                  value: (behavioralSummary.totalHedgeWords ?? 0) === 0 ? 0.9
                       : (behavioralSummary.totalHedgeWords ?? 0) < 5 ? 0.65 : 0.3,
                  display: `${behavioralSummary.totalHedgeWords ?? 0} lần`,
                  tip: "Số lần dùng \"có lẽ\", \"hình như\", \"chưa chắc\"…",
                },
              ].map(({ icon, label, value, display, tip }) => {
                const c = behaviorScoreColor(value * 5);
                return (
                  <div key={label} className="flex items-center gap-3 rounded-lg border border-violet-100 bg-violet-50/30 px-3 py-2">
                    <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ${c.bg} ${c.ring} ${c.text}`}>
                      {icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-violet-900">{label}</p>
                      <p className="truncate text-[10px] text-violet-500">{tip}</p>
                    </div>
                    <div className="flex flex-col items-end gap-0.5">
                      <span className="text-sm font-bold text-violet-950">{display}</span>
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${c.bg} ${c.ring} ${c.text}`}>
                        {c.label}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Dominant emotion (Google Vision) */}
              {behavioralSummary.dominantEmotion && behavioralSummary.dominantEmotion !== "neutral" && (
                <div className="mt-1 flex items-center gap-2 rounded-lg border border-violet-100 bg-violet-50/30 px-3 py-2">
                  <Smile className="h-4 w-4 shrink-0 text-violet-500" />
                  <div className="flex-1">
                    <p className="text-xs font-semibold text-violet-900">Cảm xúc chủ đạo</p>
                    <p className="text-[10px] text-violet-500">Phân tích từ Google Cloud Vision</p>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-xs font-bold ring-1 ${
                    behavioralSummary.dominantEmotion === "joy"
                      ? "bg-lime-50 text-violet-900 ring-lime-200"
                      : behavioralSummary.dominantEmotion === "surprise"
                        ? "bg-amber-50 text-amber-800 ring-amber-200"
                        : "bg-orange-50 text-orange-800 ring-orange-200"
                  }`}>
                    {behavioralSummary.dominantEmotion === "joy" ? "Tự tin"
                     : behavioralSummary.dominantEmotion === "surprise" ? "Ngạc nhiên"
                     : behavioralSummary.dominantEmotion === "sorrow" ? "Lo lắng"
                     : "Căng thẳng"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Vocabulary diversity */}
          {(behavioralSummary.avgVocabularyDiversity ?? 0) > 0 && (
            <div className="border-t border-violet-100 bg-violet-50/30 px-5 py-3">
              <div className="flex items-center gap-4">
                <p className="text-xs font-semibold text-violet-700">Sự đa dạng từ vựng (TTR)</p>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-violet-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#6E35E8] to-[#8B4DFF] transition-all"
                    style={{ width: `${(behavioralSummary.avgVocabularyDiversity ?? 0) * 100}%` }}
                  />
                </div>
                <span className="text-xs font-bold tabular-nums text-violet-900">
                  {((behavioralSummary.avgVocabularyDiversity ?? 0) * 100).toFixed(0)}%
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                  behaviorScoreColor((behavioralSummary.avgVocabularyDiversity ?? 0) * 5).bg
                } ${behaviorScoreColor((behavioralSummary.avgVocabularyDiversity ?? 0) * 5).ring} ${
                  behaviorScoreColor((behavioralSummary.avgVocabularyDiversity ?? 0) * 5).text
                }`}>
                  {behaviorScoreColor((behavioralSummary.avgVocabularyDiversity ?? 0) * 5).label}
                </span>
              </div>
            </div>
          )}
        </div>
        </ScrollReveal>
      )}

      {/* Per-question feedback */}
      <div className="mb-6">
        <ScrollReveal>
        <h2 className="mb-4 text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-violet-950">
          {realFeedback ? "B." : ""} Phân tích từng câu hỏi
        </h2>
        </ScrollReveal>
        <div className="space-y-3">
          {/* ── Câu hỏi đã mở khóa ─── */}
          {visibleQuestions.map((item, i) => (
            <ScrollReveal key={i} delay={(i % 3) * 0.06}>
            <div className="overflow-hidden rounded-md border border-violet-200/80 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => setExpandedQ(expandedQ === i ? null : i)}
                className="flex w-full items-center justify-between p-5 text-left transition-colors hover:bg-violet-50/50"
              >
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8037f4] to-[#a66ff8]">
                    <span className="text-xs font-bold text-white">{i + 1}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate pr-4 text-sm font-medium leading-relaxed text-violet-950">{item.q}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      {renderStars(item.overall)}
                      <div className={`px-2 py-0.5 rounded-full text-xs font-semibold ${scoreBadge(item.overall).cls}`}>
                        {scoreBadge(item.overall).label}
                      </div>
                      {item.reviewedByModerator ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-lime-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">
                          <ShieldCheck className="h-3 w-3" aria-hidden /> Đã kiểm định · AI chấm {item.aiOverall.toFixed(1)}
                        </span>
                      ) : null}
                      {item.pending ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          <Hourglass className="h-3 w-3" aria-hidden /> Đang chờ kiểm định
                        </span>
                      ) : null}
                      {item.rubric ? <CompanyQuestionBadge companyName={item.rubric.companyName} /> : null}
                    </div>
                    {/* Preview cải thiện khi chưa mở rộng */}
                    {expandedQ !== i && item.improvements?.[0] && (
                      <p className="mt-1.5 flex items-start gap-1 text-xs text-violet-600 line-clamp-1">
                        <span className="shrink-0 text-orange-400 font-bold">→</span>
                        <span>{item.improvements[0]}</span>
                      </p>
                    )}
                  </div>
                </div>
                {expandedQ === i ? (
                  <CaretUp className="h-4 w-4 flex-shrink-0 text-violet-500" />
                ) : (
                  <CaretDown className="h-4 w-4 flex-shrink-0 text-violet-500" />
                )}
              </button>

              {expandedQ === i && (
                <div className="border-t border-violet-100 px-5 pb-5">
                  {/* HITL bước 7 (N-10): điểm moderator chấm lại / đang chờ kiểm định */}
                  {item.reviewedByModerator ? (
                    <div className="mt-4 rounded-md border border-lime-200 bg-lime-50/70 px-4 py-3">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-green-800">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                        Điểm đã được kiểm duyệt viên chấm lại: {item.overall.toFixed(1)}/5 (AI chấm {item.aiOverall.toFixed(1)}/5)
                      </p>
                      {item.moderatorNote ? (
                        <p className="mt-1 text-xs leading-relaxed text-green-900">{item.moderatorNote}</p>
                      ) : null}
                    </div>
                  ) : item.pending ? (
                    <div className="mt-4 rounded-md border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900">
                      <p className="flex items-center gap-1.5 font-bold">
                        <Hourglass className="h-3.5 w-3.5" aria-hidden /> Đang chờ kiểm định
                      </p>
                      <p className="mt-1">
                        {item.openReports.length > 0
                          ? "Bạn đã báo sai câu này. Kiểm duyệt viên sẽ xem lại và thông báo kết quả cho bạn."
                          : "AI chưa chấm đủ tiêu chí cho câu này nên điểm đang là tạm tính. Kiểm duyệt viên sẽ chấm lại."}
                      </p>
                    </div>
                  ) : null}

                  {/* Voice transcript */}
                  {transcripts[i] && transcripts[i].trim().length > 0 ? (
                    <div className="mb-4 mt-4 overflow-hidden rounded-md border border-violet-200/80">
                      <div className="flex items-center gap-2 border-b border-violet-100 bg-violet-50/60 px-4 py-2.5">
                        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-100">
                          <Microphone className="h-3 w-3 text-violet-600" />
                        </div>
                        <span className="text-xs font-semibold text-violet-800">
                          Câu trả lời của bạn, được ghi nhận từ giọng nói
                        </span>
                        <span className="ml-auto text-xs tabular-nums text-violet-500">
                          {transcripts[i].trim().split(/\s+/).filter(Boolean).length} từ
                        </span>
                      </div>
                      <div className="bg-white px-4 py-3">
                        <div className="flex items-start gap-2">
                          <Quotes className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
                          <p className="flex-1 text-sm leading-relaxed text-black">
                            {transcripts[i].trim()}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mb-4 mt-4 flex items-center gap-2.5 rounded-md border border-dashed border-violet-200 bg-violet-50/30 px-4 py-3">
                      <Microphone className="h-4 w-4 text-violet-400" />
                      <p className="text-xs text-violet-600">
                        {item.responseStatus === "no_response"
                          ? "Ứng viên không trả lời câu này."
                          : item.responseStatus === "skipped"
                            ? "Bạn đã bỏ qua câu này."
                            : "Chưa có ghi âm cho câu này, trả lời bằng giọng nói trong lần phỏng vấn tiếp theo để xem transcript tại đây."}
                      </p>
                    </div>
                  )}

                  {/* Behavioral data per question (if available) */}
                  {(() => {
                    const bq = behavioralPerQuestion.find((b) => b?.questionIndex === i);
                    const bd = bq?.behavioralData;
                    if (!bd) return null;
                    const emotion = bd.emotion ? emotionLabel(bd.emotion) : null;
                    return (
                      <div className="mb-4 mt-3 grid grid-cols-2 gap-2 rounded-lg border border-violet-100 bg-violet-50/30 p-3 sm:grid-cols-4">
                        {[
                          { label: "Phản xạ", value: bd.responseLatencyMs ? `${(bd.responseLatencyMs / 1000).toFixed(1)}s` : "—" },
                          { label: "Im lặng", value: `${((bd.silenceRatio ?? 0) * 100).toFixed(0)}%` },
                          { label: "Từ dè dặt", value: `${bd.hedgeWordCount ?? 0} lần` },
                          { label: "Eye contact", value: bd.eyeContactScore ? `${(bd.eyeContactScore * 100).toFixed(0)}%` : "—" },
                        ].map(({ label, value }) => (
                          <div key={label} className="flex flex-col gap-0.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-500">{label}</p>
                            <p className="text-sm font-bold text-violet-900">{value}</p>
                          </div>
                        ))}
                        {emotion && (
                          <div className="col-span-2 flex items-center gap-2 sm:col-span-4">
                            <Smile className="h-3.5 w-3.5 text-violet-400" />
                            <span className="text-[10px] text-violet-500">Cảm xúc (Vision AI):</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${emotion.cls}`}>{emotion.text}</span>
                            {!bd.emotion?.lightingOk && (
                              <span className="text-[10px] text-orange-600">· Ánh sáng kém</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Red flag phát hiện real-time trong lúc phỏng vấn (xem redFlagDetector.js) */}
                  {(() => {
                    const bq = behavioralPerQuestion.find((b) => b?.questionIndex === i);
                    const flags = bq?.redFlags ?? [];
                    if (flags.length === 0) return null;
                    // Khử trùng lặp theo categoryId, chỉ hiện mỗi loại 1 lần
                    const uniqueByCategory = Object.values(
                      flags.reduce((acc, f) => ({ ...acc, [f.categoryId]: f }), {})
                    );
                    return (
                      <div className="mb-4 mt-3 rounded-lg border border-red-200 bg-red-50/60 p-3.5">
                        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-red-800">
                          <Warning className="h-3.5 w-3.5 text-red-600" /> Cảnh báo red flag trong câu trả lời này
                        </h4>
                        <ul className="flex flex-col gap-1">
                          {uniqueByCategory.map((f) => (
                            <li key={f.categoryId} className="text-xs leading-relaxed text-red-700">
                              • {f.label}
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-[11px] leading-relaxed text-red-600/80">
                          Đây là những cụm từ dễ tạo ấn tượng không tốt với nhà tuyển dụng thật — hãy cân nhắc diễn đạt tích cực/khách quan hơn ở lần luyện tiếp theo.
                        </p>
                      </div>
                    );
                  })()}

                  {/* JB-14: điểm theo tiêu chí rubric của doanh nghiệp (chỉ câu doanh nghiệp) */}
                  <CompanyRubricPanel rubric={item.rubric} />

                  {/* ── Điểm mạnh & Cần cải thiện ── */}
                  <div className="mb-4 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-lime-200/80 bg-lime-50/60 p-3.5">
                      <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-green-800">
                        <Check className="h-3.5 w-3.5 text-green-600" /> Điểm mạnh
                      </h4>
                      <ul className="space-y-2">
                        {item.strengths.map((s, j) => (
                          <li key={j} className="flex items-start gap-2 text-xs leading-relaxed text-green-900">
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-green-200 text-[9px] font-bold text-green-700">{j + 1}</span>
                            {s}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg border border-orange-200/80 bg-orange-50/60 p-3.5">
                      <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-orange-800">
                        <Warning className="h-3.5 w-3.5 text-orange-500" /> Cần cải thiện
                      </h4>
                      <ul className="space-y-2">
                        {item.improvements.map((s, j) => (
                          <li key={j} className="flex items-start gap-2 text-xs leading-relaxed text-orange-900">
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-orange-200 text-[9px] font-bold text-orange-700">{j + 1}</span>
                            {s}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* ── Điểm số 4 chiều STAR (bản chốt manual không có → ẩn) ── */}
                  {hasStarScores(item) && <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {STAR_LABELS.map((key) => {
                      const sc = item.scores[key];
                      const barPct = `${(sc / 5) * 100}%`;
                      const barColor = sc >= 4 ? "bg-[#b5e636]" : sc >= 3 ? "bg-violet-400" : "bg-orange-400";
                      return (
                        <div key={key} className="rounded-md border border-violet-100 bg-violet-50/40 p-2.5">
                          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-violet-500">{key}</p>
                          <p className="mb-1.5 text-sm font-bold text-violet-950">{sc.toFixed(1)}<span className="text-xs font-normal text-violet-400">/5</span></p>
                          <div className="h-1.5 overflow-hidden rounded-full bg-violet-100">
                            <div className={`h-full rounded-full ${barColor}`} style={{ width: barPct }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>}

                  {/* ── Câu trả lời mẫu, Hero element ── */}
                  {item.suggestion && (
                    <div className="overflow-hidden rounded-xl border-2 border-violet-300/80 bg-gradient-to-br from-violet-50 to-white">
                      <div className="flex items-center gap-2.5 border-b border-violet-200/60 bg-violet-100/60 px-4 py-3">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#8037f4]">
                          <Lightbulb className="h-3.5 w-3.5 text-white" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-violet-950">{expertReviewed ? "Nhận xét của chuyên gia" : "Câu trả lời mẫu từ HR AI"}</p>
                          <p className="text-[10px] text-violet-500">
                            {expertReviewed ? "Góp ý riêng cho câu trả lời này" : "Học theo cấu trúc này, thay placeholder bằng kinh nghiệm thực của bạn"}
                          </p>
                        </div>
                      </div>
                      <div className="relative p-4">
                        <Quotes className="absolute left-3 top-3 h-5 w-5 text-violet-200" />
                        <p className="pl-7 text-sm leading-relaxed text-violet-900">{item.suggestion}</p>
                      </div>
                    </div>
                  )}

                  {/* Báo sai câu hỏi / điểm chấm → hàng đợi kiểm định của Platform Moderator */}
                  {sessionId ? (
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 text-xs text-violet-500">
                      {reportableTargets(item.openReports).length === 0 ? (
                        <span>Bạn đã báo sai cả câu hỏi và điểm chấm của câu này.</span>
                      ) : (
                        <>
                          <span>Câu hỏi hoặc điểm chấm có vấn đề?</span>
                          <button
                            type="button"
                            onClick={() => setReportingIdx(i)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-orange-200 bg-white px-3 py-1.5 font-semibold text-orange-700 transition-colors hover:bg-orange-50"
                          >
                            <Flag className="h-3.5 w-3.5" aria-hidden /> Báo sai
                          </button>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
            </ScrollReveal>
          ))}

          {/* ── Câu hỏi bị khóa (non-Pro) ─── */}
          {!isPro && allQuestions.slice(freeLimit).map((item, idx) => {
            const i = freeLimit + idx;
            return (
              <ScrollReveal key={`locked-${i}`} delay={(idx % 3) * 0.06}>
              <div
                key={`locked-${i}`}
                className="relative overflow-hidden rounded-md border border-violet-200/80 bg-white shadow-sm"
              >
                <div
                  className="flex items-center gap-4 p-5"
                  style={{ filter: "blur(2px)", userSelect: "none", pointerEvents: "none" }}
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-100">
                    <span className="text-xs font-bold text-violet-400">{i + 1}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate pr-4 text-sm font-medium leading-relaxed text-violet-400">{item.q}</p>
                    <div className="mt-2 flex items-center gap-2">
                      {[...Array(5)].map((_, si) => (
                        <Star key={si} className="h-3.5 w-3.5 fill-violet-100 text-violet-100" />
                      ))}
                      <span className="ml-1 text-xs text-violet-300">—</span>
                    </div>
                  </div>
                </div>

                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-white/92 px-6 backdrop-blur-sm">
                  <div className="flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-800">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-violet-600" {...IS} />
                    Câu hỏi {i + 1} · Chỉ dành cho gói Pro
                  </div>

                  <div className="text-center">
                    <p className="mb-1 text-sm font-semibold text-violet-950">Phân tích chi tiết bị khóa</p>
                    <p className="max-w-xs text-xs leading-relaxed text-violet-600">
                      Nâng cấp Pro để xem điểm số, điểm mạnh, điểm yếu và gợi ý cải thiện cho câu hỏi này.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate("/pricing")}
                    className={`flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-bold ${CTA_PURPLE}`}
                  >
                    <Lightning className="h-4 w-4 shrink-0" {...IS} />
                    Nâng cấp Pro để mở khóa
                  </button>
                </div>
              </div>
              </ScrollReveal>
            );
          })}
        </div>

        {/* ── Banner nâng cấp sau danh sách câu hỏi (non-Pro) ── */}
        {!isPro && (
          <ScrollReveal>
          <div className="mt-5 flex flex-col items-center gap-4 rounded-md border border-violet-200/80 bg-white [html[data-workspace-theme=light]_&]:bg-violet-50/50 p-5 sm:flex-row">
            <div className="flex-1 text-center sm:text-left">
              <p className="mb-1 text-sm font-bold text-violet-950">Mở khóa phân tích đầy đủ 5/5 câu hỏi</p>
              <p className="text-xs leading-relaxed text-violet-600">
                Nâng cấp gói Pro để xem toàn bộ phản hồi, điểm số chi tiết và gợi ý cải thiện cho tất cả câu hỏi trong buổi phỏng vấn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/pricing")}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-6 py-3 text-sm font-bold ${CTA_PURPLE}`}
            >
              <Lightning className="h-4 w-4 shrink-0" {...IS} />
              Nâng cấp ngay
            </button>
          </div>
          </ScrollReveal>
        )}
      </div>

      {/* ── Lộ trình cải thiện (chỉ khi có real feedback) ─── */}
      {realFeedback && (
        <ScrollReveal>
        <ActionStepsPanel
          avgScores={avgScores}
          worstQuestion={allQuestions.reduce((min, q) => q.overall < min.overall ? q : min, allQuestions[0])}
        />
        </ScrollReveal>
      )}

      {/* Action buttons */}
      <ScrollReveal>
      <div className="mb-6 rounded-md border border-violet-200/80 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="mb-3 text-sm font-bold text-violet-950">Tiếp tục luyện tập</h3>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate("/interview")}
            className={`flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-bold ${CTA_LIME}`}
          >
            <Microphone className="h-4 w-4 shrink-0" {...IS} />
            Phỏng vấn lại
          </button>

          <button
            type="button"
            onClick={() => navigate("/courses")}
            className="flex items-center gap-2 rounded-md border border-violet-200/80 bg-white px-5 py-2.5 text-sm font-semibold text-violet-700 shadow-sm transition-all hover:border-violet-300 hover:bg-violet-50"
          >
            <BookOpen className="h-4 w-4 shrink-0 text-violet-700" {...IS} />
            Khóa học
          </button>

          <button
            type="button"
            onClick={() => navigate("/mentors")}
            className="flex items-center gap-2 rounded-md border border-violet-200/80 bg-white px-5 py-2.5 text-sm font-semibold text-violet-700 shadow-sm transition-all hover:border-violet-300 hover:bg-violet-50"
          >
            <Calendar className="h-4 w-4 shrink-0 text-violet-700" {...IS} />
            Tìm mentor
            <span className="shrink-0 rounded-full border border-lime-200/80 bg-lime-50 px-2 py-0.5 text-[10px] font-bold text-violet-900">
              Cải thiện 3×
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/")}
            className="flex items-center gap-2 rounded-md border border-violet-200/80 bg-white px-5 py-2.5 text-sm font-medium text-violet-700 shadow-sm transition-all hover:bg-violet-50"
          >
            <SquaresFour className="h-4 w-4 shrink-0 text-violet-600" {...IS} />
            Trang chủ
          </button>
        </div>
      </div>
      </ScrollReveal>

      <ScrollReveal>
      <div className="mb-8">
        <CourseRecommendations
          tags={["star-method", "behavioral-interview", "interview-skills"]}
          title="Khóa học giúp bạn cải thiện điểm yếu"
          subtitle="Được chọn lọc dựa trên điểm yếu AI phát hiện trong buổi phỏng vấn của bạn"
          variant="banner"
          maxCourses={3}
          weakAreas={weakAreas}
          weakScores={weakScores}
          overallScore={overallAvg > 0 ? overallAvg : undefined}
          totalFillers={totalFillers}
          avgWpm={avgWpm}
          avgWordCount={avgWordCount}
          behavioralSummary={behavioralSummary}
          position={sessionMeta.position || "Phỏng vấn AI"}
        />
      </div>
      </ScrollReveal>
        </div>
      </div>
      {reportingIdx !== null && allQuestions[reportingIdx] ? (
        <ReportAiResultDialog
          open
          onOpenChange={(open) => { if (!open) setReportingIdx(null); }}
          sessionId={sessionId}
          questionIndex={allQuestions[reportingIdx].questionIndex}
          questionText={allQuestions[reportingIdx].q}
          targets={reportableTargets(allQuestions[reportingIdx].openReports)}
          onReported={(targetType) => markReported(reportingIdx, targetType)}
        />
      ) : null}
    </MentorPageShell>
  );
}