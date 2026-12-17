/**
 * Đối tượng bị tác động của một dòng nhật ký thao tác (`/admin/audit-log`), ví dụ "Tin tuyển dụng: Backend Developer".
 *
 * Nhật ký chỉ lưu `method` + `path` (có mã id) và body đã che; tên được tra lúc đọc theo đoạn `<tài nguyên>/<id>`
 * đầu tiên trong đường dẫn, nên dòng ghi từ trước cũng có tên. Bản ghi đã bị xóa thì không có `target`.
 * Thao tác tạo mới (không có id) lấy tên từ body (`title`, `name`, `text`).
 */
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { Mentor } from "../models/Mentor.js";
import { Company } from "../models/Company.js";
import { JobPost } from "../models/JobPost.js";
import { CompanyRubric } from "../models/CompanyRubric.js";
import { QuestionBank } from "../models/QuestionBank.js";
import { Course } from "../models/Course.js";
import { InterviewScript } from "../models/InterviewScript.js";
import { Report } from "../models/Report.js";
import { Review } from "../models/Review.js";
import { PayoutRequest } from "../models/PayoutRequest.js";
import { Payment } from "../models/Payment.js";
import { Booking } from "../models/Booking.js";
import { LearningPath } from "../models/LearningPath.js";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { Application } from "../models/Application.js";
import { Enrollment } from "../models/Enrollment.js";
import { CartOrder } from "../models/CartOrder.js";

const vnd = (n) => `${Math.round(Number(n) || 0).toLocaleString("vi-VN")}đ`;
const clip = (s, max = 80) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

const PAYMENT_TYPE_LABELS = {
  booking: "booking",
  course: "khóa học",
  cart: "giỏ hàng",
  subscription: "gói Pro / Elite",
  learning_path: "lộ trình",
  company_practice: "gói luyện công ty",
};

/** Tài nguyên trong đường dẫn → cách tra tên. `label(doc)` trả chuỗi rỗng thì bỏ qua. */
const RESOURCES = {
  users: { kind: "Người dùng", model: User, select: "name email", label: (d) => d.name || d.email },
  mentors: { kind: "Mentor", model: Mentor, select: "name", label: (d) => d.name },
  companies: { kind: "Công ty", model: Company, select: "name", label: (d) => d.name },
  jobs: { kind: "Tin tuyển dụng", model: JobPost, select: "title", label: (d) => d.title },
  rubrics: { kind: "Rubric", model: CompanyRubric, select: "title", label: (d) => d.title },
  questions: { kind: "Câu hỏi", model: QuestionBank, select: "text", label: (d) => clip(d.text) },
  "company-questions": { kind: "Câu hỏi công ty", model: QuestionBank, select: "text", label: (d) => clip(d.text) },
  courses: { kind: "Khóa học", model: Course, select: "title", label: (d) => d.title },
  "interview-scripts": { kind: "Kịch bản phỏng vấn", model: InterviewScript, select: "title", label: (d) => d.title },
  reports: { kind: "Báo cáo vi phạm", model: Report, select: "reason targetType", label: (d) => clip(d.reason) },
  reviews: {
    kind: "Đánh giá",
    model: Review,
    select: "rating comment",
    label: (d) => [d.rating ? `${d.rating}★` : "", clip(d.comment, 60)].filter(Boolean).join(" · "),
  },
  payouts: {
    kind: "Yêu cầu rút tiền",
    model: PayoutRequest,
    select: "amount mentorId companyId",
    populate: [{ path: "mentorId", select: "name" }, { path: "companyId", select: "name" }],
    label: (d) => [vnd(d.amount), d.mentorId?.name || d.companyId?.name].filter(Boolean).join(" · "),
  },
  payments: {
    kind: "Giao dịch",
    model: Payment,
    select: "amount type userId",
    populate: [{ path: "userId", select: "name" }],
    label: (d) => [PAYMENT_TYPE_LABELS[d.type] || d.type, vnd(d.amount), d.userId?.name].filter(Boolean).join(" · "),
  },
  bookings: {
    kind: "Booking",
    model: Booking,
    select: "date timeSlot totalAmount mentorId",
    populate: [{ path: "mentorId", select: "name" }],
    label: (d) => [d.mentorId?.name, [d.timeSlot, d.date].filter(Boolean).join(" "), vnd(d.totalAmount)].filter(Boolean).join(" · "),
  },
  "learning-paths": { kind: "Lộ trình", model: LearningPath, select: "title", label: (d) => d.title },
  "company-practices": { kind: "Gói luyện", model: CompanyPractice, select: "jobTitle", label: (d) => d.jobTitle },
  practices: { kind: "Gói luyện", model: CompanyPractice, select: "jobTitle", label: (d) => d.jobTitle },
  applications: { kind: "Đơn ứng tuyển", model: Application, select: "jobTitle", label: (d) => d.jobTitle },
  enrollments: {
    kind: "Ghi danh khóa học",
    model: Enrollment,
    select: "courseId pricePaid",
    populate: [{ path: "courseId", select: "title" }],
    label: (d) => [d.courseId?.title, vnd(d.pricePaid)].filter(Boolean).join(" · "),
  },
  "cart-orders": { kind: "Đơn giỏ hàng", model: CartOrder, select: "totalAmount", label: (d) => vnd(d.totalAmount) },
};

/** Tên loại đối tượng khi tạo mới (đường dẫn kết thúc ở tài nguyên, không có id). */
const CREATE_KINDS = {
  jobs: "Tin tuyển dụng",
  rubrics: "Rubric",
  questions: "Câu hỏi",
  "interview-scripts": "Kịch bản phỏng vấn",
  companies: "Công ty",
};

const PREFIX = /^\/api\/(?:admin|moderator|company|mentor)\//;

/** `{ resource, id }` của đoạn `<tài nguyên>/<id>` đầu tiên, hoặc `{ resource }` khi tạo mới. */
export function parseAuditPath(path) {
  const rest = String(path || "").split("?")[0].replace(/^\/api\/users\//, "/api/admin/users/").replace(PREFIX, "");
  const parts = rest.split("/").filter(Boolean);
  for (let i = 0; i < parts.length; i += 1) {
    if (RESOURCES[parts[i]] && parts[i + 1] && mongoose.isValidObjectId(parts[i + 1])) {
      return { resource: parts[i], id: parts[i + 1] };
    }
  }
  if (parts.length === 1 && CREATE_KINDS[parts[0]]) return { resource: parts[0] };
  return null;
}

function createTarget(resource, body) {
  const name = body?.title || body?.name || body?.text;
  if (!name || typeof name !== "string" || name === "[redacted]") return "";
  return `${CREATE_KINDS[resource]}: ${clip(name)}`;
}

/** Gắn `target` (chuỗi, có thể rỗng) vào mỗi dòng nhật ký; tra DB theo lô, mỗi loại tài nguyên 1 truy vấn. */
export async function attachAuditTargets(entries) {
  const refs = entries.map((e) => parseAuditPath(e?.details?.path));
  const idsByResource = new Map();
  refs.forEach((ref) => {
    if (!ref?.id) return;
    if (!idsByResource.has(ref.resource)) idsByResource.set(ref.resource, new Set());
    idsByResource.get(ref.resource).add(ref.id);
  });

  const docs = new Map();
  await Promise.all(
    [...idsByResource.entries()].map(async ([resource, ids]) => {
      const cfg = RESOURCES[resource];
      let q = cfg.model.find({ _id: { $in: [...ids] } }).select(cfg.select);
      for (const p of cfg.populate || []) q = q.populate(p);
      try {
        for (const d of await q.lean()) docs.set(`${resource}:${d._id}`, d);
      } catch {
        // Tra tên lỗi không được làm hỏng trang nhật ký; dòng đó chỉ không có tên đối tượng.
      }
    }),
  );

  return entries.map((entry, i) => {
    const ref = refs[i];
    let target = "";
    if (ref?.id) {
      const doc = docs.get(`${ref.resource}:${ref.id}`);
      const name = doc ? RESOURCES[ref.resource].label(doc) : "";
      if (name) target = `${RESOURCES[ref.resource].kind}: ${name}`;
    } else if (ref?.resource) {
      target = createTarget(ref.resource, entry?.details?.body);
    }
    const amount = entry?.details?.body?.amount;
    if (!target && typeof amount === "number" && amount > 0) target = `Số tiền: ${vnd(amount)}`;
    return { ...entry, target };
  });
}
