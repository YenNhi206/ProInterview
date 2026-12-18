/**
 * A-04: sao kê SePay của một Payment (`GET /api/admin/payments/:id/sepay-events`).
 *
 * Lấy mọi webhook SePay liên quan: đã khớp vào chính Payment này (`entityId`), hoặc mang cùng mã PI
 * (`orderRef`) dù không khớp được (chuyển sai số tiền, tới sau khi đơn hết hạn…). Không trả số dư tài khoản
 * (`accumulated`) và chỉ để lộ 4 số cuối tài khoản nhận.
 */
import mongoose from "mongoose";

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function maskAccount(raw) {
  const s = String(raw ?? "").trim();
  return s ? `•••${s.slice(-4)}` : "";
}

export function serializeSepayEvent(e) {
  const r = e.rawPayload && typeof e.rawPayload === "object" ? e.rawPayload : {};
  return {
    sepayId: e.sepayId,
    status: e.status,
    resultMessage: e.resultMessage || "",
    orderRef: e.orderRef || "",
    gateway: r.gateway || "",
    accountNumber: maskAccount(r.accountNumber),
    /** Giờ ngân hàng ghi nhận (chuỗi SePay gửi, giờ Việt Nam). */
    transactionDate: r.transactionDate || "",
    content: r.content || "",
    description: r.description || "",
    referenceCode: r.referenceCode || "",
    transferType: e.transferType || r.transferType || "",
    transferAmount: Math.round(Number(e.transferAmount ?? r.transferAmount) || 0),
    receivedAt: e.receivedAt || e.createdAt || null,
    processedAt: e.processedAt || null,
    processingMs: e.processingMs ?? null,
  };
}

export async function listSepayEventsForPayment(paymentId) {
  if (!mongoose.isValidObjectId(paymentId)) return { ok: false, status: 400, error: "Mã giao dịch không hợp lệ." };
  const Payment = mongoose.model("Payment");
  const SepayWebhookEvent = mongoose.model("SepayWebhookEvent");
  const pay = await Payment.findById(paymentId).select("type providerRef amount status providerResponse").lean();
  if (!pay) return { ok: false, status: 404, error: "Không tìm thấy giao dịch." };

  const or = [{ entityId: String(pay._id) }];
  const ref = String(pay.providerRef || "").trim();
  if (/^PI/i.test(ref)) or.push({ orderRef: { $regex: `^${escapeRegex(ref)}$`, $options: "i" } });
  const events = await SepayWebhookEvent.find({ $or: or }).sort({ createdAt: 1, _id: 1 }).limit(50).lean();

  const pr = pay.providerResponse && typeof pay.providerResponse === "object" ? pay.providerResponse : {};
  return {
    ok: true,
    payment: {
      id: String(pay._id),
      providerRef: ref,
      amount: Math.round(Number(pay.amount) || 0),
      status: pay.status,
      confirmedVia: pay.status === "success" ? (pr.confirmedByUserId ? "admin" : "sepay") : "",
      forceNote: pr.confirmedByUserId ? pr.forceNote || "" : "",
      confirmedAt: pr.confirmedAt || null,
    },
    events: events.map(serializeSepayEvent),
  };
}
