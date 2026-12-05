import { useEffect, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  FileText,
  Loader2,
  RefreshCw,
  Undo2,
  X,
} from "lucide-react";
import { listMyApplications, withdrawApplication } from "../../api/applicationsApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import {
  APPLICATION_FILTERS,
  applicationTimeline,
  countByFilter,
  filterApplications,
  statusLabelOf,
} from "../../utils/jobs/applications.js";
import { CUSTOMER_SHELL_GUTTER, CUSTOMER_SHELL_MAX } from "../../components/layout/customerShellLayout";
import {
  CUSTOMER_PAGE_TITLE_ACCENT,
  CUSTOMER_PAGE_TITLE_BASE,
  CUSTOMER_PAGE_TITLE_CLASS,
} from "../../components/layout/CustomerPageHeader";
import { AccountReveal } from "../../components/account/AccountMotion";

const STATUS_BADGE_CLASS = {
  submitted:
    "border-violet-400/30 bg-violet-400/10 text-violet-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]",
  viewed:
    "border-violet-400/30 bg-violet-400/10 text-violet-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]",
  shortlisted:
    "border-emerald-400/30 bg-emerald-400/10 text-emerald-300 [html[data-workspace-theme=light]_&]:border-emerald-200 [html[data-workspace-theme=light]_&]:bg-emerald-50 [html[data-workspace-theme=light]_&]:text-emerald-700",
  rejected:
    "border-amber-400/30 bg-amber-400/10 text-amber-300 [html[data-workspace-theme=light]_&]:border-amber-200 [html[data-workspace-theme=light]_&]:bg-amber-50 [html[data-workspace-theme=light]_&]:text-amber-800",
  withdrawn:
    "border-white/15 bg-white/5 text-slate-300 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#5b5772]",
};

const SECONDARY_BTN_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-white transition-all hover:border-violet-400/60 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#23252f] [html[data-workspace-theme=light]_&]:hover:bg-[#efe9fc]";

const PRIMARY_LIME_BTN_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#b8ff78] bg-[#93f72b] px-5 text-sm font-bold text-[#131f00] transition-all hover:bg-[#a8ff4e] disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-[#7fd925]";

function ApplicationSkeleton() {
  return (
    <div className="rounded-[16px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white">
      <div className="flex items-center justify-between gap-3">
        <div className="h-5 w-24 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
        <div className="h-3.5 w-28 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="size-11 shrink-0 animate-pulse rounded-[12px] bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/4 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
          <div className="h-3 w-1/2 animate-pulse rounded-full bg-white/10 [html[data-workspace-theme=light]_&]:bg-[#efe9fc]" />
        </div>
      </div>
      <div className="mt-4 h-11 w-full animate-pulse rounded-[12px] bg-white/5 [html[data-workspace-theme=light]_&]:bg-[#f6f3fc]" />
    </div>
  );
}

function ConfirmWithdrawDialog({ application, busy, onClose, onConfirm }) {
  useEffect(() => {
    if (!application) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [application, busy, onClose]);

  if (!application) return null;
  const title = application.job?.title || "tin tuyển dụng này";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-dialog-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[24px] border border-white/10 bg-[#18113c] p-5 text-white sm:p-6 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-[#23252f] [html[data-workspace-theme=light]_&]:shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="withdraw-dialog-title" className="font-headline text-lg font-black">
            Rút đơn ứng tuyển?
          </h2>
          <button
            type="button"
            data-button-surface="none"
            disabled={busy}
            aria-label="Đóng"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#5b5772] [html[data-workspace-theme=light]_&]:hover:text-[#23252f]"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
          Bạn sắp rút đơn cho vị trí{" "}
          <span className="font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">“{title}”</span>.
          Doanh nghiệp sẽ không còn xem được hồ sơ và CV bạn đã gửi, và bạn sẽ không thể nộp lại tin này.
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={SECONDARY_BTN_CLASS}
          >
            Giữ lại
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-5 text-xs font-bold text-red-200 transition-all hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-red-200 [html[data-workspace-theme=light]_&]:bg-red-50 [html[data-workspace-theme=light]_&]:text-red-700 [html[data-workspace-theme=light]_&]:hover:bg-red-100"
          >
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Undo2 size={14} aria-hidden />}
            {busy ? "Đang rút đơn…" : "Xác nhận rút đơn"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * JB-13: đơn ứng tuyển của ứng viên (`GET /api/applications/me`, JB-08) — trạng thái do công ty xử lý (JB-09),
 * rút đơn khi còn `submitted` / `viewed` (`PATCH /api/applications/:id/withdraw`).
 */
export function MyApplications() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    listMyApplications().then((res) => {
      if (!active) return;
      if (res.success) setApps(res.applications || []);
      else setError(res.error || "Không tải được đơn ứng tuyển.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [reload]);

  const confirmWithdraw = async () => {
    if (!confirmTarget || busyId) return;
    setBusyId(confirmTarget.id);
    const res = await tryApi(() => withdrawApplication(confirmTarget.id), {
      fallback: "Không rút được đơn.",
      successMessage: "Đã rút đơn ứng tuyển.",
    });
    setBusyId("");
    if (res.success) {
      setConfirmTarget(null);
      setReload((v) => v + 1);
    }
  };

  const counts = countByFilter(apps);
  const visible = filterApplications(apps, filter);

  function handleTabKeyDown(event, index) {
    let next;
    if (event.key === "ArrowRight") next = (index + 1) % APPLICATION_FILTERS.length;
    if (event.key === "ArrowLeft") next = (index - 1 + APPLICATION_FILTERS.length) % APPLICATION_FILTERS.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = APPLICATION_FILTERS.length - 1;
    if (next == null) return;
    event.preventDefault();
    setFilter(APPLICATION_FILTERS[next].value);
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
                <span className={CUSTOMER_PAGE_TITLE_BASE}>Đơn ứng tuyển</span>{" "}
                <span className={CUSTOMER_PAGE_TITLE_ACCENT}>của tôi</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                Theo dõi trạng thái các đơn đã nộp. Doanh nghiệp xem hồ sơ đã đồng ý chia sẻ lúc nộp; rút đơn thì doanh nghiệp không còn xem được.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
              {apps.length > 0 ? (
                <Link to="/jobs" className={SECONDARY_BTN_CLASS}>
                  <span>Xem việc làm</span>
                  <ArrowUpRight size={14} aria-hidden />
                </Link>
              ) : null}
              <button
                type="button"
                data-button-surface="none"
                disabled={loading}
                onClick={() => setReload((v) => v + 1)}
                aria-label="Tải lại đơn ứng tuyển"
                title="Tải lại"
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
                Thử lại
              </button>
            </div>
          ) : null}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2" role="status">
              <span className="sr-only">Đang tải đơn ứng tuyển…</span>
              {[0, 1, 2, 3].map((item) => (
                <ApplicationSkeleton key={item} />
              ))}
            </div>
          ) : !error && apps.length === 0 ? (
            <div className="rounded-[20px] border border-white/10 bg-[#18113c]/80 p-8 text-center backdrop-blur-xl sm:p-12 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-violet-400/30 bg-violet-400/10 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#8037f4]">
                <Briefcase size={30} strokeWidth={1.6} aria-hidden />
              </div>
              <h2 className="font-headline text-lg font-bold text-white sm:text-xl [html[data-workspace-theme=light]_&]:text-[#23252f]">
                Bạn chưa ứng tuyển tin nào
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                Tìm tin tuyển dụng phù hợp, xem bạn còn thiếu gì rồi nộp đơn bằng CV trong kho.
              </p>
              <Link to="/jobs" className={`${PRIMARY_LIME_BTN_CLASS} mt-6`}>
                <span>Xem việc làm</span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
          ) : !error ? (
            <>
              <div
                className="relative inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-white/15 bg-gradient-to-b from-[#1c183d]/85 via-[#14122e]/90 to-[#0e0c24]/95 p-1 shadow-[0_8px_32px_rgba(5,3,20,0.5),inset_0_1px_1px_rgba(255,255,255,0.12)] backdrop-blur-2xl sm:p-1.5 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-none [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm"
                role="tablist"
                aria-label="Lọc đơn ứng tuyển"
              >
                {APPLICATION_FILTERS.map((f, index) => {
                  const isSelected = filter === f.value;
                  return (
                    <button
                      key={f.value}
                      id={`applications-tab-${f.value}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-controls="applications-panel"
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => setFilter(f.value)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                      className={`relative flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-200 select-none outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:gap-2.5 sm:px-5 sm:py-2.5 sm:text-sm ${
                        isSelected
                          ? "font-bold text-white [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                          : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200 [html[data-workspace-theme=light]_&]:text-[#5b5772] [html[data-workspace-theme=light]_&]:hover:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:hover:text-[#23252f]"
                      }`}
                    >
                      {isSelected ? (
                        <motion.div
                          layoutId="my-applications-tab-pill"
                          className="absolute inset-0 rounded-xl border border-white/20 border-t-white/35 bg-gradient-to-b from-white/[0.18] via-white/[0.08] to-transparent shadow-[0_4px_16px_rgba(0,0,0,0.45),0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_1px_rgba(255,255,255,0.25)] backdrop-blur-md [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-none [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:shadow-none"
                          transition={{ type: "spring", stiffness: 450, damping: 35 }}
                        />
                      ) : null}
                      <span className="relative z-10 tracking-tight">{f.label}</span>
                      <span
                        className={`relative z-10 inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums transition-colors duration-200 ${
                          isSelected
                            ? "border border-violet-400/40 bg-violet-400/25 text-violet-200 shadow-[0_0_10px_rgba(167,139,250,0.3)] [html[data-workspace-theme=light]_&]:border-[#8037f4] [html[data-workspace-theme=light]_&]:bg-[#8037f4] [html[data-workspace-theme=light]_&]:text-white [html[data-workspace-theme=light]_&]:shadow-none"
                            : "border border-white/5 bg-white/5 text-slate-400 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#5b5772]"
                        }`}
                      >
                        {counts[f.value]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <section
                id="applications-panel"
                role="tabpanel"
                aria-labelledby={`applications-tab-${filter}`}
                tabIndex={0}
              >
                {visible.length === 0 ? (
                  <div className="rounded-[20px] border border-white/10 bg-[#18113c]/80 p-8 text-center backdrop-blur-xl sm:p-10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-400 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                      <Briefcase size={22} aria-hidden />
                    </div>
                    <h2 className="font-headline text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
                      Không có đơn nào trong mục này
                    </h2>
                    <p className="mt-1 text-xs text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                      Chọn mục khác hoặc xem toàn bộ các đơn đã nộp.
                    </p>
                    <button
                      type="button"
                      onClick={() => setFilter("all")}
                      className={`${SECONDARY_BTN_CLASS} mt-5`}
                    >
                      Xem tất cả đơn
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {visible.map((app, index) => {
                      const busy = busyId === app.id;
                      const job = app.job || {};
                      const company = job.company || {};
                      const jobOpen = job.status === "published";
                      const timeline = applicationTimeline(app);
                      const badgeTone = STATUS_BADGE_CLASS[app.status] || STATUS_BADGE_CLASS.withdrawn;

                      return (
                        <AccountReveal
                          as="article"
                          index={index}
                          key={app.id}
                          className="flex h-full flex-col rounded-[16px] border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl transition-colors hover:border-violet-400/50 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:shadow-sm [html[data-workspace-theme=light]_&]:hover:border-[#6d28d9]/40"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeTone}`}
                            >
                              {statusLabelOf(app)}
                            </span>
                            {timeline ? (
                              <span className="text-xs font-semibold tabular-nums text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                                {timeline}
                              </span>
                            ) : null}
                          </div>

                          <div className="flex-1 pb-4">
                            <div className="mt-4 flex items-start gap-3">
                              <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-white/10 bg-white/[0.04] [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc]">
                                {company.logo ? (
                                  <img src={company.logo} alt="" className="size-full object-cover" />
                                ) : (
                                  <Building2
                                    size={20}
                                    className="text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#8037f4]"
                                    aria-hidden
                                  />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <h2 className="font-headline text-base font-bold leading-snug text-white [html[data-workspace-theme=light]_&]:text-[#23252f]">
                                  {job.id && jobOpen ? (
                                    <Link
                                      to={`/jobs/${job.id}`}
                                      className="transition-colors hover:text-[#c4b5fd] [html[data-workspace-theme=light]_&]:hover:text-[#6d28d9]"
                                    >
                                      {job.title}
                                    </Link>
                                  ) : (
                                    <span>{job.title || "Tin tuyển dụng"}</span>
                                  )}
                                  {job.id && !jobOpen ? (
                                    <span className="ml-1.5 text-xs font-semibold text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                                      (tin đã đóng)
                                    </span>
                                  ) : null}
                                </h2>
                                <p className="mt-1 truncate text-xs font-semibold text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                                  {company.name || "Doanh nghiệp"}
                                </p>
                              </div>
                            </div>

                            {app.cv ? (
                              <div className="mt-4 flex items-center gap-2 rounded-[12px] border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs font-medium text-slate-300 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc] [html[data-workspace-theme=light]_&]:text-[#23252f]">
                                <FileText
                                  size={14}
                                  className="shrink-0 text-[#c4b5fd] [html[data-workspace-theme=light]_&]:text-[#8037f4]"
                                  aria-hidden
                                />
                                <span className="truncate">
                                  CV đã gửi: <strong className="font-semibold">{app.cv.title || "CV"}</strong>
                                </span>
                              </div>
                            ) : null}

                            {app.status === "rejected" ? (
                              <p className="mt-3 text-xs leading-relaxed text-slate-400 [html[data-workspace-theme=light]_&]:text-[#5b5772]">
                                Doanh nghiệp đã xem xét và chưa chọn hồ sơ này. Bạn có thể luyện thêm câu hỏi của doanh nghiệp và ứng tuyển tin khác.
                              </p>
                            ) : app.status === "shortlisted" ? (
                              <p className="mt-3 text-xs leading-relaxed text-emerald-300 [html[data-workspace-theme=light]_&]:text-emerald-700">
                                Hồ sơ của bạn đã vào danh sách chọn. Doanh nghiệp sẽ liên hệ qua email bạn đã chia sẻ.
                              </p>
                            ) : null}
                          </div>

                          {(job.id && jobOpen) || app.canWithdraw ? (
                            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 [html[data-workspace-theme=light]_&]:border-[#ddd3f5]">
                              {job.id && jobOpen ? (
                                <Link
                                  to={`/jobs/${job.id}`}
                                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c4b5fd] transition-colors hover:text-white [html[data-workspace-theme=light]_&]:text-[#6d28d9] [html[data-workspace-theme=light]_&]:hover:underline"
                                >
                                  <span>Xem tin tuyển dụng</span>
                                  <ArrowRight size={14} aria-hidden />
                                </Link>
                              ) : (
                                <span />
                              )}

                              {app.canWithdraw ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmTarget(app)}
                                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-red-400/40 bg-transparent px-3 text-xs font-bold text-red-300 transition-all hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50 [html[data-workspace-theme=light]_&]:border-red-200 [html[data-workspace-theme=light]_&]:text-red-700 [html[data-workspace-theme=light]_&]:hover:bg-red-50"
                                >
                                  {busy ? (
                                    <Loader2 size={14} className="animate-spin" aria-hidden />
                                  ) : (
                                    <Undo2 size={14} aria-hidden />
                                  )}
                                  <span>Rút đơn</span>
                                </button>
                              ) : null}
                            </div>
                          ) : null}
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

      <ConfirmWithdrawDialog
        application={confirmTarget}
        busy={Boolean(busyId)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={confirmWithdraw}
      />
    </div>
  );
}
