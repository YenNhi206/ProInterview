/**
 * CP-09a (CM-06, A-06): công ty rút tiền gói luyện.
 *
 *   - `GET /api/company/practice-finance`: số dư (`Company.finance`), tài khoản nhận, lịch sử rút, các vòng đã ghi có.
 *   - `PUT /api/company/practice-finance/payout-account` { bankName, accountNumber, accountName }
 *   - `POST /api/company/practice-finance/payouts` { amount } → PayoutRequest `pending` có `companyId`
 *     (trừ `availableBalance`, cộng `pendingBalance`); Admin duyệt / chi / từ chối bằng `transitionPayout`
 *     như payout mentor (`/api/admin/payouts/:id/*`). Từ chối thì trả lại số dư khả dụng.
 */
import mongoose from "mongoose";
import { Company } from "../models/Company.js";
import { PayoutRequest } from "../models/PayoutRequest.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { runInTransaction } from "../helpers/dbHelper.js";
import { httpError } from "../utils/apiErrors.js";
import { notifyCompanyPractice } from "./companyPracticeNotify.js";
import { PRACTICE_EARNINGS_HOLD_DAYS, COMPANY_PRACTICE_PLATFORM_FEE_RATE } from "./companyPracticeEarningsService.js";

/** Rút tối thiểu 100.000đ (giống mentor). */
export const COMPANY_PAYOUT_MIN = 100_000;

function payoutDTO(p) {
  return {
    id: String(p._id),
    amount: p.amount,
    status: p.status,
    payoutAccount: p.payoutAccount,
    requestedAt: p.requestedAt ?? p.createdAt,
    reviewedAt: p.reviewedAt ?? null,
    paidAt: p.paidAt ?? null,
    transferRef: p.transferRef || "",
    rejectReason: p.rejectReason || "",
  };
}

export async function getCompanyPracticeFinance(companyId) {
  const [company, payouts, rounds] = await Promise.all([
    Company.findById(companyId).select("name payoutAccount finance").lean(),
    PayoutRequest.find({ companyId }).sort({ createdAt: -1 }).limit(50).lean(),
    CompanyPracticeRound.find({ companyId, companyEarningsCreditedAt: { $ne: null } })
      .sort({ companyEarningsCreditedAt: -1 })
      .limit(50)
      .select("practiceId order name shareAmount platformFee earningsNetAmount companyEarningsCreditedAt earningsClearAt earningsClearedAt")
      .lean(),
  ]);
  if (!company) throw httpError(404, "Không tìm thấy công ty.");
  const f = company.finance ?? {};
  return {
    practiceFeeRate: COMPANY_PRACTICE_PLATFORM_FEE_RATE,
    holdDays: PRACTICE_EARNINGS_HOLD_DAYS,
    minPayout: COMPANY_PAYOUT_MIN,
    balances: {
      availableBalance: f.availableBalance ?? 0,
      clearingBalance: f.clearingBalance ?? 0,
      pendingBalance: f.pendingBalance ?? 0,
      totalEarned: f.totalEarned ?? 0,
    },
    payoutAccount: {
      bankName: company.payoutAccount?.bankName ?? "",
      accountNumber: company.payoutAccount?.accountNumber ?? "",
      accountName: company.payoutAccount?.accountName ?? "",
    },
    payouts: payouts.map(payoutDTO),
    earnings: rounds.map((r) => ({
      roundId: String(r._id),
      practiceId: String(r.practiceId),
      order: r.order,
      name: r.name,
      shareAmount: r.shareAmount,
      platformFee: r.platformFee,
      net: r.earningsNetAmount ?? 0,
      creditedAt: r.companyEarningsCreditedAt,
      clearAt: r.earningsClearAt ?? null,
      clearedAt: r.earningsClearedAt ?? null,
    })),
  };
}

export async function updateCompanyPayoutAccount(companyId, body = {}) {
  const bankName = String(body?.bankName ?? "").trim().slice(0, 120);
  const accountNumber = String(body?.accountNumber ?? "").replace(/\s+/g, "").slice(0, 40);
  const accountName = String(body?.accountName ?? "").trim().toUpperCase().slice(0, 120);
  if (!bankName || !accountName) throw httpError(400, "Nhập đủ ngân hàng và tên chủ tài khoản.");
  if (!/^\d{6,20}$/.test(accountNumber)) throw httpError(400, "Số tài khoản phải gồm 6–20 chữ số.");
  await Company.updateOne({ _id: companyId }, { $set: { payoutAccount: { bankName, accountNumber, accountName } } });
  return getCompanyPracticeFinance(companyId);
}

/** Công ty gửi yêu cầu rút: trừ khả dụng, cộng chờ rút trong một transaction (không có thì hoàn tác tay). */
export async function requestCompanyPayout(companyId, userId, body = {}) {
  const amount = Number(body?.amount);
  if (!Number.isSafeInteger(amount) || amount < COMPANY_PAYOUT_MIN) {
    throw httpError(400, `Số tiền rút tối thiểu ${COMPANY_PAYOUT_MIN.toLocaleString("vi-VN")}đ (số nguyên).`);
  }
  const company = await Company.findById(companyId).select("payoutAccount status").lean();
  if (!company) throw httpError(404, "Không tìm thấy công ty.");
  const account = company.payoutAccount;
  if (!account?.bankName || !account?.accountNumber || !account?.accountName) {
    throw httpError(400, "Khai báo tài khoản nhận tiền trước khi rút.");
  }
  const id = new mongoose.Types.ObjectId();
  const payout = await runInTransaction(async (session) => {
    const opts = session ? { session } : {};
    const debited = await Company.updateOne(
      { _id: companyId, "finance.availableBalance": { $gte: amount } },
      { $inc: { "finance.availableBalance": -amount, "finance.pendingBalance": amount } },
      opts,
    );
    if (!debited.modifiedCount) throw httpError(409, "Số dư khả dụng không đủ.");
    try {
      const [row] = await PayoutRequest.create(
        [{ _id: id, companyId, requestedBy: userId, amount, payoutAccount: { bankName: account.bankName, accountNumber: account.accountNumber, accountName: account.accountName } }],
        opts,
      );
      return row;
    } catch (err) {
      if (!session) await Company.updateOne({ _id: companyId }, { $inc: { "finance.availableBalance": amount, "finance.pendingBalance": -amount } });
      throw err;
    }
  });
  await notifyCompanyPractice("payout_requested", { companyId, payout }).catch(() => {});
  return payoutDTO(payout.toObject ? payout.toObject() : payout);
}
