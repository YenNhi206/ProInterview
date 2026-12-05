import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Layers,
  RefreshCw,
  Route,
  UserCheck,
  Wallet,
} from "lucide-react";
import { listLearningPaths } from "../../api/learningPathsApi.js";
import {
  CANDIDATE_NEXT_STEP,
  CANDIDATE_PATH_STATUS,
  CANDIDATE_PATH_TABS,
  countByTab,
  filterByTab,
  pathProgress,
} from "../../utils/learningPath/candidateLearningPaths.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { CUSTOMER_SHELL_GUTTER, CUSTOMER_SHELL_MAX } from "../../components/layout/customerShellLayout";
import {
  CUSTOMER_PAGE_TITLE_ACCENT,
  CUSTOMER_PAGE_TITLE_BASE,
  CUSTOMER_PAGE_TITLE_CLASS,
} from "../../components/layout/CustomerPageHeader";
import { AccountReveal } from "../../components/account/AccountMotion";

const date = (value) => (value ? new Date(value).toLocaleDateString("vi-VN") : "");

const STATUS_BADGE_CLASS = {
  proposed:
    "border-violet-400/30 bg-violet-400/10 text-violet-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]",
  revision_requested:
    "border-amber-400/30 bg-amber-400/10 text-amber-300 [html[data-workspace-theme=light]_&]:border-amber-200 [html[data-workspace-theme=light]_&]:bg-amber-50 [html[data-workspace-theme=light]_&]:text-amber-800",
  pending_payment:
    "border-amber-400/30 bg-amber-400/10 text-amber-300 [html[data-workspace-theme=light]_&]:border-amber-200 [html[data-workspace-theme=light]_&]:bg-amber-50 [html[data-workspace-theme=light]_&]:text-amber-800",
  active:
    "border-emerald-400/30 bg-emerald-400/10 text-emerald-300 [html[data-workspace-theme=light]_&]:border-emerald-200 [html[data-workspace-theme=light]_&]:bg-emerald-50 [html[data-workspace-theme=light]_&]:text-emerald-700",
  completed:
    "border-emerald-400/30 bg-emerald-400/10 text-emerald-300 [html[data-workspace-theme=light]_&]:border-emerald-200 [html[data-workspace-theme=light]_&]:bg-emerald-50 [html[data-workspace-theme=light]_&]:text-emerald-700",
  cancelled:
    "border-white/15 bg-white/5 text-slate-300 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#5b5772]",
};

const SECONDARY_BTN_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-white transition-all hover:border-violet-400/60 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#23252f] [html[data-workspace-theme=light]_&]:hover:bg-[#efe9fc]";

const PRIMARY_LIME_BTN_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#b8ff78] bg-[#93f72b] px-5 text-sm font-bold text-[#131f00] transition-all hover:bg-[#a8ff4e] disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-[#7fd925]";

function pathActionLabel(status) {
  if (status === "proposed") return "Xem và phản hồi lộ trình";
  if (status === "pending_payment") return "Thanh toán trọn gói";
  if (status === "active") return "Vào lộ trình, đặt lịch buổi học";
  return "Xem chi tiết lộ trình";
}

function LearningPathSkeleton() {
  return (
    <div className="rounded-[16px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white">
      <div className="flex items-center justify-between gap-3">
        <div className="h-5 w-24 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
        <div className="h-3.5 w-28 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-5 w-3/4 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
        <div className="h-3.5 w-1/2 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
      </div>
      <div className="mt-4 h-12 w-full animate-pulse rounded-[12px] bg-white/5 [html[data-workspace-theme=light]_&]:bg-[#f6f3fc]" />
    </div>
  );
}

/**
 * LP-18: ứng viên xem các lộ trình mentor đã gửi cho mình (backend không trả bản nháp).
 * Bấm vào thẻ để sang `/learning-paths/:id` (LP-19): chấp nhận / yêu cầu sửa, thanh toán, đặt lịch từng buổi.
 */
export function LearningPaths() {
  const [paths, setPaths] = useState([]);
  const [tab, setTab] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    listLearningPaths()
      .then((body) => active && setPaths(body.learningPaths || []))
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [reload]);

  const counts = useMemo(() => countByTab(paths), [paths]);
  const visible = useMemo(() => filterByTab(paths, tab), [paths, tab]);

  function handleTabKeyDown(event, index) {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % CANDIDATE_PATH_TABS.length;
    if (event.key === "ArrowLeft") next = (index - 1 + CANDIDATE_PATH_TABS.length) % CANDIDATE_PATH_TABS.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = CANDIDATE_PATH_TABS.length - 1;
    if (next == null) return;
    event.preventDefault();
    setTab(CANDIDATE_PATH_TABS[next].key);
    event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
  }

  return (
    <div className="w-full bg-transparent text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
      <div className={`${CUSTOMER_SHELL_GUTTER} pb-20 pt-8 sm:pt-12`}>
        <div className={`${CUSTOMER_SHELL_MAX} space-y-6`}>
          <motion.header
            className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          >
            <div>
              <h1 className={`font-headline ${CUSTOMER_PAGE_TITLE_CLASS}`}>
                <span className={CUSTOMER_PAGE_TITLE_BASE}>Lộ trình học</span>{" "}
                <span className={CUSTOMER_PAGE_TITLE_ACCENT}>của tôi</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                Lộ trình nhiều buổi mentor soạn riêng sau buổi đánh giá 0đ. Chấp nhận, thanh toán trọn gói rồi học lần lượt từng buổi.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
              {paths.length > 0 ? (
                <Link to="/mentor-requests" className={SECONDARY_BTN_CLASS}>
                  <span>Yêu cầu mentor</span>
                  <ArrowUpRight size={14} aria-hidden />
                </Link>
              ) : null}
              <button
                type="button"
                data-button-surface="none"
                disabled={loading}
                onClick={() => setReload((v) => v + 1)}
                aria-label="Làm mới lộ trình học"
                title="Làm mới"
                className="pi-refresh-icon-btn group"
              >
                <RefreshCw size={17} strokeWidth={1.85} className={`transition-transform duration-500 ${loading ? "animate-spin" : "group-hover:rotate-180"}`} aria-hidden="true" />
              </button>
            </div>
          </motion.header>

          {error ? (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-300 [html[data-workspace-theme=light]_&]:border-red-200 [html[data-workspace-theme=light]_&]:bg-red-50 [html[data-workspace-theme=light]_&]:text-red-700"
              role="alert"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle size={18} className="shrink-0" aria-hidden />
                <span className="font-medium">{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setReload((v) => v + 1)}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-red-400/40 px-3 text-xs font-bold transition-colors hover:bg-red-500/15 [html[data-workspace-theme=light]_&]:border-red-200 [html[data-workspace-theme=light]_&]:hover:bg-red-100"
              >
                <RefreshCw size={13} aria-hidden />
                Tải lại
              </button>
            </div>
          ) : null}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2" role="status">
              <span className="sr-only">Đang tải lộ trình…</span>
              {[0, 1, 2, 3].map((item) => (
                <LearningPathSkeleton key={item} />
              ))}
            </div>
          ) : !error && paths.length === 0 ? (
            <div className="rounded-[20px] border border-white/10 bg-[#18113c]/80 p-8 text-center backdrop-blur-xl sm:p-12 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-violet-400/30 bg-violet-400/10 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#8037f4]">
                <Route size={30} strokeWidth={1.6} aria-hidden />
              </div>
              <h2 className="font-headline text-lg font-bold text-white sm:text-xl [html[data-workspace-theme=light]_&]:text-[#23252f]">
                Bạn chưa có lộ trình nào
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                Gửi yêu cầu mentor, chọn mentor phù hợp và học buổi đánh giá 0đ. Mentor sẽ gửi lộ trình cho bạn tại đây.
              </p>
              <Link to="/mentor-requests" className={`${PRIMARY_LIME_BTN_CLASS} mt-6`}>
                <span>Gửi yêu cầu mentor</span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          ) : !error ? (
            <>
              <div
                className="relative inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-white/15 bg-gradient-to-b from-[#1c183d]/85 via-[#14122e]/90 to-[#0e0c24]/95 p-1 shadow-[0_8px_32px_rgba(5,3,20,0.5),inset_0_1px_1px_rgba(255,255,255,0.12)] backdrop-blur-2xl sm:p-1.5 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-none [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm"
                role="tablist"
                aria-label="Lọc lộ trình theo trạng thái"
              >
                {CANDIDATE_PATH_TABS.map((t, index) => {
                  const isSelected = tab === t.key;
                  return (
                    <button
                      key={t.key}
                      id={`learning-paths-tab-${t.key}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-controls="learning-paths-panel"
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => setTab(t.key)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                      className={`relative flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-200 select-none outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:gap-2.5 sm:px-5 sm:py-2.5 sm:text-sm ${
                        isSelected
                          ? "font-bold text-white [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200 [html[data-workspace-theme=light]_&]:text-[#5b5772] [html[data-workspace-theme=light]_&]:hover:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:hover:text-[#23252f]"
                      }`}
                    >
                      {isSelected ? (
                        <motion.div
                          layoutId="learning-paths-tab-pill"
                          className="absolute inset-0 rounded-xl border border-white/20 border-t-white/35 bg-gradient-to-b from-white/[0.18] via-white/[0.08] to-transparent shadow-[0_4px_16px_rgba(0,0,0,0.45),0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_1px_rgba(255,255,255,0.25)] backdrop-blur-md [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-none [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:shadow-none"
                          transition={{ type: "spring", stiffness: 450, damping: 35 }}
                        />
                      ) : null}
                      <span className="relative z-10 tracking-tight">{t.label}</span>
                      <span
                        className={`relative z-10 inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums transition-colors duration-200 ${
                          isSelected
                            ? "border border-violet-400/40 bg-violet-400/25 text-violet-200 shadow-[0_0_10px_rgba(167,139,250,0.3)] [html[data-workspace-theme=light]_&]:border-[#8037f4] [html[data-workspace-theme=light]_&]:bg-[#8037f4] [html[data-workspace-theme=light]_&]:text-white [html[data-workspace-theme=light]_&]:shadow-none"
                            : "border border-white/5 bg-white/5 text-slate-400 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#5b5772]"
                        }`}
                      >
                        {counts[t.key]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <section
                id="learning-paths-panel"
                role="tabpanel"
                aria-labelledby={`learning-paths-tab-${tab}`}
                tabIndex={0}
              >
                {visible.length === 0 ? (
                  <div className="rounded-[20px] border border-white/10 bg-[#18113c]/80 p-8 text-center backdrop-blur-xl sm:p-10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-400 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                      <Route size={22} aria-hidden />
                    </div>
                    <h2 className="font-headline text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
                      Không có lộ trình ở mục này
                    </h2>
                    <p className="mt-1 text-xs text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                      Chọn mục khác để xem các lộ trình còn lại.
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab("all")}
                      className={`${SECONDARY_BTN_CLASS} mt-5`}
                    >
                      Xem tất cả lộ trình
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {visible.map((p, index) => {
                      const progress = pathProgress(p.sessions);
                      const showProgress = ["active", "completed"].includes(p.status);
                      const progressPct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
                      const badgeTone = STATUS_BADGE_CLASS[p.status] || STATUS_BADGE_CLASS.cancelled;

                      return (
                        <AccountReveal
                          as="article"
                          index={index}
                          key={p.id}
                          className="flex h-full flex-col rounded-[16px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl transition-colors hover:border-violet-400/50 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm [html[data-workspace-theme=light]_&]:hover:border-[#6d28d9]/40"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeTone}`}
                            >
                              {CANDIDATE_PATH_STATUS[p.status] || p.status}
                            </span>
                            <span className="text-xs font-semibold tabular-nums text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                              Cập nhật {date(p.updatedAt)}
                              {p.version > 1 ? ` · bản ${p.version}` : ""}
                            </span>
                          </div>

                          <div className="flex-1 pb-4">
                            <h2 className="font-headline mt-4 text-base font-bold leading-snug text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
                              {p.goal || p.request?.title || "Lộ trình học"}
                            </h2>

                            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                              <UserCheck
                                size={13}
                                className="shrink-0 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#8037f4]"
                                aria-hidden
                              />
                              {p.mentor?.publicId ? (
                                <Link
                                  to={`/mentors/${p.mentor.publicId}`}
                                  className="text-[#c4b5fd] transition-colors hover:text-white hover:underline [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                                >
                                  {p.mentor.name}
                                </Link>
                              ) : (
                                <span className="text-slate-200 [html[data-workspace-theme=light]_&]:text-[#23252f]">
                                  {p.mentor?.name || "Mentor"}
                                </span>
                              )}
                              {p.mentor?.title ? <span>· {p.mentor.title}</span> : null}
                              {p.request?.position ? <span>· {p.request.position}</span> : null}
                            </p>

                            <div className="mt-4 space-y-2.5 rounded-[12px] border border-white/10 bg-white/[0.03] p-3 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc]">
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-200 [html[data-workspace-theme=light]_&]:text-[#23252f]">
                                <span className="inline-flex items-center gap-1.5 tabular-nums">
                                  <Layers
                                    size={14}
                                    className="shrink-0 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                                    aria-hidden
                                  />
                                  {progress.total} buổi
                                </span>
                                <span className="inline-flex items-center gap-1.5 tabular-nums">
                                  <Wallet
                                    size={14}
                                    className="shrink-0 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#8037f4]"
                                    aria-hidden
                                  />
                                  {formatVnd(p.totalAmount)} trọn gói
                                </span>
                                {showProgress ? (
                                  <span className="inline-flex items-center gap-1.5 tabular-nums text-emerald-300 [html[data-workspace-theme=light]_&]:text-emerald-700">
                                    <CheckCircle2 size={14} className="shrink-0" aria-hidden />
                                    Xong {progress.done}/{progress.total} buổi
                                  </span>
                                ) : null}
                              </div>

                              {showProgress && progress.total > 0 ? (
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#ddd3f5]">
                                  <div
                                    className="h-full rounded-full bg-[#93f72b] transition-all [html[data-workspace-theme=light]_&]:bg-[#8037f4]"
                                    style={{ width: `${Math.max(progressPct, progress.done > 0 ? 6 : 0)}%` }}
                                  />
                                </div>
                              ) : null}
                            </div>

                            {CANDIDATE_NEXT_STEP[p.status] ? (
                              <p className="mt-3 text-xs leading-relaxed text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                                {CANDIDATE_NEXT_STEP[p.status]}
                              </p>
                            ) : null}
                          </div>

                          <div className="mt-auto border-t border-white/10 pt-4 [html[data-workspace-theme=light]_&]:border-[#ddd3f5]">
                            <Link
                              to={`/learning-paths/${p.id}`}
                              className="inline-flex w-full items-center justify-between gap-2 text-xs font-bold text-[#93f72b] transition-colors hover:text-[#a8ff4e] [html[data-workspace-theme=light]_&]:text-[#6d28d9] [html[data-workspace-theme=light]_&]:hover:underline"
                            >
                              <span>{pathActionLabel(p.status)}</span>
                              <ArrowRight size={15} className="shrink-0" aria-hidden />
                            </Link>
                          </div>
                        </AccountReveal>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
