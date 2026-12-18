import { AdminPanel } from "./AdminPanel.jsx";
import { InterviewSettingsCard } from "../../components/admin/InterviewSettingsCard.jsx";
import { useEffect, useState } from "react";
import { adminApi } from "../../api/adminApi.js";
import { tryApi } from "../../utils/shared/apiToast.js";

export { AdminUserDetail } from "./AdminUserDetail.jsx";
export { AdminTransactions } from "./AdminTransactions.jsx";
export { AdminPayouts } from "./AdminPayouts.jsx";

export function AdminSystemSettings() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      const res = await tryApi(() => adminApi.getSystemOverview(), {
        fallback: "Không tải được cấu hình hệ thống.",
        silent: true,
      });
      if (res.success) setOverview(res.overview || null);
      setLoading(false);
    })();
  }, []);

  return (
    <AdminPanel title="Cài đặt hệ thống" description="Tổng quan cấu hình auth, gói cước và dịch vụ.">
      <div className="mb-4">
        <InterviewSettingsCard />
      </div>
      {loading ? (
        <p className="text-sm text-slate-500">Đang tải…</p>
      ) : overview ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="font-bold text-slate-900">Xác thực & phiên</p>
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              <li>Access token TTL: <code>{overview.auth?.accessTokenTtl}</code></li>
              <li>Refresh token: <code>{overview.auth?.refreshTokenDays}</code> ngày</li>
              <li>Blacklist JTI khi logout: {overview.auth?.jtiBlacklistOnLogout ? "Bật" : "Tắt"}</li>
              <li>Blacklist JTI khi refresh: {overview.auth?.jtiBlacklistOnRefresh ? "Bật" : "Tắt"}</li>
              <li>Fingerprint phiên (prod strict): {overview.auth?.sessionFingerprintEnforced ? "Bật" : "Tắt"}</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="font-bold text-slate-900">Gói cước & quota</p>
            <div className="mt-2 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-slate-500">
                    <th className="py-2 pr-4">Gói</th>
                    <th className="py-2 pr-4">CV/tháng</th>
                    <th className="py-2">Phỏng vấn AI</th>
                  </tr>
                </thead>
                <tbody>
                  {(overview.plans || []).map((p) => (
                    <tr key={p.key} className="border-t border-slate-100">
                      <td className="py-2 pr-4 font-medium">{p.label || p.key}</td>
                      <td className="py-2 pr-4">{p.cvAnalysisLimit}</td>
                      <td className="py-2">{p.interviewLimit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p className="font-bold text-slate-900">Thanh toán</p>
            <p className="mt-1">{overview.payments?.note}</p>
            <p className="mt-2 text-xs">Kênh chính: {overview.payments?.primaryChannel}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <p className="font-bold text-slate-900">Dịch vụ tích hợp</p>
            <p className="mt-1">CV analyzer: {overview.services?.cvAnalyzer}</p>
            <p>LLM phỏng vấn: {overview.services?.llm}</p>
            <p className="mt-2 font-bold text-slate-900">MongoDB</p>
            <pre className="mt-1 overflow-auto text-xs">{JSON.stringify(overview.mongo, null, 2)}</pre>
          </div>
        </div>
      ) : (
        <p className="text-sm text-red-600">Không tải được cấu hình.</p>
      )}
    </AdminPanel>
  );
}

/** @deprecated — dùng `AdminSupport.jsx` */
