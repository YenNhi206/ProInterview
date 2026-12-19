import React, { useState } from "react";
import { moderatorApi } from "../../api/moderatorApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { QUEUE_STATUS, REASON_CODE, SCORE_DIMENSIONS, formatDateTime } from "../../utils/moderator/moderationLabels.js";

/**
 * Đề xuất bd: chi tiết một báo cáo "phân tích CV sai" trong hàng đợi kiểm định.
 * Hiện kết quả AI lúc bị báo (chụp lại, kèm phiên bản prompt Python) và hai cách xử lý:
 * xác nhận AI sai (bắt buộc nhận xét, gửi ứng viên) hoặc bác bỏ.
 */

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const label = "text-[11px] font-black uppercase tracking-widest text-slate-500";
const btn = "inline-flex items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition-colors disabled:opacity-50";
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#6E35E8] focus:outline-none";
const chip = "inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-bold";

const CV_ACTIONS = [
  { id: "confirm_ai_error", label: "Xác nhận AI sai", hint: "Ứng viên nhận nhận xét của bạn; lỗi được tính vào tỉ lệ sai của phân tích CV trên trang Kiểm soát AI." },
  { id: "dismiss", label: "Bác bỏ (kết quả đúng)", hint: "Kết quả phân tích giữ nguyên; ứng viên được báo đã xem xét." },
];
const MODE = { jd: "So CV với JD", field: "Theo lĩnh vực" };

function Keywords({ title, words, className }) {
  if (!words?.length) return null;
  return (
    <div>
      <p className="text-xs font-bold text-slate-600">{title}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {words.map((w) => (
          <span key={w} className={`${chip} ${className}`}>{w}</span>
        ))}
      </div>
    </div>
  );
}

export function CvReportDetail({ data, onResolved }) {
  const { item, report } = data;
  const cv = item.snapshot?.cvAnalysis ?? {};
  const closed = item.status === "resolved" || item.status === "dismissed";
  const [action, setAction] = useState("confirm_ai_error");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const needsNote = action === "confirm_ai_error";

  const submit = async () => {
    setBusy(true);
    const res = await tryApi(() => moderatorApi.resolveQueueItem(item._id, { action, note: note.trim() }), {
      fallback: "Không xử lý được báo cáo.",
      successMessage: "Đã xử lý báo cáo phân tích CV.",
    });
    setBusy(false);
    if (res.success) onResolved?.();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="space-y-4">
        {report ? (
          <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
            <p className={label}>Ứng viên báo</p>
            <p className="mt-2 text-base font-bold text-slate-900">{REASON_CODE[report.reasonCode] ?? report.reasonCode}</p>
            {report.description ? <p className="mt-1 whitespace-pre-line text-sm text-slate-700">“{report.description}”</p> : null}
            <p className="mt-2 text-xs text-slate-500">{report.reportedBy?.name || "Ứng viên"}</p>
          </section>
        ) : null}

        <section className={card}>
          <p className={label}>Kết quả AI lúc bị báo</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <span className="font-semibold">{MODE[cv.mode] ?? cv.mode}</span>
            {cv.field ? <span>· {cv.field}</span> : null}
            <span>· {cv.cvFileName || "cv"}{cv.jdFileName ? ` + ${cv.jdFileName}` : ""}</span>
            {cv.analyzedAt ? <span className="text-slate-500">· {formatDateTime(cv.analyzedAt)}</span> : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-600">Phiên bản prompt</span>
            <span className={`${chip} border-violet-500/30 bg-violet-500/10 text-violet-700`}>{cv.promptVersion || "không ghi (service cũ)"}</span>
            {cv.llmModel ? <span className="text-slate-500">· model {cv.llmModel}</span> : null}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
            <div className="rounded-xl border border-slate-200 p-4 text-center">
              <p className="text-3xl font-black tabular-nums text-slate-900">{cv.score ?? "—"}</p>
              <p className="text-xs font-bold text-slate-600">Điểm khớp /100</p>
            </div>
            {cv.scores ? (
              <table className="w-full text-sm">
                <tbody>
                  {SCORE_DIMENSIONS.map((d) => (
                    <tr key={d.id} className="border-t border-slate-100">
                      <td className="py-1.5 text-slate-600">{d.label}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">{cv.scores[d.id] ?? "—"}/5</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
          <div className="mt-4 space-y-3">
            <Keywords title="Kỹ năng AI thấy khớp" words={cv.matchedKeywords} className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700" />
            <Keywords title="Kỹ năng AI cho là còn thiếu" words={cv.missingKeywords} className="border-amber-500/30 bg-amber-500/10 text-amber-700" />
          </div>
        </section>

      </div>

      {closed ? (
        <div className={card}>
          <p className={label}>Kết quả</p>
          <p className="mt-2 text-sm text-slate-800">
            {QUEUE_STATUS[item.status]} — {CV_ACTIONS.find((a) => a.id === item.resolution?.action)?.label ?? item.resolution?.action}
          </p>
          {item.resolution?.note ? <p className="mt-1 text-sm text-slate-600">Nhận xét: {item.resolution.note}</p> : null}
          <p className="mt-1 text-xs text-slate-500">{formatDateTime(item.resolution?.at)}</p>
        </div>
      ) : (
        <div className={`${card} space-y-4 self-start lg:sticky lg:top-4`}>
          <p className={label}>Bạn quyết định</p>
          <div className="grid grid-cols-2 gap-2">
            {CV_ACTIONS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAction(a.id)}
                className={`${btn} border ${action === a.id ? "border-[#6E35E8] bg-violet-500/10 text-[#6E35E8]" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
              >
                {a.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">{CV_ACTIONS.find((a) => a.id === action)?.hint}</p>
          <label className="block text-xs font-bold text-slate-600">
            {needsNote ? "AI sai ở đâu (bắt buộc, gửi kèm thông báo cho ứng viên)" : "Ghi chú cho ứng viên (không bắt buộc)"}
            <textarea className={`${inputClass} mt-1`} rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button
            type="button"
            className={`${btn} w-full bg-[#6E35E8] text-white hover:bg-[#5b2bc4]`}
            disabled={busy || (needsNote && note.trim().length < 3)}
            onClick={submit}
          >
            {busy ? "Đang xử lý…" : "Xác nhận xử lý"}
          </button>
        </div>
      )}
    </div>
  );
}
