import { useEffect, useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { submitCvAnalysisReport } from "../../api/reportsApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";
import { CV_REPORT_NOTE_MAX, CV_REPORT_REASONS, cvReportError } from "../../utils/cv/cvReport.js";

/**
 * Đề xuất bd: ứng viên báo kết quả phân tích CV sai → POST /api/reports (`cv_analysis`) → hàng đợi kiểm định
 * của Platform Moderator. Moderator xác nhận hay bác bỏ thì ứng viên nhận thông báo.
 *
 * @param {{ open: boolean, onOpenChange: (v: boolean) => void, analysisId: string, onReported: () => void }} props
 */
export function ReportCvAnalysisDialog({ open, onOpenChange, analysisId, onReported }) {
  const [reasonCode, setReasonCode] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReasonCode("");
    setNote("");
  }, [open]);

  const error = cvReportError({ reasonCode, note });

  const submit = async (e) => {
    e.preventDefault();
    if (error || submitting) return;
    setSubmitting(true);
    const res = await tryApi(() => submitCvAnalysisReport({ analysisId, reasonCode, note }), {
      fallback: "Không gửi được báo cáo.",
      successMessage: "Đã gửi. Kiểm duyệt viên sẽ xem lại kết quả và báo cho bạn.",
    });
    setSubmitting(false);
    // 409: đã báo lượt phân tích này rồi → coi như đã gửi.
    if (res.success || res.status === 409) {
      onReported();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-violet-200 bg-white text-violet-950 sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-violet-950">
              <Flag className="size-4 text-orange-500" aria-hidden /> Báo sai kết quả phân tích CV
            </DialogTitle>
            <DialogDescription className="text-violet-600">
              Kiểm duyệt viên xem lại kết quả này cùng phiên bản AI đã chạy. Báo cáo được dùng để sửa AI, không ảnh hưởng lượt phân tích của bạn.
            </DialogDescription>
          </DialogHeader>

          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-violet-800">Sai ở đâu?</legend>
            <div className="space-y-1.5">
              {CV_REPORT_REASONS.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-violet-900 hover:bg-violet-50">
                  <input
                    type="radio"
                    name="cv-report-reason"
                    value={r.id}
                    checked={reasonCode === r.id}
                    onChange={() => setReasonCode(r.id)}
                    className="accent-[#8037f4]"
                  />
                  {r.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="cv-report-note" className="mb-1.5 block text-xs font-semibold text-violet-800">
              Ghi chú thêm (không bắt buộc)
            </label>
            <textarea
              id="cv-report-note"
              rows={3}
              maxLength={CV_REPORT_NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: CV có mục Docker ở phần Dự án nhưng AI báo thiếu Docker."
              className="w-full rounded-lg border border-violet-200 px-3 py-2 text-sm text-violet-950 placeholder:text-violet-400 focus:border-[#8037f4] focus:outline-none"
            />
            <p className="mt-1 text-right text-[10px] tabular-nums text-violet-400">{note.length}/{CV_REPORT_NOTE_MAX}</p>
          </div>

          <DialogFooter>
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">
              Hủy
            </button>
            <button
              type="submit"
              disabled={Boolean(error) || submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#8037f4] px-4 py-2 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Gửi báo cáo
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
