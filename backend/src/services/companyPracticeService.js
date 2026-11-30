/**
 * Company Interview Practice — phía ứng viên (đơn V4, C-11).
 *
 * CP-05: `POST /api/jobs/:id/practice` { cvId, consent: true } → gói `pending_payment` + các vòng `locked`
 * (tiền từng vòng chia theo LP-09 với `Company.practiceFeeRate`). Thanh toán ở CP-06.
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
import { findPublicJob } from "./publicJobsService.js";
import { planLearningPathMoney } from "../utils/learningPathMoney.js";
import { runInTransaction } from "../helpers/dbHelper.js";
import { httpError } from "../utils/apiErrors.js";

export const PRACTICE_STATUS_LABEL = {
  pending_payment: "Chờ thanh toán",
  active: "Đang luyện",
  completed: "Đã hoàn thành",
  cancelled: "Đã huỷ",
};
export const ROUND_STATUS_LABEL = {
  locked: "Chưa mở",
  open: "Đặt lịch được",
  scheduled: "Đã đặt lịch",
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

  const cv = await CVDocument.findOne({ _id: cvId, userId }).select("_id isValidCv").lean();
  if (!cv) throw httpError(404, "Không tìm thấy CV của bạn.");
  if (cv.isValidCv === false) {
    throw httpError(400, "CV này chưa hợp lệ (không giống một CV). Chọn CV khác hoặc chỉnh sửa trước khi mua gói.");
  }

  if (await CompanyPractice.exists({ candidateId: userId, jobPostId: job._id, status: { $in: COMPANY_PRACTICE_OPEN_STATUSES } })) {
    throw httpError(409, DUPLICATE_MESSAGE);
  }

  // `findPublicJob` chỉ chọn field công khai của công ty; phí lấy riêng.
  const feeDoc = await Company.findById(job.companyId).select("practiceFeeRate").lean();
  const feeRate = typeof feeDoc?.practiceFeeRate === "number" ? feeDoc.practiceFeeRate : 0.3;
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
  return candidatePracticeDTO(created.practice.toObject(), created.rounds.map((r) => r.toObject()), { company });
}
