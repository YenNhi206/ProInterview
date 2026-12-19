import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import { applyTestEnv, startMongoHarness, stopMongoHarness, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";
applyTestEnv();
let harness, server, baseUrl, User, Mentor, Request, Booking, service, mentee, stranger, mentors, createBooking;
const fields = { title: "Luyện phỏng vấn React Junior", position: "Frontend Developer", description: "Muốn luyện trình bày dự án React và trả lời câu hỏi kỹ thuật.", sessionType: "mock_interview", availability: "Thứ 5 sau 19:00, giờ Việt Nam", budget: 300000 };
const files = { cv: [{ originalname: "cv.pdf", buffer: Buffer.from("private cv") }], jd: [{ originalname: "jd.txt", buffer: Buffer.from("private jd") }] };
const offerBody = { message: "Tôi có thể hỗ trợ luyện React và nhận xét cách trình bày dự án.", availability: "Thứ 5, 19:00–20:00" };
/** Lịch tuần mở mọi giờ chẵn: nhu cầu một buổi cần mentor có lịch thật để đề xuất giờ. */
const FULL_WEEK = Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, slots: Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`) }));
/** Đề nghị hợp lệ theo loại nhu cầu: một buổi cần 1 giờ đề xuất lấy từ lịch trống của mentor. */
async function sessionOfferBody(request, mentorUser = null) {
  if (request.requestKind !== "session") return offerBody;
  const mentorActor = await actor(mentorUser || mentors[0].user);
  const [first] = await service.mentorOpenSlots(mentorActor.mentor);
  return { ...offerBody, proposedSlots: [first] };
}
async function actor(user) { return service.requestActor(String(user._id)); }
async function freshRequest() { return service.createRequest(await actor(mentee), fields, files); }
async function selectedRequest(extra = {}) {
  const request = await service.createRequest(await actor(mentee), { ...fields, ...extra }, files);
  const offered = await service.sendOffer(await actor(mentors[0].user), String(request._id), await sessionOfferBody(request));
  return service.selectOffer(await actor(mentee), String(request._id), String(offered.offers[0]._id));
}
before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Mentor } = await import("../models/Mentor.js"));
  ({ MentorshipRequest: Request } = await import("../models/MentorshipRequest.js"));
  ({ Booking } = await import("../models/Booking.js"));
  service = await import("../services/mentorshipRequestsService.js");
  ({ createBooking } = await import("../services/bookingsService.js"));
  mentee = await User.create({ name: "Mentee", email: "requests-mentee@test.local", role: "customer" });
  stranger = await User.create({ name: "Other", email: "requests-other@test.local", role: "customer" });
  mentors = [];
  for (let i = 0; i < 2; i++) {
    const user = await User.create({ name: `Mentor ${i}`, email: `requests-mentor-${i}@test.local`, role: "mentor" });
    const mentor = await Mentor.findOneAndUpdate({ userId: user._id }, { $set: { userId: user._id, name: `Mentor ${i}`, title: "Senior Engineer", company: "Test", publicId: `request-mentor-${i}`, isActive: true, isVerified: true, available: true, pricePerHour: 250000, sessionTypes: [{ type: "mock_interview", durationMinutes: 60, price: 250000 }], availableSlots: {}, recurringSchedule: FULL_WEEK } }, { upsert: true, returnDocument: "after" });
    mentors.push({ user, mentor });
  }
  await Booking.init(); await Request.init();
  const { mentorshipRequestsRouter } = await import("../routes/mentorshipRequests.js");
  const app = express(); app.use(express.json()); app.use("/api/mentorship-requests", mentorshipRequestsRouter);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ success: false, error: error.message }));
  ({ server, baseUrl } = await startHttpServer(app));
});
after(async () => { if (server) await stopHttpServer(server); if (harness) await stopMongoHarness(harness); });
const headers = user => ({ Authorization: `Bearer ${mintAccessToken(user._id)}` });
describe("Mentorship requests: ownership, privacy and selection", () => {
  it("rút đề nghị bắt buộc chọn lý do, lý do khác phải ghi; mentee thấy lý do", async () => {
    const request = await freshRequest();
    const mentor = await actor(mentors[1].user);
    const offerId = String((await service.sendOffer(mentor, String(request._id), offerBody)).offers[0]._id);
    await assert.rejects(async () => service.withdrawOffer(mentor, String(request._id), offerId, {}), { status: 400 });
    await assert.rejects(async () => service.withdrawOffer(mentor, String(request._id), offerId, { reason: "khong-co" }), { status: 400 });
    await assert.rejects(async () => service.withdrawOffer(mentor, String(request._id), offerId, { reason: "other", note: "" }), { status: 400 });
    await service.withdrawOffer(mentor, String(request._id), offerId, { reason: "other", note: "Tháng này tôi đi công tác" });
    const dto = await service.requestDTO(await service.loadRequest(String(request._id)), await actor(mentee));
    assert.equal(dto.offers[0].withdrawReason, "other");
    assert.equal(dto.offers[0].withdrawNote, "Tháng này tôi đi công tác");
  });
  it("mentor rút đề nghị được gửi lại đúng 1 lần, ghi đè đề nghị cũ và báo mentee", async () => {
    const { Notification } = await import("../models/Notification.js");
    const request = await freshRequest();
    const mentor = await actor(mentors[0].user);
    const first = await service.sendOffer(mentor, String(request._id), offerBody);
    const offerId = String(first.offers[0]._id);
    await service.withdrawOffer(mentor, String(request._id), offerId, { reason: "schedule" });
    const resent = await service.sendOffer(mentor, String(request._id), { ...offerBody, availability: "Tối thứ 6, 20:00" });
    assert.equal(resent.offers.length, 1, "Gửi lại không thêm thẻ thứ hai");
    assert.equal(String(resent.offers[0]._id), offerId);
    assert.equal(resent.offers[0].status, "pending");
    assert.equal(resent.offers[0].availability, "Tối thứ 6, 20:00");
    assert.ok(resent.offers[0].resentAt);
    assert.equal(resent.offers[0].withdrawReason, null, "Gửi lại thì xóa lý do rút cũ");
    assert.equal(await Notification.countDocuments({ userId: mentee._id, title: "Có mentor gửi đề nghị cho bạn", "metadata.actionUrl": `/mentor-requests/${request._id}` }), 2, "Gửi lại báo như đề nghị mới, không nói là gửi lại");
    await assert.rejects(async () => service.sendOffer(mentor, String(request._id), offerBody), { status: 409 }, "Đang chờ thì không gửi chồng");
    await service.withdrawOffer(mentor, String(request._id), offerId, { reason: "schedule" });
    await assert.rejects(async () => service.sendOffer(mentor, String(request._id), offerBody), { status: 409 }, "Đã dùng lượt gửi lại");
  });
  it("báo mentee khi có mentor gửi đề nghị, kèm phí tham khảo và đường dẫn tới nhu cầu", async () => {
    const { Notification } = await import("../models/Notification.js");
    const request = await freshRequest();
    await service.sendOffer(await actor(mentors[1].user), String(request._id), offerBody);
    const note = await Notification.findOne({ userId: mentee._id, title: "Có mentor gửi đề nghị cho bạn", "metadata.actionUrl": `/mentor-requests/${request._id}` }).lean();
    assert.ok(note, "Mentee phải nhận thông báo đề nghị mới");
    assert.match(note.body, /Mentor 1/);
    assert.match(note.body, /250\.000đ/);
  });
  it("báo mentor được chọn để hẹn buổi đánh giá 0đ", async () => {
    const { Notification } = await import("../models/Notification.js");
    const request = await selectedRequest();
    const note = await Notification.findOne({ userId: mentors[0].user._id, title: "Bạn được chọn làm mentor" }).lean();
    assert.ok(note);
    assert.match(note.body, /đánh giá đầu vào 0đ/);
    assert.equal(note.metadata.actionUrl, `/mentor/requests/${request._id}`);
  });
  it("báo mentor không được chọn; mentor đã rút đề nghị thì không báo", async () => {
    const { Notification } = await import("../models/Notification.js");
    const loserNote = (request) => Notification.findOne({
      userId: mentors[1].user._id, title: "Mentee đã chọn mentor khác", "metadata.actionUrl": `/mentor/requests/${request._id}`,
    }).lean();

    const request = await freshRequest();
    const first = await service.sendOffer(await actor(mentors[0].user), String(request._id), offerBody);
    await service.sendOffer(await actor(mentors[1].user), String(request._id), offerBody);
    await service.selectOffer(await actor(mentee), String(request._id), String(first.offers[0]._id));
    const note = await loserNote(request);
    assert.ok(note);
    assert.match(note.body, /mentor khác/);
    assert.equal(await Notification.countDocuments({ userId: mentors[0].user._id, title: "Mentee đã chọn mentor khác", "metadata.actionUrl": `/mentor/requests/${request._id}` }), 0);

    const withdrawn = await freshRequest();
    const a = await service.sendOffer(await actor(mentors[0].user), String(withdrawn._id), offerBody);
    const b = await service.sendOffer(await actor(mentors[1].user), String(withdrawn._id), offerBody);
    await service.withdrawOffer(await actor(mentors[1].user), String(withdrawn._id), String(b.offers[1]._id), { reason: "expertise" });
    await service.selectOffer(await actor(mentee), String(withdrawn._id), String(a.offers[0]._id));
    assert.equal(await loserNote(withdrawn), null);
  });
  it("requires authentication and creates a real request with private multipart CV/JD", async () => {
    let res = await fetch(`${baseUrl}/api/mentorship-requests`);
    assert.equal(res.status, 401);
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    form.append("cv", new Blob(["private uploaded cv"]), "CV.pdf"); form.append("jd", new Blob(["private uploaded jd"]), "JD.txt");
    res = await fetch(`${baseUrl}/api/mentorship-requests`, { method: "POST", headers: headers(mentee), body: form });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.request.status, "open"); assert.equal(body.request.canDownload, true);
    assert.equal(body.request.cvData, undefined); assert.equal(body.request.userId, undefined);
    assert.equal(JSON.stringify(body).includes("private uploaded"), false);
  });
  it("rejects missing, oversized and unsupported documents", async () => {
    await assert.rejects(async () => service.createRequest({ userId: String(mentee._id), mentor: null }, fields, {}), { status: 400 });
    for (const [name, size] of [["evil.exe", 10], ["large.pdf", 5 * 1024 * 1024 + 1]]) {
      const form = new FormData(); Object.entries(fields).forEach(([key, value]) => form.append(key, value));
      form.append("cv", new Blob([Buffer.alloc(size)]), name); form.append("jd", new Blob(["jd"]), "jd.txt");
      const res = await fetch(`${baseUrl}/api/mentorship-requests`, { method: "POST", headers: headers(mentee), body: form });
      assert.equal(res.status, 400);
    }
  });
  it("hides another mentee's requests and prevents downloading before selection", async () => {
    const request = await freshRequest();
    const other = await actor(stranger), mentor = await actor(mentors[0].user);
    await assert.rejects(async () => service.requestDTO(request, other), { status: 404 });
    const dto = await service.requestDTO(request, mentor);
    assert.equal(dto.cvName, ""); assert.equal(dto.canDownload, false); assert.equal(dto.cvData, undefined);
    await assert.rejects(async () => service.getRequestFile(mentor, String(request._id), "cv"), { status: 403 });
    const mine = await service.listRequests(other);
    assert.equal(mine.some(row => row.id === String(request._id)), false);
  });
  it("only approved mentors may propose; a mentor cannot submit twice", async () => {
    const request = await freshRequest();
    await assert.rejects(async () => service.sendOffer(await actor(mentee), String(request._id), offerBody), { status: 403 });
    const mentor = await actor(mentors[0].user);
    const offered = await service.sendOffer(mentor, String(request._id), offerBody);
    assert.equal(offered.offers[0].priceEstimate, 250000);
    await assert.rejects(async () => service.sendOffer(mentor, String(request._id), offerBody), { status: 409 });
    await Mentor.updateOne({ _id: mentors[1].mentor._id }, { $set: { isVerified: false } });
    await assert.rejects(async () => actor(mentors[1].user), { status: 403 });
    await Mentor.updateOne({ _id: mentors[1].mentor._id }, { $set: { isVerified: true } });
  });
  it("hides competing proposals from other mentors", async () => {
    const request = await freshRequest();
    await service.sendOffer(await actor(mentors[0].user), String(request._id), offerBody);
    const both = await service.sendOffer(await actor(mentors[1].user), String(request._id), { ...offerBody, message: "Tôi có thể review CV và luyện trả lời câu hỏi chuyên môn." });
    assert.equal((await service.requestDTO(both, await actor(mentee))).offers.length, 2);
    assert.equal((await service.requestDTO(both, await actor(mentors[0].user))).offers.length, 1);
  });
  it("atomically selects exactly one mentor and only shares files with that mentor", async () => {
    const request = await freshRequest();
    for (const entry of mentors) await service.sendOffer(await actor(entry.user), String(request._id), offerBody);
    const row = await service.loadRequest(String(request._id));
    const owner = await actor(mentee);
    const results = await Promise.allSettled(row.offers.map(o => service.selectOffer(owner, String(row._id), String(o._id))));
    assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
    const selected = await service.loadRequest(String(row._id));
    const winner = mentors.find(m => String(m.mentor._id) === String(selected.selectedMentorId));
    const loser = mentors.find(m => String(m.mentor._id) !== String(selected.selectedMentorId));
    const file = await service.getRequestFile(await actor(winner.user), String(row._id), "cv");
    assert.equal(Buffer.from(file.data).toString(), "private cv");
    const downloaded = await fetch(`${baseUrl}/api/mentorship-requests/${row._id}/files/cv`, { headers: headers(winner.user) });
    assert.equal(downloaded.status, 200);
    assert.equal(downloaded.headers.get("cache-control"), "private, no-store");
    assert.equal(await downloaded.text(), "private cv");
    await assert.rejects(async () => service.getRequestFile(await actor(loser.user), String(row._id), "cv"), { status: 403 });
    await assert.rejects(async () => service.withdrawOffer(await actor(winner.user), String(row._id), String(selected.selectedOfferId), { reason: "schedule" }), { status: 409 });
    await assert.rejects(async () => service.sendOffer(await actor(loser.user), String(row._id), offerBody), { status: 409 });
  });
  it("only the owner may select or close a request", async () => {
    const request = await freshRequest();
    const offered = await service.sendOffer(await actor(mentors[0].user), String(request._id), offerBody);
    await assert.rejects(async () => service.selectOffer(await actor(stranger), String(request._id), String(offered.offers[0]._id)), { status: 409 });
    await assert.rejects(async () => service.closeRequest(await actor(stranger), String(request._id)), { status: 404 });
    const closed = await service.closeRequest(await actor(mentee), String(request._id));
    assert.equal(closed.status, "closed");
    await assert.rejects(async () => service.selectOffer(await actor(mentee), String(request._id), String(offered.offers[0]._id)), { status: 409 });
  });
  it("withdrawn offers cannot be selected", async () => {
    const request = await freshRequest(); const mentor = await actor(mentors[0].user);
    const offered = await service.sendOffer(mentor, String(request._id), offerBody); const offerId = String(offered.offers[0]._id);
    await service.withdrawOffer(mentor, String(request._id), offerId, { reason: "schedule" });
    await assert.rejects(async () => service.selectOffer(await actor(mentee), String(request._id), offerId), { status: 409 });
  });
  it("binds booking to the selected owner and mentor, snapshots files and blocks duplicate sessions", async () => {
    const request = await selectedRequest({ requestKind: "session" });
    const d = new Date(Date.now() + 14 * 86400000);
    const payload = { mentorshipRequestId: String(request._id), mentorId: mentors[0].mentor.publicId, date: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`, timeSlot: "10:00", sessionType: "career_consulting", durationMinutes: 480, paymentMethod: "transfer", cvFileUrl: "https://attacker.invalid/file" };
    assert.equal((await createBooking(String(stranger._id), payload)).status, 403);
    assert.equal((await createBooking(String(mentee._id), { ...payload, mentorId: mentors[1].mentor.publicId })).status, 403);
    const created = await createBooking(String(mentee._id), payload);
    assert.equal(created.ok, true, created.error);
    assert.equal(created.booking.mentorshipRequestId, String(request._id));
    assert.equal(created.booking.sessionType, fields.sessionType); assert.equal(created.booking.durationMinutes, 60);
    assert.equal(created.booking.cvFileUrl, ""); assert.equal(created.booking.cvFileName, "cv.pdf");
    const second = await createBooking(String(mentee._id), { ...payload, timeSlot: "11:00" });
    assert.equal(second.status, 409);
    assert.equal(await Booking.countDocuments({ mentorshipRequestId: request._id }), 1);
    const dto = await service.requestDTO(await service.loadRequest(String(request._id)), await actor(mentee));
    assert.equal(dto.bookingId, created.booking.id);
  });
});


describe("Saved CV/JD reuse", () => {
  it("lists only owned documents and makes an independent private copy of an old request", async () => {
    const owner = await User.create({ name: "Saved CV owner", email: "saved-request@test.local", role: "customer" });
    const ownerActor = await actor(owner);
    const original = await service.createRequest(ownerActor, fields, files);
    const response = await fetch(`${baseUrl}/api/mentorship-requests/documents`, { headers: headers(owner) });
    assert.equal(response.status, 200);
    const { documents } = await response.json();
    assert.equal(documents.length, 2);
    assert.equal(documents[0].id, `request:${original._id}`);
    assert.equal(JSON.stringify(documents).includes("private cv"), false);
    assert.equal(documents[0].url, undefined);
    const form = new FormData();
    Object.entries({ ...fields, cvSource: `request:${original._id}`, jdSource: `request:${original._id}` }).forEach(([key, value]) => form.append(key, value));
    const copiedResponse = await fetch(`${baseUrl}/api/mentorship-requests`, { method: "POST", headers: headers(owner), body: form });
    assert.equal(copiedResponse.status, 201);
    const copied = (await copiedResponse.json()).request;
    await Request.deleteOne({ _id: original._id });
    const file = await service.getRequestFile(ownerActor, copied.id, "cv");
    assert.equal(Buffer.from(file.data).toString(), "private cv");
    await assert.rejects(async () => service.createRequest(await actor(stranger), { ...fields, cvSource: `request:${copied.id}` }, { jd: files.jd }), { status: 404 });
  });
  it("reuses an owned analysis CV from storage, keeping a new JD upload", async () => {
    const { CVAnalysis } = await import("../models/CVAnalysis.js");
    const owner = await User.create({ name: "Analysis owner", email: "saved-analysis@test.local", role: "customer" });
    const fileName = `saved-cv-test-${randomUUID()}.pdf`;
    const filePath = new URL(`../../public/uploads/${fileName}`, import.meta.url);
    await fs.mkdir(new URL("../../public/uploads/", import.meta.url), { recursive: true });
    await fs.writeFile(filePath, "old analysis cv");
    try {
      const source = await CVAnalysis.collection.insertOne({ userId: owner._id, cvFileName: "Frontend CV.pdf", cvFileId: fileName, createdAt: new Date(), mode: "jd" });
      const ownerActor = await actor(owner);
      const copied = await service.createRequest(ownerActor, { ...fields, cvSource: `analysis:${source.insertedId}` }, { jd: files.jd });
      const file = await service.getRequestFile(ownerActor, String(copied._id), "cv");
      assert.equal(file.name, "Frontend CV.pdf");
      assert.equal(Buffer.from(file.data).toString(), "old analysis cv");
      const { listOwnedDocuments } = await import("../services/mentorshipDocumentsService.js");
      assert.equal((await listOwnedDocuments(String(stranger._id))).some(document => document.id === `analysis:${source.insertedId}`), false);
    } finally { await fs.unlink(filePath); }
  });
  it("rejects mixed sources, missing files, path traversal and arbitrary remote URLs", async () => {
    const { CVAnalysis } = await import("../models/CVAnalysis.js");
    const { readOwnedDocument } = await import("../services/mentorshipDocumentsService.js");
    const owner = await User.create({ name: "Invalid source owner", email: "invalid-source@test.local", role: "customer" });
    const ownerActor = await actor(owner);
    await assert.rejects(async () => service.createRequest(ownerActor, { ...fields, cvSource: "request:invalid" }, files), { status: 400 });
    for (const data of [{ cvFileId: "../package.json" }, { cvFileId: "missing-saved-cv.pdf" }, { cvFileUrl: "http://127.0.0.1:5000/private.pdf" }, { cvFileUrl: "https://untrusted.example/cv.pdf" }]) {
      const source = await CVAnalysis.collection.insertOne({ userId: owner._id, cvFileName: "CV.pdf", ...data, createdAt: new Date() });
      await assert.rejects(async () => readOwnedDocument(String(owner._id), `analysis:${source.insertedId}`, "cv"), { status: 410 });
    }
  });
});

describe("Compact mentorship request", () => {
  it("generates a title, requires a budget for one session and keeps omitted path budget unspecified", async () => {
    const owner = await User.create({ name: "Compact form", email: "compact-form@test.local", role: "customer" });
    const ownerActor = await actor(owner);
    const sessionForm = (budget) => {
      const form = new FormData();
      form.append("position", "Frontend Developer");
      form.append("sessionType", "mock_interview");
      form.append("requestKind", "session");
      form.append("description", "Cần luyện React và trình bày kinh nghiệm dự án trong CV.");
      if (budget != null) form.append("budget", String(budget));
      form.append("cv", new Blob(["cv"]), "cv.pdf");
      form.append("jd", new Blob(["jd"]), "jd.pdf");
      return form;
    };
    const missing = await fetch(`${baseUrl}/api/mentorship-requests`, { method: "POST", headers: headers(owner), body: sessionForm(null) });
    assert.equal(missing.status, 400, "Nhu cầu một buổi phải có ngân sách");
    assert.equal((await fetch(`${baseUrl}/api/mentorship-requests`, { method: "POST", headers: headers(owner), body: sessionForm(0) })).status, 400);
    const response = await fetch(`${baseUrl}/api/mentorship-requests`, { method: "POST", headers: headers(owner), body: sessionForm(200000) });
    assert.equal(response.status, 201);
    const { request } = await response.json();
    assert.equal(request.title, "Phỏng vấn thử · Frontend Developer");
    assert.equal(request.budget, 200000);
    assert.equal(request.availability, "");
    const created = await service.createRequest(ownerActor, { position: "Backend Developer", sessionType: "cv_review", description: "Cần góp ý cách trình bày dự án và kinh nghiệm trong CV.", budget: "", availability: "" }, files);
    assert.equal(created.title, "Lộ trình · Backend Developer", "Nhu cầu lộ trình không lấy tên hình thức hỗ trợ làm tiêu đề");
    assert.equal(created.budget, null);
    const free = await service.createRequest(ownerActor, { ...fields, budget: 0 }, files);
    assert.equal(free.budget, 0, "An explicit zero budget must stay distinct from an unspecified budget");
  });
  it("one-session request: mentor proposes 1–3 open slots; mentee sees which are still free", async () => {
    const owner = await User.create({ name: "Slot owner", email: "slot-owner@test.local", role: "customer" });
    const request = await service.createRequest(await actor(owner), { ...fields, requestKind: "session", budget: 200000 }, files);
    const mentorActor = await actor(mentors[1].user);
    const asMentor = await service.requestDTO(await service.loadRequest(String(request._id)), mentorActor);
    assert.ok(asMentor.myOpenSlots.length > 3, "Mentor thấy giờ trống của mình để chọn");
    await assert.rejects(service.sendOffer(mentorActor, String(request._id), offerBody), { status: 400, message: /ít nhất 1 khung giờ/ });
    await assert.rejects(service.sendOffer(mentorActor, String(request._id), { ...offerBody, proposedSlots: [{ date: "01/01/2020", timeSlot: "10:00" }] }), { status: 400, message: /không còn trống/ });
    const tooMany = asMentor.myOpenSlots.slice(0, 4);
    await assert.rejects(service.sendOffer(mentorActor, String(request._id), { ...offerBody, proposedSlots: tooMany }), { status: 400 });
    const [s1, s2] = asMentor.myOpenSlots.slice(-2);
    const offered = await service.sendOffer(mentorActor, String(request._id), { ...offerBody, availability: "", proposedSlots: [s2, s1, s2] });
    const offer = offered.offers[0];
    assert.deepEqual(offer.proposedSlots.map(x => x.timeSlot), [s1.timeSlot, s2.timeSlot], "Bỏ trùng và xếp theo thời gian");
    assert.match(offer.availability, new RegExp(s1.date.replace(/\//g, "\\/")));
    // Người khác đặt mất giờ s1 → mentee thấy giờ đó hết chỗ.
    await Booking.create({ mentorId: mentors[1].mentor._id, userId: stranger._id, date: s1.date, timeSlot: s1.timeSlot, durationMinutes: 60, sessionType: "mock_interview", status: "confirmed", paymentStatus: "paid", price: 1, totalAmount: 1, platformFee: 0, vat: 0 });
    const asOwner = await service.requestDTO(await service.loadRequest(String(request._id)), await actor(owner));
    const slots = asOwner.offers[0].proposedSlots;
    assert.equal(slots.find(x => x.timeSlot === s1.timeSlot && x.date === s1.date).available, false);
    assert.equal(slots.find(x => x.timeSlot === s2.timeSlot && x.date === s2.date).available, true);
    assert.equal(asOwner.myOpenSlots, undefined);
  });
  it("one-session request: unpaid booking is not shown as confirmed; once the transfer expires the mentee can book again", async () => {
    const owner = await User.create({ name: "Unpaid owner", email: "unpaid-owner@test.local", role: "customer" });
    const request = await service.createRequest(await actor(owner), { ...fields, requestKind: "session", budget: 200000 }, files);
    const offered = await service.sendOffer(await actor(mentors[0].user), String(request._id), await sessionOfferBody(request));
    await service.selectOffer(await actor(owner), String(request._id), String(offered.offers[0]._id));
    const day = (n) => { const d = new Date(Date.now() + n * 86400000); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; };
    const first = await createBooking(String(owner._id), { mentorshipRequestId: String(request._id), mentorId: mentors[0].mentor.publicId, date: day(16), timeSlot: "16:00", paymentMethod: "transfer" });
    assert.equal(first.ok, true, first.error);
    let dto = await service.requestDTO(await service.loadRequest(String(request._id)), await actor(owner));
    assert.equal(dto.bookingId, first.booking.id);
    assert.equal(dto.bookingPaid, false, "Chưa chuyển khoản thì chưa phải lịch đã xác nhận");
    assert.ok(dto.bookingPaymentExpiresAt);
    // Còn hạn: đặt giờ khác bị chặn (một booking mỗi nhu cầu).
    assert.equal((await createBooking(String(owner._id), { mentorshipRequestId: String(request._id), mentorId: mentors[0].mentor.publicId, date: day(16), timeSlot: "17:00", paymentMethod: "transfer" })).status, 409);
    // Quá hạn chuyển khoản → nhu cầu trở lại chưa có lịch, đặt lại được.
    await Booking.updateOne({ _id: first.booking.id }, { $set: { paymentExpiresAt: new Date(Date.now() - 60000) } });
    dto = await service.requestDTO(await service.loadRequest(String(request._id)), await actor(owner));
    assert.equal(dto.bookingId, "");
    const again = await createBooking(String(owner._id), { mentorshipRequestId: String(request._id), mentorId: mentors[0].mentor.publicId, date: day(16), timeSlot: "17:00", paymentMethod: "transfer" });
    assert.equal(again.ok, true, again.error);
    assert.equal((await Booking.findById(first.booking.id).lean()).status, "cancelled");
    // Đang giữ giờ chờ chuyển khoản hoặc đã trả tiền: không đóng nhu cầu (buổi vẫn còn).
    await assert.rejects(async () => service.closeRequest(await actor(owner), String(request._id)), { status: 409 });
    await Booking.updateOne({ _id: again.booking.id }, { $set: { paymentStatus: "paid", status: "confirmed" } });
    await assert.rejects(async () => service.closeRequest(await actor(owner), String(request._id)), /đã thanh toán/);
  });
  it("one-session request: tự đóng khi qua giờ đề xuất cuối cùng mà chưa đặt buổi; đã có buổi thì giữ nguyên", async () => {
    const { Notification } = await import("../models/Notification.js");
    const { parseBookingStartMs } = await import("../utils/bookingSchedule.js");
    const make = async (email) => {
      const owner = await User.create({ name: "Expiry owner", email, role: "customer" });
      const request = await service.createRequest(await actor(owner), { ...fields, requestKind: "session", budget: 200000 }, files);
      const offered = await service.sendOffer(await actor(mentors[0].user), String(request._id), await sessionOfferBody(request));
      await service.selectOffer(await actor(owner), String(request._id), String(offered.offers[0]._id));
      const slot = offered.offers[0].proposedSlots.at(-1);
      return { owner, request, lastMs: parseBookingStartMs(slot.date, slot.timeSlot) };
    };
    const idle = await make("expiry-idle@test.local");
    const booked = await make("expiry-booked@test.local");
    await Booking.create({ userId: booked.owner._id, mentorId: mentors[0].mentor._id, mentorshipRequestId: booked.request._id, date: "01/01/2031", timeSlot: "09:00", sessionType: "mock_interview", status: "confirmed", paymentStatus: "paid", durationMinutes: 60, price: 200000, vat: 0, platformFee: 0, totalAmount: 200000 });

    // Chưa tới giờ đề xuất cuối: không đóng.
    await service.expireUnbookedSessionRequests(new Date(idle.lastMs - 60000));
    assert.equal((await Request.findById(idle.request._id).lean()).status, "selected");

    const after = new Date(Math.max(idle.lastMs, booked.lastMs) + 60000);
    await service.expireUnbookedSessionRequests(after);
    assert.equal((await Request.findById(idle.request._id).lean()).status, "closed");
    assert.equal((await Request.findById(booked.request._id).lean()).status, "selected", "Đã có buổi thì không đóng");
    await new Promise(r => setTimeout(r, 50));
    assert.ok(await Notification.findOne({ userId: idle.owner._id, title: "Nhu cầu đã đóng" }).lean(), "Báo mentee");
    assert.ok(await Notification.findOne({ userId: mentors[0].user._id, title: "Nhu cầu đã đóng" }).lean(), "Báo mentor");
  });
  it("one-session request: the mentee's budget is the session fee, whatever the mentor's listed price", async () => {
    const owner = await User.create({ name: "Budget owner", email: "budget-owner@test.local", role: "customer" });
    const request = await service.createRequest(await actor(owner), { ...fields, requestKind: "session", budget: 180000 }, files);
    const offered = await service.sendOffer(await actor(mentors[0].user), String(request._id), { ...(await sessionOfferBody(request)), prepNote: "  Ôn dự án gần nhất theo STAR.  " });
    assert.equal(offered.offers[0].prepNote, "Ôn dự án gần nhất theo STAR.");
    assert.equal(offered.offers[0].priceEstimate, 180000, "Phí trong đề nghị là ngân sách mentee, không phải giá 250.000đ của mentor");
    await service.selectOffer(await actor(owner), String(request._id), String(offered.offers[0]._id));
    const d = new Date(Date.now() + 15 * 86400000);
    const created = await createBooking(String(owner._id), { mentorshipRequestId: String(request._id), mentorId: mentors[0].mentor.publicId, date: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`, timeSlot: "15:00", paymentMethod: "transfer" });
    assert.equal(created.ok, true, created.error);
    const booking = await Booking.findById(created.booking.id).lean();
    assert.equal(booking.price, 180000);
    assert.equal(booking.totalAmount, 180000);
    assert.equal(booking.mentorPrepNote, "Ôn dự án gần nhất theo STAR.", "Lời dặn gửi kèm giờ thành lời dặn trước buổi");
  });
});
