import mongoose from "mongoose";
import { Mentor } from "../models/Mentor.js";
import { PayoutRequest } from "../models/PayoutRequest.js";
import { Company } from "../models/Company.js";
import { notifyCompanyPractice } from "./companyPracticeNotify.js";
import { runInTransaction } from "../helpers/dbHelper.js";
import { deliverNotification } from "./notificationDeliveryService.js";

function fail(message, status = 409) { throw Object.assign(new Error(message), { statusCode: status }); }
const WALLET_MISMATCH = "Số dư chờ rút không khớp. Cần đối soát trước khi xử lý.";
export async function createMentorPayout(mentorId, amount, { adminId, reason = "" } = {}) {
  if (!mongoose.isObjectIdOrHexString(mentorId)) fail("Mã mentor không hợp lệ.", 400);
  amount = Number(amount);
  if (!Number.isSafeInteger(amount) || amount < (adminId ? 1 : 100000)) fail("Số tiền rút không hợp lệ.", 400);
  if (adminId && String(reason).trim().length < 3) fail("Cần ghi lý do giải ngân thay mentor.", 400);
  const mentor = await Mentor.findById(mentorId).lean();
  if (!mentor || mentor.status === "closed") fail("Hồ sơ mentor không còn khả dụng.", 404);
  const account = mentor.finance?.bankAccount;
  if (!account?.bankName || !account?.accountNumber || !account?.accountName) fail("Mentor chưa có tài khoản ngân hàng nhận tiền hợp lệ.", 400);
  const id = new mongoose.Types.ObjectId();
  return runInTransaction(async (session) => {
    const debited = await Mentor.updateOne({ _id: mentorId, status: { $ne: "closed" }, "finance.availableBalance": { $gte: amount } },
      { $inc: { "finance.availableBalance": -amount, "finance.pendingBalance": amount } }, { session });
    if (!debited.modifiedCount) fail("Số dư khả dụng không đủ.");
    try {
      const [payout] = await PayoutRequest.create([{ _id: id, mentorId, amount, payoutAccount: account,
        ...(adminId ? { createdByAdmin: adminId, adminReason: String(reason).trim().slice(0, 2000) } : {}) }], { session });
      return payout;
    } catch (error) {
      if (!session) await Mentor.updateOne({ _id: mentorId }, { $inc: { "finance.availableBalance": amount, "finance.pendingBalance": -amount } });
      throw error;
    }
  });
}

export async function transitionPayout(id, action, adminId, body = {}) {
  const payout = await transitionPayoutInner(id, action, adminId, body);
  if (payout?.companyId && action !== "approve") {
    await notifyCompanyPractice(action === "paid" ? "payout_paid" : "payout_rejected", {
      companyId: payout.companyId, payout, note: String(body.reason || ""),
    }).catch(() => {});
  }
  if (payout?.mentorId) await notifyMentorPayout(payout, action).catch(() => {});
  return payout;
}

/** Báo cố vấn khi yêu cầu rút tiền được duyệt, đã chi hoặc bị từ chối (tắt được bằng `payout_update`). */
async function notifyMentorPayout(payout, action) {
  const mentor = await Mentor.findById(payout.mentorId).select("userId").lean();
  if (!mentor?.userId) return;
  const amount = `${Math.round(Number(payout.amount) || 0).toLocaleString("vi-VN")}₫`;
  const content = {
    approve: { type: "payment_success", title: "Yêu cầu rút tiền đã được duyệt", body: `Admin đã duyệt rút ${amount}, đang chờ chuyển khoản.` },
    paid: { type: "payment_success", title: "Đã chuyển tiền rút về tài khoản", body: `${amount} đã được chuyển${payout.transferRef ? ` (mã ${payout.transferRef})` : ""}.` },
    reject: { type: "system", title: "Yêu cầu rút tiền bị từ chối", body: `Yêu cầu rút ${amount} bị từ chối: ${payout.rejectReason || "không rõ lý do"}. Số tiền đã trả lại số dư khả dụng.` },
  }[action];
  if (!content) return;
  await deliverNotification(mentor.userId, { mentorPrefKey: "payout_update", ...content, metadata: { actionUrl: "/mentor/finance" } });
}

/** Trạng thái còn phải xử lý: luôn trả đủ, không bị cắt bởi giới hạn số dòng. */
const OPEN_PAYOUT_STATUSES = ["pending", "approved", "processing"];
const CLOSED_PAYOUT_LIMIT = 200;

/**
 * Danh sách rút tiền cho admin: mọi yêu cầu đang mở + 200 yêu cầu đã xong gần nhất.
 * `summary` tính bằng aggregate trên toàn bộ, không phụ thuộc số dòng trả về.
 */
export async function listPayoutsForAdmin() {
  const populate = (q) => q
    .populate({ path: "mentorId", select: "name userId", populate: { path: "userId", select: "name email" } })
    .populate({ path: "companyId", select: "name slug" })
    .populate({ path: "createdByAdmin", select: "name" })
    .lean();
  const [open, closed, groups] = await Promise.all([
    populate(PayoutRequest.find({ status: { $in: OPEN_PAYOUT_STATUSES } }).sort({ createdAt: 1 })),
    populate(PayoutRequest.find({ status: { $nin: OPEN_PAYOUT_STATUSES } }).sort({ createdAt: -1 }).limit(CLOSED_PAYOUT_LIMIT)),
    PayoutRequest.aggregate([{ $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
  ]);
  const pick = (statuses) => groups.filter((g) => statuses.includes(g._id))
    .reduce((a, g) => ({ count: a.count + g.count, amount: a.amount + g.amount }), { count: 0, amount: 0 });
  const wallets = await openPayoutWallets(open);
  const payouts = [...open, ...closed].map((p) => {
    const ownerKey = String(p.companyId?._id ?? p.mentorId?._id ?? "");
    const wallet = OPEN_PAYOUT_STATUSES.includes(p.status) ? wallets.get(ownerKey) : null;
    return { ...p, recipientType: p.companyId ? "company" : "mentor", ...(wallet ? { walletIssue: wallet } : {}) };
  });
  return {
    payouts,
    closedLimit: CLOSED_PAYOUT_LIMIT,
    summary: { pending: pick(["pending"]), approved: pick(["approved", "processing"]), paid: pick(["paid"]), rejected: pick(["rejected"]) },
  };
}

/**
 * Ví lệch của người có yêu cầu đang mở: `pendingBalance` phải bằng tổng các yêu cầu chưa xong.
 * Lệch thì bước duyệt / đã chi bị chặn ở `transitionPayout`; báo trước để admin không chuyển khoản rồi mới biết.
 */
async function openPayoutWallets(open) {
  const sums = new Map();
  for (const p of open) {
    const isCompany = Boolean(p.companyId);
    const id = String((isCompany ? p.companyId?._id : p.mentorId?._id) ?? "");
    if (!id) continue;
    const row = sums.get(id) ?? { isCompany, openAmount: 0 };
    row.openAmount += Number(p.amount) || 0;
    sums.set(id, row);
  }
  const ids = (company) => [...sums].filter(([, r]) => r.isCompany === company).map(([id]) => id);
  const [mentors, companies] = await Promise.all([
    Mentor.find({ _id: { $in: ids(false) } }).select("finance.pendingBalance").lean(),
    Company.find({ _id: { $in: ids(true) } }).select("finance.pendingBalance").lean(),
  ]);
  const issues = new Map();
  for (const owner of [...mentors, ...companies]) {
    const id = String(owner._id);
    const pendingBalance = Math.round(Number(owner.finance?.pendingBalance) || 0);
    const { openAmount } = sums.get(id);
    if (pendingBalance !== openAmount) issues.set(id, { pendingBalance, openAmount });
  }
  return issues;
}

async function transitionPayoutInner(id, action, adminId, body = {}) {
  if (!mongoose.isObjectIdOrHexString(id)) fail("Mã rút tiền không hợp lệ.", 400);
  const nextStatus = { approve: "approved", reject: "rejected", paid: "paid" }[action];
  if (!nextStatus) fail("Thao tác không hợp lệ.", 400);
  // Từ chối được cả khi đã duyệt mà chưa chi (chuyển khoản lỗi, tài khoản nhận sai): tiền trả lại số dư khả dụng.
  const previous = { approve: ["pending"], paid: ["approved"], reject: ["pending", "approved"] }[action];
  const transferRef = String(body.transferRef || "").trim().slice(0, 500);
  if (action === "paid" && transferRef.length < 3) fail("Cần mã giao dịch ngân hàng để xác nhận đã chi.", 400);
  if (action === "reject" && String(body.reason || "").trim().length < 3) fail("Cần lý do từ chối.", 400);
  if (action === "paid") {
    // Một mã giao dịch ngân hàng chỉ ứng với một lần chuyển: trùng thường là ghi nhầm hoặc ghi hai lần.
    const reused = await PayoutRequest.exists({ _id: { $ne: id }, status: "paid", transferRef: new RegExp(`^${transferRef.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") });
    if (reused) fail("Mã giao dịch này đã dùng cho một khoản rút khác.");
  }
  const note = String(body.note || "").trim().slice(0, 2000);
  return runInTransaction(async (session) => {
    const now = new Date();
    const payout = await PayoutRequest.findOneAndUpdate({ _id: id, status: { $in: previous } }, { $set: {
      status: nextStatus, reviewedAt: now, reviewedBy: adminId,
      ...(note ? { note } : {}),
      ...(action === "paid" ? { paidAt: now, transferRef } : {}),
      ...(action === "reject" ? { rejectReason: String(body.reason).trim().slice(0, 2000) } : {}),
    } }, { returnDocument: "before", session });
    if (!payout) fail("Yêu cầu không ở trạng thái cho phép thao tác.");
    const before = payout.status;
    Object.assign(payout, { status: nextStatus, reviewedAt: now, reviewedBy: adminId,
      ...(action === "paid" ? { paidAt: now, transferRef } : {}),
      ...(action === "reject" ? { rejectReason: String(body.reason).trim().slice(0, 2000) } : {}) });
    try {
      // CP-09a: yêu cầu của công ty trả / trừ số dư trên `Company.finance`, của mentor trên `Mentor.finance`.
      const Owner = payout.companyId ? Company : Mentor;
      const ownerId = payout.companyId ?? payout.mentorId;
      if (action === "approve") {
        // Duyệt là hứa chuyển tiền: ví lệch thì "Đã chi" bị chặn sau khi admin đã chuyển khoản, nên chặn ngay từ bước này.
        const covered = await Owner.exists({ _id: ownerId, "finance.pendingBalance": { $gte: payout.amount } }).session(session ?? null);
        if (!covered) fail(WALLET_MISMATCH);
        return payout;
      }
      const settled = await Owner.updateOne({ _id: ownerId, "finance.pendingBalance": { $gte: payout.amount } },
        { $inc: { "finance.pendingBalance": -payout.amount, ...(action === "reject" ? { "finance.availableBalance": payout.amount } : {}) } }, { session });
      if (!settled.modifiedCount) fail(WALLET_MISMATCH);
      return payout;
    } catch (error) {
      if (!session) await PayoutRequest.updateOne({ _id: id, status: nextStatus }, { $set: { status: before }, $unset: { paidAt: 1, transferRef: 1, rejectReason: 1 } });
      throw error;
    }
  });
}
