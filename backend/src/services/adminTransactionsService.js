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

/** Trạng thái còn cần admin hoặc người dùng xử lý. */
const OPEN_PAYMENT_STATUSES = ["pending", "refund_pending", "held_inactive_account"];
const OPEN_PAYOUT_STATUSES = ["pending", "approved", "processing"];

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

function paymentRow(p, describe) {
  const refunded = Number(p.refundAmount) || 0;
  return {
    id: String(p._id),
    kind: p.type,
    direction: "in",
    stage: PAYMENT_STAGE[p.status] || "closed",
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

  const paymentFilter = {};
  if (kind && kind !== "payout") paymentFilter.type = kind;
  if (stages) paymentFilter.status = { $in: stages.flatMap((s) => PAYMENT_STATUSES_BY_STAGE[s]) };
  // Việc còn treo (chờ chuyển khoản, chờ hoàn, tạm giữ) luôn hiện, không bị bộ lọc thời gian giấu đi.
  if (Object.keys(dateRange).length) paymentFilter.$and = [{ $or: [{ createdAt: dateRange }, { status: { $in: OPEN_PAYMENT_STATUSES } }] }];
  if (q) paymentFilter.$or = [{ userId: { $in: userIds } }, { providerRef: qRe }];

  const payoutFilter = {};
  if (stages) payoutFilter.status = { $in: stages.flatMap((s) => PAYOUT_STATUSES_BY_STAGE[s]) };
  if (Object.keys(dateRange).length) payoutFilter.$and = [{ $or: [{ createdAt: dateRange }, { status: { $in: OPEN_PAYOUT_STATUSES } }] }];
  if (q) payoutFilter.$or = [{ mentorId: { $in: mentorIds } }, { companyId: { $in: companyIds } }, { transferRef: qRe }];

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
  const all = [...payments.map((p) => paymentRow(p, describe)), ...payouts.map(payoutRow)].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );

  // Thẻ tổng chỉ theo thời gian + tìm kiếm, không theo loại / trạng thái: bấm thẻ để lọc thì các thẻ khác không đổi.
  if ((kind || stages) && !query._summaryOnly) {
    const { summary } = await listAdminTransactions({ ...query, kind: "", stage: "all", _summaryOnly: true });
    return { transactions: all.slice(0, limit), total: all.length, truncated: all.length > limit, summary };
  }
  const sum = (rows) => rows.reduce((s, r) => s + r.amount, 0);
  const inbound = all.filter((r) => r.direction === "in");
  const outbound = all.filter((r) => r.direction === "out");
  const summary = {
    received: { count: inbound.filter((r) => r.stage === "done").length, amount: sum(inbound.filter((r) => r.stage === "done")) },
    awaitingTransfer: { count: inbound.filter((r) => r.stage === "waiting").length, amount: sum(inbound.filter((r) => r.stage === "waiting")) },
    refunds: {
      count: inbound.filter((r) => r.stage === "refund").length,
      pending: inbound.filter((r) => r.status === "refund_pending").length,
      amount: inbound.filter((r) => r.stage === "refund").reduce((s, r) => s + (r.refundAmount || (r.status === "refund_pending" ? 0 : r.amount)), 0),
    },
    held: { count: inbound.filter((r) => r.stage === "held").length, amount: sum(inbound.filter((r) => r.stage === "held")) },
    paidOut: { count: outbound.filter((r) => r.stage === "done").length, amount: sum(outbound.filter((r) => r.stage === "done")) },
    payoutWaiting: { count: outbound.filter((r) => r.stage === "waiting").length, amount: sum(outbound.filter((r) => r.stage === "waiting")) },
  };

  return { transactions: all.slice(0, limit), total: all.length, truncated: all.length > limit, summary };
}
