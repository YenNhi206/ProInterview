import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { CalendarPlus, CheckCircle2, CreditCard, ExternalLink, Layers, MessageSquareWarning, PartyPopper, RefreshCw, Send, Wallet } from "lucide-react";
import {
  acceptLearningPath, disputeSupplementarySession, getLearningPath, previewLearningPathCancel, requestLearningPathCancel, requestLearningPathRevision,
} from "../../api/learningPathsApi.js";
import { competenciesApi } from "../../api/competenciesApi.js";
import { closeMentorshipRequest } from "../../api/mentorshipRequestsApi.js";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { CANDIDATE_NEXT_STEP, CANDIDATE_PATH_STATUS, pathProgress } from "../../utils/learningPath/candidateLearningPaths.js";
import { schedulableSession } from "../../utils/learningPath/learningPathTimeline.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { LearningPathTimeline } from "../../components/learningPath/LearningPathTimeline.jsx";
import { SessionSchedulePicker } from "../../components/learningPath/SessionSchedulePicker.jsx";
import "../../../styles/mentorship-requests.css";
import "../../../styles/learning-paths.css";
import { PageBreadcrumb } from "../../components/shared/PageBreadcrumb.jsx";

/**
 * LP-19: ứng viên xem lộ trình dạng timeline và đi hết luồng trên UI:
 * proposed → chấp nhận / yêu cầu sửa (LP-08) → pending_payment → chuyển khoản trọn gói (LP-10)
 * → active → đặt lịch từng buổi theo giờ rảnh của mentor (LP-12) → xem đạt / học lại / nhận xét (LP-13).
 */
export function LearningPathDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [path, setPath] = useState(null);
  const [framework, setFramework] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [revisionNote, setRevisionNote] = useState("");
  const [picking, setPicking] = useState(null);
  /** A-04 (mục 8): buổi bổ sung đang mở form khiếu nại + lý do. */
  const [disputing, setDisputing] = useState(null);
  const [disputeReason, setDisputeReason] = useState("");
  /** Xin dừng lộ trình đang học: form mở + lý do + tiền hoàn dự kiến (Admin quyết định). */
  const [stopOpen, setStopOpen] = useState(false);
  const [stopReason, setStopReason] = useState("");
  const [stopPreview, setStopPreview] = useState(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const { learningPath } = await getLearningPath(id);
      setPath(learningPath);
      setError("");
    } catch (e) {
      if (!quiet) setError(e.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  // Đề xuất (ar): mã CK còn hạn thì ẩn "Đóng yêu cầu mentor"; tới lúc mã hết hạn tải lại để hiện lại.
  const transferExpiresAt = path?.pendingTransfer?.paymentExpiresAt;
  useEffect(() => {
    if (!transferExpiresAt) return undefined;
    const ms = new Date(transferExpiresAt).getTime() - Date.now() + 1500;
    const timer = setTimeout(() => load(true), Math.max(1000, Math.min(ms, 2_147_000_000)));
    return () => clearTimeout(timer);
  }, [transferExpiresAt, load]);
  useEffect(() => {
    competenciesApi.getFramework().then((res) => res.success && setFramework(res.framework));
  }, []);
  // Khi tiền về (SePay / admin), lộ trình chuyển sang active trong lúc trang đang mở.
  const prevStatus = useRef(null);
  useEffect(() => {
    if (prevStatus.current === "pending_payment" && path?.status === "active") {
      setNotice("Đã nhận thanh toán. Bạn đặt lịch buổi 1 ngay bên dưới.");
    }
    prevStatus.current = path?.status ?? null;
  }, [path?.status]);

  async function run(action, message) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { learningPath } = await action();
      setPath(learningPath);
      setNotice(message);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="mr-page lp-page"><div className="mr-loading" role="status">Đang tải lộ trình…</div></div>;
  if (!path) {
    return (
      <div className="mr-page lp-page">
        <PageBreadcrumb className="mb-4" items={[{ label: "Lộ trình học của tôi", to: "/learning-paths" }]} current="Chi tiết lộ trình" />
        <div className="mr-error" role="alert">{error || "Không tìm thấy lộ trình."}</div>
      </div>
    );
  }

  // V4 C-07 "Review and pay": chưa trả tiền thì ứng viên được dừng (đóng yêu cầu mentor, lộ trình bị hủy).
  async function declinePath() {
    if (!(await confirmDialog({
      title: "Không theo lộ trình này?",
      message: "Yêu cầu mentor sẽ đóng và lộ trình chưa thanh toán bị hủy; mentor nhận thông báo. Nếu bạn đã chuyển khoản mà lộ trình chưa chuyển sang \"Đang học\", đừng hủy: chờ vài phút hoặc liên hệ hỗ trợ để đối soát.",
      confirmLabel: "Đóng yêu cầu",
      tone: "danger",
    }))) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await closeMentorshipRequest(path.mentorshipRequestId);
      await load(true);
      setNotice("Đã đóng yêu cầu mentor, lộ trình đã hủy.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const progress = pathProgress(path.sessions);
  const openSession = schedulableSession(path.sessions);
  const originalCount = path.sessions.filter((s) => Number(s.attempt) === 1).length;
  const goCheckout = () => navigate(`/checkout?type=learning_path&pathId=${encodeURIComponent(path.id)}`);

  async function openStopForm() {
    setStopOpen(true);
    setStopReason("");
    setStopPreview(null);
    try {
      const { preview } = await previewLearningPathCancel(path.id);
      setStopPreview(preview);
    } catch (e) {
      setError(e.message);
    }
  }

  /** Mentee không tự hủy được (hoàn tiền cần Admin chuyển khoản); gửi yêu cầu kèm lý do, Admin hủy hoặc từ chối. */
  const renderStopRequest = () => {
    const req = path.cancelRequest;
    if (req && !req.rejectedAt) {
      return (
        <p className="lp-field-hint" role="status">
          Bạn đã xin dừng lộ trình ngày {new Date(req.requestedAt).toLocaleDateString("vi-VN")}. Admin đang xem xét và sẽ báo qua thông báo.
        </p>
      );
    }
    if (!stopOpen) {
      return (
        <p className="lp-field-hint">
          {req?.rejectedAt ? `Admin chưa đồng ý yêu cầu dừng trước: ${req.rejectNote}. ` : "Không muốn học tiếp? "}
          <button type="button" data-button-surface="none" className="mr-text-button" disabled={busy} onClick={openStopForm}>
            Xin dừng lộ trình
          </button>
        </p>
      );
    }
    const refund = stopPreview ? stopPreview.refundAmount + (stopPreview.supplementaryRefund || 0) : null;
    return (
      <section className="mr-panel lp-block" aria-labelledby="lp-stop-title">
        <div className="lp-block-heading"><div><h2 id="lp-stop-title">Xin dừng lộ trình</h2></div></div>
        <p className="lp-shares">
          {refund === null
            ? "Đang tính tiền hoàn…"
            : `Nếu Admin đồng ý bây giờ, bạn được hoàn ${formatVnd(refund)} (đã học ${stopPreview.learnedSessions} buổi, phần đó mentor giữ). Buổi đã đặt chưa học sẽ bị hủy.`}
        </p>
        <div className="lp-revision-form">
          <label>Lý do <span className="lp-field-hint">10–2000 ký tự, gửi tới Admin</span>
            <textarea rows={3} maxLength={2000} value={stopReason} onChange={(e) => setStopReason(e.target.value)} placeholder="Ví dụ: Em đã nhận việc, không cần học tiếp các buổi còn lại." />
          </label>
          <div className="lp-picker-actions">
            <button type="button" data-button-surface="none" className="mr-secondary" onClick={() => setStopOpen(false)}>Đóng</button>
            <button type="button" data-button-surface="none" className="mr-primary" disabled={busy || stopReason.trim().length < 10}
              onClick={() => run(() => requestLearningPathCancel(path.id, stopReason.trim()), "Đã gửi yêu cầu dừng lộ trình. Admin sẽ xem và báo qua thông báo.")
                .then((ok) => { if (ok) setStopOpen(false); })}>
              <Send size={15} />Gửi yêu cầu
            </button>
          </div>
        </div>
      </section>
    );
  };

  const renderAction = (s) => {
    if (path.status !== "active") return null;
    if (s.canSchedule) {
      return picking === s.id ? (
        <SessionSchedulePicker
          path={path}
          session={s}
          onCancel={() => setPicking(null)}
          onScheduled={(next, message) => { setPath(next); setPicking(null); setNotice(message); }}
        />
      ) : (
        <button type="button" data-button-surface="none" className="mr-primary lp-attempt-action" onClick={() => setPicking(s.id)}>
          <CalendarPlus size={15} />Đặt lịch buổi này
        </button>
      );
    }
    if (s.status === "scheduled" && s.bookingId) {
      return <Link className="mr-text-button lp-attempt-action" to={`/session/${s.bookingId}`}>Xem buổi hẹn, vào phòng học <ExternalLink size={13} /></Link>;
    }
    if (s.status === "pending_payment") {
      const goPaySession = () => navigate(`/checkout?type=learning_path&pathId=${encodeURIComponent(path.id)}&sessionId=${encodeURIComponent(s.id)}`);
      if (disputing === s.id) {
        return (
          <div className="lp-revision-form lp-attempt-action">
            <label>Vì sao bạn thấy buổi bổ sung này chưa hợp lý? <span className="lp-field-hint">10–2000 ký tự, gửi tới đội hỗ trợ</span>
              <textarea rows={3} maxLength={2000} value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} placeholder="Ví dụ: Buổi học lại chưa đạt vì mentor vào trễ 20 phút, em không đồng ý trả thêm phí." />
            </label>
            <div className="lp-picker-actions">
              <button type="button" data-button-surface="none" className="mr-secondary" onClick={() => setDisputing(null)}>Hủy</button>
              <button type="button" data-button-surface="none" className="mr-primary" disabled={busy || disputeReason.trim().length < 10}
                onClick={() => run(() => disputeSupplementarySession(path.id, s.id, disputeReason.trim()), "Đã gửi khiếu nại. Đội hỗ trợ sẽ xem và phản hồi qua thông báo.")
                  .then((ok) => { if (ok) { setDisputing(null); setDisputeReason(""); } })}>
                <Send size={15} />Gửi khiếu nại
              </button>
            </div>
          </div>
        );
      }
      return (
        <div className="lp-picker-actions lp-attempt-action">
          <button type="button" data-button-surface="none" className="mr-primary" disabled={busy} onClick={goPaySession}>
            <CreditCard size={15} />Thanh toán {formatVnd(s.shareAmount)}
          </button>
          {s.disputeResolution === "kept" ? (
            <span className="lp-field-hint">Admin đã xem khiếu nại và giữ đề xuất. Thanh toán để học tiếp, hoặc xin dừng lộ trình ở cuối trang.</span>
          ) : s.disputed ? (
            <span className="lp-field-hint">Đã gửi khiếu nại, đang chờ đội hỗ trợ xử lý.</span>
          ) : (
            <button type="button" data-button-surface="none" className="mr-secondary" disabled={busy} onClick={() => { setDisputing(s.id); setDisputeReason(""); }}>
              <MessageSquareWarning size={15} />Khiếu nại
            </button>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="mr-page lp-page lp-detail">
      <PageBreadcrumb className="mb-4" items={[{ label: "Lộ trình học của tôi", to: "/learning-paths" }]} current={path.goal || path.request?.title || "Chi tiết lộ trình"} />

      <header className="mr-panel mr-detail-overview">
        <div className="mr-meta">
          <span className={`mr-status ${path.status}`}><span className="mr-status-dot" />{CANDIDATE_PATH_STATUS[path.status] || path.status}</span>
          <span>{path.version > 1 ? `Bản ${path.version}` : ""}{path.proposedAt ? ` · Gửi ngày ${new Date(path.proposedAt).toLocaleDateString("vi-VN")}` : ""}</span>
          <button type="button" data-button-surface="none" className="pi-refresh-icon-btn group" onClick={() => load()} aria-label="Làm mới" title="Làm mới"><RefreshCw size={17} strokeWidth={1.85} className="transition-transform duration-500 group-hover:rotate-180" aria-hidden="true" /></button>
        </div>
        <h1 className="lp-detail-title">{path.goal || path.request?.title || "Lộ trình học"}</h1>
        <p className="mr-row-position">
          Mentor {path.mentor?.publicId ? <Link to={`/mentors/${path.mentor.publicId}`} className="lp-mentor-link">{path.mentor.name}</Link> : path.mentor?.name}
          {path.mentor?.title ? ` · ${path.mentor.title}` : ""}{path.request?.position ? ` · ${path.request.position}` : ""}
        </p>
        <div className="lp-card-facts">
          <span><Layers size={14} />{originalCount} buổi</span>
          <span><Wallet size={14} />{formatVnd(path.totalAmount)} trọn gói</span>
          {["active", "completed"].includes(path.status) && <span><CheckCircle2 size={14} />Đã đạt {progress.done}/{progress.total} buổi</span>}
        </div>
        <p className="lp-next-step">{CANDIDATE_NEXT_STEP[path.status]}</p>
        {path.jobPost && (
          <p className="lp-field-hint">
            Gắn với tin tuyển dụng: {path.jobPost.title}{path.jobPost.company?.name ? ` · ${path.jobPost.company.name}` : ""}
            {path.jobPost.fromSnapshot && !path.jobPost.isOpen ? " (tin đã đóng; lộ trình giữ mục tiêu lúc mentor gửi đề xuất)" : ""}
          </p>
        )}
      </header>

      {error && <div className="mr-error" role="alert">{error}</div>}
      {notice && <div className="mr-notice" role="status"><CheckCircle2 size={18} />{notice}</div>}

      {path.status === "proposed" && (
        <section className="mr-panel lp-block" aria-labelledby="lp-review-title">
          <div className="lp-block-heading"><div><span className="mr-eyebrow">Bước 1</span><h2 id="lp-review-title">Xem và phản hồi lộ trình</h2></div></div>
          <p className="lp-shares">Đồng ý thì bạn chuyển sang thanh toán trọn gói {formatVnd(path.totalAmount)}. Chưa hợp lý thì yêu cầu mentor sửa, mentor sẽ gửi lại bản mới.</p>
          {revisionOpen ? (
            <div className="lp-revision-form">
              <label>Bạn muốn mentor sửa gì? <span className="lp-field-hint">5–2000 ký tự</span>
                <textarea rows={4} maxLength={2000} value={revisionNote} onChange={(e) => setRevisionNote(e.target.value)} placeholder="Ví dụ: Em muốn thêm 1 buổi luyện câu hỏi tình huống, giảm buổi SQL." />
              </label>
              <div className="lp-picker-actions">
                <button type="button" data-button-surface="none" className="mr-secondary" onClick={() => setRevisionOpen(false)}>Hủy</button>
                <button type="button" data-button-surface="none" className="mr-primary" disabled={busy || revisionNote.trim().length < 5}
                  onClick={() => run(() => requestLearningPathRevision(path.id, revisionNote.trim()), "Đã gửi yêu cầu sửa cho mentor.").then((ok) => ok && setRevisionOpen(false))}>
                  <Send size={15} />Gửi yêu cầu sửa
                </button>
              </div>
            </div>
          ) : (
            <div className="lp-picker-actions">
              <button type="button" data-button-surface="none" className="mr-secondary" disabled={busy} onClick={() => setRevisionOpen(true)}><MessageSquareWarning size={15} />Yêu cầu sửa</button>
              <button type="button" data-button-surface="none" className="mr-primary" disabled={busy}
                onClick={async () => {
                  // Chấp nhận xong đi thẳng tới màn thanh toán chung, như mua gói luyện / đặt mentor.
                  if (await run(() => acceptLearningPath(path.id, path.version), "Bạn đã chấp nhận lộ trình. Thanh toán để bắt đầu học.")) goCheckout();
                }}>
                <CheckCircle2 size={15} />Chấp nhận lộ trình
              </button>
            </div>
          )}
        </section>
      )}

      {path.status === "revision_requested" && (
        <div className="lp-revision" role="note">
          <MessageSquareWarning size={16} />
          <div><strong>Bạn đã yêu cầu sửa — đang chờ mentor gửi lại</strong>{path.revisionNote}<span className="lp-field-hint">Mentor không gửi lại trong 7 ngày thì lộ trình tự hủy (bạn chưa trả tiền nên không mất phí).</span></div>
        </div>
      )}

      {path.status === "pending_payment" && (
        /* Thanh toán qua /checkout như đặt mentor, gói Pro, gói luyện (xác nhận đơn, QR, đếm ngược, tự kiểm tra tiền về). */
        <section className="mr-panel lp-block lp-pay" aria-labelledby="lp-pay-title">
          <div className="lp-block-heading">
            <div><span className="mr-eyebrow">Bước 2</span><h2 id="lp-pay-title">Thanh toán trọn gói {formatVnd(path.totalAmount)}</h2></div>
          </div>
          <p className="lp-shares">Trả một lần cho cả {originalCount} buổi. Buổi học lại lần đầu miễn phí. Sau khi tiền về, bạn đặt lịch từng buổi theo giờ rảnh của mentor.</p>
          <button type="button" data-button-surface="none" className="mr-primary lp-pay-start" onClick={goCheckout}>
            <CreditCard size={15} />Thanh toán
          </button>
        </section>
      )}

      {path.status === "pending_payment" && path.pendingTransfer ? (
        <p className="lp-field-hint" role="status">
          Đang chờ xác nhận chuyển khoản mã <strong>{path.pendingTransfer.orderRef}</strong>
          {path.pendingTransfer.paymentExpiresAt
            ? ` (mã còn hạn tới ${new Date(path.pendingTransfer.paymentExpiresAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })})`
            : ""}
          . Nếu bạn đã chuyển tiền, lộ trình tự chuyển sang &quot;Đang học&quot; khi tiền về. Không thanh toán nữa thì đóng yêu cầu mentor được sau khi mã hết hạn.
        </p>
      ) : ["proposed", "revision_requested", "pending_payment"].includes(path.status) && (
        <p className="lp-field-hint">
          Không muốn tiếp tục với lộ trình này?{" "}
          <button type="button" data-button-surface="none" className="mr-text-button" disabled={busy} onClick={declinePath}>
            Đóng yêu cầu mentor (trước khi thanh toán)
          </button>
        </p>
      )}

      {path.status === "cancelled" && path.cancelReason && (
        <p className="lp-field-hint" role="status">Lộ trình đã hủy{path.cancelledAt ? ` ngày ${new Date(path.cancelledAt).toLocaleDateString("vi-VN")}` : ""}. Lý do: {path.cancelReason}</p>
      )}

      {path.status === "completed" && (
        <div className="mr-notice lp-done" role="status"><PartyPopper size={18} />Bạn đã hoàn thành lộ trình{path.completedAt ? ` ngày ${new Date(path.completedAt).toLocaleDateString("vi-VN")}` : ""}. Chúc mừng!</div>
      )}

      <section className="mr-panel lp-block" aria-labelledby="lp-sessions-title">
        <div className="lp-block-heading">
          <div><span className="mr-eyebrow">{path.status === "active" ? "Đang học" : "Nội dung"}</span><h2 id="lp-sessions-title">Các buổi trong lộ trình</h2></div>
          {path.status === "active" && (
            <span className="lp-counter">{openSession ? `Đang mở: buổi ${openSession.order}${Number(openSession.attempt) > 1 ? " (học lại)" : ""}` : "Chờ mentor chấm buổi đang học"}</span>
          )}
        </div>
        {path.status === "active" && <p className="lp-shares">Học lần lượt: buổi sau chỉ mở khi mentor chấm buổi trước đạt. Chưa đạt lần đầu thì được học lại miễn phí.</p>}
        <LearningPathTimeline path={path} framework={framework} renderAction={renderAction} />
      </section>

      {path.status === "active" && renderStopRequest()}

      {path.request && (
        <Link to={`/mentor-requests/${path.mentorshipRequestId}`} className="mr-text-button">Xem yêu cầu mentor ban đầu →</Link>
      )}
    </div>
  );
}
