/**
 * Platform Moderator nhận thông báo khi có việc mới chờ duyệt (`moderatorNotifyService`):
 * gộp khi còn thông báo chưa đọc cùng loại, tôn trọng cài đặt tắt, bỏ người vừa thao tác và tài khoản khóa.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { applyTestEnv, startMongoHarness, stopMongoHarness } from "../test_helpers/mongoTestHarness.js";

applyTestEnv();

let harness;
let User;
let Notification;
let notifyPlatformModerators;
let mod1;
let mod2;

before(async () => {
  harness = await startMongoHarness();
  ({ User } = await import("../models/User.js"));
  ({ Notification } = await import("../models/Notification.js"));
  ({ notifyPlatformModerators } = await import("../services/moderatorNotifyService.js"));
  mod1 = await User.create({ name: "Mod 1", email: "mod1-notify@test.local", role: "moderator" });
  mod2 = await User.create({ name: "Mod 2", email: "mod2-notify@test.local", role: "moderator" });
  await User.create({ name: "Mod khóa", email: "mod-locked-notify@test.local", role: "moderator", isActive: false });
  await User.create({ name: "Ứng viên", email: "cand-notify@test.local", role: "customer" });
});

after(async () => {
  if (harness) await stopMongoHarness(harness);
});

beforeEach(async () => {
  await Notification.deleteMany({});
  await User.updateMany({}, { $unset: { "settings.notificationPrefs": 1 } });
});

const session = () => ({
  type: "moderation_session_review",
  title: "Buổi phỏng vấn AI chờ chốt kết quả",
  body: "Có buổi mới.",
  actionUrl: "/moderator/session-reviews",
});

describe("Thông báo việc chờ duyệt cho Platform Moderator", () => {
  it("mọi moderator đang hoạt động nhận 1 thông báo có link; tài khoản khóa và role khác không nhận", async () => {
    const sent = await notifyPlatformModerators(session());
    assert.equal(sent, 2);
    const rows = await Notification.find({}).lean();
    assert.equal(rows.length, 2);
    assert.ok(rows.every((n) => n.type === "moderation_session_review" && n.metadata.actionUrl === "/moderator/session-reviews"));
  });

  it("còn thông báo chưa đọc cùng loại thì không gửi thêm; đọc rồi thì báo lại", async () => {
    await notifyPlatformModerators(session());
    assert.equal(await notifyPlatformModerators(session()), 0);
    assert.equal(await Notification.countDocuments({ userId: mod1._id }), 1);
    await Notification.updateMany({ userId: mod1._id }, { $set: { isRead: true } });
    assert.equal(await notifyPlatformModerators(session()), 1);
    assert.equal(await Notification.countDocuments({ userId: mod1._id }), 2);
  });

  it("groupKey khác nhau thì gửi riêng (câu hỏi của 2 công ty)", async () => {
    const q = (companyKey) => ({
      type: "moderation_company_question",
      title: "Câu hỏi doanh nghiệp chờ duyệt",
      body: "x",
      actionUrl: "/moderator/company-questions",
      groupKey: companyKey,
    });
    await notifyPlatformModerators(q("company:a"));
    await notifyPlatformModerators(q("company:a"));
    await notifyPlatformModerators(q("company:b"));
    assert.equal(await Notification.countDocuments({ userId: mod1._id }), 2);
  });

  it("moderator tắt loại này trong Cài đặt thì không nhận", async () => {
    await User.updateOne({ _id: mod2._id }, { $set: { "settings.notificationPrefs.moderator.session_review_pending": false } });
    assert.equal(await notifyPlatformModerators(session()), 1);
    assert.equal(await Notification.countDocuments({ userId: mod2._id }), 0);
  });

  it("không báo cho chính người vừa gửi (excludeUserId)", async () => {
    await notifyPlatformModerators({ ...session(), type: "moderation_interview_script", excludeUserId: mod1._id });
    assert.equal(await Notification.countDocuments({ userId: mod1._id }), 0);
    assert.equal(await Notification.countDocuments({ userId: mod2._id }), 1);
  });
});
