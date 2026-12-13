/**
 * IV-05: nhãn và hàm thuần cho trang `/moderator/interview-scripts` (kịch bản phỏng vấn AI, IV-04).
 * Kiểm cấu trúc ở đây giống `scriptStageErrors` (`backend/src/models/InterviewScript.js`) để báo lỗi
 * trước khi gửi duyệt; backend vẫn kiểm lại.
 */
import { QUESTION_TYPES_BY_STAGE, STAGES_WITH_DIFFICULTY } from "./questionStructure.js";

export const SCRIPT_STATUS = {
  draft: { label: "Bản nháp", className: "bg-slate-500/10 text-slate-700 border-slate-500/30" },
  pending_review: { label: "Chờ duyệt", className: "bg-amber-500/10 text-amber-700 border-amber-500/30" },
  approved: { label: "Đang dùng", className: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30" },
  archived: { label: "Đã lưu trữ", className: "bg-slate-500/10 text-slate-500 border-slate-500/30" },
};

export const SALARY_BAND = { basic: "Lương thấp", standard: "Lương trung bình", advanced: "Lương cao" };
export const SALARY_BANDS = Object.keys(SALARY_BAND);
export const MAX_QUESTIONS_PER_STAGE = 5;
export const REQUIRED_SCRIPT_STAGES = ["technical"];
export const SCRIPT_STAGE_ORDER = ["opening", "cv_experience", "technical", "behavioral", "company", "closing"];

/** Lời dẫn có trong `backend/src/config/interviewPromptLines.js`. */
export const TRANSITION_LINES = [
  { value: "", label: "Không có lời dẫn" },
  { value: "format_intro", label: "Giới thiệu thể thức buổi" },
  { value: "to_cv", label: "Chuyển sang phần CV" },
  { value: "to_technical", label: "Chuyển sang phần kỹ thuật" },
  { value: "to_behavioral", label: "Chuyển sang phần hành vi" },
  { value: "to_company", label: "Chuyển sang câu doanh nghiệp" },
  { value: "to_closing", label: "Chuyển sang phần kết thúc" },
];

const DEFAULT_ANSWER_TIME = { opening: 120, cv_experience: 180, technical: 150, behavioral: 180, company: 180, closing: 120 };
const DEFAULT_TRANSITION = {
  opening: "format_intro",
  cv_experience: "to_cv",
  technical: "to_technical",
  behavioral: "to_behavioral",
  company: "to_company",
  closing: "to_closing",
};

export const needsDifficultyRule = (stage) => STAGES_WITH_DIFFICULTY.includes(stage);
export const scriptStatusLabel = (s) => SCRIPT_STATUS[s]?.label ?? s;

/** Loại câu chọn được cho một ô độ khó (chỉ loại của phần đó). */
export const slotQuestionTypes = (stage) => QUESTION_TYPES_BY_STAGE[stage] ?? [];

function resizeSlots(slots, n) {
  const list = (slots ?? []).slice(0, n).map((s) => ({ difficulty: s.difficulty, questionType: s.questionType ?? null }));
  while (list.length < n) list.push({ difficulty: list[list.length - 1]?.difficulty ?? "standard", questionType: null });
  return list;
}

/**
 * Co giãn luật độ khó theo số câu Free / Pro của phần: mỗi khoảng lương có đúng `free` câu Free và
 * `pro - free` câu Pro thêm. Câu thêm vào lấy độ khó của câu cuối. Phần không dùng luật → null.
 */
export function fitDifficultyRule(stage) {
  if (!needsDifficultyRule(stage.stage)) return { ...stage, difficultyRule: null };
  const free = Number(stage.questionCount?.free) || 0;
  const extra = Math.max(0, (Number(stage.questionCount?.pro) || 0) - free);
  const rule = Object.fromEntries(
    SALARY_BANDS.map((band) => {
      const cur = stage.difficultyRule?.[band];
      return [band, { free: resizeSlots(cur?.free, free), proExtra: resizeSlots(cur?.proExtra, extra) }];
    }),
  );
  return { ...stage, difficultyRule: rule };
}

const renumber = (stages) => stages.map((s, i) => ({ ...s, order: i + 1 }));

/** Phần chưa có trong kịch bản, theo thứ tự chuẩn. */
export const missingStages = (stages) => SCRIPT_STAGE_ORDER.filter((st) => !(stages ?? []).some((s) => s.stage === st));

/** Thêm phần mới vào cuối (phần kết thúc luôn được giữ ở cuối nếu đã có). */
export function addStage(stages, stage) {
  const list = [...(stages ?? [])];
  const created = fitDifficultyRule({
    stage,
    order: 0,
    questionCount: { free: 1, pro: 1 },
    scored: stage !== "closing",
    answerTimeSec: DEFAULT_ANSWER_TIME[stage] ?? 150,
    transitionLineKey: DEFAULT_TRANSITION[stage] ?? "",
    difficultyRule: null,
  });
  const closingAt = list.findIndex((s) => s.stage === "closing");
  if (closingAt >= 0 && stage !== "closing") list.splice(closingAt, 0, created);
  else list.push(created);
  return renumber(list);
}

export const removeStage = (stages, index) => renumber(stages.filter((_, i) => i !== index));

export function moveStage(stages, index, delta) {
  const to = index + delta;
  if (to < 0 || to >= stages.length) return stages;
  const list = [...stages];
  [list[index], list[to]] = [list[to], list[index]];
  return renumber(list);
}

/** Sửa một phần; đổi số câu thì co giãn luật độ khó theo. */
export function updateStage(stages, index, patch) {
  return stages.map((s, i) => {
    if (i !== index) return s;
    const next = { ...s, ...patch, questionCount: { ...s.questionCount, ...(patch.questionCount ?? {}) } };
    return patch.questionCount ? fitDifficultyRule(next) : next;
  });
}

/** Sửa một ô độ khó: `kind` là `free` hoặc `proExtra`. */
export function updateSlot(stages, index, band, kind, slotIndex, patch) {
  return stages.map((s, i) => {
    if (i !== index || !s.difficultyRule) return s;
    const rule = s.difficultyRule[band];
    const slots = rule[kind].map((slot, j) => (j === slotIndex ? { ...slot, ...patch } : slot));
    return { ...s, difficultyRule: { ...s.difficultyRule, [band]: { ...rule, [kind]: slots } } };
  });
}

/** Kịch bản từ API → danh sách phần để sửa (sắp theo `order`, luật độ khó đủ ô). */
export function toEditableStages(stages) {
  return renumber([...(stages ?? [])].sort((a, b) => a.order - b.order).map((s) => fitDifficultyRule({
    stage: s.stage,
    order: s.order,
    questionCount: { free: s.questionCount?.free ?? 0, pro: s.questionCount?.pro ?? 0 },
    scored: s.scored !== false,
    answerTimeSec: s.answerTimeSec ?? DEFAULT_ANSWER_TIME[s.stage] ?? 150,
    transitionLineKey: s.transitionLineKey ?? "",
    difficultyRule: s.difficultyRule ?? null,
  })));
}

/** Danh sách phần → body `stages` cho PATCH (số ép kiểu, luật độ khó đúng số ô). */
export function toStagesPayload(stages) {
  return renumber(stages).map((s) => {
    const fitted = fitDifficultyRule({
      ...s,
      questionCount: { free: Number(s.questionCount.free) || 0, pro: Number(s.questionCount.pro) || 0 },
    });
    return {
      stage: fitted.stage,
      order: fitted.order,
      questionCount: fitted.questionCount,
      scored: Boolean(fitted.scored),
      answerTimeSec: Number(fitted.answerTimeSec) || 0,
      transitionLineKey: fitted.transitionLineKey ?? "",
      difficultyRule: fitted.difficultyRule,
    };
  });
}

/** Giống `scriptStageErrors` ở backend (trừ luật độ khó: form luôn giữ đúng số ô). */
export function scriptStageErrors(stages, stageName = (s) => s) {
  const list = stages ?? [];
  if (list.length === 0) return ["Kịch bản phải có ít nhất một phần."];
  const errors = [];
  const names = list.map((s) => s.stage);
  if (new Set(names).size !== names.length) errors.push("Mỗi phần chỉ xuất hiện một lần trong kịch bản.");
  for (const required of REQUIRED_SCRIPT_STAGES) {
    const s = list.find((x) => x.stage === required);
    if (!s || !(Number(s.questionCount?.free) > 0)) errors.push(`Kịch bản phải có phần "${stageName(required)}" với ít nhất một câu.`);
  }
  for (const s of list) {
    const free = Number(s.questionCount?.free);
    const pro = Number(s.questionCount?.pro);
    const name = stageName(s.stage);
    if (![free, pro].every((n) => Number.isInteger(n) && n >= 0 && n <= MAX_QUESTIONS_PER_STAGE)) {
      errors.push(`Phần "${name}": số câu phải từ 0 đến ${MAX_QUESTIONS_PER_STAGE}.`);
    } else if (pro < free) {
      errors.push(`Phần "${name}": số câu Pro không được ít hơn Free.`);
    }
    const t = Number(s.answerTimeSec);
    if (!Number.isInteger(t) || t < 30 || t > 600) errors.push(`Phần "${name}": thời gian trả lời phải từ 30 đến 600 giây.`);
  }
  return errors;
}

/** Tổng số câu chấm điểm theo gói (phần doanh nghiệp là số tối đa nên tách riêng). */
export function scriptQuestionSummary(stages) {
  const sum = { free: 0, pro: 0, companyMax: 0, unscored: 0 };
  for (const s of stages ?? []) {
    if (s.stage === "company") {
      sum.companyMax = s.questionCount?.pro ?? 0;
      continue;
    }
    if (s.scored === false) {
      sum.unscored += s.questionCount?.free ?? 0;
      continue;
    }
    sum.free += s.questionCount?.free ?? 0;
    sum.pro += s.questionCount?.pro ?? 0;
  }
  return sum;
}

/** Thao tác được phép theo trạng thái kịch bản (khớp `interviewScriptService.js`). */
export function scriptActions(status) {
  return {
    edit: status === "draft",
    submit: status === "draft",
    approve: status === "pending_review",
    return: status === "pending_review",
    copy: status === "approved" || status === "archived",
    archive: status !== "archived",
  };
}
