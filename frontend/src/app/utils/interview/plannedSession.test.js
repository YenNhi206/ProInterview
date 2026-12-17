import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  transitionLineOf,
  answerTimeLimitOf,
  parseSalaryInput,
  salaryBandOf,
  skillReasonLabel,
  pregenQuestionIndexes,
  roomVideoMap,
  transitionVideoKey,
  probeVideoKey,
  playTransitionLine,
} from "./plannedSession.js";

describe("plannedSession (IV-08)", () => {
  it("transitionLineOf", () => {
    assert.equal(transitionLineOf({ transitionLine: " Phần kỹ thuật. ", question: "PUT khác PATCH?" }), "Phần kỹ thuật.");
    assert.equal(transitionLineOf({ question: "Câu 2?" }), "");
    assert.equal(transitionLineOf("Câu chuỗi?"), "");
  });

  it("answerTimeLimitOf", () => {
    assert.equal(answerTimeLimitOf({ answerTimeSec: 180 }, 90), 180);
    assert.equal(answerTimeLimitOf({}, 90), 90);
  });

  it("parseSalaryInput", () => {
    assert.equal(parseSalaryInput("12"), 12);
    assert.equal(parseSalaryInput(" 12,5 "), 12.5);
    assert.equal(parseSalaryInput("abc"), null);
    assert.equal(parseSalaryInput("0"), null);
    assert.equal(parseSalaryInput(""), null);
  });

  it("salaryBandOf: cùng mốc với backend", () => {
    const bands = { basicMax: 11, standardMax: 14, advancedMax: 20 };
    assert.deepEqual(salaryBandOf(bands, 10), { salaryBand: "basic", outOfRange: false });
    assert.deepEqual(salaryBandOf(bands, 11), { salaryBand: "standard", outOfRange: false });
    assert.deepEqual(salaryBandOf(bands, 20), { salaryBand: "advanced", outOfRange: false });
    assert.deepEqual(salaryBandOf(bands, 25), { salaryBand: "advanced", outOfRange: true });
    assert.equal(salaryBandOf(bands, null), null);
  });

  it("skillReasonLabel", () => {
    assert.equal(skillReasonLabel({ reason: "JD yêu cầu" }), "JD yêu cầu");
    assert.equal(skillReasonLabel({}), "Kỹ năng chính của vị trí");
  });

  it("pregenQuestionIndexes: dev mặc định 3 câu đầu, biến môi trường ghi đè; production luôn đủ câu", () => {
    assert.deepEqual(pregenQuestionIndexes(8, undefined, true), [0, 1, 2]);
    assert.deepEqual(pregenQuestionIndexes(8, "2", true), [0, 1]);
    assert.equal(pregenQuestionIndexes(8, undefined, false), null);
    assert.equal(pregenQuestionIndexes(8, "2", false), null); // production bỏ qua biến dù có đặt
    assert.equal(pregenQuestionIndexes(8, "0", true), null);
    assert.equal(pregenQuestionIndexes(8, "all", true), null);
    assert.equal(pregenQuestionIndexes(3, undefined, true), null); // buổi ít câu hơn giới hạn → tạo đủ
    assert.deepEqual(pregenQuestionIndexes(6, "abc", true), [0, 1, 2]); // giá trị sai → mặc định
  });
});

describe("IV-19 video lời dẫn và câu đào sâu", () => {
  const parts = [
    { key: "greeting", text: "Xin chào.", url: "https://cdn.test/g.mp4" },
    { key: "to_cv", text: "Phần CV.", url: "https://cdn.test/cv.mp4" },
  ];

  it("roomVideoMap gộp câu nhắc, đoạn lời dẫn có video, câu đào sâu", () => {
    const map = roomVideoMap({
      promptVideos: { silence_check: "s.mp4" },
      transitionVideos: { 0: [parts[0], { key: "format_intro", text: "x", url: null }], 3: [parts[1]] },
      probeVideos: { probe_why: "w.mp4" },
    });
    assert.deepEqual(map, {
      silence_check: "s.mp4",
      [transitionVideoKey(0, 0)]: "https://cdn.test/g.mp4",
      [transitionVideoKey(3, 0)]: "https://cdn.test/cv.mp4",
      [probeVideoKey("probe_why")]: "w.mp4",
    });
    assert.deepEqual(roomVideoMap(), {});
  });

  const run = async (list, playResults = {}, stillHere) => {
    const played = [];
    const spoken = [];
    const result = await playTransitionLine({
      parts: list,
      fallbackText: "Lời dẫn đầy đủ.",
      questionIndex: 0,
      playVideo: async (key) => { played.push(key); return playResults[key] ?? true; },
      speak: async (t) => { spoken.push(t); },
      stillHere,
    });
    return { result, played, spoken };
  };

  it("mọi đoạn có video → chỉ phát video, không đọc giọng trình duyệt", async () => {
    const r = await run(parts);
    assert.equal(r.result, "video");
    assert.deepEqual(r.played, ["transition:0:0", "transition:0:1"]);
    assert.deepEqual(r.spoken, []);
  });

  it("đoạn sau chưa có video → phát đoạn đầu, đọc phần còn lại", async () => {
    const r = await run([parts[0], { text: "Phần CV.", url: null }]);
    assert.equal(r.result, "mixed");
    assert.deepEqual(r.spoken, ["Phần CV."]);
  });

  it("video phát lỗi → đọc từ đoạn lỗi trở đi; không có video → đọc cả câu", async () => {
    const r = await run(parts, { "transition:0:0": false });
    assert.equal(r.result, "tts");
    assert.deepEqual(r.spoken, ["Xin chào. Phần CV."]);
    const none = await run(undefined);
    assert.deepEqual(none.spoken, ["Lời dẫn đầy đủ."]);
  });

  it("rời câu giữa chừng → dừng, không đọc tiếp", async () => {
    const r = await run(parts, {}, () => false);
    assert.equal(r.result, "cancelled");
    assert.deepEqual(r.played, ["transition:0:0"]);
    assert.deepEqual(r.spoken, []);
  });
});
