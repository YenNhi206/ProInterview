import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { isMeetingCheckInImageUrl } from "./resolveStoredUploadUrl.js";

const savedCloud = process.env.CLOUDINARY_CLOUD_NAME;
afterEach(() => {
  if (savedCloud === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
  else process.env.CLOUDINARY_CLOUD_NAME = savedCloud;
});

describe("isMeetingCheckInImageUrl: ảnh check-in mentor chỉ nhận file tải qua hệ thống", () => {
  it("nhận ảnh local /uploads/<tên file> (dev)", () => {
    assert.equal(isMeetingCheckInImageUrl("/uploads/file-1765000000000-ab12cd.jpg"), true);
    assert.equal(isMeetingCheckInImageUrl("/uploads/file-1.webp"), true);
  });

  it("nhận Cloudinary đúng cloud và đúng thư mục check-in", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "pi-cloud";
    assert.equal(
      isMeetingCheckInImageUrl("https://res.cloudinary.com/pi-cloud/image/upload/v1765/prointerview/meeting-checkins/abc.jpg"),
      true,
    );
  });

  it("từ chối link ngoài, cloud khác, thư mục khác, chuỗi bất kỳ", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "pi-cloud";
    for (const url of [
      "",
      "abc",
      "https://img/y.jpg",
      "https://evil.example/uploads/x.jpg",
      "http://res.cloudinary.com/pi-cloud/image/upload/v1/prointerview/meeting-checkins/a.jpg",
      "https://res.cloudinary.com/other-cloud/image/upload/v1/prointerview/meeting-checkins/a.jpg",
      "https://res.cloudinary.com/pi-cloud/image/upload/v1/prointerview/avatars/a.jpg",
      "/uploads/../secret.jpg",
      "/uploads/cv.pdf",
      "/uploads/sub/dir.jpg",
    ]) {
      assert.equal(isMeetingCheckInImageUrl(url), false, url);
    }
  });

  it("chưa cấu hình Cloudinary: không nhận link Cloudinary nào", () => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    assert.equal(
      isMeetingCheckInImageUrl("https://res.cloudinary.com/pi-cloud/image/upload/v1/prointerview/meeting-checkins/a.jpg"),
      false,
    );
  });
});
