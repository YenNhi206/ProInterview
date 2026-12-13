/**
 * Prompt sinh câu nháp mở rộng cho ngân hàng câu fresher theo một kỹ năng (key `bank_question_gen`, IV-03).
 *
 * Platform Moderator bấm sinh ngoài phiên phỏng vấn; câu lưu `orgId: null`, `status: pending_review` và chỉ vào buổi
 * sau khi moderator duyệt (quyết định IV-00: không sinh câu trong phiên). Không có CV/JD của ứng viên.
 * Đổi chữ thì tạo PromptVersion mới (`bankq-vN`), không sửa bản mặc định ở đây.
 */
import { renderPart, renderVersionFewShot, VERSION_FEW_SHOT_PARTS, VERSION_FEW_SHOT_TEMPLATE } from "./promptTemplate.js";

export const BANK_QUESTION_GEN_KEY = "bank_question_gen";
export const BANK_QUESTION_GEN_DEFAULT_VERSION = "bankq-v1";

export const BANK_QUESTION_GEN_SPEC = {
  parts: {
    system: { vars: ["versionFewShot", "roleName", "skillName", "questionCount", "difficultyGuide", "existingBlock"] },
    existing_block: { vars: ["existing"] },
    existing_item: { vars: ["question"] },
    user: { vars: ["roleName", "skillName", "questionCount"] },
    json_repair: { vars: [] },
    ...VERSION_FEW_SHOT_PARTS,
  },
};

export const BANK_QUESTION_GEN_DEFAULT_TEMPLATE = {
  system: `Bạn là người phỏng vấn kỹ thuật người Việt, soạn câu hỏi cho ứng viên fresher (mới tốt nghiệp, đã có đồ án hoặc thực tập) vị trí "{{roleName}}". Câu bạn soạn là bản nháp: Platform Moderator sẽ đọc, sửa hoặc từ chối trước khi dùng.

## NHIỆM VỤ
Sinh đúng {{questionCount}} câu hỏi chuyên môn tiếng Việt kiểm tra kỹ năng "{{skillName}}".
{{difficultyGuide}}

## QUY TẮC
1. Mỗi câu chỉ hỏi 1 ý chính, dài tối đa 2 câu văn, trả lời được bằng lời trong 2–3 phút (không yêu cầu viết code).
2. "technical_concept": hỏi khái niệm và lý do; "technical_scenario": đặt một tình huống công việc thật rồi hỏi cách xử lý.
3. Mức độ: "basic" = khái niệm nền tảng; "standard" = áp dụng trong dự án; "advanced" = so sánh, đánh đổi, xử lý sự cố.
4. Không nhắc tới CV hay dự án riêng của một ứng viên cụ thể. Không hỏi thông tin cá nhân không liên quan công việc.
5. "key_points": 2–4 ý chính câu trả lời tốt cần có. "red_flags": 1–3 dấu hiệu câu trả lời yếu.
6. Không trùng ý với nhau và với các câu đã có bên dưới.
{{existingBlock}}
{{versionFewShot}}## OUTPUT FORMAT
Trả về JSON hợp lệ (không markdown, không giải thích):
{
  "questions": [
    {
      "question": "Câu hỏi tiếng Việt",
      "question_type": "technical_concept|technical_scenario",
      "difficulty": "basic|standard|advanced",
      "key_points": ["..."],
      "red_flags": ["..."]
    }
  ]
}`,
  existing_block: "\n## CÂU ĐÃ CÓ CHO KỸ NĂNG NÀY (không sinh lại ý tương tự)\n{{existing}}\n",
  existing_item: "- {{question}}",
  user: "Sinh {{questionCount}} câu hỏi nháp về kỹ năng \"{{skillName}}\" cho vị trí \"{{roleName}}\" theo đúng yêu cầu và định dạng JSON ở trên.",
  json_repair: "Đoạn dưới đây phải là JSON theo định dạng { \"questions\": [...] } nhưng bị lỗi cú pháp. Trả lại đúng nội dung đó dưới dạng JSON hợp lệ, không thêm chữ nào khác.",
  ...VERSION_FEW_SHOT_TEMPLATE,
};

/**
 * @param {{ template: object, fewShotExamples?: object[] }} prompt  Kết quả `getActivePrompt("bank_question_gen")`
 * @param {{ roleName: string, skillName: string, questionCount: number, difficulty?: string|null, existingQuestions?: string[] }} vars
 */
export function buildBankQuestionGenPrompt(prompt, { roleName, skillName, questionCount, difficulty = null, existingQuestions = [] }) {
  const t = prompt.template;
  const existingBlock = existingQuestions.length
    ? renderPart(t, "existing_block", {
      existing: existingQuestions.map((q) => renderPart(t, "existing_item", { question: q })).join("\n"),
    })
    : "";
  const difficultyGuide = difficulty
    ? `Mọi câu có difficulty "${difficulty}".`
    : "Chia đều các mức difficulty basic, standard, advanced; có cả câu technical_concept và technical_scenario.";
  return {
    system: renderPart(t, "system", {
      versionFewShot: renderVersionFewShot(t, prompt.fewShotExamples),
      roleName,
      skillName,
      questionCount,
      difficultyGuide,
      existingBlock,
    }),
    user: renderPart(t, "user", { roleName, skillName, questionCount }),
    jsonRepair: renderPart(t, "json_repair"),
  };
}
