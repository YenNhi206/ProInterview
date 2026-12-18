import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { userRoleCards } from "./userRoleCards.js";

const keys = (u) => userRoleCards(u).map((c) => c.key);

describe("userRoleCards", () => {
  it("ứng viên: gói, lượt CV, phỏng vấn AI, lịch hẹn · khóa học", () => {
    const cards = userRoleCards({
      role: "customer",
      plan: "free",
      quota: { cvAnalysisUsed: 3, cvAnalysisLimit: 3, interviewUsed: 0, interviewLimit: 1 },
      roleStats: { kind: "customer", bookingsCount: 2, enrollmentsCount: 1, activeLearningPaths: 1, applications: 4 },
    });
    assert.deepEqual(cards.map((c) => c.key), ["plan", "cv", "interview", "learning"]);
    assert.equal(cards[1].hint, "Đã dùng hết lượt");
    assert.equal(cards[3].value, "2 · 1");
    assert.match(cards[3].hint, /1 lộ trình đang học, 4 đơn ứng tuyển/);
  });

  it("cố vấn không có thẻ CV / phỏng vấn AI, có đánh giá, buổi dạy, ví", () => {
    const cards = userRoleCards({
      role: "mentor",
      roleStats: { kind: "mentor", hasProfile: true, rating: 4.75, reviewCount: 8, completedSessions: 12, upcomingSessions: 2, availableBalance: 500000 },
    });
    assert.deepEqual(cards.map((c) => c.key), ["rating", "sessions", "paths", "wallet"]);
    assert.equal(cards[0].value, "4.8 / 5");
    assert.equal(cards[1].hint, "2 buổi sắp diễn ra");
    assert.ok(!keys({ role: "mentor", roleStats: {} }).includes("cv"));
  });

  it("cố vấn chưa có đánh giá thì hiện Chưa có, không phải 0.0", () => {
    assert.equal(userRoleCards({ role: "mentor", roleStats: { hasProfile: true, rating: 0, reviewCount: 0 } })[0].value, "Chưa có");
  });

  it("HR công ty: công ty, tin, đơn, gói luyện; chưa gắn công ty chỉ còn 1 thẻ", () => {
    const u = { role: "company_moderator", company: { name: "FPT", status: "active" }, roleStats: { hasCompany: true, newApplications: 3 } };
    assert.deepEqual(keys(u), ["company", "jobs", "applications", "practices"]);
    assert.equal(userRoleCards(u)[2].hint, "3 đơn chưa xem");
    assert.deepEqual(keys({ role: "company_moderator", company: null, roleStats: { hasCompany: false } }), ["company"]);
  });

  it("moderator và admin có thẻ riêng", () => {
    assert.deepEqual(keys({ role: "moderator", roleStats: {} }), ["inReview", "resolved", "sessions", "questions"]);
    assert.deepEqual(keys({ role: "admin", roleStats: {} }), ["actions", "failed", "last"]);
  });
});
