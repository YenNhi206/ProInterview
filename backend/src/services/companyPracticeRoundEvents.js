/**
 * Lịch sử vòng luyện công ty: ghi mọi mốc có thể dẫn tới tranh chấp (ai, vai trò gì, lúc nào, chi tiết),
 * lưu ngay trên `CompanyPracticeRound.events` (tối đa ROUND_EVENT_LIMIT mục mới nhất).
 *
 * Khác nhật ký thao tác (`adminAuditLog`, chỉ ghi người nội bộ / đối tác thay đổi dữ liệu): ở đây có cả việc của
 * ứng viên và việc vào phòng (GET), và code dùng nó để chặn ghi vắng sai (`joinedCurrentSlot`).
 * Ghi lỗi thì chỉ log, không làm hỏng luồng chính.
 */
import { CompanyPracticeRound } from "../models/CompanyPracticeRound.js";
import { User } from "../models/User.js";
import { logger } from "../config/logger.js";

export const ROUND_EVENT_LIMIT = 300;

/** Nhãn tiếng Việt cho từng loại (FE dùng bản sao ở `utils/practice/practiceView.js`). */
export const ROUND_EVENT_LABEL = {
  proposed: "HR xếp lịch",
  rescheduled: "HR đổi lịch",
  moved: "HR dời lịch đã chốt",
  confirmed: "Ứng viên xác nhận tham gia",
  declined: "Ứng viên báo không tham gia",
  unanswered: "Ứng viên không trả lời trước giờ hẹn (vòng bị huỷ, không hoàn tiền)",
  unanswered_reopened: "Ứng viên không trả lời lịch xếp sát giờ (dưới 24 giờ): vòng chờ HR xếp lại",
  reminder_sent: "Hệ thống gửi nhắc lịch",
  guest_link_issued: "HR tạo link khách",
  joined: "Vào phòng",
  outcome_recorded: "HR ghi kết quả",
  company_no_show: "Ghi công ty vắng",
  candidate_no_show: "HR ghi ứng viên vắng",
  flagged: "Quá 48 giờ chưa có kết quả (gắn cờ)",
  admin_cancel_round: "Admin huỷ vòng, hoàn tiền",
  practice_cancelled: "Gói bị huỷ",
};

export async function actorNameOf(userId) {
  if (!userId) return "";
  const u = await User.findById(userId).select("name").lean().catch(() => null);
  return u?.name || "";
}

/**
 * @param {unknown} roundId
 * @param {{ type: keyof typeof ROUND_EVENT_LABEL, actorRole: "candidate"|"company"|"guest"|"admin"|"system",
 *   actorId?: unknown, actorName?: string, date?: string, timeSlot?: string, detail?: string, at?: Date }} event
 */
export async function logRoundEvent(roundId, event) {
  const entry = {
    type: event.type,
    at: event.at ?? new Date(),
    actorRole: event.actorRole,
    actorId: event.actorId ?? null,
    actorName: String(event.actorName || "").slice(0, 120),
    date: event.date || "",
    timeSlot: event.timeSlot || "",
    detail: String(event.detail || "").slice(0, 1000),
  };
  try {
    await CompanyPracticeRound.updateOne({ _id: roundId }, { $push: { events: { $each: [entry], $slice: -ROUND_EVENT_LIMIT } } });
  } catch (err) {
    logger.warn("company_practice_round_event_failed", { roundId: String(roundId), type: event.type, error: err?.message });
  }
}

/** Ghi cùng một sự kiện cho nhiều vòng (huỷ gói). */
export async function logRoundsEvent(filter, event) {
  try {
    await CompanyPracticeRound.updateMany(filter, {
      $push: { events: { $each: [{ ...event, at: event.at ?? new Date(), date: "", timeSlot: "", detail: String(event.detail || "").slice(0, 1000) }], $slice: -ROUND_EVENT_LIMIT } },
    });
  } catch (err) {
    logger.warn("company_practice_round_event_failed", { type: event.type, error: err?.message });
  }
}

/** Lần đầu một trong các vai `roles` vào phòng cho đúng giờ hẹn hiện tại của vòng (bỏ các lần vào của lịch cũ). */
export function joinedCurrentSlot(round, roles) {
  return (round?.events ?? []).find(
    (e) => e.type === "joined" && roles.includes(e.actorRole) && e.date === round.date && e.timeSlot === round.timeSlot,
  ) ?? null;
}

/** "09:02 04/12/2026" theo giờ Việt Nam. */
export function formatEventTime(at) {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  const vn = new Date(d.getTime() + 7 * 3_600_000);
  return `${p(vn.getUTCHours())}:${p(vn.getUTCMinutes())} ${p(vn.getUTCDate())}/${p(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()}`;
}

/** Bản gửi ra FE (không lộ id người thao tác). */
export function roundEventDTO(e) {
  return {
    type: e.type,
    label: ROUND_EVENT_LABEL[e.type] ?? e.type,
    at: e.at,
    actorRole: e.actorRole,
    actorName: e.actorName || "",
    date: e.date || "",
    timeSlot: e.timeSlot || "",
    detail: e.detail || "",
  };
}
