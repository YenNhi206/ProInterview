import mongoose from "mongoose";
import { Payment, PAYMENT_TYPES } from "../models/Payment.js";
import { PayoutRequest } from "../models/PayoutRequest.js";
import { SUBSCRIPTION_PLAN_CATALOG } from "../constants/planCatalog.js";

const planName = (key) => SUBSCRIPTION_PLAN_CATALOG[key]?.name || key || "trả phí";

/**
 * Sổ giao dịch admin (A-01): một dòng = một lần tiền thật đi vào hoặc đi ra.
 * - Tiền vào: bản ghi `Payment` (mọi luồng chuyển khoản đều ghi Payment, kể cả giỏ hàng và buổi lộ trình
 *   được trả trọn gói qua Payment `learning_path`). Không đọc Booking / Enrollment trực tiếp: tránh đếm
 *   buổi 0đ, buổi lộ trình (đã trả qua lộ trình) và đơn chưa trả như doanh thu.
 * - Tiền ra: `PayoutRequest` (cố vấn hoặc công ty rút tiền).
 * Trạng thái quy về 5 nhóm dễ hiểu (`stage`) để lọc và hiển thị một nhãn duy nhất.
 */

export const TX_KINDS = [...PAYMENT_TYPES, "payout"];

/** Nhóm trạng thái hiển thị. */
export const TX_STAGES = ["waiting", "done", "refund", "held", "closed"];

const PAYMENT_STAGE = {
  pending: "waiting",
  success: "done",
  refund_pending: "refund",
  refunded: "refund",
  partial_refund: "refund",
  held_inactive_account: "held",
  failed: "closed",
  cancelled: "closed",
};
const PAYOUT_STAGE = { pending: "waiting", approved: "waiting", processing: "waiting", paid: "done", rejected: "closed" };

const PAYMENT_STATUSES_BY_STAGE = Object.fromEntries(
  TX_STAGES.map((st) => [st, Object.keys(PAYMENT_STAGE).filter((k) => PAYMENT_STAGE[k] === st)]),
);
const PAYOUT_STATUSES_BY_STAGE = Object.fromEntries(
  TX_STAGES.map((st) => [st, Object.keys(PAYOUT_STAGE).filter((k) => PAYOUT_STAGE[k] === st)]),
);

const DETAIL_PATH = {
  booking: (row) => `/admin/bookings/${row.referenceId}`,
  course: () => "/admin/course-payments",
  subscription: () => "/admin/subscription-payments",
  learning_path: () => "/admin/learning-path-payments",
  company_practice: () => "/admin/company-practices",
  payout: () => "/admin/payouts",
};

const MAX_ROWS = 2000;

/** Trạng thái còn cần admin hoặc người dùng xử lý. `pending` chỉ tính khi chưa quá hạn chuyển khoản. */
const OPEN_PAYMENT_STATUSES = ["refund_pending", "held_inactive_account"];
const OPEN_PAYOUT_STATUSES = ["pending", "approved", "processing"];

/**
 * Chuyển khoản `pending` đã quá hạn: không job nào tự đổi sang `cancelled` (chỉ hủy khi có người chạm tới),
 * nên coi như đã đóng, không tính là "chờ chuyển khoản".
 */
const livePending = (now) => ({ status: "pending", $or: [{ paymentExpiresAt: null }, { paymentExpiresAt: { $gt: now } }] });
const expiredPending = (now) => ({ status: "pending", paymentExpiresAt: { $lte: now } });

function paymentStage(p, now) {
  if (p.status === "pending" && p.paymentExpiresAt && new Date(p.paymentExpiresAt) <= now) return "closed";
  return PAYMENT_STAGE[p.status] || "closed";
}

/** Điều kiện Payment theo nhóm trạng thái (tính cả chuyển khoản quá hạn). */
function paymentStageClause(stages, now) {
  const or = [];
  for (const st of stages) {
    if (st === "waiting") or.push(livePending(now));
    else if (st === "closed") or.push({ status: { $in: PAYMENT_STATUSES_BY_STAGE.closed } }, expiredPending(now));
    else or.push({ status: { $in: PAYMENT_STATUSES_BY_STAGE[st] } });
  }
  return { $or: or };
}

/**
 * Khoảng thời gian xét theo ngày tiền thực sự đi (khớp cột Thời gian): đã nhận → `paidAt`, đã hoàn → `refundedAt`,
 * chưa trả / hủy → `createdAt`. Việc còn treo luôn hiện.
 */
function paymentDateClause(range, now) {
  return { $or: [
    { status: "success", paidAt: range },
    { status: { $in: ["refunded", "partial_refund"] }, refundedAt: range },
    { status: { $in: ["failed", "cancelled"] }, createdAt: range },
    { ...expiredPending(now), createdAt: range },
    livePending(now),
    { status: { $in: OPEN_PAYMENT_STATUSES } },
  ] };
}

function payoutDateClause(range) {
  return { $or: [
    { status: "paid", paidAt: range },
    { status: "rejected", $or: [{ reviewedAt: range }, { reviewedAt: null, createdAt: range }] },
    { status: { $in: OPEN_PAYOUT_STATUSES } },
  ] };
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseStageFilter(stage) {
  if (!stage || stage === "all") return null;
  if (stage === "open") return TX_STAGES.filter((s) => s !== "closed");
  return TX_STAGES.includes(stage) ? [stage] : null;
}

async function idsByName(Model, field, q) {
  const re = new RegExp(escapeRegExp(q), "i");
  return Model.find({ [field]: re }).select("_id").limit(500).lean().then((r) => r.map((d) => d._id));
}

/** Tên hiển thị "cho cái gì" của từng khoản tiền vào. */
async function describePayments(payments) {
  const byType = (t) => payments.filter((p) => p.type === t).map((p) => p.referenceId);
  const Booking = mongoose.model("Booking");
  const Enrollment = mongoose.model("Enrollment");
  const LearningPath = mongoose.model("LearningPath");
  const LearningPathSession = mongoose.model("LearningPathSession");
  const CompanyPractice = mongoose.model("CompanyPractice");
  const Subscription = mongoose.model("Subscription");

  const lpRefs = payments.filter((p) => p.type === "learning_path");
  const [bookings, enrollments, paths, pathSessions, practices, subs] = await Promise.all([
    Booking.find({ _id: { $in: byType("booking") } }).select("mentorId date timeSlot").populate("mentorId", "name").lean(),
    Enrollment.find({ _id: { $in: byType("course") } }).select("courseId").populate("courseId", "title").lean(),
    LearningPath.find({ _id: { $in: lpRefs.map((p) => p.referenceId) } }).select("mentorId goal").populate("mentorId", "name").lean(),
    LearningPathSession.find({ _id: { $in: lpRefs.map((p) => p.referenceId) } }).select("learningPathId title").lean(),
    CompanyPractice.find({ _id: { $in: byType("company_practice") } }).select("companyId").populate("companyId", "name").lean(),
    Subscription.find({ _id: { $in: byType("subscription") } }).select("plan").lean(),
  ]);
  const map = (rows, fn) => new Map(rows.map((r) => [String(r._id), fn(r)]));
  const desc = {
    booking: map(bookings, (b) => `Buổi với ${b.mentorId?.name || "cố vấn"}${b.date ? ` · ${b.date}${b.timeSlot ? ` ${b.timeSlot}` : ""}` : ""}`),
    course: map(enrollments, (e) => `Khóa “${e.courseId?.title || "khóa học"}”`),
    learning_path: new Map([
      ...map(paths, (lp) => `Lộ trình với ${lp.mentorId?.name || "cố vấn"}`),
      ...map(pathSessions, (s) => `Buổi bổ sung lộ trình${s.title ? ` · ${s.title}` : ""}`),
    ]),
    company_practice: map(practices, (cp) => `Gói luyện ${cp.companyId?.name || "công ty"}`),
    subscription: map(subs, (s) => `Gói ${planName(s.plan)}`),
  };
  return (p) => {
    const found = desc[p.type]?.get(String(p.referenceId));
    if (found) return found;
    if (p.type === "subscription") {
      const plan = p.providerResponse?.plan;
      return `Gói ${planName(plan)}`;
    }
    return { booking: "Buổi hẹn", course: "Khóa học", learning_path: "Lộ trình học", company_practice: "Gói luyện công ty" }[p.type] || "Thanh toán";
  };
}

function paymentRow(p, describe, now) {
  const refunded = Number(p.refundAmount) || 0;
  return {
    id: String(p._id),
    kind: p.type,
    direction: "in",
    stage: paymentStage(p, now),
    status: p.status,
    amount: Number(p.amount) || 0,
    refundAmount: refunded,
    party: { name: p.userId?.name || "Người dùng đã xóa", email: p.userId?.email || "", userId: p.userId?._id ? String(p.userId._id) : null },
    description: describe(p),
    paymentRef: p.providerRef || "",
    at: p.refundedAt && PAYMENT_STAGE[p.status] === "refund" ? p.refundedAt : p.paidAt || p.createdAt,
    createdAt: p.createdAt,
    expiresAt: p.status === "pending" ? p.paymentExpiresAt || null : null,
    note: p.failureReason || p.heldReason || "",
    detailTo: DETAIL_PATH[p.type]?.({ referenceId: String(p.referenceId) }) || null,
  };
}

function payoutRow(r) {
  const company = r.companyId?.name;
  const mentorName = r.mentorId?.userId?.name || r.mentorId?.name;
  return {
    id: String(r._id),
    kind: "payout",
    direction: "out",
    stage: PAYOUT_STAGE[r.status] || "waiting",
    status: r.status,
    amount: Number(r.amount) || 0,
    refundAmount: 0,
    party: company
      ? { name: company, email: "", userId: null, isCompany: true }
      : { name: mentorName || "Cố vấn", email: r.mentorId?.userId?.email || "", userId: r.mentorId?.userId?._id ? String(r.mentorId.userId._id) : null },
    description: company ? "Công ty rút tiền gói luyện" : r.createdByAdmin ? "Admin giải ngân cho cố vấn" : "Cố vấn rút tiền",
    paymentRef: r.transferRef || r.providerRef || "",
    at: r.paidAt || r.reviewedAt || r.requestedAt || r.createdAt,
    createdAt: r.createdAt,
    expiresAt: null,
    note: r.rejectReason || "",
    detailTo: DETAIL_PATH.payout(),
  };
}

/**
 * @param {{ kind?: string, stage?: string, q?: string, from?: string, to?: string, limit?: number }} query
 */
export async function listAdminTransactions(query = {}) {
  const kind = TX_KINDS.includes(query.kind) ? query.kind : null;
  const stages = parseStageFilter(query.stage);
  const q = String(query.q || "").trim().slice(0, 100);
  const limit = Math.min(Math.max(Number(query.limit) || 500, 1), MAX_ROWS);
  const dateRange = {};
  if (query.from && !Number.isNaN(Date.parse(query.from))) dateRange.$gte = new Date(query.from);
  if (query.to && !Number.isNaN(Date.parse(query.to))) dateRange.$lte = new Date(`${String(query.to).slice(0, 10)}T23:59:59.999+07:00`);

  const User = mongoose.model("User");
  const Mentor = mongoose.model("Mentor");
  const Company = mongoose.model("Company");

  const wantPayments = kind !== "payout";
  const wantPayouts = !kind || kind === "payout";

  // Tìm theo tên / email / mã thanh toán: đổi ra id người dùng, cố vấn, công ty.
  let userIds = null;
  let mentorIds = null;
  let companyIds = null;
  if (q) {
    const re = new RegExp(escapeRegExp(q), "i");
    userIds = await User.find({ $or: [{ name: re }, { email: re }] }).select("_id").limit(500).lean().then((r) => r.map((d) => d._id));
    mentorIds = userIds.length ? await Mentor.find({ userId: { $in: userIds } }).distinct("_id") : [];
    companyIds = await idsByName(Company, "name", q);
  }
  const qRe = q ? new RegExp(escapeRegExp(q), "i") : null;

  const now = new Date();
  const hasRange = Object.keys(dateRange).length > 0;
  const searchPayment = q ? { $or: [{ userId: { $in: userIds } }, { providerRef: qRe }] } : null;
  const searchPayout = q ? { $or: [{ mentorId: { $in: mentorIds } }, { companyId: { $in: companyIds } }, { transferRef: qRe }] } : null;
  const and = (parts) => {
    const list = parts.filter(Boolean);
    return list.length ? { $and: list } : {};
  };
  // Phần chung (thời gian + tìm kiếm): dùng cho cả danh sách và thẻ tổng.
  const basePayment = [hasRange && paymentDateClause(dateRange, now), searchPayment];
  const basePayout = [hasRange && payoutDateClause(dateRange), searchPayout];

  const paymentFilter = and([...basePayment, kind && kind !== "payout" && { type: kind }, stages && paymentStageClause(stages, now)]);
  const payoutFilter = and([...basePayout, stages && { status: { $in: stages.flatMap((s) => PAYOUT_STATUSES_BY_STAGE[s]) } }]);

  const [payments, payouts] = await Promise.all([
    wantPayments
      ? Payment.find(paymentFilter).sort({ createdAt: -1 }).limit(MAX_ROWS)
          .select("userId type referenceId amount status providerRef providerResponse.plan paidAt refundedAt refundAmount failureReason heldReason paymentExpiresAt createdAt")
          .populate("userId", "name email").lean()
      : [],
    wantPayouts
      ? PayoutRequest.find(payoutFilter).sort({ createdAt: -1 }).limit(MAX_ROWS)
          .populate({ path: "mentorId", select: "name userId", populate: { path: "userId", select: "name email" } })
          .populate("companyId", "name").lean()
      : [],
  ]);

  const describe = await describePayments(payments);
  const all = [...payments.map((p) => paymentRow(p, describe, now)), ...payouts.map(payoutRow)].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );

  // Thẻ tổng tính bằng aggregate trên toàn bộ (không bị cắt ở MAX_ROWS), chỉ theo thời gian + tìm kiếm:
  // bấm thẻ để lọc loại / trạng thái thì các thẻ không đổi.
  const summary = await buildSummary({ paymentMatch: and(basePayment), payoutMatch: and(basePayout), searchPayment, range: hasRange ? dateRange : null, now });
  return { transactions: all.slice(0, limit), total: all.length, truncated: all.length > limit, summary };
}

/** Trạng thái của khoản tiền đã thực sự về tài khoản (kể cả khoản sau này hoàn lại). */
const MONEY_IN_STATUSES = ["success", "refund_pending", "refunded", "partial_refund"];

async function buildSummary({ paymentMatch, payoutMatch, searchPayment, range, now }) {
  const withSearch = (clause) => (searchPayment ? { $and: [clause, searchPayment] } : clause);
  const sumOne = async (match, field) => {
    const [row] = await Payment.aggregate([{ $match: match }, { $group: { _id: null, count: { $sum: 1 }, total: { $sum: field } } }]);
    return { count: row?.count || 0, total: row?.total || 0 };
  };
  // Bản ghi "đã hoàn" cũ không ghi `refundAmount` thì coi như hoàn đủ.
  const refundedMoney = { $cond: [{ $gt: [{ $ifNull: ["$refundAmount", 0] }, 0] }, "$refundAmount", { $cond: [{ $eq: ["$status", "refunded"] }, "$amount", 0] }] };
  const refundDone = { status: { $in: ["refunded", "partial_refund"] }, ...(range && { refundedAt: range }) };
  const [gross, refundedAll, refundedOfReceived, payGroups, payoutGroups] = await Promise.all([
    // Đã nhận: theo ngày tiền về (`paidAt`), kể cả khoản sau này hoàn — khớp dòng tiền vào trên sao kê.
    sumOne(withSearch({ status: { $in: MONEY_IN_STATUSES }, paidAt: range || { $ne: null } }), "$amount"),
    // Hoàn tiền: theo ngày chuyển trả (`refundedAt`), khớp dòng tiền ra trên sao kê.
    sumOne(withSearch(refundDone), refundedMoney),
    // Thực thu chỉ trừ khoản hoàn của tiền đã tính vào "Đã nhận" (khoản tạm giữ hoàn lại không có `paidAt`).
    sumOne(withSearch({ ...refundDone, paidAt: { $ne: null } }), refundedMoney),
    Payment.aggregate([
      { $match: paymentMatch },
      { $group: {
        _id: { status: "$status", expired: { $and: [{ $eq: ["$status", "pending"] }, { $ne: [{ $ifNull: ["$paymentExpiresAt", null] }, null] }, { $lte: ["$paymentExpiresAt", now] }] } },
        count: { $sum: 1 }, amount: { $sum: "$amount" },
      } },
    ]),
    PayoutRequest.aggregate([{ $match: payoutMatch }, { $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
  ]);
  const pick = (rows, test) => rows.filter(test).reduce((a, r) => ({ count: a.count + r.count, amount: a.amount + r.amount }), { count: 0, amount: 0 });
  const inStage = (st) => (r) => !r._id.expired && PAYMENT_STAGE[r._id.status] === st;
  const waiting = pick(payGroups, inStage("waiting"));
  const refund = pick(payGroups, inStage("refund"));
  const held = pick(payGroups, inStage("held"));
  const paidOut = pick(payoutGroups, (r) => PAYOUT_STAGE[r._id] === "done");
  const payoutWaiting = pick(payoutGroups, (r) => PAYOUT_STAGE[r._id] === "waiting");
  return {
    received: { count: gross.count, amount: gross.total, net: gross.total - refundedOfReceived.total },
    awaitingTransfer: { count: waiting.count, amount: waiting.amount },
    refunds: { count: refund.count, pending: pick(payGroups, (r) => r._id.status === "refund_pending").count, amount: refundedAll.total },
    held: { count: held.count, amount: held.amount },
    paidOut: { count: paidOut.count, amount: paidOut.amount },
    payoutWaiting: { count: payoutWaiting.count, amount: payoutWaiting.amount },
  };
}
