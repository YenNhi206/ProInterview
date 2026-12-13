/**
 * Hàm thuần cho trang `/moderator/questions` (ngân hàng câu chung): các tab, độ phủ câu theo từng phần của
 * kịch bản, gom câu kỹ thuật theo kỹ năng. Backend: `GET /api/moderator/questions/overview` và `/questions`.
 */
import { QUESTION_DIFFICULTY } from "./questionStructure.js";

export const DIFFICULTIES = Object.keys(QUESTION_DIFFICULTY);

/**
 * Tab của trang. `preset` là tham số gửi `GET /questions` (tab `script` dùng API overview).
 * `dateParam`: tham số lọc theo khoảng thời gian của tab (null = tab không lọc theo thời gian).
 */
export const QUESTION_BANK_TABS = [
  { id: "script", label: "Theo kịch bản", hint: "Câu xếp theo từng phần của kịch bản đang dùng, đủ hay thiếu câu" },
  { id: "pending", label: "Chờ duyệt", hint: "Câu AI soạn hoặc câu mới, chưa vào buổi phỏng vấn", preset: { status: "pending_review", sort: "createdAt" } },
  { id: "approved", label: "Đã duyệt", hint: "Câu đã duyệt, mới duyệt trước", preset: { status: "approved", sort: "approvedAt" }, dateParam: "approvedWithinDays" },
  { id: "used", label: "Đã áp dụng", hint: "Câu đã vào ít nhất một buổi phỏng vấn, dùng gần đây trước", preset: { used: true, sort: "lastUsedAt" }, dateParam: "usedWithinDays" },
  { id: "deprecated", label: "Đã khai tử", hint: "Câu không còn vào buổi phỏng vấn", preset: { status: "deprecated", sort: "updatedAt" } },
  { id: "all", label: "Tất cả", hint: "Toàn bộ ngân hàng câu chung, lọc tự do", preset: {} },
];

export const DEFAULT_TAB = "script";

export function tabById(id) {
  return QUESTION_BANK_TABS.find((t) => t.id === id) ?? QUESTION_BANK_TABS.find((t) => t.id === DEFAULT_TAB);
}

export const PERIOD_OPTIONS = [
  { id: "all", label: "Mọi lúc" },
  { id: "7", label: "7 ngày qua" },
  { id: "30", label: "30 ngày qua" },
  { id: "90", label: "90 ngày qua" },
];

/**
 * Tham số gửi `GET /questions` cho một tab: preset của tab + bộ lọc người dùng chọn + khoảng thời gian.
 * Tab có `status` cố định thì bỏ lọc trạng thái người dùng; tab "Tất cả" giữ lựa chọn sắp xếp.
 */
export function listParamsForTab(tabId, filters = {}, period = "all") {
  const tab = tabById(tabId);
  const { status, sort, ...rest } = filters;
  const params = { ...rest, ...(tab.preset ?? {}) };
  if (tab.id === "all") {
    if (status) params.status = status;
    if (sort) params.sort = sort;
  }
  if (tab.dateParam && period && period !== "all") params[tab.dateParam] = Number(period);
  return params;
}

/** "hôm nay", "hôm qua", "5 ngày trước", "3 tháng trước"; null → "Chưa có". */
export function formatAgo(value, now = Date.now()) {
  if (!value) return "Chưa có";
  const days = Math.floor((now - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return "hôm nay";
  if (days === 1) return "hôm qua";
  if (days < 30) return `${days} ngày trước`;
  if (days < 365) return `${Math.floor(days / 30)} tháng trước`;
  return `${Math.floor(days / 365)} năm trước`;
}

/** Số câu kịch bản cần ở mỗi độ khó: lớn nhất qua các khoảng lương, tính cả câu Pro thêm. */
export function difficultyNeeds(stageDef) {
  const need = Object.fromEntries(DIFFICULTIES.map((d) => [d, 0]));
  for (const rule of Object.values(stageDef?.difficultyRule ?? {})) {
    const count = Object.fromEntries(DIFFICULTIES.map((d) => [d, 0]));
    for (const slot of [...(rule?.free ?? []), ...(rule?.proExtra ?? [])]) {
      if (slot?.difficulty in count) count[slot.difficulty] += 1;
    }
    for (const d of DIFFICULTIES) need[d] = Math.max(need[d], count[d]);
  }
  return need;
}

/**
 * Mức đủ câu: `missing` khi số câu dùng được ít hơn số kịch bản cần (buổi phải dùng câu thay thế),
 * `thin` khi chưa gấp đôi (ứng viên làm lại sẽ gặp lại câu cũ), `ok` khi đủ. Không cần câu → `none`.
 */
export function coverageLevel(available, need) {
  if (!need) return "none";
  if (available < need) return "missing";
  if (available < need * 2) return "thin";
  return "ok";
}

export const COVERAGE = {
  ok: { label: "Đủ câu", className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700" },
  thin: { label: "Ít câu", className: "border-amber-500/30 bg-amber-500/10 text-amber-800" },
  missing: { label: "Thiếu câu", className: "border-red-500/30 bg-red-500/10 text-red-700" },
  none: { label: "Không cần câu", className: "border-slate-400/40 bg-slate-500/10 text-slate-500" },
};

const WORST = ["missing", "thin", "ok", "none"];
const worst = (levels) => WORST.find((l) => levels.includes(l)) ?? "none";

/**
 * Độ phủ câu của một phần kịch bản. `questions` là câu của phần (từ API overview, có `servable`).
 * Phần có luật độ khó (kỹ thuật, hành vi): xét từng độ khó; phần khác: số câu Pro của phần.
 * Phần doanh nghiệp lấy câu từ ngân hàng doanh nghiệp nên không xét ở đây.
 * @returns {{ level: string, need: number, available: number, pending: number, byDifficulty: object|null }}
 */
export function stageCoverage(stageDef, questions = []) {
  const servable = questions.filter((q) => q.servable);
  const pending = questions.filter((q) => q.status === "pending_review").length;
  if (stageDef?.stage === "company") return { level: "none", need: 0, available: servable.length, pending, byDifficulty: null };
  const total = Number(stageDef?.questionCount?.pro ?? stageDef?.questionCount?.free ?? 0);
  if (stageDef?.difficultyRule) {
    const needs = difficultyNeeds(stageDef);
    const byDifficulty = Object.fromEntries(
      DIFFICULTIES.map((d) => {
        const available = servable.filter((q) => q.difficulty === d).length;
        return [d, { need: needs[d], available, level: coverageLevel(available, needs[d]) }];
      }),
    );
    return { level: worst(Object.values(byDifficulty).map((x) => x.level)), need: total, available: servable.length, pending, byDifficulty };
  }
  return { level: coverageLevel(servable.length, total), need: total, available: servable.length, pending, byDifficulty: null };
}

/**
 * Câu kỹ thuật gom theo kỹ năng của hồ sơ vai trò (đúng thứ tự hồ sơ). Câu nhiều kỹ năng nằm ở mọi kỹ năng
 * của nó; câu không gắn kỹ năng vào nhóm `null`. Mỗi nhóm đếm câu dùng được theo độ khó.
 */
export function groupBySkill(questions = [], skills = []) {
  const groups = skills.map((s) => ({ skill: s, questions: [] }));
  const byKey = new Map(groups.map((g) => [g.skill.skillKey, g]));
  const none = { skill: null, questions: [] };
  for (const q of questions) {
    const keys = (q.skillKeys ?? []).filter((k) => byKey.has(k));
    if (!keys.length) none.questions.push(q);
    for (const k of keys) byKey.get(k).questions.push(q);
  }
  const out = none.questions.length ? [...groups, none] : groups;
  return out.map((g) => ({
    ...g,
    available: Object.fromEntries(DIFFICULTIES.map((d) => [d, g.questions.filter((q) => q.servable && q.difficulty === d).length])),
    pending: g.questions.filter((q) => q.status === "pending_review").length,
  }));
}

/**
 * Câu của overview xếp theo phần: phần của kịch bản theo thứ tự kịch bản, rồi phần có câu nhưng kịch bản không dùng
 * (`inScript: false`). `statuses` lọc câu hiện ra (độ phủ luôn tính trên toàn bộ câu của phần).
 */
export function stagesWithQuestions(overview, statuses = null) {
  const all = overview?.questions ?? [];
  const show = (q) => !statuses || statuses.includes(q.status);
  const scriptStages = overview?.script?.stages ?? [];
  const inScript = new Set(scriptStages.map((s) => s.stage));
  const rows = scriptStages.map((def) => {
    const questions = all.filter((q) => q.stage === def.stage);
    return { stage: def.stage, def, inScript: true, coverage: stageCoverage(def, questions), questions: questions.filter(show) };
  });
  for (const stage of overview?.stageOrder ?? []) {
    if (inScript.has(stage)) continue;
    const questions = all.filter((q) => q.stage === stage);
    if (questions.length) rows.push({ stage, def: null, inScript: false, coverage: null, questions: questions.filter(show) });
  }
  return rows;
}

/** Số liệu đầu trang của một vai trò. */
export function overviewSummary(overview) {
  const qs = overview?.questions ?? [];
  return {
    servable: qs.filter((q) => q.servable).length,
    pending: qs.filter((q) => q.status === "pending_review").length,
    used: qs.filter((q) => (q.usageCount ?? 0) > 0).length,
    deprecated: qs.filter((q) => q.status === "deprecated").length,
  };
}

/** Nhãn thao tác trong lịch sử câu (`QuestionBank.history[].action`). */
export const HISTORY_ACTION = {
  create: "Tạo câu",
  approve: "Duyệt",
  reject: "Từ chối",
  edit: "Sửa",
  deprecate: "Khai tử",
  restore: "Khôi phục",
};

/**
 * Gom câu của một phần kịch bản thành nhóm để mọi phần dùng chung một kiểu bảng:
 * - `technical`: theo kỹ năng của hồ sơ vai trò (đúng thứ tự hồ sơ, `groupBySkill`);
 * - phần khác: theo kỹ năng đầu tiên của câu, không có thì theo năng lực, rồi theo loại câu.
 * Mỗi nhóm: `available` theo độ khó, `servable`, `pending`, `used` (đếm trên `allQuestions` nếu truyền,
 * để bộ lọc trạng thái không làm sai độ phủ) và `questions` (câu đang hiện, xếp theo độ khó).
 * @param {{ skills?: object[], skillName?: Function, competencyName?: Function, typeName?: Function, allQuestions?: object[] }} opts
 */
export function groupStageQuestions(stage, questions = [], opts = {}) {
  const { skills = [], skillName = (k) => k, competencyName = (k) => k, typeName = (k) => k, allQuestions = questions } = opts;
  const rank = (q) => {
    const i = DIFFICULTIES.indexOf(q.difficulty);
    return i === -1 ? DIFFICULTIES.length : i;
  };
  const byDifficulty = (list) => [...list].sort((a, b) => rank(a) - rank(b));
  const stats = (list) => ({
    available: Object.fromEntries(DIFFICULTIES.map((d) => [d, list.filter((q) => q.servable && q.difficulty === d).length])),
    servable: list.filter((q) => q.servable).length,
    pending: list.filter((q) => q.status === "pending_review").length,
    used: list.filter((q) => (q.usageCount ?? 0) > 0).length,
  });

  if (stage === "technical") {
    const all = new Map(groupBySkill(allQuestions, skills).map((g) => [g.skill?.skillKey ?? "", g.questions]));
    return groupBySkill(questions, skills).map((g) => {
      const key = g.skill?.skillKey ?? "";
      return {
        key: key || "_none",
        kind: "skill",
        skillKey: g.skill?.skillKey ?? null,
        label: g.skill ? g.skill.name : "Không gắn kỹ năng",
        isCore: Boolean(g.skill?.isCore),
        questions: byDifficulty(g.questions),
        ...stats(all.get(key) ?? g.questions),
      };
    });
  }

  const keyOf = (q) => {
    if (q.skillKeys?.length) return { key: `skill:${q.skillKeys[0]}`, kind: "skill", skillKey: q.skillKeys[0], label: skillName(q.skillKeys[0]) };
    if (q.competencyId) return { key: `comp:${q.competencyId}`, kind: "competency", label: competencyName(q.competencyId) };
    if (q.questionType) return { key: `type:${q.questionType}`, kind: "type", label: typeName(q.questionType) };
    return { key: "_none", kind: "none", label: "Chưa phân loại" };
  };
  const groups = new Map();
  for (const q of allQuestions) {
    const k = keyOf(q);
    if (!groups.has(k.key)) groups.set(k.key, { ...k, isCore: false, all: [], shown: [] });
    groups.get(k.key).all.push(q);
  }
  for (const q of questions) {
    const k = keyOf(q);
    if (!groups.has(k.key)) groups.set(k.key, { ...k, isCore: false, all: [q], shown: [] });
    groups.get(k.key).shown.push(q);
  }
  return [...groups.values()]
    .map(({ all, shown, ...g }) => ({ ...g, skillKey: g.skillKey ?? null, questions: byDifficulty(shown), ...stats(all) }))
    .sort((a, b) => (a.key === "_none") - (b.key === "_none") || b.servable - a.servable || a.label.localeCompare(b.label, "vi"));
}

/** Nhãn cột nhóm theo phần. */
export function groupColumnLabel(stage, groups = []) {
  if (stage === "technical") return "Kỹ năng";
  const kinds = new Set(groups.map((g) => g.kind));
  if (kinds.size === 1 && kinds.has("skill")) return "Kỹ năng";
  if (kinds.size === 1 && kinds.has("competency")) return "Năng lực";
  if (kinds.size === 1 && kinds.has("type")) return "Loại câu";
  return "Nhóm";
}
