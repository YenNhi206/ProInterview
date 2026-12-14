# Class & Sequence Diagram — luồng chính (v2)

Vẽ lại ngày 14/12/2026 từ code nhánh `main` (66d02b15). Nguồn PlantUML ở `src/`, ảnh ở `png/` và `svg/`, bảng đối chiếu từng use case ở `mapping/`. Vẽ lại ảnh: `powershell -File render.ps1` (cần Java 8+ và `plantuml.jar`, truyền `-Jar <đường dẫn>`).

Tác nhân chính: Candidate, Mentor, Company Moderator. Thêm 3 luồng của Admin / Platform Moderator (3.17.7, 3.25.1, 3.26.3) vì là điểm nhấn kiểm duyệt của capstone. Các thao tác phụ (xác thực phụ, xem, CRUD, hủy/dời, vào phòng họp, job tự chạy) không có diagram riêng; lý do từng mục ghi ngay dưới tiêu đề của mục đó trong docs/report/SDD.md. Mục 3.30.6 Confirm Booking by Mentor bị sót trong bảng phân loại ban đầu, đã xếp vào Phụ (bước chuyển pending → confirmed giữa 3.30.1 và 3.30.7).

## Danh sách

| Use case | Tác nhân | Message | Class | Sequence | Đối chiếu |
|:--|:--|--:|:--|:--|:--|
| 3.1.1 Sign Up | Candidate | 19 | [png](png/3.1.1_SignUp_Class.png) · [svg](svg/3.1.1_SignUp_Class.svg) | [png](png/3.1.1_SignUp_Sequence.png) · [svg](svg/3.1.1_SignUp_Sequence.svg) | [md](mapping/3.1.1_SignUp.md) |
| 3.1.3 Sign In | Candidate, Mentor, Company Moderator | 27 | [png](png/3.1.3_SignIn_Class.png) · [svg](svg/3.1.3_SignIn_Class.svg) | [png](png/3.1.3_SignIn_Sequence.png) · [svg](svg/3.1.3_SignIn_Sequence.svg) | [md](mapping/3.1.3_SignIn.md) |
| 3.3.1 Upload & Analyze CV | Candidate | 17 | [png](png/3.3.1_UploadAnalyzeCV_Class.png) · [svg](svg/3.3.1_UploadAnalyzeCV_Class.svg) | [png](png/3.3.1_UploadAnalyzeCV_Sequence.png) · [svg](svg/3.3.1_UploadAnalyzeCV_Sequence.svg) | [md](mapping/3.3.1_UploadAnalyzeCV.md) |
| 3.3.6 Match CV with JD | Candidate | 17 | [png](png/3.3.6_MatchCVWithJD_Class.png) · [svg](svg/3.3.6_MatchCVWithJD_Class.svg) | [png](png/3.3.6_MatchCVWithJD_Sequence.png) · [svg](svg/3.3.6_MatchCVWithJD_Sequence.svg) | [md](mapping/3.3.6_MatchCVWithJD.md) |
| 3.4.1 Start Interview Session | Candidate | 22 | [png](png/3.4.1_StartInterviewSession_Class.png) · [svg](svg/3.4.1_StartInterviewSession_Class.svg) | [png](png/3.4.1_StartInterviewSession_Sequence.png) · [svg](svg/3.4.1_StartInterviewSession_Sequence.svg) | [md](mapping/3.4.1_StartInterviewSession.md) |
| 3.4.2 Answer Interview Question | Candidate | 15 | [png](png/3.4.2_AnswerInterviewQuestion_Class.png) · [svg](svg/3.4.2_AnswerInterviewQuestion_Class.svg) | [png](png/3.4.2_AnswerInterviewQuestion_Sequence.png) · [svg](svg/3.4.2_AnswerInterviewQuestion_Sequence.svg) | [md](mapping/3.4.2_AnswerInterviewQuestion.md) |
| 3.4.4 Evaluate Interview | Candidate | 26 | [png](png/3.4.4_EvaluateInterview_Class.png) · [svg](svg/3.4.4_EvaluateInterview_Class.svg) | [png](png/3.4.4_EvaluateInterview_Sequence.png) · [svg](svg/3.4.4_EvaluateInterview_Sequence.svg) | [md](mapping/3.4.4_EvaluateInterview.md) |
| 3.4.7 Generate Follow-up Questions | Candidate (Pro) | 26 | [png](png/3.4.7_GenerateFollowUpQuestions_Class.png) · [svg](svg/3.4.7_GenerateFollowUpQuestions_Class.svg) | [png](png/3.4.7_GenerateFollowUpQuestions_Sequence.png) · [svg](svg/3.4.7_GenerateFollowUpQuestions_Sequence.svg) | [md](mapping/3.4.7_GenerateFollowUpQuestions.md) |
| 3.8.1 Submit Mentorship Request | Candidate | 20 | [png](png/3.8.1_SubmitMentorshipRequest_Class.png) · [svg](svg/3.8.1_SubmitMentorshipRequest_Class.svg) | [png](png/3.8.1_SubmitMentorshipRequest_Sequence.png) · [svg](svg/3.8.1_SubmitMentorshipRequest_Sequence.svg) | [md](mapping/3.8.1_SubmitMentorshipRequest.md) |
| 3.8.3 Send Offer | Mentor | 20 | [png](png/3.8.3_SendOffer_Class.png) · [svg](svg/3.8.3_SendOffer_Class.svg) | [png](png/3.8.3_SendOffer_Sequence.png) · [svg](svg/3.8.3_SendOffer_Sequence.svg) | [md](mapping/3.8.3_SendOffer.md) |
| 3.8.6 Build Learning Path | Mentor | 25 | [png](png/3.8.6_BuildLearningPath_Class.png) · [svg](svg/3.8.6_BuildLearningPath_Class.svg) | [png](png/3.8.6_BuildLearningPath_Sequence.png) · [svg](svg/3.8.6_BuildLearningPath_Sequence.svg) | [md](mapping/3.8.6_BuildLearningPath.md) |
| 3.8.11 Select Offer | Candidate | 22 | [png](png/3.8.11_SelectOffer_Class.png) · [svg](svg/3.8.11_SelectOffer_Class.svg) | [png](png/3.8.11_SelectOffer_Sequence.png) · [svg](svg/3.8.11_SelectOffer_Sequence.svg) | [md](mapping/3.8.11_SelectOffer.md) |
| 3.9.2 Upgrade Plan by Bank Transfer | Candidate | 18 | [png](png/3.9.2_UpgradePlan_Class.png) · [svg](svg/3.9.2_UpgradePlan_Class.svg) | [png](png/3.9.2_UpgradePlan_Sequence.png) · [svg](svg/3.9.2_UpgradePlan_Sequence.svg) | [md](mapping/3.9.2_UpgradePlan.md) |
| 3.9.4 Confirm Payment via SePay Webhook | SePay | 27 | [png](png/3.9.4_ConfirmPaymentSePay_Class.png) · [svg](svg/3.9.4_ConfirmPaymentSePay_Class.svg) | [png](png/3.9.4_ConfirmPaymentSePay_Sequence.png) · [svg](svg/3.9.4_ConfirmPaymentSePay_Sequence.svg) | [md](mapping/3.9.4_ConfirmPaymentSePay.md) |
| 3.10.5 Learn Lesson & Update Progress | Candidate | 26 | [png](png/3.10.5_LearnLesson_Class.png) · [svg](svg/3.10.5_LearnLesson_Class.svg) | [png](png/3.10.5_LearnLesson_Sequence.png) · [svg](svg/3.10.5_LearnLesson_Sequence.svg) | [md](mapping/3.10.5_LearnLesson.md) |
| 3.11.4 Checkout Cart | Candidate | 25 | [png](png/3.11.4_CheckoutCart_Class.png) · [svg](svg/3.11.4_CheckoutCart_Class.svg) | [png](png/3.11.4_CheckoutCart_Sequence.png) · [svg](svg/3.11.4_CheckoutCart_Sequence.svg) | [md](mapping/3.11.4_CheckoutCart.md) |
| 3.14.1 Apply as Mentor | Candidate | 25 | [png](png/3.14.1_ApplyAsMentor_Class.png) · [svg](svg/3.14.1_ApplyAsMentor_Class.svg) | [png](png/3.14.1_ApplyAsMentor_Sequence.png) · [svg](svg/3.14.1_ApplyAsMentor_Sequence.svg) | [md](mapping/3.14.1_ApplyAsMentor.md) |
| 3.15.3 Submit Course for Review | Mentor | 17 | [png](png/3.15.3_SubmitCourseForReview_Class.png) · [svg](svg/3.15.3_SubmitCourseForReview_Class.svg) | [png](png/3.15.3_SubmitCourseForReview_Sequence.png) · [svg](svg/3.15.3_SubmitCourseForReview_Sequence.svg) | [md](mapping/3.15.3_SubmitCourseForReview.md) |
| 3.16.4 Request Payout | Mentor | 22 | [png](png/3.16.4_RequestPayout_Class.png) · [svg](svg/3.16.4_RequestPayout_Class.svg) | [png](png/3.16.4_RequestPayout_Sequence.png) · [svg](svg/3.16.4_RequestPayout_Sequence.svg) | [md](mapping/3.16.4_RequestPayout.md) |
| 3.17.7 Resolve Moderation Item | Platform Moderator | 25 | [png](png/3.17.7_ResolveModerationItem_Class.png) · [svg](svg/3.17.7_ResolveModerationItem_Class.svg) | [png](png/3.17.7_ResolveModerationItem_Sequence.png) · [svg](svg/3.17.7_ResolveModerationItem_Sequence.svg) | [md](mapping/3.17.7_ResolveModerationItem.md) |
| 3.23.2 Find Best-Fit CV for JD | Candidate | 19 | [png](png/3.23.2_FindBestFitCV_Class.png) · [svg](svg/3.23.2_FindBestFitCV_Class.svg) | [png](png/3.23.2_FindBestFitCV_Sequence.png) · [svg](svg/3.23.2_FindBestFitCV_Sequence.svg) | [md](mapping/3.23.2_FindBestFitCV.md) |
| 3.24.1 Publish Job Post | Company Moderator | 27 | [png](png/3.24.1_PublishJobPost_Class.png) · [svg](svg/3.24.1_PublishJobPost_Class.svg) | [png](png/3.24.1_PublishJobPost_Sequence.png) · [svg](svg/3.24.1_PublishJobPost_Sequence.svg) | [md](mapping/3.24.1_PublishJobPost.md) |
| 3.24.4 Apply to Job | Candidate | 26 | [png](png/3.24.4_ApplyToJob_Class.png) · [svg](svg/3.24.4_ApplyToJob_Class.svg) | [png](png/3.24.4_ApplyToJob_Sequence.png) · [svg](svg/3.24.4_ApplyToJob_Sequence.svg) | [md](mapping/3.24.4_ApplyToJob.md) |
| 3.24.5 Review Applications | Company Moderator | 26 | [png](png/3.24.5_ReviewApplications_Class.png) · [svg](svg/3.24.5_ReviewApplications_Class.svg) | [png](png/3.24.5_ReviewApplications_Sequence.png) · [svg](svg/3.24.5_ReviewApplications_Sequence.svg) | [md](mapping/3.24.5_ReviewApplications.md) |
| 3.25.1 Create Company & Invite Moderator | Admin | 29 | [png](png/3.25.1_CreateCompanyInvite_Class.png) · [svg](svg/3.25.1_CreateCompanyInvite_Class.svg) | [png](png/3.25.1_CreateCompanyInvite_Sequence.png) · [svg](svg/3.25.1_CreateCompanyInvite_Sequence.svg) | [md](mapping/3.25.1_CreateCompanyInvite.md) |
| 3.26.2 Build Company Rubric | Company Moderator | 26 | [png](png/3.26.2_BuildCompanyRubric_Class.png) · [svg](svg/3.26.2_BuildCompanyRubric_Class.svg) | [png](png/3.26.2_BuildCompanyRubric_Sequence.png) · [svg](svg/3.26.2_BuildCompanyRubric_Sequence.svg) | [md](mapping/3.26.2_BuildCompanyRubric.md) |
| 3.26.3 Approve or Return Company Rubric | Platform Moderator | 21 | [png](png/3.26.3_ApproveCompanyRubric_Class.png) · [svg](svg/3.26.3_ApproveCompanyRubric_Class.svg) | [png](png/3.26.3_ApproveCompanyRubric_Sequence.png) · [svg](svg/3.26.3_ApproveCompanyRubric_Sequence.svg) | [md](mapping/3.26.3_ApproveCompanyRubric.md) |
| 3.26.4 Generate Company Questions | Company Moderator | 24 | [png](png/3.26.4_GenerateCompanyQuestions_Class.png) · [svg](svg/3.26.4_GenerateCompanyQuestions_Class.svg) | [png](png/3.26.4_GenerateCompanyQuestions_Sequence.png) · [svg](svg/3.26.4_GenerateCompanyQuestions_Sequence.svg) | [md](mapping/3.26.4_GenerateCompanyQuestions.md) |
| 3.28.3 Record Session Outcome | Mentor | 25 | [png](png/3.28.3_RecordSessionOutcome_Class.png) · [svg](svg/3.28.3_RecordSessionOutcome_Class.svg) | [png](png/3.28.3_RecordSessionOutcome_Sequence.png) · [svg](svg/3.28.3_RecordSessionOutcome_Sequence.svg) | [md](mapping/3.28.3_RecordSessionOutcome.md) |
| 3.28.6 Accept or Request Revision of Learning Path | Candidate | 26 | [png](png/3.28.6_AcceptLearningPath_Class.png) · [svg](svg/3.28.6_AcceptLearningPath_Class.svg) | [png](png/3.28.6_AcceptLearningPath_Sequence.png) · [svg](svg/3.28.6_AcceptLearningPath_Sequence.svg) | [md](mapping/3.28.6_AcceptLearningPath.md) |
| 3.28.7 Schedule Learning Path Session | Candidate | 26 | [png](png/3.28.7_ScheduleLearningPathSession_Class.png) · [svg](svg/3.28.7_ScheduleLearningPathSession_Class.svg) | [png](png/3.28.7_ScheduleLearningPathSession_Sequence.png) · [svg](svg/3.28.7_ScheduleLearningPathSession_Sequence.svg) | [md](mapping/3.28.7_ScheduleLearningPathSession.md) |
| 3.29.1 Configure Practice Program | Company Moderator | 16 | [png](png/3.29.1_ConfigurePracticeProgram_Class.png) · [svg](svg/3.29.1_ConfigurePracticeProgram_Class.svg) | [png](png/3.29.1_ConfigurePracticeProgram_Sequence.png) · [svg](svg/3.29.1_ConfigurePracticeProgram_Sequence.svg) | [md](mapping/3.29.1_ConfigurePracticeProgram.md) |
| 3.29.2 Start Practice Package | Candidate | 25 | [png](png/3.29.2_StartPracticePackage_Class.png) · [svg](svg/3.29.2_StartPracticePackage_Class.svg) | [png](png/3.29.2_StartPracticePackage_Sequence.png) · [svg](svg/3.29.2_StartPracticePackage_Sequence.svg) | [md](mapping/3.29.2_StartPracticePackage.md) |
| 3.29.4 Schedule Practice Round | Company Moderator, Candidate | 26 | [png](png/3.29.4_SchedulePracticeRound_Class.png) · [svg](svg/3.29.4_SchedulePracticeRound_Class.svg) | [png](png/3.29.4_SchedulePracticeRound_Sequence.png) · [svg](svg/3.29.4_SchedulePracticeRound_Sequence.svg) | [md](mapping/3.29.4_SchedulePracticeRound.md) |
| 3.29.6 Record Round Outcome | Company Moderator | 26 | [png](png/3.29.6_RecordRoundOutcome_Class.png) · [svg](svg/3.29.6_RecordRoundOutcome_Class.svg) | [png](png/3.29.6_RecordRoundOutcome_Sequence.png) · [svg](svg/3.29.6_RecordRoundOutcome_Sequence.svg) | [md](mapping/3.29.6_RecordRoundOutcome.md) |
| 3.30.1 Book Mentor | Candidate | 24 | [png](png/3.30.1_BookMentor_Class.png) · [svg](svg/3.30.1_BookMentor_Class.svg) | [png](png/3.30.1_BookMentor_Sequence.png) · [svg](svg/3.30.1_BookMentor_Sequence.svg) | [md](mapping/3.30.1_BookMentor.md) |
| 3.30.7 Complete Booking & Save Notes | Mentor | 27 | [png](png/3.30.7_CompleteBooking_Class.png) · [svg](svg/3.30.7_CompleteBooking_Class.svg) | [png](png/3.30.7_CompleteBooking_Sequence.png) · [svg](svg/3.30.7_CompleteBooking_Sequence.svg) | [md](mapping/3.30.7_CompleteBooking.md) |

## Tự kiểm tra

- [x] Không có diagram cho thao tác phụ.
- [x] Không có middleware, helper format, logging trong diagram (kiểm tra inline thể hiện bằng guard của `alt`).
- [x] Message gọi hàm trong Sequence khớp 100% với phương thức trong Class cùng use case, và ngược lại (kiểm bằng script cho cả 37 use case).
- [x] Phương thức ghi đủ tham số và kiểu trả về; phương thức dùng ở nhiều use case có cùng chữ ký (`findCandidateBookingConflict`, `deliverNotification`, `isValidCompetencyKey`, `findPublicJob`, `callLLM` trên `LLMProvider`).
- [x] Kiểm tra lỗi đặt trước bước ghi DB, gửi email, gọi thanh toán.
- [x] Toàn bộ trắng đen, Arial, dùng chung `_style_class.iuml` / `_style_seq.iuml`.
- [ ] Số message: mục tiêu 10–20 chỉ đạt ở 10/37 use case. 22 use case có 21–26 message; 5 use case vượt 26: 3.1.3 (27), 3.9.4 (27), 3.24.1 (27), 3.30.7 (27), 3.25.1 (29). Lý do: nhiều nhánh lỗi có mã HTTP khác nhau, hoặc luồng gồm 2 request.

## [ĐỀ XUẤT] — chỗ code thiếu so với nghiệp vụ

1. **3.26.3 Approve Company Rubric:** API duyệt không kiểm tra rubric đang `pending_review`, gọi thẳng API vẫn duyệt được rubric `draft`/`rejected`/`archived`. Duyệt hoặc trả lại không gửi thông báo cho Company Moderator.
2. **3.25.1 Create Company & Invite:** code không gửi email lời mời, chỉ trả `inviteUrl` để Admin tự gửi. Đề xuất thêm `EmailService.sendCompanyInviteEmail`. Diagram không vẽ EmailService.

## Chỗ code khác mô tả use case trong SDD.md

- 3.4.1: video avatar do FE gọi riêng sau khi tạo buổi (`/api/ai/config`, `pregen-baseline`, `pregenerate`), không nằm trong luồng tạo buổi.
- 3.4.4: có thêm khóa chống chấm song song (429), chặn buổi đã bỏ dở (409), trả kết quả cũ nếu đã chấm.
- 3.17.7: trang không có bước Claim trước Resolve (SDD tách riêng 3.17.6).
- 3.8.11: đặt buổi đánh giá 0đ (3.8.4) là request riêng của Mentor (`accept-assessment`).
- 3.28.3: phản hồi buổi (3.7.4) gửi chung body với ghi kết quả buổi lộ trình.
- 3.29.1: gói bán được khi công ty chưa khai báo lịch rảnh.
- 3.29.4: giờ HR đề xuất không bị kiểm theo lịch rảnh công ty; chỉ kiểm trùng giờ cùng tin, giờ ứng viên đã từ chối, và trùng lịch ứng viên.
- 3.29.6: vắng mặt dùng API riêng `no-show`, không qua luồng ghi đạt / không đạt.
- 3.9.2, 3.30.1: mã chuyển khoản `PI…` sinh ở FE; 3.11.4 sinh ở BE.
- 3.15.3: khóa học do Platform Moderator duyệt, giao diện mentor ghi "admin duyệt".
- Nhiều router không có lớp Controller (`/api/mentorship-requests`, `/api/learning-paths`, `/api/company-practices`, `/api/cart`, `/api/applications`, `cvMatch.js`): diagram nối Router → Service.

## Bảng đối chiếu message ↔ code

### 3.1.1 Sign Up — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Register | handleRegister(e) | Y | frontend/src/app/pages/auth/Register.jsx:60 |
| 2 | AuthRouter | POST /api/auth/register(body) | Y | backend/src/routes/auth.js:20 |
| 3 | AuthController | register(req, res) | Y | backend/src/controllers/authController.js:7 |
| 4 | AuthService | registerUser(body) | Y | backend/src/services/authService.js:441 |
| 9 | User | findOne({ email }) | Y | backend/src/services/authService.js:486 |
| 13 | User | create({ ... }) | Y | backend/src/services/authService.js:499 |
| 15 | EmailService | sendVerificationEmail(email, name, verifyUrl) | Y | backend/src/services/emailService.js:206 |

Message trả về (5–8, 10–12, 14, 16–19) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authWriteLimiter`, `asyncHandler` (middleware); `passwordLengthError`, `sha256Hex`, `bcrypt.hash`, `crypto.randomBytes` (helper kỹ thuật, kiểm tra độ dài mật khẩu thể hiện bằng guard `Invalid input`); nhánh `role = admin` với `ADMIN_INVITE_CODE` (chỉ dùng tạo admin, không thuộc tác nhân Candidate).

**[ĐỀ XUẤT]:** không có.

### 3.1.3 Sign In — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Login | handleLogin(e) | Y | frontend/src/app/pages/auth/Login.jsx:57 |
| 2 | AuthRouter | POST /api/auth/login(body) | Y | backend/src/routes/auth.js:23 |
| 3 | AuthController | login(req, res) | Y | backend/src/controllers/authController.js:55 |
| 4 | AuthService | loginUser(body, req) | Y | backend/src/services/authService.js:581 |
| 7 | User | findOne({ email }) | Y | backend/src/services/authService.js:591 |
| 15 | User | save() (sai mật khẩu: tăng `failedLoginAttempts`, đặt `lockUntil`) | Y | backend/src/services/authService.js:625 |
| 19 | AuthService | pushNewSession(user, req) | Y | backend/src/services/authService.js:91 (gọi ở :634) |
| 21 | User | save() (đăng nhập đúng: reset đếm, ghi `lastLoginAt`, thêm `authSessions`) | Y | backend/src/services/authService.js:635 |
| 23 | AuthService | issueAccessToken(user) | Y | backend/src/services/authService.js:111 (gọi ở :637) |

Message trả về (5–6, 8–14, 16–18, 20, 22, 24–27) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authWriteLimiter`, `asyncHandler` (middleware); hàm `loginUser` ở `frontend/src/app/utils/auth/auth.js:353` (bọc `fetch`, lưu token vào `localStorage` bằng `persistLoginPayload`); `bcrypt.compare` (helper kỹ thuật, thể hiện bằng guard `Sai mật khẩu` / `Mật khẩu đúng`); `trimAuthSessions`, `hashRefreshSecret`, `clientMeta` bên trong `pushNewSession`; `jwt.sign` bên trong `issueAccessToken`; `accessExpiresInSeconds`, `toPublicUser` (format response); nhánh `JWT_SECRET` chưa cấu hình trả 503 (lỗi cấu hình server, không thuộc luồng nghiệp vụ). Hai nhánh 401 "email không tồn tại" (kiểm tra ngay sau `findOne`) và "tài khoản chưa có mật khẩu" (kiểm tra sau khóa/isActive) gộp vào một guard vì cùng mã 401. Đăng nhập Google (`POST /api/auth/google`) là use case 3.1.4.

**[ĐỀ XUẤT]:** không có.

### 3.3.1 Upload & Analyze CV — đối chiếu message với code

Luồng vẽ theo chế độ "Phân tích theo ngành nghề" (`/cv-analysis/field`): ứng viên chỉ tải CV lên, không kèm JD. Chế độ CV + JD là use case 3.3.6.

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CVAnalysis (Page) | handleAnalyze() | Y | frontend/src/app/pages/cv/CVAnalysis.jsx:463 (gọi API ở :752) |
| 2 | CvMatchRouter | POST /api/cv/analyze/field(resume, field) | Y | backend/src/routes/cvMatch.js:178 |
| 5 | CvAnalysisRunService | startAnalysisRun({ userId, endpoint, cvFileName, field }) | Y | backend/src/services/cvAnalysisRunService.js:42 (gọi ở routes/cvMatch.js:76) |
| 6 | CVAnalysis (Entity) | create({ ... }) | Y | backend/src/services/cvAnalysisRunService.js:64 |
| 9 | CvAnalyzer | POST /analyze/field(resume, field) | Y | cv_jd_matching/main.py:294–295 (`analyze_field`); Express gọi ở backend/src/routes/cvMatch.js:33 (`callAnalyzer`) |
| 11 | CvAnalysisRunService | finishAnalysisRun(analysisId, { userId, ok, durationMs, raw }) | Y | backend/src/services/cvAnalysisRunService.js:95 (gọi ở routes/cvMatch.js:90) |

Message trả về (3–4, 7–8, 10, 12–17) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `cvAnalyzeLimiter`, `multer upload.fields`, `asyncHandler` (middleware); `requireCvAnalysisQuota` (`backend/src/utils/planGuard.js:100`, middleware, thể hiện bằng guard `Hết lượt phân tích CV` → 403); hàm nội bộ của router `proxyToAnalyzer` (cvMatch.js:73) và `callAnalyzer` (cvMatch.js:21), vẽ thẳng thành lời gọi Router → Service / External vì `cvMatch.js` không có controller; `User.findById` lấy `plan` để tính `planAtTime` và nhánh dùng lại bản ghi cũ `CVAnalysis.findOneAndUpdate` trong `startAnalysisRun` (chế độ ngành nghề FE không gửi `analysisId`); bên trong `finishAnalysisRun` (message phụ trừ quota): `CVAnalysis.findOne` kiểm `quotaCharged`, `User.findOneAndUpdate` tăng `quota.cvAnalysisUsed` có điều kiện, `CVAnalysis.updateOne` ghi `completed`/`failed`; `logAnalysisTiming`, `createStepTimer` (log); sau khi có kết quả, FE còn `uploadCvJdFiles` (lưu file CV) và `saveCvAnalysis` → `POST /api/cv/analyses` (`CVController.createAnalysis`, ghi phần kết quả đầy đủ vào cùng bản ghi, không trừ lượt lần nữa) — thuộc phần lưu lịch sử, không vẽ. Nhánh lỗi Python: Express trả 503 (không kết nối), 502 (phản hồi không phải JSON) hoặc chuyển nguyên mã lỗi Python; FE rơi về dữ liệu mẫu `buildFieldAnalysisMockPipeline` (`data/cvFieldAnalysisMock.js`), trừ khi bị 403.

**Ghi chú tên:** Page `CVAnalysis` (component React) và Entity `CVAnalysis` (Mongoose model) trùng tên trong code; Class Diagram dùng alias PlantUML để tách, phân biệt bằng stereotype `<<Page>>` / `<<Entity>>`.

**[ĐỀ XUẤT]:** không có.

### 3.3.6 Match CV with JD — đối chiếu message với code

Luồng vẽ theo chế độ "CV + JD" (`/cv-analysis/jd`), bậc đầu tiên FE gọi là `POST /api/cv/analyze/suggestions` (khớp kỹ năng + chấm điểm + gợi ý).

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CVAnalysis (Page) | handleAnalyze() | Y | frontend/src/app/pages/cv/CVAnalysis.jsx:463 (gọi API ở :537) |
| 2 | CvMatchRouter | POST /api/cv/analyze/suggestions(resume, jd) | Y | backend/src/routes/cvMatch.js:163 |
| 5 | CvAnalysisRunService | startAnalysisRun({ userId, endpoint, cvFileName, jdFileName }) | Y | backend/src/services/cvAnalysisRunService.js:42 (gọi ở routes/cvMatch.js:76) |
| 6 | CVAnalysis (Entity) | create({ ... }) | Y | backend/src/services/cvAnalysisRunService.js:64 |
| 9 | CvAnalyzer | POST /analyze/suggestions(resume, jd) | Y | cv_jd_matching/main.py:196–197 (`analyze_suggestions`); Express gọi ở backend/src/routes/cvMatch.js:33 (`callAnalyzer`) |
| 11 | CvAnalysisRunService | finishAnalysisRun(analysisId, { userId, ok, durationMs, raw }) | Y | backend/src/services/cvAnalysisRunService.js:95 (gọi ở routes/cvMatch.js:90) |

Message trả về (3–4, 7–8, 10, 12–17) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `cvAnalyzeLimiter`, `multer upload.fields`, `asyncHandler` (middleware); `requireCvAnalysisQuota` (`backend/src/utils/planGuard.js:100`, middleware, thể hiện bằng guard `Hết lượt phân tích CV` → 403); `proxyToAnalyzer` (cvMatch.js:73) và `callAnalyzer` (cvMatch.js:21) là hàm nội bộ của router, vẽ thẳng thành lời gọi Router → Service / External vì `cvMatch.js` không có controller; `User.findById` lấy `plan` (tính `planAtTime`) và nhánh `CVAnalysis.findOneAndUpdate` dùng lại bản ghi khi FE gửi `analysisId` trong `startAnalysisRun`; bên trong `finishAnalysisRun` (message phụ trừ quota): `CVAnalysis.findOne` kiểm `quotaCharged`, `User.findOneAndUpdate` tăng `quota.cvAnalysisUsed` có điều kiện, `matchFromPython`, `CVAnalysis.updateOne` ghi `completed` + `result.match` hoặc `failed`; `logAnalysisTiming` (log). **Chuỗi bậc dự phòng của FE** (CVAnalysis.jsx:537–549): Python trả 503/504 thì FE gọi lại `POST /api/cv/analyze/full`, rồi `POST /api/cv/analyze`, gửi kèm cùng `analysisId` (server dùng lại bản ghi `processing`/`failed`, không tạo bản ghi thứ hai) — cùng khuôn với các message 2–17 nên không vẽ lặp. Sau khi có kết quả, FE còn `uploadCvJdFiles` và `saveCvAnalysis` → `POST /api/cv/analyses` (`CVController.createAnalysis`) để lưu kết quả đầy đủ vào cùng bản ghi — thuộc phần lưu lịch sử, không vẽ.

**Ghi chú tên:** Page `CVAnalysis` (component React) và Entity `CVAnalysis` (Mongoose model) trùng tên trong code; Class Diagram dùng alias PlantUML để tách, phân biệt bằng stereotype `<<Page>>` / `<<Entity>>`.

**[ĐỀ XUẤT]:** không có.

### 3.4.1 Start Interview Session — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Interview | handleStart() | Y | frontend/src/app/pages/interview/Interview.jsx:462 |
| 2 | Interview | startInterview() | Y | frontend/src/app/pages/interview/Interview.jsx:486 |
| 3 | InterviewsRouter | GET /api/interviews/baseline-questions() | Y | backend/src/routes/interviews.js:14 (FE gọi qua `getBaselineQuestions`, Interview.jsx:574) |
| 4 | InterviewsController | getBaselineQuestions(req, res) | Y | backend/src/controllers/interviewsController.js:264 |
| 6 | InterviewsRouter | POST /api/interviews/sessions(body) | Y | backend/src/routes/interviews.js:17 (FE gọi qua `createInterviewSession`, Interview.jsx:598) |
| 7 | InterviewsController | createSession(req, res) | Y | backend/src/controllers/interviewsController.js:269 |
| 9 | PlansService | syncPlanExpiry(userId) | Y | backend/src/services/plansService.js:14 (gọi ở interviewsController.js:282) |
| 11 | User | findOneAndUpdate({ _id, $expr: interviewUsed < interviewLimit }, { $inc }, { new: false }) | Y | backend/src/controllers/interviewsController.js:286 |
| 13 | User | findById(userId) | Y | backend/src/controllers/interviewsController.js:293 |
| 17 | CompanyInterviewQuestionService | selectCompanyQuestionsForSession({ jobPostId, roleCategoryKeys }) | Y | backend/src/services/companyInterviewQuestionService.js:84 (gọi ở interviewsController.js:326) |
| 19 | InterviewSession | create({ ... }) | Y | backend/src/controllers/interviewsController.js:348 |

Message trả về (5, 8, 10, 12, 14–16, 18, 20–22) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `asyncHandler` (middleware); kiểm tra `mongoose.isValidObjectId(jobPostId)` (thể hiện bằng guard `jobPostId sai định dạng`); `resolveTopCompetencies` (so khớp từ khóa CV/JD, không gọi LLM, chỉ điền `competencyProfile`), `baselineQuestionByText`, `roleCategoryKeysForInterviewRole`, `toSessionQuestion`, `sessionRoleLabel`, `isProUser` (helper tính dữ liệu; `isProUser` chỉ quyết định `questionsAllowed` = 5/7 khi có câu doanh nghiệp); try/catch quanh `selectCompanyQuestionsForSession` (lỗi chọn câu doanh nghiệp chỉ ghi log, buổi chạy với 3 câu baseline); log `company_questions_inserted`; bước FE trích xuất CV/JD (`fetchCvAnalysisById`, `extractCvTextFromFile`) trước khi tạo buổi.

**Video avatar:** không nằm trong luồng tạo session. Sau khi nhận 201, trang `Interview` gọi riêng `GET /api/ai/config` rồi `POST /api/ai/interview/pregen-baseline` (và `POST /api/ai/interview/pregenerate` cho câu doanh nghiệp) — Interview.jsx:643, 656; route ở backend/src/routes/aiProviders.js:45, 52. Theo quy tắc, bỏ khỏi sơ đồ này (thuộc use case 3.4.9 Pre-generate Avatar Video).

**[ĐỀ XUẤT]:** không có.

### 3.4.2 Answer Interview Question — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | InterviewRoom | handleNextQuestion() | Y | frontend/src/app/pages/interview/InterviewRoom.jsx:1277 |
| 2 | InterviewsRouter | PATCH /api/interviews/sessions/:id(body) | Y | backend/src/routes/interviews.js:18 (FE: `persistAnswer` → `saveAnswer`, InterviewRoom.jsx:1136, 1143) |
| 3 | InterviewsController | updateAnswer(req, res) | Y | backend/src/controllers/interviewsController.js:388 |
| 4 | InterviewSession | findOneAndUpdate({ ..., "answers.questionIndex": questionIndex }, { $set }) | Y | backend/src/controllers/interviewsController.js:409 |
| 6 | InterviewSession | findOneAndUpdate({ ..., "answers.questionIndex": { $ne } }, { $push }) | Y | backend/src/controllers/interviewsController.js:418 |
| 8 | InterviewSession | findOne({ _id, userId }) | Y | backend/src/controllers/interviewsController.js:425 |
| 13 | InterviewsRouter | POST /api/interviews/sessions/:id/analyze-face(body) | Y | backend/src/routes/interviews.js:33 (FE: `captureAndAnalyzeFace` → `analyzeFaceSnapshot`, InterviewRoom.jsx:1100, 1115) |

Message trả về (5, 7, 9–12, 14, 15) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `asyncHandler`, `analyzeFaceLimiter`, `validateFaceImage` (middleware); dựng `$set` theo từng key con (`answers.$.behavioralData.*`) để không ghi đè `moderatorOverride` / `evaluationIncomplete` (chi tiết kỹ thuật, ghi gọn là `{ $set: answers.$ }`); `persistAnswer`, `captureAndAnalyzeFace`, `saveCurrentTranscript`, `buildBehavioralData` (hàm nội bộ của trang); nhánh FE gói free dừng ở câu baseline cuối (`UpgradeModal`) và nhánh Pro sang sinh follow-up (3.4.7); `handleEndSession` (câu cuối, cùng PATCH + analyze-face rồi sang 3.4.4).

**Phân tích khuôn mặt (message phụ, 1 message):** bên trong `InterviewsController.analyzeFace` (interviewsController.js:984) còn: thiếu `GOOGLE_VISION_API_KEY` → `emotion: null`; `User.findById` kiểm `consent.camera.acceptedAt` (:996); gọi Google Vision `images:annotate` bằng `fetch` (:1002); `InterviewSession.updateOne` ghi `answers.$.behavioralData.emotion` (:1035). Không mở rộng theo quy tắc message phụ; chi tiết thuộc use case 3.4.8 Analyze Face Frame.

**Ghi chú:** FE gọi PATCH và analyze-face kiểu fire-and-forget (không chờ kết quả rồi mới chuyển câu); sơ đồ vẽ tuần tự cho dễ đọc.

**[ĐỀ XUẤT]:** không có.

### 3.4.4 Evaluate Interview — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | InterviewFeedback | useEffect(effect, [retryKey, sessionId]) | Y | frontend/src/app/pages/interview/InterviewFeedback.jsx:371 (trang không có handler tên riêng; effect chạy khi mở trang hoặc bấm "Thử lại" tăng `retryKey`, :597) |
| 2 | InterviewsRouter | POST /api/interviews/sessions/:id/evaluate(body) | Y | backend/src/routes/interviews.js:20 (FE: `evaluateInterviewSession`, InterviewFeedback.jsx:423) |
| 3 | InterviewsController | evaluateSession(req, res) | Y | backend/src/controllers/interviewsController.js:770 |
| 4 | InterviewSession | findOne({ _id, userId }) | Y | backend/src/controllers/interviewsController.js:775 |
| 9 | InterviewSession | save() — hoàn tất buổi | Y | backend/src/controllers/interviewsController.js:830 (sau `applySessionCompletion`, :827) |
| 11 | InterviewSession | updateOne({ _id, userId, feedbackGeneratedAt: null }, { $set }) | Y | backend/src/controllers/interviewsController.js:859 |
| 14 | InterviewQuestionService | evaluateTranscripts({ questions, answers, userId, sessionId }) | Y | backend/src/services/interviewQuestionService.js:683 (gọi ở interviewsController.js:878) |
| 15 | LLMProvider | callLLM(systemPrompt, qaBlocks) | Y | backend/src/services/interviewQuestionService.js:710 (hàm `callLLM` :254) |
| 17 | LLMProvider | callLLM(systemPrompt, retryBlocks) | Y | backend/src/services/interviewQuestionService.js:732 |
| 20 | InterviewSession | save() — lưu feedback | Y | backend/src/controllers/interviewsController.js:926 |
| 22 | CompetencyProfileService | scheduleCompetencyRecompute(session.userId) | Y | backend/src/services/competencyProfileService.js:252 (gọi ở interviewsController.js:927; chạy nền, không chờ) |
| 23 | ModerationQueueService | upsertIncompleteEvaluationItem({ session, questionIndex }) | Y | backend/src/services/moderationQueueService.js:63 (gọi ở interviewsController.js:932; tạo ModerationItem `evaluation_incomplete`, priority high, idempotent theo session + câu) |

Message trả về (5–8, 10, 12, 13, 16, 18, 19, 21, 24–26) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `asyncHandler` (middleware); `applySessionCompletion`, `mergeInterviewAnswersForEval`, `moderationFieldsFor`, `freeQuestionCountOf`, `openReportTypesBySession` (helper dựng dữ liệu / response); nhánh 400 "Phiên không có câu hỏi" (session, body và answers đều không có câu hỏi — trường hợp dữ liệu hỏng); chấm rubric câu doanh nghiệp `scoreCompanyRubrics` / `scoreMissingRubricsWithClaim` / `rubricFeedbackByQuestion` (RubricScoringService, JB-07, chạy song song và lỗi không chặn đánh giá — thuộc luồng chấm rubric riêng); `callLLM` sửa JSON (`jsonRepair`, interviewQuestionService.js:720); `getActivePrompt`, `buildEvaluationPrompt`, `createTrace`/`finalizeTrace` (Langfuse); catch trả 500 và `updateOne($unset feedbackGeneratedAt)` nhả quyền chấm khi LLM lỗi (:969); log.

**Hoàn tất buổi (message phụ):** luồng thường là `InterviewRoom.goToFeedback` gọi `POST /api/interviews/sessions/:id/complete` (InterviewRoom.jsx:1190 → `completeSession`, interviewsController.js:442) trước khi chuyển sang trang kết quả. Trong use case này chỉ vẽ bước hoàn tất nằm bên trong `evaluateSession` (khi `/complete` trước đó lỗi, buổi vẫn `in_progress`) bằng 1 message `save()`. Luồng `/complete` đầy đủ thuộc use case 3.4.3 Complete Interview.

**[ĐỀ XUẤT]:** không có.

### 3.4.7 Generate Follow-up Questions — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | InterviewRoom | handleNextQuestion() | Y | frontend/src/app/pages/interview/InterviewRoom.jsx:1277 (gọi follow-up ở :1294 khi `personalizedPending` và đang ở câu cuối đã biết) |
| 2 | InterviewRoom | triggerFollowUpGeneration(latestTranscripts) | Y | frontend/src/app/pages/interview/InterviewRoom.jsx:1215 |
| 3 | InterviewsRouter | POST /api/interviews/sessions/:id/generate-followup-questions(body) | Y | backend/src/routes/interviews.js:51 (FE: `generateFollowUpQuestions`, InterviewRoom.jsx:1234) |
| 4 | InterviewsController | generateFollowUpQuestions(req, res) | Y | backend/src/controllers/interviewsController.js:629 |
| 5 | PlansService | syncPlanExpiry(userId) | Y | backend/src/services/plansService.js:14 (gọi ở interviewsController.js:635) |
| 7 | User | findById(userId) | Y | backend/src/controllers/interviewsController.js:636 |
| 11 | InterviewSession | findOne({ _id, userId, status: "in_progress" }) | Y | backend/src/controllers/interviewsController.js:647 |
| 14 | InterviewsController | followUpQuestionsOf(session) | Y | backend/src/controllers/interviewsController.js:73 (hàm cấp module trong file controller, gọi ở :655; ghi `-` private trên class) |
| 16 | InterviewQuestionService | generateQuestionsFromText({ ..., priorQA, questionCount: 2 }) | Y | backend/src/services/interviewQuestionService.js:476 (gọi ở interviewsController.js:677) |
| 17 | LLMProvider | callLLM(systemPrompt, userMsg) | Y | backend/src/services/interviewQuestionService.js:254 (hàm bọc API LLM OpenAI-compatible / Anthropic, chọn theo `getLLMProvider()`; gọi ở :571) |
| 23 | InterviewSession | save() | Y | backend/src/controllers/interviewsController.js:715 |

Message trả về / throw (6, 8–10, 12, 13, 15, 18–22, 24–26) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `injectionRateLimit`, `asyncHandler` (middleware); `isProUser` (interviewsController.js:64, thể hiện bằng guard `Không phải gói Pro còn hạn (isProUser = false)`); `resolveTopCompetencies`, `getFewShotExamples` (lấy ví dụ few-shot từ `InterviewSession` + `MentorKnowledge`, lỗi trả `[]`); `applyDeprecationPolicy` và `harvest` của QuestionBankService (questionBankService.js:192, :75 — xử lý sau sinh câu, bọc try/catch, lỗi không chặn luồng); các lần `callLLM` sửa JSON / thử lại bên trong `generateQuestionsFromText` (:577, :597, :601); log, Sentry.

**Video avatar (pregenerate):** không nằm trong request này. Sau khi nhận 200, `triggerFollowUpGeneration` gọi riêng `POST /api/ai/interview/pregenerate` (`pregenerateInterviewVideos`, InterviewRoom.jsx:1247, timeout 150 s, lỗi thì dùng giọng trình duyệt). Theo quy tắc, bỏ khỏi sơ đồ này (thuộc use case 3.4.9).

**Ghi chú:** chặn gói free có 2 lớp — FE dừng ở `UpgradeModal` (InterviewRoom.jsx:1287) và BE trả 403; sơ đồ vẽ lớp BE.

**[ĐỀ XUẤT]:** không có.

### 3.8.1 Submit Mentorship Request — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorshipRequests | submitNew(event) | Y | frontend/src/app/pages/mentorship/MentorshipRequests.jsx:284 |
| 2 | MentorshipRequestsRouter | POST /api/mentorship-requests(body) | Y | backend/src/routes/mentorshipRequests.js:20 |
| 3 | MentorshipRequestsService | createRequest(actor, body, files) | Y | backend/src/services/mentorshipRequestsService.js:94 |
| 8 | MentorshipRequest | countDocuments({ userId, status: "open" }) | Y | backend/src/services/mentorshipRequestsService.js:103 |
| 10 | PublicJobsService | findPublicJob(jobPostId) | Y | backend/src/services/publicJobsService.js:164 (gọi ở mentorshipRequestsService.js:105) |
| 14 | MentorshipDocumentsService | readOwnedDocument(userId, source, kind) | Y | backend/src/services/mentorshipDocumentsService.js:88 (gọi ở mentorshipRequestsService.js:106) |
| 16 | MentorshipRequest | create({ ... }) | Y | backend/src/services/mentorshipRequestsService.js:108 |

Message trả về (4–7, 9, 11–13, 15, 17–20) không gọi hàm nên không liệt kê.

Ghi chú: module này không có Controller, router gọi thẳng service (`mentorshipRequestsRouter.post("/", ...)` → `service.createRequest`). Lỗi `httpError` do `asyncHandler` + `errorHandler` đổi thành mã HTTP. Kiểm tra "tài khoản là Mentor" là `requireMentee(actor)` (dòng 47), kiểm tra dữ liệu là Joi `requestInput` (dòng 20) + dòng 101–102, viết thành guard.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (router-level, dòng 11), `mutationLimit`, `requireVerifiedEmail("mentor_request")`, `uploadFiles` (multer), `asyncHandler`; `validate`, `requestDTO` (dựng response); kiểm tra kích thước tệp sau khi đọc (dòng 107, cũng trả 400, gộp vào guard 400); `loadRequest` (đọc lại bản ghi vừa tạo để không trả buffer CV/JD, dòng 110).

**[ĐỀ XUẤT]:** không có.

### 3.8.3 Send Offer — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorshipRequests | submitOffer(event) | Y | frontend/src/app/pages/mentorship/MentorshipRequests.jsx:325 |
| 2 | MentorshipRequestsRouter | POST /api/mentorship-requests/:id/offers(body) | Y | backend/src/routes/mentorshipRequests.js:26 |
| 3 | MentorshipRequestsService | sendOffer(actor, requestId, body) | Y | backend/src/services/mentorshipRequestsService.js:112 |
| 8 | MentorshipRequest | findById(requestId) | Y | backend/src/services/mentorshipRequestsService.js:50 (`loadRequest`, gọi ở dòng 115) |
| 14 | MentorshipRequest | findOneAndUpdate({ ... }, { $push: { offers } }) | Y | backend/src/services/mentorshipRequestsService.js:119 |

Message trả về (4–7, 9–13, 15–20) không gọi hàm nên không liệt kê.

Ghi chú: module này không có Controller, router gọi thẳng service. Guard "không phải Mentor đã duyệt" là `requireMentor(actor)` (dòng 48); guard "yêu cầu của chính mình" là `own(request, actor)` (dòng 116); `priceEstimate` tính inline từ `actor.mentor.sessionTypes` / `pricePerHour` (dòng 117–118). Điều kiện "chưa gửi, chưa đủ 50 đề nghị, yêu cầu còn open" nằm trong filter của `findOneAndUpdate`, không có hàm kiểm tra riêng.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (dòng 11, nạp hồ sơ Mentor `isActive` + `isVerified`), `mutationLimit`, `asyncHandler`; `validate` (Joi `offerInput`, dòng 30), `requestDTO` (dựng response). Hàm `submitOffer` gọi qua `action()` (MentorshipRequests.jsx:264) để hiện thông báo.

**[ĐỀ XUẤT]:** không có.

### 3.8.6 Build Learning Path — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorLearningPathEditor | onPropose() | Y | frontend/src/app/pages/mentor/MentorLearningPathEditor.jsx:176 (lưu trước qua `persist()`, dòng 144) |
| 2 | LearningPathsRouter | POST /api/learning-paths(body) | Y | backend/src/routes/learningPaths.js:46 |
| 3 | LearningPathsService | createLearningPathDraft(actor, body) | Y | backend/src/services/learningPathsService.js:260 |
| 4 | CompetencyFramework | isValidCompetencyKey(shrmKey) | Y | backend/src/services/competencyFramework.js:112 (gọi trong Joi `shrmKey`, learningPathsService.js:35–36, mỗi key của mỗi buổi) |
| 8 | LearningPath | create({ ..., status: "draft" }) | Y | backend/src/services/learningPathsService.js:273 |
| 10 | LearningPathSession | insertMany(sessions) | Y | backend/src/services/learningPathsService.js:87 (`replaceSessions`, gọi ở dòng 287) |
| 14 | LearningPathsRouter | POST /api/learning-paths/:id/propose() | Y | backend/src/routes/learningPaths.js:63 |
| 15 | LearningPathsService | proposeLearningPath(actor, pathId) | Y | backend/src/services/learningPathsService.js:317 |
| 16 | Booking | findOne({ _id: assessmentId, sessionType: "assessment" }) | Y | backend/src/services/learningPathsService.js:331 |
| 20 | LearningPath | findOneAndUpdate({ _id, status, version }, { status: "proposed", ... }) | Y | backend/src/services/learningPathsService.js:353 |
| 22 | MentorshipRequest | updateOne({ ... }, { status: "path_proposed" }) | Y | backend/src/services/learningPathsService.js:363 |

Message trả về (5–7, 9, 11–13, 17–19, 21, 23–25) không gọi hàm nên không liệt kê.

Ghi chú:
- Module không có Controller, router gọi thẳng service.
- "Soạn" và "gửi" là 2 request: `onPropose()` gọi `persist()` trước (bản mới → `POST /api/learning-paths` → `createLearningPathDraft`; bản nháp đã có và đang sửa → `PATCH /api/learning-paths/:id` → `updateLearningPathDraft`, learningPathsService.js:292, cùng bộ kiểm Joi gồm `isValidCompetencyKey`), rồi mới `POST /:id/propose`. Sơ đồ vẽ nhánh tạo mới.
- Guard 400 của bước gửi gộp 3 kiểm tra inline: `countDocuments({ pathId }) < 1` (dòng 322–323), `totalAmount < LEARNING_PATH_MIN_PRICE` (10.000đ, dòng 324–325), buổi đánh giá 0đ khác `completed` (dòng 333–334). Lộ trình không ở `draft | revision_requested` trả 409 (dòng 319–320); gửi lại sau `revision_requested` thì `version + 1` (dòng 352–357).

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (learningPaths.js:25–31), `mutationLimit`, `asyncHandler`; `validate`, `learningPathDTO` (dựng response). Để giữ ≤ 26 message, các truy vấn sau chỉ thể hiện qua guard hoặc ghi chú: `MentorshipRequest.findById` + guard 404 (không phải Mentor được chọn) / 409 (yêu cầu không ở `selected | assessing`, đã có lộ trình — trùng index `mentorshipRequestId_open_unique`) ở bước tạo (dòng 263–268, 284); `LearningPathSession.deleteMany` trong `replaceSessions` (dòng 85, không xóa gì với lộ trình mới); `LearningPath.findById` trong `loadPathForMentor` (dòng 79); `LearningPathSession.countDocuments` (dòng 322); `MentorshipRequest.findById` lấy `assessmentBookingId` (dòng 328); `resolveBookingPlatformFeeRate` (chụp phí nền tảng, dòng 337), `jobPostSummary` (chụp tin tuyển dụng BR-35, dòng 341); chia tiền từng buổi LP-09 `splitLearningPathShares` + `LearningPathSession.bulkWrite(shareAmount)` (dòng 346–350); thông báo `deliverNotification(candidateId, "learning_path_proposed")` (dòng 368).

**[ĐỀ XUẤT]:** không có.

### 3.8.11 Select Offer — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorshipRequests | action(() => selectMentorshipOffer(id, offerId), message) | Y | frontend/src/app/pages/mentorship/MentorshipRequests.jsx:264 (gọi từ nút "Xác nhận" dòng 1229–1238) |
| 2 | MentorshipRequestsRouter | POST /api/mentorship-requests/:id/offers/:offerId/select() | Y | backend/src/routes/mentorshipRequests.js:27 |
| 3 | MentorshipRequestsService | selectOffer(actor, requestId, offerId) | Y | backend/src/services/mentorshipRequestsService.js:123 |
| 6 | MentorshipRequest | findById(requestId) | Y | backend/src/services/mentorshipRequestsService.js:50 (`loadRequest`, gọi ở dòng 125) |
| 10 | Mentor | findOne({ _id, isActive: true, isVerified: true }) | Y | backend/src/services/mentorshipRequestsService.js:128 |
| 14 | MentorshipRequest | findOneAndUpdate({ ... }, { $set: { status: "selected", ... } }) | Y | backend/src/services/mentorshipRequestsService.js:130 |
| 18 | NotificationDeliveryService | deliverNotification(mentor.userId, { ... }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi ở mentorshipRequestsService.js:134) |

Message trả về (4–5, 7–9, 11–13, 15–17, 19–22) không gọi hàm nên không liệt kê.

Ghi chú:
- Module không có Controller, router gọi thẳng service. Trang không có handler riêng cho "Chọn đề nghị": nút gọi `setConfirmation({ offer })` (dòng 882), hộp xác nhận gọi `action(() => selectMentorshipOffer(...), ...)`; `action` là handler thật của trang.
- Guard 403 là `requireMentee(actor)` (dòng 47); guard 404 đề nghị là `original.offers.find(...)` (dòng 126–127).
- Đặt buổi đánh giá 0đ (mục 3.8.4) **không** nằm trong request này: sau khi được chọn, Mentor tự tạo buổi qua request riêng `POST /api/mentorship-requests/:id/accept-assessment` → `acceptAssessment` (mentorshipRequestsService.js:274), tác nhân là Mentor, không phải Candidate. Thông báo ở message 18 nhắc Mentor làm bước đó.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (dòng 11), `mutationLimit`, `asyncHandler`; `id()` (kiểm ObjectId), `requestDTO` (dựng response); `loadRequest` đọc lại bản ghi sau cập nhật (dòng 141); `.catch(() => {})` của thông báo.

**[ĐỀ XUẤT]:** không có.

### 3.9.2 Upgrade Plan — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Checkout | handlePay() | Y | frontend/src/app/pages/booking/Checkout.jsx:1465 (nhánh `isPlanCheckout` gọi `createSubscriptionTransferPending` ở dòng 1532) |
| 2 | PaymentsRouter | POST /api/payments/subscription/transfer-pending(body) | Y | backend/src/routes/payments.js:11 |
| 3 | PaymentsController | subscriptionTransferPending(req, res) | Y | backend/src/controllers/paymentsController.js:30 |
| 4 | PaymentsService | createSubscriptionTransferPending(userId, body) | Y | backend/src/services/paymentsService.js:491 |
| 7 | CouponService | validateCoupon({ code, userId, type, amount }) | Y | backend/src/services/couponService.js:28 (gọi ở paymentsService.js:511) |
| 11 | Payment | findOne({ userId, type, provider, status: "pending" }) | Y | backend/src/services/paymentsService.js:530 |
| 13 | PaymentsService | recordTransferPending({ ... }) | Y | backend/src/services/paymentsService.js:343 (gọi ở dòng 556) |
| 14 | Payment | save() | Y | backend/src/services/paymentsService.js:453 |

Message trả về (5, 6, 8–10, 12, 15–18) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireVerifiedEmail`, `asyncHandler` (middleware); `normalizeSubscriptionPlanKey`, `normalizeBillingCycle`, `resolveSubscriptionAmount` (tra giá trong `constants/planCatalog.js`, thể hiện bằng guard `Invalid input` và guard so số tiền), `newPaymentExpiresAt` (helper); `expireSubscriptionTransferIfNeeded` và nhánh `forceNew` hủy đơn chờ cũ (`pendingRow.save()` với `status: "cancelled"`); nhánh trong `recordTransferPending` khi đã có đơn chờ còn hạn thì `Payment.updateOne` + `findById` để đồng bộ lại amount/coupon thay vì `save()` (dòng 404–405). Mã giảm giá không tồn tại trả 404 thay vì 400 (gộp vào guard 400). Bước "Đã chuyển khoản" (`PATCH /api/payments/subscription/:paymentId/submit-transfer`, `submitSubscriptionTransfer`) và kích hoạt gói thuộc 3.9.4.

**Lệch so với tên gọi use case:** mã `PI…` (orderNum) do FE sinh (`Checkout.jsx:1283`, `PI` + 6 chữ số ngẫu nhiên) rồi gửi lên làm `providerRef`; backend không sinh mã cho gói cước (khác giỏ hàng dùng `generatePiOrderRef()`). QR VietQR dựng ở FE từ số tiền + mã PI, backend chỉ trả `paymentId`, `providerRef`, `amount`, `paymentExpiresAt`.

**[ĐỀ XUẤT]:** không có.

### 3.9.4 Confirm Payment via SePay Webhook — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | PaymentsRouter | POST /api/payments/webhook/sepay(body) | Y | backend/src/routes/payments.js:20 |
| 2 | PaymentsController | webhookSepay(req, res) | Y | backend/src/controllers/paymentsController.js:113 |
| 3 | SepayWebhookService | handleSepayWebhook(body, authHeader) | Y | backend/src/services/sepayWebhookService.js:255 |
| 4 | SepayWebhookService | verifySepayAuthorization(authHeader) | Y | backend/src/services/sepayWebhookService.js:55 (gọi ở dòng 259) |
| 7 | SepayWebhookEvent | findOne({ sepayId }) | Y | backend/src/services/sepayWebhookService.js:269 |
| 11 | SepayWebhookService | findPendingTargets(orderRef) | Y | backend/src/services/sepayWebhookService.js:79 (hàm nội bộ, gọi ở dòng 313) |
| 12 | Payment | find({ type: "subscription", provider: "transfer", status: "pending" }) | Y | backend/src/services/sepayWebhookService.js:170 |
| 14 | SepayWebhookEvent | findOneAndUpdate({ sepayId }, { status: "unmatched" }, { upsert }) | Y | backend/src/services/sepayWebhookService.js:200 (`upsertSepayLog`, gọi ở dòng 317 / 328) |
| 18 | PaymentsService | confirmSubscriptionTransferByAdmin(paymentId, { force, forceNote }) | Y | backend/src/services/paymentsService.js:658 (gọi qua `autoConfirmTarget`, sepayWebhookService.js:240) |
| 19 | Payment | updateOne({ _id }, { status: "success", paidAt }) | Y | backend/src/services/paymentsService.js:297 (trong `recordAdminTransferSuccess`, gọi ở dòng 684) |
| 21 | User | findByIdAndUpdate(userId, { plan, planExpiresAt, quota }) | Y | backend/src/services/paymentsService.js:989 (trong `applySubscriptionPlanFromPayment`, qua `finalizePaymentSuccess` dòng 697) |
| 24 | SepayWebhookEvent | findOneAndUpdate({ sepayId }, { status: "processed", ... }) | Y | backend/src/services/sepayWebhookService.js:200 (gọi ở dòng 357) |

Message trả về (5, 6, 8–10, 13, 15–17, 20, 22, 23, 25–27) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `asyncHandler` (middleware, route không có `authJwt` vì xác thực bằng API key); `parsePiOrderFromText`, `amountsMatch`, `normalizePiOrderRef`, `orderRefsMatch` (helper, thể hiện bằng guard); lần `upsertSepayLog` ghi `status: "received"` (dòng 297) và các lần ghi `ignored` / `unmatched` trong nhánh tiền ra / không có mã PI (gộp vào guard thứ hai); truy vấn `CartOrder`, `Booking`, `Enrollment`, `Course`, `findPendingLearningPathTargets`, `findPendingCompanyPracticeTargets` trong `findPendingTargets` (ghi chú ở message 12); `autoConfirmTarget` (hàm rẽ nhánh theo `entityType`, ghi chú ở message 18); `holdIfPayerInactive` (tài khoản người trả đã ngừng hoạt động → `held_inactive_account`); nhánh `confirm.ok = false` ghi log `failed`; trong `confirmSubscriptionTransferByAdmin`: `Payment.findById`, nhánh idempotent khi đã `success`, `Payment.findOne` trong `recordAdminTransferSuccess`, `User.findById` đọc gói hiện tại để gia hạn tiếp, `claimCouponUsageByCode` (đánh dấu đã dùng mã giảm giá).

**Lệch so với tên gọi use case:** SePay nhận HTTP 200 cả khi không khớp đơn (`unmatched`) hoặc xác nhận lỗi; chỉ sai API key (401) và thiếu `id` giao dịch (400, gộp vào nhánh không hợp lệ không vẽ) trả lỗi. Webhook xác nhận bằng chính hàm admin dùng (`confirmSubscriptionTransferByAdmin` với `force: true`), nên không cần người dùng bấm "Đã chuyển khoản" trước.

**[ĐỀ XUẤT]:** không có.

### 3.10.5 Learn Lesson & Update Progress — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CourseLearning | loadLesson() | Y | frontend/src/app/pages/courses/CourseLearning.jsx:1073 (trong `useEffect`, gọi `fetchLessonContent`, frontend/src/app/api/courseApi.js:389) |
| 2 | CoursesRouter | GET /api/courses/:id/lessons/:lessonId() | Y | backend/src/routes/courses.js:75 |
| 3 | CoursesController | getLessonContent(req, res) | Y | backend/src/controllers/coursesController.js:177 |
| 4 | Course | findById(courseId) | Y | backend/src/controllers/coursesController.js:182 |
| 7 | Enrollment | findOne({ userId, courseId }) | Y | backend/src/controllers/coursesController.js:201 |
| 12 | CourseLearning | markComplete() | Y | frontend/src/app/pages/courses/CourseLearning.jsx:1093 (gọi `enrollmentApi.updateProgress`, frontend/src/app/api/enrollmentApi.js:69) |
| 13 | EnrollmentsRouter | PATCH /api/enrollments/:id/progress(body) | Y | backend/src/routes/enrollments.js:14 |
| 14 | EnrollmentController | updateProgress(req, res) | Y | backend/src/controllers/enrollmentController.js:344 |
| 15 | Enrollment | findOne({ _id: enrollmentId, userId }) | Y | backend/src/controllers/enrollmentController.js:354 |
| 19 | Course | findById(enrollment.courseId) | Y | backend/src/controllers/enrollmentController.js:361 |
| 22 | Enrollment | save() | Y | backend/src/controllers/enrollmentController.js:407 |
| 24 | CompetencyProfileService | scheduleCompetencyRecompute(userId) | Y | backend/src/services/competencyProfileService.js:252 (gọi ở enrollmentController.js:408) |

Message trả về (5, 6, 8–11, 16–18, 20, 21, 23, 25, 26) không gọi hàm nên không liệt kê. Message 24 chạy nền (không `await`), không có message trả về.

**Đã lược bỏ:** `authJwt`, `asyncHandler` (middleware). Không có tầng service: hai controller gọi thẳng model. `enrollmentAccessGranted` (helper kiểm tra `paymentStatus` đã trả, thể hiện bằng guard 403), `resolveStoredUploadUrl` (đổi link video/tài liệu); kiểm tra định dạng `lessonId` chạy trước message 15 (gộp vào guard 400 cùng kiểm tra bài học thuộc khóa); tính `progressPercent` theo số bài (inline); `trackAction("course_complete")` và hiện chứng chỉ ở FE. Các API phụ của trang học (Q&A, ghi chú bài học) không thuộc use case.

**Lệch so với tên gọi use case:** "học bài" là `GET` nội dung bài (chỉ kiểm tra ghi danh khi bài không miễn phí); `getLessonContent` chỉ tìm bài trong `modules`, còn `updateProgress` tìm cả `modules` và `sections`. Tiến độ do người học bấm "hoàn thành bài", không tự ghi khi xem video. FE cập nhật lạc quan trước rồi hoàn tác nếu API lỗi.

**[ĐỀ XUẤT]:** không có.

### 3.11.4 Checkout Cart — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Cart | checkout() | Y | frontend/src/app/pages/courses/Cart.jsx:150 (gọi `cartApi.checkout(coupon)`, frontend/src/app/api/cartApi.js:15) |
| 2 | CartRouter | POST /api/cart/checkout(body) | Y | backend/src/routes/cart.js:13 |
| 3 | CartService | checkoutCart(userId, { couponCode }) | Y | backend/src/services/cartService.js:161 |
| 4 | CartOrder | findOne({ userId, active: true }) | Y | backend/src/services/cartService.js:105 (`activeOrder`, gọi ở dòng 162) |
| 8 | CartService | getCart(userId) | Y | backend/src/services/cartService.js:110 (gọi ở dòng 167) |
| 13 | CouponService | validateCoupon({ code, userId, type: "enrollment", amount }) | Y | backend/src/services/couponService.js:28 (gọi ở cartService.js:186) |
| 15 | CartOrder | create({ ..., orderRef: generatePiOrderRef() }) | Y | backend/src/services/cartService.js:202 |
| 17 | Enrollment | create({ ..., paymentStatus: "pending" }) | Y | backend/src/services/cartService.js:211 |
| 19 | PaymentsService | recordTransferPending({ userId, type: "course", ... }) | Y | backend/src/services/paymentsService.js:343 (gọi ở cartService.js:218) |
| 21 | CartOrder | save() | Y | backend/src/services/cartService.js:225 |

Message trả về (5–7, 9–12, 14, 16, 18, 20, 22–25) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireVerifiedEmail`, `asyncHandler` (middleware). Route không có controller: handler inline trong `routes/cart.js` gọi thẳng `CartService`; lỗi do `fail()` ném `Error` có `statusCode`, `errorHandler` trả mã HTTP. Trong `getCart`: `Cart.findOne`, `User.findById` + `enforceExpiry` + `resolvePlanPerkDiscountRate` (ưu đãi gói), `Enrollment.find` khóa đã sở hữu, `Cart.updateOne` bỏ khóa đã mua, `Course.find`. Trong vòng kiểm tra từng khóa: `Enrollment.findOne` + `expireEnrollmentTransferIfNeeded` (khóa đang chờ CK riêng → 409), `Course.findById` + `resolveCoursePlatformFeeRate` (khóa đổi trạng thái → 409), thể hiện bằng guard 409. Mã giảm giá không hợp lệ: `fail(coupon.error, coupon.status)` (400 hoặc 404) ngay sau message 14, không vẽ nhánh riêng; phân bổ giảm giá theo từng khóa. `expireCartOrder` của đơn cũ; đơn cũ đang `preparing` trả 409; nhánh lỗi khi tạo Enrollment/Payment (hủy đơn, xóa Enrollment, `Payment.updateMany` → `cancelled`); đơn 0đ gọi `confirmCartOrderPayment` ngay; `serializeCartOrder`.

**Lệch so với tên gọi use case:** mã `orderRef` (`PI` + 12 chữ số) do backend sinh bằng `generatePiOrderRef()`; mỗi khóa có `Enrollment` + `Payment` pending riêng (`paymentRef` = `orderRef-1`, `orderRef-2`…) nhưng người dùng chỉ chuyển khoản một lần theo `orderRef` của `CartOrder`, SePay khớp target `cart`. Gọi lại khi đã có đơn đang chờ thì trả lại đơn cũ (không tạo đơn mới). Response 200 (không phải 201).

**[ĐỀ XUẤT]:** không có.

### 3.14.1 Apply as Mentor — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Profile | handleApplyMentor(options) | Y | frontend/src/app/pages/account/Profile.jsx:451 |
| 2 | MentorsRouter | POST /api/mentors/apply(body) | Y | backend/src/routes/mentors.js:11 |
| 3 | MentorsController | apply(req, res) | Y | backend/src/controllers/mentorsController.js:8 |
| 4 | MentorMeService | applyForMentor(userId, body) | Y | backend/src/services/mentorMeService.js:137 |
| 5 | User | findById(userId) | Y | backend/src/services/mentorMeService.js:142 |
| 11 | User | save() | Y | backend/src/services/mentorMeService.js:242 |
| 13 | Mentor | findOne({ userId }) | Y | backend/src/services/mentorMeService.js:274 |
| 15 | Mentor | create({ ... }) | Y | backend/src/services/mentorMeService.js:277 |
| 17 | Mentor | save() | Y | backend/src/services/mentorMeService.js:298 |
| 19 | MentorMeService | ensureMentorPendingNotification(userId) | Y | backend/src/services/mentorMeService.js:29 (gọi ở :304) |
| 21 | NotificationDeliveryService | notifyActiveAdmins({ type, title, body, metadata }) | Y | backend/src/services/notificationDeliveryService.js:15 (gọi qua `notifyAdminsOfMentorApplication`, mentorMeService.js:15–17, :312) |

Message trả về (6–10, 12, 14, 16, 18, 20, 22–25) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `asyncHandler` (middleware); `isMongoReady` / kiểm tra `userId` hợp lệ (503/401, lỗi kỹ thuật); `normalizeList`, `buildProfileWorkExperienceText`, `workHistoryJsonToText`, `sessionTypesForHourly`, `toPublicMentorMe` (helper chuẩn hóa dữ liệu / format response; các kiểm tra bắt buộc bio, kỹ năng, kinh nghiệm, mức phí viết inline nên thể hiện bằng guard 400); `notifyAdminsOfMentorApplication` (hàm nội bộ chỉ dựng nội dung rồi gọi `notifyActiveAdmins`); bên trong `ensureMentorPendingNotification`: `Notification.findOne` / `Notification.create`; bên trong `notifyActiveAdmins`: `User.find({ role: "admin" })` và `deliverNotification` cho từng admin. Ở FE: `handleSidebarMentorRegister` (Profile.jsx:427, kiểm tra hồ sơ CV đủ mục, hỏi xác nhận khi gửi lại hồ sơ đang `pending`), `persistContactAndCv` (lưu hồ sơ CV trước khi gửi), `buildMentorApplyPayload` và `applyAsMentor` (`api/mentorApi.js:89`, bọc `authFetch`).

**Ghi chú luồng:** `applyForMentor` không đổi `User.role`; chỉ admin duyệt (`PATCH /api/admin/mentors/:id/status`) mới cấp role `mentor`. Cùng endpoint dùng cho gửi lại hồ sơ bị từ chối / đang chờ và cho mentor đã duyệt cập nhật hồ sơ (khi đó giữ trạng thái duyệt, giá, không báo admin).

**[ĐỀ XUẤT]:** không có.

### 3.15.3 Submit Course for Review — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorCourseEdit | onSubmitClick() | Y | frontend/src/app/pages/mentor/MentorCourseEdit.jsx:1055 |
| 2 | MentorCourseEdit | submitUpdate(payload) | Y | frontend/src/app/pages/mentor/MentorCourseEdit.jsx:1031 (gọi ở :1066; gọi API ở :1039) |
| 3 | CoursesRouter | PATCH /api/courses/:id/publish(payload) | Y | backend/src/routes/courses.js:118 |
| 4 | CoursesController | publish(req, res) | Y | backend/src/controllers/coursesController.js:304 |
| 5 | Course | findById(id) | Y | backend/src/controllers/coursesController.js:307 |
| 8 | Mentor | findOne({ userId }) | Y | backend/src/controllers/coursesController.js:311 |
| 12 | Course | save() | Y | backend/src/controllers/coursesController.js:334 (khóa đang bán → `pending_update`), :352 (nháp → `pending_review`) |
| 14 | CoursePrescreenService | schedulePrescreen(course._id, userId) | Y | backend/src/services/coursePrescreenService.js:323 (gọi ở coursesController.js:335, :353) |

Message trả về (6–7, 9–11, 13, 15–17) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireMentor`, `asyncHandler` (middleware); `findInvalidMediaUrl`, `normalizeCoursePayload` (helper; kiểm tra link media và tiêu đề / bài học viết inline nên thể hiện bằng guard 400); bên trong `schedulePrescreen` (message phụ, chạy nền không chặn response): `prescreenCourse` → `ruleFlags`, gọi LLM model rẻ, `Course.updateOne` ghi `aiPrescreen`, upsert `ModerationItem` loại `course_prescreen`, ghi `CostEvent course_prescreen`. Ở FE, trước lời gọi `publish`: `buildEditPayload`; `previewCoursePrescreen` → `POST /api/courses/prescreen-preview` (`CoursesController.prescreenPreview`, chỉ chạy luật, không gọi AI, không ghi DB; có cờ nghiêm trọng thì hỏi mentor xác nhận); `updateCourseDraft` → `PUT /api/courses/:id` (`CoursesController.update`, lưu nội dung trước khi gửi duyệt; với khóa đang bán, bước này đã tự chuyển `pending_update` và gọi `schedulePrescreen`, lần gọi trong `publish` bị bỏ qua nhờ trùng `contentHash`). Luồng tạo khóa mới (`createCourseDraft` rồi `publishCourse`) nằm trong callback ẩn danh `onPrimary` (MentorCourseEdit.jsx:934–950), cùng endpoint `publish`, không vẽ lặp.

**Ghi chú luồng:** khóa ở trạng thái `pending_review` / `pending_update` được Platform Moderator duyệt qua `/api/moderator/courses/*` (thông báo trên giao diện vẫn ghi "admin duyệt").

**[ĐỀ XUẤT]:** không có.

### 3.16.4 Request Payout — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorFinance | handleWithdraw() | Y | frontend/src/app/pages/mentor/MentorFinance.jsx:173 (trong `WithdrawalModal`; gọi `onSubmit` ở dòng 1018 → `requestMentorPayout`, frontend/src/app/api/mentorApi.js:216) |
| 2 | MentorRouter | POST /api/mentor/payout(body) | Y | backend/src/routes/mentor.js:15 |
| 3 | MentorController | payout(req, res) | Y | backend/src/controllers/mentorController.js:35 |
| 4 | MentorDashboardService | requestPayout(userId, body) | Y | backend/src/services/mentorDashboardService.js:944 |
| 5 | Mentor | findOne({ userId }) | Y | backend/src/services/mentorDashboardService.js:120 (`getMentorByUserId`, gọi ở dòng 946) |
| 11 | PayoutService | createMentorPayout(mentorId, amount) | Y | backend/src/services/payoutService.js:9 (gọi ở mentorDashboardService.js:964) |
| 12 | Mentor | updateOne({ _id, "finance.availableBalance": { $gte } }, { $inc }) | Y | backend/src/services/payoutService.js:20 |
| 17 | PayoutRequest | create([{ ... }], { session }) | Y | backend/src/services/payoutService.js:24 |

Message trả về (6–10, 13–16, 18–22) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireMentor`, `mentorAuditLog`, `asyncHandler` (middleware); `normalizePayoutAccount`, `hasValidPayoutAccount` (kiểm tra tài khoản nhận tiền, thể hiện bằng guard 400); trong `createMentorPayout`: kiểm tra lại số tiền, `Mentor.findById` (mentor `closed` → 404, thiếu tài khoản ngân hàng → 400), `runInTransaction`, hoàn số dư khi tạo `PayoutRequest` lỗi lúc không có transaction; `deliverNotification` báo mentor và `notifyActiveAdmins` báo admin có yêu cầu mới; `maskAccountNumber` (che số tài khoản trong response). Kiểm tra số tiền ở FE trong `handleWithdraw` (tối thiểu, không vượt số dư) trước khi gọi API.

**Lệch so với tên gọi use case:** tài khoản nhận tiền phải lưu trước qua `PATCH /api/mentor/payout-account` (3.16.3); nếu mentor sửa tài khoản ngay trong hộp rút tiền, `handleWithdraw` gọi `persistAccount()` (endpoint đó) trước rồi mới gửi yêu cầu rút; `PayoutRequest.payoutAccount` chụp lại tài khoản tại thời điểm yêu cầu. `availableBalance` được kiểm hai lần: đọc ở `requestPayout` (400) và trừ có điều kiện `$gte` trong `createMentorPayout` (409 khi hai yêu cầu chạy song song). Tiền nằm ở `pendingBalance` tới khi admin duyệt/chi trả (`transitionPayout`).

**[ĐỀ XUẤT]:** không có.

### 3.17.7 Resolve Moderation Item — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | ModeratorQueueItem | submit() | Y | frontend/src/app/pages/moderator/ModeratorQueueItem.jsx:86 (trong component con `ActionPanel` :58 của trang `ModeratorQueueItem` :176) |
| 2 | ModeratorRouter | PATCH /api/moderator/queue/:id/resolve(body) | Y | backend/src/routes/moderator.js:50 (FE: `moderatorApi.resolveQueueItem`, frontend/src/app/api/moderatorApi.js:47) |
| 3 | ModeratorController | resolveQueueItem(req, res) | Y | backend/src/controllers/moderatorController.js:77 |
| 5 | ModerationQueueService | resolveItem(id, { action, note, payload }, moderatorId) | Y | backend/src/services/moderationQueueService.js:185 |
| 6 | ModerationItem | findOne({ _id, type: { $in: QUEUE_ITEM_TYPES } }) | Y | backend/src/services/moderationQueueService.js:187 |
| 12 | InterviewSession | updateOne({ _id: sessionId, "answers.questionIndex" }, { $set: moderatorOverride }) | Y | backend/src/services/moderationQueueService.js:166 (trong hàm nội bộ `writeModeratorOverride` :153) |
| 14 | InterviewSession | findById(sessionId) | Y | backend/src/services/moderationQueueService.js:218 |
| 16 | CompetencyProfileService | scheduleCompetencyRecompute(owner.userId) | Y | backend/src/services/competencyProfileService.js:252 (gọi ở moderationQueueService.js:219; chạy nền, không chờ) |
| 17 | ModerationItem | save() | Y | backend/src/services/moderationQueueService.js:226 |
| 19 | Report | findByIdAndUpdate(reportId, { $set }) | Y | backend/src/services/moderationQueueService.js:230 |
| 21 | NotificationDeliveryService | deliverNotification(notifyUserId, { ... }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi ở moderationQueueService.js:249) |

Message trả về (4, 7–11, 13, 15, 18, 20, 22–25) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireModerator`, `moderatorAuditLog`, `asyncHandler` (middleware, gắn ở moderator.js:23); `handle` / `validate(resolveQueueBody)` / `send` (helper controller — kiểm tra Joi thể hiện bằng guard `Invalid input`); `mongoose.isValidObjectId` (guard `Invalid input`); `writeModeratorOverride` (hàm nội bộ không export, chỉ vẽ lời gọi DB bên trong); `updateOne($push)` dự phòng khi câu chưa có answer (:171) và nhánh 404 "Không tìm thấy phiên phỏng vấn"; nhánh 400 `hide_job` dùng sai loại mục / thiếu `questionBankId`; hành động `deprecate_question` / `edit_question` (gọi `deprecateQuestion` / `editQuestion` của QuestionBankService — thuộc use case ngân hàng câu hỏi 3.17.4, 3.17.5) và `hide_job` / `resolveJobItem` (báo cáo tin tuyển dụng, JB-04); catch log khi gửi thông báo lỗi.

**Ghi chú:** "Xác nhận kết quả AI" trong code là action `dismiss` (đóng mục ở trạng thái `dismissed`, giữ nguyên điểm AI); "Ghi đè điểm" là action `override_score` (lưu `answers[i].moderatorOverride` song song, không sửa `feedback.perQuestion`). Trang không có bước "Nhận xử lý" (`PATCH /queue/:id/claim`) trước khi resolve: chỉ một Platform Moderator (DECISIONS.md #15), `resolveItem` tự ghi `assignee`.

**[ĐỀ XUẤT]:** không có.

### 3.23.2 Find Best-Fit CV for JD — đối chiếu message với code

Trang `/cv-analysis/best-fit` (PR-12) gọi `POST /api/cv/best-fit` (PR-05). Route nằm trong `cvMatch.js` (prefix `/api/cv`), không nằm trong `/api/cvs`.

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CvBestFit | run() | Y | frontend/src/app/pages/cv/CvBestFit.jsx:70 (gọi API ở :75) |
| 2 | CvMatchRouter | POST /api/cv/best-fit({ cvIds, jdText }) | Y | backend/src/routes/cvMatch.js:194 |
| 4 | CvBestFitService | bestFitCvs(userId, body) | Y | backend/src/services/cvBestFitService.js:120 (gọi ở routes/cvMatch.js:200) |
| 7 | CVDocument | find({ _id: { $in: cvIds }, userId }) | Y | backend/src/services/cvBestFitService.js:141 |
| 11 | CvBestFitService | readCvFile(cv) | Y | backend/src/services/cvBestFitService.js:55 (gọi ở :150) |
| 13 | CvAnalyzer | POST /best-fit(jd_text, items, files) | Y | cv_jd_matching/main.py:432–433 (`best_fit`); Node gọi ở backend/src/services/cvBestFitService.js:95 (`callPython`) |

Message trả về (3, 5–6, 8–10, 12, 14–19) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `cvAnalyzeLimiter`, `asyncHandler`, `errorHandler` (middleware; `httpError` ném từ service được `errorHandler` đổi thành mã HTTP); `requireCvAnalysisQuota` (`backend/src/utils/planGuard.js:100`, middleware, thể hiện bằng guard `Hết lượt phân tích CV` → 403; best-fit cần còn lượt nhưng **không trừ lượt**); `cvContentText` (CV không đọc được file thì lấy chữ soạn trong editor, helper ghép chuỗi); `callPython` (hàm nội bộ, vẽ thẳng thành lời gọi External); kiểm tra đầu vào phía FE `bestFitInputError`; tải danh sách kho CV `cvsApi.list()` → `GET /api/cvs` lúc mở trang (use case xem kho CV). Nhánh lấy JD từ tin tuyển dụng (`jobPostId` → `PublicJobsService.findPublicJob`, `JobPost.findOne`, `Company.findById`) có trong service nhưng trang `CvBestFit` chỉ gửi `jdText`, nên không vẽ. Không ghi DB.

**[ĐỀ XUẤT]:** không có.

### 3.24.1 Publish Job Post — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyJobs | save(andPublish) | Y | frontend/src/app/pages/company/CompanyJobs.jsx:365 (hàm của modal `JobEditorModal` trong cùng file) |
| 2 | CompanyRouter | POST /api/company/jobs(body) | Y | backend/src/routes/company.js:50 |
| 3 | CompanyJobsController | create(req, res) | Y | backend/src/controllers/companyJobsController.js:17 |
| 4 | JobPostsService | createCompanyJob(companyId, userId, body) | Y | backend/src/services/jobPostsService.js:224 |
| 5 | RoleCategories | isValidRoleCategory(roleCategory) | Y | backend/src/services/roleCategories.js:46 (gọi trong Joi custom, jobPostsService.js:26) |
| 7 | CompetencyFramework | isValidCompetencyKey(shrmKey) | Y | backend/src/services/competencyFramework.js:112 (gọi trong Joi custom, jobPostsService.js:31) |
| 9 | CompanyRubric | findOne({ _id: rubricId, companyId }) | Y | backend/src/services/jobPostsService.js:130 (trong `assertRubricAttachable`, gọi ở :227) |
| 13 | JobPost | create({ ...input, companyId, status: "draft", createdBy }) | Y | backend/src/services/jobPostsService.js:228 |
| 17 | CompanyRouter | PATCH /api/company/jobs/:id/status(body) | Y | backend/src/routes/company.js:53 |
| 18 | CompanyJobsController | changeStatus(req, res) | Y | backend/src/controllers/companyJobsController.js:25 |
| 19 | JobPostsService | changeCompanyJobStatus(companyId, userId, jobId, body) | Y | backend/src/services/jobPostsService.js:263 |
| 20 | JobPost | findOne({ _id: jobId, companyId }) | Y | backend/src/services/jobPostsService.js:119 (trong `loadJob`, gọi ở :264) |
| 24 | JobPost | findOneAndUpdate({ _id, companyId, status: "draft" }, { status: "published", publishedAt }) | Y | backend/src/services/jobPostsService.js:283 |

Message trả về (6, 8, 10–12, 14–16, 21–23, 25–27) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); `validate` (Joi), `normalizeInput`, `normalizeSkills`, `assertFutureClosesAt`, `assertPublishable`, `jobPostDTO` (helper; kiểm tra thể hiện bằng guard của alt); lần kiểm rubric thứ hai khi đăng (`assertRubricAttachable` gọi lại `CompanyRubric.findOne` ở jobPostsService.js:274, vẫn ra 400 nên gộp vào guard của alt thứ hai); `CompanyRubric.findById` trong `jobPostDTO` (lấy tên rubric để hiển thị); nhánh 404 khi đăng (tin vừa tạo cùng luồng nên luôn tìm thấy); luồng sửa (`updateCompanyJob`) và đóng tin (`status: "closed"`) theo phạm vi use case. Ba lỗi 400 ở bước tạo (Joi, hạn nhận hồ sơ, rubric) gộp vào một guard; trong code Joi chạy trước, nên input sai không truy vấn rubric.

**[ĐỀ XUẤT]:** không có. Tin đăng ngay, không qua duyệt (quyết định 8).

### 3.24.4 Apply To Job — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | JobDetail | submit(e) | Y | frontend/src/app/pages/jobs/JobDetail.jsx:288 (hàm của hộp thoại `ApplyDialog` trong cùng file) |
| 2 | JobsRouter | POST /api/jobs/:id/apply(body) | Y | backend/src/routes/jobs.js:57 |
| 3 | ApplicationsService | applyToJob(userId, jobId, body) | Y | backend/src/services/applicationsService.js:109 |
| 6 | PublicJobsService | findPublicJob(jobId) | Y | backend/src/services/publicJobsService.js:164 (gọi ở applicationsService.js:118) |
| 10 | Application | exists({ jobPostId, candidateId }) | Y | backend/src/services/applicationsService.js:122 |
| 14 | CVDocument | findOne({ _id: cvId, userId }) | Y | backend/src/services/applicationsService.js:125 |
| 18 | User | findById(userId) | Y | backend/src/services/applicationsService.js:131 |
| 20 | Application | create({ ..., consent, snapshot, status: "submitted" }) | Y | backend/src/services/applicationsService.js:139 |
| 22 | NotificationDeliveryService | deliverNotification(companyModeratorId, { type: "application_submitted" }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi trong `notifyCompanyModerators`, applicationsService.js:97, từ :164) |

Message trả về (4, 5, 7–9, 11–13, 15–17, 19, 21, 23–26) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireRole("customer")`, `asyncHandler` (middleware); route gọi thẳng service, không có controller (`routes/jobs.js:57`), nên Router nối thẳng ApplicationsService; `assertId`, `cvSnapshot`, `candidateApplicationDTO` (helper); hai lời gọi dựng snapshot chạy song song trước `create`: `getProfileCompetencies(userId)` (candidateProfileService.js:92) và `companyMetricsSnapshot(userId, companyId)` (companyMetricsService.js:288), gói vào đối số `snapshot` của message 20 để giữ sơ đồ trong giới hạn số message; `User.find({ role: "company_moderator", companyId })` trong `notifyCompanyModerators` (thao tác phụ, gộp vào message 22); `JobPost.findOne` và `Company.findById` bên trong `findPublicJob`; nhánh lỗi trùng khóa `11000` khi hai lần bấm nộp cùng lúc (cũng trả 409, như nhánh message 12–13). Chọn CV: hộp thoại tải kho CV bằng `cvsApi.list()` trước khi mở, không thuộc luồng nộp.

**[ĐỀ XUẤT]:** không có.

### 3.24.5 Review Applications — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyApplicationDetail | load() | Y | frontend/src/app/pages/company/CompanyApplications.jsx:488 |
| 2 | CompanyRouter | GET /api/company/applications/:id() | Y | backend/src/routes/company.js:111 |
| 3 | ApplicationsService | getCompanyApplication(companyId, userId, appId) | Y | backend/src/services/applicationsService.js:393 |
| 4 | Application | findOne({ _id: appId, companyId, "consent.given": true }) | Y | backend/src/services/applicationsService.js:395 |
| 6 | Application | findOneAndUpdate({ _id, status: "submitted" }, { status: "viewed", ... }) | Y | backend/src/services/applicationsService.js:376 (trong `transition`, gọi ở :398) |
| 8 | NotificationDeliveryService | deliverNotification(candidateId, { type: "application_status_changed" }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi trong `notifyCandidate`, applicationsService.js:359, từ `transition` :387) |
| 12 | CompanyApplicationDetail | decide(status, note) | Y | frontend/src/app/pages/company/CompanyApplications.jsx:504 |
| 13 | CompanyRouter | PATCH /api/company/applications/:id/status(body) | Y | backend/src/routes/company.js:114 |
| 14 | ApplicationsService | changeCompanyApplicationStatus(companyId, userId, appId, body) | Y | backend/src/services/applicationsService.js:408 |
| 17 | Application | findOne({ _id: appId, companyId, "consent.given": true }) | Y | backend/src/services/applicationsService.js:415 |
| 21 | Application | findOneAndUpdate({ _id, status: { $in: from } }, { status, decidedAt, ... }) | Y | backend/src/services/applicationsService.js:376 (trong `transition`, gọi ở :425) |
| 23 | NotificationDeliveryService | deliverNotification(candidateId, { type: "application_status_changed" }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi qua `notifyCandidate` :359, từ `transition` :387) |

Message trả về (5, 7, 9–11, 15, 16, 18–20, 22, 24–26) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); route `/api/company/applications*` gọi thẳng service, không có controller (`routes/company.js:111–116`), nên Router nối thẳng ApplicationsService; `assertId`, `companyScope`, `companyDetailDTO`, `withoutHiddenContact` (helper; email ứng viên chỉ trả khi đơn `shortlisted`, BR-43); `transition` và `notifyCandidate` là hàm nội bộ không export nên vẽ thẳng lời gọi DB / thông báo bên trong; `Application.updateOne` ghi bù `viewedAt` khi chuyển thẳng submitted → shortlisted/rejected (:384); `Application.findById` khi status trùng trạng thái hiện tại (:422, trả 200 không đổi gì) hoặc khi `transition` lúc mở đơn trả null (:399); nhánh 404 của `load()` (cùng guard với message 19); nhánh 409 "Đơn đã được xem" khi gửi `viewed` cho đơn không còn `submitted`, và 409 khi `findOneAndUpdate` trả null do ứng viên vừa rút đơn (gộp vào guard message 19); trang danh sách `CompanyApplications` (`GET /api/company/applications`).

**[ĐỀ XUẤT]:** không có.

### 3.25.1 Create Company & Invite Company Moderator — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | AdminCompanies | handleCreateCompany(e) | Y | frontend/src/app/pages/admin/AdminCompanies.jsx:111 |
| 2 | AdminRouter | POST /api/admin/companies(body) | Y | backend/src/routes/admin.js:167 |
| 3 | AdminCompanyController | create(req, res) | Y | backend/src/controllers/adminCompanyController.js:13 |
| 4 | CompanyService | createCompany(body) | Y | backend/src/services/companyService.js:61 |
| 5 | Company | create({ name, slug, ..., status: "active" }) | Y | backend/src/services/companyService.js:79 |
| 9 | AdminCompanies | handleSendInvite(e) | Y | frontend/src/app/pages/admin/AdminCompanies.jsx:167 |
| 10 | AdminRouter | POST /api/admin/companies/:id/invites(body) | Y | backend/src/routes/admin.js:171 |
| 11 | AdminCompanyController | inviteModerator(req, res) | Y | backend/src/controllers/adminCompanyController.js:57 |
| 12 | CompanyService | inviteCompanyModerator(companyId, email, invitedByUserId) | Y | backend/src/services/companyService.js:147 |
| 13 | Company | findById(companyId) | Y | backend/src/services/companyService.js:155 |
| 15 | User | findOne({ email }) | Y | backend/src/services/companyService.js:169 |
| 19 | User | findOne({ companyId, role: "company_moderator", email: { $ne } }) | Y | backend/src/services/companyService.js:271 (trong `assertNoOtherModerator`, gọi ở :184) |
| 21 | CompanyInvite | findOne({ companyId, email: { $ne }, status: "pending", expiresAt > now }) | Y | backend/src/services/companyService.js:185 |
| 25 | CompanyInvite | create({ companyId, email, tokenHash, status: "pending", expiresAt, invitedBy }) | Y | backend/src/services/companyService.js:208 |

Message trả về (6–8, 14, 16–18, 20, 22–24, 26–29) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireAdmin`, `adminAuditLog`, `asyncHandler` (middleware); `slugify`, `hashToken`, `crypto.randomBytes` (helper); `Company.findOne({ slug })` chống trùng slug (companyService.js:74, chỉ thêm hậu tố, không chặn tạo); nhánh 400 "Tên công ty không được để trống" của `createCompany` (FE đã chặn ở `handleCreateCompany`, bỏ để sơ đồ trong giới hạn số message); `CompanyInvite.updateMany` thu hồi lời mời cũ còn `pending` của cùng email trước khi tạo lời mời mới (companyService.js:199, thao tác dọn dẹp phụ); `handleCopyInviteUrl` (AdminCompanies.jsx:188, chỉ chép link vào clipboard). Kiểm tra email sai định dạng chạy trước `Company.findById`; sơ đồ gộp các lỗi 400/404 vào một guard sau hai lần đọc.

**[ĐỀ XUẤT]:**
- Code **không gửi email** lời mời: `inviteModerator` chỉ trả `inviteUrl` (`${FRONTEND_URL}/company-invite/<rawToken>`, adminCompanyController.js:60–61) để Admin tự sao chép và gửi; `emailService.js` không có hàm cho lời mời công ty. Đề xuất `EmailService.sendCompanyInviteEmail(to, companyName, inviteUrl)` gọi sau `CompanyInvite.create`. Sơ đồ không vẽ EmailService vì chưa có trong code.

### 3.26.2 Build Company Rubric — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyRubrics | save(andSubmit) | Y | frontend/src/app/pages/company/CompanyRubrics.jsx:260 (hàm của modal `RubricEditorModal` trong cùng file) |
| 2 | CompanyRouter | POST /api/company/rubrics(body) | Y | backend/src/routes/company.js:43 |
| 3 | CompanyWorkspaceController | createRubric(req, res) | Y | backend/src/controllers/companyWorkspaceController.js:671 |
| 4 | RoleCategories | isValidRoleCategory(roleCategory) | Y | backend/src/services/roleCategories.js:46 (gọi ở companyWorkspaceController.js:681) |
| 7 | CompanyRubric | findOne({ companyId, roleCategory }).sort({ version: -1 }) | Y | backend/src/controllers/companyWorkspaceController.js:686 |
| 9 | CompetencyFramework | isValidCompetencyKey(shrmKey) | Y | backend/src/services/competencyFramework.js:112 (gọi trong `normalizeRubricCriteria`, companyWorkspaceController.js:77) |
| 11 | QuestionBank | countDocuments({ _id: { $in }, orgId, status: { $in: COMPANY_REVIEWED_STATUSES } }) | Y | backend/src/controllers/companyWorkspaceController.js:96 |
| 14 | CompanyRubric | create({ ..., version: max + 1, status: "draft", criteria }) | Y | backend/src/controllers/companyWorkspaceController.js:696 |
| 17 | CompanyRouter | POST /api/company/rubrics/:id/submit() | Y | backend/src/routes/company.js:46 |
| 18 | CompanyWorkspaceController | submitRubric(req, res) | Y | backend/src/controllers/companyWorkspaceController.js:749 |
| 19 | CompanyRubric | findById(id) | Y | backend/src/controllers/companyWorkspaceController.js:750 |
| 23 | CompanyRubric | save() | Y | backend/src/controllers/companyWorkspaceController.js:790 |
| 25 | RubricReviewService | scheduleRubricReview(rubricId, userId) | Y | backend/src/services/rubricReviewService.js:282 (gọi ở companyWorkspaceController.js:792) |

Message trả về (5, 6, 8, 10, 12, 13, 15, 16, 20–22, 24, 26) không gọi hàm nên không liệt kê. Message 25 là lời gọi bất đồng bộ (controller không `await`, AI kiểm tra rubric CO-09 chạy nền) nên không có message trả về.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); `normalizeRubricCriteria`, `missingLevelDescriptions`, `rubricCriteriaError`, `assertSameCompany` (hàm nội bộ / helper; kiểm tra thể hiện bằng guard của alt; `rubricCriteriaError` gọi lại `isValidCompetencyKey` lúc gửi duyệt, gộp vào guard 400 thứ hai); tính tổng trọng số viết inline (`reduce`, companyWorkspaceController.js:772) nên thể hiện bằng guard; nhánh lưu bản nháp đã có (`updateRubric`, `PATCH /api/company/rubrics/:id`) và gửi duyệt từ danh sách (`CompanyRubrics.submit(id)`, CompanyRubrics.jsx:101) — cùng endpoint submit. Không có service riêng cho rubric: controller đọc / ghi model trực tiếp. Gửi duyệt không tạo `ModerationItem` và không gửi thông báo cho Platform Moderator (comment trong code CO-07).

**[ĐỀ XUẤT]:** không có.

### 3.26.3 Approve Company Rubric — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | ModeratorRubrics | handleApprove(rubric) | Y | frontend/src/app/pages/moderator/ModeratorRubrics.jsx:95 |
| 2 | ModeratorRouter | POST /api/moderator/rubrics/:id/approve(body) | Y | backend/src/routes/moderator.js:76 |
| 3 | ModeratorRubricController | approve(req, res) | Y | backend/src/controllers/moderatorRubricController.js:43 |
| 4 | CompanyRubric | findById(id) | Y | backend/src/controllers/moderatorRubricController.js:44 |
| 7 | CompanyRubric | updateMany({ companyId, roleCategory, _id: { $ne }, status: "approved" }, { status: "archived" }) | Y | backend/src/controllers/moderatorRubricController.js:52 |
| 9 | CompanyRubric | save() | Y | backend/src/controllers/moderatorRubricController.js:71 |
| 12 | ModeratorRubrics | handleRejectConfirm(e) | Y | frontend/src/app/pages/moderator/ModeratorRubrics.jsx:122 |
| 13 | ModeratorRouter | POST /api/moderator/rubrics/:id/reject(body) | Y | backend/src/routes/moderator.js:77 |
| 14 | ModeratorRubricController | reject(req, res) | Y | backend/src/controllers/moderatorRubricController.js:79 |
| 15 | CompanyRubric | findById(id) | Y | backend/src/controllers/moderatorRubricController.js:80 |
| 19 | CompanyRubric | save() | Y | backend/src/controllers/moderatorRubricController.js:100 |

Message trả về (5, 6, 8, 10, 11, 16–18, 20, 21) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireModerator`, `moderatorAuditLog`, `asyncHandler` (middleware); bước xem trước `GET /api/moderator/rubrics`, `GET /api/moderator/rubrics/:id` và AI kiểm tra rubric `POST /api/moderator/rubrics/:id/ai-review` (CO-09, use case 3.26.7) — không bắt buộc trước khi duyệt; `confirmDialog` ở FE. Không có service: controller đọc / ghi model trực tiếp.

**[ĐỀ XUẤT]:**
- `approve` không kiểm tra rubric đang ở `pending_review` (moderatorRubricController.js:43–76): gọi thẳng API vẫn duyệt được rubric `draft`, `rejected` hoặc `archived`. Đề xuất thêm guard 409 "Chỉ duyệt rubric đang chờ duyệt" cho cả `approve` và `reject`. Sơ đồ vẽ đúng code hiện tại, không vẽ guard này.
- Duyệt / trả lại không gửi thông báo cho Company Moderator; công ty chỉ thấy kết quả khi mở lại trang Rubric (`moderationNote.comment`). Đề xuất `deliverNotification` tới Company Moderator của công ty (cần thêm loại thông báo vào `NOTIFICATION_TYPE_GROUPS`).

### 3.26.4 Generate Company Questions — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyQuestions | handleGenerateStarter() | Y | frontend/src/app/pages/company/CompanyQuestions.jsx:299 |
| 2 | CompanyRouter | POST /api/company/questions/generate(body) | Y | backend/src/routes/company.js:33 |
| 3 | CompanyWorkspaceController | generateQuestions(req, res) | Y | backend/src/controllers/companyWorkspaceController.js:532 |
| 4 | RoleCategories | isValidRoleCategory(roleCategory) | Y | backend/src/services/roleCategories.js:46 (gọi ở companyWorkspaceController.js:534) |
| 7 | CompanyQuestionGenService | generateCompanyQuestionDrafts({ companyId, roleCategory, count, userId }) | Y | backend/src/services/companyQuestionGenService.js:117 (gọi ở companyWorkspaceController.js:544) |
| 10 | QuestionBank | find({ orgId, roleCategory, status: { $ne: "rejected" } }).limit(30) | Y | backend/src/services/companyQuestionGenService.js:123 |
| 12 | PromptVersionService | getActivePrompt(COMPANY_QUESTION_GEN_KEY) | Y | backend/src/services/promptVersionService.js:79 (gọi ở companyQuestionGenService.js:129; key `company_question_gen`) |
| 14 | LLMProvider | callLLM(system, user, opts) | Y | backend/src/services/interviewQuestionService.js:254 (gọi trong `callAndParse`, companyQuestionGenService.js:100) |
| 18 | QuestionBank | find({ orgId, textHash: { $in } }) | Y | backend/src/services/companyQuestionGenService.js:166 |
| 20 | QuestionBank | create({ ..., orgId: companyId, source: "org_template", status: "draft", provenance }) | Y | backend/src/services/companyQuestionGenService.js:192 |

Message trả về (5, 6, 8, 9, 11, 13, 15–17, 19, 21–24) không gọi hàm nên không liệt kê.

`LLMProvider` (`<<External>>`) là nhà cung cấp LLM mà `callLLM` (export trong `backend/src/services/interviewQuestionService.js`) gọi tới, chọn qua `getLLMProvider()` theo `LLM_BASE_URL`. Dùng cùng tên `LLMProvider` với 3.4.4 và 3.4.7.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `companyQuestionGenLimiter`, `asyncHandler` (middleware); `isLLMConfigured` (kiểm tra cấu hình, thể hiện bằng guard 503); `getRoleCategory` trong service (kiểm lại roleCategory, controller đã kiểm); `targetCompetencies`, `buildCompetencyPromptBlock`, `distributionGuide`, `buildCompanyQuestionGenPrompt`, `normalizeGeneratedQuestions`, `extractJson`, `activeLLMModel` (helper dựng prompt / chuẩn hóa kết quả); lần gọi `callLLM` thứ hai để sửa JSON hỏng (`company_question_json_repair`, :104); `createTrace` / `finalizeTrace` (Langfuse, chỉ ghi vết); bỏ qua câu trùng khóa `11000` khi hai lượt sinh song song (:194). Đọc `PromptVersion` nằm trong `getActivePrompt` (có cache trong bộ nhớ) nên không vẽ lifeline riêng.

**[ĐỀ XUẤT]:** không có.

### 3.28.3 Record Session Outcome — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | SessionOutcomeForm | submit() | Y | frontend/src/app/components/learningPath/SessionOutcomeForm.jsx:107 |
| 2 | LearningPathsRouter | PATCH /api/learning-paths/:id/sessions/:sid/outcome(body) | Y | backend/src/routes/learningPaths.js:94 |
| 3 | LearningPathSessionsService | recordLearningPathSessionOutcome(actor, pathId, sessionId, body) | Y | backend/src/services/learningPathSessionsService.js:279 |
| 4 | LearningPath | findById(pathId) | Y | backend/src/services/learningPathsService.js:79 (`loadPathForMentor`, gọi ở learningPathSessionsService.js:280) |
| 6 | LearningPathSession | findOne({ _id: sessionId, pathId }) | Y | backend/src/services/learningPathSessionsService.js:267 (`loadSessionOfPath`, gọi ở dòng 281) |
| 12 | CompetencyFramework | suggestOutcome(scoreByKey, session.shrmKeys) | Y | backend/src/services/competencyFramework.js:182 (gọi ở learningPathSessionsService.js:295) |
| 14 | LearningPathSession | findOneAndUpdate({ ..., status: "scheduled" }, { status: "done", outcome, feedback }) | Y | backend/src/services/learningPathSessionsService.js:297 |
| 16 | LearningPathSession | create({ attempt: attempt + 1, retakeOf, status: "planned" }) | Y | backend/src/services/learningPathSessionsService.js:323 |
| 18 | LearningPath | updateOne({ status: "active" }, { status: "completed", completedAt }) | Y | backend/src/services/learningPathSessionsService.js:339 |
| 20 | NotificationDeliveryService | deliverNotification(candidateId, { type: "learning_path_session_result" }) | Y | backend/src/services/notificationDeliveryService.js:29 (qua `notifyCandidateOfOutcome`, learningPathSessionsService.js:355, gọi ở dòng 342) |
| 22 | CompetencyProfileService | scheduleCompetencyRecompute(candidateId) | Y | backend/src/services/competencyProfileService.js:252 (gọi ở learningPathSessionsService.js:343) |

Message trả về (5, 7–11, 13, 15, 17, 19, 21, 23–25) không gọi hàm nên không liệt kê.

Ghi chú:
- Module không có Controller, router gọi thẳng service.
- Lớp `<<Page>>` là component `SessionOutcomeForm` (handler `submit`), được trang `MentorSessionFeedback` (`/mentor/session-feedback/:sessionId`, MentorSessionFeedback.jsx:115) hiển thị thay form ghi chú khi booking có `learningPathId`.
- **Feedback buổi (3.7.4) không phải request riêng trong luồng này**: với buổi lộ trình, trang bỏ form phản hồi chung (`updateMentorNotes`) và nhận xét (`feedback.summary`, `strengths`, `improvements`, `scores`) đi cùng body của `PATCH .../outcome`, được ghi trong message 14. Vì vậy không vẽ message riêng cho 3.7.4.
- Kết thúc buổi (`completeMentorBooking`, nút `finishBooking`, SessionOutcomeForm.jsx:98) là request riêng trước đó (điều kiện tiên quyết: booking `completed`, guard 409); thu nhập mentor tính ở đó (LP-14).
- `nextStep` do `resolveOutcomeNextStep` (utils/learningPathOutcome.js, gọi ở dòng 319) quyết định, thể hiện bằng guard; hai giá trị còn lại `OPEN_NEXT` (mở buổi sau) và `SUPPLEMENTARY_REQUIRED` (mentor đề xuất buổi bổ sung có phí qua request riêng `POST .../supplementary`) không ghi DB.
- `scheduleCompetencyRecompute` không được `await`: gộp lại hồ sơ năng lực (PR-06) chạy nền, lỗi chỉ ghi log.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (learningPaths.js:25–31), `mutationLimit`, `asyncHandler`; `validateOutcome` (Joi, dòng 239–257, thể hiện bằng guard 400), `getFramework().version`, `learningPathDTO` (dựng response). Để giữ ≤ 26 message: `Booking.findById(session.bookingId)` kiểm buổi đã `completed` (dòng 289–292, thể hiện trong guard 409; trong code kiểm sau guard 400) và `LearningPathSession.find({ pathId })` lấy danh sách buổi cho `resolveOutcomeNextStep` (dòng 318).

**[ĐỀ XUẤT]:** không có.

### 3.28.6 Accept or Request Revision of Learning Path — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | LearningPathDetail | run(() => acceptLearningPath(id, version), message) | Y | frontend/src/app/pages/learningPaths/LearningPathDetail.jsx:69 (gọi ở dòng 203) |
| 2 | LearningPathsRouter | POST /api/learning-paths/:id/accept(body) | Y | backend/src/routes/learningPaths.js:68 |
| 3 | LearningPathsService | acceptLearningPath(actor, pathId, body) | Y | backend/src/services/learningPathsService.js:410 |
| 4 | LearningPath | findById(pathId) | Y | backend/src/services/learningPathsService.js:390 (`loadPathForCandidate`, gọi ở dòng 411) |
| 8 | LearningPath | findOneAndUpdate({ ... }, { status: "pending_payment", acceptedAt }) | Y | backend/src/services/learningPathsService.js:419 |
| 10 | NotificationDeliveryService | deliverNotification(mentor.userId, { type: "learning_path_accepted" }) | Y | backend/src/services/notificationDeliveryService.js:29 (qua `notifyMentor`, learningPathsService.js:399, gọi ở dòng 427) |
| 14 | LearningPathDetail | run(() => requestLearningPathRevision(id, note), message) | Y | frontend/src/app/pages/learningPaths/LearningPathDetail.jsx:69 (gọi ở dòng 192) |
| 15 | LearningPathsRouter | POST /api/learning-paths/:id/request-revision(body) | Y | backend/src/routes/learningPaths.js:72 |
| 16 | LearningPathsService | requestLearningPathRevision(actor, pathId, body) | Y | backend/src/services/learningPathsService.js:439 |
| 17 | LearningPath | findById(pathId) | Y | backend/src/services/learningPathsService.js:390 (`loadPathForCandidate`, gọi ở dòng 440) |
| 21 | LearningPath | findOneAndUpdate({ ... }, { status: "revision_requested", revisionNote }) | Y | backend/src/services/learningPathsService.js:445 |
| 23 | NotificationDeliveryService | deliverNotification(mentor.userId, { type: "learning_path_revision_requested" }) | Y | backend/src/services/notificationDeliveryService.js:29 (qua `notifyMentor`, gọi ở learningPathsService.js:453) |

Message trả về (5–7, 9, 11–13, 18–20, 22, 24–26) không gọi hàm nên không liệt kê.

Ghi chú:
- Module không có Controller, router gọi thẳng service.
- Trang không có handler riêng cho từng nút: cả hai nút gọi `run(action, message)` với hàm API tương ứng; chấp nhận xong thì trang gọi `goCheckout()` để sang thanh toán trọn gói (mục 3.28.2).
- Guard 409 là kiểm tra inline `path.status !== "proposed"` và `input.version !== path.version` (dòng 413–418, 442–444); `findOneAndUpdate` trả `null` (đổi trạng thái song song) cũng trả 409 (dòng 424, 450), gộp vào cùng guard. Nhánh yêu cầu sửa gộp 400 (Joi `revisionInput`, ghi chú 5–2000 ký tự, dòng 56) và 409 vào một guard để giữ ≤ 26 message.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (learningPaths.js:25–31), `mutationLimit`, `asyncHandler`; `requireCandidate` + 404 khi lộ trình không thuộc ứng viên hoặc còn `draft` (`loadPathForCandidate`, dòng 382–393); `validate`, `learningPathDTO` (dựng response); `User.findById` lấy tên ứng viên và `Mentor.findById` lấy `userId` trong `notifyMentor` (chỉ để soạn nội dung thông báo, dòng 397, 426, 452).

**[ĐỀ XUẤT]:** không có.

### 3.28.7 Schedule Learning Path Session — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | SessionSchedulePicker | submit() | Y | frontend/src/app/components/learningPath/SessionSchedulePicker.jsx:43 |
| 2 | LearningPathsRouter | POST /api/learning-paths/:id/sessions/:sid/schedule(body) | Y | backend/src/routes/learningPaths.js:88 |
| 3 | LearningPathSessionsService | scheduleLearningPathSession(actor, pathId, sessionId, body) | Y | backend/src/services/learningPathSessionsService.js:120 |
| 4 | LearningPath | findById(pathId) | Y | backend/src/services/learningPathsService.js:390 (`loadPathForCandidate`, gọi ở learningPathSessionsService.js:121) |
| 6 | LearningPathSession | find({ pathId }) | Y | backend/src/services/learningPathSessionsService.js:125 |
| 8 | LearningPathSchedule | checkSessionSchedulable(path, sessions, sessionId) | Y | backend/src/utils/learningPathSchedule.js:64 (gọi ở learningPathSessionsService.js:126) |
| 9 | LearningPathSchedule | findSchedulableSession(path, sessions) | Y | backend/src/utils/learningPathSchedule.js:51 (gọi ở dòng 77) |
| 15 | BookingConflictService | findCandidateBookingConflict(candidateId, { date, timeSlot, durationMinutes }) | Y | backend/src/services/bookingConflictService.js:42 (gọi ở learningPathSessionsService.js:140) |
| 19 | LearningPathSession | findOneAndUpdate({ ..., status: "planned" }, { status: "scheduled", bookingId }) | Y | backend/src/services/learningPathSessionsService.js:144 |
| 21 | Booking | create({ ..., learningPathSessionId, paymentStatus: "paid" }) | Y | backend/src/services/learningPathSessionsService.js:154 (field tiền từ `learningPathBookingMoney`, utils/learningPathBookingMoney.js:29) |
| 23 | NotificationDeliveryService | deliverNotification(mentor.userId, { type: "booking_confirmed" }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi ở learningPathSessionsService.js:185) |

Message trả về (5, 7, 10–14, 16–18, 20, 22, 24–26) không gọi hàm nên không liệt kê.

Ghi chú:
- Module không có Controller, router gọi thẳng service.
- Lớp `<<Page>>` là component `SessionSchedulePicker` (handler `submit` nằm ở đây), được nhúng trong trang `LearningPathDetail` (`/learning-paths/:id`, LearningPathDetail.jsx:127).
- `LearningPathSchedule` là module `utils/learningPathSchedule.js` (hàm thuần, không truy vấn DB), vẽ stereotype `<<Utility>>`. Service không gọi thẳng `findSchedulableSession`; nó gọi `checkSessionSchedulable`, hàm này gọi `findSchedulableSession` để xác định buổi đang mở.
- Booking lộ trình tạo với `status: "confirmed"`, `paymentStatus: "paid"`, `paymentMethod: "learning_path"`, gắn `learningPathId` + `learningPathSessionId`, **không** gắn `mentorshipRequestId` (LP-02). `platformFee = round(shareAmount × platformFeeRate)`.
- Guard 400: `validateSchedule` (Joi, dòng 50–60), `isBookingSlotInFuture` (dòng 136), `mentorSlotClosedReason` của bookingsService (dòng 137–138). Guard 409: mentor tạm ngưng (dòng 133–135), `assertMentorSlotFree` (dòng 139), xung đột lịch ứng viên (dòng 141, thông báo `candidateConflictMessage`). Thứ tự trong code: mentor tạm ngưng (409) được kiểm trước các kiểm tra 400; sơ đồ gộp vào guard 409.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (learningPaths.js:25–31), `mutationLimit`, `asyncHandler`; `validateSchedule`, `blockMessage`, `bookingNotes` (helper); `Mentor.findById` lấy lịch rảnh mentor (dòng 130) và `Booking.findOne` trong `assertMentorSlotFree` (dòng 89), chỉ thể hiện qua guard 400/409 để giữ ≤ 26 message; `MentorshipRequest.findById` lấy `sessionType`, tên CV/JD cho booking (dòng 151); `User.findById` lấy tên ứng viên cho thông báo (dòng 183); nhánh `Booking.create` lỗi trùng khung giờ (11000) → `LearningPathSession.updateOne` trả buổi về `planned` rồi 409 (dòng 174–181); `learningPathDTO` (dựng response).

**[ĐỀ XUẤT]:** không có.

### 3.29.1 Configure Practice Program — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyPracticeProgram | save(enabled) | Y | frontend/src/app/pages/company/CompanyPracticeProgram.jsx:76 |
| 2 | CompanyRouter | PUT /api/company/jobs/:id/practice-program(body) | Y | backend/src/routes/company.js:59 |
| 3 | CompanyPracticeCompanyService | savePracticeProgram(companyId, userId, jobId, body) | Y | backend/src/services/companyPracticeCompanyService.js:196 |
| 4 | JobPost | findOne({ _id: jobId, companyId }) | Y | backend/src/services/companyPracticeCompanyService.js:41 (trong `loadCompanyJob`) |
| 8 | CompanyRubric | find({ _id: { $in }, companyId }) | Y | backend/src/services/companyPracticeCompanyService.js:120 (trong `assertRubricsAttachable`) |
| 12 | JobPost | findOneAndUpdate({ _id, companyId }, { $set: { practiceProgram } }) | Y | backend/src/services/companyPracticeCompanyService.js:210 |

Message trả về (5–7, 9–11, 13–16) không gọi hàm nên không liệt kê.

Route gọi thẳng service (không có controller): `companyRouter.put(...)` gọi `practiceCompany.savePracticeProgram` rồi `res.json` (mặc định 200), lỗi `httpError` đi qua `errorHandler`.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); `validateProgram` (Joi), `normalizeSchedule`, `normalizeSlots`, `normalizePracticeDate`, `assertSellable`, `assertRubricsAttachable`, `practiceProgramDTO` (kiểm tra viết inline / helper, thể hiện bằng guard `Invalid input`; guard 400 gộp kiểm tra Joi, điều kiện mở bán và rubric vì cùng mã 400); `programFormError` ở FE; luồng phụ chép quy trình từ tin khác `POST /api/company/jobs/:id/practice-program/copy` (`copyPracticeProgram`) và đọc quy trình `GET .../practice-program` (`getPracticeProgram`).

**Lệch với mô tả use case / SDD 3.29:** code không còn bắt buộc "đã khai báo lịch" khi bật bán (`assertSellable` chỉ kiểm job `draft`/`published`, giá > 0, ≥ 1 vòng; `hasDeclaredSchedule` chỉ dùng để trả cờ `hasSchedule`). Trang `CompanyPracticeProgram` không có ô nhập lịch rảnh (chú thích trong file: "Lịch không khai báo ở đây: HR xếp giờ từng vòng"); FE chỉ gửi lại nguyên `availableSlots` / `blockedDates` / `recurringSchedule` đã tải về. Lịch rảnh trong `practiceProgram` không được đọc ở bước xếp lịch (xem 3.29.4).

**[ĐỀ XUẤT]:** không có.

### 3.29.2 Start Practice Package — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | JobDetail | submit(e) | Y | frontend/src/app/components/practice/JobPracticePanel.jsx:44 (`BuyPracticeDialog`, hộp thoại mua gói trong trang `JobDetail` qua `JobPracticePanel`, pages/jobs/JobDetail.jsx:600) |
| 2 | JobsRouter | POST /api/jobs/:id/practice(body) | Y | backend/src/routes/jobs.js:52 |
| 3 | CompanyPracticeService | purchaseCompanyPractice(userId, jobId, body) | Y | backend/src/services/companyPracticeService.js:120 |
| 4 | PublicJobsService | findPublicJob(jobId) | Y | backend/src/services/publicJobsService.js:164 (gọi ở companyPracticeService.js:129) |
| 6 | CVDocument | findOne({ _id: cvId, userId }) | Y | backend/src/services/companyPracticeService.js:134 |
| 8 | CompanyPractice | exists({ candidateId, jobPostId, status }) | Y | backend/src/services/companyPracticeService.js:140 |
| 12 | CompanyPractice | create([{ ..., status: "pending_payment" }]) | Y | backend/src/services/companyPracticeService.js:164 |
| 14 | CompanyPracticeRound | insertMany([{ ..., status: "locked" }]) | Y | backend/src/services/companyPracticeService.js:180 |
| 18 | Checkout | handlePay({ silent }) | Y | frontend/src/app/pages/booking/Checkout.jsx:1465 (nhánh gói luyện :1505–1525; tự chạy sau khi ứng viên bấm xác nhận đơn, :1949) |
| 19 | CompanyPracticesRouter | POST /api/company-practices/:id/checkout() | Y | backend/src/routes/companyPractices.js:57 |
| 20 | CompanyPracticePaymentService | checkoutCompanyPractice(userId, practiceId) | Y | backend/src/services/companyPracticePaymentService.js:69 |
| 21 | PaymentsService | recordTransferPending({ ... }) | Y | backend/src/services/paymentsService.js:343 (gọi ở companyPracticePaymentService.js:127) |

Message trả về (5, 7, 9–11, 13, 15–17, 22–25) không gọi hàm nên không liệt kê. Sơ đồ có 25 message.

Route gọi thẳng service (không có controller). Sau `201 Created`, `BuyPracticeDialog` điều hướng sang `/checkout?type=company_practice&practiceId=...`; trang `Checkout` gọi `handlePay` khi ứng viên xác nhận đơn.

**Đã lược bỏ:** `authJwt`, `requireRole("customer")`, `requireVerifiedEmail`, `mutationLimit`, `asyncHandler` (middleware); `isPracticeOnSale`, `assertId` (kiểm tra inline, thể hiện bằng guard 400); `Company.findById(...).select("practiceFeeRate")` và `planLearningPathMoney` (đọc phí, chia tiền từng vòng — phụ trợ tính `shareAmount` / `platformFee`); `runInTransaction`, `CompanyPractice.deleteOne` khi không có transaction, bắt lỗi `11000` → 409; `notifyCompanyPractice("purchased")` (thông báo); `candidatePracticeDTO`. Trong `checkoutCompanyPractice`: `loadPracticeForCandidate` (đọc lại gói), `Payment.findOne` (dùng lại mã còn hạn), `expireCompanyPracticeTransferIfNeeded`, `generatePiOrderRef` + `CompanyPractice.updateOne({ paymentRef })` (compare-and-set mã PI), `practiceView` — gộp trong message "ghi nhận chờ chuyển khoản" (`recordTransferPending`) theo yêu cầu; các nhánh 409 của checkout (gói đã thanh toán / không ở `pending_payment` / giao dịch đang đối soát). Bước "xem quy trình" (`GET /api/jobs/:id`, `getPublicJob` trả `practice.roundCount`, `price`) và bước báo đã chuyển khoản (`PATCH /:id/submit-transfer`) không vẽ.

**Lệch với mô tả use case:** "mua / bắt đầu gói" là hai request riêng: `POST /api/jobs/:id/practice` (tạo `CompanyPractice` `pending_payment` + các vòng `locked`) rồi `POST /api/company-practices/:id/checkout` (sinh mã PI, Payment `company_practice` pending). Gói chỉ `active` (vòng 1 `open`) khi SePay webhook hoặc Admin xác nhận tiền (`confirmCompanyPracticeTransfer`), không thuộc luồng này. Để giữ ≤ 26 message, các nhánh lỗi 400 / 404 / 409 của `purchaseCompanyPractice` gộp thành 1 guard đặt sau 3 truy vấn; trong code, kiểm tra "chưa đồng ý / chưa chọn CV" (400) chạy trước khi đọc DB, các kiểm tra còn lại chạy ngay sau truy vấn tương ứng.

**[ĐỀ XUẤT]:** không có.

### 3.29.4 Schedule Practice Round — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyPracticeDetail | submit(e) | Y | frontend/src/app/pages/company/CompanyPractices.jsx:47 (`ScheduleForm`, form xếp lịch trong trang `CompanyPracticeDetail`, :298) |
| 2 | CompanyRouter | POST /api/company/practices/:id/rounds/:rid/schedule(body) | Y | backend/src/routes/company.js:75 |
| 3 | CompanyPracticeRoundsService | proposeRoundSchedule(companyId, userId, practiceId, roundId, body) | Y | backend/src/services/companyPracticeRoundsService.js:74 |
| 4 | CompanyPracticeRound | exists({ _id: { $ne }, jobPostId, date, timeSlot, status }) | Y | backend/src/services/companyPracticeRoundsService.js:91 |
| 6 | BookingConflictService | findCandidateBookingConflict(candidateId, { date, timeSlot, durationMinutes, excludeRoundId }) | Y | backend/src/services/bookingConflictService.js:42 (gọi ở companyPracticeRoundsService.js:95) |
| 10 | CompanyPracticeRound | findOneAndUpdate({ _id, status }, { $set: { status: "proposed", ... } }) | Y | backend/src/services/companyPracticeRoundsService.js:102 |
| 12 | CompanyPracticeRoundEvents | logRoundEvent(roundId, { type: "proposed", ... }) | Y | backend/src/services/companyPracticeRoundEvents.js:44 (gọi ở companyPracticeRoundsService.js:113; `type` là `rescheduled` khi đổi lịch) |
| 16 | PracticeDetail | send(accept = true) | Y | frontend/src/app/pages/practice/PracticeDetail.jsx:29 (`RoundResponse` trong trang `PracticeDetail`, :269) |
| 17 | CompanyPracticesRouter | POST /api/company-practices/:id/rounds/:rid/respond(body) | Y | backend/src/routes/companyPractices.js:73 |
| 18 | CompanyPracticeRoundsService | respondRoundSchedule(userId, practiceId, roundId, body) | Y | backend/src/services/companyPracticeRoundsService.js:125 |
| 19 | BookingConflictService | findCandidateBookingConflict(userId, { date, timeSlot, durationMinutes, excludeRoundId }) | Y | backend/src/services/bookingConflictService.js:42 (gọi ở companyPracticeRoundsService.js:135) |
| 21 | CompanyPracticeRound | findOneAndUpdate({ _id, status: "proposed", date, timeSlot }, { $set: { status: "scheduled", ... } }) | Y | backend/src/services/companyPracticeRoundsService.js:141 |
| 23 | CompanyPracticeRoundEvents | logRoundEvent(roundId, { type: "confirmed", ... }) | Y | backend/src/services/companyPracticeRoundEvents.js:44 (gọi ở companyPracticeRoundsService.js:151) |

Message trả về (5, 7–9, 11, 13–15, 20, 22, 24–26) không gọi hàm nên không liệt kê. Sơ đồ có 26 message.

Route gọi thẳng service (không có controller). `findCandidateBookingConflict` xét cả Booking đang hoạt động lẫn vòng luyện `proposed` / `scheduled` của ứng viên, bỏ chính vòng đang xếp qua `excludeRoundId`. `logRoundEvent` ghi `$push` vào `CompanyPracticeRound.events` (lịch sử dùng khi tranh chấp), vẽ một message theo quy ước.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `requireRole("customer")`, `mutationLimit`, `asyncHandler` (middleware); `assertId`, `cleanText`, `isBookingSlotInFuture` (kiểm tra inline, thể hiện bằng guard). Bước tải gói / vòng gộp vào message gọi service (không mang nghĩa nghiệp vụ riêng): phía HR `loadRoundForCompany` (`CompanyPractice.findOne({ _id, companyId })` :59, `CompanyPracticeRound.findOne` :61), phía ứng viên `loadRoundForCandidate` → `loadPracticeForCandidate` (`CompanyPractice.findOne({ _id, candidateId })`, `CompanyPracticeRound.findOne` :51); vì vậy bỏ lifeline / class `CompanyPractice` và `CompanyPracticeRound.findOne`. Phía HR: nhánh 404 không tìm thấy gói / vòng; guard lỗi gộp 400 (ngày giờ sai định dạng, cách hiện tại < 60 phút) và 409 (gói chưa `active`, vòng không ở `open`/`proposed`, giờ ứng viên đã từ chối trong `declines`, giờ đã xếp cho ứng viên khác cùng tin, ứng viên trùng lịch) thành 1 alt đặt sau 2 truy vấn — trong code kiểm tra trạng thái (409) và định dạng / thời gian (400) chạy trước `exists` và `findCandidateBookingConflict`. Phía ứng viên: mọi nhánh 409 (trùng lịch với `candidateConflictMessage`, gói không còn hoạt động, vòng không có lịch chờ xác nhận, đã quá giờ hẹn, unique index `11000` khi giờ vừa được chốt cho ứng viên khác, lịch vừa bị đổi); `actorNameOf`; `notifyCompanyPractice("proposed" | "confirmed")` (thông báo + email); `roundDTO`. Nhánh ứng viên báo không tham gia (`{ accept: false, reason }` → vòng về `open`, `$push declines`, `logRoundEvent("declined")`) và việc tự huỷ lịch chưa trả lời khi tới giờ (`expireUnansweredProposals`, chạy trong `bookingStaleSweepJob`) không vẽ.

**Lệch với mô tả use case:** code không kiểm tra lịch rảnh của công ty. HR tự chọn giờ bất kỳ (`proposeRoundSchedule`, chú thích file: "Giờ do công ty tự sắp, không theo khung giờ khai báo"), chỉ cần cách hiện tại ≥ 60 phút (`PRACTICE_MIN_LEAD_MINUTES`). `utils/availability.js` với `openWhenUndeclared: false` không còn được gọi ở luồng gói luyện (chỉ `bookingsService.js:433` dùng, với `openWhenUndeclared: true`). Luồng xếp lịch là HR đề xuất → ứng viên xác nhận (đề xuất (av), 03/12/2026), không phải ứng viên tự chọn giờ; không tạo Booking (quyết định F1).

**[ĐỀ XUẤT]:** không có.

### 3.29.6 Record Round Outcome — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyPracticeDetail | submit(e) | Y | frontend/src/app/pages/company/CompanyPractices.jsx:150 (`OutcomeForm`, form chấm vòng trong trang `CompanyPracticeDetail`, :323) |
| 2 | CompanyRouter | PATCH /api/company/practices/:id/rounds/:rid/outcome(body) | Y | backend/src/routes/company.js:78 |
| 3 | CompanyPracticeOutcomeService | recordRoundOutcome(companyId, userId, practiceId, roundId, body) | Y | backend/src/services/companyPracticeOutcomeService.js:229 |
| 4 | CompanyPractice | findOne({ _id: practiceId, companyId }) | Y | backend/src/services/companyPracticeOutcomeService.js:46 (trong `loadCompanyPractice`) |
| 6 | CompanyPracticeRound | findOne({ _id: roundId, practiceId }) | Y | backend/src/services/companyPracticeOutcomeService.js:54 (trong `loadCompanyRound`) |
| 12 | CompanyPracticeRound | findOneAndUpdate({ _id, status: "scheduled" }, { $set: { status: "done", ... } }) | Y | backend/src/services/companyPracticeOutcomeService.js:249 |
| 14 | CompanyPracticeRoundEvents | logRoundEvent(roundId, { type: "outcome_recorded", ... }) | Y | backend/src/services/companyPracticeRoundEvents.js:44 (gọi ở companyPracticeOutcomeService.js:255) |
| 16 | CompanyPracticeEarningsService | tryCreditCompanyForRound(roundId) | Y | backend/src/services/companyPracticeEarningsService.js:34 (gọi trong `afterRoundDone`, companyPracticeOutcomeService.js:213) |
| 17 | Company | updateOne({ _id: companyId }, { $inc: { finance.clearingBalance, finance.totalEarned } }) | Y | backend/src/services/companyPracticeEarningsService.js:57 |
| 20 | CompanyPracticeRound | findOneAndUpdate({ practiceId, order + 1, status: "locked" }, { $set: { status: "open" } }) | Y | backend/src/services/companyPracticeOutcomeService.js:215 (trong `afterRoundDone`) |
| 22 | CompanyPractice | updateOne({ _id, status: "active" }, { $set: { status: "completed" } }) | Y | backend/src/services/companyPracticeOutcomeService.js:223 (trong `afterRoundDone`) |

Message trả về (5, 7–11, 13, 15, 18–19, 21, 23–26) không gọi hàm nên không liệt kê. Sơ đồ có 26 message.

Route gọi thẳng service (không có controller). Bước 16–23 nằm trong `afterRoundDone(practice, round)` (companyPracticeOutcomeService.js:210, cũng được dùng khi ghi ứng viên vắng và khi lịch hết hạn chưa trả lời); sơ đồ vẽ thẳng các bước bên trong, không vẽ lời gọi nội bộ này. Tiền ghi có vào `finance.clearingBalance` của công ty = `shareAmount − platformFee` của vòng (`companyNetFromRound`), sau `PRACTICE_EARNINGS_HOLD_DAYS` (3 ngày) job `releaseEligibleCompanyEarnings` mới chuyển sang `availableBalance`.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); `assertId`, `isBookingAtOrPastStart`, `cleanText`, `cleanList` (kiểm tra inline, thể hiện bằng guard; nhánh 404 không tìm thấy gói / vòng và 409 gói chưa `active` / vòng chưa `scheduled` / chưa tới giờ gộp thành 1 nhánh để giữ ≤ 26 message); `validateRubricScores` gồm `CompanyRubric.findById(round.rubricId)` (đọc tiêu chí để kiểm điểm chấm, gộp vào guard 400); trong `tryCreditCompanyForRound`: `CompanyPracticeRound.findById`, `CompanyPracticeRound.updateOne` đánh dấu `companyEarningsCreditedAt` / `earningsClearAt`, `runInTransaction`, nhánh `net ≤ 0`; `CompanyPracticeRound.countDocuments` (đếm vòng còn lại, thể hiện bằng guard opt "Vòng cuối"); `scheduleCompetencyRecompute` (gộp lại hồ sơ năng lực ứng viên, chạy nền); `actorNameOf`; `notifyCompanyPractice("result")` (thông báo ứng viên); `getCompanyPractice` (đọc lại gói + ứng viên + CV để trả response).

**Lệch với mô tả use case:** "vắng" không đi qua endpoint này. Ghi vắng là request riêng `POST /api/company/practices/:id/rounds/:rid/no-show { party }` (`recordRoundNoShow`, companyPracticeOutcomeService.js:291): ứng viên vắng (sau 5 phút từ giờ bắt đầu, ứng viên chưa vào phòng) → vòng `done` + `not_passed`, vẫn ghi có công ty qua `afterRoundDone`; công ty vắng → vòng về `open` (`reopenRoundAsCompanyNoShow`), không ghi có. Endpoint `outcome` chỉ nhận `passed` / `not_passed`. Ghi có tiền cho công ty có nằm trong luồng (đồng bộ, ngay khi vòng `done`).

**[ĐỀ XUẤT]:** không có.

### 3.30.1 Book Mentor — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Checkout | handlePay() | Y | frontend/src/app/pages/booking/Checkout.jsx:1465 (mỗi slot gọi `createBooking` ở dòng 1719) |
| 2 | BookingsRouter | POST /api/bookings(body) | Y | backend/src/routes/bookings.js:12 |
| 3 | BookingsController | create(req, res) | Y | backend/src/controllers/bookingsController.js:33 |
| 4 | BookingsService | createBooking(userId, body) | Y | backend/src/services/bookingsService.js:542 |
| 5 | Mentor | findOne({ $or: [{ publicId }, { _id }] }) | Y | backend/src/services/bookingsService.js:573 |
| 9 | BookingsService | mentorSlotClosedReason(mentor, date, timeSlot) | Y | backend/src/services/bookingsService.js:432 (gọi ở dòng 635) |
| 12 | Booking | findOne({ mentorId, date, timeSlot, status }) | Y | backend/src/services/bookingsService.js:704 |
| 14 | BookingConflictService | findCandidateBookingConflict(userId, { date, timeSlot, durationMinutes }) | Y | backend/src/services/bookingConflictService.js:42 (gọi ở bookingsService.js:788) |
| 18 | Booking | create({ ... }) | Y | backend/src/services/bookingsService.js:873 |
| 20 | PaymentsService | recordTransferPending({ userId, type: "booking", ... }) | Y | backend/src/services/paymentsService.js:343 (gọi ở bookingsService.js:1028) |

Message trả về (6–8, 10, 11, 13, 15–17, 19, 21–24) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireVerifiedEmail`, `asyncHandler` (middleware); `User.findById` + `enforceExpiry` + `resolvePlanPerkDiscountRate` (đọc gói để tính ưu đãi 5%/10%), `User.findById` tài khoản mentor, `Mentor.updateOne` tự bật `available`; `normalizeBookingDate`, `parseBookingDateTime`, `isBookingSlotInFuture`, `resolveBookingPlatformFeeRate`, `validateCoupon` (tính giá và kiểm tra ngày giờ, ghi ở note và guard 400); nhánh `mentorshipRequestId` (`resolveRequestBooking`), nhánh credit đổi mentor (`validateRebookCreditApply`, booking `paid` ngay); nhánh slot trùng là booking `pending` của chính ứng viên (cập nhật `paymentRef` / coupon rồi trả lại booking cũ) và nhánh booking trùng đã hết hạn CK (`expireBookingTransferIfNeeded`); kiểm tra `paymentRef` của người khác (`Booking.findOne`, 409) và tối đa 5 slot một đơn (`Booking.countDocuments`, 400); chặn booking có phí khi thiếu JaaS ở production (503). Truy vấn `Booking.find` + `CompanyPracticeRound.find` bên trong `findCandidateBookingConflict`. Guard 400 gộp các kiểm tra mentor tạm ngưng / chưa duyệt (chạy ngay sau message 5) với kiểm tra ngày giờ.

**Lệch so với tên gọi use case:** mã `PI…` do FE sinh và gửi lên làm `orderNum`; đặt nhiều slot là nhiều lần `POST /api/bookings` dùng chung một mã PI (SePay gộp thành `booking_group`). Booking tạo ở `pending` / `paymentStatus: "pending"`; mentor không cần xác nhận riêng, khi SePay hoặc admin xác nhận tiền thì booking chuyển `confirmed`.

**[ĐỀ XUẤT]:** không có.

### 3.30.7 Complete Booking & Save Notes — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorMeetingDetail | handleCompleteSession() | Y | frontend/src/app/pages/mentor/MentorMeetingDetail.jsx:435 |
| 2 | BookingsRouter | PATCH /api/bookings/:id/complete() | Y | backend/src/routes/bookings.js:23 |
| 3 | BookingsController | completeForMentor(req, res) | Y | backend/src/controllers/bookingsController.js:57 |
| 4 | BookingsService | completeMentorBooking(mentorUserId, id) | Y | backend/src/services/bookingsService.js:1691 |
| 5 | Booking | findOne({ _id, mentorId }) | Y | backend/src/services/bookingsService.js:1697 |
| 11 | Booking | save() | Y | backend/src/services/bookingsService.js:1740 |
| 13 | MentorEarningsService | tryCreditMentorForCompletedBooking(bookingId) | Y | backend/src/services/mentorEarningsService.js:51 (gọi ở bookingsService.js:1744) |
| 14 | MentorEarningsService | mentorNetFromBooking(booking) | Y | backend/src/services/mentorEarningsService.js:21 (gọi ở dòng 61) |
| 15 | Mentor | updateOne({ _id }, { $inc: { "finance.clearingBalance", "finance.totalEarned" } }) | Y | backend/src/services/mentorEarningsService.js:83 |
| 20 | MentorSessionFeedback | handleSubmit() | Y | frontend/src/app/pages/mentor/MentorSessionFeedback.jsx:62 |
| 21 | BookingsRouter | PATCH /api/bookings/:id/notes(body) | Y | backend/src/routes/bookings.js:24 |
| 22 | BookingsController | updateNotesForMentor(req, res) | Y | backend/src/controllers/bookingsController.js:113 |
| 23 | BookingsService | updateMentorNotes(mentorUserId, id, body) | Y | backend/src/services/bookingsService.js:1998 |
| 24 | Booking | save() | Y | backend/src/services/bookingsService.js:2011 |

Message trả về (6–10, 12, 16–19, 25–27) không gọi hàm nên không liệt kê.

**Đã lược bỏ:** `authJwt`, `requireMentor`, `asyncHandler` (middleware); `getMentorByUserId` (`Mentor.findOne({ userId })`, lấy hồ sơ mentor để kiểm quyền sở hữu, 404 nếu không có); `isBookingAtOrPastStart`, `parseBookingDateTime` (kiểm tra giờ, thể hiện bằng guard 400); `promoteSessionCaptureToKnowledge` (chuyển nháp ghi chú live thành `MentorKnowledge`); trong `tryCreditMentorForCompletedBooking`: `Booking.findById`, `runInTransaction` và `Booking.updateOne` đánh dấu `mentorEarningsCreditedAt` / `earningsClearAt` (+7 ngày) / `earningsNetAmount` cùng transaction với message 15 (gộp vào guard `opt`); `notifyMentorBooking` báo thu nhập; `booking.populate`, `toPublicBooking`. Ở luồng ghi chú: kiểm tra `notes` rỗng (400), `Booking.findOne({ _id, mentorId })` (404), `notifyBookingOwner` và `sendMentorFeedbackEmail` gửi nhận xét cho học viên.

**Lệch so với tên gọi use case:** "hoàn thành" và "lưu ghi chú" là hai thao tác, hai trang, hai endpoint riêng (`/complete` trên trang chi tiết buổi, `/notes` trên trang phản hồi buổi); `PATCH /notes` không yêu cầu buổi đã `completed`. Thu nhập vào `clearingBalance` (chưa rút được), sau 7 ngày `earningsClearanceJob` mới chuyển sang `availableBalance`. Buổi chưa thanh toán (`paymentStatus` khác `paid`) vẫn hoàn thành được nhưng không ghi thu nhập.

**[ĐỀ XUẤT]:** không có.
