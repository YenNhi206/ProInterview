/**
 * Lời dẫn của avatar theo phần (`docs/plan/INTERVIEW_SCRIPTS_FRESHER.md` mục 3.1, Janet duyệt khi duyệt file).
 * Quyết định IV-00: lời dẫn và câu nhắc là file config đã duyệt, không sinh trong phiên.
 * IV-08 dùng lời dẫn chuyển phần (`InterviewScript.stages[].transitionLineKey`); IV-10 thêm câu nhắc im lặng (mục 3.2).
 * Lời dẫn phát riêng trước câu hỏi, không ghép vào video câu hỏi: video câu cache theo chữ câu và dùng chung giữa
 * các buổi (CO-06, IV-19). Sửa chữ ở đây thì chạy lại warmup lời dẫn (IV-19).
 */
export const INTERVIEW_PROMPT_LINES = Object.freeze({
  greeting:
    "Xin chào, tôi là người phỏng vấn ảo của ProInterview. Cảm ơn bạn đã tham gia buổi luyện phỏng vấn hôm nay.",
  format_intro:
    "Buổi phỏng vấn gồm các phần: giới thiệu bản thân, trao đổi về CV, câu hỏi chuyên môn và câu hỏi về cách bạn làm việc. Mỗi câu bạn có khoảng hai đến ba phút để trả lời, thời gian còn lại hiện trên màn hình. Nếu cần nghe lại câu hỏi, bạn chỉ cần nói: nhắc lại giúp tôi. Chúng ta bắt đầu nhé.",
  to_cv: "Cảm ơn bạn. Bây giờ chúng ta sẽ trao đổi về những gì bạn đã ghi trong CV.",
  to_technical:
    "Tiếp theo là phần câu hỏi chuyên môn. Bạn hãy giải thích bằng lời của mình, và lấy ví dụ từ dự án bạn đã làm nếu có.",
  to_behavioral:
    "Phần tiếp theo giúp tôi hiểu cách bạn làm việc. Với câu hỏi về trải nghiệm, bạn hãy kể một tình huống cụ thể: bối cảnh lúc đó, việc chính bạn đã làm, và kết quả ra sao. Bạn có thể lấy ví dụ từ đồ án, thực tập hay hoạt động ở trường.",
  to_company: "Câu hỏi tiếp theo do doanh nghiệp đối tác của ProInterview cung cấp cho vị trí này.",
  to_closing: "Chúng ta đã đi qua các phần chính của buổi phỏng vấn.",
  closing_thanks:
    "Cảm ơn bạn đã dành thời gian cho buổi phỏng vấn hôm nay. Câu trả lời của bạn sẽ được chuyên gia của ProInterview xem xét, và bạn sẽ nhận thông báo khi có kết quả. Chúc bạn một ngày tốt lành.",
  next_question: "Cảm ơn bạn. Chúng ta sang câu tiếp theo.",
  time_up: "Thời gian cho câu này đã hết. Chúng ta sang câu tiếp theo nhé.",
  // Mục 3.2: lời nhắc khi im lặng (IV-10).
  silence_check: "Bạn có nghe rõ câu hỏi của tôi không?",
  repeat_intro: "Tôi xin nhắc lại câu hỏi.",
  move_next: "Không sao, chúng ta sẽ chuyển sang câu tiếp theo.",
  // Chỉ hiện chữ trên màn hình, không phát.
  mic_issue: "Hệ thống chưa nhận được âm thanh từ micro. Bạn hãy kiểm tra quyền micro của trình duyệt.",
});

/** Lời dẫn và câu nhắc phòng phỏng vấn cần trong lúc trả lời (IV-10). */
export const ROOM_PROMPT_LINE_KEYS = ["silence_check", "repeat_intro", "move_next", "mic_issue", "time_up"];

/** Câu nhắc phát thành tiếng trong phòng: có video warmup sẵn (IV-19); `mic_issue` chỉ hiện chữ nên không có. */
export const ROOM_PROMPT_VIDEO_KEYS = ["silence_check", "repeat_intro", "move_next", "time_up"];

/** Chữ của một lời dẫn; key lạ hoặc rỗng → "". */
export function promptLineText(key) {
  return (key && INTERVIEW_PROMPT_LINES[key]) || "";
}

/**
 * Lời dẫn đọc trước câu `index` của buổi: câu đầu buổi thêm `greeting`; câu đầu mỗi phần đọc `transitionLineKey`.
 * @param {{ transitionLineKey?: string }} question
 * @param {number} index
 */
export function transitionLineFor(question, index) {
  const parts = [index === 0 ? INTERVIEW_PROMPT_LINES.greeting : "", promptLineText(question?.transitionLineKey)];
  return parts.filter(Boolean).join(" ");
}
