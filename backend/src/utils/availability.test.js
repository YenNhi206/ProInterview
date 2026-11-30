/**
 * CP-03: khung giờ mở theo lịch — dùng chung cho mentor và gói luyện của công ty.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getScheduleSlotsForDate, hasExplicitSchedule, scheduleDayOfWeek, scheduleSlotClosedReason, toIsoDate } from "./availability.js";

const COMPANY = { openWhenUndeclared: false, owner: "công ty" };

describe("availability (CP-03)", () => {
  it("0 = Thứ Hai … 6 = Chủ nhật", () => {
    assert.equal(scheduleDayOfWeek("2026-11-30"), 0); // Thứ Hai
    assert.equal(scheduleDayOfWeek("2026-12-05"), 5); // Thứ Bảy
    assert.equal(scheduleDayOfWeek("2026-12-06"), 6); // Chủ nhật
  });

  it("ưu tiên ngày nghỉ → lịch theo ngày → lịch tuần; đọc được cả Map lẫn object", () => {
    const schedule = {
      availableSlots: new Map([["05/12/2026", ["09:00"]]]),
      blockedDates: ["12/12/2026"],
      recurringSchedule: [{ dayOfWeek: 5, slots: ["19:00", "20:00"] }],
    };
    assert.deepEqual(getScheduleSlotsForDate(schedule, "05/12/2026"), ["09:00"]);
    assert.deepEqual(getScheduleSlotsForDate(schedule, "12/12/2026"), []);
    assert.deepEqual(getScheduleSlotsForDate(schedule, "19/12/2026"), ["19:00", "20:00"]);
    assert.deepEqual(getScheduleSlotsForDate(schedule, "14/12/2026"), []);
    assert.deepEqual(getScheduleSlotsForDate({ availableSlots: { "2026-12-05": ["10:00"] } }, "05/12/2026"), ["10:00"]);
    assert.equal(toIsoDate("5/12/2026"), "2026-12-05");
  });

  it("mentor chưa khai báo lịch: mọi giờ mở; công ty chưa khai báo lịch: đóng", () => {
    assert.equal(hasExplicitSchedule({}), false);
    assert.equal(scheduleSlotClosedReason({}, "05/12/2026", "19:00"), "");
    assert.equal(scheduleSlotClosedReason({}, "05/12/2026", "19:00", COMPANY), "Công ty chưa mở lịch.");
  });

  it("lịch công ty: chỉ khung đã mở; ngày lịch không nói tới thì đóng", () => {
    const schedule = { availableSlots: { "05/12/2026": ["19:00"] } };
    assert.equal(scheduleSlotClosedReason(schedule, "05/12/2026", "19:00", COMPANY), "");
    assert.equal(scheduleSlotClosedReason(schedule, "05/12/2026", "20:00", COMPANY), "Khung giờ này không nằm trong lịch công ty mở.");
    assert.equal(scheduleSlotClosedReason(schedule, "06/12/2026", "19:00", COMPANY), "Công ty không mở lịch cho ngày này.");
    // Mentor: ngày lịch không nói tới thì vẫn mở (giữ hành vi cũ).
    assert.equal(scheduleSlotClosedReason(schedule, "06/12/2026", "19:00"), "");
  });
});
