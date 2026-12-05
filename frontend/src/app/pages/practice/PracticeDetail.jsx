import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  Building2, CalendarPlus, CheckCircle2, Clock, CreditCard, Layers, Loader2, PartyPopper, RefreshCw, Video, Wallet, X, XCircle,
} from "lucide-react";
import { candidatePracticeApi } from "../../api/companyPracticesApi.js";
import {
  PRACTICE_STATUS, ROUND_OUTCOME, ROUND_STATUS, canJoinRound, candidateNextStep, formatPracticeDay, practiceProgress,
} from "../../utils/practice/practiceView.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { PageBreadcrumb } from "../../components/shared/PageBreadcrumb.jsx";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";
import "../../../styles/mentorship-requests.css";
import "../../../styles/learning-paths.css";

/** CP-13b: chọn khung giờ cho vòng đang mở (lịch doanh nghiệp, đã bỏ giờ người khác đặt). */
function RoundSlotPicker({ practice, round, onDone, onCancel }) {
  const [state, setState] = useState({ loading: true, error: "", days: [] });
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    candidatePracticeApi.slots(practice.id, round.id, 21).then((res) => {
      if (!active) return;
      setState({ loading: false, error: res.success ? "" : res.error, days: res.success ? res.days || [] : [] });
    });
    return () => { active = false; };
  }, [practice.id, round.id]);

  async function submit() {
    if (!pick) return;
    setBusy(true);
    setError("");
    const res = await candidatePracticeApi.schedule(practice.id, round.id, pick);
    setBusy(false);
    if (!res.success) return setError(res.error);
    onDone(`Đã đặt vòng ${round.order} lúc ${pick.timeSlot} ngày ${pick.date}.`);
  }

  return (
    <div className="lp-picker mt-3">
      {state.loading && <p className="lp-field-hint" role="status">Đang tải lịch doanh nghiệp…</p>}
      {state.error && <div className="mr-error" role="alert">{state.error}</div>}
      {!state.loading && !state.error && state.days.length === 0 && (
        <p className="lp-field-hint">Doanh nghiệp chưa mở khung giờ nào trong 3 tuần tới. Thử lại sau hoặc liên hệ hỗ trợ.</p>
      )}
      <div className="grid gap-3">
        {state.days.map((d) => (
          <div key={d.date}>
            <p className="mb-1 text-xs font-bold text-slate-300">{formatPracticeDay(d.date)}</p>
            <div className="flex flex-wrap gap-2">
              {d.slots.map((t) => {
                const on = pick?.date === d.date && pick?.timeSlot === t;
                return (
                  <button key={t} type="button" data-button-surface="none" onClick={() => setPick({ date: d.date, timeSlot: t })}
                    className={`rounded-full border px-3 py-1 text-sm ${on ? "border-[#93f72b] bg-[#93f72b]/15 text-white" : "border-white/15 text-slate-300 hover:border-white/40"}`}>
                    {t}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {error && <div className="mr-error mt-2" role="alert">{error}</div>}
      <div className="lp-picker-actions">
        <button type="button" data-button-surface="none" className="mr-secondary" onClick={onCancel} disabled={busy}>Huỷ</button>
        <button type="button" data-button-surface="none" className="mr-primary" disabled={!pick || busy} onClick={submit}>
          {busy ? <Loader2 size={15} className="lp-spin" /> : <CalendarPlus size={15} />}Đặt lịch {pick ? `${pick.timeSlot} ${pick.date}` : ""}
        </button>
      </div>
    </div>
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
 * CP-13a/b: chi tiết gói luyện của ứng viên. pending_payment → chuyển khoản (CP-06) → active → đặt lịch
 * vòng đang mở (CP-07, tuần tự) → vào phòng → xem kết quả từng vòng (CP-08).
 */
export function PracticeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [practice, setPractice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [picking, setPicking] = useState(null);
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
    if (prev.current === "pending_payment" && practice?.status === "active") setNotice("Đã nhận thanh toán. Đặt lịch vòng 1 ngay bên dưới.");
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

      <header className="mr-panel mr-detail-overview">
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

      {error && <div className="mr-error" role="alert">{error}</div>}
      {notice && <div className="mr-notice" role="status"><CheckCircle2 size={18} />{notice}</div>}

      {practice.status === "pending_payment" && (
        <>
          {/* Thanh toán qua /checkout như đặt mentor, gói Pro (QR, đếm ngược, tự kiểm tra tiền về). */}
          <section className="mr-panel lp-block lp-pay" aria-labelledby="cp-pay-title">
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
        <div className="mr-notice lp-done" role="status"><PartyPopper size={18} />Bạn đã đi hết quy trình phỏng vấn của {practice.job.company?.name || "doanh nghiệp"}. Có thể ứng tuyển ngay trên trang tin.</div>
      )}

      <section className="mr-panel lp-block" aria-labelledby="cp-rounds-title">
        <div className="lp-block-heading"><div><span className="mr-eyebrow">Quy trình</span><h2 id="cp-rounds-title">Các vòng phỏng vấn</h2></div></div>
        {practice.status === "active" && <p className="lp-shares">Làm lần lượt: vòng sau mở khi vòng trước có kết quả (đạt hay chưa đạt). Doanh nghiệp vắng mặt thì vòng mở lại để bạn đặt giờ khác.</p>}
        <ol className="grid gap-3">
          {practice.rounds.map((r) => (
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

              {practice.status === "active" && r.status === "open" && (picking === r.id ? (
                <RoundSlotPicker practice={practice} round={r} onCancel={() => setPicking(null)}
                  onDone={(msg) => { setPicking(null); setNotice(msg); load(true); }} />
              ) : (
                <button type="button" data-button-surface="none" className="mr-primary mt-3" onClick={() => setPicking(r.id)}><CalendarPlus size={15} />Chọn giờ cho vòng này</button>
              ))}
              {r.status === "scheduled" && (
                canJoinRound(r) ? (
                  <button type="button" data-button-surface="none" className="mr-primary mt-3" onClick={() => navigate(`/practice-meeting/${practice.id}/${r.id}`)}><Video size={15} />Vào phòng phỏng vấn</button>
                ) : <p className="lp-field-hint mt-2">Nút vào phòng mở từ 15 phút trước giờ bắt đầu.</p>
              )}
              <RoundResult round={r} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
