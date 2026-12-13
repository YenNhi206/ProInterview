/**
 * IV-12: màn Platform Moderator duyệt và chốt kết quả buổi phỏng vấn AI.
 * Hàm thuần: dựng form từ chi tiết buổi (`GET /api/moderator/session-reviews/:id`), kiểm form, dựng body chốt.
 */

export const REVIEW_MODE = {
  ai_assisted: "Dựa trên bản nháp AI",
  manual: "Chấm tay từ đầu",
};

export const SESSION_REVIEW_STATUS = {
  open: "Chờ nhận",
  in_review: "Đang duyệt",
  resolved: "Đã chốt",
};

export const RESPONSE_STATUS_LABEL = {
  answered: "Đã trả lời",
  no_response: "Không trả lời",
  skipped: "Bỏ qua",
};

/** Thang 0–5 theo `INTERVIEW_SCRIPTS_FRESHER.md` mục 4; mức 3 = đạt yêu cầu fresher. */
const TECHNICAL_SCALE = [
  "Không trả lời, hoặc lạc đề hoàn toàn",
  "Hiểu sai khái niệm cốt lõi",
  "Nêu được định nghĩa nhưng thiếu ý quan trọng hoặc có chỗ sai",
  "Đúng các ý chính trong gợi ý đáp án, giải thích rõ, có ví dụ đơn giản",
  "Như mức 3, có ví dụ từ dự án thật và nêu được lỗi hay gặp hoặc lưu ý khi dùng",
  "Như mức 4, nêu được đánh đổi hoặc so sánh cách làm khác, lập luận chặt",
];
const BEHAVIORAL_SCALE = [
  "Không trả lời, hoặc không đưa ra tình huống nào",
  "Nói chung chung, không có tình huống cụ thể",
  "Có tình huống nhưng thiếu hành động của chính ứng viên hoặc thiếu kết quả",
  "Đủ tình huống, hành động của bản thân, kết quả; hành động hợp lý",
  "Như mức 3, hành động thể hiện rõ năng lực được hỏi, kết quả cụ thể",
  "Như mức 4, có bài học rút ra và cho thấy đã áp dụng lại",
];
const SITUATIONAL_SCALE = [
  "Không trả lời",
  "Cách xử lý gây hại (che giấu lỗi, đổ lỗi, bỏ mặc)",
  "Có hướng xử lý nhưng thiếu bước quan trọng",
  "Xử lý hợp lý, có trao đổi với người liên quan, có bước tiếp theo rõ",
  "Như mức 3, cân nhắc được ảnh hưởng tới nhóm, người dùng, tiến độ",
  "Như mức 4, nêu được phương án dự phòng và cách tránh lặp lại",
];
const OPENING_SCALE = [
  "Không trả lời",
  "Rời rạc, kể thông tin cá nhân không liên quan",
  "Có nội dung nhưng dài dòng, không có ý chính",
  "Mạch lạc: học gì, kỹ năng nổi bật, vì sao chọn vị trí",
  "Như mức 3, gắn được kỹ năng với yêu cầu vị trí",
  "Như mức 4, ngắn gọn, thể hiện định hướng rõ",
];
const CV_SCALE = [
  "Không trả lời",
  "Không nói được mình làm gì trong dự án",
  "Kể dự án nhưng mơ hồ về phần việc của mình",
  "Nói rõ bài toán, phần việc của mình, công nghệ, kết quả",
  "Như mức 3, giải thích được quyết định kỹ thuật và khó khăn đã vượt qua",
  "Như mức 4, đánh giá được điểm chưa tốt và cách cải thiện",
];

/** Mô tả 6 mức điểm cho một câu, theo loại câu rồi tới phần của kịch bản. */
export function scoreScaleOf(question = {}) {
  const type = question.questionType ?? "";
  if (type === "situational") return SITUATIONAL_SCALE;
  if (type === "behavioral") return BEHAVIORAL_SCALE;
  if (type.startsWith("technical")) return TECHNICAL_SCALE;
  if (question.stage === "opening") return OPENING_SCALE;
  if (question.stage === "cv_experience") return CV_SCALE;
  if (question.stage === "behavioral") return BEHAVIORAL_SCALE;
  return TECHNICAL_SCALE;
}

const clampScore = (v) => Math.min(5, Math.max(0, Math.round(Number(v))));

/**
 * Giá trị mặc định của form. `ai_assisted`: điểm, nhận xét lấy từ bản nháp AI (làm tròn về số nguyên);
 * `manual`: để trống cho moderator chấm. Câu không trả lời luôn mặc định 0 (IV-00).
 */
export function initialReviewForm(detail, mode = "ai_assisted") {
  const ai = mode === "ai_assisted";
  const questions = (detail?.questions ?? []).filter((q) => q.scored);
  return {
    mode,
    generalComment: ai ? detail?.session?.aiOverallComment ?? "" : "",
    strengths: "",
    improvements: "",
    perQuestion: Object.fromEntries(
      questions.map((q) => {
        const draft = q.aiDraft ?? null;
        const aiOverall = typeof draft?.overall5 === "number" ? clampScore(draft.overall5) : null;
        const overall = q.responseStatus === "no_response" ? 0 : ai ? aiOverall : null;
        const draftRubric = new Map((draft?.rubricScores ?? []).map((r) => [String(r.criterionKey), r.score]));
        return [
          q.questionIndex,
          {
            overall,
            comment: ai ? draft?.suggestion ?? "" : "",
            rubricScores: Object.fromEntries(
              (q.rubricCriteria ?? []).map((c) => {
                const v = draftRubric.get(String(c.criterionKey));
                return [c.criterionKey, ai && typeof v === "number" ? clampScore(v) : null];
              }),
            ),
          },
        ];
      }),
    ),
  };
}

/** Lỗi form (chữ tiếng Việt); rỗng = chốt được. */
export function reviewFormErrors(form, detail) {
  const errors = [];
  if (!String(form?.generalComment ?? "").trim()) errors.push("Chưa có nhận xét tổng.");
  for (const q of (detail?.questions ?? []).filter((x) => x.scored)) {
    const row = form?.perQuestion?.[q.questionIndex];
    if (!Number.isInteger(row?.overall)) errors.push(`Câu ${q.questionIndex + 1}: chưa chấm điểm.`);
    const lacking = (q.rubricCriteria ?? []).filter((c) => !Number.isInteger(row?.rubricScores?.[c.criterionKey]));
    if (lacking.length) errors.push(`Câu ${q.questionIndex + 1}: chưa chấm tiêu chí "${lacking[0].criterionName}".`);
  }
  return errors;
}

const lines = (text) =>
  String(text ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

/** Body `POST /api/moderator/session-reviews/:id/finalize`. Điểm mạnh / cần cải thiện: mỗi dòng một ý. */
export function toFinalizePayload(form, detail) {
  return {
    mode: form.mode,
    generalComment: String(form.generalComment ?? "").trim(),
    strengths: lines(form.strengths),
    improvements: lines(form.improvements),
    perQuestion: (detail?.questions ?? [])
      .filter((q) => q.scored)
      .map((q) => {
        const row = form.perQuestion[q.questionIndex];
        return {
          questionIndex: q.questionIndex,
          overall: row.overall,
          comment: String(row.comment ?? "").trim(),
          rubricScores: (q.rubricCriteria ?? []).map((c) => ({ criterionKey: c.criterionKey, score: row.rubricScores[c.criterionKey] })),
        };
      }),
  };
}

/** Điểm tổng 0–5 (1 chữ số thập phân) theo form hiện tại; null khi còn câu chưa chấm. */
export function formAverage(form) {
  const values = Object.values(form?.perQuestion ?? {}).map((r) => r.overall);
  if (!values.length || values.some((v) => !Number.isInteger(v))) return null;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10;
}
