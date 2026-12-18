/**
 * Map API booking (POST/GET /api/bookings) sang shape dùng chung với mock/local (Dashboard, SessionDetail, …).
 */

import { formatVnd } from "../../utils/shared/formatVnd.js";
import { resolveProInterviewMeetLink } from "../../utils/shared/meetingLinks.js";
import { resolveMediaUrl } from "../shared/mediaUrl.js";

export function parseBookingNotes(notes = "") {
  const n = String(notes || "");
  const pick = (label) => {
    const re = new RegExp(`^${label}\\s*:\\s*(.+)`, "im");
    const m = n.match(re);
    return m ? m[1].trim() : "";
  };
  const position = pick("Vị trí ứng tuyển");
  const cv = pick("CV");
  const jd = pick("JD");
  return {
    position,
    cvFile: cv || null,
    jdFile: jd || null,
  };
}

export function endTimeFromSlot(timeSlot, durationMinutes = 60) {
  const t = String(timeSlot || "09:00");
  const [h0, m0] = t.split(":").map((x) => parseInt(x, 10));
  const h = Number.isFinite(h0) ? h0 : 9;
  const min = Number.isFinite(m0) ? m0 : 0;
  const dur = Number.isFinite(Number(durationMinutes)) && Number(durationMinutes) > 0 ? Number(durationMinutes) : 60;
  const d = new Date(2000, 0, 1, h, min, 0);
  d.setMinutes(d.getMinutes() + dur);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Chuẩn hoá status backend → filter/sort giống local mock. */
export function mapBookingStatus(status) {
  if (status === "completed") return "done";
  return status;
}

/**
 * @param {object} b - booking từ API (toPublicBooking)
 */
export function apiBookingToLocal(b) {
  if (!b || !b.id) return null;
  const parsed = parseBookingNotes(b.notes);
  const cvFileName = String(b.cvFileName || parsed.cvFile || "").trim();
  const jdFileName = String(b.jdFileName || parsed.jdFile || "").trim();
  const time = b.timeSlot || "09:00";
  const endTime = endTimeFromSlot(time, b.durationMinutes);
  const ref = typeof b.paymentRef === "string" ? b.paymentRef.trim() : "";
  const orderNum = ref || `PI${String(b.id).slice(-6)}`;
  const price =
    typeof b.totalAmount === "number" && b.totalAmount > 0
      ? b.totalAmount
      : Number(b.price) || 0;

  return {
    orderNum,
    sessionId: b.id,
    mentorshipRequestId: b.mentorshipRequestId || "",
    backendId: b.id,
    mentorId: b.mentorId,
    mentorName: b.mentorName || "",
    mentorTitle: b.mentorTitle || "",
    mentorCompany: b.mentorCompany || "",
    mentorAvatar: b.mentorAvatar || "",
    date: b.date,
    time,
    endTime,
    price,
    meetLink: resolveProInterviewMeetLink(b.id, b.meetingLink),
    position: parsed.position || "—",
    note: "",
    cvFile: cvFileName || null,
    jdFile: jdFileName || null,
    cvFileUrl: resolveMediaUrl(b.cvFileUrl || ""),
    jdFileUrl: resolveMediaUrl(b.jdFileUrl || ""),
    status: mapBookingStatus(b.status),
    paymentStatus: b.paymentStatus || "pending",
    paymentRef: ref,
    cancelledBy: b.cancelledBy || "",
    cancelReason: b.cancelReason || "",
    cancelledAt: b.cancelledAt || null,
    mentorCancelResolution: b.mentorCancelResolution || "",
    rebookCreditRemainderVnd: b.rebookCreditRemainderVnd ?? null,
    cancelRefundAmountVnd: b.cancelRefundAmountVnd ?? null,
    refundReceiveBankName: b.refundReceiveBankName || "",
    refundReceiveAccountNumber: b.refundReceiveAccountNumber || "",
    refundReceiveAccountHolder: b.refundReceiveAccountHolder || "",
    mentorNotes: b.mentorNotes || "",
    mentorPrepNote: b.mentorPrepNote || "",
    mentorPrepNoteUpdatedAt: b.mentorPrepNoteUpdatedAt || null,
    isReviewed: Boolean(b.reviewId),
    rescheduleHistory: Array.isArray(b.rescheduleHistory) ? b.rescheduleHistory : [],
    rescheduleCount: Array.isArray(b.rescheduleHistory) ? b.rescheduleHistory.length : 0,
  };
}

/**
 * Cảnh báo trên Dashboard / thông báo — booking cần học viên xử lý sau mentor hủy / no-show.
 * @param {object[]} bookings - raw từ GET /api/bookings
 */
export function buildMentorIssueAlerts(bookings = []) {
  const alerts = [];
  if (!Array.isArray(bookings)) return alerts;

  for (const raw of bookings) {
    const row = apiBookingToLocal(raw);
    if (!row) continue;

    const cancelledByMentor = String(raw.cancelledBy || "") === "mentor";
    const st = String(raw.status || "").toLowerCase();
    const res = String(raw.mentorCancelResolution || "");
    const pst = String(raw.paymentStatus || "").toLowerCase();
    const hasStk = String(raw.refundReceiveAccountNumber || "").replace(/\D/g, "").length >= 6;
    const refundAmt = Number(raw.cancelRefundAmountVnd ?? raw.totalAmount ?? raw.price ?? 0);

    if (cancelledByMentor && st === "cancelled" && res === "awaiting_user") {
      alerts.push({
        ...row,
        alertId: `${row.sessionId}-choose`,
        priority: 1,
        tone: "violet",
        headline: "Mentor đã hủy lịch hẹn",
        detail: `Buổi ${row.date} lúc ${row.time} — chọn đổi lịch, đổi mentor hoặc hoàn 100%${refundAmt > 0 ? ` (${formatVnd(refundAmt)})` : ""}.`,
        cta: "Chọn phương án ngay",
      });
      continue;
    }

    if (cancelledByMentor && st === "cancelled" && res === "late_cancel_refund") {
      alerts.push({
        ...row,
        alertId: `${row.sessionId}-late`,
        priority: 2,
        tone: "amber",
        headline: "Mentor hủy gấp (dưới 24 giờ)",
        detail: hasStk
          ? "Đã có STK nhận hoàn — chờ admin chuyển khoản."
          : `Hoàn ưu tiên 100%${refundAmt > 0 ? ` (${formatVnd(refundAmt)})` : ""} — vui lòng điền tài khoản nhận hoàn.`,
        cta: hasStk ? "Xem buổi hẹn" : "Điền STK nhận hoàn",
      });
      continue;
    }

    if (cancelledByMentor && st === "cancelled" && res === "mentor_suspended_refund") {
      alerts.push({
        ...row,
        alertId: `${row.sessionId}-suspended`,
        priority: 2,
        tone: "amber",
        headline: "Cố vấn tạm ngừng hoạt động",
        detail: hasStk
          ? "Buổi đã bị hủy. Đã có STK nhận hoàn, chờ admin chuyển khoản."
          : `Buổi đã bị hủy, bạn được hoàn 100%${refundAmt > 0 ? ` (${formatVnd(refundAmt)})` : ""}: vui lòng điền tài khoản nhận hoàn.`,
        cta: hasStk ? "Xem buổi hẹn" : "Điền STK nhận hoàn",
      });
      continue;
    }

    if (st === "no_show" || res === "no_show_refund") {
      alerts.push({
        ...row,
        alertId: `${row.sessionId}-noshow`,
        priority: 2,
        tone: "rose",
        headline: "Mentor không tham gia (no-show)",
        detail: hasStk
          ? "Buổi đã ghi no-show — chờ admin hoàn tiền CK."
          : `Hoàn ưu tiên 100%${refundAmt > 0 ? ` (${formatVnd(refundAmt)})` : ""} — điền STK trên trang buổi hẹn.`,
        cta: hasStk ? "Xem buổi hẹn" : "Điền STK nhận hoàn",
      });
      continue;
    }

    if (cancelledByMentor && st === "cancelled") {
      alerts.push({
        ...row,
        alertId: `${row.sessionId}-cancelled`,
        priority: 4,
        tone: "slate",
        headline: "Mentor đã hủy buổi hẹn",
        detail: `Buổi ${row.date} lúc ${row.time} không còn hiệu lực.`,
        cta: "Xem chi tiết",
      });
    }
  }

  alerts.sort((a, b) => (a.priority || 9) - (b.priority || 9));
  return alerts;
}

/** Tách cảnh báo cần hành động ngay vs chỉ xem lại (gộp UI Dashboard). */
export function groupMentorIssueAlerts(alerts = []) {
  const action = [];
  const info = [];
  for (const a of alerts) {
    if ((a.priority ?? 9) <= 2) action.push(a);
    else info.push(a);
  }
  return { action, info, total: alerts.length };
}

/** Hoàn tiền chờ STK (mọi nguồn), trừ booking đã có trong mentorIssue. */
export function buildRefundPendingAlerts(bookings = [], mentorIssueIds = new Set()) {
  const alerts = [];
  if (!Array.isArray(bookings)) return alerts;

  for (const raw of bookings) {
    if (String(raw?.paymentStatus || "").toLowerCase() !== "refund_pending") continue;
    const row = apiBookingToLocal(raw);
    if (!row || mentorIssueIds.has(row.sessionId)) continue;
    const hasStk = String(raw.refundReceiveAccountNumber || "").replace(/\D/g, "").length >= 6;
    if (hasStk) continue;

    alerts.push({
      ...row,
      alertId: `${row.sessionId}-refund`,
      priority: 3,
      tone: "amber",
      headline: "Chờ điền STK nhận hoàn",
      detail: "Yêu cầu hoàn tiền đã ghi nhận — điền tài khoản để admin CK.",
      cta: "Điền STK nhận hoàn",
    });
  }
  return alerts;
}
