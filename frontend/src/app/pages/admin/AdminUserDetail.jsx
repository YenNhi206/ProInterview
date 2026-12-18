import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Clock,
  Hourglass,
  Inbox,
  Route,
  ScrollText,
  Star,
  Target,
  Wallet,
  Ban,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  Crown,
  FileText,
  GraduationCap,
  Lock,
  Mail,
  Mic,
  Phone,
  Radio,
  ShieldCheck,
  ShieldMinus,
  ShieldPlus,
  Unlock,
  UserRound,
} from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { getInitials, getUser } from "../../utils/auth/auth.js";
import { roleLabel } from "../../utils/auth/roleLabels.js";
import { userRoleCards } from "../../utils/admin/userRoleCards.js";
import { toastApiError, toastApiSuccess, tryApi } from "../../utils/shared/apiToast.js";
import { toastUserLockError } from "../../utils/admin/userLockError.js";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { RefreshIconButton } from "../../components/shared/RefreshIconButton.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { formatLastSeenVi } from "../../components/admin/UserOnlineStatus.jsx";
import { UserLockDialog } from "../../components/admin/UserLockDialog.jsx";
import { UserJourneyPanel } from "../../components/admin/UserJourneyPanel.jsx";
import { AccountClosurePanel } from "../../components/admin/AccountClosurePanel.jsx";
import { adminGlassTable, adminPageWrap, adminStatGrid3, adminStatGrid4 } from "../../components/admin/AdminPageShell.jsx";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const TEXT_STRONG = `text-white ${LIGHT}:text-slate-900`;
const TEXT_MUTED = `text-slate-400 ${LIGHT}:text-slate-500`;
const CARD = `${adminGlassTable} p-5 sm:p-6`;
const SECTION_TITLE = `font-headline text-lg font-extrabold ${TEXT_STRONG}`;

const LOCKED_TONE = `border-rose-500/30 bg-rose-500/10 text-rose-400 ${LIGHT}:border-rose-300 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-700`;
const CLOSED_TONE = `border-white/15 bg-white/5 text-slate-400 ${LIGHT}:border-slate-300 ${LIGHT}:bg-slate-100 ${LIGHT}:text-slate-600`;
const OK_TONE = `border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`;
const ROLE_TONES = {
  admin: `border-[#8037f4]/40 bg-[#8037f4]/20 text-violet-200 ${LIGHT}:border-[#8037f4] ${LIGHT}:bg-[#8037f4] ${LIGHT}:!text-white`,
  mentor: OK_TONE,
  company_moderator: `border-sky-400/40 bg-sky-400/10 text-sky-300 ${LIGHT}:border-sky-300 ${LIGHT}:bg-sky-50 ${LIGHT}:text-sky-800`,
  moderator: `border-amber-400/40 bg-amber-400/10 text-amber-300 ${LIGHT}:border-amber-300 ${LIGHT}:bg-amber-50 ${LIGHT}:text-amber-800`,
  customer: `border-white/10 bg-white/5 text-slate-300 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`,
};

const BTN = "inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-all disabled:opacity-50";
const BTN_DANGER = `${BTN} border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 ${LIGHT}:border-rose-200 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-700 ${LIGHT}:hover:bg-rose-100`;
const BTN_OK = `${BTN} border-[#93f72b]/40 bg-[#93f72b]/15 text-[#93f72b] hover:bg-[#93f72b]/25 ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`;
const BTN_NEUTRAL = `${BTN} border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white ${LIGHT}:text-[#6d28d9] ${LIGHT}:hover:bg-[#efe9fc]`;

/** Icon + màu cho từng thẻ số liệu (khóa trùng `userRoleCards`). */
const CARD_ICONS = {
  plan: [Crown, "text-amber-300"],
  cv: [FileText, "text-violet-300"],
  interview: [Mic, "text-sky-300"],
  learning: [Calendar, "text-[#93f72b]"],
  rating: [Star, "text-amber-300"],
  sessions: [Calendar, "text-[#93f72b]"],
  paths: [Route, "text-sky-300"],
  wallet: [Wallet, "text-[#93f72b]"],
  company: [Building2, "text-sky-300"],
  jobs: [Briefcase, "text-violet-300"],
  applications: [Inbox, "text-amber-300"],
  practices: [Target, "text-[#93f72b]"],
  inReview: [Hourglass, "text-amber-300"],
  resolved: [CheckCircle2, "text-[#93f72b]"],
  questions: [FileText, "text-violet-300"],
  actions: [ScrollText, "text-violet-300"],
  failed: [AlertTriangle, "text-rose-400"],
  last: [Clock, "text-sky-300"],
  missing: [AlertTriangle, "text-amber-300"],
};

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("vi-VN") : "—");
const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const activeMentor = (u) => u.mentor && u.mentor.isVerified && u.mentor.isActive && u.mentor.status === "active";

function copyText(text, msg) {
  void navigator.clipboard.writeText(String(text || "")).then(
    () => toastApiSuccess(msg),
    () => toastApiError("Trình duyệt không cho phép sao chép."),
  );
}

function Avatar({ user }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-violet-500/30 bg-violet-500/20 text-2xl font-black text-violet-200 ${LIGHT}:border-violet-100 ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`}>
      {user.avatar && !failed ? (
        <img src={user.avatar} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        getInitials(user.name || "U")
      )}
    </span>
  );
}

/** Thẻ số liệu: nhãn, giá trị lớn, dòng phụ, thanh tiến độ (nếu có hạn mức). */
function MetricCard({ icon: Icon, label, value, hint, used, limit, to, iconTone = "text-violet-300" }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : null;
  return (
    <div className={`glass-card rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-xl backdrop-blur-md`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <span className={`flex size-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] ${iconTone}`}>
          <Icon size={18} aria-hidden />
        </span>
      </div>
      <p className={`mt-2 truncate text-2xl font-extrabold tabular-nums ${TEXT_STRONG}`} title={value}>{value}</p>
      {pct !== null ? (
        <div className={`mt-3 h-1.5 overflow-hidden rounded-full bg-white/10 ${LIGHT}:bg-slate-200`}>
          <div
            className={`h-full rounded-full ${pct >= 100 ? "bg-rose-500" : "bg-gradient-to-r from-[#8037f4] to-[#93f72b]"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : null}
      {hint ? <p className={`mt-2 text-xs ${TEXT_MUTED}`}>{hint}</p> : null}
      {to ? (
        <Link to={to} className={`mt-2 inline-block text-xs font-bold text-[#93f72b] hover:underline ${LIGHT}:text-[#6d28d9]`}>
          Xem chi tiết →
        </Link>
      ) : null}
    </div>
  );
}

function InfoRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon size={16} className="mt-0.5 shrink-0 text-slate-400" aria-hidden />
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <div className={`mt-0.5 break-words text-sm font-medium ${TEXT_STRONG}`}>{children}</div>
      </div>
    </div>
  );
}

const missing = <span className={`font-normal italic ${TEXT_MUTED}`}>Chưa cập nhật</span>;

export function AdminUserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lockOpen, setLockOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getUserById(id), { fallback: "Không tải được người dùng.", silent: true });
    if (!res.success || !res.user) {
      setError(res.error || "Không tìm thấy người dùng.");
      setUser(null);
    } else {
      setError(null);
      setUser(res.user);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const me = getUser();
  const isSelf = user && String(user._id) === String(me?.id || me?._id || "");
  const closed = Boolean(user?.accountClosedAt);
  const locked = !closed && user?.isActive === false;
  const mentorActive = user ? activeMentor(user) : false;
  const canToggle = user && !closed && user.role !== "admin" && !isSelf && !(mentorActive && !locked);
  const canChangeModerator = user && !closed && ["customer", "moderator"].includes(user.role);

  const unlock = async () => {
    if (!(await confirmDialog({
      title: `Mở khóa ${user.name || user.email}?`,
      message: "Người này đăng nhập và dùng lại các tính năng như trước. Hồ sơ cố vấn đã khóa (nếu có) mở ở trang Cố vấn.",
      confirmLabel: "Mở khóa",
      tone: "primary",
    }))) return;
    setBusy(true);
    const res = await tryApi(() => adminApi.updateUserStatus(user._id, true), { fallback: "Không cập nhật được trạng thái.", silent: true });
    setBusy(false);
    if (!res.success) {
      toastUserLockError(res, navigate, "Không cập nhật được trạng thái.");
      return;
    }
    toastApiSuccess("Đã mở khóa tài khoản.");
    setUser({ ...user, isActive: true, adminLock: null });
  };

  // Hệ thống chỉ 1 Platform Moderator (quyết định #15): server trả 409 kèm email người đang giữ.
  const changeModeratorRole = async () => {
    const grant = user.role === "customer";
    if (!(await confirmDialog({
      title: grant ? "Cấp quyền Platform Moderator?" : "Thu hồi quyền Platform Moderator?",
      message: grant
        ? `${user.name || user.email} sẽ vào khu kiểm định (/moderator) sau khi đăng nhập lại. Hệ thống chỉ có 1 Platform Moderator.`
        : `${user.name || user.email} trở lại tài khoản Ứng viên và không vào khu kiểm định được nữa.`,
      confirmLabel: grant ? "Cấp quyền" : "Thu hồi",
      tone: grant ? "primary" : "danger",
    }))) return;
    const nextRole = grant ? "moderator" : "customer";
    setBusy(true);
    const res = await tryApi(() => adminApi.setUserRole(user._id, nextRole), {
      fallback: "Không đổi được vai trò.",
      successMessage: grant ? "Đã cấp quyền Platform Moderator." : "Đã thu hồi quyền Platform Moderator.",
    });
    setBusy(false);
    if (res.success) setUser({ ...user, role: nextRole });
  };

  const backLink = (
    <Link
      to="/admin/users"
      className={`inline-flex items-center gap-1.5 text-sm font-bold text-slate-400 transition hover:text-white ${LIGHT}:text-slate-500 ${LIGHT}:hover:text-[#6d28d9]`}
    >
      <ArrowLeft size={16} aria-hidden /> Người dùng
    </Link>
  );

  if (loading && !user) {
    return (
      <div className={adminPageWrap}>
        {backLink}
        <div className={`${CARD} animate-pulse`}>
          <div className="flex gap-5">
            <div className="size-20 rounded-2xl bg-white/10" />
            <div className="flex-1 space-y-3">
              <div className="h-6 w-56 rounded bg-white/10" />
              <div className="h-4 w-72 rounded bg-white/10" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className={adminPageWrap}>
        {backLink}
        <div className={`${CARD} text-center`}>
          <p className={`text-base font-bold ${TEXT_STRONG}`}>{error || "Không tìm thấy người dùng."}</p>
          <button type="button" onClick={() => void load()} className={`${BTN_NEUTRAL} mt-4`}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }

const cards = userRoleCards(user);

  return (
    <div className={adminPageWrap}>
      <div className="flex items-center justify-between gap-3">
        {backLink}
        <RefreshIconButton onClick={() => void load()} loading={loading} />
      </div>

      {/* Hồ sơ + thao tác */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <Avatar user={user} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill icon={UserRound} label={roleLabel(user.role)} toneClass={ROLE_TONES[user.role] || ROLE_TONES.customer} />
              {closed ? (
                <StatusPill icon={Ban} label="Đã đóng tài khoản" toneClass={CLOSED_TONE} />
              ) : locked ? (
                <StatusPill icon={Lock} label="Đã khóa" toneClass={LOCKED_TONE} />
              ) : (
                <StatusPill icon={CheckCircle2} label="Đang hoạt động" toneClass={OK_TONE} />
              )}
              {!closed && !locked && user.isOnline ? <StatusPill icon={Radio} label="Đang online" toneClass={OK_TONE} /> : null}
              {isSelf ? (
                <span className={`rounded-full border border-violet-400/40 bg-violet-500/15 px-2.5 py-1 text-xs font-bold text-violet-200 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`}>
                  Bạn
                </span>
              ) : null}
            </div>
            <h2 className={`mt-2 font-headline text-2xl font-black sm:text-3xl ${TEXT_STRONG}`}>{user.name || "Chưa đặt tên"}</h2>
            <div className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${TEXT_MUTED}`}>
              <span className="inline-flex items-center gap-1.5">
                <Mail size={15} aria-hidden /> {user.email}
                <button
                  type="button"
                  title="Sao chép email"
                  aria-label="Sao chép email"
                  data-button-surface="none"
                  onClick={() => copyText(user.email, "Đã sao chép email.")}
                  className="rounded p-1 hover:bg-white/10 hover:text-white"
                >
                  <Copy size={13} aria-hidden />
                </button>
              </span>
              <span className={`inline-flex items-center gap-1 text-xs font-semibold ${user.isEmailVerified ? `text-[#93f72b] ${LIGHT}:text-[#4d7c0f]` : `text-amber-300 ${LIGHT}:text-amber-700`}`}>
                <ShieldCheck size={13} aria-hidden /> {user.isEmailVerified ? "Email đã xác minh" : "Email chưa xác minh"}
              </span>
              {user.hasGoogleLogin ? <span className="text-xs font-semibold">· Đăng nhập Google</span> : null}
            </div>
            <p className={`mt-2 text-xs ${TEXT_MUTED}`}>
              Tham gia {fmtDate(user.createdAt)} · Đăng nhập gần nhất {user.lastLoginAt ? fmtDateTime(user.lastLoginAt) : "chưa ghi nhận"}
              {!user.isOnline && user.lastSeenAt ? ` · Hoạt động ${formatLastSeenVi(user.lastSeenAt).toLowerCase()}` : ""}
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col lg:items-stretch">
            {canToggle && !locked ? (
              <button type="button" disabled={busy} onClick={() => setLockOpen(true)} className={BTN_DANGER}>
                <Lock size={16} aria-hidden /> Khóa tài khoản
              </button>
            ) : null}
            {canToggle && locked ? (
              <button type="button" disabled={busy} onClick={() => void unlock()} className={BTN_OK}>
                <Unlock size={16} aria-hidden /> Mở khóa
              </button>
            ) : null}
            {mentorActive && !locked && user.mentor?._id ? (
              <Link to={`/admin/mentors/${user.mentor._id}`} className={BTN_NEUTRAL} title="Cố vấn đang hoạt động: khóa ở trang Cố vấn để xử lý lịch hẹn và lộ trình">
                <GraduationCap size={16} aria-hidden /> Mở trang Cố vấn
              </Link>
            ) : null}
            {canChangeModerator ? (
              <button type="button" disabled={busy} onClick={() => void changeModeratorRole()} className={BTN_NEUTRAL}>
                {user.role === "customer" ? <ShieldPlus size={16} aria-hidden /> : <ShieldMinus size={16} aria-hidden />}
                {user.role === "customer" ? "Cấp quyền Platform Moderator" : "Thu hồi quyền Moderator"}
              </button>
            ) : null}
          </div>
        </div>

        {locked ? (
          <div className={`mt-5 rounded-xl border px-4 py-3 text-sm ${LOCKED_TONE}`}>
            <p className="font-bold">
              Tài khoản bị khóa{user.adminLock?.lockedAt ? ` từ ${fmtDateTime(user.adminLock.lockedAt)}` : ""}.
            </p>
            <p className="mt-0.5">Lý do: {user.adminLock?.reason || "không ghi lý do (khóa trước khi bắt buộc nhập lý do)"}</p>
          </div>
        ) : null}
        {closed ? (
          <div className={`mt-5 rounded-xl border px-4 py-3 text-sm ${CLOSED_TONE}`}>
            Tài khoản đã đóng vĩnh viễn ngày {fmtDate(user.accountClosedAt)}. Lịch sử giao dịch được giữ để đối soát.
          </div>
        ) : null}
        {user.role === "admin" && !isSelf ? (
          <p className={`mt-4 text-xs ${TEXT_MUTED}`}>Tài khoản quản trị không khóa ở đây; cấp / thu hồi quyền admin bằng script vận hành.</p>
        ) : null}
      </motion.div>

      {/* Số liệu theo vai trò */}
      <div className={cards.length === 4 ? adminStatGrid4 : cards.length === 3 ? adminStatGrid3 : "grid gap-4 sm:grid-cols-2 lg:grid-cols-4"}>
        {cards.map((c) => (
          <MetricCard key={c.key} icon={CARD_ICONS[c.key]?.[0] ?? Calendar} iconTone={CARD_ICONS[c.key]?.[1]} {...c} />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Hồ sơ cá nhân */}
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`${CARD} lg:col-span-1`}>
          <h3 className={SECTION_TITLE}>Thông tin liên hệ</h3>
          <div className={`mt-3 divide-y divide-white/5 ${LIGHT}:divide-slate-100`}>
            <InfoRow icon={Phone} label="Số điện thoại">{user.phone || missing}</InfoRow>
            {user.role === "customer" ? (
              <>
                <InfoRow icon={UserRound} label="Vị trí mong muốn">{user.desiredPosition || user.position || missing}</InfoRow>
                <InfoRow icon={BookOpen} label="Trường">{user.school || missing}</InfoRow>
              </>
            ) : null}
            {user.role === "mentor" ? (
              <InfoRow icon={UserRound} label="Chức danh">{user.position || missing}</InfoRow>
            ) : null}
            {user.role === "company_moderator" ? (
              <InfoRow icon={Building2} label="Công ty phụ trách">
                {user.company ? (
                  <span>
                    {user.company.name}
                    {user.company.status === "suspended" ? <span className="ml-1.5 text-xs text-rose-400">(đang tạm ngưng)</span> : null}
                  </span>
                ) : (
                  missing
                )}
              </InfoRow>
            ) : ["customer", "mentor"].includes(user.role) && user.currentCompany ? (
              <InfoRow icon={Building2} label="Công ty hiện tại">{user.currentCompany}</InfoRow>
            ) : null}
            {user.role === "mentor" && user.mentor?._id ? (
              <InfoRow icon={GraduationCap} label="Hồ sơ cố vấn">
                <Link to={`/admin/mentors/${user.mentor._id}`} className={`font-bold text-[#93f72b] hover:underline ${LIGHT}:text-[#6d28d9]`}>
                  {user.mentor.isVerified ? (user.mentor.isActive ? "Đang hoạt động" : "Đã khóa") : "Chờ duyệt"} · Xem chi tiết →
                </Link>
              </InfoRow>
            ) : null}
          </div>
        </motion.section>

        {/* Hành trình */}
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`${CARD} lg:col-span-2`}>
          <h3 className={SECTION_TITLE}>Hành trình 30 ngày gần nhất</h3>
          <p className={`mb-4 mt-1 text-xs ${TEXT_MUTED}`}>Trang người dùng đã ghé và thao tác chính, lấy từ dữ liệu theo dõi thật.</p>
          <UserJourneyPanel userId={user._id} />
        </motion.section>
      </div>

      {user.role !== "admin" ? <AccountClosurePanel userId={user._id} onClosed={() => void load()} /> : null}

      {lockOpen ? (
        <UserLockDialog
          user={user}
          onClose={() => setLockOpen(false)}
          onLocked={(updated) => {
            setLockOpen(false);
            setUser({ ...user, isActive: false, adminLock: updated?.adminLock ?? { reason: "", lockedAt: new Date().toISOString() } });
          }}
        />
      ) : null}
    </div>
  );
}
