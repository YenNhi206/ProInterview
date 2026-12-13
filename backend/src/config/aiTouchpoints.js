/**
 * Danh mục mọi điểm AI chạy trên hệ thống và cổng con người tương ứng (đề xuất bd, REQ PM-06).
 * Trang /moderator/ai-control đọc danh mục này. Thêm luồng gọi LLM / AI mới thì thêm một dòng ở đây,
 * kể cả khi luồng đó chưa có cổng duyệt (`gate.type: "none"`), để moderator thấy chỗ AI chạy không người kiểm.
 *
 * - `promptKeys`: key trong `PROMPT_REGISTRY` (prompts/index.js). CV analysis chạy ở service Python nên
 *   không có key, phiên bản lấy theo dấu vân tay ghi ở `CVAnalysis.meta.promptVersions`.
 * - `traceNames`: `traceName` truyền vào `callLLM` (ghi ở `CostEvent.metadata.name`), để đếm lượt và chi phí.
 * - `costKinds`: `CostEvent.kind` không phải lời gọi LLM (TTS, video).
 * - `gate.type`:
 *     `before_use`     — kết quả AI chỉ được dùng sau khi người duyệt (câu nháp, rubric, khóa học, đề xuất);
 *     `before_visible` — AI chấm nháp, người chốt rồi người dùng mới thấy;
 *     `bounded`        — AI chỉ chọn trong tập đã được người duyệt;
 *     `after_report`   — kết quả tới người dùng ngay, người dùng báo sai thì vào hàng đợi moderator;
 *     `none`           — không có cổng.
 */

export const PROMPT_LABELS = Object.freeze({
  evaluation: "Chấm điểm câu trả lời phỏng vấn",
  question_gen: "Sinh câu follow-up (đã tắt từ IV-09)",
  bank_question_gen: "Sinh câu nháp cho ngân hàng câu",
  company_question_gen: "Sinh câu nháp cho doanh nghiệp",
  probe_select: "Chọn câu đào sâu",
  rubric_scoring: "Chấm câu doanh nghiệp theo rubric",
  rubric_review: "Gợi ý khi duyệt rubric",
  rubric_anchor: "Tóm tắt ví dụ neo từ rubric",
  course_prescreen: "Sàng lọc khóa học",
});

/** Prompt nào nhận ví dụ dạy AI qua đề xuất cải tiến (target của AIImprovementProposal). */
export const IMPROVEMENT_TARGET_BY_PROMPT = Object.freeze({
  evaluation: "evaluation",
  question_gen: "question_gen",
});

export const AI_TOUCHPOINTS = Object.freeze([
  {
    key: "interview_evaluation",
    name: "Chấm buổi phỏng vấn AI",
    does: "Chấm nháp từng câu trả lời theo bộ tiêu chí SHRM/DDI, kèm nhận xét.",
    promptKeys: ["evaluation"],
    traceNames: ["evaluation", "eval_repair", "evaluation_incomplete_retry", "evaluate_session"],
    gate: {
      type: "before_visible",
      text: "Điểm AI là bản nháp chỉ moderator xem. Moderator chốt điểm từng câu, ứng viên chỉ thấy bản đã chốt.",
    },
    link: "/moderator/session-reviews",
    correctionLabel: "Câu bị moderator đổi điểm",
  },
  {
    key: "rubric_scoring",
    name: "Chấm câu doanh nghiệp theo rubric",
    does: "Chấm 0–5 theo rubric công ty cho câu doanh nghiệp, kèm trích dẫn từ câu trả lời.",
    promptKeys: ["rubric_scoring"],
    traceNames: ["rubric_scoring", "rubric_scoring_json_repair"],
    gate: {
      type: "before_visible",
      text: "Điểm rubric đi cùng buổi phỏng vấn, moderator chốt cùng lúc chốt buổi.",
    },
    link: "/moderator/session-reviews",
  },
  {
    key: "probe_select",
    name: "Chọn câu đào sâu",
    does: "Đọc câu trả lời rồi chọn tối đa 1 câu đào sâu. Không tự viết câu.",
    promptKeys: ["probe_select"],
    traceNames: ["probe_select", "probe_select_json_repair"],
    gate: {
      type: "bounded",
      text: "Chỉ chọn trong bộ câu đào sâu đã duyệt của câu gốc. Lý do chọn hiện ở trang duyệt buổi.",
    },
    link: "/moderator/session-reviews",
  },
  {
    key: "bank_question_gen",
    name: "Sinh câu nháp cho ngân hàng câu",
    does: "Moderator yêu cầu AI viết thêm câu theo kỹ năng và độ khó.",
    promptKeys: ["bank_question_gen"],
    traceNames: ["bank_question_generation", "bank_question_json_repair"],
    gate: {
      type: "before_use",
      text: "Câu AI viết ở trạng thái chờ duyệt. Chỉ câu đã duyệt mới vào kịch bản phỏng vấn.",
    },
    link: "/moderator/questions?tab=pending",
    correctionLabel: "Câu bị từ chối hoặc phải sửa",
  },
  {
    key: "company_question_gen",
    name: "Sinh câu nháp cho doanh nghiệp",
    does: "Company Moderator yêu cầu AI viết câu theo vị trí tuyển dụng.",
    promptKeys: ["company_question_gen"],
    traceNames: ["company_question_generation", "company_question_json_repair"],
    gate: {
      type: "before_use",
      text: "Duyệt hai tầng: Company Moderator rồi Platform Moderator. Chưa duyệt thì không vào buổi.",
    },
    link: "/moderator/company-questions",
    correctionLabel: "Câu bị từ chối",
  },
  {
    key: "rubric_review",
    name: "Gợi ý khi duyệt rubric",
    does: "Đối chiếu rubric công ty với bộ tiêu chí SHRM, chỉ ra thang mơ hồ hoặc trùng lặp.",
    promptKeys: ["rubric_review"],
    traceNames: ["rubric_review", "rubric_review_json_repair"],
    gate: {
      type: "before_use",
      text: "Chỉ là gợi ý, không đổi trạng thái rubric. Moderator quyết định duyệt hay trả lại.",
    },
    link: "/moderator/rubrics",
  },
  {
    key: "course_prescreen",
    name: "Sàng lọc khóa học",
    does: "Đọc khóa học mentor gửi duyệt và đánh dấu chỗ cần chú ý.",
    promptKeys: ["course_prescreen"],
    traceNames: ["course_prescreen", "course_prescreen_json_repair"],
    gate: {
      type: "before_use",
      text: "Kết quả sàng lọc chỉ hiện cho moderator. Khóa học chỉ mở bán sau khi moderator duyệt.",
    },
    link: "/moderator/courses",
  },
  {
    key: "ai_improvement",
    name: "Đề xuất cải tiến AI",
    does: "Gom quyết định của moderator thành ví dụ dạy AI và bản prompt mới (chưa bật).",
    promptKeys: ["rubric_anchor"],
    traceNames: ["rubric_anchor", "rubric_anchor_json_repair"],
    gate: {
      type: "before_use",
      text: "Mỗi đề xuất được backtest trên bộ chuẩn AI-01. Bản mới chỉ chạy khi moderator duyệt; rollback được.",
    },
    link: "/moderator/ai-improvements",
    correctionLabel: "Đề xuất bị từ chối",
  },
  {
    key: "cv_analysis",
    name: "Phân tích CV",
    does: "Đọc CV, chấm điểm, gợi ý sửa, so CV với JD (service Python).",
    promptKeys: [],
    traceNames: [],
    gate: {
      type: "after_report",
      text: "Kết quả tới ứng viên ngay. Ứng viên báo sai thì báo cáo vào hàng đợi kiểm định. Mỗi lượt ghi phiên bản prompt.",
    },
    link: "/moderator/queue?type=cv_analysis_report",
    correctionLabel: "Báo sai được xác nhận",
  },
  {
    key: "avatar_voice",
    name: "Giọng đọc và video người phỏng vấn",
    does: "Đọc câu hỏi thành giọng nói và video avatar.",
    promptKeys: [],
    traceNames: [],
    costKinds: ["tts_elevenlabs", "avatar_video_did", "avatar_video_elevenlabs"],
    gate: {
      type: "bounded",
      text: "Chỉ đọc câu và lời dẫn đã duyệt, không sinh nội dung.",
    },
    link: "/moderator/interview-scripts",
  },
]);
