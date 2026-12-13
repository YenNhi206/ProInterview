/**
 * Màn "Sẵn sàng" trước buổi phỏng vấn: dựng kịch bản buổi theo phần (Mở đầu → Phần CV → Kỹ thuật → Hành vi →
 * Kết thúc) từ câu của buổi (IV-08: `stage`, `scored`, `answerTimeSec`). Câu dạng chuỗi (trial, buổi cũ) → một phần.
 */

export const AGENDA_STAGE = {
  opening: { label: "Mở đầu", hint: "Làm quen và giới thiệu bản thân" },
  cv_experience: { label: "Kinh nghiệm trong CV", hint: "HR hỏi sâu về dự án, kinh nghiệm bạn ghi trong CV" },
  technical: { label: "Kiến thức kỹ thuật", hint: "Khái niệm và tình huống kỹ thuật của vị trí" },
  behavioral: { label: "Hành vi và tình huống", hint: "Cách bạn làm việc nhóm và xử lý vấn đề (nên trả lời theo STAR)" },
  company: { label: "Câu hỏi doanh nghiệp", hint: "Câu do doanh nghiệp của job bạn chọn đặt ra" },
  closing: { label: "Kết thúc", hint: "Bạn đặt câu hỏi cho nhà tuyển dụng" },
};

const FALLBACK_STAGE = { label: "Câu hỏi phỏng vấn", hint: "" };

/** Thời gian trả lời mặc định khi câu không có `answerTimeSec` (giây). */
export const DEFAULT_ANSWER_SEC = 90;

const textOf = (q) => (typeof q === "string" ? q : String(q?.question ?? ""));
const stageOf = (q) => (typeof q === "object" && q ? q.stage || null : null);
const answerSecOf = (q, fallback) => {
  const sec = Number(q?.answerTimeSec);
  return Number.isFinite(sec) && sec > 0 ? sec : fallback;
};

/**
 * Gom câu liên tiếp cùng `stage` thành một phần.
 * @returns {{ sections: Array<{ stage, label, hint, minutes, questions: Array<{ index, text, scored, minutes }> }>,
 *             totalQuestions: number, scoredCount: number, totalMinutes: number }}
 */
export function buildInterviewAgenda(questions, { defaultAnswerSec = DEFAULT_ANSWER_SEC } = {}) {
  const list = Array.isArray(questions) ? questions : [];
  const sections = [];
  let totalSec = 0;
  let scoredCount = 0;
  list.forEach((q, index) => {
    const stage = stageOf(q);
    const sec = answerSecOf(q, defaultAnswerSec);
    const scored = typeof q === "object" && q ? q.scored !== false : true;
    totalSec += sec;
    if (scored) scoredCount += 1;
    let section = sections[sections.length - 1];
    if (!section || section.stage !== stage) {
      const meta = (stage && AGENDA_STAGE[stage]) || FALLBACK_STAGE;
      section = { stage, label: meta.label, hint: meta.hint, seconds: 0, questions: [] };
      sections.push(section);
    }
    section.seconds += sec;
    section.questions.push({ index, text: textOf(q), scored, minutes: toMinutes(sec) });
  });
  return {
    sections: sections.map(({ seconds, ...s }) => ({ ...s, minutes: toMinutes(seconds) })),
    totalQuestions: list.length,
    scoredCount,
    totalMinutes: toMinutes(totalSec),
  };
}

/** Giây → phút, làm tròn lên, tối thiểu 1. */
export function toMinutes(sec) {
  return Math.max(1, Math.ceil(Number(sec || 0) / 60));
}
