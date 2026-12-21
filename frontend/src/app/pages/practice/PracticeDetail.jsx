import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  Building2, CheckCircle2, Clock, Mail, CreditCard, Layers, Loader2, PartyPopper, RefreshCw, Send, Video, Wallet, X, XCircle,
} from "lucide-react";
import { candidatePracticeApi } from "../../api/companyPracticesApi.js";
import {
  PRACTICE_STATUS, ROUND_OUTCOME, ROUND_STATUS, canJoinRound, candidateNextStep, formatPracticeDay, practiceProgress, slotStartMs,
} from "../../utils/practice/practiceView.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { PageBreadcrumb } from "../../components/shared/PageBreadcrumb.jsx";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import { getUser } from "../../utils/auth/auth.js";
import { RoundHistory } from "../../components/practice/RoundHistory.jsx";
import "../../../styles/mentorship-requests.css";
import "../../../styles/learning-paths.css";

/**
 * Nút vào phòng luôn hiện cho vòng đã chốt lịch: trước giờ thì mờ kèm giờ mở, tới giờ tự bật (không cần tải lại trang).
 * Khung giờ khớp backend `assertJoinable`: từ 15 phút trước giờ bắt đầu tới 60 phút sau giờ kết thúc.
 */
function JoinRoundButton({ round, onJoin }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  const open = canJoinRound(round, now);
  const start = slotStartMs(round.date, round.timeSlot);
  const opensAt = Number.isFinite(start) ? new Date(start - 15 * 60_000) : null;
  const ended = !open && opensAt && now > opensAt.getTime();
  const opensLabel = opensAt
    ? `${String(opensAt.getHours()).padStart(2, "0")}:${String(opensAt.getMinutes()).padStart(2, "0")} ngày ${String(opensAt.getDate()).padStart(2, "0")}/${String(opensAt.getMonth() + 1).padStart(2, "0")}`
    : "";
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type="button" data-button-surface="none" className="mr-primary" disabled={!open} onClick={onJoin}>
        <Video size={15} />Vào phòng phỏng vấn
      </button>
      {!open && (
        <span className="lp-field-hint">
          {ended ? "Đã quá giờ vào phòng của vòng này." : `Phòng mở lúc ${opensLabel} (15 phút trước giờ bắt đầu).`}
        </span>
      )}
    </div>
  );
}

/** CP-13b: chọn khung giờ cho vòng đang mở (lịch doanh nghiệp, đã bỏ giờ người khác đặt). */
/**
 * Đề xuất (av): doanh nghiệp đã xếp lịch → ứng viên xác nhận, hoặc báo không tham gia kèm lý do để được xếp giờ khác.
 * Không trả lời tới giờ hẹn: lịch gửi trước ≥ 24h thì vòng bị huỷ, không hoàn tiền; lịch gửi sát hơn thì vòng quay về
 * chờ HR xếp lại (`round.unansweredForfeits`, backend `expireUnansweredProposals`, A-04).
 */
function RoundResponse({ practice, round, onDone }) {
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(accept) {
    if (!accept && reason.trim().length < 5) return setError("Nhập lý do (ít nhất 5 ký tự) để doanh nghiệp xếp giờ khác.");
    setBusy(true);
    setError("");
    const res = await candidatePracticeApi.respond(practice.id, round.id, accept ? { accept: true } : { accept: false, reason: reason.trim() });
    setBusy(false);
    if (!res.success) return setError(res.error);
    onDone(accept
      ? `Đã xác nhận vòng ${round.order} lúc ${round.timeSlot} ngày ${round.date}. Phòng mở từ 15 phút trước giờ bắt đầu.`
      : `Đã báo doanh nghiệp bạn không tham gia được. Doanh nghiệp sẽ xếp giờ khác.`);
  }

  const company = practice.job?.company?.name || "Doanh nghiệp";
  const candidateName = getUser()?.name || "bạn";
  const row = "grid grid-cols-[110px_1fr] gap-3 py-2 sm:grid-cols-[140px_1fr]";

  return (
    <article className="overflow-hidden rounded-2xl border border-violet-400/25 bg-[#120c22] text-sm text-slate-300" aria-label={`Thư mời phỏng vấn vòng ${round.order}`}>
      {/* Phần đầu thư: người gửi, tiêu đề */}
      <header className="border-b border-white/10 bg-white/[0.03] px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-violet-300"><Mail size={13} />Thư mời phỏng vấn</p>
          <span className={`mr-status ${round.status}`}><span className="mr-status-dot" />{ROUND_STATUS[round.status] || round.status}</span>
        </div>
        <h3 className="mt-1 text-base font-bold text-white sm:text-lg">
          {company} mời bạn tham gia Vòng {round.order}: {round.name}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">Từ: Bộ phận tuyển dụng {company} · qua ProInterview</p>
      </header>

      <div className="space-y-3 px-4 py-4 sm:px-5">
        <p>Chào <strong className="text-white">{candidateName}</strong>,</p>
        <p>
          Cảm ơn bạn đã đăng ký gói luyện phỏng vấn vị trí <strong className="text-white">{practice.job?.title}</strong>.
          {" "}{company} trân trọng mời bạn tham gia buổi phỏng vấn với thông tin như sau:
        </p>

        <dl className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02] px-4">
          <div className={row}><dt className="text-slate-500">Vòng</dt><dd className="font-semibold text-white">Vòng {round.order}: {round.name}</dd></div>
          <div className={row}><dt className="text-slate-500">Thời gian</dt><dd className="font-semibold text-white">{round.timeSlot} · {formatPracticeDay(round.date)} ({round.date})</dd></div>
          <div className={row}><dt className="text-slate-500">Thời lượng</dt><dd className="font-semibold text-white">{round.durationMinutes} phút</dd></div>
          <div className={row}><dt className="text-slate-500">Hình thức</dt><dd className="font-semibold text-white">Phỏng vấn video trên ProInterview (phòng mở trước 15 phút)</dd></div>
          {round.description && <div className={row}><dt className="text-slate-500">Nội dung</dt><dd>{round.description}</dd></div>}
          {round.proposalNote && <div className={row}><dt className="text-slate-500">Lời nhắn HR</dt><dd className="whitespace-pre-line">{round.proposalNote}</dd></div>}
          <div className={row}>
            <dt className="text-slate-500">Hạn trả lời</dt>
            <dd>
              <span className="font-semibold text-amber-300">Trước {round.timeSlot} ngày {round.date}</span>
              <span className="mt-0.5 block text-xs text-slate-500">
                {round.unansweredForfeits
                  ? "Quá hạn mà chưa trả lời, vòng này bị huỷ và không được hoàn tiền."
                  : "Lịch gửi chưa tới 24 giờ trước giờ hẹn: nếu bạn không kịp trả lời, doanh nghiệp sẽ xếp lại lịch khác."}
              </span>
            </dd>
          </div>
        </dl>

        <p>
          Vui lòng xác nhận tham gia. Nếu thời gian này chưa phù hợp, hãy cho chúng tôi biết lý do để sắp xếp lịch khác.
        </p>
        <p className="text-slate-400">Trân trọng,<br /><span className="font-semibold text-slate-200">Bộ phận tuyển dụng {company}</span></p>
      </div>

      <footer className="border-t border-white/10 bg-white/[0.02] px-4 py-3 sm:px-5">
        {declining ? (
          <div>
            <label className="block text-xs text-slate-300">Lý do không tham gia (gửi tới {company})
              <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: trùng lịch học, có thể tham gia sau 18:00 các ngày thường"
                className="mt-1 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none" />
            </label>
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              <button type="button" data-button-surface="none" className="mr-secondary" disabled={busy} onClick={() => { setDeclining(false); setError(""); }}>Quay lại</button>
              <button type="button" data-button-surface="none" className="mr-primary" disabled={busy} onClick={() => send(false)}>
                {busy ? <Loader2 size={15} className="lp-spin" /> : <Send size={15} />}Gửi lý do
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" data-button-surface="none" className="mr-primary" disabled={busy} onClick={() => send(true)}>
              {busy ? <Loader2 size={15} className="lp-spin" /> : <CheckCircle2 size={15} />}Xác nhận tham gia
            </button>
            <button type="button" data-button-surface="none" className="mr-secondary" disabled={busy} onClick={() => setDeclining(true)}><XCircle size={15} />Không tham gia được</button>
          </div>
        )}
        {error && <div className="mr-error mt-2" role="alert">{error}</div>}
      </footer>
    </article>
  );
}

function RoundResult({ round }) {
  if (round.status !== "done") return null;
  const passed = round.outcome === "passed";
  return (
    <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-sm">
      <p className={`flex items-center gap-2 font-bold ${passed ? "text-emerald-300" : "text-amber-300"}`}>
        {passed ? <CheckCircle2 size={15} /> : <XCircle size={15} />}{ROUND_OUTCOME[round.outcome] || "Có kết quả"}
        {round.interviewerName ? <span className="font-normal text-slate-400">· Người phỏng vấn: {round.interviewerName}</span> : null}
      </p>
      {round.feedback?.summary && <p className="mt-2 text-slate-200">{round.feedback.summary}</p>}
      {round.feedback?.strengths?.length > 0 && <p className="mt-2 text-slate-300"><strong>Điểm mạnh:</strong> {round.feedback.strengths.join("; ")}</p>}
      {round.feedback?.improvements?.length > 0 && <p className="mt-1 text-slate-300"><strong>Cần cải thiện:</strong> {round.feedback.improvements.join("; ")}</p>}
      {round.rubricScores?.length > 0 && (
        <ul className="mt-2 grid gap-1 text-xs text-slate-300">
          {round.rubricScores.map((s) => <li key={s.criterionKey}>{s.criterionName}: <strong className="text-white">{s.score}/5</strong>{s.note ? ` — ${s.note}` : ""}</li>)}
        </ul>
      )}
    </div>
  );
}

/**
 * CP-13a/b: chi tiết gói luyện của ứng viên. pending_payment → chuyển khoản (CP-06) → active → HR xếp lịch, ứng viên xác nhận (đề xuất (av))
 * vòng đang mở (CP-07, tuần tự) → vào phòng → xem kết quả từng vòng (CP-08).
 */
export function PracticeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [practice, setPractice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    const res = await candidatePracticeApi.get(id);
    if (res.success) { setPractice(res.practice); setError(""); }
    else if (!quiet) setError(res.error);
    if (!quiet) setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);
  const prev = useRef(null);
  useEffect(() => {
    if (prev.current === "pending_payment" && practice?.status === "active") setNotice("Đã nhận thanh toán. Doanh nghiệp sẽ xếp lịch vòng 1 và gửi bạn xác nhận.");
    prev.current = practice?.status ?? null;
  }, [practice?.status]);

  // Đề xuất (as): mã CK còn hạn thì backend chặn bỏ gói; hết hạn thì tải lại để hiện lại nút "Bỏ gói".
  const transfer = practice?.status === "pending_payment" ? practice.pendingTransfer : null;
  const transferExpiresAt = transfer && !transfer.submitted ? transfer.paymentExpiresAt : null;
  useEffect(() => {
    if (!transferExpiresAt) return undefined;
    const ms = new Date(transferExpiresAt).getTime() - Date.now();
    if (!(ms > 0)) return undefined;
    const timer = setTimeout(() => load(true), Math.min(ms + 1500, 2_147_000_000));
    return () => clearTimeout(timer);
  }, [transferExpiresAt, load]);

  async function cancelUnpaid() {
    const ok = await confirmDialog({ title: "Bỏ gói chưa thanh toán?", message: "Gói và mã chuyển khoản đã hết hạn sẽ bị huỷ. Bạn có thể mua lại sau.", confirmLabel: "Bỏ gói", tone: "danger" });
    if (!ok) return;
    setBusy(true);
    const res = await candidatePracticeApi.cancelUnpaid(id);
    setBusy(false);
    if (!res.success) return setError(res.error);
    setPractice(res.practice);
    setNotice("Đã bỏ gói.");
  }

  if (loading) return <div className="mr-page lp-page"><div className="mr-loading" role="status">Đang tải gói luyện…</div></div>;
  if (!practice) {
    return (
      <div className="mr-page lp-page">
        <PageBreadcrumb className="mb-4" items={[{ label: "Gói luyện với doanh nghiệp", to: "/company-practices" }]} current="Chi tiết" />
        <div className="mr-error" role="alert">{error || "Không tìm thấy gói luyện."}</div>
      </div>
    );
  }

  const progress = practiceProgress(practice.rounds);

  return (
    <div className="mr-page lp-page lp-detail">
      <PageBreadcrumb className="mb-4" items={[{ label: "Gói luyện với doanh nghiệp", to: "/company-practices" }]} current={practice.job.title} />

      {/* Một ô duy nhất: tổng quan gói, bước thanh toán (nếu có) và các vòng — không chia nhiều ô. */}
      <section className="mr-panel mr-detail-overview">
      <header>
        <div className="mr-meta">
          <span className={`mr-status ${practice.status}`}><span className="mr-status-dot" />{PRACTICE_STATUS[practice.status] || practice.status}</span>
          <button type="button" data-button-surface="none" className="pi-refresh-icon-btn group" onClick={() => load()} aria-label="Làm mới" title="Làm mới"><RefreshCw size={17} strokeWidth={1.85} className="transition-transform duration-500 group-hover:rotate-180" aria-hidden="true" /></button>
        </div>
        <h1 className="lp-detail-title">Luyện phỏng vấn: {practice.job.title}</h1>
        <div className="lp-card-facts">
          {practice.job.company?.name && <span><Building2 size={14} />{practice.job.company.name}</span>}
          <span><Layers size={14} />{practice.rounds.length} vòng · {progress.done} đã có kết quả</span>
          <span><Wallet size={14} />{formatVnd(practice.totalAmount)} trọn gói</span>
        </div>
        <p className="lp-next-step">{candidateNextStep(practice)}</p>
        <p className="lp-field-hint">
          Đây là buổi luyện tập, không phải vòng tuyển dụng. Doanh nghiệp xem được tên, email, CV bạn chọn và kết quả các vòng.{" "}
          <Link to={`/jobs/${practice.job.id}`} className="underline">Xem tin tuyển dụng</Link>
        </p>
      </header>

      {error && <div className="mr-error mt-4" role="alert">{error}</div>}
      {notice && <div className="mr-notice mt-4" role="status"><CheckCircle2 size={18} />{notice}</div>}

      {practice.status === "pending_payment" && (
        <>
          {/* Thanh toán qua /checkout như đặt mentor, gói Pro (QR, đếm ngược, tự kiểm tra tiền về). */}
          <section className="lp-block lp-pay mt-6 border-t border-white/10 pt-6" aria-labelledby="cp-pay-title">
            <div className="lp-block-heading">
              <div><span className="mr-eyebrow">Bước 1</span><h2 id="cp-pay-title">Thanh toán trọn gói {formatVnd(practice.totalAmount)}</h2></div>
            </div>
            <p className="lp-shares">Trả một lần cho cả {practice.rounds.length} vòng. Sau khi tiền về, vòng 1 mở để bạn chọn giờ theo lịch doanh nghiệp.</p>
            <button type="button" data-button-surface="none" className="mr-primary lp-pay-start"
              onClick={() => navigate(`/checkout?type=company_practice&practiceId=${encodeURIComponent(practice.id)}`)}>
              <CreditCard size={15} />Thanh toán
            </button>
          </section>
          {transfer ? (
            <p className="lp-field-hint" role="status">
              {transfer.submitted ? (
                <>Bạn đã báo chuyển khoản mã <strong>{transfer.orderRef}</strong>. Gói tự chuyển sang &quot;Đang luyện&quot; khi Admin hoặc ngân hàng xác nhận. Nếu chưa chuyển tiền thật, liên hệ hỗ trợ để huỷ.</>
              ) : (
                <>
                  Đang chờ xác nhận chuyển khoản mã <strong>{transfer.orderRef}</strong>
                  {transfer.paymentExpiresAt
                    ? ` (mã còn hạn tới ${new Date(transfer.paymentExpiresAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })})`
                    : ""}
                  . Nếu bạn đã chuyển tiền, gói tự chuyển sang &quot;Đang luyện&quot; khi tiền về. Không thanh toán nữa thì bỏ gói được sau khi mã hết hạn.
                </>
              )}
            </p>
          ) : (
            <button type="button" data-button-surface="none" className="mr-text-button" disabled={busy} onClick={cancelUnpaid}><X size={14} />Bỏ gói chưa thanh toán</button>
          )}
        </>
      )}
      {practice.status === "completed" && (
        <div className="mr-notice lp-done mt-4" role="status"><PartyPopper size={18} />Bạn đã đi hết quy trình phỏng vấn của {practice.job.company?.name || "doanh nghiệp"}. Có thể ứng tuyển ngay trên trang tin.</div>
      )}

      <div className="lp-block mt-6 border-t border-white/10 pt-6" aria-labelledby="cp-rounds-title">
        <div className="lp-block-heading"><div><span className="mr-eyebrow">Quy trình</span><h2 id="cp-rounds-title">Các vòng phỏng vấn</h2></div></div>
        {practice.status === "active" && <p className="lp-shares">Làm lần lượt: vòng sau mở khi vòng trước có kết quả (đạt hay chưa đạt). Doanh nghiệp xếp lịch từng vòng; bạn xác nhận tham gia, hoặc báo không tham gia kèm lý do để được xếp giờ khác.</p>}
        <ol className="grid gap-3">
          {practice.rounds.map((r) => (practice.status === "active" && r.status === "proposed" ? (
            // Vòng chờ xác nhận: thư mời thay luôn ô vòng (không lồng 2 ô).
            <li key={r.id}>
              <RoundResponse practice={practice} round={r} onDone={(msg) => { setNotice(msg); load(true); }} />
            </li>
          ) : (
            <li key={r.id} className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-white">Vòng {r.order}: {r.name}</p>
                <span className={`mr-status ${r.status}`}><span className="mr-status-dot" />{ROUND_STATUS[r.status] || r.status}</span>
              </div>
              <p className="mt-1 flex flex-wrap gap-3 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1"><Clock size={12} />{r.durationMinutes} phút</span>
                {r.status === "scheduled" && <span>{r.timeSlot} · {formatPracticeDay(r.date)} ({r.date})</span>}
              </p>
              {r.description && <p className="mt-2 text-sm text-slate-300">{r.description}</p>}

              {practice.status === "active" && r.status === "open" && (
                <p className="lp-field-hint mt-2">
                  {r.lastDecline
                    ? `Bạn đã báo không tham gia lịch ${r.lastDecline.timeSlot} ngày ${r.lastDecline.date} (${r.lastDecline.reason}). Doanh nghiệp đang xếp giờ khác.`
                    : "Doanh nghiệp đang xếp lịch cho vòng này. Bạn sẽ nhận thông báo và email để xác nhận."}
                </p>
              )}
              {r.status === "scheduled" && (
                <JoinRoundButton round={r} onJoin={() => navigate(`/practice-meeting/${practice.id}/${r.id}`)} />
              )}
              <RoundResult round={r} />
              <RoundHistory events={r.events} />
            </li>
          )))}
        </ol>
      </div>
      </section>
    </div>
  );
}
