/**
 * Tab «Cần xử lý» ở /admin/learning-path-payments (`GET /api/admin/learning-paths/attention`): lộ trình đang học
 * cần Admin quyết định.
 *   - `cancel_request`: mentee xin dừng lộ trình (`requestCancelByCandidate`) → hủy (LP-15) hoặc từ chối.
 *   - `supplementary_dispute`: mentee khiếu nại buổi bổ sung chưa xử lý → miễn phí hoặc giữ (`resolveSupplementaryDispute`).
 *   - `mentor_stalled`: đã báo Admin vì mentor không ghi kết quả / không đề xuất buổi bổ sung (`learningPathFollowUpService`).
 */
import { LearningPath } from "../models/LearningPath.js";
import { LearningPathSession } from "../models/LearningPathSession.js";
import { Mentor } from "../models/Mentor.js";
import { Report } from "../models/Report.js";
import { User } from "../models/User.js";
import { findSessionsWaitingForMentor } from "./learningPathFollowUpService.js";

const sessionDTO = (s) => (s
  ? { id: String(s._id), order: s.order, attempt: s.attempt, title: s.title, shareAmount: s.shareAmount, status: s.status }
  : null);

/** Lý do mentee ghi trong mô tả Report khiếu nại (`... Lý do: <text>`). */
function disputeReasonOf(report) {
  const text = String(report?.description || "");
  const i = text.indexOf("Lý do: ");
  return i >= 0 ? text.slice(i + "Lý do: ".length) : text;
}

export async function listLearningPathAttention() {
  const [requestPaths, disputes, waiting] = await Promise.all([
    LearningPath.find({ status: "active", "cancelRequest.requestedAt": { $ne: null }, "cancelRequest.rejectedAt": null })
      .select("candidateId mentorId totalAmount cancelRequest").lean(),
    LearningPathSession.find({ status: "pending_payment", disputeReportId: { $ne: null }, disputeResolution: "" }).lean(),
    findSessionsWaitingForMentor(),
  ]);
  const stalled = waiting.filter((w) => w.session.adminEscalatedAt || w.maxedOut);

  const disputePaths = disputes.length
    ? await LearningPath.find({ _id: { $in: disputes.map((s) => s.pathId) }, status: "active" }).select("candidateId mentorId totalAmount").lean()
    : [];
  const pathById = new Map([...requestPaths, ...disputePaths, ...stalled.map((w) => w.path)].map((p) => [String(p._id), p]));
  const reports = disputes.length
    ? await Report.find({ _id: { $in: disputes.map((s) => s.disputeReportId) } }).select("description createdAt").lean()
    : [];
  const reportById = new Map(reports.map((r) => [String(r._id), r]));

  const paths = [...pathById.values()];
  const [users, mentors] = await Promise.all([
    User.find({ _id: { $in: paths.map((p) => p.candidateId) } }).select("name email").lean(),
    Mentor.find({ _id: { $in: paths.map((p) => p.mentorId) } }).select("name publicId").lean(),
  ]);
  const userById = new Map(users.map((u) => [String(u._id), u]));
  const mentorById = new Map(mentors.map((m) => [String(m._id), m]));
  const base = (path) => {
    const u = userById.get(String(path.candidateId));
    const m = mentorById.get(String(path.mentorId));
    return {
      learningPathId: String(path._id),
      totalAmount: path.totalAmount,
      candidate: u ? { name: u.name || "", email: u.email || "" } : null,
      mentor: m ? { name: m.name || "", publicId: m.publicId || "" } : null,
    };
  };

  const items = [];
  for (const path of requestPaths) {
    items.push({ ...base(path), kind: "cancel_request", since: path.cancelRequest.requestedAt, reason: path.cancelRequest.reason || "", session: null });
  }
  for (const s of disputes) {
    const path = pathById.get(String(s.pathId));
    if (!path) continue;
    const report = reportById.get(String(s.disputeReportId));
    items.push({ ...base(path), kind: "supplementary_dispute", since: report?.createdAt ?? s.proposedAt ?? s.updatedAt, reason: disputeReasonOf(report), session: sessionDTO(s) });
  }
  for (const w of stalled) {
    items.push({
      ...base(w.path),
      kind: "mentor_stalled",
      since: w.since,
      reason: w.kind === "outcome"
        ? "Mentor chưa ghi kết quả buổi đã dạy."
        : w.maxedOut ? "Đã hết lượt buổi bổ sung mà vẫn chưa đạt." : "Mentor chưa đề xuất buổi bổ sung.",
      session: sessionDTO(w.session),
    });
  }
  items.sort((a, b) => new Date(a.since).getTime() - new Date(b.since).getTime());
  return items;
}
