/**
 * Seed test phòng họp (`npm run seed:meeting-test`): buổi mentor và vòng doanh nghiệp cùng khung giờ
 * vào được phòng ở cả hai phía; chạy lại không sinh booking trùng và đặt lại vòng đã có kết quả.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { muteConsoleOutput } from "../test_helpers/mongoTestHarness.js";
import { User } from "../models/User.js";
import { Booking } from "../models/Booking.js";
import { Payment } from "../models/Payment.js";
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import {
  seedMeetingTest,
  defaultMeetingDate,
  MEETING_TEST_REF_PREFIX,
  MEETING_TEST_MENTOR_EMAIL,
  MEETING_TEST_CANDIDATE_EMAIL,
  MEETING_TEST_COMPANY_EMAIL,
} from "../scripts/seedMeetingTest.js";
import { startBookingMeeting } from "../services/bookingsService.js";
import { candidateRoundMeeting, companyRoundMeeting } from "../services/companyPracticeRoundsService.js";

const pad2 = (n) => String(n).padStart(2, "0");
const now = new Date();
const today = `${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()}`;
// Khung giờ chứa thời điểm chạy test → đang trong cửa sổ vào phòng.
const slot = `${pad2(now.getHours())}:00`;

describe("Seed test phòng họp mentor + doanh nghiệp", () => {
  let mongod;
  let result;
  let restoreConsole = () => {};

  before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGO_URI = mongod.getUri();
    delete process.env.TARGET_MONGO_URI;
    // Seed in nhiều dòng ra stdout; tắt suốt file vì test "chạy lại" gọi seed lần nữa.
    restoreConsole = muteConsoleOutput();
    result = await seedMeetingTest({ date: today, timeSlot: slot });
  });

  after(async () => {
    restoreConsole();
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it("mặc định: hôm nay nếu chưa tới 08:00, ngược lại ngày mai", () => {
    assert.equal(defaultMeetingDate("08:00", new Date(2026, 11, 6, 7, 30)), "06/12/2026");
    assert.equal(defaultMeetingDate("08:00", new Date(2026, 11, 5, 21, 0)), "06/12/2026");
    assert.equal(defaultMeetingDate("08:00", new Date(2026, 11, 31, 9, 0)), "01/01/2027");
  });

  it("booking mentor 60 phút, đã thanh toán, đã xác nhận, có Payment; ứng viên vào phòng được", async () => {
    const b = result.booking;
    assert.equal(b.date, today);
    assert.equal(b.timeSlot, slot);
    assert.equal(b.durationMinutes, 60);
    assert.equal(b.status, "confirmed");
    assert.equal(b.paymentStatus, "paid");
    assert.equal(await Payment.countDocuments({ referenceId: b._id, status: "success" }), 1);

    const started = await startBookingMeeting(b.userId, String(b._id));
    assert.equal(started.ok, true, started.error);
  });

  it("mentor bị yêu cầu check-in webcam trước khi vào phòng (luồng thật)", async () => {
    const mentorUser = await User.findOne({ email: MEETING_TEST_MENTOR_EMAIL }).lean();
    const res = await startBookingMeeting(mentorUser._id, String(result.booking._id), { asMentor: true });
    assert.equal(res.ok, false);
    assert.equal(res.status, 403);
  });

  it("vòng doanh nghiệp 60 phút cùng khung giờ, có rubric; ứng viên và công ty vào phòng được", async () => {
    const r = result.round;
    assert.equal(r.status, "scheduled");
    assert.equal(r.date, today);
    assert.equal(r.timeSlot, slot);
    assert.equal(r.durationMinutes, 60);
    assert.ok(r.rubricId, "vòng kỹ thuật có rubric để công ty chấm");

    const candidate = await User.findOne({ email: MEETING_TEST_CANDIDATE_EMAIL }).lean();
    const hr = await User.findOne({ email: MEETING_TEST_COMPANY_EMAIL }).lean();
    assert.notEqual(String(candidate._id), String(result.booking.userId), "2 buổi chồng giờ phải là 2 ứng viên khác nhau");

    const asCandidate = await candidateRoundMeeting(candidate, String(result.practice._id), String(r._id));
    assert.ok(asCandidate.meeting);
    const asCompany = await companyRoundMeeting(hr.companyId, hr, String(result.practice._id), String(r._id));
    assert.ok(asCompany.meeting);
  });

  it("chạy lại: không sinh booking trùng, vòng đã có kết quả được đặt lại về scheduled", async () => {
    await CompanyPracticeRound.updateOne({ _id: result.round._id }, { $set: { status: "done", outcome: "passed" } });
    const again = await seedMeetingTest({ date: today, timeSlot: slot });
    assert.equal(await Booking.countDocuments({ paymentRef: { $regex: `^${MEETING_TEST_REF_PREFIX}-` } }), 1);
    assert.equal(await Payment.countDocuments({ type: "booking", providerRef: { $regex: `^${MEETING_TEST_REF_PREFIX}-` } }), 1);
    const round = await CompanyPracticeRound.findById(again.round._id).lean();
    assert.equal(round.status, "scheduled");
    assert.equal(round.outcome, null);
  });
});
