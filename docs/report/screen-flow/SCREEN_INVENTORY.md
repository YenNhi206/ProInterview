# Kiểm kê màn hình (Report 3, mục 3.1.1)

Nguồn: `frontend/src/app/routes.js` (nhánh `main`, commit `b88cffa`, 05/12/2026). Mọi path, component và guard dưới đây đọc từ code.
Tên role theo report: Candidate (code `customer`), Mentor, Admin, Platform Moderator (`moderator`), Company Moderator (`company_moderator`), Public (chưa đăng nhập). Màn dùng chung cho mọi role đã đăng nhập ghi "All signed-in".

## 1. Guard theo role (đọc trước khi xem bảng)

| Guard | File | Hành vi |
|:------|:-----|:--------|
| `requireAuthLoader` | `frontend/src/app/utils/auth/requireAuthLoader.js:60-66` | Chưa đăng nhập thì chuyển `/login?redirect=<path>`. Không kiểm role. |
| `requireCustomerAuthLoader` | `requireAuthLoader.js:69-83` | Như trên, thêm: mentor về `/mentor/dashboard`, admin về `/admin`, moderator về `/moderator`, company_moderator về `/company`. Chỉ Candidate vào được. |
| `adminLoader` | `frontend/src/app/pages/admin/adminLoader.js` | `createRoleLoader("admin")`: hỏi `GET /api/auth/me`, role khác `admin` thì về `/login?redirect=/admin`. |
| `moderatorLoader` | `routes.js:116`, `utils/auth/roleLoader.js:15-34` | `createRoleLoader("moderator")`: chỉ đúng role `moderator`. **Admin bị chặn khỏi `/moderator/*`** (so khớp chính xác `allowed.includes(role)`, dòng 25). Backend cũng vậy: `requireModerator = requireRole("moderator")` (`backend/src/middleware/requireRole.js:46`). |
| `companyLoader` | `routes.js:117`, `CompanyWorkspaceNav.jsx:5` | `createRoleLoader(["company_moderator", "enterprise"])`. |
| `MentorArea` | `frontend/src/app/pages/mentor/MentorArea.jsx:15-23` | Không phải loader: component chặn. Chưa đăng nhập về `/login?redirect=/mentor/dashboard`, role khác `mentor` về `/profile`. |
| `roleHomeLoader` | `routes.js:120-127` | Trang chủ `/`: mentor, admin, moderator, company_moderator bị chuyển về khu của mình. |

Kết luận cho sơ đồ: Admin flow **không** nối sang màn moderator. Hai route cũ của admin (`/admin/content/courses`, `/admin/content/videos`) chuyển hướng sang `/moderator/courses`, nhưng admin tới đó sẽ bị `moderatorLoader` đẩy về trang đăng nhập.

## 2. Public và Authentication

| Role | Screen | Path | Component file | Entered from | Goes to | Notes |
|:-----|:-------|:-----|:---------------|:-------------|:--------|:------|
| Public | Home | `/` | `pages/home/Home.jsx` | Gõ URL, logo | Login, Register, Mentor List, Course Catalog, Job List, Pricing, CV Analysis Hub, AI Interview Setup | `roleHomeLoader`: role không phải Candidate bị chuyển về khu riêng. Candidate sau đăng nhập cũng về đây (`CUSTOMER_HOME_PATH = "/"`, `utils/auth/auth.js:213`). |
| Public | About | `/about` | `pages/home/About.jsx` | Footer | Home | Trang tĩnh |
| Public | Blog | `/blog` | `pages/home/Blog.jsx` | Footer | Home | Trang tĩnh |
| Public | Terms | `/terms` | `pages/home/Terms.jsx` | Footer, Register | Home | Trang tĩnh |
| Public | Privacy | `/privacy` | `pages/home/Privacy.jsx` | Footer, Register | Home | Trang tĩnh |
| Public | Pricing | `/pricing` | `pages/home/Pricing.jsx` | Navbar "Bảng giá", AI Interview Setup, Interview Feedback | Checkout (gói), Login | Gói Free / Pro / Elite (`backend/src/constants/planCatalog.js:8,14`). Role khác Candidate bị chuyển về khu riêng (`Pricing.jsx:207-210`). |
| Public | Login | `/login` | `pages/auth/Login.jsx` | Navbar, mọi guard, Register (`?registered=1`), Verify Email, Reset Password, Company Invite Accept | Theo role: `getPostLoginPath` (`utils/auth/auth.js:254-276`) | Hành động: đăng nhập email/mật khẩu, đăng nhập Google. Không chặn tài khoản chưa xác minh email (xem CHANGES.md). |
| Public | Register | `/register` | `pages/auth/Register.jsx` | Login, Home, Trial Done | Login (`/login?registered=1`, `Register.jsx:84-88`) | Không tự đăng nhập sau khi đăng ký. Không đăng ký thẳng role mentor (`authService.js:465-469`). |
| Public | Forgot Password | `/forgot-password` | `pages/auth/ForgotPassword.jsx` | Login, Reset Password, Verify Email | Login | Hành động: gửi email đặt lại mật khẩu |
| Public | Reset Password | `/reset-password` | `pages/auth/ResetPassword.jsx` | Link trong email | Login | |
| Public | Verify Email | `/verify-email` | `pages/auth/VerifyEmail.jsx` | Link trong email | Login, Home | |
| Public | Company Invite Accept | `/company-invite/:token` | `pages/auth/CompanyInviteAccept.jsx` | Link mời trong email (Admin gửi) | Company Overview (`CompanyInviteAccept.jsx:101`), Login | Hành động: tạo tài khoản / nhận lời mời làm Company Moderator. Chỉ dành cho Company Moderator, không phải cho Candidate. |
| Public | Guest Practice Meeting Room | `/practice-meeting/guest` | `pages/practice/PracticeMeeting.jsx` (`PracticeMeetingGuest`) | Link khách do Company Moderator tạo | (hết buổi) | CP-07: người phỏng vấn khách của công ty, link token theo vòng, không cần tài khoản |
| Public | Avatar Demo | `/avatar-demo` | `pages/interview/AvatarDemo.jsx` | Gõ URL | | Trang dev, không có link trong app. Không vẽ. |
| Public | (404) | `*` | | | Home | `redirect("/")`. Không vẽ. |
| Public | (redirect) | `/achievements`, `/achievements/:id` | | | Home | Chỉ chuyển hướng. Không vẽ. |

## 3. Candidate

Thanh điều hướng của Candidate: menu ngang `CUSTOMER_NAV_ITEMS` (`components/layout/customerNav.js`: Phân tích CV, Phỏng vấn AI, Tìm Mentor, Khóa học, Việc làm, Bảng giá) và menu avatar (`components/layout/Navbar.jsx:283-326`: Hồ sơ, Lịch hẹn, Đơn ứng tuyển, Gói luyện công ty, Yêu cầu mentor, Lộ trình học, Khóa học của tôi, Kho CV, Lịch sử phân tích, Lịch sử thanh toán, Cài đặt). Sơ đồ dùng hai menu này làm cột trái.

| Role | Screen | Path | Component file | Entered from | Goes to | Notes |
|:-----|:-------|:-----|:---------------|:-------------|:--------|:------|
| Candidate | Candidate Dashboard | `/dashboard` | `pages/account/Dashboard.jsx` | Checkout xong (`Checkout.jsx:1804`), gõ URL | AI Interview Setup, CV Analysis Hub, Course Catalog, Mentor List, Session Detail, Meeting Room, Mentor Review, My Bookings | Có khối gợi ý mentor / khóa / job (`components/dashboard/DashboardRecommendations.jsx`, AI-10). Không có trong navbar; Candidate sau đăng nhập về `/`. |
| Candidate | CV Analysis Hub | `/cv-analysis` | `pages/cv/CVAnalysisHub.jsx` | Navbar "Phân tích CV", CV Vault | CV Analysis (JD / Field), Best-fit CV | Route không có guard; bấm phân tích thì yêu cầu đăng nhập |
| Candidate | CV Analysis (JD / Field) | `/cv-analysis/jd`, `/cv-analysis/field` | `pages/cv/CVAnalysis.jsx` | CV Analysis Hub, Best-fit CV | Analysis Result | Một component, hai chế độ |
| Candidate | Analysis Result | `/cv-analysis/jd/result[/:analysisId]`, `/cv-analysis/field/result[/:analysisId]` | `pages/cv/CVAnalysisResult.jsx` | CV Analysis, Analysis History | | |
| Candidate | Analysis History | `/cv-analysis/history`, `/cv-analysis/jd/history`, `/cv-analysis/field/history` | `pages/cv/CVAnalysisHistoryHub.jsx` | Menu avatar "Lịch sử phân tích" | Analysis Result | |
| Candidate | CV Vault | `/cvs` | `pages/cv/CvVault.jsx` | Menu avatar "Kho CV", Job Detail, Best-fit CV | CV Editor, CV Analysis Hub | PR-11. Hành động: tải lên, nhân bản, đặt mặc định, xóa |
| Candidate | CV Editor | `/cvs/:id/edit` | `pages/cv/CvEditor.jsx` | CV Vault | CV Vault | PR-13. Hành động: áp gợi ý AI vào bullet, lưu phiên bản, tải PDF (PR-09) |
| Candidate | Best-fit CV | `/cv-analysis/best-fit` | `pages/cv/CvBestFit.jsx` | CV Analysis Hub (`CVAnalysisHub.jsx:40`) | CV Vault, CV Analysis (JD) (`CvBestFit.jsx:90,104,122-123`) | PR-12: xếp hạng 2-5 CV trong kho với một JD |
| Candidate | AI Interview Setup | `/interview` | `pages/interview/Interview.jsx` | Navbar "Phỏng vấn AI", Job Detail (`?jobPostId=`), Dashboard | AI Interview Room, Pricing | Route không có guard. Chọn job quan tâm gần đây (JB-21) hoặc nhận `jobPostId` (`Interview.jsx:313-319`) để chèn tối đa 2 câu của công ty (`companyInterviewQuestionService.js:65`). Hành động: đồng ý dùng camera. |
| Candidate | AI Interview Room | `/interview/room` | `pages/interview/InterviewRoom.jsx` | AI Interview Setup, Trial Interview | Interview Feedback, Trial Done (`InterviewRoom.jsx:1205-1209`) | `requireCustomerAuthLoader` |
| Candidate | Interview Feedback | `/interview/feedback` | `pages/interview/InterviewFeedback.jsx` | AI Interview Room | AI Interview Setup, Pricing, Course Catalog, Mentor List | Hành động: báo sai câu hỏi / điểm AI (`ReportAiResultDialog`, N-10) |
| Candidate | Trial Interview | `/interview/trial` | `pages/interview/InterviewTrial.jsx` | Không có link trong app, chỉ gõ URL (CHANGES.md mục 9, câu 7) | AI Interview Room (`InterviewTrial.jsx:170`) | 3 câu baseline |
| Candidate | Trial Done | `/interview/trial/done` | `pages/interview/InterviewTrialDone.jsx` | AI Interview Room | Register, Home | |
| Candidate | (archived) Gender Selection | `/interview/gender` | `pages/interview/__archived__/AIGenderSelection.jsx` | Không có link | | Route còn nhưng component nằm trong `__archived__`, không trang nào điều hướng tới. Không vẽ. |
| Candidate | Job List | `/jobs` | `pages/jobs/Jobs.jsx` | Navbar "Việc làm", My Applications, My Practice Packages | Job Detail | Route không có guard |
| Candidate | Job Detail | `/jobs/:id` | `pages/jobs/JobDetail.jsx` | Job List, Dashboard (gợi ý) | My Applications, AI Interview Setup (`JobDetail.jsx:189`), CV Vault, Checkout (gói luyện) | Hành động: ứng tuyển (chọn CV + consent, JB-08), mua gói luyện công ty (CV + consent, `components/practice/JobPracticePanel.jsx:53`), báo cáo tin (JB-04) |
| Candidate | My Applications | `/my-applications` | `pages/jobs/MyApplications.jsx` | Menu avatar "Đơn ứng tuyển", Job Detail | Job List | Hành động: rút đơn |
| Candidate | My Practice Packages | `/company-practices` | `pages/practice/MyPractices.jsx` | Menu avatar "Gói luyện công ty", Checkout | Practice Detail, Job List | CP-13b |
| Candidate | Practice Detail | `/company-practices/:id` | `pages/practice/PracticeDetail.jsx` | My Practice Packages, Checkout | Checkout (`PracticeDetail.jsx:196`), Practice Meeting Room (`:247`) | Hành động: thanh toán, đặt lịch vòng, xem kết quả vòng |
| Candidate | Practice Meeting Room | `/practice-meeting/:practiceId/:roundId` | `pages/practice/PracticeMeeting.jsx` (`PracticeMeetingCandidate`) | Practice Detail | Practice Detail | CP-07, `requireCustomerAuthLoader` |
| Candidate | Mentor List | `/mentors` | `pages/mentors/Mentors.jsx` | Navbar "Tìm Mentor", Feedback, Dashboard | Mentor Profile, Mentorship Requests (`/mentor-requests/new`, `Mentors.jsx:282`) | Route không có guard |
| Candidate | Mentor Profile | `/mentors/:id` | `pages/mentors/MentorProfile.jsx` | Mentor List, Course Detail | Book Session | URL dùng `publicId` |
| Candidate | Book Session | `/booking/:id`, `/booking` | `pages/booking/Booking.jsx` | Mentor Profile, Session Detail (đặt lại) | Checkout (`Booking.jsx:321`), Session Detail | Chọn loại buổi, ngày, giờ |
| Candidate | Checkout | `/checkout` | `pages/booking/Checkout.jsx` | Book Session, Pricing, Learning Path Detail, Job Detail, Practice Detail | Payment Success | `requireCustomerAuthLoader`. Một trang cho `type=booking`, `learning_path`, `company_practice`, gói (`Checkout.jsx:1122-1129`). Chuyển khoản QR + SePay. |
| Candidate | Payment Success | `/payment-success` | `pages/payment/SuccessPage.jsx` | Checkout sau khi chuyển khoản được xác nhận (`Checkout.jsx:1873`) | Session Detail, Learning Path Detail, Practice Detail, Course Learning, Candidate Dashboard (`Checkout.jsx:1797-1806`) | Nút tiếp tục theo loại thanh toán (`Checkout.jsx:1862-1872`) |
| Candidate | Payment Failure | `/payment-failure` | `pages/payment/FailurePage.jsx` | Cổng thanh toán (stub) | | MoMo / ZaloPay / VNPay chỉ là stub, kênh chính là chuyển khoản. Không vẽ. |
| Candidate | Payment Return | `/payment-return` | `pages/payment/PaymentReturn.jsx` | Cổng thanh toán (stub) | Payment Success / Failure | Màn chuyển tiếp, không vẽ riêng |
| Candidate | My Bookings | `/my-bookings` | `pages/booking/MyBookings.jsx` | Menu avatar "Lịch hẹn", Dashboard | Session Detail, Mentor List | |
| Candidate | Session Detail | `/session/:id` | `pages/booking/SessionDetail.jsx` | My Bookings, Checkout, Dashboard | Meeting Room (`:1490`), Mentor Review (`:1683`), Book Session (`:1116`) | Hành động: hủy buổi (`:769`), báo mentor vắng mặt (`:892`). Ứng viên không tự dời lịch (`bookingsService.js:2311-2318`). |
| All signed-in | Meeting Room | `/meeting/:sessionId` | `pages/mentor/MeetingRoom.jsx` | Session Detail, Dashboard, Mentor Meeting Detail | Mentor Dashboard / Mentor Schedule (mentor) | `requireAuthLoader`. Phòng JaaS dùng chung Candidate và Mentor, cả buổi đánh giá 0đ và buổi lộ trình. |
| Candidate | Mentor Review | `/review/:sessionId` | `pages/booking/MentorReview.jsx` | Session Detail, Dashboard | | Đánh giá mentor sau buổi |
| Candidate | Mentorship Requests | `/mentor-requests` | `pages/mentorship/MentorshipRequests.jsx` | Menu avatar "Yêu cầu mentor", Mentor List, My Learning Paths | Request Detail | `requireCustomerAuthLoader`. Hành động: đăng yêu cầu mở (mục tiêu, job tùy chọn). |
| Candidate | Request Detail | `/mentor-requests/:requestId` | `pages/mentorship/MentorshipRequests.jsx` | Mentorship Requests | My Learning Paths (`:1066`), Session Detail (buổi đánh giá) | Cùng component với danh sách. Hành động: chọn offer của mentor (`POST /:id/offers/:offerId/select`), đóng yêu cầu (`/:id/close`). |
| Candidate | My Learning Paths | `/learning-paths` | `pages/learningPaths/LearningPaths.jsx` | Menu avatar "Lộ trình học", Request Detail, Checkout | Learning Path Detail, Mentorship Requests | LP-18 |
| Candidate | Learning Path Detail | `/learning-paths/:id` | `pages/learningPaths/LearningPathDetail.jsx` | My Learning Paths, Checkout | Checkout (`LearningPathDetail.jsx:121`), Session Detail | LP-19. Hành động: chấp nhận / yêu cầu sửa lộ trình, thanh toán, đặt lịch từng buổi, trả buổi bổ sung có phí, xem kết quả |
| Candidate | Course Catalog | `/courses` | `pages/courses/Courses.jsx` | Navbar "Khóa học", Feedback, Dashboard | Course Detail | Route không có guard |
| Candidate | Course Detail | `/courses/:id` | `pages/courses/CourseDetail.jsx` | Course Catalog, My Courses | Cart (`CourseDetail.jsx:164-170`), Course Learning (`:237`), Mentor Profile | Hành động: thêm vào giỏ |
| Candidate | Cart | `/cart` | `pages/courses/Cart.jsx` | Navbar (giỏ), Course Detail | My Courses, Payment History | Một QR cho cả đơn (`CartOrder`) |
| Candidate | My Courses | `/my-courses` | `pages/courses/MyCourses.jsx` | Menu avatar "Khóa học của tôi", Cart | Course Learning, Course Detail | |
| All signed-in | Course Learning | `/courses/:id/learn` | `pages/courses/CourseLearning.jsx` | My Courses, Course Detail | | Toàn màn hình, `requireAuthLoader` |
| All signed-in | Payment History | `/payment-history` | `pages/account/PaymentHistory.jsx` | Menu avatar, Cart | | |
| All signed-in | Profile | `/profile` | `pages/account/Profile.jsx` | Menu avatar / sidebar mọi role | Admin Mentor Applications (qua hồ sơ gửi đi) | Candidate: hành động "Trở thành Mentor" (`Profile.jsx:451, 1215`) |
| All signed-in | Settings | `/settings` | `pages/account/Settings.jsx` | Menu avatar / sidebar mọi role | | Mật khẩu, thông báo theo role, phiên đăng nhập, gửi lại link xác minh email, đóng tài khoản |

## 4. Mentor

Cột trái: `MENTOR_NAV_GROUPS` (`components/layout/mentorNav.js:24-50`) và trang `/mentor/dashboard`.

| Role | Screen | Path | Component file | Entered from | Goes to | Notes |
|:-----|:-------|:-----|:---------------|:-------------|:--------|:------|
| Mentor | Mentor Dashboard | `/mentor/dashboard` | `pages/mentor/MentorDashboard.jsx` | Đăng nhập, logo | Meeting Detail, Schedule, Finance | Guard `MentorArea` |
| Mentor | Schedule & Availability | `/mentor/schedule` | `pages/mentor/MentorSchedule.jsx` | Sidebar "Lịch họp", Dashboard | Meeting Detail | Hành động: khai báo khung giờ rảnh, chặn ngày. Không có "trial slots". |
| Mentor | Meeting Detail | `/mentor/meeting-detail/:sessionId` | `pages/mentor/MentorMeetingDetail.jsx` | Dashboard, Schedule | Meeting Room (`:492`), Session Feedback (`:517`) | Hành động: dời lịch (chỉ mentor, còn ≥ 24 giờ, `bookingsService.js:64-78`), hủy buổi |
| Mentor | Session Feedback | `/mentor/session-feedback/:sessionId` | `pages/mentor/MentorSessionFeedback.jsx` | Meeting Detail, Meeting Room | | Ngoài `MentorArea`, chỉ `requireAuthLoader`. Với buổi lộ trình nhúng `SessionOutcomeForm` (thang 0-5, `SessionOutcomeForm.jsx:162-169`) và form đề xuất buổi bổ sung có phí. |
| Mentor | Mentee Requests | `/mentor/requests` | `pages/mentorship/MentorshipRequests.jsx` | Sidebar "Nhu cầu mentee" | Mentee Request Detail | Cùng component với phía Candidate, chế độ mentor |
| Mentor | Mentee Request Detail | `/mentor/requests/:requestId` | `pages/mentorship/MentorshipRequests.jsx` | Mentee Requests | Learning Path Editor | Hành động: gửi offer, rút offer, hẹn buổi đánh giá 0đ (`accept-assessment`, `MentorshipRequests.jsx:346`) |
| Mentor | Learning Paths | `/mentor/learning-paths` | `pages/mentor/MentorLearningPaths.jsx` | Sidebar "Lộ trình học" | Learning Path Editor, Mentee Requests | LP-20 |
| Mentor | Learning Path Editor | `/mentor/learning-paths/new`, `/mentor/learning-paths/:pathId/edit` | `pages/mentor/MentorLearningPathEditor.jsx` | Learning Paths, Mentee Request Detail | Mentee Request Detail | Hành động: gửi đề xuất (≥ 1 buổi, `learningPathsService.js:323`). `/mentor/learning-paths/:pathId` chuyển về `/edit`. |
| Mentor | Course Management | `/mentor/courses` | `pages/mentor/MentorCourseManagement.jsx` | Sidebar "Khóa học" | Course Editor, Course Detail | |
| Mentor | Course Editor | `/mentor/courses/:id/edit` (cả `new/edit`) | `pages/mentor/MentorCourseEdit.jsx` | Course Management | Course Management | Hành động: gửi duyệt |
| Mentor | Finance | `/mentor/finance` | `pages/mentor/MentorFinance.jsx` | Sidebar "Tài chính", Dashboard | | Hành động: yêu cầu rút tiền, yêu cầu đổi giá (`request-price-change`) |
| Mentor | Analytics | `/mentor/analytics` | `pages/mentor/MentorAnalytics.jsx` | Sidebar "Phân tích" | | |
| Mentor | Reviews | `/mentor/reviews` | `pages/mentor/MentorReviews.jsx` | Sidebar "Đánh giá" | | |
| Mentor | Meeting Room | `/meeting/:sessionId` | `pages/mentor/MeetingRoom.jsx` | Meeting Detail | Dashboard, Schedule (`MeetingRoom.jsx:252,296`) | Dùng chung (xem mục 3). `/mentor/meeting/:sessionId` chuyển về đây. |
| Mentor | Profile, Settings | `/profile`, `/settings` | (mục 3) | `MENTOR_SECONDARY_NAV` | | Dùng chung |

## 5. Admin

Cột trái: `ADMIN_MAIN_NAV` (`components/layout/AdminWorkspaceNav.jsx:27-62`). Mọi route dưới `adminLoader`.

| Role | Screen | Path | Component file | Entered from | Goes to | Notes |
|:-----|:-------|:-----|:---------------|:-------------|:--------|:------|
| Admin | Admin Dashboard | `/admin` | `pages/admin/AdminDashboard.jsx` | Đăng nhập, logo | Mọi mục sidebar | |
| Admin | Booking Management | `/admin/bookings` | `pages/admin/AdminBookings.jsx` | Sidebar "Lịch hẹn & thanh toán" | Booking Detail | |
| Admin | Booking Detail | `/admin/bookings/:id` | `pages/admin/AdminBookingDetail.jsx` | Booking Management | | Hành động: xác nhận chuyển khoản (`confirm-transfer-payment`), xác nhận hoàn tiền (`confirm-refund`), đổi trạng thái |
| Admin | Mentor Check-ins | `/admin/bookings/check-ins` | `pages/admin/AdminBookingCheckIns.jsx` | Sidebar "Check-in mentor" | Booking Detail | Xem ảnh check-in của mentor |
| Admin | Support | `/admin/support` | `pages/admin/AdminSupport.jsx` | Sidebar "Hỗ trợ" | | Báo cáo của người dùng (`/api/admin/reports`). Hành động: xử lý báo cáo |
| Admin | Mentor Applications | `/admin/mentors/pending` | `pages/admin/AdminMentorsPending.jsx` | Sidebar "Duyệt cố vấn" | Mentor Detail | Hành động: duyệt / từ chối mentor |
| Admin | Subscription Payments | `/admin/subscription-payments` | `pages/admin/AdminSubscriptionPayments.jsx` | Sidebar "Theo dõi gói Pro/Elite" | | Hành động: xác nhận tay chuyển khoản |
| Admin | Learning Path Payments | `/admin/learning-path-payments` | `pages/admin/AdminLearningPathPayments.jsx` | Sidebar "Đối soát lộ trình học" | | Hành động: xác nhận chuyển khoản, hủy lộ trình và hoàn tiền, xác nhận đã hoàn |
| Admin | Company Practice Payments | `/admin/company-practices` | `pages/admin/AdminCompanyPractices.jsx` | Sidebar "Gói luyện công ty" | | CP-14. Hành động: xác nhận chuyển khoản, hủy gói và hoàn, xử lý vòng gắn cờ (Q17) |
| Admin | Course Payments | `/admin/course-payments` | `pages/admin/AdminCoursePayments.jsx` | Sidebar "Theo dõi học phí khóa" | | Hành động: xác nhận chuyển khoản khóa / đơn giỏ |
| Admin | Payout Requests | `/admin/payouts` | `pages/admin/AdminPlaceholders.jsx` (`AdminPayouts`) | Sidebar "Rút tiền cố vấn" | | Hành động: duyệt, từ chối, đánh dấu đã trả (mentor và công ty, CP-09a) |
| Admin | Financial Overview | `/admin/finance` | `pages/admin/AdminPlaceholders.jsx` (`AdminFinance`) | Sidebar "Tổng quan tài chính" | | Doanh thu theo nguồn. Không có escrow. |
| Admin | Finance Operations | `/admin/finance/operations` | `pages/admin/AdminFinanceOperations.jsx` | Sidebar "Giải ngân & đối soát" | | Hành động: chạy giải ngân thu nhập đủ hạn (`release-earnings`), hoàn khoản tiền bị giữ (`refund-held`) (`AdminFinanceOperations.jsx:18,24`) |
| Admin | Transactions | `/admin/transactions` | `pages/admin/AdminPlaceholders.jsx` (`AdminTransactions`) | Sidebar "Giao dịch" | | |
| Admin | User Management | `/admin/users` | `pages/admin/AdminUsers.jsx` | Sidebar "Người dùng" | User Detail | |
| Admin | User Detail | `/admin/users/:id` | `pages/admin/AdminPlaceholders.jsx` (`AdminUserDetail`) | User Management | | Hành động: khóa / mở khóa (`AdminPlaceholders.jsx:115,184`), đổi role (`PATCH /api/users/:id/role`), đóng tài khoản (`AccountClosurePanel`, `:207`) |
| Admin | Companies | `/admin/companies` | `pages/admin/AdminCompanies.jsx` | Sidebar "Đối tác doanh nghiệp" | Company Detail | Hành động: tạo công ty |
| Admin | Company Detail | `/admin/companies/:id` | `pages/admin/AdminCompanies.jsx` | Companies | | Cùng component. Hành động: mời Company Moderator, thu hồi lời mời, tạm ngưng / kích hoạt (`backend/src/routes/admin.js:166-173`) |
| Admin | Mentor Management | `/admin/mentors` | `pages/admin/AdminMentors.jsx` | Sidebar "Cố vấn" | Mentor Detail | |
| Admin | Mentor Detail | `/admin/mentors/:id` | `pages/admin/AdminMentorDetail.jsx` | Mentor Management, Mentor Applications | | Hành động: duyệt / từ chối đổi giá, đặt hoa hồng, tạm ngưng |
| Admin | AI Interview Content | `/admin/content/questions` | `pages/admin/AdminPlaceholders.jsx` (`AdminContentQuestions`) | Sidebar "Phỏng vấn AI" | | Số liệu phiên phỏng vấn AI. `/admin/interview-metrics` chuyển về đây (`routes.js:291`). |
| Admin | Reviews | `/admin/reviews` | `pages/admin/AdminReviews.jsx` | Sidebar "Đánh giá" | | Hành động: ẩn / hiện đánh giá |
| Admin | Analytics | `/admin/analytics` | `pages/admin/AdminAnalytics.jsx` | Sidebar "Phân tích" | | Có doanh thu theo nguồn (N-08) |
| Admin | Audit Log | `/admin/audit-log` | `pages/admin/AdminAuditLog.jsx` | Sidebar "Nhật ký admin" | | |
| Admin | System Settings | `/admin/settings` | `pages/admin/AdminPlaceholders.jsx` (`AdminSystemSettings`) | Không có link | | Ẩn khỏi sidebar (`AdminSidebar.jsx:107`). Không vẽ. |
| Admin | (redirect) | `/admin/content/courses`, `/admin/content/videos`, `/admin/achievements` | | | `/moderator/courses`, `/admin` | Admin bị `moderatorLoader` chặn nên không vào được `/moderator/courses`. Không vẽ. |

## 6. Platform Moderator

Cột trái: `MODERATOR_MAIN_NAV` (`components/layout/ModeratorWorkspaceNav.jsx:4-15`). Sau đăng nhập vào `/moderator`, route index chuyển tiếp `/moderator/queue` (`routes.js:299`).

| Role | Screen | Path | Component file | Entered from | Goes to | Notes |
|:-----|:-------|:-----|:---------------|:-------------|:--------|:------|
| Platform Moderator | Moderation Queue | `/moderator/queue` | `pages/moderator/ModeratorQueue.jsx` | Đăng nhập, sidebar "Hàng đợi kiểm định" | Queue Item | Trang chủ của role |
| Platform Moderator | Queue Item | `/moderator/queue/:id` | `pages/moderator/ModeratorQueueItem.jsx` | Moderation Queue | | Hành động: nhận việc (`claim`), xử lý (`resolve`: bỏ qua / sửa / ghi đè điểm) |
| Platform Moderator | Question Bank | `/moderator/questions` | `pages/moderator/ModeratorQuestions.jsx` | Sidebar "Ngân hàng câu hỏi" | | Hành động: sửa, duyệt, ngừng dùng, thao tác hàng loạt |
| Platform Moderator | Company Questions | `/moderator/company-questions` | `pages/moderator/ModeratorCompanyQuestions.jsx` | Sidebar "Câu hỏi doanh nghiệp" | | CO-16, duyệt tầng 2. Hành động: duyệt / từ chối, hàng loạt |
| Platform Moderator | Job Post Reports | `/moderator/job-reports` | `pages/moderator/ModeratorJobReports.jsx` | Sidebar "Báo cáo tin tuyển dụng" | | JB-17. Hành động: ẩn / hiện tin (`/api/moderator/jobs/:id/visibility`) |
| Platform Moderator | Rubric Review | `/moderator/rubrics` | `pages/moderator/ModeratorRubrics.jsx` | Sidebar "Duyệt Rubric" | | Hành động: AI soát trước (`ai-review`), duyệt / trả lại |
| Platform Moderator | AI Quality Dashboard | `/moderator/quality` | `pages/moderator/ModeratorQuality.jsx` | Sidebar "Chất lượng AI" | | Lọc theo prompt version |
| Platform Moderator | AI Improvements | `/moderator/ai-improvements` | `pages/moderator/ModeratorAiImprovements.jsx` | Sidebar "Cải tiến AI" | | AI-06. Hành động: chạy backtest, duyệt, từ chối, rollback (`ModeratorAiImprovements.jsx:525-527`) |
| Platform Moderator | Course Review | `/moderator/courses` | `pages/admin/AdminContentCourses.jsx` | Sidebar "Duyệt khóa học" | | Hành động: duyệt, từ chối, lưu trữ |
| Platform Moderator | Profile, Settings | `/profile`, `/settings` | (mục 3) | `MODERATOR_SECONDARY_NAV` | | Dùng chung |

## 7. Company Moderator

Cột trái: `COMPANY_MAIN_NAV` (`components/layout/CompanyWorkspaceNav.jsx:8-15`). Sau đăng nhập vào `/company`, route index chuyển tiếp `/company/overview` (`routes.js:317`).

| Role | Screen | Path | Component file | Entered from | Goes to | Notes |
|:-----|:-------|:-----|:---------------|:-------------|:--------|:------|
| Company Moderator | Company Overview | `/company/overview` | `pages/company/CompanyDashboard.jsx` | Đăng nhập, Company Invite Accept, logo | Interview Questions, Rubrics, Job Posts | Trang chủ của role |
| Company Moderator | Interview Questions | `/company/questions` | `pages/company/CompanyQuestions.jsx` | Sidebar "Câu hỏi phỏng vấn", Overview | | Hành động: AI sinh câu, tải tệp, duyệt / từ chối tầng 1 (hàng loạt). Câu đã duyệt sang Platform Moderator duyệt tầng 2. |
| Company Moderator | Rubrics | `/company/rubrics` | `pages/company/CompanyRubrics.jsx` | Sidebar "Rubric chấm điểm", Overview | | Hành động: tạo / sửa, gửi duyệt (`/rubrics/:id/submit`) |
| Company Moderator | Job Posts | `/company/jobs` | `pages/company/CompanyJobs.jsx` | Sidebar "Tin tuyển dụng", Overview | Practice Program Editor (`CompanyJobs.jsx:263`) | Hành động: tạo / sửa, đổi trạng thái |
| Company Moderator | Practice Program Editor | `/company/jobs/:id/practice` | `pages/company/CompanyPracticeProgram.jsx` | Job Posts | Job Posts | CP-12a. Hành động: khai báo vòng, giá, khung giờ, sao chép từ job khác, bật bán |
| Company Moderator | Applications | `/company/applications` | `pages/company/CompanyApplications.jsx` | Sidebar "Đơn ứng tuyển" | Application Detail | |
| Company Moderator | Application Detail | `/company/applications/:id` | `pages/company/CompanyApplications.jsx` (`CompanyApplicationDetail`) | Applications | | Hành động: đổi trạng thái đơn. Email ứng viên bị ẩn (JB-09). |
| Company Moderator | Practice Packages | `/company/practices` | `pages/company/CompanyPractices.jsx` | Sidebar "Gói luyện phỏng vấn", Practice Finance | Practice Package Detail | CP-12b |
| Company Moderator | Practice Package Detail | `/company/practices/:id` | `pages/company/CompanyPractices.jsx` (`CompanyPracticeDetail`) | Practice Packages | Company Practice Meeting Room (`CompanyPractices.jsx:226`) | Hành động: tạo / tạo lại link khách, ghi kết quả vòng (rubric), báo ứng viên vắng mặt |
| Company Moderator | Company Practice Meeting Room | `/company/practices/:practiceId/rounds/:roundId/meeting` | `pages/practice/PracticeMeeting.jsx` (`PracticeMeetingCompany`) | Practice Package Detail | Practice Package Detail | `companyLoader`, toàn màn hình |
| Company Moderator | Practice Finance | `/company/practice-finance` | `pages/company/CompanyPracticeFinance.jsx` | Sidebar "Số dư gói luyện" | Practice Packages | Hành động: khai tài khoản nhận tiền, yêu cầu rút tiền |
| Company Moderator | Profile, Settings | `/profile`, `/settings` | (mục 3) | `COMPANY_SECONDARY_NAV` | | Dùng chung |

## 8. Màn "theo spec" chưa có code

Không có. Đã đối chiếu `docs/plan/TASKS.md` (các task FE còn Todo / Doing / Blocked: AI-14, AI-17, DOC-01, không task nào tạo màn mới) và `docs/plan/SPEC_COMPANY_PRACTICE.md` mục 4.3 và 8.3. Mọi màn Company Interview Practice (CP-12a, CP-12b, CP-13a, CP-13b, CP-14, CP-07) đã có route trong `routes.js:196-198, 249-252, 279, 322-326`.

## 9. Số màn vẽ trên sơ đồ theo role

Xem bảng cuối trong `CHANGES.md` (đếm tự động từ file `.drawio`).
