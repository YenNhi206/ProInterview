/**
 * IV-10: trạng thái trả lời và sự kiện tương tác của từng câu trong phòng phỏng vấn
 * (`SPEC_AI_INTERVIEW_REVAMP.md` mục 6.2). Client gửi qua `PATCH /api/interviews/sessions/:id`.
 *
 * - `answered`: ứng viên có nói (kể cả sau câu nhắc).
 * - `no_response`: im lặng tới hết lượt nhắc, hoặc hết giờ mà chưa nói.
 * - `skipped`: tự bấm sang câu khi chưa nói gì.
 */
export const RESPONSE_STATUSES = ["answered", "no_response", "skipped"];

export const INTERACTION_EVENT_TYPES = [
  "silence_check_played",
  "repeat_intro_played",
  "question_repeated",
  "repeat_requested",
  "moved_next_no_response",
  "time_up",
  "mic_muted_by_candidate",
  "mic_unmuted_by_candidate",
  "mic_unavailable",
  "skipped_by_candidate",
];

export const MAX_INTERACTION_EVENTS = 50;

/**
 * Danh sách sự kiện client gửi → bản sạch: bỏ loại lạ, `at` không hợp lệ thì lấy `now`, tối đa 50 sự kiện.
 * Không phải mảng → null (không ghi).
 */
export function sanitizeInteractionEvents(input, now = new Date()) {
  if (!Array.isArray(input)) return null;
  return input
    .filter((e) => e && INTERACTION_EVENT_TYPES.includes(e.type))
    .slice(0, MAX_INTERACTION_EVENTS)
    .map((e) => {
      const at = e.at ? new Date(e.at) : null;
      return { type: e.type, at: at && !Number.isNaN(at.getTime()) ? at : now };
    });
}
