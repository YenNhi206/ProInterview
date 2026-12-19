import { useEffect, useRef } from "react";

/**
 * Gắn `data-in` lên phần tử lần đầu nó vào màn hình; CSS trong home.css lo chuyển động
 * (chỉ khi `prefers-reduced-motion: no-preference`). Không có IntersectionObserver thì hiện ngay.
 */
export function useRevealOnce({ amount = 0.2, margin = "0px 0px -8% 0px" } = {}) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      el.dataset.in = "true";
      return undefined;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        el.dataset.in = "true";
        io.disconnect();
      }
    }, { threshold: amount, rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [amount, margin]);
  return ref;
}
