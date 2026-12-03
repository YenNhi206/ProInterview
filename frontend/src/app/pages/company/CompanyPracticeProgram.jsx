import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowDown, ArrowUp, CalendarDays, Copy, Globe, Loader2, Plus, Presentation, Save, Trash2, X } from "lucide-react";
import { AppSelect } from "../../components/ui/AppSelect";
import { companyApi } from "../../api/companyApi.js";
import { companyPracticeApi } from "../../api/companyPracticesApi.js";
import { SCHEDULE_WEEKDAYS, programFormError } from "../../utils/practice/practiceView.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";

const card = "rounded-2xl border border-slate-800 bg-[#120c22]/60 p-5 backdrop-blur-xl";
const inputCls = "w-full rounded-lg border border-slate-800 bg-[#120c22] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none";
const labelCls = "block text-xs font-semibold uppercase tracking-wider text-slate-400";
const btn = "inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50";
const primary = "inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50";

/** Giờ bắt đầu chọn được cho lịch tuần, giống trang lịch rảnh của mentor (07:00 → 22:00). */
const START_OPTIONS = Array.from({ length: 16 }, (_, i) => `${String(i + 7).padStart(2, "0")}:00`);
const SLOT_CHIP = "inline-flex items-center gap-1.5 rounded-lg border border-[#93f72b]/30 bg-[#93f72b]/10 px-2.5 py-1 text-xs font-semibold text-[#b8ff78]";

const emptyRound = () => ({ name: "", durationMinutes: 60, description: "", rubricId: "" });

/** "2026-12-05" (input date) → "05/12/2026". */
const toDdMm = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

/**
 * CP-12a (CM-05): Company Moderator soạn quy trình luyện của một job — các vòng (tên, thời lượng, mô tả, rubric),
 * giá trọn gói, lịch theo tuần (0 = Thứ Hai) và theo ngày, ngày nghỉ; bật / tắt bán; chép từ job khác (Q1).
 * Backend (CP-04) kiểm lại: bật bán cần giá > 0, ≥ 1 vòng, đã khai báo lịch, job không đóng / bị ẩn.
 */
export function CompanyPracticeProgram() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [form, setForm] = useState(null);
  const [rubrics, setRubrics] = useState([]);
  const [otherJobs, setOtherJobs] = useState([]);
  const [copyFrom, setCopyFrom] = useState("");
  const [newSlot, setNewSlot] = useState({ dayOfWeek: "0", time: "09:00" });
  const [blocked, setBlocked] = useState("");
  const [state, setState] = useState({ loading: true, saving: false, error: "", notice: "" });

  const fromProgram = (p) => ({
    enabled: p.enabled,
    price: p.price || 0,
    rounds: p.rounds.map((r) => ({ name: r.name, durationMinutes: r.durationMinutes, description: r.description, rubricId: r.rubricId || "" })),
    recurringSchedule: p.recurringSchedule,
    availableSlots: p.availableSlots || {},
    blockedDates: p.blockedDates || [],
    canEnable: p.canEnable,
    jobStatus: p.jobStatus,
  });

  useEffect(() => {
    let active = true;
    Promise.all([companyPracticeApi.getProgram(id), companyApi.getJob(id), companyApi.listJobs({ limit: 50 })]).then(async ([p, j, list]) => {
      if (!active) return;
      if (!p.success) return setState((s) => ({ ...s, loading: false, error: p.error }));
      setForm(fromProgram(p.program));
      const jobData = j.success ? j.job : null;
      setJob(jobData);
      setOtherJobs(list.success ? (list.jobs || []).filter((x) => x.id !== id) : []);
      if (jobData) {
        const r = await companyApi.listRubrics({ status: "approved", roleCategory: jobData.roleCategory });
        if (active && r.success) setRubrics((r.rubrics || []).filter((x) => x.status === "approved" && x.roleCategory === jobData.roleCategory));
      }
      setState((s) => ({ ...s, loading: false }));
    });
    return () => { active = false; };
  }, [id]);

  const weekly = useMemo(() => {
    const map = new Map((form?.recurringSchedule || []).map((r) => [r.dayOfWeek, r.slots]));
    return SCHEDULE_WEEKDAYS.map((label, dayOfWeek) => ({ label, dayOfWeek, slots: map.get(dayOfWeek) || [] }));
  }, [form?.recurringSchedule]);

  if (state.loading) return <div className="flex items-center gap-2 text-slate-300" role="status"><Loader2 className="size-4 animate-spin" />Đang tải quy trình…</div>;
  if (!form) return <div className={`${card} text-rose-300`} role="alert">{state.error || "Không tìm thấy tin tuyển dụng."}</div>;

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setRound = (i, patch) => set({ rounds: form.rounds.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const moveRound = (i, d) => {
    const rounds = [...form.rounds];
    [rounds[i], rounds[i + d]] = [rounds[i + d], rounds[i]];
    set({ rounds });
  };
  const setWeekSlots = (dayOfWeek, slots) => {
    const rest = form.recurringSchedule.filter((r) => r.dayOfWeek !== dayOfWeek);
    set({ recurringSchedule: slots.length ? [...rest, { dayOfWeek, slots: [...new Set(slots)].sort() }].sort((a, b) => a.dayOfWeek - b.dayOfWeek) : rest });
  };
  const formError = programFormError(form);
  // Lý do chưa mở bán được, hiện cạnh nút để Company Moderator biết còn thiếu gì.
  const openError = !form.canEnable ? "Tin đã đóng hoặc bị ẩn nên không mở bán được." : programFormError({ ...form, enabled: true });
  const saveHint = form.enabled ? formError : openError ? `Chưa mở bán được: ${openError}` : "";

  async function save(enabled = form.enabled) {
    const payload = {
      enabled,
      price: Number(form.price) || 0,
      rounds: form.rounds.map((r) => ({ name: r.name.trim(), durationMinutes: Number(r.durationMinutes), description: r.description, rubricId: r.rubricId || null })),
      recurringSchedule: form.recurringSchedule,
      availableSlots: form.availableSlots,
      blockedDates: form.blockedDates,
    };
    const err = programFormError(payload);
    if (err) return setState((s) => ({ ...s, error: err, notice: "" }));
    setState((s) => ({ ...s, saving: true, error: "", notice: "" }));
    const res = await companyPracticeApi.saveProgram(id, payload);
    if (!res.success) return setState((s) => ({ ...s, saving: false, error: res.error }));
    setForm(fromProgram(res.program));
    setState((s) => ({ ...s, saving: false, notice: res.program.enabled ? "Đã lưu và đang mở bán gói luyện." : "Đã lưu (chưa mở bán)." }));
  }

  async function copy() {
    if (!copyFrom) return;
    setState((s) => ({ ...s, saving: true, error: "", notice: "" }));
    const res = await companyPracticeApi.copyProgram(id, copyFrom);
    if (!res.success) return setState((s) => ({ ...s, saving: false, error: res.error }));
    setForm(fromProgram(res.program));
    setState((s) => ({ ...s, saving: false, notice: "Đã chép quy trình. Bản chép đang tắt bán, xem lại rồi bật." }));
  }

  return (
    <div className="space-y-5 text-slate-200">
      <div>
        <Link to="/company/jobs" className="text-xs font-semibold text-violet-300 hover:text-white">← Tin tuyển dụng</Link>
        <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white"><Presentation className="size-6 text-violet-400" />Quy trình luyện phỏng vấn</h1>
        <p className="text-sm text-slate-400">{job?.title || ""} · Ứng viên mua trọn gói và luyện lần lượt từng vòng với người của công ty qua video.</p>
      </div>

      {state.error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{state.error}</div>}
      {state.notice && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200" role="status">{state.notice}</div>}

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-white">Trạng thái: {form.enabled ? <span className="text-emerald-400">Đang mở bán</span> : <span className="text-slate-400">Chưa mở bán</span>}</p>
            {!form.canEnable && <p className="text-xs text-amber-300">Tin đã đóng hoặc bị ẩn nên không mở bán được.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {otherJobs.length > 0 && (
              <div className="flex items-center gap-2">
                <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} className={`${inputCls} w-56 py-1.5 text-xs`} aria-label="Chép quy trình từ tin khác">
                  <option value="">Chép quy trình từ tin khác…</option>
                  {otherJobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
                </select>
                <button type="button" className={btn} disabled={!copyFrom || state.saving} onClick={copy}><Copy className="size-3" />Chép</button>
              </div>
            )}
          </div>
        </div>
        <label className={`${labelCls} mt-4`}>Giá trọn gói (VND)
          <input type="number" min={0} step={1000} value={form.price} onChange={(e) => set({ price: e.target.value })} className={`${inputCls} mt-1.5 max-w-xs`} />
        </label>
        <p className="mt-1 text-xs text-slate-500">Hiện cho ứng viên: {formatVnd(Number(form.price) || 0)}. Nền tảng giữ phí theo từng vòng; phần còn lại vào số dư công ty sau khi vòng có kết quả.</p>
      </section>

      <section className={card}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold text-white">Các vòng ({form.rounds.length}/10)</h2>
          <button type="button" className={btn} disabled={form.rounds.length >= 10} onClick={() => set({ rounds: [...form.rounds, emptyRound()] })}><Plus className="size-3" />Thêm vòng</button>
        </div>
        {form.rounds.length === 0 && <p className="text-sm text-slate-400">Chưa có vòng nào.</p>}
        <ol className="space-y-3">
          {form.rounds.map((r, i) => (
            <li key={i} className="rounded-xl border border-slate-800 bg-[#0b0716]/70 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-violet-300">Vòng {i + 1}</span>
                <div className="flex gap-1">
                  <button type="button" className={btn} disabled={i === 0} onClick={() => moveRound(i, -1)} aria-label="Lên"><ArrowUp className="size-3" /></button>
                  <button type="button" className={btn} disabled={i === form.rounds.length - 1} onClick={() => moveRound(i, 1)} aria-label="Xuống"><ArrowDown className="size-3" /></button>
                  <button type="button" className={btn} onClick={() => set({ rounds: form.rounds.filter((_, j) => j !== i) })} aria-label="Xoá vòng"><Trash2 className="size-3" /></button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
                <input value={r.name} maxLength={120} onChange={(e) => setRound(i, { name: e.target.value })} placeholder="Tên vòng (ví dụ: Vòng kỹ thuật)" className={inputCls} />
                <input type="number" min={15} max={240} step={5} value={r.durationMinutes} onChange={(e) => setRound(i, { durationMinutes: e.target.value })} className={inputCls} aria-label="Thời lượng (phút)" />
              </div>
              <textarea rows={2} maxLength={2000} value={r.description} onChange={(e) => setRound(i, { description: e.target.value })} placeholder="Nội dung vòng, ứng viên cần chuẩn bị gì" className={`${inputCls} mt-2`} />
              <select value={r.rubricId} onChange={(e) => setRound(i, { rubricId: e.target.value })} className={`${inputCls} mt-2`} aria-label="Rubric chấm vòng">
                <option value="">Không chấm theo rubric</option>
                {rubrics.map((x) => <option key={String(x._id)} value={String(x._id)}>{x.title} (v{x.version})</option>)}
              </select>
            </li>
          ))}
        </ol>
      </section>

      <section className={card}>
        <h2 className="mb-1 flex items-center gap-2 font-bold text-white"><CalendarDays className="size-4" />Lịch mở cho ứng viên đặt</h2>
        <p className="mb-3 text-xs text-slate-400">Mỗi khung giờ chỉ một ứng viên đặt. Chưa khai báo lịch thì ứng viên không đặt được giờ nào.</p>
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-xs text-slate-300">
          <Globe className="size-4 text-[#93f72b]" aria-hidden />
          <span>Múi giờ hệ thống: <strong className="text-white">GMT+07:00 (Asia/Ho_Chi_Minh)</strong>. Mỗi ca là giờ bắt đầu, kéo dài theo thời lượng của vòng.</span>
        </div>
        <div className="space-y-2.5">
          {weekly.map((d) => (
            <div key={d.dayOfWeek} className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#18102a]/80 p-3.5 sm:flex-row sm:items-center">
              <span className="w-20 shrink-0 text-xs font-bold text-white">{d.label}</span>
              <div className="flex flex-1 flex-wrap gap-1.5">
                {d.slots.map((t) => (
                  <span key={t} className={SLOT_CHIP}>
                    {t}
                    <button type="button" aria-label={`Bỏ ${t} ${d.label}`} title="Xóa ca này" onClick={() => setWeekSlots(d.dayOfWeek, d.slots.filter((x) => x !== t))} className="p-0.5 text-[#93f72b]/60 transition hover:text-rose-400">
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {d.slots.length === 0 && <span className="text-xs italic text-slate-500">Chưa mở khung giờ</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="pt-4">
          <p className="mb-2 text-xs font-bold text-slate-300">Thêm khung giờ mới</p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <AppSelect size="compact" value={newSlot.dayOfWeek} onValueChange={(v) => setNewSlot({ ...newSlot, dayOfWeek: String(v) })}
                options={SCHEDULE_WEEKDAYS.map((label, i) => ({ value: String(i), label }))} />
            </div>
            <div className="sm:col-span-4">
              <AppSelect size="compact" value={newSlot.time} onValueChange={(v) => setNewSlot({ ...newSlot, time: v })}
                options={START_OPTIONS.map((t) => ({ value: t, label: `Bắt đầu ${t}` }))} />
            </div>
            <div className="sm:col-span-3">
              <button type="button"
                onClick={() => { const day = weekly[Number(newSlot.dayOfWeek)]; if (day) setWeekSlots(day.dayOfWeek, [...day.slots, newSlot.time]); }}
                className="flex h-full min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 text-xs font-bold text-white transition hover:border-[#93f72b]/40 hover:bg-[#93f72b]/15 hover:text-[#93f72b]">
                <Plus className="size-3.5" />Thêm ca
              </button>
            </div>
          </div>
        </div>
        <div className="pt-4">
          <p className="mb-2 text-xs font-bold text-slate-300">Ngày nghỉ <span className="font-normal text-slate-500">(không mở ca nào trong ngày này, kể cả ca theo tuần)</span></p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input type="date" value={blocked} onChange={(e) => setBlocked(e.target.value)} aria-label="Chọn ngày nghỉ"
              className="min-h-[38px] rounded-xl border border-white/10 bg-[#120c22] px-3 text-xs text-white focus:border-violet-500 focus:outline-none sm:col-span-9" />
            <button type="button" disabled={!blocked}
              onClick={() => { set({ blockedDates: [...new Set([...form.blockedDates, toDdMm(blocked)])] }); setBlocked(""); }}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 text-xs font-bold text-white transition hover:border-[#93f72b]/40 hover:bg-[#93f72b]/15 hover:text-[#93f72b] disabled:opacity-50 disabled:hover:border-white/10 disabled:hover:bg-white/5 disabled:hover:text-white sm:col-span-3">
              <Plus className="size-3.5" />Thêm ngày nghỉ
            </button>
          </div>
          {form.blockedDates.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
              {form.blockedDates.map((d) => <span key={d} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 font-semibold text-rose-200">{d}<button type="button" aria-label={`Bỏ ngày nghỉ ${d}`} onClick={() => set({ blockedDates: form.blockedDates.filter((x) => x !== d) })} className="p-0.5 text-rose-300/70 transition hover:text-white"><X className="size-3" /></button></span>)}
            </div>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {saveHint ? <p className="mr-auto text-xs text-amber-300" role="status">{saveHint}</p> : null}
        <button type="button" className={btn} disabled={state.saving} onClick={() => save(false)}><Save className="size-3" />{form.enabled ? "Lưu và tắt bán" : "Lưu nháp"}</button>
        <button type="button" className={primary} disabled={state.saving || Boolean(openError)} onClick={() => save(true)}>
          {state.saving ? <Loader2 className="size-4 animate-spin" /> : <Presentation className="size-4" />}{form.enabled ? "Lưu thay đổi" : "Lưu và mở bán"}
        </button>
      </div>
    </div>
  );
}
