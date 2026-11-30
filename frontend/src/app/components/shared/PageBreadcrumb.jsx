import { Link } from "react-router";

/**
 * Đường dẫn đầu trang chi tiết: "Việc làm › Tên tin". Cùng kiểu với đường dẫn ở trang mentor, khóa học, checkout:
 * mục bấm được màu xám, trỏ vào tím (sáng) / lime (tối) qua `hover:text-white` (buttons.css, mentor-workspace-light.css).
 * @param {{ items: Array<{ label: string, to: string }>, current: string, className?: string }} props
 */
export function PageBreadcrumb({ items, current, className = "" }) {
  return (
    <nav aria-label="Đường dẫn" className={`flex flex-wrap items-center gap-2 text-sm sm:text-base font-medium text-slate-300 ${className}`}>
      {items.map((item) => (
        <span key={item.to} className="contents">
          <Link to={item.to} className="hover:text-white transition-colors">
            {item.label}
          </Link>
          <span className="text-slate-500" aria-hidden>›</span>
        </span>
      ))}
      <span className="max-w-lg truncate font-semibold text-slate-100" aria-current="page">
        {current}
      </span>
    </nav>
  );
}
