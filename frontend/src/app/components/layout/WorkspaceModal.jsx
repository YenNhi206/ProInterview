import { createPortal } from "react-dom";

export const WORKSPACE_MODAL_ROOT_ID = "workspace-modal-root";

/**
 * Đưa hộp thoại của trang trong khu làm việc ra chỗ đặt riêng của WorkspaceShell (ngoài <main>).
 * <main> có `z-[1]` nên hộp thoại nằm trong trang luôn bị thanh bên và thanh trên (z 30–40) đè lên,
 * nền mờ không phủ hết màn hình. Chỗ đặt vẫn nằm trong `.mentor-workspace` và bọc `.mentor-role-shell`,
 * nên phông chữ và CSS giao diện sáng / tối của khu làm việc vẫn áp dụng (khác portal thẳng ra body).
 * Ngoài WorkspaceShell thì rơi về document.body.
 */
export function WorkspaceModal({ children }) {
  if (typeof document === "undefined") return null;
  const host = document.getElementById(WORKSPACE_MODAL_ROOT_ID) || document.body;
  return createPortal(
    <div className="mentor-role-shell" data-mentor-content>
      {children}
    </div>,
    host,
  );
}
