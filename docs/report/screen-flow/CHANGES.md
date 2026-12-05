# So sánh Screen Flow mới với sơ đồ cũ (Report 3, mục 3.1.1)

Đối chiếu với code nhánh `main`, commit `b88cffa` (05/12/2026). Đường dẫn file tính từ gốc repo; `routes.js` là `frontend/src/app/routes.js`.

## 0. Lưu ý về sơ đồ cũ trong SRS

`docs/report/SRS.md:630-660` gắn **sai ảnh cho chú thích**, lệch một bậc:

| Chú thích trong SRS | Ảnh | Nội dung thật của ảnh |
|:--------------------|:----|:----------------------|
| Figure 3.1.1.a Admin Flow | (không có ảnh) | |
| Figure 3.1.1.b Candidate Flow | `figures/image54.png` | Admin Flow |
| Figure 3.1.1.c Mentor Flow | `figures/image168.png` | Candidate Flow |
| Figure 3.1.1.d Platform Moderator Flow | `figures/image96.png` | Mentor Flow |
| Figure 3.1.1.e Company Moderator (HR) Flow | `figures/image34.png` | Platform Moderator Flow |
| Public & Authentication | (không có ảnh) | |

Repo không có ảnh cũ của Company Moderator Flow và Public & Auth Flow. Hai sơ đồ này được so với danh sách điểm nghi trong đề bài, không so từng ô.

Khi thay vào SRS: dùng 6 ảnh mới theo đúng tên file (`3.1.1.a` đến `3.1.1.f`), sửa lại chú thích.

## 1. Admin (`3.1.1.a-admin.drawio`)

### Kết luận các điểm nghi

| Điểm nghi | Kết luận | Bằng chứng |
|:----------|:---------|:-----------|
| "Disputes & Refunds", "Dispute Detail", "Refund / Dismiss" tồn tại | **Không.** Không có route, model hay API nào tên dispute. Hoàn tiền nằm rải ở từng màn: Booking Detail (`confirm-refund`), Learning Path Payments, Company Practice Payments, Finance Operations (`refund-held`). | `grep -i dispute` trên `frontend/src/app/pages` và `backend/src/routes`: 0 kết quả. `backend/src/routes/admin.js:29,73,119,146` |
| "Hold / Release Earnings" tồn tại | **Một phần.** Có nút chạy giải ngân thu nhập đủ hạn cho toàn hệ thống (`release-earnings`) và hoàn khoản tiền bị giữ (`refund-held`) ở Finance Operations. Không có thao tác giữ / nhả thu nhập của **một** mentor. | `backend/src/routes/admin.js:26,28`, `backend/src/controllers/adminAccountController.js:21,31`, `frontend/src/app/pages/admin/AdminFinanceOperations.jsx:18,24` |
| "Partner Organizations" là "Companies" (`/admin/companies`) | **Có.** Tên mới: Companies, Company Detail. Mời Company Moderator, thu hồi lời mời, tạm ngưng / kích hoạt đều có. | `routes.js:262-263`, `backend/src/routes/admin.js:166-173` |
| "Financial Overview (revenue · escrow)" có escrow | **Không có escrow.** Tiền mentor đi `clearingBalance` → `availableBalance` (giữ 7 ngày). Màn đổi thành "Financial Overview (revenue by source)". | `grep -i escrow` trên `frontend/src/app`, `backend/src`: 0 kết quả. `routes.js:267` |
| Thiếu Learning Path Payments | **Có màn, đã thêm.** | `routes.js:277`, `AdminWorkspaceNav.jsx:40` |
| Thiếu Course Content | **Không thêm.** `/admin/content/courses` và `/admin/content/videos` chỉ chuyển hướng sang `/moderator/courses`; admin bị `moderatorLoader` chặn nên không vào được. Duyệt khóa học thuộc Platform Moderator. | `routes.js:281-286`, `utils/auth/roleLoader.js:25` |
| Thiếu Interview Metrics | **Có, dưới tên AI Interview Content.** `/admin/interview-metrics` chuyển về `/admin/content/questions`. | `routes.js:280,291`, `AdminWorkspaceNav.jsx:58` |
| Admin nối sang màn moderator | **Không.** Admin bị chặn khỏi `/moderator/*` ở cả FE và BE. | `utils/auth/roleLoader.js:25`, `backend/src/middleware/requireRole.js:46` |

### Bỏ

| Màn / hành động cũ | Lý do |
|:-------------------|:------|
| Application Detail (mentor) | Không có route riêng; duyệt ngay trên danh sách `/admin/mentors/pending` (`AdminMentorsPending.jsx`). |
| Report Detail | Không có route riêng; xử lý trên trang Support (`AdminSupport.jsx`). |
| Transaction Detail | Không có route `/admin/transactions/:id`. |
| Dispute Detail, Refund / Dismiss | Không tồn tại (xem bảng trên). |
| Payout Detail | Không có route riêng; duyệt trên `/admin/payouts`. |

### Thêm

Booking Management, Booking Detail, Mentor Check-ins, Support, Subscription Payments, Learning Path Payments, Company Practice Payments (CP-14), Course Payments, Finance Operations, Transactions, Mentor Management, Mentor Detail, AI Interview Content, Analytics, Audit Log, Profile, Settings. Nguồn: `ADMIN_MAIN_NAV` (`frontend/src/app/components/layout/AdminWorkspaceNav.jsx:27-62`).

### Đổi tên

| Cũ | Mới |
|:---|:----|
| Partner Organizations / Organization Detail | Companies / Company Detail |
| Reviews & Reports | Reviews (đánh giá) + Support (báo cáo người dùng) |
| Payment Reconciliation (SePay ledger) | 4 màn đối soát theo loại (gói, lộ trình, gói luyện công ty, khóa học) + Transactions |
| Financial Overview (revenue · escrow) | Financial Overview (revenue by source) |

## 2. Candidate (`3.1.1.b-candidate.drawio`)

### Kết luận các điểm nghi

| Điểm nghi | Kết luận | Bằng chứng |
|:----------|:---------|:-----------|
| "Trial Session Room", "Assessment Sheet" là buổi đánh giá 0đ có `accept-assessment` | **Có.** Buổi đánh giá là booking `sessionType: "assessment"` 0đ, mentor hẹn bằng `POST /:id/accept-assessment`; ứng viên vào qua Session Detail → Meeting Room như buổi thường. Không có "Trial Session Room" hay "Assessment Sheet" riêng. | `backend/src/routes/mentorshipRequests.js:30`, `frontend/src/app/api/mentorshipRequestsApi.js:18`, `MentorshipRequests.jsx:346` |
| "Learning Plan *" là Learning Path | **Có.** My Learning Paths, Learning Path Detail. | `routes.js:190-192` |
| Mentorship: ứng viên đăng yêu cầu mở, mentor gửi offer, ứng viên chọn | **Có.** Trạng thái `open → selected → assessing → path_proposed → closed`; mentor `POST /:id/offers`, ứng viên `POST /:id/offers/:offerId/select`. Không còn "chọn một mentor rồi gửi". | `backend/src/models/MentorshipRequest.js:3`, `backend/src/routes/mentorshipRequests.js:26-27`, `Mentors.jsx:282` |
| Yêu cầu không bắt buộc gắn job | **Có (không bắt buộc).** `jobPostId` mặc định `null`. | `backend/src/models/MentorshipRequest.js:27-28` |
| "Session Feedback & Confirm" tồn tại | **Không.** Ứng viên không xác nhận buổi. Sau buổi chỉ có đánh giá mentor (`/review/:sessionId`). | `routes.js:207`, `SessionDetail.jsx:1683` |
| "Report Dispute (48h)" tồn tại | **Không.** Chỉ có "Báo mentor no-show" trên Session Detail. | `SessionDetail.jsx:693-718, 892` |
| "Stop Plan & Refund" tồn tại phía ứng viên | **Không.** Router lộ trình không có route hủy cho ứng viên; chỉ admin hủy và hoàn (`/admin/learning-paths/:id/cancel`). Ứng viên chỉ đóng **yêu cầu** mentor trước khi trả tiền (`/:id/close`). | `backend/src/routes/learningPaths.js:42-100`, `backend/src/routes/admin.js` (`cancelLearningPathByAdmin`), `backend/src/routes/mentorshipRequests.js:31` |
| "Interview Setup (general / Job Post)": không có buổi luyện riêng cho job; tối đa 2 câu công ty chèn vào buổi AI, lấy từ job xem gần đây | **Có.** Cùng một trang `/interview`; nhận `?jobPostId=` từ Job Detail hoặc chọn từ thẻ "job quan tâm gần đây"; tối đa 2 câu công ty. Màn đổi tên AI Interview Setup, mũi tên từ Job Detail ghi "<= 2 company questions". | `Interview.jsx:313-319`, `JobDetail.jsx:189`, `backend/src/services/companyInterviewQuestionService.js:65,78-88` |
| Không đạt lần 2: buổi bổ sung có phí (`pending_payment`) | **Có.** Không đạt lần đầu: tạo buổi học lại 0đ. Từ lần học lại trở đi: mentor đề xuất buổi bổ sung có phí, ở `pending_payment`. | `backend/src/services/learningPathSessionsService.js:6-7, 366, 398` |
| Thiếu CV Vault `/cvs` | **Có màn, đã thêm.** | `routes.js:194` |
| Thiếu CV Editor `/cvs/:id/edit` | **Có màn, đã thêm** (sơ đồ cũ có "CV Editor" nhưng đi từ "CV Manager"). | `routes.js:200` |
| Thiếu Best-fit `/cv-analysis/best-fit` | **Có màn, đã thêm.** Mở từ CV Analysis Hub. | `routes.js:199`, `CVAnalysisHub.jsx:40` |
| Thiếu `/my-applications` | **Có màn** (sơ đồ cũ đã có My Applications). | `routes.js:195` |
| Thiếu `/learning-paths` | **Có màn, đã thêm.** | `routes.js:190` |
| Nhận lời mời công ty phía ứng viên | **Không có.** `/company-invite/:token` chỉ dành cho Company Moderator (nhận lời mời của Admin). Ứng viên không có lời mời công ty. | `routes.js:311`, `CompanyInviteAccept.jsx:101` |
| Company Interview Practice phía ứng viên | **Có, đã thêm:** My Practice Packages, Practice Detail, Practice Meeting Room, hành động mua gói trên Job Detail. | `routes.js:197-198, 251`, `components/practice/JobPracticePanel.jsx:53` |
| Tên gói ở Pricing | **Free / Pro / Elite** (`starter_pro` = Pro, `elite_pro` = Elite). | `backend/src/constants/planCatalog.js:8,14` |

### Bỏ

| Màn / hành động cũ | Lý do |
|:-------------------|:------|
| Trial Session Room, Assessment Sheet | Buổi đánh giá dùng Session Detail + Meeting Room chung (xem trên). |
| Learning Plan Proposal, Learning Plan Progress, Plan Session Detail | Gộp vào Learning Path Detail (`/learning-paths/:id`). |
| Session Feedback & Confirm, Report Dispute (48h), Stop Plan & Refund | Không tồn tại. |
| Final Progress Report | Không có route riêng; kết quả các buổi hiện trong Learning Path Detail. |
| Application Detail (ứng viên) | Không có route `/my-applications/:id`; rút đơn ngay trên danh sách. |
| Recommendations | Không phải màn riêng; là khối `DashboardRecommendations` trong Candidate Dashboard. |
| Interview History | Không có route. Component `InterviewHistoryPanel.jsx` có nhưng không trang nào dùng (xem mục Cần nhóm xác nhận). |
| Notifications (màn) | Là dropdown `NotificationCenter.jsx`, vẽ thành hành động. |
| Export PDF | Giữ, gộp vào hành động của CV Editor ("Apply AI Suggestions / Download PDF"). |

### Thêm

CV Analysis Hub, CV Analysis (JD / Field), Analysis Result, Analysis History, Best-fit CV, CV Vault, Trial Interview, Trial Done, My Practice Packages, Practice Detail, Practice Meeting Room, Payment Success, Book Session, My Bookings, Session Detail, Mentor Review, Mentorship Requests, Request Detail, My Learning Paths, Learning Path Detail, Candidate Dashboard, Profile, Payment History.

### Đổi tên

| Cũ | Mới |
|:---|:----|
| Candidate Profile (self-declared · verified) | Profile |
| CV Manager (multi-CV) | CV Vault |
| JD Match | CV Analysis (JD / Field) |
| Best-fit CV & Gaps | Best-fit CV (khoảng cách kỹ năng hiện ở Job Detail, `JobDetail.jsx:81`) |
| Interview Setup (general / Job Post) | AI Interview Setup |
| AI Interview Room (avatar) | AI Interview Room |
| Interview Result (SHRM/DDI + rubric) | Interview Feedback |
| Job Post List / Job Post Detail & Gap | Job List / Job Detail |
| Mentorship Request (Job Post · goals · time) | Hành động "Post Open Request (goals · optional job)" |
| My Requests / Detail | Mentorship Requests / Request Detail |
| Session Meeting Room | Meeting Room |
| Checkout (bank transfer QR) / Payment Result | Checkout / Payment Success |
| Rate Mentor | Mentor Review (là màn `/review/:sessionId`, không phải modal) |

### Cột trái

Candidate sau đăng nhập về `/` (Home), không về `/dashboard` (`frontend/src/app/utils/auth/auth.js:213, 274-275`). `/dashboard` không có trong navbar, chỉ tới sau thanh toán (`Checkout.jsx:1804`). Vì vậy cột trái của sơ đồ là "Candidate Navbar & Account Menu" (menu ngang + menu avatar, `Navbar.jsx:283-326`), còn Candidate Dashboard là một màn trong cụm Account.

## 3. Mentor (`3.1.1.c-mentor.drawio`)

### Kết luận các điểm nghi

| Điểm nghi | Kết luận | Bằng chứng |
|:----------|:---------|:-----------|
| "Availability, Price & Trial Slots" có trial slots | **Không có trial slots.** Lịch rảnh ở Schedule & Availability. Đổi giá không ở đây mà qua "Request Price Change" ở Finance (admin duyệt). | `grep -i trialSlot` trên `frontend/src/app`, `backend/src/models`: 0 kết quả. `routes.js:215,223`, `frontend/src/app/api/mentorApi.js` (`request-price-change`) |
| "Assessment Form (SHRM/DDI 1-5)" | **Không có form đánh giá riêng.** Sau buổi đánh giá 0đ mentor dựng lộ trình trong Learning Path Editor. Thang điểm năng lực là **0-5** (form kết quả buổi lộ trình). | `backend/src/models/LearningPathSession.js:22`, `frontend/src/app/components/learningPath/SessionOutcomeForm.jsx:162-169` |
| "Learning Plan Builder (2-12 sessions)" | **Sai.** Lộ trình cần **ít nhất 1 buổi**, giá trọn gói. Đổi tên Learning Path Editor. | `backend/src/services/learningPathsService.js:323` |
| "revise plan (2nd retake)" là buổi bổ sung có phí | **Có.** Không đạt lần đầu: buổi học lại 0đ tự tạo. Học lại vẫn không đạt: mentor đề xuất buổi bổ sung có phí (`pending_payment`). | `backend/src/services/learningPathSessionsService.js:6-7, 398`, `MentorSessionFeedback.jsx:115` |
| Chỉ mentor được dời lịch, trước ≥ 24 giờ | **Có.** Route dời lịch của mentor; route của ứng viên luôn trả 400. | `backend/src/routes/bookings.js:18,25`, `backend/src/services/bookingsService.js:64-78, 2311-2318` |

### Bỏ

| Màn / hành động cũ | Lý do |
|:-------------------|:------|
| Decline + Reason | Không có thao tác từ chối yêu cầu. Mentor gửi hoặc rút offer (`/offers/:offerId/withdraw`). `backend/src/routes/mentorshipRequests.js:26-28` |
| Schedule Trial, Trial Session Room | Đổi thành "Schedule 0 VND Assessment Session" + Meeting Room chung. |
| Assessment Form | Không có (xem trên). |
| My Learners / Plans, Learner Plan Detail | Không có màn "học viên" riêng; danh sách là Learning Paths, chi tiết là Learning Path Editor (`/mentor/learning-paths/:pathId` chuyển về `/edit`, `routes.js:222`). |
| Schedule Free Retake | Buổi học lại 0đ được hệ thống tạo khi ghi "not passed" lần đầu, không phải mentor hẹn tay. |
| Notifications (màn) | Dropdown, vẽ thành hành động. |

### Thêm

Meeting Detail (`/mentor/meeting-detail/:sessionId`), Meeting Room, Course Editor (đã có), Profile. Tách "Analytics & Reviews" thành hai màn.

### Đổi tên

| Cũ | Mới |
|:---|:----|
| Availability, Price & Trial Slots | Schedule & Availability |
| Mentorship Requests / Request Detail (profile snapshot) | Mentee Requests / Mentee Request Detail (nhãn menu "Nhu cầu mentee") |
| Learning Plan Builder | Learning Path Editor |
| Session Feedback Form (criteria · Pass / Not) | Session Feedback (scores 0-5 · passed / not passed) |
| Earnings (pending · available) | Finance |
| Session Meeting Room | Meeting Room |

## 4. Platform Moderator (`3.1.1.d-platform-moderator.drawio`)

### Kết luận các điểm nghi

| Điểm nghi | Kết luận | Bằng chứng |
|:----------|:---------|:-----------|
| "Template Job Post Editor" tồn tại | **Không.** Không có route, API moderator nào về template. | `routes.js:294-310`; `grep -i template` trên `backend/src/routes/moderator.js` và `pages/moderator`: 0 kết quả |
| "CV-JD Matching Check", "Extraction Evaluation", "Match Thresholds" | **Không.** Không có route moderator, không có API ngưỡng. | `grep -i "threshold\|extraction"` trên `pages/moderator` và `routes/moderator.js`: 0 kết quả |
| Thiếu duyệt tầng 2 câu doanh nghiệp | **Có màn, đã thêm** (Company Questions, CO-16). | `routes.js:302` |
| Thiếu `job-reports` | **Có màn, đã thêm** (Job Post Reports, JB-17). | `routes.js:303` |
| Thiếu `rubrics` | **Có màn** (sơ đồ cũ đã có Rubric Review Queue). | `routes.js:304` |
| Thiếu `quality` | **Có màn** (sơ đồ cũ đã có AI Quality Dashboard). | `routes.js:307` |
| Thiếu `ai-improvements` | **Có màn** (sơ đồ cũ có "Prompt Proposals"), đổi tên AI Improvements. | `routes.js:308` |
| Thiếu rollback prompt version | **Có, là hành động** "Rollback" trong AI Improvements, không phải màn. | `ModeratorAiImprovements.jsx:40, 525-527` |

### Bỏ

| Màn cũ | Lý do |
|:-------|:------|
| Question Detail, Rubric Review Detail, Proposal Detail, Course Preview | Không có route chi tiết; xử lý trong panel của trang danh sách. |
| Prompt Versions | Không có màn. Đổi bản prompt active bằng script `backend/src/scripts/activatePromptVersion.js` hoặc qua duyệt / rollback ở AI Improvements; Quality Dashboard lọc theo version. |
| CV-JD Matching Check, Extraction Evaluation, Match Thresholds, Template Job Post Editor | Không tồn tại. |

### Thêm

Company Questions (tier 2 review), Job Post Reports, Profile, Settings; hành động Claim, AI Pre-review, Run Backtest, Rollback.

### Đổi tên

| Cũ | Mới |
|:---|:----|
| Platform Moderator Dashboard | Cột trái "Platform Moderator Workspace (sidebar)". Không có trang dashboard: `/moderator` chuyển tiếp `/moderator/queue` (`routes.js:299`). |
| Rubric Review Queue | Rubric Review |
| Moderation Item | Queue Item |
| Prompt Proposals (nightly job) | AI Improvements |
| Job Post Moderation | Job Post Reports |
| Publish / Return (rubric) | Approve / Return |

## 5. Company Moderator (`3.1.1.e-company-moderator.drawio`)

Không có ảnh cũ để so từng ô (xem mục 0).

| Điểm nghi | Kết luận | Bằng chứng |
|:----------|:---------|:-----------|
| "Positions & Competencies", "Position Editor" tồn tại | **Không.** Nhóm vị trí đọc từ `config/roleCategories.json` (`GET /api/role-categories`), năng lực từ `config/competencies.json` (`GET /api/competencies`); công ty không sửa được. | `routes.js:312-330`; router `/api/company` không có route position (`backend/src/routes/company.js`) |
| Thiếu các màn Company Interview Practice | **Có màn, đã thêm:** Practice Program Editor (CP-12a), Practice Packages, Practice Package Detail, Company Practice Meeting Room, Practice Finance (CP-12b), Guest Practice Meeting Room (CP-07). | `routes.js:252, 322-326, 250` |
| Thiếu trang nhận lời mời `/company-invite/:token` | **Có màn.** Vẽ ở sơ đồ Public & Auth (trang công khai, kết thúc bằng lục giác "→ Company Overview"). | `routes.js:311`, `CompanyInviteAccept.jsx:101` |

Màn trên sơ đồ: Company Overview (cột trái), Interview Questions, Rubrics, Job Posts, Practice Program Editor, Applications, Application Detail, Practice Packages, Practice Package Detail, Company Practice Meeting Room, Guest Practice Meeting Room, Practice Finance, Profile, Settings. Sau đăng nhập vào `/company` → `/company/overview` (`routes.js:317`).

## 6. Public & Authentication (`3.1.1.f-public-auth.drawio`)

| Điểm nghi | Kết luận | Bằng chứng |
|:----------|:---------|:-----------|
| Có chặn đăng nhập khi chưa xác thực email | **Không chặn đăng nhập.** `loginUser` không đọc `isEmailVerified`. Tài khoản chưa xác minh chỉ bị chặn **thanh toán và gửi yêu cầu mentor** (403 `email_not_verified`), và chỉ khi server có cấu hình gửi mail. Tài khoản Google coi như đã xác minh. | `backend/src/services/authService.js:581-647`, `backend/src/middleware/requireVerifiedEmail.js:1-27`, các route: `bookings.js:12`, `cart.js:13`, `payments.js:10-11`, `learningPaths.js:77`, `companyPractices.js:57`, `jobs.js:52`, `mentorshipRequests.js:20` |
| Điều hướng sau đăng nhập | Candidate → `/` hoặc `?redirect` an toàn; Mentor → `/mentor/dashboard`; Admin → `/admin`; Platform Moderator → `/moderator` (chuyển tiếp `/moderator/queue`); Company Moderator → `/company` (chuyển tiếp `/company/overview`). Mỗi role chỉ giữ `?redirect` thuộc khu của mình. | `frontend/src/app/utils/auth/auth.js:241-276`, `routes.js:299, 317` |
| Đăng ký xong có tự đăng nhập | **Không.** Chuyển `/login?registered=1`. Không đăng ký thẳng role mentor. | `Register.jsx:84-88`, `backend/src/services/authService.js:465-469` |

Sơ đồ có 5 lục giác đích: Candidate Home, Mentor Dashboard, Admin Dashboard, Platform Moderator Queue, Company Overview.

## 7. Số màn trên sơ đồ (đếm tự động bởi `build_screen_flows.py`)

| Sơ đồ | Số màn | Ghi chú |
|:------|-------:|:--------|
| 3.1.1.a Admin | 26 | Tính cả Admin Dashboard |
| 3.1.1.b Candidate | 41 | Cột trái là menu, không tính |
| 3.1.1.c Mentor | 16 | Tính cả Mentor Dashboard |
| 3.1.1.d Platform Moderator | 11 | Cột trái là sidebar, không tính |
| 3.1.1.e Company Moderator | 14 | Tính cả Company Overview |
| 3.1.1.f Public & Auth | 17 | Tính cả Home; một ô gộp nhiều màn tĩnh tính từng màn |

Màn có trong inventory nhưng không vẽ (màn phụ): `/avatar-demo`, `/interview/gender` (archived), `/payment-return`, `/payment-failure` (cổng stub), `/admin/settings` (ẩn khỏi menu), các route chỉ chuyển hướng, 404.

## 8. Màn "theo spec" chưa có code

Không có. Mọi màn Company Interview Practice (CP-07, CP-12a, CP-12b, CP-13a, CP-13b, CP-14) đã có route. Các task FE còn mở trong `docs/plan/TASKS.md` (AI-14, AI-17, DOC-01) không tạo màn mới.

## 9. Cần nhóm xác nhận

1. **Interview History.** Sơ đồ cũ có màn này. Code có `components/interview/InterviewHistoryPanel.jsx` (gọi `fetchInterviewSessions`) nhưng không trang nào dùng và không có route. Ứng viên hiện không xem lại được buổi phỏng vấn AI cũ trên giao diện. Report nên bỏ màn này (như sơ đồ mới) hay nhóm định gắn panel vào một trang?
2. **Candidate Dashboard.** `/dashboard` có trang thật nhưng không có trong navbar; sau đăng nhập ứng viên về `/`. Report gọi trang nào là "Candidate Dashboard"? Sơ đồ mới để cột trái là menu, Dashboard là một màn trong cụm Account.
3. **Kết quả buổi đánh giá 0đ.** Không thấy form ghi kết quả riêng cho buổi `assessment`; `SessionOutcomeForm` chỉ dùng cho buổi lộ trình. Mentor ghi nhận đánh giá đầu vào ở đâu (nhận xét trong Learning Path Editor, hay chưa làm)? Nếu SRS có use case "Assessment Form" thì cần sửa theo.
4. **Admin và `/admin/content/courses`.** Route chuyển hướng sang `/moderator/courses`, nhưng admin bị `moderatorLoader` đẩy về trang đăng nhập. Đây là link chết (ngoài phạm vi task này, không sửa code). Có cần ghi thành đề xuất sửa không?
5. **Email chưa xác minh.** Chính sách hiện tại: cho đăng nhập, chỉ chặn thanh toán và gửi yêu cầu mentor, và **không chặn khi server chưa cấu hình mail**. SRS (BR-01) có mô tả đúng như vậy không?
6. **Ảnh cũ của Company Moderator và Public & Auth** không có trong repo. Nếu nhóm còn bản gốc (draw.io / Figma), gửi lại để so từng ô.
7. **Trial Interview.** `/interview/trial` không có link trong navbar; chưa xác định được nút nào mở trang này. Sơ đồ vẽ đi từ cột trái. Nhóm xác nhận lối vào (landing, email, link marketing)?
