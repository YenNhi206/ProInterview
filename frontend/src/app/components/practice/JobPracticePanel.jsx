import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router";
import { Clock, FileText, Presentation, ShoppingBag, X } from "lucide-react";
import { candidatePracticeApi } from "../../api/companyPracticesApi.js";
import { cvsApi } from "../../api/cvsApi.js";
import { defaultCvId } from "../../utils/jobs/applications.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { PRACTICE_STATUS, openPracticeForJob } from "../../utils/practice/practiceView.js";

const PANEL = "rounded-3xl border border-white/10 bg-[#18113c]/80 p-5 backdrop-blur-xl sm:p-6";
const PRIMARY_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full bg-[#93f72b] px-5 py-2.5 text-sm font-black text-[#131f00] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-bold text-white hover:border-violet-400/60 hover:bg-white/10";

/** CP-13a: hộp thoại mua gói — chọn CV gửi công ty + đồng ý chia sẻ (Q11). */
function BuyPracticeDialog({ job, onClose }) {
  const navigate = useNavigate();
  const [cvState, setCvState] = useState({ loading: true, error: "", cvs: [] });
  const [cvId, setCvId] = useState("");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    cvsApi.list().then((res) => {
      if (!active) return;
      const cvs = res.success ? res.cvs || [] : [];
      setCvState({ loading: false, error: res.success ? "" : res.error || "Không tải được kho CV.", cvs });
      setCvId(defaultCvId(cvs));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !sending && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, sending]);

  const companyName = job.company?.name || "doanh nghiệp";
  const inputError = !cvId ? "Chọn một CV." : !consent ? "Cần đồng ý chia sẻ để mua gói." : "";

  async function submit(e) {
    e.preventDefault();
    if (inputError || sending) return;
    setSending(true);
    setError("");
    const res = await candidatePracticeApi.buy(job.id, { cvId, consent: true });
    setSending(false);
    if (!res.success) return setError(res.error);
    // Mua xong đi thẳng tới màn thanh toán chung, như đặt mentor / gói Pro.
    navigate(`/checkout?type=company_practice&practiceId=${encodeURIComponent(res.practice.id)}`);
  }

  // Portal ra body: khung "Luyện quy trình" có backdrop-blur nên `fixed` bên trong bị neo vào khung đó
  // (hộp thoại kẹt trong khung, nửa dưới bị khối kế tiếp đè, không thấy nút mua). z trên thanh điều hướng.
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4" role="presentation" onClick={() => !sending && onClose()}>
      <form role="dialog" aria-modal="true" aria-labelledby="practice-buy-title" onClick={(e) => e.stopPropagation()} onSubmit={submit}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-[#18113c] p-5 shadow-2xl sm:p-6">
        <div className="mb-1 flex items-start justify-between gap-3">
          <h2 id="practice-buy-title" className="font-headline text-lg font-black text-white">Mua gói luyện phỏng vấn</h2>
          <button type="button" data-button-surface="none" aria-label="Đóng" onClick={onClose} disabled={sending} className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        </div>
        <p className="mb-4 text-xs text-slate-400">{job.title} · {companyName} · {job.practice.roundCount} vòng · {formatVnd(job.practice.price)} trọn gói</p>

        <fieldset disabled={sending}>
          <legend className="mb-2 text-sm font-bold text-slate-200">CV gửi doanh nghiệp</legend>
          {cvState.loading ? <p className="text-sm text-slate-400" role="status">Đang tải kho CV…</p>
            : cvState.error ? <p className="text-sm text-red-300" role="alert">{cvState.error}</p>
            : cvState.cvs.length === 0 ? (
              <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-sm text-slate-300">
                Kho CV của bạn đang trống. <Link to="/cvs" className="font-bold text-[#93f72b] hover:underline">Tải CV vào kho</Link> rồi quay lại.
              </p>
            ) : (
              <ul className="space-y-2">
                {cvState.cvs.map((cv) => {
                  const invalid = cv.isValidCv === false;
                  const on = cvId === cv.id;
                  return (
                    <li key={cv.id}>
                      <label className={`flex items-start gap-3 rounded-2xl border p-3 text-sm ${invalid ? "cursor-not-allowed border-white/5 opacity-50" : on ? "cursor-pointer border-[#93f72b] bg-[#93f72b]/[0.08]" : "cursor-pointer border-white/10 bg-white/[0.03] hover:border-white/25"}`}>
                        <input type="radio" name="practice-cv" value={cv.id} checked={on} disabled={invalid} onChange={() => setCvId(cv.id)} className="mt-0.5 accent-[#93f72b]" />
                        <FileText className="mt-0.5 size-4 shrink-0 text-violet-300" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold text-white">{cv.title || "CV"}</span>
                          <span className="block truncate text-xs text-slate-400">{invalid ? "Tệp này không được nhận là CV" : [cv.targetRole, cv.fileName].filter(Boolean).join(" · ")}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
        </fieldset>

        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-sm text-slate-300">
          <input type="checkbox" checked={consent} disabled={sending} onChange={(e) => setConsent(e.target.checked)} className="mt-1 accent-[#93f72b]" />
          <span>
            Tôi đồng ý chia sẻ với <strong className="text-white">{companyName}</strong>: họ tên, email, CV đã chọn và kết quả các vòng luyện của gói này.
            Đây là buổi luyện tập, không phải đơn ứng tuyển.
          </span>
        </label>

        {error ? <p className="mt-3 text-sm text-red-300" role="alert">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={sending} className={SECONDARY_BTN}>Huỷ</button>
          <button type="submit" disabled={Boolean(inputError) || sending || cvState.loading} title={inputError || undefined} className={PRIMARY_BTN}>
            <ShoppingBag className="size-4" aria-hidden />{sending ? "Đang tạo gói…" : "Mua gói và thanh toán"}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

/**
 * CP-13a: khối "Luyện quy trình phỏng vấn" trên trang job (dữ liệu `job.practice` từ `GET /api/jobs/:id`, CP-05).
 * Ẩn khi công ty chưa mở bán.
 */
export function JobPracticePanel({ job, audience, loginUrl }) {
  const [buying, setBuying] = useState(false);
  // Gói đang chạy của ứng viên cho tin này: có thì không cho mua tiếp (backend cũng chặn 409, Q14),
  // đưa thẳng tới gói thay vì để ứng viên điền form rồi mới báo lỗi.
  const [mine, setMine] = useState({ loading: audience === "candidate", practice: null });
  const practice = job?.practice;
  const jobId = job?.id;

  useEffect(() => {
    if (audience !== "candidate" || !jobId || !practice?.enabled) {
      setMine({ loading: false, practice: null });
      return undefined;
    }
    let active = true;
    setMine({ loading: true, practice: null });
    candidatePracticeApi.listMine().then((res) => {
      if (!active) return;
      // Không tải được danh sách thì vẫn cho bấm mua: backend kiểm lại và báo lỗi nếu trùng.
      setMine({ loading: false, practice: res.success ? openPracticeForJob(res.practices, jobId) : null });
    });
    return () => { active = false; };
  }, [audience, jobId, practice?.enabled]);

  if (!practice?.enabled) return null;
  const owned = mine.practice;
  return (
    <section className={PANEL} aria-labelledby="job-practice-title">
      <h2 id="job-practice-title" className="mb-1 flex items-center gap-2 font-headline text-base font-black text-white">
        <Presentation className="size-4 text-[#93f72b]" aria-hidden />Luyện quy trình phỏng vấn của {job.company?.name || "công ty"}
      </h2>
      <p className="mb-4 text-sm text-slate-400">
        Luyện lần lượt {practice.roundCount} vòng phỏng vấn thật, người của doanh nghiệp phỏng vấn trực tiếp qua video và nhận xét từng vòng.
      </p>
      <ol className="mb-4 space-y-2">
        {(practice.rounds ?? []).map((r) => (
          <li key={r.order} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-sm">
            <p className="flex flex-wrap items-center justify-between gap-2 font-bold text-white">
              <span>Vòng {r.order}: {r.name}</span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400"><Clock className="size-3" />{r.durationMinutes} phút</span>
            </p>
            {r.description ? <p className="mt-1 text-slate-300">{r.description}</p> : null}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-black text-white">{formatVnd(practice.price)} <span className="text-xs font-semibold text-slate-400">trọn gói</span></p>
        {audience === "guest" ? (
          <Link to={loginUrl} className={PRIMARY_BTN}>Đăng nhập để mua gói</Link>
        ) : audience === "candidate" ? (
          owned ? (
            <Link to={`/company-practices/${encodeURIComponent(owned.id)}`} className={PRIMARY_BTN}>
              <Presentation className="size-4" aria-hidden />{owned.status === "pending_payment" ? "Thanh toán gói của tôi" : "Xem gói của tôi"}
            </Link>
          ) : (
            <button type="button" onClick={() => setBuying(true)} disabled={mine.loading} className={PRIMARY_BTN}><ShoppingBag className="size-4" aria-hidden />Mua gói luyện</button>
          )
        ) : null}
      </div>
      {audience === "candidate" && owned ? (
        <p className="mt-3 text-xs text-slate-300" role="status">
          Bạn đang có gói luyện cho tin này ({PRACTICE_STATUS[owned.status] ?? owned.status}). Mỗi tin chỉ mua được một gói tại một thời điểm; gói xong hoặc đã huỷ thì mua lại được.
        </p>
      ) : null}
      {audience === "candidate" && <Link to="/company-practices" className="mt-3 inline-block text-xs font-bold text-violet-300 hover:text-white">Gói luyện của tôi</Link>}
      {buying ? <BuyPracticeDialog job={job} onClose={() => setBuying(false)} /> : null}
    </section>
  );
}
