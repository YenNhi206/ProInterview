import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { CheckCircle, ChevronDown, ChevronLeft, ChevronRight, XCircle } from "lucide-react";
import { financeRequest } from "../../api/financeOperationsApi.js";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import {
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageSubtitle,
  adminPageWrap,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import { ROLE_LABELS } from "../../utils/auth/roleLabels.js";
import { auditActionLabel, auditResultText, AUDIT_GROUP_OPTIONS } from "../../utils/admin/auditActionLabel.js";

const PAGE_SIZE = 25;

const ACTOR_OPTIONS = [
  { id: "", label: "Mọi người" },
  { id: "admin", label: "Admin" },
  { id: "moderator", label: "Platform Moderator" },
  { id: "company_moderator", label: "Company Moderator" },
  { id: "mentor", label: "Mentor" },
];
const RESULT_OPTIONS = [
  { id: "", label: "Mọi kết quả" },
  { id: "true", label: "Thành công" },
  { id: "false", label: "Thất bại" },
];
const GROUP_OPTIONS = AUDIT_GROUP_OPTIONS.map((o) => ({ id: o.value, label: o.label }));

const ROLE_TONES = {
  Admin: "border-[#8037f4]/50 bg-[#8037f4]/20 text-violet-200 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]",
  "Platform Moderator": "border-sky-400/40 bg-sky-500/10 text-sky-300 [html[data-workspace-theme=light]_&]:border-sky-200 [html[data-workspace-theme=light]_&]:bg-sky-50 [html[data-workspace-theme=light]_&]:text-sky-700",
  "Company Moderator": "border-amber-400/40 bg-amber-500/10 text-amber-300 [html[data-workspace-theme=light]_&]:border-amber-200 [html[data-workspace-theme=light]_&]:bg-amber-50 [html[data-workspace-theme=light]_&]:text-amber-700",
  Mentor: "border-[#93f72b]/40 bg-[#93f72b]/10 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b]/20 [html[data-workspace-theme=light]_&]:text-[#365314]",
};
const SUCCESS_TONE =
  "border-[#93f72b]/40 bg-[#93f72b]/12 text-[#93f72b] [html[data-workspace-theme=light]_&]:border-[#7fd925] [html[data-workspace-theme=light]_&]:bg-[#93f72b]/25 [html[data-workspace-theme=light]_&]:text-[#131f00]";
const FAIL_TONE =
  "border-rose-500/30 bg-rose-500/10 text-rose-400 [html[data-workspace-theme=light]_&]:border-rose-300 [html[data-workspace-theme=light]_&]:bg-rose-50 [html[data-workspace-theme=light]_&]:text-rose-700";

function actorRoleLabel(row) {
  if (row.userId?.role && ROLE_LABELS[row.userId.role]) return ROLE_LABELS[row.userId.role];
  if (row.type === "mentor_action") return "Mentor";
  if (row.type === "company_moderator_action") return "Company Moderator";
  if (row.type === "moderator_action" || row.details?.path?.startsWith("/api/moderator")) return "Platform Moderator";
  return "Admin";
}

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

/** Phần sau "Thành công · " / "Thất bại: " để hiện dưới badge. */
function resultDetail(details) {
  const text = auditResultText(details);
  if (details?.success) return text.startsWith("Thành công · ") ? text.slice("Thành công · ".length) : "";
  return text.replace(/^Thất bại: /, "");
}

export function AdminAuditLog() {
  const [page, setPage] = useState(1);
  const [actor, setActor] = useState("");
  const [group, setGroup] = useState("");
  const [success, setSuccess] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    financeRequest(`/api/admin/audit-log?${new URLSearchParams({ page, limit: PAGE_SIZE, success, group, actor })}`)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(err.message || "Không tải được nhật ký thao tác."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, success, group, actor, revision]);

  const setFilter = useCallback((setter) => (value) => { setter(value); setPage(1); setOpenId(null); }, []);

  const entries = data?.entries ?? [];
  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((row) =>
      [row.userId?.name, row.userId?.email, row.userId?.companyId?.name, auditActionLabel(row.details?.method, row.details?.path), row.target]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(q)),
    );
  }, [entries, searchTerm]);

  const pagination = data?.pagination ?? { page: 1, totalPages: 1, total: 0 };
  const hasFilter = Boolean(actor || group || success);

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <div className="min-w-0 flex-1">
          <h2 className="font-headline text-3xl font-black uppercase tracking-tighter text-white [html[data-workspace-theme=light]_&]:text-slate-900">
            <span className="admin-title-accent text-[#93f72b] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">Nhật ký</span> thao tác
          </h2>
          <p className={adminPageSubtitle}>
            Tra lại ai đã làm gì, lúc nào, khi có tranh chấp tiền, khiếu nại hoặc dấu hiệu bất thường. Trang chỉ để xem, không có việc cần xử lý.
            Mật khẩu và token bị che, số tài khoản chỉ giữ 4 số cuối.
          </p>
        </div>
        <AdminPageToolbar
          loading={loading}
          onRefresh={() => setRevision((n) => n + 1)}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Tìm người, thao tác, đối tượng…"
        />
      </motion.div>

      <AdminListFilterBar
        countText={
          searchTerm.trim()
            ? `Tìm trong trang: ${filtered.length} / ${entries.length} · Tổng ${pagination.total ?? 0}`
            : `Trang ${pagination.page}/${pagination.totalPages || 1} · Tổng ${pagination.total ?? 0} thao tác`
        }
        showReset={hasFilter}
        onReset={() => { setActor(""); setGroup(""); setSuccess(""); setPage(1); setOpenId(null); }}
      >
        <AdminFilterSelect id="audit-actor-filter" label="Người thao tác" value={actor} onChange={setFilter(setActor)} options={ACTOR_OPTIONS} />
        <AdminFilterSelect id="audit-group-filter" label="Nhóm thao tác" value={group} onChange={setFilter(setGroup)} options={GROUP_OPTIONS} />
        <AdminFilterSelect id="audit-result-filter" label="Kết quả" value={success} onChange={setFilter(setSuccess)} options={RESULT_OPTIONS} />
      </AdminListFilterBar>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={adminGlassTable}>
        <div className="max-w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90">
                <th className={adminThCell}>Thời gian</th>
                <th className={adminThCell}>Người thao tác</th>
                <th className={adminThCell}>Thao tác</th>
                <th className={adminThCell}>Kết quả</th>
                <th className={`${adminThCell} w-12`}><span className="sr-only">Chi tiết</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className={`${adminTdCell} py-16 text-center text-slate-400`}>
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="admin-orbital-loader" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Đang tải nhật ký…</span>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className={`${adminTdCell} py-16 text-center`}>
                    <p role="alert" className="font-semibold text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-700">{error}</p>
                    <button type="button" onClick={() => setRevision((n) => n + 1)} className="mt-3 text-xs font-bold uppercase tracking-wider text-[#93f72b] hover:underline [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
                      Thử lại
                    </button>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className={`${adminTdCell} py-16 text-center italic text-slate-400`}>
                    {hasFilter || searchTerm.trim() ? "Không có thao tác nào khớp bộ lọc." : "Chưa có thao tác nào được ghi."}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const d = row.details || {};
                  const role = actorRoleLabel(row);
                  const name = row.userId?.name || role;
                  const when = formatWhen(row.createdAt);
                  const open = openId === row._id;
                  const detail = resultDetail(d);
                  return (
                    <Fragment key={row._id}>
                      <tr className={`group border-b border-white/[0.06] transition-colors duration-200 ${open ? "bg-white/[0.03]" : ""}`}>
                        <td className={`${adminTdCell} whitespace-nowrap`}>
                          <p className="font-semibold tabular-nums text-white [html[data-workspace-theme=light]_&]:text-slate-900">{when.time}</p>
                          <p className="text-xs tabular-nums text-slate-400">{when.date}</p>
                        </td>
                        <td className={adminTdCell}>
                          <div className="flex items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-xs font-black text-violet-200 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]" aria-hidden>
                              {initials(name)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-white [html[data-workspace-theme=light]_&]:text-slate-900">{name}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${ROLE_TONES[role] || ROLE_TONES.Admin}`}>{role}</span>
                                {row.userId?.companyId?.name ? <span className="text-xs text-slate-400">{row.userId.companyId.name}</span> : null}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className={`${adminTdCell} max-w-md`}>
                          <p className="font-semibold text-white [html[data-workspace-theme=light]_&]:text-slate-900">
                            {auditActionLabel(d.method, d.path) || "Thao tác khác"}
                          </p>
                          {row.target ? <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{row.target}</p> : null}
                        </td>
                        <td className={`${adminTdCell} max-w-xs`}>
                          <StatusPill
                            icon={d.success ? CheckCircle : XCircle}
                            label={d.success ? "Thành công" : "Thất bại"}
                            toneClass={d.success ? SUCCESS_TONE : FAIL_TONE}
                          />
                          {detail ? <p className={`mt-1.5 line-clamp-2 text-xs ${d.success ? "text-slate-400" : "text-rose-400 [html[data-workspace-theme=light]_&]:text-rose-700"}`}>{detail}</p> : null}
                        </td>
                        <td className={`${adminTdCell} text-right`}>
                          <button
                            type="button"
                            data-button-surface="none"
                            onClick={() => setOpenId(open ? null : row._id)}
                            aria-expanded={open}
                            aria-label={open ? "Ẩn chi tiết kỹ thuật" : "Xem chi tiết kỹ thuật"}
                            title="Chi tiết kỹ thuật"
                            className="inline-flex size-8 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition hover:border-violet-400 hover:text-violet-300 [html[data-workspace-theme=light]_&]:border-slate-200"
                          >
                            <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
                          </button>
                        </td>
                      </tr>
                      {open ? (
                        <tr className="border-b border-white/[0.06] bg-white/[0.03]">
                          <td colSpan={5} className="px-6 pb-5 pt-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Chi tiết kỹ thuật</p>
                            <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
                              <dt className="text-slate-400">Yêu cầu</dt>
                              <dd className="break-all font-mono text-slate-300 [html[data-workspace-theme=light]_&]:text-slate-700">{d.method} {d.path}</dd>
                              <dt className="text-slate-400">Mã phản hồi</dt>
                              <dd className="font-mono text-slate-300 [html[data-workspace-theme=light]_&]:text-slate-700">HTTP {d.statusCode}</dd>
                              {row.userId?.email ? (
                                <>
                                  <dt className="text-slate-400">Email</dt>
                                  <dd className="text-slate-300 [html[data-workspace-theme=light]_&]:text-slate-700">{row.userId.email}</dd>
                                </>
                              ) : null}
                              {row.ipAddress ? (
                                <>
                                  <dt className="text-slate-400">Địa chỉ IP</dt>
                                  <dd className="font-mono text-slate-300 [html[data-workspace-theme=light]_&]:text-slate-700">{row.ipAddress}</dd>
                                </>
                              ) : null}
                            </dl>
                            {d.body ? (
                              <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-slate-300 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-slate-50 [html[data-workspace-theme=light]_&]:text-slate-700">
                                {JSON.stringify(d.body, null, 2)}
                              </pre>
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
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
            <p className="text-xs font-medium text-slate-500">
              Trang {pagination.page} / {pagination.totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading || page <= 1}
                onClick={() => { setPage((p) => Math.max(1, p - 1)); setOpenId(null); }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Trước
              </button>
              <button
                type="button"
                disabled={loading || page >= (pagination.totalPages || 1)}
                onClick={() => { setPage((p) => p + 1); setOpenId(null); }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Sau
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
      </motion.div>
    </div>
  );
}
