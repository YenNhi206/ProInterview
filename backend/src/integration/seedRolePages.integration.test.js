/**
 * Seed đủ dữ liệu cho mọi trang của Platform Moderator, Company Moderator và ứng viên
 * (`npm run seed:meeting-test` gọi `seedRolePagesDemo`): gọi đúng API các trang dùng, không trang nào trống.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { applyTestEnv, mintAccessToken, startHttpServer, stopHttpServer } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

const PROBES = {
  moderator: [
    ["/api/moderator/courses/pending", (b) => b.courses],
    ["/api/moderator/courses/published?limit=50", (b) => b.courses],
    ["/api/moderator/questions?status=pending_review&page=1&limit=20", (b) => b.questions ?? b.items],
    ["/api/moderator/company-questions?status=pending_platform_review", (b) => b.questions ?? b.items],
    ["/api/moderator/company-questions?status=rejected", (b) => b.questions ?? b.items],
    ["/api/moderator/rubrics?status=pending_review", (b) => b.rubrics ?? b.items],
    ["/api/moderator/rubrics?status=approved", (b) => b.rubrics ?? b.items],
    ["/api/moderator/queue?page=1&limit=20", (b) => b.items],
    ["/api/moderator/queue?type=job_post_report&page=1&limit=20", (b) => b.items],
    ["/api/moderator/jobs?reported=true&page=1&limit=20", (b) => b.jobs ?? b.items],
    ["/api/moderator/ai-improvements?status=proposed&page=1&limit=20", (b) => b.proposals ?? b.items],
  ],
  company: [
    ["/api/company/questions?status=draft", (b) => b.questions ?? b.items],
    ["/api/company/questions?status=pending_platform_review", (b) => b.questions ?? b.items],
    ["/api/company/questions?status=approved", (b) => b.questions ?? b.items],
    ["/api/company/questions?status=rejected", (b) => b.questions ?? b.items],
    ["/api/company/rubrics", (b) => b.rubrics ?? b.items],
    ["/api/company/jobs?limit=100", (b) => b.jobs ?? b.items],
    ["/api/company/practices", (b) => b.practices ?? b.items],
    ["/api/company/applications", (b) => b.applications ?? b.items],
  ],
  candidate: [
    ["/api/enrollments/my", (b) => b.enrollments ?? b.items],
    ["/api/company-practices/me", (b) => b.practices ?? b.items],
    ["/api/applications/me", (b) => b.applications ?? b.items],
  ],
  mentee: [
    ["/api/enrollments/my", (b) => b.enrollments ?? b.items],
    ["/api/bookings", (b) => b.bookings ?? b.items],
  ],
};

const EMAILS = {
  moderator: "moderator@dev.local",
  company: "hr.fpt@prointerview.vn",
  candidate: "candidate.demo@prointerview.vn",
  mentee: "candidate.mentee@prointerview.vn",
};

describe("Seed trang theo role: không trang nào trống", () => {
  let mongod;
  let server;
  let baseUrl;
  let User;

  before(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGO_URI = mongod.getUri();
    delete process.env.TARGET_MONGO_URI;
    const { seedMeetingTest } = await import("../scripts/seedMeetingTest.js");
    await seedMeetingTest();
    ({ User } = await import("../models/User.js"));
    const { createApp } = await import("../app.js");
    ({ server, baseUrl } = await startHttpServer(createApp()));
  });

  after(async () => {
    if (server) await stopHttpServer(server);
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  for (const [role, probes] of Object.entries(PROBES)) {
    for (const [path, pick] of probes) {
      it(`${role} ${path} có dữ liệu`, async () => {
        const user = await User.findOne({ email: EMAILS[role] }).lean();
        assert.ok(user, `thiếu tài khoản ${EMAILS[role]}`);
        const res = await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${mintAccessToken(user._id)}` } });
        const body = await res.json();
        assert.equal(res.status, 200, JSON.stringify(body).slice(0, 300));
        const list = pick(body);
        assert.ok(Array.isArray(list), `không đọc được danh sách: ${Object.keys(body).join(",")}`);
        assert.ok(list.length > 0, "danh sách trống");
      });
    }
  }
});
