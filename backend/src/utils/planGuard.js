import { User } from "../models/User.js";

const FREE_QUOTA = {
  plan: "free",
  planExpiresAt: null,
  "quota.cvAnalysisLimit": 3,
  "quota.interviewLimit": 1,
  "quota.interviewQuestionsAllowed": 3,
  "quota.resetAt": null,
};

/** Lượt dùng theo gói (khớp trang giá). */
export const PAID_PLAN_QUOTA = Object.freeze({
  starter_pro: { cvAnalysisLimit: 10, interviewLimit: 3, interviewQuestionsAllowed: 5 },
  elite_pro: { cvAnalysisLimit: 30, interviewLimit: 8, interviewQuestionsAllowed: 5 },
});

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

/** Field `$set` khi bắt đầu một kỳ gói trả phí: limit theo gói, xoá lượt đã dùng, mốc reset tháng sau. */
export function paidPlanStartFields(plan, planExpiresAt, now = new Date()) {
  const q = PAID_PLAN_QUOTA[plan] ?? PAID_PLAN_QUOTA.starter_pro;
  return {
    plan,
    planExpiresAt,
    "quota.cvAnalysisLimit": q.cvAnalysisLimit,
    "quota.cvAnalysisUsed": 0,
    "quota.interviewLimit": q.interviewLimit,
    "quota.interviewUsed": 0,
    "quota.interviewQuestionsAllowed": q.interviewQuestionsAllowed,
    "quota.resetAt": addMonths(now, 1),
  };
}

const ACTIVE_PAID = (u, now) =>
  Boolean(u?.plan && u.plan !== "free" && u.planExpiresAt && new Date(u.planExpiresAt).getTime() > now.getTime());

/**
 * A-04: áp một gói vừa mua (thanh toán thành công hoặc admin kích hoạt).
 *   - Chưa có gói trả phí còn hạn → bắt đầu ngay.
 *   - Đang dùng đúng gói này và không có gói chờ → gia hạn nối tiếp hạn hiện tại.
 *   - Còn lại (gói khác đang chạy, hoặc đã có gói chờ) → xếp vào `planQueue`, gộp với gói chờ cuối nếu cùng gói.
 * Trước đây gói mua sau phủ tier cao hơn lên toàn bộ thời gian còn lại (Pro năm + Elite 1 tháng = Elite 13 tháng),
 * hoặc mua Pro khi đang Elite thì được thêm thời gian Elite với giá Pro.
 * Cập nhật có điều kiện theo `plan` + `planExpiresAt` + độ dài hàng chờ đã đọc; thử lại khi bị ghi chen.
 * @returns {Promise<{ plan: string, planExpiresAt: Date|null, queued: boolean, planQueue: Array }>}
 */
export async function applyPurchasedPlan(userId, purchasedPlan, months, { paymentId = null } = {}) {
  const m = Math.max(1, Math.round(Number(months) || 1));
  for (let attempt = 0; attempt < 5; attempt += 1) {
    let user = await User.findById(userId).select("plan planExpiresAt planQueue quota").lean();
    if (!user) return null;
    user = await enforceExpiry(user);
    const now = new Date();
    const queue = Array.isArray(user.planQueue) ? user.planQueue : [];
    const guard = {
      _id: userId,
      plan: user.plan,
      planExpiresAt: user.planExpiresAt ?? null,
      planQueue: { $size: queue.length },
    };
    let update;
    let queued = false;
    if (!ACTIVE_PAID(user, now)) {
      update = { $set: { ...paidPlanStartFields(purchasedPlan, addMonths(now, m), now), planQueue: [] } };
    } else if (user.plan === purchasedPlan && queue.length === 0) {
      update = { $set: paidPlanStartFields(purchasedPlan, addMonths(user.planExpiresAt, m), now) };
    } else {
      queued = true;
      const last = queue[queue.length - 1];
      update = last && last.plan === purchasedPlan
        ? { $inc: { [`planQueue.${queue.length - 1}.months`]: m } }
        : { $push: { planQueue: { plan: purchasedPlan, months: m, paymentId, addedAt: now } } };
    }
    const saved = await User.findOneAndUpdate(guard, update, { new: true }).select("plan planExpiresAt planQueue").lean();
    if (saved) return { plan: saved.plan, planExpiresAt: saved.planExpiresAt, queued, planQueue: saved.planQueue ?? [] };
  }
  throw new Error("Không áp được gói do dữ liệu gói thay đổi liên tục. Vui lòng thử lại.");
}

/**
 * Gói hiện tại đã hết hạn: lấy gói kế tiếp trong `planQueue`, bắt đầu từ đúng lúc gói trước hết hạn (bỏ qua các kỳ
 * đã trôi qua hết khi user lâu không đăng nhập). Trả `null` khi hàng chờ trống hoặc mọi kỳ đã hết.
 */
function nextQueuedPeriod(expiredAt, queue, now) {
  let start = new Date(expiredAt);
  for (let i = 0; i < queue.length; i += 1) {
    const end = addMonths(start, Math.max(1, Number(queue[i].months) || 1));
    if (end.getTime() > now.getTime()) return { item: queue[i], start, end, rest: queue.slice(i + 1) };
    start = end;
  }
  return null;
}

/**
 * Nếu gói đã hết hạn → tự động hạ về free trong DB và trả user đã cập nhật.
 * Gọi trước khi kiểm tra quota để tránh user giữ Pro/Elite vô thời hạn.
 *
 * Với gói còn hiệu lực, gộp 2 việc vào MỘT update duy nhất (tránh short-circuit làm việc
 * này chặn mất việc kia khi cả hai cùng đến hạn trong 1 lần gọi):
 *  - Sửa limit lệch với gói đang hiển thị trên trang giá (vd: từng bị cấp nhầm 20/40 trước
 *    khi commit 3cb3d41 chốt lại 10/30)
 *  - Reset quota hàng tháng khi tới hạn (`quota.resetAt` có sẵn trong schema nhưng trước đây
 *    không được set/đọc ở đâu — gói năm mua 1 lần chỉ được cấp quota DUY NHẤT cho cả 12 tháng
 *    thay vì mỗi tháng 1 lượt mới như quảng cáo "/tháng" ở trang giá)
 */
export async function enforceExpiry(user) {
  const isFree = user.plan === "free" || !user.planExpiresAt;
  const isExpired = !isFree && new Date(user.planExpiresAt) < new Date();

  // 1. Tài khoản Free cũ nhưng vẫn còn limit > 3 trong DB (dữ liệu cũ trước khi vá) → ép về FREE_QUOTA.
  if (isFree && user.quota?.cvAnalysisLimit > 3) {
    const updated = await User.findOneAndUpdate(
      { _id: user._id },
      { $set: FREE_QUOTA },
      { new: true }
    ).lean();
    return updated ?? user;
  }

  // 2. Gói đã hết hạn → downgrade về Free.
  // Conditional update: only downgrade if plan is still expired at write time.
  // Prevents overwriting a plan that was just upgraded by a concurrent payment confirm.
  if (isExpired) {
    // A-04: còn gói đã mua trong hàng chờ thì kích hoạt nối tiếp thay vì hạ về free. Đọc lại hàng chờ từ DB vì
    // nhiều nơi gọi hàm này với user chỉ select plan/quota.
    const now = new Date();
    const fresh = await User.findById(user._id).select("plan planExpiresAt planQueue").lean();
    const queue = Array.isArray(fresh?.planQueue) ? fresh.planQueue : [];
    if (fresh && queue.length && fresh.planExpiresAt && new Date(fresh.planExpiresAt) < now) {
      const next = nextQueuedPeriod(fresh.planExpiresAt, queue, now);
      const $set = next
        ? { ...paidPlanStartFields(next.item.plan, next.end, now), planQueue: next.rest }
        : { ...FREE_QUOTA, planQueue: [] };
      const updated = await User.findOneAndUpdate(
        { _id: user._id, plan: fresh.plan, planExpiresAt: fresh.planExpiresAt, planQueue: { $size: queue.length } },
        { $set },
        { new: true },
      ).lean();
      if (updated) return updated;
      return (await User.findById(user._id).lean()) ?? user;
    }
    const updated = await User.findOneAndUpdate(
      {
        _id: user._id,
        plan: { $ne: "free" },
        planExpiresAt: { $lt: now },
        // Không hạ về free nếu vừa có gói được xếp hàng chen vào (lượt gọi sau sẽ kích hoạt gói đó).
        $or: [{ planQueue: { $exists: false } }, { planQueue: { $size: 0 } }],
      },
      { $set: FREE_QUOTA },
      { new: true },
    ).lean();
    return updated ?? user;
  }

  if (isFree) return user;

  // 3. Gói còn hiệu lực → sửa limit lệch (nếu có) và reset quota hàng tháng (nếu tới hạn),
  // trong cùng một update để không cái nào chặn mất cái kia.
  const isElite = user.plan === "elite_pro";
  const expectedCvLimit = isElite ? 30 : 10;
  const expectedInterviewLimit = isElite ? 8 : 3;
  const expectedQuestions = 5;
  const limitMismatch =
    !user.quota ||
    user.quota.cvAnalysisLimit !== expectedCvLimit ||
    user.quota.interviewLimit !== expectedInterviewLimit ||
    user.quota.interviewQuestionsAllowed !== expectedQuestions;

  const resetAt = user.quota?.resetAt;
  const resetDue = Boolean(resetAt) && new Date(resetAt) < new Date();

  if (!limitMismatch && !resetDue) return user;

  const setFields = {};
  if (limitMismatch) {
    setFields["quota.cvAnalysisLimit"] = expectedCvLimit;
    setFields["quota.interviewLimit"] = expectedInterviewLimit;
    setFields["quota.interviewQuestionsAllowed"] = expectedQuestions;
  }
  if (resetDue) {
    // Roll forward tới mốc kế tiếp còn ở tương lai — phòng user không hoạt động nhiều tháng liền.
    const nextReset = new Date(resetAt);
    const now = new Date();
    while (nextReset < now) nextReset.setMonth(nextReset.getMonth() + 1);
    setFields["quota.cvAnalysisUsed"] = 0;
    setFields["quota.interviewUsed"] = 0;
    setFields["quota.resetAt"] = nextReset;
  }

  const updated = await User.findOneAndUpdate(
    { _id: user._id },
    { $set: setFields },
    { new: true },
  ).lean();
  return updated ?? user;
}

/**
 * Chặn phân tích CV (endpoint tốn LLM/Python) khi user đã hết quota — trước đây quota chỉ được
 * kiểm tra ở bước lưu lịch sử (`POST /api/cv/analyses`), nên user hết lượt vẫn gọi thẳng
 * `/api/cv/analyze*` (bypass UI) và chạy phân tích không giới hạn, chỉ bị chặn khi lưu.
 * Đây là kiểm tra read-only (không tăng quota — quota vẫn được tăng ở bước lưu, tránh đếm trùng
 * khi FE cascade qua nhiều endpoint /analyze/suggestions → /analyze/full → /analyze cho 1 lượt).
 */
export async function requireCvAnalysisQuota(req, res, next) {
  try {
    const user = await User.findById(req.userId).select("quota plan planExpiresAt");
    if (!user) return res.status(404).json({ success: false, error: "Người dùng không tồn tại" });
    const effective = await enforceExpiry(user);
    const used = effective.quota?.cvAnalysisUsed ?? 0;
    const limit = effective.quota?.cvAnalysisLimit ?? 3;
    if (used >= limit) {
      // Elite là gói cao nhất — "nâng cấp" không giúp được gì, chỉ có thể chờ reset hàng tháng.
      const message =
        effective.plan === "elite_pro"
          ? `Bạn đã dùng hết lượt phân tích CV tháng này.${
              effective.quota?.resetAt
                ? ` Quota sẽ làm mới vào ${new Date(effective.quota.resetAt).toLocaleDateString("vi-VN")}.`
                : " Quota sẽ tự làm mới vào đầu chu kỳ sau."
            }`
          : "Bạn đã hết lượt phân tích CV. Vui lòng nâng cấp gói.";
      return res.status(403).json({ success: false, error: "quota_exceeded", message });
    }
    next();
  } catch (err) {
    next(err);
  }
}
