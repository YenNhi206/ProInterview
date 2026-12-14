# Class & Sequence Diagram — luồng chính (v2)

Vẽ từ code nhánh `main` (cập nhật theo commit e1fd6d73, 14/12/2026). Nguồn PlantUML ở `src/`, ảnh ở `png/` và `svg/`, bảng đối chiếu từng use case ở `mapping/`. Vẽ lại ảnh: `powershell -ExecutionPolicy Bypass -File render.ps1 -Jar <đường dẫn plantuml.jar>` (Java 8+, không cần Graphviz).

Bản draw.io sửa được ở `drawio/` (mục [File draw.io](#file-drawio)): trắng đen, Arial, mỗi phân hệ một file, mỗi luồng 2 trang `<mã> <tên> - Class` và `<mã> <tên> - Sequence`, giữ đúng bố cục của ảnh trong `svg/`. Sinh lại sau khi chạy `render.ps1`: `py -3 build_drawio.py` (cần Python 3.8+). File draw.io được sinh từ `svg/`, nên chỗ sửa tay trong draw.io sẽ mất khi sinh lại; sửa sơ đồ thì sửa file `.puml` trong `src/`.

Mỗi class đủ 3 ngăn: tên + stereotype, thuộc tính, phương thức. Thuộc tính của Router / Controller / Service / External là biến cấp module có thật mà luồng dùng (hằng số, cache, model / service / controller / router được import); vị trí từng thuộc tính ghi trong bảng "Thuộc tính" của mapping. Phương thức chỉ gồm các hàm được gọi trong Sequence cùng luồng; Sequence vẽ theo mẫu form của nhóm: có thanh kích hoạt trên lifeline; các kiểm tra lỗi của một bước gộp thành một khung `alt`, nhánh đầu trả mã lỗi về tận người dùng ("hiển thị thông báo lỗi"), nhánh sau là luồng chính; message trong `alt` ngoài cùng đánh số theo nhánh (10.1, 11.1 / 10.2, 11.2). Lối ra sớm không phải lỗi (vd 200 OK cho giao dịch đã xử lý) ghi bằng note. Mọi lời gọi hàm vẫn giữ, nên Class Diagram không đổi.

Tác nhân chính: Candidate, Mentor, Company Moderator. Thêm 3 luồng của Admin / Platform Moderator (3.4.13, 3.25.1, 3.26.3) vì là điểm nhấn kiểm duyệt của capstone. Các thao tác phụ (xác thực phụ, xem, CRUD, hủy/dời, vào phòng họp, job tự chạy) không có diagram riêng; lý do từng mục ghi ngay dưới tiêu đề của mục đó trong `docs/report/SDD.md`.

Lịch sử phân loại:
- Mục 3.30.6 Confirm Booking by Mentor bị sót trong bảng phân loại ban đầu, đã xếp vào Phụ (bước `pending` → `confirmed` giữa 3.30.1 và 3.30.7).
- Sau khi main nhận các PR phỏng vấn theo kịch bản (IV-*), luồng phỏng vấn cũ 3.4.1, 3.4.2, 3.4.4, 3.4.7 (đã bỏ khỏi code) và 3.17.7 được thay bằng 3.4.10–3.4.13; tổng còn 36 luồng chính.

## Danh sách

| Use case | Tác nhân | Message | Class | Sequence | Đối chiếu |
|:--|:--|--:|:--|:--|:--|
| 3.1.1 Sign Up | Candidate | 16 | [png](png/3.1.1_SignUp_Class.png) · [svg](svg/3.1.1_SignUp_Class.svg) | [png](png/3.1.1_SignUp_Sequence.png) · [svg](svg/3.1.1_SignUp_Sequence.svg) | [md](mapping/3.1.1_SignUp.md) |
| 3.1.3 Sign In | Candidate, Mentor, Company Moderator | 18 | [png](png/3.1.3_SignIn_Class.png) · [svg](svg/3.1.3_SignIn_Class.svg) | [png](png/3.1.3_SignIn_Sequence.png) · [svg](svg/3.1.3_SignIn_Sequence.svg) | [md](mapping/3.1.3_SignIn.md) |
| 3.3.1 Upload & Analyze CV | Candidate | 14 | [png](png/3.3.1_UploadAnalyzeCV_Class.png) · [svg](svg/3.3.1_UploadAnalyzeCV_Class.svg) | [png](png/3.3.1_UploadAnalyzeCV_Sequence.png) · [svg](svg/3.3.1_UploadAnalyzeCV_Sequence.svg) | [md](mapping/3.3.1_UploadAnalyzeCV.md) |
| 3.3.6 Match CV with JD | Candidate | 14 | [png](png/3.3.6_MatchCVWithJD_Class.png) · [svg](svg/3.3.6_MatchCVWithJD_Class.svg) | [png](png/3.3.6_MatchCVWithJD_Sequence.png) · [svg](svg/3.3.6_MatchCVWithJD_Sequence.svg) | [md](mapping/3.3.6_MatchCVWithJD.md) |
| 3.4.10 Plan and Start a Scripted Interview | Candidate | 25 | [png](png/3.4.10_PlanStartScriptedInterview_Class.png) · [svg](svg/3.4.10_PlanStartScriptedInterview_Class.svg) | [png](png/3.4.10_PlanStartScriptedInterview_Sequence.png) · [svg](svg/3.4.10_PlanStartScriptedInterview_Sequence.svg) | [md](mapping/3.4.10_PlanStartScriptedInterview.md) |
| 3.4.11 Answer, Silence Handling and Probe Question | Candidate | 26 | [png](png/3.4.11_AnswerAndProbeQuestion_Class.png) · [svg](svg/3.4.11_AnswerAndProbeQuestion_Class.svg) | [png](png/3.4.11_AnswerAndProbeQuestion_Sequence.png) · [svg](svg/3.4.11_AnswerAndProbeQuestion_Sequence.svg) | [md](mapping/3.4.11_AnswerAndProbeQuestion.md) |
| 3.4.12 Complete Interview and AI Draft Evaluation | Candidate | 26 | [png](png/3.4.12_CompleteAndAIDraftEvaluation_Class.png) · [svg](svg/3.4.12_CompleteAndAIDraftEvaluation_Class.svg) | [png](png/3.4.12_CompleteAndAIDraftEvaluation_Sequence.png) · [svg](svg/3.4.12_CompleteAndAIDraftEvaluation_Sequence.svg) | [md](mapping/3.4.12_CompleteAndAIDraftEvaluation.md) |
| 3.4.13 Review and Finalize Interview Result | Platform Moderator | 27 | [png](png/3.4.13_ReviewFinalizeInterviewResult_Class.png) · [svg](svg/3.4.13_ReviewFinalizeInterviewResult_Class.svg) | [png](png/3.4.13_ReviewFinalizeInterviewResult_Sequence.png) · [svg](svg/3.4.13_ReviewFinalizeInterviewResult_Sequence.svg) | [md](mapping/3.4.13_ReviewFinalizeInterviewResult.md) |
| 3.8.1 Submit Mentorship Request | Candidate | 17 | [png](png/3.8.1_SubmitMentorshipRequest_Class.png) · [svg](svg/3.8.1_SubmitMentorshipRequest_Class.svg) | [png](png/3.8.1_SubmitMentorshipRequest_Sequence.png) · [svg](svg/3.8.1_SubmitMentorshipRequest_Sequence.svg) | [md](mapping/3.8.1_SubmitMentorshipRequest.md) |
| 3.8.3 Send Offer | Mentor | 13 | [png](png/3.8.3_SendOffer_Class.png) · [svg](svg/3.8.3_SendOffer_Class.svg) | [png](png/3.8.3_SendOffer_Sequence.png) · [svg](svg/3.8.3_SendOffer_Sequence.svg) | [md](mapping/3.8.3_SendOffer.md) |
| 3.8.6 Build Learning Path | Mentor | 24 | [png](png/3.8.6_BuildLearningPath_Class.png) · [svg](svg/3.8.6_BuildLearningPath_Class.svg) | [png](png/3.8.6_BuildLearningPath_Sequence.png) · [svg](svg/3.8.6_BuildLearningPath_Sequence.svg) | [md](mapping/3.8.6_BuildLearningPath.md) |
| 3.8.11 Select Offer | Candidate | 17 | [png](png/3.8.11_SelectOffer_Class.png) · [svg](svg/3.8.11_SelectOffer_Class.svg) | [png](png/3.8.11_SelectOffer_Sequence.png) · [svg](svg/3.8.11_SelectOffer_Sequence.svg) | [md](mapping/3.8.11_SelectOffer.md) |
| 3.9.2 Upgrade Plan by Bank Transfer | Candidate | 19 | [png](png/3.9.2_UpgradePlan_Class.png) · [svg](svg/3.9.2_UpgradePlan_Class.svg) | [png](png/3.9.2_UpgradePlan_Sequence.png) · [svg](svg/3.9.2_UpgradePlan_Sequence.svg) | [md](mapping/3.9.2_UpgradePlan.md) |
| 3.9.4 Confirm Payment via SePay Webhook | SePay | 21 | [png](png/3.9.4_ConfirmPaymentSePay_Class.png) · [svg](svg/3.9.4_ConfirmPaymentSePay_Class.svg) | [png](png/3.9.4_ConfirmPaymentSePay_Sequence.png) · [svg](svg/3.9.4_ConfirmPaymentSePay_Sequence.svg) | [md](mapping/3.9.4_ConfirmPaymentSePay.md) |
| 3.10.5 Learn Lesson & Update Progress | Candidate | 23 | [png](png/3.10.5_LearnLesson_Class.png) · [svg](svg/3.10.5_LearnLesson_Class.svg) | [png](png/3.10.5_LearnLesson_Sequence.png) · [svg](svg/3.10.5_LearnLesson_Sequence.svg) | [md](mapping/3.10.5_LearnLesson.md) |
| 3.11.4 Checkout Cart | Candidate | 23 | [png](png/3.11.4_CheckoutCart_Class.png) · [svg](svg/3.11.4_CheckoutCart_Class.svg) | [png](png/3.11.4_CheckoutCart_Sequence.png) · [svg](svg/3.11.4_CheckoutCart_Sequence.svg) | [md](mapping/3.11.4_CheckoutCart.md) |
| 3.14.1 Apply as Mentor | Candidate | 24 | [png](png/3.14.1_ApplyAsMentor_Class.png) · [svg](svg/3.14.1_ApplyAsMentor_Class.svg) | [png](png/3.14.1_ApplyAsMentor_Sequence.png) · [svg](svg/3.14.1_ApplyAsMentor_Sequence.svg) | [md](mapping/3.14.1_ApplyAsMentor.md) |
| 3.15.3 Submit Course for Review | Mentor | 16 | [png](png/3.15.3_SubmitCourseForReview_Class.png) · [svg](svg/3.15.3_SubmitCourseForReview_Class.svg) | [png](png/3.15.3_SubmitCourseForReview_Sequence.png) · [svg](svg/3.15.3_SubmitCourseForReview_Sequence.svg) | [md](mapping/3.15.3_SubmitCourseForReview.md) |
| 3.16.4 Request Payout | Mentor | 19 | [png](png/3.16.4_RequestPayout_Class.png) · [svg](svg/3.16.4_RequestPayout_Class.svg) | [png](png/3.16.4_RequestPayout_Sequence.png) · [svg](svg/3.16.4_RequestPayout_Sequence.svg) | [md](mapping/3.16.4_RequestPayout.md) |
| 3.23.2 Find Best-Fit CV for JD | Candidate | 15 | [png](png/3.23.2_FindBestFitCV_Class.png) · [svg](svg/3.23.2_FindBestFitCV_Class.svg) | [png](png/3.23.2_FindBestFitCV_Sequence.png) · [svg](svg/3.23.2_FindBestFitCV_Sequence.svg) | [md](mapping/3.23.2_FindBestFitCV.md) |
| 3.24.1 Publish Job Post | Company Moderator | 24 | [png](png/3.24.1_PublishJobPost_Class.png) · [svg](svg/3.24.1_PublishJobPost_Class.svg) | [png](png/3.24.1_PublishJobPost_Sequence.png) · [svg](svg/3.24.1_PublishJobPost_Sequence.svg) | [md](mapping/3.24.1_PublishJobPost.md) |
| 3.24.4 Apply to Job | Candidate | 21 | [png](png/3.24.4_ApplyToJob_Class.png) · [svg](svg/3.24.4_ApplyToJob_Class.svg) | [png](png/3.24.4_ApplyToJob_Sequence.png) · [svg](svg/3.24.4_ApplyToJob_Sequence.svg) | [md](mapping/3.24.4_ApplyToJob.md) |
| 3.24.5 Review Applications | Company Moderator | 25 | [png](png/3.24.5_ReviewApplications_Class.png) · [svg](svg/3.24.5_ReviewApplications_Class.svg) | [png](png/3.24.5_ReviewApplications_Sequence.png) · [svg](svg/3.24.5_ReviewApplications_Sequence.svg) | [md](mapping/3.24.5_ReviewApplications.md) |
| 3.25.1 Create Company & Invite Moderator | Admin | 25 | [png](png/3.25.1_CreateCompanyInvite_Class.png) · [svg](svg/3.25.1_CreateCompanyInvite_Class.svg) | [png](png/3.25.1_CreateCompanyInvite_Sequence.png) · [svg](svg/3.25.1_CreateCompanyInvite_Sequence.svg) | [md](mapping/3.25.1_CreateCompanyInvite.md) |
| 3.26.2 Build Company Rubric | Company Moderator | 24 | [png](png/3.26.2_BuildCompanyRubric_Class.png) · [svg](svg/3.26.2_BuildCompanyRubric_Class.svg) | [png](png/3.26.2_BuildCompanyRubric_Sequence.png) · [svg](svg/3.26.2_BuildCompanyRubric_Sequence.svg) | [md](mapping/3.26.2_BuildCompanyRubric.md) |
| 3.26.3 Approve or Return Company Rubric | Platform Moderator | 22 | [png](png/3.26.3_ApproveCompanyRubric_Class.png) · [svg](svg/3.26.3_ApproveCompanyRubric_Class.svg) | [png](png/3.26.3_ApproveCompanyRubric_Sequence.png) · [svg](svg/3.26.3_ApproveCompanyRubric_Sequence.svg) | [md](mapping/3.26.3_ApproveCompanyRubric.md) |
| 3.26.4 Generate Company Questions | Company Moderator | 22 | [png](png/3.26.4_GenerateCompanyQuestions_Class.png) · [svg](svg/3.26.4_GenerateCompanyQuestions_Class.svg) | [png](png/3.26.4_GenerateCompanyQuestions_Sequence.png) · [svg](svg/3.26.4_GenerateCompanyQuestions_Sequence.svg) | [md](mapping/3.26.4_GenerateCompanyQuestions.md) |
| 3.28.3 Record Session Outcome | Mentor | 24 | [png](png/3.28.3_RecordSessionOutcome_Class.png) · [svg](svg/3.28.3_RecordSessionOutcome_Class.svg) | [png](png/3.28.3_RecordSessionOutcome_Sequence.png) · [svg](svg/3.28.3_RecordSessionOutcome_Sequence.svg) | [md](mapping/3.28.3_RecordSessionOutcome.md) |
| 3.28.6 Accept or Request Revision of Learning Path | Candidate | 28 | [png](png/3.28.6_AcceptLearningPath_Class.png) · [svg](svg/3.28.6_AcceptLearningPath_Class.svg) | [png](png/3.28.6_AcceptLearningPath_Sequence.png) · [svg](svg/3.28.6_AcceptLearningPath_Sequence.svg) | [md](mapping/3.28.6_AcceptLearningPath.md) |
| 3.28.7 Schedule Learning Path Session | Candidate | 23 | [png](png/3.28.7_ScheduleLearningPathSession_Class.png) · [svg](svg/3.28.7_ScheduleLearningPathSession_Class.svg) | [png](png/3.28.7_ScheduleLearningPathSession_Sequence.png) · [svg](svg/3.28.7_ScheduleLearningPathSession_Sequence.svg) | [md](mapping/3.28.7_ScheduleLearningPathSession.md) |
| 3.29.1 Configure Practice Program | Company Moderator | 15 | [png](png/3.29.1_ConfigurePracticeProgram_Class.png) · [svg](svg/3.29.1_ConfigurePracticeProgram_Class.svg) | [png](png/3.29.1_ConfigurePracticeProgram_Sequence.png) · [svg](svg/3.29.1_ConfigurePracticeProgram_Sequence.svg) | [md](mapping/3.29.1_ConfigurePracticeProgram.md) |
| 3.29.2 Start Practice Package | Candidate | 26 | [png](png/3.29.2_StartPracticePackage_Class.png) · [svg](svg/3.29.2_StartPracticePackage_Class.svg) | [png](png/3.29.2_StartPracticePackage_Sequence.png) · [svg](svg/3.29.2_StartPracticePackage_Sequence.svg) | [md](mapping/3.29.2_StartPracticePackage.md) |
| 3.29.4 Schedule Practice Round | Company Moderator, Candidate | 27 | [png](png/3.29.4_SchedulePracticeRound_Class.png) · [svg](svg/3.29.4_SchedulePracticeRound_Class.svg) | [png](png/3.29.4_SchedulePracticeRound_Sequence.png) · [svg](svg/3.29.4_SchedulePracticeRound_Sequence.svg) | [md](mapping/3.29.4_SchedulePracticeRound.md) |
| 3.29.6 Record Round Outcome | Company Moderator | 25 | [png](png/3.29.6_RecordRoundOutcome_Class.png) · [svg](svg/3.29.6_RecordRoundOutcome_Class.svg) | [png](png/3.29.6_RecordRoundOutcome_Sequence.png) · [svg](svg/3.29.6_RecordRoundOutcome_Sequence.svg) | [md](mapping/3.29.6_RecordRoundOutcome.md) |
| 3.30.1 Book Mentor | Candidate | 23 | [png](png/3.30.1_BookMentor_Class.png) · [svg](svg/3.30.1_BookMentor_Class.svg) | [png](png/3.30.1_BookMentor_Sequence.png) · [svg](svg/3.30.1_BookMentor_Sequence.svg) | [md](mapping/3.30.1_BookMentor.md) |
| 3.30.7 Complete Booking & Save Notes | Mentor | 25 | [png](png/3.30.7_CompleteBooking_Class.png) · [svg](svg/3.30.7_CompleteBooking_Class.svg) | [png](png/3.30.7_CompleteBooking_Sequence.png) · [svg](svg/3.30.7_CompleteBooking_Sequence.svg) | [md](mapping/3.30.7_CompleteBooking.md) |

## File draw.io

17 file, 36 luồng chính, 72 trang. Tên file giống bộ draw.io cũ trong `docs/detailed-design/archive/`, nhưng chỉ còn luồng chính; phân hệ không có luồng chính (3.2, 3.5, 3.6, 3.7, 3.12, 3.13, 3.17–3.20, 3.22, 3.27) không có file.

| File | Luồng (mỗi luồng 1 trang Class + 1 trang Sequence) |
|:--|:--|
| [3.1_Authentication.drawio](drawio/3.1_Authentication.drawio) | 3.1.1, 3.1.3 |
| [3.3_CV_Analysis.drawio](drawio/3.3_CV_Analysis.drawio) | 3.3.1, 3.3.6 |
| [3.4_AI_Mock_Interview.drawio](drawio/3.4_AI_Mock_Interview.drawio) | 3.4.10, 3.4.11, 3.4.12, 3.4.13 |
| [3.8_Mentorship_Request.drawio](drawio/3.8_Mentorship_Request.drawio) | 3.8.1, 3.8.3, 3.8.6, 3.8.11 |
| [3.9_Subscription_Payment.drawio](drawio/3.9_Subscription_Payment.drawio) | 3.9.2, 3.9.4 |
| [3.10_Course_Learning.drawio](drawio/3.10_Course_Learning.drawio) | 3.10.5 |
| [3.11_Cart_Checkout.drawio](drawio/3.11_Cart_Checkout.drawio) | 3.11.4 |
| [3.14_Mentor_Profile.drawio](drawio/3.14_Mentor_Profile.drawio) | 3.14.1 |
| [3.15_Course_Management_Mentor.drawio](drawio/3.15_Course_Management_Mentor.drawio) | 3.15.3 |
| [3.16_Mentor_Finance.drawio](drawio/3.16_Mentor_Finance.drawio) | 3.16.4 |
| [3.23_CV_Portfolio.drawio](drawio/3.23_CV_Portfolio.drawio) | 3.23.2 |
| [3.24_Job_Posts_Applications.drawio](drawio/3.24_Job_Posts_Applications.drawio) | 3.24.1, 3.24.4, 3.24.5 |
| [3.25_Partner_Companies.drawio](drawio/3.25_Partner_Companies.drawio) | 3.25.1 |
| [3.26_Company_Evaluation.drawio](drawio/3.26_Company_Evaluation.drawio) | 3.26.2, 3.26.3, 3.26.4 |
| [3.28_Learning_Path.drawio](drawio/3.28_Learning_Path.drawio) | 3.28.3, 3.28.6, 3.28.7 |
| [3.29_Company_Practice.drawio](drawio/3.29_Company_Practice.drawio) | 3.29.1, 3.29.2, 3.29.4, 3.29.6 |
| [3.30_Mentor_Booking.drawio](drawio/3.30_Mentor_Booking.drawio) | 3.30.1, 3.30.7 |

Đã kiểm 72 trang: số class, dây "Uses", lifeline, message, khung alt/opt/loop/par khớp với SVG gốc, và mọi chữ trong SVG đều có trong nhãn draw.io.

## Tự kiểm tra

- [x] Không có diagram cho thao tác phụ.
- [x] Không có middleware, helper format, logging trong diagram (kiểm tra inline thể hiện bằng guard của `alt` lỗi).
- [x] Message gọi hàm trong Sequence khớp 100% với phương thức trong Class cùng use case, và ngược lại (kiểm bằng script cho cả 36 use case).
- [x] Phương thức ghi đủ tham số và kiểu trả về; mọi phương thức dùng ở nhiều use case có cùng chữ ký (kiểm bằng script), vd `findCandidateBookingConflict`, `deliverNotification`, `isValidCompetencyKey`, `findPublicJob`, `reserveCouponUsage`, `callLLM` trên `LLMProvider`.
- [x] Mỗi class đủ 3 ngăn (tên + stereotype, thuộc tính, phương thức), kiểm bằng script cho cả 36 use case; thuộc tính có kiểu, lấy từ code (bảng "Thuộc tính" trong từng mapping ghi file:dòng).
- [x] Kiểm tra lỗi đặt trước bước ghi DB, gửi email, gọi thanh toán; các nhánh lỗi gộp thành một khung `alt` trả lỗi về tận người dùng, theo mẫu form.
- [x] Toàn bộ trắng đen, Arial, dùng chung `_style_class.iuml` / `_style_seq.iuml`.
- [ ] Số message: mục tiêu 10–20 đạt ở 12/36 use case; 21 use case có 21–26 message; 3 vượt 26. Các luồng dài có nhiều mã lỗi khác nhau hoặc gồm 2 request liên tiếp; rút xuống 20 phải bỏ bước nghiệp vụ.

## [ĐỀ XUẤT] — chỗ code thiếu so với nghiệp vụ (đã kiểm lại trên e1fd6d73)

1. **3.26.3 Approve Company Rubric:** `approve` / `reject` không kiểm tra rubric đang `pending_review`, gọi thẳng API vẫn duyệt được rubric `draft` / `rejected` / `archived`. Duyệt hoặc trả lại không gửi thông báo cho Company Moderator, dù loại `rubric_approved` / `rubric_rejected` đã khai báo trong `Notification.js`.
2. **3.25.1 Create Company & Invite:** code không gửi email lời mời, chỉ trả `inviteUrl` để Admin tự gửi. Đề xuất thêm `EmailService.sendCompanyInviteEmail`. Diagram không vẽ EmailService.

## Chỗ code khác mô tả use case cũ trong SDD.md

- 3.4.x: luồng phỏng vấn đổi sang theo kịch bản. Câu follow-up do LLM sinh (3.4.7) đã bỏ; LLM chỉ chọn câu thăm dò trong bộ câu đã duyệt (3.4.11). AI chấm nháp chạy nền sau `/complete`, ứng viên chỉ thấy điểm sau khi Platform Moderator chốt (3.4.12, 3.4.13).
- 3.4.8 Analyze Face và 3.4.9 Pre-generate Video vẫn còn, frontend gọi riêng (không chờ kết quả / sau khi tạo buổi).
- 3.17.7: hàng đợi chung vẫn xử lý các loại báo cáo; mục `session_review` phải chốt qua `session-reviews/:id/finalize`.
- 3.8.11: đặt buổi đánh giá 0đ (3.8.4) là request riêng của Mentor (`accept-assessment`).
- 3.28.3: phản hồi buổi (3.7.4) gửi chung body với ghi kết quả buổi lộ trình.
- 3.29.1: gói bán được khi công ty chưa khai báo lịch rảnh.
- 3.29.4: giờ HR đề xuất không bị kiểm theo lịch rảnh công ty; chỉ kiểm trùng giờ cùng tin, giờ ứng viên đã từ chối, và trùng lịch ứng viên.
- 3.29.6: vắng mặt dùng API riêng `no-show`, không qua luồng ghi đạt / không đạt.
- 3.9.2, 3.11.4, 3.30.1: mã giảm giá được giữ chỗ (`reserveCouponUsage`) trước khi ghi nhận chuyển khoản. 3.9.4: mua gói khác khi gói cũ còn hạn thì gói mới vào hàng chờ (`planQueue`).
- 3.30.7: không cho hoàn thành buổi khi ứng viên đang báo mentor vắng (409).
- 3.15.3: khóa học do Platform Moderator duyệt, giao diện mentor ghi "admin duyệt".
- Nhiều router không có lớp Controller (`/api/mentorship-requests`, `/api/learning-paths`, `/api/company-practices`, `/api/cart`, `/api/applications`, `cvMatch.js`): diagram nối Router → Service.

## Bảng đối chiếu message, thuộc tính ↔ code

### 3.1.1 Sign Up — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Register | handleRegister(e) | Y | frontend/src/app/pages/auth/Register.jsx:60 |
| 2 | AuthRouter | POST /api/auth/register(body) | Y | backend/src/routes/auth.js:20 |
| 3 | AuthController | register(req, res) | Y | backend/src/controllers/authController.js:7 |
| 4 | AuthService | registerUser(body) | Y | backend/src/services/authService.js:441 |
| 5 | User | findOne({ email }) | Y | backend/src/services/authService.js:495 |
| 7.2 | User | create({ ... }) | Y | backend/src/services/authService.js:508 |
| 9.2 | EmailService | sendVerificationEmail(email, name, verifyUrl) | Y | backend/src/services/emailService.js:206 |

Message trả về (6, 7.1–9.1, 8.2, 10.2–13.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| AuthRouter | -router: Router | backend/src/routes/auth.js:9 |
| AuthRouter | -AuthController: AuthController | backend/src/routes/auth.js:4 |
| AuthController | -authService: AuthService | backend/src/controllers/authController.js:1 |
| AuthService | -EMAIL_FORMAT_RE: RegExp | backend/src/services/authService.js:21 (dùng ở :450) |
| AuthService | -SALT_ROUNDS: Number = 10 | backend/src/services/authService.js:20 (dùng ở :501) |
| AuthService | -VERIFY_TOKEN_DAYS: Number = 3 | backend/src/services/authService.js:26 (dùng ở :506) |
| AuthService | -User: Model&lt;User&gt; | backend/src/services/authService.js:8 |
| AuthService | -emailService: EmailService | backend/src/services/authService.js:10 |
| EmailService | -DEFAULT_SMTP_HOST: String = "smtp.gmail.com" | backend/src/services/emailService.js:9 |
| EmailService | -transporterCache: Transporter \| null | backend/src/services/emailService.js:44 |

**Đã lược bỏ:** `authWriteLimiter`, `asyncHandler` (middleware); `passwordLengthError`, `sha256Hex`, `bcrypt.hash`, `crypto.randomBytes` (helper kỹ thuật, kiểm tra độ dài mật khẩu thể hiện bằng guard `Invalid input`); nhánh `role = admin` với `ADMIN_INVITE_CODE` (production trả 403; chỉ dùng tạo admin, không thuộc tác nhân Candidate).

**[ĐỀ XUẤT]:** không có.

### 3.1.3 Sign In — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Login | handleLogin(e) | Y | frontend/src/app/pages/auth/Login.jsx:57 |
| 2 | AuthRouter | POST /api/auth/login(body) | Y | backend/src/routes/auth.js:23 |
| 3 | AuthController | login(req, res) | Y | backend/src/controllers/authController.js:55 |
| 4 | AuthService | loginUser(body, req) | Y | backend/src/services/authService.js:590 |
| 5 | User | findOne({ email }) | Y | backend/src/services/authService.js:600 |
| 7.1 | User | save() (sai mật khẩu: tăng `failedLoginAttempts`, đặt `lockUntil`) | Y | backend/src/services/authService.js:634 |
| 7.2 | AuthService | pushNewSession(user, req) | Y | backend/src/services/authService.js:91 (gọi ở :643) |
| 9.2 | User | save() (đăng nhập đúng: reset đếm, ghi `lastLoginAt`, thêm `authSessions`) | Y | backend/src/services/authService.js:644 |
| 10.2 | AuthService | issueAccessToken(user) | Y | backend/src/services/authService.js:111 (gọi ở :646) |

Message trả về (6, 8.1–10.1, 8.2, 11.2–14.2) không gọi hàm nên không liệt kê. Hai lời gọi `save()` (7.1, 9.2) không vẽ message trả về vì `loginUser` không dùng giá trị trả về.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| AuthRouter | -router: Router | backend/src/routes/auth.js:9 |
| AuthRouter | -AuthController: AuthController | backend/src/routes/auth.js:4 |
| AuthController | -authService: AuthService | backend/src/controllers/authController.js:1 |
| AuthService | -MAX_FAILED_LOGINS: Number = 5 | backend/src/services/authService.js:23 (dùng ở :631) |
| AuthService | -LOCKOUT_MINUTES: Number = 15 | backend/src/services/authService.js:24 (dùng ở :632) |
| AuthService | -MAX_AUTH_SESSIONS: Number = 10 | backend/src/services/authService.js:22 (dùng ở :72 trong `trimAuthSessions`, do `pushNewSession` gọi ở :92) |
| AuthService | -User: Model&lt;User&gt; | backend/src/services/authService.js:8 |

**Đã lược bỏ:** `authWriteLimiter`, `asyncHandler` (middleware); hàm `loginUser` ở `frontend/src/app/utils/auth/auth.js:353` (bọc `fetch`, lưu token vào `localStorage` bằng `persistLoginPayload`); `bcrypt.compare` (helper kỹ thuật, thể hiện bằng guard `Sai mật khẩu` / `Mật khẩu đúng`); `trimAuthSessions`, `hashRefreshSecret`, `clientMeta` bên trong `pushNewSession`; `jwt.sign` bên trong `issueAccessToken`; `accessExpiresInSeconds`, `toPublicUser` (format response); nhánh `JWT_SECRET` chưa cấu hình trả 503 (lỗi cấu hình server, không thuộc luồng nghiệp vụ). Hai nhánh 401 "email không tồn tại" (kiểm tra ngay sau `findOne`) và "tài khoản chưa có mật khẩu" (kiểm tra sau khóa/isActive) gộp vào một guard vì cùng mã 401. Đăng nhập Google (`POST /api/auth/google`) là use case 3.1.4.

**[ĐỀ XUẤT]:** không có.

### 3.3.1 Upload & Analyze CV — đối chiếu message với code

Luồng vẽ theo chế độ "Phân tích theo ngành nghề" (`/cv-analysis/field`): ứng viên chỉ tải CV lên, không kèm JD. Chế độ CV + JD là use case 3.3.6.

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CVAnalysis (Page) | handleAnalyze() | Y | frontend/src/app/pages/cv/CVAnalysis.jsx:463 (gọi API ở :752) |
| 2 | CvMatchRouter | POST /api/cv/analyze/field(resume, field) | Y | backend/src/routes/cvMatch.js:182 |
| 3 | CvAnalysisRunService | startAnalysisRun({ userId, endpoint, cvFileName, field }) | Y | backend/src/services/cvAnalysisRunService.js:42 (gọi ở routes/cvMatch.js:79) |
| 4 | CVAnalysis (Entity) | create({ ... }) | Y | backend/src/services/cvAnalysisRunService.js:64 |
| 7 | CvAnalyzer | POST /analyze/field(resume, field) | Y | cv_jd_matching/main.py:309–310 (`analyze_field`); Express gọi ở backend/src/routes/cvMatch.js:33 (`callAnalyzer`) |
| 9 | CvAnalysisRunService | finishAnalysisRun(analysisId, { userId, ok, durationMs, raw, promptVersion }) | Y | backend/src/services/cvAnalysisRunService.js:95 (gọi ở routes/cvMatch.js:93) |

Message trả về (5–6, 8, 10, 11.1–12.1, 11.2–12.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CvMatchRouter | -CV_ANALYZER_URL: String | backend/src/routes/cvMatch.js:15 (`process.env.CV_ANALYZER_URL`, mặc định `http://localhost:8000`; dùng ở :33) |
| CvMatchRouter | +cvMatchRouter: Router | backend/src/routes/cvMatch.js:11 |
| CvMatchRouter | -upload: Multer | backend/src/routes/cvMatch.js:13 (lưu file trong RAM; dùng ở :187) |
| CvAnalysisRunService | +CV_ENDPOINT_TIER: Object | backend/src/services/cvAnalysisRunService.js:22 (dùng ở :44) |
| CvAnalysisRunService | -MAX_ERROR_LEN: Number = 500 | backend/src/services/cvAnalysisRunService.js:29 (dùng ở :105) |
| CvAnalysisRunService | -CVAnalysis: Model&lt;CVAnalysis&gt; | backend/src/services/cvAnalysisRunService.js:17 |
| CvAnalysisRunService | -User: Model&lt;User&gt; | backend/src/services/cvAnalysisRunService.js:18 (dùng ở :63 lấy `plan`, :113 trừ lượt) |
| CvAnalyzer | -PROMPT_VERSION_HEADER: String = "X-Prompt-Version" | cv_jd_matching/main.py:42 (import `HEADER_NAME`, prompt_versions.py:30; dùng ở :58) |
| CvAnalyzer | +app: FastAPI | cv_jd_matching/main.py:44 (route `/analyze/field` đăng ký ở :309; Python không có `export`, uvicorn nạp `main:app` nên ghi `+`) |
| CvAnalyzer | -cv_cache: Cache | cv_jd_matching/main.py:40 (`import cache as cv_cache`, cache file JSON 7 ngày; dùng ở :74, :96, :345) |

**Đã lược bỏ:** `authJwt`, `cvAnalyzeLimiter`, `multer upload.fields`, `asyncHandler` (middleware); `requireCvAnalysisQuota` (`backend/src/utils/planGuard.js:207`, middleware, thể hiện bằng guard `Hết lượt phân tích CV` → 403); hàm nội bộ của router `proxyToAnalyzer` (cvMatch.js:76) và `callAnalyzer` (cvMatch.js:21), vẽ thẳng thành lời gọi Router → Service / External vì `cvMatch.js` không có controller; `User.findById` lấy `plan` để tính `planAtTime` và nhánh dùng lại bản ghi cũ `CVAnalysis.findOneAndUpdate` trong `startAnalysisRun` (chế độ ngành nghề FE không gửi `analysisId`); bên trong `finishAnalysisRun` (message phụ trừ quota): `CVAnalysis.findOne` kiểm `quotaCharged`, `User.findOneAndUpdate` tăng `quota.cvAnalysisUsed` có điều kiện, `CVAnalysis.updateOne` ghi `completed`/`failed`; `logAnalysisTiming`, `createStepTimer` (log); sau khi có kết quả, FE còn `uploadCvJdFiles` (lưu file CV) và `saveCvAnalysis` → `POST /api/cv/analyses` (`CVController.createAnalysis`, ghi phần kết quả đầy đủ vào cùng bản ghi, không trừ lượt lần nữa) — thuộc phần lưu lịch sử, không vẽ. Nhánh lỗi Python: Express trả 503 (không kết nối), 502 (phản hồi không phải JSON) hoặc chuyển nguyên mã lỗi Python; FE rơi về dữ liệu mẫu `buildFieldAnalysisMockPipeline` (`data/cvFieldAnalysisMock.js`), trừ khi bị 403.

**promptVersion (message 8–9):** Python gắn header `X-Prompt-Version` (dấu vân tay prompt) vào mọi phản hồi (middleware `add_prompt_version_header`, cv_jd_matching/main.py:55); `callAnalyzer` đọc header ở backend/src/routes/cvMatch.js:46 và chuyển vào `finishAnalysisRun`, hàm này ghi `meta.promptVersion` vào bản ghi (cả lượt lỗi).

**Ghi chú tên:** Page `CVAnalysis` (component React) và Entity `CVAnalysis` (Mongoose model) trùng tên trong code; Class Diagram dùng alias PlantUML để tách, phân biệt bằng stereotype `<<Page>>` / `<<Entity>>`.

**[ĐỀ XUẤT]:** không có.

### 3.3.6 Match CV with JD — đối chiếu message với code

Luồng vẽ theo chế độ "CV + JD" (`/cv-analysis/jd`), bậc đầu tiên FE gọi là `POST /api/cv/analyze/suggestions` (khớp kỹ năng + chấm điểm + gợi ý).

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CVAnalysis (Page) | handleAnalyze() | Y | frontend/src/app/pages/cv/CVAnalysis.jsx:463 (gọi API ở :537) |
| 2 | CvMatchRouter | POST /api/cv/analyze/suggestions(resume, jd) | Y | backend/src/routes/cvMatch.js:167 |
| 3 | CvAnalysisRunService | startAnalysisRun({ userId, endpoint, cvFileName, jdFileName }) | Y | backend/src/services/cvAnalysisRunService.js:42 (gọi ở routes/cvMatch.js:79) |
| 4 | CVAnalysis (Entity) | create({ ... }) | Y | backend/src/services/cvAnalysisRunService.js:64 |
| 7 | CvAnalyzer | POST /analyze/suggestions(resume, jd) | Y | cv_jd_matching/main.py:211–212 (`analyze_suggestions`); Express gọi ở backend/src/routes/cvMatch.js:33 (`callAnalyzer`) |
| 9 | CvAnalysisRunService | finishAnalysisRun(analysisId, { userId, ok, durationMs, raw, promptVersion }) | Y | backend/src/services/cvAnalysisRunService.js:95 (gọi ở routes/cvMatch.js:93) |

Message trả về (5–6, 8, 10, 11.1–12.1, 11.2–12.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CvMatchRouter | -CV_ANALYZER_URL: String | backend/src/routes/cvMatch.js:15 (`process.env.CV_ANALYZER_URL`, mặc định `http://localhost:8000`; dùng ở :33) |
| CvMatchRouter | +cvMatchRouter: Router | backend/src/routes/cvMatch.js:11 |
| CvMatchRouter | -upload: Multer | backend/src/routes/cvMatch.js:13 (lưu file trong RAM; dùng ở :172) |
| CvAnalysisRunService | +CV_ENDPOINT_TIER: Object | backend/src/services/cvAnalysisRunService.js:22 (dùng ở :44) |
| CvAnalysisRunService | -MAX_ERROR_LEN: Number = 500 | backend/src/services/cvAnalysisRunService.js:29 (dùng ở :105) |
| CvAnalysisRunService | -CVAnalysis: Model&lt;CVAnalysis&gt; | backend/src/services/cvAnalysisRunService.js:17 |
| CvAnalysisRunService | -User: Model&lt;User&gt; | backend/src/services/cvAnalysisRunService.js:18 (dùng ở :63 lấy `plan`, :113 trừ lượt) |
| CvAnalyzer | -PROMPT_VERSION_HEADER: String = "X-Prompt-Version" | cv_jd_matching/main.py:42 (import `HEADER_NAME`, prompt_versions.py:30; dùng ở :58) |
| CvAnalyzer | +app: FastAPI | cv_jd_matching/main.py:44 (route `/analyze/suggestions` đăng ký ở :211; Python không có `export`, uvicorn nạp `main:app` nên ghi `+`) |
| CvAnalyzer | -cv_cache: Cache | cv_jd_matching/main.py:40 (`import cache as cv_cache`, cache file JSON 7 ngày; dùng ở :74, :96, :305) |

**Đã lược bỏ:** `authJwt`, `cvAnalyzeLimiter`, `multer upload.fields`, `asyncHandler` (middleware); `requireCvAnalysisQuota` (`backend/src/utils/planGuard.js:207`, middleware, thể hiện bằng guard `Hết lượt phân tích CV` → 403); `proxyToAnalyzer` (cvMatch.js:76) và `callAnalyzer` (cvMatch.js:21) là hàm nội bộ của router, vẽ thẳng thành lời gọi Router → Service / External vì `cvMatch.js` không có controller; `User.findById` lấy `plan` (tính `planAtTime`) và nhánh `CVAnalysis.findOneAndUpdate` dùng lại bản ghi khi FE gửi `analysisId` trong `startAnalysisRun`; bên trong `finishAnalysisRun` (message phụ trừ quota): `CVAnalysis.findOne` kiểm `quotaCharged`, `User.findOneAndUpdate` tăng `quota.cvAnalysisUsed` có điều kiện, `matchFromPython`, `CVAnalysis.updateOne` ghi `completed` + `result.match` hoặc `failed`; `logAnalysisTiming` (log). **Chuỗi bậc dự phòng của FE** (CVAnalysis.jsx:537–549): Python trả 503/504 thì FE gọi lại `POST /api/cv/analyze/full`, rồi `POST /api/cv/analyze`, gửi kèm cùng `analysisId` (server dùng lại bản ghi `processing`/`failed`, không tạo bản ghi thứ hai) — cùng khuôn với các message 2–12.2 nên không vẽ lặp. Sau khi có kết quả, FE còn `uploadCvJdFiles` và `saveCvAnalysis` → `POST /api/cv/analyses` (`CVController.createAnalysis`) để lưu kết quả đầy đủ vào cùng bản ghi — thuộc phần lưu lịch sử, không vẽ.

**promptVersion (message 8–9):** Python gắn header `X-Prompt-Version` (dấu vân tay prompt) vào mọi phản hồi (middleware `add_prompt_version_header`, cv_jd_matching/main.py:55); `callAnalyzer` đọc header ở backend/src/routes/cvMatch.js:46 và chuyển vào `finishAnalysisRun`, hàm này ghi `meta.promptVersion` vào bản ghi (cả lượt lỗi).

**Ghi chú tên:** Page `CVAnalysis` (component React) và Entity `CVAnalysis` (Mongoose model) trùng tên trong code; Class Diagram dùng alias PlantUML để tách, phân biệt bằng stereotype `<<Page>>` / `<<Entity>>`.

**[ĐỀ XUẤT]:** không có.

### 3.4.10 Plan and Start a Scripted Interview — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Interview | handleContinueToHr() | Y | frontend/src/app/pages/interview/Interview.jsx:651 (gọi `runPreview` :634 → `previewInterviewPlan`, frontend/src/app/api/interviewsApi.js:30) |
| 2 | InterviewsRouter | POST /api/interviews/sessions/plan-preview(body) | Y | backend/src/routes/interviews.js:17 |
| 3 | InterviewsController | previewPlan(req, res) | Y | backend/src/controllers/interviewsController.js:368 |
| 4 | InterviewPlanService | prepareInterviewSession({ userId, tier, ... }) | Y | backend/src/services/interviewPlanService.js:437 (gọi ở interviewsController.js:371) |
| 7 | Interview | startInterview() | Y | frontend/src/app/pages/interview/Interview.jsx:714 (gọi `createInterviewSession`, interviewsApi.js:52) |
| 8 | InterviewsRouter | POST /api/interviews/sessions(body) | Y | backend/src/routes/interviews.js:20 |
| 9 | InterviewsController | createSession(req, res) | Y | backend/src/controllers/interviewsController.js:394 (thiếu `roleCategory` → 400; còn lại chạy `createPlannedSession` :70) |
| 10 | User | findById(userId) | Y | backend/src/controllers/interviewsController.js:74 |
| 12 | InterviewPlanService | prepareInterviewSession({ ..., seed }) | Y | backend/src/services/interviewPlanService.js:437 (gọi ở interviewsController.js:78) |
| 13 | InterviewScriptService | getApprovedScript(roleCategory, "fresher") | Y | backend/src/services/interviewScriptService.js:22 (gọi trong `planInterviewSession`, interviewPlanService.js:327; đọc `InterviewScript.findOne({ status: "approved" })` :23) |
| 15 | QuestionBank | find({ status: "approved", orgId: null, seniority, roleCategory }) | Y | backend/src/services/interviewPlanService.js:344 |
| 18 | User | findOneAndUpdate({ quota.interviewUsed < quota.interviewLimit }, { $inc }) | Y | backend/src/controllers/interviewsController.js:82 |
| 20.2 | InterviewSession | create({ ..., evaluationStatus: "awaiting_ai" }) | Y | backend/src/controllers/interviewsController.js:89 |

Message trả về (5–6, 11, 14, 16–17, 19, 20.1–21.1, 21.2–23.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| InterviewsRouter | +interviewsRouter: Router | backend/src/routes/interviews.js:10 |
| InterviewsRouter | -InterviewsController: InterviewsController | backend/src/routes/interviews.js:5 |
| InterviewsController | -InterviewSession: Model&lt;InterviewSession&gt; | backend/src/controllers/interviewsController.js:1 (dùng ở :89) |
| InterviewsController | -User: Model&lt;User&gt; | backend/src/controllers/interviewsController.js:3 (dùng ở :74, :82, :369) |
| InterviewPlanService | +PLAN_TIERS: Array&lt;String&gt; | backend/src/services/interviewPlanService.js:27 (dùng ở :326) |
| InterviewPlanService | +RECENT_SESSION_LIMIT: Number = 3 | backend/src/services/interviewPlanService.js:29 (dùng ở :348) |
| InterviewPlanService | +PLAN_VERSION: String = "iv07-v1" | backend/src/services/interviewPlanService.js:30 (dùng ở :382) |
| InterviewPlanService | -QuestionBank: Model&lt;QuestionBank&gt; | backend/src/services/interviewPlanService.js:11 (dùng ở :344, :374) |
| InterviewScriptService | +NO_APPROVED_SCRIPT_ERROR: String | backend/src/services/interviewScriptService.js:13 (dùng ở :24) |
| InterviewScriptService | -InterviewScript: Model&lt;InterviewScript&gt; | backend/src/services/interviewScriptService.js:8 (dùng ở :23) |

Gói (`tier` free/pro) tính bằng `isProUser(user)` (interviewsController.js:143, kiểm tra inline nên không vẽ thành message); số câu của buổi do kịch bản và gói quyết định. Quota kiểm và trừ trong một lệnh `findOneAndUpdate` có điều kiện (trả `null` → 403), chỉ chạy sau khi kế hoạch hợp lệ.

**Đã lược bỏ:** `authJwt`, `asyncHandler` (middleware); `planInputOf`, `sessionRoleLabel`, `toSessionQuestions`, `buildInterviewPlan` (hàm thuần), `createSeededRng` (helper); bên trong `prepareInterviewSession`: `isValidRoleCategory`, `JobPost.exists`, `matchSkillsForInterview` (khớp CV/JD → skill, `interviewSkillMatchingService.js:117`, đọc `RoleSkillProfile`, `Skill`, `CVDocument`, `JobPost`), `planInterviewSession` (interviewPlanService.js:314, gọi nội bộ cùng service), `RoleSkillProfile.findOne` (:330), `InterviewSession.find` 3 buổi gần nhất (:348), `selectCompanyQuestionsForSession` (câu doanh nghiệp JB-06, :356), `QuestionBank.countDocuments` kiểm câu còn `approved` (:374, thể hiện bằng guard "câu vừa bị gỡ duyệt"), `Skill.find` lấy tên skill (:491); `User.findById` trong `previewPlan` (:369, chỉ để tính `tier`); `syncPlanExpiry` (plansService.js:14, hạ gói hết hạn trước khi đọc gói, :73); `getInterviewSilenceSettings` (ngưỡng im lặng IV-18 chụp vào `plan.silence`, :103); `recordQuestionUsage` (đếm số lần áp dụng câu trên `QuestionBank`, :119, thống kê cho trang moderator); `logger.info`. Lỗi của `previewPlan` (400/404/409) giống nhánh lỗi của `createSession` nên không vẽ lại.

Sau khi tạo buổi, `startInterview` còn gọi `GET /api/ai/config` và `POST /api/ai/interview/pregenerate` (render / đọc cache video HR theo câu của buổi, chờ tối đa 150 giây; Interview.jsx:769–793) rồi mới chuyển tới `/interview/room`; trong phòng, `InterviewRoom` gọi `GET /api/interviews/sessions/:id/room-config` (InterviewRoom.jsx:777). Hai lời gọi này là thao tác kỹ thuật phía FE (3.4.9), không vẽ.

**[ĐỀ XUẤT]:** không có.

### 3.4.11 Answer and Probe a Question — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | InterviewRoom | handleNextQuestion(opts) | Y | frontend/src/app/pages/interview/InterviewRoom.jsx:1388 (gọi `persistAnswer` :1241 → `saveAnswer`, frontend/src/app/api/interviewsApi.js:168) |
| 2 | InterviewsRouter | PATCH /api/interviews/sessions/:id(body) | Y | backend/src/routes/interviews.js:21 |
| 3 | InterviewsController | updateAnswer(req, res) | Y | backend/src/controllers/interviewsController.js:402 |
| 4 | InterviewSession | findOneAndUpdate({ ..., "answers.questionIndex" }, { $set: answers.$... }) | Y | backend/src/controllers/interviewsController.js:430 |
| 6 | InterviewSession | findOneAndUpdate({ ..., "answers.questionIndex": { $ne } }, { $push: { answers } }) | Y | backend/src/controllers/interviewsController.js:439 |
| 9 | InterviewsRouter | POST /api/interviews/sessions/:id/probe(body) | Y | backend/src/routes/interviews.js:26 (FE: `runProbe` InterviewRoom.jsx:1346 → `requestInterviewProbe`, interviewsApi.js:214) |
| 10 | InterviewsController | selectProbe(req, res) | Y | backend/src/controllers/interviewsController.js:595 |
| 11 | InterviewProbeService | selectProbeForAnswer({ sessionId, userId, questionIndex, transcript }) | Y | backend/src/services/interviewProbeService.js:65 (gọi ở interviewsController.js:602) |
| 12 | InterviewSession | findOne({ _id: sessionId, userId }) | Y | backend/src/services/interviewProbeService.js:66 |
| 14 | LLMProvider | callLLM(system, user, opts) | Y | backend/src/services/interviewQuestionService.js:254 (gọi trong `classify`, interviewProbeService.js:49) |
| 16 | InterviewSession | updateOne({ answers: { $elemMatch } }, { $set: { "answers.$.probe" } }) | Y | backend/src/services/interviewProbeService.js:106 |
| 20 | InterviewsRouter | PATCH /api/interviews/sessions/:id/probe(body) | Y | backend/src/routes/interviews.js:27 (FE: `finishProbe` InterviewRoom.jsx:1323 → `saveInterviewProbeAnswer`, interviewsApi.js:230) |
| 21 | InterviewsController | saveProbeAnswer(req, res) | Y | backend/src/controllers/interviewsController.js:608 |
| 22 | InterviewProbeService | saveProbeAnswer({ sessionId, userId, questionIndex, transcript, durationSeconds }) | Y | backend/src/services/interviewProbeService.js:122 (gọi ở interviewsController.js:614) |
| 23 | InterviewSession | updateOne({ answers: { $elemMatch: { probe: { $exists } } } }, { $set: probe.transcript, probe.durationSeconds }) | Y | backend/src/services/interviewProbeService.js:123 |

Message trả về (5, 7–8, 13, 15, 17–19, 24–26) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| InterviewsRouter | +interviewsRouter: Router | backend/src/routes/interviews.js:10 |
| InterviewsRouter | -InterviewsController: InterviewsController | backend/src/routes/interviews.js:5 |
| InterviewsController | -RESPONSE_STATUSES: Array&lt;String&gt; | backend/src/controllers/interviewsController.js:196 (import từ constants/interviewInteraction.js:9; dùng ở :407) |
| InterviewsController | -InterviewSession: Model&lt;InterviewSession&gt; | backend/src/controllers/interviewsController.js:1 (dùng ở :430, :439) |
| InterviewProbeService | +PROBE_MIN_ANSWER_WORDS: Number = 8 | backend/src/services/interviewProbeService.js:16 (dùng ở :41 trong `probeEligibility`, gọi ở :74) |
| InterviewProbeService | -PROBE_LINES: Object | backend/src/services/interviewProbeService.js:9 (import từ config/interviewProbes.js:17; dùng ở :20, :99) |
| InterviewProbeService | -PROBE_STAGES: Array&lt;String&gt; | backend/src/services/interviewProbeService.js:9 (import từ config/interviewProbes.js:15; dùng ở :36) |
| InterviewProbeService | -InterviewSession: Model&lt;InterviewSession&gt; | backend/src/services/interviewProbeService.js:8 (dùng ở :66, :106, :123) |
| LLMProvider | -RETRYABLE_STATUS: Set&lt;Number&gt; | backend/src/services/interviewQuestionService.js:207 (dùng ở :363, :392, nhánh OpenAI-compatible của `callLLM`) |
| LLMProvider | -MAX_RETRY_WAIT_MS: Number = 25000 | backend/src/services/interviewQuestionService.js:208 (dùng ở :366) |
| LLMProvider | -LLM_TOTAL_BUDGET_MS: Number = 60000 | backend/src/services/interviewQuestionService.js:209 (dùng ở :330) |

Xử lý im lặng (IV-10) chạy ở FE (`finalizeSilence`, InterviewRoom.jsx:1404); kết quả gửi lên trong body PATCH dưới dạng `responseStatus` (`answered` / `no_response` / ...) và `interactionEvents`, server lưu vào `answers[i]`. Điều kiện của khối `opt` ngoài là `shouldRequestProbe` (frontend/src/app/utils/interview/probeFlow.js:17) cộng các kiểm tra của `probeEligibility` (interviewProbeService.js:32: cờ `plan.probesEnabled` chỉ bật cho gói Pro, câu thuộc `PROBE_STAGES`, chưa hỏi đào sâu, câu trả lời ≥ 8 từ). LLM chỉ chọn một key trong bộ câu đào sâu đã duyệt (`PROBE_LINES`); chữ câu hỏi lấy từ config, không do LLM sinh.

**Đã lược bỏ:** `authJwt`, `asyncHandler` (middleware); `sanitizeInteractionEvents`, `isValidObjectId` (helper); nhánh `responseStatus` không thuộc `RESPONSE_STATUSES` → 400 (interviewsController.js:407); nhánh không tìm thấy phiên / phiên đã kết thúc sau 2 lần `findOneAndUpdate` (đọc `findOne` :446 → 404 / 409); trong `selectProbeForAnswer`: phiên không tồn tại 404, phiên đã kết thúc 409, câu đã có `probe` thì trả lại, không đủ điều kiện / chưa cấu hình LLM / LLM lỗi / LLM chọn `none` → `200 { probe: null }` và phòng chuyển sang câu sau (`advanceFrom`); `getActivePrompt(PROBE_SELECT_KEY)` (promptVersionService, có cache), `buildProbeSelectPrompt`, `extractJson`, `parseProbeChoice`, lần gọi `callLLM` thứ hai sửa JSON hỏng (:54); `InterviewSession.updateOne` `$push` khi chưa có câu trả lời (:111) và `findById` đọc lại `probe` đã lưu (:116); `saveProbeAnswer` không khớp → 404. `captureAndAnalyzeFace` → `POST /api/interviews/sessions/:id/analyze-face` (InterviewRoom.jsx:1205, gọi ở :1409, fire-and-forget) chạy cùng lúc với PATCH ở bước 2 nhưng là thao tác 3.4.8, không vẽ.

**[ĐỀ XUẤT]:** không có.

### 3.4.12 Complete Interview and AI Draft Evaluation — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | InterviewRoom | handleEndSession() | Y | frontend/src/app/pages/interview/InterviewRoom.jsx:1466 (gọi `goToFeedback` :1260 → `completeInterviewSession` :1296, frontend/src/app/api/interviewsApi.js:293) |
| 2 | InterviewsRouter | POST /api/interviews/sessions/:id/complete(body) | Y | backend/src/routes/interviews.js:22 |
| 3 | InterviewsController | completeSession(req, res) | Y | backend/src/controllers/interviewsController.js:463 |
| 4 | InterviewSession | findOne({ _id: id, userId }) | Y | backend/src/controllers/interviewsController.js:469 |
| 6.2 | InterviewSession | save() | Y | backend/src/controllers/interviewsController.js:498 (trường gán trong `applySessionCompletion` :291) |
| 8.2 | InterviewEvaluationService | startDraftEvaluation(session._id) | Y | backend/src/services/interviewEvaluationService.js:196 (gọi ở interviewsController.js:499, không `await`) |
| 11.2 | InterviewSession | updateOne({ status: "completed", evaluationStatus: "awaiting_ai", feedbackGeneratedAt: null }, { $set: { feedbackGeneratedAt } }) | Y | backend/src/services/interviewEvaluationService.js:142 (trong `runDraftEvaluation` :140) |
| 13.2 | InterviewSession | findById(sessionId) | Y | backend/src/services/interviewEvaluationService.js:154 |
| 15.2 | InterviewQuestionService | evaluateTranscripts({ questions, answers, userId, sessionId }) | Y | backend/src/services/interviewQuestionService.js:683 (gọi ở interviewEvaluationService.js:163) |
| 16.2 | LLMProvider | callLLM(systemPrompt, qaBlocks, opts) | Y | backend/src/services/interviewQuestionService.js:254 (gọi ở :710) |
| 19.2 | RubricScoringService | scoreCompanyRubrics(session, { userId }) | Y | backend/src/services/rubricScoringService.js:176 (gọi ở interviewEvaluationService.js:164, song song với bước 15.2 qua `Promise.all`) |
| 21.2 | InterviewSession | save() | Y | backend/src/services/interviewEvaluationService.js:174 (`aiDraftEvaluation` :170, `evaluationStatus: "pending_review"` :172) |
| 23.2 | ModerationItem | findOneAndUpdate({ type: "session_review", "refs.sessionId" }, { $setOnInsert }, { upsert: true }) | Y | backend/src/services/interviewEvaluationService.js:127 (trong `upsertSessionReviewItem` :105, gọi ở :175) |

Message trả về (5, 6.1–7.1, 7.2, 9.2–10.2, 12.2, 14.2, 17.2–18.2, 20.2, 22.2, 24.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| InterviewsRouter | +interviewsRouter: Router | backend/src/routes/interviews.js:10 |
| InterviewsRouter | -InterviewsController: InterviewsController | backend/src/routes/interviews.js:5 |
| InterviewsController | -InterviewSession: Model&lt;InterviewSession&gt; | backend/src/controllers/interviewsController.js:1 (dùng ở :469) |
| InterviewEvaluationService | -DRAFT_CLAIM_STALE_MS: Number = 600000 | backend/src/services/interviewEvaluationService.js:23 (`10 * 60 * 1000`, dùng ở :147) |
| InterviewEvaluationService | -pendingDraftRuns: Set&lt;Promise&gt; | backend/src/services/interviewEvaluationService.js:193 (dùng ở :197–198) |
| InterviewEvaluationService | -InterviewSession: Model&lt;InterviewSession&gt; | backend/src/services/interviewEvaluationService.js:11 |
| InterviewEvaluationService | -ModerationItem: Model&lt;ModerationItem&gt; | backend/src/services/interviewEvaluationService.js:12 |
| InterviewQuestionService | -EVALUATION_KEY: String = "evaluation" | backend/src/services/interviewQuestionService.js:30 (binding import, khai báo ở backend/src/prompts/evaluationPrompt.js:10; dùng ở :689) |
| InterviewQuestionService | -SHRM_LEVELS: Array&lt;String&gt; | backend/src/services/interviewQuestionService.js:36 (binding import, khai báo ở backend/src/utils/evaluationCompleteness.js:8; dùng ở :762) |
| RubricScoringService | +RUBRIC_SCORE_MAX: Number = 5 | backend/src/services/rubricScoringService.js:23 (dùng ở :109, :142 qua `formatCriteria` :220 / `sanitizeRubricScores` :233) |
| RubricScoringService | -ANSWER_MAX_CHARS: Number = 6000 | backend/src/services/rubricScoringService.js:27 (dùng ở :221) |
| RubricScoringService | -CompanyRubric: Model&lt;CompanyRubric&gt; | backend/src/services/rubricScoringService.js:13 (dùng ở :185) |
| LLMProvider | -RETRYABLE_STATUS: Set&lt;Number&gt; | backend/src/services/interviewQuestionService.js:207 (file client gọi nhà cung cấp LLM; dùng ở :363, :392 trong `callLLM`) |
| LLMProvider | -MAX_RETRY_WAIT_MS: Number = 25000 | backend/src/services/interviewQuestionService.js:208 (dùng ở :366) |
| LLMProvider | -LLM_TOTAL_BUDGET_MS: Number = 60000 | backend/src/services/interviewQuestionService.js:209 (dùng ở :330) |

`LLMProvider` (`<<External>>`) là nhà cung cấp LLM mà `callLLM` (export trong `interviewQuestionService.js`) gọi tới, cùng tên với 3.4.4, 3.4.11 và 3.26.4. `startDraftEvaluation` chạy `runDraftEvaluation` (interviewEvaluationService.js:140) ở nền và trả ngay Promise, nên controller trả 200 trước khi AI chấm xong; phần từ bước 11.2 chạy sau response (ghi chú "AI chấm nháp chạy nền"). Bản nháp ghi vào `aiDraftEvaluation`, ứng viên không thấy điểm cho tới khi Platform Moderator chốt (3.4.13). Mục `session_review` là mục chờ Moderator duyệt, mỗi buổi đúng 1 mục (unique partial index, gọi lại vẫn 1 mục).

**Đã lược bỏ:** `authJwt`, `asyncHandler` (middleware); `applySessionCompletion` (gán trường trước `save`, helper); nhánh phiên đã `completed` (trả 200 `already_completed`, nếu còn `awaiting_ai` thì gọi lại `startDraftEvaluation`, :475–485); trong `runDraftEvaluation`: `isReviewedSession`, `mergeInterviewAnswersForEval`, `withProbeAnswers` (gộp câu trả lời đào sâu vào câu chính), `questionsForEvaluation`, `applyIncompleteFlags`, `buildDraftEvaluation`, `markModified` (helper dựng bản nháp); các lần gọi `callLLM` sửa JSON / chấm lại câu thiếu trường trong `evaluateTranscripts` (:720, :732); lời gọi LLM và đọc `CompanyRubric` / `PromptVersion` bên trong `scoreCompanyRubrics` (1 message phụ); nhánh lỗi LLM nhả khóa `feedbackGeneratedAt` (:182, buổi giữ `awaiting_ai`, lần gọi sau thử lại); `logger`, Sentry.

Sau khi `/complete` trả về, `goToFeedback` chuyển tới `/interview/feedback`; trang này gọi `POST /api/interviews/sessions/:id/evaluate` (interviewsController.js:672). Với buổi theo kịch bản, `/evaluate` không chấm đồng bộ: trả `evaluationStatus: "pending_review"`, `evaluation: null` (:701) khi chưa chốt, trả `finalEvaluation` khi đã chốt, và gọi lại `startDraftEvaluation` nếu buổi còn `awaiting_ai`. Luồng đọc kết quả này không vẽ.

**[ĐỀ XUẤT]:** không có.

### 3.4.13 Review and Finalize Interview Result — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | ModeratorSessionReview | claim() | Y | frontend/src/app/pages/moderator/ModeratorSessionReview.jsx:211 (gọi `moderatorApi.claimQueueItem`, frontend/src/app/api/moderatorApi.js:73) |
| 2 | ModeratorRouter | PATCH /api/moderator/queue/:id/claim() | Y | backend/src/routes/moderator.js:67 |
| 3 | ModeratorController | claimQueueItem(req, res) | Y | backend/src/controllers/moderatorController.js:112 |
| 4 | ModerationQueueService | claimItem(id, moderatorId) | Y | backend/src/services/moderationQueueService.js:141 |
| 5 | ModerationItem | findOneAndUpdate({ _id, status: { $nin }, assignee: { $in: [null, moderatorId] } }, { $set: { assignee, status: "in_review" } }) | Y | backend/src/services/moderationQueueService.js:142 |
| 9 | ModeratorSessionReview | finalize() | Y | frontend/src/app/pages/moderator/ModeratorSessionReview.jsx:225 (gọi `moderatorApi.finalizeSessionReview`, moderatorApi.js:80) |
| 10 | ModeratorRouter | POST /api/moderator/session-reviews/:id/finalize(body) | Y | backend/src/routes/moderator.js:74 |
| 11 | ModeratorController | finalizeSessionReview(req, res) | Y | backend/src/controllers/moderatorController.js:118 |
| 12 | SessionReviewService | finalizeSessionReview(itemId, body, moderatorId) | Y | backend/src/services/sessionReviewService.js:268 |
| 13 | ModerationItem | findOne({ _id: itemId, type: "session_review" }) | Y | backend/src/services/sessionReviewService.js:270 |
| 15 | InterviewSession | findById(item.refs.sessionId) | Y | backend/src/services/sessionReviewService.js:276 |
| 17.2 | InterviewSession | updateOne({ _id, evaluationStatus: "pending_review" }, { $set: { evaluationStatus: "finalized", finalEvaluation } }) | Y | backend/src/services/sessionReviewService.js:286 |
| 19.2 | ModerationItem | findOneAndUpdate({ _id, status: "in_review", assignee }, { $set: { status: "resolved", resolution: { action: "finalize_session" } } }) | Y | backend/src/services/sessionReviewService.js:293 |
| 21.2 | CompetencyProfileService | scheduleCompetencyRecompute(session.userId) | Y | backend/src/services/competencyProfileService.js:258 (gọi ở sessionReviewService.js:299; chạy `recomputeCompetencyProfile` :227 ở nền) |

Message trả về (6–8, 14, 16, 17.1–19.1, 18.2, 20.2, 22.2–24.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| ModeratorRouter | +moderatorRouter: Router | backend/src/routes/moderator.js:22 |
| ModeratorRouter | -ModeratorController: ModeratorController | backend/src/routes/moderator.js:8 |
| ModeratorController | -moderationQueueService: ModerationQueueService | backend/src/controllers/moderatorController.js:4 (dùng ở :112) |
| ModeratorController | -sessionReviewService: SessionReviewService | backend/src/controllers/moderatorController.js:40 (dùng ở :118) |
| ModerationQueueService | -CLOSED: Array&lt;String&gt; | backend/src/services/moderationQueueService.js:138 (dùng ở :143) |
| ModerationQueueService | -ModerationItem: Model&lt;ModerationItem&gt; | backend/src/services/moderationQueueService.js:8 |
| SessionReviewService | -notFound: Object | backend/src/services/sessionReviewService.js:27 (dùng ở :271, :277) |
| SessionReviewService | -ModerationItem: Model&lt;ModerationItem&gt; | backend/src/services/sessionReviewService.js:14 |
| SessionReviewService | -InterviewSession: Model&lt;InterviewSession&gt; | backend/src/services/sessionReviewService.js:15 |
| CompetencyProfileService | +COMPETENCY_PROFILE_VERSION: String = "pr06-v1" | backend/src/services/competencyProfileService.js:35 (dùng ở :242 trong `recomputeCompetencyProfile`, chạy nền từ :260) |
| CompetencyProfileService | +LEVEL_WEIGHTS: Object | backend/src/services/competencyProfileService.js:36 (dùng ở :168 trong `computeCompetencyLevel`) |
| CompetencyProfileService | -CandidateProfile: Model&lt;CandidateProfile&gt; | backend/src/services/competencyProfileService.js:21 (dùng ở :229, :237) |

Bước nhận buổi dùng lại `claimItem` của hàng đợi chung (`PATCH /api/moderator/queue/:id/claim`, `:id` là id `ModerationItem` loại `session_review`); điều kiện `assignee ∈ [null, moderatorId]` trong filter bảo đảm một buổi chỉ một moderator giữ. Bản chốt dựng bằng `buildFinalEvaluation` (hàm thuần, sessionReviewService.js:200): chế độ `ai_assisted` sửa trên bản nháp AI, `manual` chấm từ đầu; điểm 0–5 từng câu được chấm, nhận xét, điểm rubric câu doanh nghiệp. Ghi bản chốt có điều kiện `evaluationStatus: "pending_review"` để hai lần bấm không ghi đè nhau.

**Đã lược bỏ:** `authJwt`, `requireModerator`, `adminAuditLog`, `asyncHandler` (middleware); `handle` / `validate(finalizeSessionReviewBody)` / `isValidObjectId` trong controller (400, gộp vào guard của alt); nhánh lỗi của `claimItem` (`findOne` :148 để phân biệt 404 không tìm thấy / 409 đã xử lý / 409 moderator khác đang giữ); `rubricCriteriaByIndex` (đọc `CompanyRubric`, `Company` để lấy tiêu chí rubric câu doanh nghiệp, :282); `buildFinalEvaluation` (helper, lỗi thiếu / thừa câu → 400 trong guard); nhánh `modifiedCount = 0` → 409 (:290); `deliverNotification(session.userId, { type: "interview_feedback_ready" })` báo ứng viên kết quả đã sẵn sàng (sessionReviewService.js:300, message phụ, bỏ để giữ ≤ 26 message); `logger`. Màn danh sách `GET /api/moderator/session-reviews` và chi tiết `GET /api/moderator/session-reviews/:id` chỉ đọc, không vẽ.

**[ĐỀ XUẤT]:** không có.

### 3.8.1 Submit Mentorship Request — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorshipRequests | submitNew(event) | Y | frontend/src/app/pages/mentorship/MentorshipRequests.jsx:284 |
| 2 | MentorshipRequestsRouter | POST /api/mentorship-requests(body) | Y | backend/src/routes/mentorshipRequests.js:20 |
| 3 | MentorshipRequestsService | createRequest(actor, body, files) | Y | backend/src/services/mentorshipRequestsService.js:94 |
| 4 | MentorshipRequest | countDocuments({ userId, status: "open" }) | Y | backend/src/services/mentorshipRequestsService.js:103 |
| 6 | PublicJobsService | findPublicJob(jobPostId) | Y | backend/src/services/publicJobsService.js:164 (gọi ở mentorshipRequestsService.js:105) |
| 8.2 | MentorshipDocumentsService | readOwnedDocument(userId, source, kind) | Y | backend/src/services/mentorshipDocumentsService.js:88 (gọi ở mentorshipRequestsService.js:106) |
| 10.2 | MentorshipRequest | create({ ... }) | Y | backend/src/services/mentorshipRequestsService.js:108 |

Message trả về (5, 7, 8.1–10.1, 9.2, 11.2–14.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| MentorshipRequestsRouter | +mentorshipRequestsRouter: Router | backend/src/routes/mentorshipRequests.js:10 |
| MentorshipRequestsRouter | -service: MentorshipRequestsService | backend/src/routes/mentorshipRequests.js:8 |
| MentorshipRequestsService | -requestInput: Joi.ObjectSchema | backend/src/services/mentorshipRequestsService.js:20 (dùng ở :96) |
| MentorshipRequestsService | -MentorshipRequest: Model&lt;MentorshipRequest&gt; | backend/src/services/mentorshipRequestsService.js:4 |
| PublicJobsService | -COMPANY_PUBLIC_FIELDS: String | backend/src/services/publicJobsService.js:20 (dùng ở :168) |
| PublicJobsService | -JobPost: Model&lt;JobPost&gt; | backend/src/services/publicJobsService.js:11 |
| PublicJobsService | -Company: Model&lt;Company&gt; | backend/src/services/publicJobsService.js:12 |
| MentorshipDocumentsService | -MAX_BYTES: Number = 5 * 1024 * 1024 | backend/src/services/mentorshipDocumentsService.js:10 (dùng ở :106) |
| MentorshipDocumentsService | -MentorshipRequest: Model&lt;MentorshipRequest&gt; | backend/src/services/mentorshipDocumentsService.js:5 |
| MentorshipDocumentsService | -CVAnalysis: Model&lt;CVAnalysis&gt; | backend/src/services/mentorshipDocumentsService.js:6 |
| MentorshipDocumentsService | -Booking: Model&lt;Booking&gt; | backend/src/services/mentorshipDocumentsService.js:7 |

Ghi chú: module này không có Controller, router gọi thẳng service (`mentorshipRequestsRouter.post("/", ...)` → `service.createRequest`). Lỗi `httpError` do `asyncHandler` + `errorHandler` đổi thành mã HTTP. Kiểm tra "tài khoản là Mentor" là `requireMentee(actor)` (dòng 47), kiểm tra dữ liệu là Joi `requestInput` (dòng 20) + dòng 101–102, viết thành guard.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (router-level, dòng 11), `mutationLimit`, `requireVerifiedEmail("mentor_request")`, `uploadFiles` (multer), `asyncHandler`; `validate`, `requestDTO` (dựng response); kiểm tra kích thước tệp sau khi đọc (dòng 107, cũng trả 400, gộp vào guard 400); `loadRequest` (đọc lại bản ghi vừa tạo để không trả buffer CV/JD, dòng 110).

**[ĐỀ XUẤT]:** không có.

### 3.8.3 Send Offer — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorshipRequests | submitOffer(event) | Y | frontend/src/app/pages/mentorship/MentorshipRequests.jsx:325 |
| 2 | MentorshipRequestsRouter | POST /api/mentorship-requests/:id/offers(body) | Y | backend/src/routes/mentorshipRequests.js:26 |
| 3 | MentorshipRequestsService | sendOffer(actor, requestId, body) | Y | backend/src/services/mentorshipRequestsService.js:112 |
| 4 | MentorshipRequest | findById(requestId) | Y | backend/src/services/mentorshipRequestsService.js:50 (`loadRequest`, gọi ở dòng 115) |
| 6 | MentorshipRequest | findOneAndUpdate({ ... }, { $push: { offers } }) | Y | backend/src/services/mentorshipRequestsService.js:119 |

Message trả về (5, 7, 8.1–10.1, 8.2–10.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| MentorshipRequestsRouter | +mentorshipRequestsRouter: Router | backend/src/routes/mentorshipRequests.js:10 |
| MentorshipRequestsRouter | -service: MentorshipRequestsService | backend/src/routes/mentorshipRequests.js:8 |
| MentorshipRequestsService | -offerInput: Joi.ObjectSchema | backend/src/services/mentorshipRequestsService.js:30 (dùng ở :114) |
| MentorshipRequestsService | -MentorshipRequest: Model&lt;MentorshipRequest&gt; | backend/src/services/mentorshipRequestsService.js:4 |

Ghi chú: module này không có Controller, router gọi thẳng service. Guard "không phải Mentor đã duyệt" là `requireMentor(actor)` (dòng 48); guard "yêu cầu của chính mình" là `own(request, actor)` (dòng 116); `priceEstimate` tính inline từ `actor.mentor.sessionTypes` / `pricePerHour` (dòng 117–118). Điều kiện "chưa gửi, chưa đủ 50 đề nghị, yêu cầu còn open" nằm trong filter của `findOneAndUpdate`, không có hàm kiểm tra riêng.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (dòng 11, nạp hồ sơ Mentor `isActive` + `isVerified`), `mutationLimit`, `asyncHandler`; `validate` (Joi `offerInput`, dòng 30), `requestDTO` (dựng response). Hàm `submitOffer` gọi qua `action()` (MentorshipRequests.jsx:264) để hiện thông báo.

**[ĐỀ XUẤT]:** không có.

### 3.8.6 Build Learning Path — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorLearningPathEditor | onPropose() | Y | frontend/src/app/pages/mentor/MentorLearningPathEditor.jsx:176 (lưu trước qua `persist()`, dòng 144) |
| 2 | LearningPathsRouter | POST /api/learning-paths(body) | Y | backend/src/routes/learningPaths.js:48 |
| 3 | LearningPathsService | createLearningPathDraft(actor, body) | Y | backend/src/services/learningPathsService.js:263 |
| 4 | CompetencyFramework | isValidCompetencyKey(shrmKey) | Y | backend/src/services/competencyFramework.js:112 (gọi trong Joi `shrmKey`, learningPathsService.js:35–36, mỗi key của mỗi buổi) |
| 6 | LearningPath | create({ ..., status: "draft" }) | Y | backend/src/services/learningPathsService.js:276 |
| 8 | LearningPathSession | insertMany(sessions) | Y | backend/src/services/learningPathsService.js:87 (`replaceSessions`, gọi ở dòng 290) |
| 12 | LearningPathsRouter | POST /api/learning-paths/:id/propose() | Y | backend/src/routes/learningPaths.js:65 |
| 13 | LearningPathsService | proposeLearningPath(actor, pathId) | Y | backend/src/services/learningPathsService.js:320 |
| 14 | Booking | findOne({ _id: assessmentId, sessionType: "assessment" }) | Y | backend/src/services/learningPathsService.js:334 |
| 16.2 | LearningPath | findOneAndUpdate({ _id, status, version }, { status: "proposed", ... }) | Y | backend/src/services/learningPathsService.js:356 |
| 18.2 | MentorshipRequest | updateOne({ ... }, { status: "path_proposed" }) | Y | backend/src/services/learningPathsService.js:366 |

Message trả về (5, 7, 9–11, 15, 16.1–18.1, 17.2, 19.2–21.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| LearningPathsRouter | +learningPathsRouter: Router | backend/src/routes/learningPaths.js:25 |
| LearningPathsRouter | -service: LearningPathsService | backend/src/routes/learningPaths.js:19 |
| LearningPathsService | +LEARNING_PATH_MIN_PRICE: Number = 10_000 | backend/src/services/learningPathsService.js:29 (dùng ở :327–328) |
| LearningPathsService | -EDITABLE_STATUSES: Array&lt;String&gt; | backend/src/services/learningPathsService.js:32 (dùng ở :322) |
| LearningPathsService | -LearningPath: Model&lt;LearningPath&gt; | backend/src/services/learningPathsService.js:9 |
| LearningPathsService | -LearningPathSession: Model&lt;LearningPathSession&gt; | backend/src/services/learningPathsService.js:10 |
| CompetencyFramework | -COMPETENCY_BY_KEY: Map&lt;String, Object&gt; | backend/src/services/competencyFramework.js:69 (dùng ở :113) |
| CompetencyFramework | -DEPRECATED_KEYS: Set&lt;String&gt; | backend/src/services/competencyFramework.js:70 (dùng ở :114) |

Ghi chú:
- Module không có Controller, router gọi thẳng service.
- "Soạn" và "gửi" là 2 request: `onPropose()` gọi `persist()` trước (bản mới → `POST /api/learning-paths` → `createLearningPathDraft`; bản nháp đã có và đang sửa → `PATCH /api/learning-paths/:id` → `updateLearningPathDraft`, learningPathsService.js:295, cùng bộ kiểm Joi gồm `isValidCompetencyKey`), rồi mới `POST /:id/propose`. Sơ đồ vẽ nhánh tạo mới.
- Guard 400 của bước gửi gộp 3 kiểm tra inline: `countDocuments({ pathId }) < 1` (dòng 325–326), `totalAmount < LEARNING_PATH_MIN_PRICE` (10.000đ, dòng 327–328), buổi đánh giá 0đ khác `completed` (dòng 336–337). Lộ trình không ở `draft | revision_requested` trả 409 (dòng 322–323); gửi lại sau `revision_requested` thì `version + 1` (dòng 355–360).

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (learningPaths.js:27–33), `mutationLimit`, `asyncHandler`; `validate`, `learningPathDTO` (dựng response). Để giữ ≤ 26 message, các truy vấn sau chỉ thể hiện qua guard hoặc ghi chú: `MentorshipRequest.findById` + guard 404 (không phải Mentor được chọn) / 409 (yêu cầu không ở `selected | assessing`, đã có lộ trình — trùng index `mentorshipRequestId_open_unique`) ở bước tạo (dòng 266–271, 287); `LearningPathSession.deleteMany` trong `replaceSessions` (dòng 85, không xóa gì với lộ trình mới); `LearningPath.findById` trong `loadPathForMentor` (dòng 79); `LearningPathSession.countDocuments` (dòng 325); `MentorshipRequest.findById` lấy `assessmentBookingId` (dòng 331); `resolveBookingPlatformFeeRate` (chụp phí nền tảng, dòng 340), `jobPostSummary` (chụp tin tuyển dụng BR-35, dòng 344); chia tiền từng buổi LP-09 `splitLearningPathShares` + `LearningPathSession.bulkWrite(shareAmount)` (dòng 349–353); thông báo `deliverNotification(candidateId, "learning_path_proposed")` (dòng 371).

**[ĐỀ XUẤT]:** không có.

### 3.8.11 Select Offer — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorshipRequests | action(() => selectMentorshipOffer(id, offerId), message) | Y | frontend/src/app/pages/mentorship/MentorshipRequests.jsx:264 (gọi từ nút "Xác nhận" dòng 1229–1238) |
| 2 | MentorshipRequestsRouter | POST /api/mentorship-requests/:id/offers/:offerId/select() | Y | backend/src/routes/mentorshipRequests.js:27 |
| 3 | MentorshipRequestsService | selectOffer(actor, requestId, offerId) | Y | backend/src/services/mentorshipRequestsService.js:123 |
| 4 | MentorshipRequest | findById(requestId) | Y | backend/src/services/mentorshipRequestsService.js:50 (`loadRequest`, gọi ở dòng 125) |
| 6 | Mentor | findOne({ _id, isActive: true, isVerified: true }) | Y | backend/src/services/mentorshipRequestsService.js:128 |
| 8 | MentorshipRequest | findOneAndUpdate({ ... }, { $set: { status: "selected", ... } }) | Y | backend/src/services/mentorshipRequestsService.js:130 |
| 10.2 | NotificationDeliveryService | deliverNotification(mentor.userId, { ... }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi ở mentorshipRequestsService.js:134) |

Message trả về (5, 7, 9, 10.1–12.1, 11.2–14.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| MentorshipRequestsRouter | +mentorshipRequestsRouter: Router | backend/src/routes/mentorshipRequests.js:10 |
| MentorshipRequestsRouter | -service: MentorshipRequestsService | backend/src/routes/mentorshipRequests.js:8 |
| MentorshipRequestsService | -MentorshipRequest: Model&lt;MentorshipRequest&gt; | backend/src/services/mentorshipRequestsService.js:4 |
| MentorshipRequestsService | -Mentor: Model&lt;Mentor&gt; | backend/src/services/mentorshipRequestsService.js:5 |
| NotificationDeliveryService | -Notification: Model&lt;Notification&gt; | backend/src/services/notificationDeliveryService.js:2 |
| NotificationDeliveryService | -User: Model&lt;User&gt; | backend/src/services/notificationDeliveryService.js:3 |

Ghi chú:
- Module không có Controller, router gọi thẳng service. Trang không có handler riêng cho "Chọn đề nghị": nút gọi `setConfirmation({ offer })` (dòng 882), hộp xác nhận gọi `action(() => selectMentorshipOffer(...), ...)`; `action` là handler thật của trang.
- Guard 403 là `requireMentee(actor)` (dòng 47); guard 404 đề nghị là `original.offers.find(...)` (dòng 126–127).
- Đặt buổi đánh giá 0đ (mục 3.8.4) **không** nằm trong request này: sau khi được chọn, Mentor tự tạo buổi qua request riêng `POST /api/mentorship-requests/:id/accept-assessment` → `acceptAssessment` (mentorshipRequestsService.js:274), tác nhân là Mentor, không phải Candidate. Thông báo ở message 10.2 nhắc Mentor làm bước đó.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (dòng 11), `mutationLimit`, `asyncHandler`; `id()` (kiểm ObjectId), `requestDTO` (dựng response); `loadRequest` đọc lại bản ghi sau cập nhật (dòng 141); `.catch(() => {})` của thông báo.

**[ĐỀ XUẤT]:** không có.

### 3.9.2 Upgrade Plan — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Checkout | handlePay() | Y | frontend/src/app/pages/booking/Checkout.jsx:1486 (nhánh `isPlanCheckout` gọi `createSubscriptionTransferPending` ở dòng 1559) |
| 2 | PaymentsRouter | POST /api/payments/subscription/transfer-pending(body) | Y | backend/src/routes/payments.js:11 |
| 3 | PaymentsController | subscriptionTransferPending(req, res) | Y | backend/src/controllers/paymentsController.js:30 |
| 4 | PaymentsService | createSubscriptionTransferPending(userId, body) | Y | backend/src/services/paymentsService.js:499 |
| 5 | CouponService | validateCoupon({ code, userId, type, amount }) | Y | backend/src/services/couponService.js:45 (gọi ở paymentsService.js:519) |
| 7 | Payment | findOne({ userId, type, provider, status: "pending" }) | Y | backend/src/services/paymentsService.js:538 |
| 9 | CouponService | reserveCouponUsage(couponId, userId, { referenceModel, referenceId, expiresAt }) | Y | backend/src/services/couponService.js:69 (gọi ở paymentsService.js:570) |
| 11.2 | PaymentsService | recordTransferPending({ ... }) | Y | backend/src/services/paymentsService.js:347 (gọi ở dòng 580) |
| 12.2 | Payment | save() | Y | backend/src/services/paymentsService.js:461 |

Message trả về (6, 8, 10, 11.1–13.1, 13.2–16.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| PaymentsRouter | +paymentsRouter: Router | backend/src/routes/payments.js:8 |
| PaymentsRouter | -PaymentsController: PaymentsController | backend/src/routes/payments.js:6 |
| PaymentsController | -paymentsService: PaymentsService | backend/src/controllers/paymentsController.js:1 |
| PaymentsService | -Payment: Model&lt;Payment&gt; | backend/src/services/paymentsService.js:4 |
| CouponService | -Coupon: Model&lt;Coupon&gt; | backend/src/services/couponService.js:2 |
| CouponService | +COUPON_RESERVED_ERROR: String | backend/src/services/couponService.js:29 (dùng ở :97) |
| CouponService | +COUPON_USED_ERROR: String | backend/src/services/couponService.js:31 (dùng ở :54, :97) |

**Đã lược bỏ:** `authJwt`, `requireVerifiedEmail`, `asyncHandler` (middleware); `normalizeSubscriptionPlanKey`, `normalizeBillingCycle`, `resolveSubscriptionAmount` (tra giá trong `constants/planCatalog.js`, thể hiện bằng guard `Invalid input` và guard so số tiền), `newPaymentExpiresAt` (helper); `expireSubscriptionTransferIfNeeded` và nhánh `forceNew` hủy đơn chờ cũ (`pendingRow.save()` với `status: "cancelled"`, dòng 548) cùng `releaseCouponReservation` nhả mã của đơn cũ; `releaseCouponReservation` khi đổi sang mã khác (dòng 578) hoặc khi `recordTransferPending` lỗi (dòng 594); các lệnh `Coupon.updateOne` / `Coupon.findById` bên trong `reserveCouponUsage` (giữ chỗ có điều kiện, nhả chỗ giữ đã quá hạn); nhánh trong `recordTransferPending` khi đã có đơn chờ còn hạn thì `Payment.updateOne` (gỡ mã cũ bằng `$unset` nếu lần này không dùng mã) + `findById` để đồng bộ lại amount/coupon thay vì `save()` (dòng 412–413). Mã giảm giá không tồn tại trả 404 thay vì 400 (gộp vào guard 400). Bước "Đã chuyển khoản" (`PATCH /api/payments/subscription/:paymentId/submit-transfer`, `submitSubscriptionTransfer`) và kích hoạt gói thuộc 3.9.4.

**Lệch so với tên gọi use case:** mã `PI…` (orderNum) do FE sinh (`Checkout.jsx:1304`, `PI` + 6 chữ số ngẫu nhiên) rồi gửi lên làm `providerRef`; backend không sinh mã cho gói cước (khác giỏ hàng dùng `generatePiOrderRef()`). QR VietQR dựng ở FE từ số tiền + mã PI, backend chỉ trả `paymentId`, `providerRef`, `amount`, `paymentExpiresAt`. Mã giảm giá được **giữ chỗ** (`usedBy[].status = "reserved"`) cho đơn này tới khi hết hạn CK và chỉ chốt `used` khi thanh toán thành công (3.9.4); mỗi người chỉ giữ một chỗ còn hạn, nên mở đơn chờ CK thứ hai cùng mã bị chặn 400. Nếu người dùng đang có gói trả phí khác còn hạn, Checkout hiện cảnh báo gói mới sẽ xếp hàng (`queuedPurchaseNotice`); việc xếp hàng thực hiện lúc xác nhận thanh toán (3.9.4).

**[ĐỀ XUẤT]:** không có.

### 3.9.4 Confirm Payment via SePay Webhook — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | PaymentsRouter | POST /api/payments/webhook/sepay(body) | Y | backend/src/routes/payments.js:20 |
| 2 | PaymentsController | webhookSepay(req, res) | Y | backend/src/controllers/paymentsController.js:113 |
| 3 | SepayWebhookService | handleSepayWebhook(body, authHeader) | Y | backend/src/services/sepayWebhookService.js:259 |
| 4 | SepayWebhookService | verifySepayAuthorization(authHeader) | Y | backend/src/services/sepayWebhookService.js:56 (gọi ở dòng 263) |
| 5.2 | SepayWebhookEvent | findOne({ sepayId }) | Y | backend/src/services/sepayWebhookService.js:273 |
| 7.2 | SepayWebhookService | findPendingTargets(orderRef) | Y | backend/src/services/sepayWebhookService.js:80 (hàm nội bộ, gọi ở dòng 317) |
| 8.2 | Payment | find({ type: "subscription", provider: "transfer", status: "pending" }) | Y | backend/src/services/sepayWebhookService.js:171 |
| 10.2 | PaymentsService | confirmSubscriptionTransferByAdmin(paymentId, { force, forceNote }) | Y | backend/src/services/paymentsService.js:685 (gọi qua `autoConfirmTarget`, sepayWebhookService.js:243) |
| 11.2 | Payment | updateOne({ _id }, { status: "success", paidAt }) | Y | backend/src/services/paymentsService.js:301 (trong `recordAdminTransferSuccess`, gọi ở dòng 711) |
| 13.2 | User | findOneAndUpdate({ _id, plan, planExpiresAt }, { plan, planExpiresAt, quota } \| { $push: { planQueue } }) | Y | backend/src/utils/planGuard.js:78 (trong `applyPurchasedPlan` planGuard.js:51, gọi từ `applySubscriptionPlanFromPayment` paymentsService.js:997, qua `finalizePaymentSuccess` dòng 724) |
| 16.2 | SepayWebhookEvent | findOneAndUpdate({ sepayId }, { status: "processed", ... }) | Y | backend/src/services/sepayWebhookService.js:203 (gọi ở dòng 361) |

Message trả về (5.1–6.1, 6.2, 9.2, 12.2, 14.2–15.2, 17.2–19.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| PaymentsRouter | +paymentsRouter: Router | backend/src/routes/payments.js:8 |
| PaymentsRouter | -PaymentsController: PaymentsController | backend/src/routes/payments.js:6 |
| PaymentsController | -sepayWebhookService: SepayWebhookService | backend/src/controllers/paymentsController.js:2 |
| SepayWebhookService | -MONGO_ERR: String | backend/src/services/sepayWebhookService.js:46 (dùng ở :262) |
| SepayWebhookService | -SepayWebhookEvent: Model&lt;SepayWebhookEvent&gt; | backend/src/services/sepayWebhookService.js:7 |
| SepayWebhookService | -Payment: Model&lt;Payment&gt; | backend/src/services/sepayWebhookService.js:6 |
| PaymentsService | -Payment: Model&lt;Payment&gt; | backend/src/services/paymentsService.js:4 |

**Đã lược bỏ:** `asyncHandler` (middleware, route không có `authJwt` vì xác thực bằng API key); `parsePiOrderFromText`, `amountsMatch`, `normalizePiOrderRef`, `orderRefsMatch` (helper, thể hiện bằng guard); lần `upsertSepayLog` ghi `status: "received"` (dòng 301); các lần ghi `ignored` / `unmatched` trong nhánh tiền ra / không có mã PI (gộp vào guard thứ hai) và lần ghi `unmatched` khi không khớp / khớp nhiều đơn (`SepayWebhookEvent.findOneAndUpdate` qua `upsertSepayLog`, dòng 321 / 332; ghi chú ở guard); truy vấn `CartOrder`, `Booking`, `Enrollment`, `Course`, `findPendingLearningPathTargets`, `findPendingSupplementaryTargets` (buổi bổ sung có phí của lộ trình), `findPendingCompanyPracticeTargets` trong `findPendingTargets` (ghi chú ở message 8.2); `autoConfirmTarget` (hàm rẽ nhánh theo `entityType`, ghi chú ở message 10.2); `holdIfPayerInactive` (tài khoản người trả đã ngừng hoạt động → `held_inactive_account`); nhánh `confirm.ok = false` ghi log `failed`; trong `confirmSubscriptionTransferByAdmin`: `Payment.findById`, nhánh idempotent khi đã `success`, `Payment.findOne` trong `recordAdminTransferSuccess`, `Payment.updateOne` đánh dấu `providerResponse.planAppliedAt` (paymentsService.js:989, mỗi giao dịch chỉ áp gói một lần) và nhánh gỡ dấu khi áp gói lỗi; trong `applyPurchasedPlan`: `User.findById` + `enforceExpiry` đọc gói hiện tại, vòng thử lại tối đa 5 lần khi `findOneAndUpdate` có điều kiện không khớp; `claimCouponUsageByCode` (chuyển chỗ giữ mã giảm giá của đơn sang `used`).

**Lệch so với tên gọi use case:** SePay nhận HTTP 200 cả khi không khớp đơn (`unmatched`) hoặc xác nhận lỗi; chỉ sai API key (401) và thiếu `id` giao dịch (400, gộp vào nhánh không hợp lệ không vẽ) trả lỗi. Webhook xác nhận bằng chính hàm admin dùng (`confirmSubscriptionTransferByAdmin` với `force: true`), nên không cần người dùng bấm "Đã chuyển khoản" trước. Kích hoạt gói đi qua `applyPurchasedPlan` (`utils/planGuard.js`): chưa có gói trả phí còn hạn thì bắt đầu từ bây giờ; cùng gói đang còn hạn thì cộng thêm tháng; khác gói đang còn hạn thì xếp vào `User.planQueue`, bắt đầu khi gói hiện tại hết hạn (`enforceExpiry` kích hoạt nối tiếp).

**[ĐỀ XUẤT]:** không có.

### 3.10.5 Learn Lesson & Update Progress — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CourseLearning | loadLesson() | Y | frontend/src/app/pages/courses/CourseLearning.jsx:1073 (trong `useEffect`, gọi `fetchLessonContent`, frontend/src/app/api/courseApi.js:389) |
| 2 | CoursesRouter | GET /api/courses/:id/lessons/:lessonId() | Y | backend/src/routes/courses.js:75 |
| 3 | CoursesController | getLessonContent(req, res) | Y | backend/src/controllers/coursesController.js:177 |
| 4 | Course | findById(courseId) | Y | backend/src/controllers/coursesController.js:182 |
| 6 | Enrollment | findOne({ userId, courseId }) | Y | backend/src/controllers/coursesController.js:201 |
| 10 | CourseLearning | markComplete() | Y | frontend/src/app/pages/courses/CourseLearning.jsx:1093 (gọi `enrollmentApi.updateProgress`, frontend/src/app/api/enrollmentApi.js:69) |
| 11 | EnrollmentsRouter | PATCH /api/enrollments/:id/progress(body) | Y | backend/src/routes/enrollments.js:14 |
| 12 | EnrollmentController | updateProgress(req, res) | Y | backend/src/controllers/enrollmentController.js:369 |
| 13 | Enrollment | findOne({ _id: enrollmentId, userId }) | Y | backend/src/controllers/enrollmentController.js:379 |
| 15 | Course | findById(enrollment.courseId) | Y | backend/src/controllers/enrollmentController.js:386 |
| 17.2 | Enrollment | save() | Y | backend/src/controllers/enrollmentController.js:432 |
| 19.2 | CompetencyProfileService | scheduleCompetencyRecompute(userId) | Y | backend/src/services/competencyProfileService.js:258 (gọi ở enrollmentController.js:433) |

Message trả về (5, 7–9, 14, 16, 17.1–18.1, 18.2, 20.2–21.2) không gọi hàm nên không liệt kê. Message 19.2 chạy nền (không `await`), không có message trả về.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CoursesRouter | +coursesRouter: Router | backend/src/routes/courses.js:15 |
| CoursesRouter | -CoursesController: CoursesController | backend/src/routes/courses.js:3 |
| EnrollmentsRouter | +enrollmentsRouter: Router | backend/src/routes/enrollments.js:7 |
| EnrollmentsRouter | -EnrollmentController: EnrollmentController | backend/src/routes/enrollments.js:3 |
| CoursesController | -Course: Model&lt;Course&gt; | backend/src/controllers/coursesController.js:1 |
| CoursesController | -Enrollment: Model&lt;Enrollment&gt; | backend/src/controllers/coursesController.js:2 |
| EnrollmentController | -Enrollment: Model&lt;Enrollment&gt; | backend/src/controllers/enrollmentController.js:2 |
| EnrollmentController | -Course: Model&lt;Course&gt; | backend/src/controllers/enrollmentController.js:3 |
| CompetencyProfileService | +COMPETENCY_PROFILE_VERSION: String = "pr06-v1" | backend/src/services/competencyProfileService.js:35 (dùng ở :242 trong `recomputeCompetencyProfile`, do `scheduleCompetencyRecompute` gọi ở :260) |
| CompetencyProfileService | +LEVEL_WEIGHTS: Object | backend/src/services/competencyProfileService.js:36 (dùng ở :168 trong `computeCompetencyLevel`, qua `recomputeCompetencyProfile`) |
| CompetencyProfileService | -CandidateProfile: Model&lt;CandidateProfile&gt; | backend/src/services/competencyProfileService.js:21 |

**Đã lược bỏ:** `authJwt`, `asyncHandler` (middleware). Không có tầng service: hai controller gọi thẳng model. `enrollmentAccessGranted` (helper kiểm tra `paymentStatus` đã trả, thể hiện bằng guard 403), `resolveStoredUploadUrl` (đổi link video/tài liệu); kiểm tra định dạng `lessonId` chạy trước message 13 (gộp vào guard 400 cùng kiểm tra bài học thuộc khóa); tính `progressPercent` theo số bài (inline); `trackAction("course_complete")` và hiện chứng chỉ ở FE. Các API phụ của trang học (Q&A, ghi chú bài học) không thuộc use case.

**Lệch so với tên gọi use case:** "học bài" là `GET` nội dung bài (chỉ kiểm tra ghi danh khi bài không miễn phí); `getLessonContent` chỉ tìm bài trong `modules`, còn `updateProgress` tìm cả `modules` và `sections`. Tiến độ do người học bấm "hoàn thành bài", không tự ghi khi xem video. FE cập nhật lạc quan trước rồi hoàn tác nếu API lỗi.

**[ĐỀ XUẤT]:** không có.

### 3.11.4 Checkout Cart — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Cart | checkout() | Y | frontend/src/app/pages/courses/Cart.jsx:150 (gọi `cartApi.checkout(coupon)`, frontend/src/app/api/cartApi.js:15) |
| 2 | CartRouter | POST /api/cart/checkout(body) | Y | backend/src/routes/cart.js:13 |
| 3 | CartService | checkoutCart(userId, { couponCode }) | Y | backend/src/services/cartService.js:163 |
| 4 | CartOrder | findOne({ userId, active: true }) | Y | backend/src/services/cartService.js:107 (`activeOrder` ở dòng 106, gọi ở dòng 164) |
| 6 | CartService | getCart(userId) | Y | backend/src/services/cartService.js:112 (gọi ở dòng 169) |
| 7.2 | CouponService | validateCoupon({ code, userId, type: "enrollment", amount }) | Y | backend/src/services/couponService.js:45 (gọi ở cartService.js:191) |
| 9.2 | CouponService | reserveCouponUsage(couponId, userId, { referenceModel: "CartOrder", referenceId: orderId, expiresAt }) | Y | backend/src/services/couponService.js:69 (gọi ở cartService.js:208) |
| 11.2 | CartOrder | create({ _id: orderId, ..., orderRef: generatePiOrderRef() }) | Y | backend/src/services/cartService.js:216 |
| 13.2 | Enrollment | create({ ..., paymentStatus: "pending" }) | Y | backend/src/services/cartService.js:226 |
| 15.2 | PaymentsService | recordTransferPending({ userId, type: "course", ... }) | Y | backend/src/services/paymentsService.js:347 (gọi ở cartService.js:233) |
| 17.2 | CartOrder | save() | Y | backend/src/services/cartService.js:240 |

Message trả về (5, 7.1–9.1, 8.2, 10.2, 12.2, 14.2, 16.2, 18.2–20.2) không gọi hàm nên không liệt kê. Message 17.2 `save()` không vẽ message trả về vì `checkoutCart` không dùng giá trị trả về.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CartRouter | +cartRouter: Router | backend/src/routes/cart.js:8 |
| CartService | -Cart: Model&lt;Cart&gt; | backend/src/services/cartService.js:2 (dùng ở :113 trong `getCart`) |
| CartService | -CartOrder: Model&lt;CartOrder&gt; | backend/src/services/cartService.js:3 |
| CartService | -Course: Model&lt;Course&gt; | backend/src/services/cartService.js:4 (dùng ở :122 trong `getCart`, :180 trong `checkoutCart`) |
| CartService | -Enrollment: Model&lt;Enrollment&gt; | backend/src/services/cartService.js:5 |
| CouponService | -Coupon: Model&lt;Coupon&gt; | backend/src/services/couponService.js:2 |
| CouponService | +COUPON_RESERVED_ERROR: String | backend/src/services/couponService.js:29 (dùng ở :97) |
| CouponService | +COUPON_USED_ERROR: String | backend/src/services/couponService.js:31 (dùng ở :54, :97) |
| PaymentsService | -Payment: Model&lt;Payment&gt; | backend/src/services/paymentsService.js:4 |

**Đã lược bỏ:** `authJwt`, `requireVerifiedEmail`, `asyncHandler` (middleware). Route không có controller: handler inline trong `routes/cart.js` gọi thẳng `CartService`; lỗi do `fail()` ném `Error` có `statusCode`, `errorHandler` trả mã HTTP. Trong `getCart`: `Cart.findOne`, `User.findById` + `enforceExpiry` + `resolvePlanPerkDiscountRate` (ưu đãi gói), `Enrollment.find` khóa đã sở hữu, `Cart.updateOne` bỏ khóa đã mua, `Course.find`. Trong vòng kiểm tra từng khóa: `Enrollment.findOne` + `expireEnrollmentTransferIfNeeded` (khóa đang chờ CK riêng → 409), `Course.findById` + `resolveCoursePlatformFeeRate` (khóa đổi trạng thái → 409), thể hiện bằng guard 409. Mã giảm giá không hợp lệ: `fail(coupon.error, coupon.status)` (400 hoặc 404) ngay sau message 8.2, không vẽ nhánh riêng; giữ chỗ mã thất bại (mã đã dùng, hoặc đang giữ cho đơn khác của chính người dùng): `fail(reserved.error, reserved.status)` (400) ngay sau message 10.2, không vẽ nhánh riêng; bên trong `reserveCouponUsage`: `Coupon.updateOne` gia hạn chỗ giữ của cùng đơn, `$pull` chỗ giữ đã hết hạn, `$push` chỗ giữ mới `status: "reserved"`, `Coupon.findById` để chọn thông báo lỗi; khi tạo `CartOrder` hoặc Enrollment/Payment lỗi thì `releaseCouponReservation` nhả chỗ giữ; phân bổ giảm giá theo từng khóa. `expireCartOrder` của đơn cũ; đơn cũ đang `preparing` trả 409; nhánh lỗi khi tạo Enrollment/Payment (hủy đơn, xóa Enrollment, `Payment.updateMany` → `cancelled`); đơn 0đ gọi `confirmCartOrderPayment` ngay; `serializeCartOrder`.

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
| 7.2 | User | save() | Y | backend/src/services/mentorMeService.js:242 |
| 9.2 | Mentor | findOne({ userId }) | Y | backend/src/services/mentorMeService.js:274 |
| 11.2 | Mentor | create({ ... }) | Y | backend/src/services/mentorMeService.js:277 |
| 13.2 | Mentor | save() | Y | backend/src/services/mentorMeService.js:298 |
| 15.2 | MentorMeService | ensureMentorPendingNotification(userId) | Y | backend/src/services/mentorMeService.js:29 (gọi ở :304) |
| 17.2 | NotificationDeliveryService | notifyActiveAdmins({ type, title, body, metadata }) | Y | backend/src/services/notificationDeliveryService.js:15 (gọi qua `notifyAdminsOfMentorApplication`, mentorMeService.js:15–17, :312) |

Message trả về (6, 7.1–9.1, 8.2, 10.2, 12.2, 14.2, 16.2, 18.2–21.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| MentorsRouter | +mentorsRouter: Router | backend/src/routes/mentors.js:8 |
| MentorsRouter | -MentorsController: MentorsController | backend/src/routes/mentors.js:2 |
| MentorsController | -mentorMeService: MentorMeService | backend/src/controllers/mentorsController.js:2 |
| MentorMeService | +MENTOR_PENDING_NOTIFICATION_TITLE: String = "Đăng ký mentor — đang chờ duyệt" | backend/src/services/mentorMeService.js:11 (dùng ở :32, :38 trong `ensureMentorPendingNotification`) |
| MentorMeService | +MENTOR_APPLICATION_ADMIN_URL: String = "/admin/mentors/pending" | backend/src/services/mentorMeService.js:12 (dùng ở :24 trong `notifyAdminsOfMentorApplication`, gọi ở :312) |
| MentorMeService | -User: Model&lt;User&gt; | backend/src/services/mentorMeService.js:5 |
| MentorMeService | -Mentor: Model&lt;Mentor&gt; | backend/src/services/mentorMeService.js:2 |
| MentorMeService | -Notification: Model&lt;Notification&gt; | backend/src/services/mentorMeService.js:3 (dùng ở :33, :35 trong `ensureMentorPendingNotification`) |
| NotificationDeliveryService | -Notification: Model&lt;Notification&gt; | backend/src/services/notificationDeliveryService.js:2 (dùng ở :44 trong `deliverNotification`, gọi ở :18) |
| NotificationDeliveryService | -User: Model&lt;User&gt; | backend/src/services/notificationDeliveryService.js:3 (dùng ở :17) |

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
| 7 | Mentor | findOne({ userId }) | Y | backend/src/controllers/coursesController.js:311 |
| 9.2 | Course | save() | Y | backend/src/controllers/coursesController.js:334 (khóa đang bán → `pending_update`), :352 (nháp → `pending_review`) |
| 11.2 | CoursePrescreenService | schedulePrescreen(course._id, userId) | Y | backend/src/services/coursePrescreenService.js:323 (gọi ở coursesController.js:335, :353) |

Message trả về (6, 8, 9.1–10.1, 10.2, 12.2–14.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CoursesRouter | +coursesRouter: Router | backend/src/routes/courses.js:15 |
| CoursesRouter | -CoursesController: CoursesController | backend/src/routes/courses.js:3 |
| CoursesController | -Course: Model&lt;Course&gt; | backend/src/controllers/coursesController.js:1 |
| CoursesController | -Mentor: Model&lt;Mentor&gt; | backend/src/controllers/coursesController.js:3 |
| CoursePrescreenService | +PRESCREEN_RULES: Object | backend/src/services/coursePrescreenService.js:31 (dùng ở :100–108 trong `ruleFlags`; `schedulePrescreen` gọi `prescreenCourse` ở :324, `prescreenCourse` gọi `ruleFlags` ở :290) |
| CoursePrescreenService | -DIGEST_LIMIT: Number = 12000 | backend/src/services/coursePrescreenService.js:37 (dùng ở :162 trong `buildCourseDigest`; `prescreenCourse` gọi `runAi` ở :291, `runAi` gọi `buildCourseDigest` ở :201) |
| CoursePrescreenService | -SEVERITY_PENALTY: Object | backend/src/services/coursePrescreenService.js:39 (dùng ở :192 trong `combineScore`, gọi từ `prescreenCourse` ở :295) |
| CoursePrescreenService | -PHONE_RE: RegExp | backend/src/services/coursePrescreenService.js:41 (dùng ở :133, :135 trong `ruleFlags`) |
| CoursePrescreenService | -EMAIL_RE: RegExp | backend/src/services/coursePrescreenService.js:42 (dùng ở :133, :135 trong `ruleFlags`) |
| CoursePrescreenService | -CONTACT_APP_RE: RegExp | backend/src/services/coursePrescreenService.js:43 (dùng ở :133, :135 trong `ruleFlags`) |

**Đã lược bỏ:** `authJwt`, `requireMentor`, `asyncHandler` (middleware); `findInvalidMediaUrl`, `normalizeCoursePayload` (helper; kiểm tra link media và tiêu đề / bài học viết inline nên thể hiện bằng guard 400); bên trong `schedulePrescreen` (message phụ, chạy nền không chặn response): `prescreenCourse` → `ruleFlags`, gọi LLM model rẻ, `Course.updateOne` ghi `aiPrescreen`, upsert `ModerationItem` loại `course_prescreen`, ghi `CostEvent course_prescreen`. Ở FE, trước lời gọi `publish`: `buildEditPayload`; `previewCoursePrescreen` → `POST /api/courses/prescreen-preview` (`CoursesController.prescreenPreview`, chỉ chạy luật, không gọi AI, không ghi DB; có cờ nghiêm trọng thì hỏi mentor xác nhận); `updateCourseDraft` → `PUT /api/courses/:id` (`CoursesController.update`, lưu nội dung trước khi gửi duyệt; với khóa đang bán, bước này đã tự chuyển `pending_update` và gọi `schedulePrescreen`, lần gọi trong `publish` bị bỏ qua nhờ trùng `contentHash`). Luồng tạo khóa mới (`createCourseDraft` rồi `publishCourse`) nằm trong callback ẩn danh `onPrimary` (MentorCourseEdit.jsx:934–950), cùng endpoint `publish`, không vẽ lặp.

**Ghi chú luồng:** khóa ở trạng thái `pending_review` / `pending_update` được Platform Moderator duyệt qua `/api/moderator/courses/*` (thông báo trên giao diện vẫn ghi "admin duyệt").

**[ĐỀ XUẤT]:** không có.

### 3.16.4 Request Payout — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorFinance | handleWithdraw() | Y | frontend/src/app/pages/mentor/MentorFinance.jsx:173 (trong `WithdrawalModal`; gọi `onSubmit` ở dòng 1018 → `requestMentorPayout`, frontend/src/app/api/mentorApi.js:216) |
| 2 | MentorRouter | POST /api/mentor/payout(body) | Y | backend/src/routes/mentor.js:15 |
| 3 | MentorController | payout(req, res) | Y | backend/src/controllers/mentorController.js:35 |
| 4 | MentorDashboardService | requestPayout(userId, body) | Y | backend/src/services/mentorDashboardService.js:947 |
| 5 | Mentor | findOne({ userId }) | Y | backend/src/services/mentorDashboardService.js:121 (`getMentorByUserId`, gọi ở dòng 949) |
| 7 | PayoutService | createMentorPayout(mentorId, amount) | Y | backend/src/services/payoutService.js:9 (gọi ở mentorDashboardService.js:967) |
| 8 | Mentor | updateOne({ _id, "finance.availableBalance": { $gte } }, { $inc }) | Y | backend/src/services/payoutService.js:20 |
| 10.2 | PayoutRequest | create([{ ... }], { session }) | Y | backend/src/services/payoutService.js:24 |

Message trả về (6, 9, 10.1–13.1, 11.2–15.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| MentorRouter | +mentorRouter: Router | backend/src/routes/mentor.js:8 |
| MentorRouter | -MentorController: MentorController | backend/src/routes/mentor.js:5 |
| MentorController | -mentorDashboardService: MentorDashboardService | backend/src/controllers/mentorController.js:2 |
| MentorDashboardService | -SUPPORTED_BANKS: Set&lt;String&gt; | backend/src/services/mentorDashboardService.js:31 (dùng ở :107 trong `isValidBankName`, gọi từ `hasValidPayoutAccount` ở :114, gọi ở :961) |
| MentorDashboardService | -BANK_NAME_MIN: Number = 2 | backend/src/services/mentorDashboardService.js:101 (dùng ở :106 trong `isValidBankName`) |
| MentorDashboardService | -BANK_NAME_MAX: Number = 80 | backend/src/services/mentorDashboardService.js:102 (dùng ở :106 trong `isValidBankName`) |
| MentorDashboardService | -Mentor: Model&lt;Mentor&gt; | backend/src/services/mentorDashboardService.js:2 (dùng ở :121 trong `getMentorByUserId`, gọi ở :949) |
| PayoutService | -Mentor: Model&lt;Mentor&gt; | backend/src/services/payoutService.js:2 |
| PayoutService | -PayoutRequest: Model&lt;PayoutRequest&gt; | backend/src/services/payoutService.js:3 |

**Đã lược bỏ:** `authJwt`, `requireMentor`, `mentorAuditLog`, `asyncHandler` (middleware); `normalizePayoutAccount`, `hasValidPayoutAccount` (kiểm tra tài khoản nhận tiền, thể hiện bằng guard 400); trong `createMentorPayout`: kiểm tra lại số tiền, `Mentor.findById` (mentor `closed` → 404, thiếu tài khoản ngân hàng → 400), `runInTransaction`, hoàn số dư khi tạo `PayoutRequest` lỗi lúc không có transaction; `deliverNotification` báo mentor và `notifyActiveAdmins` báo admin có yêu cầu mới; `maskAccountNumber` (che số tài khoản trong response). Kiểm tra số tiền ở FE trong `handleWithdraw` (tối thiểu, không vượt số dư) trước khi gọi API.

**Lệch so với tên gọi use case:** tài khoản nhận tiền phải lưu trước qua `PATCH /api/mentor/payout-account` (3.16.3); nếu mentor sửa tài khoản ngay trong hộp rút tiền, `handleWithdraw` gọi `persistAccount()` (endpoint đó) trước rồi mới gửi yêu cầu rút; `PayoutRequest.payoutAccount` chụp lại tài khoản tại thời điểm yêu cầu. `availableBalance` được kiểm hai lần: đọc ở `requestPayout` (400) và trừ có điều kiện `$gte` trong `createMentorPayout` (409 khi hai yêu cầu chạy song song). Tiền nằm ở `pendingBalance` tới khi admin duyệt/chi trả (`transitionPayout`).

**[ĐỀ XUẤT]:** không có.

### 3.23.2 Find Best-Fit CV for JD — đối chiếu message với code

Trang `/cv-analysis/best-fit` (PR-12) gọi `POST /api/cv/best-fit` (PR-05). Route nằm trong `cvMatch.js` (prefix `/api/cv`), không nằm trong `/api/cvs`.

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CvBestFit | run() | Y | frontend/src/app/pages/cv/CvBestFit.jsx:70 (gọi API ở :75) |
| 2 | CvMatchRouter | POST /api/cv/best-fit({ cvIds, jdText }) | Y | backend/src/routes/cvMatch.js:198 |
| 3 | CvBestFitService | bestFitCvs(userId, body) | Y | backend/src/services/cvBestFitService.js:120 (gọi ở routes/cvMatch.js:204) |
| 4 | CVDocument | find({ _id: { $in: cvIds }, userId }) | Y | backend/src/services/cvBestFitService.js:141 |
| 6 | CvBestFitService | readCvFile(cv) | Y | backend/src/services/cvBestFitService.js:55 (gọi ở :150) |
| 8 | CvAnalyzer | POST /best-fit(jd_text, items, files) | Y | cv_jd_matching/main.py:447–448 (`best_fit`); Node gọi ở backend/src/services/cvBestFitService.js:95 (`callPython`) |

Message trả về (5, 7, 9, 10.1–12.1, 10.2–12.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CvMatchRouter | +cvMatchRouter: Router | backend/src/routes/cvMatch.js:11 (route `/best-fit` ở :198) |
| CvBestFitService | +BEST_FIT_LIMITS: Object | backend/src/services/cvBestFitService.js:22 (`{ minCvs: 2, maxCvs: 5, minJd: 30, maxJd: 20000 }`; dùng ở :29–30, :125, :127) |
| CvBestFitService | -PYTHON_TIMEOUT_MS: Number = 60000 | backend/src/services/cvBestFitService.js:23 (dùng ở :95) |
| CvBestFitService | -MAX_FILE_BYTES: Number = 5 * 1024 * 1024 | backend/src/services/cvBestFitService.js:25 (dùng ở :63, :69) |
| CvBestFitService | -CVDocument: Model&lt;CVDocument&gt; | backend/src/services/cvBestFitService.js:13 (dùng ở :141) |
| CvAnalyzer | -MIN_CVS: Number = 2 | cv_jd_matching/main.py:37 (import từ best_fit.py:23; dùng ở :464–465) |
| CvAnalyzer | -MAX_CVS: Number = 5 | cv_jd_matching/main.py:37 (import từ best_fit.py:24; dùng ở :464–465) |
| CvAnalyzer | +app: FastAPI | cv_jd_matching/main.py:44 (route `/best-fit` đăng ký ở :447; Python không có `export`, uvicorn nạp `main:app` nên ghi `+`) |
| CvAnalyzer | -cv_cache: Cache | cv_jd_matching/main.py:40 (`import cache as cv_cache`; dùng trong `_file_text` :367, :379) |

**Đã lược bỏ:** `authJwt`, `cvAnalyzeLimiter`, `asyncHandler`, `errorHandler` (middleware; `httpError` ném từ service được `errorHandler` đổi thành mã HTTP); `requireCvAnalysisQuota` (`backend/src/utils/planGuard.js:207`, middleware, thể hiện bằng guard `Hết lượt phân tích CV` → 403; best-fit cần còn lượt nhưng **không trừ lượt**); `cvContentText` (CV không đọc được file thì lấy chữ soạn trong editor, helper ghép chuỗi); `callPython` (hàm nội bộ, vẽ thẳng thành lời gọi External); kiểm tra đầu vào phía FE `bestFitInputError`; tải danh sách kho CV `cvsApi.list()` → `GET /api/cvs` lúc mở trang (use case xem kho CV). Nhánh lấy JD từ tin tuyển dụng (`jobPostId` → `PublicJobsService.findPublicJob`, `JobPost.findOne`, `Company.findById`) có trong service nhưng trang `CvBestFit` chỉ gửi `jdText`, nên không vẽ. Không ghi DB.

**[ĐỀ XUẤT]:** không có.

### 3.24.1 Publish Job Post — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyJobs | save(andPublish) | Y | frontend/src/app/pages/company/CompanyJobs.jsx:365 (hàm của modal `JobEditorModal` trong cùng file) |
| 2 | CompanyRouter | POST /api/company/jobs(body) | Y | backend/src/routes/company.js:50 |
| 3 | CompanyJobsController | create(req, res) | Y | backend/src/controllers/companyJobsController.js:17 |
| 4 | JobPostsService | createCompanyJob(companyId, userId, body) | Y | backend/src/services/jobPostsService.js:224 |
| 5 | RoleCategories | isValidRoleCategory(roleCategory) | Y | backend/src/services/roleCategories.js:46 (gọi trong Joi custom, jobPostsService.js:26) |
| 6 | CompetencyFramework | isValidCompetencyKey(shrmKey) | Y | backend/src/services/competencyFramework.js:112 (gọi trong Joi custom, jobPostsService.js:31) |
| 7 | CompanyRubric | findOne({ _id: rubricId, companyId }) | Y | backend/src/services/jobPostsService.js:130 (trong `assertRubricAttachable`, gọi ở :227) |
| 9 | JobPost | create({ ...input, companyId, status: "draft", createdBy }) | Y | backend/src/services/jobPostsService.js:228 |
| 13 | CompanyRouter | PATCH /api/company/jobs/:id/status(body) | Y | backend/src/routes/company.js:53 |
| 14 | CompanyJobsController | changeStatus(req, res) | Y | backend/src/controllers/companyJobsController.js:25 |
| 15 | JobPostsService | changeCompanyJobStatus(companyId, userId, jobId, body) | Y | backend/src/services/jobPostsService.js:263 |
| 16 | JobPost | findOne({ _id: jobId, companyId }) | Y | backend/src/services/jobPostsService.js:119 (trong `loadJob`, gọi ở :264) |
| 18.2 | JobPost | findOneAndUpdate({ _id, companyId, status: "draft" }, { status: "published", publishedAt }) | Y | backend/src/services/jobPostsService.js:283 |

Message trả về (8, 10–12, 17, 18.1–20.1, 19.2–21.2) không gọi hàm nên không liệt kê. isValidRoleCategory và isValidCompetencyKey trả true | false đồng bộ, kết quả thể hiện ở guard Invalid input nên không vẽ message trả về.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CompanyRouter | +companyRouter: Router | backend/src/routes/company.js:20 |
| CompanyRouter | -CompanyJobsController: CompanyJobsController | backend/src/routes/company.js:8 |
| CompanyJobsController | -jobPosts: JobPostsService | backend/src/controllers/companyJobsController.js:5 |
| JobPostsService | +JOB_POST_MIN_DESCRIPTION: Number = 50 | backend/src/services/jobPostsService.js:20 (dùng ở :149 trong `assertPublishable`, gọi ở :272) |
| JobPostsService | -createInput: Joi.ObjectSchema | backend/src/services/jobPostsService.js:50 (dùng ở :225) |
| JobPostsService | -JobPost: Model&lt;JobPost&gt; | backend/src/services/jobPostsService.js:11 |
| JobPostsService | -CompanyRubric: Model&lt;CompanyRubric&gt; | backend/src/services/jobPostsService.js:12 |
| RoleCategories | -BY_KEY: Map&lt;String, Object&gt; | backend/src/services/roleCategories.js:41 (dùng ở :47) |
| CompetencyFramework | -COMPETENCY_BY_KEY: Map&lt;String, Object&gt; | backend/src/services/competencyFramework.js:69 (dùng ở :113) |
| CompetencyFramework | -DEPRECATED_KEYS: Set&lt;String&gt; | backend/src/services/competencyFramework.js:70 (dùng ở :114) |

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); `validate` (Joi), `normalizeInput`, `normalizeSkills`, `assertFutureClosesAt`, `assertPublishable`, `jobPostDTO` (helper; kiểm tra thể hiện bằng guard của alt); lần kiểm rubric thứ hai khi đăng (`assertRubricAttachable` gọi lại `CompanyRubric.findOne` ở jobPostsService.js:274, vẫn ra 400 nên gộp vào guard của alt thứ hai); `CompanyRubric.findById` trong `jobPostDTO` (lấy tên rubric để hiển thị); nhánh 404 khi đăng (tin vừa tạo cùng luồng nên luôn tìm thấy); luồng sửa (`updateCompanyJob`) và đóng tin (`status: "closed"`) theo phạm vi use case. Ba lỗi 400 ở bước tạo (Joi, hạn nhận hồ sơ, rubric) gộp vào một guard; trong code Joi chạy trước, nên input sai không truy vấn rubric.

**[ĐỀ XUẤT]:** không có. Tin đăng ngay, không qua duyệt (quyết định 8).

### 3.24.4 Apply To Job — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | JobDetail | submit(e) | Y | frontend/src/app/pages/jobs/JobDetail.jsx:288 (hàm của hộp thoại `ApplyDialog` trong cùng file) |
| 2 | JobsRouter | POST /api/jobs/:id/apply(body) | Y | backend/src/routes/jobs.js:57 |
| 3 | ApplicationsService | applyToJob(userId, jobId, body) | Y | backend/src/services/applicationsService.js:109 |
| 4 | PublicJobsService | findPublicJob(jobId) | Y | backend/src/services/publicJobsService.js:164 (gọi ở applicationsService.js:118) |
| 6 | Application | exists({ jobPostId, candidateId }) | Y | backend/src/services/applicationsService.js:122 |
| 8 | CVDocument | findOne({ _id: cvId, userId }) | Y | backend/src/services/applicationsService.js:125 |
| 10.2 | User | findById(userId) | Y | backend/src/services/applicationsService.js:131 |
| 12.2 | Application | create({ ..., consent, snapshot, status: "submitted" }) | Y | backend/src/services/applicationsService.js:139 |
| 14.2 | NotificationDeliveryService | deliverNotification(companyModeratorId, { type: "application_submitted" }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi trong `notifyCompanyModerators`, applicationsService.js:97, từ :164) |

Message trả về (5, 7, 9, 10.1–12.1, 11.2, 13.2, 15.2–18.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| JobsRouter | +jobsRouter: Router | backend/src/routes/jobs.js:20 |
| ApplicationsService | -Application: Model&lt;Application&gt; | backend/src/services/applicationsService.js:17 |
| ApplicationsService | -CVDocument: Model&lt;CVDocument&gt; | backend/src/services/applicationsService.js:25 |
| ApplicationsService | -User: Model&lt;User&gt; | backend/src/services/applicationsService.js:26 |
| PublicJobsService | -COMPANY_PUBLIC_FIELDS: String | backend/src/services/publicJobsService.js:20 (dùng ở :168) |
| PublicJobsService | -JobPost: Model&lt;JobPost&gt; | backend/src/services/publicJobsService.js:11 |
| PublicJobsService | -Company: Model&lt;Company&gt; | backend/src/services/publicJobsService.js:12 |
| NotificationDeliveryService | -Notification: Model&lt;Notification&gt; | backend/src/services/notificationDeliveryService.js:2 |
| NotificationDeliveryService | -User: Model&lt;User&gt; | backend/src/services/notificationDeliveryService.js:3 |

**Đã lược bỏ:** `authJwt`, `requireRole("customer")`, `asyncHandler` (middleware); route gọi thẳng service, không có controller (`routes/jobs.js:57`), nên Router nối thẳng ApplicationsService; `assertId`, `cvSnapshot`, `candidateApplicationDTO` (helper); hai lời gọi dựng snapshot chạy song song trước `create`: `getProfileCompetencies(userId)` (candidateProfileService.js:92) và `companyMetricsSnapshot(userId, companyId)` (companyMetricsService.js:288), gói vào đối số `snapshot` của message 12.2 để giữ sơ đồ trong giới hạn số message; `User.find({ role: "company_moderator", companyId })` trong `notifyCompanyModerators` (thao tác phụ, gộp vào message 14.2); `JobPost.findOne` và `Company.findById` bên trong `findPublicJob`; nhánh lỗi trùng khóa `11000` khi hai lần bấm nộp cùng lúc (cũng trả 409, gộp vào nhánh lỗi "Đã nộp đơn cho tin này"). Chọn CV: hộp thoại tải kho CV bằng `cvsApi.list()` trước khi mở, không thuộc luồng nộp.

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
| 15 | Application | findOne({ _id: appId, companyId, "consent.given": true }) | Y | backend/src/services/applicationsService.js:415 |
| 17.2 | Application | findOneAndUpdate({ _id, status: { $in: from } }, { status, decidedAt, ... }) | Y | backend/src/services/applicationsService.js:376 (trong `transition`, gọi ở :425) |
| 19.2 | NotificationDeliveryService | deliverNotification(candidateId, { type: "application_status_changed" }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi qua `notifyCandidate` :359, từ `transition` :387) |

Message trả về (5, 7, 9–11, 16, 17.1–19.1, 18.2, 20.2–22.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CompanyRouter | +companyRouter: Router | backend/src/routes/company.js:20 (route gọi hàm import lẻ `getCompanyApplication`, `changeCompanyApplicationStatus`, :10–13, nên không có binding) |
| ApplicationsService | +APPLICATION_NOTE_MAX: Number = 1000 | backend/src/services/applicationsService.js:37 (dùng ở :414) |
| ApplicationsService | -STATUS_LABEL: Object | backend/src/services/applicationsService.js:40 (dùng ở :420) |
| ApplicationsService | -Application: Model&lt;Application&gt; | backend/src/services/applicationsService.js:17 |
| NotificationDeliveryService | -Notification: Model&lt;Notification&gt; | backend/src/services/notificationDeliveryService.js:2 |
| NotificationDeliveryService | -User: Model&lt;User&gt; | backend/src/services/notificationDeliveryService.js:3 |

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); route `/api/company/applications*` gọi thẳng service, không có controller (`routes/company.js:111–116`), nên Router nối thẳng ApplicationsService; `assertId`, `companyScope`, `companyDetailDTO`, `withoutHiddenContact` (helper; email ứng viên chỉ trả khi đơn `shortlisted`, BR-43); `transition` và `notifyCandidate` là hàm nội bộ không export nên vẽ thẳng lời gọi DB / thông báo bên trong; `Application.updateOne` ghi bù `viewedAt` khi chuyển thẳng submitted → shortlisted/rejected (:384); `Application.findById` khi status trùng trạng thái hiện tại (:422, trả 200 không đổi gì) hoặc khi `transition` lúc mở đơn trả null (:399); nhánh 404 của `load()` (cùng guard với message 17.1); nhánh 409 "Đơn đã được xem" khi gửi `viewed` cho đơn không còn `submitted`, và 409 khi `findOneAndUpdate` trả null do ứng viên vừa rút đơn (gộp vào guard message 17.1); trang danh sách `CompanyApplications` (`GET /api/company/applications`).

**[ĐỀ XUẤT]:** không có.

### 3.25.1 Create Company & Invite Company Moderator — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | AdminCompanies | handleCreateCompany(e) | Y | frontend/src/app/pages/admin/AdminCompanies.jsx:112 |
| 2 | AdminRouter | POST /api/admin/companies(body) | Y | backend/src/routes/admin.js:177 |
| 3 | AdminCompanyController | create(req, res) | Y | backend/src/controllers/adminCompanyController.js:13 |
| 4 | CompanyService | createCompany(body) | Y | backend/src/services/companyService.js:61 |
| 5 | Company | create({ name, slug, ..., status: "active" }) | Y | backend/src/services/companyService.js:79 |
| 9 | AdminCompanies | handleSendInvite(e) | Y | frontend/src/app/pages/admin/AdminCompanies.jsx:168 |
| 10 | AdminRouter | POST /api/admin/companies/:id/invites(body) | Y | backend/src/routes/admin.js:181 |
| 11 | AdminCompanyController | inviteModerator(req, res) | Y | backend/src/controllers/adminCompanyController.js:57 |
| 12 | CompanyService | inviteCompanyModerator(companyId, email, invitedByUserId) | Y | backend/src/services/companyService.js:147 |
| 13 | Company | findById(companyId) | Y | backend/src/services/companyService.js:155 |
| 15 | User | findOne({ email }) | Y | backend/src/services/companyService.js:169 |
| 17 | CompanyService | assertNoOtherModerator(companyId, email) | Y | backend/src/services/companyService.js:270 (hàm nội bộ, gọi ở dòng 184; bên trong `User.findOne({ companyId, role: "company_moderator", isActive: { $ne: false }, email: { $ne } })`, dòng 271) |
| 18.2 | CompanyInvite | create({ companyId, email, tokenHash, status: "pending", expiresAt, invitedBy }) | Y | backend/src/services/companyService.js:208 |

Message trả về (6–8, 14, 16, 18.1–20.1, 19.2–22.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| AdminRouter | +adminRouter: Router | backend/src/routes/admin.js:20 |
| AdminRouter | -AdminCompanyController: AdminCompanyController | backend/src/routes/admin.js:11 |
| AdminCompanyController | -companyService: CompanyService | backend/src/controllers/adminCompanyController.js:1 (dùng ở :14, :59) |
| CompanyService | -Company: Model&lt;Company&gt; | backend/src/services/companyService.js:4 |
| CompanyService | -CompanyInvite: Model&lt;CompanyInvite&gt; | backend/src/services/companyService.js:5 |
| CompanyService | -User: Model&lt;User&gt; | backend/src/services/companyService.js:6 |

**Đã lược bỏ:** `authJwt`, `requireAdmin`, `adminAuditLog`, `asyncHandler` (middleware); `slugify`, `hashToken`, `crypto.randomBytes` (helper); `Company.findOne({ slug })` chống trùng slug (companyService.js:74, chỉ thêm hậu tố, không chặn tạo); nhánh 400 "Tên công ty không được để trống" của `createCompany` (FE đã chặn ở `handleCreateCompany`, bỏ để sơ đồ trong giới hạn số message); `User.findOne` bên trong `assertNoOtherModerator` (vẽ thành message tự gọi 19); `CompanyInvite.findOne({ companyId, email: { $ne }, status: "pending", expiresAt > now })` tìm lời mời khác đang chờ (companyService.js:185, kiểm tra viết inline, ghi bằng note sau message 17 và guard 409; trước đây vẽ thành message, nay gộp để sơ đồ không quá 26 message); `CompanyInvite.updateMany` thu hồi lời mời cũ còn `pending` của cùng email trước khi tạo lời mời mới (companyService.js:199, thao tác dọn dẹp phụ); `handleCopyInviteUrl` (AdminCompanies.jsx:189, chỉ chép link vào clipboard). Kiểm tra email sai định dạng chạy trước `Company.findById`; sơ đồ gộp các lỗi 400/404 vào một guard sau hai lần đọc.

**[ĐỀ XUẤT]:**
- Code **vẫn không gửi email** lời mời (đã kiểm lại ở code main e1fd6d73): `inviteModerator` chỉ trả `inviteUrl` (`${FRONTEND_URL}/company-invite/<rawToken>`, adminCompanyController.js:60–61) để Admin tự sao chép và gửi; `emailService.js` không có hàm cho lời mời công ty. Đề xuất `EmailService.sendCompanyInviteEmail(to, companyName, inviteUrl)` gọi sau `CompanyInvite.create`. Sơ đồ không vẽ EmailService vì chưa có trong code.

### 3.26.2 Build Company Rubric — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyRubrics | save(andSubmit) | Y | frontend/src/app/pages/company/CompanyRubrics.jsx:260 (hàm của modal `RubricEditorModal` trong cùng file) |
| 2 | CompanyRouter | POST /api/company/rubrics(body) | Y | backend/src/routes/company.js:43 |
| 3 | CompanyWorkspaceController | createRubric(req, res) | Y | backend/src/controllers/companyWorkspaceController.js:671 |
| 4 | RoleCategories | isValidRoleCategory(roleCategory) | Y | backend/src/services/roleCategories.js:46 (gọi ở companyWorkspaceController.js:681) |
| 6 | CompanyRubric | findOne({ companyId, roleCategory }).sort({ version: -1 }) | Y | backend/src/controllers/companyWorkspaceController.js:686 |
| 8 | CompetencyFramework | isValidCompetencyKey(shrmKey) | Y | backend/src/services/competencyFramework.js:112 (gọi trong `normalizeRubricCriteria`, companyWorkspaceController.js:77) |
| 10 | QuestionBank | countDocuments({ _id: { $in }, orgId, status: { $in: COMPANY_REVIEWED_STATUSES } }) | Y | backend/src/controllers/companyWorkspaceController.js:96 |
| 12 | CompanyRubric | create({ ..., version: max + 1, status: "draft", criteria }) | Y | backend/src/controllers/companyWorkspaceController.js:696 |
| 15 | CompanyRouter | POST /api/company/rubrics/:id/submit() | Y | backend/src/routes/company.js:46 |
| 16 | CompanyWorkspaceController | submitRubric(req, res) | Y | backend/src/controllers/companyWorkspaceController.js:749 |
| 17 | CompanyRubric | findById(id) | Y | backend/src/controllers/companyWorkspaceController.js:750 |
| 19.2 | CompanyRubric | save() | Y | backend/src/controllers/companyWorkspaceController.js:790 |
| 21.2 | RubricReviewService | scheduleRubricReview(rubricId, userId) | Y | backend/src/services/rubricReviewService.js:282 (gọi ở companyWorkspaceController.js:792) |

Message trả về (5, 7, 9, 11, 13–14, 18, 19.1–20.1, 20.2, 22.2) không gọi hàm nên không liệt kê. Message 21.2 là lời gọi bất đồng bộ (controller không `await`, AI kiểm tra rubric CO-09 chạy nền) nên không có message trả về.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CompanyRouter | +companyRouter: Router | backend/src/routes/company.js:20 |
| CompanyRouter | -CompanyWorkspaceController: CompanyWorkspaceController | backend/src/routes/company.js:7 |
| CompanyWorkspaceController | -RUBRIC_LEVELS: Array&lt;String&gt; | backend/src/controllers/companyWorkspaceController.js:51 (dùng ở :81, :113) |
| CompanyWorkspaceController | -RUBRIC_MAX_CRITERIA: Number = 10 | backend/src/controllers/companyWorkspaceController.js:52 (dùng ở :64) |
| CompanyWorkspaceController | -QuestionBank: Model&lt;QuestionBank&gt; | backend/src/controllers/companyWorkspaceController.js:3 (dùng ở :96) |
| CompanyWorkspaceController | -CompanyRubric: Model&lt;CompanyRubric&gt; | backend/src/controllers/companyWorkspaceController.js:8 |
| RoleCategories | -BY_KEY: Map&lt;String, Object&gt; | backend/src/services/roleCategories.js:41 (dùng ở :47) |
| CompetencyFramework | -COMPETENCY_BY_KEY: Map&lt;String, Object&gt; | backend/src/services/competencyFramework.js:69 (dùng ở :113) |
| CompetencyFramework | -DEPRECATED_KEYS: Set&lt;String&gt; | backend/src/services/competencyFramework.js:70 (dùng ở :114) |
| RubricReviewService | +RUBRIC_LEVEL_KEYS: Array&lt;String&gt; | backend/src/services/rubricReviewService.js:26 (dùng ở :100 trong `ruleFlags`, gọi từ `reviewRubric` :253) |
| RubricReviewService | -inflight: Set&lt;Promise&gt; | backend/src/services/rubricReviewService.js:279 (dùng ở :285–286) |
| RubricReviewService | -CompanyRubric: Model&lt;CompanyRubric&gt; | backend/src/services/rubricReviewService.js:18 (dùng ở :239, :246, :268 trong `reviewRubric`) |

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); `normalizeRubricCriteria`, `missingLevelDescriptions`, `rubricCriteriaError`, `assertSameCompany` (hàm nội bộ / helper; kiểm tra thể hiện bằng guard của alt; `rubricCriteriaError` gọi lại `isValidCompetencyKey` lúc gửi duyệt, gộp vào guard 400 thứ hai); tính tổng trọng số viết inline (`reduce`, companyWorkspaceController.js:772) nên thể hiện bằng guard; nhánh lưu bản nháp đã có (`updateRubric`, `PATCH /api/company/rubrics/:id`) và gửi duyệt từ danh sách (`CompanyRubrics.submit(id)`, CompanyRubrics.jsx:101) — cùng endpoint submit. Không có service riêng cho rubric: controller đọc / ghi model trực tiếp. Gửi duyệt không tạo `ModerationItem` và không gửi thông báo cho Platform Moderator (comment trong code CO-07).

**[ĐỀ XUẤT]:** không có.

### 3.26.3 Approve Company Rubric — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1.1 | ModeratorRubrics | handleApprove(rubric) | Y | frontend/src/app/pages/moderator/ModeratorRubrics.jsx:96 |
| 2.1 | ModeratorRouter | POST /api/moderator/rubrics/:id/approve(body) | Y | backend/src/routes/moderator.js:108 |
| 3.1 | ModeratorRubricController | approve(req, res) | Y | backend/src/controllers/moderatorRubricController.js:43 |
| 4.1 | CompanyRubric | findById(id) | Y | backend/src/controllers/moderatorRubricController.js:44 |
| 8.1 | CompanyRubric | updateMany({ companyId, roleCategory, _id: { $ne }, status: "approved" }, { status: "archived" }) | Y | backend/src/controllers/moderatorRubricController.js:52 |
| 10.1 | CompanyRubric | save() | Y | backend/src/controllers/moderatorRubricController.js:71 |
| 1.2 | ModeratorRubrics | handleRejectConfirm(e) | Y | frontend/src/app/pages/moderator/ModeratorRubrics.jsx:123 |
| 2.2 | ModeratorRouter | POST /api/moderator/rubrics/:id/reject(body) | Y | backend/src/routes/moderator.js:109 |
| 3.2 | ModeratorRubricController | reject(req, res) | Y | backend/src/controllers/moderatorRubricController.js:79 |
| 4.2 | CompanyRubric | findById(id) | Y | backend/src/controllers/moderatorRubricController.js:80 |
| 8.2 | CompanyRubric | save() | Y | backend/src/controllers/moderatorRubricController.js:100 |

Message trả về (5.1–7.1, 9.1, 11.1–12.1, 5.2–7.2, 9.2–10.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| ModeratorRouter | +moderatorRouter: Router | backend/src/routes/moderator.js:22 |
| ModeratorRouter | -ModeratorRubricController: ModeratorRubricController | backend/src/routes/moderator.js:9 |
| ModeratorRubricController | -CompanyRubric: Model&lt;CompanyRubric&gt; | backend/src/controllers/moderatorRubricController.js:2 (dùng ở :44, :52, :80) |

**Đã lược bỏ:** `authJwt`, `requireModerator`, `moderatorAuditLog`, `asyncHandler` (middleware); bước xem trước `GET /api/moderator/rubrics`, `GET /api/moderator/rubrics/:id` và AI kiểm tra rubric `POST /api/moderator/rubrics/:id/ai-review` (CO-09, use case 3.26.7) — không bắt buộc trước khi duyệt; `confirmDialog` ở FE. Không có service: controller đọc / ghi model trực tiếp.

**[ĐỀ XUẤT]:**
- `approve` không kiểm tra rubric đang ở `pending_review` (moderatorRubricController.js:43–76): gọi thẳng API vẫn duyệt được rubric `draft`, `rejected` hoặc `archived`. Đề xuất thêm guard 409 "Chỉ duyệt rubric đang chờ duyệt" cho cả `approve` và `reject`. Sơ đồ vẽ đúng code hiện tại, không vẽ guard này.
- Duyệt / trả lại không gửi thông báo cho Company Moderator; công ty chỉ thấy kết quả khi mở lại trang Rubric (`moderationNote.comment`). Loại thông báo đã khai báo sẵn (`rubric_approved`, `rubric_rejected` trong `NOTIFICATION_TYPE_GROUPS.rubric`, backend/src/models/Notification.js:35; `metadata.rubricId` dòng 90; icon FE ở `utils/shared/notificationKind.js:18–19`) nhưng không nơi nào trong backend gửi. Đề xuất gọi `deliverNotification` tới Company Moderator của công ty sau `rubric.save()` trong `approve` / `reject`.

### 3.26.4 Generate Company Questions — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyQuestions | handleGenerateStarter() | Y | frontend/src/app/pages/company/CompanyQuestions.jsx:299 |
| 2 | CompanyRouter | POST /api/company/questions/generate(body) | Y | backend/src/routes/company.js:33 |
| 3 | CompanyWorkspaceController | generateQuestions(req, res) | Y | backend/src/controllers/companyWorkspaceController.js:532 |
| 4 | RoleCategories | isValidRoleCategory(roleCategory) | Y | backend/src/services/roleCategories.js:46 (gọi ở companyWorkspaceController.js:534) |
| 6 | CompanyQuestionGenService | generateCompanyQuestionDrafts({ companyId, roleCategory, count, userId }) | Y | backend/src/services/companyQuestionGenService.js:117 (gọi ở companyWorkspaceController.js:544) |
| 7 | QuestionBank | find({ orgId, roleCategory, status: { $ne: "rejected" } }).limit(30) | Y | backend/src/services/companyQuestionGenService.js:123 |
| 9 | PromptVersionService | getActivePrompt(COMPANY_QUESTION_GEN_KEY) | Y | backend/src/services/promptVersionService.js:79 (gọi ở companyQuestionGenService.js:129; key `company_question_gen`) |
| 11 | LLMProvider | callLLM(system, user, opts) | Y | backend/src/services/interviewQuestionService.js:254 (gọi trong `callAndParse`, companyQuestionGenService.js:100) |
| 13.2 | QuestionBank | find({ orgId, textHash: { $in } }) | Y | backend/src/services/companyQuestionGenService.js:166 |
| 15.2 | QuestionBank | create({ ..., orgId: companyId, source: "org_template", status: "draft", provenance }) | Y | backend/src/services/companyQuestionGenService.js:192 |

Message trả về (5, 8, 10, 12, 13.1–15.1, 14.2, 16.2–19.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CompanyRouter | +companyRouter: Router | backend/src/routes/company.js:20 |
| CompanyRouter | -CompanyWorkspaceController: CompanyWorkspaceController | backend/src/routes/company.js:7 |
| CompanyWorkspaceController | -ROLE_CATEGORY_ERROR: String | backend/src/controllers/companyWorkspaceController.js:122 (dùng ở :535) |
| RoleCategories | -BY_KEY: Map&lt;String, Object&gt; | backend/src/services/roleCategories.js:41 (dùng ở :47) |
| CompanyQuestionGenService | +COMPANY_QUESTION_COUNT: Object | backend/src/services/companyQuestionGenService.js:26 (`{ min: 8, max: 12, default: 10 }`; mặc định `count` :117, controller dùng ở companyWorkspaceController.js:537–538) |
| CompanyQuestionGenService | -EXISTING_IN_PROMPT: Number = 30 | backend/src/services/companyQuestionGenService.js:33 (dùng ở :125) |
| CompanyQuestionGenService | -QuestionBank: Model&lt;QuestionBank&gt; | backend/src/services/companyQuestionGenService.js:11 |
| PromptVersionService | +PROMPT_CACHE_TTL_MS: Number = 60000 | backend/src/services/promptVersionService.js:22 (dùng ở :83) |
| PromptVersionService | -cache: Map&lt;String, Object&gt; | backend/src/services/promptVersionService.js:25 (dùng ở :80, :83) |
| PromptVersionService | -PromptVersion: Model&lt;PromptVersion&gt; | backend/src/services/promptVersionService.js:15 (dùng ở :58 trong `loadFromDb`, gọi ở :82) |
| LLMProvider | -RETRYABLE_STATUS: Set&lt;Number&gt; | backend/src/services/interviewQuestionService.js:207 (file client gọi nhà cung cấp LLM; dùng ở :363, :392 trong `callLLM`) |
| LLMProvider | -MAX_RETRY_WAIT_MS: Number = 25000 | backend/src/services/interviewQuestionService.js:208 (dùng ở :366) |
| LLMProvider | -LLM_TOTAL_BUDGET_MS: Number = 60000 | backend/src/services/interviewQuestionService.js:209 (dùng ở :330) |

`LLMProvider` (`<<External>>`) là nhà cung cấp LLM mà `callLLM` (export trong `backend/src/services/interviewQuestionService.js`) gọi tới, chọn qua `getLLMProvider()` theo `LLM_BASE_URL`. Dùng cùng tên `LLMProvider` với 3.4.4 và 3.4.7.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `companyQuestionGenLimiter`, `asyncHandler` (middleware); `isLLMConfigured` (kiểm tra cấu hình, thể hiện bằng guard 503); `getRoleCategory` trong service (kiểm lại roleCategory, controller đã kiểm); `targetCompetencies`, `buildCompetencyPromptBlock`, `distributionGuide`, `buildCompanyQuestionGenPrompt`, `normalizeGeneratedQuestions`, `extractJson`, `activeLLMModel` (helper dựng prompt / chuẩn hóa kết quả); lần gọi `callLLM` thứ hai để sửa JSON hỏng (`company_question_json_repair`, :104); `createTrace` / `finalizeTrace` (Langfuse, chỉ ghi vết); bỏ qua câu trùng khóa `11000` khi hai lượt sinh song song (:194). Đọc `PromptVersion` nằm trong `getActivePrompt` (có cache trong bộ nhớ) nên không vẽ lifeline riêng.

**[ĐỀ XUẤT]:** không có.

### 3.28.3 Record Session Outcome — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | SessionOutcomeForm | submit() | Y | frontend/src/app/components/learningPath/SessionOutcomeForm.jsx:107 |
| 2 | LearningPathsRouter | PATCH /api/learning-paths/:id/sessions/:sid/outcome(body) | Y | backend/src/routes/learningPaths.js:96 |
| 3 | LearningPathSessionsService | recordLearningPathSessionOutcome(actor, pathId, sessionId, body) | Y | backend/src/services/learningPathSessionsService.js:280 |
| 4 | LearningPath | findById(pathId) | Y | backend/src/services/learningPathsService.js:79 (`loadPathForMentor`, gọi ở learningPathSessionsService.js:281) |
| 6 | LearningPathSession | findOne({ _id: sessionId, pathId }) | Y | backend/src/services/learningPathSessionsService.js:268 (`loadSessionOfPath`, gọi ở dòng 282) |
| 8.2 | CompetencyFramework | suggestOutcome(scoreByKey, session.shrmKeys) | Y | backend/src/services/competencyFramework.js:182 (gọi ở learningPathSessionsService.js:296) |
| 10.2 | LearningPathSession | findOneAndUpdate({ ..., status: "scheduled" }, { status: "done", outcome, feedback }) | Y | backend/src/services/learningPathSessionsService.js:298 |
| 12.2 | LearningPathSession | create({ attempt: attempt + 1, retakeOf, status: "planned" }) | Y | backend/src/services/learningPathSessionsService.js:324 |
| 14.2 | LearningPath | updateOne({ status: "active" }, { status: "completed", completedAt }) | Y | backend/src/services/learningPathSessionsService.js:340 |
| 16.2 | NotificationDeliveryService | deliverNotification(candidateId, { type: "learning_path_session_result" }) | Y | backend/src/services/notificationDeliveryService.js:29 (qua `notifyCandidateOfOutcome`, learningPathSessionsService.js:356, gọi ở dòng 343) |
| 18.2 | CompetencyProfileService | scheduleCompetencyRecompute(candidateId) | Y | backend/src/services/competencyProfileService.js:258 (gọi ở learningPathSessionsService.js:344) |

Message trả về (5, 7, 8.1–10.1, 9.2, 11.2, 13.2, 15.2, 17.2, 19.2–21.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| LearningPathsRouter | +learningPathsRouter: Router | backend/src/routes/learningPaths.js:25 |
| LearningPathsRouter | -sessionsService: LearningPathSessionsService | backend/src/routes/learningPaths.js:21 |
| LearningPathSessionsService | -outcomeInput: Joi.ObjectSchema | backend/src/services/learningPathSessionsService.js:220 (dùng ở :241, trong `validateOutcome` gọi ở :288) |
| LearningPathSessionsService | -Booking: Model&lt;Booking&gt; | backend/src/services/learningPathSessionsService.js:17 |
| LearningPathSessionsService | -LearningPath: Model&lt;LearningPath&gt; | backend/src/services/learningPathSessionsService.js:18 |
| LearningPathSessionsService | -LearningPathSession: Model&lt;LearningPathSession&gt; | backend/src/services/learningPathSessionsService.js:19 |
| CompetencyFramework | -FRAMEWORK: Object | backend/src/services/competencyFramework.js:68 (dùng ở :182: ngưỡng `passThreshold` mặc định của `suggestOutcome`) |
| CompetencyProfileService | +COMPETENCY_PROFILE_VERSION: String = "pr06-v1" | backend/src/services/competencyProfileService.js:35 (dùng ở :242, trong `recomputeCompetencyProfile` gọi ở :260) |
| CompetencyProfileService | +LEVEL_WEIGHTS: Object | backend/src/services/competencyProfileService.js:36 (dùng ở :168) |
| CompetencyProfileService | -CandidateProfile: Model&lt;CandidateProfile&gt; | backend/src/services/competencyProfileService.js:21 |
| NotificationDeliveryService | -Notification: Model&lt;Notification&gt; | backend/src/services/notificationDeliveryService.js:2 |
| NotificationDeliveryService | -User: Model&lt;User&gt; | backend/src/services/notificationDeliveryService.js:3 |

Ghi chú:
- Module không có Controller, router gọi thẳng service.
- Lớp `<<Page>>` là component `SessionOutcomeForm` (handler `submit`), được trang `MentorSessionFeedback` (`/mentor/session-feedback/:sessionId`, MentorSessionFeedback.jsx:115) hiển thị thay form ghi chú khi booking có `learningPathId`.
- **Feedback buổi (3.7.4) không phải request riêng trong luồng này**: với buổi lộ trình, trang bỏ form phản hồi chung (`updateMentorNotes`) và nhận xét (`feedback.summary`, `strengths`, `improvements`, `scores`) đi cùng body của `PATCH .../outcome`, được ghi trong message 10.2. Vì vậy không vẽ message riêng cho 3.7.4.
- Kết thúc buổi (`completeMentorBooking`, nút `finishBooking`, SessionOutcomeForm.jsx:98) là request riêng trước đó (điều kiện tiên quyết: booking `completed`, guard 409); thu nhập mentor tính ở đó (LP-14).
- `nextStep` do `resolveOutcomeNextStep` (utils/learningPathOutcome.js, gọi ở dòng 320) quyết định, thể hiện bằng guard; hai giá trị còn lại `OPEN_NEXT` (mở buổi sau) và `SUPPLEMENTARY_REQUIRED` (mentor đề xuất buổi bổ sung có phí qua request riêng `POST .../supplementary`) không ghi DB.
- `scheduleCompetencyRecompute` không được `await`: gộp lại hồ sơ năng lực (PR-06) chạy nền, lỗi chỉ ghi log.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (learningPaths.js:27–33), `mutationLimit`, `asyncHandler`; `validateOutcome` (Joi, dòng 240–258, thể hiện bằng guard 400), `getFramework().version`, `learningPathDTO` (dựng response). Để giữ ≤ 26 message: `Booking.findById(session.bookingId)` kiểm buổi đã `completed` (dòng 290–293, thể hiện trong guard 409; trong code kiểm sau guard 400) và `LearningPathSession.find({ pathId })` lấy danh sách buổi cho `resolveOutcomeNextStep` (dòng 319).

**[ĐỀ XUẤT]:** không có.

### 3.28.6 Accept or Request Revision of Learning Path — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1.1 | LearningPathDetail | run(() => acceptLearningPath(id, version), message) | Y | frontend/src/app/pages/learningPaths/LearningPathDetail.jsx:72 (gọi ở dòng 237) |
| 2.1 | LearningPathsRouter | POST /api/learning-paths/:id/accept(body) | Y | backend/src/routes/learningPaths.js:70 |
| 3.1 | LearningPathsService | acceptLearningPath(actor, pathId, body) | Y | backend/src/services/learningPathsService.js:413 |
| 4.1 | LearningPath | findById(pathId) | Y | backend/src/services/learningPathsService.js:393 (`loadPathForCandidate`, gọi ở dòng 414) |
| 9.1 | LearningPath | findOneAndUpdate({ ... }, { status: "pending_payment", acceptedAt }) | Y | backend/src/services/learningPathsService.js:422 |
| 11.1 | NotificationDeliveryService | deliverNotification(mentor.userId, { type: "learning_path_accepted" }) | Y | backend/src/services/notificationDeliveryService.js:29 (qua `notifyMentor`, learningPathsService.js:399, gọi ở dòng 430) |
| 1.2 | LearningPathDetail | run(() => requestLearningPathRevision(id, note), message) | Y | frontend/src/app/pages/learningPaths/LearningPathDetail.jsx:72 (gọi ở dòng 226) |
| 2.2 | LearningPathsRouter | POST /api/learning-paths/:id/request-revision(body) | Y | backend/src/routes/learningPaths.js:74 |
| 3.2 | LearningPathsService | requestLearningPathRevision(actor, pathId, body) | Y | backend/src/services/learningPathsService.js:442 |
| 4.2 | LearningPath | findById(pathId) | Y | backend/src/services/learningPathsService.js:393 (`loadPathForCandidate`, gọi ở dòng 443) |
| 9.2 | LearningPath | findOneAndUpdate({ ... }, { status: "revision_requested", revisionNote }) | Y | backend/src/services/learningPathsService.js:448 |
| 11.2 | NotificationDeliveryService | deliverNotification(mentor.userId, { type: "learning_path_revision_requested" }) | Y | backend/src/services/notificationDeliveryService.js:29 (qua `notifyMentor`, gọi ở learningPathsService.js:456) |

Message trả về (5.1–8.1, 10.1, 12.1–14.1, 5.2–8.2, 10.2, 12.2–14.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| LearningPathsRouter | +learningPathsRouter: Router | backend/src/routes/learningPaths.js:25 |
| LearningPathsRouter | -service: LearningPathsService | backend/src/routes/learningPaths.js:19 |
| LearningPathsService | -acceptInput: Joi.ObjectSchema | backend/src/services/learningPathsService.js:55 (dùng ở :415) |
| LearningPathsService | -revisionInput: Joi.ObjectSchema | backend/src/services/learningPathsService.js:56 (dùng ở :444) |
| LearningPathsService | -LearningPath: Model&lt;LearningPath&gt; | backend/src/services/learningPathsService.js:9 |
| LearningPathsService | -Mentor: Model&lt;Mentor&gt; | backend/src/services/learningPathsService.js:14 (dùng ở :400, trong `notifyMentor`) |
| NotificationDeliveryService | -Notification: Model&lt;Notification&gt; | backend/src/services/notificationDeliveryService.js:2 |
| NotificationDeliveryService | -User: Model&lt;User&gt; | backend/src/services/notificationDeliveryService.js:3 |

Ghi chú:
- Module không có Controller, router gọi thẳng service.
- Trang không có handler riêng cho từng nút: cả hai nút gọi `run(action, message)` với hàm API tương ứng; chấp nhận xong thì trang gọi `goCheckout()` để sang thanh toán trọn gói (mục 3.28.2).
- Guard 409 là kiểm tra inline `path.status !== "proposed"` và `input.version !== path.version` (dòng 416–421, 445–447); `findOneAndUpdate` trả `null` (đổi trạng thái song song) cũng trả 409 (dòng 427, 453), gộp vào cùng guard. Nhánh yêu cầu sửa gộp 400 (Joi `revisionInput`, ghi chú 5–2000 ký tự, dòng 56) và 409 vào một guard để giữ ≤ 26 message.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (learningPaths.js:27–33), `mutationLimit`, `asyncHandler`; `requireCandidate` + 404 khi lộ trình không thuộc ứng viên hoặc còn `draft` (`loadPathForCandidate`, dòng 385–396); `validate`, `learningPathDTO` (dựng response); `User.findById` lấy tên ứng viên và `Mentor.findById` lấy `userId` trong `notifyMentor` (chỉ để soạn nội dung thông báo, dòng 400, 429, 455).

**[ĐỀ XUẤT]:** không có.

### 3.28.7 Schedule Learning Path Session — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | SessionSchedulePicker | submit() | Y | frontend/src/app/components/learningPath/SessionSchedulePicker.jsx:43 |
| 2 | LearningPathsRouter | POST /api/learning-paths/:id/sessions/:sid/schedule(body) | Y | backend/src/routes/learningPaths.js:90 |
| 3 | LearningPathSessionsService | scheduleLearningPathSession(actor, pathId, sessionId, body) | Y | backend/src/services/learningPathSessionsService.js:121 |
| 4 | LearningPath | findById(pathId) | Y | backend/src/services/learningPathsService.js:393 (`loadPathForCandidate`, gọi ở learningPathSessionsService.js:122) |
| 6 | LearningPathSession | find({ pathId }) | Y | backend/src/services/learningPathSessionsService.js:126 |
| 8 | LearningPathSchedule | checkSessionSchedulable(path, sessions, sessionId) | Y | backend/src/utils/learningPathSchedule.js:64 (gọi ở learningPathSessionsService.js:127) |
| 9 | LearningPathSchedule | findSchedulableSession(path, sessions) | Y | backend/src/utils/learningPathSchedule.js:51 (gọi ở dòng 77) |
| 11 | BookingConflictService | findCandidateBookingConflict(candidateId, { date, timeSlot, durationMinutes }) | Y | backend/src/services/bookingConflictService.js:42 (gọi ở learningPathSessionsService.js:141) |
| 13.2 | LearningPathSession | findOneAndUpdate({ ..., status: "planned" }, { status: "scheduled", bookingId }) | Y | backend/src/services/learningPathSessionsService.js:145 |
| 15.2 | Booking | create({ ..., learningPathSessionId, paymentStatus: "paid" }) | Y | backend/src/services/learningPathSessionsService.js:155 (field tiền từ `learningPathBookingMoney`, utils/learningPathBookingMoney.js:29) |
| 17.2 | NotificationDeliveryService | deliverNotification(mentor.userId, { type: "booking_confirmed" }) | Y | backend/src/services/notificationDeliveryService.js:29 (gọi ở learningPathSessionsService.js:186) |

Message trả về (5, 7, 10, 12, 13.1–15.1, 14.2, 16.2, 18.2–20.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| LearningPathsRouter | +learningPathsRouter: Router | backend/src/routes/learningPaths.js:25 |
| LearningPathsRouter | -sessionsService: LearningPathSessionsService | backend/src/routes/learningPaths.js:21 |
| LearningPathSessionsService | -PATH_BOOKING_SESSION_TYPES: Set&lt;String&gt; | backend/src/services/learningPathSessionsService.js:40 (dùng ở :161) |
| LearningPathSessionsService | -SLOT_HOLDING_STATUSES: Array&lt;String&gt; | backend/src/services/learningPathSessionsService.js:42 (dùng ở :90, trong `assertMentorSlotFree` gọi ở :140) |
| LearningPathSessionsService | -Booking: Model&lt;Booking&gt; | backend/src/services/learningPathSessionsService.js:17 |
| LearningPathSessionsService | -LearningPathSession: Model&lt;LearningPathSession&gt; | backend/src/services/learningPathSessionsService.js:19 |
| LearningPathSchedule | +LEARNING_PATH_SCHEDULE_BLOCK: Object | backend/src/utils/learningPathSchedule.js:17 (dùng ở :66–82) |
| BookingConflictService | -ACTIVE_BOOKING_STATUSES: Array&lt;String&gt; | backend/src/services/bookingConflictService.js:23 (dùng ở :47) |
| BookingConflictService | -Booking: Model&lt;Booking&gt; | backend/src/services/bookingConflictService.js:17 |
| BookingConflictService | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/bookingConflictService.js:18 |
| NotificationDeliveryService | -Notification: Model&lt;Notification&gt; | backend/src/services/notificationDeliveryService.js:2 |
| NotificationDeliveryService | -User: Model&lt;User&gt; | backend/src/services/notificationDeliveryService.js:3 |

Ghi chú:
- Module không có Controller, router gọi thẳng service.
- Lớp `<<Page>>` là component `SessionSchedulePicker` (handler `submit` nằm ở đây), được nhúng trong trang `LearningPathDetail` (`/learning-paths/:id`, LearningPathDetail.jsx:130).
- `LearningPathSchedule` là module `utils/learningPathSchedule.js` (hàm thuần, không truy vấn DB), vẽ stereotype `<<Service>>` như các module tiện ích khác trong bộ sơ đồ. Service không gọi thẳng `findSchedulableSession`; nó gọi `checkSessionSchedulable`, hàm này gọi `findSchedulableSession` để xác định buổi đang mở.
- Booking lộ trình tạo với `status: "confirmed"`, `paymentStatus: "paid"`, `paymentMethod: "learning_path"`, gắn `learningPathId` + `learningPathSessionId`, **không** gắn `mentorshipRequestId` (LP-02). `platformFee = round(shareAmount × platformFeeRate)`.
- Guard 400: `validateSchedule` (Joi, dòng 51–61), `isBookingSlotInFuture` (dòng 137), `mentorSlotClosedReason` của bookingsService (dòng 138–139). Guard 409: mentor tạm ngưng (dòng 134–136), `assertMentorSlotFree` (dòng 140), xung đột lịch ứng viên (dòng 142, thông báo `candidateConflictMessage`). Thứ tự trong code: mentor tạm ngưng (409) được kiểm trước các kiểm tra 400; sơ đồ gộp vào guard 409.

**Đã lược bỏ:** `authJwt`, middleware `requestActor` (learningPaths.js:27–33), `mutationLimit`, `asyncHandler`; `validateSchedule`, `blockMessage`, `bookingNotes` (helper); `Mentor.findById` lấy lịch rảnh mentor (dòng 131) và `Booking.findOne` trong `assertMentorSlotFree` (dòng 90), chỉ thể hiện qua guard 400/409 để giữ ≤ 26 message; `MentorshipRequest.findById` lấy `sessionType`, tên CV/JD cho booking (dòng 152); `User.findById` lấy tên ứng viên cho thông báo (dòng 184); nhánh `Booking.create` lỗi trùng khung giờ (11000) → `LearningPathSession.updateOne` trả buổi về `planned` rồi 409 (dòng 175–182); `learningPathDTO` (dựng response).

**[ĐỀ XUẤT]:** không có.

### 3.29.1 Configure Practice Program — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyPracticeProgram | save(enabled) | Y | frontend/src/app/pages/company/CompanyPracticeProgram.jsx:76 |
| 2 | CompanyRouter | PUT /api/company/jobs/:id/practice-program(body) | Y | backend/src/routes/company.js:59 |
| 3 | CompanyPracticeCompanyService | savePracticeProgram(companyId, userId, jobId, body) | Y | backend/src/services/companyPracticeCompanyService.js:196 |
| 4 | JobPost | findOne({ _id: jobId, companyId }) | Y | backend/src/services/companyPracticeCompanyService.js:41 (trong `loadCompanyJob`) |
| 6 | CompanyRubric | find({ _id: { $in }, companyId }) | Y | backend/src/services/companyPracticeCompanyService.js:120 (trong `assertRubricsAttachable`) |
| 8.2 | JobPost | findOneAndUpdate({ _id, companyId }, { $set: { practiceProgram } }) | Y | backend/src/services/companyPracticeCompanyService.js:210 |

Message trả về (5, 7, 8.1–10.1, 9.2–12.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CompanyRouter | +companyRouter: Router | backend/src/routes/company.js:20 |
| CompanyRouter | -practiceCompany: CompanyPracticeCompanyService | backend/src/routes/company.js:14 |
| CompanyPracticeCompanyService | +PRACTICE_SELLABLE_JOB_STATUSES: Array&lt;String&gt; | backend/src/services/companyPracticeCompanyService.js:27 (dùng ở :130) |
| CompanyPracticeCompanyService | -programSchema: Joi.ObjectSchema | backend/src/services/companyPracticeCompanyService.js:75 (dùng ở :100) |
| CompanyPracticeCompanyService | -JobPost: Model&lt;JobPost&gt; | backend/src/services/companyPracticeCompanyService.js:17 |
| CompanyPracticeCompanyService | -CompanyRubric: Model&lt;CompanyRubric&gt; | backend/src/services/companyPracticeCompanyService.js:18 |

Route gọi thẳng service (không có controller): `companyRouter.put(...)` gọi `practiceCompany.savePracticeProgram` rồi `res.json` (mặc định 200), lỗi `httpError` đi qua `errorHandler`.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); `validateProgram` (Joi), `normalizeSchedule`, `normalizeSlots`, `normalizePracticeDate`, `assertSellable`, `assertRubricsAttachable`, `practiceProgramDTO` (kiểm tra viết inline / helper, thể hiện bằng guard `Invalid input`; guard 400 gộp kiểm tra Joi, điều kiện mở bán và rubric vì cùng mã 400); `programFormError` ở FE; luồng phụ chép quy trình từ tin khác `POST /api/company/jobs/:id/practice-program/copy` (`copyPracticeProgram`) và đọc quy trình `GET .../practice-program` (`getPracticeProgram`).

**Lệch với mô tả use case / SDD 3.29:** code không còn bắt buộc "đã khai báo lịch" khi bật bán (`assertSellable` chỉ kiểm job `draft`/`published`, giá > 0, ≥ 1 vòng; `hasDeclaredSchedule` chỉ dùng để trả cờ `hasSchedule`). Trang `CompanyPracticeProgram` không có ô nhập lịch rảnh (chú thích trong file: "Lịch không khai báo ở đây: HR xếp giờ từng vòng"); FE chỉ gửi lại nguyên `availableSlots` / `blockedDates` / `recurringSchedule` đã tải về. Lịch rảnh trong `practiceProgram` không được đọc ở bước xếp lịch (xem 3.29.4).

**[ĐỀ XUẤT]:** không có.

### 3.29.2 Start Practice Package — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | JobDetail | submit(e) | Y | frontend/src/app/components/practice/JobPracticePanel.jsx:44 (`BuyPracticeDialog`, hộp thoại mua gói trong trang `JobDetail` qua `JobPracticePanel`, pages/jobs/JobDetail.jsx:600) |
| 2 | JobsRouter | POST /api/jobs/:id/practice(body) | Y | backend/src/routes/jobs.js:52 |
| 3 | CompanyPracticeService | purchaseCompanyPractice(userId, jobId, body) | Y | backend/src/services/companyPracticeService.js:124 |
| 4 | PublicJobsService | findPublicJob(jobId) | Y | backend/src/services/publicJobsService.js:164 (gọi ở companyPracticeService.js:133) |
| 6 | CVDocument | findOne({ _id: cvId, userId }) | Y | backend/src/services/companyPracticeService.js:138 |
| 8 | CompanyPractice | exists({ candidateId, jobPostId, status }) | Y | backend/src/services/companyPracticeService.js:144 |
| 10.2 | CompanyPractice | create([{ ..., status: "pending_payment" }]) | Y | backend/src/services/companyPracticeService.js:168 |
| 12.2 | CompanyPracticeRound | insertMany([{ ..., status: "locked" }]) | Y | backend/src/services/companyPracticeService.js:184 |
| 16.2 | Checkout | handlePay({ silent }) | Y | frontend/src/app/pages/booking/Checkout.jsx:1486 (nhánh gói luyện :1532–1552; tự chạy sau khi ứng viên bấm xác nhận đơn, :1987) |
| 17.2 | CompanyPracticesRouter | POST /api/company-practices/:id/checkout() | Y | backend/src/routes/companyPractices.js:57 |
| 18.2 | CompanyPracticePaymentService | checkoutCompanyPractice(userId, practiceId) | Y | backend/src/services/companyPracticePaymentService.js:69 |
| 19.2 | PaymentsService | recordTransferPending({ ... }) | Y | backend/src/services/paymentsService.js:347 (gọi ở companyPracticePaymentService.js:127) |

Message trả về (5, 7, 9, 10.1–12.1, 11.2, 13.2–15.2, 20.2–23.2) không gọi hàm nên không liệt kê. Sơ đồ có 25 message.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| JobsRouter | +jobsRouter: Router | backend/src/routes/jobs.js:20 |
| CompanyPracticesRouter | +companyPracticesRouter: Router | backend/src/routes/companyPractices.js:19 |
| CompanyPracticesRouter | -payments: CompanyPracticePaymentService | backend/src/routes/companyPractices.js:15 |
| CompanyPracticeService | -DUPLICATE_MESSAGE: String | backend/src/services/companyPracticeService.js:116 (dùng ở :145, :209) |
| CompanyPracticeService | -CVDocument: Model&lt;CVDocument&gt; | backend/src/services/companyPracticeService.js:22 |
| CompanyPracticeService | -CompanyPractice: Model&lt;CompanyPractice&gt; | backend/src/services/companyPracticeService.js:19 |
| CompanyPracticeService | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/companyPracticeService.js:21 |
| PublicJobsService | -COMPANY_PUBLIC_FIELDS: String | backend/src/services/publicJobsService.js:20 (dùng ở :168) |
| PublicJobsService | -JobPost: Model&lt;JobPost&gt; | backend/src/services/publicJobsService.js:11 |
| PublicJobsService | -Company: Model&lt;Company&gt; | backend/src/services/publicJobsService.js:12 |
| CompanyPracticePaymentService | +COMPANY_PRACTICE_PAYMENT_TYPE: String = "company_practice" | backend/src/services/companyPracticePaymentService.js:28 (dùng ở :129) |
| CompanyPracticePaymentService | -PAID_STATUSES: Array&lt;String&gt; | backend/src/services/companyPracticePaymentService.js:29 (dùng ở :71) |
| CompanyPracticePaymentService | -CompanyPractice: Model&lt;CompanyPractice&gt; | backend/src/services/companyPracticePaymentService.js:15 |
| CompanyPracticePaymentService | -Payment: Model&lt;Payment&gt; | backend/src/services/companyPracticePaymentService.js:17 |
| PaymentsService | -Payment: Model&lt;Payment&gt; | backend/src/services/paymentsService.js:4 |

Route gọi thẳng service (không có controller). Sau `201 Created`, `BuyPracticeDialog` điều hướng sang `/checkout?type=company_practice&practiceId=...`; trang `Checkout` gọi `handlePay` khi ứng viên xác nhận đơn.

**Đã lược bỏ:** `authJwt`, `requireRole("customer")`, `requireVerifiedEmail`, `mutationLimit`, `asyncHandler` (middleware); `isPracticeOnSale`, `assertId` (kiểm tra inline, thể hiện bằng guard 400); `Company.findById(...).select("practiceFeeRate")` và `planLearningPathMoney` (đọc phí, chia tiền từng vòng — phụ trợ tính `shareAmount` / `platformFee`); `runInTransaction`, `CompanyPractice.deleteOne` khi không có transaction, bắt lỗi `11000` → 409; `notifyCompanyPractice("purchased")` (thông báo); `candidatePracticeDTO`. Trong `checkoutCompanyPractice`: `loadPracticeForCandidate` (đọc lại gói), `Payment.findOne` (dùng lại mã còn hạn), `expireCompanyPracticeTransferIfNeeded`, `generatePiOrderRef` + `CompanyPractice.updateOne({ paymentRef })` (compare-and-set mã PI), `practiceView` — gộp trong message "ghi nhận chờ chuyển khoản" (`recordTransferPending`) theo yêu cầu; các nhánh 409 của checkout (gói đã thanh toán / không ở `pending_payment` / giao dịch đang đối soát). Bước "xem quy trình" (`GET /api/jobs/:id`, `getPublicJob` trả `practice.roundCount`, `price`) và bước báo đã chuyển khoản (`PATCH /:id/submit-transfer`) không vẽ.

**Lệch với mô tả use case:** "mua / bắt đầu gói" là hai request riêng: `POST /api/jobs/:id/practice` (tạo `CompanyPractice` `pending_payment` + các vòng `locked`) rồi `POST /api/company-practices/:id/checkout` (sinh mã PI, Payment `company_practice` pending). Gói chỉ `active` (vòng 1 `open`) khi SePay webhook hoặc Admin xác nhận tiền (`confirmCompanyPracticeTransfer`), không thuộc luồng này. Để giữ ≤ 26 message, các nhánh lỗi 400 / 404 / 409 của `purchaseCompanyPractice` gộp thành 1 guard đặt sau 3 truy vấn; trong code, kiểm tra "chưa đồng ý / chưa chọn CV" (400) chạy trước khi đọc DB, các kiểm tra còn lại chạy ngay sau truy vấn tương ứng.

**[ĐỀ XUẤT]:** không có.

### 3.29.4 Schedule Practice Round — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyPracticeDetail | submit(e) | Y | frontend/src/app/pages/company/CompanyPractices.jsx:47 (`ScheduleForm`, form xếp lịch trong trang `CompanyPracticeDetail`, :298) |
| 2 | CompanyRouter | POST /api/company/practices/:id/rounds/:rid/schedule(body) | Y | backend/src/routes/company.js:75 |
| 3 | CompanyPracticeRoundsService | proposeRoundSchedule(companyId, userId, practiceId, roundId, body) | Y | backend/src/services/companyPracticeRoundsService.js:77 |
| 4 | CompanyPracticeRound | exists({ _id: { $ne }, jobPostId, date, timeSlot, status }) | Y | backend/src/services/companyPracticeRoundsService.js:94 |
| 6 | BookingConflictService | findCandidateBookingConflict(candidateId, { date, timeSlot, durationMinutes, excludeRoundId }) | Y | backend/src/services/bookingConflictService.js:42 (gọi ở companyPracticeRoundsService.js:98) |
| 8.2 | CompanyPracticeRound | findOneAndUpdate({ _id, status }, { $set: { status: "proposed", ... } }) | Y | backend/src/services/companyPracticeRoundsService.js:105 |
| 10.2 | CompanyPracticeRoundEvents | logRoundEvent(roundId, { type: "proposed", ... }) | Y | backend/src/services/companyPracticeRoundEvents.js:45 (gọi ở companyPracticeRoundsService.js:116; `type` là `rescheduled` khi đổi lịch) |
| 14.2 | PracticeDetail | send(accept = true) | Y | frontend/src/app/pages/practice/PracticeDetail.jsx:30 (`RoundResponse` trong trang `PracticeDetail`, :274) |
| 15.2 | CompanyPracticesRouter | POST /api/company-practices/:id/rounds/:rid/respond(body) | Y | backend/src/routes/companyPractices.js:73 |
| 16.2 | CompanyPracticeRoundsService | respondRoundSchedule(userId, practiceId, roundId, body) | Y | backend/src/services/companyPracticeRoundsService.js:128 |
| 17.2 | BookingConflictService | findCandidateBookingConflict(userId, { date, timeSlot, durationMinutes, excludeRoundId }) | Y | backend/src/services/bookingConflictService.js:42 (gọi ở companyPracticeRoundsService.js:138) |
| 19.2 | CompanyPracticeRound | findOneAndUpdate({ _id, status: "proposed", date, timeSlot }, { $set: { status: "scheduled", ... } }) | Y | backend/src/services/companyPracticeRoundsService.js:144 |
| 21.2 | CompanyPracticeRoundEvents | logRoundEvent(roundId, { type: "confirmed", ... }) | Y | backend/src/services/companyPracticeRoundEvents.js:45 (gọi ở companyPracticeRoundsService.js:154) |

Message trả về (5, 7, 8.1–10.1, 9.2, 11.2–13.2, 18.2, 20.2, 22.2–24.2) không gọi hàm nên không liệt kê. Sơ đồ có 26 message.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CompanyRouter | +companyRouter: Router | backend/src/routes/company.js:20 |
| CompanyRouter | -practiceRounds: CompanyPracticeRoundsService | backend/src/routes/company.js:15 |
| CompanyPracticesRouter | +companyPracticesRouter: Router | backend/src/routes/companyPractices.js:19 |
| CompanyPracticesRouter | -rounds: CompanyPracticeRoundsService | backend/src/routes/companyPractices.js:16 |
| CompanyPracticeRoundsService | +PRACTICE_MIN_LEAD_MINUTES: Number = 60 | backend/src/services/companyPracticeRoundsService.js:36 (dùng ở :88) |
| CompanyPracticeRoundsService | -DATE_RE: RegExp | backend/src/services/companyPracticeRoundsService.js:69 (dùng ở :86) |
| CompanyPracticeRoundsService | -TIME_RE: RegExp | backend/src/services/companyPracticeRoundsService.js:70 (dùng ở :87) |
| CompanyPracticeRoundsService | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/companyPracticeRoundsService.js:24 |
| BookingConflictService | -ACTIVE_BOOKING_STATUSES: Array&lt;String&gt; | backend/src/services/bookingConflictService.js:23 (dùng ở :47) |
| BookingConflictService | -Booking: Model&lt;Booking&gt; | backend/src/services/bookingConflictService.js:17 |
| BookingConflictService | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/bookingConflictService.js:18 |
| CompanyPracticeRoundEvents | +ROUND_EVENT_LIMIT: Number = 300 | backend/src/services/companyPracticeRoundEvents.js:13 (dùng ở :57) |
| CompanyPracticeRoundEvents | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/companyPracticeRoundEvents.js:9 |

Route gọi thẳng service (không có controller). `findCandidateBookingConflict` xét cả Booking đang hoạt động lẫn vòng luyện `proposed` / `scheduled` của ứng viên, bỏ chính vòng đang xếp qua `excludeRoundId`. `logRoundEvent` ghi `$push` vào `CompanyPracticeRound.events` (lịch sử dùng khi tranh chấp), vẽ một message theo quy ước.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `requireRole("customer")`, `mutationLimit`, `asyncHandler` (middleware); `assertId`, `cleanText`, `isBookingSlotInFuture` (kiểm tra inline, thể hiện bằng guard). Bước tải gói / vòng gộp vào message gọi service (không mang nghĩa nghiệp vụ riêng): phía HR `loadRoundForCompany` (`CompanyPractice.findOne({ _id, companyId })` :62, `CompanyPracticeRound.findOne` :64), phía ứng viên `loadRoundForCandidate` → `loadPracticeForCandidate` (`CompanyPractice.findOne({ _id, candidateId })`, `CompanyPracticeRound.findOne` :54); vì vậy bỏ lifeline / class `CompanyPractice` và `CompanyPracticeRound.findOne`. Phía HR: nhánh 404 không tìm thấy gói / vòng; guard lỗi gộp 400 (ngày giờ sai định dạng, cách hiện tại < 60 phút) và 409 (gói chưa `active`, vòng không ở `open`/`proposed`, giờ ứng viên đã từ chối trong `declines`, giờ đã xếp cho ứng viên khác cùng tin, ứng viên trùng lịch) thành 1 alt đặt sau 2 truy vấn — trong code kiểm tra trạng thái (409) và định dạng / thời gian (400) chạy trước `exists` và `findCandidateBookingConflict`. Phía ứng viên: mọi nhánh 409 (trùng lịch với `candidateConflictMessage`, gói không còn hoạt động, vòng không có lịch chờ xác nhận, đã quá giờ hẹn, unique index `11000` khi giờ vừa được chốt cho ứng viên khác, lịch vừa bị đổi); `actorNameOf`; `notifyCompanyPractice("proposed" | "confirmed")` (thông báo + email); `roundDTO`. Nhánh ứng viên báo không tham gia (`{ accept: false, reason }` → vòng về `open`, `$push declines`, `logRoundEvent("declined")`) và việc xử lý lịch chưa trả lời khi tới giờ (`expireUnansweredProposals`, companyPracticeRoundsService.js:182, chạy trong `bookingStaleSweepJob`: lịch gửi trước ≥ 24h thì vòng `done` + `not_passed`, không hoàn tiền; gửi sát giờ hơn thì vòng về `open` chờ HR xếp lại, A-04, `proposalForfeitsIfUnanswered` trong utils/practiceProposal.js) không vẽ.

**Lệch với mô tả use case:** code không kiểm tra lịch rảnh của công ty. HR tự chọn giờ bất kỳ (`proposeRoundSchedule`, chú thích file: "Giờ do công ty tự sắp, không theo khung giờ khai báo"), chỉ cần cách hiện tại ≥ 60 phút (`PRACTICE_MIN_LEAD_MINUTES`). `utils/availability.js` với `openWhenUndeclared: false` không còn được gọi ở luồng gói luyện (chỉ `bookingsService.js:446` dùng, với `openWhenUndeclared: true`). Luồng xếp lịch là HR đề xuất → ứng viên xác nhận (đề xuất (av), 03/12/2026), không phải ứng viên tự chọn giờ; không tạo Booking (quyết định F1).

**[ĐỀ XUẤT]:** không có.

### 3.29.6 Record Round Outcome — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | CompanyPracticeDetail | submit(e) | Y | frontend/src/app/pages/company/CompanyPractices.jsx:150 (`OutcomeForm`, form chấm vòng trong trang `CompanyPracticeDetail`, :323) |
| 2 | CompanyRouter | PATCH /api/company/practices/:id/rounds/:rid/outcome(body) | Y | backend/src/routes/company.js:78 |
| 3 | CompanyPracticeOutcomeService | recordRoundOutcome(companyId, userId, practiceId, roundId, body) | Y | backend/src/services/companyPracticeOutcomeService.js:229 |
| 4 | CompanyPractice | findOne({ _id: practiceId, companyId }) | Y | backend/src/services/companyPracticeOutcomeService.js:46 (trong `loadCompanyPractice`) |
| 6 | CompanyPracticeRound | findOne({ _id: roundId, practiceId }) | Y | backend/src/services/companyPracticeOutcomeService.js:54 (trong `loadCompanyRound`) |
| 8.2 | CompanyPracticeRound | findOneAndUpdate({ _id, status: "scheduled" }, { $set: { status: "done", ... } }) | Y | backend/src/services/companyPracticeOutcomeService.js:249 |
| 10.2 | CompanyPracticeRoundEvents | logRoundEvent(roundId, { type: "outcome_recorded", ... }) | Y | backend/src/services/companyPracticeRoundEvents.js:45 (gọi ở companyPracticeOutcomeService.js:255) |
| 12.2 | CompanyPracticeEarningsService | tryCreditCompanyForRound(roundId) | Y | backend/src/services/companyPracticeEarningsService.js:34 (gọi trong `afterRoundDone`, companyPracticeOutcomeService.js:213) |
| 13.2 | Company | updateOne({ _id: companyId }, { $inc: { finance.clearingBalance, finance.totalEarned } }) | Y | backend/src/services/companyPracticeEarningsService.js:57 |
| 16.2 | CompanyPracticeRound | findOneAndUpdate({ practiceId, order + 1, status: "locked" }, { $set: { status: "open" } }) | Y | backend/src/services/companyPracticeOutcomeService.js:215 (trong `afterRoundDone`) |
| 18.2 | CompanyPractice | updateOne({ _id, status: "active" }, { $set: { status: "completed" } }) | Y | backend/src/services/companyPracticeOutcomeService.js:223 (trong `afterRoundDone`) |

Message trả về (5, 7, 8.1–10.1, 9.2, 11.2, 14.2–15.2, 17.2, 19.2–22.2) không gọi hàm nên không liệt kê. Sơ đồ có 26 message.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| CompanyRouter | +companyRouter: Router | backend/src/routes/company.js:20 |
| CompanyRouter | -practiceOutcome: CompanyPracticeOutcomeService | backend/src/routes/company.js:16 |
| CompanyPracticeOutcomeService | -CompanyPractice: Model&lt;CompanyPractice&gt; | backend/src/services/companyPracticeOutcomeService.js:17 |
| CompanyPracticeOutcomeService | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/companyPracticeOutcomeService.js:18 |
| CompanyPracticeOutcomeService | -CompanyRubric: Model&lt;CompanyRubric&gt; | backend/src/services/companyPracticeOutcomeService.js:19 (dùng ở :183 trong `validateRubricScores`) |
| CompanyPracticeRoundEvents | +ROUND_EVENT_LIMIT: Number = 300 | backend/src/services/companyPracticeRoundEvents.js:13 (dùng ở :57) |
| CompanyPracticeRoundEvents | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/companyPracticeRoundEvents.js:9 |
| CompanyPracticeEarningsService | +PRACTICE_EARNINGS_HOLD_DAYS: Number = 3 | backend/src/services/companyPracticeEarningsService.js:16 (dùng ở :19 trong `practiceClearAt`, gọi ở :43) |
| CompanyPracticeEarningsService | -Company: Model&lt;Company&gt; | backend/src/services/companyPracticeEarningsService.js:10 |
| CompanyPracticeEarningsService | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/companyPracticeEarningsService.js:11 |

Route gọi thẳng service (không có controller). Bước 12.2–19.2 nằm trong `afterRoundDone(practice, round)` (companyPracticeOutcomeService.js:210, cũng được dùng khi ghi ứng viên vắng và khi lịch hết hạn chưa trả lời mà đã báo trước ≥ 24h, `expireUnansweredProposals`); sơ đồ vẽ thẳng các bước bên trong, không vẽ lời gọi nội bộ này. Tiền ghi có vào `finance.clearingBalance` của công ty = `shareAmount − platformFee` của vòng (`companyNetFromRound`), sau `PRACTICE_EARNINGS_HOLD_DAYS` (3 ngày) job `releaseEligibleCompanyEarnings` mới chuyển sang `availableBalance`.

**Đã lược bỏ:** `authJwt`, `requireCompanyModerator`, `companyModeratorAuditLog`, `asyncHandler` (middleware); `assertId`, `isBookingAtOrPastStart`, `cleanText`, `cleanList` (kiểm tra inline, thể hiện bằng guard; nhánh 404 không tìm thấy gói / vòng và 409 gói chưa `active` / vòng chưa `scheduled` / chưa tới giờ gộp thành 1 nhánh để giữ ≤ 26 message); `validateRubricScores` gồm `CompanyRubric.findById(round.rubricId)` (đọc tiêu chí để kiểm điểm chấm, gộp vào guard 400); trong `tryCreditCompanyForRound`: `CompanyPracticeRound.findById`, `CompanyPracticeRound.updateOne` đánh dấu `companyEarningsCreditedAt` / `earningsClearAt`, `runInTransaction`, nhánh `net ≤ 0`; `CompanyPracticeRound.countDocuments` (đếm vòng còn lại, thể hiện bằng guard opt "Vòng cuối"); `scheduleCompetencyRecompute` (gộp lại hồ sơ năng lực ứng viên, chạy nền); `actorNameOf`; `notifyCompanyPractice("result")` (thông báo ứng viên); `getCompanyPractice` (đọc lại gói + ứng viên + CV để trả response).

**Lệch với mô tả use case:** "vắng" không đi qua endpoint này. Ghi vắng là request riêng `POST /api/company/practices/:id/rounds/:rid/no-show { party }` (`recordRoundNoShow`, companyPracticeOutcomeService.js:291): ứng viên vắng (sau 5 phút từ giờ bắt đầu, ứng viên chưa vào phòng) → vòng `done` + `not_passed`, vẫn ghi có công ty qua `afterRoundDone`; công ty vắng → vòng về `open` (`reopenRoundAsCompanyNoShow`), không ghi có. Endpoint `outcome` chỉ nhận `passed` / `not_passed`. Ghi có tiền cho công ty có nằm trong luồng (đồng bộ, ngay khi vòng `done`).

**[ĐỀ XUẤT]:** không có.

### 3.30.1 Book Mentor — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | Checkout | handlePay() | Y | frontend/src/app/pages/booking/Checkout.jsx:1486 (mỗi slot gọi `createBooking` ở dòng 1746) |
| 2 | BookingsRouter | POST /api/bookings(body) | Y | backend/src/routes/bookings.js:12 |
| 3 | BookingsController | create(req, res) | Y | backend/src/controllers/bookingsController.js:33 |
| 4 | BookingsService | createBooking(userId, body) | Y | backend/src/services/bookingsService.js:559 |
| 5 | Mentor | findOne({ $or: [{ publicId }, { _id }] }) | Y | backend/src/services/bookingsService.js:590 |
| 7 | BookingsService | mentorSlotClosedReason(mentor, date, timeSlot) | Y | backend/src/services/bookingsService.js:445 (gọi ở dòng 652) |
| 8 | Booking | findOne({ mentorId, date, timeSlot, status }) | Y | backend/src/services/bookingsService.js:721 |
| 10 | BookingConflictService | findCandidateBookingConflict(userId, { date, timeSlot, durationMinutes }) | Y | backend/src/services/bookingConflictService.js:42 (gọi ở bookingsService.js:813) |
| 12.2 | CouponService | reserveCouponUsage(couponId, userId, { referenceModel: "Booking", referenceId: bookingId, expiresAt }) | Y | backend/src/services/couponService.js:69 (gọi ở bookingsService.js:901) |
| 14.2 | Booking | create({ _id: bookingId, ... }) | Y | backend/src/services/bookingsService.js:936 |
| 16.2 | PaymentsService | recordTransferPending({ userId, type: "booking", ... }) | Y | backend/src/services/paymentsService.js:347 (gọi ở bookingsService.js:1093) |

Message trả về (6, 9, 11, 12.1–14.1, 13.2, 15.2, 17.2–20.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| BookingsRouter | +bookingsRouter: Router | backend/src/routes/bookings.js:9 |
| BookingsRouter | -BookingsController: BookingsController | backend/src/routes/bookings.js:7 |
| BookingsController | -bookingsService: BookingsService | backend/src/controllers/bookingsController.js:2 |
| BookingsService | -SESSION_TYPES: Set&lt;String&gt; | backend/src/services/bookingsService.js:482 (dùng ở :665) |
| BookingsService | -Booking: Model&lt;Booking&gt; | backend/src/services/bookingsService.js:9 |
| BookingsService | -Mentor: Model&lt;Mentor&gt; | backend/src/services/bookingsService.js:10 |
| BookingsService | -User: Model&lt;User&gt; | backend/src/services/bookingsService.js:13 (dùng ở :569, :600) |
| BookingConflictService | -ACTIVE_BOOKING_STATUSES: Array&lt;String&gt; | backend/src/services/bookingConflictService.js:23 (dùng ở :47) |
| BookingConflictService | -Booking: Model&lt;Booking&gt; | backend/src/services/bookingConflictService.js:17 (dùng ở :53) |
| BookingConflictService | -CompanyPracticeRound: Model&lt;CompanyPracticeRound&gt; | backend/src/services/bookingConflictService.js:18 (dùng ở :56) |
| CouponService | -Coupon: Model&lt;Coupon&gt; | backend/src/services/couponService.js:2 |
| CouponService | +COUPON_RESERVED_ERROR: String | backend/src/services/couponService.js:29 (dùng ở :97) |
| CouponService | +COUPON_USED_ERROR: String | backend/src/services/couponService.js:31 (dùng ở :97) |
| PaymentsService | -Payment: Model&lt;Payment&gt; | backend/src/services/paymentsService.js:4 |

**Đã lược bỏ:** `authJwt`, `requireVerifiedEmail`, `asyncHandler` (middleware); `User.findById` + `enforceExpiry` + `resolvePlanPerkDiscountRate` (đọc gói để tính ưu đãi 5%/10%), `User.findById` tài khoản mentor, `Mentor.updateOne` tự bật `available`; `normalizeBookingDate`, `parseBookingDateTime`, `isBookingSlotInFuture`, `resolveBookingPlatformFeeRate`, `validateCoupon` (tính giá và kiểm tra ngày giờ, ghi ở note và guard 400); nhánh `mentorshipRequestId` (`resolveRequestBooking`), nhánh credit đổi mentor (`validateRebookCreditApply`, chiếm credit bằng `Booking.updateOne` có điều kiện trước khi tạo, booking `paid` ngay); `releaseHolds` / `releaseCouponReservation` nhả mã giảm giá và credit khi `Booking.create` lỗi; các lệnh `Coupon.updateOne` / `Coupon.findById` bên trong `reserveCouponUsage`; nhánh 400 khi không giữ được mã (ghi bằng note ở message 13.2, không vẽ nhánh riêng để sơ đồ trong giới hạn số message); nhánh slot trùng là booking `pending` của chính ứng viên (cập nhật `paymentRef` / coupon, giữ chỗ mã mới bằng `reserveCouponUsage` ở dòng 770, rồi trả lại booking cũ) và nhánh booking trùng đã hết hạn CK (`expireBookingTransferIfNeeded`); kiểm tra `paymentRef` của người khác (`Booking.findOne`, 409) và tối đa 5 slot một đơn (`Booking.countDocuments`, 400); chặn booking có phí khi thiếu JaaS ở production (503). Truy vấn `Booking.find` + `CompanyPracticeRound.find` bên trong `findCandidateBookingConflict`. Guard 400 gộp các kiểm tra mentor tạm ngưng / chưa duyệt (chạy ngay sau message 5) với kiểm tra ngày giờ.

**Lệch so với tên gọi use case:** mã `PI…` do FE sinh và gửi lên làm `orderNum`; đặt nhiều slot là nhiều lần `POST /api/bookings` dùng chung một mã PI (SePay gộp thành `booking_group`). Booking tạo ở `pending` / `paymentStatus: "pending"`; mentor không cần xác nhận riêng, khi SePay hoặc admin xác nhận tiền thì booking chuyển `confirmed`. `_id` của booking sinh trước để giữ chỗ mã giảm giá cho đúng đơn này (`usedBy[].status = "reserved"`) trước khi tạo; mã chỉ chốt `used` khi thanh toán thành công, đơn hết hạn CK thì chỗ giữ tự nhả.

**[ĐỀ XUẤT]:** không có.

### 3.30.7 Complete Booking & Save Notes — đối chiếu message với code

| STT | Class | Phương thức | Có trong code? | Vị trí |
|:----|:------|:------------|:---------------|:-------|
| 1 | MentorMeetingDetail | handleCompleteSession() | Y | frontend/src/app/pages/mentor/MentorMeetingDetail.jsx:435 |
| 2 | BookingsRouter | PATCH /api/bookings/:id/complete() | Y | backend/src/routes/bookings.js:23 |
| 3 | BookingsController | completeForMentor(req, res) | Y | backend/src/controllers/bookingsController.js:57 |
| 4 | BookingsService | completeMentorBooking(mentorUserId, id) | Y | backend/src/services/bookingsService.js:1761 |
| 5 | Booking | findOne({ _id, mentorId }) | Y | backend/src/services/bookingsService.js:1767 |
| 7 | BookingsService | hasOpenNoShowDispute(bookingId) | Y | backend/src/services/bookingsService.js:2580 (gọi ở dòng 1807; bên trong `Report.countDocuments({ targetType: "booking", targetId, reason: "no_show", status: { $in: ["pending", "reviewing"] } })`, dòng 2582) |
| 8.2 | Booking | save() | Y | backend/src/services/bookingsService.js:1817 |
| 10.2 | MentorEarningsService | tryCreditMentorForCompletedBooking(bookingId) | Y | backend/src/services/mentorEarningsService.js:51 (gọi ở bookingsService.js:1821) |
| 11.2 | Mentor | updateOne({ _id }, { $inc: { "finance.clearingBalance", "finance.totalEarned" } }) | Y | backend/src/services/mentorEarningsService.js:83 |
| 15.2 | MentorSessionFeedback | handleSubmit() | Y | frontend/src/app/pages/mentor/MentorSessionFeedback.jsx:62 |
| 16.2 | BookingsRouter | PATCH /api/bookings/:id/notes(body) | Y | backend/src/routes/bookings.js:24 |
| 17.2 | BookingsController | updateNotesForMentor(req, res) | Y | backend/src/controllers/bookingsController.js:113 |
| 18.2 | BookingsService | updateMentorNotes(mentorUserId, id, body) | Y | backend/src/services/bookingsService.js:2085 |
| 19.2 | Booking | save() | Y | backend/src/services/bookingsService.js:2098 |

Message trả về (6, 8.1–10.1, 9.2, 12.2–14.2, 20.2–22.2) không gọi hàm nên không liệt kê.

**Thuộc tính của Router / Controller / Service / External** (biến cấp module có thật mà luồng dùng):

| Class | Thuộc tính | Vị trí |
|:------|:-----------|:-------|
| BookingsRouter | +bookingsRouter: Router | backend/src/routes/bookings.js:9 |
| BookingsRouter | -BookingsController: BookingsController | backend/src/routes/bookings.js:7 |
| BookingsController | -bookingsService: BookingsService | backend/src/controllers/bookingsController.js:2 |
| BookingsService | -OPEN_REPORT_STATUSES: Array&lt;String&gt; | backend/src/services/bookingsService.js:2577 (dùng ở :2586 trong `hasOpenNoShowDispute`) |
| BookingsService | -Booking: Model&lt;Booking&gt; | backend/src/services/bookingsService.js:9 |
| BookingsService | -Mentor: Model&lt;Mentor&gt; | backend/src/services/bookingsService.js:10 (dùng ở :1349 trong `getMentorByUserId`, gọi ở :1763, :2087) |
| BookingsService | -Report: Model&lt;Report&gt; | backend/src/services/bookingsService.js:15 (dùng ở :2582 trong `hasOpenNoShowDispute`) |
| MentorEarningsService | +EARNINGS_HOLD_DAYS: Number = 7 | backend/src/services/mentorEarningsService.js:10 (dùng ở :11 trong `clearAt`, gọi ở :79) |
| MentorEarningsService | -Booking: Model&lt;Booking&gt; | backend/src/services/mentorEarningsService.js:2 (dùng ở :53, :72) |
| MentorEarningsService | -Mentor: Model&lt;Mentor&gt; | backend/src/services/mentorEarningsService.js:5 |

**Đã lược bỏ:** `authJwt`, `requireMentor`, `asyncHandler` (middleware); `getMentorByUserId` (`Mentor.findOne({ userId })`, lấy hồ sơ mentor để kiểm quyền sở hữu, 404 nếu không có); nhánh 404 "Không tìm thấy booking" sau message 5 (bỏ để sơ đồ trong giới hạn 26 message sau khi thêm kiểm tra tranh chấp vắng mặt; message 6 vẫn ghi `booking | null`); `isBookingAtOrPastStart`, `parseBookingDateTime` (kiểm tra giờ, thể hiện bằng guard 400); `Report.countDocuments` bên trong `hasOpenNoShowDispute` (ghi ở cột Vị trí message 7); `promoteSessionCaptureToKnowledge` (chuyển nháp ghi chú live thành `MentorKnowledge`); trong `tryCreditMentorForCompletedBooking`: `Booking.findById`, `mentorNetFromBooking` (mentorEarningsService.js:21, gọi ở dòng 61, tính net = `totalAmount − platformFee`, ghi bằng note cạnh message 11.2), `runInTransaction` và `Booking.updateOne` đánh dấu `mentorEarningsCreditedAt` / `earningsClearAt` (+7 ngày) / `earningsNetAmount` cùng transaction với message 11.2 (gộp vào guard `opt`); message trả về của `Mentor.updateOne` (kết quả không dùng); `notifyMentorBooking` báo thu nhập; `booking.populate`, `toPublicBooking`. Ở luồng ghi chú: kiểm tra `notes` rỗng (400), `Booking.findOne({ _id, mentorId })` (dòng 2094, 404), `notifyBookingOwner` và `sendMentorFeedbackEmail` gửi nhận xét cho học viên.

**Lệch so với tên gọi use case:** "hoàn thành" và "lưu ghi chú" là hai thao tác, hai trang, hai endpoint riêng (`/complete` trên trang chi tiết buổi, `/notes` trên trang phản hồi buổi); `PATCH /notes` không yêu cầu buổi đã `completed`. Thu nhập vào `clearingBalance` (chưa rút được), sau 7 ngày `earningsClearanceJob` mới chuyển sang `availableBalance`. Buổi chưa thanh toán (`paymentStatus` khác `paid`) vẫn hoàn thành được nhưng không ghi thu nhập. Học viên đã báo mentor vắng mặt mà mentor có check-in thì hệ thống mở `Report` `no_show` cho Admin (`processBookingNoShow` → `openNoShowDispute`); khi báo cáo còn `pending` / `reviewing`, mentor không đánh dấu hoàn thành được (409) và buổi cũng không tự hoàn thành (`maybeAutoCompleteStaleBooking`).

**[ĐỀ XUẤT]:** không có.
