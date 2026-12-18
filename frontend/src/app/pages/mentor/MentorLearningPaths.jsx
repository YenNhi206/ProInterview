import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, CalendarCheck2, CircleDashed, ClipboardEdit, GraduationCap, Layers, RefreshCw, Route, Wallet } from "lucide-react";
import { MentorStatPanel, MentorStatFrame } from "../../components/mentor/MentorStatFrames.jsx";
import { listLearningPaths } from "../../api/learningPathsApi.js";
import { listMentorshipRequests } from "../../api/mentorshipRequestsApi.js";
import { PATH_STATUS, draftableRequests } from "../../utils/learningPath/learningPathEditor.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { MentorPageShell } from "../../components/mentor/MentorPageShell.jsx";
import { MentorPageHeader } from "../../components/mentor/MentorPageHeader.jsx";
import "../../../styles/mentorship-requests.css";
import "../../../styles/learning-paths.css";

const TABS = [
  { key: "all", label: "Tất cả", statuses: null },
  { key: "todo", label: "Cần xử lý", statuses: ["draft", "revision_requested"] },
  { key: "sent", label: "Đã gửi", statuses: ["proposed", "pending_payment"] },
  { key: "active", label: "Đang học", statuses: ["active"] },
  { key: "closed", label: "Đã kết thúc", statuses: ["completed", "cancelled"] },
];
const date = (value) => (value ? new Date(value).toLocaleDateString("vi-VN") : "");

/** LP-20: Mentor xem lộ trình đã soạn và các yêu cầu sẵn sàng soạn lộ trình. */
export function MentorLearningPaths() {
  const [paths, setPaths] = useState([]);
  const [requests, setRequests] = useState([]);
  const [tab, setTab] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([listLearningPaths(), listMentorshipRequests("mine")])
      .then(([pathBody, requestBody]) => {
        if (!active) return;
        setPaths(pathBody.learningPaths || []);
        setRequests(draftableRequests(requestBody.requests));
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [reload]);

  const counts = useMemo(
    () => Object.fromEntries(TABS.map((t) => [t.key, t.statuses ? paths.filter((p) => t.statuses.includes(p.status)).length : paths.length])),
    [paths],
  );
  const visible = useMemo(() => {
    const statuses = TABS.find((t) => t.key === tab)?.statuses;
    return statuses ? paths.filter((p) => statuses.includes(p.status)) : paths;
  }, [paths, tab]);

  return (
    <MentorPageShell bottomPad="pb-24" showAmbient={false} className="bg-transparent text-white">
      <div className="relative z-10 mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8 py-5">
        <div className="mr-page mr-page-mentor lp-page !max-w-none !p-0">
          <MentorPageHeader
            title="Lộ trình"
            highlight="học tập"
            subtitle="Soạn lộ trình cho mentee đã chọn bạn, theo dõi lộ trình đã gửi và đang học."
            actions={
              <button
                type="button"
                data-button-surface="none"
                disabled={loading}
                onClick={() => setReload((v) => v + 1)}
                aria-label="Làm mới danh sách"
                title="Làm mới"
                className="pi-refresh-icon-btn group"
              >
                <RefreshCw size={17} strokeWidth={1.85} className={`transition-transform duration-500 ${loading ? "animate-spin" : "group-hover:rotate-180"}`} aria-hidden="true" />
              </button>
            }
          />

      {error && (
        <div className="mr-error" role="alert">
          {error}
          <button data-button-surface="none" onClick={() => setReload((v) => v + 1)}><RefreshCw size={14} /> Tải lại</button>
        </div>
      )}

      {loading ? (
        <div className="mr-loading" role="status">Đang tải lộ trình…</div>
      ) : (
        <>
          <MentorStatPanel className="mb-8">
            <MentorStatFrame index={1} value={requests.length} title="Sẵn sàng soạn" subtitle="Mentee đã chọn bạn, chưa có lộ trình" cornerIcon={ClipboardEdit} accent="lime" compact />
            <MentorStatFrame index={2} value={counts.todo} title="Cần xử lý" subtitle="Bản nháp hoặc mentee xin sửa" cornerIcon={Route} accent="purple" compact />
            <MentorStatFrame index={3} value={counts.active} title="Đang học" subtitle="Mentee đang theo lộ trình" cornerIcon={GraduationCap} accent="purple" compact />
          </MentorStatPanel>

          {requests.length > 0 && (
            <section className="lp-ready" aria-labelledby="lp-ready-title">
              <div className="lp-ready-heading">
                <h2 id="lp-ready-title">Sẵn sàng soạn lộ trình</h2>
                <p>Mentee đã chọn bạn. Có thể soạn trước, gửi được khi buổi đánh giá 0đ hoàn thành.</p>
              </div>
              <div className="lp-ready-list">
                {requests.map((r) => {
                  const done = r.assessment?.status === "completed";
                  // Chưa có buổi 0đ (hoặc buổi trước bị hủy / vắng): bước đầu tiên là hẹn buổi 0đ.
                  const needsAssessment = !r.assessment || ["cancelled", "no_show"].includes(r.assessment.status);
                  return (
                    <article className="lp-ready-card" key={r.id}>
                      <h3>{r.title}</h3>
                      <p>{r.position}</p>
                      <span className={`lp-ready-assess ${done ? "is-done" : ""}`}>
                        {done ? <CalendarCheck2 size={14} /> : <CircleDashed size={14} />}
                        {done ? "Đã xong buổi đánh giá 0đ" : r.assessment ? `Buổi 0đ: ${r.assessment.timeSlot} · ${r.assessment.date}` : "Chưa hẹn buổi đánh giá 0đ"}
                      </span>
                      <div className="lp-ready-actions">
                        {needsAssessment && (
                          <Link className="mr-primary" to={`/mentor/requests/${r.id}#buoi-danh-gia`}>
                            Hẹn buổi đánh giá 0đ <ArrowRight size={15} />
                          </Link>
                        )}
                        <Link className={needsAssessment ? "mr-secondary" : "mr-primary"} to={`/mentor/learning-paths/new?requestId=${r.id}`}>
                          Soạn lộ trình <ArrowRight size={15} />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          <div className="mb-6 rounded-2xl border border-white/10 bg-[#160f26]/85 p-4 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur-xl">
            <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Lọc lộ trình theo trạng thái">
              {TABS.map((t) => {
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-button-surface="none"
                    onClick={() => setTab(t.key)}
                    className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${active ? "bg-[#93f72b] text-slate-950" : "text-slate-400 hover:text-white"}`}
                  >
                    {t.label}
                    <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-black tabular-nums ${active ? "bg-slate-950/15 text-slate-950" : "bg-white/10 text-slate-400"}`}>
                      {counts[t.key]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {visible.length ? (
            <div className="mr-list">
              {visible.map((p) => {
                const firstSessions = p.sessions.filter((s) => (s.attempt || 1) === 1).length;
                return (
                  <Link to={`/mentor/learning-paths/${p.id}/edit`} className="mr-list-item" key={p.id}>
                    <div className="mr-meta">
                      <span className={`mr-status ${p.status}`}>{PATH_STATUS[p.status] || p.status}</span>
                      <span>Cập nhật {date(p.updatedAt)}{p.version > 1 ? ` · bản ${p.version}` : ""}</span>
                    </div>
                    <h2>{p.goal || p.request?.title || "Lộ trình chưa đặt mục tiêu"}</h2>
                    <p className="mr-row-position">{p.candidate?.name} · {p.request?.position || "Vị trí chưa rõ"}</p>
                    <div className="lp-card-facts">
                      <span><Layers size={14} />{firstSessions} buổi</span>
                      <span><Wallet size={14} />{p.totalAmount ? formatVnd(p.totalAmount) : "Chưa đặt giá"}</span>
                    </div>
                    <div className="mr-list-link">
                      {["draft", "revision_requested"].includes(p.status) ? "Mở trình soạn" : "Xem lộ trình"}
                      <ArrowRight size={16} />
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mr-empty mr-panel">
              <Route size={30} />
              <h2>{paths.length ? "Không có lộ trình ở mục này" : "Bạn chưa soạn lộ trình nào"}</h2>
              <p>
                {paths.length
                  ? "Chọn mục khác để xem các lộ trình còn lại."
                  : "Khi mentee chọn bạn ở mục Nhu cầu mentee, hẹn buổi đánh giá 0đ rồi soạn lộ trình tại đây."}
              </p>
              {!paths.length && <Link to="/mentor/requests" className="mr-text-button">Mở Nhu cầu mentee →</Link>}
            </div>
          )}
        </>
      )}
        </div>
      </div>
    </MentorPageShell>
  );
}
