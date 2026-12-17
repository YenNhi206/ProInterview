/**
 * Dữ liệu mẫu dùng chung cho test Company Interview Practice (CP-03..CP-15).
 * Gọi `initPracticeFixtures()` sau `startMongoHarness()`.
 */
import { mintAccessToken } from "./mongoTestHarness.js";

let seq = 0;
export let M = {};

export async function initPracticeFixtures() {
  M = await import("../models/index.js");
  await Promise.all([
    M.CompanyPractice.init(),
    M.CompanyPracticeRound.init(),
    M.JobPost.init(),
    M.Company.init(),
    M.User.init(),
  ]);
  return M;
}

export function nextSeq() {
  seq += 1;
  return seq;
}

export async function newCompany(overrides = {}) {
  const n = nextSeq();
  return M.Company.create({ name: `Công ty CP ${n}`, slug: `cp-cong-ty-${n}-${Date.now()}`, ...overrides });
}

export async function newCompanyModerator(company, overrides = {}) {
  const n = nextSeq();
  return M.User.create({
    name: `HR ${n}`, email: `cp-hr-${n}-${Date.now()}@test.local`, role: "company_moderator", companyId: company._id, ...overrides,
  });
}

export async function newAdmin() {
  const n = nextSeq();
  return M.User.create({ name: `Admin ${n}`, email: `cp-admin-${n}-${Date.now()}@test.local`, role: "admin" });
}

export async function newCandidate() {
  const n = nextSeq();
  const user = await M.User.create({ name: `Ứng viên ${n}`, email: `cp-uv-${n}-${Date.now()}@test.local`, role: "customer" });
  const cv = await M.CVDocument.create({
    userId: user._id, title: `CV ${n}`, fileUrl: `https://cdn.test/cp-cv-${n}.pdf`, skills: ["Node.js"], isDefault: true,
  });
  return { user, cv };
}

export const THREE_ROUNDS = [
  { order: 1, name: "HR", durationMinutes: 30, description: "Giới thiệu" },
  { order: 2, name: "Kỹ thuật", durationMinutes: 60 },
  { order: 3, name: "Quản lý trực tiếp", durationMinutes: 45 },
];

/** Job đang đăng; mặc định bán gói 3 vòng giá 1.000.000đ, mở 19:00 và 20:00 mọi thứ Bảy (dayOfWeek 5, 0 = Thứ Hai như Mentor). */
export async function newPracticeJob(company, { practiceProgram, ...overrides } = {}) {
  // Gói luyện chỉ bán khi công ty có HR đang hoạt động (A-02): tin mẫu do HR đăng nên tạo HR nếu chưa có.
  const hasHr = await M.User.exists({ companyId: company._id, role: "company_moderator", isActive: { $ne: false } });
  if (!hasHr) await newCompanyModerator(company);
  const n = nextSeq();
  return M.JobPost.create({
    companyId: company._id,
    title: `Backend Developer ${n}`,
    roleCategory: "backend",
    level: "junior",
    status: "published",
    publishedAt: new Date(),
    practiceProgram: practiceProgram === undefined
      ? {
        enabled: true,
        price: 1_000_000,
        rounds: THREE_ROUNDS,
        recurringSchedule: [{ dayOfWeek: 5, slots: ["19:00", "20:00"] }],
      }
      : practiceProgram,
    ...overrides,
  });
}

export function makeCaller(http) {
  return async function call(user, path, method = "GET", body) {
    const res = await fetch(`${http.baseUrl}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(user ? { Authorization: `Bearer ${mintAccessToken(user._id)}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
    return { status: res.status, body: json };
  };
}

/** Thứ Bảy kế tiếp sau `from` (ít nhất `minDaysAhead` ngày), dạng dd/mm/yyyy theo giờ VN. */
export function nextSaturday(minDaysAhead = 2, from = new Date()) {
  const d = new Date(from.getTime() + minDaysAhead * 86400000);
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}
