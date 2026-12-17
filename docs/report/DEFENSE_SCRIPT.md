# Kịch bản bảo vệ capstone ProInterview (GFA26SE160)

## Checklist trước giờ demo

| # | Việc | Lệnh / thao tác | Kiểm đạt khi |
|:--|:-----|:----------------|:-------------|
| 1 | Seed dữ liệu demo lên production | Từ máy cá nhân (`NODE_ENV` khác `production`, `_devOnlyGuard.js` chặn nếu là production): `$env:TARGET_MONGO_URI="<URI production>"; npm run seed:demo-staging; Remove-Item Env:TARGET_MONGO_URI` trong `backend/` | Log kết thúc `Hoàn tất`; chạy lại không tạo bản trùng |
| 2 | Seed khóa học cho Tour nhanh | Cùng cách đặt `TARGET_MONGO_URI`: `npm run seed:samples` | `/courses` có khóa của `mentor.frontend@dev.local` và các mentor mẫu khác (mật khẩu `Dev123456`) |
| 3 | Đánh thức backend Render (gói free, ngủ sau 15 phút) | Mở `https://prointerview-backend.onrender.com/api/health`; lặp lại 5 phút trước giờ demo | Trả `success: true`, MongoDB `connected` |
| 4 | Làm nóng video avatar: 3 câu baseline (phỏng vấn thử) và câu ngân hàng đã duyệt (phỏng vấn theo kịch bản, IV-19) | `npm run warmup:baseline-videos`, rồi `npm run warmup:interview-videos:dry` để đếm và `npm run warmup:interview-videos` (đặt `TARGET_MONGO_URI` và biến Redis/Cloudinary/D-ID của production) | Log baseline báo đủ 3 câu × 2 giới tính có link Cloudinary; chạy lại bản `:dry` của `interview-videos` báo 0 video cần render |
| 5 | Làm nóng video câu doanh nghiệp đã duyệt | `npm run warmup:company-videos:dry` để đếm, rồi `npm run warmup:company-videos` | Số câu cần render về 0 khi chạy lại bản `:dry` |
| 6 | Kiểm service Python CV/JD | Mở `<CV_ANALYZER_URL>/health` | Trả 200. Nếu lỗi: `/api/cv/analyze*` trả 503, bỏ phần best-fit ở B3 |
| 7 | Kiểm JaaS | Mở phòng một buổi bất kỳ (ví dụ vòng luyện seed `QA: seed buổi 08:00–09:00`); xem domain phòng là `8x8.vc` | Nếu thấy `meet.jit.si` thì thiếu `JAAS_*` trên Render: phòng bị cắt sau ~5 phút, không vào phòng khi demo |
| 8 | Kiểm tài khoản Admin | Seed **không** tạo admin. Đăng nhập tài khoản admin production hiện có | Vào được `/admin` |
| 9 | Nâng gói Pro cho ứng viên | Admin `/admin/users` → mở `candidate.demo@prointerview.vn` → đổi gói Pro | Navbar ứng viên có nhãn Pro (buổi Pro có 7 + 1 câu và câu đào sâu, IV-15) |
| 10 | Mở sẵn cửa sổ | Mỗi vai trò một Chrome profile, đã đăng nhập: C, HR-F, HR-V, PM, MT, Admin | Không phải gõ mật khẩu khi demo (sai nhiều lần bị `lockUntil`) |
| 11 | Mở sẵn video dự phòng | Quay sẵn B3 (phòng phỏng vấn có avatar nói) và B8 (vào phòng vòng luyện) | File mở được offline |
| 12 | Thiết bị | Micro, camera, tắt thông báo, zoom trình duyệt 110 – 125% | |

Tài khoản (mật khẩu seed `Password123!`):

| Ký hiệu | Vai trò | Email |
|:--------|:--------|:------|
| C | Candidate | `candidate.demo@prointerview.vn` |
| HR-F / HR-V / HR-L | Company Moderator (FPT Software / VNG / Lumen Tech) | `hr.fpt@…`, `hr.vng@…`, `hr.lumen@prointerview.vn` |
| MT | Mentor | `mentor.tu@prointerview.vn` (dự phòng `mentor.minh@…`, `mentor.hang@…`) |
| PM | Platform Moderator | `moderator@dev.local` |
| Admin | Admin | tài khoản admin production có sẵn |

---

## Bước 2: Kiểm kê chức năng

"Demo được" nghĩa là có route, màn hình, dữ liệu seed và có bước trong kịch bản này. **QA-06 (kiểm thử thủ công 7 bước) chưa chạy**, nên chưa chức năng nào được xác nhận bằng biên bản kiểm thử trên môi trường thật.

| Mã | Chức năng | Actor | Route API chính | Màn hình | TK | Trạng thái | Ghi chú |
|:--|:--|:--|:--|:--|:--|:--|:--|
| C-01 | Đăng ký, đăng nhập | Candidate | `/api/auth/register, login, google, refresh` | `/login`, `/register`, `/verify-email` | C | Demo được | Không có bước riêng; đăng nhập thấy ở đầu demo |
| C-02 | Hồ sơ ứng viên | Candidate | `/api/profile/me`, `/me/competencies`, `/api/cvs` | `/profile`, `/cvs` | C | Demo được (B3) | "Verified" trong REQUIREMENTS vẫn CẦN CHỐT; code theo quyết định PR-06 |
| C-03 | Phỏng vấn AI | Candidate | `/api/interviews/roles`, `/sessions/plan-preview`, `/sessions`, `/:id/complete` | `/interview/room`, `/interview/feedback` | C | Demo được (B3) | Câu theo kịch bản đã duyệt; câu đào sâu chỉ ở gói Pro (IV-15); điểm chỉ hiện sau khi Platform Moderator chốt (IV-12) |
| C-04 | So CV với JD, sửa CV | Candidate | `/api/cv/analyze*`, `/api/cv/best-fit`, `/api/cvs/:id/export-pdf` | `/cv-analysis/best-fit`, `/cvs/:id/edit` | C | Demo được (B3) | Cần service Python |
| C-05 | Xem job, ứng tuyển | Candidate | `/api/jobs`, `/:id/gap`, `/:id/apply` | `/jobs/:id`, `/my-applications` | C | Demo được (B3, B6) | |
| C-06 | Yêu cầu mentor | Candidate | `/api/mentorship-requests`, `/:id/accept-assessment` | `/mentor-requests` | C | Demo được (B4, dữ liệu seed) | |
| C-07 | Lộ trình học | Candidate | `/api/learning-paths/:id/accept`, `/checkout` | `/learning-paths/:id` | C | Demo được (B4, B5) | |
| C-08 | Khóa học | Candidate | `/api/courses/:id/enroll`, `/api/enrollments`, `/api/cart` | `/courses/:id`, `/courses/:id/learn` | C | Tour nhanh | Cần `seed:samples` |
| C-09 | Tiến độ, gợi ý | Candidate | `/api/interviews/sessions`, `/api/recommendations/me` | `/dashboard` | C | Demo được (B3) | |
| C-10 | Đánh giá, báo cáo | Candidate | `/api/reviews`, `/api/reports` | nút "Báo sai" trên feedback | C | Demo được (B7) | |
| C-11 | Luyện quy trình công ty | Candidate | `/api/jobs/:id/practice`, `/api/company-practices/*` | `/company-practices/:id` | C | Demo được (B8) | Vào phòng phụ thuộc JaaS |
| M-01 | Khung giờ, giá | Mentor | `/api/mentors/me/availability`, `/api/mentor/request-price-change` | `/mentor/schedule` | MT | Có code, ngoài kịch bản | Có từ trước capstone |
| M-02 | Đánh giá ứng viên | Mentor | `/api/mentorship-requests/:id/offers`, `accept-assessment` | `/mentor/requests` | MT | **Một phần** | Tạo được buổi 0đ. Chưa có form và trường lưu điểm đầu vào buổi 0đ (đề xuất b của LP-13) |
| M-03 | Soạn lộ trình | Mentor | `/api/learning-paths` (nháp, `propose`) | `/mentor/learning-paths/:id/edit` | MT | Demo được (B4) | |
| M-04 | Kết quả buổi, học lại | Mentor | ghi `outcome` buổi lộ trình | `/mentor/session-feedback/:id` | MT | Demo được (B5, dữ liệu seed) | |
| M-05 | Tạo khóa học | Mentor | `/api/courses`, `PUT /:id` | `/mentor/courses/:id/edit` | mentor mẫu | Tour nhanh | |
| M-06 | Thu nhập, rút tiền | Mentor | `/api/mentor/finance`, `/payout` | `/mentor/finance` | MT | Demo được (B5) | |
| A-01 | User, mentor | Admin | `/api/admin/mentors/:id/status`, `/users/:id/status` | `/admin/users`, `/admin/mentors/pending` | Admin | Tour nhanh | |
| A-02 | Công ty, lời mời | Admin | `/api/admin/companies`, `/api/company-invites` | `/admin/companies` | Admin | Demo được (B1) | Gửi lời mời cần email thật, không làm live |
| A-03 | Đánh giá, báo cáo | Admin | `/api/admin/reviews/:id/visibility`, `/reports` | `/admin/reviews`, `/admin/support` | Admin | Tour nhanh | |
| A-04 | Đối soát, hoàn tiền | Admin | `/webhook/sepay`, `confirm-*-transfer`, `confirm-*-refund`, `/payouts/:id/approve` | `/admin/finance/operations` | Admin | Demo được (B8), **một phần** | Không có luồng "dispute" riêng |
| A-05 | Tài chính nền tảng | Admin | `/api/admin/analytics/revenue` | `/admin/analytics` | Admin | Tour nhanh | |
| A-06 | Thanh toán gói luyện | Admin | `/api/admin/company-practices/*`, `confirm-company-practice-*` | `/admin/company-practices` | Admin | Demo được (B8) | |
| PM-01 | Ngân hàng câu, duyệt tầng hai | Platform Moderator | `/api/moderator/company-questions/*`, `/questions/*` | `/moderator/company-questions` | PM | Demo được (B2) | |
| PM-02 | Duyệt rubric | Platform Moderator | `/api/moderator/rubrics/*` | `/moderator/rubrics` | PM | Demo được (B2, chỉ xem) | |
| PM-03 | Hàng đợi kiểm định | Platform Moderator | `/api/moderator/queue/*` | `/moderator/queue` | PM | Demo được (B7) | |
| PM-04 | Duyệt cải tiến AI | Platform Moderator | `/api/moderator/ai-improvements/*` | `/moderator/ai-improvements` | PM | Demo được (B7), có rủi ro | Đề xuất chỉ có sau khi miner chạy |
| PM-05 | Duyệt khóa, ẩn job | Platform Moderator | `/api/moderator/courses/*`, báo cáo job | `/moderator/courses`, `/moderator/job-reports` | PM | Tour nhanh | `seed:samples` tạo khóa đã `published`, hàng chờ duyệt có thể trống |
| PM-06 | Quality Dashboard | Platform Moderator | `/api/moderator/quality/stats` | `/moderator/quality` | PM | Demo được (B7 dự phòng) | |
| CM-01 | Câu hỏi doanh nghiệp | Company Moderator | `/api/company/questions/*` | `/company/questions` | HR-F | Demo được (B2) | |
| CM-02 | Rubric công ty | Company Moderator | `/api/company/rubrics` | `/company/rubrics` | HR-F | Demo được (B2) | |
| CM-03 | Tin tuyển dụng | Company Moderator | `/api/company/jobs` | `/company/jobs` | HR-F | Demo được (B2, chỉ xem) | |
| CM-04 | Xem đơn | Company Moderator | `/api/company/applications` | `/company/applications/:id` | HR-F | Demo được (B6) | |
| CM-05 | Quy trình luyện | Company Moderator | `PUT /api/company/jobs/:id/practice-program` | `/company/jobs/:id/practice` | HR-F | Demo được (B8, chỉ xem) | |
| CM-06 | Chấm vòng, thu nhập | Company Moderator | `/practices/:id/rounds/:rid/outcome`, `/guest-link`, `/practice-finance/payouts` | `/company/practices/:id`, `/company/practice-finance` | HR-F | Demo được (B8) | |
| AIS-01 | Sinh câu hỏi | AI | `/api/company/questions/generate` (câu nháp ngoài buổi), `POST /api/interviews/sessions` (chọn câu đã duyệt theo kịch bản, `interviewPlanService.js`), câu đào sâu (`interviewProbeService.js`) | phòng phỏng vấn, `/moderator/questions` | C, PM | Demo được (B3) | Trong buổi không có lời gọi LLM sinh câu; `generate-followup-questions` trả 410 từ IV-09 |
| AIS-02 | Chấm câu trả lời | AI | chấm nháp nền `runDraftEvaluation` sau `/complete`; chốt `/api/moderator/session-reviews/*` | `/moderator/session-reviews`, `/interview/feedback` | PM, C | Demo được (B3, buổi seed IV-16) | Kiểm trích dẫn chỉ có ở phần chấm rubric công ty |
| AIS-03 | Phân tích hành vi | AI | `/sessions/:id/analyze-face` | phòng phỏng vấn, feedback | C | Demo được (B3) | |
| AIS-04 | Avatar | AI | `/api/ai/interview/pregenerate`, `/api/ai/config` | phòng phỏng vấn | C | Demo được (D-ID) | Provider mặc định `did`; chuyển ElevenLabs chưa xong |
| AIS-05 | Kiểm CV, so CV–JD | AI | Python `/validate`, `/best-fit` | `/cvs`, best-fit | C | Demo được (B3) | |
| AIS-06 | Học từ kiểm định | AI | `aiImprovementMinerJob`, backtest | `/moderator/ai-improvements` | PM | Demo được (B7), có rủi ro | Tiêu chí "giảm lệch bao nhiêu mới duyệt" còn CẦN CHỐT |
| AIS-07 | Hồ sơ năng lực, gợi ý | AI | `recomputeCompetencyProfile`, `/api/recommendations/me` | `/profile`, `/dashboard` | C | Demo được (B3, B5) | |
| AIS-08 | Sàng lọc khóa, chi phí | AI | `coursePrescreenService`, `/api/admin/cost-dashboard` | `/moderator/courses`, bảng chi phí admin | PM, Admin | Tour nhanh | Cảnh báo Slack cần `SLACK_ALERT_WEBHOOK_URL` |
| NFR-01 | CV/JD ≤ 60 giây | | | | | **Chưa đo** | |
| NFR-02 | Avatar ≤ 130 giây | | | | | **Chưa đo** | |
| NFR-03 | Đối soát trong vài giây | | | | | **Chưa đo** | |
| NFR-04 | 100 người dùng đồng thời | | | | | **Chưa đo** | |
| NFR-05 | Không lưu video khuôn mặt | | | | | Có code | Chưa có test khẳng định "không lưu" |
| NFR-06 | Chia sẻ khi có đồng ý | | | | | Có code, có test | `applications.integration.test.js` |

**Chức năng bổ trợ có trong code (ngoài 43 chức năng):** gói Pro/Elite qua SePay, giỏ hàng và mã giảm giá, đặt lịch mentor thường và phòng Jitsi/JaaS, phỏng vấn thử (`/interview/trial`), thông báo có tùy chọn tắt theo vai trò, audit log admin, bảng chi phí AI và cảnh báo Sentry/Slack, các job nền (nhắc lịch, quét booking quá hạn, chuyển `clearingBalance` sang `availableBalance`, đánh `abandoned` buổi phỏng vấn quá 24 giờ, miner cải tiến AI), chế độ mock AI cho test tải (QA-01).

---

## Bước 3: Điểm mạnh kỹ thuật

Mỗi điểm: vấn đề → cách giải → code → test → cho hội đồng thấy ở đâu. Tên test là file trong `backend/src/integration/` trừ khi ghi khác. Kết quả chạy test xem mục "Số test" ở Bước 8.

### 1. Chấm AI có kiểm chứng

- **Vấn đề:** LLM chấm điểm có thể bịa bằng chứng, trả mức lạ, hoặc thiếu trường. Câu của doanh nghiệp cần chấm theo tiêu chí riêng mà không làm chậm phần chấm chung.
- **Cách giải:**
  - AI chỉ chấm **nháp**: sau khi buổi kết thúc, `runDraftEvaluation` chấm nền và ghi `aiDraftEvaluation`, chỉ Platform Moderator xem. Ứng viên, mentor, doanh nghiệp chỉ thấy `finalEvaluation` sau khi moderator chốt ở `/moderator/session-reviews` (IV-11, IV-12; đọc qua `visibleEvaluation`, `utils/sessionEvaluation.js:23`).
  - Phần chấm SHRM/DDI và phần chấm rubric công ty chạy song song bằng `Promise.all`. Rubric lỗi thì chỉ ghi log, không chặn phần đánh giá chính (`services/interviewEvaluationService.js:162`).
  - Với **chấm rubric công ty**: trích dẫn LLM trả về được chuẩn hóa rồi tìm lại trong transcript. Không tìm thấy thì bỏ trích dẫn. Câu lưu lại là đoạn chữ cắt từ transcript, không phải chữ LLM viết (`services/rubricScoringService.js:82`). Thiếu điểm một tiêu chí thì câu đó bị đánh `failed` (`:126`).
  - Mức SHRM lạ thì để trống, hiện "Chưa đủ dữ liệu", không gán mặc định "Tốt" (AI-13).
  - Đánh giá thiếu trường sau 1 lần thử lại thì tạo `ModerationItem` loại `evaluation_incomplete` cho Platform Moderator.
  - Khóa chấm hai lần cùng lúc bằng cập nhật có điều kiện `feedbackGeneratedAt: null` (trả 429).
- **Test:** `services/rubricScoringService.test.js` (trích dẫn thật, trích dẫn bịa, trích dẫn quá ngắn), `rubricScoring.integration.test.js`, `evaluationIncomplete.integration.test.js`.
- **Trong demo:** B3, trang feedback của buổi đã chốt: câu FPT có tên công ty, điểm từng tiêu chí và trích dẫn; câu không phải của doanh nghiệp không có điểm rubric.
- **Giới hạn tự nêu:** phần chấm SHRM/DDI **không** kiểm trích dẫn. Bộ chuẩn AI-01 chỉ có 2 người chấm (Bước 7, câu 2).

### 2. Vòng cải tiến AI có backtest và rollback an toàn

- **Vấn đề:** điểm do Platform Moderator chấm lại cần quay về cải thiện prompt, nhưng đổi prompt mà không đo thì có thể làm điểm tệ hơn, và không quay lui được.
- **Cách giải:**
  - `aiImprovementMinerJob` chạy mỗi ngày, gom `ModerationItem` đã xử lý theo nhóm. Nhóm đủ 5 lượt (`AI_IMPROVEMENT_MIN_EVIDENCE`, `services/aiImprovementMinerService.js:32`) thì tạo `AIImprovementProposal` và một `PromptVersion` chưa bật.
  - Backtest chấm bộ 20 câu chuẩn AI-01 và 10 câu cũ bằng bản trước và bản sau, lưu độ lệch MAE (`services/aiImprovementBacktestService.js`).
  - Platform Moderator duyệt thì bật version mới. Rollback chỉ chạy khi bản đang bật vẫn là bản của đề xuất; đã có bản khác bật sau thì trả 409 để không gỡ nhầm (`services/aiImprovementReviewService.js:150`).
  - Ví dụ neo ẩn danh từ rubric công ty: chỉ lấy công ty `active` đã đồng ý điều khoản (`rubricAnchorMinerService.js:113`) và cần ít nhất 3 công ty cùng năng lực (`MIN_ANCHOR_COMPANIES = 3`, `:31`).
  - Không sửa thẳng prompt trong code: loader đọc bản đang bật trong DB, `promptVersion` ghi trên từng buổi để Quality Dashboard so được theo version.
- **Test:** `aiImprovementMiner`, `aiImprovementBacktest`, `aiImprovementReview`, `promptVersion`, `promptVersionTx`, `rubricAnchorMiner`.
- **Trong demo:** B7, `/moderator/ai-improvements`: bằng chứng 5 lượt chấm lại, bảng trước/sau, nút rollback.

### 3. Duyệt hai tầng và cô lập dữ liệu giữa các công ty

- **Vấn đề:** câu hỏi do doanh nghiệp đưa vào sẽ được dùng cho mọi ứng viên nên cần một lớp kiểm của nền tảng. Nhiều công ty dùng chung collection nên phải chặn đọc chéo.
- **Cách giải:**
  - Câu doanh nghiệp: `draft` → (Company Moderator duyệt) `pending_platform_review` → (Platform Moderator) `approved` hoặc `rejected` có lý do bắt buộc (`models/QuestionBank.js:126`). Chỉ câu `approved`, thuộc job đang mở và nằm trong "câu áp dụng" của rubric đã duyệt mới được chèn vào phỏng vấn.
  - Rubric: `draft → pending_review → approved | rejected`, bản mới được duyệt thì bản cũ thành `archived` (`models/CompanyRubric.js:88`). Tổng trọng số phải 100%.
  - Mọi route `/api/company/*` đi qua `requireCompanyModerator` và lọc theo `companyId`; tài nguyên lẻ kiểm bằng `assertSameCompany` (`utils/assertSameCompany.js:12`).
- **Test:** `companyQuestionReview`, `companyQuestionsUpload`, `rubricReview`, `companyAndRubric`, `companyQuestionsInInterview`.
- **Trong demo:** B2: HR-F tải câu, PM duyệt một câu và từ chối một câu, HR-F thấy lý do; cửa sổ HR-V không thấy câu của FPT.

### 4. Tiền: một đường ray, chia không lệch đồng nào, không xử lý trùng

- **Vấn đề:** 7 loại khoản thu (booking, khóa, giỏ hàng, gói Pro, lộ trình, gói luyện công ty...) nếu mỗi loại một luồng thì dễ lệch đối soát. Tiền trọn gói chia theo buổi phải cộng lại đúng tổng. Webhook có thể gửi lại.
- **Cách giải:**
  - Mọi khoản thu đi một đường: `Payment` chờ với mã `PI…` → QR chuyển khoản → SePay webhook khớp mã, hoặc Admin xác nhận tay.
  - Chia tiền: các buổi nhận `floor(T/n)`, buổi cuối nhận phần dư, nên tổng luôn bằng T (`utils/learningPathMoney.js:29`). Hoàn khi hủy = T − tổng phần chia các buổi đã học, buổi học lại 0đ không trừ (`:79`). Gói luyện công ty dùng lại hai hàm này, phí `Company.practiceFeeRate` mặc định 30%.
  - Webhook: `sepayId` unique, sự kiện đã `processed` thì trả `idempotent: true` (`services/sepayWebhookService.js:273`, `models/SepayWebhookEvent.js:7`).
  - Hủy lộ trình: hai admin bấm cùng lúc thì chỉ một lần thành công, một Payment chờ hoàn.
  - Booking lộ trình và buổi 0đ bị chặn khỏi luồng hoàn tiền từng buổi cũ (`isLearningPathOrAssessmentBooking`, LP-22) để không hoàn hai lần.
- **Test:** `utils/learningPathMoney.test.js` (T không chia hết), `learningPathPayment`, `learningPathCancel` (dòng 195: hủy đồng thời), `learningPathCancelGuards`, `learningPathEarnings`, `companyPracticePayment`, `companyPracticeCancel`, `payments-transfer`.
- **Trong demo:** B8: mua gói VNG, QR mã `PI…`, Admin xác nhận tay, gói chuyển `active`. B5: thu nhập mentor từng buổi, buổi học lại 0đ.

### 5. Chống trùng lịch trên hai model

- **Vấn đề:** ứng viên có buổi mentor (Booking) và vòng luyện công ty (`CompanyPracticeRound`, model riêng). Index unique có sẵn chỉ chặn trùng cùng mentor cùng giờ bắt đầu, nên vẫn đặt được 19:00 và 19:30, hoặc hai bên chồng giờ.
- **Cách giải:** `findCandidateBookingConflict` đọc song song Booking và các vòng `scheduled`, so theo khoảng thời gian có độ dài buổi; khi dời giờ thì truyền `excludeBookingId` / `excludeRoundId` (`services/bookingConflictService.js:42`). Lỗi trả cho ứng viên nói rõ trùng buổi nào; trả cho mentor chỉ báo "ứng viên bận" để không lộ lịch. Quyết định F1 không mở rộng Booking cho vòng công ty vì `Booking.mentorId` bắt buộc và index `mentorId + date + timeSlot` sẽ chặn chéo giữa các công ty.
- **Test:** `bookingConflict.integration.test.js`, `companyPracticeRounds.integration.test.js`.
- **Trong demo:** dự phòng ở B8: đặt vòng 2 trùng giờ buổi 3 lộ trình thì bị chặn kèm tên buổi trùng.

### 6. Quyền riêng tư theo thiết kế

- **Vấn đề:** hệ thống dùng camera, và dữ liệu ứng viên chuyển sang doanh nghiệp.
- **Cách giải:**
  - Ánh mắt và độ ổn định đầu tính trên trình duyệt bằng MediaPipe Face Mesh (`frontend/src/app/hooks/useFaceAnalysis.js`), chỉ gửi số lên server.
  - Cảm xúc: **mỗi câu gửi 1 khung hình** JPEG sang Google Vision qua `POST /sessions/:id/analyze-face`. Server không gọi Vision nếu ứng viên chưa đồng ý camera (`controllers/interviewsController.js:995`). Ảnh không được lưu: chỉ điểm cảm xúc vào `answers[].behavioralData`.
  - Ứng tuyển và mua gói luyện bắt buộc `consent: true` (`services/applicationsService.js:111`, `services/companyPracticeService.js:122`). Công ty chỉ đọc đơn có `consent.given` (`applicationsService.js:230`). Rút đơn thì công ty chỉ còn thấy tên và "Đã rút". Gói luyện chỉ chia sẻ tên, email, CV đã chọn.
- **Test:** `prodHardening.integration.test.js:141` (chưa đồng ý camera thì không gọi Vision), `applications.integration.test.js` (thiếu đồng ý, rút đơn, truy cập chéo công ty), `companyPracticePurchase`.
- **Trong demo:** B6: bấm ứng tuyển không tick đồng ý bị chặn. B3: hộp thoại đồng ý camera trước khi vào phòng.

### 7. Avatar có dự phòng nhiều tầng

- **Vấn đề:** sinh video lip-sync chậm (hàng chục giây) và nhà cung cấp có thể lỗi. Link video gốc tự hết hạn.
- **Cách giải:** video câu cố định dựng sẵn và cache; link đã mirror Cloudinary cache 180 ngày, link gốc chỉ cache 1 giờ (D-ID) hoặc 30 phút (ElevenLabs). Circuit breaker riêng từng provider: 3 lỗi liên tiếp thì mở, 5 phút sau thử lại (`services/avatarProviders/circuitBreaker.js:8`). Tầng cuối: giọng trình duyệt (Web Speech) và ảnh tĩnh.
- **Phần làm trong capstone:** cache video câu doanh nghiệp đã duyệt (CO-06, `warmup:company-videos`); render sẵn video câu ngân hàng đã duyệt và lời dẫn cho phỏng vấn theo kịch bản (IV-19, `warmup:interview-videos`), video chỉ chứa câu, lời dẫn phát riêng; tách lớp provider và circuit breaker riêng (AI-15); tính chi phí video ElevenLabs vào `CostEvent` (AI-16); log thời gian từng bước `avatar_video_timing` (N-11).
- **Có từ trước capstone:** pipeline TTS ElevenLabs → D-ID, cache câu baseline, chuỗi dự phòng giọng trình duyệt.
- **Chưa xong:** chuyển sang ElevenLabs (AI-14 đang làm, AI-17 bị chặn, QA-08 chưa đo). Production vẫn chạy D-ID.
- **Test:** `avatarProviderElevenLabs`, `avatarTiming`, `companyQuestionVideo`.
- **Trong demo:** B3: avatar nói câu 1 ngay vì đã làm nóng cache.

---

## Bước 4: Hệ thống giải quyết được gì

Mỗi dòng là một vấn đề trong mục Context của đơn V4.

| Vấn đề trong đơn | Chức năng giải quyết | Bằng chứng trong demo |
|:-----------------|:---------------------|:----------------------|
| Ứng viên ít cơ hội được luyện và nhận phản hồi chất lượng | C-03, AIS-01, AIS-02, AIS-03, AIS-04 | B3: phỏng vấn với avatar, feedback theo năng lực |
| Phản hồi mock interview giữa người với người không đồng đều | Thang 6 mức chung (LP-01), bộ chuẩn AI-01, chấm lại PM-03 | B3 feedback; B7 chấm lại thay điểm AI |
| Không có sẵn cho thị trường Việt Nam | Giao diện, câu hỏi, prompt, PDF CV tiếng Việt; thanh toán chuyển khoản VN | B3 (PDF tiếng Việt đúng dấu), B8 (QR chuyển khoản) |
| Khóa học đại trà một chiều, không cá nhân hóa | C-08, AIS-07 gợi ý khóa theo năng lực còn thiếu | B3 `/dashboard` khối gợi ý; Tour nhanh khóa học |
| Mentoring dựa vào quen biết, bán từng buổi, không lộ trình | C-06, M-02, M-03, C-07 | B4: yêu cầu mentor → lộ trình 3 buổi trọn gói |
| Lịch, thanh toán, đánh giá mentoring không minh bạch | M-04 (đạt / không đạt / học lại), M-06, A-04 | B5: timeline buổi, thu nhập từng buổi, buổi học lại 0đ |
| Mỗi công ty đánh giá cùng vị trí theo tiêu chí riêng, công cụ luyện chung không phản ánh được | CM-01, CM-02, PM-01, PM-02, chấm rubric (JB-07), C-11 | B2 rubric FPT; B3 điểm rubric trên câu FPT; B8 vòng luyện với công ty |
| Chưa có nền tảng nối luyện AI, mentoring và tiêu chí doanh nghiệp trên một khung năng lực | Candidate Profile (C-02, AIS-07) gộp nguồn AI, mentor, gói luyện; JB-19 chỉ số ứng viên–công ty | B5 `/profile` nguồn năng lực; B6 Company Moderator xem thẻ năng lực và điểm rubric trong đơn |

---

### B1. Admin: công ty và lời mời (A-02), 0:30

- **TK / URL:** Admin → `/admin/companies` → mở FPT Software.
- **Thao tác:** chỉ vào trạng thái `active`, Company Moderator `hr.fpt`, ngày đồng ý điều khoản rubric.
- **Lời nói:** "Chỉ Admin tạo được công ty. Company Moderator vào hệ thống qua lời mời có token lưu dạng hash, hết hạn 7 ngày, và phải đồng ý điều khoản cho dùng rubric ẩn danh."
- **Chỉ cho hội đồng:** trường `rubricSharingConsent.acceptedAt` (ngày đồng ý) trên trang công ty.
- **Diagram:** không.
- **Dự phòng:** trang lỗi thì nói tiếp và chuyển B2; lời mời không làm live (cần email thật).

### B2. Câu hỏi hai tầng, rubric (CM-01, CM-02, PM-01, PM-02, CM-03), 1:30

- **TK / URL:** HR-F `/company/questions` → PM `/moderator/company-questions` → HR-F → HR-V `/company/questions`.
- **Thao tác:**
  1. HR-F: "Tải câu theo job", chọn Senior Frontend, dán 5 dòng ở mục "Dữ liệu nhập tay" (dòng 5 trùng). Hệ thống báo tải 4, bỏ 1 trùng; 4 câu ở trạng thái "Chờ Platform Mod".
  2. PM: duyệt 1 câu, từ chối 1 câu kèm lý do.
  3. HR-F tải lại: một câu "Đang dùng", một câu hiện lý do từ chối. Mở nhanh `/company/rubrics` → rubric Frontend 3 tiêu chí, tổng 100%.
  4. HR-V: không thấy câu nào của FPT.
- **Lời nói:** "Câu doanh nghiệp đi qua hai trạng thái duyệt, `pending_platform_review` rồi `approved`; chỉ câu đã qua cả hai tầng mới được chèn vào phỏng vấn. Mọi route `/api/company` lọc theo `companyId` của người gọi, nên HR của VNG không đọc được câu của FPT."
- **Chỉ cho hội đồng:** nhãn trạng thái từng câu; lý do từ chối hiện phía công ty.
- **Diagram:** Diagram 5 (state machine câu hỏi và rubric), chiếu 10 giây sau thao tác 3.
- **Dự phòng:** tải câu lỗi thì dùng câu seed đã ở trạng thái chờ; nếu hết câu chờ, chỉ nói và chiếu Diagram 5.

### B3. Ứng viên: CV, job, phỏng vấn AI, feedback (C-02, C-04, C-05, C-03, C-09), 1:45

- **TK / URL:** C → `/cvs` → `/cv-analysis/best-fit` → `/jobs/:id` (Senior Frontend) → `/interview` → `/dashboard` → feedback buổi seed.
- **Thao tác:**
  1. `/cvs`: 2 CV, 1 mặc định (5 giây).
  2. Best-fit: chọn 2 CV, dán JD → xếp hạng và khoảng thiếu.
  3. Trang job: khoảng thiếu năng lực so với `requiredCompetencies`, khối gói luyện 3 vòng.
  4. `/interview` → thẻ "Luyện theo job bạn quan tâm gần đây" chọn FPT → đồng ý camera → vào phòng; avatar đọc câu 1. Không trả lời hết; thoát.
  5. `/dashboard` → mở buổi **đã chốt** của seed (IV-16) → trang feedback. Buổi seed còn lại đang chờ duyệt: chỉ hiện nhãn chờ kiểm định, không có điểm.
- **Lời nói:**
  - Ở phòng: "Mọi câu lấy từ kịch bản đã duyệt của vị trí, chọn theo kỹ năng khớp CV/JD: gói Free 5 câu chấm và 1 câu kết thúc, Pro 7 và 1, cộng tối đa 2 câu doanh nghiệp đã duyệt. Trong buổi không có lời gọi LLM nào sinh câu hỏi. Video câu đã render sẵn và cache nên phát ngay. Ánh mắt và độ ổn định đầu tính trên trình duyệt; riêng cảm xúc, mỗi câu gửi một khung hình sang Google Vision, chỉ khi đã đồng ý camera, và ảnh không được lưu."
  - Ở feedback: "AI chỉ chấm nháp; ứng viên thấy kết quả sau khi Platform Moderator duyệt và chốt. Phần chấm SHRM/DDI và phần chấm rubric FPT chạy song song. Với rubric công ty, trích dẫn mà LLM đưa ra được tìm lại trong transcript, không có thật thì bị bỏ."
- **Chỉ cho hội đồng:** câu FPT có tên công ty, điểm từng tiêu chí rubric và trích dẫn; câu không phải của doanh nghiệp không có điểm rubric; mức "Chưa đủ dữ liệu" nếu có.
- **Diagram:** Diagram 3 (sequence phỏng vấn → evaluate), chiếu khi mở trang feedback.
- **Dự phòng:** avatar không phát thì hệ thống tự chuyển giọng trình duyệt + ảnh tĩnh, nói "đây là tầng dự phòng cuối" và đi tiếp; Render chậm thì phát video quay sẵn B3; service Python lỗi (503) thì bỏ best-fit.

### B4. Mentor, lộ trình (C-06, M-03, C-07), 1:15

- **TK / URL:** C → `/mentor-requests` → `/learning-paths/:id`; MT → `/mentor/learning-paths`.
- **Thao tác:** mở yêu cầu "Senior Frontend" (mentor Tú đã chọn, có buổi đánh giá 0đ). Mở lộ trình: version, giá trọn gói, phần chia từng buổi, timeline. Cửa sổ MT: trình soạn lộ trình hiện năng lực còn thiếu lấy từ hồ sơ và job.
- **Lời nói:** "Lộ trình trả trọn gói bằng một mã `PI…`; tổng T chia đều phần nguyên cho từng buổi, buổi cuối nhận phần dư, nên tổng các phần luôn bằng T. Buổi chỉ mở đặt lịch khi buổi trước đạt."
- **Chỉ cho hội đồng:** trạng thái lộ trình `active`; `shareAmount` từng buổi cộng lại bằng tổng.
- **Diagram:** Diagram 4 (state machine lộ trình và buổi).
- **Dự phòng:** trang lộ trình lỗi thì chiếu Diagram 4 và nói theo timeline seed.

### B5. Không đạt, học lại, thu nhập, hồ sơ năng lực (M-04, M-06, AIS-07), 0:45

- **TK / URL:** C → timeline lộ trình; MT → `/mentor/finance`; C → `/profile`.
- **Thao tác:** chỉ buổi 2 "không đạt" có nhận xét và điểm năng lực, buổi 2 học lại 0đ "đạt". `/mentor/finance`: buổi gốc nhận phần chia trừ phí, buổi học lại 0. `/profile`: bấm một năng lực xem nguồn.
- **Lời nói:** "Không đạt lần đầu thì hệ thống tạo buổi học lại 0đ, mentor nhận 0 cho buổi đó. Mức năng lực trên hồ sơ là trung bình có trọng số của 5 điểm AI và 3 điểm mentor gần nhất, điểm mentor hệ số 2."
- **Chỉ cho hội đồng:** dòng thu nhập 0đ của buổi học lại; nguồn năng lực gồm phỏng vấn AI và buổi mentor.
- **Diagram:** Diagram 4 (đã chiếu).
- **Dự phòng:** bỏ `/profile` nếu thiếu thời gian.

### B6. Ứng tuyển, Company Moderator xem đơn (C-05, CM-04, NFR-06), 1:00

- **TK / URL:** C → `/jobs/:id` (Senior Frontend) → Ứng tuyển; HR-F → `/company/applications` → `/company/applications/:id`; C → chuông thông báo.
- **Thao tác:** bấm ứng tuyển không tick đồng ý → bị chặn; tick, chọn CV Frontend → gửi. HR-F mở danh sách đơn: đơn vừa nộp ở trạng thái mới, cạnh 4 đơn seed sẵn (Trần Minh Thư đã shortlist, Lê Quốc Bảo đã xem, Phạm Gia Hân bị từ chối kèm lý do, Võ Thành Đạt đã rút đơn nên chỉ còn tên). Mở đơn vừa nộp: CV, thẻ năng lực, chỉ số với FPT (số câu đã trả lời, điểm từng tiêu chí), câu trả lời kèm điểm rubric và trích dẫn → Shortlist. C thấy thông báo. Thời gian còn thì mở đơn của Thư và Hân để so điểm rubric cao và thấp.
- **Lời nói:** "API ứng tuyển từ chối khi `consent` khác `true`; truy vấn phía công ty luôn kèm điều kiện `consent.given`. Đơn lưu snapshot hồ sơ tại lúc nộp, rút đơn thì snapshot bị ẩn, công ty chỉ thấy tên."
- **Chỉ cho hội đồng:** thông báo lỗi khi thiếu đồng ý; trường chỉ số ứng viên–công ty trong đơn; đơn đã rút không còn CV hay điểm.
- **Lời nói thêm (giá trị cho doanh nghiệp):** "Doanh nghiệp đóng góp câu hỏi và rubric; đổi lại mỗi đơn đến tay họ đã qua một vòng phỏng vấn sơ bộ chấm đúng tiêu chí của họ, có trích dẫn câu trả lời, nên HR xếp được đơn trước khi gọi phỏng vấn."
- **Diagram:** Diagram 8 (ERD, quan hệ Application ↔ JobPost ↔ Company) nếu hội đồng hỏi.
- **Dự phòng:** ứng viên đã nộp đơn job này từ lần demo trước thì dùng job VNG Fullstack.

### B7. Báo sai, chấm lại, cải tiến AI (C-10, PM-03, PM-04, AIS-06), 1:30

- **TK / URL:** C → feedback buổi seed → "Báo sai" một câu; PM → `/moderator/queue` → item → chấm lại; C tải lại; PM → `/moderator/ai-improvements`.
- **Thao tác:** báo sai, câu hiện "Đang chờ kiểm định". PM nhận item, chấm 3,75/5 kèm ghi chú. C tải lại thấy điểm moderator thay điểm AI. PM mở đề xuất cải tiến: bằng chứng 5 lượt chấm lại, bảng độ lệch trước/sau trên bộ AI-01, nút duyệt và rollback.
- **Lời nói:** "Không fine-tune: mỗi thay đổi là một `PromptVersion` mới, được backtest trên bộ chuẩn rồi mới chờ duyệt. Rollback bị chặn bằng 409 nếu đã có version khác bật sau, để không gỡ nhầm thay đổi."
- **Chỉ cho hội đồng:** `moderatorOverride` hiện thay điểm AI; cột MAE trước/sau của đề xuất.
- **Diagram:** Diagram 6 (vòng cải tiến AI).
- **Dự phòng:** danh sách đề xuất trống (miner chưa chạy) thì nói "job chạy mỗi ngày" và chuyển `/moderator/quality` (đồng thuận AI–moderator theo version prompt). Không bấm duyệt live (backtest gọi LLM thật, tốn thời gian).

### B8. Gói luyện công ty, thanh toán, đối soát (C-11, CM-05, CM-06, A-06, A-04), 1:30

- **TK / URL:** C → `/company-practices/:id` (gói FPT); HR-F → `/company/practices/:id`; C → `/jobs/:id` (VNG Fullstack) → "Mua gói luyện"; Admin → `/admin/company-practices`.
- **Thao tác:**
  1. C mở gói FPT: vòng 1 đạt kèm nhận xét HR, vòng 2 mở đặt lịch, vòng 3 khóa.
  2. HR-F mở cùng gói: form chấm vòng theo rubric đã duyệt, nút tạo link khách cho người phỏng vấn nội bộ.
  3. C mua gói VNG: chọn CV, tick đồng ý → QR mã `PI…`.
  4. Admin xác nhận tay giao dịch chờ → C tải lại: gói VNG `active`, vòng 1 mở.
- **Lời nói:** "Gói luyện dùng lại cùng đường ray chuyển khoản và cùng hàm chia tiền với lộ trình, phí nền tảng 30% theo công ty; phần của công ty vào `clearing` 3 ngày rồi mới rút được. Webhook SePay có `sepayId` unique nên gửi lại hai lần cũng chỉ xác nhận một lần."
- **Chỉ cho hội đồng:** trạng thái gói `pending_payment` → `active`; vòng mở tuần tự.
- **Diagram:** Diagram 7 (luồng tiền).
- **Dự phòng:** không chờ webhook thật, luôn xác nhận tay. Không vào phòng họp trừ khi checklist mục 7 đạt; muốn cho thấy phòng thì phát video quay sẵn. Đặt lịch vòng 2 báo trùng thì đó là chống trùng lịch (điểm 5): đọc thông báo cho hội đồng, chọn giờ khác.

### Dữ liệu nhập tay

**Câu tải theo job (B2):**
```
Kể về lần bạn tối ưu thời gian tải trang React. Bạn đo bằng công cụ gì và kết quả cải thiện bao nhiêu?
Khi code review phát hiện đồng nghiệp dùng sai hook useEffect gây render thừa, bạn góp ý thế nào?
Kể về một lần bạn phải giao tính năng gấp nhưng vẫn giữ chất lượng code. Bạn đánh đổi những gì?
Bạn đã từng hướng dẫn một bạn junior làm quen codebase chưa? Bạn làm cách nào và kết quả ra sao?
Kể về một lỗi giao diện chỉ xảy ra trên môi trường thật mà bạn từng xử lý. Bạn khoanh vùng nguyên nhân thế nào và kết quả ra sao?
```
Lý do từ chối: `Câu hỏi dẫn dắt, chưa gắn với hành vi cụ thể. Đề nghị hỏi về một tình huống đã xảy ra.`

**JD cho best-fit (B3):** dùng JD Senior Frontend ở `docs/report/DEMO_SCRIPT_2026-12-01.md` mục 5.3.

**Chấm lại (B7):** 3,75 / 5. Ghi chú: `Câu trả lời có hành động và kết quả đo được; AI chấm thấp do không nhận ra số liệu ở cuối câu.`

### Tour nhanh (2:30, sau demo chính)

Cần `seed:samples` (checklist mục 2). Mục đích: cho thấy các chức năng có code nhưng không nằm trong luồng một ứng viên.

| Thời gian | TK / URL | Chỉ cho hội đồng | Lời nói (1 câu) |
|:---------:|:---------|:-----------------|:----------------|
| 0:30 | Admin `/admin/users` → mở một user; `/admin/mentors/pending` (A-01) | Nút tạm khóa / mở lại; mentor chờ duyệt | "Tạm khóa thì tăng `tokenVersion`, mọi access token cũ của tài khoản đó bị từ chối." |
| 0:20 | Admin `/admin/reviews`, `/admin/support` (A-03) | Ẩn/hiện một đánh giá; báo cáo lạm dụng | "Đánh giá bị ẩn biến khỏi trang mentor nhưng vẫn lưu để đối chiếu." |
| 0:40 | C `/courses` → mở một khóa của `seed:samples` → `/courses/:id/learn` (C-08); `mentor.frontend@dev.local` `/mentor/courses` → trình sửa khóa (M-05) | Tiến độ bài học giữ khi vào lại; trình sửa chương, video | "Mua khóa đi cùng đường ray chuyển khoản như các khoản thu khác." |
| 0:30 | PM `/moderator/courses` (PM-05, AIS-08) | Nhãn sàng lọc AI trên khóa chờ duyệt | "Khóa gửi duyệt được một model rẻ sàng lọc trước; kết quả là cờ cụ thể, Platform Moderator duyệt cuối." Hàng chờ trống thì nói đúng như vậy, không tạo dữ liệu live. |
| 0:30 | Admin bảng chi phí AI (`GET /api/admin/cost-dashboard`), `/admin/analytics` (AIS-08, A-05) | Chi phí theo loại (`rubric_scoring`, `course_prescreen`, video); doanh thu theo nguồn | "Mỗi lời gọi AI ghi một `CostEvent`; vượt ngưỡng ngày thì gửi cảnh báo Slack." |

---

## Bước 6: Diagram

Các diagram dưới đây vẽ theo code ở commit `e613919`; Diagram 1 (số collection) và Diagram 3 (luồng phỏng vấn theo kịch bản IV-08 → IV-12) cập nhật theo `main` ngày 17/12/2026.

### Diagram 1. Kiến trúc tổng thể

```mermaid
flowchart LR
  subgraph Browser["Trình duyệt"]
    FE["React 18 + Vite<br/>(Vercel)"]
    MP["MediaPipe Face Mesh<br/>Web Audio, Web Speech"]
  end
  subgraph Render["Render (singapore)"]
    BE["Express 5 API<br/>JWT + RBAC, 5 job nền"]
    PY["FastAPI CV/JD<br/>/validate /best-fit /analyze"]
  end
  DB[("MongoDB<br/>44 collection")]
  RD[("Upstash Redis<br/>cache video, rate limit")]
  CL[("Cloudinary<br/>audio, video mirror, CV")]
  LLM["LLM (OpenAI-compatible /<br/>Anthropic / Gemini)"]
  EL["ElevenLabs TTS"]
  DID["D-ID lip-sync"]
  GV["Google Vision<br/>(1 khung hình / câu)"]
  SP["SePay webhook"]
  JA["JaaS / Jitsi"]
  OBS["Sentry, Slack, SMTP"]
  GI["Google Identity"]

  FE -- "/api (rewrite)" --> BE
  MP --> FE
  BE --> DB
  BE --> RD
  BE --> CL
  BE -- "CV_ANALYZER_URL" --> PY
  BE --> LLM
  BE --> EL --> DID
  BE --> GV
  SP -- "POST /api/payments/webhook/sepay" --> BE
  FE --> JA
  BE --> OBS
  FE --> GI
```

Trình bày ở phút 1:00, trước demo.

### Diagram 2. Use case tổng quan

```mermaid
flowchart LR
  C(("Candidate"))
  M(("Mentor"))
  A(("Admin"))
  PM(("Platform<br/>Moderator"))
  CM(("Company<br/>Moderator"))
  AI(("AI System"))

  subgraph UC["ProInterview"]
    c1["C-01..C-11<br/>Hồ sơ, CV, phỏng vấn AI, job,<br/>mentor, lộ trình, khóa, gói luyện"]
    m1["M-01..M-06<br/>Lịch, đánh giá, lộ trình,<br/>kết quả buổi, khóa, thu nhập"]
    a1["A-01..A-06<br/>User, công ty, báo cáo,<br/>đối soát, tài chính, gói luyện"]
    p1["PM-01..PM-06<br/>Câu hỏi, rubric, hàng đợi,<br/>cải tiến AI, khóa/job, chất lượng"]
    k1["CM-01..CM-06<br/>Câu hỏi, rubric, job, đơn,<br/>quy trình luyện, chấm vòng"]
    s1["AIS-01..AIS-08<br/>Sinh câu, chấm, hành vi, avatar,<br/>CV-JD, học từ kiểm định, gợi ý, chi phí"]
  end
  C --> c1
  M --> m1
  A --> a1
  PM --> p1
  CM --> k1
  AI --> s1
  k1 -. "câu đã duyệt" .-> p1
  p1 -. "chấm lại" .-> s1
  s1 -. "điểm, gợi ý" .-> c1
```

Không chiếu trong demo; để ở slide phụ, dùng khi hội đồng hỏi phạm vi.

### Diagram 3. Sequence: phỏng vấn theo kịch bản đến kết quả đã chốt

```mermaid
sequenceDiagram
  actor C as Candidate
  participant FE as Frontend
  participant BE as Express
  participant AV as Avatar (cache/D-ID)
  participant GV as Google Vision
  participant LLM as LLM
  participant DB as MongoDB
  actor PM as Platform Moderator

  C->>FE: chọn vị trí / job gần đây, đồng ý camera
  FE->>BE: POST /sessions/plan-preview (kỹ năng sẽ hỏi, không trừ lượt)
  FE->>BE: POST /api/interviews/sessions (roleCategory)
  BE->>DB: câu approved theo kịch bản + ≤ 2 câu doanh nghiệp approved, lưu plan
  BE-->>FE: session (không nhận câu hỏi từ client)
  FE->>BE: POST /api/ai/interview/pregenerate (sessionId + chỉ số câu)
  BE->>AV: video câu (cache Redis/Cloudinary, render sẵn bằng warmup)
  loop mỗi câu
    C->>FE: trả lời (STT, MediaPipe tính ánh mắt, đầu)
    FE->>BE: PATCH /sessions/:id (transcript, behavioralData, responseStatus)
    FE->>BE: POST /sessions/:id/analyze-face (1 khung hình)
    BE->>DB: kiểm consent.camera
    BE->>GV: ảnh (không lưu)
    GV-->>BE: cảm xúc
    opt gói Pro, câu trả lời thiếu chi tiết
      FE->>BE: POST /sessions/:id/probe
      BE->>LLM: phân loại câu trả lời
      LLM-->>BE: 1 key trong 5 câu đào sâu đã duyệt, hoặc không hỏi
    end
  end
  FE->>BE: POST /sessions/:id/complete
  BE->>DB: completed; startDraftEvaluation (buổi awaiting_ai, khóa chấm bằng feedbackGeneratedAt)
  par SHRM/DDI (nháp)
    BE->>LLM: chấm mọi câu theo năng lực
  and Rubric công ty
    BE->>LLM: chấm câu doanh nghiệp theo tiêu chí
    BE->>BE: verifyEvidenceQuote (trích dẫn có trong transcript)
  end
  BE->>DB: aiDraftEvaluation, pending_review; thiếu trường thì evaluation_incomplete
  PM->>BE: /moderator/session-reviews: xem nháp, sửa, chốt
  BE->>DB: finalEvaluation, finalized; scheduleCompetencyRecompute
  BE-->>C: thông báo có kết quả
  FE->>BE: GET feedback (chỉ finalEvaluation)
```

Trình bày ở B3, lúc mở trang feedback.

### Diagram 4. State machine: Learning Path và buổi

```mermaid
stateDiagram-v2
  direction LR
  state "LearningPath" as LP {
    [*] --> draft
    draft --> proposed: mentor propose (buổi 0đ đã xong)
    proposed --> revision_requested: ứng viên yêu cầu sửa
    revision_requested --> proposed: mentor gửi lại (version + 1)
    proposed --> pending_payment: ứng viên accept
    pending_payment --> active: SePay khớp mã PI / Admin xác nhận
    active --> completed: buổi cuối passed
    active --> cancelled: Admin hủy (hoàn T − phần đã học)
    pending_payment --> cancelled
  }
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> planned
  planned --> scheduled: đặt lịch (chỉ khi buổi trước passed)
  scheduled --> done: buổi xong, mentor ghi outcome
  done --> [*]: passed, mở buổi kế
  done --> planned_retake: not_passed lần đầu
  planned_retake --> scheduled: buổi học lại 0đ (retakeOf)
  done --> pending_payment: not_passed lần 2, mentor đề xuất buổi bổ sung có phí
  pending_payment --> planned: đã thanh toán
  scheduled --> planned: hủy buổi (đặt lại, không hoàn từng buổi)
  planned --> cancelled: lộ trình bị hủy
  state "planned (retakeOf)" as planned_retake
```

Trình bày ở B4 (lộ trình) và giữ màn hình qua B5.

### Diagram 5. State machine: câu doanh nghiệp và rubric

```mermaid
stateDiagram-v2
  direction LR
  [*] --> draft: AI sinh / Company Mod tải lên
  draft --> pending_platform_review: Company Mod duyệt
  draft --> rejected: Company Mod từ chối
  pending_platform_review --> approved: Platform Mod duyệt
  pending_platform_review --> rejected: Platform Mod từ chối (lý do bắt buộc)
  approved --> pending_platform_review: sửa chữ câu đang dùng
  approved --> deprecated: Platform Mod khai tử
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> draft
  draft --> pending_review: gửi duyệt (tổng trọng số 100%)
  pending_review --> approved: Platform Mod duyệt
  pending_review --> rejected: Platform Mod từ chối kèm ghi chú
  rejected --> pending_review: Company Mod sửa, gửi lại
  approved --> archived: bản mới cùng vị trí được duyệt
```

Trình bày ở B2, sau khi HR-F thấy lý do từ chối.

### Diagram 6. Vòng cải tiến AI

```mermaid
flowchart LR
  R["Ứng viên báo sai /<br/>đánh giá thiếu trường"] --> Q["ModerationItem<br/>(hàng đợi HITL)"]
  Q --> PMR["Platform Mod chấm lại<br/>moderatorOverride"]
  PMR --> MI["aiImprovementMinerJob<br/>(mỗi ngày, nhóm ≥ 5 lượt)"]
  RB["Rubric đã duyệt,<br/>≥ 3 công ty đồng ý CO-02"] --> MI
  MI --> P["AIImprovementProposal<br/>+ PromptVersion chưa bật"]
  P --> BT["Backtest: AI-01 (20 câu chuẩn)<br/>+ 10 câu cũ, MAE trước/sau"]
  BT --> D{"Platform Mod"}
  D -- "approve" --> ACT["activate PromptVersion mới"]
  D -- "reject" --> X["rejected"]
  ACT -- "rollback (409 nếu đã có bản khác)" --> OLD["bật lại before.version"]
  ACT --> S["Buổi mới ghi promptVersion<br/>→ Quality Dashboard so theo version"]
```

Trình bày ở B7, khi mở `/moderator/ai-improvements`.

### Diagram 7. Luồng tiền

```mermaid
sequenceDiagram
  actor C as Candidate
  participant BE as Express
  participant Bank as Ngân hàng
  participant SP as SePay
  actor AD as Admin
  participant J as Job nền

  C->>BE: checkout (lộ trình / gói luyện / khóa / Pro)
  BE-->>C: Payment pending, mã PI…, QR
  C->>Bank: chuyển khoản, nội dung PI…
  Bank->>SP: giao dịch
  SP->>BE: POST /webhook/sepay
  BE->>BE: sepayId unique (gửi lại → idempotent)
  BE->>BE: parsePiOrderFromText, findPendingTargets, so số tiền
  alt webhook không khớp / chậm
    AD->>BE: confirm-*-transfer (xác nhận tay)
  end
  BE->>BE: Payment success, lộ trình/gói active
  Note over BE: chia T: floor(T/n), buổi cuối nhận dư
  BE->>BE: buổi/vòng done → share − platformFee vào clearingBalance
  J->>BE: earningsClearanceJob: mentor 7 ngày, công ty 3 ngày → availableBalance
  BE->>AD: PayoutRequest pending
  AD->>BE: approve → paid
```

Trình bày ở B8 và ở phần 15:00 – 17:30.

### Diagram 8. ERD rút gọn (phần capstone)

```mermaid
erDiagram
  User ||--o| CandidateProfile : has
  User ||--o{ CVDocument : owns
  Company ||--o{ User : "company_moderator (companyId)"
  Company ||--o{ CompanyInvite : issues
  Company ||--o{ QuestionBank : "orgId"
  Company ||--o{ CompanyRubric : defines
  Company ||--o{ JobPost : publishes
  JobPost ||--o{ Application : receives
  User ||--o{ Application : submits
  CVDocument ||--o{ Application : attached
  User ||--o{ InterviewSession : takes
  QuestionBank ||--o{ InterviewSession : "questions[].source"
  User ||--o{ MentorshipRequest : sends
  MentorshipRequest ||--o| LearningPath : leads_to
  LearningPath ||--|{ LearningPathSession : contains
  LearningPathSession ||--o| Booking : "learningPathSessionId"
  LearningPathSession ||--o| LearningPathSession : retakeOf
  JobPost ||--o{ CompanyPractice : "practiceProgram"
  User ||--o{ CompanyPractice : buys
  CompanyPractice ||--|{ CompanyPracticeRound : rounds
  Payment }o--|| LearningPath : "type learning_path"
  Payment }o--|| CompanyPractice : "type company_practice"
  ModerationItem }o--|| InterviewSession : about
  AIImprovementProposal }o--o{ ModerationItem : evidence
  AIImprovementProposal ||--|| PromptVersion : "before/after"
  PayoutRequest }o--o| Company : "companyId"
```

Không chiếu trong demo; dùng khi hội đồng hỏi về thiết kế dữ liệu hoặc NFR-06.

---

## Bước 7: Câu hỏi hội đồng có thể hỏi

**1. Điểm AI tin được đến đâu, đo bằng gì?**
Có ba lớp. (a) Thang 6 mức cố định cho cả AI và mentor (`config/competencies.json`). (b) Bộ chuẩn AI-01 gồm 20 câu trả lời có điểm chuẩn do người chấm; mỗi đề xuất đổi prompt phải chạy backtest đo MAE trước/sau trên bộ này. (c) Platform Moderator chấm lại khi bị báo sai; Quality Dashboard theo dõi tỉ lệ đồng thuận AI–moderator theo version prompt. **Độ lệch giữa AI hiện tại và điểm chuẩn chưa có file kết quả**; số chỉ nằm trong DB ở các đề xuất đã backtest. Cách đo: chạy `node src/scripts/backtestAiProposal.js --pending` và xuất MAE vào báo cáo.

**2. Bộ chuẩn AI-01 có 2 người chấm khớp 100%, vậy có độc lập không?**
Không đủ để khẳng định. `gold.json` ghi 2 người chấm (Janet, Trầm), khớp tuyệt đối cả 20 câu, alpha = 1. Hai người cùng nhóm, cùng soạn thang đo, nên khó coi là độc lập; khớp 100% trên thang 0–4 là dấu hiệu nên nghi hơn là nên tin. Hướng sửa: thêm ít nhất 1 người chấm ngoài nhóm (ví dụ mentor thật), chấm mù, báo Krippendorff alpha thật, và giữ quy tắc câu lệch từ 2 mức thì bàn lại. Bộ chuẩn hiện chỉ nên xem là kiểm tra hồi quy giữa các version prompt, không phải bằng chứng độ chính xác tuyệt đối.

**3. Vì sao không fine-tune mà đổi prompt?**
Dữ liệu chấm lại mới tính bằng chục mẫu, quá ít để fine-tune. Đổi prompt và ví dụ neo có version, backtest được trước khi bật và rollback ngay (`aiImprovementReviewService.js:150`); fine-tune thì không rollback rẻ như vậy và khóa vào một nhà cung cấp. Hệ thống chạy được trên nhiều nhà cung cấp LLM qua `LLM_BASE_URL`.

**4. Vì sao không dùng cổng thanh toán?**
Quyết định V5 ngày 21/06/2026: MVP chỉ dùng chuyển khoản và SePay. Lý do: không cần hồ sơ pháp nhân với cổng thanh toán, phí thấp, người dùng Việt Nam quen QR ngân hàng. Rủi ro (webhook chậm, nhầm nội dung) được bù bằng mã `PI…` duy nhất, đối soát idempotent theo `sepayId`, và đường xác nhận tay của Admin. MoMo/ZaloPay/VNPay còn là stub, trả 400 ở production.

**5. Hệ thống chịu tải bao nhiêu người dùng?**
**Chưa đo.** Bản số liệu k6 cũ là số giả và đã bị gỡ khỏi `nfr-results.md`. Đã có script `backend/tests/load/k6-load-100vus.js` (đăng nhập, xem mentor, xem job, tạo phiên) và chế độ `MOCK_AI_SERVICES` để không tốn tiền AI. Cách đo: chạy trên môi trường không phải production, bật tạm `LOAD_TEST=true`, ghi p95 và tỉ lệ lỗi. Nút thắt dự kiến là gói free của Render (1 instance, ngủ sau 15 phút), không phải code.

**6. Bảo mật dữ liệu ứng viên và phân quyền giữa các công ty?**
`User.role` chỉ có một giá trị, quyền gắn bằng `requireRole`. Company Moderator bị lọc theo `companyId` ở mọi route và `assertSameCompany` cho từng tài nguyên. Công ty chỉ đọc đơn có `consent.given`; rút đơn thì snapshot bị ẩn. Có test truy cập chéo công ty trả 403 (`applications`, `companyPracticeFlow`). Access token 15 phút có claim `tv` khớp `tokenVersion`; đổi mật khẩu hoặc đăng xuất thì vô hiệu mọi phiên. Refresh token lưu dạng hash.

**7. Khác gì một ứng dụng đặt lịch hay CRUD?**
Có các phần không phải CRUD: chấm AI có kiểm trích dẫn cho rubric công ty; vòng cải tiến prompt có backtest và rollback; state machine lộ trình có học lại và chia tiền bảo toàn tổng; đối soát webhook idempotent; chống trùng lịch trên hai model; hồ sơ năng lực gộp có trọng số từ nhiều nguồn. Mỗi phần có test integration với MongoDB in-memory.

**8. Khi D-ID hoặc LLM ngừng hoạt động thì sao?**
Avatar: circuit breaker mở sau 3 lỗi liên tiếp, 5 phút sau thử lại; video câu cố định đã có trong cache Cloudinary nên vẫn phát; tầng cuối là giọng trình duyệt và ảnh tĩnh, buổi phỏng vấn vẫn chạy. LLM: phần chấm thiếu trường sau 1 lần thử lại thì vào hàng đợi `evaluation_incomplete`, không gán điểm mặc định; chấm rubric lỗi không chặn chấm chung. Thiếu Python CV thì `/api/cv/analyze*` trả 503 rõ ràng.

**9. Vì sao làm model riêng `CompanyPracticeRound` thay vì dùng lại Booking?**
Quyết định F1 (CP-01): `Booking.mentorId` bắt buộc; index unique `mentorId + date + timeSlot` sẽ chặn chéo giữa các công ty khi `mentorId` rỗng; hàm ghi có thu nhập mentor không kiểm số bản ghi sửa nên có thể mất tiền âm thầm; khoảng 23 file backend và 19 file frontend giả định có mentor. Đổi lại phải viết thêm chống trùng lịch xét cả hai model (điểm mạnh 5).

**10. Chia tiền có bị lệch do làm tròn không?**
Không. Các buổi nhận `floor(T/n)`, buổi cuối nhận `T − (n−1)·floor(T/n)`, nên tổng bằng T với mọi T (`learningPathMoney.js:29`, test với T không chia hết). Phí nền tảng làm tròn theo từng buổi.

**11. Webhook gửi lại hoặc hai admin cùng xác nhận thì sao?**
`SepayWebhookEvent.sepayId` unique; sự kiện đã `processed` trả `idempotent: true`. Chuyển trạng thái dùng cập nhật có điều kiện theo trạng thái cũ, nên hai thao tác đồng thời chỉ một cái thành công (test hủy lộ trình đồng thời, `learningPathCancel.integration.test.js:195`).

**12. Có lưu video khuôn mặt không?**
Không lưu. Ánh mắt và độ ổn định đầu tính trên trình duyệt. Mỗi câu gửi một khung hình sang Google Vision để đọc cảm xúc, chỉ khi đã đồng ý camera; server chỉ lưu điểm số. Chưa có test tự động khẳng định "không có ảnh trong DB, Cloudinary, uploads"; mới có test cổng đồng ý.

**13. Free và Pro khác nhau thế nào trong phỏng vấn AI?**
Từ 12/2026 mọi câu là câu đã duyệt trong kịch bản của vị trí: Free 5 câu chấm + 1 câu kết thúc, Pro 7 + 1, cộng tối đa 2 câu doanh nghiệp. Pro có thêm câu đào sâu: AI chọn 1 trong 5 câu cố định khi câu trả lời thiếu chi tiết, không tự viết câu. Vì câu cố định nên video render trước một lần (`warmup:interview-videos`) và dùng chung, chi phí mỗi buổi gần như 0. Trước 12/2026 Pro có 2 câu follow-up do LLM sinh; đã gỡ ở IV-09. Chi tiết: `SLIDE_AI_INTERVIEW_FLOW.md`.

**14. Theo dõi chi phí AI thế nào?**
Mỗi lời gọi LLM, TTS, video ghi một `CostEvent` theo loại. Ngưỡng ngày theo loại (ví dụ chấm rubric mặc định 2 USD hoặc 300 lần) vượt thì gửi Slack. Sàng lọc khóa dùng model rẻ riêng (`LLM_PRESCREEN_MODEL`).

**15. Kiểm thử ở mức nào?**
124 file test integration trong `backend/src/integration/` (đếm 17/12/2026) chạy trên `mongodb-memory-server`, cộng unit test `node:test`, jest cho DTO và unittest Python. Kiểm thử thủ công QA-06 trên môi trường thật **chưa chạy**. Lần chạy 17/12/2026 trên `main`: 1.488 test pass, 0 fail (chi tiết ở Bước 8).

---

## Bước 8: Hạn chế và hướng phát triển

| # | Hạn chế | Hiện trạng | Kế hoạch |
|:--|:--------|:-----------|:---------|
| 1 | NFR-01..NFR-04 chưa có số đo | `nfr-results.md` ghi "chưa đo", chưa có thư mục `nfr-raw/`. Script đo đã viết lại để chỉ dùng số thật | Chạy QA-02 (k6), QA-03 (log `cv_analysis_timing`, `avatar_video_timing`), QA-04 (`qa:sepay-reconcile:write`); ghi p50/p95 kèm file JSON gốc |
| 2 | Bộ chuẩn AI-01 yếu | 2 người chấm cùng nhóm, khớp 100%; chưa có file độ lệch AI so với chuẩn | Thêm người chấm ngoài nhóm, chấm mù; công bố alpha và MAE của prompt đang chạy |
| 3 | Kiểm trích dẫn chưa áp dụng cho phần chấm SHRM/DDI | Chỉ có ở `rubricScoringService` | Dùng lại `verifyEvidenceQuote` cho phần chấm chung |
| 4 | M-02 chỉ có một phần | Chưa có form và trường `LearningPath.assessment.scores` cho điểm đầu vào buổi 0đ (đề xuất b của LP-13) | Làm đề xuất (b): thêm trường, form ở `/mentor/session-feedback/:id`, đưa vào hồ sơ năng lực |
| 5 | Chưa chuyển avatar sang ElevenLabs | AI-14 đang làm, AI-17 bị chặn, QA-08 chưa đo; production chạy D-ID | Chạy AI-14, đổi `AVATAR_PROVIDER`, đo QA-08 rồi mới gỡ D-ID |
| 6 | Kiểm thử thủ công QA-06 chưa chạy | Bảng kết quả trống | Chạy đủ B1–B7 và R1–R11, ghi issue theo mã task |
| 7 | NFR-05 chưa có test khẳng định | Chỉ có test cổng đồng ý camera | Test sau buổi phỏng vấn: không có ảnh trong DB, Cloudinary, `public/uploads` |
| 8 | Không có luồng "dispute" riêng (A-04) | Tranh chấp đi qua Report/support và cờ Q17 của vòng luyện | Gom vào một hàng đợi tranh chấp cho Admin nếu có thời gian |
| 9 | Hạ tầng gói free | Render ngủ sau 15 phút, 1 instance; không có staging riêng nên demo chạy trên production | Tách môi trường staging; nâng gói trước khi đo tải |
| 10 | Một số ngưỡng còn CẦN CHỐT | "within seconds" (NFR-03), "almost instantly" (NFR-02), mức giảm lệch để duyệt đề xuất AI (AIS-06) | Nhóm chốt số, ghi vào `REQUIREMENTS.md` |
| 11 | Số test pass | 17/12/2026, `npm test` trong `backend/` trên `main` (`e5a93389`): node:test 1.416/1.416 pass (354 suite, 85 giây), jest DTO 25/25, unittest Python 47/47; tổng **1.488 pass, 0 fail** | Chạy lại trên `main` trước buổi bảo vệ và cập nhật dòng này nếu có commit mới |

Hướng phát triển ngoài đơn (không làm trong capstone): fine-tune khi đủ dữ liệu chấm lại; nhiều Company Moderator mỗi công ty (model đã cho phép); cổng thanh toán thẻ; ứng dụng di động.

---

## Chỗ lệch giữa tài liệu và code

Theo code. Đề xuất sửa tài liệu ghi ở cột cuối, chưa sửa.

| # | Tài liệu | Tài liệu ghi | Code thực tế | Đề xuất |
|:--|:---------|:-------------|:-------------|:--------|
| 1 | `docs/plan/TASKS.md` | CP-11, CP-12a, CP-12b, CP-13a, CP-13b, CP-14, CP-15, CP-16 ở trạng thái `Review` (PR #334–#337) | PR #334–#339 đã merge vào `main`, code có trên `main` (ví dụ `c866608`, `f962d37`, `49aa7ba`) | Đổi sang `Done` **Đã sửa 17/12/2026** (CP-11 → CP-18 về `Done`). |
| 2 | `docs/plan/TASKS.md` | QA-02, QA-03, QA-04 `Done` | `nfr-results.md` (24/11/2026) ghi cả ba "chưa đo", không có `docs/report/nfr-raw/` | Đổi về `Doing` hoặc `Todo` kèm ghi chú "đã có script, chưa có số đo" **Đã sửa 17/12/2026** (QA-02/03/04 về `Doing`). |
| 3 | `docs/plan/TASKS.md` | CP-18 ghi ERD 41 collection | `models/` có 40 model | Thống nhất số collection **Đã ghi chú 17/12/2026** ở CP-18: code có 44 model, ERD cần đếm lại. |
| 4 | `docs/plan/REQUIREMENTS.md` NFR-05 | "Chưa có task kiểm chứng hay test" | Có test cổng đồng ý camera (`prodHardening.integration.test.js:141`); chưa có test "không lưu" | Sửa ghi chú cho đúng phạm vi test hiện có **Đã sửa 17/12/2026.** |
| 5 | `docs/plan/REQUIREMENTS.md` AIS-02 "Đạt khi" | "mỗi điểm kèm trích dẫn có thật trong transcript" | Kiểm trích dẫn chỉ có ở phần chấm rubric công ty (`rubricScoringService.js:82`); phần chấm SHRM/DDI không kiểm | Ghi rõ phạm vi, hoặc mở task áp dụng cho SHRM/DDI **Đã ghi rõ phạm vi 17/12/2026** trong ghi chú AIS-02; task áp dụng cho SHRM/DDI vẫn chưa mở. |
| 6 | Đơn V4 AIS-03 | "Analyze voice, eye contact, head stability and facial expression in real time" | Giọng, ánh mắt, đầu tính liên tục trên trình duyệt; cảm xúc chỉ từ **1 khung hình mỗi câu** gửi Google Vision, không phải thời gian thực | Khi trình bày nói đúng cơ chế; ghi chú trong SRS **Đã ghi chú 17/12/2026** trong REQUIREMENTS (AIS-03); SRS đã đúng cơ chế. |
| 7 | `docs/report/SRS.md:774` | "one snapshot per question for emotion analysis (Hume AI or Google Vision)" | Phòng phỏng vấn chỉ gọi `analyze-face` → Google Vision. Hume chỉ có ở `/api/ai/emotion` (`emotionService.js`), phòng phỏng vấn không gọi | Bỏ "Hume AI" khỏi luồng phỏng vấn trong SRS **Đã sửa 17/12/2026.** |
| 8 | Lời nói trình bày (nhắc nhóm) | Câu "khuôn mặt không rời máy" | Mỗi câu có 1 khung hình rời máy sang Google Vision (khi đã đồng ý) | Không dùng câu này; dùng lời nói ở B3 |
| 9 | `CLAUDE.md` mục Routes | Thiếu `/jobs`, `/jobs/:id`, `/my-applications`, `/admin/companies`, `/company/*`, `/moderator/company-questions`... | Có trong `frontend/src/app/routes.js` | Bổ sung bảng routes **Đã sửa 17/12/2026.** |
| 10 | `docs/plan/DECISIONS.md` (nguyên tắc) | "Demo chạy trên staging; production chỉ smoke test" | `render.yaml` chỉ có một backend; kịch bản 01/12 và kịch bản này chạy trên production | Ghi quyết định mới: demo trên production, kèm checklist dọn dữ liệu sau demo |
| 11 | `docs/plan/TASKS.md` LP-13, LP-21 | `Done` | Phần đề xuất (b) (điểm buổi 0đ) chưa làm, ghi trong chính mô tả task | Tách phần (b) thành task riêng hoặc ghi rõ "Done một phần" |
| 12 | `docs/report/qa-06-test-scenarios.md` | Nhiều bước ghi "Chờ JB-xx", "Chờ merge PR" | Các task đó đã `Done` | Cập nhật khi chạy QA-06 |
| 13 | `REQUIREMENTS.md` A-04 | "handle refunds, disputes and mentor payouts" | Không có route hay model tranh chấp riêng | Ghi rõ tranh chấp đi qua Report và cờ Q17 **Đã ghi rõ 17/12/2026** trong ghi chú A-04 (thêm khiếu nại buổi bổ sung lộ trình). |
| 14 | `DEFENSE_SCRIPT.md` (file này) | AIS-01 trỏ `generate-followup-questions`; B3 và Diagram 3 mô tả "3 câu baseline + follow-up Pro"; checklist chỉ làm nóng video baseline; "101 file test"; Diagram 1 "40 collection" | Endpoint follow-up trả 410 (IV-09); buổi theo kịch bản, AI chấm nháp, moderator chốt (IV-08 → IV-12); video câu ngân hàng render bằng `warmup:interview-videos` (IV-19); 124 file test integration; 44 model | **Đã sửa 17/12/2026.** |
| 15 | `docs/report/SRS.md` | Bảng System Functions (Question Generation, Follow-up Generation, Evaluation Pipeline, Moderation Item), màn hình Interview Room, LLM provider và mục 7.1, 7.8 nói LLM sinh câu và follow-up | Câu chọn từ kịch bản đã duyệt; LLM chỉ chọn câu đào sâu đã duyệt (IV-15) và chấm nháp | **Đã sửa 17/12/2026.** |

### Sau demo

- Đóng 3 job demo (`/company/jobs` → Đóng) để `/jobs` công khai không còn job mẫu mang tên công ty thật.
- Admin hủy gói VNG vừa mua và gói FPT của seed.
- Ghi lỗi gặp khi demo thành issue, tiêu đề bắt đầu bằng mã task.
