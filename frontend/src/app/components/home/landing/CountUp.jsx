import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "motion/react";

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1];

/**
 * Số chạy từ giá trị đang hiện tới `target` khi `play` bật. Đổi `target` sau đó (vd. dữ liệu API về muộn) thì chạy
 * tiếp từ số đang hiện, không nhảy về 0. Giảm chuyển động: trả thẳng `target`.
 */
export function useCountUp(target, { play = true, duration = 1.2, delay = 0 } = {}) {
  const reduceMotion = useReducedMotion();
  const finalValue = Number.isFinite(Number(target)) ? Number(target) : 0;
  const [value, setValue] = useState(reduceMotion ? finalValue : 0);
  const current = useRef(value);

  useEffect(() => {
    if (reduceMotion) {
      current.current = finalValue;
      setValue(finalValue);
      return undefined;
    }
    if (!play) return undefined;
    const controls = animate(current.current, finalValue, {
      duration,
      delay,
      ease: EASE_OUT_EXPO,
      onUpdate: (v) => {
        current.current = v;
        setValue(v);
      },
    });
    return () => controls.stop();
  }, [finalValue, play, duration, delay, reduceMotion]);

  return value;
}

/**
 * Hiển thị số đếm tăng. `play` bỏ trống thì tự chạy khi phần tử vào màn hình (một lần).
 * Trình đọc màn hình chỉ đọc giá trị cuối; số chạy là `aria-hidden`.
 */
export function CountUp({
  value,
  decimals = 0,
  pad = 0,
  prefix = "",
  suffix = "",
  play,
  duration = 1.2,
  delay = 0,
  className = "",
}) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const shown = useCountUp(value, { play: play ?? inView, duration, delay });
  const format = (n) => `${prefix}${n.toFixed(decimals).padStart(pad, "0")}${suffix}`;
  const finalNumber = Number.isFinite(Number(value)) ? Number(value) : 0;

  return (
    <span ref={ref} className={`tabular-nums ${className}`.trim()}>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(finalNumber)}</span>
    </span>
  );
}
