/**
 * Class nút theo docs/UI_STYLE_GUIDE.md mục 7, cho cụm thao tác duyệt / từ chối / xác nhận.
 * Mỗi khu vực chỉ một nút có nền màu (lime); thao tác phá hủy dùng nút viền đỏ nhạt, không nền đỏ;
 * không dùng nút nền xanh lá. Nút dùng các class này phải có `data-button-surface="none"`.
 *
 * Ghép: `${ACTION_BTN.sm} ${ACTION_BTN.primary}` (nền sáng) hoặc `${ACTION_BTN.sm} ${ACTION_BTN_DARK.danger}` (nền tối).
 */
const BASE =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2";

const PRIMARY = "border border-[#7fd925] bg-[#93f72b] text-[#131f00] hover:bg-[#a8ff4e]";

export const ACTION_BTN = {
  /** Cỡ nhỏ (trong bảng, thẻ): cao 32px. */
  sm: `${BASE} h-8 px-3 text-xs focus-visible:outline-[#6d28d9]`,
  /** Cỡ thường (cuối form, hộp thoại): cao 40px. */
  md: `${BASE} h-10 px-5 text-sm focus-visible:outline-[#6d28d9]`,
  primary: PRIMARY,
  secondary: "border border-[#ddd3f5] bg-white text-[#23252f] hover:bg-[#efe9fc]",
  danger: "border border-red-200 bg-transparent text-red-700 hover:bg-red-50",
};

/** Cùng bộ nút cho trang nền tối (khu vực công ty). */
export const ACTION_BTN_DARK = {
  primary: `${PRIMARY} border-[#b8ff78]`,
  secondary: "border border-white/15 bg-white/5 text-white hover:border-violet-400/60 hover:bg-white/10",
  danger: "border border-red-400/40 bg-transparent text-red-300 hover:bg-red-500/10",
};
