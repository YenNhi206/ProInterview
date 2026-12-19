# State Machine Diagrams — ProInterview

> Cập nhật: 2026-12-03 · nguồn: các hàm ghi `status` trong `backend/src/services`, `controllers`, `jobs`.
> Mỗi sơ đồ kèm bảng "chuyển → hàm/endpoint" để lần ngược về code. Khi thêm giá trị enum mới, cập nhật cả sơ đồ lẫn bảng.

Ký hiệu: `[*]` trạng thái đầu/cuối · nhãn mũi tên = sự kiện `[điều kiện]` / tác nhân.

---

## 1. Booking — `Booking.status`

```mermaid
stateDiagram-v2
    [*] --> pending : Ứng viên đặt lịch<br/>(chưa trả tiền)
    [*] --> confirmed : Đặt bằng rebook credit<br/>(paymentStatus=paid ngay)

    pending --> confirmed : Admin xác nhận CK<br/>hoặc SePay webhook khớp paymentRef
    pending --> confirmed : Mentor xác nhận<br/>[đã thanh toán]
    pending --> cancelled : Ứng viên hủy
    pending --> cancelled : Job stale sweep<br/>[chưa trả tiền & đã qua giờ bắt đầu]

    confirmed --> in_progress : Vào phòng họp<br/>[trong khung giờ, mentor đã check-in]
    in_progress --> confirmed : Vào phòng ngoài khung giờ<br/>(tự sửa trạng thái)
    in_progress --> completed : Mentor kết thúc buổi
    confirmed --> completed : Tự hoàn tất buổi cũ<br/>[đã trả tiền & quá giờ kết thúc & mentor đã check-in & không có báo vắng đang mở]

    confirmed --> cancelled : Ứng viên hủy<br/>(hoàn % theo thời điểm hủy)<br/>[đã trả tiền thì chỉ trước giờ bắt đầu]
    confirmed --> cancelled : Mentor hủy
    cancelled --> confirmed : Ứng viên chọn "đổi lịch"<br/>[mentor hủy ≥ 24h, resolution=awaiting_user]
    confirmed --> confirmed : Mentor dời lịch<br/>(ghi rescheduleHistory)

    confirmed --> no_show : Báo vắng mặt<br/>(admin / ứng viên báo mentor)
    in_progress --> no_show : Báo vắng mặt

    completed --> [*]
    cancelled --> [*]
    no_show --> [*]
```

| Chuyển | Hàm (`services/bookingsService.js` trừ khi ghi khác) | Endpoint |
|:-------|:------------------------------------------------------|:---------|
| `[*] → pending / confirmed` | `createBooking` | `POST /api/bookings` |
| `pending → confirmed` (thanh toán) | `confirmBankTransferPaymentByAdmin` (SePay gọi lại cùng hàm qua `sepayWebhookService`) | `PATCH /api/admin/bookings/:id/confirm-transfer-payment`, `POST /api/payments/webhook/sepay` |
| `pending → confirmed` (mentor) | `confirmMentorBooking` — chặn nếu chưa qua cổng thanh toán | `PATCH /api/bookings/:id/confirm` |
| `confirmed ⇄ in_progress` | `startBookingMeeting` → `prepareBookingForMeetingEntry` | `PATCH /api/bookings/:id/start`, `/mentor/:id/start` |
| `in_progress → completed` | `completeMentorBooking` | `PATCH /api/bookings/:id/complete` |
| `confirmed / in_progress → completed` (tự động) | `maybeAutoCompleteStaleBooking` — chỉ khi đã trả tiền, mentor đã check-in (`mentorCheckInAt`), không có báo cáo no-show đang mở (`hasOpenNoShowDispute`), A-04, và đã qua giờ kết thúc **24 giờ** (`AUTO_COMPLETE_GRACE_MINUTES`, A-03); không áp dụng buổi lộ trình và buổi đánh giá 0đ. Chạy khi mở trang buổi và trong job stale sweep (`autoCompleteOverdueBooking`, thông báo mentor và học viên). Admin bác báo vắng thì chốt ngay (mốc 30 phút) | — |
| `* → cancelled` (ứng viên) | `cancelMyBooking` + `applyUserCancellationLedger` | `DELETE /api/bookings/:id` |
| `* → cancelled` (mentor) | `cancelMentorBooking` — đặt `mentorCancelResolution` = `late_cancel_refund` (< 24h) hoặc `awaiting_user` (≥ 24h) | `PATCH /api/bookings/mentor/:id/cancel` |
| `pending`/`confirmed` → `cancelled` (admin khóa cố vấn) | `cancelBookingsOfSuspendedMentor` — chỉ buổi chưa bắt đầu; đã trả → `cancelledBy: "mentor"`, `mentorCancelResolution` = `mentor_suspended_refund`, `paymentStatus` = `refund_pending` (hoàn 100%); chưa trả → `failed`; buổi lộ trình / đánh giá 0đ đóng như mentor hủy. Bỏ qua buổi đang diễn ra và buổi đã báo chuyển khoản chưa xác nhận | `PATCH /api/admin/mentors/:id/status` (`isActive: false`)
| `cancelled → confirmed` | `resolveMentorCancelBooking` (choice `reschedule`) | `PATCH /api/bookings/:id/mentor-cancel-resolution` |
| `confirmed → confirmed` (dời) | `rescheduleMentorBooking` | `PATCH /api/bookings/mentor/:id/reschedule` |
| `* → no_show` | `processBookingNoShow` — ứng viên báo mentor vắng mà mentor **đã check-in** thì không đổi status, không hoàn: mở `Report` (`targetType: booking`, `reason: no_show`) cho Admin, response `disputed: true` (A-04) | `POST /api/bookings/:id/report-no-show` |
| `pending → cancelled` (job) | `jobs/bookingStaleSweepJob.js` — đồng thời `Payment` pending → `cancelled` | — |

**Lưu ý:**
- Ứng viên **không** tự đổi lịch: `rescheduleMyBooking` luôn trả 400 theo chính sách (hủy rồi đặt lại).
- Giá trị `rescheduled` còn trong enum nhưng **không hàm nào ghi** — chỉ được đọc ở `dashboardStatsService`. Có thể dọn khi refactor.
- Booking đã trả tiền nhưng quá giờ mà chưa kết thúc: job stale sweep gắn `staleFlaggedAt` sau giờ kết thúc + 60 phút để admin xử lý; từ 24 giờ sau giờ kết thúc, buổi đủ điều kiện tự chốt ở dòng trên thì job đổi sang `completed` (A-03). Buổi mentor chưa check-in không bao giờ tự chốt.
- Hai lựa chọn còn lại khi mentor hủy ≥ 24h: `change_mentor` → sinh `rebookCreditStatus=available`; `refund` → `paymentStatus=refund_pending`. Lựa chọn được chiếm bằng cập nhật có điều kiện `mentorCancelResolution: awaiting_user` (`claimMentorCancelChoice`), nên hai request song song chỉ một thắng (A-04). Credit đổi mentor cũng được chiếm có điều kiện (`available → consumed`) trước khi tạo booking mới, và chỉ dùng được khi booking nguồn còn `paymentStatus: paid`.
- Ứng viên **không hủy được** booking đã trả tiền từ giờ bắt đầu trở đi (kể cả `in_progress`); mentor không tới thì dùng báo no-show (A-04).
- Mentor check-in (`recordMentorMeetingCheckIn`) chỉ trong khung giờ vào phòng: 15 phút trước giờ bắt đầu → 60 phút sau giờ kết thúc. `completeMentorBooking` trả 409 khi đang có báo cáo no-show mở (A-04).
- **Booking lộ trình (`learningPathId`) và buổi đánh giá 0đ (`sessionType: assessment`)** — LP-22: `cancelMyBooking`, `cancelMentorBooking`, `processBookingNoShow` chỉ đổi `status` (`cancelled` / `no_show`) và ghi `cancelledBy`; **không** hoàn tiền, **không** `awaiting_user`, **không** rebook credit, `paymentStatus` giữ `paid`. `LearningPathSession` của buổi quay về `planned` (gỡ `bookingId`) để ứng viên đặt lại. `resolveMentorCancelBooking` trả 400. Hoàn tiền lộ trình chỉ qua hủy cả lộ trình (LP-15). No-show của mentor vẫn tăng `stats.noShowCount`.

---

## 2. Thanh toán booking — `Booking.paymentStatus`

```mermaid
stateDiagram-v2
    [*] --> pending : Tạo booking
    [*] --> paid : Dùng rebook credit
    pending --> paid : Admin xác nhận CK / SePay
    pending --> failed : Job stale sweep<br/>[quá giờ bắt đầu]
    paid --> refund_pending : Hủy có hoàn tiền<br/>(chờ ứng viên khai báo TK nhận)
    paid --> partial_refund : Hủy hoàn một phần
    refund_pending --> refunded : Admin hoàn tất chuyển tiền
    paid --> refunded : Hoàn 100% đã xử lý ngay
    failed --> [*]
    refunded --> [*]
    partial_refund --> [*]
```

`refund-destination` (`PATCH /api/bookings/:id/refund-destination`) là bước ứng viên khai báo tài khoản nhận hoàn tiền, trạng thái vẫn `refund_pending` cho tới khi admin ghi `refundCompletedAt`.

---

## 3. Giao dịch — `Payment.status`

```mermaid
stateDiagram-v2
    [*] --> pending : recordTransferPending<br/>(booking / subscription / course / learning_path / company_practice)
    pending --> success : Admin xác nhận / SePay khớp
    pending --> held_inactive_account : SePay nhận tiền<br/>[tài khoản người trả đã đóng]
    pending --> cancelled : Booking quá hạn / đơn giỏ hàng hết hạn
    pending --> failed : Cổng thanh toán báo lỗi (stub)
    success --> refund_pending : Hủy có hoàn
    success --> partial_refund : Hoàn một phần
    refund_pending --> refunded : Admin chuyển hoàn
    success --> refunded : Hoàn ngay
    held_inactive_account --> refunded : Admin xử lý tiền treo
    cancelled --> pending : Lộ trình / gói luyện công ty<br/>ứng viên checkout lại (mã PI mới, cùng bản ghi)
    cancelled --> success : Admin xác nhận ngoại lệ<br/>[tiền đến muộn, force + lý do]
```

| Chuyển | Code |
|:-------|:-----|
| `pending → held_inactive_account` | `services/heldPaymentService.js`; webhook log ghi `SepayWebhookEvent.status = held_inactive_account` |
| `pending → cancelled` | `mentorshipRequestsService.closeRequest` (lộ trình, ứng viên đóng yêu cầu trước khi báo chuyển khoản), `jobs/bookingStaleSweepJob.js`, `services/cartService.js` (`expireCartOrder`), `transferPaymentExpiryService.expireLearningPathTransferIfNeeded` (LP-10, gọi khi checkout, poll `transfer-status`, xem lịch sử thanh toán) |
| `cancelled → success` (`learning_path` LP-11, `company_practice` CP-06, `subscription` A-04) | Admin xác nhận ngoại lệ (`force` + lý do) giao dịch đã hết hạn (`failureReason: payment_timeout`) khi tiền đến muộn mà lộ trình / gói vẫn `pending_payment` (`confirmLearningPathTransfer`, `confirmCompanyPracticeTransfer`, `confirmSubscriptionTransferByAdmin`) |
| `cancelled → pending` (`learning_path`, `company_practice`) | `POST /api/learning-paths/:id/checkout`, `POST /api/company-practices/:id/checkout` mở lại bản ghi với mã `PI…` mới (unique `{provider, type, referenceId}` không cho tạo bản ghi thứ hai) |
| Idempotent | `SepayWebhookEvent.sepayId` unique, `upsertSepayLog` upsert theo `sepayId`. Webhook gửi lại khi bản ghi đã `processed` / `held_inactive_account` (hoặc `received` không phải giỏ hàng) → trả 200 `idempotent: true`, **không ghi gì**; bản ghi `unmatched` / `failed` được xử lý lại từ đầu (xem mục 24) |

---

## 4. Đơn giỏ hàng — `CartOrder.status`

```mermaid
stateDiagram-v2
    [*] --> preparing : POST /api/cart/checkout<br/>(đang tạo enrollment + payment)
    preparing --> pending : Tạo xong, hiển thị mã CK (orderRef)
    preparing --> expired : Lỗi khi chuẩn bị<br/>(rollback)
    pending --> paid : Admin xác nhận / SePay khớp orderRef
    pending --> expired : Quá paymentExpiresAt<br/>hoặc người dùng hủy đơn
    paid --> [*]
    expired --> [*]
```

`active=true` chỉ đúng ở `preparing`/`pending` (partial unique index → mỗi user một đơn mở). Khi `expired`, các `Payment` pending của từng enrollment trong đơn chuyển `cancelled`. Khi `paid`, từng `Enrollment.paymentStatus` → `paid` và mở khóa học.

---

## 5. Khóa học — `Course.status` (Mentor soạn, Moderator duyệt)

```mermaid
stateDiagram-v2
    [*] --> draft : Mentor tạo khóa
    draft --> pending_review : Mentor gửi duyệt<br/>[có title & ≥ 1 module]
    pending_review --> published : Moderator duyệt
    pending_review --> draft : Moderator từ chối<br/>(bắt buộc lý do)

    published --> pending_update : Mentor sửa khóa đang bán<br/>(lưu vào pendingUpdate)
    pending_update --> published : Moderator duyệt<br/>(áp pendingUpdate)
    pending_update --> published : Moderator từ chối<br/>(bỏ pendingUpdate, giữ bản cũ)

    published --> archived : Moderator / Mentor lưu trữ
    pending_update --> archived : Lưu trữ
    archived --> [*]
```

| Chuyển | Code | Endpoint |
|:-------|:-----|:---------|
| `published → pending_update` (sửa) | `CoursesController.update` | `PUT /api/courses/:id` |
| `draft → pending_review` / `→ pending_update` (gửi duyệt) | `CoursesController.publish` | `PATCH /api/courses/:id/publish` |
| Mentor lưu trữ | `CoursesController.archive` | `DELETE /api/courses/:id` |
| Duyệt / từ chối / lưu trữ | `adminController.approveCourse/rejectCourse/archiveCourse` (mount dưới moderator router) | `PATCH /api/moderator/courses/:id/approve`, `/reject`, `/archive` |

Khóa học chỉ bán được (`cartService`, `reviewsService`) khi `status = published`; khóa `pending_update` vẫn bán bản đang public.

---

## 6. Ngân hàng câu hỏi — `QuestionBank.status`

```mermaid
stateDiagram-v2
    [*] --> pending_review : LLM sinh follow-up<br/>(harvest, source=llm_followup)
    [*] --> approved : Moderator tạo tay (source=moderator)<br/>hoặc seed baseline / fallback

    pending_review --> approved : Moderator duyệt<br/>(đơn lẻ hoặc bulk)
    pending_review --> deprecated : Moderator khai tử
    approved --> deprecated : Khai tử (từ trang câu hỏi<br/>hoặc từ hàng đợi HITL)
    deprecated --> approved : Duyệt lại (khôi phục)
    approved --> approved : Moderator sửa nội dung<br/>(ghi revisions + history, giữ status)
```

| Chuyển | Hàm (`services/questionBankService.js`) | Endpoint |
|:-------|:----------------------------------------|:---------|
| `[*] → pending_review` | `harvest` (upsert theo `textHash`; trùng → giữ nguyên bản cũ) | gọi nội bộ từ `generateFollowUpQuestions` |
| `[*] → approved` | `createQuestion`, `syncFallbackQuestions`; `syncFresherQuestions` (`services/interviewQuestionSeedService.js`, IV-02: 78 câu `platform_seed`) | `POST /api/moderator/questions`; `npm run db:sync-interview-skills` |
| `→ approved` | `approveQuestion`, `bulkUpdateQuestions` | `PATCH /api/moderator/questions/:id/approve`, `POST .../questions/bulk` |
| `→ deprecated` | `deprecateQuestion`, `bulkUpdateQuestions` | `PATCH /api/moderator/questions/:id/deprecate` |
| Sửa nội dung | `editQuestion` | `PATCH /api/moderator/questions/:id` |

**Tác động lúc chạy phỏng vấn:** chỉ câu `approved` (và `orgId=null`) được phục vụ làm fallback; `applyDeprecationPolicy` loại câu LLM vừa sinh nếu trùng `textHash` một câu `deprecated` và sinh lại tối đa `REGENERATE_ATTEMPTS = 2` lần.

Các route duyệt của pool chung (`PATCH /api/moderator/questions/:id/approve`, `POST .../questions/bulk`) chỉ tác động câu `orgId=null`; câu doanh nghiệp đi luồng 6b.

### 6b. Câu hỏi doanh nghiệp (`orgId != null`, CO-04, CO-05, CO-16)

Quyết định CO-16 (23/11/2026): câu Company Moderator đã duyệt phải qua Platform Moderator duyệt mới được dùng.

```mermaid
stateDiagram-v2
    [*] --> draft : AI sinh bộ câu nháp (CO-04)<br/>· tự thêm / tải lên với status=draft
    [*] --> pending_platform_review : Company Mod tự thêm câu<br/>hoặc tải lên theo job (CO-05)

    draft --> pending_platform_review : Company Mod duyệt<br/>(đơn lẻ hoặc hàng loạt)
    draft --> rejected : Company Mod từ chối
    rejected --> pending_platform_review : Company Mod duyệt lại

    pending_platform_review --> approved : Platform Mod duyệt (CO-16)<br/>→ render video avatar (CO-06)
    pending_platform_review --> rejected : Platform Mod từ chối (bắt buộc lý do)
    approved --> pending_platform_review : Company Mod sửa chữ câu<br/>(phải duyệt lại)
    approved --> rejected : Company Mod từ chối (gỡ khỏi phỏng vấn)
```

| Chuyển | Hàm | Endpoint |
|:-------|:----|:---------|
| `[*] → draft` | `generateCompanyQuestionDrafts` | `POST /api/company/questions/generate` |
| `[*] → pending_platform_review` (hoặc `draft`) | `createQuestion`, `uploadQuestions` (`companyWorkspaceController.js`) | `POST /api/company/questions`, `/questions/upload` |
| `draft \| rejected → pending_platform_review` | `approveQuestion`, `batchApproveQuestions` | `POST /api/company/questions/:id/approve`, `/batch-approve` |
| `→ rejected` (Company Mod "ngừng dùng", `moderation.lastAction: "deprecate"`) | `rejectQuestion`, `batchRejectQuestions` | `POST /api/company/questions/:id/reject`, `/batch-reject` |
| `approved → pending_platform_review` | `editQuestion` (khi đổi chữ) | `PATCH /api/company/questions/:id` |
| `pending_platform_review → approved \| rejected` | `approveCompanyQuestion`, `rejectCompanyQuestion`, `bulkReviewCompanyQuestions` (`services/companyQuestionReviewService.js`) | `POST /api/moderator/company-questions/:id/approve`, `/:id/reject`, `/bulk` |

**Tác động:** chỉ câu `approved` vào phỏng vấn (JB-06) và được render video avatar (`scheduleCompanyQuestionVideoWarm`, CO-06). Rubric công ty gắn được câu `pending_platform_review` hoặc `approved`.

Giá trị `draft`, `rejected` chỉ dùng cho câu doanh nghiệp; pool chung chưa có luồng nào ghi hai giá trị này.

---

## 7. Hàng đợi kiểm định — `ModerationItem.status` (+ `Report.status` đồng bộ)

```mermaid
stateDiagram-v2
    [*] --> open : Ứng viên "Báo sai" câu hỏi/đánh giá<br/>(question_report / evaluation_report)
    [*] --> open : Chấm điểm vẫn thiếu trường sau retry<br/>(evaluation_incomplete, upsert)
    [*] --> open : Người dùng báo cáo tin tuyển dụng<br/>(job_post_report, JB-04)
    [*] --> open : AI chấm nháp xong buổi theo kịch bản<br/>(session_review, upsert 1 item / buổi, IV-11)

    open --> in_review : Moderator nhận (claim)<br/>[chưa ai nhận hoặc chính mình]
    in_review --> in_review : Claim lại bởi chính người đó
    open --> resolved : Resolve trực tiếp
    open --> dismissed : Bỏ qua

    in_review --> resolved : override_score · edit_question<br/>· deprecate_question · hide_job (JB-04)<br/>· finalize_session (IV-12)
    in_review --> dismissed : dismiss

    resolved --> [*]
    dismissed --> [*]
```

| Sự kiện | Hàm (`services/moderationQueueService.js`) | Endpoint |
|:--------|:-------------------------------------------|:---------|
| Tạo từ báo cáo | `createItemForReport` (unique theo `refs.reportId`) | `POST /api/reports` (targetType `interview_question` / `interview_evaluation`) |
| Tạo từ đánh giá thiếu | `upsertIncompleteEvaluationItem` (unique theo session + questionIndex) | gọi trong `POST /api/interviews/sessions/:id/evaluate` |
| Nhận | `claimItem` — người khác đang giữ → 409 | `PATCH /api/moderator/queue/:id/claim` |
| Xử lý | `resolveItem` — mục đã đóng → 409 | `PATCH /api/moderator/queue/:id/resolve` |
| Tạo từ báo cáo tin tuyển dụng (JB-04) | `createJobPostReport` (`services/jobPostModerationService.js`) | `POST /api/reports` (targetType `job_post`) |
| Tạo item duyệt buổi (IV-11) | `upsertSessionReviewItem` (`services/interviewEvaluationService.js`, unique `session_review_per_session`) | trong `runDraftEvaluation` sau `POST /complete` / `/evaluate` |
| Chốt buổi (IV-12) | `finalizeSessionReview` (`services/sessionReviewService.js`): chỉ người đang giữ item; `resolveItem` chặn `session_review` (400) | `POST /api/moderator/session-reviews/:id/finalize` |
| Xử lý báo cáo tin (JB-04) | `resolveJobItem`: `dismiss` hoặc `hide_job` (ẩn tin qua `setJobVisibility`, đóng mọi item mở của tin qua `resolveOpenJobReports`) | `PATCH /api/moderator/queue/:id/resolve` |

Khi resolve: `Report` liên kết → `resolved`/`dismissed` + `resolvedBy`; `override_score` ghi `InterviewSession.answers[i].moderatorOverride`; người báo cáo nhận `Notification` (link `/interview/feedback?sessionId=`).

**`course_prescreen` (AI-08):** không vào hàng đợi trên (`listQueue`, `getQueueItem`, `claimItem`, `resolveItem` và KPI hàng đợi chỉ xét 3 loại phỏng vấn, `HITL_QUEUE_TYPES`). `coursePrescreenService.prescreenCourse` upsert 1 item / khóa ở `open` mỗi lần mentor gửi duyệt (`PATCH /api/courses/:id/publish`, hoặc `PUT /api/courses/:id` với khóa đang bán); `closePrescreenItem` chuyển `resolved` khi moderator duyệt / từ chối khóa (`resolution.action: null`, `note` bắt đầu bằng `approve` hoặc `reject`).

Trạng thái `Report` cho báo cáo mentor/booking/review/course (không qua hàng đợi): `pending → reviewing → resolved | dismissed`, do admin xử lý ở `/api/admin`.

**JB-04:** `/api/moderator/queue` không truyền `type` chỉ trả 3 loại phỏng vấn; `job_post_report` hiện ở màn riêng (JB-17, `?type=job_post_report`). KPI hàng đợi của Quality Dashboard cũng chỉ đếm 3 loại phỏng vấn. Report `job_post` không hiện ở trang support admin (`MODERATOR_REPORT_TARGET_TYPES`).

---

## 8. Buổi phỏng vấn AI — `InterviewSession.status` và đánh giá từng câu

```mermaid
stateDiagram-v2
    [*] --> in_progress : POST /sessions<br/>(3 câu baseline)
    in_progress --> in_progress : Ghi câu trả lời (PATCH)<br/>· sinh 2 follow-up [Pro]
    in_progress --> completed : POST complete<br/>· POST /evaluate khi complete lỗi (đề xuất ay)
    in_progress --> abandoned : job 20 phút<br/>[createdAt ≤ now − 24h] (N-07)
    completed --> completed : POST /evaluate<br/>(sinh feedback)
    completed --> [*]
    abandoned --> [*]

    state "Kết quả buổi theo kịch bản — evaluationStatus (IV-11)" as Review {
        [*] --> awaiting_ai : POST /sessions (IV-08)
        awaiting_ai --> pending_review : AI chấm nháp xong<br/>(nền sau /complete hoặc /evaluate)<br/>· sinh item session_review
        awaiting_ai --> awaiting_ai : LLM lỗi (nhả khóa, gọi lại được)
        pending_review --> finalized : Moderator nhận (claim) rồi chốt<br/>POST /moderator/session-reviews/:id/finalize (IV-12)
    }

    state "Đánh giá mỗi câu trả lời" as Eval {
        [*] --> scored : LLM trả đủ trường
        [*] --> incomplete : Thiếu trường<br/>(đã retry 1 lần)
        incomplete --> overridden : Moderator chấm lại
        scored --> overridden : Moderator chấm lại<br/>(sau báo cáo)
    }
```

- `abandoned` (N-07): `markAbandonedInterviewSessions` (`services/interviewSessionCleanupService.js`) chạy trong nhịp 20 phút của `jobs/bookingStaleSweepJob.js`, đánh buổi `in_progress` có `createdAt ≤ now − 24h` (`INTERVIEW_ABANDON_AFTER_MS`), ghi `abandonedAt`. Cập nhật có điều kiện theo `status`, chạy lại không đổi gì. Hoàn lượt (BR-11, đề xuất al): buổi bỏ dở chưa có câu trả lời nào (không `answers[].transcript` khác rỗng) được trả 1 lượt `interviewUsed` nếu kỳ quota chưa đổi (`User.quota.resetAt` = `quotaCharge.resetAt` chụp lúc tạo buổi) và lượt > 0; ghi `quotaCharge.refundedAt`, không hoàn hai lần; không hoàn thì ghi `quotaCharge.refundSkipped` (`period_changed` / `nothing_used`). Buổi tạo trước thay đổi này (không có `quotaCharge`) và buổi đã trả lời ít nhất 1 câu không hoàn. `POST /sessions/:id/complete` trả 409 với buổi `abandoned`; `PATCH /sessions/:id` vốn chỉ nhận `in_progress`. Thống kê (`/api/admin/content/stats`, `/api/admin/interview-metrics` trừ bảng theo trạng thái, `/api/public/home-data`) trải `EXCLUDE_ABANDONED_SESSIONS`; hồ sơ năng lực chỉ đọc `completed`.
- `in_progress → completed` qua `POST /sessions/:id/evaluate` (đề xuất ay): phòng phỏng vấn vẫn sang trang kết quả khi `POST /complete` lỗi, trước đây buổi được chấm mà vẫn `in_progress` rồi bị đánh `abandoned`. Nay `evaluate` hoàn thành buổi trước (cùng hàm `applySessionCompletion` với `/complete`); buổi `abandoned` chưa chấm trả 409.
- `evaluationStatus` (IV-11, null ở buổi cũ): `runDraftEvaluation` (`services/interviewEvaluationService.js`) chỉ chạy với buổi `completed` + `awaiting_ai`, giữ khóa `feedbackGeneratedAt` (khóa cũ hơn 10 phút được lấy lại); ghi `aiDraftEvaluation`, không ghi `feedback`, không sinh `evaluation_incomplete`, không gộp hồ sơ năng lực. Trước `finalized`, ứng viên, mentor, doanh nghiệp, hồ sơ năng lực (PR-06) và chỉ số doanh nghiệp (JB-19) không đọc được điểm (`visibleEvaluation`). Buổi `abandoned` không được chấm nháp. Chốt (IV-12, `finalizeSessionReview` trong `services/sessionReviewService.js`): chỉ người đang giữ item `session_review` (`in_review`), cập nhật có điều kiện `evaluationStatus: pending_review`; item → `resolved` (`resolution.action = finalize_session`); `PATCH /queue/:id/resolve` không đóng được item này.
- `incomplete` = `answers[i].evaluationIncomplete = true`; `overridden` = `answers[i].moderatorOverride != null`. FE phải ưu tiên `moderatorOverride.overall` khi hiển thị (bước 7 của S1 — chưa làm).
- Chấm rubric câu doanh nghiệp (JB-07) — `answers[i].rubricScoring.status`, chỉ câu trong `companyQuestions`: chưa có (`null`) → `scored` (LLM trả đủ tiêu chí áp dụng) | `no_answer` (transcript rỗng, không gọi LLM) | `failed`. `scored`, `no_answer` và `failed` vì rubric không còn có `scoredAt`, không chấm lại. `failed` do lỗi LLM có `scoredAt = null` → `scored`/`failed` ở lần `POST /sessions/:id/evaluate` sau (`scoreMissingRubricsWithClaim`, khóa `rubricScoringClaimedAt` 2 phút). Hàm: `scoreCompanyRubrics` (`services/rubricScoringService.js`). Không job nào lọc theo status này.

---

## 9. Rút tiền mentor — `PayoutRequest.status` và số dư

```mermaid
stateDiagram-v2
    [*] --> pending : Mentor yêu cầu rút<br/>[amount ≤ availableBalance]
    pending --> approved : Admin duyệt
    pending --> rejected : Admin từ chối (lý do)
    approved --> paid : Admin xác nhận đã chuyển<br/>[transferRef ≥ 3 ký tự]
    approved --> rejected : Admin từ chối khi chưa chi<br/>(chuyển khoản lỗi, tài khoản sai)
    rejected --> [*]
    paid --> [*]
```

Số dư mentor đi theo chiều: buổi/khóa đã thanh toán → `finance.clearingBalance` → job `earningsClearanceJob` khi tới `earningsClearAt` và không có Report mở → `finance.availableBalance` (guard `clearingBalance >= net`, `mentorEarningsService.js`). Tạo payout: `availableBalance → pendingBalance`; `rejected` trả lại `availableBalance`; `paid` trừ hẳn `pendingBalance` (`payoutService.js`). `paid` từ chối mã giao dịch đã dùng cho khoản rút khác (409). Mỗi lần duyệt / chi / từ chối báo cố vấn (`payout_update`) hoặc công ty. `processing` có trong enum nhưng `payoutService` chỉ dùng `approve / reject / paid`.

**Học viên hủy muộn (A-04):** khi `cancelMyBooking` giữ lại tiền (`cancelRetainedAmountVnd > 0`, hủy < 24h), `tryCreditMentorForLateCancel` ghi có mentor phần `floor(giữ lại × net / totalAmount)` (cùng tỷ lệ phí nền tảng với buổi thường) vào `clearingBalance`, snapshot `earningsNetAmount`, `earningsClearAt = cancelledAt + 7 ngày`; idempotent qua `mentorEarningsCreditedAt`. Job giải ngân nhận cả booking `cancelled` + `cancelledBy: user` + `paymentStatus ∈ {paid, refund_pending, partial_refund}`. Booking lộ trình, mentor hủy, hủy ≥ 24h: không ghi có.

---

## 10. Yêu cầu mentorship — `MentorshipRequest.status` / `offers[].status`

```mermaid
stateDiagram-v2
    [*] --> open : Ứng viên đăng yêu cầu<br/>(kèm CV + JD)
    open --> open : Mentor gửi / rút offer
    open --> selected : Ứng viên chọn một offer
    open --> closed : Ứng viên đóng yêu cầu
    selected --> closed : Ứng viên đóng (V4 C-07, trước khi trả tiền lộ trình)
    selected --> closed : Job stale sweep<br/>[một buổi, qua giờ đề xuất cuối, chưa đặt buổi]
    assessing --> closed : Ứng viên đóng (hủy buổi 0đ chưa diễn ra)
    path_proposed --> closed : Ứng viên đóng (hủy lộ trình chưa thanh toán)
    path_proposed --> closed : Job: lộ trình tự hủy sau 7 ngày mentee không phản hồi
    selected --> assessing : Nhu cầu lộ trình: Mentor được chọn<br/>tạo buổi đánh giá 0đ (accept-assessment, LP-05)
    assessing --> assessing : Buổi 0đ bị hủy / vắng → Mentor hẹn lại
    assessing --> path_proposed : Mentor gửi lộ trình (LP-07)
    selected --> [*] : Nhu cầu một buổi: ứng viên đặt Booking<br/>trả phí (mentorshipRequestId)
    closed --> [*]
```

Offer: `pending → withdrawn` (mentor rút) `→ pending` (mentor gửi lại khi request còn `open`, đúng 1 lần: ghi đè nội dung, đặt `resentAt`; rút lần nữa thì không gửi lại được, 409). Chọn offer chỉ thành công khi request còn `open` và offer còn `pending` (`findOneAndUpdate` có điều kiện — chống chọn hai lần).

| Chuyển | Hàm / endpoint |
|:-------|:---------------|
| `open → selected` | `selectOffer` — `POST /:id/offers/:offerId/select` |
| `open / selected / assessing / path_proposed → closed` | `closeRequest` — `POST /:id/close` (chỉ chủ yêu cầu). Từ `selected` trở đi: lộ trình `draft / proposed / revision_requested / pending_payment` → `cancelled` (Payment CK `pending` → `cancelled`, `failureReason: candidate_closed_request`); buổi 0đ `pending / confirmed` → `cancelled`, `cancelledBy: user` (quyết định 13 tính là đã dùng); báo mentor. 409 khi lộ trình `active / completed` (hủy + hoàn qua Admin, LP-15), khi đã bấm "Tôi đã chuyển khoản" (`providerResponse.submittedAt`), khi mã CK lộ trình còn hạn (đề xuất ar: `/checkout` không có nút báo chuyển, chờ mã hết hạn mới đóng được), hoặc buổi 0đ `in_progress` ; nhu cầu một buổi: 409 khi đã có buổi đã trả tiền hoặc giờ giữ chờ chuyển khoản còn hạn |
| `selected / assessing / path_proposed → closed` (lộ trình kết thúc) | Lộ trình `active → completed` (`recordLearningPathSessionOutcome`) hoặc Admin hủy (`cancelLearningPathByAdmin`) → `closeRequestOfFinishedPath`. Mentor tạm ngừng nhận học viên (`releaseMentorPipeline`) gặp nhu cầu có lộ trình đã thu tiền rồi bị hủy thì đóng, không trả về `open` (đề xuất bh) |
| `selected → closed` (job, nhu cầu một buổi) | `expireUnbookedSessionRequests` trong nhịp 20 phút của `jobs/bookingStaleSweepJob.js`: giờ đề xuất cuối cùng của đề nghị đã chọn đã qua mà chưa có buổi còn hiệu lực (giờ giữ CK quá hạn không tính). Cập nhật có điều kiện theo `status`; báo mentee và mentor |
| `selected / assessing → assessing` | `acceptAssessment` — `POST /:id/accept-assessment`: tạo Booking `assessment`, ghi `assessmentBookingId` (cập nhật có điều kiện, lỗi thì xóa booking vừa tạo). Chặn khi buổi 0đ hiện tại còn `pending/confirmed/in_progress` hoặc đã `completed` |
| `assessing → path_proposed` | LP-07 |

Loại nhu cầu `requestKind` (ứng viên chọn khi đăng; nhu cầu cũ không có trường này là `learning_path`) quyết định nhánh sau `selected`:

- `session` (một buổi phỏng vấn): ứng viên đặt booking trả phí qua `resolveRequestBooking`; request ở lại `selected`. `accept-assessment` và tạo lộ trình trả 409.
- `learning_path` (lộ trình): `selected → assessing → path_proposed` như trên. Đặt booking trả phí kèm `mentorshipRequestId` trả 409 (trước đây cho phép ở mọi status sau `selected`).

Giới hạn số buổi 0đ (quyết định 13) làm ở LP-06.

---

## 11. Hồ sơ mentor — `Mentor.adminReview.status` và `Mentor.status`

```mermaid
stateDiagram-v2
    state "Duyệt hồ sơ" as Review {
        [*] --> pending : User được gán role mentor
        pending --> approved : Admin duyệt
        pending --> rejected : Admin từ chối
        rejected --> approved : Admin duyệt lại
    }
    state "Hoạt động" as Ops {
        [*] --> active
        active --> suspended : Admin khóa ngay<br/>(chặn nếu còn lộ trình)
        active --> lock_pending : Admin "ngừng nhận học viên mới"<br/>(lockPending)
        lock_pending --> suspended : Job tự khóa khi hết buổi hẹn,<br/>lộ trình active / chờ thanh toán
        lock_pending --> suspended : Admin khóa ngay
        lock_pending --> active : Admin hủy lệnh chờ khóa
        suspended --> active : Admin mở
        active --> closed : Đóng tài khoản
        suspended --> closed : Đóng tài khoản
        closed --> [*] : Không mở lại được (409)
    }
```

`lock_pending` không phải giá trị của `Mentor.status` (vẫn `active`): là `Mentor.lockPending` khác `null`. Trong lúc đó mentor không nhận học viên mới nhưng vẫn dạy buổi đã đặt và lộ trình đang học (`services/mentorLockService.js`).

---

## 12. Tài khoản người dùng

```mermaid
stateDiagram-v2
    [*] --> unverified : Đăng ký email
    [*] --> active : Đăng nhập Google<br/>(email đã xác minh)
    unverified --> active : Xác minh email
    active --> locked : Sai mật khẩu nhiều lần<br/>(lockUntil)
    locked --> active : Hết lockUntil
    active --> active : Logout / đổi mật khẩu<br/>(tokenVersion++, xóa authSessions)
    active --> closed : Đóng tài khoản<br/>(isActive=false, accountClosedAt)
    closed --> [*]
```

Đây là trạng thái **suy ra** từ các trường (`isEmailVerified`, `lockUntil`, `isActive`), không có field `status` riêng trên `User`. Tiền chuyển tới sau khi tài khoản đóng → `Payment.held_inactive_account`.

**Role admin (A-04):** production (`NODE_ENV=production`) từ chối `POST /api/auth/register` với `role: admin` (403) kể cả đúng `ADMIN_INVITE_CODE`. Cấp quyền bằng `ADMIN_EMAIL=<email> npm run admin:grant` trên server (`scripts/grantAdmin.js`): tài khoản phải có sẵn và đang mở; đổi `role`, `tokenVersion++`, ghi `SecurityLog` `admin_action` (`grant_admin_via_script`).

**Gói trả phí — `User.plan` / `planExpiresAt` / `planQueue` (A-04):** mua gói khi đang có gói trả phí còn hạn: cùng gói và hàng chờ trống → cộng thêm tháng vào `planExpiresAt`; khác gói (hoặc hàng chờ đã có) → thêm vào `planQueue` (cùng gói với mục cuối thì cộng tháng), gói hiện tại giữ nguyên tới hết hạn. Không còn gói trả phí → bắt đầu ngay. `enforceExpiry` (`utils/planGuard.js`) khi gói hết hạn lấy mục đầu hàng chờ, bắt đầu từ mốc hết hạn cũ (bỏ qua kỳ đã trôi qua), đặt lại quota theo gói; hàng chờ rỗng mới về `free`. Áp dụng gói qua `applyPurchasedPlan`; xác nhận thanh toán gói chiếm `providerResponse.planAppliedAt` nên webhook + admin cùng lúc chỉ áp một lần. `POST /api/plans/cancel` xóa cả hàng chờ.

---

## 13. Lộ trình học — `LearningPath.status` (capstone FA26)

```mermaid
stateDiagram-v2
    [*] --> draft : Mentor tạo bản nháp<br/>(sau buổi đánh giá 0đ)
    draft --> proposed : Mentor gửi đề xuất<br/>[≥ 1 buổi, có giá, buổi 0đ completed]
    proposed --> revision_requested : Ứng viên yêu cầu sửa<br/>(revisionNote)
    revision_requested --> proposed : Mentor gửi lại<br/>(version + 1)
    proposed --> pending_payment : Ứng viên chấp nhận<br/>(paymentRef sinh khi checkout)
    pending_payment --> active : SePay webhook / admin xác nhận CK
    active --> completed : Buổi cuối đạt
    draft --> cancelled : Ứng viên đóng yêu cầu mentor
    proposed --> cancelled : Ứng viên đóng yêu cầu mentor
    revision_requested --> cancelled : Ứng viên đóng yêu cầu mentor
    pending_payment --> cancelled : Ứng viên đóng yêu cầu<br/>(chưa báo chuyển khoản)
    proposed --> cancelled : Job stale sweep<br/>[7 ngày sau proposedAt]
    pending_payment --> cancelled : Job stale sweep<br/>[7 ngày sau acceptedAt, không có mã CK còn hạn / đã báo chuyển]
    revision_requested --> cancelled : Job stale sweep<br/>[7 ngày sau revisionRequestedAt, mentor không gửi lại]
    active --> cancelled : Hủy lộ trình<br/>(hoàn T − phần các buổi đã done)
    completed --> [*]
    cancelled --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `draft` | `POST /api/learning-paths` | LP-07 |
| `draft` / `revision_requested` → `proposed` | `POST /api/learning-paths/:id/propose` | LP-07, LP-08 |
| `proposed` → `revision_requested` | `POST /api/learning-paths/:id/request-revision` | LP-08 |
| `proposed` → `pending_payment` | `POST /api/learning-paths/:id/accept` | LP-08 |
| `pending_payment` → `active` | SePay webhook (`confirmLearningPathTransfer`) / admin `PATCH /api/admin/payments/:id/confirm-learning-path-transfer` (`adminConfirmLearningPathTransfer`) | LP-10, LP-11 |
| `active` → `completed` | `PATCH /api/learning-paths/:id/sessions/:sid/outcome` (buổi cuối `passed`) | LP-13 |
| `draft / proposed / revision_requested / pending_payment` → `cancelled` | `POST /api/mentorship-requests/:id/close` (ứng viên đóng yêu cầu, V4 C-07; xem mục 10) | đề xuất (am) |
| `proposed` / `pending_payment` → `cancelled` (job) | `sweepWaitingLearningPaths` (`services/learningPathExpiryService.js`) trong nhịp 20 phút của `jobs/bookingStaleSweepJob.js`: nhắc mentee 1 lần sau 48 giờ (`learning_path_reminder`, ghi `reminderSentAt`), tự hủy sau 7 ngày tính từ `proposedAt` / `acceptedAt`; `pending_payment` có mã CK còn hạn hoặc đã báo chuyển thì chưa hủy; Payment CK `pending` → `cancelled` (`failureReason: learning_path_expired`), nhu cầu → `closed`, báo mentee và mentor (`learning_path_cancelled`) | đề xuất |
| `revision_requested` → `cancelled` (job) | Cùng `sweepWaitingLearningPaths`: nhắc **mentor** 1 lần sau 48 giờ tính từ `revisionRequestedAt` (lộ trình cũ chưa có thì `updatedAt`), tự hủy sau 7 ngày, nhu cầu → `closed`, báo mentee và mentor | đề xuất (bh) |
| `active` → `cancelled` | `POST /api/admin/learning-paths/:id/cancel` (xem trước: `GET /api/admin/learning-paths/:id/cancel-preview`). Mentee xin dừng trước bằng `POST /api/learning-paths/:id/cancel-request` (`cancelRequest`, không đổi `status`); Admin từ chối bằng `POST /api/admin/learning-paths/:id/cancel-request/reject` | LP-15, đề xuất (bh) |

Model và enum có từ LP-03. **Đã code (LP-07):** `→ draft` (`createLearningPathDraft`), `draft / revision_requested → proposed` (`proposeLearningPath`, cập nhật có điều kiện theo `status` + `version`; gửi lại thì `version + 1`; yêu cầu mentor → `path_proposed`). **LP-08:** `proposed → revision_requested` (`requestLearningPathRevision`, lưu `revisionNote`) và `proposed → pending_payment` (`acceptLearningPath`, ghi `acceptedAt`, chặn chấp nhận phiên bản cũ qua `version`); cả hai cập nhật có điều kiện `status: proposed` + `version`, nên chấp nhận và yêu cầu sửa cùng lúc chỉ một thao tác thắng. **LP-10:** `pending_payment → active` (`confirmLearningPathTransfer` trong `learningPathPaymentService.js`): ghi Payment `learning_path` `success` rồi cập nhật có điều kiện `status: pending_payment` (cùng transaction nếu DB hỗ trợ), ghi `paidAt`, thông báo `learning_path_paid` cho mentee và mentor. Hết hạn mã CK **không** đổi trạng thái lộ trình (vẫn `pending_payment`, checkout lại có mã mới). Lộ trình `proposed` / `pending_payment` được job nhắc sau 48 giờ và tự hủy sau 7 ngày (xem bảng). Các chuyển còn lại làm ở task ghi trong bảng. Mỗi yêu cầu mentor chỉ có 1 lộ trình chưa `cancelled` (partial unique index).

**LP-15:** `active → cancelled` (`cancelLearningPathByAdmin` trong `learningPathCancelService.js`, chỉ admin, `POST /api/admin/learning-paths/:id/cancel`): có buổi đang diễn ra (booking `in_progress`, hoặc `confirmed` từ giờ bắt đầu tới giờ kết thúc + 30 phút, `isLiveLearningPathBooking`) thì từ chối 409 để mentor không mất tiền buổi đang dạy; cập nhật có điều kiện `status: active` nên không hủy / hoàn trùng; buổi chưa học → `cancelled`, booking chưa học → `cancelled` (`cancelledBy: system`, không hoàn từng buổi); Payment `success → refund_pending` (`refundAmount` = T − phần các buổi gốc đã học) → admin xác nhận đã chuyển khoản (`confirmLearningPathRefund`) → `refunded` / `partial_refund`. Doanh thu lộ trình bị hủy chỉ tính phí của các buổi đã học (`learningPathRevenueRows`). Đề xuất (bh): Payment CK buổi bổ sung còn `pending` → `cancelled`; mentee đã báo chuyển buổi bổ sung → 409. Lộ trình `completed` hoặc bị Admin hủy → nhu cầu mentor `closed` (`closeRequestOfFinishedPath`), trước đây treo `path_proposed`.

---

## 14. Buổi trong lộ trình — `LearningPathSession.status` / `outcome`

```mermaid
stateDiagram-v2
    [*] --> planned : Mentor thêm buổi vào lộ trình
    planned --> scheduled : Ứng viên đặt lịch<br/>[buổi trước passed] (tạo Booking)
    scheduled --> done : Mentor ghi kết quả<br/>[booking completed]
    [*] --> pending_payment : Mentor đề xuất buổi bổ sung có phí<br/>[buổi học lại vẫn not_passed]
    pending_payment --> planned : Ứng viên chuyển khoản<br/>(SePay / admin xác nhận, A-04)
    pending_payment --> planned : Admin miễn phí sau khiếu nại<br/>(shareAmount 0)
    pending_payment --> cancelled : Lộ trình bị hủy
    planned --> cancelled : Lộ trình bị hủy
    scheduled --> cancelled : Lộ trình bị hủy
    done --> [*]
    cancelled --> [*]
```

`outcome` khi `done`: `passed` → mở buổi `order` kế tiếp; `not_passed` → tạo document mới cùng `order`, `attempt` + 1, `retakeOf` = buổi vừa xong. Lần học lại đầu tiên (`attempt = 2`) miễn phí (`shareAmount = 0`); từ lần sau mentor đề xuất buổi bổ sung có phí (quyết định 2).

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| `planned` → `scheduled` | `POST /api/learning-paths/:id/sessions/:sid/schedule` | LP-12 |
| `scheduled` → `planned` | Hủy / vắng mặt booking của buổi (`closeLearningPathOrAssessmentBooking`) | LP-22 |
| `scheduled` → `done` (+ `outcome`) | `PATCH /api/learning-paths/:id/sessions/:sid/outcome` (`recordLearningPathSessionOutcome`) | LP-13 |
| → `planned` (buổi học lại 0đ, `attempt` 2) | Tự tạo khi lần đầu `not_passed` | LP-13 |
| → `pending_payment` (buổi bổ sung, `attempt ≥ 3`) | `POST /api/learning-paths/:id/sessions/:sid/supplementary` (`proposeSupplementarySession`) | LP-13 |
| `pending_payment` → `planned` | `POST /api/learning-paths/:id/sessions/:sid/checkout` → SePay webhook / admin xác nhận (`confirmSupplementarySessionTransfer`, `learningPathSupplementaryService.js`) | A-04 |
| `pending_payment` → `planned` (miễn phí) | `POST /api/admin/learning-paths/:id/sessions/:sid/dispute/resolve` `{ decision: "waive" }` (`resolveSupplementaryDispute`); `keep` giữ `pending_payment`, chỉ ghi `disputeResolution` | đề xuất (bh) |
| → `cancelled` | Hủy lộ trình | LP-15 |

**Đề xuất (bh), 19/12/2026:** mentor ghi `candidateAbsent: true` → `done` + `not_passed` (luật học lại như buổi trượt). Buổi chờ mentor (booking `completed` mà buổi còn `scheduled`; hoặc lần học lại mới nhất `not_passed` chưa có buổi bổ sung): `sweepLearningPathFollowUps` (`learningPathFollowUpService.js`, nhịp 20 phút) nhắc mentor sau 24 giờ (`mentorReminderSentAt`), báo Admin sau 72 giờ (`adminEscalatedAt`); hết lượt buổi bổ sung thì báo Admin ngay. Mentee hủy booking buổi lộ trình khi còn dưới 12 giờ → 409.

**Đã code (LP-13):** mentor ghi kết quả khi booking của buổi đã `completed`; ghi có điều kiện (`status: scheduled`) nên chỉ một lần thắng. Bước kế tính bằng `resolveOutcomeNextStep` (`utils/learningPathOutcome.js`): đạt và mọi `order` có lần học mới nhất đạt → `LearningPath` `active → completed`; lần đầu chưa đạt → tạo buổi học lại 0đ ở `planned` (mở đặt lịch ngay); từ lần học lại trở đi chưa đạt → không tạo gì, mentor đề xuất buổi bổ sung có phí ở `pending_payment` (`findSchedulableSession` không mở buổi đó và chặn mọi buổi sau).

**A-04 (rà soát 09/12/2026):** giá buổi bổ sung không vượt giá một buổi của mentor (`sessionTypes[].price` / `pricePerHour`; mentor chưa có giá thì lấy trung bình phần chia các buổi gốc), mỗi lộ trình tối đa 2 buổi bổ sung (409). Thanh toán đi đường ray chuyển khoản như lộ trình: Payment `type: learning_path`, `referenceModel: LearningPathSession`, `referenceId` = id buổi, mã `PI…` lưu ở `LearningPathSession.paymentRef`; tiền về → buổi `pending_payment → planned` (cập nhật có điều kiện, ghi `paidAt`), mở đặt lịch như buổi học lại. Ứng viên thấy đề xuất không hợp lý thì khiếu nại (`POST .../supplementary/dispute`): tạo `Report` (`targetType: mentor`, `reason: other`) cho Admin, ghi `disputeReportId`, mỗi buổi một lần; buổi vẫn ở `pending_payment`. Admin hủy lộ trình thì buổi bổ sung đã trả mà chưa học được hoàn đủ (`supplementaryRefund` trong `computeLearningPathCancel`).

**Đã code (LP-12):** `planned → scheduled` (`scheduleLearningPathSession` trong `learningPathSessionsService.js`). Buổi mở đặt lịch tính bằng `findSchedulableSession` (`utils/learningPathSchedule.js`): lộ trình `active`; đi theo `order`, mỗi `order` lấy lần học mới nhất (bỏ `cancelled`); gặp buổi `planned` đầu tiên chưa đạt thì mở buổi đó, gặp buổi `scheduled` hoặc `not_passed` thì không mở buổi nào. Nên mỗi lúc chỉ có tối đa 1 buổi `scheduled`. Giữ buổi bằng cập nhật có điều kiện (`status: planned`, `bookingId: null`) trước khi tạo Booking; tạo Booking lỗi thì trả buổi về `planned`.

---

## 15. Tin tuyển dụng — `JobPost.status` (capstone FA26)

```mermaid
stateDiagram-v2
    [*] --> draft : Company Mod tạo
    draft --> published : Company Mod đăng<br/>[mô tả ≥ 50 ký tự, ≥ 1 năng lực, closesAt tương lai, rubric hợp lệ]
    published --> closed : Company Mod đóng / quá closesAt (JB-02)
    hidden --> closed : quá closesAt (JB-02)
    published --> hidden : Platform Mod ẩn (JB-04)
    hidden --> published : Platform Mod bỏ ẩn (JB-04)
    hidden --> closed : Company Mod đóng
    closed --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `draft` | `POST /api/company/jobs` (`createCompanyJob`) | JB-01 |
| `draft` → `published` | `PATCH /api/company/jobs/:id/status` `{ status: "published" }` (`changeCompanyJobStatus`) | JB-01 |
| `published` / `hidden` → `closed` | `PATCH /api/company/jobs/:id/status` `{ status: "closed" }`, `closedReason: company` | JB-01 |
| `published` / `hidden` → `closed` (hết hạn) | `closeExpiredJobPosts` trong `bookingStaleSweepJob` (20 phút), `closedReason: expired` | JB-02 |
| `published` ↔ `hidden` | `PATCH /api/moderator/jobs/:id/visibility` | JB-04 |

**Đã code (JB-01):** tạo, sửa (chỉ `draft` / `published`; job đang đăng phải vẫn đủ điều kiện đăng), đăng, đóng. Đổi trạng thái cập nhật có điều kiện theo `status` (hai lần đăng cùng lúc chỉ một lần thắng); sửa nội dung có điều kiện theo `status` + `updatedAt`. Company Mod không mở lại job đã đóng và không bỏ ẩn. **JB-02:** `closeExpiredJobPosts` (`jobPostsService.js`) chạy trong nhịp 20 phút của `jobs/bookingStaleSweepJob.js`: job `published` hoặc `hidden` có `closesAt <= now` → `closed`, `closedReason: expired` (cập nhật có điều kiện theo status, chạy lại không đổi gì; bản nháp không bị đóng). **JB-03:** API công khai chỉ trả `published` chưa quá hạn của công ty không bị khóa, nên không phụ thuộc độ trễ của job định kỳ.


## 16. Đề xuất cải tiến AI — `AIImprovementProposal.status` (capstone FA26)

```mermaid
stateDiagram-v2
    [*] --> proposed : aiImprovementMinerJob<br/>[nhóm đủ ngưỡng, chưa có đề xuất chờ duyệt]
    proposed --> approved : Platform Mod duyệt (AI-05)<br/>bật PromptVersion `after.version`
    proposed --> rejected : Platform Mod từ chối (AI-05)<br/>hoặc tự loại khi rubric_anchor có backtest tăng độ lệch (AI-18)
    approved --> rolled_back : Platform Mod rollback (AI-05)<br/>bật lại `before.version`
    rejected --> [*]
    rolled_back --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `proposed` | `mineImprovementProposals` (`services/aiImprovementMinerService.js`) trong `jobs/aiImprovementMinerJob.js` (mỗi ngày, lượt đầu sau 10 phút) | AI-03 |
| → `proposed` (kind `rubric_anchor`) | `mineRubricAnchorProposals` (`services/rubricAnchorMinerService.js`), gọi trong `mineImprovementProposals` | AI-18 |
| `proposed` → `rejected` (tự loại, `review.by = null`) | `runBacktest` (`services/aiImprovementBacktestService.js`) khi đề xuất `rubric_anchor` có `verdict: worse` | AI-18 |
| `proposed` → `approved` / `rejected`; `approved` → `rolled_back` | `PATCH /api/moderator/ai-improvements/:id` (`reviewProposal`, `services/aiImprovementReviewService.js`) | AI-05 |

**Đã code (AI-03):** miner gom `ModerationItem` `resolved` có `resolution.action` là `override_score` (target `evaluation`, nhóm theo `competencyId` của câu) hoặc `edit_question` / `deprecate_question` (target `question_gen`, nhóm theo `roleCategory`; bỏ câu công ty có `orgId`). Nhóm có ≥ `AI_IMPROVEMENT_MIN_EVIDENCE` (mặc định 5) item chưa dùng thì tạo PromptVersion mới **chưa bật** (`createVersion`: bản active + tối đa 3 few-shot từ ca lệch nhiều nhất, tổng tối đa 9) và 1 đề xuất `few_shot`, báo `ai_improvement_proposed` cho moderator. Mỗi item chỉ làm bằng chứng một lần; nhóm đang có đề xuất `proposed` thì item mới để lại tới lượt sau khi đề xuất được xử lý. Cùng job backtest đề xuất `proposed` có `backtest: null` (AI-04); ngoài ra không job nào lọc theo status này.

**Đã code (AI-05):** chuyển trạng thái có điều kiện trạng thái cũ (hai moderator bấm cùng lúc chỉ một người thành công); bật version lỗi thì trả trạng thái cũ. Duyệt chỉ khi bản đang chạy vẫn là `before.version`, rollback chỉ khi bản đang chạy vẫn là `after.version` (không thì 409). `rebase` giữ `proposed`, dựng lại `before`/`after` trên bản đang chạy và xóa `backtest`. `before.version` là bản mặc định trong code chưa có trong DB thì rollback tạo bản ghi từ code rồi bật.

---

## 17. Phân tích CV — `CVAnalysis.status` (N-11)

```mermaid
stateDiagram-v2
    [*] --> processing : POST /api/cv/analyze* (trước khi gọi Python)
    processing --> completed : Python 2xx + trừ được 1 lượt quota
    processing --> failed : Python lỗi / không gọi được / hết lượt giữa chừng
    failed --> processing : FE thử bậc thấp hơn với cùng analysisId
    failed --> completed : FE lưu kết quả dự phòng (theo ngành) với analysisId
    completed --> completed : FE lưu kết quả đầy đủ (POST /api/cv/analyses { analysisId })
    completed --> [*] : DELETE /api/cv/analyses/{id}
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `processing` | `startAnalysisRun` (`services/cvAnalysisRunService.js`) trong `proxyToAnalyzer` (`routes/cvMatch.js`) | N-11 |
| `processing` → `completed` / `failed` | `finishAnalysisRun`: ghi `meta.processingTimeMs`, `result.match` (khi thành công), `error` (khi lỗi); log `cv_analysis_timing` | N-11 |
| `failed` → `processing` | `startAnalysisRun` với `analysisId` của chính user, cùng `mode`, đang `processing`/`failed` | N-11 |
| `completed` / `failed` → `completed` | `CVController.createAnalysis` với `analysisId` (ghi đè, không trừ lượt nếu `quotaCharged`) | N-11 |
| → `completed` (không qua Python) | `CVController.createAnalysis` không có `analysisId` (client cũ) | — |
| `legacy_mock` | Script `migrate-cv-analysis.js` gắn cho bản ghi giả cũ; không còn hàm nào ghi | — |

Bản ghi `processing` / `failed` không hiện trong lịch sử ứng viên và không tính vào thống kê (`CV_ANALYSIS_DONE_FILTER`), chỉ dùng để đo thời gian và tỉ lệ lỗi (QA-03). Bản ghi kẹt ở `processing` (server tắt giữa chừng) tìm bằng index `{ status: 1, createdAt: 1 }`.

---

## 18. Đơn ứng tuyển — `Application.status` (JB-08, JB-09)

```mermaid
stateDiagram-v2
    [*] --> submitted : Ứng viên nộp<br/>[consent = true, job đang mở, chưa có đơn]
    submitted --> viewed : Company Mod mở chi tiết / PATCH status viewed
    submitted --> shortlisted : Company Mod shortlist
    submitted --> rejected : Company Mod từ chối
    viewed --> shortlisted : Company Mod shortlist
    viewed --> rejected : Company Mod từ chối
    submitted --> withdrawn : Ứng viên rút (xóa snapshot)
    viewed --> withdrawn : Ứng viên rút (xóa snapshot)
    shortlisted --> [*]
    rejected --> [*]
    withdrawn --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `submitted` | `POST /api/jobs/:id/apply` (`applyToJob`, `services/applicationsService.js`); thông báo `application_submitted` cho Company Mod của công ty | JB-08 |
| `submitted` → `viewed` | `GET /api/company/applications/:id` (tự chuyển khi mở lần đầu) hoặc `PATCH /api/company/applications/:id/status { status: "viewed" }` | JB-09 |
| `submitted` / `viewed` → `shortlisted` / `rejected` | `PATCH /api/company/applications/:id/status`; ghi `decidedAt` (và `viewedAt` nếu chưa có) | JB-09 |
| `submitted` / `viewed` → `withdrawn` | `PATCH /api/applications/:id/withdraw` (`withdrawApplication`): `snapshot = null`, giữ `candidateName`; thông báo cho Company Mod | JB-08 |

Mọi chuyển trạng thái của công ty gửi `application_status_changed` cho ứng viên (N-06). Chuyển bằng cập nhật có điều kiện theo `status` nên công ty đổi trạng thái và ứng viên rút đơn cùng lúc chỉ một bên thắng (bên kia 409). `shortlisted` / `rejected` / `withdrawn` là trạng thái cuối. Company Mod chỉ đọc đơn của công ty mình có `consent.given = true`; đơn công ty khác trả 404; đơn đã rút chỉ trả `candidateName` và "Đã rút" (quyết định 14). Job bị ẩn hoặc đóng sau khi nộp không chặn công ty xử lý đơn đã có và không chặn ứng viên rút đơn; chỉ chặn nộp đơn mới.

---

## 19. Gói luyện quy trình công ty — `CompanyPractice.status` (CP-02, đơn V4)

```mermaid
stateDiagram-v2
    [*] --> pending_payment : Ứng viên mua gói<br/>[chọn CV + consent, job published, công ty active, chưa có gói đang chạy]
    pending_payment --> active : SePay khớp paymentRef / Admin xác nhận CK
    pending_payment --> cancelled : Ứng viên bỏ gói chưa thanh toán<br/>/ Admin huỷ / công ty bị suspended (Q20)
    active --> completed : Vòng cuối có kết quả
    active --> cancelled : Admin huỷ (hoàn T − tổng share các vòng đã xong)<br/>hoặc công ty bị suspended (Q20)
    completed --> [*]
    cancelled --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `pending_payment` | `POST /api/jobs/:id/practice` | CP-05 |
| `pending_payment` → `active` | SePay webhook / xác nhận tay của Admin (đường ray `company_practice`) | CP-06 |
| `active` → `completed` | ghi kết quả vòng cuối | CP-08 |
| `pending_payment` → `cancelled` | ứng viên bỏ gói chưa thanh toán `POST /api/company-practices/:id/cancel` | CP-06 |
| `pending_payment` / `active` → `cancelled` | Admin huỷ gói và hoàn tiền; huỷ hàng loạt khi công ty `suspended` | CP-09b |

**Đã code (CP-02):** chỉ model và index. Partial unique `candidate_job_open_unique` trên `{candidateId, jobPostId}` khi `status ∈ {pending_payment, active}`: mỗi ứng viên 1 gói đang chạy mỗi job (Q14); gói `completed` / `cancelled` thì mua lại được. **CP-09b:** `active` / `pending_payment → cancelled` qua `cancelPracticeByAdmin` và `cancelPracticesOfSuspendedCompany` (Q20, khi Admin khoá công ty) trong `companyPracticeAdminService.js`; hoàn tiền cộng dồn `Payment.refundAmount` → `refund_pending` → admin xác nhận `refunded` / `partial_refund`. **CP-06:** `pending_payment → active` qua `confirmCompanyPracticeTransfer` (`companyPracticePaymentService.js`, SePay hoặc admin), cùng lúc vòng 1 `locked → open`; giao dịch CK hết hạn 15 phút thì gói vẫn `pending_payment`, checkout lại cấp mã mới; ứng viên bỏ gói chưa thanh toán (`POST /api/company-practices/:id/cancel`) → `cancelled`; **đề xuất (as):** 409 khi Payment CK của gói còn hạn hoặc ứng viên đã báo chuyển khoản (tiền về sau khi hủy sẽ không khớp được giao dịch nào). **CP-05:** `purchaseCompanyPractice` (`services/companyPracticeService.js`) tạo gói `pending_payment` cùng các vòng `locked` (mục 20) trong một transaction (MongoDB standalone: tạo vòng lỗi thì xoá gói vừa tạo).

---

## 20. Vòng luyện — `CompanyPracticeRound.status` / `outcome` (CP-02, đơn V4)

```mermaid
stateDiagram-v2
    [*] --> locked : Tạo cùng gói
    locked --> open : Gói active và vòng trước có kết quả (Q8)
    open --> proposed : HR xếp lịch (giờ do công ty tự sắp)
    proposed --> proposed : HR đổi lịch trước khi ứng viên trả lời
    proposed --> scheduled : Ứng viên xác nhận tham gia
    proposed --> open : Ứng viên báo không tham gia (kèm lý do)
    proposed --> done : Tới giờ hẹn chưa trả lời<br/>(not_passed, không hoàn tiền)
    scheduled --> done : Company Mod ghi kết quả<br/>(ứng viên vắng = done + not_passed)
    scheduled --> open : Công ty vắng (Q13)<br/>hoặc Admin chọn phương án 1 của Q17
    locked --> cancelled : Huỷ gói
    open --> cancelled : Huỷ gói
    proposed --> cancelled : Huỷ gói
    scheduled --> cancelled : Huỷ gói / Admin chọn phương án 2 của Q17
    done --> [*]
    cancelled --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| `locked` → `open` | khi gói sang `active` (vòng 1) và khi vòng trước sang `done` | CP-06, CP-08 |
| `open` / `proposed` → `proposed` | HR xếp / đổi lịch: `proposeRoundSchedule`, `POST /api/company/practices/:id/rounds/:rid/schedule` | CP-07, đề xuất (av) |
| `proposed` → `scheduled` | ứng viên xác nhận: `respondRoundSchedule` `{ accept: true }` | CP-07, đề xuất (av) |
| `proposed` → `open` | ứng viên báo không tham gia `{ accept: false, reason }`; lý do lưu ở `declines[]` | CP-07, đề xuất (av) |
| `proposed` → `done` | tới giờ hẹn chưa trả lời **và lịch gửi trước giờ bắt đầu ≥ 24 giờ** (`proposalForfeitsIfUnanswered`): `expireUnansweredProposals` trong `bookingStaleSweepJob` (`not_passed`, `noShowBy: candidate`, công ty vẫn được ghi tiền) | đề xuất (av), A-04 |
| `proposed` → `open` | tới giờ hẹn chưa trả lời mà lịch gửi sát giờ hơn 24 giờ: vòng quay về chờ HR xếp lại, không ghi kết quả, không ghi tiền (event `unanswered_reopened`) | A-04 |
| `scheduled` → `done` | Company Mod ghi `outcome`, điểm rubric, nhận xét, `interviewerName` | CP-08 |
| `scheduled` → `proposed` | công ty dời lịch đã chốt trước giờ bắt đầu, kèm lý do: `proposeRoundSchedule` (`movedByCompany: true`; ứng viên không trả lời thì `proposed → open`, không huỷ vòng) | 17/12/2026 |
| `scheduled` → `open` | công ty vắng (chỉ sau giờ bắt đầu); Admin xử lý vòng gắn cờ `staleFlaggedAt` (Q17, phương án 1) | CP-08, CP-09b |
| → `cancelled` | huỷ gói; Q17 phương án 2 (hoàn `shareAmount` vòng đó, mở vòng sau) | CP-09b |

`outcome`: `passed` hoặc `not_passed`; không có học lại (Q8). **Đã code (CP-02):** chỉ model và index. **CP-09b (Q17):** Admin `resolveFlaggedRound` — `reopen` (`scheduled → open`, như công ty vắng) hoặc `cancel_round` (`scheduled → cancelled`, hoàn `shareAmount`, mở vòng sau). **CP-08:** `scheduled → done` qua `recordRoundOutcome` / ứng viên vắng `recordRoundNoShow(candidate)`, rồi `afterRoundDone` (ghi có công ty `tryCreditCompanyForRound`, vòng kế `locked → open`, vòng cuối → gói `completed`); công ty vắng `scheduled → open` qua `reopenRoundAsCompanyNoShow` (`noShowBy`, `companyNoShowCount`); Q17 `flagStalePracticeRounds` trong `bookingStaleSweepJob` gắn `staleFlaggedAt` sau 48 giờ (`companyPracticeOutcomeService.js`). **CP-07, đề xuất (av) 03/12/2026:** HR xếp lịch `open | proposed → proposed` qua `proposeRoundSchedule`, ứng viên trả lời qua `respondRoundSchedule` (`proposed → scheduled` hoặc `proposed → open`), lịch không trả lời tới giờ hẹn → `done` qua `expireUnansweredProposals` (`companyPracticeRoundsService.js`; mọi cập nhật có điều kiện theo `status` và giờ hẹn). Vòng `proposed` cũng giữ giờ của ứng viên trong `findCandidateBookingConflict`; nhắc lịch ~1 giờ trước qua `runPracticeRoundReminders` trong `bookingReminderJob`. Unique `{practiceId, order}`; partial unique `slot_scheduled_unique` trên `{jobPostId, date, timeSlot}` khi `status: scheduled` (mỗi khung giờ của job 1 vòng).

---

## 21. Rubric công ty — `CompanyRubric.status` (CO-07, CO-08)

```mermaid
stateDiagram-v2
    [*] --> draft : Company Mod tạo rubric<br/>(version = version lớn nhất cùng roleCategory + 1)
    draft --> draft : Company Mod sửa
    draft --> pending_review : Company Mod gửi duyệt<br/>[≥ 1 tiêu chí, tổng trọng số = 100, đủ 6 mức 0–5]
    rejected --> rejected : Company Mod sửa<br/>(giữ status)
    rejected --> pending_review : Company Mod gửi duyệt lại
    pending_review --> approved : Platform Mod duyệt
    pending_review --> rejected : Platform Mod từ chối<br/>(bắt buộc lý do)
    approved --> archived : Version khác cùng công ty + roleCategory<br/>được duyệt
    archived --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `draft` | `POST /api/company/rubrics` (`createRubric`, `controllers/companyWorkspaceController.js`) | CO-07 |
| `draft` / `rejected` → giữ nguyên (sửa) | `PATCH /api/company/rubrics/:id` (`updateRubric`); rubric `approved` / `archived` → 400, `pending_review` → 409 | CO-07 |
| `draft` / `rejected` → `pending_review` | `POST /api/company/rubrics/:id/submit` (`submitRubric`): ghi `submittedAt` (AI-07), gọi `scheduleRubricReview` (CO-09); status khác → 409 | CO-07 |
| `pending_review` → `approved` | `POST /api/moderator/rubrics/:id/approve` (`ModeratorRubricController.approve`), ghi `moderationNote` | CO-08 |
| `approved` → `archived` | Cùng lời gọi `approve`: `updateMany` mọi rubric `approved` khác cùng `companyId` + `roleCategory` | CO-08 |
| `pending_review` → `rejected` | `POST /api/moderator/rubrics/:id/reject` (`ModeratorRubricController.reject`); thiếu `comment` → 400 | CO-08 |

**Đã code (CO-07, CO-08):** mỗi `companyId` + `roleCategory` tối đa 1 rubric `approved` (lưu trữ bản cũ ngay trước khi ghi bản mới; không có unique index). Sửa không đổi `status`: rubric bị từ chối sửa xong vẫn `rejected` cho tới khi gửi lại. Rubric `approved` / `archived` không sửa được, muốn đổi thì tạo bản nháp version mới. `approve` và `reject` tìm rubric theo id, **không kiểm `status` hiện tại**: gọi thẳng API vẫn duyệt / từ chối được rubric không ở `pending_review`; màn `/moderator/rubrics` chỉ liệt kê `pending_review` (mặc định của `list`). **CO-09:** `aiReview.status` (`pending → done | failed`) chỉ là gợi ý cho Platform Mod, không đổi `status` rubric; chạy lại bằng `POST /api/moderator/rubrics/:id/ai-review`.

**Tác động:** chỉ rubric `approved` gắn được vào job (`assertRubricAttachable`, `jobPostsService.js`, JB-01) và vòng luyện (`assertRubricsAttachable`, `companyPracticeCompanyService.js`, CP-04). Đăng job nháp kiểm lại rubric, nên rubric đã `archived` sau khi gắn thì đăng bị 400. Câu doanh nghiệp chỉ vào phỏng vấn AI khi rubric của job còn `approved` (`eligibleCompanyQuestionsByJob`, JB-06). Miner ví dụ neo (AI-18) chỉ đọc rubric `approved`. Loại thông báo `rubric_approved`, `rubric_rejected` đã khai báo trong `NOTIFICATION_TYPE_GROUPS` nhưng chưa hàm nào gửi. Không job nào lọc theo status này.

---

## 22. Công ty — `Company.status` (CO-01)

```mermaid
stateDiagram-v2
    [*] --> active : Admin tạo công ty
    [*] --> suspended : Admin tạo công ty<br/>kèm status=suspended
    active --> suspended : Admin tạm khóa<br/>(hủy mọi gói luyện đang chạy, Q20)
    suspended --> active : Admin mở khóa
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `active` (hoặc `suspended` nếu body gửi `status: "suspended"`) | `POST /api/admin/companies` (`createCompany`, `services/companyService.js`) | CO-01 |
| `active` ⇄ `suspended` | `PATCH /api/admin/companies/:id/status { status }` (`AdminCompanyController.toggleStatus` → `setCompanyStatus`); giá trị khác `active` / `suspended` → 400 | CO-01 |
| Hệ quả `→ suspended` | `cancelPracticesOfSuspendedCompany` (`services/companyPracticeAdminService.js`): gói `pending_payment` / `active` → `cancelled`, hoàn T − phần các vòng đã xong (mục 19) | CP-09b |

`setCompanyStatus` ghi thẳng, không kiểm trạng thái cũ; gửi `suspended` lần nữa thì quét gói lại (không còn gói để hủy). Mở khóa không khôi phục gói đã hủy. Khi công ty `suspended`:
- `requireCompanyModerator` trả 403 cho mọi route `/api/company/*`.
- `findPublicJob` / `listPublicJobs` (`publicJobsService.js`) bỏ job của công ty: `GET /api/jobs/:id`, ứng tuyển (`POST /api/jobs/:id/apply`), mua gói luyện (`POST /api/jobs/:id/practice`) và báo cáo tin trả 404. `JobPost.status` giữ nguyên, mở khóa thì tin hiện lại.
- Câu doanh nghiệp không vào phỏng vấn AI (`companyInterviewQuestionService.js`); job không vào gợi ý (`recommendationsService.js`) và job xem gần đây (`recentJobsService.js`).
- Không tạo được lời mời Company Moderator (400); link mời cũ không nhận được (`verifyInviteToken` → 403).

---

## 23. Lời mời Company Moderator — `CompanyInvite.status` (CO-02)

```mermaid
stateDiagram-v2
    [*] --> pending : Admin mời email<br/>[công ty active, chưa có Company Mod khác]
    pending --> accepted : Người nhận đặt mật khẩu<br/>+ đồng ý điều khoản rubric
    accepted --> pending : Tạo tài khoản lỗi<br/>(trả lời mời về)
    pending --> revoked : Admin thu hồi
    pending --> revoked : Admin mời lại cùng email<br/>(thay bằng lời mời mới)
    pending --> expired : Mở link sau expiresAt (7 ngày)
    accepted --> [*]
    revoked --> [*]
    expired --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| → `pending` | `POST /api/admin/companies/:id/invites` (`inviteCompanyModerator`, `services/companyService.js`): lưu `tokenHash`, `expiresAt` = now + 7 ngày. Công ty `suspended` hoặc email thuộc role khác / công ty khác → 400; công ty đã có Company Mod hoặc lời mời chờ nhận tới email khác → 409 | CO-02 |
| `pending` → `revoked` (mời lại) | Cùng hàm trên: `updateMany` lời mời `pending` cùng công ty + email trước khi tạo lời mời mới | CO-02 |
| `pending` → `revoked` | `POST /api/admin/companies/:id/invites/:inviteId/revoke` (`revokeCompanyInvite`, cập nhật có điều kiện `status: pending`); lời mời không còn `pending` → 409 | CO-02 |
| `pending` → `expired` | `verifyInviteToken` khi now > `expiresAt`, gọi từ `GET /api/company-invites/verify/:token` và `POST /api/company-invites/accept`; trả 400 | CO-02 |
| `pending` → `accepted` | `POST /api/company-invites/accept` (`acceptInvite`): bắt buộc `acceptRubricTerms: true` (400) đúng `termsVersion` hiện tại (409); giành lời mời bằng `findOneAndUpdate` có điều kiện `status: pending`, ghi `acceptedAt`, `rubricTermsAcceptedAt`, `rubricTermsVersion` | CO-02 |
| `accepted` → `pending` | `acceptInvite`: tạo / cập nhật User `company_moderator` lỗi thì trả lời mời về `pending`, xóa các mốc đồng ý | CO-02 |

`expired` chỉ được ghi khi có người mở link: không job nào quét, nên lời mời quá hạn chưa ai mở vẫn nằm ở `pending`; lời mời đó không chặn việc mời email khác (điều kiện `expiresAt > now` khi kiểm lời mời đang chờ). Nhận lời mời lần đầu của công ty còn ghi `Company.rubricSharingConsent` (chỉ khi `acceptedAt` đang `null`). Quyết định 7 (BR-36): mỗi công ty 1 Company Moderator; `assertNoOtherModerator` kiểm cả lúc mời và lúc nhận, tài khoản đã khóa (`isActive: false`) không tính.

---

## 24. Webhook SePay — `SepayWebhookEvent.status`

```mermaid
stateDiagram-v2
    [*] --> ignored : transferType ≠ in<br/>(tiền ra)
    [*] --> received : Tiền vào<br/>(ghi số tiền, orderRef, payload)
    received --> unmatched : Không có mã PI… / không đơn chờ<br/>khớp mã + số tiền / khớp ≥ 2 đơn
    received --> held_inactive_account : Khớp 1 đơn<br/>[tài khoản người trả đã đóng]
    received --> failed : Khớp 1 đơn,<br/>hàm xác nhận trả lỗi
    received --> processed : Khớp 1 đơn, xác nhận xong<br/>(ghi processingMs, QA-04)
    unmatched --> received : SePay gửi lại cùng sepayId
    failed --> received : SePay gửi lại cùng sepayId
    received --> received : Gửi lại khi đơn là giỏ hàng<br/>(chạy tiếp lần trước dở dang)
    processed --> [*]
    held_inactive_account --> [*]
```

| Chuyển | Hàm / endpoint | Task |
|:-------|:---------------|:-----|
| Mọi chuyển | `handleSepayWebhook` → `upsertSepayLog` (`findOneAndUpdate` upsert theo `sepayId`), `services/sepayWebhookService.js` — `POST /api/payments/webhook/sepay` | — |
| → `ignored` | `transferType` khác `in`; ghi thẳng, không qua `received` | — |
| `received` → `unmatched` | `parsePiOrderFromText` không ra mã (`no_order_ref`); `findPendingTargets` + `amountsMatch` không còn đơn nào (`no_match`) hoặc còn > 1 đơn (`ambiguous`) | — |
| `received` → `held_inactive_account` | `holdIfPayerInactive` (`services/heldPaymentService.js`): Payment `pending` → `held_inactive_account`, không mở quyền | — |
| `received` → `failed` / `processed` | `autoConfirmTarget` gọi hàm xác nhận theo `entityType` (giỏ hàng, booking, nhóm booking, khóa học, gói Pro, `learning_path` LP-10, `company_practice` CP-06); `processed` ghi `receivedAt`, `processedAt`, `processingMs` | QA-04 |
| `unmatched` / `failed` → `received` | Lần gọi sau cùng `sepayId` chạy lại từ đầu (chỉ `processed`, `held_inactive_account` và `received` không phải giỏ hàng bị coi là trùng) | — |

Webhook gửi lại khi bản ghi đang `processed` / `held_inactive_account` trả 200 `idempotent: true`, **không ghi gì** (không chuyển `ignored`). Bản ghi `received` của đơn không phải giỏ hàng (lần trước dừng giữa chừng) cũng bị coi là trùng nên không tự chạy lại; đơn đó chờ admin xác nhận tay. Lỗi trước khi ghi log (MongoDB chưa sẵn sàng 503, sai API key 401, thiếu id giao dịch 400) không tạo bản ghi. Mọi trường hợp đã ghi log đều trả HTTP 200 cho SePay. `npm run qa:sepay-reconcile` (QA-04) đọc 20 bản ghi `processed` mới nhất. Không job nào lọc theo status này.

---

## 25. Kỹ năng và hồ sơ kỹ năng — `Skill.status`, `RoleSkillProfile.status` (IV-01)

Hai trạng thái `active` → `archived`, không có sơ đồ riêng. Chỉ đổi bằng cách sửa file trong `backend/src/data/interview/fresher/` rồi chạy `npm run db:sync-interview-skills` (`syncFresherSkills`, `services/interviewSkillCatalogService.js`); chưa có API. Script không tự lưu trữ skill có trong DB mà không có trong file, chỉ liệt kê (`untracked`). `buildRoleAliasIndex` (`utils/skillAliasMatcher.js`) bỏ skill `archived`. Không job nào lọc theo status này.

---

## 26. Kịch bản phỏng vấn AI — `InterviewScript.status` (IV-04)

```mermaid
stateDiagram-v2
    [*] --> draft : Platform Mod soạn mới<br/>hoặc chép bản đang dùng
    [*] --> approved : Seed bản 1<br/>(vai trò chưa có kịch bản)
    draft --> pending_review : Gửi duyệt<br/>[đủ cấu trúc, có phần kỹ thuật]
    pending_review --> approved : Duyệt
    pending_review --> draft : Trả lại (bắt buộc ghi chú)
    approved --> archived : Bản khác cùng vai trò được duyệt
    draft --> archived : Lưu trữ (bắt buộc lý do)
    pending_review --> archived : Lưu trữ
    approved --> archived : Lưu trữ thủ công<br/>(vai trò hết kịch bản dùng được)
    archived --> [*]
```

| Chuyển | Hàm (`services/interviewScriptService.js`) | Endpoint |
|:-------|:-------------------------------------------|:---------|
| `[*] → draft` | `createDraft` | `POST /api/moderator/interview-scripts` |
| Sửa nháp | `updateDraft` (chỉ `draft`, khác → 409) | `PATCH /api/moderator/interview-scripts/:id` |
| `draft → pending_review` | `submitScript` (`scriptStageErrors` rỗng, không thì 400) | `POST .../:id/submit` |
| `pending_review → approved` | `approveScript`: lưu trữ bản `approved` cũ trước, rồi duyệt | `POST .../:id/approve` |
| `pending_review → draft` | `returnScript` | `POST .../:id/return` |
| `→ archived` | `approveScript` (bản cũ), `archiveScript` | `POST .../:id/archive` |
| `[*] → approved` | `syncFresherScripts` | `npm run db:sync-interview-skills` |

Partial unique index `one_approved_per_role_level` giữ tối đa 1 bản `approved` mỗi `{roleCategory, level}`. Tạo buổi chỉ dùng `getApprovedScript` (không có bản `approved` → 409 "Vai trò này chưa có kịch bản phỏng vấn được duyệt."). Không job nào lọc theo status này.
