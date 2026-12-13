import { Mic, RotateCcw as History } from "lucide-react";

const TABS = [
  { id: "analysis", label: "Phỏng vấn", icon: Mic },
  { id: "history", label: "Lịch sử", icon: History },
];

/**
 * Tab đầu thẻ trang `/interview` (C-09). Tab đang chọn dùng lime (tối) / tím (sáng) để phân biệt rõ với tab còn lại.
 * Không gắn `shadow-none` cho tab đang chọn: ở theme sáng, `mentor-workspace-light.css` ép nền trong suốt cho
 * nút `data-button-surface="none"` có class đó, nền tím mất và chữ trắng chìm vào nền trắng.
 * @param {"analysis"|"history"} activeTab
 */
export function InterviewPageTabs({ activeTab, onTabChange }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-4 py-3.5 sm:px-6 sm:py-4 [html[data-workspace-theme=light]_&]:border-[#ddd3f5]`}>
      <div
        className={`inline-flex rounded-xl border border-white/10 bg-[#171122] p-1 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-[#f6f3fc]`}
        role="tablist"
        aria-label="Phỏng vấn AI"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              data-button-surface="none"
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (!active) onTabChange(tab.id);
              }}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93f72b] [html[data-workspace-theme=light]_&]:focus-visible:outline-[#6d28d9] sm:text-sm ${
                active
                  ? `border-[#bcff79] bg-[#93f72b] text-[#17210b] [html[data-workspace-theme=light]_&]:border-[#8037f4] [html[data-workspace-theme=light]_&]:bg-[#8037f4] [html[data-workspace-theme=light]_&]:text-white`
                  : `border-transparent bg-transparent text-slate-400 shadow-none hover:bg-white/5 hover:text-white [html[data-workspace-theme=light]_&]:text-[#5b5772] [html[data-workspace-theme=light]_&]:hover:bg-[#efe9fc] [html[data-workspace-theme=light]_&]:hover:text-[#23252f]`
              }`}
            >
              <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
