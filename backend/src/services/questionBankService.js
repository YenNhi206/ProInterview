/**
 * questionBankService.js — ngân hàng câu hỏi cho Moderator HITL (spec S1).
 *
 * IV-09: đã gỡ `harvest()` (thu câu follow-up LLM vào ngân hàng) và chuỗi thay câu deprecated
 * `applyDeprecationPolicy()` (chỉ phục vụ câu follow-up LLM trong phiên). Câu vào buổi phỏng vấn chỉ qua
 * kế hoạch theo kịch bản (`interviewPlanService.js`, IV-07), luôn là câu `approved`.
 * Câu `llm_followup` cũ giữ trong DB để tra cứu, không bao giờ được chọn vào buổi mới.
 */
import { QuestionBank, hashQuestionText } from "../models/QuestionBank.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { listFallbackQuestions } from "../config/fallbackQuestions.js";
import { COMPETENCY_LIBRARY } from "./competencyFramework.js";
import { Skill } from "../models/Skill.js";
import { structuredQuestionErrors } from "../utils/structuredQuestion.js";

/** Upsert 1 câu dự phòng tĩnh (approved, source moderator). Không đổi doc đã tồn tại. */
async function upsertFallbackQuestion({ competencyId, text }) {
  const filter = { textHash: hashQuestionText(text), orgId: null };
  const update = {
    $setOnInsert: {
      text,
      originalText: text,
      competencyId,
      competencyName: COMPETENCY_LIBRARY[competencyId]?.nameVi ?? "",
      layer: "behavior",
      source: "moderator",
      status: "approved",
      review: { at: new Date(), note: "fallback tĩnh (config/fallbackQuestions.js)" },
      history: [{ action: "create", reason: "fallback:static" }],
    },
  };
  try {
    return await QuestionBank.findOneAndUpdate(filter, update, { upsert: true, returnDocument: "after" }).lean();
  } catch (err) {
    if (err?.code !== 11000) throw err;
    return QuestionBank.findOne(filter).lean();
  }
}

/**
 * Seed bộ câu dự phòng tĩnh vào QuestionBank — idempotent (chạy lại không tạo trùng, không ghi đè
 * câu moderator đã sửa / khai tử). @returns {{ total, inserted }}
 */
export async function syncFallbackQuestions() {
  const all = listFallbackQuestions();
  const hashFilter = { textHash: { $in: all.map((q) => hashQuestionText(q.text)) }, orgId: null };
  const before = await QuestionBank.countDocuments(hashFilter);
  for (const q of all) await upsertFallbackQuestion(q);
  const after = await QuestionBank.countDocuments(hashFilter);
  return { total: all.length, inserted: after - before };
}

// ── Moderator: thao tác trên ngân hàng câu hỏi (/api/moderator/questions*) ─────────────────────

const LIST_SORT = {
  flagCount: { flagCount: -1, updatedAt: -1 },
  usageCount: { usageCount: -1, updatedAt: -1 },
  updatedAt: { updatedAt: -1 },
  // Tab "Đã duyệt" / "Đã áp dụng" / "Mới thêm" trên /moderator/questions.
  approvedAt: { "review.at": -1, updatedAt: -1 },
  lastUsedAt: { lastUsedAt: -1, usageCount: -1 },
  createdAt: { createdAt: -1 },
};
const DAY_MS = 24 * 60 * 60 * 1000;

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Giá trị lọc `roleCategory` cho câu dùng chung nhiều vai trò (`roleCategory: ""`). */
export const SHARED_ROLE_FILTER = "shared";

/**
 * Chỉ pool chung (orgId null) — template Enterprise ngoài phạm vi S1.
 * IV-02: lọc thêm theo phần (`stage`, `legacy` = câu kiểu cũ), loại câu, độ khó, kỹ năng, vai trò.
 */
export async function listQuestions({
  status,
  competencyId,
  source,
  stage,
  questionType,
  difficulty,
  skillKey,
  roleCategory,
  q,
  used,
  approvedWithinDays,
  usedWithinDays,
  sort = "updatedAt",
  page = 1,
  limit = 20,
  now = new Date(),
}) {
  const filter = { orgId: null };
  if (status) filter.status = status;
  if (competencyId) filter.competencyId = competencyId;
  if (source) filter.source = source;
  if (stage) filter.stage = stage === "legacy" ? null : stage;
  if (questionType) filter.questionType = questionType;
  if (difficulty) filter.difficulty = difficulty;
  if (skillKey) filter.skillKeys = skillKey;
  if (roleCategory) filter.roleCategory = roleCategory === SHARED_ROLE_FILTER ? "" : roleCategory;
  if (q) filter.text = { $regex: escapeRegex(q), $options: "i" };
  if (used === true) filter.usageCount = { $gt: 0 };
  if (used === false) filter.usageCount = { $in: [0, null] };
  if (approvedWithinDays) filter["review.at"] = { $gte: new Date(now.getTime() - approvedWithinDays * DAY_MS) };
  if (usedWithinDays) filter.lastUsedAt = { $gte: new Date(now.getTime() - usedWithinDays * DAY_MS) };
  const [items, total] = await Promise.all([
    QuestionBank.find(filter)
      .select("-history -moderation -provenance -stats -sampleSessionIds -starGuidance")
      .sort(LIST_SORT[sort] ?? LIST_SORT.updatedAt)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("review.by", "name")
      .lean(),
    QuestionBank.countDocuments(filter),
  ]);
  return { ok: true, questions: items, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

/** Chi tiết + revisions + tối đa 5 session mẫu gần nhất (câu trả lời + điểm AI + điểm moderator). */
export async function getQuestionDetail(id) {
  // Pool chung: câu doanh nghiệp xem / duyệt ở luồng CO-16 (`/api/moderator/company-questions`).
  const question = await QuestionBank.findOne({ _id: id, orgId: null })
    .populate("review.by", "name")
    .populate("deprecation.by", "name")
    .populate("history.actorId", "name")
    .populate("revisions.editedBy", "name")
    .lean();
  if (!question) return { ok: false, status: 404, error: "Không tìm thấy câu hỏi." };

  const sampleIds = [...(question.sampleSessionIds ?? [])].reverse().slice(0, 5);
  const sessions = sampleIds.length
    ? await InterviewSession.find({ _id: { $in: sampleIds } })
        .select("questions answers feedback aiDraftEvaluation finalEvaluation evaluationStatus plan.roleCategory status createdAt")
        .lean()
    : [];
  const byId = new Map(sessions.map((s) => [String(s._id), s]));
  const samples = sampleIds
    .map((sid) => byId.get(String(sid)))
    .filter(Boolean)
    .map((s) => {
      const qi = (s.questions ?? []).findIndex(
        (x) => String(x.questionBankId ?? "") === String(question._id) || hashQuestionText(x.question) === question.textHash,
      );
      const answer = (s.answers ?? []).find((a) => a.questionIndex === qi);
      // Buổi theo kịch bản (IV-11): bản chốt, chưa chốt thì bản nháp AI (moderator được xem); buổi cũ: `feedback`.
      const result = s.finalEvaluation ?? s.aiDraftEvaluation ?? s.feedback;
      const evaluation = (result?.perQuestion ?? []).find((p) => p.questionIndex === qi);
      return {
        sessionId: s._id,
        createdAt: s.createdAt,
        sessionStatus: s.status,
        evaluationStatus: s.evaluationStatus ?? null,
        roleCategory: s.plan?.roleCategory ?? "",
        questionIndex: qi,
        transcript: answer?.transcript ?? "",
        aiEvaluation: evaluation
          ? { scores: evaluation.scores, overall: evaluation.overall5, shrmLevel: evaluation.shrmLevel }
          : null,
        moderatorOverride: answer?.moderatorOverride ?? null,
      };
    });
  return { ok: true, question, samples };
}

export async function createQuestion({ text, competencyId, layer, language }, moderatorId) {
  const textHash = hashQuestionText(text);
  if (await QuestionBank.exists({ textHash, orgId: null })) {
    return { ok: false, status: 409, error: "Câu hỏi này đã có trong ngân hàng." };
  }
  try {
    const doc = await QuestionBank.create({
      text,
      originalText: text,
      competencyId,
      competencyName: COMPETENCY_LIBRARY[competencyId]?.nameVi ?? "",
      layer,
      language,
      source: "moderator",
      status: "approved",
      textHash,
      createdBy: moderatorId,
      review: { by: moderatorId, at: new Date(), note: "Moderator tạo" },
      history: [{ action: "create", actorId: moderatorId, reason: "moderator" }],
    });
    return { ok: true, question: doc.toObject() };
  } catch (err) {
    if (err?.code === 11000) return { ok: false, status: 409, error: "Câu hỏi này đã có trong ngân hàng." };
    throw err;
  }
}

/** Field cấu trúc (IV-02) moderator sửa được; `seedId` và `source` không sửa. */
export const EDITABLE_STRUCTURED_FIELDS = [
  "stage",
  "questionType",
  "difficulty",
  "skillKeys",
  "answerGuide",
  "answerTimeSec",
  "scored",
  "scoreWeight",
];

/** Kỹ năng không có trong danh mục `Skill` (technical, active). */
async function unknownSkillKeys(keys) {
  if (!keys?.length) return [];
  const found = await Skill.find({ key: { $in: keys }, type: "technical", status: "active" }, { key: 1 }).lean();
  const known = new Set(found.map((s) => s.key));
  return keys.filter((k) => !known.has(k));
}

/**
 * Sửa câu (bắt buộc lý do). Đổi chữ / năng lực → thêm `revisions`; mọi lần sửa ghi `history`.
 * Field không gửi lên giữ nguyên (sửa chữ không làm mất `stage`, `skillKeys`, `answerGuide`…).
 * textHash mới trùng câu khác → 409; field cấu trúc không nhất quán hoặc kỹ năng lạ → 400.
 */
export async function editQuestion(id, body, moderatorId, { allowCompany = false } = {}) {
  const { text, competencyId, reason } = body;
  // Route ngân hàng câu chỉ sửa pool chung; hàng đợi kiểm định (`allowCompany`) sửa được cả câu doanh nghiệp bị báo cáo.
  const doc = await QuestionBank.findOne({ _id: id, ...(allowCompany ? {} : { orgId: null }) });
  if (!doc) return { ok: false, status: 404, error: "Không tìm thấy câu hỏi." };

  const structured = Object.fromEntries(EDITABLE_STRUCTURED_FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));
  if (structured.answerGuide) {
    // Gửi một nửa (chỉ keyPoints) thì nửa còn lại giữ nguyên.
    structured.answerGuide = {
      keyPoints: structured.answerGuide.keyPoints ?? doc.answerGuide?.keyPoints ?? [],
      redFlags: structured.answerGuide.redFlags ?? doc.answerGuide?.redFlags ?? [],
    };
  }
  if (Object.keys(structured).length) {
    const next = {
      stage: doc.stage,
      questionType: doc.questionType,
      difficulty: doc.difficulty,
      skillKeys: doc.skillKeys,
      ...structured,
    };
    // Bỏ phần → câu thành câu kiểu cũ: xóa luôn các field chỉ có nghĩa khi có phần.
    if (structured.stage === null) Object.assign(next, { questionType: null, difficulty: null });
    const errors = structuredQuestionErrors(next);
    const unknown = await unknownSkillKeys(structured.skillKeys);
    if (unknown.length) errors.push(`Kỹ năng không có trong danh mục: ${unknown.join(", ")}.`);
    if (errors.length) return { ok: false, status: 400, error: errors.join(" ") };
    for (const [field, value] of Object.entries(structured)) doc.set(field, value);
    if (structured.stage === null) doc.set({ questionType: null, difficulty: null });
  }

  const nextText = text ?? doc.text;
  const nextCompetency = competencyId ?? doc.competencyId;
  const nextHash = hashQuestionText(nextText);
  if (nextHash !== doc.textHash && (await QuestionBank.exists({ _id: { $ne: doc._id }, textHash: nextHash, orgId: doc.orgId ?? null }))) {
    return { ok: false, status: 409, error: "Nội dung mới trùng với một câu hỏi khác trong ngân hàng." };
  }

  const previousText = doc.text;
  doc.text = nextText;
  doc.textHash = nextHash;
  doc.competencyId = nextCompetency;
  if (competencyId !== undefined) doc.competencyName = competencyId ? (COMPETENCY_LIBRARY[competencyId]?.nameVi ?? doc.competencyName) : "";
  if (!doc.originalText) doc.originalText = previousText;
  if (text !== undefined || competencyId !== undefined) {
    doc.revisions.push({ text: nextText, competencyId: nextCompetency, editedBy: moderatorId, editedAt: new Date(), reason });
  }
  doc.history.push({ action: "edit", actorId: moderatorId, reason, previousQuestion: previousText });
  try {
    await doc.save();
  } catch (err) {
    if (err?.code === 11000) return { ok: false, status: 409, error: "Nội dung mới trùng với một câu hỏi khác trong ngân hàng." };
    throw err;
  }
  return { ok: true, question: doc.toObject() };
}

/**
 * Duyệt câu của pool chung. Câu doanh nghiệp (`orgId != null`) đi luồng riêng CO-16
 * (`/api/moderator/company-questions`) nên ở đây coi như không tồn tại.
 * Câu đã khai tử / bị từ chối được duyệt lại (ghi `restore`); câu thiếu cấu trúc (IV-02) không duyệt được.
 */
export async function approveQuestion(id, { note = "" } = {}, moderatorId) {
  const current = await QuestionBank.findOne({ _id: id, orgId: null }).select("status stage questionType difficulty skillKeys").lean();
  if (!current) return { ok: false, status: 404, error: "Không tìm thấy câu hỏi." };
  if (current.status === "approved") return { ok: false, status: 409, error: "Câu hỏi đã được duyệt." };
  const errors = structuredQuestionErrors(current);
  if (errors.length) return { ok: false, status: 400, error: errors.join(" ") };
  const action = RESTORABLE_STATUSES.includes(current.status) ? "restore" : "approve";
  const doc = await QuestionBank.findOneAndUpdate(
    { _id: id, orgId: null, status: current.status },
    {
      $set: { status: "approved", review: { by: moderatorId, at: new Date(), note } },
      $push: { history: { action, actorId: moderatorId, reason: note } },
    },
    { returnDocument: "after" },
  ).lean();
  if (!doc) return { ok: false, status: 409, error: "Câu hỏi vừa được người khác thay đổi, tải lại rồi thử lại." };
  return { ok: true, question: doc };
}

/** Trạng thái mà duyệt lại được tính là khôi phục. */
const RESTORABLE_STATUSES = ["deprecated", "rejected"];

export async function deprecateQuestion(id, { reason }, moderatorId, { allowCompany = false } = {}) {
  const scope = { _id: id, ...(allowCompany ? {} : { orgId: null }) };
  const doc = await QuestionBank.findOneAndUpdate(
    { ...scope, status: { $ne: "deprecated" } },
    {
      $set: { status: "deprecated", deprecation: { by: moderatorId, at: new Date(), reason } },
      $push: { history: { action: "deprecate", actorId: moderatorId, reason } },
    },
    { returnDocument: "after" },
  ).lean();
  if (doc) return { ok: true, question: doc };
  return (await QuestionBank.exists(scope))
    ? { ok: false, status: 409, error: "Câu hỏi đã bị khai tử." }
    : { ok: false, status: 404, error: "Không tìm thấy câu hỏi." };
}

/**
 * Tối đa 100 id (validate ở DTO). Chỉ đổi câu chưa ở trạng thái đích; duyệt bỏ qua câu thiếu cấu trúc (IV-02).
 * Trả số câu đã cập nhật, id không tồn tại, và id không duyệt được kèm lý do.
 */
export async function bulkUpdateQuestions({ ids, action, reason = "" }, moderatorId) {
  const now = new Date();
  // Chỉ pool chung: câu doanh nghiệp duyệt ở luồng CO-16 (tính là notFound ở đây).
  const found = await QuestionBank.find({ _id: { $in: ids }, orgId: null }, { _id: 1, status: 1, stage: 1, questionType: 1, difficulty: 1, skillKeys: 1 }).lean();
  const foundSet = new Set(found.map((d) => String(d._id)));
  const notFound = ids.filter((i) => !foundSet.has(String(i)));

  if (action !== "approve") {
    const res = await QuestionBank.updateMany(
      { _id: { $in: found.map((d) => d._id) }, orgId: null, status: { $ne: "deprecated" } },
      {
        $set: { status: "deprecated", deprecation: { by: moderatorId, at: now, reason } },
        $push: { history: { action: "deprecate", actorId: moderatorId, reason } },
      },
    );
    return { ok: true, updated: res.modifiedCount, notFound, invalid: [] };
  }

  const invalid = [];
  const byAction = { approve: [], restore: [] };
  for (const d of found) {
    if (d.status === "approved") continue;
    const errors = structuredQuestionErrors(d);
    if (errors.length) invalid.push({ id: String(d._id), error: errors.join(" ") });
    else byAction[RESTORABLE_STATUSES.includes(d.status) ? "restore" : "approve"].push(d._id);
  }
  let updated = 0;
  for (const [historyAction, targetIds] of Object.entries(byAction)) {
    if (!targetIds.length) continue;
    const res = await QuestionBank.updateMany(
      { _id: { $in: targetIds }, orgId: null, status: { $ne: "approved" } },
      {
        $set: { status: "approved", review: { by: moderatorId, at: now, note: reason || "" } },
        $push: { history: { action: historyAction, actorId: moderatorId, reason: reason || "bulk" } },
      },
    );
    updated += res.modifiedCount;
  }
  return { ok: true, updated, notFound, invalid };
}

/** Danh mục kỹ năng đang dùng (IV-01) cho bộ lọc và form sửa trên `/moderator/questions`. */
export async function listInterviewSkills() {
  const skills = await Skill.find({ status: "active" }, { _id: 0, key: 1, name: 1, type: 1, roleCategories: 1 })
    .sort({ type: -1, key: 1 })
    .lean();
  return { ok: true, skills };
}
