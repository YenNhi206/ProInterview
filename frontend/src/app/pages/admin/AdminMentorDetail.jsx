import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Ban,
  Banknote,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  ExternalLink,
  Hourglass,
  Lock,
  Mail,
  PauseCircle,
  Route,
  Star,
  TrendingUp,
  Unlock,
  UserRound,
  Wallet,
  XCircle,
} from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { avatarSrc } from "../../utils/shared/mediaUrl.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { planDisplayName } from "../../utils/plans/planQueue.js";
import { roleLabel } from "../../utils/auth/roleLabels.js";
import { RefreshIconButton } from "../../components/shared/RefreshIconButton.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { UserOnlineStatus } from "../../components/admin/UserOnlineStatus.jsx";
import { MentorLockDialog } from "../../components/admin/MentorLockDialog.jsx";
import { adminGlassTable, adminPageWrap, adminStatGrid4 } from "../../components/admin/AdminPageShell.jsx";
import {
  ActionDialog,
  BOX,
  LIME_TEXT,
  ROSE_TEXT,
  TEXT_MUTED,
  TEXT_STRONG,
  TONE,
  VIOLET_TEXT,
  copyText,
  fmtDateTime,
} from "../../components/admin/AdminTransferKit.jsx";

const LIGHT = "[html[data-workspace-theme=light]_&]";
const CARD = `${adminGlassTable} p-5 sm:p-6`;
const SECTION_TITLE = `font-headline text-lg font-extrabold ${TEXT_STRONG}`;
const AMBER_TONE = `border-amber-400/40 bg-amber-400/10 text-amber-300 ${LIGHT}:border-amber-300 ${LIGHT}:bg-amber-50 ${LIGHT}:text-amber-800`;
const BTN = "inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-all disabled:opacity-50";
const BTN_DANGER = `${BTN} border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 ${LIGHT}:border-rose-200 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-700 ${LIGHT}:hover:bg-rose-100`;
const BTN_OK = `${BTN} border-[#93f72b]/40 bg-[#93f72b]/15 text-[#93f72b] hover:bg-[#93f72b]/25 ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`;
const BTN_NEUTRAL = `${BTN} border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10 ${LIGHT}:border-[#ddd3f5] ${LIGHT}:bg-white ${LIGHT}:text-[#6d28d9] ${LIGHT}:hover:bg-[#efe9fc]`;
const INPUT = `mt-1 block w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-violet-500/50 ${LIGHT}:border-slate-300 ${LIGHT}:bg-white ${LIGHT}:text-slate-900`;

/** Trạng thái hồ sơ cố vấn theo thứ tự ưu tiên: đã đóng, chưa duyệt, chờ khóa, đã khóa, hoạt động. */
function mentorState(m) {
  if (m.status === "closed") return { key: "closed", label: "Đã đóng", icon: Ban, tone: TONE.muted };
  if (m.isVerified !== true) {
    return m.adminReview?.status === "rejected"
      ? { key: "rejected", label: "Hồ sơ bị từ chối", icon: XCircle, tone: TONE.alert }
      : { key: "applying", label: "Hồ sơ chờ duyệt", icon: Hourglass, tone: TONE.wait };
  }
  if (m.isActive && m.lockPending?.requestedAt) return { key: "pendingLock", label: "Chờ khóa", icon: Hourglass, tone: AMBER_TONE };
  if (!m.isActive || m.status === "suspended") return { key: "locked", label: "Đã khóa", icon: Lock, tone: TONE.alert };
  return { key: "active", label: "Đang hoạt động", icon: CheckCircle2, tone: TONE.ok };
}

/** Ô tỉ lệ phí (0..1) → chuỗi % cho ô nhập; trống nghĩa là dùng phí chuẩn. */
const rateToPct = (r) => (Number.isFinite(Number(r)) && r !== null && r !== "" ? String(Math.round(Number(r) * 1000) / 10) : "");

/** Chuỗi % → tỉ lệ; `undefined` khi không hợp lệ (0–100). */
function pctToRate(text) {
  const t = String(text).trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n / 100 : undefined;
}

function MetricCard({ icon: Icon, label, value, hint, iconTone }) {
  return (
    <div className="glass-card rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
        <span className={`flex size-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] ${iconTone}`}>
          <Icon size={18} aria-hidden />
        </span>
      </div>
      <p className={`mt-2 truncate text-2xl font-extrabold tabular-nums ${TEXT_STRONG}`} title={String(value)}>{value}</p>
      {hint ? <p className={`mt-2 text-xs ${TEXT_MUTED}`}>{hint}</p> : null}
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

export function AdminMentorDetail() {
  const { id } = useParams();
  const [mentor, setMentor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lockOpen, setLockOpen] = useState(false);
  const [action, setAction] = useState(null);
  const [bookingFeePct, setBookingFeePct] = useState("");
  const [courseFeePct, setCourseFeePct] = useState("");
  const [feeError, setFeeError] = useState("");
  const [feeBusy, setFeeBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getMentorById(id), { fallback: "Không tải được cố vấn.", silent: true });
    if (!res.success || !res.mentor) {
      setError(res.error || "Không tìm thấy cố vấn.");
      setMentor(null);
    } else {
      setError(null);
      setMentor(res.mentor);
      setBookingFeePct(rateToPct(res.mentor.pricing?.platformFeeRate));
      setCourseFeePct(rateToPct(res.mentor.pricing?.coursePlatformFeeRate));
      setFeeError("");
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Gọi API rồi tải lại trang: phản hồi của các thao tác không kèm tài khoản và số liệu đã ghép. */
  const run = async (call, successMessage) => {
    const res = await tryApi(call, { silent: true });
    if (!res.success) return res.error || "Không thực hiện được thao tác.";
    toast.success(successMessage);
    setAction(null);
    void load();
    return "";
  };

  const backLink = (
    <Link
      to="/admin/mentors"
      className={`inline-flex items-center gap-1.5 text-sm font-bold text-slate-400 transition hover:text-white ${LIGHT}:text-slate-500 ${LIGHT}:hover:text-[#6d28d9]`}
    >
      <ArrowLeft size={16} aria-hidden /> Cố vấn
    </Link>
  );

  if (!mentor) {
    return (
      <div className={adminPageWrap}>
        {backLink}
        <div className={`${CARD} ${loading ? "animate-pulse" : "text-center"}`}>
          {loading ? (
            <div className="flex gap-5">
              <div className="size-20 rounded-2xl bg-white/10" />
              <div className="flex-1 space-y-3">
                <div className="h-6 w-56 rounded bg-white/10" />
                <div className="h-4 w-72 rounded bg-white/10" />
              </div>
            </div>
          ) : (
            <>
              <p className={`text-base font-bold ${TEXT_STRONG}`}>{error || "Không tìm thấy cố vấn."}</p>
              <button type="button" onClick={() => void load()} className={`${BTN_NEUTRAL} mt-4`}>Thử lại</button>
            </>
          )}
        </div>
      </div>
    );
  }

  const state = mentorState(mentor);
  const owner = mentor.userId || {};
  const ownerLocked = owner.isActive === false;
  const name = owner.name || mentor.name || "Cố vấn";
  const expertise = (mentor.specialties || []).filter(Boolean);
  const rating = Number(mentor.stats?.rating) || 0;
  const reviewCount = Number(mentor.stats?.reviewCount) || 0;
  const sessions = Number(mentor.stats?.sessionsCount) || 0;
  const noShow = Number(mentor.stats?.noShowCount) || 0;
  const upcoming = Number(mentor.upcomingBookings) || 0;
  const openPaths = Number(mentor.openLearningPaths) || 0;
  const finance = mentor.finance || {};
  const editable = state.key !== "closed";
  const paused = state.key === "active" && mentor.available === false;

  const reopen = () =>
    setAction({
      title: `Mở lại cố vấn ${name}?`,
      description: "Cố vấn vào lại khu vực Mentor, hồ sơ hiện trên trang công khai và nhận lịch mới. Cố vấn nhận thông báo.",
      blocked: ownerLocked ? "Tài khoản đăng nhập của cố vấn đang bị khóa. Mở khóa ở trang Người dùng trước." : "",
      confirmLabel: "Mở lại",
      onSubmit: () => run(() => adminApi.updateMentorStatus(mentor._id, true), "Đã mở lại cố vấn."),
    });

  const cancelPendingLock = () =>
    setAction({
      title: "Hủy lệnh khóa?",
      description: "Cố vấn nhận học viên mới trở lại và hiện lại trên trang công khai. Yêu cầu mentor đã mở lại cho ứng viên khác không tự quay về.",
      confirmLabel: "Hủy lệnh khóa",
      onSubmit: () => run(() => adminApi.updateMentorStatus(mentor._id, true), "Đã hủy lệnh khóa."),
    });

  const approvePrice = () =>
    setAction({
      title: "Duyệt mức giá mới?",
      description: "Giá mới áp dụng cho lịch đặt sau khi duyệt; lịch đã đặt giữ giá cũ. Cố vấn nhận thông báo.",
      details: (
        <>
          <p>Hiện tại: <b className={TEXT_STRONG}>{formatVnd(mentor.pricePerHour)}</b> / giờ</p>
          <p>Đề xuất: <b className={LIME_TEXT}>{formatVnd(mentor.pendingPricePerHour)}</b> / giờ</p>
        </>
      ),
      confirmLabel: "Duyệt giá mới",
      onSubmit: () => run(() => adminApi.approveMentorPrice(mentor._id), "Đã duyệt mức giá mới."),
    });

  const rejectPrice = () =>
    setAction({
      title: "Từ chối mức giá mới?",
      description: "Giá hiện tại giữ nguyên. Lý do được gửi kèm thông báo cho cố vấn.",
      details: <p>Đề xuất: <b className={TEXT_STRONG}>{formatVnd(mentor.pendingPricePerHour)}</b> / giờ</p>,
      field: { label: "Lý do từ chối", placeholder: "Ví dụ: cao hơn mặt bằng cố vấn cùng kinh nghiệm", minLength: 5 },
      confirmLabel: "Từ chối",
      danger: true,
      onSubmit: (reason) => run(() => adminApi.rejectMentorPrice(mentor._id, reason), "Đã từ chối yêu cầu đổi giá."),
    });

  const saveFees = async (clear = false) => {
    const b = clear ? null : pctToRate(bookingFeePct);
    const c = clear ? null : pctToRate(courseFeePct);
    if (b === undefined || c === undefined) {
      setFeeError("Nhập số từ 0 đến 100, hoặc để trống để dùng phí chuẩn.");
      return;
    }
    setFeeError("");
    setFeeBusy(true);
    const err = await run(
      () => adminApi.updateMentorCommission(mentor._id, { bookingPlatformFeeRate: b, coursePlatformFeeRate: c }),
      clear ? "Đã trở về phí chuẩn." : "Đã lưu mức phí theo hợp đồng.",
    );
    setFeeBusy(false);
    if (err) setFeeError(err);
  };

  const hasOverride = mentor.pricing?.platformFeeRate != null || mentor.pricing?.coursePlatformFeeRate != null;

  return (
    <div className={adminPageWrap}>
      <div className="flex items-center justify-between gap-3">
        {backLink}
        <RefreshIconButton onClick={() => void load()} loading={loading} />
      </div>

      {/* Hồ sơ + thao tác */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          <img
            src={avatarSrc(mentor.avatar || owner.avatar)}
            alt=""
            className={`size-20 shrink-0 rounded-2xl border-2 border-violet-500/30 object-cover ${LIGHT}:border-violet-100`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill icon={state.icon} label={state.label} toneClass={state.tone} />
              {ownerLocked ? <StatusPill icon={Lock} label="Tài khoản đăng nhập bị khóa" toneClass={TONE.alert} /> : null}
              {paused ? <StatusPill icon={PauseCircle} label="Cố vấn tạm ngưng nhận lịch" toneClass={AMBER_TONE} /> : null}
              {state.key === "active" || state.key === "pendingLock" ? (
                <UserOnlineStatus isOnline={Boolean(mentor.isOnline)} lastSeenAt={mentor.lastSeenAt} isActive={!ownerLocked} />
              ) : null}
            </div>
            <h2 className={`mt-2 font-headline text-2xl font-black sm:text-3xl ${TEXT_STRONG}`}>{name}</h2>
            <p className={`mt-0.5 text-sm font-semibold ${VIOLET_TEXT}`}>
              {[mentor.title === "Mentor" ? "" : mentor.title, mentor.company].filter((v) => v && v !== "—").join(" · ") || "Chưa cập nhật chức danh"}
            </p>
            <div className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${TEXT_MUTED}`}>
              {owner.email ? (
                <span className="inline-flex items-center gap-1.5">
                  <Mail size={15} aria-hidden /> {owner.email}
                  <button
                    type="button"
                    title="Sao chép email"
                    aria-label="Sao chép email"
                    data-button-surface="none"
                    onClick={() => void copyText(owner.email, "Đã sao chép email.")}
                    className="rounded p-1 hover:bg-white/10 hover:text-white"
                  >
                    <Copy size={13} aria-hidden />
                  </button>
                </span>
              ) : null}
              <span>Tham gia {fmtDateTime(mentor.createdAt) || "—"}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">
              {owner._id ? (
                <Link to={`/admin/users/${owner._id}`} className={`${VIOLET_TEXT} hover:underline`}>Tài khoản người dùng →</Link>
              ) : null}
              {mentor.publicId && state.key !== "closed" ? (
                <Link to={`/mentors/${mentor.publicId}`} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${LIME_TEXT} hover:underline`}>
                  Hồ sơ công khai <ExternalLink size={13} aria-hidden />
                </Link>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col lg:items-stretch">
            {state.key === "active" ? (
              <button type="button" onClick={() => setLockOpen(true)} className={BTN_DANGER}>
                <Lock size={16} aria-hidden /> Khóa cố vấn
              </button>
            ) : null}
            {state.key === "pendingLock" ? (
              <button type="button" onClick={cancelPendingLock} className={BTN_OK}>
                <Unlock size={16} aria-hidden /> Hủy lệnh khóa
              </button>
            ) : null}
            {state.key === "locked" ? (
              <button type="button" onClick={reopen} className={BTN_OK}>
                <Unlock size={16} aria-hidden /> Mở lại cố vấn
              </button>
            ) : null}
            {state.key === "applying" ? (
              <Link to="/admin/mentors/pending" className={BTN_NEUTRAL}>
                <Hourglass size={16} aria-hidden /> Xét ở trang Duyệt cố vấn
              </Link>
            ) : null}
          </div>
        </div>

        {state.key === "pendingLock" ? (
          <div className={`mt-5 rounded-xl border px-4 py-3 text-sm ${AMBER_TONE}`}>
            <p className="font-bold">
              Đã ngừng nhận học viên mới từ {fmtDateTime(mentor.lockPending.requestedAt)}. Hệ thống tự khóa khi cố vấn dạy xong
              {upcoming ? ` ${upcoming} buổi hẹn` : ""}
              {upcoming && openPaths ? " và" : ""}
              {openPaths ? ` ${openPaths} lộ trình` : ""}
              {!upcoming && !openPaths ? " các việc còn lại (trong vòng 20 phút)" : ""}.
            </p>
            {mentor.lockPending.reason ? <p className="mt-0.5">Lý do: {mentor.lockPending.reason}</p> : null}
          </div>
        ) : null}
        {state.key === "rejected" && mentor.adminReview?.reason ? (
          <div className={`mt-5 rounded-xl border px-4 py-3 text-sm ${TONE.alert}`}>
            Từ chối {mentor.adminReview.reviewedAt ? `ngày ${fmtDateTime(mentor.adminReview.reviewedAt)}` : ""}. Lý do: {mentor.adminReview.reason}
          </div>
        ) : null}
        {state.key === "closed" ? (
          <div className={`mt-5 rounded-xl border px-4 py-3 text-sm ${TONE.muted}`}>
            Hồ sơ cố vấn đã đóng cùng tài khoản{mentor.closedAt ? ` ngày ${fmtDateTime(mentor.closedAt)}` : ""}. Lịch sử giao dịch được giữ để đối soát.
          </div>
        ) : null}
      </motion.div>

      {/* Số liệu */}
      <div className={adminStatGrid4}>
        <MetricCard
          icon={Star}
          label="Đánh giá"
          value={reviewCount > 0 ? `★ ${rating.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}` : "Chưa có"}
          hint={`${reviewCount} lượt đánh giá${noShow ? ` · vắng ${noShow} buổi` : ""}`}
          iconTone="text-amber-300"
        />
        <MetricCard
          icon={Calendar}
          label="Lịch hẹn"
          value={`${upcoming} sắp tới`}
          hint={`${sessions} buổi từ trước tới nay · ${openPaths} lộ trình đang mở`}
          iconTone="text-[#93f72b]"
        />
        <MetricCard
          icon={Banknote}
          label="Giá / giờ"
          value={formatVnd(mentor.pricePerHour)}
          hint={mentor.pendingPricePerHour ? `Đề xuất ${formatVnd(mentor.pendingPricePerHour)}, chờ duyệt` : "Không có đề xuất đổi giá"}
          iconTone="text-violet-300"
        />
        <MetricCard
          icon={Wallet}
          label="Ví khả dụng"
          value={formatVnd(finance.availableBalance || 0)}
          hint={`Đang giữ ${formatVnd(finance.clearingBalance || 0)} · Chờ rút ${formatVnd(finance.pendingBalance || 0)}`}
          iconTone="text-sky-300"
        />
      </div>

      {mentor.pendingPricePerHour && editable ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`${CARD} flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between`}>
          <div>
            <h3 className={`${SECTION_TITLE} flex items-center gap-2`}>
              <TrendingUp size={18} className={VIOLET_TEXT} aria-hidden /> Yêu cầu đổi giá
            </h3>
            <p className={`mt-1 text-sm ${TEXT_MUTED}`}>
              {formatVnd(mentor.pricePerHour)} → <b className={LIME_TEXT}>{formatVnd(mentor.pendingPricePerHour)}</b> / giờ
            </p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={rejectPrice} className={BTN_DANGER}>Từ chối</button>
            <button type="button" onClick={approvePrice} className={BTN_OK}>Duyệt</button>
          </div>
        </motion.div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`${CARD} lg:col-span-1`}>
          <h3 className={SECTION_TITLE}>Hồ sơ chuyên môn</h3>
          <div className={`mt-3 divide-y divide-white/5 ${LIGHT}:divide-slate-100`}>
            <InfoRow icon={Briefcase} label="Chuyên môn">
              {expertise.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {expertise.map((tag) => (
                    <span key={tag} className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONE.wait}`}>{tag}</span>
                  ))}
                </div>
              ) : missing}
            </InfoRow>
            <InfoRow icon={Building2} label="Kinh nghiệm">
              {Number(mentor.experienceYears) > 0 ? `${mentor.experienceYears} năm` : missing}
            </InfoRow>
            <InfoRow icon={UserRound} label="Tài khoản">
              {owner.role ? roleLabel(owner.role) : "—"}
              {owner.plan ? ` · Gói ${planDisplayName(owner.plan)}` : ""}
            </InfoRow>
            <InfoRow icon={Route} label="Mã công khai">
              <code className={`text-xs ${TEXT_MUTED}`}>{mentor.publicId || "—"}</code>
            </InfoRow>
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`${CARD} lg:col-span-2`}>
          <h3 className={SECTION_TITLE}>Giới thiệu</h3>
          {mentor.bio ? (
            <p className={`mt-3 whitespace-pre-wrap text-sm leading-relaxed ${TEXT_STRONG}`}>{mentor.bio}</p>
          ) : (
            <p className={`mt-3 text-sm italic ${TEXT_MUTED}`}>Cố vấn chưa viết phần giới thiệu.</p>
          )}
        </motion.section>
      </div>

      {editable ? (
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
          <h3 className={SECTION_TITLE}>Phí nền tảng theo hợp đồng</h3>
          <p className={`mt-1 text-xs ${TEXT_MUTED}`}>
            Phần trăm nền tảng giữ lại trên mỗi buổi hẹn và mỗi khóa học của cố vấn này. Để trống thì dùng phí chuẩn. Chỉ áp dụng cho giao dịch mới.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={`text-xs font-semibold ${TEXT_MUTED}`}>
              Buổi hẹn (%)
              <input type="number" min="0" max="100" step="0.1" value={bookingFeePct} onChange={(e) => setBookingFeePct(e.target.value)} placeholder="Phí chuẩn" className={INPUT} />
            </label>
            <label className={`text-xs font-semibold ${TEXT_MUTED}`}>
              Khóa học (%)
              <input type="number" min="0" max="100" step="0.1" value={courseFeePct} onChange={(e) => setCourseFeePct(e.target.value)} placeholder="Phí chuẩn" className={INPUT} />
            </label>
          </div>
          {feeError ? <p className={`mt-2 text-xs font-semibold ${ROSE_TEXT}`} role="alert">{feeError}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={feeBusy} onClick={() => void saveFees(false)} className={BTN_OK}>Lưu mức phí</button>
            {hasOverride ? (
              <button type="button" disabled={feeBusy} onClick={() => void saveFees(true)} className={BTN_NEUTRAL}>Trở về phí chuẩn</button>
            ) : null}
          </div>
        </motion.section>
      ) : null}

      <div className={`${BOX} flex flex-wrap items-center gap-x-4 gap-y-1 text-sm`}>
        <span className={TEXT_MUTED}>Xem thêm:</span>
        <Link to="/admin/bookings" className={`font-bold ${VIOLET_TEXT} hover:underline`}>Lịch hẹn & thanh toán</Link>
        <Link to="/admin/payouts" className={`font-bold ${VIOLET_TEXT} hover:underline`}>Rút tiền</Link>
        <Link to="/admin/support" className={`font-bold ${VIOLET_TEXT} hover:underline`}>Hỗ trợ & khiếu nại</Link>
      </div>

      <ActionDialog action={action} onClose={() => setAction(null)} />
      {lockOpen ? (
        <MentorLockDialog
          mentor={mentor}
          onClose={() => setLockOpen(false)}
          onLocked={() => {
            setLockOpen(false);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
