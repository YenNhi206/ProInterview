import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { AlertTriangle, Camera, ExternalLink, ImageOff, X } from "lucide-react";
import {
  AdminPageHeader,
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid2,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import { WorkspaceModal } from "../../components/layout/WorkspaceModal.jsx";
import { AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { resolveMediaUrl } from "../../utils/shared/mediaUrl.js";
import { getInitials } from "../../utils/auth/auth.js";
import {
  LIME_TEXT,
  ROSE_TEXT,
  ROW_BORDER,
  ROW_BTN,
  StatCard,
  TEXT_MUTED,
  TEXT_STRONG,
  fmtDateTime,
} from "../../components/admin/AdminTransferKit.jsx";

const STATUS_LABEL = { pending: "Chờ xác nhận", confirmed: "Đã xác nhận", in_progress: "Đang diễn ra", completed: "Hoàn thành", cancelled: "Đã hủy", no_show: "Vắng mặt" };

function Photo({ url, alt, className = "" }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div className={`flex items-center justify-center bg-white/[0.04] text-slate-500 [html[data-workspace-theme=light]_&]:bg-slate-100 ${className}`}>
        <ImageOff size={20} aria-label="Không tải được ảnh" />
      </div>
    );
  }
  return <img src={url} alt={alt} loading="lazy" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}

const matches = (row, q) => [row.mentor?.name, row.student?.name, row.student?.email, row.date, row.timeSlot]
  .some((v) => String(v || "").toLowerCase().includes(q));

export function AdminBookingCheckIns() {
  const [data, setData] = useState({ checkIns: [], missing: [], total: 0, limit: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("checkins");
  const [preview, setPreview] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getBookingCheckIns(), { fallback: "Không tải được danh sách check-in." });
    if (res.success) setData({ checkIns: res.checkIns || [], missing: res.missing || [], total: res.total || 0, limit: res.limit || 0 });
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const q = search.trim().toLowerCase();
  const checkIns = useMemo(() => (q ? data.checkIns.filter((r) => matches(r, q)) : data.checkIns), [data.checkIns, q]);
  const missing = useMemo(() => (q ? data.missing.filter((r) => matches(r, q)) : data.missing), [data.missing, q]);
  const shown = tab === "missing" ? missing : checkIns;
  const capped = tab === "checkins" && data.total > data.checkIns.length;

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader title="Check-in mentor" subtitle="Đối chiếu ảnh webcam cố vấn chụp trước khi vào phòng với ảnh hồ sơ; rà soát buổi đã tới giờ mà chưa check-in." />
        <AdminPageToolbar loading={loading} onRefresh={() => void load()} searchTerm={search} onSearchChange={setSearch} searchPlaceholder="Cố vấn, học viên, ngày…" />
      </motion.div>

      <div className={adminStatGrid2}>
        <StatCard label="Đã check-in" value={String(data.total)} hint="Buổi có ảnh webcam của cố vấn" icon={Camera} tone={LIME_TEXT} active={tab === "checkins"} onClick={() => setTab("checkins")} />
        <StatCard label="Tới giờ chưa check-in" value={String(data.missing.length)} hint="Không tự hoàn thành được, cần rà soát" icon={AlertTriangle} tone={ROSE_TEXT} active={tab === "missing"} onClick={() => setTab("missing")} />
      </div>

      <AdminListFilterBar
        countText={loading ? "Đang tải…" : capped ? `${shown.length} / ${data.total} buổi gần nhất` : `${shown.length} buổi`}
        showReset={Boolean(search.trim())}
        onReset={() => setSearch("")}
      />

      {!loading && shown.length === 0 ? (
        <div className={`${adminGlassTable} py-14 text-center`}>
          <Camera className={`mx-auto size-9 ${TEXT_MUTED}`} aria-hidden />
          <p className={`mt-3 text-sm font-semibold ${TEXT_STRONG}`}>{tab === "missing" ? "Không có buổi nào thiếu check-in" : "Chưa có buổi nào check-in"}</p>
        </div>
      ) : null}

      {tab === "checkins" && shown.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((row) => {
            const photo = resolveMediaUrl(row.checkInImageUrl);
            const avatar = resolveMediaUrl(row.mentor?.avatar || "");
            return (
              <article key={row._id} className={`${adminGlassTable} overflow-hidden`}>
                <div className="grid grid-cols-[1fr_6.5rem]">
                  <button type="button" data-button-surface="none" onClick={() => photo && setPreview(row)} className="block text-left" title="Phóng to ảnh check-in">
                    <Photo url={photo} alt={`Ảnh check-in của ${row.mentor?.name || "cố vấn"}`} className="aspect-[4/3] w-full" />
                  </button>
                  <div className="flex flex-col items-center justify-center gap-1.5 border-l border-white/10 p-2 [html[data-workspace-theme=light]_&]:border-slate-200">
                    {avatar ? (
                      <Photo url={avatar} alt="Ảnh hồ sơ" className="size-16 rounded-xl" />
                    ) : (
                      <span className="flex size-16 items-center justify-center rounded-xl bg-violet-500/20 text-sm font-black text-violet-200 [html[data-workspace-theme=light]_&]:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:text-[#6d28d9]">
                        {getInitials(row.mentor?.name || "?")}
                      </span>
                    )}
                    <p className={`text-center text-[10px] font-semibold ${TEXT_MUTED}`}>{avatar ? "Ảnh hồ sơ" : "Chưa có ảnh hồ sơ"}</p>
                  </div>
                </div>
                <div className="space-y-2 p-4">
                  <div className="min-w-0">
                    {row.mentor?.id ? (
                      <Link to={`/admin/mentors/${row.mentor.id}`} className={`block truncate text-sm font-bold hover:underline ${TEXT_STRONG}`}>{row.mentor.name || "Cố vấn"}</Link>
                    ) : <p className={`truncate text-sm font-bold ${TEXT_STRONG}`}>{row.mentor?.name || "Cố vấn"}</p>}
                    <p className={`truncate text-xs ${TEXT_MUTED}`}>Học viên: {row.student?.name || row.student?.email || "—"}</p>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className={TEXT_MUTED}>Buổi</dt>
                      <dd className={`font-semibold ${TEXT_STRONG}`}>{row.date} · {row.timeSlot}</dd>
                    </div>
                    <div>
                      <dt className={TEXT_MUTED}>Check-in lúc</dt>
                      <dd className={`font-semibold ${TEXT_STRONG}`}>{fmtDateTime(row.checkInAt)}</dd>
                    </div>
                  </dl>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className={`text-xs font-semibold ${TEXT_MUTED}`}>{STATUS_LABEL[row.status] || row.status}</span>
                    <div className="flex items-center gap-1.5">
                      {photo ? (
                        <a href={photo} target="_blank" rel="noreferrer" className={`${ROW_BTN} ${TEXT_MUTED}`}>
                          Mở ảnh <ExternalLink size={12} aria-hidden />
                        </a>
                      ) : null}
                      <Link to={`/admin/bookings/${row._id}`} className={ROW_BTN}>Chi tiết buổi</Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {tab === "missing" && shown.length > 0 ? (
        <div className={adminGlassTable}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead>
                <tr>
                  <th className={adminThCell}>Cố vấn</th>
                  <th className={adminThCell}>Học viên</th>
                  <th className={adminThCell}>Buổi</th>
                  <th className={adminThCell}>Trạng thái</th>
                  <th className={`${adminThCell} text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row._id} className={ROW_BORDER}>
                    <td className={adminTdCell}><p className={`font-semibold ${TEXT_STRONG}`}>{row.mentor?.name || "—"}</p></td>
                    <td className={adminTdCell}>
                      <p className={`font-semibold ${TEXT_STRONG}`}>{row.student?.name || "—"}</p>
                      <p className={`text-xs ${TEXT_MUTED}`}>{row.student?.email || ""}</p>
                    </td>
                    <td className={`${adminTdCell} whitespace-nowrap ${TEXT_STRONG}`}>{row.date} · {row.timeSlot}</td>
                    <td className={`${adminTdCell} ${TEXT_MUTED}`}>{STATUS_LABEL[row.status] || row.status}</td>
                    <td className={`${adminTdCell} text-right`}>
                      <Link to={`/admin/bookings/${row._id}`} className={ROW_BTN}>Xử lý</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {preview ? (
        <WorkspaceModal>
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" onClick={() => setPreview(null)}>
          <div className="relative grid max-h-[90vh] w-full max-w-5xl grid-cols-1 gap-3 sm:grid-cols-[1fr_14rem]" onClick={(e) => e.stopPropagation()}>
            <button type="button" data-button-surface="none" onClick={() => setPreview(null)} aria-label="Đóng" className="absolute -top-3 right-0 z-10 flex size-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 sm:-right-3">
              <X size={18} aria-hidden />
            </button>
            <img src={resolveMediaUrl(preview.checkInImageUrl)} alt="Ảnh check-in phóng to" className="max-h-[80vh] w-full rounded-2xl bg-black object-contain" />
            <div className="space-y-2 rounded-2xl bg-[#0d061a] p-3 text-sm text-white">
              <Photo url={resolveMediaUrl(preview.mentor?.avatar || "")} alt="Ảnh hồ sơ" className="aspect-square w-full rounded-xl" />
              <p className="font-bold">{preview.mentor?.name}</p>
              <p className="text-xs text-slate-400">Buổi {preview.date} · {preview.timeSlot}</p>
              <p className="text-xs text-slate-400">Check-in {fmtDateTime(preview.checkInAt)}</p>
            </div>
          </div>
        </div>
        </WorkspaceModal>
      ) : null}
    </div>
  );
}
