import { History } from "lucide-react";

const ROLE = { candidate: "Ứng viên", company: "HR", guest: "Khách", admin: "Admin", system: "Hệ thống" };

function fmt(at) {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
}

/**
 * Lịch sử vòng luyện công ty (ai làm gì, lúc nào) — dùng chung cho ứng viên, Company Moderator và Admin
 * để đối chiếu khi có tranh chấp. Dữ liệu từ `round.events` (backend `companyPracticeRoundEvents.js`), mới nhất ở trên.
 */
export function RoundHistory({ events = [], className = "" }) {
  if (!events.length) return null;
  const rows = [...events].reverse();
  return (
    <details className={`mt-2 text-xs ${className}`}>
      <summary className="inline-flex cursor-pointer items-center gap-1 font-semibold text-slate-400 hover:text-white">
        <History className="size-3" aria-hidden />Lịch sử vòng ({events.length})
      </summary>
      <ol className="mt-2 space-y-1.5 border-l border-white/10 pl-3">
        {rows.map((e, i) => (
          <li key={`${e.at}-${i}`} className="text-slate-300">
            <span className="tabular-nums text-slate-500">{fmt(e.at)}</span>
            {" · "}
            <span className="font-semibold text-slate-200">{ROLE[e.actorRole] || e.actorRole}{e.actorName ? ` ${e.actorName}` : ""}</span>
            {" · "}
            {e.label}
            {e.timeSlot ? <span className="text-slate-400"> (lịch {e.timeSlot} {e.date})</span> : null}
            {e.detail ? <span className="block text-slate-400">{e.detail}</span> : null}
          </li>
        ))}
      </ol>
    </details>
  );
}
