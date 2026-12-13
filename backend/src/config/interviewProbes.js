/**
 * IV-15: câu đào sâu chung đã duyệt (`docs/plan/INTERVIEW_SCRIPTS_FRESHER.md` mục 3.3).
 *
 * - Chữ câu cố định, duyệt một lần (như `config/interviewPromptLines.js`); AI KHÔNG sinh câu mới, chỉ chọn key
 *   theo câu trả lời (`services/interviewProbeService.js`).
 * - Mỗi câu chính hỏi tối đa 1 câu đào sâu, chỉ ở phần `cv_experience`, `technical`, `behavioral`.
 * - Câu đào sâu không có điểm riêng; câu trả lời được gộp vào câu chính khi chấm.
 * - Quyền lợi gói Pro (quyết định IV-00). Tắt toàn hệ thống: `INTERVIEW_PROBES_ENABLED=false`.
 *   Cờ chụp vào `plan.probesEnabled` lúc tạo buổi; buổi đang chạy không đổi theo cờ mới.
 *
 * Đổi chữ câu thì cập nhật file kế hoạch trước, rồi chạy lại warmup video (IV-19).
 */
import deepFreezeModule from "../prompts/deepFreeze.js";

export const PROBE_STAGES = Object.freeze(["cv_experience", "technical", "behavioral"]);

export const PROBE_LINES = deepFreezeModule({
  probe_own_role: {
    useWhen: 'Ứng viên chỉ nói "nhóm em", "chúng em", không rõ phần việc của chính mình',
    text: "Trong phần đó, việc nào là do chính bạn làm?",
  },
  probe_result: {
    useWhen: "Câu trả lời thiếu kết quả",
    text: "Kết quả cuối cùng ra sao, và bạn rút ra được điều gì?",
  },
  probe_example: {
    useWhen: "Trả lời lý thuyết, không có ví dụ",
    text: "Bạn có thể cho một ví dụ cụ thể từ dự án bạn đã làm không?",
  },
  probe_why: {
    useWhen: "Nêu cách làm nhưng không có lý do",
    text: "Vì sao bạn chọn cách làm đó?",
  },
  probe_alternative: {
    useWhen: "Câu kỹ thuật đã đúng ý chính",
    text: "Nếu làm lại, bạn có cách nào tốt hơn không, và đánh đổi là gì?",
  },
});

export const PROBE_KEYS = Object.freeze(Object.keys(PROBE_LINES));

export const isProbeKey = (key) => PROBE_KEYS.includes(key);

/** Cờ toàn hệ thống; mặc định bật. */
export function probesEnabledByFlag(env = process.env) {
  return String(env.INTERVIEW_PROBES_ENABLED ?? "true").trim().toLowerCase() !== "false";
}
