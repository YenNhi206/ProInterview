import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../api/adminApi.js";
import {
  ADMIN_NAV_COUNTS_CHANGED_EVENT,
  countPayoutsAwaitingAdmin,
  filterPendingMentors,
} from "../utils/admin/adminNavCounts.js";

const REFRESH_MS = 60_000;

/**
 * Số việc cần admin xử lý cho menu (cách đếm: `utils/admin/adminNavCounts.js`).
 * Tải lại khi admin xử lý xong (`ADMIN_NAV_COUNTS_CHANGED_EVENT`), khi quay lại tab, và mỗi phút.
 * Lỗi mạng thì giữ số cũ, không báo lỗi trên menu.
 */
export function useAdminNavCounts() {
  const [counts, setCounts] = useState({ pendingMentors: 0, pendingPayouts: 0, support: 0 });

  const load = useCallback(async () => {
    const safe = (fn) => fn().catch(() => null);
    const [mentorsRes, payoutsRes, reportsRes] = await Promise.all([
      safe(() => adminApi.getMentors()),
      safe(() => adminApi.getPayouts()),
      safe(() => adminApi.getReports({ page: 1, limit: 1 })),
    ]);
    const ok = (res) => Boolean(res?.success);
    setCounts((prev) => ({
      pendingMentors: ok(mentorsRes) ? filterPendingMentors(mentorsRes.mentors).length : prev.pendingMentors,
      pendingPayouts: ok(payoutsRes) ? countPayoutsAwaitingAdmin(payoutsRes.payouts) : prev.pendingPayouts,
      support: ok(reportsRes) ? Number(reportsRes.counts?.open) || 0 : prev.support,
    }));
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = window.setInterval(onVisible, REFRESH_MS);
    window.addEventListener(ADMIN_NAV_COUNTS_CHANGED_EVENT, load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(ADMIN_NAV_COUNTS_CHANGED_EVENT, load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  return counts;
}
