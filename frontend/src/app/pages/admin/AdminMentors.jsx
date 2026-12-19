import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import { CheckCircle, Eye, Hourglass, Lock, PauseCircle, TrendingUp, Unlock, UserCheck, UserX, Users } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { ActionDialog, ROSE_TEXT, StatCard } from "../../components/admin/AdminTransferKit.jsx";
import { getInitials } from "../../utils/auth/auth.js";
import { filterPendingMentors } from "../../utils/admin/adminNavCounts.js";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { UserOnlineStatus } from "../../components/admin/UserOnlineStatus.jsx";
import { MentorLockDialog } from "../../components/admin/MentorLockDialog.jsx";
import { AdminPageHeader,
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid4,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";

const STATUS_OPTIONS = [
  { id: "", label: "Mọi trạng thái" },
  { id: "active", label: "Đang hoạt động" },
  { id: "pending", label: "Chờ khóa" },
  { id: "locked", label: "Đã khóa" },
];
const ONLINE_OPTIONS = [
  { id: "", label: "Mọi người" },
  { id: "online", label: "Đang online" },
];

const LIGHT_TEXT = "[html[data-workspace-theme=light]_&]:text-slate-900";
const ACTIVE_TONE =
  "border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b]/25 [html[data-workspace-theme=light]_&]:text-[#131f00]";
const PENDING_TONE =
  "border-amber-400/40 bg-amber-400/10 text-amber-300 [html[data-workspace-theme=light]_&]:border-amber-300 [html[data-workspace-theme=light]_&]:bg-amber-50 [html[data-workspace-theme=light]_&]:text-amber-800";
const LOCKED_TONE =
  "border-rose-500/30 bg-rose-500/10 text-rose-400 [html[data-workspace-theme=light]_&]:border-rose-300 [html[data-workspace-theme=light]_&]:bg-rose-50 [html[data-workspace-theme=light]_&]:text-rose-700";
const ICON_BTN =
  "inline-flex size-8 items-center justify-center rounded-lg border transition disabled:opacity-50";

/** Cố vấn đang chờ khóa: ngừng nhận học viên mới, dạy nốt rồi hệ thống tự khóa. */
const isPendingLock = (m) => m.isActive && Boolean(m.lockPending?.requestedAt);

/** Cố vấn đã được duyệt (đang hoạt động, chờ khóa hoặc đã khóa). Hồ sơ chưa duyệt nằm ở trang Duyệt cố vấn. */
function isApprovedMentor(m) {
  return m?.isVerified === true && m?.userId?.role === "mentor" && m?.status !== "closed";
}

function MentorAvatar({ mentor }) {
  const [failed, setFailed] = useState(false);
  const avatar = mentor.userId?.avatar;
  return (
    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-500/20 text-xs font-black text-violet-200 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
      {avatar && !failed ? (
        <img src={avatar} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        getInitials(mentor.userId?.name || "M")
      )}
    </span>
  );
}

export function AdminMentors() {
  const [all, setAll] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [onlineFilter, setOnlineFilter] = useState("");
  const [locking, setLocking] = useState(null);
  const [action, setAction] = useState(null);
  const navigate = useNavigate();

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const res = await tryApi(() => adminApi.getMentors(), { fallback: "Không tải được danh sách cố vấn.", silent: true });
    if (res.success) {
      setAll(res.mentors || []);
      setError("");
    } else if (!silent) {
      setError(res.error || "Không tải được danh sách cố vấn.");
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    // Cập nhật trạng thái online định kỳ, không hiện vòng tải.
    const timer = window.setInterval(() => void load(true), 45_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const mentors = useMemo(() => all.filter(isApprovedMentor), [all]);
  const pendingCount = useMemo(() => filterPendingMentors(all).length, [all]);
  const stats = useMemo(
    () => ({
      active: mentors.filter((m) => m.isActive && !isPendingLock(m)).length,
      pending: mentors.filter(isPendingLock).length,
      locked: mentors.filter((m) => !m.isActive).length,
      paused: mentors.filter((m) => m.isActive && !isPendingLock(m) && m.available === false).length,
    }),
    [mentors],
  );

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return mentors
      .filter((m) => {
        if (statusFilter === "active") return m.isActive && !isPendingLock(m);
        if (statusFilter === "pending") return isPendingLock(m);
        if (statusFilter === "locked") return !m.isActive;
        return true;
      })
      .filter((m) => (onlineFilter === "online" ? m.isOnline : true))
      .filter((m) => {
        if (!q) return true;
        return [m.userId?.name, m.userId?.email, m.title, m.company, ...(m.specialties || [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => Number(b.isActive) - Number(a.isActive) || Number(b.isOnline) - Number(a.isOnline));
  }, [mentors, statusFilter, onlineFilter, searchTerm]);

  const unlock = (mentor) => {
    const pending = isPendingLock(mentor);
    const name = mentor.userId?.name || "cố vấn";
    setAction({
      title: pending ? `Hủy lệnh khóa ${name}?` : `Mở lại cố vấn ${name}?`,
      description: pending
        ? "Cố vấn nhận học viên mới trở lại và hiện lại trên trang công khai. Yêu cầu mentor đã mở lại cho ứng viên khác không tự quay về. Cố vấn nhận thông báo."
        : "Cố vấn vào lại khu vực Mentor, hồ sơ hiện trên trang công khai và nhận lịch mới. Cố vấn nhận thông báo.",
      blocked: !pending && mentor.userId?.isActive === false ? "Tài khoản đăng nhập của cố vấn đang bị khóa. Mở khóa ở trang Người dùng trước." : "",
      confirmLabel: pending ? "Hủy lệnh khóa" : "Mở lại",
      onSubmit: async () => {
        const res = await tryApi(() => adminApi.updateMentorStatus(mentor._id, true), { silent: true });
        if (!res.success) return res.error || "Không cập nhật được cố vấn.";
        toast.success(pending ? "Đã hủy lệnh khóa." : "Đã mở lại cố vấn.");
        setAction(null);
        void load(true);
        return "";
      },
    });
  };
  const toggleStatus = (key) => setStatusFilter((cur) => (cur === key ? "" : key));

  const hasFilter = Boolean(statusFilter || onlineFilter);

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <div className="min-w-0 flex-1">
          <AdminPageHeader title="Cố vấn" />
        </div>
        <AdminPageToolbar
          loading={loading}
          onRefresh={() => void load()}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Tìm tên, email, chuyên môn…"
        />
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminStatGrid4}>
        <StatCard label="Đang hoạt động" value={stats.active} hint={`${stats.paused} cố vấn tạm ngưng nhận lịch`} icon={UserCheck} tone="text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]" active={statusFilter === "active"} onClick={() => toggleStatus("active")} />
        <StatCard label="Chờ khóa" value={stats.pending} hint="Ngừng nhận học viên mới, đang dạy nốt" icon={Hourglass} tone="text-amber-400" active={statusFilter === "pending"} onClick={() => toggleStatus("pending")} />
        <StatCard label="Đã khóa" value={stats.locked} hint="Không nhận lịch, ẩn khỏi trang công khai" icon={UserX} tone="text-rose-400" active={statusFilter === "locked"} onClick={() => toggleStatus("locked")} />
        <StatCard label="Hồ sơ chờ duyệt" value={pendingCount} hint="Mở trang Duyệt cố vấn" icon={Users} tone="text-violet-400" onClick={() => navigate("/admin/mentors/pending")} />
      </motion.div>

      <AdminListFilterBar
        countText={`${filtered.length} / ${mentors.length} cố vấn`}
        showReset={hasFilter}
        onReset={() => {
          setStatusFilter("");
          setOnlineFilter("");
        }}
      >
        <AdminFilterSelect id="mentor-status-filter" label="Trạng thái" value={statusFilter} onChange={setStatusFilter} options={STATUS_OPTIONS} />
        <AdminFilterSelect id="mentor-online-filter" label="Trực tuyến" value={onlineFilter} onChange={setOnlineFilter} options={ONLINE_OPTIONS} />
      </AdminListFilterBar>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
        <div className="max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90">
                <th className={adminThCell}>Cố vấn</th>
                <th className={adminThCell}>Chuyên môn</th>
                <th className={adminThCell}>Trạng thái</th>
                <th className={`${adminThCell} text-center`}>Đánh giá</th>
                <th className={`${adminThCell} text-center`} title="Buổi chờ xác nhận, đã xác nhận hoặc đang diễn ra">
                  Lịch sắp tới
                </th>
                <th className={`${adminThCell} text-center`} title="Số buổi cố vấn vắng mặt đã ghi nhận">
                  Vắng mặt
                </th>
                <th className={`${adminThCell} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && all.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`${adminTdCell} py-16 text-center text-slate-400`}>
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="admin-orbital-loader" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Đang tải danh sách cố vấn…</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className={`${adminTdCell} py-16 text-center`}>
                    <p role="alert" className="font-semibold text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-700">{error}</p>
                    <button
                      type="button"
                      onClick={() => void load()}
                      className="mt-3 text-xs font-bold uppercase tracking-wider text-[#93f72b] hover:underline [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                    >
                      Thử lại
                    </button>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`${adminTdCell} py-16 text-center italic text-slate-400`}>
                    {hasFilter || searchTerm.trim() ? "Không có cố vấn nào khớp bộ lọc." : "Chưa có cố vấn nào được duyệt."}
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const rating = Number(m.stats?.rating) || 0;
                  const reviewCount = Number(m.stats?.reviewCount) || 0;
                  const noShow = Number(m.stats?.noShowCount) || 0;
                  const upcoming = Number(m.upcomingBookings) || 0;
                  return (
                    <tr key={m._id} className={`group border-b border-white/[0.06] transition-colors ${m.isActive ? "" : "opacity-75"}`}>
                      <td className={adminTdCell}>
                        <div className="flex items-center gap-3">
                          <MentorAvatar mentor={m} />
                          <div className="min-w-0">
                            <Link to={`/admin/mentors/${m._id}`} className={`block truncate font-semibold text-white hover:text-violet-300 ${LIGHT_TEXT} [html[data-workspace-theme=light]_&]:hover:text-[#6d28d9]`}>{m.userId?.name || "Chưa đặt tên"}</Link>
                            <p className="truncate text-xs text-slate-400">{m.userId?.email || ""}</p>
                            {m.pendingPricePerHour ? (
                              <Link
                                to={`/admin/mentors/${m._id}`}
                                className="mt-1 inline-flex items-center gap-1 rounded-full border border-violet-400/35 bg-violet-500/12 px-2 py-0.5 text-[10px] font-bold text-violet-300 hover:bg-violet-500/20 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]"
                                title={`Đề xuất giá mới: ${Number(m.pendingPricePerHour).toLocaleString("vi-VN")} đ/giờ`}
                              >
                                <TrendingUp size={11} aria-hidden /> Chờ duyệt đổi giá
                              </Link>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className={`${adminTdCell} max-w-[15rem]`}>
                        <p className={`line-clamp-2 font-medium text-slate-200 ${LIGHT_TEXT}`}>
                          {m.title && m.title !== "Mentor" ? m.title : <span className="italic text-slate-400">Chưa cập nhật</span>}
                        </p>
                        {m.company && m.company.trim() !== "—" ? <p className="truncate text-xs text-slate-400">{m.company}</p> : null}
                      </td>
                      <td className={adminTdCell}>
                        <div className="flex flex-col items-start gap-1.5">
                          {isPendingLock(m) ? (
                            <span title={m.lockPending.reason ? `Lý do: ${m.lockPending.reason}` : undefined}>
                              <StatusPill icon={Hourglass} label="Chờ khóa" toneClass={PENDING_TONE} />
                            </span>
                          ) : (
                            <StatusPill
                              icon={m.isActive ? CheckCircle : Lock}
                              label={m.isActive ? "Hoạt động" : "Đã khóa"}
                              toneClass={m.isActive ? ACTIVE_TONE : LOCKED_TONE}
                            />
                          )}
                          {isPendingLock(m) && Number(m.openLearningPaths) > 0 ? (
                            <span className="text-[11px] font-semibold text-slate-400">{m.openLearningPaths} lộ trình đang dạy nốt</span>
                          ) : null}
                          {m.isActive && !isPendingLock(m) && m.available === false ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 [html[data-workspace-theme=light]_&]:text-amber-700" title="Cố vấn tự tắt nhận lịch trong khu vực Mentor">
                              <PauseCircle size={12} aria-hidden /> Tạm ngưng nhận lịch
                            </span>
                          ) : null}
                          {m.userId?.isActive === false ? (
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${ROSE_TEXT}`}>
                              <Lock size={12} aria-hidden /> Tài khoản đăng nhập bị khóa
                            </span>
                          ) : null}
                          {m.isActive ? (
                            <UserOnlineStatus isOnline={Boolean(m.isOnline)} lastSeenAt={m.lastSeenAt} isActive={m.userId?.isActive !== false} />
                          ) : null}
                        </div>
                      </td>
                      <td className={`${adminTdCell} text-center`}>
                        {reviewCount > 0 ? (
                          <span className="inline-flex flex-col items-center">
                            <span className={`font-bold tabular-nums text-white ${LIGHT_TEXT}`}>
                              <span className="text-amber-400" aria-hidden>★</span> {rating.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                            </span>
                            <span className="text-xs text-slate-400">{reviewCount} lượt</span>
                          </span>
                        ) : (
                          <span className="text-xs italic text-slate-400">Chưa có</span>
                        )}
                      </td>
                      <td className={`${adminTdCell} text-center`}>
                        <span className={`font-bold tabular-nums ${upcoming > 0 ? `text-white ${LIGHT_TEXT}` : "text-slate-500"}`}>{upcoming}</span>
                      </td>
                      <td className={`${adminTdCell} text-center`}>
                        {noShow > 0 ? (
                          <span className="inline-flex rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-700">
                            {noShow}
                          </span>
                        ) : (
                          <span className="text-slate-500">0</span>
                        )}
                      </td>
                      <td className={`${adminTdCell} text-right`}>
                        <div className="flex items-center justify-end gap-1.5">
                          {isPendingLock(m) ? (
                            <button
                              type="button"
                              data-button-surface="none"
                              onClick={() => unlock(m)}
                              title="Hủy lệnh chờ khóa"
                              aria-label={`Hủy lệnh chờ khóa ${m.userId?.name || "cố vấn"}`}
                              className={`${ICON_BTN} border-[#93f72b]/40 text-[#93f72b] hover:bg-[#93f72b]/10 [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:text-[#4d7c0f]`}
                            >
                              <Unlock size={15} />
                            </button>
                          ) : null}
                          {m.isActive ? (
                            <button
                              type="button"
                              data-button-surface="none"
                              onClick={() => setLocking(m)}
                              title="Khóa cố vấn"
                              aria-label={`Khóa ${m.userId?.name || "cố vấn"}`}
                              className={`${ICON_BTN} border-rose-500/30 text-rose-400 hover:bg-rose-500/10 [html[data-workspace-theme=light]_&]:border-rose-200 [html[data-workspace-theme=light]_&]:text-rose-600`}
                            >
                              <Lock size={15} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              data-button-surface="none"
                              onClick={() => unlock(m)}
                              title="Mở lại cố vấn"
                              aria-label={`Mở lại cố vấn ${m.userId?.name || "cố vấn"}`}
                              className={`${ICON_BTN} border-[#93f72b]/40 text-[#93f72b] hover:bg-[#93f72b]/10 [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:text-[#4d7c0f]`}
                            >
                              <Unlock size={15} />
                            </button>
                          )}
                          <Link
                            to={`/admin/mentors/${m._id}`}
                            title="Xem chi tiết"
                            aria-label={`Xem chi tiết ${m.userId?.name || "cố vấn"}`}
                            className={`${ICON_BTN} border-white/10 text-slate-300 hover:border-violet-400 hover:text-violet-300 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:text-slate-600`}
                          >
                            <Eye size={15} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </motion.div>

      <ActionDialog action={action} onClose={() => setAction(null)} />
      {locking ? (
        <MentorLockDialog
          mentor={locking}
          onClose={() => setLocking(null)}
          onLocked={() => {
            setLocking(null);
            void load(true);
          }}
        />
      ) : null}
    </div>
  );
}
