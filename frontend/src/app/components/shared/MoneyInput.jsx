import { useState } from "react";
import "../../../styles/money-input.css";

const MAX_DIGITS = 12;

/** "30000" → "30.000"; rỗng → "". */
export function formatMoneyDigits(digits) {
  const clean = String(digits ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, MAX_DIGITS);
  return clean ? Number(clean).toLocaleString("vi-VN") : "";
}

/**
 * Ô nhập số tiền VND: hiện dấu chấm nghìn khi gõ ("300.000") và chữ "đ" phía sau.
 * - Có `name`: thêm ô ẩn chứa số trơn ("300000") để FormData gửi đúng số cho server.
 * - Điều khiển từ ngoài: truyền `value` (chuỗi chữ số) và `onValueChange(digits)`.
 * `min` / `max` kiểm khi gửi form bằng thông báo của trình duyệt.
 */
export default function MoneyInput({
  name,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  required,
  placeholder,
  className = "",
  inputClassName = "",
  "aria-label": ariaLabel,
  ...rest
}) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(() => String(defaultValue ?? "").replace(/\D/g, ""));
  const digits = controlled ? String(value ?? "").replace(/\D/g, "") : inner;
  const amount = digits ? Number(digits) : null;

  const validity =
    amount == null
      ? ""
      : min != null && amount < min
        ? `Số tiền tối thiểu là ${Number(min).toLocaleString("vi-VN")}đ.`
        : max != null && amount > max
          ? `Số tiền tối đa là ${Number(max).toLocaleString("vi-VN")}đ.`
          : "";

  return (
    <span className={`money-input ${className}`}>
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        required={required}
        placeholder={placeholder}
        className={inputClassName}
        value={formatMoneyDigits(digits)}
        ref={(el) => el?.setCustomValidity(validity)}
        onChange={(event) => {
          const next = event.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, MAX_DIGITS);
          if (!controlled) setInner(next);
          onValueChange?.(next);
        }}
      />
      <span className="money-input-suffix" aria-hidden>đ</span>
      {name ? <input type="hidden" name={name} value={digits} /> : null}
    </span>
  );
}
