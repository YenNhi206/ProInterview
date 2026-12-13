/**
 * A-04: gói đã mua khác gói đang dùng (còn hạn) được xếp hàng, chỉ bắt đầu khi gói hiện tại hết hạn
 * (backend `applyPurchasedPlan`). Các hàm ở đây dựng câu báo cho trang thanh toán và dashboard.
 */

export function planDisplayName(plan) {
  const p = String(plan || "free").toLowerCase();
  if (p === "elite_pro") return "Elite Pro";
  if (p === "starter_pro") return "Pro";
  return "Miễn phí";
}

export function formatViDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Khóa gói backend từ tham số `?plan=` của trang thanh toán (`starterPro` / `elitePro` / `starter_pro`…). */
export function planKeyFromCheckoutParam(raw) {
  return /elite/i.test(String(raw || "")) ? "elite_pro" : "starter_pro";
}

function hasActivePaidPlan(user, now) {
  return Boolean(
    user?.plan && user.plan !== "free" && user.planExpiresAt && new Date(user.planExpiresAt).getTime() > now.getTime(),
  );
}

/**
 * Câu báo trước khi trả tiền: gói sắp mua sẽ vào hàng chờ (null nếu bắt đầu ngay hoặc chỉ gia hạn cùng gói).
 * @param {{ plan?: string, planExpiresAt?: string, planQueue?: Array<{plan: string}> } | null} user
 */
export function queuedPurchaseNotice(user, targetPlan, now = new Date()) {
  if (!hasActivePaidPlan(user, now)) return null;
  const queueLength = Array.isArray(user.planQueue) ? user.planQueue.length : 0;
  if (user.plan === targetPlan && queueLength === 0) return null;
  const until = formatViDate(user.planExpiresAt);
  const after = queueLength > 0 ? "sau gói hiện tại và các gói đang chờ" : `sau khi gói ${planDisplayName(user.plan)} hết hạn (${until})`;
  return `Bạn đang dùng gói ${planDisplayName(user.plan)} đến ${until}. Gói ${planDisplayName(targetPlan)} sẽ bắt đầu ${after}, không thay thế thời gian còn lại của gói hiện tại.`;
}

/** Dòng mô tả gói đang chờ kích hoạt (từ `GET /api/plans/current` → `planQueue`). */
export function queuedPlanLines(planQueue) {
  return (Array.isArray(planQueue) ? planQueue : []).map((q) => {
    const from = formatViDate(q.startsAt);
    const to = formatViDate(q.endsAt);
    return from && to
      ? `Gói ${planDisplayName(q.plan)} từ ${from} đến ${to}`
      : `Gói ${planDisplayName(q.plan)} (${q.months} tháng)`;
  });
}
