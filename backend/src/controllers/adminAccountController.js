import mongoose from "mongoose";
import { Payment } from "../models/index.js";
import { getAccountImpact, closeAccount } from "../services/accountClosureService.js";
import { createMentorPayout, transitionPayout } from "../services/payoutService.js";
import { releaseEligibleEarnings, reconcileMentorClearingBalances } from "../services/mentorEarningsService.js";
import { releaseEligibleCompanyEarnings } from "../services/companyPracticeEarningsService.js";
import { refundHeldReceipt, decorateHeldPayments } from "../services/heldPaymentService.js";

export const AdminAccountController = {
  impact: async (req, res) => res.json({ success: true, impact: await getAccountImpact(req.params.id) }),
  close: async (req, res) => {
    if (String(req.body?.confirmUserId) !== req.params.id || String(req.body?.reason || "").trim().length < 3)
      return res.status(400).json({ success: false, error: "Cần xác nhận đúng tài khoản và nhập lý do đóng." });
    const result = await closeAccount(req.params.id, { closedBy: req.userId });
    // Lý do chỉ lưu ở nhật ký thao tác: tài khoản đã ẩn danh nên không gắn lên User.
    if (result.ok) res.locals.auditSummary = `Đóng tài khoản vĩnh viễn. Lý do: ${String(req.body.reason).trim().slice(0, 500)}`;
    res.status(result.status || 200).json({ ...result, success: result.ok });
  },
  payout: async (req, res) => res.status(201).json({ success: true,
    payout: await createMentorPayout(req.params.id, req.body?.amount, { adminId: req.userId, reason: req.body?.reason }) }),
  approve: async (req, res) => res.json({ success: true, payout: await transitionPayout(req.params.id, "approve", req.userId, req.body) }),
  reject: async (req, res) => res.json({ success: true, payout: await transitionPayout(req.params.id, "reject", req.userId, req.body) }),
  paid: async (req, res) => res.json({ success: true, payout: await transitionPayout(req.params.id, "paid", req.userId, req.body) }),
  reconciliation: async (req, res) => res.json({ success: true, report: await reconcileMentorClearingBalances() }),
  release: async (req, res) => {
    // Giống job `earningsClearanceJob`: giải phóng cả tiền cố vấn lẫn tiền gói luyện của công ty.
    const mentor = await releaseEligibleEarnings();
    const company = await releaseEligibleCompanyEarnings();
    const result = {
      ok: true,
      releasedCount: mentor.releasedCount + company.released,
      heldCount: mentor.heldCount,
      failedCount: mentor.failedCount + company.failed,
    };
    res.locals.auditSummary = result.releasedCount > 0
      ? `Đã giải ngân ${result.releasedCount} khoản${result.heldCount ? `, giữ lại ${result.heldCount} khoản` : ""}.`
      : `Không có khoản nào đến hạn giải ngân${result.heldCount ? ` (${result.heldCount} khoản đang bị giữ)` : ""}.`;
    res.json({ success: true, result });
  },
  held: async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const filter = { status: "held_inactive_account" };
    const [payments, total] = await Promise.all([
      Payment.find(filter).sort({ heldAt: -1, _id: -1 }).skip((page - 1) * 25).limit(25).populate("userId", "name email").lean(),
      Payment.countDocuments(filter),
    ]);
    res.json({ success: true, payments: await decorateHeldPayments(payments), pagination: { page, total, totalPages: Math.max(1, Math.ceil(total / 25)) } });
  },
  refundHeld: async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({ success: false, error: "Mã giao dịch không hợp lệ." });
    const transferRef = String(req.body?.transferRef || "").trim().slice(0, 500);
    const reason = String(req.body?.reason || "").trim().slice(0, 2000);
    if (transferRef.length < 3 || reason.length < 3) return res.status(400).json({ success: false, error: "Cần mã chuyển khoản hoàn và lý do đối soát." });
    const result = await refundHeldReceipt(req.params.id, { amount: Number(req.body?.amount), transferRef, reason, adminId: req.userId });
    if (!result.ok) return res.status(result.status).json({ success: false, error: result.error });
    res.locals.auditSummary = `Hoàn ${result.refundedAmount}đ tiền tạm giữ (${result.payments.length} khoản).`;
    res.json({ success: true, payment: result.payments[0], payments: result.payments, refundedAmount: result.refundedAmount });
  },
};
