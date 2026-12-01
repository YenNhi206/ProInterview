import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Building2, ChevronRight, Layers, Presentation, Wallet } from "lucide-react";
import { candidatePracticeApi } from "../../api/companyPracticesApi.js";
import { PRACTICE_STATUS, candidateNextStep, practiceProgress } from "../../utils/practice/practiceView.js";
import { formatVnd } from "../../utils/shared/formatVnd.js";
import { PageBreadcrumb } from "../../components/shared/PageBreadcrumb.jsx";
import "../../../styles/mentorship-requests.css";
import "../../../styles/learning-paths.css";

/** CP-13b: "Gói luyện của tôi" — các gói luyện quy trình phỏng vấn đã mua. */
export function MyPractices() {
  const [state, setState] = useState({ loading: true, error: "", practices: [] });

  useEffect(() => {
    let active = true;
    candidatePracticeApi.listMine().then((res) => {
      if (!active) return;
      setState({ loading: false, error: res.success ? "" : res.error, practices: res.success ? res.practices || [] : [] });
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="mr-page lp-page">
      <PageBreadcrumb className="mb-4" items={[]} current="Gói luyện với doanh nghiệp" />
      <header className="mb-6">
        <h1 className="lp-detail-title">Gói luyện với doanh nghiệp</h1>
        <p className="mr-row-position">Luyện lần lượt từng vòng phỏng vấn thật của công ty, người của doanh nghiệp phỏng vấn và nhận xét.</p>
      </header>

      {state.loading && <div className="mr-loading" role="status">Đang tải gói luyện…</div>}
      {state.error && <div className="mr-error" role="alert">{state.error}</div>}
      {!state.loading && !state.error && state.practices.length === 0 && (
        <div className="mr-panel lp-block">
          <p className="lp-shares">Bạn chưa mua gói luyện nào. Mở một tin tuyển dụng có mục "Luyện quy trình phỏng vấn" để bắt đầu.</p>
          <Link to="/jobs" className="mr-primary inline-flex w-fit"><Presentation size={15} />Xem việc làm</Link>
        </div>
      )}

      <ul className="grid gap-4">
        {state.practices.map((p) => {
          const progress = practiceProgress(p.rounds);
          return (
            <li key={p.id}>
              <Link to={`/company-practices/${p.id}`} className="mr-panel lp-block block hover:border-[#93f72b]/60">
                <div className="mr-meta">
                  <span className={`mr-status ${p.status}`}><span className="mr-status-dot" />{PRACTICE_STATUS[p.status] || p.status}</span>
                  <span>Mua ngày {new Date(p.createdAt).toLocaleDateString("vi-VN")}</span>
                </div>
                <h2 className="lp-detail-title text-lg">{p.job.title}</h2>
                <div className="lp-card-facts">
                  {p.job.company?.name && <span><Building2 size={14} />{p.job.company.name}</span>}
                  <span><Layers size={14} />{progress.done}/{progress.total} vòng có kết quả</span>
                  <span><Wallet size={14} />{formatVnd(p.totalAmount)}</span>
                </div>
                <p className="lp-next-step flex items-center justify-between gap-2">{candidateNextStep(p)}<ChevronRight size={16} /></p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
