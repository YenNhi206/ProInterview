/**
 * CP-08 (CM-06): Company Moderator xem gói của công ty và ghi kết quả từng vòng.
 *
 *   - `GET   /api/company/practices?status=` · `GET /api/company/practices/:id` (tên, email, CV ứng viên đã đồng ý chia sẻ, Q11)
 *   - `PATCH /api/company/practices/:id/rounds/:rid/outcome` { outcome, interviewerName, feedback, rubricScores[] }
 *   - `POST  /api/company/practices/:id/rounds/:rid/no-show` { party: "company" | "candidate" }
 *
 * Quy tắc (Q8, Q9, Q13):
 *   - chỉ ghi khi vòng `scheduled` và đã tới giờ bắt đầu; ghi có điều kiện `status: scheduled` (hai lần ghi cùng lúc chỉ một lần thắng);
 *   - vòng có rubric (rubric `approved` của job) phải chấm đủ mọi tiêu chí 0–5; tên / shrmKey / trọng số chụp lúc chấm;
 *   - công ty vắng: vòng về `open` để HR xếp lại, không tính; ứng viên vắng: vòng `done`, `not_passed`;
 *   - vòng `done` → ghi có công ty (`tryCreditCompanyForRound`), mở vòng kế (`locked → open`); vòng cuối → gói `completed`.
 * Q17: `flagStalePracticeRounds` (trong `bookingStaleSweepJob`) gắn `staleFlaggedAt` cho vòng quá 48 giờ sau giờ kết thúc
 *   chưa có kết quả, nhắc Company Moderator và báo Admin.
 */
import mongoose from "mongoose";
import { CompanyPractice, COMPANY_PRACTICE_STATUSES } from "../models/CompanyPractice.js";
import { CompanyPracticeRound, COMPANY_PRACTICE_ROUND_OUTCOMES } from "../models/CompanyPracticeRound.js";
import { CompanyRubric } from "../models/CompanyRubric.js";
import { CVDocument } from "../models/CVDocument.js";
import { User } from "../models/User.js";
import { httpError } from "../utils/apiErrors.js";
import { isBookingAtOrPastStart, parseBookingEndMs, parseBookingStartMs } from "../utils/bookingSchedule.js";

/** Chờ sau giờ bắt đầu trước khi công ty ghi ứng viên vắng (03/12/2026: 5 phút như phỏng vấn thật; booking mentor vẫn 15 phút). */
export const CANDIDATE_NO_SHOW_GRACE_MINUTES = 5;
export const CANDIDATE_NO_SHOW_GRACE_MS = CANDIDATE_NO_SHOW_GRACE_MINUTES * 60 * 1000;
import { cvVaultFileUrl } from "../utils/cloudinaryRawFile.js";
import { companyNetFromRound, tryCreditCompanyForRound } from "./companyPracticeEarningsService.js";
import { notifyCompanyPractice } from "./companyPracticeNotify.js";
import { actorNameOf, formatEventTime, joinedCurrentSlot, logRoundEvent } from "./companyPracticeRoundEvents.js";
import { currentGuestLink } from "../utils/practiceGuestLink.js";
import { PRACTICE_STATUS_LABEL, roundDTO } from "./companyPracticeService.js";
import { logger } from "../config/logger.js";
import { scheduleCompetencyRecompute } from "./competencyProfileService.js";

/** Q17: quá 48 giờ sau giờ kết thúc mà chưa có kết quả. */
export const PRACTICE_STALE_HOURS = 48;
const PAGE_MAX = 50;

function assertId(value, label) {
  if (!mongoose.isValidObjectId(value)) throw httpError(400, `${label} không hợp lệ.`);
}

async function loadCompanyPractice(companyId, practiceId) {
  assertId(practiceId, "Mã gói luyện");
  const practice = await CompanyPractice.findOne({ _id: practiceId, companyId }).lean();
  if (!practice) throw httpError(404, "Không tìm thấy gói luyện.");
  return practice;
}

async function loadCompanyRound(companyId, practiceId, roundId) {
  const practice = await loadCompanyPractice(companyId, practiceId);
  assertId(roundId, "Mã vòng");
  const round = await CompanyPracticeRound.findOne({ _id: roundId, practiceId: practice._id }).lean();
  if (!round) throw httpError(404, "Không tìm thấy vòng luyện.");
  return { practice, round };
}

function companyRoundDTO(round) {
  return {
    ...roundDTO(round),
    platformFee: round.platformFee,
    companyNet: companyNetFromRound(round),
    noShowBy: round.noShowBy ?? null,
    companyNoShowCount: round.companyNoShowCount ?? 0,
    guestLinkExpiresAt: round.guestLink?.expiresAt ?? null,
    /** Link khách hiện tại (chỉ trả cho Company Moderator của công ty); null khi chưa có / hết hạn. */
    guestLink: currentGuestLink(round),
    earningsCreditedAt: round.companyEarningsCreditedAt ?? null,
    earningsClearAt: round.earningsClearAt ?? null,
    earningsClearedAt: round.earningsClearedAt ?? null,
  };
}

function companyPracticeDTO(practice, rounds, candidate, { cv = null, rubrics = [] } = {}) {
  const sorted = [...rounds].sort((a, b) => a.order - b.order);
  const rubricById = new Map(rubrics.map((r) => [String(r._id), r]));
  return {
    id: String(practice._id),
    status: practice.status,
    statusLabel: PRACTICE_STATUS_LABEL[practice.status] ?? practice.status,
    jobId: String(practice.jobPostId),
    jobTitle: practice.jobTitle || "",
    totalAmount: practice.totalAmount,
    companyNetTotal: sorted.filter((r) => r.status !== "cancelled").reduce((s, r) => s + companyNetFromRound(r), 0),
    candidate: candidate ? { id: String(candidate._id), name: candidate.name || "", email: candidate.email || "" } : null,
    cv,
    paidAt: practice.paidAt ?? null,
    completedAt: practice.completedAt ?? null,
    cancelledAt: practice.cancelledAt ?? null,
    createdAt: practice.createdAt,
    nextAction: nextActionOf(practice, sorted),
    rounds: sorted.map((r) => {
      const dto = companyRoundDTO(r);
      const rubric = r.rubricId ? rubricById.get(String(r.rubricId)) : null;
      if (rubric) {
        dto.rubric = {
          id: String(rubric._id),
          title: rubric.title,
          criteria: (rubric.criteria ?? []).map((c) => ({ key: String(c._id), name: c.name, shrmKey: c.shrmKey, weight: c.weight, description: c.description || "" })),
        };
      }
      return dto;
    }),
  };
}

function nextActionOf(practice, rounds) {
  if (practice.status !== "active") return null;
  const flagged = rounds.find((r) => r.status === "scheduled" && r.staleFlaggedAt);
  if (flagged) return { type: "record_outcome_overdue", roundId: String(flagged._id) };
  const due = rounds.find((r) => r.status === "scheduled" && isBookingAtOrPastStart(r));
  if (due) return { type: "record_outcome", roundId: String(due._id) };
  const upcoming = rounds.find((r) => r.status === "scheduled");
  if (upcoming) return { type: "upcoming", roundId: String(upcoming._id) };
  const proposed = rounds.find((r) => r.status === "proposed");
  if (proposed) return { type: "waiting_confirm", roundId: String(proposed._id) };
  const open = rounds.find((r) => r.status === "open");
  if (open) return { type: "schedule_round", roundId: String(open._id) };
  return { type: "waiting_candidate" };
}

/** Danh sách gói của công ty; kèm số lượng theo trạng thái cho các tab. */
export async function listCompanyPractices(companyId, query = {}) {
  const status = COMPANY_PRACTICE_STATUSES.includes(query.status) ? query.status : null;
  const filter = { companyId, ...(status ? { status } : { status: { $ne: "cancelled" } }) };
  if (query.jobId && mongoose.isValidObjectId(query.jobId)) filter.jobPostId = query.jobId;
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(PAGE_MAX, Math.max(1, Number(query.limit) || 20));
  const [rows, total, countsAgg] = await Promise.all([
    CompanyPractice.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    CompanyPractice.countDocuments(filter),
    CompanyPractice.aggregate([{ $match: { companyId: new mongoose.Types.ObjectId(String(companyId)) } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const [rounds, users] = await Promise.all([
    CompanyPracticeRound.find({ practiceId: { $in: rows.map((r) => r._id) } }).lean(),
    User.find({ _id: { $in: rows.map((r) => r.candidateId) } }).select("name email").lean(),
  ]);
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const roundsBy = new Map();
  for (const r of rounds) {
    const k = String(r.practiceId);
    if (!roundsBy.has(k)) roundsBy.set(k, []);
    roundsBy.get(k).push(r);
  }
  const counts = Object.fromEntries(COMPANY_PRACTICE_STATUSES.map((s) => [s, 0]));
  for (const c of countsAgg) counts[c._id] = c.n;
  return {
    practices: rows.map((p) => companyPracticeDTO(p, roundsBy.get(String(p._id)) ?? [], userById.get(String(p.candidateId)))),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    counts,
  };
}

/**
 * CV công ty xem trong gói: link tệp gốc và nội dung soạn trên web (CV không có tệp thì chỉ có phần này).
 * Không trả `personalInfo` (số điện thoại, địa chỉ): ứng viên chỉ đồng ý chia sẻ tên, email và CV (Q11).
 */
function companyCvDTO(cvId, cv) {
  const { personalInfo: _contact, ...content } = cv.content ?? {};
  return {
    id: String(cvId),
    title: cv.title || "",
    targetRole: cv.targetRole || "",
    fileName: cv.fileName || "",
    fileUrl: cvVaultFileUrl(cv.fileUrl || ""),
    skills: cv.skills ?? [],
    content,
  };
}

/** Chi tiết gói: ứng viên + CV đã chọn khi mua (Q11) + rubric để chấm. */
export async function getCompanyPractice(companyId, practiceId) {
  const practice = await loadCompanyPractice(companyId, practiceId);
  const [rounds, candidate, cvDoc] = await Promise.all([
    CompanyPracticeRound.find({ practiceId: practice._id }).lean(),
    User.findById(practice.candidateId).select("name email").lean(),
    CVDocument.findById(practice.cvId).select("title fileName fileUrl targetRole skills content").lean(),
  ]);
  const rubricIds = [...new Set(rounds.map((r) => r.rubricId).filter(Boolean).map(String))];
  const rubrics = rubricIds.length ? await CompanyRubric.find({ _id: { $in: rubricIds } }).select("title criteria").lean() : [];
  const source = cvDoc ?? practice.cvSnapshot; // ứng viên đã xóa CV khỏi kho: dùng bản chụp lúc xóa
  const cv = source ? companyCvDTO(practice.cvId, source) : null;
  return companyPracticeDTO(practice, rounds, candidate, { cv, rubrics });
}

// ---------------------------------------------------------------------------
// Ghi kết quả
// ---------------------------------------------------------------------------

function cleanText(v, max) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function cleanList(v, max, each) {
  return Array.isArray(v) ? v.map((x) => cleanText(x, each)).filter(Boolean).slice(0, max) : [];
}

async function validateRubricScores(round, raw) {
  if (!round.rubricId) return [];
  const rubric = await CompanyRubric.findById(round.rubricId).select("criteria").lean();
  const criteria = rubric?.criteria ?? [];
  if (!criteria.length) return [];
  const input = Array.isArray(raw) ? raw : [];
  const byKey = new Map();
  for (const row of input) {
    const key = String(row?.criterionKey ?? "");
    const score = Number(row?.score);
    if (!criteria.some((c) => String(c._id) === key)) throw httpError(400, "Tiêu chí rubric không thuộc vòng này.");
    if (byKey.has(key)) throw httpError(400, "Mỗi tiêu chí chỉ chấm một lần.");
    if (!Number.isFinite(score) || score < 0 || score > 5) throw httpError(400, "Điểm mỗi tiêu chí phải từ 0 đến 5.");
    byKey.set(key, { score, note: cleanText(row?.note, 1000) });
  }
  if (byKey.size !== criteria.length) throw httpError(400, "Chấm đủ mọi tiêu chí của rubric.");
  return criteria.map((c) => ({
    criterionKey: String(c._id),
    criterionName: c.name,
    shrmKey: c.shrmKey,
    weight: c.weight,
    ...byKey.get(String(c._id)),
  }));
}

/**
 * Sau khi vòng `done`: ghi có công ty, mở vòng kế hoặc hoàn thành gói, báo ứng viên.
 * Chạy lại an toàn (mọi bước có điều kiện).
 */
export async function afterRoundDone(practice, round) {
  // CP-10: vòng có kết quả là nguồn tham khảo mới trong hồ sơ năng lực (không đổi mức).
  scheduleCompetencyRecompute(practice.candidateId);
  const credit = await tryCreditCompanyForRound(round._id);
  if (!credit.ok) logger.error("company_practice_round_credit_failed", { roundId: String(round._id), reason: credit.reason });
  const next = await CompanyPracticeRound.findOneAndUpdate(
    { practiceId: practice._id, order: round.order + 1, status: "locked" },
    { $set: { status: "open" } },
    { new: true },
  ).lean();
  if (!next) {
    const remaining = await CompanyPracticeRound.countDocuments({ practiceId: practice._id, status: { $in: ["locked", "open", "proposed", "scheduled"] } });
    if (remaining === 0) {
      await CompanyPractice.updateOne({ _id: practice._id, status: "active" }, { $set: { status: "completed", completedAt: new Date() } });
    }
  }
  return { credit, nextRoundId: next ? String(next._id) : null };
}

export async function recordRoundOutcome(companyId, userId, practiceId, roundId, body = {}) {
  const { practice, round } = await loadCompanyRound(companyId, practiceId, roundId);
  if (practice.status !== "active") throw httpError(409, "Gói luyện không còn hoạt động.");
  if (round.status !== "scheduled") throw httpError(409, "Chỉ ghi kết quả cho vòng đã đặt lịch và chưa có kết quả.");
  if (!isBookingAtOrPastStart(round)) throw httpError(409, "Chưa tới giờ bắt đầu vòng, chưa ghi kết quả được.");

  const outcome = String(body?.outcome ?? "");
  if (!COMPANY_PRACTICE_ROUND_OUTCOMES.includes(outcome)) throw httpError(400, "Chọn kết quả vòng: Đạt hoặc Chưa đạt.");
  const interviewerName = cleanText(body?.interviewerName, 120);
  if (!interviewerName) throw httpError(400, "Nhập tên người phỏng vấn.");
  const summary = cleanText(body?.feedback?.summary, 4000);
  if (summary.length < 10) throw httpError(400, "Nhập nhận xét cho ứng viên (ít nhất 10 ký tự).");
  const feedback = {
    summary,
    strengths: cleanList(body?.feedback?.strengths, 10, 1000),
    improvements: cleanList(body?.feedback?.improvements, 10, 1000),
  };
  const rubricScores = await validateRubricScores(round, body?.rubricScores);

  const now = new Date();
  const updated = await CompanyPracticeRound.findOneAndUpdate(
    { _id: round._id, status: "scheduled" },
    { $set: { status: "done", outcome, interviewerName, feedback, rubricScores, outcomeRecordedBy: userId, doneAt: now, noShowBy: null } },
    { new: true },
  ).lean();
  if (!updated) throw httpError(409, "Vòng vừa đổi trạng thái. Vui lòng tải lại trang.");
  await logRoundEvent(round._id, {
    type: "outcome_recorded", actorRole: "company", actorId: userId, actorName: await actorNameOf(userId),
    date: round.date, timeSlot: round.timeSlot,
    detail: `${outcome === "passed" ? "Đạt" : "Chưa đạt"} · Người phỏng vấn: ${interviewerName}`,
  });
  await afterRoundDone(practice, updated);
  await notifyCompanyPractice("result", { practice, round: updated }).catch(() => {});
  return getCompanyPractice(companyId, practice._id);
}

/**
 * Công ty vắng (Q13, Q17 phương án 1): vòng `scheduled → open`, xoá giờ hẹn và link khách để HR xếp lại.
 * Dùng chung cho Company Moderator và Admin (CP-09b).
 */
export async function reopenRoundAsCompanyNoShow(practice, round, { by = "company", actorId = null, detail = "" } = {}) {
  const now = new Date();
  const updated = await CompanyPracticeRound.findOneAndUpdate(
    { _id: round._id, status: "scheduled" },
    {
      $set: {
        status: "open", date: "", timeSlot: "", scheduledAt: null, staleFlaggedAt: null, reminderSentAt: null,
        guestLink: {}, noShowBy: "company", noShowAt: now,
      },
      $inc: { companyNoShowCount: 1 },
    },
    { new: true },
  ).lean();
  if (!updated) throw httpError(409, "Vòng vừa đổi trạng thái. Vui lòng tải lại trang.");
  await logRoundEvent(round._id, {
    type: "company_no_show", actorRole: by === "admin" ? "admin" : "company", actorId, actorName: await actorNameOf(actorId),
    date: round.date, timeSlot: round.timeSlot, detail,
  });
  await notifyCompanyPractice("company_no_show", { practice, round, by }).catch(() => {});
  return updated;
}

export async function recordRoundNoShow(companyId, userId, practiceId, roundId, body = {}) {
  const { practice, round } = await loadCompanyRound(companyId, practiceId, roundId);
  if (practice.status !== "active") throw httpError(409, "Gói luyện không còn hoạt động.");
  if (round.status !== "scheduled") throw httpError(409, "Chỉ ghi vắng mặt cho vòng đã đặt lịch và chưa có kết quả.");
  const party = String(body?.party ?? "");
  if (party === "company") {
    // Trước giờ bắt đầu thì chưa phải "vắng": công ty không tham gia được thì dời lịch (POST .../schedule).
    if (!isBookingAtOrPastStart(round)) {
      throw httpError(409, "Chưa tới giờ bắt đầu vòng. Công ty bận thì dùng \"Dời lịch\" để chọn giờ khác.");
    }
    // Người của công ty (HR hoặc khách) đã vào phòng đúng giờ hẹn này thì không phải "công ty vắng".
    const companyJoin = joinedCurrentSlot(round, ["company", "guest"]);
    if (companyJoin) {
      throw httpError(409, `Người của công ty (${companyJoin.actorName || "HR"}) đã vào phòng lúc ${formatEventTime(companyJoin.at)}, không ghi công ty vắng được.`);
    }
    await reopenRoundAsCompanyNoShow(practice, round, { by: "company", actorId: userId });
    return getCompanyPractice(companyId, practice._id);
  }
  if (party !== "candidate") throw httpError(400, "Chọn bên vắng mặt: công ty hoặc ứng viên.");
  // Ứng viên đã vào phòng đúng giờ hẹn này → không ghi vắng được (chặn công ty ghi đại).
  const candidateJoin = joinedCurrentSlot(round, ["candidate"]);
  if (candidateJoin) {
    throw httpError(409, `Ứng viên đã vào phòng lúc ${formatEventTime(candidateJoin.at)}, không ghi ứng viên vắng được. Có tranh chấp thì liên hệ Admin.`);
  }
  if (!isBookingAtOrPastStart(round)) throw httpError(409, "Chưa tới giờ bắt đầu vòng, chưa ghi ứng viên vắng được.");
  // Ứng viên vắng = vòng không đạt và công ty vẫn được ghi tiền, nên chờ như booking mentor (15 phút sau giờ bắt đầu,
  // `processBookingNoShow`): trước đây công ty ghi được ngay lúc tới giờ, ứng viên vào trễ vài phút là mất vòng.
  const startMs = parseBookingStartMs(round.date, round.timeSlot);
  if (Number.isFinite(startMs) && Date.now() < startMs + CANDIDATE_NO_SHOW_GRACE_MS) {
    throw httpError(409, `Chỉ ghi ứng viên vắng sau khi vòng đã bắt đầu tối thiểu ${CANDIDATE_NO_SHOW_GRACE_MINUTES} phút.`);
  }
  const now = new Date();
  const updated = await CompanyPracticeRound.findOneAndUpdate(
    { _id: round._id, status: "scheduled" },
    {
      $set: {
        status: "done", outcome: "not_passed", noShowBy: "candidate", noShowAt: now, doneAt: now, outcomeRecordedBy: userId,
        feedback: { summary: "Ứng viên không tham gia vòng phỏng vấn.", strengths: [], improvements: [] },
      },
    },
    { new: true },
  ).lean();
  if (!updated) throw httpError(409, "Vòng vừa đổi trạng thái. Vui lòng tải lại trang.");
  await logRoundEvent(round._id, {
    type: "candidate_no_show", actorRole: "company", actorId: userId, actorName: await actorNameOf(userId),
    date: round.date, timeSlot: round.timeSlot, detail: "Ứng viên chưa vào phòng",
  });
  await afterRoundDone(practice, updated);
  await notifyCompanyPractice("result", { practice, round: updated }).catch(() => {});
  return getCompanyPractice(companyId, practice._id);
}

// ---------------------------------------------------------------------------
// Q17: gắn cờ vòng quá hạn
// ---------------------------------------------------------------------------

/** Vòng `scheduled` quá 48 giờ sau giờ kết thúc mà chưa có kết quả → `staleFlaggedAt`, nhắc công ty, báo Admin. */
export async function flagStalePracticeRounds(now = new Date()) {
  const rows = await CompanyPracticeRound.find({ status: "scheduled", staleFlaggedAt: null }).lean();
  let flagged = 0;
  for (const round of rows) {
    const endMs = parseBookingEndMs(round);
    if (!Number.isFinite(endMs) || now.getTime() < endMs + PRACTICE_STALE_HOURS * 3_600_000) continue;
    const res = await CompanyPracticeRound.updateOne({ _id: round._id, status: "scheduled", staleFlaggedAt: null }, { $set: { staleFlaggedAt: now } });
    if (res.modifiedCount !== 1) continue;
    flagged += 1;
    await logRoundEvent(round._id, { type: "flagged", actorRole: "system", date: round.date, timeSlot: round.timeSlot, at: now });
    const practice = await CompanyPractice.findById(round.practiceId).lean();
    if (practice) await notifyCompanyPractice("flagged", { practice, round }).catch(() => {});
  }
  return { flagged };
}

