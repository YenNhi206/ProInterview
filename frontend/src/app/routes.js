import { createBrowserRouter, redirect } from "react-router";
import { RootScroll } from "./components/layout/RootScroll.jsx";
import { AppLayout } from "./components/layout/AppLayout";
import { Home } from "./pages/home/Home";
import { Login } from "./pages/auth/Login";
import { Register } from "./pages/auth/Register";
import { ForgotPassword } from "./pages/auth/ForgotPassword";
import { ResetPassword } from "./pages/auth/ResetPassword";
import { VerifyEmail } from "./pages/auth/VerifyEmail";
import { Checkout } from "./pages/booking/Checkout";
import { getUser } from "./utils/auth/auth.js";
import { CVAnalysisHub } from "./pages/cv/CVAnalysisHub";
import { CVAnalysis } from "./pages/cv/CVAnalysis";
import { CVAnalysisResult } from "./pages/cv/CVAnalysisResult";
import { CVAnalysisHistoryHub } from "./pages/cv/CVAnalysisHistoryHub";
import { Interview } from "./pages/interview/Interview";
import { AIGenderSelection } from "./pages/interview/__archived__/AIGenderSelection";
import InterviewRoom from "./pages/interview/InterviewRoom";
import { InterviewFeedback } from "./pages/interview/InterviewFeedback";
import { InterviewTrial } from "./pages/interview/InterviewTrial";
import { InterviewTrialDone } from "./pages/interview/InterviewTrialDone";
import { MentorshipRequests } from "./pages/mentorship/MentorshipRequests";
import { LearningPaths } from "./pages/learningPaths/LearningPaths";
import { LearningPathDetail } from "./pages/learningPaths/LearningPathDetail";
import { CvVault } from "./pages/cv/CvVault";
import { CvEditor } from "./pages/cv/CvEditor";
import { Mentors } from "./pages/mentors/Mentors";
import { MentorProfile } from "./pages/mentors/MentorProfile";
import { Booking } from "./pages/booking/Booking";
import { SessionDetail } from "./pages/booking/SessionDetail";
import { MyBookings } from "./pages/booking/MyBookings";
import { Profile } from "./pages/account/Profile";
import { Dashboard } from "./pages/account/Dashboard";
import { Settings } from "./pages/account/Settings";
import { PaymentReturn } from "./pages/payment/PaymentReturn";
import { SuccessPage } from "./pages/payment/SuccessPage";
import { FailurePage } from "./pages/payment/FailurePage";
import { AvatarDemo } from "./pages/interview/AvatarDemo";
import { MentorReview } from "./pages/booking/MentorReview";
import { MentorDashboard } from "./pages/mentor/MentorDashboard";
import { MentorSchedule } from "./pages/mentor/MentorSchedule";
import { MentorAnalytics } from "./pages/mentor/MentorAnalytics";
import { MentorMeetingDetail } from "./pages/mentor/MentorMeetingDetail";
import { MentorReviews } from "./pages/mentor/MentorReviews";
import { MeetingRoom } from "./pages/mentor/MeetingRoom";
import { MentorFinance } from "./pages/mentor/MentorFinance";
import { Courses } from "./pages/courses/Courses";
import { Cart } from "./pages/courses/Cart.jsx";
import { CourseDetail } from "./pages/courses/CourseDetail";
import { CourseLearning } from "./pages/courses/CourseLearning";
import { MyCourses } from "./pages/courses/MyCourses";
import { MentorCourseManagement } from "./pages/mentor/MentorCourseManagement";
import { MentorCourseEdit } from "./pages/mentor/MentorCourseEdit";
import { MentorArea } from "./pages/mentor/MentorArea";
import { MentorSessionFeedback } from "./pages/mentor/MentorSessionFeedback";
import { MentorLearningPaths } from "./pages/mentor/MentorLearningPaths";
import { MentorLearningPathEditor } from "./pages/mentor/MentorLearningPathEditor";
import { Pricing } from "./pages/home/Pricing";
import { Terms } from "./pages/home/Terms";
import { Privacy } from "./pages/home/Privacy";
import { About } from "./pages/home/About";
import { Blog } from "./pages/home/Blog";
import { AdminLayout } from "./pages/admin/AdminLayout.jsx";
import { adminLoader } from "./pages/admin/adminLoader.js";
import { AdminDashboard } from "./pages/admin/AdminDashboard.jsx";
import { AdminMentors } from "./pages/admin/AdminMentors.jsx";
import { PaymentHistory } from "./pages/account/PaymentHistory.jsx";
import { AdminAuditLog } from "./pages/admin/AdminAuditLog.jsx";
import { AdminFinanceOperations } from "./pages/admin/AdminFinanceOperations.jsx";
import { AdminUsers } from "./pages/admin/AdminUsers.jsx";
import { AdminBookings } from "./pages/admin/AdminBookings.jsx";
import { AdminCoursePayments } from "./pages/admin/AdminCoursePayments.jsx";
import { AdminSubscriptionPayments } from "./pages/admin/AdminSubscriptionPayments.jsx";
import { AdminLearningPathPayments } from "./pages/admin/AdminLearningPathPayments.jsx";
import { AdminCompanyPractices } from "./pages/admin/AdminCompanyPractices.jsx";
import { AdminMentorsPending } from "./pages/admin/AdminMentorsPending.jsx";
import { ProtectedOutlet } from "./components/auth/ProtectedOutlet.jsx";
import { requireAuthLoader, requireCustomerAuthLoader } from "./utils/auth/requireAuthLoader.js";
import {
  AdminUserDetail,
  AdminTransactions,
  AdminPayouts,
  AdminSystemSettings,
} from "./pages/admin/AdminPlaceholders.jsx";
import { AdminContentCourses } from "./pages/admin/AdminContentCourses.jsx";
import { AdminAnalytics } from "./pages/admin/AdminAnalytics.jsx";
import { AdminReviews } from "./pages/admin/AdminReviews.jsx";
import { AdminSupport } from "./pages/admin/AdminSupport.jsx";
import { AdminMentorDetail } from "./pages/admin/AdminMentorDetail.jsx";
import { AdminBookingDetail } from "./pages/admin/AdminBookingDetail.jsx";
import { AdminBookingCheckIns } from "./pages/admin/AdminBookingCheckIns.jsx";
import { ModeratorLayout } from "./pages/moderator/ModeratorLayout.jsx";
import { ModeratorQuestions } from "./pages/moderator/ModeratorQuestions.jsx";
import { ModeratorInterviewScripts } from "./pages/moderator/ModeratorInterviewScripts.jsx";
import { ModeratorSessionReviews } from "./pages/moderator/ModeratorSessionReviews.jsx";
import { ModeratorSessionReview } from "./pages/moderator/ModeratorSessionReview.jsx";
import { ModeratorQueue } from "./pages/moderator/ModeratorQueue.jsx";
import { ModeratorQueueItem } from "./pages/moderator/ModeratorQueueItem.jsx";
import { ModeratorQuality } from "./pages/moderator/ModeratorQuality.jsx";
import { ModeratorRubrics } from "./pages/moderator/ModeratorRubrics.jsx";
import { ModeratorCompanyQuestions } from "./pages/moderator/ModeratorCompanyQuestions.jsx";
import { ModeratorJobReports } from "./pages/moderator/ModeratorJobReports.jsx";
import { ModeratorAiImprovements } from "./pages/moderator/ModeratorAiImprovements.jsx";
import { ModeratorAiControl } from "./pages/moderator/ModeratorAiControl.jsx";
import { ModeratorAiTrainingData } from "./pages/moderator/ModeratorAiTrainingData.jsx";
import { AdminCompanies } from "./pages/admin/AdminCompanies.jsx";
import { CompanyInviteAccept } from "./pages/auth/CompanyInviteAccept.jsx";
import { CompanyLayout } from "./pages/company/CompanyLayout.jsx";
import { CompanyDashboard } from "./pages/company/CompanyDashboard.jsx";
import { CompanyQuestions } from "./pages/company/CompanyQuestions.jsx";
import { CompanyRubrics } from "./pages/company/CompanyRubrics.jsx";
import { CompanyApplications, CompanyApplicationDetail } from "./pages/company/CompanyApplications.jsx";
import { CompanyJobs } from "./pages/company/CompanyJobs.jsx";
import { CompanyPracticeProgram } from "./pages/company/CompanyPracticeProgram.jsx";
import { CompanyPractices, CompanyPracticeDetail } from "./pages/company/CompanyPractices.jsx";
import { CompanyPracticeFinance } from "./pages/company/CompanyPracticeFinance.jsx";
import { COMPANY_ROLES } from "./components/layout/CompanyWorkspaceNav.jsx";
import { createRoleLoader } from "./utils/auth/roleLoader.js";

const moderatorLoader = createRoleLoader("moderator", "/moderator");
const companyLoader = createRoleLoader(COMPANY_ROLES, "/company");

/** Đã đăng nhập mentor/admin/moderator/company_moderator → hub riêng, không xem landing customer. */
function roleHomeLoader() {
  const user = getUser();
  if (user?.role === "mentor") throw redirect("/mentor/dashboard");
  if (user?.role === "admin") throw redirect("/admin");
  if (user?.role === "moderator") throw redirect("/moderator");
  if (COMPANY_ROLES.includes(user?.role)) throw redirect("/company");
  return null;
}

import { Jobs } from "./pages/jobs/Jobs.jsx";
import { JobDetail } from "./pages/jobs/JobDetail.jsx";
import { MyApplications } from "./pages/jobs/MyApplications.jsx";
import { MyPractices } from "./pages/practice/MyPractices.jsx";
import { PracticeDetail } from "./pages/practice/PracticeDetail.jsx";
import { PracticeMeetingCandidate, PracticeMeetingCompany, PracticeMeetingGuest } from "./pages/practice/PracticeMeeting.jsx";
import { CvBestFit } from "./pages/cv/CvBestFit.jsx";
export const router = createBrowserRouter([
  {
    // Đổi trang thì lên đầu trang (mọi khu: ứng viên, mentor, admin, moderator, công ty, trang toàn màn hình);
    // bấm Quay lại thì về đúng chỗ đang xem.
    Component: RootScroll,
    children: [
    {
      path: "/",
      Component: AppLayout,
      children: [
        { index: true, loader: roleHomeLoader, Component: Home },
        { path: "mentors", Component: Mentors },
        { path: "mentors/:id", Component: MentorProfile },
        { path: "courses", Component: Courses },
        { path: "jobs", Component: Jobs },
        { path: "jobs/:id", Component: JobDetail },
        { path: "courses/:id", Component: CourseDetail },
        { path: "pricing", Component: Pricing },
        { path: "about", Component: About },
        { path: "achievements", loader: () => redirect("/") },
        { path: "achievements/:id", loader: () => redirect("/") },
        { path: "blog", Component: Blog },
        { path: "terms", Component: Terms },
        { path: "privacy", Component: Privacy },
        { path: "cv-analysis", Component: CVAnalysisHub },
        { path: "cv-analysis/jd/history", Component: CVAnalysisHistoryHub },
        { path: "cv-analysis/jd/result/:analysisId", Component: CVAnalysisResult },
        { path: "cv-analysis/jd/result", Component: CVAnalysisResult },
        { path: "cv-analysis/jd", Component: CVAnalysis },
        { path: "cv-analysis/field/history", Component: CVAnalysisHistoryHub },
        { path: "cv-analysis/field/result/:analysisId", Component: CVAnalysisResult },
        { path: "cv-analysis/field/result", Component: CVAnalysisResult },
        { path: "cv-analysis/field", Component: CVAnalysis },
        { path: "cv-analysis/history", Component: CVAnalysisHistoryHub },
        { path: "interview", Component: Interview },
        { path: "interview/gender", loader: requireCustomerAuthLoader, Component: AIGenderSelection },
        { path: "interview/room", loader: requireCustomerAuthLoader, Component: InterviewRoom },
        { path: "interview/feedback", loader: requireCustomerAuthLoader, Component: InterviewFeedback },
        { path: "interview/trial", loader: requireCustomerAuthLoader, Component: InterviewTrial },
        { path: "interview/trial/done", loader: requireCustomerAuthLoader, Component: InterviewTrialDone },
        {
          loader: requireAuthLoader,
          Component: ProtectedOutlet,
          children: [
            {
              path: "dashboard",
              loader: () => {
                const user = getUser();
                if (user?.role === "admin") throw redirect("/admin");
                if (user?.role === "mentor") throw redirect("/mentor/dashboard");
                if (user?.role === "company_moderator") throw redirect("/company");
                return null;
              },
              Component: Dashboard,
            },
            { path: "my-bookings", Component: MyBookings },
            { path: "mentor-requests", loader: requireCustomerAuthLoader, Component: MentorshipRequests },
            { path: "mentor-requests/:requestId", loader: requireCustomerAuthLoader, Component: MentorshipRequests },
            // LP-18: lộ trình mentor đã gửi cho ứng viên (chi tiết /learning-paths/:id ở LP-19).
            { path: "learning-paths", loader: requireCustomerAuthLoader, Component: LearningPaths },
            // LP-19: chi tiết lộ trình — chấp nhận / yêu cầu sửa, thanh toán, đặt lịch từng buổi, xem kết quả.
            { path: "learning-paths/:id", loader: requireCustomerAuthLoader, Component: LearningPathDetail },
            // PR-11: kho CV (tải lên, nhân bản, đặt mặc định, xóa).
            { path: "cvs", loader: requireCustomerAuthLoader, Component: CvVault },
            { path: "my-applications", loader: requireCustomerAuthLoader, Component: MyApplications },
            // CP-13b: gói luyện quy trình phỏng vấn công ty (đơn V4, C-11).
            { path: "company-practices", loader: requireCustomerAuthLoader, Component: MyPractices },
            { path: "company-practices/:id", loader: requireCustomerAuthLoader, Component: PracticeDetail },
            { path: "cv-analysis/best-fit", loader: requireCustomerAuthLoader, Component: CvBestFit },
            { path: "cvs/:id/edit", loader: requireCustomerAuthLoader, Component: CvEditor },
            { path: "my-courses", Component: MyCourses },
            { path: "payment-history", loader: requireAuthLoader, Component: PaymentHistory },
        { path: "cart", loader: requireCustomerAuthLoader, Component: Cart },
            { path: "booking/:id", Component: Booking },
            { path: "booking", Component: Booking },
            { path: "session/:id", Component: SessionDetail },
            { path: "review/:sessionId", Component: MentorReview },
            { path: "profile", Component: Profile },
            { path: "settings", Component: Settings },
            {
              path: "mentor",
              Component: MentorArea,
              children: [
                { path: "dashboard", Component: MentorDashboard },
                { path: "schedule", Component: MentorSchedule },
                { path: "requests", Component: MentorshipRequests },
                { path: "requests/:requestId", Component: MentorshipRequests },
                // LP-20: lộ trình học
                { path: "learning-paths", Component: MentorLearningPaths },
                { path: "learning-paths/new", Component: MentorLearningPathEditor },
                { path: "learning-paths/:pathId/edit", Component: MentorLearningPathEditor },
                { path: "learning-paths/:pathId", loader: ({ params }) => redirect(`/mentor/learning-paths/${params.pathId}/edit`) },
                { path: "finance", Component: MentorFinance },
                { path: "analytics", Component: MentorAnalytics },
                { path: "reviews", Component: MentorReviews },
                { path: "meeting-detail/:sessionId", Component: MentorMeetingDetail },
                { path: "courses", Component: MentorCourseManagement },
                { path: "courses/:id/edit", Component: MentorCourseEdit },
                { path: "meeting/:sessionId", loader: ({ params }) => redirect(`/meeting/${params.sessionId}`) },
              ],
            },
            { path: "mentor/session-feedback/:sessionId", Component: MentorSessionFeedback },
          ],
        },
      ],
    },
    { path: "/login", Component: Login },
    { path: "/register", Component: Register },
    { path: "/forgot-password", Component: ForgotPassword },
    { path: "/reset-password", Component: ResetPassword },
    { path: "/verify-email", Component: VerifyEmail },
    { path: "/checkout", loader: requireCustomerAuthLoader, Component: Checkout },
    { path: "/payment-return", Component: PaymentReturn },
    { path: "/payment-success", Component: SuccessPage },
    { path: "/payment-failure", Component: FailurePage },
    { path: "/avatar-demo", Component: AvatarDemo },
    { path: "/courses/:id/learn", loader: requireAuthLoader, Component: CourseLearning },
    { path: "/meeting/:sessionId", loader: requireAuthLoader, Component: MeetingRoom },
    // CP-07: phòng vòng luyện công ty. Link khách công khai (token theo vòng, Q19).
    { path: "/practice-meeting/guest", Component: PracticeMeetingGuest },
    { path: "/practice-meeting/:practiceId/:roundId", loader: requireCustomerAuthLoader, Component: PracticeMeetingCandidate },
    { path: "/company/practices/:practiceId/rounds/:roundId/meeting", loader: companyLoader, Component: PracticeMeetingCompany },
    {
      path: "/admin",
      Component: AdminLayout,
      loader: adminLoader,
      children: [
        { index: true, Component: AdminDashboard },
        { path: "analytics", Component: AdminAnalytics },
        { path: "users", Component: AdminUsers },
        { path: "users/:id", Component: AdminUserDetail },
        { path: "companies", Component: AdminCompanies },
        { path: "companies/:id", Component: AdminCompanies },
        { path: "mentors/pending", Component: AdminMentorsPending },
        { path: "mentors/:id", Component: AdminMentorDetail },
        { path: "mentors", Component: AdminMentors },
        // "Tổng quan tài chính" đã gộp vào trang Giao dịch.
        { path: "finance", loader: () => redirect("/admin/transactions") },
        { path: "transactions", Component: AdminTransactions },
        { path: "finance/operations", Component: AdminFinanceOperations },
        { path: "audit-log", Component: AdminAuditLog },
        { path: "payouts", Component: AdminPayouts },
        { path: "bookings", Component: AdminBookings },
        { path: "bookings/check-ins", Component: AdminBookingCheckIns },
        { path: "bookings/:id", Component: AdminBookingDetail },
        { path: "course-payments", Component: AdminCoursePayments },
        { path: "subscription-payments", Component: AdminSubscriptionPayments },
        { path: "learning-path-payments", Component: AdminLearningPathPayments },
        // CP-14: gói luyện công ty — đối soát CK, huỷ và hoàn, vòng gắn cờ Q17.
        { path: "company-practices", Component: AdminCompanyPractices },
        // Trang "Phỏng vấn AI" đã gỡ: nội dung phỏng vấn AI thuộc moderator (PM-01, PM-03, PM-06); link cũ về trang chủ admin.
        { path: "content/questions", loader: () => redirect("/admin") },
        // Duyệt khóa học đã chuyển sang khu vực kiểm duyệt viên — admin không còn quyền.
        {
          path: "content/videos",
          loader: () => redirect("/moderator/courses?view=incomplete"),
        },
        { path: "content/courses", loader: () => redirect("/moderator/courses") },
        { path: "settings", Component: AdminSystemSettings },
        { path: "reviews", Component: AdminReviews },
        { path: "support", Component: AdminSupport },
        { path: "achievements", loader: () => redirect("/admin") },
        { path: "interview-metrics", loader: () => redirect("/admin") },
      ],
    },
    {
      path: "/moderator",
      Component: ModeratorLayout,
      loader: moderatorLoader,
      children: [
        { index: true, loader: () => redirect("/moderator/queue") },
        { path: "courses", Component: AdminContentCourses },
        { path: "questions", Component: ModeratorQuestions },
        { path: "interview-scripts", Component: ModeratorInterviewScripts },
        { path: "company-questions", Component: ModeratorCompanyQuestions },
        { path: "job-reports", Component: ModeratorJobReports },
        { path: "rubrics", Component: ModeratorRubrics },
        { path: "queue", Component: ModeratorQueue },
        { path: "queue/:id", Component: ModeratorQueueItem },
        { path: "session-reviews", Component: ModeratorSessionReviews },
        { path: "session-reviews/:id", Component: ModeratorSessionReview },
        { path: "quality", Component: ModeratorQuality },
        { path: "ai-improvements", Component: ModeratorAiImprovements },
        { path: "ai-control", Component: ModeratorAiControl },
        { path: "ai-training-data", Component: ModeratorAiTrainingData },
      ],
    },
    { path: "/company-invite/:token", Component: CompanyInviteAccept },
    {
      path: "/company",
      Component: CompanyLayout,
      loader: companyLoader,
      children: [
        { index: true, loader: () => redirect("/company/overview") },
        { path: "overview", Component: CompanyDashboard },
        { path: "questions", Component: CompanyQuestions },
        { path: "rubrics", Component: CompanyRubrics },
        { path: "jobs", Component: CompanyJobs },
        // CP-12a / CP-12b: quy trình luyện của job, gói ứng viên đã mua, số dư và rút tiền.
        { path: "jobs/:id/practice", Component: CompanyPracticeProgram },
        { path: "practices", Component: CompanyPractices },
        { path: "practices/:id", Component: CompanyPracticeDetail },
        { path: "practice-finance", Component: CompanyPracticeFinance },
        { path: "applications", Component: CompanyApplications },
        { path: "applications/:id", Component: CompanyApplicationDetail },
      ],
    },
    { path: "*", loader: () => redirect("/") },
    ],
  },
]);
