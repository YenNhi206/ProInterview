import { RotateCcw } from "lucide-react";
import { AppSelect } from "../ui/AppSelect";

export function AdminFilterSelect({ id, label, value, options, onChange }) {
  return (
    <div className="flex min-w-[9.5rem] flex-col gap-1 sm:min-w-[10.5rem]">
      {label ? (
        <label
          htmlFor={id}
          className="text-[10px] font-black uppercase tracking-widest text-slate-400 [html[data-workspace-theme=light]_&]:!text-[#5b5772]"
        >
          {label}
        </label>
      ) : null}
      <AppSelect
        id={id}
        theme="dark"
        size="filter"
        value={value}
        onValueChange={onChange}
        options={options.map((o) => ({ value: o.id, label: o.label }))}
      />
    </div>
  );
}

/** Thanh lọc gọn: dropdown + nút đặt lại dạng icon thống nhất. */
export function AdminListFilterBar({ children, countText, onReset, showReset = false }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#18113c]/80 px-4 py-3 backdrop-blur-xl [html[data-workspace-theme=light]_&]:!border-[#ddd3f5] [html[data-workspace-theme=light]_&]:!bg-white [html[data-workspace-theme=light]_&]:shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-end gap-3 sm:gap-3.5">
          {children}
          {showReset ? (
            <button
              type="button"
              data-button-surface="none"
              onClick={onReset}
              aria-label="Đặt lại bộ lọc"
              title="Đặt lại"
              className="pi-refresh-icon-btn group !h-[42px] !w-[42px] !rounded-[14px]"
            >
              <RotateCcw
                size={17}
                strokeWidth={1.85}
                className="transition-transform duration-500 group-hover:-rotate-180"
                aria-hidden="true"
              />
            </button>
          ) : null}
        </div>
        {countText ? (
          <p className="shrink-0 text-xs font-medium text-slate-400 sm:pb-1 [html[data-workspace-theme=light]_&]:!text-[#5b5772]">
            {countText}
          </p>
        ) : null}
      </div>
    </div>
  );
}
