import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  gateOf,
  channelOf,
  formatRate,
  formatUsd,
  correctionTone,
  activationWho,
  touchpointAlerts,
  removalReasonError,
  exampleSourceText,
  formatMae,
} from "./aiControl.js";

describe("aiControl — nhãn", () => {
  it("cổng và kênh lạ rơi về mức cảnh báo", () => {
    assert.equal(gateOf("before_visible").label, "Người chốt trước khi hiện");
    assert.equal(gateOf("xyz").label, "Chưa có cổng");
    assert.equal(channelOf("proposal").label, "Duyệt đề xuất");
    assert.match(channelOf(undefined).label, /ngoài luồng duyệt/);
  });

  it("định dạng tỉ lệ, chi phí, MAE", () => {
    assert.equal(formatRate(0.1234), "12,3%");
    assert.equal(formatRate(null), "—");
    assert.equal(formatUsd(null), "Chưa đo");
    assert.equal(formatUsd(0), "$0");
    assert.equal(formatUsd(0.0123), "$0.012");
    assert.equal(formatUsd(12.5), "$12.50");
    assert.equal(formatMae(0.6), "0,6");
    assert.equal(formatMae(null), "—");
  });

  it("tỉ lệ bị sửa chỉ tô màu khi đủ mẫu", () => {
    assert.equal(correctionTone({ rate: 0.5, sample: 4 }), "neutral");
    assert.equal(correctionTone({ rate: 0.35, sample: 10 }), "high");
    assert.equal(correctionTone({ rate: 0.2, sample: 10 }), "medium");
    assert.equal(correctionTone({ rate: 0.05, sample: 10 }), "low");
    assert.equal(correctionTone(null), "neutral");
  });

  it("người bật prompt", () => {
    assert.match(activationWho(null), /bản trong mã nguồn/);
    assert.equal(activationWho({ by: { name: "Mod A" }, channel: "proposal" }), "Mod A");
    assert.equal(activationWho({ by: null, channel: "sync" }), "Đồng bộ từ mã nguồn");
    assert.equal(activationWho({ by: null, channel: "script" }), "Không ghi người bật");
  });
});

describe("aiControl — cảnh báo và dữ liệu dạy AI", () => {
  it("cảnh báo: không cổng, bật ngoài luồng, bị sửa nhiều, CV chưa có phiên bản", () => {
    const alerts = touchpointAlerts({
      key: "cv_analysis",
      gate: { type: "none" },
      prompts: [{ outsideReviewCount: 2 }],
      correction: { rate: 0.4, sample: 10 },
      externalPrompt: { version: null },
    });
    assert.equal(alerts.length, 4);
    assert.deepEqual(touchpointAlerts({ key: "x", gate: { type: "before_use" }, prompts: [] }), []);
  });

  it("lý do gỡ ví dụ 10–500 ký tự", () => {
    assert.ok(removalReasonError("ngắn"));
    assert.equal(removalReasonError("Ví dụ chấm quá tay"), null);
    assert.ok(removalReasonError("x".repeat(501)));
  });

  it("nguồn ví dụ", () => {
    assert.equal(exampleSourceText({ type: "base" }), "Có sẵn trong bản gốc");
    assert.equal(exampleSourceText({ type: "proposal", kind: "few_shot", evidenceCount: 6 }), "Rút từ lượt kiểm duyệt · 6 lượt kiểm duyệt");
    assert.equal(exampleSourceText({ type: "proposal", kind: "rubric_anchor", companyCount: 3 }), "Ví dụ neo từ rubric doanh nghiệp · 3 doanh nghiệp");
  });
});
