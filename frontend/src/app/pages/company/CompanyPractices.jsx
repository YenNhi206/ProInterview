import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  AlertTriangle, CalendarClock, CheckCircle2, ClipboardCheck, Copy, FileText, Link2, Loader2, Presentation, RefreshCw, Send, UserX, Video,
} from "lucide-react";
import { companyPracticeApi } from "../../api/companyPracticesApi.js";
import { PRACTICE_STATUS, ROUND_OUTCOME, ROUND_STATUS, canJoinRound, formatPracticeDay, roundStarted } from "../../utils/practice/practiceView.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { confirmDialog } from "../../components/shared/ConfirmDialog.jsx";

const card = "rounded-2xl border border-slate-800 bg-[#120c22]/60 p-5 backdrop-blur-xl";
const inputCls = "w-full rounded-lg border border-slate-800 bg-[#120c22] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none";
const btn = "inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50";
const primary = "inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50";
const TABS = [["", "Đang có"], ["active", "Đang luyện"], ["pending_payment", "Chờ thanh toán"], ["completed", "Hoàn thành"], ["cancelled", "Đã huỷ"]];
const NEXT_ACTION = {
  record_outcome_overdue: "Quá 48 giờ chưa ghi kết quả",
  record_outcome: "Cần ghi kết quả",
  upcoming: "Có vòng sắp diễn ra",
  schedule_round: "Cần xếp lịch",
  waiting_confirm: "Chờ ứng viên xác nhận lịch",
  waiting_candidate: "Chưa có việc cần làm",
};

/** "2026-12-05" (input date) ↔ "05/12/2026" (backend). */
const toDdMm = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
const toIso = (ddmm) => (ddmm ? ddmm.split("/").reverse().join("-") : "");
const pad2 = (n) => String(n).padStart(2, "0");
const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
/** Giờ chọn nhanh mỗi 30 phút, chia theo buổi. */
const TIME_GROUPS = [
  ["Sáng", 7, 12],
  ["Chiều", 12, 18],
  ["Tối", 18, 22],
].map(([label, from, to]) => [label, Array.from({ length: (to - from) * 2 }, (_, i) => `${pad2(from + Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`)]);
/** Backend yêu cầu giờ bắt đầu cách hiện tại ≥ 60 phút. */
const LEAD_MS = 60 * 60_000;
const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/**
 * Đề xuất (aq): HR xếp / đổi lịch một vòng. Ứng viên nhận thông báo + email, phải xác nhận trước giờ hẹn;
 * báo không tham gia (kèm lý do) thì vòng quay về "Chờ xếp lịch".
 */
function ScheduleForm({ practiceId, round, onSaved, onCancel }) {
  const [date, setDate] = useState(toIso(round.status === "proposed" ? round.date : ""));
  const [time, setTime] = useState(round.status === "proposed" ? round.timeSlot : "");
  const [note, setNote] = useState(round.status === "proposed" ? round.proposalNote || "" : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [customTime, setCustomTime] = useState(false);
  const isChange = round.status === "proposed";
  const today = new Date();
  const quickDays = Array.from({ length: 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
  /** Giờ đã qua hoặc còn dưới 60 phút thì không chọn được (backend cũng chặn). */
  const tooSoon = (t) => {
    if (!date) return false;
    const [y, m, d] = date.split("-").map(Number);
    const [h, min] = t.split(":").map(Number);
    return new Date(y, m - 1, d, h, min).getTime() < Date.now() + LEAD_MS;
  };

  async function submit(e) {
    e.preventDefault();
    if (!date || !time) return setError("Chọn ngày và giờ bắt đầu.");
    setBusy(true);
    setError("");
    const res = await companyPracticeApi.proposeSchedule(practiceId, round.id, { date: toDdMm(date), timeSlot: time, note: note.trim() });
    setBusy(false);
    if (!res.success) return setError(res.error);
    onSaved(`${isChange ? "Đã đổi" : "Đã gửi"} lịch vòng ${round.order} (${time} ngày ${toDdMm(date)}). Ứng viên nhận thông báo và email để xác nhận.`);
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-2 rounded-lg border border-slate-800 bg-[#120c22] p-3">
      <div>
        <p className="text-xs text-slate-400">Ngày</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {quickDays.map((d) => {
            const iso = isoOf(d);
            const on = date === iso;
            return (
              <button key={iso} type="button" onClick={() => { setDate(iso); if (time && tooSoon(time)) setTime(""); }} aria-pressed={on}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${on ? "border-[#93f72b] bg-[#93f72b]/15 text-white" : "border-slate-700 text-slate-300 hover:border-slate-500"}`}>
                {iso === isoOf(today) ? "Hôm nay" : WEEKDAY_SHORT[d.getDay()]} {pad2(d.getDate())}/{pad2(d.getMonth() + 1)}
              </button>
            );
          })}
          <input type="date" value={date} min={isoOf(today)} onChange={(e) => setDate(e.target.value)} aria-label="Chọn ngày khác"
            className="rounded-lg border border-slate-700 bg-[#120c22] px-2 py-1 text-xs text-slate-200 focus:border-violet-500 focus:outline-none" />
        </div>
      </div>
      <div>
        <p className="text-xs text-slate-400">Giờ bắt đầu <span className="text-slate-500">(vòng {round.durationMinutes} phút)</span>{time ? <span className="ml-1 font-semibold text-white">· {time}</span> : null}</p>
        {!date && <p className="mt-1 text-xs text-slate-500">Chọn ngày trước.</p>}
        {date && (
          <div className="mt-1 space-y-1.5">
            {TIME_GROUPS.map(([label, slots]) => (
              <div key={label} className="flex flex-wrap items-center gap-1.5">
                <span className="w-12 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
                {slots.map((t) => {
                  const off = tooSoon(t);
                  const on = time === t && !customTime;
                  return (
                    <button key={t} type="button" disabled={off} onClick={() => { setTime(t); setCustomTime(false); }} aria-pressed={on}
                      className={`w-14 rounded-lg border py-1 text-xs font-semibold tabular-nums transition disabled:cursor-not-allowed disabled:opacity-30 ${on ? "border-[#93f72b] bg-[#93f72b]/15 text-white" : "border-slate-700 text-slate-300 hover:border-slate-500"}`}>
                      {t}
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {customTime ? (
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Giờ khác"
                  className="rounded-lg border border-slate-700 bg-[#120c22] px-2 py-1 text-xs text-slate-200 focus:border-violet-500 focus:outline-none" />
              ) : (
                <button type="button" className="text-xs font-semibold text-violet-300 hover:text-white" onClick={() => setCustomTime(true)}>Giờ khác (lẻ phút)…</button>
              )}
            </div>
          </div>
        )}
      </div>
      <label className="block text-xs text-slate-400">Ghi chú cho ứng viên (không bắt buộc)
        <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: người phỏng vấn, nội dung cần chuẩn bị" className={`${inputCls} mt-1`} />
      </label>
      <p className="text-xs text-slate-500">Ứng viên phải xác nhận trước giờ hẹn; không trả lời thì vòng bị huỷ, không hoàn tiền.</p>
      {error && <p className="text-xs text-rose-300" role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && <button type="button" className={btn} onClick={onCancel} disabled={busy}>Huỷ</button>}
        <button type="submit" className={primary} disabled={busy}>{busy ? <Loader2 className="size-3 animate-spin" /> : <Send className="size-3" />}{isChange ? "Gửi lịch mới" : "Gửi lịch cho ứng viên"}</button>
      </div>
    </form>
  );
}

/** CP-12b (CM-06): danh sách gói luyện ứng viên đã mua của công ty. */
export function CompanyPractices() {
  const [tab, setTab] = useState("");
  const [state, setState] = useState({ loading: true, error: "", practices: [], counts: {} });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    const res = await companyPracticeApi.list({ status: tab, limit: 50 });
    setState({ loading: false, error: res.success ? "" : res.error, practices: res.practices || [], counts: res.counts || {} });
  }, [tab]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-5 text-slate-200">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white"><Presentation className="size-6 text-violet-400" />Gói luyện phỏng vấn</h1>
          <p className="text-sm text-slate-400">Ứng viên đã mua gói luyện quy trình phỏng vấn của các tin tuyển dụng. Mở quy trình ở từng tin trong mục Tin tuyển dụng.</p>
        </div>
        <Link to="/company/practice-finance" className={btn}>Số dư và rút tiền</Link>
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {TABS.map(([key, label]) => (
          <button key={key || "all"} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${tab === key ? "bg-violet-600 text-white" : "border border-slate-700 text-slate-300"}`}>
            {label}{key && state.counts[key] ? ` (${state.counts[key]})` : ""}
          </button>
        ))}
      </div>
      {state.loading && <p className="flex items-center gap-2 text-sm" role="status"><Loader2 className="size-4 animate-spin" />Đang tải…</p>}
      {state.error && <p className="text-sm text-rose-300" role="alert">{state.error}</p>}
      {!state.loading && !state.error && state.practices.length === 0 && <div className={card}><p className="text-sm text-slate-400">Chưa có gói nào ở mục này.</p></div>}
      <ul className="grid gap-3">
        {state.practices.map((p) => (
          <li key={p.id}>
            <Link to={`/company/practices/${p.id}`} className={`${card} block hover:border-violet-500/60`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-white">{p.candidate?.name || "Ứng viên"} · <span className="text-slate-400">{p.jobTitle}</span></p>
                <span className="text-xs text-slate-400">{PRACTICE_STATUS[p.status]}</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {p.rounds.filter((r) => r.status === "done").length}/{p.rounds.length} vòng có kết quả · Công ty nhận {formatVnd(p.companyNetTotal)}
              </p>
              {p.nextAction && (
                <p className={`mt-2 inline-flex items-center gap-1 text-xs font-semibold ${p.nextAction.type === "record_outcome_overdue" ? "text-rose-300" : p.nextAction.type === "record_outcome" ? "text-amber-300" : "text-violet-300"}`}>
                  {p.nextAction.type === "record_outcome_overdue" && <AlertTriangle className="size-3" />}{NEXT_ACTION[p.nextAction.type]}
                </p>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Form chấm vòng: kết quả, người phỏng vấn, nhận xét, điểm rubric (nếu vòng có rubric). */
function OutcomeForm({ practiceId, round, onSaved }) {
  const criteria = round.rubric?.criteria || [];
  const [form, setForm] = useState({ outcome: "", interviewerName: "", summary: "", strengths: "", improvements: "", scores: {} });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const lines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await companyPracticeApi.recordOutcome(practiceId, round.id, {
      outcome: form.outcome,
      interviewerName: form.interviewerName,
      feedback: { summary: form.summary, strengths: lines(form.strengths), improvements: lines(form.improvements) },
      rubricScores: criteria.map((c) => ({ criterionKey: c.key, score: Number(form.scores[c.key]), note: "" })),
    });
    setBusy(false);
    if (!res.success) return setError(res.error);
    onSaved(res.practice, `Đã ghi kết quả vòng ${round.order}.`);
  }

  const missingScore = criteria.some((c) => form.scores[c.key] === undefined || form.scores[c.key] === "");
  const invalid = !form.outcome || !form.interviewerName.trim() || form.summary.trim().length < 10 || missingScore;

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-xl border border-slate-800 bg-[#0b0716]/70 p-3">
      <div className="flex flex-wrap gap-2">
        {Object.entries(ROUND_OUTCOME).map(([k, label]) => (
          <label key={k} className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${form.outcome === k ? "border-violet-400 bg-violet-500/20 text-white" : "border-slate-700 text-slate-300"}`}>
            <input type="radio" name={`outcome-${round.id}`} className="sr-only" checked={form.outcome === k} onChange={() => set({ outcome: k })} />{label}
          </label>
        ))}
      </div>
      <input value={form.interviewerName} maxLength={120} onChange={(e) => set({ interviewerName: e.target.value })} placeholder="Tên người phỏng vấn" className={inputCls} />
      <textarea rows={3} maxLength={4000} value={form.summary} onChange={(e) => set({ summary: e.target.value })} placeholder="Nhận xét chung cho ứng viên (ít nhất 10 ký tự)" className={inputCls} />
      <div className="grid gap-2 sm:grid-cols-2">
        <textarea rows={2} value={form.strengths} onChange={(e) => set({ strengths: e.target.value })} placeholder="Điểm mạnh (mỗi dòng một ý)" className={inputCls} />
        <textarea rows={2} value={form.improvements} onChange={(e) => set({ improvements: e.target.value })} placeholder="Cần cải thiện (mỗi dòng một ý)" className={inputCls} />
      </div>
      {criteria.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-400">Chấm theo rubric "{round.rubric.title}" (0–5)</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {criteria.map((c) => (
              <label key={c.key} className="flex items-center justify-between gap-2 text-sm">
                <span>{c.name} <span className="text-xs text-slate-500">({c.weight}%)</span></span>
                <input type="number" min={0} max={5} step={0.5} value={form.scores[c.key] ?? ""} onChange={(e) => set({ scores: { ...form.scores, [c.key]: e.target.value } })} className={`${inputCls} w-20`} />
              </label>
            ))}
          </div>
        </div>
      )}
      {error && <p className="text-xs text-rose-300" role="alert">{error}</p>}
      <button type="submit" className={primary} disabled={busy || invalid}>{busy ? <Loader2 className="size-3 animate-spin" /> : <ClipboardCheck className="size-3" />}Lưu kết quả</button>
    </form>
  );
}

/** CP-12b: chi tiết gói — ứng viên + CV, từng vòng: vào phòng, link khách, chấm vòng, ghi vắng mặt. */
export function CompanyPracticeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [practice, setPractice] = useState(null);
  const [state, setState] = useState({ loading: true, error: "", notice: "" });
  const [grading, setGrading] = useState(null);
  const [scheduling, setScheduling] = useState(null);
  const [links, setLinks] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await companyPracticeApi.get(id);
    if (res.success) setPractice(res.practice);
    setState((s) => ({ ...s, loading: false, error: res.success ? "" : res.error }));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const done = (next, notice) => { setPractice(next); setGrading(null); setState((s) => ({ ...s, notice, error: "" })); };
  const afterSchedule = (notice) => { setScheduling(null); setState((s) => ({ ...s, notice, error: "" })); load(); };

  async function guestLink(round) {
    setBusy(true);
    const res = await companyPracticeApi.guestLink(id, round.id);
    setBusy(false);
    if (!res.success) return setState((s) => ({ ...s, error: res.error }));
    setLinks((l) => ({ ...l, [round.id]: res.guestLink }));
  }

  async function noShow(round, party) {
    const ok = await confirmDialog({
      title: party === "company" ? "Ghi nhận công ty vắng mặt?" : "Ghi nhận ứng viên vắng mặt?",
      message: party === "company"
        ? "Vòng quay về chờ xếp lịch để bạn xếp giờ khác. Công ty không nhận thêm tiền cho lần này."
        : "Vòng tính là đã xong với kết quả Chưa đạt; vòng sau sẽ mở cho ứng viên.",
      confirmLabel: "Ghi nhận",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    const res = await companyPracticeApi.recordNoShow(id, round.id, party);
    setBusy(false);
    if (!res.success) return setState((s) => ({ ...s, error: res.error }));
    done(res.practice, party === "company" ? "Đã mở lại vòng. Xếp giờ khác cho ứng viên." : "Đã ghi ứng viên vắng mặt.");
  }

  if (state.loading) return <p className="flex items-center gap-2 text-slate-300" role="status"><Loader2 className="size-4 animate-spin" />Đang tải…</p>;
  if (!practice) return <div className={`${card} text-rose-300`} role="alert">{state.error || "Không tìm thấy gói."}</div>;

  return (
    <div className="space-y-5 text-slate-200">
      <div>
        <Link to="/company/practices" className="text-xs font-semibold text-violet-300 hover:text-white">← Gói luyện phỏng vấn</Link>
        <h1 className="mt-1 text-2xl font-bold text-white">{practice.candidate?.name || "Ứng viên"} · {practice.jobTitle}</h1>
        <p className="text-sm text-slate-400">{PRACTICE_STATUS[practice.status]} · {formatVnd(practice.totalAmount)} trọn gói · Công ty nhận {formatVnd(practice.companyNetTotal)}</p>
      </div>
      {state.error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{state.error}</div>}
      {state.notice && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200" role="status"><CheckCircle2 className="mr-1 inline size-4" />{state.notice}</div>}

      <section className={card}>
        <h2 className="mb-2 font-bold text-white">Ứng viên đã đồng ý chia sẻ</h2>
        <p className="text-sm">{practice.candidate?.name} · {practice.candidate?.email}</p>
        {practice.cv && (
          <p className="mt-1 flex items-center gap-1.5 text-sm"><FileText className="size-4 text-violet-300" />
            {practice.cv.fileUrl ? <a href={practice.cv.fileUrl} target="_blank" rel="noopener noreferrer" className="text-violet-300 underline">{practice.cv.title || "CV"}</a> : (practice.cv.title || "CV")}
            {practice.cv.targetRole ? <span className="text-slate-400"> · {practice.cv.targetRole}</span> : null}
          </p>
        )}
        <p className="mt-2 text-xs text-slate-500">Đây là buổi luyện tập, không phải đơn ứng tuyển. Kết quả chỉ hiện trong đơn khi ứng viên ứng tuyển và đồng ý.</p>
      </section>

      <section className={card}>
        <div className="mb-3 flex items-center justify-between"><h2 className="font-bold text-white">Các vòng</h2><button type="button" className={btn} onClick={load}><RefreshCw className="size-3" />Làm mới</button></div>
        <ol className="space-y-3">
          {practice.rounds.map((r) => (
            <li key={r.id} className="rounded-xl border border-slate-800 bg-[#0b0716]/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-white">Vòng {r.order}: {r.name} <span className="text-xs font-normal text-slate-400">· {r.durationMinutes} phút</span></p>
                <span className="text-xs text-slate-300">{ROUND_STATUS[r.status]}{r.outcome ? ` · ${ROUND_OUTCOME[r.outcome]}` : ""}</span>
              </div>
              {(r.status === "scheduled" || r.status === "proposed") && <p className="mt-1 text-xs text-slate-400">{r.timeSlot} · {formatPracticeDay(r.date)} ({r.date})</p>}
              {r.status === "proposed" && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-violet-300"><CalendarClock className="size-3" />Đã gửi lịch, chờ ứng viên xác nhận. Tới giờ hẹn mà chưa trả lời thì vòng tự huỷ.</p>
              )}
              {r.status === "proposed" && r.proposalNote && <p className="mt-1 text-xs text-slate-400">Ghi chú đã gửi: {r.proposalNote}</p>}
              {r.status === "open" && r.lastDecline && (
                <p className="mt-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">
                  Ứng viên không tham gia được lịch {r.lastDecline.timeSlot} ngày {r.lastDecline.date}. Lý do: {r.lastDecline.reason}
                </p>
              )}
              {r.staleFlaggedAt && r.status === "scheduled" && <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-rose-300"><AlertTriangle className="size-3" />Quá 48 giờ chưa ghi kết quả — Admin đã được báo.</p>}
              {r.noShowBy === "company" && r.status === "open" && <p className="mt-1 text-xs text-amber-300">Công ty vắng ở lần hẹn trước ({r.companyNoShowCount} lần). Xếp lịch lại cho ứng viên.</p>}
              <p className="mt-1 text-xs text-slate-500">Phần công ty: {formatVnd(r.companyNet)}{r.earningsClearedAt ? " · đã vào số dư khả dụng" : r.earningsCreditedAt ? " · đang chờ 3 ngày" : ""}</p>

              {practice.status === "active" && (r.status === "open" || r.status === "proposed") && (
                scheduling === r.id || (r.status === "open" && scheduling === null) ? (
                  <ScheduleForm practiceId={practice.id} round={r} onSaved={afterSchedule}
                    onCancel={r.status === "proposed" || scheduling === r.id ? () => setScheduling(null) : null} />
                ) : (
                  <div className="mt-3"><button type="button" className={btn} onClick={() => setScheduling(r.id)}><CalendarClock className="size-3" />{r.status === "proposed" ? "Đổi lịch" : "Xếp lịch"}</button></div>
                )
              )}
              {r.status === "scheduled" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={primary} disabled={!canJoinRound(r)} title={canJoinRound(r) ? "" : "Mở từ 15 phút trước giờ bắt đầu"}
                    onClick={() => navigate(`/company/practices/${practice.id}/rounds/${r.id}/meeting`)}><Video className="size-3" />Vào phòng</button>
                  <button type="button" className={btn} disabled={busy} onClick={() => guestLink(r)}><Link2 className="size-3" />{links[r.id] || r.guestLinkExpiresAt ? "Tạo lại link khách" : "Tạo link khách"}</button>
                  {roundStarted(r) && <button type="button" className={btn} onClick={() => setGrading(grading === r.id ? null : r.id)}><ClipboardCheck className="size-3" />Ghi kết quả</button>}
                  <button type="button" className={btn} disabled={busy} onClick={() => noShow(r, "company")}><UserX className="size-3" />Công ty vắng</button>
                  {roundStarted(r) && <button type="button" className={btn} disabled={busy} onClick={() => noShow(r, "candidate")}><UserX className="size-3" />Ứng viên vắng</button>}
                </div>
              )}
              {links[r.id] && (
                <div className="mt-2 rounded-lg border border-violet-500/30 bg-violet-500/10 p-2 text-xs">
                  <p className="text-violet-200">Gửi link này cho người phỏng vấn nội bộ (hết hạn {new Date(links[r.id].expiresAt).toLocaleString("vi-VN")}; tạo lại thì link cũ mất hiệu lực):</p>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate text-slate-200">{links[r.id].url}</code>
                    <button type="button" className={btn} onClick={() => navigator.clipboard?.writeText(links[r.id].url)}><Copy className="size-3" />Chép</button>
                  </div>
                </div>
              )}
              {grading === r.id && <OutcomeForm practiceId={practice.id} round={r} onSaved={done} />}
              {r.status === "done" && r.feedback?.summary && (
                <div className="mt-2 text-xs text-slate-300">
                  <p>{r.interviewerName ? `${r.interviewerName}: ` : ""}{r.feedback.summary}</p>
                  {r.rubricScores?.length > 0 && <p className="mt-1 text-slate-400">{r.rubricScores.map((s) => `${s.criterionName} ${s.score}/5`).join(" · ")}</p>}
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
