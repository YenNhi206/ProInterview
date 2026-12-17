import { authedFetch } from "./authedJson.js";

/**
 * API của kiểm duyệt viên — `/api/moderator/*` (backend: routes/moderator.js).
 * Duyệt khóa học chuyển khỏi adminApi từ package RBAC: admin không còn quyền kiểm duyệt nội dung.
 */
export const moderatorApi = {
  getContentStats: () => authedFetch("/api/moderator/content/stats"),
  getPendingCourses: () => authedFetch("/api/moderator/courses/pending"),
  getPublishedCourses: (limit = 50) =>
    authedFetch(`/api/moderator/courses/published?limit=${encodeURIComponent(limit)}`),
  /** `reviewVersion`: mã nội dung của bản đang xem (từ danh sách chờ duyệt); khác bản hiện tại → 409. */
  approveCourse: (id, reviewVersion = "") =>
    authedFetch(`/api/moderator/courses/${id}/approve`, {
      method: "PATCH",
      body: JSON.stringify(reviewVersion ? { reviewVersion } : {}),
    }),
  rejectCourse: (id, reason) =>
    authedFetch(`/api/moderator/courses/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    }),
  archiveCourse: (id, reason = "") =>
    authedFetch(`/api/moderator/courses/${id}/archive`, {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    }),

  // ── Ngân hàng câu hỏi (HITL) ──
  /** @param {{ status?, competencyId?, source?, stage?, questionType?, difficulty?, skillKey?, roleCategory?, q?, sort?, page?, limit? }} params */
  listQuestions: (params = {}) => authedFetch(`/api/moderator/questions${toQuery(params)}`),
  getQuestion: (id) => authedFetch(`/api/moderator/questions/${id}`),
  /** Ngân hàng câu xếp theo kịch bản của một vai trò: `{ script, scriptInUse, skills, questions[] (có servable) }`. */
  getQuestionBankOverview: (roleCategory) =>
    authedFetch(`/api/moderator/questions/overview${toQuery({ roleCategory })}`),
  createQuestion: (body) => authedFetch("/api/moderator/questions", { method: "POST", body: JSON.stringify(body) }),
  /** IV-03: AI sinh câu nháp mở rộng theo kỹ năng. Body `{ roleCategory, skillKey, difficulty?, count? }` → câu `pending_review`. */
  generateBankQuestions: (body) =>
    authedFetch("/api/moderator/questions/generate", { method: "POST", body: JSON.stringify(body) }),
  /** Body: field đã đổi (text, competencyId, stage, questionType, difficulty, skillKeys, answerGuide, …) + reason. */
  editQuestion: (id, patch) =>
    authedFetch(`/api/moderator/questions/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  /** Danh mục kỹ năng (IV-01) cho bộ lọc / form sửa câu. */
  listInterviewSkills: () => authedFetch("/api/moderator/skills"),
  // ── Kịch bản phỏng vấn AI (IV-04, IV-05) ──
  /** @param {{ status?, roleCategory?, level? }} params */
  listInterviewScripts: (params = {}) => authedFetch(`/api/moderator/interview-scripts${toQuery(params)}`),
  getInterviewScript: (id) => authedFetch(`/api/moderator/interview-scripts/${id}`),
  /** Body: `{ roleCategory, title?, stages? }` hoặc `{ fromScriptId }` (chép kịch bản để sửa). */
  createInterviewScript: (body) =>
    authedFetch("/api/moderator/interview-scripts", { method: "POST", body: JSON.stringify(body) }),
  updateInterviewScript: (id, patch) =>
    authedFetch(`/api/moderator/interview-scripts/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  submitInterviewScript: (id) => authedFetch(`/api/moderator/interview-scripts/${id}/submit`, { method: "POST" }),
  approveInterviewScript: (id, note = "") =>
    authedFetch(`/api/moderator/interview-scripts/${id}/approve`, { method: "POST", body: JSON.stringify({ note }) }),
  returnInterviewScript: (id, note) =>
    authedFetch(`/api/moderator/interview-scripts/${id}/return`, { method: "POST", body: JSON.stringify({ note }) }),
  archiveInterviewScript: (id, reason) =>
    authedFetch(`/api/moderator/interview-scripts/${id}/archive`, { method: "POST", body: JSON.stringify({ reason }) }),
  /** "Thiếu câu theo skill": gom `plan.questionGaps` của các buổi trong `days` ngày. */
  listQuestionGaps: ({ days, roleCategory } = {}) =>
    authedFetch(`/api/moderator/interview-scripts/question-gaps${toQuery({ days, roleCategory })}`),
  approveQuestion: (id, note = "") =>
    authedFetch(`/api/moderator/questions/${id}/approve`, { method: "PATCH", body: JSON.stringify({ note }) }),
  deprecateQuestion: (id, reason) =>
    authedFetch(`/api/moderator/questions/${id}/deprecate`, { method: "PATCH", body: JSON.stringify({ reason }) }),
  bulkQuestions: (ids, action, reason = "") =>
    authedFetch("/api/moderator/questions/bulk", { method: "POST", body: JSON.stringify({ ids, action, reason }) }),

  // ── Hàng đợi kiểm định ──
  /** @param {{ type?, status?, priority?, assignee?: "me"|"unassigned", page?, limit? }} params */
  listQueue: (params = {}) => authedFetch(`/api/moderator/queue${toQuery(params)}`),
  getQueueItem: (id) => authedFetch(`/api/moderator/queue/${id}`),
  claimQueueItem: (id) => authedFetch(`/api/moderator/queue/${id}/claim`, { method: "PATCH" }),
  // ── IV-12: duyệt và chốt buổi phỏng vấn AI (nhận buổi: claimQueueItem) ──
  /** @param {{ status?, assignee?, page?, limit? }} params */
  listSessionReviews: (params = {}) => authedFetch(`/api/moderator/session-reviews${toQuery(params)}`),
  getSessionReview: (id) => authedFetch(`/api/moderator/session-reviews/${id}`),
  /** Body: `{ mode, generalComment, strengths[], improvements[], perQuestion[{ questionIndex, overall, comment, rubricScores[] }] }`. */
  finalizeSessionReview: (id, body) =>
    authedFetch(`/api/moderator/session-reviews/${id}/finalize`, { method: "POST", body: JSON.stringify(body) }),
  /** action: dismiss | deprecate_question | edit_question | override_score */
  resolveQueueItem: (id, { action, note = "", payload }) =>
    authedFetch(`/api/moderator/queue/${id}/resolve`, {
      method: "PATCH",
      body: JSON.stringify({ action, note, ...(payload && { payload }) }),
    }),

  // ── Tin tuyển dụng bị báo cáo (JB-04 API, màn JB-17) ──
  /** @param {{ status?: "published"|"hidden", reported?: boolean, q?, page?, limit? }} params */
  listJobs: (params = {}) => authedFetch(`/api/moderator/jobs${toQuery(params)}`),
  /** hidden=true cần reason ≥ 5 ký tự; hidden=false bỏ ẩn. */
  setJobVisibility: (id, { hidden, reason = "" }) =>
    authedFetch(`/api/moderator/jobs/${id}/visibility`, {
      method: "PATCH",
      body: JSON.stringify(hidden ? { hidden: true, reason } : { hidden: false }),
    }),

  // ── Đề xuất cải tiến AI (API AI-05, màn AI-06) ──
  /** @param {{ status?, target?, page?, limit? }} params */
  listAiImprovements: (params = {}) => authedFetch(`/api/moderator/ai-improvements${toQuery(params)}`),
  /** → { proposal, activeVersion, actions { approve, reject, rebase, rollback } } */
  getAiImprovement: (id) => authedFetch(`/api/moderator/ai-improvements/${id}`),
  /** action: approve | reject | rollback | rebase; reject / rollback cần note ≥ 3 ký tự. */
  reviewAiImprovement: (id, { action, note = "" }) =>
    authedFetch(`/api/moderator/ai-improvements/${id}`, { method: "PATCH", body: JSON.stringify({ action, note }) }),
  /** Chạy lại backtest ở nền (202); tải lại chi tiết để xem kết quả. */
  backtestAiImprovement: (id) => authedFetch(`/api/moderator/ai-improvements/${id}/backtest`, { method: "POST" }),

  // ── Đề xuất bd: Kiểm soát AI, lịch sử prompt, dữ liệu dạy AI ──
  getAiControl: (days = 30) => authedFetch(`/api/moderator/ai-control${toQuery({ days })}`),
  listPrompts: () => authedFetch("/api/moderator/prompts"),
  getPromptExamples: (key) => authedFetch(`/api/moderator/prompts/${encodeURIComponent(key)}/examples`),
  /** Tạo đề xuất gỡ ví dụ (201); duyệt ở trang Cải tiến AI. */
  removePromptExamples: (key, { version, indexes, reason }) =>
    authedFetch(`/api/moderator/prompts/${encodeURIComponent(key)}/examples/remove`, {
      method: "POST",
      body: JSON.stringify({ version, indexes, reason }),
    }),
  getAiBenchmark: () => authedFetch("/api/moderator/ai-benchmark"),

  // ── Quality dashboard ──
  getQualityStats: ({ from, to } = {}) => authedFetch(`/api/moderator/quality/stats${toQuery({ from, to })}`),
};

/** Bỏ tham số rỗng — backend validate bằng Joi, chuỗi rỗng ở enum sẽ bị 400. */
function toQuery(params) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== "all");
  return entries.length ? `?${new URLSearchParams(entries).toString()}` : "";
}
