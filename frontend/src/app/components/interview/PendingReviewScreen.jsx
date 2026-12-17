import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, BookOpen, Check, FileText, GraduationCap, Hourglass, Sparkles } from "lucide-react";

const IS = { strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" };
const EASE = [0.22, 1, 0.36, 1];

const PENDING_STEPS = [
  { state: "done",    title: "Hoàn thành buổi phỏng vấn", desc: "Toàn bộ câu trả lời đã được ghi nhận." },
  { state: "current", title: "Chuyên gia đang xem lại",   desc: "Thường xong trong vòng 24 giờ." },
  { state: "next",    title: "Nhận kết quả chi tiết",     desc: "Bạn sẽ nhận thông báo, bấm vào là xem được điểm và gợi ý cho từng câu." },
];

function readySteps(reviewedDate) {
  return [
    { state: "done",  title: "Hoàn thành buổi phỏng vấn", desc: "Toàn bộ câu trả lời đã được ghi nhận." },
    { state: "done",  title: "Chuyên gia đã xem lại",     desc: reviewedDate ? `Đã chốt kết quả ngày ${reviewedDate}.` : "Đã chốt kết quả cho từng câu." },
    { state: "ready", title: "Đã có kết quả",             desc: "Điểm, nhận xét của chuyên gia và gợi ý cho từng câu đã sẵn sàng." },
  ];
}

const SUGGESTIONS = [
  { to: "/cv-analysis", icon: FileText,      title: "Phân tích CV", desc: "Xem CV đã khớp vị trí chưa" },
  { to: "/courses",     icon: BookOpen,      title: "Học thêm",     desc: "Khóa học kỹ năng phỏng vấn" },
  { to: "/mentors",     icon: GraduationCap, title: "Hỏi mentor",   desc: "Luyện 1:1 với người trong nghề" },
];

/** Mốc thời gian (giây) để từng phần lần lượt xuất hiện. */
const T = {
  card: 0,
  icon: 0.15,
  title: 0.35,
  desc: 0.45,
  chips: 0.55,
  steps: 0.8,
  stepGap: 0.35,
  get tips() { return this.steps + 3 * this.stepGap + 0.1; },
  tipGap: 0.1,
  get actions() { return this.tips + SUGGESTIONS.length * this.tipGap + 0.15; },
  get readyActions() { return this.steps + 3 * this.stepGap + 0.2; },
};

/**
 * IV-11: tiến trình chấm buổi phỏng vấn theo kịch bản, cho ứng viên.
 * - `ready = false`: đang chờ chuyên gia chốt kết quả (kèm gợi ý việc làm trong lúc chờ).
 * - `ready = true`: chuyên gia đã chốt, cả 3 bước xong, bước cuối có nút "Xem ngay" (`onViewResult`).
 * Các phần xuất hiện lần lượt; tắt hiệu ứng khi người dùng bật "giảm chuyển động".
 */
export function PendingReviewScreen({
  position = "",
  durationMinutes = 0,
  onNavigate,
  ready = false,
  reviewedDate = "",
  onViewResult,
}) {
  const reduce = useReducedMotion();
  const STEPS = ready ? readySteps(reviewedDate) : PENDING_STEPS;

  const fadeUp = (delay, y = 12) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, ease: EASE, delay },
        };

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-2xl flex-col justify-center py-6">
      <motion.div
        {...(reduce
          ? {}
          : {
              initial: { opacity: 0, y: 16, scale: 0.98 },
              animate: { opacity: 1, y: 0, scale: 1 },
              transition: { duration: 0.5, ease: EASE, delay: T.card },
            })}
        className="rounded-[20px] border border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] bg-[#18113c]/80 p-5 backdrop-blur-xl sm:p-6 [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm"
      >
        <div className="flex flex-col items-center text-center">
          <motion.div
            {...(reduce
              ? {}
              : {
                  initial: { opacity: 0, scale: 0.4 },
                  animate: { opacity: 1, scale: 1 },
                  transition: { type: "spring", stiffness: 320, damping: 18, delay: T.icon },
                })}
            className={`flex h-14 w-14 items-center justify-center rounded-full ${
              ready ? "bg-[#93f72b] ring-1 ring-[#7fd925]" : "bg-emerald-400/15 [html[data-workspace-theme=light]_&]:bg-emerald-50 ring-1 ring-emerald-400/40 [html[data-workspace-theme=light]_&]:ring-emerald-200"
            }`}
          >
            {ready ? (
              <Sparkles className="h-7 w-7 text-[#131f00]" aria-hidden {...IS} />
            ) : (
              <Check className="h-7 w-7 text-emerald-300 [html[data-workspace-theme=light]_&]:text-emerald-700" aria-hidden {...IS} />
            )}
          </motion.div>
          <motion.h1
            {...fadeUp(T.title)}
            className="mt-4 font-headline text-2xl font-black text-white [html[data-workspace-theme=light]_&]:text-[#23252f] sm:text-3xl"
          >
            {ready ? "Đã có kết quả phỏng vấn" : "Bạn đã hoàn thành buổi phỏng vấn"}
          </motion.h1>
          <motion.p {...fadeUp(T.desc)} className="mt-2 max-w-md text-sm leading-relaxed text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
            {ready
              ? "Chuyên gia đã xem lại từng câu trả lời và chốt kết quả cho bạn. Xem ngay để biết điểm mạnh và những chỗ cần luyện thêm."
              : "Câu trả lời của bạn đã được lưu an toàn. Một chuyên gia đang xem lại để kết quả công bằng và chính xác hơn, nên bạn không cần ở lại trang này."}
          </motion.p>
          {(position || durationMinutes > 0) && (
            <motion.div {...fadeUp(T.chips, 8)} className="mt-3 flex flex-wrap justify-center gap-2">
              {position && (
                <span className="inline-flex items-center rounded-full border border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] bg-[#8037f4]/20 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] px-2.5 py-0.5 text-[11px] font-bold text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
                  {position}
                </span>
              )}
              {durationMinutes > 0 && (
                <span className="inline-flex items-center rounded-full border border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] bg-white/[0.05] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                  {durationMinutes} phút
                </span>
              )}
            </motion.div>
          )}
        </div>

        <ol className="mt-6 space-y-3" aria-label="Tiến trình đánh giá">
          {STEPS.map((step, i) => {
            const delay = T.steps + i * T.stepGap;
            return (
              <li key={step.title} className="relative flex gap-3">
                {i < STEPS.length - 1 && (
                  <motion.span
                    aria-hidden
                    {...(reduce
                      ? {}
                      : {
                          initial: { scaleY: 0 },
                          animate: { scaleY: 1 },
                          transition: { duration: 0.35, ease: "easeOut", delay: delay + 0.2 },
                        })}
                    style={{ originY: 0 }}
                    className="absolute left-4 top-9 h-[calc(100%-24px)] w-px bg-white/15 [html[data-workspace-theme=light]_&]:bg-[#ddd3f5]"
                  />
                )}
                <motion.span
                  aria-hidden
                  {...(reduce
                    ? {}
                    : {
                        initial: { opacity: 0, scale: 0.5 },
                        animate: { opacity: 1, scale: 1 },
                        transition: { type: "spring", stiffness: 380, damping: 20, delay },
                      })}
                  className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    step.state === "done"
                      ? "bg-emerald-400/15 [html[data-workspace-theme=light]_&]:bg-emerald-50 text-emerald-300 [html[data-workspace-theme=light]_&]:text-emerald-700 ring-1 ring-emerald-400/40 [html[data-workspace-theme=light]_&]:ring-emerald-200"
                      : step.state === "ready"
                        ? "bg-[#93f72b] text-[#131f00] ring-1 ring-[#7fd925]"
                        : step.state === "current"
                        ? "bg-[#8037f4]/20 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#6d28d9] ring-1 ring-[#c4b5fd]/40 [html[data-workspace-theme=light]_&]:ring-[#6d28d9]/40"
                        : "bg-white/[0.05] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772] ring-1 ring-white/15 [html[data-workspace-theme=light]_&]:ring-[#ddd3f5]"
                  }`}
                >
                  {step.state === "done" ? (
                    <Check className="h-4 w-4" {...IS} />
                  ) : step.state === "ready" ? (
                    <Sparkles className="h-4 w-4" {...IS} />
                  ) : step.state === "current" ? (
                    <Hourglass className={`h-4 w-4 ${reduce ? "" : "animate-pulse"}`} {...IS} />
                  ) : (
                    <span className="text-xs font-bold tabular-nums">{i + 1}</span>
                  )}
                </motion.span>
                <motion.div
                  {...(reduce
                    ? {}
                    : {
                        initial: { opacity: 0, x: -16 },
                        animate: { opacity: 1, x: 0 },
                        transition: { duration: 0.4, ease: EASE, delay: delay + 0.05 },
                      })}
                  className="min-w-0 flex-1 pb-1 pt-1"
                >
                  <p className="inline-flex items-center gap-2 text-sm font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
                    {step.title}
                    {step.state === "current" && (
                      <span className="rounded-full border border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] bg-[#8037f4]/20 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] px-2 py-0.5 text-[11px] font-bold text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
                        Đang diễn ra
                      </span>
                    )}
                    {step.state === "ready" && (
                      <span className="rounded-full border border-emerald-400/40 [html[data-workspace-theme=light]_&]:border-emerald-200 bg-emerald-400/15 [html[data-workspace-theme=light]_&]:bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-300 [html[data-workspace-theme=light]_&]:text-emerald-700">
                        Mới
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">{step.desc}</p>
                  {step.state === "ready" && (
                    <button
                      type="button"
                      data-button-surface="none"
                      onClick={onViewResult}
                      className="mt-2 inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-[#8037f4] px-3 text-xs font-bold text-white transition-colors hover:bg-[#6d28d9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d28d9]"
                    >
                      Xem ngay
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden {...IS} />
                    </button>
                  )}
                </motion.div>
              </li>
            );
          })}
        </ol>

        {!ready && (
        <div className="mt-6 border-t border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] pt-5">
          <motion.p
            {...fadeUp(T.tips, 8)}
            className="mb-3 text-xs font-black uppercase tracking-wider text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]"
          >
            Trong lúc chờ, bạn có thể
          </motion.p>
          <div className="grid gap-3 sm:grid-cols-3">
            {SUGGESTIONS.map(({ to, icon: Icon, title, desc }, i) => (
              <motion.button
                key={to}
                type="button"
                data-button-surface="none"
                onClick={() => onNavigate(to)}
                {...fadeUp(T.tips + 0.05 + i * T.tipGap)}
                className="flex items-start gap-3 rounded-[12px] border border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] bg-white/[0.05] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] p-3 text-left transition-colors hover:border-[#c4b5fd]/50 [html[data-workspace-theme=light]_&]:hover:border-[#6d28d9]/40 hover:bg-white/10 [html[data-workspace-theme=light]_&]:hover:bg-[#efe9fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d28d9]"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#8037f4]" aria-hidden {...IS} />
                <span>
                  <span className="block text-sm font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">{title}</span>
                  <span className="mt-0.5 block text-xs font-semibold text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">{desc}</span>
                </span>
              </motion.button>
            ))}
          </div>
        </div>
        )}

        {ready ? (
          <motion.div
            {...fadeUp(T.readyActions, 8)}
            className="mt-6 flex flex-col-reverse gap-3 border-t border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] pt-5 sm:flex-row sm:justify-end"
          >
            <button
              type="button"
              data-button-surface="none"
              onClick={() => onNavigate("/dashboard")}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] bg-white/5 [html[data-workspace-theme=light]_&]:bg-white px-5 text-sm font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f] transition-colors hover:bg-white/10 [html[data-workspace-theme=light]_&]:hover:bg-[#efe9fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d28d9]"
            >
              Về trang tổng quan
            </button>
            <button
              type="button"
              data-button-surface="none"
              onClick={onViewResult}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[#7fd925] bg-[#93f72b] px-5 text-sm font-bold text-[#131f00] transition-colors hover:bg-[#a8ff4e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d28d9]"
            >
              Xem kết quả ngay
              <ArrowRight className="h-4 w-4" aria-hidden {...IS} />
            </button>
          </motion.div>
        ) : (
        <motion.div
          {...fadeUp(T.actions, 8)}
          className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"
        >
          <button
            type="button"
            data-button-surface="none"
            onClick={() => onNavigate("/interview")}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-white/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] bg-white/5 [html[data-workspace-theme=light]_&]:bg-white px-5 text-sm font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f] transition-colors hover:bg-white/10 [html[data-workspace-theme=light]_&]:hover:bg-[#efe9fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d28d9]"
          >
            Phỏng vấn buổi khác
          </button>
          <button
            type="button"
            data-button-surface="none"
            onClick={() => onNavigate("/dashboard")}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[#7fd925] bg-[#93f72b] px-5 text-sm font-bold text-[#131f00] transition-colors hover:bg-[#a8ff4e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d28d9]"
          >
            Về trang tổng quan
          </button>
        </motion.div>
        )}
      </motion.div>
    </div>
  );
}
