import React from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE = [0.22, 1, 0.36, 1];

/**
 * Khối trượt lên và hiện dần khi cuộn tới (chỉ chạy một lần).
 * `delay` (giây) để xếp các khối cạnh nhau xuất hiện lần lượt.
 * Người dùng bật "giảm chuyển động" thì hiện ngay, không hiệu ứng.
 */
export function ScrollReveal({ children, delay = 0, y = 32, className }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12, margin: "0px 0px -40px 0px" }}
      transition={{ duration: 0.6, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}
