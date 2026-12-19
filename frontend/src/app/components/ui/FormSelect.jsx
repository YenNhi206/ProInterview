import { Children, Fragment, isValidElement } from "react";
import { AppSelect } from "./AppSelect.jsx";
import { cn } from "./utils";

/** Chữ của một <option>: `{n} câu` cho ra mảng ["8", " câu"], ghép lại thành "8 câu". */
function textOf(node) {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf(node.props.children);
  return "";
}

function collectOptions(children, out = []) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment || child.type === "optgroup") {
      collectOptions(child.props.children, out);
      return;
    }
    if (child.type !== "option") return;
    const label = textOf(child.props.children);
    out.push({ value: child.props.value ?? label, label, disabled: Boolean(child.props.disabled) });
  });
  return out;
}

// Chỉ giữ class bố cục (lề, độ rộng, flex) của <select> cũ; màu, viền, padding do AppSelect lo.
const LAYOUT_CLASS = /^(?:[a-z]+:)*(?:m[trblxy]?-|-m[trblxy]?-|w-|min-w-|max-w-|flex-|shrink|grow|basis-|col-span|self-|order-)/;

/**
 * Thay thẳng cho <select> gốc trong form khu làm việc: nhận các <option> con như cũ, gọi
 * `onChange({ target: { value } })`, nhưng vẽ bằng AppSelect nên danh sách mở ra theo giao diện
 * sáng / tối của trang thay vì giao diện mặc định của trình duyệt.
 */
export function FormSelect({ value, onChange, children, className = "", id, disabled, "aria-label": ariaLabel, theme, size = "md" }) {
  const options = collectOptions(children);
  const layout = className.split(/\s+/).filter((c) => LAYOUT_CLASS.test(c)).join(" ");
  const emit = (next) => onChange?.({ target: { value: next }, currentTarget: { value: next } });
  return (
    <AppSelect
      id={id}
      theme={theme}
      size={size}
      value={value === null || value === undefined ? "" : String(value)}
      onValueChange={emit}
      options={options}
      disabled={disabled}
      aria-label={ariaLabel}
      triggerClassName={cn("w-full rounded-xl", layout)}
    />
  );
}
