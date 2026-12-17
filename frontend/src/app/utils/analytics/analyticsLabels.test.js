import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { groupTopRoutes, labelRoute } from "./analyticsLabels.js";

describe("labelRoute", () => {
  it("trang có id trong đường dẫn ra nhãn tiếng Việt, không in mã id", () => {
    assert.equal(labelRoute("/learning-paths/6b13ce8772d24be7f9636af1"), "Chi tiết lộ trình");
    assert.equal(labelRoute("/jobs/6b09264c1445e7be1550cb81"), "Chi tiết việc làm");
    assert.equal(labelRoute("/cv-analysis/jd/result/6b1fe1eededadfdd013f6550"), "Kết quả phân tích CV theo JD");
    assert.equal(labelRoute("/cv-analysis/best-fit"), "Gợi ý việc phù hợp CV");
    assert.equal(labelRoute("/interview"), "Phỏng vấn AI");
    assert.equal(labelRoute("/cvs"), "Kho CV");
  });
});

describe("groupTopRoutes", () => {
  it("gộp cùng nhãn, cộng lượt và thời gian, sắp theo thời gian, cắt theo limit", () => {
    const rows = groupTopRoutes([
      { route: "/learning-paths/a1", visits: 2, totalMs: 10_000, uniqueUsers: 1 },
      { route: "/learning-paths/b2", visits: 1, totalMs: 6_000, uniqueUsers: 2 },
      { route: "/interview", visits: 3, totalMs: 120_000, uniqueUsers: 1 },
      { route: "/cvs", visits: 3, totalMs: 9_000, uniqueUsers: 1 },
    ], 2);
    assert.deepEqual(rows.map((r) => r.label), ["Phỏng vấn AI", "Chi tiết lộ trình"]);
    assert.equal(rows[1].visits, 3);
    assert.equal(rows[1].totalMs, 16_000);
    assert.equal(rows[1].uniqueUsers, 2);
    assert.equal(Math.round(rows[1].avgMs), 5333);
  });

  it("dữ liệu rỗng trả mảng rỗng", () => {
    assert.deepEqual(groupTopRoutes(undefined), []);
  });
});
