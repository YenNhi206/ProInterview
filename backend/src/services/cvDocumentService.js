import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CVDocument } from "../models/CVDocument.js";
import { CompanyPractice } from "../models/CompanyPractice.js";
import { CandidateProfile } from "../models/CandidateProfile.js";
import { cvVaultFileUrl } from "../utils/cloudinaryRawFile.js";
import { validateCvFile } from "./cvValidator.js";
import { httpError, publicHttpError } from "../utils/apiErrors.js";
import { uploadToCloudinary } from "../utils/cloudinaryUpload.js";
import { isProduction } from "../utils/prodGuard.js";
import { logger } from "../config/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_ROOT = path.resolve(__dirname, "../../public/uploads");

/** Đảm bảo thư mục uploads tồn tại */
async function ensureUploadDir() {
  try {
    await fs.mkdir(UPLOAD_ROOT, { recursive: true });
  } catch {}
}

/**
 * Đưa file CV lên Cloudinary, lỗi thì thử lại một lần. Trả "" khi nơi gọi được ghi đĩa (chỉ dev).
 * Production không ghi đĩa: ổ đĩa Render bị xóa mỗi lần deploy, CV báo "đã lưu" rồi mất, công ty mở đơn ứng tuyển
 * không thấy. Thà báo lỗi để người dùng tải lại.
 */
async function saveCvToCloudinary(buffer, publicId, userId) {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const cdn = await uploadToCloudinary(buffer, {
        folder: "prointerview/cv",
        resource_type: "raw",
        public_id: publicId,
        use_filename: false,
        overwrite: false,
      });
      if (cdn?.url) return cdn.url;
      if (isProduction()) logger.error("cv_upload_cloudinary_not_configured", { userId: String(userId) });
      break;
    } catch (err) {
      logger.error("cv_upload_cloudinary_failed", { userId: String(userId), attempt, error: err?.message });
    }
  }
  if (isProduction()) throw publicHttpError(503, "Chưa lưu được tệp CV, vui lòng thử lại sau ít phút.");
  return "";
}

function formatCvResponse(doc) {
  if (!doc) return null;
  const raw = doc.toObject ? doc.toObject() : doc;
  return {
    ...raw,
    id: String(raw._id),
    fileUrl: raw.fileUrl ? cvVaultFileUrl(raw.fileUrl) : "",
    rawUrl: raw.fileUrl || "",
  };
}

/**
 * PR-02: Lấy danh sách kho CV của user
 */
export async function listUserCvs(userId) {
  if (!userId) throw httpError(401, "Yêu cầu đăng nhập.");

  const docs = await CVDocument.find({ userId })
    .sort({ isDefault: -1, updatedAt: -1 })
    .lean();

  return docs.map(formatCvResponse);
}

/**
 * PR-02: Lấy chi tiết một CV
 */
export async function getCvById(userId, cvId) {
  if (!userId) throw httpError(401, "Yêu cầu đăng nhập.");
  if (!cvId) throw httpError(400, "Thiếu mã CV.");

  const cv = await CVDocument.findOne({ _id: cvId, userId });
  if (!cv) throw httpError(404, "Không tìm thấy CV hoặc bạn không có quyền truy cập.");

  return formatCvResponse(cv);
}

/**
 * PR-02 & PR-04: Tạo CV mới (tải file lên hoặc tạo từ mẫu)
 */
export async function createCv(userId, data = {}, file = null) {
  if (!userId) throw httpError(401, "Yêu cầu đăng nhập.");

  // `fileUrl` / `fileKey` chỉ lấy từ tệp server vừa lưu, không lấy từ body: link do client gửi thì best-fit
  // tải link đó từ server (SSRF), và công ty mở "CV" của đơn ứng tuyển ra trang bất kỳ.
  let fileUrl = "";
  let fileName = data.fileName || "cv.pdf";
  let fileSize = Number(data.fileSize) || 0;
  let mimeType = data.mimeType || "application/pdf";
  let fileKey = "";

  // Nếu có upload tệp vật lý qua Multer
  if (file) {
    validateCvFile({
      originalname: file.originalname,
      mimetype: file.mimetype,
      buffer: file.buffer,
      size: file.size,
    });

    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueKey = `cv_${Date.now()}_${safeName}`;

    const cdnUrl = file.buffer ? await saveCvToCloudinary(file.buffer, uniqueKey, userId) : "";
    if (cdnUrl) {
      fileUrl = cdnUrl;
    } else {
      await ensureUploadDir();
      if (file.buffer) await fs.writeFile(path.join(UPLOAD_ROOT, uniqueKey), file.buffer);
      fileUrl = `/uploads/${uniqueKey}`;
    }

    fileName = file.originalname;
    fileKey = uniqueKey;
    fileSize = file.size || (file.buffer ? file.buffer.length : 0);
    mimeType = file.mimetype || "application/pdf";
  }

  const existingCount = await CVDocument.countDocuments({ userId });
  const shouldBeDefault = Boolean(data.isDefault) || existingCount === 0;

  if (shouldBeDefault) {
    await CVDocument.updateMany({ userId }, { $set: { isDefault: false } });
  }

  const title = (data.title || "").trim() || `CV ${existingCount + 1}`;

  const cv = await CVDocument.create({
    userId,
    title,
    targetRole: (data.targetRole || "").trim(),
    fileName,
    fileUrl,
    fileKey,
    fileSize,
    mimeType,
    content: data.content || {},
    skills: Array.isArray(data.skills) ? data.skills : [],
    version: 1,
    isDefault: shouldBeDefault,
    isValidCv: true,
  });

  if (shouldBeDefault) {
    await CandidateProfile.updateOne({ userId }, { defaultCvId: cv._id });
  }

  return formatCvResponse(cv);
}

/**
 * PR-02: Cập nhật thông tin và nội dung CV (tăng version nếu sửa nội dung)
 */
export async function updateCv(userId, cvId, updateData) {
  if (!userId) throw httpError(401, "Yêu cầu đăng nhập.");
  if (!cvId) throw httpError(400, "Thiếu mã CV.");

  const cv = await CVDocument.findOne({ _id: cvId, userId });
  if (!cv) throw httpError(404, "Không tìm thấy CV.");

  const { title, targetRole, content, skills, isDefault } = updateData;

  if (title !== undefined) cv.title = String(title).trim();
  if (targetRole !== undefined) cv.targetRole = String(targetRole).trim();

  if (content !== undefined) {
    cv.content = content;
    cv.version = (cv.version || 1) + 1; // Tăng version khi cập nhật nội dung
  }

  if (Array.isArray(skills)) {
    cv.skills = skills;
  }

  if (isDefault === true && !cv.isDefault) {
    await CVDocument.updateMany({ userId }, { $set: { isDefault: false } });
    cv.isDefault = true;
    await CandidateProfile.updateOne({ userId }, { defaultCvId: cv._id });
  }

  await cv.save();
  return formatCvResponse(cv);
}

/**
 * PR-02: Nhân bản (duplicate) một CV
 */
export async function duplicateCv(userId, cvId) {
  if (!userId) throw httpError(401, "Yêu cầu đăng nhập.");
  if (!cvId) throw httpError(400, "Thiếu mã CV.");

  const sourceCv = await CVDocument.findOne({ _id: cvId, userId });
  if (!sourceCv) throw httpError(404, "Không tìm thấy CV gốc để nhân bản.");

  const cloneTitle = `[Bản sao] ${sourceCv.title}`.slice(0, 100);

  const clonedCv = await CVDocument.create({
    userId,
    title: cloneTitle,
    targetRole: sourceCv.targetRole,
    fileName: sourceCv.fileName,
    fileUrl: sourceCv.fileUrl,
    fileKey: sourceCv.fileKey,
    fileSize: sourceCv.fileSize,
    mimeType: sourceCv.mimeType,
    content: sourceCv.content,
    skills: sourceCv.skills,
    version: 1,
    parentCvId: sourceCv._id,
    isDefault: false, // Bản sao không bao giờ làm mặc định ngay
    isValidCv: sourceCv.isValidCv,
  });

  return formatCvResponse(clonedCv);
}

/**
 * PR-02: Đặt CV làm mặc định (bảo đảm đúng 1 CV mặc định)
 */
export async function setDefaultCv(userId, cvId) {
  if (!userId) throw httpError(401, "Yêu cầu đăng nhập.");
  if (!cvId) throw httpError(400, "Thiếu mã CV.");

  const cv = await CVDocument.findOne({ _id: cvId, userId });
  if (!cv) throw httpError(404, "Không tìm thấy CV.");

  // Đặt tất cả CV khác thành false
  await CVDocument.updateMany({ userId }, { $set: { isDefault: false } });

  cv.isDefault = true;
  await cv.save();

  // Cập nhật defaultCvId trong CandidateProfile
  await CandidateProfile.updateOne({ userId }, { defaultCvId: cv._id });

  return formatCvResponse(cv);
}

/**
 * PR-02: Xóa một CV (nếu xóa CV mặc định thì tự động chọn CV mới nhất còn lại làm mặc định)
 */
export async function deleteCv(userId, cvId) {
  if (!userId) throw httpError(401, "Yêu cầu đăng nhập.");
  if (!cvId) throw httpError(400, "Thiếu mã CV.");

  const cv = await CVDocument.findOne({ _id: cvId, userId });
  if (!cv) throw httpError(404, "Không tìm thấy CV.");

  // Gói luyện đọc CV theo `cvId`: chụp lại trước khi xóa, nếu không công ty mất CV ứng viên đã đồng ý chia sẻ khi mua.
  // (Đơn ứng tuyển đã có `snapshot` riêng từ lúc nộp.) Không xóa tệp trên Cloudinary vì hai nơi này còn dùng.
  await CompanyPractice.updateMany(
    { candidateId: userId, cvId: cv._id, status: { $ne: "cancelled" } },
    { $set: { cvSnapshot: {
      title: cv.title, targetRole: cv.targetRole, fileName: cv.fileName, fileUrl: cv.fileUrl,
      skills: cv.skills, content: cv.toObject().content ?? null,
    } } },
  );

  const wasDefault = Boolean(cv.isDefault);
  await CVDocument.deleteOne({ _id: cv._id });

  if (wasDefault) {
    const nextDefault = await CVDocument.findOne({ userId }).sort({ updatedAt: -1 });
    if (nextDefault) {
      nextDefault.isDefault = true;
      await nextDefault.save();
      await CandidateProfile.updateOne({ userId }, { defaultCvId: nextDefault._id });
    } else {
      await CandidateProfile.updateOne({ userId }, { defaultCvId: null });
    }
  }

  return { success: true, message: "Đã xóa CV thành công." };
}
