/**
 * Tiền của công ty từ gói luyện (đơn V4, CM-06).
 *
 * CP-08: `tryCreditCompanyForRound` ghi `shareAmount − platformFee` của vòng `done` vào `Company.finance.clearingBalance`.
 *   Khác `tryCreditMentorForCompletedBooking`: kiểm số bản ghi đã sửa ở **cả** bước đánh dấu vòng lẫn bước cộng
 *   số dư; không cộng được thì hoàn tác đánh dấu (không transaction) để lần sau thử lại, không mất tiền im lặng.
 * CP-09a: `releaseEligibleCompanyEarnings` chuyển clearing → available sau PRACTICE_EARNINGS_HOLD_DAYS.
 */
import mongoose from "mongoose";
import { Company } from "../models/Company.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { runInTransaction, supportsTransactions } from "../helpers/dbHelper.js";
import { logger } from "../config/logger.js";

/**
 * Quyết định nhóm 17/12/2026 (thay Q6): nền tảng không thu phí gói luyện công ty, công ty nhận 100% giá gói.
 * Phí booking / lộ trình mentor giữ nguyên. Gói mua trước ngày này giữ `platformFee` đã chụp lúc mua.
 */
export const COMPANY_PRACTICE_PLATFORM_FEE_RATE = 0;

/** Q5: tiền vòng ở trạng thái clearing 3 ngày rồi mới rút được. */
export const PRACTICE_EARNINGS_HOLD_DAYS = 3;

export function practiceClearAt(from) {
  return new Date(new Date(from || Date.now()).getTime() + PRACTICE_EARNINGS_HOLD_DAYS * 86_400_000);
}

/** Phần công ty nhận của một vòng (VND, ≥ 0). */
export function companyNetFromRound(round) {
  const share = Math.round(Number(round?.shareAmount ?? 0));
  const fee = Math.round(Number(round?.platformFee ?? 0));
  if (!Number.isFinite(share) || !Number.isFinite(fee)) return 0;
  return Math.max(0, share - fee);
}

/**
 * Ghi có cho công ty khi vòng `done`. Idempotent theo `companyEarningsCreditedAt`.
 * @returns {Promise<{ ok: boolean, credited?: number, skipped?: boolean, reason?: string }>}
 */
export async function tryCreditCompanyForRound(roundId) {
  if (!mongoose.isValidObjectId(roundId)) return { ok: false, reason: "invalid_id" };
  const round = await CompanyPracticeRound.findById(roundId)
    .select("companyId status shareAmount platformFee doneAt companyEarningsCreditedAt")
    .lean();
  if (!round || round.status !== "done") return { ok: true, skipped: true, reason: "not_done" };
  if (round.companyEarningsCreditedAt) return { ok: true, skipped: true, reason: "already" };
  const net = companyNetFromRound(round);
  const now = new Date();
  const mark = { companyEarningsCreditedAt: now, earningsClearAt: practiceClearAt(round.doneAt ?? now), earningsNetAmount: net };
  const markFilter = { _id: round._id, status: "done", companyEarningsCreditedAt: { $in: [null, undefined] } };

  if (net <= 0) {
    await CompanyPracticeRound.updateOne(markFilter, { $set: mark });
    return { ok: true, skipped: true, reason: "zero_net" };
  }

  let credited = false;
  try {
    await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const marked = await CompanyPracticeRound.updateOne(markFilter, { $set: mark }, opts);
      if (marked.modifiedCount !== 1) return; // lượt khác đã ghi
      const inc = await Company.updateOne(
        { _id: round.companyId },
        { $inc: { "finance.clearingBalance": net, "finance.totalEarned": net } },
        opts,
      );
      if (inc.modifiedCount !== 1) {
        if (!session) {
          // Không transaction: trả lại đánh dấu để không mất tiền âm thầm.
          await CompanyPracticeRound.updateOne({ _id: round._id, companyEarningsCreditedAt: now }, { $unset: { companyEarningsCreditedAt: "", earningsClearAt: "", earningsNetAmount: "" } });
        }
        throw new Error("company_not_found");
      }
      credited = true;
    });
  } catch (err) {
    logger.error("company_practice_credit_failed", { roundId: String(round._id), companyId: String(round.companyId), net, error: err?.message });
    return { ok: false, reason: err?.message || "credit_failed" };
  }
  return credited ? { ok: true, credited: net } : { ok: true, skipped: true, reason: "race" };
}

/**
 * CP-09a: vòng đã ghi có và quá hạn clearing (`earningsClearAt <= now`, chưa `earningsClearedAt`) →
 * chuyển `clearingBalance` sang `availableBalance` của công ty. Claim từng vòng trước khi cộng; an toàn khi chạy chồng.
 */
export async function releaseEligibleCompanyEarnings(now = new Date()) {
  const rows = await CompanyPracticeRound.find({
    companyEarningsCreditedAt: { $ne: null },
    earningsClearAt: { $lte: now },
    earningsClearedAt: { $in: [null, undefined] },
    earningsNetAmount: { $gt: 0 },
  })
    .select("companyId earningsNetAmount")
    .lean();
  const txSupported = await supportsTransactions();
  let released = 0;
  let failed = 0;
  for (const row of rows) {
    const net = Math.round(Number(row.earningsNetAmount) || 0);
    const run = async (session) => {
      const opts = session ? { session } : {};
      const claim = await CompanyPracticeRound.updateOne(
        { _id: row._id, earningsClearedAt: { $in: [null, undefined] } },
        { $set: { earningsClearedAt: now }, $unset: { earningsClearFailedAt: "" } },
        opts,
      );
      if (claim.modifiedCount !== 1) return false;
      const moved = await Company.updateOne(
        { _id: row.companyId, "finance.clearingBalance": { $gte: net } },
        { $inc: { "finance.clearingBalance": -net, "finance.availableBalance": net } },
        opts,
      );
      if (moved.modifiedCount !== 1) {
        if (!session) {
          await CompanyPracticeRound.updateOne({ _id: row._id, earningsClearedAt: now }, { $set: { earningsClearedAt: null, earningsClearFailedAt: now } });
        }
        throw new Error("release_failed");
      }
      return true;
    };
    try {
      const ok = txSupported ? await runInTransaction(run) : await run(null);
      if (ok) released += 1;
    } catch (err) {
      failed += 1;
      if (txSupported) {
        await CompanyPracticeRound.updateOne({ _id: row._id }, { $set: { earningsClearFailedAt: now } }).catch(() => {});
      }
      logger.error("company_practice_clearance_failed", { roundId: String(row._id), companyId: String(row.companyId), net, error: err?.message });
    }
  }
  return { released, failed };
}
