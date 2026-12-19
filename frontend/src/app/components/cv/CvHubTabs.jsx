import { Link } from "react-router";
import { FileText, History, Scale } from "lucide-react";

/**
 * "CV của tôi": Kho CV (/cvs), So sánh CV (/cv-analysis/best-fit) và Lịch sử phân tích (/cv-analysis/history) là các tab của cùng một chỗ;
 * menu tài khoản chỉ còn một mục dẫn vào Kho CV.
 */
const TABS = [
  { id: "vault", to: "/cvs", label: "Kho CV", icon: FileText },
  { id: "compare", to: "/cv-analysis/best-fit", label: "So sánh CV", icon: Scale },
  { id: "history", to: "/cv-analysis/history", label: "Lịch sử phân tích", icon: History },
];

const LIGHT = "[html[data-workspace-theme=light]_&]";

export function CvHubTabs({ active, className = "" }) {
  return (
    <nav
      aria-label="CV của tôi"
      className={`inline-flex gap-1 rounded-full border border-white/10 bg-white/5 p-1 ${LIGHT}:border-[#e4dcf5] ${LIGHT}:bg-white ${className}`}
    >
      {TABS.map(({ id, to, label, icon: Icon }) => {
        const on = id === active;
        return (
          <Link
            key={id}
            to={to}
            aria-current={on ? "page" : undefined}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold no-underline transition-colors ${
              on
                ? "bg-[#8037f4] text-white"
                : `text-slate-300 hover:bg-white/10 hover:text-white ${LIGHT}:text-[#5b5772] ${LIGHT}:hover:bg-[#f3effc] ${LIGHT}:hover:text-[#1e1b2e]`
            }`}
          >
            <Icon size={15} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
