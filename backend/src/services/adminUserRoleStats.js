import mongoose from "mongoose";
import {
  Application,
  CompanyPractice,
  Enrollment,
  JobPost,
  LearningPath,
  ModerationItem,
  SecurityLog,
} from "../models/index.js";
import { InterviewSession } from "../models/InterviewSession.js";
import { QuestionBank } from "../models/QuestionBank.js";

const DAY_MS = 86_400_000;

/**
 * Số liệu trang chi tiết người dùng của admin, theo vai trò (A-01): ứng viên xem lượt dùng, cố vấn xem
 * việc dạy và ví, HR xem tuyển dụng của công ty, moderator xem việc kiểm định, admin xem thao tác quản trị.
 * @returns {Promise<{ kind: string } & Record<string, unknown>>}
 */
export async function adminUserRoleStats(user) {
  const Booking = mongoose.model("Booking");
  const userId = user._id;

  if (user.role === "mentor") {
    const Mentor = mongoose.model("Mentor");
    const Course = mongoose.model("Course");
    const mentor = await Mentor.findOne({ userId }).select("_id stats finance").lean();
    if (!mentor) return { kind: "mentor", hasProfile: false };
    const [completedSessions, upcomingSessions, activeLearningPaths, publishedCourses, totalCourses] = await Promise.all([
      Booking.countDocuments({ mentorId: mentor._id, status: "completed" }),
      Booking.countDocuments({ mentorId: mentor._id, status: { $in: ["confirmed", "in_progress"] } }),
      LearningPath.countDocuments({ mentorId: mentor._id, status: { $in: ["active", "pending_payment"] } }),
      Course.countDocuments({ mentorId: mentor._id, status: "published" }),
      Course.countDocuments({ mentorId: mentor._id, status: { $ne: "archived" } }),
    ]);
    return {
      kind: "mentor",
      hasProfile: true,
      rating: Number(mentor.stats?.rating) || 0,
      reviewCount: Number(mentor.stats?.reviewCount) || 0,
      completedSessions,
      upcomingSessions,
      activeLearningPaths,
      publishedCourses,
      totalCourses,
      availableBalance: Number(mentor.finance?.availableBalance) || 0,
      clearingBalance: Number(mentor.finance?.clearingBalance) || 0,
      totalEarned: Number(mentor.finance?.totalEarned) || 0,
    };
  }

  if (user.role === "company_moderator") {
    const companyId = user.companyId?._id ?? user.companyId;
    if (!companyId) return { kind: "company_moderator", hasCompany: false };
    const [publishedJobs, totalJobs, applications, newApplications, activePractices] = await Promise.all([
      JobPost.countDocuments({ companyId, status: "published" }),
      JobPost.countDocuments({ companyId }),
      Application.countDocuments({ companyId, status: { $ne: "withdrawn" } }),
      Application.countDocuments({ companyId, status: "submitted" }),
      CompanyPractice.countDocuments({ companyId, status: "active" }),
    ]);
    return { kind: "company_moderator", hasCompany: true, publishedJobs, totalJobs, applications, newApplications, activePractices };
  }

  if (user.role === "moderator") {
    const [inReview, resolvedItems, finalizedSessions, reviewedQuestions] = await Promise.all([
      ModerationItem.countDocuments({ assignee: userId, status: "in_review" }),
      ModerationItem.countDocuments({ "resolution.by": userId }),
      InterviewSession.countDocuments({ "finalEvaluation.reviewedBy": { $in: [userId, String(userId)] } }),
      QuestionBank.countDocuments({ reviewedBy: userId }),
    ]);
    return { kind: "moderator", inReview, resolvedItems, finalizedSessions, reviewedQuestions };
  }

  if (user.role === "admin") {
    const since = new Date(Date.now() - 30 * DAY_MS);
    const [actions30d, failed30d, last] = await Promise.all([
      SecurityLog.countDocuments({ userId, type: "admin_action", createdAt: { $gte: since } }),
      SecurityLog.countDocuments({ userId, type: "admin_action", createdAt: { $gte: since }, "details.success": false }),
      SecurityLog.findOne({ userId, type: "admin_action" }).sort({ createdAt: -1 }).select("createdAt").lean(),
    ]);
    return { kind: "admin", actions30d, failed30d, lastActionAt: last?.createdAt ?? null };
  }

  const [bookingsCount, enrollmentsCount, activeLearningPaths, applications] = await Promise.all([
    Booking.countDocuments({ userId }),
    Enrollment.countDocuments({ userId }),
    LearningPath.countDocuments({ candidateId: userId, status: { $in: ["active", "pending_payment"] } }),
    Application.countDocuments({ candidateId: userId, status: { $ne: "withdrawn" } }),
  ]);
  return { kind: "customer", bookingsCount, enrollmentsCount, activeLearningPaths, applications };
}
