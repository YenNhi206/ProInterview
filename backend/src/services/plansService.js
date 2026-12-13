import mongoose from "mongoose";
import { User } from "../models/User.js";
import { normalizePlanKey } from "../utils/planKeys.js";
import { listSubscriptionCatalog } from "../constants/planCatalog.js";
import { applyPurchasedPlan, enforceExpiry } from "../utils/planGuard.js";

const MONGO_ERR = "MongoDB chưa kết nối. Kiểm tra MONGO_URI trong .env.";

function isMongoReady() {
  return mongoose.connection.readyState === 1;
}

/** Compat shim — dùng bởi interviewsController (origin/main). */
export async function syncPlanExpiry(userId) {
  const user = await User.findById(userId).select("plan planExpiresAt quota");
  if (user) await enforceExpiry(user);
}

export function getSubscriptionCatalog() {
  return { ok: true, plans: listSubscriptionCatalog() };
}

export async function getCurrentPlan(userId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  if (!mongoose.isValidObjectId(userId)) return { ok: false, status: 401, error: "Phiên không hợp lệ." };

  let u = await User.findById(userId).select("plan planExpiresAt planQueue quota name email");
  if (!u) return { ok: false, status: 404, error: "Không tìm thấy user." };

  u = await enforceExpiry(u);

  return {
    ok: true,
    plan: u.plan,
    planExpiresAt: u.planExpiresAt,
    planQueue: publicPlanQueue(u),
    quota: u.quota ?? {},
  };
}

/** Gói đã mua đang chờ kích hoạt sau gói hiện tại (A-04), kèm ngày bắt đầu / kết thúc dự kiến. */
export function publicPlanQueue(u) {
  const queue = Array.isArray(u?.planQueue) ? u.planQueue : [];
  let start = u?.planExpiresAt ? new Date(u.planExpiresAt) : null;
  return queue.map((q) => {
    const startsAt = start ? new Date(start) : null;
    const endsAt = start ? new Date(start) : null;
    if (endsAt) endsAt.setMonth(endsAt.getMonth() + (Number(q.months) || 1));
    start = endsAt;
    return { plan: q.plan, months: q.months, startsAt, endsAt };
  });
}

export async function activatePlan(userId, body) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };
  const purchasedPlan = normalizePlanKey(body?.plan ?? body?.planKey);
  if (!purchasedPlan || purchasedPlan === "free") {
    return { ok: false, status: 400, error: "plan phải là starter_pro hoặc elite_pro (hoặc starterPro / elitePro)." };
  }
  const months = Math.min(36, Math.max(1, Number(body?.months) || 1));
  // Cùng chính sách với thanh toán (A-04): gói khác gói đang dùng thì xếp hàng, cùng gói thì gia hạn.
  const applied = await applyPurchasedPlan(userId, purchasedPlan, months);
  if (!applied) return { ok: false, status: 404, error: "Không tìm thấy user." };
  const u = await User.findById(userId).select("plan planExpiresAt planQueue quota").lean();
  return { ok: true, plan: u.plan, planExpiresAt: u.planExpiresAt, planQueue: publicPlanQueue(u), quota: u.quota };
}

export async function cancelPlan(userId) {
  if (!isMongoReady()) return { ok: false, status: 503, error: MONGO_ERR };

  const u = await User.findByIdAndUpdate(
    userId,
    {
      $set: {
        plan: "free",
        planExpiresAt: null,
        planQueue: [],
        "quota.cvAnalysisLimit": 3,
        "quota.interviewLimit": 1,
        "quota.interviewQuestionsAllowed": 3,
        "quota.resetAt": null,
        // Dùng $min để clamp used về giới hạn free, không zero ra hoàn toàn
        // (xử lý bằng $min trong update riêng bên dưới)
      },
    },
    { new: false }
  )
    .select("plan planExpiresAt quota")
    .lean();
  if (!u) return { ok: false, status: 404, error: "Không tìm thấy user." };
  // Clamp used counters xuống giới hạn free — không zero ra hoàn toàn
  const final = await User.findByIdAndUpdate(
    userId,
    { $min: { "quota.cvAnalysisUsed": 3, "quota.interviewUsed": 1 } },
    { new: true },
  ).select("plan planExpiresAt quota").lean();
  return { ok: true, plan: final.plan, planExpiresAt: final.planExpiresAt, quota: final.quota };
}
