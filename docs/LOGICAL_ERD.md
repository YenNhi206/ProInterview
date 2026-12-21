# Logical ERD — ProInterview

> Cập nhật: 2026-12-03 · nguồn: `backend/src/models/*.js` (43 model).
> Script tạo DB tương ứng: [database/prointerview_schema.mongodb.js](database/prointerview_schema.mongodb.js).
> Mức khái niệm (chỉ tên thực thể): [SDD Figure 4.2.1](report/figures/image61.png).
> Sơ đồ toàn bộ collection: [LOGICAL_ERD.drawio](LOGICAL_ERD.drawio) (cập nhật 03/12/2026: bỏ `MENTOR_PEER_REVIEW` sau khi gỡ model, còn 40 collection) · [LOGICAL_ERD.png](LOGICAL_ERD.png) (ảnh xuất ngày 30/11/2026, còn `MENTOR_PEER_REVIEW`). Các mục Mermaid bên dưới có đủ 44 model; `CompanyPractice`, `CompanyPracticeRound` ở mục A4; `Skill`, `RoleSkillProfile`, `InterviewScript`, `SystemSetting` ở mục A5 (chưa có trong file drawio).

## Quy ước

- Hệ quản trị là **MongoDB**: mỗi thực thể chính là một collection, khóa chính `_id` (ObjectId), khóa ngoại là trường `ObjectId` có `ref`.
- **Thực thể yếu (embedded)** — đánh dấu `«embedded»` — là mảng/sub-document lưu bên trong document cha, không có collection riêng (vd. `MODULE`, `LESSON` trong `Course`). Ở mức logic vẫn vẽ tách để thấy bội số.
- Chỉ liệt kê thuộc tính có ý nghĩa nghiệp vụ hoặc ràng buộc; đầy đủ từng trường xem model hoặc `backend/DATABASE.md`.
- `createdAt`, `updatedAt` có ở mọi collection (`timestamps: true`) nên không ghi lại.
- Ký hiệu: `PK` khóa chính · `FK` khóa ngoại · `UK` duy nhất.

---

## A. Tài khoản · Mentor · Đặt lịch · Tài chính

```mermaid
erDiagram
    USER ||--o| MENTOR : "là (role=mentor)"
    USER ||--o| SUBSCRIPTION : "đăng ký gói"
    USER ||--o{ AUTH_SESSION : "«embedded» phiên refresh"
    USER ||--o{ BOOKING : "đặt"
    MENTOR ||--o{ BOOKING : "nhận"
    BOOKING ||--o{ RESCHEDULE_ENTRY : "«embedded» lịch sử dời"
    BOOKING |o--o| REVIEW : "được đánh giá"
    BOOKING ||--o| MENTOR_KNOWLEDGE : "đúc kết"
    BOOKING |o--o| BOOKING : "credit dời lịch"
    USER ||--o{ MENTORSHIP_REQUEST : "đăng"
    MENTORSHIP_REQUEST ||--o{ MENTORSHIP_OFFER : "«embedded» offers"
    MENTOR ||--o{ MENTORSHIP_OFFER : "gửi"
    MENTORSHIP_REQUEST |o--o| BOOKING : "sinh ra"
    USER ||--o{ PAYMENT : "trả"
    BOOKING ||--o{ PAYMENT : "type=booking"
    SUBSCRIPTION ||--o{ PAYMENT : "type=subscription"
    LEARNING_PATH ||--o| PAYMENT : "type=learning_path"
    MENTOR ||--o{ PAYOUT_REQUEST : "rút tiền"
    COUPON ||--o{ COUPON_USAGE : "«embedded» usedBy"
    USER ||--o{ COUPON_USAGE : "dùng"

    USER {
        ObjectId _id PK
        string email UK
        string name
        string passwordHash "select:false"
        string googleId UK "sparse"
        enum role "customer|mentor|admin|moderator|company_moderator"
        enum plan "free|starter_pro|elite_pro (+legacy)"
        date planExpiresAt
        array planQueue "[{plan, months, paymentId, addedAt}] gói chờ bắt đầu (A-04)"
        object quota "cvAnalysisUsed/Limit, interviewUsed/Limit, interviewQuestionsAllowed"
        int tokenVersion "khớp claim tv"
        int failedLoginAttempts
        date lockUntil
        bool isEmailVerified
        bool isActive
        object adminLock "reason, lockedAt, lockedBy → USER (admin khóa)"
        object journeyProgress
        object consent "camera.acceptedAt, version"
    }
    AUTH_SESSION {
        string tokenHash
        date expiresAt
        string userAgent
        string ip
        string fingerprint
    }
    MENTOR {
        ObjectId _id PK
        ObjectId userId FK,UK "→ USER"
        string publicId UK "dùng ở URL public"
        string name
        string title
        string company
        number pricePerHour
        number pendingPricePerHour
        array sessionTypes "type, durationMinutes, price"
        map availableSlots
        array recurringSchedule
        object stats "rating, reviewCount, sessionCount, ..."
        object finance "availableBalance, clearingBalance, pendingBalance, totalEarned, bankAccount"
        enum status "active|suspended|closed"
        object lockPending "reason, requestedAt, requestedBy → USER (chờ khóa)"
        object adminReview "status pending|approved|rejected, reviewedBy → USER"
        object pricing "platformFeeRate, coursePlatformFeeRate, isEarlyMentor"
        bool isVerified
    }
    SUBSCRIPTION {
        ObjectId _id PK
        ObjectId userId FK,UK "→ USER"
        enum plan "free|starter_pro|elite_pro"
        enum billingCycle "monthly|yearly"
        date startedAt
        date expiresAt
        array history
        bool isAutoRenew
    }
    BOOKING {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        ObjectId mentorId FK "→ MENTOR"
        ObjectId mentorshipRequestId FK "→ MENTORSHIP_REQUEST"
        ObjectId learningPathId FK "→ LEARNING_PATH (LP-04)"
        ObjectId learningPathSessionId FK "→ LEARNING_PATH_SESSION (LP-04)"
        string date "YYYY-MM-DD"
        string timeSlot "HH:mm"
        int durationMinutes
        enum sessionType "mock_interview|cv_review|career_consulting|custom|assessment"
        enum status "pending|confirmed|in_progress|completed|cancelled|rescheduled|no_show"
        number price
        number platformFee
        number vat
        number totalAmount
        string couponCode
        enum paymentStatus "pending|paid|refund_pending|refunded|partial_refund|failed"
        enum paymentMethod "transfer|momo|zalopay|vnpay|card|learning_path"
        string paymentRef "UK khi pending"
        date paymentExpiresAt
        ObjectId transferConfirmedBy FK "→ USER (admin)"
        enum cancelledBy "user|mentor|system"
        enum mentorCancelResolution
        enum rebookCreditStatus "available|consumed"
        ObjectId creditSourceBookingId FK "→ BOOKING"
        string mentorPrepNote "lời dặn trước buổi, ≤ 2000"
        date mentorPrepNoteUpdatedAt
        ObjectId reviewId FK "→ REVIEW"
        date earningsClearAt
        number earningsNetAmount
        object mentorSessionCapture
    }
    RESCHEDULE_ENTRY {
        string oldDate
        string oldTimeSlot
        string newDate
        string newTimeSlot
        enum changedBy "user|mentor"
        date changedAt
    }
    MENTORSHIP_REQUEST {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        string title
        string position
        enum sessionType
        enum requestKind "session|learning_path (mặc định learning_path)"
        number budget
        enum status "open|selected|assessing|path_proposed|closed"
        ObjectId jobPostId FK "→ JOB_POST (tùy chọn, LP-05)"
        ObjectId assessmentBookingId FK "→ BOOKING (buổi 0đ, LP-05)"
        ObjectId selectedOfferId
        ObjectId selectedMentorId FK "→ MENTOR"
        binary cvData "select:false"
        binary jdData "select:false"
    }
    MENTORSHIP_OFFER {
        ObjectId _id PK
        ObjectId mentorId FK "→ MENTOR"
        string message
        number priceEstimate
        enum status "pending|withdrawn"
        date resentAt "null = chưa gửi lại"
        array proposedSlots "nhu cầu một buổi: 1–3 {date DD/MM/YYYY, timeSlot HH:mm} từ lịch trống mentor"
        string prepNote "lời dặn trước buổi, chép sang BOOKING.mentorPrepNote"
        enum withdrawReason "schedule|expertise|edit|other|null"
        string withdrawNote "≤ 300, chỉ khi other"
    }
    MENTOR_KNOWLEDGE {
        ObjectId _id PK
        ObjectId bookingId FK,UK "→ BOOKING"
        ObjectId mentorId FK "→ MENTOR"
        ObjectId mentorUserId FK "→ USER"
        string field
        array questionsAsked
        array commonMistakes
        array keyInsights
    }
    PAYMENT {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        enum type "booking|subscription|course|learning_path|company_practice"
        ObjectId referenceId FK "đa hình"
        enum referenceModel "Booking|Subscription|Enrollment|LearningPath|LearningPathSession|CompanyPractice"
        number amount
        enum provider "transfer|momo|zalopay|vnpay|card"
        string providerRef UK
        enum status "pending|success|failed|refund_pending|refunded|partial_refund|cancelled|held_inactive_account"
        number refundAmount
        object invoiceSnapshot
    }
    PAYOUT_REQUEST {
        ObjectId _id PK
        ObjectId mentorId FK "→ MENTOR"
        number amount
        enum status "pending|approved|rejected|processing|paid"
        object payoutAccount
        ObjectId reviewedBy FK "→ USER (admin)"
        string transferRef
        date paidAt
    }
    COUPON {
        ObjectId _id PK
        string code UK
        enum discountType "percent|fixed"
        number discountValue
        array applicableTo "all|booking|enrollment|subscription"
        date expiresAt
        bool isActive
    }
    COUPON_USAGE {
        ObjectId userId FK "→ USER"
        enum referenceModel "Booking|Enrollment|Subscription"
        ObjectId referenceId
        date usedAt
    }
```

---

## A2. Learning Path (capstone FA26, LP-03)

```mermaid
erDiagram
    USER ||--o{ LEARNING_PATH : "học (candidateId)"
    MENTOR ||--o{ LEARNING_PATH : "soạn"
    MENTORSHIP_REQUEST ||--o| LEARNING_PATH : "dẫn tới (1 lộ trình chưa hủy)"
    BOOKING |o--o| LEARNING_PATH : "buổi đánh giá 0đ"
    LEARNING_PATH ||--|{ LEARNING_PATH_SESSION : "gồm"
    LEARNING_PATH_SESSION |o--o| BOOKING : "đặt lịch"
    LEARNING_PATH_SESSION |o--o{ LEARNING_PATH_SESSION : "học lại (retakeOf)"
    LEARNING_PATH {
        ObjectId _id PK
        ObjectId candidateId FK "→ USER"
        ObjectId mentorId FK "→ MENTOR"
        ObjectId mentorshipRequestId FK "→ MENTORSHIP_REQUEST, UK khi chưa hủy"
        ObjectId jobPostId FK "→ JOB_POST (tùy chọn)"
        ObjectId assessmentBookingId FK "→ BOOKING"
        object assessment "đánh giá đầu vào buổi 0đ: scores[] {shrmKey, score 0-5|null, note}, summary, frameworkVersion, recordedAt (M-02)"
        string goal
        enum status "draft|proposed|revision_requested|pending_payment|active|completed|cancelled"
        int version
        string revisionNote
        int totalAmount "VND, trọn gói"
        number platformFeeRate "0..1"
        string paymentRef "UK khi pending_payment"
        date proposedAt
        date acceptedAt
        date paidAt
        date completedAt
        date cancelledAt
        date reminderSentAt "nhắc mentee 48 giờ, null khi gửi lại / chấp nhận"
        date revisionRequestedAt "mentee yêu cầu sửa; nhắc mentor 48 giờ, tự hủy 7 ngày (đề xuất bh)"
        object cancelRequest "mentee xin dừng: reason, requestedAt, rejectedAt, rejectNote (đề xuất bh)"
    }
    LEARNING_PATH_SESSION {
        ObjectId _id PK
        ObjectId pathId FK "→ LEARNING_PATH"
        int order "UK cùng pathId, attempt"
        string title
        array objectives
        array shrmKeys "key SHRM/DDI (LP-01)"
        int shareAmount "VND; học lại miễn phí = 0"
        enum status "planned|pending_payment|scheduled|done|cancelled"
        ObjectId bookingId FK,UK "→ BOOKING"
        int attempt "1 = lần đầu"
        ObjectId retakeOf FK "→ LEARNING_PATH_SESSION"
        enum outcome "passed|not_passed|null"
        object feedback "summary, strengths[], improvements[], scores[] {shrmKey, score 0–5|null, note}, frameworkVersion, suggestedOutcome (LP-13)"
        date doneAt
        string supplementaryNote "buổi bổ sung có phí (LP-13)"
        string paymentRef "mã PI… buổi bổ sung (A-04)"
        date paidAt
        ObjectId disputeReportId FK "→ REPORT, khiếu nại buổi bổ sung (A-04)"
        enum disputeResolution "''|waived|kept — Admin xử lý khiếu nại (đề xuất bh)"
        date disputeResolvedAt
        bool candidateAbsent "mentor ghi mentee vắng mặt (đề xuất bh)"
        date mentorReminderSentAt "nhắc mentor sau 24 giờ chờ (đề xuất bh)"
        date adminEscalatedAt "báo Admin sau 72 giờ chờ (đề xuất bh)"
        date proposedAt
    }
```

Booking của buổi lộ trình gắn `learningPathId` + `learningPathSessionId`, không gắn `mentorshipRequestId`, và ghi sẵn field tiền (`paymentStatus: paid`, `price = totalAmount = shareAmount`, `platformFee = round(shareAmount × rate)`, `vat = 0`, `paymentMethod: learning_path`) bằng `utils/learningPathBookingMoney.js`. Buổi đánh giá 0đ là Booking `sessionType: assessment`, mọi field tiền bằng 0. Báo cáo tài chính booking loại cả hai (`EXCLUDE_LEARNING_PATH_BOOKINGS`).

---

## A3. Tin tuyển dụng (capstone FA26, JB-01)

```mermaid
erDiagram
    COMPANY ||--o{ JOB_POST : "đăng"
    COMPANY_RUBRIC |o--o{ JOB_POST : "chấm buổi luyện theo job"
    USER ||--o{ JOB_POST : "Company Mod tạo (createdBy)"
    JOB_POST |o--o{ MENTORSHIP_REQUEST : "gắn job (tùy chọn)"
    JOB_POST |o--o{ LEARNING_PATH : "gắn job (tùy chọn)"
    JOB_POST {
        ObjectId _id PK
        ObjectId companyId FK "→ COMPANY"
        string title
        string roleCategory "key trong config/roleCategories.json"
        enum level "intern|fresher|junior|middle|senior|lead"
        enum employmentType "full_time|part_time|contract|internship"
        enum workMode "onsite|hybrid|remote"
        string location
        string salaryRange
        string description
        array requiredCompetencies "{shrmKey (LP-01), minLevel 1..5}, không trùng key"
        array requiredSkills
        ObjectId rubricId FK "→ COMPANY_RUBRIC approved, cùng công ty + roleCategory"
        enum status "draft|published|closed|hidden"
        date closesAt "null = không hạn"
        date publishedAt
        date closedAt
        enum closedReason "''|company|expired"
        ObjectId createdBy FK "→ USER"
        ObjectId updatedBy FK "→ USER"
        object practiceProgram "CP-02: enabled, price, rounds[] {order, name, durationMinutes, description, rubricId}, availableSlots, blockedDates, recurringSchedule"
    }
    JOB_POST ||--o{ APPLICATION : "nhận đơn (JB-08)"
    USER ||--o{ APPLICATION : "ứng viên nộp"
    COMPANY ||--o{ APPLICATION : "Company Mod xử lý (JB-09)"
    CV_DOCUMENT |o--o{ APPLICATION : "CV chọn khi nộp"
    APPLICATION {
        ObjectId _id PK
        ObjectId jobPostId FK "→ JOB_POST"
        ObjectId companyId FK "→ COMPANY"
        ObjectId candidateId FK "→ USER (customer)"
        ObjectId cvId FK "→ CV_DOCUMENT"
        string candidateName "giữ lại sau khi rút"
        string jobTitle
        object consent "given, at, scope, version (NFR-06)"
        object snapshot "candidate, profile (PR-07), cv, companyMetrics (JB-19); null sau khi rút"
        enum status "submitted|viewed|shortlisted|rejected|withdrawn"
        array history "status, at, by, note"
        date submittedAt
        date viewedAt
        date decidedAt
        date withdrawnAt
    }
```

### Hồ sơ ứng viên (PR-01, gộp năng lực PR-06)

```mermaid
erDiagram
    USER ||--o| CANDIDATE_PROFILE : "1 hồ sơ"
    CANDIDATE_PROFILE |o--o| CV_DOCUMENT : "CV mặc định"
    INTERVIEW_SESSION }o--o{ CANDIDATE_PROFILE : "nguồn ai_interview"
    LEARNING_PATH_SESSION }o--o{ CANDIDATE_PROFILE : "nguồn mentor_session"
    ENROLLMENT }o--o{ CANDIDATE_PROFILE : "nguồn course (không cho mức)"
    USER ||--o{ CV_DOCUMENT : "kho CV (PR-02)"
    CV_DOCUMENT |o--o{ CV_DOCUMENT : "nhân bản (parentCvId)"
    CV_ANALYSIS |o--o{ CV_DOCUMENT : "lastAnalysisId"
    CANDIDATE_PROFILE {
        ObjectId _id PK
        ObjectId userId FK,UK "→ USER"
        string headline
        string targetRole
        array targetRoles
        ObjectId defaultCvId FK "→ CV_DOCUMENT"
        array competencies "{key LP-01, level 0–5|null, evidenceCount, sources[] {type, refId, title, level, at}}"
        string competenciesVersion "pr06-v1"
        date competenciesComputedAt
        bool isVerified
    }
    CV_DOCUMENT {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        string title
        string targetRole
        string fileName
        string fileUrl "Cloudinary hoặc /uploads"
        object content "personalInfo, summary, experiences[], educations[], skills[], projects[], certifications[] (editor PR-13)"
        array skills
        int version "+1 mỗi lần sửa nội dung"
        ObjectId parentCvId FK "→ CV_DOCUMENT (bản gốc khi nhân bản)"
        bool isDefault "1 CV mặc định mỗi user, đồng bộ CANDIDATE_PROFILE.defaultCvId"
        bool isValidCv "false thì chặn ứng tuyển / mua gói luyện"
        ObjectId lastAnalysisId FK "→ CV_ANALYSIS"
    }
```

`sources[].refId` là tham chiếu đa hình theo `type` (InterviewSession, LearningPathSession, Course), không có FK.

Rubric chỉ được gắn khi `approved`, cùng `companyId` và cùng `roleCategory` với job (kiểm ở service, không có ràng buộc DB). `MentorshipRequest.jobPostId`, `LearningPath.jobPostId` đã có từ LP-05/LP-03 và trỏ tới model này.

### Công ty · Rubric · Lời mời Company Moderator (CO-01, CO-02, CO-07)

Chỉ liệt kê field gốc của `COMPANY` (CO-01, CO-02); field gói luyện ở mục A4.

```mermaid
erDiagram
    COMPANY ||--o{ COMPANY_INVITE : "mời Company Mod"
    USER |o--o{ COMPANY_INVITE : "Admin mời (invitedBy)"
    COMPANY ||--o{ COMPANY_RUBRIC : "soạn rubric"
    USER |o--o{ COMPANY_RUBRIC : "Company Mod tạo / Platform Mod duyệt"
    QUESTION_BANK }o--o{ COMPANY_RUBRIC : "criteria[].questionIds"
    COMPANY {
        ObjectId _id PK
        string name
        string slug UK
        enum status "active|suspended"
        object rubricSharingConsent "acceptedAt, acceptedBy → USER, termsVersion (CO-02, lần đồng ý đầu)"
    }
    COMPANY_INVITE {
        ObjectId _id PK
        ObjectId companyId FK "→ COMPANY"
        string email "chữ thường"
        string tokenHash "sha256 của token, không lưu token gốc"
        enum status "pending|accepted|revoked|expired"
        date expiresAt "tạo + 7 ngày"
        date acceptedAt
        date rubricTermsAcceptedAt "đồng ý điều khoản rubric ẩn danh (CO-02)"
        string rubricTermsVersion
        ObjectId invitedBy FK "→ USER (admin)"
    }
    COMPANY_RUBRIC {
        ObjectId _id PK
        ObjectId companyId FK "→ COMPANY"
        string roleCategory "key trong config/roleCategories.json"
        string title
        int version "tăng dần theo companyId + roleCategory"
        enum status "draft|pending_review|approved|rejected|archived"
        array criteria "{name, shrmKey (LP-01), weight 1–100, levels mô tả mức 0–5, questionIds → QUESTION_BANK}"
        date submittedAt "lần gửi duyệt gần nhất (AI-07)"
        object moderationNote "reviewedBy → USER, reviewedAt, comment"
        object aiReview "CO-09: status pending|done|failed, summary, flags[], model, promptVersion, contentHash, at"
        ObjectId createdBy FK "→ USER"
    }
```

`COMPANY_INVITE` không trỏ tới tài khoản được tạo: nhận lời mời thì tạo (hoặc cập nhật) `USER` role `company_moderator` với `User.companyId` = `companyId` của lời mời. Mỗi `companyId` + `roleCategory` tối đa 1 rubric `approved` (kiểm ở `ModeratorRubricController.approve`, không có unique index; index thường `{companyId, roleCategory, status}`). Trọng số tổng 100 và đủ mô tả 6 mức chỉ kiểm lúc gửi duyệt. Trạng thái: [STATE_MACHINES.md](STATE_MACHINES.md) mục 21–23.

---

## A4. Company Interview Practice (capstone FA26, CP-02)

Gói luyện quy trình phỏng vấn của công ty (đơn V4: C-11, CM-05, CM-06, A-06). Quy trình khai báo trên `JOB_POST.practiceProgram`; ứng viên mua trọn gói thì tạo `COMPANY_PRACTICE` và một `COMPANY_PRACTICE_ROUND` cho mỗi vòng. Không dùng `BOOKING` (quyết định F1). Chỉ liệt kê field mới của `COMPANY`.

```mermaid
erDiagram
    COMPANY ||--o{ COMPANY_PRACTICE : "bán gói"
    JOB_POST ||--o{ COMPANY_PRACTICE : "quy trình của job"
    USER ||--o{ COMPANY_PRACTICE : "ứng viên mua"
    CV_DOCUMENT ||--o{ COMPANY_PRACTICE : "CV gửi công ty (Q11)"
    COMPANY_PRACTICE ||--|{ COMPANY_PRACTICE_ROUND : "các vòng"
    COMPANY_RUBRIC |o--o{ COMPANY_PRACTICE_ROUND : "chấm vòng (Q9)"
    COMPANY {
        object payoutAccount "bankName, accountNumber, accountName"
        object finance "availableBalance, clearingBalance, pendingBalance, totalEarned"
    }
    COMPANY_PRACTICE {
        ObjectId _id PK
        ObjectId candidateId FK "→ USER"
        ObjectId companyId FK "→ COMPANY"
        ObjectId jobPostId FK "→ JOB_POST"
        ObjectId cvId FK "→ CV_DOCUMENT, bắt buộc"
        object cvSnapshot "chỉ có khi CV đã bị xóa khỏi kho"
        object consent "given, at, scope, version"
        string jobTitle
        array roundsSnapshot "{order, name, durationMinutes, description, rubricId}, ≥ 1 vòng"
        int totalAmount "VND"
        number platformFeeRate "phí lúc mua; 0 từ 17/12/2026"
        string paymentRef "mã PI… (CP-06)"
        enum status "pending_payment|active|completed|cancelled"
        date paidAt
        date completedAt
        date cancelledAt
        string cancelReason
        ObjectId cancelledBy FK "→ USER"
    }
    COMPANY_PRACTICE_ROUND {
        ObjectId _id PK
        ObjectId practiceId FK "→ COMPANY_PRACTICE"
        ObjectId candidateId FK "→ USER (chép từ gói)"
        ObjectId companyId FK "→ COMPANY (chép từ gói)"
        ObjectId jobPostId FK "→ JOB_POST (chép từ gói)"
        int order
        string name
        int durationMinutes "15–240"
        ObjectId rubricId FK "→ COMPANY_RUBRIC"
        enum status "locked|open|scheduled|done|cancelled"
        string date "cùng định dạng Booking"
        string timeSlot
        enum outcome "passed|not_passed|null"
        array rubricScores "{criterionKey, criterionName, shrmKey, weight, score 0–5, note}"
        object feedback "summary, strengths[], improvements[]"
        string interviewerName "chữ, không phải tài khoản"
        int shareAmount "LP-09"
        int platformFee
        date staleFlaggedAt "Q17"
        object guestLink "tokenHash, tokenEnc, expiresAt, issuedAt, issuedBy (Q19)"
        date companyEarningsCreditedAt
        date earningsClearAt
        date earningsClearedAt
    }
```

## A5. Phỏng vấn AI có cấu trúc (GĐ 8, IV-01)

Danh mục kỹ năng và hồ sơ kỹ năng theo vai trò cho phỏng vấn AI cấp fresher (REQ AIS-01, AIS-05). Không có khóa ngoại ObjectId: liên kết bằng key chuỗi (`skillKey` → `SKILL.key`, `priorityCompetencies` → key bộ tiêu chí LP-01, `roleCategory` → `config/roleCategories.json`). Dữ liệu đồng bộ từ `backend/src/data/interview/fresher/` bằng `npm run db:sync-interview-skills`.

```mermaid
erDiagram
    ROLE_SKILL_PROFILE ||--|{ PROFILE_SKILL : "«embedded» skills"
    ROLE_SKILL_PROFILE ||..o{ INTERVIEW_SCRIPT : "cùng roleCategory + level (IV-04)"
    INTERVIEW_SCRIPT ||--|{ SCRIPT_STAGE : "«embedded» stages"
    USER |o--o{ INTERVIEW_SCRIPT : "createdBy, approvedBy"
    INTERVIEW_SCRIPT ||..o{ INTERVIEW_SESSION : "plan.scriptId (IV-08)"
    USER |o--o{ SYSTEM_SETTING : "updatedBy (IV-18)"
    SKILL ||--o{ PROFILE_SKILL : "skillKey (chuỗi)"
    SKILL {
        ObjectId _id PK
        string key "UK, ^[a-z][a-z0-9_]*$"
        string name
        enum type "technical|competency"
        array aliases "chữ thường, NFC"
        array roleCategories "key roleCategories.json"
        enum status "active|archived"
    }
    ROLE_SKILL_PROFILE {
        ObjectId _id PK
        string roleCategory "UK cùng level"
        enum level "fresher"
        array priorityCompetencies "key LP-01"
        object salaryBands "basicMax < standardMax < advancedMax"
        enum status "active|archived"
    }
    INTERVIEW_SCRIPT {
        ObjectId _id PK
        string roleCategory "UK cùng level + version"
        enum level "fresher"
        int version
        enum status "draft|pending_review|approved|archived"
        string reviewNote
        ObjectId approvedBy FK "→ USER"
        string seedId "UK khi có"
    }
    SCRIPT_STAGE {
        enum stage "opening|cv_experience|technical|behavioral|company|closing"
        int order
        object questionCount "free, pro"
        bool scored
        int answerTimeSec
        string transitionLineKey
        object difficultyRule "basic|standard|advanced → free[], proExtra[]"
    }
    SYSTEM_SETTING {
        ObjectId _id PK
        string key "UK, ví dụ interview.silenceCheckAfterSec"
        mixed value "khoảng hợp lệ ở config/systemSettings.js"
        ObjectId updatedBy FK "→ USER"
    }
    PROFILE_SKILL {
        string skillKey "→ SKILL.key"
        number weight "0-1, tổng = 1"
        bool isCore
    }
```

## B. Khóa học · Giỏ hàng · Đánh giá

```mermaid
erDiagram
    MENTOR ||--o{ COURSE : "sở hữu"
    COURSE ||--o{ MODULE : "«embedded» modules"
    MODULE ||--o{ LESSON : "«embedded» lessons"
    USER ||--o{ ENROLLMENT : "ghi danh"
    COURSE ||--o{ ENROLLMENT : "có"
    ENROLLMENT ||--o{ LESSON_NOTE : "«embedded» ghi chú"
    ENROLLMENT ||--o| PAYMENT : "type=course"
    USER ||--o| CART : "có"
    CART }o--o{ COURSE : "courseIds[]"
    USER ||--o{ CART_ORDER : "đặt"
    CART_ORDER ||--|{ CART_ORDER_ITEM : "«embedded» items"
    CART_ORDER_ITEM }o--|| COURSE : "mua"
    CART_ORDER_ITEM ||--|| ENROLLMENT : "tạo"
    COURSE ||--o{ COURSE_QA : "hỏi đáp"
    USER ||--o{ COURSE_QA : "hỏi"
    COURSE_QA ||--o{ QA_ANSWER : "«embedded» answers"
    USER ||--o{ REVIEW : "viết"
    REVIEW }o--o| MENTOR : "targetType=mentor"
    REVIEW }o--o| COURSE : "targetType=course"

    COURSE {
        ObjectId _id PK
        ObjectId mentorId FK "→ MENTOR"
        string title
        enum level "basic|intermediate|advanced"
        array topics "Technical|Behavioral|Resume|Negotiation|Other"
        number price
        number discountPrice
        bool isFree "tự tính từ price"
        enum status "draft|pending_review|pending_update|published|archived"
        mixed pendingUpdate "bản sửa chờ duyệt"
        object adminReview "reason, reviewedBy → USER (moderator), lastAction"
        object aiPrescreen "AI-08: status pending|done|failed, score, summary, flags[], target, model, promptVersion, contentHash, at"
        object settings "autoEnroll, certificateEnabled, qaEnabled"
        object stats
        int totalLessons "tự tính"
        int totalDurationMinutes "tự tính"
        date publishedAt
    }
    MODULE {
        ObjectId _id PK
        string title
        int order
    }
    LESSON {
        ObjectId _id PK
        string title
        enum type "video|document|quiz"
        string videoUrl
        string documentUrl
        int durationMinutes
        bool isFree "xem thử"
        int order
    }
    ENROLLMENT {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        ObjectId courseId FK "→ COURSE"
        ObjectId cartOrderId FK "→ CART_ORDER"
        array completedLessons "→ LESSON._id"
        int progressPercent
        bool isCompleted
        string certificateUrl
        number pricePaid
        number platformFee
        enum paymentStatus "pending|paid"
        string paymentRef "UK khi pending"
        date earningsClearAt
    }
    LESSON_NOTE {
        ObjectId lessonId "→ LESSON"
        string content
    }
    CART {
        ObjectId _id PK
        ObjectId userId FK,UK "→ USER"
        array courseIds "→ COURSE"
    }
    CART_ORDER {
        ObjectId _id PK
        ObjectId userId FK "→ USER; UK khi active"
        string orderRef UK "nội dung CK"
        number totalAmount
        string couponCode
        enum status "preparing|pending|paid|expired"
        bool active
        date paymentExpiresAt
        ObjectId confirmedBy FK "→ USER (admin)"
    }
    CART_ORDER_ITEM {
        ObjectId courseId FK "→ COURSE"
        ObjectId enrollmentId FK "→ ENROLLMENT"
        number originalPrice
        number price
        number platformFee
    }
    COURSE_QA {
        ObjectId _id PK
        ObjectId courseId FK "→ COURSE"
        ObjectId lessonId "→ LESSON"
        ObjectId userId FK "→ USER"
        string question
        bool isAnswered
        bool isPinned
    }
    QA_ANSWER {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        bool isMentor
        string content
    }
    REVIEW {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        enum targetType "mentor|course"
        ObjectId targetId FK "đa hình"
        ObjectId bookingId FK "→ BOOKING"
        int rating "1-5"
        string comment
        object reply
        bool isVisible
    }
```

---

## C. AI · Kiểm duyệt (Moderator HITL)

```mermaid
erDiagram
    USER ||--o{ CV_ANALYSIS : "phân tích"
    USER ||--o{ INTERVIEW_SESSION : "phỏng vấn"
    INTERVIEW_SESSION ||--|{ INTERVIEW_QUESTION : "«embedded» questions"
    INTERVIEW_SESSION ||--o{ INTERVIEW_ANSWER : "«embedded» answers"
    INTERVIEW_SESSION ||--o| FEEDBACK : "«embedded» feedback"
    QUESTION_BANK |o--o{ INTERVIEW_QUESTION : "questionBankId"
    QUESTION_BANK |o--o{ INTERVIEW_ANSWER : "questionBankId"
    INTERVIEW_SESSION |o--o{ QUESTION_BANK : "provenance.originSessionId"
    QUESTION_BANK ||--o{ QB_HISTORY : "«embedded» history"
    USER ||--o{ REPORT : "báo cáo"
    REPORT |o--o| MODERATION_ITEM : "refs.reportId"
    INTERVIEW_SESSION |o--o{ MODERATION_ITEM : "refs.sessionId"
    QUESTION_BANK |o--o{ MODERATION_ITEM : "refs.questionBankId"
    USER |o--o{ MODERATION_ITEM : "assignee (moderator)"
    PROMPT_VERSION |o..o{ INTERVIEW_QUESTION : "promptVersion (chuỗi)"
    PROMPT_VERSION |o..o{ FEEDBACK : "promptVersion (chuỗi)"
    PROMPT_VERSION |o..o{ QUESTION_BANK : "generatedBy/provenance.promptVersion"
    USER |o--o{ PROMPT_VERSION : "activatedBy"

    CV_ANALYSIS {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        string cvFileName
        string cvFileUrl
        string jdText
        enum mode "jd|field"
        enum tier "basic|full|suggestions"
        object result "skills, match.score, scores, suggestions"
        enum status "processing|completed|failed|legacy_mock"
        enum planAtTime "free|pro|enterprise"
        object meta "llmProvider, pythonEndpoint, fallbackTriggered, promptVersion (cvp-hex, đề xuất bd)"
        enum feedback_rating "helpful|not_helpful"
    }
    INTERVIEW_SESSION {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        enum hrGender "male|female"
        string planAtTime
        int questionsAllowed "3 free / 5 Pro; có câu doanh nghiệp: 5 free / 7 Pro (JB-06); buổi theo kịch bản = số câu kế hoạch (IV-08)"
        array companyQuestions "questionId, companyId, jobPostId, rubricId (JB-06)"
        object plan "scriptId FK → INTERVIEW_SCRIPT, scriptVersion, seed, tier, salaryBand, matchedSkills, skillsToAsk, questionGaps (IV-08), silence {silenceCheckAfterSec, repromptWaitSec, maxReprompts} (IV-18), probesEnabled (IV-15); null ở buổi cũ"
        string inferredRole
        string inferredSeniority
        object competencyProfile
        object behavioralSummary
        enum status "in_progress|completed|abandoned"
        int totalDurationSeconds
        string shareToken
        date feedbackGeneratedAt
        enum evaluationStatus "awaiting_ai|pending_review|finalized|null (IV-11)"
        object aiDraftEvaluation "AI chấm nháp, chỉ moderator xem"
        object finalEvaluation "moderator chốt"
    }
    INTERVIEW_QUESTION {
        string id
        enum layer "theory|project|behavior"
        enum seniority "intern|junior|middle|senior"
        string competencyId
        string question
        object starGuidance
        ObjectId questionBankId FK "→ QUESTION_BANK"
        enum source "baseline|company|llm_followup (JB-06; rỗng ở session cũ)"
        string promptVersion
    }
    INTERVIEW_ANSWER {
        int questionIndex
        string transcript
        int durationSeconds
        ObjectId questionBankId FK "→ QUESTION_BANK"
        bool evaluationIncomplete
        array incompleteFields
        object moderatorOverride "scores, overall, shrmLevel, by → USER"
        array rubricScores "criterionKey, criterionName, shrmKey, weight, score 0-5, evidenceQuote (JB-07, chỉ câu doanh nghiệp)"
        object rubricScoring "status scored|no_answer|failed, rubricId, companyId, promptVersion, model, scoredAt (JB-07)"
        array redFlags
        object behavioralData
        enum responseStatus "answered|no_response|skipped|null (IV-10)"
        array interactionEvents "type, at (IV-10)"
        object probe "key, text, reason, promptVersion, selectedAt, transcript, durationSeconds (IV-15, tối đa 1 / câu)"
    }
    FEEDBACK {
        int overallScore "0-100"
        int communication
        int confidence
        int structure
        int content
        array perQuestion "score, badge, scores 0-5, shrmLevel"
        bool isLockedForFree
        string promptVersion
    }
    QUESTION_BANK {
        ObjectId _id PK
        string text
        string textHash "UK cùng orgId"
        enum language "vi|en"
        enum layer
        enum seniority "fresher|intern|junior|middle|senior"
        string competencyId
        string roleCategory "rỗng = câu dùng chung (IV-02)"
        enum stage "opening|cv_experience|technical|behavioral|company|closing|null (IV-02)"
        enum questionType "IV-02"
        enum difficulty "basic|standard|advanced|null (IV-02)"
        array skillKeys "→ SKILL.key (IV-02)"
        object answerGuide "keyPoints, redFlags (IV-02)"
        int answerTimeSec
        bool scored
        number scoreWeight
        string seedId "UK khi có (IV-02)"
        enum source "baseline|llm_followup|moderator|org_template|platform_seed|ai_generated|moderator_authored|enterprise_template"
        ObjectId orgId FK "→ COMPANY"
        ObjectId jobPostId FK "→ JOB_POST, câu doanh nghiệp (CO-05)"
        enum status "draft|pending_review|pending_platform_review|approved|rejected|deprecated"
        object review "by → USER, at, note"
        object deprecation "by → USER, reason"
        array revisions
        object provenance "originSessionId, llmModel, promptVersion"
        object stats "timesServed, avgAnswerScore, flagCount"
        ObjectId createdBy FK "→ USER"
    }
    QB_HISTORY {
        enum action "create|approve|reject|edit|deprecate|restore"
        ObjectId actorId FK "→ USER"
        string reason
        string previousQuestion
        date at
    }
    REPORT {
        ObjectId _id PK
        ObjectId reportedBy FK "→ USER"
        enum targetType "mentor|booking|review|course|interview_question|interview_evaluation|job_post"
        ObjectId targetId FK "đa hình"
        int questionIndex "chỉ cho báo cáo AI"
        enum reason "late|unprofessional|inappropriate|no_show|fraud|misleading|discriminatory|other"
        enum reasonCode "irrelevant|inaccurate_scoring|hallucination|offensive|other"
        enum status "pending|reviewing|resolved|dismissed"
        ObjectId resolvedBy FK "→ USER"
    }
    MODERATION_ITEM {
        ObjectId _id PK
        enum type "question_report|evaluation_report|evaluation_incomplete|course_prescreen|job_post_report|session_review|cv_analysis_report"
        enum status "open|in_review|resolved|dismissed"
        enum priority "low|normal|high"
        int priorityRank "tự tính"
        ObjectId refs_sessionId FK "→ INTERVIEW_SESSION"
        int refs_questionIndex
        ObjectId refs_questionBankId FK "→ QUESTION_BANK"
        ObjectId refs_courseId FK "→ COURSE (course_prescreen)"
        ObjectId refs_cvAnalysisId FK "→ CV_ANALYSIS (cv_analysis_report, đề xuất bd)"
        ObjectId refs_reportId FK,UK "→ REPORT"
        ObjectId refs_userId FK "→ USER"
        object snapshot "questionText, transcript, aiEvaluation"
        ObjectId assignee FK "→ USER (moderator)"
        object resolution "action dismiss|deprecate_question|edit_question|override_score|hide_job|finalize_session"
    }
    PROMPT_VERSION {
        ObjectId _id PK
        string key "evaluation|question_gen (AI-02)"
        string version UK "<tiền tố>-vN, duy nhất toàn bảng"
        object template "phần → chuỗi|mảng chuỗi; null nếu legacy"
        array fewShotExamples "input, output, note"
        bool active "tối đa 1 bản mỗi key"
        bool legacy "chuỗi cũ không còn nội dung"
        date activatedAt
        ObjectId activatedBy FK "→ USER"
        array activations "AI-07: at, by, previousVersion, note, via (proposal|rollback|script, đề xuất bd) — mỗi lần bật"
        string note
    }
    AI_IMPROVEMENT_PROPOSAL {
        ObjectId _id PK
        enum target "question_gen|evaluation (AI-03)"
        enum kind "few_shot|prompt_change|calibration|rubric_anchor|example_removal"
        ObjectId requestedBy FK "→ USER (example_removal, đề xuất bd)"
        string groupKey "competencyId | roleCategory | _general"
        enum status "proposed|approved|rejected|rolled_back"
        string summary
        array evidence_moderationItemIds FK,UK "→ MODERATION_ITEM, mỗi item 1 đề xuất"
        int evidence_overrideCount
        number evidence_avgScoreDelta "điểm moderator − điểm AI (0–5)"
        object before "promptKey, version, fewShotExamples"
        object after "promptKey, version (→ PROMPT_VERSION chưa bật), fewShotExamples"
        object backtest "AI-04: độ lệch trước/sau so với điểm chuẩn AI-01 (mae, bias, verdict)"
        object review "by → USER, at, note"
    }
```

---

## D. Thông báo · Nhật ký · Vận hành

```mermaid
erDiagram
    USER ||--o{ NOTIFICATION : "nhận"
    USER ||--o{ ACTIVITY : "hoạt động"
    USER ||--o{ USER_EVENT : "tracking FE"
    USER |o--o{ SECURITY_LOG : "sự kiện bảo mật"
    USER |o--o{ COST_EVENT : "chi phí AI (userId dạng string)"

    NOTIFICATION {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        enum type "booking_* | payment_* | plan_* | course_* | feedback | system | learning_path_* | application_* | company_invite | rubric_* | job_post_hidden | ai_improvement_proposed | interview_feedback_ready | mentor_application_submitted | payout_requested | company_practice_* | new_booking_request | new_review | certificate_ready"
        string title
        string body
        bool isRead
        object metadata "bookingId, mentorId, courseId, learningPathId, learningPathSessionId, jobPostId, applicationId, companyId, rubricId, proposalId, actionUrl"
    }
    ACTIVITY {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        enum type "interview_completed|cv_analyzed|booking_*|course_*|plan_upgraded|review_submitted"
        string description
        object metadata "refId, refModel"
    }
    USER_EVENT {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        enum type "page_view|action"
        string route
        string action
        int durationMs
    }
    SECURITY_LOG {
        ObjectId _id PK
        ObjectId userId FK "→ USER"
        enum type "prompt_injection_attempt|rate_limit_hit|suspicious_output|admin_action|moderator_action|company_moderator_action|mentor_action"
        object details
        string ipAddress
    }
    COST_EVENT {
        ObjectId _id PK
        string kind "llm_call|tts_elevenlabs|avatar_video_did|rubric_scoring|course_prescreen"
        string userId
        string model
        number costUsd
        number costVnd
        bool fromCache
    }
    SEPAY_WEBHOOK_EVENT {
        ObjectId _id PK
        string sepayId UK "idempotency"
        number transferAmount
        string orderRef
        enum status "received|processed|ignored|unmatched|failed|held_inactive_account"
        enum entityType "cart|booking|booking_group|course|subscription|learning_path|company_practice (rỗng khi chưa khớp)"
        string entityId
        date receivedAt "QA-04, chỉ khi processed"
        date processedAt "QA-04"
        number processingMs "QA-04: processedAt − receivedAt"
    }
    ACHIEVEMENT {
        ObjectId _id PK "di sản, không route/service nào dùng"
        string title
        string content
        enum category "Tin tức|Hoạt động|Sự kiện"
        bool isPublished
        date date
    }
```

`SEPAY_WEBHOOK_EVENT` và `ACHIEVEMENT` không có khóa ngoại cứng: webhook khớp đối tượng qua `orderRef` → `Booking.paymentRef` / `Enrollment.paymentRef` / `CartOrder.orderRef` / `Payment.providerRef` (gói Pro, lộ trình, gói luyện công ty), rồi ghi lại `entityType` + `entityId`. Lộ trình (LP-10): `Payment.providerRef` phải trùng `LearningPath.paymentRef` và lộ trình còn `pending_payment`; `entityId` là id lộ trình. Gói luyện công ty (CP-06) khớp tương tự với `CompanyPractice.paymentRef`.

`ACHIEVEMENT`: file `models/Achievement.js` còn nhưng API `/api/achievements` và các trang tin tức đã gỡ ngày 25/11/2026; không route hay service nào đọc / ghi collection này.

---

## Bảng quan hệ và ràng buộc

| Quan hệ | Bội số | Cài đặt trong code |
|:--------|:------:|:-------------------|
| USER – MENTOR | 1 – 0..1 | `Mentor.userId` unique sparse; hook `User.post("save")` tự tạo/đồng bộ Mentor khi `role=mentor` |
| USER – SUBSCRIPTION | 1 – 0..1 | `Subscription.userId` unique |
| USER – CART | 1 – 0..1 | `Cart.userId` unique |
| USER – CART_ORDER (đang mở) | 1 – 0..1 | Partial unique `{userId}` khi `active: true` |
| MENTOR – BOOKING theo slot | — | Partial unique `{mentorId, date, timeSlot}` khi status ∈ pending/confirmed/in_progress → chống đặt trùng |
| MENTORSHIP_REQUEST – BOOKING | 0..1 – 0..n | Partial unique `{mentorshipRequestId}` (tên `mentorshipRequestId_regular_unique`) khi booking còn hiệu lực và `sessionType` ∈ mock_interview/cv_review/career_consulting/custom: tối đa 1 booking thường, buổi đánh giá 0đ (`assessment`) không bị chặn. Buổi lộ trình không gắn `mentorshipRequestId` (LP-02) |
| MENTORSHIP_REQUEST – LEARNING_PATH | 1 – 0..1 (chưa hủy) | Partial unique `{mentorshipRequestId}` (tên `mentorshipRequestId_open_unique`) khi `status` ≠ `cancelled` |
| LEARNING_PATH – LEARNING_PATH_SESSION | 1 – 1..n | Unique `{pathId, order, attempt}`: buổi học lại cùng `order`, `attempt` + 1 |
| LEARNING_PATH_SESSION – BOOKING | 0..1 – 0..1 | Partial unique `{bookingId}` khi có `bookingId` |
| Mã CK lộ trình đang chờ | — | Partial unique `LearningPath.paymentRef` khi `status=pending_payment` |
| JOB_POST + USER – APPLICATION | 1 – 0..1 | Unique `{jobPostId, candidateId}`: mỗi job mỗi người 1 đơn, rút rồi không nộp lại (JB-08). Company Mod chỉ đọc đơn có `consent.given` của công ty mình (JB-09, NFR-06) |
| COMPANY – JOB_POST | 1 – 0..n | Index `{companyId, status, updatedAt}`; mọi API `/api/company/jobs` lọc theo `companyId` của Company Mod (JB-01) |
| BOOKING – MENTOR_KNOWLEDGE | 1 – 0..1 | `MentorKnowledge.bookingId` unique |
| USER – COURSE (ENROLLMENT) | n – n | Unique `{userId, courseId}` |
| USER – REVIEW – target | — | Unique `{userId, targetType, targetId}`: mỗi người đánh giá một mentor/khóa một lần |
| PAYMENT – đối tượng | n – 1 | Đa hình `type` + `referenceModel` + `referenceId`; unique `{provider, type, referenceId}` |
| Mã chuyển khoản đang chờ | — | Partial unique `paymentRef` khi `paymentStatus=pending` (Booking, Enrollment) |
| REPORT (AI) – câu hỏi | — | Partial unique `{reportedBy, targetType, targetId, questionIndex}` khi có `questionIndex` → mỗi user báo một câu một lần |
| REPORT – MODERATION_ITEM | 1 – 0..1 | Partial unique `refs.reportId` |
| COURSE – MODERATION_ITEM (course_prescreen) | 1 – 0..1 | Partial unique `{type, refs.courseId}` khi `type=course_prescreen` (`course_prescreen_per_course`) → mỗi lần gửi duyệt cập nhật lại item của khóa (AI-08) |
| Đánh giá chưa đủ – MODERATION_ITEM | — | Partial unique `{type, refs.sessionId, refs.questionIndex}` khi `type=evaluation_incomplete` → upsert không nhân bản |
| QUESTION_BANK nội dung | — | Unique `{textHash, orgId}`: chuẩn hóa chữ thường, gộp khoảng trắng, bỏ dấu câu cuối |
| SEPAY_WEBHOOK_EVENT | — | Unique `sepayId` → webhook gửi lại không xử lý hai lần |
| PROMPT_VERSION – chuỗi `promptVersion` | 1 – 0..n | Không có FK: session và QuestionBank lưu nguyên chuỗi `version`. Unique `{key, version}` và unique `{version}` (`version_unique`, vì Quality Dashboard nhóm theo chuỗi không kèm key) |
| PROMPT_VERSION bản active | — | Partial unique `{key}` khi `active: true` (`key_single_active`) → mỗi key tối đa 1 bản active (AI-02) |
| MODERATION_ITEM – AI_IMPROVEMENT_PROPOSAL | n – 0..1 | Unique `evidence.moderationItemIds` (multikey, `evidence_item_unique`) → mỗi item làm bằng chứng cho tối đa 1 đề xuất (AI-03) |
| AI_IMPROVEMENT_PROPOSAL chờ duyệt | — | Partial unique `{target, kind, groupKey}` khi `status: proposed` (`group_single_proposed`) → mỗi nhóm tối đa 1 đề xuất chờ duyệt |
| USER + JOB_POST – COMPANY_PRACTICE | 1 – 0..1 đang chạy | Partial unique `{candidateId, jobPostId}` khi `status ∈ {pending_payment, active}` (`candidate_job_open_unique`) → mỗi ứng viên 1 gói đang chạy mỗi job (Q14); gói `completed` / `cancelled` thì mua lại được (CP-02) |
| COMPANY_PRACTICE mã CK đang chờ | — | Partial unique `paymentRef` khi `paymentRef > ""` và `status: pending_payment` (CP-02) |
| COMPANY_PRACTICE – COMPANY_PRACTICE_ROUND | 1 – 1..10 | Unique `{practiceId, order}`; công ty vắng thì mở lại chính vòng đó (CP-02) |
| JOB_POST khung giờ – COMPANY_PRACTICE_ROUND | 1 – 0..1 đã đặt | Partial unique `{jobPostId, date, timeSlot}` khi `status: scheduled` (`slot_scheduled_unique`) → mỗi khung giờ của job 1 vòng (CP-02) |
| COMPANY_PRACTICE_ROUND link khách | — | Partial unique `guestLink.tokenHash` khi khác rỗng; chỉ lưu hash (Q19, CP-02) |
| ROLE_SKILL_PROFILE – SKILL | 1 – 6..n kỹ năng kỹ thuật | Unique `{roleCategory, level}`; `skillKey` không trùng trong một hồ sơ; khớp alias CV/JD chỉ trong kỹ năng của hồ sơ (IV-01) |
| SKILL `key` | — | Unique; `type: competency` thì `key` phải có trong bộ tiêu chí LP-01 (IV-01) |
| QUESTION_BANK `seedId` – SKILL | — | Partial unique `seedId` (chỉ câu seed); `skillKeys` là key chuỗi của SKILL loại technical, kiểm khi moderator sửa (IV-02) |
| INTERVIEW_SCRIPT theo vai trò | 1 approved – 0..n bản khác | Partial unique `{roleCategory, level}` khi `approved`; duyệt bản mới thì bản approved cũ → `archived` (IV-04) |

## Thay đổi so với Conceptual ERD cũ

Conceptual ERD bản đầu (file `PROINTERVIEW_CONCEPTUAL.drawio`, đã xóa ngày 30/11/2026 vì lỗi thời) có 17 thực thể và ghi "chưa có role kiểm duyệt viên". Từ đó đến nay đã thêm:

- `User.role` có thêm `moderator`, `company_moderator` (tên cũ `enterprise`, đổi ở N-02/N-03).
- Collection mới: `QuestionBank`, `ModerationItem`, `MentorshipRequest`, `MentorKnowledge`, `Coupon`, `LearningPath`, `LearningPathSession` (capstone FA26, LP-03), `PromptVersion` (AI-02), `AIImprovementProposal` (AI-03).
- `Report` mở rộng `targetType` cho câu hỏi/đánh giá AI (`reasonCode` riêng).
- `InterviewSession.answers` có `evaluationIncomplete`, `moderatorOverride`; `questions`/`answers` trỏ `questionBankId`.
- `Course.adminReview.reviewedBy` giờ là moderator (route chuyển từ `/api/admin` sang `/api/moderator`).
