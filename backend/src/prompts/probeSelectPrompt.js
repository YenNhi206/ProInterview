/**
 * Prompt chọn câu đào sâu (key `probe_select`, IV-15, REQ AIS-01).
 *
 * LLM chỉ PHÂN LOẠI câu trả lời để chọn một key trong bộ câu đào sâu đã duyệt (`config/interviewProbes.js`),
 * hoặc `none`. Không sinh câu hỏi; server bỏ mọi key ngoài danh sách. Đổi chữ thì tạo PromptVersion mới
 * (`probe-vN`), không sửa bản mặc định ở đây.
 */
import { renderPart, renderVersionFewShot, VERSION_FEW_SHOT_PARTS, VERSION_FEW_SHOT_TEMPLATE } from "./promptTemplate.js";

export const PROBE_SELECT_KEY = "probe_select";
export const PROBE_SELECT_DEFAULT_VERSION = "probe-v1";

export const PROBE_SELECT_SPEC = {
  parts: {
    system: { vars: ["probeOptions", "versionFewShot"] },
    user: { vars: ["question", "stage", "answer"] },
    json_repair: { vars: [] },
    ...VERSION_FEW_SHOT_PARTS,
  },
};

export const PROBE_SELECT_DEFAULT_TEMPLATE = {
  system: `Bạn hỗ trợ người phỏng vấn ứng viên fresher trên ProInterview. Đọc câu hỏi và câu trả lời của ứng viên, rồi chọn NHIỀU NHẤT MỘT câu hỏi đào sâu trong danh sách đã duyệt dưới đây, hoặc "none" nếu câu trả lời đã đủ rõ hoặc không có nội dung để đào sâu.

## DANH SÁCH ĐÃ DUYỆT (chỉ dùng các key này)
{{probeOptions}}
## QUY TẮC
1. Không viết câu hỏi mới. Chỉ trả về một key trong danh sách hoặc "none".
2. Câu trả lời quá ngắn, lạc đề, hoặc ứng viên nói không biết: chọn "none".
3. "reason": một câu tiếng Việt, nêu dấu hiệu trong câu trả lời khiến bạn chọn key đó.
{{versionFewShot}}## OUTPUT FORMAT
Trả về JSON hợp lệ (không markdown, không giải thích):
{ "key": "probe_result|...|none", "reason": "..." }`,
  user: "Phần: {{stage}}\nCâu hỏi: {{question}}\nCâu trả lời của ứng viên:\n\"\"\"\n{{answer}}\n\"\"\"",
  json_repair: "Đoạn dưới đây phải là JSON { \"key\": string, \"reason\": string } nhưng bị lỗi cú pháp. Trả lại đúng nội dung đó dưới dạng JSON hợp lệ, không thêm chữ nào khác.",
  ...VERSION_FEW_SHOT_TEMPLATE,
};

/**
 * @param {{ template: object, fewShotExamples?: object[] }} prompt  Kết quả `getActivePrompt("probe_select")`
 * @param {{ probeOptions: string, question: string, stage: string, answer: string }} vars
 */
export function buildProbeSelectPrompt(prompt, { probeOptions, question, stage, answer }) {
  const t = prompt.template;
  return {
    system: renderPart(t, "system", { probeOptions, versionFewShot: renderVersionFewShot(t, prompt.fewShotExamples) }),
    user: renderPart(t, "user", { question, stage, answer }),
    jsonRepair: renderPart(t, "json_repair"),
  };
}
