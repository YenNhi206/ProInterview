import { Outlet, ScrollRestoration } from "react-router";

/**
 * Route gốc bao mọi trang: mở trang mới thì cuộn lên đầu, bấm Quay lại / Tiến tới thì về đúng vị trí cũ.
 * Khoá theo pathname nên đổi query (?tab=…) trong cùng trang không bị kéo lên đầu.
 */
export function RootScroll() {
  return (
    <>
      <ScrollRestoration getKey={(location) => location.pathname} />
      <Outlet />
    </>
  );
}
