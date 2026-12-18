import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { motion } from "motion/react";
import {
  Building2,
  CheckCircle,
  Globe,
  Lock,
  Mail,
  Pencil,
  Plus,
  ShieldCheck,
  ShieldAlert,
  UserX,
} from "lucide-react";
import { companyApi } from "../../api/companyApi.js";
import { toastApiSuccess, tryApi } from "../../utils/shared/apiToast.js";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { CompanyFormDialog } from "../../components/admin/CompanyFormDialog.jsx";
import { CompanyInviteDialog } from "../../components/admin/CompanyInviteDialog.jsx";
import {
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid4,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import {
  companyLockConsequences,
  formatCompanySize,
  websiteHref,
  websiteLabel,
} from "../../utils/admin/companyDisplay.js";

const STATUS_OPTIONS = [
  { id: "", label: "Mọi trạng thái" },
  { id: "active", label: "Đang hoạt động" },
  { id: "suspended", label: "Tạm khóa" },
];
const HR_OPTIONS = [
  { id: "", label: "Mọi công ty" },
  { id: "has", label: "Đã có HR" },
  { id: "invited", label: "Chờ HR nhận lời mời" },
  { id: "none", label: "Chưa có HR" },
];

const LIGHT = "[html[data-workspace-theme=light]_&]";
const LIGHT_TEXT = `${LIGHT}:text-slate-900`;
const ACTIVE_TONE = `border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b]/25 ${LIGHT}:text-[#131f00]`;
const LOCKED_TONE = `border-rose-500/30 bg-rose-500/10 text-rose-400 ${LIGHT}:border-rose-300 ${LIGHT}:bg-rose-50 ${LIGHT}:text-rose-700`;
const ICON_BTN = "inline-flex size-8 items-center justify-center rounded-lg border transition disabled:opacity-40";
const BTN_NEUTRAL = `${ICON_BTN} border-white/15 text-slate-300 hover:bg-white/10 hover:text-white ${LIGHT}:border-[#ddd3f5] ${LIGHT}:text-[#6d28d9] ${LIGHT}:hover:bg-[#efe9fc]`;
const BTN_DANGER = `${ICON_BTN} border-rose-400/40 text-rose-300 hover:bg-rose-500/10 ${LIGHT}:border-rose-200 ${LIGHT}:text-rose-600 ${LIGHT}:hover:bg-rose-50`;
const BTN_OK = `${ICON_BTN} border-[#93f72b]/40 text-[#93f72b] hover:bg-[#93f72b]/10 ${LIGHT}:border-[#7fd925] ${LIGHT}:text-[#4d7c0f]`;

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

function CompanyLogo({ company }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-violet-500/20 text-sm font-black text-violet-200 ${LIGHT}:bg-[#efe9fc] ${LIGHT}:text-[#6d28d9]`}>
      {company.logo && !failed ? (
        <img src={company.logo} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        (company.name || "?").trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}

/** Không có HR thì gói luyện ngừng bán; gói đã bán thì không ai xếp lịch, admin cần mời HR hoặc hủy và hoàn. */
function UnstaffedWarning({ company }) {
  if (company.moderator) return null;
  const running = Number(company.runningPractices) || 0;
  const jobs = Number(company.openJobs) || 0;
  if (!running && !jobs) return null;
  return (
    <p
      className={`mt-1 text-[11px] font-semibold text-amber-300 ${LIGHT}:text-amber-700`}
      title="Công ty không có HR đang hoạt động nên ứng viên không mua được gói luyện mới. Gói đã bán không có ai xếp lịch: mời HR, hoặc hủy và hoàn ở trang Gói luyện công ty."
    >
      {running ? `${running} gói luyện chờ HR xếp lịch` : "Gói luyện tạm ngừng bán"}
    </p>
  );
}

function HrCell({ company }) {
  return (
    <>
      <HrInfo company={company} />
      <UnstaffedWarning company={company} />
    </>
  );
}

function HrInfo({ company }) {
  if (company.moderator) {
    return (
      <div className="min-w-0">
        <p className={`truncate font-semibold text-white ${LIGHT_TEXT}`}>{company.moderator.name || company.moderator.email}</p>
        <p className="truncate text-xs text-slate-400">{company.moderator.email}</p>
      </div>
    );
  }
  if (company.pendingInvite) {
    return (
      <div className="min-w-0">
        <p className={`text-xs font-bold text-amber-300 ${LIGHT}:text-amber-700`}>Chờ nhận lời mời</p>
        <p className="truncate text-xs text-slate-400" title={`Hết hạn ${new Date(company.pendingInvite.expiresAt).toLocaleDateString("vi-VN")}`}>
          {company.pendingInvite.email}
        </p>
      </div>
    );
  }
  return <span className="text-xs italic text-slate-400">Chưa có HR</span>;
}

/** Lọc HR làm ở trình duyệt: danh sách đối tác nhỏ (một trang tối đa 100). */
function matchHr(company, hr) {
  if (hr === "has") return Boolean(company.moderator);
  if (hr === "invited") return !company.moderator && Boolean(company.pendingInvite);
  if (hr === "none") return !company.moderator && !company.pendingInvite;
  return true;
}

export function AdminCompanies() {
  const { id: focusId } = useParams();
  const [companies, setCompanies] = useState([]);
  const [summary, setSummary] = useState(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [hrFilter, setHrFilter] = useState("");
  const [editing, setEditing] = useState(undefined); // undefined: đóng · null: thêm mới · object: sửa
  const [inviting, setInviting] = useState(null);
  const [busyId, setBusyId] = useState("");
  const focusRow = useRef(null);

  // Tìm trên server, đợi người dùng gõ xong.
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(searchTerm.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchTerm]);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => companyApi.listCompanies({ search: query, status: statusFilter, limit: 100 }), {
      fallback: "Không tải được danh sách công ty.",
      silent: true,
    });
    if (res.success) {
      setCompanies(res.items || []);
      setSummary(res.summary || null);
      setTotal(res.pagination?.total ?? (res.items || []).length);
      setError("");
    } else {
      setError(res.error || "Không tải được danh sách công ty.");
    }
    setLoading(false);
  }, [query, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  // /admin/companies/:id (link từ Nhật ký thao tác): cuộn tới công ty đó.
  useEffect(() => {
    if (focusId && focusRow.current) focusRow.current.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focusId, companies]);

  const toggleStatus = async (company) => {
    const locking = company.status === "active";
    const ok = await confirmDialog({
      title: locking ? `Tạm khóa ${company.name}?` : `Mở khóa ${company.name}?`,
      message: locking
        ? companyLockConsequences(company).join(" ")
        : "HR vào lại được khu vực công ty, tin tuyển dụng còn hạn hiện lại. Gói luyện đã hủy khi khóa không tự khôi phục.",
      confirmLabel: locking ? "Tạm khóa" : "Mở khóa",
      tone: locking ? "danger" : "primary",
    });
    if (!ok) return;
    setBusyId(company._id);
    const res = await tryApi(() => companyApi.toggleCompanyStatus(company._id, locking ? "suspended" : "active"), {
      fallback: locking ? "Không khóa được công ty." : "Không mở khóa được công ty.",
    });
    setBusyId("");
    if (res.success) {
      // Thông báo của server nêu số gói luyện đã hủy.
      toastApiSuccess(res.message || "Đã cập nhật trạng thái công ty.");
      void load();
    }
  };

  const visible = companies.filter((c) => matchHr(c, hrFilter));
  const hasFilter = Boolean(statusFilter || hrFilter);

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <div className="min-w-0 flex-1">
          <h2 className={`font-headline text-3xl font-black uppercase tracking-tighter text-white ${LIGHT_TEXT}`}>
            <span className="admin-title-accent text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">Đối tác doanh nghiệp</span>
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AdminPageToolbar
            loading={loading}
            onRefresh={() => void load()}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Tìm tên, lĩnh vực, website…"
          />
          <button
            type="button"
            onClick={() => setEditing(null)}
            className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl border border-[#93f72b]/40 bg-[#93f72b]/12 px-4 text-xs font-black uppercase tracking-wider text-[#93f72b] transition hover:bg-[#93f72b] hover:text-[#131f00] ${LIGHT}:border-[#7fd925] ${LIGHT}:bg-[#93f72b] ${LIGHT}:text-[#131f00]`}
          >
            <Plus size={16} aria-hidden /> Thêm công ty
          </button>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminStatGrid4}>
        <StatCard label="Tổng đối tác" value={summary?.total ?? "—"} icon={Building2} iconTone="text-violet-400" />
        <StatCard label="Đang hoạt động" value={summary?.active ?? "—"} icon={CheckCircle} iconTone={`text-[#93f72b] ${LIGHT}:text-[#6d28d9]`} />
        <StatCard label="Tạm khóa" value={summary?.suspended ?? "—"} icon={Lock} iconTone="text-rose-400" />
        <StatCard
          label="Chưa có HR"
          value={summary?.withoutModerator ?? "—"}
          icon={UserX}
          iconTone="text-amber-400"
          hint="Công ty chưa có Company Moderator đang hoạt động: chưa soạn câu hỏi, rubric hay đăng tin được"
        />
      </motion.div>

      <AdminListFilterBar
        countText={`${visible.length} / ${summary?.total ?? total} công ty`}
        showReset={hasFilter}
        onReset={() => {
          setStatusFilter("");
          setHrFilter("");
        }}
      >
        <AdminFilterSelect id="company-status-filter" label="Trạng thái" value={statusFilter} onChange={setStatusFilter} options={STATUS_OPTIONS} />
        <AdminFilterSelect id="company-hr-filter" label="HR" value={hrFilter} onChange={setHrFilter} options={HR_OPTIONS} />
      </AdminListFilterBar>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
        <div className="max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90">
                <th className={adminThCell}>Công ty</th>
                <th className={`${adminThCell} whitespace-nowrap`}>Lĩnh vực &amp; quy mô</th>
                <th className={`${adminThCell} whitespace-nowrap`}>HR phụ trách</th>
                <th className={`${adminThCell} whitespace-nowrap text-center`} title="Tin đã đăng, chưa hết hạn">Tin tuyển</th>
                <th className={`${adminThCell} whitespace-nowrap text-center`} title="Gói luyện chờ thanh toán hoặc đang học">Gói luyện</th>
                <th className={adminThCell}>Trạng thái</th>
                <th className={`${adminThCell} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading && companies.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`${adminTdCell} py-16 text-center text-slate-400`}>
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="admin-orbital-loader" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Đang tải danh sách công ty…</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className={`${adminTdCell} py-16 text-center`}>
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
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`${adminTdCell} py-16 text-center italic text-slate-400`}>
                    {hasFilter || query ? "Không có công ty nào khớp bộ lọc." : "Chưa có đối tác doanh nghiệp nào."}
                  </td>
                </tr>
              ) : (
                visible.map((c) => {
                  const active = c.status === "active";
                  const busy = busyId === c._id;
                  const size = formatCompanySize(c.size);
                  const focused = focusId && String(focusId) === String(c._id);
                  return (
                    <tr
                      key={c._id}
                      ref={focused ? focusRow : undefined}
                      className={`border-b border-white/[0.06] transition-colors ${active ? "" : "opacity-75"} ${focused ? "bg-violet-500/10" : ""}`}
                    >
                      <td className={`${adminTdCell} max-w-[15rem]`}>
                        <div className="flex items-center gap-3">
                          <CompanyLogo company={c} />
                          <div className="min-w-0">
                            <p className={`line-clamp-2 font-semibold text-white ${LIGHT_TEXT}`}>{c.name}</p>
                            {c.website ? (
                              <a
                                href={websiteHref(c.website)}
                                target="_blank"
                                rel="noreferrer noopener"
                                className={`inline-flex items-center gap-1 text-xs text-violet-300 hover:underline ${LIGHT}:text-[#6d28d9]`}
                              >
                                <Globe size={11} aria-hidden /> {websiteLabel(c.website)}
                              </a>
                            ) : (
                              <p className="whitespace-nowrap text-xs text-slate-400">Thêm ngày {new Date(c.createdAt).toLocaleDateString("vi-VN")}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className={`${adminTdCell} min-w-[11rem] max-w-[14rem]`}>
                        <p className={`line-clamp-2 font-medium text-slate-200 ${LIGHT_TEXT}`}>
                          {c.industry || <span className="italic text-slate-400">Chưa cập nhật</span>}
                        </p>
                        {size ? <p className="text-xs text-slate-400">{size}</p> : null}
                      </td>
                      <td className={`${adminTdCell} min-w-[10rem] max-w-[13rem]`}>
                        <HrCell company={c} />
                      </td>
                      <td className={`${adminTdCell} text-center font-bold tabular-nums text-white ${LIGHT_TEXT}`}>{c.openJobs || 0}</td>
                      <td className={`${adminTdCell} text-center font-bold tabular-nums text-white ${LIGHT_TEXT}`}>{c.runningPractices || 0}</td>
                      <td className={adminTdCell}>
                        <StatusPill
                          icon={active ? CheckCircle : Lock}
                          label={active ? "Hoạt động" : "Tạm khóa"}
                          toneClass={active ? ACTIVE_TONE : LOCKED_TONE}
                        />
                      </td>
                      <td className={adminTdCell}>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            data-button-surface="none"
                            onClick={() => setEditing(c)}
                            title="Sửa thông tin"
                            aria-label={`Sửa thông tin ${c.name}`}
                            className={BTN_NEUTRAL}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            data-button-surface="none"
                            disabled={!active}
                            onClick={() => setInviting(c)}
                            title={active ? (c.moderator ? "Xem HR / mời lại" : "Mời HR") : "Mở khóa công ty trước khi mời HR"}
                            aria-label={`Mời HR cho ${c.name}`}
                            className={BTN_NEUTRAL}
                          >
                            <Mail size={15} />
                          </button>
                          <button
                            type="button"
                            data-button-surface="none"
                            disabled={busy}
                            onClick={() => void toggleStatus(c)}
                            title={active ? "Tạm khóa công ty" : "Mở khóa công ty"}
                            aria-label={`${active ? "Tạm khóa" : "Mở khóa"} ${c.name}`}
                            className={active ? BTN_DANGER : BTN_OK}
                          >
                            {active ? <ShieldAlert size={15} /> : <ShieldCheck size={15} />}
                          </button>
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

      {editing !== undefined ? (
        <CompanyFormDialog
          company={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            void load();
          }}
        />
      ) : null}
      {inviting ? <CompanyInviteDialog company={inviting} onClose={() => setInviting(null)} onChanged={() => void load()} /> : null}
    </div>
  );
}
