/** Quy mô nhân sự chọn trong form công ty (admin). Giá trị cũ không có ở đây vẫn được giữ nguyên. */
export const COMPANY_SIZE_OPTIONS = [
  { id: "", label: "Chưa rõ" },
  { id: "1-50", label: "1 – 50 nhân sự" },
  { id: "51-200", label: "51 – 200 nhân sự" },
  { id: "201-500", label: "201 – 500 nhân sự" },
  { id: "501-1000", label: "501 – 1.000 nhân sự" },
  { id: "1000+", label: "Trên 1.000 nhân sự" },
];

/**
 * Chuỗi quy mô để hiển thị: "51-200" → "51 – 200 nhân sự".
 * Dữ liệu cũ đã có chữ "nhân sự" thì không gắn thêm lần nữa.
 */
export function formatCompanySize(size) {
  const raw = String(size || "").trim();
  if (!raw) return "";
  const known = COMPANY_SIZE_OPTIONS.find((o) => o.id && o.id === raw);
  if (known) return known.label;
  if (/nhân sự/i.test(raw)) return raw;
  return `${raw.replace(/\s*[-–]\s*/, " – ")} nhân sự`;
}

/** Website để hiển thị, không có giao thức và dấu "/" cuối. */
export function websiteLabel(url) {
  return String(url || "").trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/** Link mở được: dữ liệu cũ thiếu giao thức thì thêm https:// (không thì thành đường dẫn tương đối của trang admin). */
export function websiteHref(url) {
  const v = String(url || "").trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

/**
 * Hệ quả khi khóa công ty, để admin đọc trước khi bấm (CO-01, CP-09b).
 * @param {{ moderator?: {email?: string} | null, openJobs?: number, runningPractices?: number }} company
 */
export function companyLockConsequences(company) {
  const lines = [];
  lines.push(
    company?.moderator?.email
      ? `HR ${company.moderator.email} không vào được khu vực công ty.`
      : "Không mời hoặc nhận lời mời HR được cho tới khi mở lại.",
  );
  const jobs = Number(company?.openJobs) || 0;
  lines.push(jobs ? `${jobs} tin đang tuyển bị ẩn khỏi trang việc làm.` : "Tin tuyển dụng của công ty bị ẩn khỏi trang việc làm.");
  const practices = Number(company?.runningPractices) || 0;
  if (practices) lines.push(`${practices} gói luyện đang chạy bị hủy, ứng viên được hoàn phần vòng chưa học.`);
  return lines;
}
