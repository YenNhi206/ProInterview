import { motion } from "motion/react";
import { RefreshCw } from "lucide-react";

/**
 * Nút làm mới chỉ có icon, dùng chung cho trang ứng viên và khu admin (`.pi-refresh-icon-btn` trong
 * `styles/index.css`, giao diện sáng ở `mentor-workspace-light.css`). Đang tải thì icon quay và nút bị khóa.
 */
export function RefreshIconButton({ onClick, loading = false, label = "Làm mới", className = "" }) {
  return (
    <motion.button
      type="button"
      data-button-surface="none"
      className={`pi-refresh-icon-btn group ${className}`.trim()}
      onClick={onClick}
      disabled={loading}
      aria-label={label}
      title={label}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.94 }}
    >
      <RefreshCw
        size={17}
        strokeWidth={1.85}
        className={`transition-transform duration-500 ${loading ? "animate-spin" : "group-hover:rotate-180"}`}
        aria-hidden="true"
      />
    </motion.button>
  );
}
