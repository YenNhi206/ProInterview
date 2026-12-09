/**
 * IV-08: video avatar chỉ render cho câu của chính buổi phỏng vấn (theo `sessionId` + chỉ số câu), không nhận
 * chữ tự do từ client: tránh dùng endpoint render video để đọc nội dung bất kỳ bằng credit của hệ thống.
 * Video chỉ chứa chữ câu hỏi (cache dùng chung giữa các buổi); lời dẫn chuyển phần phát riêng.
 */
import mongoose from "mongoose";
import { InterviewSession } from "../models/InterviewSession.js";

export const MAX_PREGEN_QUESTIONS = 15;

/**
 * Chữ câu hỏi được yêu cầu của buổi `in_progress` thuộc ứng viên.
 * @returns {Promise<{ ok: true, texts: string[], questionIndexes: number[] } | { ok: false, status: number, error: string }>}
 */
export async function sessionPregenTexts({ userId, sessionId, questionIndexes }) {
  if (!sessionId || !mongoose.isValidObjectId(sessionId)) {
    return { ok: false, status: 400, error: "Thiếu hoặc sai mã phiên phỏng vấn (sessionId)." };
  }
  const session = await InterviewSession.findOne({ _id: sessionId, userId, status: "in_progress" }).select("questions").lean();
  if (!session) return { ok: false, status: 404, error: "Phiên phỏng vấn không tồn tại hoặc đã kết thúc." };
  const all = session.questions ?? [];
  let indexes;
  if (questionIndexes === undefined) {
    indexes = all.map((_, i) => i);
  } else {
    if (!Array.isArray(questionIndexes) || questionIndexes.some((i) => !Number.isInteger(i) || i < 0 || i >= all.length)) {
      return { ok: false, status: 400, error: "Chỉ số câu hỏi không hợp lệ." };
    }
    indexes = [...new Set(questionIndexes)];
  }
  if (!indexes.length) return { ok: false, status: 400, error: "Phiên chưa có câu hỏi để tạo video." };
  if (indexes.length > MAX_PREGEN_QUESTIONS) {
    return { ok: false, status: 400, error: `Tối đa ${MAX_PREGEN_QUESTIONS} câu hỏi mỗi request.` };
  }
  return { ok: true, questionIndexes: indexes, texts: indexes.map((i) => all[i].question) };
}
