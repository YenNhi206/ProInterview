/**
 * Đường dẫn "vào từ đâu" cho khu mentor: ghi các trang đã đi qua trong tab (sessionStorage),
 * để trang chi tiết hiện đúng trang trước đó (Nhu cầu mentee › Chi tiết buổi hẹn) thay vì một đường cố định.
 * Vào trang danh sách gốc (menu bên trái) thì làm lại từ đầu; quay lại trang đã có trong vết thì cắt phần sau.
 */
const KEY = "prointerview_mentor_trail";
const MAX = 6;

/** Trang danh sách gốc ở menu mentor: vào đây là bắt đầu vết mới. */
const ROOTS = {
  "/mentor/dashboard": "Tổng quan",
  "/mentor/schedule": "Lịch làm việc",
  "/mentor/requests": "Nhu cầu mentee",
  "/mentor/learning-paths": "Lộ trình học",
  "/mentor/finance": "Tài chính",
  "/mentor/analytics": "Phân tích",
  "/mentor/reviews": "Đánh giá",
  "/mentor/courses": "Khóa học",
};

const DETAIL_LABELS = [
  [/^\/mentor\/requests\/[^/]+$/, "Chi tiết nhu cầu"],
  [/^\/mentor\/meeting-detail\/[^/]+$/, "Chi tiết buổi hẹn"],
  [/^\/mentor\/learning-paths\/new$/, "Soạn lộ trình"],
  [/^\/mentor\/learning-paths\/[^/]+\/edit$/, "Chi tiết lộ trình"],
  [/^\/mentor\/courses\/[^/]+\/edit$/, "Soạn khóa học"],
  [/^\/mentor\/session-feedback\/[^/]+$/, "Chấm buổi"],
];

export function trailLabel(pathname) {
  const path = String(pathname || "").replace(/\/+$/, "") || "/";
  if (ROOTS[path]) return ROOTS[path];
  const hit = DETAIL_LABELS.find(([re]) => re.test(path));
  return hit ? hit[1] : "";
}

function read(storage) {
  try {
    const list = JSON.parse(storage?.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((e) => e && typeof e.pathname === "string") : [];
  } catch {
    return [];
  }
}

function write(storage, list) {
  try {
    storage?.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    /* sessionStorage đầy / bị chặn: bỏ qua, trang dùng đường dẫn mặc định */
  }
}

const defaultStorage = () => (typeof window !== "undefined" ? window.sessionStorage : null);

/** Ghi trang vừa mở vào vết. */
export function recordTrail(pathname, search = "", storage = defaultStorage()) {
  if (!trailLabel(pathname)) return;
  const entry = { pathname, search: search || "" };
  if (ROOTS[pathname.replace(/\/+$/, "")]) {
    write(storage, [entry]);
    return;
  }
  const list = read(storage);
  const at = list.findIndex((e) => e.pathname === pathname);
  if (at >= 0) {
    list.length = at;
  }
  list.push(entry);
  write(storage, list);
}

/**
 * Các trang trước trang hiện tại, cũ → mới: [{ label, to }]. Rỗng khi mở thẳng (chưa có vết).
 * Gọi lúc render, trước khi trang hiện tại được ghi.
 */
export function trailBefore(pathname, storage = defaultStorage()) {
  const list = read(storage);
  const at = list.findIndex((e) => e.pathname === pathname);
  const before = at >= 0 ? list.slice(0, at) : list;
  return before.slice(-3).map((e) => ({ label: trailLabel(e.pathname), to: `${e.pathname}${e.search}` })).filter((c) => c.label);
}
