import { authedFetch } from "./authedJson.js";
import { apiUrl } from "./http.js";

/**
 * Company Interview Practice (GĐ 7, đơn V4) — xem API_INDEX.md mục A.25.
 * Mọi hàm trả `{ success, ... }` hoặc `{ success: false, error }`, không throw.
 */
const enc = encodeURIComponent;
const json = (method, body) => ({ method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

// ── Ứng viên (C-11) ───────────────────────────────────────────────────────────
export const candidatePracticeApi = {
  /** CP-05: `{ cvId, consent: true }` → `{ practice }` (gói `pending_payment`). */
  buy: (jobId, payload) => authedFetch(`/api/jobs/${enc(jobId)}/practice`, json("POST", payload)),
  listMine: () => authedFetch("/api/company-practices/me"),
  get: (id) => authedFetch(`/api/company-practices/${enc(id)}`),
  /** CP-06: `{ practice, payment }`; poll bằng `get`. */
  checkout: (id) => authedFetch(`/api/company-practices/${enc(id)}/checkout`, json("POST", {})),
  submitTransfer: (id) => authedFetch(`/api/company-practices/${enc(id)}/submit-transfer`, json("PATCH", {})),
  cancelUnpaid: (id) => authedFetch(`/api/company-practices/${enc(id)}/cancel`, json("POST", {})),
  /** CP-07, đề xuất (aq): trả lời lịch HR xếp — `{ accept: true }` hoặc `{ accept: false, reason }`. */
  respond: (id, rid, payload) => authedFetch(`/api/company-practices/${enc(id)}/rounds/${enc(rid)}/respond`, json("POST", payload)),
  meeting: (id, rid) => authedFetch(`/api/company-practices/${enc(id)}/rounds/${enc(rid)}/meeting`),
};

/** CP-07: khách (người nội bộ công ty) vào phòng bằng link — không cần đăng nhập. */
export async function guestPracticeMeeting(token, name) {
  try {
    const qs = new URLSearchParams({ token: token || "", ...(name ? { name } : {}) });
    const res = await fetch(apiUrl(`/api/company-practices/guest-meeting?${qs}`));
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.success) return { success: false, error: body.error || "Link vào phòng không hợp lệ." };
    return body;
  } catch {
    return { success: false, error: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại." };
  }
}

// ── Company Moderator (CM-05, CM-06) ──────────────────────────────────────────
export const companyPracticeApi = {
  getProgram: (jobId) => authedFetch(`/api/company/jobs/${enc(jobId)}/practice-program`),
  saveProgram: (jobId, payload) => authedFetch(`/api/company/jobs/${enc(jobId)}/practice-program`, json("PUT", payload)),
  copyProgram: (jobId, fromJobId) => authedFetch(`/api/company/jobs/${enc(jobId)}/practice-program/copy`, json("POST", { fromJobId })),
  list: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")).toString();
    return authedFetch(`/api/company/practices${qs ? `?${qs}` : ""}`);
  },
  get: (id) => authedFetch(`/api/company/practices/${enc(id)}`),
  /** Đề xuất (aq): HR xếp / đổi lịch vòng `{ date: "dd/mm/yyyy", timeSlot: "HH:mm", note? }`. */
  proposeSchedule: (id, rid, payload) => authedFetch(`/api/company/practices/${enc(id)}/rounds/${enc(rid)}/schedule`, json("POST", payload)),
  recordOutcome: (id, rid, payload) => authedFetch(`/api/company/practices/${enc(id)}/rounds/${enc(rid)}/outcome`, json("PATCH", payload)),
  recordNoShow: (id, rid, party) => authedFetch(`/api/company/practices/${enc(id)}/rounds/${enc(rid)}/no-show`, json("POST", { party })),
  meeting: (id, rid) => authedFetch(`/api/company/practices/${enc(id)}/rounds/${enc(rid)}/meeting`),
  guestLink: (id, rid) => authedFetch(`/api/company/practices/${enc(id)}/rounds/${enc(rid)}/guest-link`, json("POST", {})),
  finance: () => authedFetch("/api/company/practice-finance"),
  savePayoutAccount: (payload) => authedFetch("/api/company/practice-finance/payout-account", json("PUT", payload)),
  requestPayout: (amount) => authedFetch("/api/company/practice-finance/payouts", json("POST", { amount })),
};

// ── Admin (A-06) ──────────────────────────────────────────────────────────────
export const adminPracticeApi = {
  transfers: (status = "pending") => authedFetch(`/api/admin/payments/company-practice-transfers?status=${enc(status)}`),
  confirmTransfer: (paymentId, payload) => authedFetch(`/api/admin/payments/${enc(paymentId)}/confirm-company-practice-transfer`, json("PATCH", payload)),
  list: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")).toString();
    return authedFetch(`/api/admin/company-practices${qs ? `?${qs}` : ""}`);
  },
  get: (id) => authedFetch(`/api/admin/company-practices/${enc(id)}`),
  cancel: (id, reason) => authedFetch(`/api/admin/company-practices/${enc(id)}/cancel`, json("POST", { reason })),
  resolveRound: (id, rid, action, reason) => authedFetch(`/api/admin/company-practices/${enc(id)}/rounds/${enc(rid)}/resolve`, json("POST", { action, reason })),
  confirmRefund: (paymentId, transferRef) => authedFetch(`/api/admin/payments/${enc(paymentId)}/confirm-company-practice-refund`, json("PATCH", { transferRef })),
};
