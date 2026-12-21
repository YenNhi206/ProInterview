/**
 * CV có cả tệp gốc và nội dung soạn trên web thì phân tích bản nào.
 *
 * Dùng bản trên web (`"web"`) khi đã có mục kinh nghiệm / dự án / học vấn và thêm ít nhất một mục khác. Mới điền vài
 * dòng (vd. chỉ có tóm tắt, hoặc kỹ năng editor tự lấy từ tệp) thì vẫn dùng tệp gốc, tránh chấm một CV gần như trống.
 */
const filled = (v) => String(v ?? "").trim() !== "";

export function cvAnalysisSource(cv) {
  if (!cv?.fileUrl) return "web";
  const c = cv.content ?? {};
  const work = [
    ...(c.experiences ?? []).flatMap((e) => [e.position, e.company, e.description, ...(e.bullets ?? [])]),
    ...(c.projects ?? []).flatMap((p) => [p.name, p.description]),
  ].some(filled);
  const education = (c.educations ?? []).some((e) => filled(e.institution) || filled(e.degree));
  const others = [filled(c.summary), (c.skills ?? []).some(filled), (c.certifications ?? []).some((x) => filled(x.name))];
  if (!work && !education) return "file";
  return [work, education, ...others].filter(Boolean).length >= 2 ? "web" : "file";
}
