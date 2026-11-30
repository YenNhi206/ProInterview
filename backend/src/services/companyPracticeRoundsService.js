/**
 * CP-07 (C-11): đặt lịch và vào phòng các vòng luyện công ty. Không tạo Booking (quyết định F1).
 *
 * Ứng viên:
 *   - `GET  /api/company-practices/:id/rounds/:rid/slots?days=` khung giờ còn trống của vòng đang mở;
 *   - `POST /api/company-practices/:id/rounds/:rid/schedule` { date, timeSlot } → vòng `open → scheduled`.
 *     Vòng mở tuần tự (Q8): vòng sau chỉ `open` khi vòng trước có kết quả (CP-08), nên vòng `locked` không đặt được.
 *     Khung giờ phải nằm trong lịch công ty mở (công ty chưa khai báo lịch → không giờ nào mở), cách hiện tại
 *     ≥ PRACTICE_MIN_LEAD_MINUTES, không trùng lịch khác của ứng viên (Booking + vòng khác, CP-03) và chưa có
 *     ứng viên khác đặt (index `slot_scheduled_unique`).
 *   - `GET /api/company-practices/:id/rounds/:rid/meeting` → phòng JaaS theo id vòng.
 * Company Moderator (Q19): vào phòng với vai `company` (moderator phòng), tạo / tạo lại link khách cho người
 *   nội bộ; link có token ký theo vòng (chỉ lưu hash), hết hạn 2 giờ sau giờ kết thúc; tạo lại thì link cũ hết hiệu lực.
 * Khách: `GET /api/company-practices/guest-meeting?token=` (không cần đăng nhập) → JWT JaaS chỉ cho đúng phòng
 *   của vòng (SEC-01: claim `room` = tên phòng).
 */
import crypto from "crypto";
import mongoose from "mongoose";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { JobPost } from "../models/JobPost.js";
import { httpError } from "../utils/apiErrors.js";
import { scheduleSlotClosedReason, getScheduleSlotsForDate, hasExplicitSchedule } from "../utils/availability.js";
import { isBookingInLiveWindow, isBookingSlotInFuture, parseBookingEndMs, parseBookingStartMs } from "../utils/bookingSchedule.js";
import { candidateConflictMessage, findCandidateBookingConflict } from "./bookingConflictService.js";
import { buildJaasMeetingLaunch, proInterviewJaasRoomSlug } from "./jaasService.js";
import { loadPracticeForCandidate, roundDTO } from "./companyPracticeService.js";
import { notifyCompanyPractice } from "./companyPracticeNotify.js";

/** Đặt trước ít nhất 60 phút để công ty kịp chuẩn bị. */
export const PRACTICE_MIN_LEAD_MINUTES = 60;
/** Link khách hết hạn sau giờ kết thúc vòng (Q19). */
export const GUEST_LINK_GRACE_MINUTES = 120;
const MAX_SLOT_DAYS = 60;
const COMPANY_OWNER = { openWhenUndeclared: false, owner: "công ty" };

const hashToken = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex");

function assertId(value, label) {
  if (!mongoose.isValidObjectId(value)) throw httpError(400, `${label} không hợp lệ.`);
}

function formatDate(d) {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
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

async function programOf(jobPostId) {
  const job = await JobPost.findById(jobPostId).select("practiceProgram status").lean();
  return job?.practiceProgram ?? {};
}

/**
 * Khung giờ còn trống của vòng trong `days` ngày tới: theo lịch công ty, trừ giờ đã có ứng viên khác đặt,
 * giờ quá gần (< PRACTICE_MIN_LEAD_MINUTES). Không lọc trùng lịch riêng của ứng viên (kiểm lúc đặt).
 */
export async function listRoundSlots(userId, practiceId, roundId, { days = 14, now = new Date() } = {}) {
  const { practice, round } = await loadRoundForCandidate(userId, practiceId, roundId);
  if (practice.status !== "active" || round.status !== "open") return { roundId: String(round._id), days: [] };
  const program = await programOf(practice.jobPostId);
  if (!hasExplicitSchedule(program)) return { roundId: String(round._id), days: [] };
  const span = Math.min(MAX_SLOT_DAYS, Math.max(1, Number(days) || 14));
  const dates = [];
  for (let i = 0; i < span; i += 1) dates.push(formatDate(new Date(now.getTime() + i * 86_400_000)));
  const taken = await CompanyPracticeRound.find({ jobPostId: practice.jobPostId, status: "scheduled", date: { $in: dates } })
    .select("date timeSlot")
    .lean();
  const takenSet = new Set(taken.map((t) => `${t.date} ${t.timeSlot}`));
  const minStart = now.getTime() + PRACTICE_MIN_LEAD_MINUTES * 60_000;
  const out = [];
  for (const date of dates) {
    const slots = (getScheduleSlotsForDate(program, date) ?? [])
      .filter((t) => !takenSet.has(`${date} ${t}`))
      .filter((t) => parseBookingStartMs(date, t) >= minStart)
      .sort();
    if (slots.length) out.push({ date, slots });
  }
  return { roundId: String(round._id), durationMinutes: round.durationMinutes, days: out };
}

/** Ứng viên đặt lịch vòng đang mở. */
export async function scheduleRound(userId, practiceId, roundId, body = {}) {
  const { practice, round } = await loadRoundForCandidate(userId, practiceId, roundId);
  if (practice.status !== "active") throw httpError(409, "Gói luyện chưa được kích hoạt hoặc đã kết thúc.");
  if (round.status === "locked") throw httpError(409, "Vòng này chưa mở. Hoàn thành vòng trước để đặt lịch.");
  if (round.status !== "open") throw httpError(409, "Vòng này đã được đặt lịch hoặc đã kết thúc.");

  const date = String(body?.date ?? "").trim();
  const timeSlot = String(body?.timeSlot ?? "").trim();
  if (!date || !/^\d{2}\/\d{2}\/\d{4}$/.test(date)) throw httpError(400, "Chọn ngày (dd/mm/yyyy).");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(timeSlot)) throw httpError(400, "Chọn giờ (HH:mm).");
  if (!isBookingSlotInFuture(date, timeSlot, Date.now() + PRACTICE_MIN_LEAD_MINUTES * 60_000)) {
    throw httpError(400, `Chọn giờ bắt đầu cách hiện tại ít nhất ${PRACTICE_MIN_LEAD_MINUTES} phút.`);
  }

  const program = await programOf(practice.jobPostId);
  const closed = scheduleSlotClosedReason(program, date, timeSlot, COMPANY_OWNER);
  if (closed) throw httpError(400, closed);

  const conflict = await findCandidateBookingConflict(userId, {
    date, timeSlot, durationMinutes: round.durationMinutes, excludeRoundId: round._id,
  });
  if (conflict) throw httpError(409, candidateConflictMessage(conflict));

  let updated;
  try {
    updated = await CompanyPracticeRound.findOneAndUpdate(
      { _id: round._id, status: "open" },
      { $set: { status: "scheduled", date, timeSlot, scheduledAt: new Date(), staleFlaggedAt: null } },
      { new: true },
    ).lean();
  } catch (err) {
    if (err?.code === 11000) throw httpError(409, "Khung giờ này vừa có ứng viên khác đặt. Vui lòng chọn giờ khác.");
    throw err;
  }
  if (!updated) throw httpError(409, "Vòng vừa đổi trạng thái. Vui lòng tải lại trang.");
  await notifyCompanyPractice("scheduled", { practice, round: updated }).catch(() => {});
  return roundDTO(updated);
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
  return { round: meetingInfo(practice, round), meeting: meetingLaunch(round, { id: user._id, name: user.name, email: user.email, avatar: user.avatar }, { asModerator: false }) };
}

/** Company Moderator vào phòng với vai `company` (moderator phòng, Q19). */
export async function companyRoundMeeting(companyId, user, practiceId, roundId) {
  const { practice, round } = await loadRoundForCompany(companyId, practiceId, roundId);
  assertJoinable(round);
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
    await notifyCompanyPractice("reminder", { practice, round }).catch(() => {});
    sent += 1;
  }
  return { sent };
}

