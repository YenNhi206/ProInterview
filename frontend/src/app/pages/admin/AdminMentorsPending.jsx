import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { toast } from "sonner";
import { CheckCircle2, FileText, Lock, XCircle } from "lucide-react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { getInitials } from "../../utils/auth/auth.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { formatEducationDisplay } from "../../utils/profile/profileEducationHistory.js";
import { formatWorkHistoryLines, parseWorkHistory } from "../../utils/profile/profileWorkHistory.js";
import { filterPendingMentors, notifyAdminNavCountsChanged } from "../../utils/admin/adminNavCounts.js";
import {
  AdminPageHeader,
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import { AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import {
  ActionDialog,
  ROSE_TEXT,
  ROW_BORDER,
  ROW_BTN,
  TEXT_MUTED,
  TEXT_STRONG,
  VIOLET_TEXT,
  fmtDateTime,
} from "../../components/admin/AdminTransferKit.jsx";

const REJECT_REASONS = [
  "Hồ sơ thiếu kinh nghiệm làm việc hoặc minh chứng chuyên môn",
  "Thông tin hồ sơ không khớp hoặc không xác minh được",
  "Lĩnh vực chuyên môn chưa phù hợp với nền tảng",
  "Giá đề xuất chưa hợp lý",
  "Lý do khác",
];

const priceText = (n) => (Number(n) > 0 ? `${formatVnd(Number(n))}/giờ` : "—");
const submittedAt = (m) => m.updatedAt || m.createdAt;

function profileOf(mentor) {
  const u = mentor?.userId && typeof mentor.userId === "object" ? mentor.userId : {};
  const companies = Array.isArray(mentor?.companies) ? mentor.companies.filter(Boolean) : [];
  const education = formatEducationDisplay(String(mentor?.profileEducation ?? "").trim() || String(u.profileEducation || u.school || "").trim());
  const rawWork = String(mentor?.profileWorkExperience ?? "").trim() || String(u.profileWorkExperience ?? "").trim();
  let work = rawWork.startsWith("{") ? formatWorkHistoryLines(parseWorkHistory(rawWork)) : rawWork;
  if (!work) {
    const lines = [];
    if (mentor?.title) lines.push(`Chức danh: ${mentor.title}`);
    if (mentor?.company && mentor.company !== "Freelancer") lines.push(`Công ty: ${mentor.company}`);
    if (Number(mentor?.experienceYears) > 0) lines.push(`Số năm kinh nghiệm: ${mentor.experienceYears}`);
    work = lines.join("\n") || companies.join(", ");
  }
  return {
    education,
    work,
    extracurricular: String(mentor?.profileExtracurricular ?? "").trim() || String(u.profileExtracurricular ?? "").trim(),
    awards: String(mentor?.profileAwards ?? "").trim() || String(u.profileAwards ?? "").trim(),
  };
}

function Avatar({ mentor, size = "size-10" }) {
  const name = mentor?.userId?.name || mentor?.name || "?";
  const src = String(mentor?.userId?.avatar || mentor?.avatar || "").trim();
  const [failed, setFailed] = useState(false);
  if (src && !failed && !/logo\.png|logo-mark/i.test(src)) {
    return <img src={src} alt="" onError={() => setFailed(true)} className={`${size} shrink-0 rounded-xl object-cover`} />;
  }
  return (
    <span className={`flex ${size} shrink-0 items-center justify-center rounded-xl bg-violet-500/20 text-xs font-black text-violet-200 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]`} aria-hidden>
      {getInitials(name)}
    </span>
  );
}

function Section({ label, children }) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <p className={`text-[10px] font-black uppercase tracking-wider ${VIOLET_TEXT}`}>{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Text({ value, empty = "Không có." }) {
  const text = String(value ?? "").trim();
  return <p className={`whitespace-pre-wrap text-sm leading-relaxed ${text ? TEXT_STRONG : TEXT_MUTED}`}>{text || empty}</p>;
}

function ProfileModal({ mentor, onClose, onApprove, onReject }) {
  const p = profileOf(mentor);
  const locked = mentor.userId?.isActive === false;
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal="true" className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0d061a] p-6 text-white shadow-2xl [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-white [html[data-workspace-theme=light]_&]:text-slate-900">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4 [html[data-workspace-theme=light]_&]:border-slate-200">
          <div className="flex min-w-0 gap-4">
            <Avatar mentor={mentor} size="size-14" />
            <div className="min-w-0">
              <p className={`text-lg font-extrabold ${TEXT_STRONG}`}>{mentor.userId?.name || mentor.name}</p>
              <p className={`truncate text-sm ${TEXT_MUTED}`}>{mentor.userId?.email}</p>
              <p className={`mt-1 text-sm ${TEXT_STRONG}`}>{mentor.title || "—"} · {mentor.company || "Freelancer"}</p>
              <p className={`mt-1 text-xs ${TEXT_MUTED}`}>
                Kinh nghiệm {Number(mentor.experienceYears) >= 0 ? `${mentor.experienceYears} năm` : "—"} · Giá đề xuất {priceText(mentor.pricePerHour)} · Gửi {fmtDateTime(submittedAt(mentor))}
              </p>
            </div>
          </div>
          <button type="button" data-button-surface="none" onClick={onClose} className={`${ROW_BTN} ${TEXT_MUTED}`}>Đóng</button>
        </div>
        <div className="mt-4 divide-y divide-white/10 [html[data-workspace-theme=light]_&]:divide-slate-200">
          <Section label="Giới thiệu bản thân"><Text value={mentor.bio} /></Section>
          <Section label="Quá trình học tập"><Text value={p.education} /></Section>
          <Section label="Kinh nghiệm làm việc"><Text value={p.work} /></Section>
          <Section label="Hoạt động ngoại khóa"><Text value={p.extracurricular} /></Section>
          {p.awards ? <Section label="Giải thưởng"><Text value={p.awards} /></Section> : null}
          <Section label="Kỹ năng & chứng chỉ">
            {Array.isArray(mentor.specialties) && mentor.specialties.length ? (
              <div className="flex flex-wrap gap-1.5">
                {mentor.specialties.filter(Boolean).map((t) => (
                  <span key={t} className={`rounded-md border border-white/10 px-2 py-0.5 text-xs font-medium [html[data-workspace-theme=light]_&]:border-slate-200 ${TEXT_STRONG}`}>{t}</span>
                ))}
              </div>
            ) : <Text value="" />}
          </Section>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-white/10 pt-4 [html[data-workspace-theme=light]_&]:border-slate-200">
          <button type="button" data-button-surface="none" onClick={onReject} className={`${ROW_BTN} ${ROSE_TEXT}`}><XCircle size={14} aria-hidden /> Từ chối</button>
          <button type="button" data-button-surface="none" disabled={locked} onClick={onApprove} className={`${ROW_BTN} disabled:opacity-50`} title={locked ? "Tài khoản đang bị khóa" : ""}>
            <CheckCircle2 size={14} aria-hidden /> Phê duyệt
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function AdminMentorsPending() {
  const [mentors, setMentors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState(null);
  const [action, setAction] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getMentors(), { fallback: "Không tải được hồ sơ chờ duyệt." });
    if (res.success) setMentors(filterPendingMentors(res.mentors));
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Hồ sơ gửi trước được xét trước.
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mentors
      .filter((m) => !q || [m.userId?.name, m.userId?.email, m.title, m.company].some((v) => String(v || "").toLowerCase().includes(q)))
      .sort((a, b) => new Date(submittedAt(a)) - new Date(submittedAt(b)));
  }, [mentors, search]);

  const done = async (res, message) => {
    if (!res.success) return res.error || "Không xử lý được hồ sơ.";
    toast.success(message);
    setAction(null);
    notifyAdminNavCountsChanged();
    await load();
    return "";
  };

  const openApprove = (m) => {
    setPreview(null);
    setAction({
      title: "Phê duyệt hồ sơ cố vấn",
      description: `${m.userId?.name || "Ứng viên"} trở thành cố vấn, hiện trên trang tìm cố vấn và nhận đặt lịch ngay.`,
      details: (
        <>
          <p className={TEXT_STRONG}>{m.title || "—"} · {m.company || "Freelancer"}</p>
          <p className={TEXT_MUTED}>Giá đề xuất {priceText(m.pricePerHour)} được áp dụng như giá niêm yết.</p>
        </>
      ),
      blocked: m.userId?.isActive === false ? "Tài khoản người dùng đang bị khóa. Mở khóa ở trang Người dùng trước khi duyệt." : "",
      confirmLabel: "Phê duyệt",
      onSubmit: async () => done(await tryApi(() => adminApi.updateMentorStatus(m._id, true), { silent: true }), "Đã duyệt hồ sơ cố vấn."),
    });
  };

  const openReject = (m) => {
    setPreview(null);
    setAction({
      title: "Từ chối hồ sơ cố vấn",
      description: `${m.userId?.name || "Ứng viên"} nhận thông báo kèm lý do và có thể sửa hồ sơ để đăng ký lại.`,
      choices: REJECT_REASONS,
      field: { label: "Chi tiết cho ứng viên (tùy chọn)", placeholder: "Ví dụ: bổ sung dự án đã làm và chứng chỉ liên quan", minLength: 0 },
      confirmLabel: "Từ chối",
      danger: true,
      onSubmit: async (note, reason) => done(
        await tryApi(() => adminApi.rejectMentorApplication(m._id, note ? `${reason}. ${note}` : reason), { silent: true }),
        "Đã từ chối hồ sơ cố vấn.",
      ),
    });
  };

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader title="Duyệt cố vấn" subtitle="Hồ sơ đăng ký cố vấn đang chờ duyệt, hồ sơ gửi trước xếp trước." />
        <AdminPageToolbar loading={loading} onRefresh={() => void load()} searchTerm={search} onSearchChange={setSearch} searchPlaceholder="Tên, email, chức danh…" />
      </motion.div>

      <AdminListFilterBar countText={loading ? "Đang tải…" : `${rows.length} hồ sơ chờ duyệt`} showReset={Boolean(search.trim())} onReset={() => setSearch("")} />

      <div className={adminGlassTable}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr>
                <th className={adminThCell}>Ứng viên</th>
                <th className={adminThCell}>Chức danh / công ty</th>
                <th className={adminThCell}>Giá đề xuất</th>
                <th className={adminThCell}>Gửi lúc</th>
                <th className={`${adminThCell} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 ? (
                <tr><td colSpan={5} className={`${adminTdCell} py-10 text-center ${TEXT_MUTED}`}>Không có hồ sơ nào chờ duyệt.</td></tr>
              ) : null}
              {rows.map((m) => (
                <tr key={m._id} className={ROW_BORDER}>
                  <td className={adminTdCell}>
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar mentor={m} />
                      <div className="min-w-0">
                        <p className={`truncate font-semibold ${TEXT_STRONG}`}>{m.userId?.name || m.name || "—"}</p>
                        <p className={`truncate text-xs ${TEXT_MUTED}`}>{m.userId?.email || ""}</p>
                        {m.userId?.isActive === false ? <p className={`flex items-center gap-1 text-xs font-semibold ${ROSE_TEXT}`}><Lock size={11} aria-hidden /> Tài khoản đang bị khóa</p> : null}
                      </div>
                    </div>
                  </td>
                  <td className={adminTdCell}>
                    <p className={`max-w-[16rem] truncate font-semibold ${TEXT_STRONG}`}>{m.title || "—"}</p>
                    <p className={`text-xs ${TEXT_MUTED}`}>{m.company || "Freelancer"}{Number(m.experienceYears) > 0 ? ` · ${m.experienceYears} năm` : ""}</p>
                  </td>
                  <td className={`${adminTdCell} whitespace-nowrap font-semibold tabular-nums ${TEXT_STRONG}`}>{priceText(m.pricePerHour)}</td>
                  <td className={`${adminTdCell} whitespace-nowrap ${TEXT_MUTED}`}>{fmtDateTime(submittedAt(m))}</td>
                  <td className={`${adminTdCell} text-right`}>
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" data-button-surface="none" onClick={() => setPreview(m)} className={`${ROW_BTN} ${TEXT_MUTED}`}><FileText size={14} aria-hidden /> Xem hồ sơ</button>
                      <button type="button" data-button-surface="none" onClick={() => openApprove(m)} className={ROW_BTN}><CheckCircle2 size={14} aria-hidden /> Duyệt</button>
                      <button type="button" data-button-surface="none" onClick={() => openReject(m)} title="Từ chối" aria-label="Từ chối" className={`inline-flex size-8 items-center justify-center rounded-xl border border-white/10 ${TEXT_MUTED} transition hover:border-rose-400/40 hover:text-rose-400 [html[data-workspace-theme=light]_&]:border-slate-300`}>
                        <XCircle size={15} aria-hidden />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {preview ? <ProfileModal mentor={preview} onClose={() => setPreview(null)} onApprove={() => openApprove(preview)} onReject={() => openReject(preview)} /> : null}
      <ActionDialog action={action} onClose={() => setAction(null)} />
    </div>
  );
}
