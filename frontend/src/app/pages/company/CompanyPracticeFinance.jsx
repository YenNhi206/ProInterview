import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Banknote, Loader2, Save, Wallet } from "lucide-react";
import { companyPracticeApi } from "../../api/companyPracticesApi.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import MoneyInput from "../../components/shared/MoneyInput.jsx";

const card = "rounded-2xl border border-slate-800 bg-[#120c22]/60 p-5 backdrop-blur-xl";
const inputCls = "w-full rounded-lg border border-slate-800 bg-[#120c22] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none";
const primary = "inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50";
const PAYOUT_STATUS = { pending: "Chờ duyệt", approved: "Đã duyệt, chờ chuyển", processing: "Đang xử lý", paid: "Đã chuyển", rejected: "Bị từ chối" };

/** CP-12b (CM-06): số dư gói luyện của công ty, tài khoản nhận tiền, gửi yêu cầu rút (CP-09a). */
export function CompanyPracticeFinance() {
  const [fin, setFin] = useState(null);
  const [account, setAccount] = useState({ bankName: "", accountNumber: "", accountName: "" });
  const [amount, setAmount] = useState("");
  const [state, setState] = useState({ loading: true, busy: false, error: "", notice: "" });

  const apply = (finance) => { setFin(finance); setAccount(finance.payoutAccount); };
  useEffect(() => {
    companyPracticeApi.finance().then((res) => {
      if (res.success) apply(res.finance);
      setState((s) => ({ ...s, loading: false, error: res.success ? "" : res.error }));
    });
  }, []);

  async function run(fn, notice) {
    setState((s) => ({ ...s, busy: true, error: "", notice: "" }));
    const res = await fn();
    if (!res.success) return setState((s) => ({ ...s, busy: false, error: res.error }));
    const fresh = res.finance ? res : await companyPracticeApi.finance();
    if (fresh.success) apply(fresh.finance);
    setState((s) => ({ ...s, busy: false, notice }));
    return true;
  }

  if (state.loading) return <p className="flex items-center gap-2 text-slate-300" role="status"><Loader2 className="size-4 animate-spin" />Đang tải…</p>;
  if (!fin) return <div className={`${card} text-rose-300`} role="alert">{state.error}</div>;
  const b = fin.balances;

  return (
    <div className="space-y-5 text-slate-200">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-white"><Wallet className="size-6 text-violet-400" />Số dư gói luyện</h1>
        <p className="text-sm text-slate-400">Mỗi vòng có kết quả, công ty nhận toàn bộ tiền của vòng (nền tảng không thu phí gói luyện), chờ {fin.holdDays} ngày rồi vào số dư khả dụng.</p>
      </div>
      {state.error && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">{state.error}</div>}
      {state.notice && <div className="rounded-xl border border-[#93f72b]/40 bg-[#93f72b]/15 p-3 text-sm text-[#93f72b] [html[data-workspace-theme=light]_&]:!border-[#7fd925]/60 [html[data-workspace-theme=light]_&]:!bg-[#ecfccb] [html[data-workspace-theme=light]_&]:!text-[#365314]" role="status">{state.notice}</div>}

      <div className="grid gap-3 sm:grid-cols-4">
        {[["Khả dụng", b.availableBalance], ["Đang chờ 3 ngày", b.clearingBalance], ["Đang rút", b.pendingBalance], ["Tổng đã nhận", b.totalEarned]].map(([label, v]) => (
          <div key={label} className={card}><p className="text-xs text-slate-400">{label}</p><p className="mt-1 text-xl font-bold text-white">{formatVnd(v)}</p></div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-3 font-bold text-white">Tài khoản nhận tiền</h2>
          <div className="space-y-2">
            <input value={account.bankName} onChange={(e) => setAccount({ ...account, bankName: e.target.value })} placeholder="Ngân hàng" className={inputCls} />
            <input value={account.accountNumber} onChange={(e) => setAccount({ ...account, accountNumber: e.target.value })} placeholder="Số tài khoản" className={inputCls} />
            <input value={account.accountName} onChange={(e) => setAccount({ ...account, accountName: e.target.value })} placeholder="Tên chủ tài khoản" className={inputCls} />
          </div>
          <button type="button" className={`${primary} mt-3`} disabled={state.busy} onClick={() => run(() => companyPracticeApi.savePayoutAccount(account), "Đã lưu tài khoản nhận.")}><Save className="size-3" />Lưu tài khoản</button>
        </section>
        <section className={card}>
          <h2 className="mb-3 font-bold text-white">Rút tiền</h2>
          <p className="mb-2 text-xs text-slate-400">Tối thiểu {formatVnd(fin.minPayout)}. Admin duyệt và chuyển khoản; bị từ chối thì tiền trả lại số dư khả dụng.</p>
          <MoneyInput min={fin.minPayout} max={b.availableBalance} value={amount} onValueChange={setAmount} placeholder="Số tiền muốn rút" aria-label="Số tiền muốn rút" inputClassName={inputCls} />
          <button type="button" className={`${primary} mt-3`} disabled={state.busy || !(Number(amount) >= fin.minPayout) || Number(amount) > b.availableBalance}
            onClick={async () => { if (await run(() => companyPracticeApi.requestPayout(Number(amount)), "Đã gửi yêu cầu rút tiền.")) setAmount(""); }}>
            <Banknote className="size-3" />Gửi yêu cầu rút
          </button>
        </section>
      </div>

      <section className={card}>
        <h2 className="mb-3 font-bold text-white">Lịch sử rút tiền</h2>
        {fin.payouts.length === 0 ? <p className="text-sm text-slate-400">Chưa có yêu cầu nào.</p> : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400"><tr><th className="py-1">Ngày</th><th>Số tiền</th><th>Trạng thái</th><th>Mã giao dịch / lý do</th></tr></thead>
            <tbody>
              {fin.payouts.map((p) => (
                <tr key={p.id} className="border-t border-slate-800">
                  <td className="py-1.5">{new Date(p.requestedAt).toLocaleDateString("vi-VN")}</td>
                  <td>{formatVnd(p.amount)}</td>
                  <td>{PAYOUT_STATUS[p.status] || p.status}</td>
                  <td className="text-xs text-slate-400">{p.transferRef || p.rejectReason || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-3 font-bold text-white">Tiền từ các vòng</h2>
        {fin.earnings.length === 0 ? <p className="text-sm text-slate-400">Chưa có vòng nào có kết quả.</p> : (
          <ul className="space-y-1 text-sm">
            {fin.earnings.map((e) => (
              <li key={e.roundId} className="flex flex-wrap justify-between gap-2 border-t border-slate-800 py-1.5">
                <Link to={`/company/practices/${e.practiceId}`} className="text-violet-300 hover:underline">Vòng {e.order}: {e.name}</Link>
                <span>{formatVnd(e.net)} <span className="text-xs text-slate-400">{e.clearedAt ? "· khả dụng" : `· khả dụng từ ${new Date(e.clearAt).toLocaleDateString("vi-VN")}`}</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
