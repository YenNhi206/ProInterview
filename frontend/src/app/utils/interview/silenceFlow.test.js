import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createSilenceState,
  finalizeSilence,
  isNextLocked,
  isRepeatRequest,
  normalizeSilenceSettings,
  silenceReducer,
  trackLoudness,
} from "./silenceFlow.js";

/** Chạy chuỗi action, gom mọi effect. */
function run(actions, settings) {
  let state = createSilenceState(settings);
  const effects = [];
  for (const a of actions) {
    const r = silenceReducer(state, a);
    state = r.state;
    effects.push(...r.effects);
  }
  return { state, effects, types: state.events.map((e) => e.type) };
}

const S = 1000;

describe("silenceFlow (IV-10, spec mục 6.4)", () => {
  it("S1: trả lời ngay sau câu hỏi → không có câu nhắc, answered", () => {
    const { state, effects, types } = run([
      { type: "start", now: 0 },
      { type: "speech", now: 2 * S },
      { type: "tick", now: 60 * S },
    ]);
    assert.deepEqual(effects, []);
    assert.deepEqual(types, []);
    assert.equal(finalizeSilence(state, 70 * S).responseStatus, "answered");
  });

  it("S2: im lặng 10 giây rồi trả lời sau câu nhắc thứ nhất → 1 lần silence_check_played, answered", () => {
    const { state, effects, types } = run([
      { type: "start", now: 0 },
      { type: "tick", now: 9.9 * S },
      { type: "tick", now: 10 * S },
      { type: "speech", now: 11 * S }, // tiếng loa lúc đang nhắc: bỏ qua
      { type: "speaking_done", now: 12 * S },
      { type: "speech", now: 14 * S },
      { type: "tick", now: 40 * S },
    ]);
    assert.deepEqual(effects, [{ type: "say", key: "silence_check" }]);
    assert.deepEqual(types, ["silence_check_played"]);
    const out = finalizeSilence(state, 50 * S);
    assert.equal(out.responseStatus, "answered");
    assert.equal(out.interactionEvents.length, 1);
  });

  it("S3: im lặng suốt → silence_check, repeat_intro + đọc lại, move_next; no_response; sang câu kế", () => {
    const { state, effects, types } = run([
      { type: "start", now: 0 },
      { type: "tick", now: 10 * S },
      { type: "speaking_done", now: 12 * S },
      { type: "tick", now: 19 * S }, // T2 = 8s tính từ 12s → chưa tới
      { type: "tick", now: 20 * S },
      { type: "speaking_done", now: 25 * S },
      { type: "tick", now: 33 * S },
      { type: "tick", now: 40 * S },
    ]);
    assert.deepEqual(effects, [
      { type: "say", key: "silence_check" },
      { type: "say", key: "repeat_intro" },
      { type: "repeat_question" },
      { type: "say", key: "move_next" },
      { type: "next_question" },
    ]);
    assert.deepEqual(types, ["silence_check_played", "repeat_intro_played", "question_repeated", "moved_next_no_response"]);
    assert.equal(state.phase, "done");
    assert.equal(finalizeSilence(state, 41 * S).responseStatus, "no_response");
  });

  it("S4: nói \"nhắc lại giúp tôi\" → đọc lại câu hỏi, không tính là câu trả lời", () => {
    assert.equal(isRepeatRequest("Nhắc lại giúp tôi"), true);
    assert.equal(isRepeatRequest("chị có thể nói lại câu hỏi được không ạ"), true);
    assert.equal(isRepeatRequest("em chưa nghe rõ"), true);
    assert.equal(isRepeatRequest("tôi không nghe rõ câu hỏi"), true);
    assert.equal(isRepeatRequest("cho em nghe lại câu hỏi"), true);
    assert.equal(isRepeatRequest("Em dùng React hooks để quản lý state của form đăng ký"), false);
    assert.equal(
      isRepeatRequest("Trong dự án em phải lặp lại việc gọi API nhiều lần nên em đã viết một hàm dùng chung cho cả nhóm"),
      false,
    );

    const { state, effects, types } = run([
      { type: "start", now: 0 },
      { type: "speech", now: 1 * S }, // biên độ của lời xin nhắc lại
      { type: "repeat_request", now: 2 * S },
      { type: "speaking_done", now: 8 * S },
      { type: "tick", now: 17.9 * S },
    ]);
    assert.deepEqual(effects, [{ type: "repeat_question" }]);
    assert.deepEqual(types, ["repeat_requested", "question_repeated"]);
    assert.equal(state.status, null);
    assert.equal(state.phase, "waiting"); // đếm lại T1 từ lúc đọc xong
    assert.equal(state.deadline, 18 * S);
    assert.equal(finalizeSilence(state, 18 * S).responseStatus, "skipped");
  });

  it("S5: không có quyền micro → không chạy bộ đếm im lặng", () => {
    const { state, effects, types } = run([
      { type: "mic_unavailable", now: 0 },
      { type: "start", now: 1 * S },
      { type: "tick", now: 60 * S },
      { type: "mic_unavailable", now: 61 * S },
    ]);
    assert.deepEqual(effects, []);
    assert.deepEqual(types, ["mic_unavailable"]);
    assert.equal(state.phase, "mic_blocked");
  });

  it("ứng viên tự tắt mic thì dừng đếm, bật lại thì đếm tiếp", () => {
    const { state, effects, types } = run([
      { type: "start", now: 0 },
      { type: "mic_muted", now: 5 * S },
      { type: "tick", now: 30 * S },
      { type: "mic_unmuted", now: 31 * S },
      { type: "tick", now: 40 * S },
    ]);
    assert.deepEqual(effects, []);
    assert.deepEqual(types, ["mic_muted_by_candidate", "mic_unmuted_by_candidate"]);
    assert.equal(state.deadline, 41 * S);
  });

  it("hết giờ: đọc time_up và sang câu; đã nói thì vẫn answered", () => {
    const answered = run([{ type: "start", now: 0 }, { type: "speech", now: S }, { type: "time_up", now: 120 * S }]);
    assert.deepEqual(answered.effects, [{ type: "say", key: "time_up" }, { type: "next_question" }]);
    assert.equal(finalizeSilence(answered.state, 121 * S).responseStatus, "answered");
    const silent = run([{ type: "mic_muted", now: 0 }, { type: "time_up", now: 120 * S }]);
    assert.equal(silent.state.status, "no_response");
    // Sau khi xong câu thì không phản ứng nữa.
    assert.deepEqual(silenceReducer(silent.state, { type: "tick", now: 999 * S }).effects, []);
  });

  it("ngưỡng của Admin: maxReprompts 0 → hết T1 là chuyển câu; ngưỡng sai dùng mặc định", () => {
    const { effects } = run(
      [{ type: "start", now: 0 }, { type: "tick", now: 15 * S }],
      { silenceCheckAfterSec: 15, repromptWaitSec: 5, maxReprompts: 0 },
    );
    assert.deepEqual(effects, [{ type: "say", key: "move_next" }, { type: "next_question" }]);
    assert.deepEqual(normalizeSilenceSettings({ silenceCheckAfterSec: "x", maxReprompts: 1 }), {
      silenceCheckAfterSec: 10,
      repromptWaitSec: 8,
      maxReprompts: 1,
    });
  });

  it("biên độ phải vượt ngưỡng liên tục ≥ 500 ms", () => {
    let t = trackLoudness(null, 0.5, 0.1, 0);
    assert.equal(t.speaking, false);
    t = trackLoudness(t.loudSince, 0.5, 0.1, 500);
    assert.equal(t.speaking, false); // 500 ms tiếng ồn chưa tính là trả lời
    t = trackLoudness(t.loudSince, 0.5, 0.1, 1499);
    assert.equal(t.speaking, false);
    t = trackLoudness(t.loudSince, 0.5, 0.1, 1500);
    assert.equal(t.speaking, true);
    assert.deepEqual(trackLoudness(t.loudSince, 0.05, 0.1, 1600), { loudSince: null, speaking: false });
  });

  it("ngưỡng tự hiệu chỉnh thấp vẫn không tính tiếng ồn nhỏ là đang nói", () => {
    let t = trackLoudness(null, 0.1, 0.05, 0);
    t = trackLoudness(t.loudSince, 0.1, 0.05, 5000);
    assert.deepEqual(t, { loudSince: null, speaking: false });
  });

  it("khóa nút Câu tiếp theo khi avatar đang đọc câu / câu nhắc; đọc xong thì mở", () => {
    assert.equal(isNextLocked({ hrPhase: "asking" }), true);
    assert.equal(isNextLocked({ hrPhase: "listening", promptSpeaking: true }), true);
    assert.equal(isNextLocked({ hrPhase: "listening", probeRequesting: true }), true);
    assert.equal(isNextLocked({ hrPhase: "listening" }), false);
  });
});
