import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { toast } from "sonner";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, ExternalLink, Hand, Inbox, UserCheck, UserX, XCircle } from "lucide-react";
import { AdminFilterSelect, AdminListFilterBar } from "../../components/admin/AdminListFilters.jsx";
import {
  AdminPageHeader,
  AdminPageToolbar,
  adminGlassTable,
  adminHeaderRow,
  adminPageWrap,
  adminStatGrid3,
  adminTdCell,
  adminThCell,
} from "../../components/admin/AdminPageShell.jsx";
import { StatusPill } from "../../components/admin/AdminStatusPill.jsx";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { resolveMediaUrl } from "../../utils/shared/mediaUrl.js";
import { notifyAdminNavCountsChanged } from "../../utils/admin/adminNavCounts.js";
import {
  ActionDialog,
  LIME_TEXT,
  ROSE_TEXT,
  ROW_BORDER,
  ROW_BTN,
  StatCard,
  TEXT_MUTED,
  TEXT_STRONG,
  TONE,
  VIOLET_TEXT,
  fmtDateTime,
} from "../../components/admin/AdminTransferKit.jsx";

const STATUS_FILTERS = [
  { id: "open", label: "Cần xử lý" },
  { id: "pending", label: "Chờ nhận" },
  { id: "reviewing", label: "Đang xử lý" },
  { id: "closed", label: "Đã đóng" },
  { id: "all", label: "Tất cả" },
];
const TYPE_FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "booking", label: "Buổi hẹn" },
  { id: "mentor", label: "Cố vấn" },
  { id: "course", label: "Khóa học" },
  { id: "review", label: "Đánh giá" },
];
const REASON_LABELS = { late: "Trễ hẹn", unprofessional: "Thiếu chuyên nghiệp", inappropriate: "Không phù hợp", no_show: "Vắng mặt", fraud: "Gian lận", other: "Khác" };
const TARGET_LABELS = { mentor: "Cố vấn", booking: "Buổi hẹn", course: "Khóa học", review: "Đánh giá" };
const STATUS = {
  pending: { label: "Chờ nhận", icon: Inbox, tone: TONE.wait },
  reviewing: { label: "Đang xử lý", icon: Clock, tone: TONE.wait },
  resolved: { label: "Đã xử lý", icon: CheckCircle2, tone: TONE.ok },
  dismissed: { label: "Đã bác bỏ", icon: XCircle, tone: TONE.muted },
};
const PAGE_SIZE = 50;

function parseDescription(description = "") {
  let text = String(description || "").trim().replace(/^\[Seed report\]\s*/i, "");
  let title = "";
  const titleBlock = text.match(/^Tiêu đề:\s*(.+?)(?:\n\n|\n|$)/s);
  if (titleBlock) {
    title = titleBlock[1].trim();
    text = text.slice(titleBlock[0].length).trim();
  }
  text = text.replace(/\(Booking liên quan:\s*[a-f\d]{24}\)/i, "").trim();
  return { title, body: text };
}

function targetLink(rep) {
  if (!rep?.targetId) return null;
  if (rep.targetType === "mentor") return `/admin/mentors/${rep.targetId}`;
  if (rep.targetType === "booking") return `/admin/bookings/${rep.targetId}`;
  if (rep.targetType === "course") return `/courses/${rep.targetId}?adminPreview=1`;
  if (rep.targetType === "review") return "/admin/reviews";
  return null;
}

function apiParams(page, status, type) {
  const params = { page, limit: PAGE_SIZE, ...(type !== "all" ? { targetType: type } : {}) };
  if (status === "open") params.open = true;
  else if (status === "closed") params.closed = true;
  else if (status !== "all") params.status = status;
  return params;
}

const isDispute = (rep) => Boolean(rep.dispute) && rep.targetType === "booking" && rep.reason === "no_show";
const isOpen = (rep) => rep.status === "pending" || rep.status === "reviewing";

function DisputeBox({ dispute }) {
  if (!dispute) return null;
  const photo = resolveMediaUrl(dispute.checkInImageUrl || "");
  return (
    <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-xs [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:bg-slate-50">
      <p className={`font-semibold ${TEXT_STRONG}`}>Báo vắng · buổi {dispute.date} {dispute.timeSlot}{dispute.mentorName ? ` với ${dispute.mentorName}` : ""}</p>
      <p className={TEXT_MUTED}>
        {dispute.learningPath ? "Buổi lộ trình (không hoàn riêng)" : `Học viên đã trả ${formatVnd(dispute.amount)}`} · thu nhập cố vấn đang tạm giữ
      </p>
      <p className={TEXT_MUTED}>
        Cố vấn check-in {dispute.checkInAt ? fmtDateTime(dispute.checkInAt) : "—"}
        {photo ? <> · <a href={photo} target="_blank" rel="noreferrer" className={`font-semibold underline ${VIOLET_TEXT}`}>xem ảnh</a></> : null}
      </p>
    </div>
  );
}

/** Nội dung báo cáo: gọn 3 dòng, có nút xem đầy đủ khi chữ thực sự bị cắt (đo theo chiều cao, không đoán theo số ký tự). */
function ClampText({ text }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return undefined;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, open]);
  return (
    <>
      <p ref={ref} className={`${open ? "" : "line-clamp-3"} whitespace-pre-line text-sm ${TEXT_MUTED}`}>{text}</p>
      {cut || open ? (
        <button type="button" data-button-surface="none" onClick={() => setOpen((v) => !v)} className={`mt-1 text-xs font-bold hover:underline ${VIOLET_TEXT}`}>
          {open ? "Thu gọn" : "Xem đầy đủ"}
        </button>
      ) : null}
    </>
  );
}

export function AdminSupport() {
  const [reports, setReports] = useState([]);
  const [counts, setCounts] = useState({ total: 0, open: 0, pending: 0 });
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("open");
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState("");
  const [action, setAction] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await tryApi(() => adminApi.getReports(apiParams(page, statusFilter, typeFilter)), { fallback: "Không tải được danh sách báo cáo." });
    if (res.success) {
      setReports(res.reports || []);
      setCounts(res.counts || { total: 0, open: 0, pending: 0 });
      setPagination(res.pagination || { page, total: 0, totalPages: 1 });
    }
    setLoading(false);
  }, [page, statusFilter, typeFilter]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setPage(1); }, [statusFilter, typeFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter((r) => {
      const d = parseDescription(r.description);
      return [d.title, d.body, r.targetLabel, r.reportedBy?.name, r.reportedBy?.email, REASON_LABELS[r.reason], TARGET_LABELS[r.targetType]]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [reports, search]);

  const update = async (rep, status, resolution = "") => {
    const res = await tryApi(() => adminApi.updateReportStatus(rep._id, { status, resolution }), { silent: true });
    if (!res.success) return res.error || "Không cập nhật được báo cáo.";
    notifyAdminNavCountsChanged();
    await load();
    return "";
  };

  const claim = async (rep) => {
    setBusyId(rep._id);
    const err = await update(rep, "reviewing");
    setBusyId("");
    if (err) toast.error(err); else toast.success("Đã nhận xử lý báo cáo.");
  };

  const close = (rep, status) => {
    const dispute = isDispute(rep);
    const d = rep.dispute;
    const absent = dispute && status === "resolved";
    const present = dispute && status === "dismissed";
    setAction({
      title: absent ? "Kết luận: cố vấn vắng mặt" : present ? "Kết luận: cố vấn có mặt" : status === "resolved" ? "Hoàn tất xử lý" : "Bác bỏ báo cáo",
      description: "Ghi chú dưới đây được gửi cho người báo cáo.",
      details: dispute ? <DisputeBox dispute={d} /> : null,
      warning: absent
        ? (d?.learningPath
          ? "Buổi chuyển sang vắng mặt, cố vấn bị ghi một lần vắng; buổi lộ trình mở lại để học viên đặt lại."
          : `Buổi chuyển sang vắng mặt, cố vấn bị ghi một lần vắng, học viên được hoàn 100% (${formatVnd(d?.amount || 0)}).`)
        : present
          ? "Báo cáo bị bác bỏ; buổi đã qua giờ được chốt hoàn thành và cố vấn nhận thu nhập."
          : "",
      field: { label: "Ghi chú kết quả", placeholder: absent ? "Ví dụ: log phòng họp không có cố vấn" : "Ví dụ: đã liên hệ cố vấn và nhắc nhở", minLength: 5 },
      confirmLabel: absent ? "Ghi vắng & hoàn tiền" : present ? "Cố vấn có mặt" : status === "resolved" ? "Hoàn tất" : "Bác bỏ",
      danger: status === "dismissed" && !present,
      onSubmit: async (note) => {
        const err = await update(rep, status, note);
        if (!err) {
          setAction(null);
          toast.success(absent ? "Đã ghi cố vấn vắng mặt, học viên chờ hoàn tiền." : present ? "Đã bác bỏ báo vắng." : "Đã đóng báo cáo.");
        }
        return err;
      },
    });
  };

  const quick = (next) => setStatusFilter(statusFilter === next ? "open" : next);
  const reviewing = Math.max(0, (counts.open ?? 0) - (counts.pending ?? 0));

  return (
    <div className={adminPageWrap}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={adminHeaderRow}>
        <AdminPageHeader title="Hỗ trợ & khiếu nại" subtitle="Báo cáo về cố vấn, buổi hẹn, khóa học và đánh giá; báo vắng mặt cần kết luận để giải phóng tiền." />
        <AdminPageToolbar loading={loading} onRefresh={() => void load()} searchTerm={search} onSearchChange={setSearch} searchPlaceholder="Người gửi, đối tượng, nội dung…" />
      </motion.div>

      <div className={adminStatGrid3}>
        <StatCard label="Chờ nhận" value={String(counts.pending ?? 0)} hint="Chưa ai nhận xử lý" icon={Inbox} tone={VIOLET_TEXT} active={statusFilter === "pending"} onClick={() => quick("pending")} />
        <StatCard label="Đang xử lý" value={String(reviewing)} hint="Đã nhận, chưa đóng" icon={Clock} tone={VIOLET_TEXT} active={statusFilter === "reviewing"} onClick={() => quick("reviewing")} />
        <StatCard label="Tổng báo cáo" value={String(counts.total ?? 0)} hint={statusFilter === "all" ? "Mọi trạng thái" : "Theo bộ lọc hiện tại"} icon={CheckCircle2} tone={LIME_TEXT} active={statusFilter === "all"} onClick={() => quick("all")} />
      </div>

      <AdminListFilterBar
        countText={loading ? "Đang tải…" : search.trim() ? `${filtered.length} / ${reports.length} trên trang này` : `Trang ${pagination.page}/${pagination.totalPages || 1} · ${pagination.total ?? 0} báo cáo`}
        showReset={statusFilter !== "open" || typeFilter !== "all"}
        onReset={() => { setStatusFilter("open"); setTypeFilter("all"); }}
      >
        <AdminFilterSelect id="support-status" label="Trạng thái" value={statusFilter} onChange={setStatusFilter} options={STATUS_FILTERS} />
        <AdminFilterSelect id="support-type" label="Đối tượng" value={typeFilter} onChange={setTypeFilter} options={TYPE_FILTERS} />
      </AdminListFilterBar>

      <div className={adminGlassTable}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[60rem] text-sm">
            <thead>
              <tr>
                <th className={adminThCell}>Vấn đề</th>
                <th className={adminThCell}>Người gửi</th>
                <th className={adminThCell}>Nội dung</th>
                <th className={adminThCell}>Trạng thái</th>
                <th className={`${adminThCell} text-right`}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filtered.length === 0 ? (
                <tr><td colSpan={5} className={`${adminTdCell} py-10 text-center ${TEXT_MUTED}`}>Không có báo cáo phù hợp.</td></tr>
              ) : null}
              {filtered.map((rep) => {
                const d = parseDescription(rep.description);
                const link = targetLink(rep);
                const st = STATUS[rep.status] || { label: rep.status, icon: Clock, tone: TONE.muted };
                const dispute = isDispute(rep);
                const busy = busyId === rep._id;
                return (
                  <tr key={rep._id} className={`${ROW_BORDER} align-top`}>
                    <td className={adminTdCell}>
                      <p className={`font-semibold ${dispute ? ROSE_TEXT : TEXT_STRONG}`}>{REASON_LABELS[rep.reason] || rep.reason}</p>
                      <p className={`text-xs ${TEXT_MUTED}`}>{TARGET_LABELS[rep.targetType] || rep.targetType}</p>
                      <p className={`max-w-[13rem] truncate text-xs ${TEXT_MUTED}`} title={rep.targetLabel || ""}>{rep.targetLabel || "—"}</p>
                      {link ? (
                        <Link to={link} className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold hover:underline ${VIOLET_TEXT}`}>
                          Xem <ExternalLink size={11} aria-hidden />
                        </Link>
                      ) : null}
                    </td>
                    <td className={adminTdCell}>
                      <p className={`max-w-[11rem] truncate font-semibold ${TEXT_STRONG}`}>{rep.reportedBy?.name || "—"}</p>
                      <p className={`max-w-[11rem] truncate text-xs ${TEXT_MUTED}`} title={rep.reportedBy?.email || ""}>{rep.reportedBy?.email || ""}</p>
                      <p className={`mt-1 whitespace-nowrap text-xs ${TEXT_MUTED}`}>{fmtDateTime(rep.createdAt)}</p>
                    </td>
                    <td className={`${adminTdCell} max-w-[22rem]`}>
                      {d.title ? <p className={`font-semibold ${TEXT_STRONG}`}>{d.title}</p> : null}
                      <ClampText text={d.body || "—"} />
                      {dispute && isOpen(rep) ? <DisputeBox dispute={rep.dispute} /> : null}
                      {Array.isArray(rep.evidenceUrls) && rep.evidenceUrls.length && !dispute ? (
                        <p className="mt-1 flex flex-wrap gap-2 text-xs">
                          {rep.evidenceUrls.map((u, i) => (
                            <a key={u} href={resolveMediaUrl(u)} target="_blank" rel="noreferrer" className={`font-semibold underline ${VIOLET_TEXT}`}>Bằng chứng {i + 1}</a>
                          ))}
                        </p>
                      ) : null}
                      {rep.resolution && !isOpen(rep) ? <p className={`mt-1 line-clamp-2 text-xs font-semibold ${LIME_TEXT}`}>Kết quả: {rep.resolution}</p> : null}
                    </td>
                    <td className={adminTdCell}>
                      <StatusPill icon={st.icon} label={st.label} toneClass={st.tone} />
                      {rep.resolvedAt ? <p className={`mt-1 whitespace-nowrap text-xs ${TEXT_MUTED}`}>Đóng {fmtDateTime(rep.resolvedAt)}</p> : null}
                    </td>
                    <td className={`${adminTdCell} text-right`}>
                      {isOpen(rep) ? (
                        <div className="ml-auto flex w-36 flex-col gap-1.5 [&>button]:w-full [&>button]:justify-center">
                          {/* Báo cáo mới: nhận xử lý trước, rồi mới kết luận (người khác thấy đã có người nhận). */}
                          {rep.status === "pending" ? (
                            <button type="button" data-button-surface="none" disabled={busy} onClick={() => void claim(rep)} className={`${ROW_BTN} disabled:opacity-50`}>
                              <Hand size={14} aria-hidden /> Nhận xử lý
                            </button>
                          ) : dispute ? (
                            <>
                              <button type="button" data-button-surface="none" onClick={() => close(rep, "resolved")} className={`${ROW_BTN} ${ROSE_TEXT}`}>
                                <UserX size={14} aria-hidden /> Cố vấn vắng
                              </button>
                              <button type="button" data-button-surface="none" onClick={() => close(rep, "dismissed")} className={ROW_BTN}>
                                <UserCheck size={14} aria-hidden /> Cố vấn có mặt
                              </button>
                            </>
                          ) : (
                            <>
                              <button type="button" data-button-surface="none" onClick={() => close(rep, "resolved")} className={ROW_BTN}>
                                <CheckCircle2 size={14} aria-hidden /> Hoàn tất
                              </button>
                              <button type="button" data-button-surface="none" onClick={() => close(rep, "dismissed")} className={`${ROW_BTN} ${TEXT_MUTED}`}>
                                <XCircle size={14} aria-hidden /> Bác bỏ
                              </button>
                            </>
                          )}
                        </div>
                      ) : <span className={`text-xs ${TEXT_MUTED}`}>Đã đóng</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {(pagination.totalPages ?? 1) > 1 ? (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 [html[data-workspace-theme=light]_&]:border-slate-200">
            <p className={`text-xs ${TEXT_MUTED}`}>Trang {pagination.page} / {pagination.totalPages}</p>
            <div className="flex items-center gap-2">
              <button type="button" data-button-surface="none" disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className={`${ROW_BTN} disabled:opacity-40`}>
                <ChevronLeft size={14} aria-hidden /> Trước
              </button>
              <button type="button" data-button-surface="none" disabled={loading || page >= (pagination.totalPages || 1)} onClick={() => setPage((p) => p + 1)} className={`${ROW_BTN} disabled:opacity-40`}>
                Sau <ChevronRight size={14} aria-hidden />
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <ActionDialog action={action} onClose={() => setAction(null)} />
    </div>
  );
}
