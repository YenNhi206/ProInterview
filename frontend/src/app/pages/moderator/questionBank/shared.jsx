import React, { useState } from "react";
import { QUESTION_STATUS } from "../../../utils/moderator/moderationLabels.js";
import { COVERAGE } from "../../../utils/moderator/questionBankView.js";
import { difficultyLabel } from "../../../utils/moderator/questionStructure.js";

/** Kiểu dùng chung của trang ngân hàng câu (`/moderator/questions`). */
export const card = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const btn = "inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50";
export const btnPrimary = `${btn} bg-[#6E35E8] text-white hover:bg-[#5b2bc4]`;
export const btnGhost = `${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
export const btnDanger = `${btn} border border-red-200 bg-red-50 text-red-700 hover:bg-red-100`;
export const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#6E35E8] focus:outline-none";
export const labelClass = "block text-xs font-bold text-slate-600";
export const sectionTitle = "text-[11px] font-black uppercase tracking-widest text-slate-500";

/**
 * Màu huy hiệu dùng dạng `bg-*-500/10`: theme sáng (`mentor-workspace-light.css`) biến mọi ô `bg-*-50` thành thẻ
 * (nền trắng, viền, bóng) nên huy hiệu nhỏ bị phình và xuống dòng.
 */
const BADGE_TONE = {
  pending_review: "border-amber-500/30 bg-amber-500/10 text-amber-700",
  approved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700",
  deprecated: "border-slate-400/40 bg-slate-500/10 text-slate-600",
};

export function StatusBadge({ status }) {
  const s = { label: QUESTION_STATUS[status]?.label ?? status, className: BADGE_TONE[status] ?? BADGE_TONE.deprecated };
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-bold leading-5 ${s.className}`}>{s.label}</span>;
}

const DIFFICULTY_CLASS = {
  basic: "bg-sky-500/10 text-sky-700",
  standard: "bg-violet-500/10 text-violet-700",
  advanced: "bg-rose-500/10 text-rose-700",
};

export function DifficultyChip({ difficulty }) {
  if (!difficulty) return null;
  return <span className={`inline-flex whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-bold ${DIFFICULTY_CLASS[difficulty] ?? "bg-slate-100 text-slate-600"}`}>{difficultyLabel(difficulty)}</span>;
}

export function CoverageBadge({ level, children }) {
  const c = COVERAGE[level] ?? COVERAGE.none;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-bold ${c.className}`}>{children ?? c.label}</span>;
}

/** Ô nhập lý do bắt buộc (sửa / khai tử) — xác nhận chỉ bật khi đã có lý do. */
export function ReasonForm({ label, confirmLabel, danger, busy, onConfirm, onCancel }) {
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <label className={labelClass}>
        {label}
        <textarea className={`${inputClass} mt-1`} rows={2} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="flex gap-2">
        <button type="button" className={danger ? btnDanger : btnPrimary} disabled={busy || reason.trim().length < 3} onClick={() => onConfirm(reason.trim())}>
          {confirmLabel}
        </button>
        <button type="button" className={btnGhost} onClick={onCancel}>Huỷ</button>
      </div>
    </div>
  );
}
