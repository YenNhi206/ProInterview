/**
 * Company Interview Practice — phía Company Moderator (đơn V4: CM-05, CM-06).
 *
 * Route `/api/company/*` đã qua `authJwt` + `requireCompanyModerator` (công ty `suspended` → 403),
 * nên `companyId` lấy từ `req.companyId`; job / gói công ty khác trả 404.
 *
 * CP-04 (CM-05): quy trình của job
 *   - `GET  /api/company/jobs/:id/practice-program`
 *   - `PUT  /api/company/jobs/:id/practice-program` { enabled, price, rounds[], availableSlots, blockedDates, recurringSchedule }
 *   - `POST /api/company/jobs/:id/practice-program/copy` { fromJobId } — chép từ job khác cùng công ty (Q1), luôn tắt bán
 *   Bật bán (`enabled = true`) bắt buộc: price > 0, ≥ 1 vòng, đã khai báo lịch (khác mentor: chưa khai báo lịch
 *   không có nghĩa là mở mọi giờ), job `draft` / `published` (không `closed` / `hidden`, Q7, Q20).
 *   Gói đã bán không đổi khi sửa quy trình (gói chụp `roundsSnapshot`).
 */
import mongoose from "mongoose";
import Joi from "joi";
import { JobPost } from "../models/JobPost.js";
import { CompanyRubric } from "../models/CompanyRubric.js";
import {
  PRACTICE_MAX_ROUNDS,
  PRACTICE_MAX_ROUND_MINUTES,
  PRACTICE_MIN_ROUND_MINUTES,
} from "../models/CompanyPractice.js";
import { httpError } from "../utils/apiErrors.js";

/** Job ở trạng thái này mới bật bán được. */
export const PRACTICE_SELLABLE_JOB_STATUSES = ["draft", "published"];
export const PRACTICE_MAX_PRICE = 100_000_000;
const MAX_SLOTS_PER_DAY = 24;
const MAX_DATED_DAYS = 120;

const TIME_SLOT = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_KEY = /^(\d{2})\/(\d{2})\/(\d{4})$/;

function assertJobId(value) {
  if (!mongoose.isValidObjectId(value)) throw httpError(400, "Mã tin tuyển dụng không hợp lệ.");
}

async function loadCompanyJob(companyId, jobId) {
  assertJobId(jobId);
  const job = await JobPost.findOne({ _id: jobId, companyId }).lean();
  if (!job) throw httpError(404, "Không tìm thấy tin tuyển dụng.");
  return job;
}

/** "5/12/2026" hoặc "2026-12-05" → "05/12/2026"; sai → "". */
export function normalizePracticeDate(raw) {
  const s = String(raw ?? "").trim();
  let d, m, y;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) [, y, m, d] = iso.map(Number);
  else {
    const parts = s.split("/").map((p) => Number(p));
    if (parts.length !== 3 || parts.some((p) => !Number.isInteger(p))) return "";
    [d, m, y] = parts;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return "";
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

function normalizeSlots(slots) {
  const out = [...new Set((slots || []).map((s) => String(s).trim()))];
  if (out.some((s) => !TIME_SLOT.test(s))) throw httpError(400, "Khung giờ phải có dạng HH:mm (ví dụ 19:00).");
  return out.sort();
}

const roundSchema = Joi.object({
  name: Joi.string().trim().min(1).max(120).required(),
  durationMinutes: Joi.number().integer().min(PRACTICE_MIN_ROUND_MINUTES).max(PRACTICE_MAX_ROUND_MINUTES).default(60),
  description: Joi.string().trim().allow("").max(2000).default(""),
  rubricId: Joi.string().allow(null, "").default(null),
});

const programSchema = Joi.object({
  enabled: Joi.boolean().default(false),
  price: Joi.number().integer().min(0).max(PRACTICE_MAX_PRICE).default(0),
  rounds: Joi.array().items(roundSchema).max(PRACTICE_MAX_ROUNDS).default([]),
  availableSlots: Joi.object().pattern(Joi.string(), Joi.array().items(Joi.string()).max(MAX_SLOTS_PER_DAY)).default({}),
  blockedDates: Joi.array().items(Joi.string()).max(366).default([]),
  recurringSchedule: Joi.array()
    .items(Joi.object({
      dayOfWeek: Joi.number().integer().min(0).max(6).required(),
      slots: Joi.array().items(Joi.string()).max(MAX_SLOTS_PER_DAY).default([]),
    }))
    .max(7)
    .default([]),
});

const FIELD_LABELS = {
  enabled: "trạng thái mở bán",
  price: `giá trọn gói (số nguyên 0–${PRACTICE_MAX_PRICE.toLocaleString("vi-VN")}đ)`,
  rounds: `các vòng (tối đa ${PRACTICE_MAX_ROUNDS} vòng; tên ≤ 120 ký tự; thời lượng ${PRACTICE_MIN_ROUND_MINUTES}–${PRACTICE_MAX_ROUND_MINUTES} phút)`,
  availableSlots: "lịch theo ngày",
  blockedDates: "ngày nghỉ",
  recurringSchedule: "lịch hằng tuần (thứ 0–6)",
};

function validateProgram(body) {
  const { error, value } = programSchema.validate(body ?? {}, { abortEarly: true, stripUnknown: true, convert: true });
  if (error) {
    const field = String(error.details[0]?.path?.[0] ?? "");
    throw httpError(400, FIELD_LABELS[field] ? `Quy trình chưa hợp lệ: ${FIELD_LABELS[field]}.` : "Quy trình chưa hợp lệ.");
  }
  return value;
}

/** Lịch đã khai báo: có ít nhất một khung giờ theo ngày hoặc theo tuần. */
export function hasDeclaredSchedule(program) {
  const dated = program?.availableSlots instanceof Map
    ? [...program.availableSlots.values()]
    : Object.values(program?.availableSlots ?? {});
  return dated.some((slots) => slots?.length > 0) || (program?.recurringSchedule ?? []).some((r) => r.slots?.length > 0);
}

async function assertRubricsAttachable(companyId, job, rounds) {
  const ids = [...new Set(rounds.map((r) => r.rubricId).filter(Boolean))];
  if (!ids.length) return;
  if (ids.some((id) => !mongoose.isValidObjectId(id))) throw httpError(400, "Mã rubric không hợp lệ.");
  const rubrics = await CompanyRubric.find({ _id: { $in: ids }, companyId }).select("status roleCategory").lean();
  if (rubrics.length !== ids.length) throw httpError(400, "Không tìm thấy rubric của công ty bạn.");
  if (rubrics.some((r) => r.status !== "approved")) throw httpError(400, "Chỉ gắn được rubric đã được Platform Moderator duyệt.");
  if (rubrics.some((r) => r.roleCategory !== job.roleCategory)) {
    throw httpError(400, "Rubric phải cùng nhóm vị trí (roleCategory) với tin tuyển dụng.");
  }
}

function assertSellable(job, program) {
  if (!program.enabled) return;
  if (!PRACTICE_SELLABLE_JOB_STATUSES.includes(job.status)) {
    throw httpError(400, "Tin đã đóng hoặc đang bị ẩn nên không mở bán gói luyện được.");
  }
  if (!(program.price > 0)) throw httpError(400, "Nhập giá trọn gói lớn hơn 0 trước khi mở bán.");
  if (!program.rounds.length) throw httpError(400, "Thêm ít nhất 1 vòng phỏng vấn trước khi mở bán.");
  if (!hasDeclaredSchedule(program)) throw httpError(400, "Khai báo lịch (khung giờ theo ngày hoặc theo tuần) trước khi mở bán.");
}

/** Chuẩn hoá lịch: ngày dd/mm/yyyy, khung giờ HH:mm, bỏ trùng, gộp thứ trùng. */
function normalizeSchedule(value) {
  const availableSlots = {};
  const entries = Object.entries(value.availableSlots ?? {});
  if (entries.length > MAX_DATED_DAYS) throw httpError(400, `Lịch theo ngày tối đa ${MAX_DATED_DAYS} ngày.`);
  for (const [rawDate, slots] of entries) {
    const key = normalizePracticeDate(rawDate);
    if (!key) throw httpError(400, `Ngày "${rawDate}" không hợp lệ (dạng dd/mm/yyyy).`);
    const clean = normalizeSlots(slots);
    if (clean.length) availableSlots[key] = [...new Set([...(availableSlots[key] ?? []), ...clean])].sort();
  }
  const blockedDates = [...new Set(value.blockedDates.map((raw) => {
    const key = normalizePracticeDate(raw);
    if (!key) throw httpError(400, `Ngày nghỉ "${raw}" không hợp lệ (dạng dd/mm/yyyy).`);
    return key;
  }))];
  const byDay = new Map();
  for (const r of value.recurringSchedule) {
    byDay.set(r.dayOfWeek, [...new Set([...(byDay.get(r.dayOfWeek) ?? []), ...normalizeSlots(r.slots)])].sort());
  }
  const recurringSchedule = [...byDay.entries()]
    .filter(([, slots]) => slots.length)
    .sort(([a], [b]) => a - b)
    .map(([dayOfWeek, slots]) => ({ dayOfWeek, slots }));
  return { availableSlots, blockedDates, recurringSchedule };
}

export function practiceProgramDTO(job) {
  const p = job.practiceProgram ?? {};
  const slots = p.availableSlots instanceof Map ? Object.fromEntries(p.availableSlots) : (p.availableSlots ?? {});
  return {
    jobId: String(job._id),
    jobTitle: job.title,
    jobStatus: job.status,
    canEnable: PRACTICE_SELLABLE_JOB_STATUSES.includes(job.status),
    enabled: Boolean(p.enabled),
    price: p.price ?? 0,
    rounds: [...(p.rounds ?? [])]
      .sort((a, b) => a.order - b.order)
      .map((r) => ({
        order: r.order,
        name: r.name,
        durationMinutes: r.durationMinutes,
        description: r.description || "",
        rubricId: r.rubricId ? String(r.rubricId) : "",
      })),
    availableSlots: slots,
    blockedDates: p.blockedDates ?? [],
    recurringSchedule: (p.recurringSchedule ?? []).map((r) => ({ dayOfWeek: r.dayOfWeek, slots: r.slots ?? [] })),
    hasSchedule: hasDeclaredSchedule(p),
    updatedAt: p.updatedAt ?? null,
  };
}

export async function getPracticeProgram(companyId, jobId) {
  return practiceProgramDTO(await loadCompanyJob(companyId, jobId));
}

/** Ghi đè toàn bộ quy trình của job (PUT). Vòng đánh số theo thứ tự gửi lên. */
export async function savePracticeProgram(companyId, userId, jobId, body) {
  const job = await loadCompanyJob(companyId, jobId);
  const value = validateProgram(body);
  const rounds = value.rounds.map((r, i) => ({
    order: i + 1,
    name: r.name,
    durationMinutes: r.durationMinutes,
    description: r.description,
    rubricId: r.rubricId || null,
  }));
  const program = { enabled: value.enabled, price: value.price, rounds, ...normalizeSchedule(value) };
  assertSellable(job, program);
  await assertRubricsAttachable(companyId, job, rounds);

  const updated = await JobPost.findOneAndUpdate(
    { _id: job._id, companyId },
    { $set: { practiceProgram: { ...program, updatedAt: new Date(), updatedBy: userId } } },
    { new: true, runValidators: true },
  ).lean();
  if (!updated) throw httpError(404, "Không tìm thấy tin tuyển dụng.");
  return practiceProgramDTO(updated);
}

/** Chép quy trình từ job khác cùng công ty (Q1). Bản chép luôn tắt bán để Company Moderator xem lại. */
export async function copyPracticeProgram(companyId, userId, jobId, body = {}) {
  const fromJobId = String(body?.fromJobId ?? "").trim();
  if (!fromJobId) throw httpError(400, "Chọn tin tuyển dụng để sao chép quy trình.");
  if (fromJobId === String(jobId)) throw httpError(400, "Không sao chép quy trình từ chính tin này.");
  const [job, source] = await Promise.all([loadCompanyJob(companyId, jobId), loadCompanyJob(companyId, fromJobId)]);
  const p = source.practiceProgram ?? {};
  if (!p.rounds?.length) throw httpError(400, "Tin nguồn chưa có quy trình để sao chép.");
  // Rubric chỉ giữ khi cùng nhóm vị trí với job đích (quyết định 9).
  const keepRubric = source.roleCategory === job.roleCategory;
  const copy = {
    enabled: false,
    price: p.price ?? 0,
    rounds: p.rounds.map((r) => ({
      order: r.order,
      name: r.name,
      durationMinutes: r.durationMinutes,
      description: r.description || "",
      rubricId: keepRubric ? r.rubricId ?? null : null,
    })),
    availableSlots: p.availableSlots instanceof Map ? Object.fromEntries(p.availableSlots) : (p.availableSlots ?? {}),
    blockedDates: p.blockedDates ?? [],
    recurringSchedule: p.recurringSchedule ?? [],
    updatedAt: new Date(),
    updatedBy: userId,
  };
  const updated = await JobPost.findOneAndUpdate(
    { _id: job._id, companyId },
    { $set: { practiceProgram: copy } },
    { new: true, runValidators: true },
  ).lean();
  return practiceProgramDTO(updated);
}
