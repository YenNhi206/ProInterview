// `_devOnlyGuard.js` (nạp .env + chặn production) chỉ import khi chạy từ dòng lệnh, ở cuối file:
// test import module này không bị .env ghi đè biến môi trường (bẫy trong CLAUDE.md).
/**
 * Seed 2 buổi gặp live 08:00–09:00 để test phòng họp (`npm run seed:meeting-test`):
 *   1. Buổi mentor: `candidate.mentee@prointerview.vn` ↔ mentor `mentor.tu@prointerview.vn`
 *      (Booking mock_interview 60 phút, đã thanh toán, đã xác nhận) → /meeting/:bookingId
 *   2. Buổi doanh nghiệp: `candidate.demo@prointerview.vn` ↔ FPT Software (`hr.fpt@prointerview.vn`),
 *      vòng 2 "Vòng kỹ thuật" 60 phút của gói luyện, có rubric → /practice-meeting/:practiceId/:roundId
 * Hai buổi dùng 2 ứng viên khác nhau vì một ứng viên không thể có 2 buổi chồng giờ.
 *
 * Gọi `seedStagingDemo()` trước (chạy lại được) để có công ty, mentor, ứng viên, gói luyện.
 * Chạy lại được: xóa booking seed cũ, đặt lại vòng 2 về `scheduled` (xóa kết quả nếu đã test).
 *
 * Env: MEETING_DATE (DD/MM/YYYY; mặc định hôm nay nếu chưa tới 08:00, ngược lại ngày mai),
 *      MEETING_TIME (mặc định 08:00), TARGET_MONGO_URI (staging).
 * Mật khẩu mọi tài khoản: Password123!
 */
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { Mentor } from "../models/Mentor.js";
import { Booking } from "../models/Booking.js";
import { Payment } from "../models/Payment.js";
import { Company } from "../models/Company.js";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { seedStagingDemo } from "./seedStagingDemo.js";
import { seedRolePagesDemo } from "./seedRolePagesDemo.js";

export const MEETING_TEST_REF_PREFIX = "SEED-MEET";
export const MEETING_TEST_MENTEE_EMAIL = "candidate.mentee@prointerview.vn";
export const MEETING_TEST_MENTOR_EMAIL = "mentor.tu@prointerview.vn";
export const MEETING_TEST_CANDIDATE_EMAIL = "candidate.demo@prointerview.vn";
export const MEETING_TEST_COMPANY_EMAIL = "hr.fpt@prointerview.vn";
const PASSWORD = "Password123!";
const DURATION_MINUTES = 60;

const pad2 = (n) => String(n).padStart(2, "0");
const dmy = (d) => `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;

/** Hôm nay nếu chưa tới giờ bắt đầu, ngược lại ngày mai (giờ server; production/staging đặt TZ=Asia/Ho_Chi_Minh). */
export function defaultMeetingDate(timeSlot = "08:00", now = new Date()) {
  const [h, m] = timeSlot.split(":").map(Number);
  const start = new Date(now);
  start.setHours(h, m || 0, 0, 0);
  if (now < start) return dmy(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return dmy(tomorrow);
}

async function ensureMentee() {
  let user = await User.findOne({ email: MEETING_TEST_MENTEE_EMAIL });
  if (!user) {
    user = await User.create({
      email: MEETING_TEST_MENTEE_EMAIL,
      name: "Trần Minh Anh",
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      role: "customer",
      desiredPosition: "Frontend Developer",
      isEmailVerified: true,
      isActive: true,
    });
  }
  return user;
}

async function seedMentorBooking({ date, timeSlot }) {
  const mentorUser = await User.findOne({ email: MEETING_TEST_MENTOR_EMAIL });
  const mentor = mentorUser && (await Mentor.findOne({ userId: mentorUser._id }));
  if (!mentor) throw new Error(`Không tìm thấy hồ sơ mentor ${MEETING_TEST_MENTOR_EMAIL}.`);
  const mentee = await ensureMentee();

  const oldBookings = await Booking.find({ paymentRef: { $regex: `^${MEETING_TEST_REF_PREFIX}-` } }).select("_id").lean();
  if (oldBookings.length) {
    await Payment.deleteMany({ referenceModel: "Booking", referenceId: { $in: oldBookings.map((b) => b._id) } });
    await Booking.deleteMany({ _id: { $in: oldBookings.map((b) => b._id) } });
  }
  // Giải phóng khung giờ nếu mentor đã có booking khác đúng giờ này (unique mentorId + date + timeSlot).
  const clash = await Booking.findOne({ mentorId: mentor._id, date, timeSlot }).lean();
  if (clash) throw new Error(`Mentor đã có booking ${clash._id} lúc ${date} ${timeSlot}. Đổi MEETING_TIME hoặc xóa booking đó.`);

  const price = Number(mentor.pricePerHour) > 0 ? Number(mentor.pricePerHour) : 350_000;
  const platformFeeRate = 0.3;
  const platformFee = Math.round(price * platformFeeRate);
  const paidAt = new Date(Date.now() - 86_400_000);
  const paymentRef = `${MEETING_TEST_REF_PREFIX}-${date.replace(/\//g, "")}-${timeSlot.replace(":", "")}`;

  const booking = await Booking.create({
    userId: mentee._id,
    mentorId: mentor._id,
    date,
    timeSlot,
    durationMinutes: DURATION_MINUTES,
    timezone: "Asia/Ho_Chi_Minh",
    sessionType: "mock_interview",
    notes:
      "Em ứng tuyển vị trí Frontend Developer (React) tại một công ty sản phẩm. Mong anh phỏng vấn thử vòng kỹ thuật " +
      "(React hooks, state management, tối ưu hiệu năng) và góp ý cách trả lời câu hỏi hành vi theo STAR.",
    status: "confirmed",
    paymentStatus: "paid",
    paymentMethod: "transfer",
    paymentRef,
    paidAt,
    price,
    platformFeeRate,
    platformFee,
    vat: Math.round((price * 0.1) / 1.1),
    totalAmount: price,
  });
  await Payment.create({
    userId: mentee._id,
    type: "booking",
    referenceModel: "Booking",
    referenceId: booking._id,
    amount: price,
    provider: "transfer",
    providerRef: paymentRef,
    status: "success",
    paidAt,
    providerResponse: { channel: "bank_transfer", forceConfirm: true, forceNote: "Seed test phòng họp" },
  });
  return { booking, mentee, mentorUser };
}

async function seedCompanyRound({ date, timeSlot }) {
  const candidate = await User.findOne({ email: MEETING_TEST_CANDIDATE_EMAIL }).lean();
  const company = await Company.findOne({ slug: "fpt-software" }).lean();
  const practice = candidate && company
    ? await CompanyPractice.findOne({ candidateId: candidate._id, companyId: company._id, status: "active" })
    : null;
  if (!practice) throw new Error("Không tìm thấy gói luyện FPT đang active của candidate.demo (seed:demo-staging).");

  const rounds = await CompanyPracticeRound.find({ practiceId: practice._id }).sort({ order: 1 });
  const target = rounds.find((r) => r.order === 2) ?? rounds.find((r) => r.status !== "done");
  if (!target) throw new Error("Gói luyện FPT không còn vòng nào để đặt lịch.");

  const clash = await CompanyPracticeRound.findOne({
    _id: { $ne: target._id }, jobPostId: target.jobPostId, date, timeSlot, status: "scheduled",
  }).lean();
  if (clash) throw new Error(`Job đã có vòng ${clash._id} đặt lúc ${date} ${timeSlot}. Đổi MEETING_TIME.`);

  // Vòng trước phải có kết quả để vòng này hợp lệ; vòng sau khóa lại (nếu lần test trước đã mở).
  Object.assign(target, {
    status: "scheduled",
    date,
    timeSlot,
    scheduledAt: new Date(),
    reminderSentAt: null,
    outcome: null,
    rubricScores: [],
    feedback: {},
    interviewerName: "",
    outcomeRecordedBy: null,
    doneAt: undefined,
    noShowBy: null,
    noShowAt: null,
    staleFlaggedAt: null,
    guestLink: {},
    companyEarningsCreditedAt: undefined,
    earningsNetAmount: undefined,
    earningsClearAt: undefined,
    earningsClearedAt: undefined,
    earningsClearFailedAt: undefined,
  });
  await target.save();
  await CompanyPracticeRound.updateMany(
    { practiceId: practice._id, order: { $gt: target.order }, status: { $in: ["open", "scheduled", "done"] } },
    {
      $set: { status: "locked", date: "", timeSlot: "", outcome: null, rubricScores: [], feedback: {} },
      $unset: { doneAt: 1, scheduledAt: 1, companyEarningsCreditedAt: 1, earningsNetAmount: 1, earningsClearAt: 1, earningsClearedAt: 1 },
    },
  );
  if (practice.status !== "active") {
    practice.status = "active";
    await practice.save();
  }
  return { practice, round: target };
}

export async function seedMeetingTest({ date, timeSlot = "08:00", shouldDisconnect = false } = {}) {
  await seedStagingDemo();
  const day = date || defaultMeetingDate(timeSlot);
  const mentorPart = await seedMentorBooking({ date: day, timeSlot });
  const companyPart = await seedCompanyRound({ date: day, timeSlot });
  await seedRolePagesDemo({ menteeEmail: MEETING_TEST_MENTEE_EMAIL });

  console.log(`\n✅ Seed test phòng họp: ${day} ${timeSlot}–${pad2(Number(timeSlot.slice(0, 2)) + 1)}${timeSlot.slice(2)} (mở phòng từ 15 phút trước)`);
  console.log(`   Mật khẩu mọi tài khoản: ${PASSWORD}\n`);
  console.log("1) Buổi với mentor (Booking mock_interview, đã thanh toán, đã xác nhận)");
  console.log(`   Ứng viên: ${MEETING_TEST_MENTEE_EMAIL} → /session/${mentorPart.booking._id} → Vào phòng`);
  console.log(`   Mentor:   ${MEETING_TEST_MENTOR_EMAIL} → /mentor/schedule → check-in webcam → /meeting/${mentorPart.booking._id}`);
  console.log("2) Buổi với doanh nghiệp (FPT Software, vòng 2 Vòng kỹ thuật, có rubric)");
  console.log(`   Ứng viên: ${MEETING_TEST_CANDIDATE_EMAIL} → /practice-meeting/${companyPart.practice._id}/${companyPart.round._id}`);
  console.log(`   Công ty:  ${MEETING_TEST_COMPANY_EMAIL} → /company/practices/${companyPart.practice._id}/rounds/${companyPart.round._id}/meeting`);
  console.log("   Sau giờ bắt đầu: công ty ghi kết quả + chấm rubric; vòng 3 mở khi vòng 2 đạt.\n");

  if (shouldDisconnect) await mongoose.disconnect();
  return { date: day, timeSlot, booking: mentorPart.booking, practice: companyPart.practice, round: companyPart.round };
}

if (process.argv[1] && process.argv[1].endsWith("seedMeetingTest.js")) {
  import("./_devOnlyGuard.js")
    .then(() => seedMeetingTest({
      date: process.env.MEETING_DATE?.trim() || undefined,
      timeSlot: process.env.MEETING_TIME?.trim() || "08:00",
      shouldDisconnect: true,
    }))
    .catch(async (err) => {
      console.error("❌ Seed test phòng họp thất bại:", err?.message || err);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    });
}
