/**
 * IV-04: kịch bản phỏng vấn AI (`InterviewScript`) — Platform Moderator soạn, gửi duyệt, duyệt, trả lại,
 * lưu trữ (`/api/moderator/interview-scripts`), và đồng bộ 3 kịch bản seed fresher.
 *
 * Kết quả service `{ ok, status?, error?, ...data }` (cùng quy ước `questionBankService`).
 */
import { readFileSync } from "node:fs";
import { InterviewScript, scriptStageErrors } from "../models/InterviewScript.js";
import { isValidRoleCategory } from "./roleCategories.js";
import { notifyPlatformModerators } from "./moderatorNotifyService.js";

const DATA_DIR = new URL("../data/interview/fresher/", import.meta.url);

export const NO_APPROVED_SCRIPT_ERROR = "Vai trò này chưa có kịch bản phỏng vấn được duyệt.";
const NOT_FOUND = { ok: false, status: 404, error: "Không tìm thấy kịch bản phỏng vấn." };

const conflict = (error) => ({ ok: false, status: 409, error });

/**
 * Kịch bản dùng để tạo buổi: chỉ bản `approved`. Bản nháp, chờ duyệt, đã lưu trữ không bao giờ được dùng.
 * @returns {Promise<{ ok: true, script: object } | { ok: false, status: number, error: string }>}
 */
export async function getApprovedScript(roleCategory, level = "fresher") {
  const script = await InterviewScript.findOne({ roleCategory, level, status: "approved" }).lean();
  if (!script) return { ok: false, status: 409, error: NO_APPROVED_SCRIPT_ERROR };
  return { ok: true, script };
}

export async function listScripts({ status, roleCategory, level } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (roleCategory) filter.roleCategory = roleCategory;
  if (level) filter.level = level;
  const scripts = await InterviewScript.find(filter).sort({ roleCategory: 1, level: 1, version: -1 }).lean();
  return { ok: true, scripts };
}

export async function getScript(id) {
  const script = await InterviewScript.findById(id).lean();
  return script ? { ok: true, script } : NOT_FOUND;
}

async function nextVersion(roleCategory, level) {
  const last = await InterviewScript.findOne({ roleCategory, level }, { version: 1 }).sort({ version: -1 }).lean();
  return (last?.version ?? 0) + 1;
}

/**
 * Tạo bản nháp. Có `fromScriptId` thì chép các phần của kịch bản đó (cách sửa bản đang dùng:
 * chép → sửa → gửi duyệt). Số phiên bản tăng theo `{roleCategory, level}`.
 */
export async function createDraft({ roleCategory, level = "fresher", title = "", stages, fromScriptId }, userId) {
  let base = null;
  if (fromScriptId) {
    base = await InterviewScript.findById(fromScriptId).lean();
    if (!base) return NOT_FOUND;
    roleCategory ??= base.roleCategory;
    level = base.level;
  }
  if (!roleCategory || !isValidRoleCategory(roleCategory)) {
    return { ok: false, status: 400, error: "Nhóm vị trí không hợp lệ." };
  }
  if (base && base.roleCategory !== roleCategory) {
    return { ok: false, status: 400, error: "Chỉ chép được kịch bản của cùng nhóm vị trí." };
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const script = await InterviewScript.create({
        roleCategory,
        level,
        version: await nextVersion(roleCategory, level),
        status: "draft",
        title: title || base?.title || "",
        stages: stages ?? base?.stages ?? [],
        createdBy: userId,
      });
      return { ok: true, script: script.toObject() };
    } catch (err) {
      // Hai người cùng tạo bản mới: trùng số phiên bản → lấy số kế tiếp rồi thử lại.
      if (err?.code !== 11000) throw err;
    }
  }
  return conflict("Không cấp được số phiên bản, thử lại sau.");
}

/** Sửa bản nháp (chỉ `draft`). */
export async function updateDraft(id, { title, stages }, _userId) {
  const script = await InterviewScript.findById(id);
  if (!script) return NOT_FOUND;
  if (script.status !== "draft") return conflict("Chỉ sửa được kịch bản đang là bản nháp.");
  if (title !== undefined) script.title = title;
  if (stages !== undefined) script.stages = stages;
  await script.save();
  return { ok: true, script: script.toObject() };
}

/** `draft` → `pending_review`, sau khi kiểm đủ cấu trúc. */
export async function submitScript(id, userId) {
  const current = await InterviewScript.findById(id).lean();
  if (!current) return NOT_FOUND;
  if (current.status !== "draft") return conflict("Chỉ gửi duyệt được kịch bản đang là bản nháp.");
  const errors = scriptStageErrors(current.stages);
  if (errors.length) return { ok: false, status: 400, error: errors.join(" ") };
  const script = await InterviewScript.findOneAndUpdate(
    { _id: id, status: "draft" },
    { $set: { status: "pending_review", submittedAt: new Date(), reviewNote: "" } },
    { returnDocument: "after" },
  ).lean();
  if (script) {
    notifyPlatformModerators({
      type: "moderation_interview_script",
      title: "Kịch bản phỏng vấn chờ duyệt",
      body: `Kịch bản "${script.title || script.roleCategory}" (bản ${script.version}) vừa được gửi duyệt.`,
      actionUrl: "/moderator/interview-scripts",
      groupKey: `script:${script._id}`,
      excludeUserId: userId,
    });
  }
  return script ? { ok: true, script } : conflict("Kịch bản vừa được người khác thay đổi.");
}

/**
 * `pending_review` → `approved`. Bản `approved` cũ của cùng `{roleCategory, level}` → `archived`
 * (lưu trữ trước để không vướng partial unique index).
 */
export async function approveScript(id, { note = "" } = {}, userId) {
  const current = await InterviewScript.findById(id).lean();
  if (!current) return NOT_FOUND;
  if (current.status !== "pending_review") return conflict("Chỉ duyệt được kịch bản đang chờ duyệt.");
  const now = new Date();
  const previous = await InterviewScript.find(
    { roleCategory: current.roleCategory, level: current.level, status: "approved", _id: { $ne: current._id } },
    { _id: 1, version: 1 },
  ).lean();
  await InterviewScript.updateMany(
    { _id: { $in: previous.map((p) => p._id) }, status: "approved" },
    { $set: { status: "archived", archivedAt: now } },
  );
  // Duyệt không thành thì trả bản cũ về `approved`, để vai trò không bị bỏ trống kịch bản (mọi buổi mới sẽ lỗi 409).
  const restorePrevious = () =>
    InterviewScript.updateMany(
      { _id: { $in: previous.map((p) => p._id) }, status: "archived", archivedAt: now },
      { $set: { status: "approved", archivedAt: null } },
    ).catch(() => {});
  let script;
  try {
    script = await InterviewScript.findOneAndUpdate(
      { _id: id, status: "pending_review" },
      { $set: { status: "approved", approvedBy: userId, approvedAt: now, reviewNote: note } },
      { returnDocument: "after" },
    ).lean();
  } catch (err) {
    await restorePrevious();
    // Người khác vừa duyệt một bản khác cùng vai trò.
    if (err?.code === 11000) return conflict("Vai trò này vừa có kịch bản khác được duyệt, tải lại để xem.");
    throw err;
  }
  if (!script) {
    await restorePrevious();
    return conflict("Kịch bản vừa được người khác thay đổi.");
  }
  return { ok: true, script, archivedVersions: previous.map((p) => p.version) };
}

/** Trả lại: `pending_review` → `draft`, bắt buộc ghi chú. */
export async function returnScript(id, { note }, _userId) {
  const script = await InterviewScript.findOneAndUpdate(
    { _id: id, status: "pending_review" },
    { $set: { status: "draft", reviewNote: note, submittedAt: null } },
    { returnDocument: "after" },
  ).lean();
  if (script) return { ok: true, script };
  return (await InterviewScript.exists({ _id: id })) ? conflict("Chỉ trả lại được kịch bản đang chờ duyệt.") : NOT_FOUND;
}

/**
 * Lưu trữ thủ công (bắt buộc lý do). Lưu trữ bản `approved` thì vai trò không tạo buổi được cho tới khi
 * có bản mới được duyệt.
 */
export async function archiveScript(id, { reason }, _userId) {
  const script = await InterviewScript.findOneAndUpdate(
    { _id: id, status: { $ne: "archived" } },
    { $set: { status: "archived", archivedAt: new Date(), reviewNote: reason } },
    { returnDocument: "after" },
  ).lean();
  if (script) return { ok: true, script };
  return (await InterviewScript.exists({ _id: id })) ? conflict("Kịch bản đã được lưu trữ.") : NOT_FOUND;
}

// ── Seed ─────────────────────────────────────────────────────────────────────

export function loadFresherScripts(dir = DATA_DIR) {
  return JSON.parse(readFileSync(new URL("scripts.json", dir), "utf8")).scripts;
}

/** Lỗi của file kịch bản seed (tiếng Việt). */
export function validateFresherScripts(scripts, roles) {
  const errors = [];
  const roleKeys = new Set((roles ?? []).map((r) => r.roleCategory));
  const seen = new Set();
  for (const s of scripts) {
    const id = s.seedId || s.roleCategory;
    if (!isValidRoleCategory(s.roleCategory)) errors.push(`${id}: nhóm vị trí "${s.roleCategory}" không hợp lệ.`);
    if (roles && !roleKeys.has(s.roleCategory)) errors.push(`${id}: vai trò chưa có hồ sơ kỹ năng trong roles.json.`);
    const key = `${s.roleCategory}:${s.level}`;
    if (seen.has(key)) errors.push(`${id}: trùng kịch bản cho ${key}.`);
    seen.add(key);
    for (const e of scriptStageErrors(s.stages)) errors.push(`${id}: ${e}`);
  }
  return errors;
}

/**
 * Tạo bản 1 `approved` cho vai trò chưa có kịch bản nào. Vai trò đã có kịch bản (bất kỳ trạng thái)
 * thì giữ nguyên: sau khi seed, Platform Moderator quản lý phiên bản trên giao diện.
 */
export async function syncFresherScripts({ dryRun = false, log = console.log, scripts = loadFresherScripts(), roles } = {}) {
  const errors = validateFresherScripts(scripts, roles);
  if (errors.length) {
    const err = new Error(`Dữ liệu kịch bản fresher không hợp lệ:\n- ${errors.join("\n- ")}`);
    err.validationErrors = errors;
    throw err;
  }
  if (!dryRun) await InterviewScript.init();
  const summary = { created: [], kept: [] };
  const now = new Date();
  for (const s of scripts) {
    const level = s.level ?? "fresher";
    const exists = await InterviewScript.exists({ roleCategory: s.roleCategory, level });
    if (exists) {
      summary.kept.push(s.roleCategory);
      continue;
    }
    summary.created.push(s.roleCategory);
    if (!dryRun) {
      await InterviewScript.create({
        roleCategory: s.roleCategory,
        level,
        version: 1,
        status: "approved",
        title: s.title ?? "",
        stages: s.stages,
        approvedAt: now,
        reviewNote: "Seed IV-04 (INTERVIEW_SCRIPTS_FRESHER.md)",
        seedId: s.seedId,
      });
    }
  }
  log(`[InterviewScripts] kịch bản: tạo ${summary.created.length}, đã có ${summary.kept.length}`);
  return summary;
}
