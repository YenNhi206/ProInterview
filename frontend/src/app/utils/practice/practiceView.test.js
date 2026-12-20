import { test } from "node:test";
import assert from "node:assert/strict";
import { canJoinRound, candidateNextStep, formatPracticeDay, openPracticeForJob, practiceProgress, programFormError, slotStartMs } from "./practiceView.js";

const pad = (n) => String(n).padStart(2, "0");
const at = (offsetMin) => {
  const d = new Date(Date.now() + offsetMin * 60_000);
  return { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};

test("canJoinRound: 15 phút trước giờ bắt đầu tới 60 phút sau giờ kết thúc, chỉ vòng scheduled", () => {
  assert.equal(canJoinRound({ status: "scheduled", durationMinutes: 60, ...at(10) }), true);
  assert.equal(canJoinRound({ status: "scheduled", durationMinutes: 60, ...at(30) }), false);
  assert.equal(canJoinRound({ status: "scheduled", durationMinutes: 60, ...at(-100) }), true);
  assert.equal(canJoinRound({ status: "scheduled", durationMinutes: 60, ...at(-130) }), false);
  assert.equal(canJoinRound({ status: "open", durationMinutes: 60, ...at(0) }), false);
});

test("candidateNextStep theo trạng thái", () => {
  assert.match(candidateNextStep({ status: "pending_payment" }), /Chuyển khoản/);
  assert.match(candidateNextStep({ status: "active", rounds: [{ status: "done", order: 1 }, { status: "open", order: 2, name: "Kỹ thuật" }] }), /đang xếp lịch vòng 2/);
  assert.match(candidateNextStep({ status: "active", rounds: [{ status: "proposed", order: 1, timeSlot: "09:00", date: "05/12/2026" }] }), /Xác nhận lịch vòng 1/);
  assert.match(candidateNextStep({ status: "active", rounds: [{ status: "scheduled", order: 1, timeSlot: "19:00", date: "05/12/2026" }] }), /19:00 ngày 05\/12\/2026/);
  assert.match(candidateNextStep({ status: "active", rounds: [{ status: "done" }, { status: "locked" }] }), /Chờ doanh nghiệp/);
});

test("practiceProgress bỏ vòng huỷ", () => {
  assert.deepEqual(practiceProgress([{ status: "done" }, { status: "cancelled" }, { status: "open" }]), { done: 1, total: 2 });
});

test("formatPracticeDay / slotStartMs", () => {
  assert.equal(formatPracticeDay("05/12/2026"), "Thứ Bảy, 05/12");
  assert.ok(Number.isNaN(slotStartMs("sai", "19:00")));
});

test("programFormError: bật bán cần giá, vòng (lịch do HR tự xếp, không bắt buộc)", () => {
  const base = { enabled: true, price: 900000, rounds: [{ name: "HR", durationMinutes: 30 }], recurringSchedule: [{ dayOfWeek: 0, slots: ["19:00"] }] };
  assert.equal(programFormError(base), "");
  assert.match(programFormError({ ...base, price: 0 }), /giá/);
  assert.match(programFormError({ ...base, rounds: [] }), /ít nhất 1 vòng/);
  assert.equal(programFormError({ ...base, recurringSchedule: [] }), "");
  assert.match(programFormError({ ...base, rounds: [{ name: "HR", durationMinutes: 10 }] }), /15 đến 240/);
  assert.equal(programFormError({ enabled: false, rounds: [] }), "");
});

test("openPracticeForJob: chỉ gói chờ thanh toán / đang luyện của đúng tin", () => {
  const list = [
    { id: "c1", status: "cancelled", job: { id: "job-a" } },
    { id: "d1", status: "completed", job: { id: "job-a" } },
    { id: "b1", status: "active", job: { id: "job-b" } },
    { id: "a1", status: "pending_payment", job: { id: "job-a" } },
  ];
  assert.equal(openPracticeForJob(list, "job-a")?.id, "a1");
  assert.equal(openPracticeForJob(list, "job-b")?.id, "b1");
  // Gói đã xong hoặc đã huỷ thì mua lại được.
  assert.equal(openPracticeForJob(list.slice(0, 2), "job-a"), null);
  assert.equal(openPracticeForJob(list, "job-x"), null);
  assert.equal(openPracticeForJob(null, "job-a"), null);
  assert.equal(openPracticeForJob(list, ""), null);
});
