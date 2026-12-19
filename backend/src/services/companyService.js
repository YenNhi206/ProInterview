import crypto from "node:crypto";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { Company } from "../models/Company.js";
import { CompanyInvite } from "../models/CompanyInvite.js";
import { User } from "../models/User.js";
import { JobPost } from "../models/JobPost.js";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { RUBRIC_SHARING_TERMS } from "../config/rubricSharingTerms.js";
import { passwordLengthError } from "../utils/passwordRules.js";

function hashToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function slugify(text) {
  return String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Website nhập thiếu `https://` thì link trên trang admin thành đường dẫn tương đối. */
export function normalizeWebsite(value) {
  const v = String(value || "").trim();
  if (!v) return "";
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

/** Gói luyện còn ràng buộc tiền với ứng viên: khóa công ty sẽ hủy và hoàn phần chưa học (CP-09b). */
const RUNNING_PRACTICE_STATUSES = ["pending_payment", "active"];

/**
 * Tình hình từng công ty cho trang admin: HR đang giữ, lời mời chờ nhận, tin đang tuyển, gói luyện đang chạy.
 * @param {import("mongoose").Types.ObjectId[]} ids
 */
async function companyActivity(ids) {
  const now = new Date();
  const [moderators, invites, jobs, practices] = await Promise.all([
    User.find({ companyId: { $in: ids }, role: "company_moderator", isActive: { $ne: false } })
      .select("companyId name email")
      .lean(),
    CompanyInvite.find({ companyId: { $in: ids }, status: "pending", expiresAt: { $gt: now } })
      .select("companyId email expiresAt")
      .sort({ createdAt: -1 })
      .lean(),
    JobPost.aggregate([
      { $match: { companyId: { $in: ids }, status: "published", $or: [{ closesAt: null }, { closesAt: { $gt: now } }] } },
      { $group: { _id: "$companyId", n: { $sum: 1 } } },
    ]),
    CompanyPractice.aggregate([
      { $match: { companyId: { $in: ids }, status: { $in: RUNNING_PRACTICE_STATUSES } } },
      { $group: { _id: "$companyId", n: { $sum: 1 } } },
    ]),
  ]);
  const byCompany = (rows) => new Map(rows.map((r) => [String(r.companyId ?? r._id), r]));
  const mod = byCompany(moderators);
  const inv = new Map();
  for (const i of invites) if (!inv.has(String(i.companyId))) inv.set(String(i.companyId), i);
  const job = byCompany(jobs);
  const prac = byCompany(practices);
  return (id) => {
    const k = String(id);
    const m = mod.get(k);
    const i = inv.get(k);
    return {
      moderator: m ? { _id: m._id, name: m.name || "", email: m.email } : null,
      pendingInvite: i ? { _id: i._id, email: i.email, expiresAt: i.expiresAt } : null,
      openJobs: job.get(k)?.n || 0,
      runningPractices: prac.get(k)?.n || 0,
    };
  };
}

export async function listCompanies({ page = 1, limit = 20, search = "", status = "" } = {}) {
  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(100, Math.max(1, Number(limit) || 20));
  const filter = {};

  if (status === "active" || status === "suspended") {
    filter.status = status;
  }

  if (search && String(search).trim()) {
    const s = escapeRegExp(String(search).trim().slice(0, 100));
    filter.$or = [
      { name: { $regex: s, $options: "i" } },
      { industry: { $regex: s, $options: "i" } },
      { website: { $regex: s, $options: "i" } },
    ];
  }

  const [rows, total, statusCounts, moderatedIds] = await Promise.all([
    Company.find(filter)
      .select("name slug logo website industry size description address taxCode status createdAt")
      .sort({ createdAt: -1 })
      .skip((p - 1) * l)
      .limit(l)
      .lean(),
    Company.countDocuments(filter),
    Company.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    User.distinct("companyId", { role: "company_moderator", isActive: { $ne: false }, companyId: { $ne: null } }),
  ]);
  const activity = await companyActivity(rows.map((c) => c._id));
  const items = rows.map((c) => ({ ...c, ...activity(c._id) }));
  const count = (st) => statusCounts.find((r) => r._id === st)?.n || 0;
  const withModerator = await Company.countDocuments({ _id: { $in: moderatedIds } });
  const all = statusCounts.reduce((sum, r) => sum + r.n, 0);

  return {
    items,
    summary: {
      total: all,
      active: count("active"),
      suspended: count("suspended"),
      withoutModerator: all - withModerator,
    },
    pagination: {
      page: p,
      limit: l,
      total,
      pages: Math.ceil(total / l),
    },
  };
}

export async function createCompany(data) {
  const name = (data.name || "").trim();
  if (!name) {
    const err = new Error("Tên công ty không được để trống.");
    err.status = 400;
    throw err;
  }

  let slug = data.slug ? slugify(data.slug) : slugify(name);
  if (!slug) {
    slug = `company-${Date.now()}`;
  }

  const existingSlug = await Company.findOne({ slug });
  if (existingSlug) {
    slug = `${slug}-${Date.now().toString().slice(-4)}`;
  }

  const company = await Company.create({
    name,
    slug,
    logo: data.logo || "",
    website: normalizeWebsite(data.website),
    industry: (data.industry || "").trim(),
    size: (data.size || "").trim(),
    description: (data.description || "").trim(),
    address: (data.address || "").trim(),
    taxCode: (data.taxCode || "").trim(),
    status: data.status === "suspended" ? "suspended" : "active",
  });

  return company;
}

export async function getCompanyById(id) {
  const company = await Company.findById(id).lean();
  if (!company) {
    const err = new Error("Không tìm thấy công ty.");
    err.status = 404;
    throw err;
  }
  return company;
}

export async function updateCompany(id, updates) {
  const company = await Company.findById(id);
  if (!company) {
    const err = new Error("Không tìm thấy công ty.");
    err.status = 404;
    throw err;
  }

  if (updates.name && updates.name.trim()) company.name = updates.name.trim();
  if (updates.logo !== undefined) company.logo = updates.logo;
  if (updates.website !== undefined) company.website = normalizeWebsite(updates.website);
  if (updates.industry !== undefined) company.industry = (updates.industry || "").trim();
  if (updates.size !== undefined) company.size = (updates.size || "").trim();
  if (updates.description !== undefined) company.description = String(updates.description || "").trim();
  if (updates.address !== undefined) company.address = String(updates.address || "").trim();
  if (updates.taxCode !== undefined) company.taxCode = (updates.taxCode || "").trim();

  await company.save();
  return company;
}

export async function setCompanyStatus(id, newStatus) {
  if (!["active", "suspended"].includes(newStatus)) {
    const err = new Error("Trạng thái công ty không hợp lệ (active | suspended).");
    err.status = 400;
    throw err;
  }

  if (!mongoose.isValidObjectId(id)) throw httpError(400, "Mã công ty không hợp lệ.");
  // A-02: đổi có điều kiện. Khóa công ty đã khóa sẽ chạy lại bước hủy gói luyện và ghi nhật ký sai.
  const company = await Company.findOneAndUpdate({ _id: id, status: { $ne: newStatus } }, { $set: { status: newStatus } }, { new: true });
  if (!company) {
    if (await Company.exists({ _id: id })) {
      throw httpError(409, newStatus === "suspended" ? "Công ty đã ở trạng thái tạm khóa." : "Công ty đang hoạt động.");
    }
    throw httpError(404, "Không tìm thấy công ty.");
  }
  return company;
}

/**
 * CO-02 & Quyết định 14:
 * Mời Company Moderator.
 * Nếu email đã có tài khoản role khác thì từ chối lời mời.
 */
export async function inviteCompanyModerator(companyId, email, invitedByUserId) {
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    const err = new Error("Email không hợp lệ.");
    err.status = 400;
    throw err;
  }

  const company = await Company.findById(companyId);
  if (!company) {
    const err = new Error("Không tìm thấy công ty.");
    err.status = 404;
    throw err;
  }

  if (company.status === "suspended") {
    const err = new Error("Không thể mời thành viên cho công ty đang bị tạm khóa.");
    err.status = 400;
    throw err;
  }

  // Quyết định 14: email đã có tài khoản role khác thì từ chối
  const existingUser = await User.findOne({ email: cleanEmail }).select("role companyId").lean();
  if (existingUser) {
    if (existingUser.role !== "company_moderator") {
      const err = new Error("Email này đã được sử dụng cho tài khoản vai trò khác trong hệ thống. Vui lòng sử dụng email công ty khác.");
      err.status = 400;
      throw err;
    }
    if (existingUser.companyId && String(existingUser.companyId) !== String(companyId)) {
      const err = new Error("Email này đã thuộc về một công ty khác trong hệ thống.");
      err.status = 400;
      throw err;
    }
  }

  // Quyết định 7 (BR-36): mỗi công ty 1 Company Moderator. Mời lại đúng người đang giữ thì vẫn được.
  await assertNoOtherModerator(companyId, cleanEmail);
  const otherPending = await CompanyInvite.findOne({
    companyId,
    email: { $ne: cleanEmail },
    status: "pending",
    expiresAt: { $gt: new Date() },
  }).select("email expiresAt").lean();
  if (otherPending) {
    throw httpError(
      409,
      `Công ty đang có lời mời chờ nhận gửi tới ${otherPending.email}. Thu hồi lời mời đó trước khi mời người khác (mỗi công ty chỉ có 1 Company Moderator).`,
    );
  }

  // Vô hiệu hóa lời mời cũ đang pending nếu có
  await CompanyInvite.updateMany(
    { companyId, email: cleanEmail, status: "pending" },
    { $set: { status: "revoked" } }
  );

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 ngày

  const invite = await CompanyInvite.create({
    companyId,
    email: cleanEmail,
    tokenHash,
    status: "pending",
    expiresAt,
    invitedBy: invitedByUserId,
  });

  return {
    invite,
    rawToken,
    expiresAt,
  };
}

export async function verifyInviteToken(rawToken) {
  if (!rawToken || typeof rawToken !== "string") {
    const err = new Error("Mã mời không hợp lệ.");
    err.status = 400;
    throw err;
  }

  const tokenHash = hashToken(rawToken.trim());
  const invite = await CompanyInvite.findOne({
    tokenHash,
    status: "pending",
  }).populate("companyId", "name slug logo website industry status");

  if (!invite) {
    const err = new Error("Lời mời không tồn tại, đã được sử dụng hoặc đã bị thu hồi.");
    err.status = 400;
    throw err;
  }

  if (new Date() > invite.expiresAt) {
    invite.status = "expired";
    await invite.save();
    const err = new Error("Lời mời đã hết hạn sau 7 ngày. Vui lòng yêu cầu quản trị viên gửi lại lời mời.");
    err.status = 400;
    throw err;
  }

  if (invite.companyId?.status === "suspended") {
    const err = new Error("Công ty này hiện đang bị tạm khóa.");
    err.status = 403;
    throw err;
  }

  return invite;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Quyết định 7 (BR-36): công ty đã có Company Moderator đang hoạt động với email khác thì không mời / nhận thêm.
 * Tài khoản bị khóa (`isActive: false`) không tính, nên Admin đổi người bằng cách khóa tài khoản cũ trước.
 */
async function assertNoOtherModerator(companyId, email) {
  const current = await User.findOne({
    companyId,
    role: "company_moderator",
    isActive: { $ne: false },
    email: { $ne: email },
  }).select("email").lean();
  if (current) {
    throw httpError(
      409,
      `Công ty đã có Company Moderator (${current.email}). Mỗi công ty chỉ có 1 Company Moderator: khóa tài khoản này trước khi mời người khác.`,
    );
  }
}

/** Admin thu hồi lời mời đang chờ (để mời người khác hoặc gửi nhầm email). */
export async function revokeCompanyInvite(companyId, inviteId) {
  if (!mongoose.isValidObjectId(companyId) || !mongoose.isValidObjectId(inviteId)) {
    throw httpError(400, "Mã lời mời không hợp lệ.");
  }
  const invite = await CompanyInvite.findOneAndUpdate(
    { _id: inviteId, companyId, status: "pending" },
    { $set: { status: "revoked" } },
    { returnDocument: "after" },
  ).lean();
  if (!invite) {
    const exists = await CompanyInvite.exists({ _id: inviteId, companyId });
    throw httpError(exists ? 409 : 404, exists ? "Lời mời đã được nhận, đã thu hồi hoặc đã hết hạn." : "Không tìm thấy lời mời.");
  }
  return invite;
}

/**
 * Nhận lời mời: tạo (hoặc cập nhật) tài khoản `company_moderator` của công ty.
 * CO-02 (đề xuất aa): bắt buộc đồng ý điều khoản dùng rubric ẩn danh (`acceptRubricTerms === true`)
 * đúng bản hiện tại (`termsVersion`); lưu thời điểm đồng ý vào lời mời và vào công ty (lần đầu).
 */
export async function acceptInvite({ rawToken, name, password, acceptRubricTerms, termsVersion }) {
  const invite = await verifyInviteToken(rawToken);

  if (acceptRubricTerms !== true) {
    throw httpError(400, "Bạn cần đồng ý điều khoản dùng rubric ẩn danh để nhận lời mời.");
  }
  if (termsVersion !== RUBRIC_SHARING_TERMS.version) {
    throw httpError(409, "Điều khoản đã được cập nhật. Vui lòng tải lại trang và đọc bản mới.");
  }

  const cleanName = (name || "").trim();
  if (!cleanName) {
    const err = new Error("Họ và tên không được để trống.");
    err.status = 400;
    throw err;
  }

  // Trim giống loginUser (quy tắc chung ở utils/passwordRules.js).
  const cleanPassword = typeof password === "string" ? password.trim() : "";
  const pwError = passwordLengthError(cleanPassword);
  if (pwError) {
    const err = new Error(pwError);
    err.status = 400;
    throw err;
  }

  // Quyết định 14: kiểm tra lại email
  // `+authSessions`: field ẩn mặc định; không chọn thì gán rỗng bên dưới không được lưu, phiên cũ vẫn còn.
  const existingUser = await User.findOne({ email: invite.email }).select("+authSessions");
  if (existingUser && existingUser.role !== "company_moderator") {
    const err = new Error("Email này đã được dùng cho tài khoản vai trò khác.");
    err.status = 400;
    throw err;
  }
  // Lúc mời có kiểm công ty, nhưng email chưa có tài khoản lúc đó có thể đã nhận lời mời của công ty khác
  // trước khi nhận lời mời này: không cho chuyển HR sang công ty khác (công ty cũ mất HR mà không ai biết).
  if (existingUser?.companyId && String(existingUser.companyId) !== String(invite.companyId._id)) {
    throw httpError(409, "Email này đang là HR của một công ty khác trên ProInterview. Liên hệ quản trị viên nếu cần chuyển công ty.");
  }
  if (existingUser?.accountClosedAt) {
    throw httpError(409, "Tài khoản dùng email này đã đóng vĩnh viễn. Liên hệ quản trị viên để dùng email khác.");
  }

  // Quyết định 7 (BR-36): lời mời tạo trước khi có luật này, hoặc HR khác vừa nhận xong.
  await assertNoOtherModerator(invite.companyId._id, invite.email);

  let user = existingUser;
  const passwordHash = await bcrypt.hash(cleanPassword, 10);

  // Token dùng 1 lần: giành lời mời bằng một lệnh nguyên tử trước khi tạo tài khoản, để hai lần
  // bấm "nhận" cùng lúc không tạo ra hai lần nhận. Lỗi sau bước này thì trả lời mời về `pending`.
  const now = new Date();
  const claimed = await CompanyInvite.findOneAndUpdate(
    { _id: invite._id, status: "pending" },
    {
      $set: {
        status: "accepted",
        acceptedAt: now,
        rubricTermsAcceptedAt: now,
        rubricTermsVersion: RUBRIC_SHARING_TERMS.version,
      },
    },
    { returnDocument: "after" },
  );
  if (!claimed) {
    throw httpError(400, "Lời mời không tồn tại, đã được sử dụng hoặc đã bị thu hồi.");
  }

  try {
    user = await upsertCompanyModerator({ user, invite, cleanName, passwordHash });
  } catch (err) {
    await CompanyInvite.updateOne(
      { _id: invite._id, status: "accepted" },
      { $set: { status: "pending", acceptedAt: null, rubricTermsAcceptedAt: null, rubricTermsVersion: "" } },
    );
    throw err;
  }

  // Công ty giữ lần đồng ý đầu tiên; lời mời sau chỉ ghi ở CompanyInvite.
  await Company.updateOne(
    { _id: invite.companyId._id, "rubricSharingConsent.acceptedAt": null },
    {
      $set: {
        "rubricSharingConsent.acceptedAt": now,
        "rubricSharingConsent.acceptedBy": user._id,
        "rubricSharingConsent.termsVersion": RUBRIC_SHARING_TERMS.version,
      },
    },
  );

  return user;
}

async function upsertCompanyModerator({ user, invite, cleanName, passwordHash }) {
  if (!user) {
    user = await User.create({
      name: cleanName,
      email: invite.email,
      // Field mật khẩu của User là `passwordHash`; ghi `password` thì Mongoose bỏ qua im lặng
      // và HR không đăng nhập được sau khi nhận lời mời.
      passwordHash,
      role: "company_moderator",
      companyId: invite.companyId._id,
      isEmailVerified: true,
      isActive: true,
    });
  } else {
    user.name = cleanName;
    user.passwordHash = passwordHash;
    user.companyId = invite.companyId._id;
    user.role = "company_moderator";
    // Admin mời lại chính HR này: mở lại tài khoản (đã khóa để chờ mời lại) và, giống đổi mật khẩu,
    // đăng xuất mọi phiên cũ vì mật khẩu vừa được đặt mới.
    user.isActive = true;
    user.isEmailVerified = true;
    user.authSessions = [];
    user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
    user.lockUntil = null;
    user.failedLoginAttempts = 0;
    await user.save();
  }
  return user;
}
