import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ArrowLeft, Loader2, LogIn, Video } from "lucide-react";
import { candidatePracticeApi, companyPracticeApi, guestPracticeMeeting } from "../../api/companyPracticesApi.js";
import { PracticeMeetingFrame } from "../../components/practice/PracticeMeetingFrame.jsx";
import { getUser } from "../../utils/auth/auth.js";

/**
 * CP-07 / CP-12b / CP-13b: phòng phỏng vấn của một vòng luyện công ty (toàn màn hình).
 *   - `mode="candidate"`: `/practice-meeting/:practiceId/:roundId` — ứng viên;
 *   - `mode="company"`:   `/company/practices/:practiceId/rounds/:roundId/meeting` — Company Moderator, moderator phòng (Q19);
 *   - `mode="guest"`:     `/practice-meeting/guest?token=` — người nội bộ của công ty vào bằng link, không cần tài khoản.
 */
export function PracticeMeeting({ mode = "candidate" }) {
  const { practiceId, roundId } = useParams();
  const [search] = useSearchParams();
  const token = search.get("token") || "";
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(mode !== "guest");
  const [state, setState] = useState({ loading: mode !== "guest", error: "", round: null, meeting: null });

  const load = useCallback(async (guestName) => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    let res;
    if (mode === "guest") res = await guestPracticeMeeting(token, guestName);
    else if (mode === "company") res = await companyPracticeApi.meeting(practiceId, roundId);
    else res = await candidatePracticeApi.meeting(practiceId, roundId);
    setState({ loading: false, error: res.success ? "" : res.error, round: res.round ?? null, meeting: res.meeting ?? null });
  }, [mode, token, practiceId, roundId]);

  useEffect(() => { if (mode !== "guest") load(); }, [mode, load]);

  const backTo = mode === "company" ? `/company/practices/${practiceId}` : mode === "candidate" ? `/company-practices/${practiceId}` : null;
  const user = getUser();
  const displayName = mode === "guest" ? (name.trim() || "Người phỏng vấn") : user?.name || user?.email || "Bạn";

  if (mode === "guest" && !joined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0a26] p-4">
        <form className="w-full max-w-md rounded-3xl border border-white/10 bg-[#18113c] p-6 text-slate-200"
          onSubmit={(e) => { e.preventDefault(); setJoined(true); load(name.trim()); }}>
          <h1 className="font-headline text-xl font-black text-white">Vào phòng luyện phỏng vấn</h1>
          <p className="mt-1 text-sm text-slate-400">Link do Company Moderator gửi. Nhập tên hiển thị để ứng viên biết ai đang phỏng vấn.</p>
          <label className="mt-4 block text-sm font-bold">Tên hiển thị
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Ví dụ: Anh Tuấn — Tech Lead"
              className="mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-white" />
          </label>
          <button type="submit" data-button-surface="none" disabled={!token}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#93f72b] px-4 py-2 font-bold text-[#0f0a26] disabled:opacity-50">
            <LogIn size={16} />Vào phòng
          </button>
          {!token && <p className="mt-3 text-sm text-red-300" role="alert">Link thiếu mã vào phòng.</p>}
        </form>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#0f0a26] p-3 text-slate-200">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          {backTo && <Link to={backTo} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-sm hover:border-white/40"><ArrowLeft size={14} />Quay lại</Link>}
          <div>
            <p className="font-headline font-black text-white">
              <Video size={16} className="mr-1 inline" />
              {state.round ? `Vòng ${state.round.order}: ${state.round.name}` : "Phòng luyện phỏng vấn"}
            </p>
            {state.round && <p className="text-xs text-slate-400">{state.round.jobTitle} · {state.round.timeSlot} {state.round.date} · {state.round.durationMinutes} phút</p>}
          </div>
        </div>
        <span className="rounded-full border border-[#93f72b]/40 px-3 py-1 text-xs font-bold text-[#93f72b]">
          {mode === "candidate" ? "Ứng viên" : mode === "company" ? "Company Moderator" : "Người phỏng vấn"}
        </span>
      </header>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
        {state.loading && <div className="flex h-full items-center justify-center gap-2" role="status"><Loader2 className="animate-spin" size={18} />Đang mở phòng…</div>}
        {!state.loading && state.error && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
            <p className="text-red-300">{state.error}</p>
            {backTo && <Link to={backTo} className="underline">Quay lại gói luyện</Link>}
          </div>
        )}
        {!state.loading && !state.error && state.meeting && (
          <PracticeMeetingFrame meeting={state.meeting} displayName={displayName} onError={(msg) => setState((s) => ({ ...s, error: msg }))} />
        )}
      </div>
    </div>
  );
}

export const PracticeMeetingCandidate = () => <PracticeMeeting mode="candidate" />;
export const PracticeMeetingCompany = () => <PracticeMeeting mode="company" />;
export const PracticeMeetingGuest = () => <PracticeMeeting mode="guest" />;
