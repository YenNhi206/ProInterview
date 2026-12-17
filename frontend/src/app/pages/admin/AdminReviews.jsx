import { Fragment, useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import {
  AlertTriangle,
  BadgeCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ExternalLink,
  MessageSquareReply,
  Star,
} from "lucide-react";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import {
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid4,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";

const TYPE_OPTIONS = [
  { id: "", label: "Mọi loại" },
  { id: "mentor", label: "Cố vấn" },
  { id: "course", label: "Khóa học" },
];
const RATING_OPTIONS = [
  { id: "", label: "Mọi số sao" },
  { id: "low", label: "Thấp (1–2 sao)" },
  { id: "mid", label: "Trung bình (3 sao)" },
  { id: "high", label: "Cao (4–5 sao)" },
];
const VISIBILITY_OPTIONS = [
  { id: "", label: "Mọi trạng thái" },
  { id: "true", label: "Đang hiện" },
  { id: "false", label: "Đã ẩn" },
];

const TARGET_LABELS = { mentor: "Cố vấn", course: "Khóa học" };
const PAGE_SIZE = 25;
const LIGHT_TEXT = "[html[data-workspace-theme=light]_&]:text-slate-900";
const SUB_TEXT = "text-slate-300 [html[data-workspace-theme=light]_&]:text-slate-700";

const VISIBLE_TONE =
  "border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b]/25 [html[data-workspace-theme=light]_&]:text-[#131f00]";
const HIDDEN_TONE =
  "border-white/15 bg-white/[0.05] text-slate-400 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-slate-100 [html[data-workspace-theme=light]_&]:text-slate-600";
const TYPE_TONES = {
  mentor: "border-[#93f72b]/40 bg-[#93f72b]/10 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b]/20 [html[data-workspace-theme=light]_&]:text-[#365314]",
  course: "border-[#8037f4]/50 bg-[#8037f4]/20 text-violet-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]",
};
const SMALL_BTN =
  "inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-300 transition hover:border-violet-400 hover:text-violet-300 disabled:opacity-40 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:text-slate-700";

function initials(name) {
  const parts = String(name || "").replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatWhen(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { time: "—", date: "" };
  return {
    time: d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
    date: d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }),
  };
}

function Stars({ rating }) {
  const n = Math.min(5, Math.max(0, Number(rating) || 0));
  const tone = n <= 2 ? "text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-600" : "text-amber-400 [html[data-workspace-theme=light]_&]:text-amber-500";
  return (
    <span className={`inline-flex items-center gap-0.5 ${tone}`} aria-label={`${n} trên 5 sao`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className={`size-3.5 ${i < n ? "fill-current" : "opacity-25"}`} aria-hidden />
      ))}
    </span>
  );
}

/** Thẻ số tổng quan; bấm được thì áp bộ lọc tương ứng. */
function StatCard({ label, value, suffix, hint, icon: Icon, iconTone, onClick, active }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button", onClick, "aria-pressed": active, "data-button-surface": "none" } : {})}
      title={hint || undefined}
      className={`glass-card flex items-center justify-between gap-3 rounded-2xl border bg-white/[0.03] p-6 text-left shadow-xl backdrop-blur-md transition-all ${
        active ? "border-violet-400/70" : "border-white/10 hover:border-violet-500/30"
      }`}
    >
      <div className="min-w-0">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <h3 className={`text-3xl font-extrabold tracking-tight text-white sm:text-4xl ${LIGHT_TEXT}`}>
          {value}
          {suffix ? <span className="ml-1 text-base font-bold text-slate-400">{suffix}</span> : null}
        </h3>
      </div>
      <div className={`flex size-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] sm:size-14 ${iconTone}`}>
        <Icon size={24} strokeWidth={2.2} aria-hidden />
      </div>
    </Tag>
  );
}

export function AdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");
  const [openId, setOpenId] = useState(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });

  // Tìm trên toàn bộ dữ liệu ở backend; chờ người dùng gõ xong mới gọi.
  useEffect(() => {
    const t = setTimeout(() => setQuery(searchTerm.trim()), 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    setPage(1);
    setOpenId(null);
  }, [typeFilter, ratingFilter, visibilityFilter, query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const res = await tryApi(
      () =>
        adminApi.getReviews({
          page,
          limit: PAGE_SIZE,
          targetType: typeFilter,
          rating: ratingFilter,
          visible: visibilityFilter,
          q: query,
        }),
      { fallback: "Không tải được đánh giá.", silent: true },
    );
    if (res.success) {
      setReviews(res.reviews || []);
      setSummary(res.summary || null);
      setPagination(res.pagination || { page, total: res.reviews?.length ?? 0, totalPages: 1 });
    } else {
      setError(res.error || "Không tải được đánh giá.");
    }
    setLoading(false);
  }, [page, typeFilter, ratingFilter, visibilityFilter, query]);

  useEffect(() => {
    void load();
  }, [load, revision]);

  const toggleVisibility = async (review) => {
    const id = review?._id;
    if (!id) return;
    const nextVisible = !review.isVisible;
    if (!nextVisible) {
      const ok = await confirmDialog({
        title: "Ẩn đánh giá này?",
        message: `Đánh giá ${review.rating} sao của ${review.userName || "người dùng"} sẽ không hiện công khai và không tính vào điểm trung bình của ${
          review.targetType === "mentor" ? "cố vấn" : "khóa học"
        } "${review.targetLabel}". Có thể hiện lại bất cứ lúc nào.`,
        confirmLabel: "Ẩn đánh giá",
        tone: "danger",
      });
      if (!ok) return;
    }
    setBusyId(id);
    const res = await tryApi(() => adminApi.setReviewVisibility(id, nextVisible), {
      fallback: "Không cập nhật được trạng thái hiển thị.",
      successMessage: nextVisible ? "Đã hiện lại đánh giá" : "Đã ẩn đánh giá",
    });
    setBusyId("");
    if (res.success) setRevision((n) => n + 1);
  };

  const hasFilter = Boolean(typeFilter || ratingFilter || visibilityFilter);
  const resetFilters = () => {
    setTypeFilter("");
    setRatingFilter("");
    setVisibilityFilter("");
  };
  const lowActive = ratingFilter === "low" && visibilityFilter === "true" && !typeFilter;
  const hiddenActive = visibilityFilter === "false" && !ratingFilter && !typeFilter;

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <div className="min-w-0 flex-1">
          <h2 className="font-headline text-3xl font-black uppercase tracking-tighter text-white [html[data-workspace-theme=light]_&]:text-slate-900">
            <span className="admin-title-accent text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">Đánh giá</span>
          </h2>
        </div>
        <AdminPageToolbar
          loading={loading}
          onRefresh={() => setRevision((n) => n + 1)}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Tìm người đánh giá, cố vấn, khóa học, nội dung…"
        />
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminStatGrid4}>
        <StatCard
          label="Tổng đánh giá"
          value={summary?.total ?? 0}
          hint={summary ? `${summary.mentor} đánh giá cố vấn · ${summary.course} đánh giá khóa học` : ""}
          icon={Star}
          iconTone="text-violet-400"
        />
        <StatCard
          label="Điểm trung bình"
          value={summary?.avgRating != null ? summary.avgRating.toLocaleString("vi-VN") : "—"}
          suffix={summary?.avgRating != null ? "/ 5" : ""}
          hint="Chỉ tính đánh giá đang hiện"
          icon={BadgeCheck}
          iconTone="text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
        />
        <StatCard
          label="Đánh giá thấp"
          value={summary?.lowVisible ?? 0}
          hint="Đánh giá 1–2 sao đang hiện. Bấm để lọc."
          icon={AlertTriangle}
          iconTone="text-rose-400"
          active={lowActive}
          onClick={() => {
            if (lowActive) return resetFilters();
            setTypeFilter("");
            setRatingFilter("low");
            setVisibilityFilter("true");
          }}
        />
        <StatCard
          label="Đã ẩn"
          value={summary?.hidden ?? 0}
          hint="Đánh giá đã ẩn khỏi trang công khai. Bấm để lọc."
          icon={EyeOff}
          iconTone="text-slate-400"
          active={hiddenActive}
          onClick={() => {
            if (hiddenActive) return resetFilters();
            setTypeFilter("");
            setRatingFilter("");
            setVisibilityFilter("false");
          }}
        />
      </motion.div>

      <AdminListFilterBar
        countText={`${pagination.total ?? 0} đánh giá${hasFilter || query ? " khớp bộ lọc" : ""}`}
        showReset={hasFilter}
        onReset={resetFilters}
      >
        <AdminFilterSelect id="review-type-filter" label="Loại" value={typeFilter} onChange={setTypeFilter} options={TYPE_OPTIONS} />
        <AdminFilterSelect id="review-rating-filter" label="Số sao" value={ratingFilter} onChange={setRatingFilter} options={RATING_OPTIONS} />
        <AdminFilterSelect
          id="review-visibility-filter"
          label="Hiển thị"
          value={visibilityFilter}
          onChange={setVisibilityFilter}
          options={VISIBILITY_OPTIONS}
        />
      </AdminListFilterBar>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
        <div className="max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90">
                <th className={adminThCell}>Người đánh giá</th>
                <th className={adminThCell}>Đánh giá về</th>
                <th className={adminThCell}>Nội dung</th>
                <th className={adminThCell}>Thời gian</th>
                <th className={adminThCell}>Hiển thị</th>
                <th className={adminThCell}>
                  <span className="sr-only">Xem đầy đủ</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && reviews.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`${adminTdCell} py-16 text-center text-slate-400`}>
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="admin-orbital-loader" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Đang tải đánh giá…</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={6} className={`${adminTdCell} py-16 text-center`}>
                    <p role="alert" className="font-semibold text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-700">{error}</p>
                    <button
                      type="button"
                      onClick={() => setRevision((n) => n + 1)}
                      className="mt-3 text-xs font-bold uppercase tracking-wider text-[#93f72b] hover:underline [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                    >
                      Thử lại
                    </button>
                  </td>
                </tr>
              ) : reviews.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`${adminTdCell} py-16 text-center italic text-slate-400`}>
                    {hasFilter || query ? "Không có đánh giá nào khớp bộ lọc." : "Chưa có đánh giá nào."}
                  </td>
                </tr>
              ) : (
                reviews.map((r) => {
                  const when = formatWhen(r.createdAt);
                  const open = openId === r._id;
                  const busy = busyId === r._id;
                  return (
                    <Fragment key={r._id}>
                      <tr className={`group border-b border-white/[0.06] transition-colors duration-200 ${open ? "bg-white/[0.03]" : ""}`}>
                        <td className={adminTdCell}>
                          <div className="flex items-center gap-3">
                            <span
                              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-xs font-black text-violet-200 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                              aria-hidden
                            >
                              {initials(r.userName)}
                            </span>
                            <div className="min-w-0">
                              <p className={`truncate font-semibold text-white ${LIGHT_TEXT}`}>{r.userName || "—"}</p>
                              {r.userEmail ? <p className="truncate text-xs text-slate-400">{r.userEmail}</p> : null}
                            </div>
                          </div>
                        </td>
                        <td className={`${adminTdCell} max-w-[16rem]`}>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${TYPE_TONES[r.targetType] || TYPE_TONES.course}`}>
                            {TARGET_LABELS[r.targetType] || r.targetType}
                          </span>
                          <p className={`mt-1.5 line-clamp-2 font-semibold text-white ${LIGHT_TEXT}`}>{r.targetLabel}</p>
                        </td>
                        <td className={`${adminTdCell} max-w-sm ${r.isVisible ? "" : "opacity-60"}`}>
                          <Stars rating={r.rating} />
                          <p className={`mt-1 line-clamp-2 ${SUB_TEXT}`}>{r.comment || <span className="italic text-slate-400">Không có lời nhận xét</span>}</p>
                          {r.isVerified || r.hasReply ? (
                            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-400">
                              {r.isVerified ? (
                                <span className="inline-flex items-center gap-1" title="Người đánh giá đã thật sự học khóa / tham gia buổi">
                                  <BadgeCheck className="size-3.5 text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#4d7c0f]" aria-hidden />
                                  Đã học / tham gia
                                </span>
                              ) : null}
                              {r.hasReply ? (
                                <span className="inline-flex items-center gap-1">
                                  <MessageSquareReply className="size-3.5 text-violet-400" aria-hidden />
                                  Đã phản hồi
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                        <td className={`${adminTdCell} whitespace-nowrap`}>
                          <p className={`font-semibold tabular-nums text-white ${LIGHT_TEXT}`}>{when.time}</p>
                          <p className="text-xs tabular-nums text-slate-400">{when.date}</p>
                        </td>
                        <td className={adminTdCell}>
                          <div className="flex flex-col items-start gap-2">
                            <StatusPill
                              icon={r.isVisible ? Eye : EyeOff}
                              label={r.isVisible ? "Đang hiện" : "Đã ẩn"}
                              toneClass={r.isVisible ? VISIBLE_TONE : HIDDEN_TONE}
                            />
                            <button
                              type="button"
                              data-button-surface="none"
                              disabled={busy}
                              onClick={() => void toggleVisibility(r)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                                r.isVisible
                                  ? "border-rose-400/40 text-rose-300 hover:bg-rose-500/10 [html[data-workspace-theme=light]_&]:border-rose-200 [html[data-workspace-theme=light]_&]:text-rose-700 [html[data-workspace-theme=light]_&]:hover:bg-rose-50"
                                  : "border-violet-400/40 text-violet-200 hover:bg-violet-500/10 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:text-[#6d28d9] [html[data-workspace-theme=light]_&]:hover:bg-[#efe9fc]"
                              }`}
                            >
                              {r.isVisible ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                              {busy ? "Đang lưu…" : r.isVisible ? "Ẩn" : "Hiện lại"}
                            </button>
                          </div>
                        </td>
                        <td className={`${adminTdCell} text-right`}>
                          <button
                            type="button"
                            data-button-surface="none"
                            onClick={() => setOpenId(open ? null : r._id)}
                            aria-expanded={open}
                            aria-label={open ? "Thu gọn đánh giá" : "Xem đầy đủ đánh giá"}
                            title="Xem đầy đủ"
                            className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition hover:border-violet-400 hover:text-violet-300 [html[data-workspace-theme=light]_&]:border-slate-200"
                          >
                            <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
                          </button>
                        </td>
                      </tr>
                      {open ? (
                        <tr className="border-b border-white/[0.06] bg-white/[0.03]">
                          <td colSpan={6} className="px-6 pb-5 pt-1">
                            <div className="grid gap-5 md:grid-cols-2">
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Nhận xét đầy đủ</p>
                                <p className={`mt-1.5 whitespace-pre-wrap text-sm ${SUB_TEXT}`}>{r.comment || "Không có lời nhận xét."}</p>
                                {r.tags?.length ? (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {r.tags.map((t) => (
                                      <span key={t} className="rounded-full border border-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-400 [html[data-workspace-theme=light]_&]:border-slate-200">
                                        {t}
                                      </span>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Phản hồi của {r.targetType === "mentor" ? "cố vấn" : "người dạy"}
                                </p>
                                {r.replyContent ? (
                                  <>
                                    <p className={`mt-1.5 whitespace-pre-wrap text-sm ${SUB_TEXT}`}>{r.replyContent}</p>
                                    {r.repliedAt ? (
                                      <p className="mt-1 text-xs text-slate-400">
                                        {formatWhen(r.repliedAt).time} · {formatWhen(r.repliedAt).date}
                                      </p>
                                    ) : null}
                                  </>
                                ) : (
                                  <p className="mt-1.5 text-sm italic text-slate-400">Chưa phản hồi.</p>
                                )}
                              </div>
                            </div>
                            {r.targetId ? (
                              <Link
                                to={r.targetType === "mentor" ? `/admin/mentors/${r.targetId}` : `/courses/${r.targetId}?adminPreview=1`}
                                className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#93f72b] hover:underline [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                              >
                                {r.targetType === "mentor" ? "Mở hồ sơ cố vấn" : "Mở trang khóa học"}
                                <ExternalLink className="size-3.5" aria-hidden />
                              </Link>
                            ) : null}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {(pagination.totalPages ?? 1) > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-4 py-3 [html[data-workspace-theme=light]_&]:border-slate-200">
            <p className="text-xs font-medium text-slate-400">
              Trang {pagination.page} / {pagination.totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button type="button" disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className={SMALL_BTN}>
                <ChevronLeft className="size-3.5" aria-hidden />
                Trước
              </button>
              <button
                type="button"
                disabled={loading || page >= (pagination.totalPages || 1)}
                onClick={() => setPage((p) => p + 1)}
                className={SMALL_BTN}
              >
                Sau
                <ChevronRight className="size-3.5" aria-hidden />
              </button>
            </div>
          </div>
        ) : null}
      </motion.div>
    </div>
  );
}
