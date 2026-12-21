/**
 * CP-07 (C-11): xếp lịch và vào phòng vòng luyện công ty.
 * Xếp lịch (đề xuất (av)): HR xếp giờ → ứng viên xác nhận / báo không tham gia kèm lý do → HR xếp lại;
 * tới giờ mà chưa trả lời thì vòng bị huỷ, không hoàn tiền (chỉ khi lịch gửi trước ≥ 24h; gửi sát hơn thì vòng mở lại, A-04). Vòng 2 bị chặn khi vòng 1 chưa có kết quả.
 * Vào phòng: người không có tài khoản vào bằng link khách; token sai / hết hạn / đã tạo lại → 403;
 * JWT khách chỉ vào được đúng phòng của vòng (SEC-01).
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

const propose = (practiceId, roundId, body, who = mod) => call(who, `/api/company/practices/${practiceId}/rounds/${roundId}/schedule`, "POST", body);
const respond = (user, practiceId, roundId, body) => call(user, `${base(practiceId, roundId)}/respond`, "POST", body);

describe("CP-07 HR xếp lịch, ứng viên xác nhận", () => {
  it("vòng 2 chưa xếp được khi vòng 1 chưa có kết quả; HR xếp vòng 1 → ứng viên nhận thông báo, xác nhận → đã chốt", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    const r2 = await propose(practiceId, rounds[1]._id, { date: D3, timeSlot: "10:00" });
    assert.equal(r2.status, 409);
    assert.match(r2.body.error, /chưa mở/);

    // Giờ do công ty tự sắp, không cần nằm trong khung giờ đã khai báo.
    const sent = await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "11:15", note: "Mang laptop" });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    assert.equal(sent.body.round.status, "proposed");
    assert.equal(sent.body.round.proposalNote, "Mang laptop");
    assert.ok(await M.Notification.exists({ userId: user._id, type: "company_practice_round_proposed" }));
    assert.equal((await call(user, `${base(practiceId, rounds[0]._id)}/meeting`)).status, 409, "chưa xác nhận thì chưa vào phòng");

    const ok = await respond(user, practiceId, rounds[0]._id, { accept: true });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.round.status, "scheduled");
    assert.equal(ok.body.round.timeSlot, "11:15");
    assert.ok(await M.Notification.exists({ userId: mod._id, type: "company_practice_round_confirmed" }));
    assert.equal((await respond(user, practiceId, rounds[0]._id, { accept: true })).status, 409, "đã chốt thì không trả lời lại");
    const noReason = await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "15:00" });
    assert.equal(noReason.status, 400, "dời lịch đã chốt phải có lý do");
    assert.match(noReason.body.error, /lý do dời lịch/);
  });

  it("ứng viên báo không tham gia phải có lý do; vòng về chờ xếp lịch, HR thấy lý do và xếp lại", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "09:00", note: "Phỏng vấn với trưởng nhóm" });
    assert.equal((await respond(user, practiceId, rounds[0]._id, { accept: false })).status, 400);
    assert.equal((await respond(user, practiceId, rounds[0]._id, { accept: false, reason: "ok" })).status, 400);
    const no = await respond(user, practiceId, rounds[0]._id, { accept: false, reason: "Trùng lịch thi cuối kỳ" });
    assert.equal(no.status, 200, JSON.stringify(no.body));
    assert.equal(no.body.round.status, "open");
    assert.equal(no.body.round.date, "");
    assert.equal(no.body.round.lastDecline.reason, "Trùng lịch thi cuối kỳ");
    assert.equal(no.body.round.lastDecline.timeSlot, "09:00");
    assert.equal(no.body.round.proposalNote, "Phỏng vấn với trưởng nhóm", "giữ ghi chú để HR xếp lại không phải gõ lại");
    assert.ok(await M.Notification.exists({ userId: mod._id, type: "company_practice_round_declined" }));

    const detail = await call(mod, `/api/company/practices/${practiceId}`);
    assert.equal(detail.body.practice.nextAction.type, "schedule_round");
    assert.equal(detail.body.practice.rounds[0].lastDecline.reason, "Trùng lịch thi cuối kỳ");

    const same = await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "09:00" });
    assert.equal(same.status, 409, "không xếp lại đúng giờ ứng viên đã từ chối");
    assert.match(same.body.error, /đã báo không tham gia/);
    const again = await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "14:00" });
    assert.equal(again.status, 200);
    assert.equal((await call(mod, `/api/company/practices/${practiceId}`)).body.practice.nextAction.type, "waiting_confirm");
  });

  it("HR đổi lịch khi ứng viên chưa trả lời; giờ quá gần / sai định dạng → 400; công ty khác → 404", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    assert.equal((await propose(practiceId, rounds[0]._id, localTime(20))).status, 400);
    assert.equal((await propose(practiceId, rounds[0]._id, { date: "2026-12-05", timeSlot: "09:00" })).status, 400);
    assert.equal((await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "9h" })).status, 400);
    assert.equal((await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "09:00" }, otherMod)).status, 404);
    await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "09:00" });
    const moved = await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "16:00" });
    assert.equal(moved.status, 200);
    assert.equal(moved.body.round.timeSlot, "16:00");
    assert.equal(await M.Notification.countDocuments({ userId: user._id, type: "company_practice_round_proposed" }), 2);
  });

  it("giờ đã xếp cho ứng viên khác cùng tin → 409; ứng viên đã có booking mentor trùng giờ → 409 (không lộ lịch)", async () => {
    const job = await jobWithSlots();
    const a = await activePractice(job);
    const b = await activePractice(job);
    assert.equal((await propose(a.practiceId, a.rounds[0]._id, { date: D3, timeSlot: "19:00" })).status, 200);
    const taken = await propose(b.practiceId, b.rounds[0]._id, { date: D3, timeSlot: "19:00" });
    assert.equal(taken.status, 409);
    assert.match(taken.body.error, /ứng viên khác/);

    await M.Booking.create({
      userId: b.user._id, mentorId: new M.User.base.Types.ObjectId(), sessionType: "mock_interview", status: "confirmed",
      date: D3, timeSlot: "09:30", durationMinutes: 60, price: 200000, platformFee: 60000, vat: 0, totalAmount: 200000, paymentStatus: "paid", paymentMethod: "transfer",
    });
    const busy = await propose(b.practiceId, b.rounds[0]._id, { date: D3, timeSlot: "10:00" });
    assert.equal(busy.status, 409);
    assert.match(busy.body.error, /Ứng viên đã có lịch khác/);
  });

  it("lịch gửi trước ≥ 24h, tới giờ hẹn mà chưa trả lời → vòng huỷ, Chưa đạt, không hoàn tiền; vòng 2 mở để HR xếp", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    const sent = await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "09:00" });
    assert.equal(sent.body.round.unansweredForfeits, true, "D3 cách hiện tại hơn 24h");
    // Giả lập: lịch gửi từ 3 ngày trước, nay đã qua giờ hẹn.
    await M.CompanyPracticeRound.updateOne(
      { _id: rounds[0]._id },
      { $set: { ...localTime(-1), proposedAt: new Date(Date.now() - 3 * 86_400_000) } },
    );
    assert.equal((await respond(user, practiceId, rounds[0]._id, { accept: true })).status, 409, "quá giờ thì không trả lời được");

    const first = await roundsSvc.expireUnansweredProposals();
    assert.equal(first.expired, 1);
    assert.equal((await roundsSvc.expireUnansweredProposals()).expired, 0, "chạy lại an toàn");
    const saved = await M.CompanyPracticeRound.findById(rounds[0]._id).lean();
    assert.equal(saved.status, "done");
    assert.equal(saved.outcome, "not_passed");
    assert.equal(saved.noShowBy, "candidate");
    assert.ok(saved.companyEarningsCreditedAt, "công ty vẫn được ghi tiền vòng này");
    assert.equal((await M.CompanyPracticeRound.findById(rounds[1]._id).lean()).status, "open");
    assert.ok(await M.Notification.exists({ userId: user._id, type: "company_practice_round_result" }));
  });

  it("A-04: lịch gửi sát giờ (dưới 24h) mà chưa trả lời → vòng quay về chờ xếp lịch, không Chưa đạt, không ghi tiền", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    const soon = localTime(90);
    const sent = await propose(practiceId, rounds[0]._id, soon);
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    assert.equal(sent.body.round.unansweredForfeits, false);
    const note = await M.Notification.findOne({ userId: user._id, type: "company_practice_round_proposed" }).sort({ createdAt: -1 }).lean();
    assert.match(note.body, /xếp lại lịch khác/);
    assert.doesNotMatch(note.body, /không hoàn tiền/);

    // Giả lập: đã qua giờ hẹn (lịch gửi 30 phút trước giờ bắt đầu).
    await M.CompanyPracticeRound.updateOne(
      { _id: rounds[0]._id },
      { $set: { ...localTime(-1), proposedAt: new Date(Date.now() - 31 * 60_000) } },
    );
    const res = await roundsSvc.expireUnansweredProposals();
    assert.deepEqual(res, { expired: 0, reopened: 1 });
    assert.deepEqual(await roundsSvc.expireUnansweredProposals(), { expired: 0, reopened: 0 }, "chạy lại an toàn");
    const saved = await M.CompanyPracticeRound.findById(rounds[0]._id).lean();
    assert.equal(saved.status, "open");
    assert.equal(saved.outcome, null);
    assert.equal(saved.noShowBy, null);
    assert.ok(!saved.companyEarningsCreditedAt, "công ty không được ghi tiền");
    assert.equal(saved.date, "");
    assert.ok(saved.events.some((e) => e.type === "unanswered_reopened"));
    assert.equal((await M.CompanyPracticeRound.findById(rounds[1]._id).lean()).status, "locked", "vòng 2 vẫn khóa");
    assert.ok(await M.Notification.exists({ userId: user._id, type: "company_practice_round_declined" }));

    // HR xếp lại được.
    assert.equal((await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "10:00" })).status, 200);
  });

  it("gói chưa thanh toán: HR không xếp được", async () => {
    const job = await jobWithSlots();
    const { user, cv } = await newCandidate();
    const bought = await call(user, `/api/jobs/${job._id}/practice`, "POST", { cvId: String(cv._id), consent: true });
    const r1 = bought.body.practice.rounds[0];
    assert.equal((await propose(bought.body.practice.id, r1.id, { date: D3, timeSlot: "09:00" })).status, 409);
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

  it("HR xem lại được link khách hiện tại sau khi tải lại trang; DB chỉ có hash + bản mã; công ty khác không thấy", async () => {
    const p = await liveRound();
    const detail = () => call(mod, `/api/company/practices/${p.practiceId}`);
    const roundOf = (res) => res.body.practice.rounds.find((r) => r.id === String(p.rounds[0]._id));
    assert.equal(roundOf(await detail()).guestLink, null, "chưa tạo thì null");

    const first = await call(mod, `/api/company/practices/${p.practiceId}/rounds/${p.rounds[0]._id}/guest-link`, "POST");
    const shown = roundOf(await detail()).guestLink;
    assert.equal(shown.url, first.body.guestLink.url);
    assert.equal(new Date(shown.expiresAt).getTime(), new Date(first.body.guestLink.expiresAt).getTime());

    const saved = await M.CompanyPracticeRound.findById(p.rounds[0]._id).lean();
    assert.ok(saved.guestLink.tokenEnc.startsWith("v1."));
    assert.ok(!JSON.stringify(saved).includes(first.body.guestLink.token), "không lưu token bản rõ");

    const second = await call(mod, `/api/company/practices/${p.practiceId}/rounds/${p.rounds[0]._id}/guest-link`, "POST");
    assert.equal(roundOf(await detail()).guestLink.url, second.body.guestLink.url, "hiện link mới nhất");
    assert.equal((await call(otherMod, `/api/company/practices/${p.practiceId}`)).status, 404);

    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { "guestLink.expiresAt": new Date(Date.now() - 1000) } });
    assert.equal(roundOf(await detail()).guestLink, null, "hết hạn thì không hiện");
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

describe("Lịch sử vòng: lưu mọi mốc có thể tranh chấp, chặn ghi vắng sai", () => {
  const noShow = (p, party) => call(mod, `/api/company/practices/${p.practiceId}/rounds/${p.rounds[0]._id}/no-show`, "POST", { party });
  async function liveAt(offsetMinutes) {
    const job = await jobWithSlots();
    const p = await activePractice(job);
    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { status: "scheduled", ...localTime(offsetMinutes) } });
    return p;
  }

  it("xếp lịch, từ chối (kèm lý do), xếp lại, xác nhận đều có trong lịch sử, đúng vai và chi tiết", async () => {
    const job = await jobWithSlots();
    const { user, practiceId, rounds } = await activePractice(job);
    await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "09:00", note: "Ghi chú A" });
    await respond(user, practiceId, rounds[0]._id, { accept: false, reason: "Bận thi cuối kỳ" });
    await propose(practiceId, rounds[0]._id, { date: D3, timeSlot: "14:00" });
    await respond(user, practiceId, rounds[0]._id, { accept: true });
    const detail = await call(user, `/api/company-practices/${practiceId}`);
    const events = detail.body.practice.rounds[0].events;
    assert.deepEqual(events.map((e) => e.type), ["proposed", "declined", "proposed", "confirmed"]);
    assert.equal(events[0].actorRole, "company");
    assert.equal(events[0].detail, "Ghi chú A");
    assert.equal(events[1].actorRole, "candidate");
    assert.equal(events[1].detail, "Bận thi cuối kỳ");
    assert.equal(events[1].timeSlot, "09:00");
    assert.equal(events[3].timeSlot, "14:00");
    assert.ok(!("actorId" in events[0]), "không lộ id người thao tác");
  });

  it("ứng viên đã vào phòng → công ty không ghi được ứng viên vắng (409, nêu giờ vào)", async () => {
    const p = await liveAt(-10);
    assert.equal((await call(p.user, `${base(p.practiceId, p.rounds[0]._id)}/meeting`)).status, 200);
    const res = await noShow(p, "candidate");
    assert.equal(res.status, 409);
    assert.match(res.body.error, /Ứng viên đã vào phòng lúc \d{2}:\d{2}/);
    const saved = await M.CompanyPracticeRound.findById(p.rounds[0]._id).lean();
    assert.equal(saved.status, "scheduled");
    assert.ok(saved.events.some((e) => e.type === "joined" && e.actorRole === "candidate"));
  });

  it("ứng viên chưa vào phòng → ghi vắng được và có trong lịch sử", async () => {
    const p = await liveAt(-10);
    const res = await noShow(p, "candidate");
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const saved = await M.CompanyPracticeRound.findById(p.rounds[0]._id).lean();
    assert.equal(saved.events.at(-1).type, "candidate_no_show");
  });

  it("HR hoặc khách đã vào phòng → không ghi được công ty vắng", async () => {
    const p = await liveAt(-10);
    assert.equal((await call(mod, `/api/company/practices/${p.practiceId}/rounds/${p.rounds[0]._id}/meeting`)).status, 200);
    const res = await noShow(p, "company");
    assert.equal(res.status, 409);
    assert.match(res.body.error, /đã vào phòng lúc/);
  });

  it("lần vào phòng của lịch cũ không tính cho giờ hẹn mới", async () => {
    const p = await liveAt(-10);
    await call(p.user, `${base(p.practiceId, p.rounds[0]._id)}/meeting`);
    // Dời giờ hẹn (giả lập lịch mới), lần vào cũ không còn chặn.
    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: localTime(-20) });
    assert.equal((await noShow(p, "candidate")).status, 200);
  });
});

describe("Dời lịch vòng đã chốt; công ty vắng chỉ sau giờ bắt đầu", () => {
  const noShow = (p, party) => call(mod, `/api/company/practices/${p.practiceId}/rounds/${p.rounds[0]._id}/no-show`, "POST", { party });
  async function scheduledRound() {
    const job = await jobWithSlots();
    const p = await activePractice(job);
    await propose(p.practiceId, p.rounds[0]._id, { date: D3, timeSlot: "09:00" });
    assert.equal((await respond(p.user, p.practiceId, p.rounds[0]._id, { accept: true })).status, 200);
    return p;
  }

  it("trước giờ bắt đầu: không ghi được công ty vắng, dời lịch kèm lý do → ứng viên xác nhận lại giờ mới", async () => {
    const p = await scheduledRound();
    const early = await noShow(p, "company");
    assert.equal(early.status, 409);
    assert.match(early.body.error, /Dời lịch/);

    assert.equal((await propose(p.practiceId, p.rounds[0]._id, { date: D3, timeSlot: "09:00", note: "Trùng giờ cũ" })).status, 400, "giờ mới phải khác giờ đã chốt");
    const moved = await propose(p.practiceId, p.rounds[0]._id, { date: D3, timeSlot: "10:00", note: "Người phỏng vấn có việc đột xuất" });
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    assert.equal(moved.body.round.status, "proposed");
    assert.equal(moved.body.round.timeSlot, "10:00");
    assert.equal(moved.body.round.movedByCompany, true);
    assert.equal(moved.body.round.unansweredForfeits, false, "công ty dời lịch: ứng viên không trả lời thì không mất vòng");
    const saved = await M.CompanyPracticeRound.findById(p.rounds[0]._id).lean();
    assert.equal(saved.events.at(-1).type, "moved");
    assert.match(saved.events.at(-1).detail, /09:00.*Người phỏng vấn có việc đột xuất/);
    const note = await M.Notification.findOne({ userId: p.user._id, type: "company_practice_round_proposed" }).sort({ createdAt: -1 }).lean();
    assert.equal(note.title, "Doanh nghiệp dời lịch vòng luyện");
    assert.match(note.body, /Lý do: Người phỏng vấn có việc đột xuất/);

    const ok = await respond(p.user, p.practiceId, p.rounds[0]._id, { accept: true });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.round.status, "scheduled");
    assert.equal(ok.body.round.movedByCompany, false);
  });

  it("ứng viên không trả lời lịch bị dời (dù gửi trước ≥ 24h) → vòng mở lại, không bị huỷ", async () => {
    const p = await scheduledRound();
    await propose(p.practiceId, p.rounds[0]._id, { date: D3, timeSlot: "19:00", note: "Đổi người phỏng vấn" });
    await M.CompanyPracticeRound.updateOne(
      { _id: p.rounds[0]._id },
      { $set: { ...localTime(-1), proposedAt: new Date(Date.now() - 3 * 86_400_000) } },
    );
    assert.deepEqual(await roundsSvc.expireUnansweredProposals(), { expired: 0, reopened: 1 });
    const saved = await M.CompanyPracticeRound.findById(p.rounds[0]._id).lean();
    assert.equal(saved.status, "open");
    assert.equal(saved.outcome, null);
    assert.equal(saved.movedByCompany, false);
  });

  it("đã tới giờ bắt đầu: không dời lịch được; ghi công ty vắng được", async () => {
    const job = await jobWithSlots();
    const p = await activePractice(job);
    await M.CompanyPracticeRound.updateOne({ _id: p.rounds[0]._id }, { $set: { status: "scheduled", ...localTime(-10) } });
    const late = await propose(p.practiceId, p.rounds[0]._id, { date: D3, timeSlot: "10:00", note: "Muốn dời sau giờ" });
    assert.equal(late.status, 409);
    assert.match(late.body.error, /Công ty vắng/);
    assert.equal((await noShow(p, "company")).status, 200);
  });
});
