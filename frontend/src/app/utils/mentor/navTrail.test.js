import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { recordTrail, trailBefore, trailLabel } from "./navTrail.js";

function memoryStorage() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
}

describe("navTrail", () => {
  it("trang trước là nơi mentor vào từ đó, không cố định Lịch làm việc", () => {
    const s = memoryStorage();
    recordTrail("/mentor/requests", "", s);
    recordTrail("/mentor/requests/r1", "", s);
    assert.deepEqual(trailBefore("/mentor/meeting-detail/b1", s), [
      { label: "Nhu cầu mentee", to: "/mentor/requests" },
      { label: "Chi tiết nhu cầu", to: "/mentor/requests/r1" },
    ]);
  });

  it("vào trang gốc ở menu thì làm lại vết; quay lại trang cũ thì cắt phần sau", () => {
    const s = memoryStorage();
    recordTrail("/mentor/requests", "", s);
    recordTrail("/mentor/requests/r1", "", s);
    recordTrail("/mentor/schedule", "", s);
    recordTrail("/mentor/meeting-detail/b1", "", s);
    recordTrail("/mentor/session-feedback/b1", "", s);
    recordTrail("/mentor/meeting-detail/b1", "", s);
    assert.deepEqual(trailBefore("/mentor/meeting-detail/b1", s), [{ label: "Lịch làm việc", to: "/mentor/schedule" }]);
  });

  it("mở thẳng (chưa có vết) thì rỗng; giữ query của trang trước", () => {
    const s = memoryStorage();
    assert.deepEqual(trailBefore("/mentor/meeting-detail/b1", s), []);
    recordTrail("/mentor/learning-paths/new", "?requestId=r1", s);
    assert.deepEqual(trailBefore("/mentor/requests/r1", s), [{ label: "Soạn lộ trình", to: "/mentor/learning-paths/new?requestId=r1" }]);
    assert.equal(trailLabel("/mentor/unknown"), "");
  });
});
