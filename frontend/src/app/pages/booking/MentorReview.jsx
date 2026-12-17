import React, { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router";
import { AlertCircle, Check, ChevronRight, Loader2, Star } from "lucide-react";
import { toastApiError, tryApi } from "../../utils/shared/apiToast.js";
import { isLoggedIn } from "../../utils/auth/auth.js";
import { submitReview } from "../../api/reviewsApi.js";
import { fetchBookingById } from "../../api/bookingsApi.js";
import { apiBookingToLocal } from "../../utils/booking/bookingMappers.js";

function isMongoObjectId(value) {
  return typeof value === "string" && /^[a-f\d]{24}$/i.test(value.trim());
}

const HIGHLIGHT_OPTIONS = [
  "Câu hỏi thực tế & chuyên sâu",
  "Feedback rõ ràng, dễ hiểu",
  "Chia sẻ kinh nghiệm insider",
  "Phong thái chuyên nghiệp",
  "Đúng giờ, chuẩn bị kỹ",
  "Gợi ý cải thiện cụ thể",
  "Kiến thức kỹ thuật sâu",
  "Trả lời tận tâm"
];

const OVERALL_LABELS = ["", "Chưa hài lòng", "Tạm ổn", "Khá tốt", "Tốt lắm!", "Xuất sắc!"];
const COMMENT_MAX = 2000;

const PANEL = "rounded-[20px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl sm:p-6";
const PRIMARY_BTN =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[#b8ff78] bg-[#93f72b] px-6 text-base font-black text-[#131f00] transition-colors hover:bg-[#a8ff4e] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b]";
const SECONDARY_BTN =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 text-sm font-bold text-white transition-colors hover:border-violet-400/60 hover:bg-white/10";

/** Avatar mentor: ảnh nếu tải được, ngược lại chữ cái đầu trên nền tím thương hiệu. */
function MentorAvatar({ src, name }) {
  const [broken, setBroken] = useState(false);
  const initial = (name || "M").trim().charAt(0).toUpperCase();
  if (!src || broken) {
    return (
      <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-full bg-[#8037f4] text-2xl font-black text-white">
        {initial}
      </span>
    );
  }
  return <img src={src} alt="" onError={() => setBroken(true)} className="size-16 shrink-0 rounded-full border border-white/10 object-cover" />;
}

/** Khung trạng thái giữa trang (đang tải / chưa đánh giá được / đã đánh giá / không tìm thấy). */
function StateBox({ icon, tone = "neutral", title, children, action }) {
  const tones = {
    neutral: "border-white/15 bg-white/5 text-slate-300",
    warn: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    ok: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  };
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center p-6 text-center">
      <span className={`mb-5 flex size-14 items-center justify-center rounded-full border ${tones[tone]}`}>{icon}</span>
      <h1 className="font-headline text-2xl font-black text-white">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function MentorReview() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  
  // Use initialRating from navigation state if available
  const [overallRating, setOverallRating] = useState(location.state?.initialRating || 0);
  const [highlights, setHighlights] = useState([]);
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);

  useEffect(() => {
    const loadSession = async () => {
      setLoading(true);
      setLoadError("");
      setSession(null);
      if (!isLoggedIn()) {
        setLoadError("Vui lòng đăng nhập để đánh giá buổi phỏng vấn.");
        setLoading(false);
        return;
      }
      if (!isMongoObjectId(sessionId)) {
        setLoadError("Mã buổi hẹn không hợp lệ.");
        setLoading(false);
        return;
      }
      const res = await tryApi(() => fetchBookingById(sessionId), {
        fallback: "Không tải được buổi hẹn.",
        silent: true,
      });
      if (res.success && res.booking) {
        setSession(apiBookingToLocal(res.booking));
      } else {
        const msg = res.error || "Không tải được buổi hẹn.";
        setLoadError(msg);
        toastApiError(msg);
      }
      setLoading(false);
    };
    loadSession();
  }, [sessionId]);

  const canSubmit = overallRating > 0;

  const handleSubmit = async () => {
    if (!canSubmit || !session) return;
    setSubmitting(true);
    const res = await tryApi(
      () =>
        submitReview({
          targetType: "mentor",
          targetId: session.mentorId,
          bookingId: session.backendId || session.sessionId,
          rating: overallRating,
          comment: text,
          tags: highlights,
        }),
      { fallback: "Không thể gửi đánh giá.", successMessage: "Cảm ơn bạn đã gửi đánh giá!" },
    );
    setSubmitting(false);
    if (res.success) setSubmitted(true);
  };
  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3" role="status">
        <Loader2 className="size-8 animate-spin text-[#c4b5fd]" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-400">Đang tải thông tin buổi hẹn…</p>
      </div>
    );
  }

  const sessionLink = session ? `/session/${session.backendId || session.sessionId}` : "/";

  if (session && session.status !== "done") {
    return (
      <StateBox
        tone="warn"
        icon={<AlertCircle className="size-6" aria-hidden="true" />}
        title="Chưa thể đánh giá"
        action={<button type="button" data-button-surface="none" className={SECONDARY_BTN} onClick={() => navigate(sessionLink)}>Về chi tiết buổi hẹn</button>}
      >
        Chỉ đánh giá được sau khi buổi hẹn đã hoàn thành.
      </StateBox>
    );
  }

  if (session?.isReviewed) {
    return (
      <StateBox
        tone="ok"
        icon={<Check className="size-6" aria-hidden="true" />}
        title="Bạn đã đánh giá buổi này"
        action={<button type="button" data-button-surface="none" className={SECONDARY_BTN} onClick={() => navigate(sessionLink)}>Xem buổi hẹn</button>}
      >
        Cảm ơn phản hồi của bạn cho mentor {session.mentorName}.
      </StateBox>
    );
  }

  if (!session) {
    return (
      <StateBox
        icon={<AlertCircle className="size-6" aria-hidden="true" />}
        title="Không tìm thấy buổi hẹn"
        action={
          <button type="button" data-button-surface="none" className={SECONDARY_BTN} onClick={() => navigate(isLoggedIn() ? "/" : "/login")}>
            {isLoggedIn() ? "Về trang chủ" : "Đăng nhập"}
          </button>
        }
      >
        {loadError || "Buổi hẹn này không tồn tại hoặc bạn không có quyền xem."}
      </StateBox>
    );
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <section className={`${PANEL} text-center`}>
          <span className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
            <Check className="size-6" aria-hidden="true" />
          </span>
          <h1 className="font-headline text-2xl font-black text-white sm:text-3xl">Đã gửi đánh giá</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-300">
            Cảm ơn bạn. Nhận xét của bạn giúp {session.mentorName} cải thiện buổi hẹn sau và giúp ứng viên khác chọn mentor.
          </p>
          <div className="mt-6 flex items-center justify-center gap-1.5" aria-label={`${overallRating} trên 5 sao`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Star key={i} aria-hidden="true" className={`size-7 ${i <= overallRating ? "fill-amber-400 text-amber-400" : "text-slate-600"}`} />
            ))}
          </div>
          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
            <button type="button" data-button-surface="none" className={SECONDARY_BTN} onClick={() => navigate(sessionLink)}>Xem buổi hẹn</button>
            <button type="button" data-button-surface="none" className={`${PRIMARY_BTN} h-10 w-auto px-5 text-sm`} onClick={() => navigate("/my-bookings")}>
              Về lịch hẹn của tôi
            </button>
          </div>
        </section>
      </div>
    );
  }

  const shownRating = hoverRating || overallRating;

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8 sm:py-10">
      {/* Mentor và buổi hẹn */}
      <section className={PANEL}>
        <div className="flex items-center gap-4">
          <MentorAvatar src={session.mentorAvatar} name={session.mentorName} />
          <div className="min-w-0">
            <p className="text-xs font-black uppercase tracking-wider text-[#c4b5fd]">Đánh giá mentor</p>
            <h1 className="mt-1 truncate font-headline text-2xl font-black text-white sm:text-3xl">{session.mentorName}</h1>
            <p className="mt-1 text-xs font-semibold text-slate-400 tabular-nums">{session.date} · {session.time}</p>
          </div>
        </div>
      </section>

      {/* Số sao */}
      <section className={`${PANEL} text-center`} aria-labelledby="review-rating-title">
        <h2 id="review-rating-title" className="text-lg font-black text-white sm:text-xl">Trải nghiệm của bạn thế nào?</h2>
        <div
          className="mt-5 flex items-center justify-center gap-1 sm:gap-2"
          role="radiogroup"
          aria-label="Số sao"
          onMouseLeave={() => setHoverRating(0)}
        >
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              data-button-surface="none"
              role="radio"
              aria-checked={overallRating === i}
              aria-label={`${i} sao: ${OVERALL_LABELS[i]}`}
              onMouseEnter={() => setHoverRating(i)}
              onFocus={() => setHoverRating(i)}
              onBlur={() => setHoverRating(0)}
              onClick={() => setOverallRating(i)}
              className="rounded-full p-1.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b]"
            >
              <Star
                aria-hidden="true"
                className={`size-10 sm:size-11 ${i <= shownRating ? "fill-amber-400 text-amber-400" : "text-slate-600"}`}
              />
            </button>
          ))}
        </div>
        <p className="mt-3 h-5 text-sm font-bold text-[#c4b5fd]" aria-live="polite">
          {shownRating ? OVERALL_LABELS[shownRating] : "Chọn số sao"}
        </p>
      </section>

      {/* Điểm nổi bật */}
      <section className={PANEL} aria-labelledby="review-highlights-title">
        <h2 id="review-highlights-title" className="text-xs font-black uppercase tracking-wider text-slate-500">Điểm nổi bật</h2>
        <p className="mt-1 text-xs font-semibold text-slate-400">Chọn những điều bạn thấy đúng (tùy chọn).</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {HIGHLIGHT_OPTIONS.map((opt) => {
            const isSelected = highlights.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                data-button-surface="none"
                aria-pressed={isSelected}
                onClick={() => setHighlights((prev) => (isSelected ? prev.filter((h) => h !== opt) : [...prev, opt]))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b] ${
                  isSelected
                    ? "border-[#93f72b] bg-[#93f72b]/10 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#6d28d9] [html[data-workspace-theme=light]_&]:bg-[#efe9fc]"
                    : "border-white/15 bg-white/5 text-slate-300 hover:border-violet-400/60 hover:bg-white/10"
                }`}
              >
                {isSelected && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                {opt}
              </button>
            );
          })}
        </div>
      </section>

      {/* Nhận xét */}
      <section className={PANEL}>
        <label htmlFor="review-comment" className="text-xs font-black uppercase tracking-wider text-slate-500">Nhận xét chi tiết</label>
        <textarea
          id="review-comment"
          value={text}
          maxLength={COMMENT_MAX}
          rows={5}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Ví dụ: Buổi hẹn với ${session.mentorName} rất bổ ích, mentor đặt câu hỏi sát thực tế và góp ý rõ ràng…`}
          className="mt-3 w-full resize-y rounded-[12px] border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400/60 focus:outline-none"
        />
        <p className="mt-1 text-right text-xs font-semibold text-slate-400 tabular-nums">{text.length} / {COMMENT_MAX} ký tự</p>
      </section>

      <div className="space-y-2 pt-1">
        <button
          type="button"
          data-button-surface="none"
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
          title={!canSubmit ? "Chọn số sao để gửi đánh giá" : undefined}
          className={PRIMARY_BTN}
        >
          {submitting ? <><Loader2 className="size-5 animate-spin" aria-hidden="true" />Đang gửi…</> : <>Gửi đánh giá <ChevronRight className="size-5" aria-hidden="true" /></>}
        </button>
        <p className="text-center text-xs font-semibold text-slate-400">Chỉ mất khoảng 1 phút.</p>
      </div>
    </div>
  );
}
