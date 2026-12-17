/**
 * CP-07 (C-11): xếp lịch và vào phòng các vòng luyện công ty. Không tạo Booking (quyết định F1).
 *
 * Xếp lịch giống một vòng phỏng vấn thật (đề xuất (av), 03/12/2026): HR xếp, ứng viên xác nhận.
 *   - Company Moderator: `POST /api/company/practices/:id/rounds/:rid/schedule` { date, timeSlot, note? }
 *     → vòng `open | proposed → proposed` (gửi lại = đổi lịch). Vòng mở tuần tự (Q8) nên vòng `locked` không xếp được.
 *     Giờ do công ty tự sắp (không theo khung giờ khai báo), cách hiện tại ≥ PRACTICE_MIN_LEAD_MINUTES, không trùng
 *     lịch khác của ứng viên (Booking + vòng khác, CP-03) và chưa xếp cho ứng viên khác cùng tin vào đúng giờ đó.
 *   - Ứng viên: `POST /api/company-practices/:id/rounds/:rid/respond` { accept: true } → `scheduled`;
 *     { accept: false, reason } → `open` (lưu lý do vào `declines`), HR xếp giờ khác.
 *   - Tới giờ hẹn mà ứng viên chưa trả lời (`expireUnansweredProposals`, bookingStaleSweepJob):
 *     · lịch gửi trước giờ bắt đầu ≥ 24h (`proposalForfeitsIfUnanswered`): vòng `done` + `not_passed`, coi như ứng
 *       viên vắng, không hoàn tiền (thông báo + email lúc xếp lịch đã báo trước);
 *     · lịch gửi sát giờ hơn (A-04): vòng quay về `open`, HR xếp lại. Trước đây HR xếp trước 60 phút cũng đốt vòng.
 *   - `GET /api/company-practices/:id/rounds/:rid/meeting` → phòng JaaS theo id vòng (chỉ vòng `scheduled`).
 * Company Moderator (Q19): vào phòng với vai `company` (moderator phòng), tạo / tạo lại link khách cho người
 *   nội bộ; link có token ký theo vòng (chỉ lưu hash), hết hạn 2 giờ sau giờ kết thúc; tạo lại thì link cũ hết hiệu lực.
 * Khách: `GET /api/company-practices/guest-meeting?token=` (không cần đăng nhập) → JWT JaaS chỉ cho đúng phòng
 *   của vòng (SEC-01: claim `room` = tên phòng).
 */
import crypto from "crypto";
import mongoose from "mongoose";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { httpError } from "../utils/apiErrors.js";
import { isBookingAtOrPastStart, isBookingInLiveWindow, isBookingSlotInFuture, parseBookingEndMs, parseBookingStartMs } from "../utils/bookingSchedule.js";
import { afterRoundDone } from "./companyPracticeOutcomeService.js";
import { candidateConflictMessage, findCandidateBookingConflict } from "./bookingConflictService.js";
import { buildJaasMeetingLaunch, proInterviewJaasRoomSlug } from "./jaasService.js";
import { loadPracticeForCandidate, roundDTO } from "./companyPracticeService.js";
import { notifyCompanyPractice } from "./companyPracticeNotify.js";
import { actorNameOf, logRoundEvent } from "./companyPracticeRoundEvents.js";
import { proposalForfeitsIfUnanswered } from "../utils/practiceProposal.js";

/** Xếp lịch trước ít nhất 60 phút để ứng viên kịp trả lời. */
export const PRACTICE_MIN_LEAD_MINUTES = 60;
/** Link khách hết hạn sau giờ kết thúc vòng (Q19). */
export const GUEST_LINK_GRACE_MINUTES = 120;

const hashToken = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex");

function assertId(value, label) {
  if (!mongoose.isValidObjectId(value)) throw httpError(400, `${label} không hợp lệ.`);
}

/** Tên phòng JaaS của vòng (khác không gian tên với booking `ProInterview-<bookingId>`). */
export function practiceRoomSlug(roundId) {
  return proInterviewJaasRoomSlug(`practice-${roundId}`);
}

async function loadRoundForCandidate(userId, practiceId, roundId) {
  const practice = await loadPracticeForCandidate(userId, practiceId);
  assertId(roundId, "Mã vòng");
  const round = await CompanyPracticeRound.findOne({ _id: roundId, practiceId: practice._id }).lean();
  if (!round) throw httpError(404, "Không tìm thấy vòng luyện.");
  return { practice, round };
}

async function loadRoundForCompany(companyId, practiceId, roundId) {
  assertId(practiceId, "Mã gói luyện");
  assertId(roundId, "Mã vòng");
  const practice = await CompanyPractice.findOne({ _id: practiceId, companyId }).lean();
  if (!practice) throw httpError(404, "Không tìm thấy gói luyện.");
  const round = await CompanyPracticeRound.findOne({ _id: roundId, practiceId: practice._id }).lean();
  if (!round) throw httpError(404, "Không tìm thấy vòng luyện.");
  return { practice, round };
}

const DATE_RE = /^\d{2}\/\d{2}\/\d{4}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanText(v, max) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Lý do tối thiểu khi dời lịch ứng viên đã xác nhận. */
export const PRACTICE_MOVE_REASON_MIN = 5;

/**
 * HR xếp (hoặc đổi) lịch một vòng: `open | proposed → proposed`, báo ứng viên (app + email).
 * Dời lịch đã chốt (`scheduled → proposed`): chỉ trước giờ bắt đầu, bắt buộc lý do (`note`); ứng viên xác nhận lại
 * giờ mới, không trả lời thì vòng mở lại chứ không bị huỷ (`movedByCompany`).
 */
export async function proposeRoundSchedule(companyId, userId, practiceId, roundId, body = {}) {
  const { practice, round } = await loadRoundForCompany(companyId, practiceId, roundId);
  if (practice.status !== "active") throw httpError(409, "Gói luyện chưa được thanh toán hoặc đã kết thúc.");
  if (round.status === "locked") throw httpError(409, "Vòng này chưa mở. Ghi kết quả vòng trước rồi mới xếp lịch.");
  if (!["open", "proposed", "scheduled"].includes(round.status)) throw httpError(409, "Vòng đã kết thúc.");

  const date = String(body?.date ?? "").trim();
  const timeSlot = String(body?.timeSlot ?? "").trim();
  const note = cleanText(body?.note, 1000);
  const isMove = round.status === "scheduled";
  if (isMove) {
    if (isBookingAtOrPastStart(round)) {
      throw httpError(409, "Vòng đã tới giờ bắt đầu, không dời lịch được. Công ty không tham gia được thì ghi \"Công ty vắng\".");
    }
    if (note.length < PRACTICE_MOVE_REASON_MIN) {
      throw httpError(400, `Nhập lý do dời lịch (ít nhất ${PRACTICE_MOVE_REASON_MIN} ký tự) để ứng viên biết.`);
    }
    if (round.date === date && round.timeSlot === timeSlot) throw httpError(400, "Chọn giờ mới khác giờ đã chốt.");
  }
  if (!DATE_RE.test(date)) throw httpError(400, "Chọn ngày (dd/mm/yyyy).");
  if (!TIME_RE.test(timeSlot)) throw httpError(400, "Chọn giờ (HH:mm).");
  if (!isBookingSlotInFuture(date, timeSlot, Date.now() + PRACTICE_MIN_LEAD_MINUTES * 60_000)) {
    throw httpError(400, `Chọn giờ bắt đầu cách hiện tại ít nhất ${PRACTICE_MIN_LEAD_MINUTES} phút để ứng viên kịp xác nhận.`);
  }
  if ((round.declines ?? []).some((d) => d.date === date && d.timeSlot === timeSlot)) {
    throw httpError(409, "Ứng viên đã báo không tham gia được giờ này. Chọn giờ khác.");
  }
  const sameSlot = await CompanyPracticeRound.exists({
    _id: { $ne: round._id }, jobPostId: round.jobPostId, date, timeSlot, status: { $in: ["proposed", "scheduled"] },
  });
  if (sameSlot) throw httpError(409, "Giờ này đã xếp cho một ứng viên khác của tin này. Chọn giờ khác.");
  const conflict = await findCandidateBookingConflict(practice.candidateId, {
    date, timeSlot, durationMinutes: round.durationMinutes, excludeRoundId: round._id,
  });
  // Không lộ lịch riêng của ứng viên cho công ty (như MENTEE_BUSY_MESSAGE của mentor).
  if (conflict) throw httpError(409, "Ứng viên đã có lịch khác trùng giờ này. Chọn giờ khác.");

  const isChange = round.status !== "open";
  // Đổi lại lịch đang chờ sau khi đã dời lịch chốt: vẫn tính là công ty dời.
  const movedByCompany = isMove || (round.status === "proposed" && Boolean(round.movedByCompany));
  const updated = await CompanyPracticeRound.findOneAndUpdate(
    { _id: round._id, status: round.status, date: round.date, timeSlot: round.timeSlot },
    {
      $set: {
        status: "proposed", date, timeSlot, proposedAt: new Date(), proposedBy: userId, proposalNote: note,
        scheduledAt: null, reminderSentAt: null, staleFlaggedAt: null, movedByCompany,
        // Link khách gắn với giờ cũ.
        ...(isMove ? { guestLink: {} } : {}),
      },
    },
    { new: true },
  ).lean();
  if (!updated) throw httpError(409, "Vòng vừa đổi trạng thái. Vui lòng tải lại trang.");
  await logRoundEvent(round._id, {
    type: isMove ? "moved" : isChange ? "rescheduled" : "proposed", actorRole: "company", actorId: userId, actorName: await actorNameOf(userId),
    date, timeSlot, detail: isMove ? `Từ ${round.timeSlot} ${round.date}. Lý do: ${note}` : note,
  });
  await notifyCompanyPractice("proposed", { practice, round: updated, isChange }).catch(() => {});
  return roundDTO(updated);
}

/**
 * Ứng viên trả lời lịch HR xếp: xác nhận → `scheduled`; không tham gia (bắt buộc lý do) → `open` để HR xếp lại.
 * Đã quá giờ hẹn thì không trả lời được nữa (vòng bị huỷ ở `expireUnansweredProposals`).
 */
export async function respondRoundSchedule(userId, practiceId, roundId, body = {}) {
  const { practice, round } = await loadRoundForCandidate(userId, practiceId, roundId);
  if (practice.status !== "active") throw httpError(409, "Gói luyện không còn hoạt động.");
  if (round.status !== "proposed") throw httpError(409, "Vòng này không có lịch chờ bạn xác nhận.");
  if (!isBookingSlotInFuture(round.date, round.timeSlot, Date.now())) {
    throw httpError(409, "Đã quá giờ hẹn, không trả lời được nữa.");
  }
  const when = { date: round.date, timeSlot: round.timeSlot };

  if (body?.accept === true) {
    const conflict = await findCandidateBookingConflict(userId, {
      ...when, durationMinutes: round.durationMinutes, excludeRoundId: round._id,
    });
    if (conflict) throw httpError(409, candidateConflictMessage(conflict));
    let updated;
    try {
      updated = await CompanyPracticeRound.findOneAndUpdate(
        { _id: round._id, status: "proposed", ...when },
        { $set: { status: "scheduled", scheduledAt: new Date(), staleFlaggedAt: null, movedByCompany: false } },
        { new: true },
      ).lean();
    } catch (err) {
      if (err?.code === 11000) throw httpError(409, "Giờ này vừa được chốt cho ứng viên khác. Báo không tham gia để doanh nghiệp xếp giờ khác.");
      throw err;
    }
    if (!updated) throw httpError(409, "Lịch vừa được doanh nghiệp thay đổi. Vui lòng tải lại trang.");
    await logRoundEvent(round._id, { type: "confirmed", actorRole: "candidate", actorId: userId, actorName: await actorNameOf(userId), ...when });
    await notifyCompanyPractice("confirmed", { practice, round: updated, ...when }).catch(() => {});
    return roundDTO(updated);
  }

  if (body?.accept !== false) throw httpError(400, "Chọn xác nhận tham gia hoặc không tham gia.");
  const reason = cleanText(body?.reason, 500);
  if (reason.length < 5) throw httpError(400, "Nhập lý do không tham gia (ít nhất 5 ký tự) để doanh nghiệp xếp giờ khác.");
  const updated = await CompanyPracticeRound.findOneAndUpdate(
    { _id: round._id, status: "proposed", ...when },
    {
      // Giữ `proposalNote` để HR xếp lại không phải gõ lại; giờ cũ nằm ở `declines[]`.
      $set: { status: "open", date: "", timeSlot: "", proposedAt: null, movedByCompany: false },
      $push: { declines: { ...when, reason, at: new Date() } },
    },
    { new: true },
  ).lean();
  if (!updated) throw httpError(409, "Lịch vừa được doanh nghiệp thay đổi. Vui lòng tải lại trang.");
  await logRoundEvent(round._id, { type: "declined", actorRole: "candidate", actorId: userId, actorName: await actorNameOf(userId), ...when, detail: reason });
  await notifyCompanyPractice("declined", { practice, round: updated, ...when, reason }).catch(() => {});
  return roundDTO(updated);
}

/**
 * Lịch HR xếp tới giờ bắt đầu mà ứng viên chưa trả lời. Gọi từ bookingStaleSweepJob; chạy lại an toàn.
 *   - Báo trước ≥ 24h: vòng `done` + `not_passed`, coi như ứng viên vắng (công ty vẫn được ghi tiền, không hoàn).
 *   - Báo sát giờ hơn: vòng quay về `open` (không ghi kết quả, không ghi tiền), báo HR xếp lại (A-04).
 */
export async function expireUnansweredProposals(now = Date.now()) {
  const rows = await CompanyPracticeRound.find({ status: "proposed" }).lean();
  let expired = 0;
  let reopened = 0;
  for (const round of rows) {
    const start = parseBookingStartMs(round.date, round.timeSlot);
    if (!Number.isFinite(start) || start > now) continue;
    const practice = await CompanyPractice.findById(round.practiceId).lean();
    if (!practice || practice.status !== "active") continue;
    const at = new Date(now);
    const when = { date: round.date, timeSlot: round.timeSlot };
    if (!proposalForfeitsIfUnanswered(round)) {
      const back = await CompanyPracticeRound.findOneAndUpdate(
        { _id: round._id, status: "proposed", ...when },
        { $set: { status: "open", date: "", timeSlot: "", proposedAt: null, reminderSentAt: null, staleFlaggedAt: null, movedByCompany: false } },
        { new: true },
      ).lean();
      if (!back) continue;
      reopened += 1;
      await logRoundEvent(round._id, { type: "unanswered_reopened", actorRole: "system", ...when, at });
      await notifyCompanyPractice("unanswered_reopened", { practice, round: back, ...when }).catch(() => {});
      continue;
    }
    const updated = await CompanyPracticeRound.findOneAndUpdate(
      { _id: round._id, status: "proposed", date: round.date, timeSlot: round.timeSlot },
      {
        $set: {
          status: "done", outcome: "not_passed", noShowBy: "candidate", noShowAt: at, doneAt: at,
          feedback: { summary: "Ứng viên không xác nhận lịch trước giờ hẹn nên vòng bị huỷ (không hoàn tiền).", strengths: [], improvements: [] },
        },
      },
      { new: true },
    ).lean();
    if (!updated) continue;
    expired += 1;
    await logRoundEvent(round._id, { type: "unanswered", actorRole: "system", date: round.date, timeSlot: round.timeSlot, at });
    await afterRoundDone(practice, updated);
    await notifyCompanyPractice("unanswered", { practice, round: updated, date: round.date, timeSlot: round.timeSlot }).catch(() => {});
  }
  return { expired, reopened };
}

function meetingLaunch(round, user, { asModerator }) {
  const roomSlug = practiceRoomSlug(round._id);
  let meeting = null;
  try {
    meeting = buildJaasMeetingLaunch({ bookingId: `practice-${round._id}`, user, asMentor: asModerator });
  } catch (err) {
    console.error("[jaas] Không ký được JWT phòng vòng luyện:", err?.message || err);
  }
  return meeting ?? { provider: "jitsi_public", roomName: roomSlug };
}

function assertJoinable(round) {
  if (round.status !== "scheduled") throw httpError(409, "Vòng chưa được đặt lịch hoặc đã kết thúc.");
  if (!isBookingInLiveWindow(round)) {
    throw httpError(403, "Chỉ vào phòng được từ 15 phút trước giờ bắt đầu tới 60 phút sau giờ kết thúc.");
  }
}

function meetingInfo(practice, round) {
  return {
    roundId: String(round._id),
    practiceId: String(practice._id),
    order: round.order,
    name: round.name,
    jobTitle: practice.jobTitle || "",
    date: round.date,
    timeSlot: round.timeSlot,
    durationMinutes: round.durationMinutes,
  };
}

/** Ứng viên vào phòng vòng của mình. */
export async function candidateRoundMeeting(user, practiceId, roundId) {
  const { practice, round } = await loadRoundForCandidate(user._id, practiceId, roundId);
  assertJoinable(round);
  await logRoundEvent(round._id, { type: "joined", actorRole: "candidate", actorId: user._id, actorName: user.name, date: round.date, timeSlot: round.timeSlot });
  return { round: meetingInfo(practice, round), meeting: meetingLaunch(round, { id: user._id, name: user.name, email: user.email, avatar: user.avatar }, { asModerator: false }) };
}

/** Company Moderator vào phòng với vai `company` (moderator phòng, Q19). */
export async function companyRoundMeeting(companyId, user, practiceId, roundId) {
  const { practice, round } = await loadRoundForCompany(companyId, practiceId, roundId);
  assertJoinable(round);
  await logRoundEvent(round._id, { type: "joined", actorRole: "company", actorId: user._id, actorName: user.name, date: round.date, timeSlot: round.timeSlot });
  return { round: meetingInfo(practice, round), meeting: meetingLaunch(round, { id: user._id, name: user.name, email: user.email, avatar: user.avatar }, { asModerator: true }) };
}

function frontendBase() {
  return (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");
}

/** Tạo / tạo lại link khách của vòng; link cũ hết hiệu lực vì hash bị ghi đè. Trả token gốc đúng một lần. */
export async function issueGuestLink(companyId, userId, practiceId, roundId) {
  const { round } = await loadRoundForCompany(companyId, practiceId, roundId);
  if (round.status !== "scheduled") throw httpError(409, "Chỉ tạo link khách cho vòng đã được đặt lịch.");
  const endMs = parseBookingEndMs(round);
  if (!Number.isFinite(endMs)) throw httpError(409, "Giờ hẹn của vòng không hợp lệ.");
  const expiresAt = new Date(endMs + GUEST_LINK_GRACE_MINUTES * 60_000);
  if (expiresAt.getTime() <= Date.now()) throw httpError(409, "Vòng đã kết thúc quá lâu, không tạo link khách được.");
  const token = crypto.randomBytes(32).toString("base64url");
  const issuedAt = new Date();
  const res = await CompanyPracticeRound.updateOne(
    { _id: round._id, status: "scheduled" },
    { $set: { guestLink: { tokenHash: hashToken(token), expiresAt, issuedAt, issuedBy: userId } } },
  );
  if (res.modifiedCount !== 1) throw httpError(409, "Vòng vừa đổi trạng thái. Vui lòng tải lại trang.");
  await logRoundEvent(round._id, { type: "guest_link_issued", actorRole: "company", actorId: userId, actorName: await actorNameOf(userId), date: round.date, timeSlot: round.timeSlot });
  return {
    url: `${frontendBase()}/practice-meeting/guest?token=${encodeURIComponent(token)}`,
    token,
    expiresAt,
    issuedAt,
  };
}

/** Khách (người nội bộ của công ty) vào phòng bằng token. Token sai / hết hạn / đã tạo lại → 403. */
export async function guestRoundMeeting(token, { name } = {}) {
  const raw = String(token ?? "").trim();
  if (!raw || raw.length > 200) throw httpError(403, "Link vào phòng không hợp lệ.");
  const round = await CompanyPracticeRound.findOne({ "guestLink.tokenHash": hashToken(raw) }).lean();
  if (!round) throw httpError(403, "Link vào phòng không hợp lệ hoặc đã được tạo lại.");
  if (!round.guestLink?.expiresAt || new Date(round.guestLink.expiresAt).getTime() <= Date.now()) {
    throw httpError(403, "Link vào phòng đã hết hạn.");
  }
  if (round.status !== "scheduled") throw httpError(403, "Vòng không còn mở phòng.");
  if (!isBookingInLiveWindow(round)) {
    throw httpError(403, "Chỉ vào phòng được từ 15 phút trước giờ bắt đầu tới 60 phút sau giờ kết thúc.");
  }
  const practice = await CompanyPractice.findById(round.practiceId).select("jobTitle").lean();
  const displayName = String(name ?? "").trim().slice(0, 80) || "Người phỏng vấn";
  await logRoundEvent(round._id, { type: "joined", actorRole: "guest", actorName: displayName, date: round.date, timeSlot: round.timeSlot, detail: "Vào bằng link khách" });
  return {
    round: meetingInfo(practice ?? { _id: round.practiceId }, round),
    meeting: meetingLaunch(round, { id: `guest-${round._id}`, name: displayName, email: "" }, { asModerator: true }),
  };
}

// ---------------------------------------------------------------------------
// Nhắc lịch (gọi từ bookingReminderJob, cùng cửa sổ ~1 giờ trước giờ bắt đầu)
// ---------------------------------------------------------------------------

/**
 * Vòng `scheduled` bắt đầu sau 50–70 phút: nhắc ứng viên và Company Moderator. Chống nhắc trùng bằng
 * `reminderSentAt` trên vòng (đặt có điều kiện).
 */
export async function runPracticeRoundReminders({ now = Date.now(), windowMin = 50 * 60_000, windowMax = 70 * 60_000 } = {}) {
  const rounds = await CompanyPracticeRound.find({ status: "scheduled", reminderSentAt: null }).lean();
  let sent = 0;
  for (const round of rounds) {
    const start = parseBookingStartMs(round.date, round.timeSlot);
    if (!Number.isFinite(start)) continue;
    const diff = start - now;
    if (diff < windowMin || diff > windowMax) continue;
    const claim = await CompanyPracticeRound.updateOne({ _id: round._id, reminderSentAt: null }, { $set: { reminderSentAt: new Date(now) } });
    if (claim.modifiedCount !== 1) continue;
    const practice = await CompanyPractice.findById(round.practiceId).lean();
    if (!practice) continue;
    await logRoundEvent(round._id, { type: "reminder_sent", actorRole: "system", date: round.date, timeSlot: round.timeSlot });
    await notifyCompanyPractice("reminder", { practice, round }).catch(() => {});
    sent += 1;
  }
  return { sent };
}

