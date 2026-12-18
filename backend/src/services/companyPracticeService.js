/**
 * Company Interview Practice — phía ứng viên (đơn V4, C-11).
 *
 * CP-05: `POST /api/jobs/:id/practice` { cvId, consent: true } → gói `pending_payment` + các vòng `locked`
 * (tiền từng vòng chia theo LP-09, phí nền tảng `COMPANY_PRACTICE_PLATFORM_FEE_RATE` = 0). Thanh toán ở CP-06.
 *
 * Quy tắc:
 *   - job phải đang mở (cùng `findPublicJob` của JB-08: published, chưa quá hạn, công ty không bị khoá);
 *     `closed` / `hidden` / công ty `suspended` → 404 (Q7, Q20);
 *   - job phải đang bán gói: `practiceProgram.enabled`, có vòng, giá > 0 → nếu không 400;
 *   - mỗi ứng viên 1 gói `pending_payment` / `active` mỗi job (Q14) → 409; index `candidate_job_open_unique`
 *     chặn cả khi 2 request cùng lúc.
 */
import mongoose from "mongoose";
import {
  COMPANY_PRACTICE_CONSENT_SCOPE,
  COMPANY_PRACTICE_CONSENT_VERSION,
  COMPANY_PRACTICE_OPEN_STATUSES,
  CompanyPractice,
} from "../models/CompanyPractice.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { CVDocument } from "../models/CVDocument.js";
import { Company } from "../models/Company.js";
import { COMPANY_PRACTICE_PLATFORM_FEE_RATE } from "./companyPracticeEarningsService.js";
import { findPublicJob, staffedCompanyIds } from "./publicJobsService.js";
import { assertPaidMeetingReady } from "./jaasService.js";
import { planLearningPathMoney } from "../utils/learningPathMoney.js";
import { runInTransaction } from "../helpers/dbHelper.js";
import { httpError } from "../utils/apiErrors.js";
import { isTransferPaymentExpired, resolvePaymentExpiresAt } from "../utils/transferPaymentExpiry.js";
import { notifyCompanyPractice } from "./companyPracticeNotify.js";
import { roundEventDTO } from "./companyPracticeRoundEvents.js";
import { proposalForfeitsIfUnanswered } from "../utils/practiceProposal.js";

export const PRACTICE_STATUS_LABEL = {
  pending_payment: "Chờ thanh toán",
  active: "Đang luyện",
  completed: "Đã hoàn thành",
  cancelled: "Đã huỷ",
};
export const ROUND_STATUS_LABEL = {
  locked: "Chưa mở",
  open: "Chờ xếp lịch",
  proposed: "Chờ xác nhận",
  scheduled: "Đã chốt lịch",
  done: "Đã có kết quả",
  cancelled: "Đã huỷ",
};

function assertId(value, label) {
  if (!mongoose.isValidObjectId(value)) throw httpError(400, `${label} không hợp lệ.`);
}

/** Job đang bán gói: bật, có vòng, giá > 0 (CP-04 kiểm lúc bật; kiểm lại ở đây vì dữ liệu có thể sửa tay). */
export function isPracticeOnSale(job) {
  const p = job?.practiceProgram;
  return Boolean(p?.enabled && Array.isArray(p.rounds) && p.rounds.length > 0 && Number(p.price) > 0);
}

export function roundDTO(round) {
  return {
    id: String(round._id),
    order: round.order,
    name: round.name,
    durationMinutes: round.durationMinutes,
    description: round.description || "",
    status: round.status,
    statusLabel: ROUND_STATUS_LABEL[round.status] ?? round.status,
    date: round.date || "",
    timeSlot: round.timeSlot || "",
    proposedAt: round.proposedAt ?? null,
    proposalNote: round.proposalNote || "",
    /** Lịch đang chờ trả lời: true → tới giờ mà ứng viên chưa trả lời thì vòng bị huỷ, không hoàn tiền (báo trước ≥ 24h);
     *  false → vòng quay về chờ HR xếp lại (A-04). */
    unansweredForfeits: round.status === "proposed" ? proposalForfeitsIfUnanswered(round) : false,
    /** Lịch đang chờ là do công ty dời lịch đã chốt. */
    movedByCompany: round.status === "proposed" && Boolean(round.movedByCompany),
    /** Lần gần nhất ứng viên báo không tham gia (giờ đã xếp + lý do), để HR xếp lại. */
    lastDecline: round.declines?.length ? round.declines[round.declines.length - 1] : null,
    declineCount: round.declines?.length ?? 0,
    /** Các giờ ứng viên đã báo không tham gia — HR không xếp lại đúng giờ đó. */
    declinedSlots: (round.declines ?? []).map((d) => ({ date: d.date, timeSlot: d.timeSlot })),
    /** Lịch sử vòng (cũ → mới) để hai bên và Admin đối chiếu khi có tranh chấp. */
    events: (round.events ?? []).map(roundEventDTO),
    outcome: round.outcome ?? null,
    shareAmount: round.shareAmount,
    hasRubric: Boolean(round.rubricId),
    rubricScores: round.rubricScores ?? [],
    feedback: round.feedback ?? {},
    interviewerName: round.interviewerName || "",
    doneAt: round.doneAt ?? null,
    staleFlaggedAt: round.staleFlaggedAt ?? null,
  };
}

/** Gói phía ứng viên. */
export function candidatePracticeDTO(practice, rounds = [], { company = null } = {}) {
  return {
    id: String(practice._id),
    status: practice.status,
    statusLabel: PRACTICE_STATUS_LABEL[practice.status] ?? practice.status,
    totalAmount: practice.totalAmount,
    paymentRef: practice.paymentRef || "",
    job: {
      id: String(practice.jobPostId),
      title: practice.jobTitle || "",
      company: company ? { id: String(company._id), name: company.name, slug: company.slug } : null,
    },
    cvId: String(practice.cvId),
    consentAt: practice.consent?.at ?? null,
    paidAt: practice.paidAt ?? null,
    completedAt: practice.completedAt ?? null,
    cancelledAt: practice.cancelledAt ?? null,
    cancelReason: practice.cancelReason || "",
    createdAt: practice.createdAt,
    rounds: [...rounds].sort((a, b) => a.order - b.order).map(roundDTO),
  };
}

const DUPLICATE_MESSAGE = "Bạn đang có gói luyện chưa hoàn tất cho tin này.";

/**
 * Ứng viên mua gói luyện của job.
 * @param {string} userId
 * @param {string} jobId
 * @param {{ cvId?: string, consent?: boolean }} body
 */
export async function purchaseCompanyPractice(userId, jobId, body = {}) {
  assertId(jobId, "Mã tin tuyển dụng");
  if (body?.consent !== true) {
    throw httpError(400, "Bạn cần đồng ý chia sẻ tên, email, CV đã chọn và kết quả các vòng với doanh nghiệp để mua gói luyện.");
  }
  const cvId = String(body?.cvId ?? "").trim();
  if (!cvId) throw httpError(400, "Chọn một CV để gửi doanh nghiệp.");
  assertId(cvId, "Mã CV");

  const found = await findPublicJob(jobId);
  if (!found) throw httpError(404, "Không tìm thấy tin tuyển dụng đang mở.");
  const { job, company } = found;
  if (!isPracticeOnSale(job)) throw httpError(400, "Tin này chưa mở bán gói luyện phỏng vấn.");
  if (!(await staffedCompanyIds([job.companyId])).has(String(job.companyId))) {
    throw httpError(409, "Doanh nghiệp đang tạm chưa có người phụ trách nên chưa mở bán gói luyện. Bạn quay lại sau nhé.");
  }
  assertPaidMeetingReady();

  const cv = await CVDocument.findOne({ _id: cvId, userId }).select("_id isValidCv").lean();
  if (!cv) throw httpError(404, "Không tìm thấy CV của bạn.");
  if (cv.isValidCv === false) {
    throw httpError(400, "CV này chưa hợp lệ (không giống một CV). Chọn CV khác hoặc chỉnh sửa trước khi mua gói.");
  }

  if (await CompanyPractice.exists({ candidateId: userId, jobPostId: job._id, status: { $in: COMPANY_PRACTICE_OPEN_STATUSES } })) {
    throw httpError(409, DUPLICATE_MESSAGE);
  }

  // Quyết định 17/12/2026: không thu phí gói luyện, công ty nhận 100% (không đọc `practiceFeeRate` cũ trong DB).
  const feeRate = COMPANY_PRACTICE_PLATFORM_FEE_RATE;
  const roundsSnapshot = [...job.practiceProgram.rounds]
    .sort((a, b) => a.order - b.order)
    .map((r) => ({
      order: r.order,
      name: r.name,
      durationMinutes: r.durationMinutes,
      description: r.description || "",
      rubricId: r.rubricId ?? null,
    }));
  const totalAmount = Math.round(Number(job.practiceProgram.price));
  const money = planLearningPathMoney(totalAmount, roundsSnapshot.length, feeRate);
  const now = new Date();

  let created;
  try {
    created = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const [practice] = await CompanyPractice.create(
        [{
          candidateId: userId,
          companyId: job.companyId,
          jobPostId: job._id,
          cvId: cv._id,
          consent: { given: true, at: now, scope: [...COMPANY_PRACTICE_CONSENT_SCOPE], version: COMPANY_PRACTICE_CONSENT_VERSION },
          jobTitle: job.title,
          roundsSnapshot,
          totalAmount,
          platformFeeRate: feeRate,
          status: "pending_payment",
        }],
        opts,
      );
      try {
        const rounds = await CompanyPracticeRound.insertMany(
          roundsSnapshot.map((r, i) => ({
            practiceId: practice._id,
            candidateId: userId,
            companyId: job.companyId,
            jobPostId: job._id,
            order: r.order,
            name: r.name,
            durationMinutes: r.durationMinutes,
            description: r.description,
            rubricId: r.rubricId,
            status: "locked",
            shareAmount: money[i].shareAmount,
            platformFee: money[i].platformFee,
          })),
          opts,
        );
        return { practice, rounds };
      } catch (err) {
        // Không có transaction (MongoDB standalone): xoá gói vừa tạo để không giữ index Q14.
        if (!session) await CompanyPractice.deleteOne({ _id: practice._id });
        throw err;
      }
    });
  } catch (err) {
    if (err?.code === 11000) throw httpError(409, DUPLICATE_MESSAGE);
    throw err;
  }
  await notifyCompanyPractice("purchased", { practice: created.practice.toObject() }).catch(() => {});
  return candidatePracticeDTO(created.practice.toObject(), created.rounds.map((r) => r.toObject()), { company });
}

/** Gói của chính ứng viên (gói người khác → 404, không lộ id). */
export async function loadPracticeForCandidate(userId, practiceId) {
  assertId(practiceId, "Mã gói luyện");
  const practice = await CompanyPractice.findOne({ _id: practiceId, candidateId: userId }).lean();
  if (!practice) throw httpError(404, "Không tìm thấy gói luyện.");
  return practice;
}

async function withCompany(practices) {
  const companies = await Company.find({ _id: { $in: practices.map((p) => p.companyId) } }).select("name slug").lean();
  return new Map(companies.map((c) => [String(c._id), c]));
}

/** `GET /api/company-practices/me`: mọi gói của ứng viên, mới trước. */
export async function listMyPractices(userId) {
  const practices = await CompanyPractice.find({ candidateId: userId }).sort({ createdAt: -1 }).limit(100).lean();
  const rounds = await CompanyPracticeRound.find({ practiceId: { $in: practices.map((p) => p._id) } }).lean();
  const byPractice = new Map();
  for (const r of rounds) {
    const key = String(r.practiceId);
    if (!byPractice.has(key)) byPractice.set(key, []);
    byPractice.get(key).push(r);
  }
  const companies = await withCompany(practices);
  return practices.map((p) =>
    candidatePracticeDTO(p, byPractice.get(String(p._id)) ?? [], { company: companies.get(String(p.companyId)) ?? null }),
  );
}

/** `GET /api/company-practices/:id`: chi tiết gói (kèm từng vòng và kết quả). */
export async function getMyPractice(userId, practiceId) {
  const practice = await loadPracticeForCandidate(userId, practiceId);
  const [rounds, companies] = await Promise.all([
    CompanyPracticeRound.find({ practiceId: practice._id }).lean(),
    withCompany([practice]),
  ]);
  const pending = practice.status === "pending_payment" ? await livePendingTransfer(practice._id) : null;
  return {
    ...candidatePracticeDTO(practice, rounds, { company: companies.get(String(practice.companyId)) ?? null }),
    // Đề xuất (as): mã CK còn hạn hoặc đã báo chuyển → FE ẩn nút "Bỏ gói", hiện lời nhắc chờ đối soát.
    pendingTransfer: pending
      ? {
          orderRef: pending.providerRef,
          paymentExpiresAt: resolvePaymentExpiresAt(pending)?.toISOString() ?? null,
          submitted: Boolean(pending.providerResponse?.submittedAt),
        }
      : null,
  };
}

/**
 * Giao dịch CK đang chờ có thể còn tiền trên đường về: ứng viên đã bấm "Tôi đã chuyển khoản", hoặc mã còn hạn
 * (màn /checkout không có nút đó, người dùng có thể đã quét QR). Mới nhất trước.
 */
async function livePendingTransfer(practiceId) {
  const Payment = mongoose.model("Payment");
  const pending = await Payment.find({ type: "company_practice", provider: "transfer", referenceId: practiceId, status: "pending" })
    .sort({ createdAt: -1 })
    .lean();
  return pending.find((p) => p.providerResponse?.submittedAt) ?? pending.find((p) => !isTransferPaymentExpired(p)) ?? null;
}

/**
 * `POST /api/company-practices/:id/cancel`: ứng viên bỏ gói **chưa thanh toán** (gói `pending_payment` giữ
 * index Q14 nên không bỏ được thì không mua lại được). Giao dịch CK đang chờ (đã hết hạn) bị huỷ; gói đã trả tiền chỉ Admin huỷ.
 * Mã CK còn hạn hoặc ứng viên đã báo chuyển → 409 (đề xuất as).
 */
export async function cancelUnpaidPractice(userId, practiceId) {
  const practice = await loadPracticeForCandidate(userId, practiceId);
  if (practice.status !== "pending_payment") {
    throw httpError(409, "Chỉ bỏ được gói chưa thanh toán. Gói đã thanh toán cần liên hệ hỗ trợ để huỷ.");
  }
  const Payment = mongoose.model("Payment");
  const paid = await Payment.exists({ type: "company_practice", provider: "transfer", referenceId: practice._id, status: "success" });
  if (paid) throw httpError(409, "Gói đã được ghi nhận thanh toán, đang kích hoạt. Vui lòng tải lại trang.");
  // Đề xuất (as): tiền về sau khi gói đã huỷ thì không khớp được giao dịch nào → chặn tới khi mã hết hạn.
  const live = await livePendingTransfer(practice._id);
  if (live?.providerResponse?.submittedAt) {
    throw httpError(409, "Bạn đã báo chuyển khoản cho gói này. Chờ Admin đối soát; nếu chưa chuyển tiền thật, liên hệ Admin để huỷ.");
  }
  if (live) {
    const until = resolvePaymentExpiresAt(live)?.toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });
    throw httpError(409, `Mã chuyển khoản ${live.providerRef} còn hạn${until ? ` tới ${until}` : ""}. Nếu bạn đã chuyển tiền, chờ hệ thống xác nhận; nếu chưa, bỏ gói sau khi mã hết hạn.`);
  }
  const now = new Date();
  const res = await CompanyPractice.updateOne(
    { _id: practice._id, status: "pending_payment" },
    { $set: { status: "cancelled", cancelledAt: now, cancelReason: "Ứng viên bỏ gói chưa thanh toán." } },
  );
  if (res.modifiedCount !== 1) throw httpError(409, "Gói luyện vừa đổi trạng thái. Vui lòng tải lại trang.");
  await Promise.all([
    CompanyPracticeRound.updateMany({ practiceId: practice._id, status: "locked" }, { $set: { status: "cancelled", cancelledAt: now } }),
    Payment.updateMany(
      { type: "company_practice", provider: "transfer", referenceId: practice._id, status: "pending" },
      { $set: { status: "cancelled", failureReason: "candidate_cancelled" } },
    ),
  ]);
  return getMyPractice(userId, practice._id);
}
