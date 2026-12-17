import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { aiCostKindLabel, formatUsd, summarizeAiCost, utcDayKey } from "./aiCostSummary.js";

const NOW = Date.UTC(2026, 11, 17, 3, 0, 0); // 17/12/2026 03:00 UTC

describe("summarizeAiCost (AIS-08)", () => {
  it("cộng theo loại, sắp theo chi phí, tính phần trăm; hôm nay theo ngày UTC hiện tại", () => {
    const s = summarizeAiCost(
      {
        byDayAndKind: [
          { day: "2026-12-16", kind: "llm_call", costUsd: 0.3, count: 30 },
          { day: "2026-12-16", kind: "rubric_scoring", costUsd: 0.1, count: 20 },
          { day: "2026-12-17", kind: "llm_call", costUsd: 0.6, count: 50 },
        ],
      },
      { now: NOW },
    );
    assert.equal(s.totalUsd, 1);
    assert.equal(s.totalCount, 100);
    assert.equal(s.todayUsd, 0.6);
    assert.equal(s.yesterdayUsd, 0.4);
    assert.equal(s.spike, false);
    assert.deepEqual(s.byKind.map((k) => [k.kind, k.costUsd, k.count, k.sharePct]), [
      ["llm_call", 0.9, 80, 90],
      ["rubric_scoring", 0.1, 20, 10],
    ]);
    assert.equal(s.byKind[1].label, "Chấm rubric doanh nghiệp");
  });

  it("hôm nay chưa có lời gọi nào → 0, không lấy số của ngày cuối cùng có dữ liệu", () => {
    const s = summarizeAiCost({ byDayAndKind: [{ day: "2026-12-15", kind: "llm_call", costUsd: 2, count: 5 }] }, { now: NOW });
    assert.equal(s.todayUsd, 0);
    assert.equal(s.yesterdayUsd, 0);
    assert.equal(s.totalUsd, 2);
  });

  it("hôm nay gấp hơn 2 lần hôm qua → spike", () => {
    const s = summarizeAiCost(
      {
        byDayAndKind: [
          { day: "2026-12-16", kind: "llm_call", costUsd: 0.1, count: 1 },
          { day: "2026-12-17", kind: "llm_call", costUsd: 0.25, count: 3 },
        ],
      },
      { now: NOW },
    );
    assert.equal(s.spike, true);
  });

  it("có lượt gọi mà 0 USD → unpricedKinds; ngưỡng vượt → exceededThresholds", () => {
    const s = summarizeAiCost(
      {
        byDayAndKind: [{ day: "2026-12-17", kind: "avatar_video_elevenlabs", costUsd: 0, count: 4 }],
        kindThresholds: [
          { kind: "rubric_scoring", costUsd: 3, count: 10, maxDailyUsd: 2, maxDailyCount: 300, exceeded: true },
          { kind: "course_prescreen", costUsd: 0, count: 0, maxDailyUsd: 1, maxDailyCount: 50, exceeded: false },
        ],
      },
      { now: NOW },
    );
    assert.deepEqual(s.unpricedKinds, ["Video avatar ElevenLabs"]);
    assert.deepEqual(s.exceededThresholds.map((t) => t.kind), ["rubric_scoring"]);
    assert.equal(s.byKind[0].sharePct, 0);
  });

  it("dữ liệu rỗng hoặc null → toàn số 0, không lỗi", () => {
    for (const input of [null, {}, { byDayAndKind: [] }]) {
      const s = summarizeAiCost(input, { now: NOW });
      assert.equal(s.totalUsd, 0);
      assert.equal(s.byKind.length, 0);
      assert.equal(s.spike, false);
    }
  });
});

describe("định dạng", () => {
  it("formatUsd: dưới 1 đô 4 chữ số, từ 1 đô 2 chữ số", () => {
    assert.equal(formatUsd(0), "$0.00");
    assert.equal(formatUsd(0.0034), "$0.0034");
    assert.equal(formatUsd(12.345), "$12.35");
    assert.equal(formatUsd(1234.5), "$1,234.50");
  });

  it("utcDayKey và nhãn loại lạ", () => {
    assert.equal(utcDayKey(NOW), "2026-12-17");
    assert.equal(aiCostKindLabel("khong_co"), "khong_co");
    assert.equal(aiCostKindLabel(""), "Khác");
  });
});
