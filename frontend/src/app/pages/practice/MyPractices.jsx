import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  ChevronRight,
  Layers,
  Presentation,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { candidatePracticeApi } from "../../api/companyPracticesApi.js";
import { PRACTICE_STATUS, candidateNextStep, practiceProgress } from "../../utils/practice/practiceView.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { CUSTOMER_SHELL_GUTTER, CUSTOMER_SHELL_MAX } from "../../components/layout/customerShellLayout";
import {
  CUSTOMER_PAGE_TITLE_ACCENT,
  CUSTOMER_PAGE_TITLE_BASE,
  CUSTOMER_PAGE_TITLE_CLASS,
} from "../../components/layout/CustomerPageHeader";
import { AccountReveal } from "../../components/account/AccountMotion";

const PRACTICE_FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: PRACTICE_STATUS.active },
  { value: "pending_payment", label: PRACTICE_STATUS.pending_payment },
  { value: "completed", label: PRACTICE_STATUS.completed },
  { value: "cancelled", label: PRACTICE_STATUS.cancelled },
];

const STATUS_BADGE_CLASS = {
  active:
    "border-[#8037f4]/40 bg-[#8037f4]/15 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#efe9fc] [html[data-workspace-theme=light]_&]:!text-[#6d28d9]",
  completed:
    "border-[#93f72b]/40 bg-[#93f72b]/15 text-[#93f72b] [html[data-workspace-theme=light]_&]:!border-[#7fd925]/60 [html[data-workspace-theme=light]_&]:!bg-[#ecfccb] [html[data-workspace-theme=light]_&]:!text-[#365314]",
  pending_payment:
    "border-amber-400/35 bg-amber-400/10 text-amber-300 [html[data-workspace-theme=light]_&]:!border-amber-300 [html[data-workspace-theme=light]_&]:!bg-amber-50 [html[data-workspace-theme=light]_&]:!text-amber-800",
  cancelled:
    "border-white/15 bg-white/5 text-slate-300 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:!text-[#5b5772]",
};

const SECONDARY_BTN_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-white transition-all hover:border-[#8037f4]/60 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-white [html[data-workspace-theme=light]_&]:!text-[#23252f] [html[data-workspace-theme=light]_&]:hover:!bg-[#efe9fc]";

const PRIMARY_LIME_BTN_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#b8ff78] bg-[#93f72b] px-5 text-sm font-bold text-[#131f00] transition-all hover:bg-[#a8ff4e] disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:!border-[#7fd925]";

function PracticeSkeleton() {
  return (
    <div className="rounded-[16px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-white">
      <div className="flex items-center justify-between gap-3">
        <div className="h-5 w-24 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:!bg-[#efe9fc]" />
        <div className="h-3.5 w-28 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:!bg-[#efe9fc]" />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="size-11 shrink-0 animate-pulse rounded-[12px] bg-white/10 [html[data-workspace-theme=light]_&]:!bg-[#efe9fc]" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/4 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:!bg-[#efe9fc]" />
          <div className="h-3 w-1/2 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:!bg-[#efe9fc]" />
        </div>
      </div>
      <div className="mt-4 h-11 w-full animate-pulse rounded-[12px] bg-white/5 [html[data-workspace-theme=light]_&]:!bg-[#f6f3fc]" />
    </div>
  );
}

/** CP-13b: "Gói luyện với doanh nghiệp" — đồng bộ shell & giao diện trang khách hàng. */
export function MyPractices() {
  const [state, setState] = useState({ loading: true, error: "", practices: [] });
  const [filter, setFilter] = useState("all");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    candidatePracticeApi.listMine().then((res) => {
      if (!active) return;
      setState({
        loading: false,
        error: res.success ? "" : res.error || "Không tải được danh sách gói luyện.",
        practices: res.success ? res.practices || [] : [],
      });
    });
    return () => {
      active = false;
    };
  }, [reload]);

  const counts = useMemo(() => {
    const map = { all: state.practices.length, active: 0, pending_payment: 0, completed: 0, cancelled: 0 };
    for (const p of state.practices) {
      if (Object.prototype.hasOwnProperty.call(map, p.status)) {
        map[p.status] += 1;
      }
    }
    return map;
  }, [state.practices]);

  const visible = useMemo(() => {
    if (filter === "all") return state.practices;
    return state.practices.filter((p) => p.status === filter);
  }, [state.practices, filter]);

  function handleTabKeyDown(event, index) {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % PRACTICE_FILTERS.length;
    if (event.key === "ArrowLeft") next = (index - 1 + PRACTICE_FILTERS.length) % PRACTICE_FILTERS.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = PRACTICE_FILTERS.length - 1;
    if (next == null) return;
    event.preventDefault();
    setFilter(PRACTICE_FILTERS[next].value);
    event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
  }

  return (
    <div className="w-full bg-transparent text-white [html[data-workspace-theme=light]_&]:!text-[#23252f]">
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
                <span className={CUSTOMER_PAGE_TITLE_BASE}>Gói luyện</span>{" "}
                <span className={CUSTOMER_PAGE_TITLE_ACCENT}>với doanh nghiệp</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
                Luyện lần lượt từng vòng phỏng vấn thật của công ty, người của doanh nghiệp phỏng vấn và nhận xét.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
              {state.practices.length > 0 ? (
                <Link to="/jobs" className={SECONDARY_BTN_CLASS}>
                  <span>Xem việc làm</span>
                  <ArrowUpRight size={14} aria-hidden />
                </Link>
              ) : null}
              <button
                type="button"
                data-button-surface="none"
                disabled={state.loading}
                onClick={() => setReload((v) => v + 1)}
                aria-label="Tải lại gói luyện"
                title="Tải lại"
                className="pi-refresh-icon-btn group"
              >
                <RefreshCw
                  size={17}
                  strokeWidth={1.85}
                  className={`transition-transform duration-500 ${state.loading ? "animate-spin" : "group-hover:rotate-180"}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </motion.header>

          {state.error ? (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-300 [html[data-workspace-theme=light]_&]:!border-red-200 [html[data-workspace-theme=light]_&]:!bg-red-50 [html[data-workspace-theme=light]_&]:!text-red-700"
              role="alert"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle size={18} className="shrink-0" aria-hidden />
                <span className="font-medium">{state.error}</span>
              </div>
              <button
                type="button"
                onClick={() => setReload((v) => v + 1)}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-red-400/40 px-3 text-xs font-bold transition-colors hover:bg-red-500/15 [html[data-workspace-theme=light]_&]:!border-red-200 [html[data-workspace-theme=light]_&]:hover:!bg-red-100"
              >
                <RefreshCw size={13} aria-hidden />
                Thử lại
              </button>
            </div>
          ) : null}

          {state.loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2" role="status">
              <span className="sr-only">Đang tải gói luyện…</span>
              {[0, 1, 2, 3].map((item) => (
                <PracticeSkeleton key={item} />
              ))}
            </div>
          ) : !state.error && state.practices.length === 0 ? (
            <div className="rounded-[20px] border border-white/10 bg-[#18113c]/80 p-8 text-center backdrop-blur-xl sm:p-12 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#8037f4]/35 bg-[#8037f4]/15 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#efe9fc] [html[data-workspace-theme=light]_&]:!text-[#8037f4]">
                <Presentation size={30} strokeWidth={1.6} aria-hidden />
              </div>
              <h2 className="font-headline text-lg font-bold text-white sm:text-xl [html[data-workspace-theme=light]_&]:!text-[#23252f]">
                Bạn chưa mua gói luyện nào
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
                Mở một tin tuyển dụng có mục “Luyện quy trình phỏng vấn” để mua gói và bắt đầu luyện phỏng vấn theo từng vòng với doanh nghiệp.
              </p>
              <Link to="/jobs" className={`${PRIMARY_LIME_BTN_CLASS} mt-6`}>
                <span>Xem việc làm</span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          ) : !state.error ? (
            <>
              <div
                className="relative inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-white/15 bg-gradient-to-b from-[#1c183d]/85 via-[#14122e]/90 to-[#0e0c24]/95 p-1 shadow-[0_8px_32px_rgba(5,3,20,0.5),inset_0_1px_1px_rgba(255,255,255,0.12)] backdrop-blur-2xl sm:p-1.5 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-none [html[data-workspace-theme=light]_&]:!bg-white [html[data-workspace-theme=light]_&]:shadow-sm"
                role="tablist"
                aria-label="Lọc gói luyện"
              >
                {PRACTICE_FILTERS.map((f, index) => {
                  const isSelected = filter === f.value;
                  return (
                    <button
                      key={f.value}
                      id={`practices-tab-${f.value}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-controls="practices-panel"
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => setFilter(f.value)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                      className={`relative flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-200 select-none outline-none focus-visible:ring-2 focus-visible:ring-[#8037f4] sm:gap-2.5 sm:px-5 sm:py-2.5 sm:text-sm ${
                        isSelected
                          ? "font-bold text-white [html[data-workspace-theme=light]_&]:!text-[#6d28d9]"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200 [html[data-workspace-theme=light]_&]:!text-[#5b5772] [html[data-workspace-theme=light]_&]:hover:!bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:hover:!text-[#23252f]"
                      }`}
                    >
                      {isSelected ? (
                        <motion.div
                          layoutId="my-practices-tab-pill"
                          className="absolute inset-0 rounded-xl border border-white/20 border-t-white/35 bg-gradient-to-b from-white/[0.18] via-white/[0.08] to-transparent shadow-[0_4px_16px_rgba(0,0,0,0.45),0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_1px_rgba(255,255,255,0.25)] backdrop-blur-md [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-none [html[data-workspace-theme=light]_&]:!bg-[#efe9fc] [html[data-workspace-theme=light]_&]:shadow-none"
                          transition={{ type: "spring", stiffness: 450, damping: 35 }}
                        />
                      ) : null}
                      <span className="relative z-10 tracking-tight">{f.label}</span>
                      <span
                        className={`relative z-10 inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums transition-colors duration-200 ${
                          isSelected
                            ? "border border-[#8037f4]/50 bg-[#8037f4]/30 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:!border-[#8037f4] [html[data-workspace-theme=light]_&]:!bg-[#8037f4] [html[data-workspace-theme=light]_&]:!text-white"
                            : "border border-white/10 bg-white/5 text-slate-400 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:!text-[#5b5772]"
                        }`}
                      >
                        {counts[f.value]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <section
                id="practices-panel"
                role="tabpanel"
                aria-labelledby={`practices-tab-${filter}`}
                tabIndex={0}
              >
                {visible.length === 0 ? (
                  <div className="rounded-[20px] border border-white/10 bg-[#18113c]/80 p-8 text-center backdrop-blur-xl sm:p-10 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-400 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
                      <Briefcase size={22} aria-hidden />
                    </div>
                    <h2 className="font-headline text-base font-bold text-white [html[data-workspace-theme=light]_&]:!text-[#23252f]">
                      Không có gói luyện nào trong mục này
                    </h2>
                    <p className="mt-1 text-xs text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
                      Chọn mục khác hoặc xem toàn bộ các gói luyện bạn đã mua.
                    </p>
                    <button
                      type="button"
                      onClick={() => setFilter("all")}
                      className={`${SECONDARY_BTN_CLASS} mt-5`}
                    >
                      Xem tất cả gói luyện
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {visible.map((p, index) => {
                      const progress = practiceProgress(p.rounds);
                      const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
                      const company = p.job?.company || {};
                      const badgeTone = STATUS_BADGE_CLASS[p.status] || STATUS_BADGE_CLASS.cancelled;

                      return (
                        <AccountReveal
                          as="article"
                          index={index}
                          key={p.id}
                          className="group flex h-full flex-col rounded-[16px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl transition-colors hover:border-[#8037f4]/60 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-white [html[data-workspace-theme=light]_&]:shadow-sm [html[data-workspace-theme=light]_&]:hover:!border-[#8037f4]/50"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeTone}`}>
                              {PRACTICE_STATUS[p.status] || p.status}
                            </span>
                            <span className="text-xs font-semibold tabular-nums text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
                              Mua ngày {new Date(p.createdAt).toLocaleDateString("vi-VN")}
                            </span>
                          </div>

                          <div className="mt-4 flex flex-1 items-start gap-3">
                            <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-white/10 bg-white/[0.04] [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#f6f3fc]">
                              {company.logo ? (
                                <img src={company.logo} alt="" className="size-full object-cover" />
                              ) : (
                                <Building2 size={20} className="text-[#c4b5fd] [html[data-workspace-theme=light]_&]:!text-[#8037f4]" aria-hidden />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <h2 className="font-headline text-base font-bold leading-snug text-white [html[data-workspace-theme=light]_&]:!text-[#23252f]">
                                <Link
                                  to={`/company-practices/${p.id}`}
                                  className="transition-colors hover:text-[#c4b5fd] [html[data-workspace-theme=light]_&]:hover:!text-[#6d28d9]"
                                >
                                  {p.job?.title || "Gói luyện phỏng vấn"}
                                </Link>
                              </h2>
                              <p className="mt-1 truncate text-xs font-semibold text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
                                {company.name || "Doanh nghiệp"}
                              </p>
                            </div>
                          </div>

                          <div className="mt-4 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-300 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
                              <span className="inline-flex items-center gap-1.5">
                                <Layers size={14} className="text-[#93f72b] [html[data-workspace-theme=light]_&]:!text-[#6d28d9]" aria-hidden />
                                {progress.done}/{progress.total} vòng có kết quả
                              </span>
                              <span className="inline-flex items-center gap-1.5 font-semibold text-white [html[data-workspace-theme=light]_&]:!text-[#23252f]">
                                <Wallet size={14} className="text-[#c4b5fd] [html[data-workspace-theme=light]_&]:!text-[#8037f4]" aria-hidden />
                                {formatVnd(p.totalAmount)}
                              </span>
                            </div>

                            {progress.total > 0 ? (
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:!bg-[#efe9fc]">
                                <div
                                  className="h-full rounded-full bg-[#93f72b] transition-all duration-300 [html[data-workspace-theme=light]_&]:!bg-[#8037f4]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            ) : null}

                            <p className="rounded-[12px] border border-white/10 bg-white/[0.03] px-3 py-2 text-xs leading-relaxed text-slate-300 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:!text-[#23252f]">
                              {candidateNextStep(p)}
                            </p>
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3.5 [html[data-workspace-theme=light]_&]:!border-[#ddd3f5]">
                            <Link
                              to={`/company-practices/${p.id}`}
                              className="inline-flex w-full items-center justify-between gap-2 text-xs font-bold text-[#c4b5fd] transition-colors hover:text-white [html[data-workspace-theme=light]_&]:!text-[#6d28d9] [html[data-workspace-theme=light]_&]:hover:underline"
                            >
                              <span>Mở chi tiết quy trình</span>
                              <ChevronRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden />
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
