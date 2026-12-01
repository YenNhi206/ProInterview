/**
 * CP-07 (C-11): đặt lịch và vào phòng vòng luyện công ty.
 * Xong khi: vòng 2 bị chặn khi vòng 1 chưa có kết quả; người không có tài khoản vào phòng bằng link khách;
 * token sai / hết hạn / đã tạo lại → 403; JWT khách chỉ vào được đúng phòng của vòng (SEC-01).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { applyTestEnv, startMongoHarness, stopMongoHarness, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
import {
  M, initPracticeFixtures, makeCaller, newCandidate, newCompany, newCompanyModerator, newPracticeJob,
} from "../test_helpers/companyPracticeFixtures.js";

applyTestEnv();
process.env.MAIL_USER = "";
process.env.MAIL_PASS = "";
const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
process.env.JAAS_APP_ID = "vpaas-magic-cookie-cp07";
process.env.JAAS_API_KEY_ID = "vpaas-magic-cookie-cp07/kid";
process.env.JAAS_PRIVATE_KEY = privateKey;

let harness, http, call, company, otherCompany, mod, otherMod, roundsSvc, paySvc;

const pad = (n) => String(n).padStart(2, "0");
/** Ngày giờ theo giờ máy chủ (cùng cách `parseBookingStartMs`). */
function localDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
function localTime(offsetMinutes = 0) {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
const D3 = localDate(3);
const SLOTS = { [D3]: ["09:00", "10:00", "19:00"] };

async function activePractice(job) {
  const { user, cv } = await newCandidate();
  const bought = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
  assert.equal(bought.status, 201, JSON.stringify(bought.body));
  await call(user, `/api/company-practices/${bought.body.practice.id}/checkout`, "POST");
  const ok = await paySvc.confirmCompanyPracticeTransfer(bought.body.practice.id, { force: true, forceNote: "test CP-07" });
  assert.equal(ok.ok, true, ok.error);
  const rounds = await M.CompanyPracticeRound.find({ practiceId: bought.body.practice.id }).sort({ order: 1 }).lean();
  return { user, practiceId: bought.body.practice.id, rounds };
}

const jobWithSlots = () => newPracticeJob(company, {
  practiceProgram: {
    enabled: true,
    price: 900_000,
    availableSlots: SLOTS,
    rounds: [{ order: 1, name: "HR", durationMinutes: 60 }, { order: 2, name: "Kỹ thuật", durationMinutes: 60 }],
  },
});
const base = (practiceId, roundId) => `/api/company-practices/${practiceId}/rounds/${roundId}`;

before(async () => {
  harness = await startMongoHarness();
  await initPracticeFixtures();
  (await import("../services/jaasService.js")).resetJaasPrivateKeyCache();
  roundsSvc = await import("../services/companyPracticeRoundsService.js");
  paySvc = await import("../services/companyPracticePaymentService.js");
  http = await startHttpServer((await import("../app.js")).createApp());
  call = makeCaller(http);
  company = await newCompany();
  otherCompany = await newCompany();
  mod = await newCompanyModerator(company);
  otherMod = await newCompanyModerator(otherCompany);
});

after(async () => {
  if (http?.server) await stopHttpServer(http.server);
  if (harness) await stopMongoHarness(harness);
});

describe("CP-07 đặt lịch vòng", () => {
  it("vòng 2 bị chặn khi vòng 1 chưa có kết quả; vòng 1 đặt được giờ công ty mở", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    const r2 = await call(user, `${base(practiceId, rounds[1]._id)}/schedule`, "POST", { date: D3, timeSlot: "10:00" });
    assert.equal(r2.status, 409);
    assert.match(r2.body.error, /chưa mở/);

    const slots = await call(user, `${base(practiceId, rounds[0]._id)}/slots?days=7`);
    assert.equal(slots.status, 200);
    assert.deepEqual(slots.body.days.find((d) => d.date === D3)?.slots, ["09:00", "10:00", "19:00"]);

    const ok = await call(user, `${base(practiceId, rounds[0]._id)}/schedule`, "POST", { date: D3, timeSlot: "09:00" });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.round.status, "scheduled");
    assert.ok(await M.Notification.exists({ userId: mod._id, type: "company_practice_round_scheduled" }));
    assert.equal((await call(user, `${base(practiceId, rounds[0]._id)}/schedule`, "POST", { date: D3, timeSlot: "10:00" })).status, 409);
  });

  it("giờ ngoài lịch công ty / ngày không mở → 400; giờ quá gần → 400", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    const url = `${base(practiceId, rounds[0]._id)}/schedule`;
    assert.equal((await call(user, url, "POST", { date: D3, timeSlot: "11:00" })).status, 400);
    assert.equal((await call(user, url, "POST", { date: localDate(4), timeSlot: "09:00" })).status, 400);
    assert.equal((await call(user, url, "POST", localTime(20))).status, 400);
  });

  it("khung giờ đã có ứng viên khác đặt → 409 và không hiện trong danh sách trống", async () => {
    const job = await jobWithSlots();
    const a = await activePractice(job);
    const b = await activePractice(job);
    assert.equal((await call(a.user, `${base(a.practiceId, a.rounds[0]._id)}/schedule`, "POST", { date: D3, timeSlot: "19:00" })).status, 200);
    const taken = await call(b.user, `${base(b.practiceId, b.rounds[0]._id)}/schedule`, "POST", { date: D3, timeSlot: "19:00" });
    assert.equal(taken.status, 409);
    const slots = await call(b.user, `${base(b.practiceId, b.rounds[0]._id)}/slots?days=7`);
    assert.ok(!slots.body.days.find((d) => d.date === D3).slots.includes("19:00"));
  });

  it("ứng viên đã có booking mentor trùng giờ → 409 (CP-03)", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    await M.Booking.create({
      userId: user._id, mentorId: new M.User.base.Types.ObjectId(), sessionType: "mock_interview", status: "confirmed",
      date: D3, timeSlot: "09:30", durationMinutes: 60, price: 200000, platformFee: 60000, vat: 0, totalAmount: 200000, paymentStatus: "paid", paymentMethod: "transfer",
    });
    const res = await call(user, `${base(practiceId, rounds[0]._id)}/schedule`, "POST", { date: D3, timeSlot: "10:00" });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /trùng khung giờ/);
  });

  it("gói chưa thanh toán: không đặt được", async () => {
    const job = await jobWithSlots();
    const { user, cv } = await newCandidate();
    const bought = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
    const r1 = bought.body.practice.rounds[0];
    assert.equal((await call(user, `${base(bought.body.practice.id, r1.id)}/schedule`, "POST", { date: D3, timeSlot: "09:00" })).status, 409);
  });
});

describe("CP-07 vào phòng và link khách", () => {
  /** Vòng `scheduled` bắt đầu cách đây 5 phút (đang trong giờ). */
  async function liveRound() {
    const job = await jobWithSlots();
    const p = await activePractice(job);
    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { status: "scheduled", ...localTime(-5) } });
    return p;
  }
  const roomOf = (token) => jwt.verify(token, publicKey, { algorithms: ["RS256"] }).room;

  it("ứng viên vào phòng trong giờ; JWT chỉ cho phòng của vòng; ngoài giờ → 403", async () => {
    const p = await liveRound();
    const res = await call(p.user, `${base(p.practiceId, p.rounds[0]._id)}/meeting`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.meeting.provider, "jaas");
    assert.equal(roomOf(res.body.meeting.jwt), roundsSvc.practiceRoomSlug(p.rounds[0]._id));
    assert.equal(jwt.decode(res.body.meeting.jwt).context.user.moderator, "false");

    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { date: D3, timeSlot: "09:00" } });
    assert.equal((await call(p.user, `${base(p.practiceId, p.rounds[0]._id)}/meeting`)).status, 403);
  });

  it("Company Moderator vào phòng là moderator; công ty khác → 404", async () => {
    const p = await liveRound();
    const url = `/api/company/practices/${p.practiceId}/rounds/${p.rounds[0]._id}/meeting`;
    const res = await call(mod, url);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(jwt.decode(res.body.meeting.jwt).context.user.moderator, "true");
    assert.equal((await call(otherMod, url)).status, 404);
  });

  it("link khách: vào phòng không cần tài khoản; token sai / đã tạo lại / hết hạn → 403; JWT chỉ đúng phòng", async () => {
    const p = await liveRound();
    const other = await liveRound();
    const linkUrl = (pp) => `/api/company/practices/${pp.practiceId}/rounds/${pp.rounds[0]._id}/guest-link`;
    const first = await call(mod, linkUrl(p), "POST");
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.match(first.body.guestLink.url, /\/practice-meeting\/guest\?token=/);
    const guest = (token) => call(null, `/api/company-practices/guest-meeting?token=${encodeURIComponent(token)}&name=${encodeURIComponent("Anh Tuấn")}`);

    const join = await guest(first.body.guestLink.token);
    assert.equal(join.status, 200, JSON.stringify(join.body));
    const room = roomOf(join.body.meeting.jwt);
    assert.equal(room, roundsSvc.practiceRoomSlug(p.rounds[0]._id));
    assert.notEqual(room, roundsSvc.practiceRoomSlug(other.rounds[0]._id));
    assert.notEqual(room, "*");
    assert.equal(jwt.decode(join.body.meeting.jwt).context.user.name, "Anh Tuấn");
    const saved = await M.CompanyPracticeRound.findById(p.rounds[0]._id).lean();
    assert.notEqual(saved.guestLink.tokenHash, first.body.guestLink.token, "chỉ lưu hash");

    assert.equal((await guest("sai-token")).status, 403);
    const second = await call(mod, linkUrl(p), "POST");
    assert.equal((await guest(first.body.guestLink.token)).status, 403, "link cũ hết hiệu lực sau khi tạo lại");
    assert.equal((await guest(second.body.guestLink.token)).status, 200);

    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { "guestLink.expiresAt": new Date(Date.now() - 1000) } });
    assert.equal((await guest(second.body.guestLink.token)).status, 403);
    assert.equal((await call(otherMod, linkUrl(p), "POST")).status, 404);
  });

  it("link khách hết hạn 2 giờ sau giờ kết thúc vòng", async () => {
    const p = await liveRound();
    const res = await call(mod, `/api/company/practices/${p.practiceId}/rounds/${p.rounds[0]._id}/guest-link`, "POST");
    const round = await M.CompanyPracticeRound.findById(p.rounds[0]._id).lean();
    const { parseBookingEndMs } = await import("../utils/bookingSchedule.js");
    assert.equal(new Date(res.body.guestLink.expiresAt).getTime(), parseBookingEndMs(round) + 120 * 60_000);
  });
});

describe("CP-07 nhắc lịch", () => {
  it("vòng bắt đầu sau ~1 giờ: nhắc ứng viên và Company Moderator đúng một lần", async () => {
    const job = await jobWithSlots();
    const p = await activePractice(job);
    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { status: "scheduled", ...localTime(60) } });
    const first = await roundsSvc.runPracticeRoundReminders();
    const second = await roundsSvc.runPracticeRoundReminders();
    assert.ok(first.sent >= 1);
    assert.equal(second.sent, 0);
    assert.equal(await M.Notification.countDocuments({ userId: p.user._id, type: "company_practice_round_reminder" }), 1);
    assert.ok(await M.Notification.exists({ userId: mod._id, type: "company_practice_round_reminder" }));
  });
});
