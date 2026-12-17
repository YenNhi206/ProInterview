import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { Ban, Crown, Eye, Lock, Unlock, UserCheck, UserX, Users } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { toastApiSuccess, tryApi } from "../../utils/shared/apiToast.js";
import { getInitials, getUser } from "../../utils/auth/auth.js";
import { roleLabel } from "../../utils/auth/roleLabels.js";
import { planDisplayName } from "../../utils/plans/planQueue.js";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { UserOnlineStatus } from "../../components/admin/UserOnlineStatus.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { UserLockDialog } from "../../components/admin/UserLockDialog.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import {
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid4,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";

const ROLE_OPTIONS = [
  { id: "", label: "Mọi vai trò" },
  ...["customer", "mentor", "company_moderator", "moderator", "admin"].map((r) => ({ id: r, label: roleLabel(r) })),
];
const STATUS_OPTIONS = [
  { id: "", label: "Mọi trạng thái" },
  { id: "active", label: "Đang hoạt động" },
  { id: "online", label: "Đang online" },
  { id: "locked", label: "Đã khóa" },
  { id: "closed", label: "Đã đóng" },
];
const PLAN_OPTIONS = [
  { id: "", label: "Mọi gói" },
  { id: "paid", label: "Pro / Elite còn hạn" },
  { id: "expired", label: "Gói trả phí đã hết hạn" },
  { id: "free", label: "Miễn phí" },
];

const LIGHT = "[html[data-workspace-theme=light]_&]";
const LIGHT_TEXT = `${LIGHT}:text-slate-900`;
const LOCKED_TONE = `border-rose-500/30 bg-rose-500/10 text-rose-400 ${LIGHT}:border-rose-300 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-700`;
const CLOSED_TONE = `border-white/15 bg-white/5 text-slate-400 ${LIGHT}:border-slate-300 ${LIGHT}:bg-slate-100 ${LIGHT}:text-slate-600`;
const ROLE_TONES = {
  admin: `border-[#8037f4]/40 bg-[#8037f4]/20 text-violet-200 ${LIGHT}:border-[#8037f4] ${LIGHT}:bg-[#8037f4] ${LIGHT}:!text-white`,
  mentor: `border-[#93f72b]/40 bg-[#93f72b]/15 text-[#93f72b] ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`,
  company_moderator: `border-sky-400/40 bg-sky-400/10 text-sky-300 ${LIGHT}:border-sky-300 ${LIGHT}:bg-sky-50 ${LIGHT}:text-sky-800`,
  moderator: `border-amber-400/40 bg-amber-400/10 text-amber-300 ${LIGHT}:border-amber-300 ${LIGHT}:bg-amber-50 ${LIGHT}:text-amber-800`,
  customer: `border-white/10 bg-white/5 text-slate-300 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`,
};
const ICON_BTN = "inline-flex size-8 items-center justify-center rounded-lg border transition disabled:opacity-40";
const BTN_NEUTRAL = `${ICON_BTN} border-white/15 text-slate-300 hover:bg-white/10 hover:text-white ${LIGHT}:border-[#ddd3f5] ${LIGHT}:text-[#6d28d9] ${LIGHT}:hover:bg-[#efe9fc]`;
const BTN_DANGER = `${ICON_BTN} border-rose-400/40 text-rose-300 hover:bg-rose-500/10 ${LIGHT}:border-rose-200 ${LIGHT}:text-rose-600 ${LIGHT}:hover:bg-rose-50`;
const BTN_OK = `${ICON_BTN} border-[#93f72b]/40 text-[#93f72b] hover:bg-[#93f72b]/10 ${LIGHT}:border-[#7fd925] ${LIGHT}:text-[#4d7c0f]`;

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("vi-VN") : "");
const isClosed = (u) => Boolean(u.accountClosedAt);
const isLocked = (u) => !isClosed(u) && u.isActive === false;
const hasPaidPlan = (u) => u.plan && u.plan !== "free";
/** Cố vấn đã duyệt, chưa khóa: khóa phải làm ở trang Cố vấn (hủy lịch, hoàn tiền, lộ trình). */
const activeMentor = (u) => u.mentor && u.mentor.isVerified && u.mentor.isActive && u.mentor.status === "active";

function StatCard({ label, value, icon: Icon, iconTone, hint }) {
  return (
    <div
      title={hint}
      className="glass-card flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6 shadow-xl backdrop-blur-md transition-all hover:border-violet-500/30"
    >
      <div className="min-w-0">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <h3 className={`text-3xl font-extrabold tracking-tight text-white sm:text-4xl ${LIGHT_TEXT}`}>{value}</h3>
      </div>
      <div className={`flex size-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] sm:size-14 ${iconTone}`}>
        <Icon size={24} strokeWidth={2.2} aria-hidden />
      </div>
    </div>
  );
}

function UserAvatar({ user }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-500/20 text-xs font-black text-violet-200 ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`}>
      {user.avatar && !failed ? (
        <img src={user.avatar} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        getInitials(user.name || "U")
      )}
    </span>
  );
}

function PlanCell({ user }) {
  if (!hasPaidPlan(user)) return <span className="text-xs text-slate-400">Miễn phí</span>;
  return (
    <div>
      <p className={`inline-flex items-center gap-1 text-sm font-semibold ${user.planActive ? `text-white ${LIGHT_TEXT}` : "text-slate-400 line-through"}`}>
        <Crown size={13} className={user.planActive ? "text-amber-400" : "text-slate-500"} aria-hidden /> {planDisplayName(user.plan)}
      </p>
      {user.planExpiresAt ? (
        <p className={`text-xs ${user.planActive ? "text-slate-400" : `text-rose-400 ${LIGHT}:text-rose-700`}`}>
          {user.planActive ? "Đến" : "Hết hạn"} {fmtDate(user.planExpiresAt)}
        </p>
      ) : null}
    </div>
  );
}

function StatusCell({ user }) {
  if (isClosed(user)) return <StatusPill icon={Ban} label={`Đã đóng ${fmtDate(user.accountClosedAt)}`} toneClass={CLOSED_TONE} />;
  if (isLocked(user)) {
    return (
      <div className="flex flex-col items-start gap-1">
        <StatusPill icon={Lock} label="Đã khóa" toneClass={LOCKED_TONE} />
        {user.adminLock?.reason ? (
          <p className="line-clamp-2 max-w-[13rem] text-[11px] text-slate-400" title={user.adminLock.reason}>
            {user.adminLock.reason}
          </p>
        ) : null}
      </div>
    );
  }
  return <UserOnlineStatus isOnline={Boolean(user.isOnline)} lastSeenAt={user.lastSeenAt} isActive />;
}

export function AdminUsers() {
  const me = getUser();
  const myId = String(me?.id || me?._id || "");
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [locking, setLocking] = useState(null);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const res = await tryApi(() => adminApi.getUsers(), { fallback: "Không tải được danh sách người dùng.", silent: true });
    if (res.success) {
      setUsers(res.users || []);
      setTotal(res.total ?? (res.users || []).length);
      setError("");
    } else if (!silent) {
      setError(res.error || "Không tải được danh sách người dùng.");
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    // Cập nhật trạng thái online định kỳ, không hiện vòng tải.
    const timer = window.setInterval(() => void load(true), 45_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const stats = useMemo(
    () => ({
      candidates: users.filter((u) => u.role === "customer" && !isClosed(u)).length,
      paid: users.filter((u) => u.planActive && !isClosed(u)).length,
      locked: users.filter(isLocked).length,
    }),
    [users],
  );

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return users
      .filter((u) => (roleFilter ? u.role === roleFilter : true))
      .filter((u) => {
        if (statusFilter === "active") return !isClosed(u) && u.isActive !== false;
        if (statusFilter === "online") return !isClosed(u) && u.isActive !== false && u.isOnline;
        if (statusFilter === "locked") return isLocked(u);
        if (statusFilter === "closed") return isClosed(u);
        return true;
      })
      .filter((u) => {
        if (planFilter === "paid") return u.planActive;
        if (planFilter === "expired") return hasPaidPlan(u) && !u.planActive;
        if (planFilter === "free") return !hasPaidPlan(u);
        return true;
      })
      .filter((u) => (q ? [u.name, u.email, u.company?.name].filter(Boolean).join(" ").toLowerCase().includes(q) : true))
      .sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)));
  }, [users, roleFilter, statusFilter, planFilter, searchTerm]);

  const unlock = async (user) => {
    const ok = await confirmDialog({
      title: `Mở khóa ${user.name || user.email}?`,
      message:
        user.role === "mentor" && user.mentor?.isVerified
          ? "Người này đăng nhập lại được. Hồ sơ cố vấn vẫn khóa: mở ở trang Cố vấn nếu muốn họ nhận học viên trở lại."
          : "Người này đăng nhập và dùng lại các tính năng như trước.",
      confirmLabel: "Mở khóa",
      tone: "primary",
    });
    if (!ok) return;
    setBusyId(user._id);
    const res = await tryApi(() => adminApi.updateUserStatus(user._id, true), { fallback: "Không mở khóa được tài khoản." });
    setBusyId("");
    if (res.success) {
      toastApiSuccess("Đã mở khóa tài khoản");
      void load(true);
    }
  };

  const hasFilter = Boolean(roleFilter || statusFilter || planFilter);

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <div className="min-w-0 flex-1">
          <h2 className={`font-headline text-3xl font-black uppercase tracking-tighter text-white ${LIGHT_TEXT}`}>
            <span className="admin-title-accent text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">Người dùng</span>
          </h2>
        </div>
        <AdminPageToolbar
          loading={loading}
          onRefresh={() => void load()}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Tìm tên, email, công ty…"
        />
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminStatGrid4}>
        <StatCard label="Tổng tài khoản" value={total} icon={Users} iconTone="text-violet-400" />
        <StatCard label="Ứng viên" value={stats.candidates} icon={UserCheck} iconTone={`text-[#93f72b] ${LIGHT}:text-[#6d28d9]`} />
        <StatCard label="Pro / Elite còn hạn" value={stats.paid} icon={Crown} iconTone="text-amber-400" />
        <StatCard label="Đã khóa" value={stats.locked} icon={UserX} iconTone="text-rose-400" />
      </motion.div>

      <AdminListFilterBar
        countText={`${filtered.length} / ${total} tài khoản${users.length < total ? ` (đang xem ${users.length} mới nhất)` : ""}`}
        showReset={hasFilter}
        onReset={() => {
          setRoleFilter("");
          setStatusFilter("");
          setPlanFilter("");
        }}
      >
        <AdminFilterSelect id="user-role-filter" label="Vai trò" value={roleFilter} onChange={setRoleFilter} options={ROLE_OPTIONS} />
        <AdminFilterSelect id="user-status-filter" label="Trạng thái" value={statusFilter} onChange={setStatusFilter} options={STATUS_OPTIONS} />
        <AdminFilterSelect id="user-plan-filter" label="Gói" value={planFilter} onChange={setPlanFilter} options={PLAN_OPTIONS} />
      </AdminListFilterBar>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
        <div className="max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90">
                <th className={adminThCell}>Người dùng</th>
                <th className={adminThCell}>Vai trò</th>
                <th className={adminThCell}>Gói</th>
                <th className={adminThCell}>Trạng thái</th>
                <th className={`${adminThCell} whitespace-nowrap`}>Tham gia</th>
                <th className={`${adminThCell} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`${adminTdCell} py-16 text-center text-slate-400`}>
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="admin-orbital-loader" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Đang tải người dùng…</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={6} className={`${adminTdCell} py-16 text-center`}>
                    <p role="alert" className={`font-semibold text-rose-400 ${LIGHT}:text-rose-700`}>{error}</p>
                    <button
                      type="button"
                      onClick={() => void load()}
                      className={`mt-3 text-xs font-bold uppercase tracking-wider text-[#93f72b] hover:underline ${LIGHT}:text-[#6d28d9]`}
                    >
                      Thử lại
                    </button>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className={`${adminTdCell} py-16 text-center italic text-slate-400`}>
                    {hasFilter || searchTerm.trim() ? "Không có tài khoản nào khớp bộ lọc." : "Chưa có người dùng."}
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const self = String(u._id) === myId;
                  const busy = busyId === u._id;
                  return (
                    <tr key={u._id} className={`border-b border-white/[0.06] transition-colors ${isLocked(u) || isClosed(u) ? "opacity-75" : ""}`}>
                      <td className={`${adminTdCell} max-w-[20rem]`}>
                        <div className="flex items-center gap-3">
                          <UserAvatar user={u} />
                          <div className="min-w-0">
                            <Link
                              to={`/admin/users/${u._id}`}
                              className={`block truncate font-semibold text-white hover:text-violet-300 ${LIGHT_TEXT} ${LIGHT}:hover:text-[#6d28d9]`}
                            >
                              {u.name || "Chưa đặt tên"}
                              {self ? <span className="ml-1.5 text-[10px] font-bold uppercase text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">Bạn</span> : null}
                            </Link>
                            <p className="truncate text-xs text-slate-400">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className={adminTdCell}>
                        <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${ROLE_TONES[u.role] || ROLE_TONES.customer}`}>
                          {roleLabel(u.role)}
                        </span>
                        {u.company?.name ? <p className="mt-1 max-w-[11rem] truncate text-xs text-slate-400">{u.company.name}</p> : null}
                        {u.mentor && !u.mentor.isVerified ? <p className="mt-1 text-xs text-slate-400">Hồ sơ chờ duyệt</p> : null}
                        {u.mentor?.lockPending ? <p className={`mt-1 text-xs text-amber-300 ${LIGHT}:text-amber-700`}>Cố vấn chờ khóa</p> : null}
                      </td>
                      <td className={adminTdCell}>
                        <PlanCell user={u} />
                      </td>
                      <td className={adminTdCell}>
                        <StatusCell user={u} />
                      </td>
                      <td className={`${adminTdCell} whitespace-nowrap text-xs text-slate-400`}>{fmtDate(u.createdAt)}</td>
                      <td className={adminTdCell}>
                        <div className="flex items-center justify-end gap-2">
                          {isClosed(u) || u.role === "admin" || self ? null : isLocked(u) ? (
                            <button
                              type="button"
                              data-button-surface="none"
                              disabled={busy}
                              onClick={() => void unlock(u)}
                              title="Mở khóa tài khoản"
                              aria-label={`Mở khóa ${u.name || u.email}`}
                              className={BTN_OK}
                            >
                              <Unlock size={15} />
                            </button>
                          ) : activeMentor(u) ? (
                            <Link
                              to={`/admin/mentors/${u.mentor._id}`}
                              title="Cố vấn đang hoạt động: khóa ở trang Cố vấn để xử lý lịch hẹn và hoàn tiền"
                              aria-label={`Khóa cố vấn ${u.name || u.email} ở trang Cố vấn`}
                              className={BTN_DANGER}
                            >
                              <Lock size={15} />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              data-button-surface="none"
                              onClick={() => setLocking(u)}
                              title="Khóa tài khoản"
                              aria-label={`Khóa ${u.name || u.email}`}
                              className={BTN_DANGER}
                            >
                              <Lock size={15} />
                            </button>
                          )}
                          <Link to={`/admin/users/${u._id}`} title="Chi tiết người dùng" aria-label={`Chi tiết ${u.name || u.email}`} className={BTN_NEUTRAL}>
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

      {locking ? (
        <UserLockDialog
          user={locking}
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
