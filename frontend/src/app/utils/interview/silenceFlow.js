/**
 * IV-10: xử lý im lặng trong phòng phỏng vấn (`SPEC_AI_INTERVIEW_REVAMP.md` mục 6.1). Hàm thuần, không đụng
 * DOM / timer: phòng phỏng vấn gọi `silenceReducer(state, action)` rồi chạy `effects` trả về.
 *
 *   ASKING ── start ──> WAITING (đếm T1)
 *     ├─ speech ──> ANSWERING
 *     ├─ repeat_request ──> SPEAKING (đọc lại câu) ──> WAITING
 *     └─ hết hạn ──> nhắc lần 1: `silence_check` ──> WAITING (đếm T2)
 *                   nhắc lần 2..n: `repeat_intro` + đọc lại câu ──> WAITING (đếm T2)
 *                   hết lượt nhắc: `move_next` ──> NO_RESPONSE ──> câu kế
 *
 * Effects: `{ type: "say", key }` (câu nhắc đã duyệt), `{ type: "repeat_question" }`, `{ type: "next_question" }`.
 * Lỗi micro không tính là im lặng: `mic_unavailable` dừng đếm. Ứng viên tự tắt mic cũng dừng đếm.
 */

export const DEFAULT_SILENCE_SETTINGS = Object.freeze({ silenceCheckAfterSec: 10, repromptWaitSec: 8, maxReprompts: 2 });

/**
 * Biên độ phải vượt ngưỡng liên tục bấy nhiêu ms mới tính là đang nói. Spec mục 6.1 ghi 500 ms, nhưng test thật cho
 * thấy tiếng ồn nền / tiếng thở gần mic đủ 500 ms là câu bị đánh dấu "đã trả lời" và câu nhắc không bao giờ phát.
 * Lời nói thật đã có Web Speech ra chữ; biên độ chỉ là tín hiệu phụ nên đòi hỏi dài hơn.
 */
export const SPEECH_MIN_MS = 1500;

/** Biên độ tối thiểu (0–1, `rms × 4`) để tính là tiếng nói, dù ngưỡng tự hiệu chỉnh thấp hơn. */
export const SPEECH_MIN_AMPLITUDE = 0.15;

/** Câu ứng viên xin nghe lại (so khớp không dấu). */
const REPEAT_PHRASES = ["nhac lai", "lap lai", "chua nghe ro", "khong nghe ro", "nghe lai", "noi lai", "doc lai"];

export function stripDiacritics(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/** Câu nói là lời xin nhắc lại câu hỏi (ngắn, có cụm nhắc lại), không phải câu trả lời. */
export function isRepeatRequest(text) {
  const t = stripDiacritics(text).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return false;
  if (t.split(" ").length > 12) return false;
  return REPEAT_PHRASES.some((p) => t.includes(p));
}

/** Ngưỡng từ server → số hợp lệ (thiếu / sai thì mặc định). */
export function normalizeSilenceSettings(input) {
  const out = { ...DEFAULT_SILENCE_SETTINGS };
  for (const key of Object.keys(out)) {
    const n = Number(input?.[key]);
    if (Number.isInteger(n) && n >= 0) out[key] = n;
  }
  return out;
}

export function createSilenceState(settings = DEFAULT_SILENCE_SETTINGS) {
  return {
    settings: normalizeSilenceSettings(settings),
    phase: "asking", // asking | waiting | answering | speaking | paused | mic_blocked | done
    reprompts: 0,
    deadline: null,
    status: null, // answered | no_response | skipped
    events: [],
    micMuted: false,
  };
}

const log = (state, type, now) => [...state.events, { type, at: new Date(now).toISOString() }];

function waitFrom(state, now) {
  const sec = state.reprompts === 0 ? state.settings.silenceCheckAfterSec : state.settings.repromptWaitSec;
  return { ...state, phase: "waiting", deadline: now + sec * 1000 };
}

const isOver = (s) => s.phase === "done";

/**
 * @param {ReturnType<typeof createSilenceState>} state
 * @param {{ type: string, now: number }} action
 * @returns {{ state: ReturnType<typeof createSilenceState>, effects: object[] }}
 */
export function silenceReducer(state, action) {
  const { now } = action;
  const none = { state, effects: [] };
  if (isOver(state)) return none;

  switch (action.type) {
    // Avatar đọc xong câu hỏi: bắt đầu đếm T1 (gọi ở `startListening`).
    case "start": {
      if (state.phase === "mic_blocked") return none;
      if (state.micMuted) return { state: { ...state, phase: "paused", deadline: null }, effects: [] };
      if (state.status === "answered") return { state: { ...state, phase: "answering", deadline: null }, effects: [] };
      return { state: waitFrom(state, now), effects: [] };
    }

    // Đọc xong câu nhắc / đọc lại câu: đếm T2 (hoặc T1 nếu chưa nhắc lần nào, ví dụ sau khi xin nhắc lại).
    case "speaking_done": {
      if (state.phase !== "speaking") return none;
      if (state.micMuted) return { state: { ...state, phase: "paused", deadline: null }, effects: [] };
      return { state: waitFrom(state, now), effects: [] };
    }

    case "speech": {
      // Đang phát câu nhắc thì tiếng loa không tính; đã khóa micro / tắt micro thì bỏ qua.
      if (!["waiting", "answering", "asking"].includes(state.phase)) return none;
      if (state.phase === "answering") return none;
      return { state: { ...state, phase: "answering", deadline: null, status: "answered" }, effects: [] };
    }

    case "repeat_request": {
      if (["speaking", "mic_blocked", "paused"].includes(state.phase)) return none;
      let events = log(state, "repeat_requested", now);
      events = [...events, { type: "question_repeated", at: new Date(now).toISOString() }];
      // Lời xin nhắc lại không phải câu trả lời.
      return {
        state: { ...state, phase: "speaking", deadline: null, status: null, events },
        effects: [{ type: "repeat_question" }],
      };
    }

    case "tick": {
      if (state.phase !== "waiting" || state.deadline == null || now < state.deadline) return none;
      if (state.reprompts < state.settings.maxReprompts) {
        const reprompts = state.reprompts + 1;
        if (reprompts === 1) {
          return {
            state: { ...state, reprompts, phase: "speaking", deadline: null, events: log(state, "silence_check_played", now) },
            effects: [{ type: "say", key: "silence_check" }],
          };
        }
        const events = [
          ...log(state, "repeat_intro_played", now),
          { type: "question_repeated", at: new Date(now).toISOString() },
        ];
        return {
          state: { ...state, reprompts, phase: "speaking", deadline: null, events },
          effects: [{ type: "say", key: "repeat_intro" }, { type: "repeat_question" }],
        };
      }
      return {
        state: { ...state, phase: "done", deadline: null, status: "no_response", events: log(state, "moved_next_no_response", now) },
        effects: [{ type: "say", key: "move_next" }, { type: "next_question" }],
      };
    }

    case "time_up": {
      const status = state.status === "answered" ? "answered" : "no_response";
      return {
        state: { ...state, phase: "done", deadline: null, status, events: log(state, "time_up", now) },
        effects: [{ type: "say", key: "time_up" }, { type: "next_question" }],
      };
    }

    case "mic_muted": {
      if (state.micMuted || state.phase === "mic_blocked") return none;
      const phase = state.phase === "speaking" ? "speaking" : "paused";
      return { state: { ...state, micMuted: true, phase, deadline: null, events: log(state, "mic_muted_by_candidate", now) }, effects: [] };
    }

    case "mic_unmuted": {
      if (!state.micMuted) return none;
      const next = { ...state, micMuted: false, events: log(state, "mic_unmuted_by_candidate", now) };
      if (state.phase !== "paused") return { state: next, effects: [] };
      if (state.status === "answered") return { state: { ...next, phase: "answering" }, effects: [] };
      return { state: waitFrom(next, now), effects: [] };
    }

    case "mic_unavailable": {
      if (state.phase === "mic_blocked") return none;
      return { state: { ...state, phase: "mic_blocked", deadline: null, events: log(state, "mic_unavailable", now) }, effects: [] };
    }

    default:
      return none;
  }
}

/**
 * Kết quả câu khi rời câu: ứng viên tự bấm sang câu khi chưa nói → `skipped`. Gửi kèm `PATCH /sessions/:id`.
 * @returns {{ responseStatus: string, interactionEvents: object[] }}
 */
export function finalizeSilence(state, now, { byCandidate = true } = {}) {
  if (state.status) return { responseStatus: state.status, interactionEvents: state.events };
  if (byCandidate) {
    return { responseStatus: "skipped", interactionEvents: log(state, "skipped_by_candidate", now) };
  }
  return { responseStatus: "no_response", interactionEvents: state.events };
}

/**
 * Theo dõi biên độ: trả `{ loudSince, speaking }`; `speaking` true khi vượt ngưỡng (không dưới `SPEECH_MIN_AMPLITUDE`)
 * liên tục ≥ `SPEECH_MIN_MS`.
 */
export function trackLoudness(loudSince, amplitude, threshold, now) {
  if (amplitude < Math.max(threshold, SPEECH_MIN_AMPLITUDE)) return { loudSince: null, speaking: false };
  const since = loudSince ?? now;
  return { loudSince: since, speaking: now - since >= SPEECH_MIN_MS };
}

/** Còn bao nhiêu giây thì hiện đồng hồ đếm ngược nổi bật. */
export const COUNTDOWN_VISIBLE_SEC = 30;

/**
 * Ứng viên chưa được bấm "Câu tiếp theo" khi avatar còn đang nói: đang đọc câu hỏi / lời dẫn / câu đào sâu
 * (`hrPhase === "asking"`) hoặc đang phát câu nhắc, đọc lại câu. Bấm lúc đó làm chồng câu hỏi.
 * Đọc xong thì vẫn được bỏ qua câu (ghi `skipped_by_candidate`, spec mục 6).
 */
export function isNextLocked({ hrPhase, promptSpeaking = false, probeRequesting = false } = {}) {
  return hrPhase === "asking" || Boolean(promptSpeaking) || Boolean(probeRequesting);
}
