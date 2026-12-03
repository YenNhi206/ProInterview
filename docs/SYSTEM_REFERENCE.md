# System Reference — ProInterview

> **File sinh tự động** bởi `docs/tools/generate_system_reference.mjs` — không sửa tay. Sinh lúc 2026-12-03.
> Chạy lại: `node docs/tools/generate_system_reference.mjs` (từ thư mục gốc repo).
>
> Tài liệu diễn giải đi kèm: [SYSTEM_OVERVIEW](SYSTEM_OVERVIEW.md) · [LOGICAL_ERD](LOGICAL_ERD.md) · [STATE_MACHINES](STATE_MACHINES.md) · [ACTIVITY_DIAGRAMS](ACTIVITY_DIAGRAMS.md).

**Mục lục:** [1. Từ điển dữ liệu](#1-từ-điển-dữ-liệu-data-dictionary) · [2. API backend](#2-api-backend-express) · [3. Route frontend](#3-route-frontend) · [4. Biến môi trường](#4-biến-môi-trường) · [5. Job nền](#5-job-nền-backendsrcjobs) · [6. Host ngoài](#6-host-dịch-vụ-ngoài-được-gọi-trong-code)

## 1. Từ điển dữ liệu (data dictionary)

40 model. Mỗi bảng liệt kê **mọi** path của schema, kể cả sub-document lồng (`a[].b` = trường `b` của từng phần tử mảng `a`).

| Model | Collection | Số trường | Số index | File |
|:--|:--|--:|--:|:--|
| [Achievement](#achievement) | `achievements` | 10 | 1 | `backend/src/models/Achievement.js` |
| [Activity](#activity) | `activities` | 12 | 1 | `backend/src/models/Activity.js` |
| [AIImprovementProposal](#aiimprovementproposal) | `ai_improvement_proposals` | 36 | 3 | `backend/src/models/AIImprovementProposal.js` |
| [Application](#application) | `applications` | 25 | 4 | `backend/src/models/Application.js` |
| [Booking](#booking) | `bookings` | 82 | 7 | `backend/src/models/Booking.js` |
| [CandidateProfile](#candidateprofile) | `candidateprofiles` | 31 | 1 | `backend/src/models/CandidateProfile.js` |
| [Cart](#cart) | `carts` | 5 | 1 | `backend/src/models/Cart.js` |
| [CartOrder](#cartorder) | `cart_orders` | 28 | 2 | `backend/src/models/CartOrder.js` |
| [Company](#company) | `companies` | 24 | 3 | `backend/src/models/Company.js` |
| [CompanyInvite](#companyinvite) | `companyinvites` | 12 | 6 | `backend/src/models/CompanyInvite.js` |
| [CompanyPractice](#companypractice) | `company_practices` | 28 | 4 | `backend/src/models/CompanyPractice.js` |
| [CompanyPracticeRound](#companypracticeround) | `company_practice_rounds` | 50 | 5 | `backend/src/models/CompanyPracticeRound.js` |
| [CompanyRubric](#companyrubric) | `companyrubrics` | 40 | 4 | `backend/src/models/CompanyRubric.js` |
| [CostEvent](#costevent) | `costevents` | 11 | 4 | `backend/src/models/CostEvent.js` |
| [Coupon](#coupon) | `coupons` | 14 | 1 | `backend/src/models/Coupon.js` |
| [Course](#course) | `courses` | 70 | 4 | `backend/src/models/Course.js` |
| [CourseQA](#courseqa) | `courseqas` | 17 | 2 | `backend/src/models/CourseQA.js` |
| [CVAnalysis](#cvanalysis) | `cv_analyses` | 71 | 7 | `backend/src/models/CVAnalysis.js` |
| [CVDocument](#cvdocument) | `cvdocuments` | 53 | 4 | `backend/src/models/CVDocument.js` |
| [Enrollment](#enrollment) | `enrollments` | 41 | 2 | `backend/src/models/Enrollment.js` |
| [InterviewSession](#interviewsession) | `interview_sessions` | 146 | 5 | `backend/src/models/InterviewSession.js` |
| [JobPost](#jobpost) | `job_posts` | 44 | 3 | `backend/src/models/JobPost.js` |
| [LearningPath](#learningpath) | `learning_paths` | 33 | 4 | `backend/src/models/LearningPath.js` |
| [LearningPathSession](#learningpathsession) | `learning_path_sessions` | 27 | 3 | `backend/src/models/LearningPathSession.js` |
| [Mentor](#mentor) | `mentors` | 71 | 6 | `backend/src/models/Mentor.js` |
| [MentorKnowledge](#mentorknowledge) | `mentor_knowledge` | 12 | 4 | `backend/src/models/MentorKnowledge.js` |
| [MentorshipRequest](#mentorshiprequest) | `mentorship_requests` | 28 | 3 | `backend/src/models/MentorshipRequest.js` |
| [ModerationItem](#moderationitem) | `moderation_items` | 27 | 6 | `backend/src/models/ModerationItem.js` |
| [Notification](#notification) | `notifications` | 23 | 1 | `backend/src/models/Notification.js` |
| [Payment](#payment) | `payments` | 24 | 4 | `backend/src/models/Payment.js` |
| [PayoutRequest](#payoutrequest) | `payout_requests` | 22 | 5 | `backend/src/models/PayoutRequest.js` |
| [PromptVersion](#promptversion) | `prompt_versions` | 20 | 3 | `backend/src/models/PromptVersion.js` |
| [QuestionBank](#questionbank) | `question_bank` | 69 | 12 | `backend/src/models/QuestionBank.js` |
| [Report](#report) | `reports` | 15 | 2 | `backend/src/models/Report.js` |
| [Review](#review) | `reviews` | 18 | 2 | `backend/src/models/Review.js` |
| [SecurityLog](#securitylog) | `securitylogs` | 9 | 4 | `backend/src/models/SecurityLog.js` |
| [SepayWebhookEvent](#sepaywebhookevent) | `sepaywebhookevents` | 15 | 1 | `backend/src/models/SepayWebhookEvent.js` |
| [Subscription](#subscription) | `subscriptions` | 19 | 1 | `backend/src/models/Subscription.js` |
| [User](#user) | `users` | 79 | 7 | `backend/src/models/User.js` |
| [UserEvent](#userevent) | `user_events` | 10 | 4 | `backend/src/models/UserEvent.js` |

### Achievement

Collection `achievements` · `backend/src/models/Achievement.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `title` | String | ✔ |  |  |
| `content` | String | ✔ |  |  |
| `imageUrl` | String |  | "" |  |
| `images` | Array<String> |  |  |  |
| `category` | String |  | "Hoạt động" | enum: Tin tức \| Hoạt động \| Sự kiện |
| `isPublished` | Boolean |  | true |  |
| `date` | Date |  | Date.now |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ isPublished: 1, date: -1 }`

### Activity

Collection `activities` · `backend/src/models/Activity.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `type` | String | ✔ |  | enum: interview_completed \| cv_analyzed \| booking_created \| booking_completed \| course_enrolled \| course_completed \| plan_upgraded \| review_submitted |
| `description` | String | ✔ |  |  |
| `metadata.score` | Number |  |  |  |
| `metadata.matchScore` | Number |  |  |  |
| `metadata.mentorName` | String |  |  |  |
| `metadata.courseName` | String |  |  |  |
| `metadata.refId` | ObjectId |  |  |  |
| `metadata.refModel` | String |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1, createdAt: -1 }`

### AIImprovementProposal

Collection `ai_improvement_proposals` · `backend/src/models/AIImprovementProposal.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `target` | String | ✔ |  | enum: question_gen \| evaluation |
| `kind` | String | ✔ |  | enum: few_shot \| prompt_change \| calibration \| rubric_anchor |
| `groupKey` | String | ✔ |  | trim |
| `status` | String |  | "proposed" | enum: proposed \| approved \| rejected \| rolled_back |
| `summary` | String |  | "" |  |
| `evidence.moderationItemIds` | Array<ObjectId> |  |  | ref → ModerationItem |
| `evidence.overrideCount` | Number |  | 0 |  |
| `evidence.avgScoreDelta` | Number |  | null |  |
| `evidence.shrmKey` | String |  | "" |  |
| `evidence.companyCount` | Number |  | 0 |  |
| `evidence.rubricIds` | Array<ObjectId> |  |  | ref → CompanyRubric |
| `evidence.roleCategories` | Array<String> |  |  |  |
| `evidence.anchorPromptVersion` | String |  | "" |  |
| `evidence.redactedInInput` | Number |  | 0 |  |
| `evidence.redactedInOutput` | Number |  | 0 |  |
| `before` | Subdocument |  | () => ({}) |  |
| `before.promptKey` | String |  | "" |  |
| `before.version` | String |  | "" |  |
| `before.fewShotExamples` | Array<Subdocument> |  | [] |  |
| `before.fewShotExamples[].input` | String |  | "" |  |
| `before.fewShotExamples[].output` | String |  | "" |  |
| `before.fewShotExamples[].note` | String |  | "" |  |
| `after` | Subdocument |  | () => ({}) |  |
| `after.promptKey` | String |  | "" |  |
| `after.version` | String |  | "" |  |
| `after.fewShotExamples` | Array<Subdocument> |  | [] |  |
| `after.fewShotExamples[].input` | String |  | "" |  |
| `after.fewShotExamples[].output` | String |  | "" |  |
| `after.fewShotExamples[].note` | String |  | "" |  |
| `backtest` | Mixed |  | null |  |
| `review.by` | ObjectId |  | null | ref → User |
| `review.at` | Date |  | null |  |
| `review.note` | String |  | "" |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ status: 1, createdAt: -1 }`
- `{ evidence.moderationItemIds: 1 }` — unique, partial {"evidence.moderationItemIds":{"$type":"objectId"}}
- `{ target: 1, kind: 1, groupKey: 1 }` — unique, partial {"status":"proposed"}

### Application

Collection `applications` · `backend/src/models/Application.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `jobPostId` | ObjectId | ✔ |  | ref → JobPost |
| `companyId` | ObjectId | ✔ |  | ref → Company |
| `candidateId` | ObjectId | ✔ |  | ref → User |
| `cvId` | ObjectId |  | null | ref → CVDocument |
| `candidateName` | String |  | "" |  |
| `jobTitle` | String |  | "" |  |
| `consent` | Subdocument | ✔ |  |  |
| `consent.given` | Boolean | ✔ |  |  |
| `consent.at` | Date | ✔ |  |  |
| `consent.scope` | Array<String> |  | () => [...APPLICATION_CONSENT_SCOPE] |  |
| `consent.version` | String |  | "jb08-v1" |  |
| `snapshot` | Mixed |  | null |  |
| `status` | String |  | "submitted" | enum: submitted \| viewed \| shortlisted \| rejected \| withdrawn |
| `history` | Array<Subdocument> |  | [] |  |
| `history[].status` | String | ✔ |  | enum: submitted \| viewed \| shortlisted \| rejected \| withdrawn |
| `history[].at` | Date | ✔ |  |  |
| `history[].by` | ObjectId |  | null | ref → User |
| `history[].note` | String |  | "" |  |
| `submittedAt` | Date | ✔ |  |  |
| `viewedAt` | Date |  | null |  |
| `decidedAt` | Date |  | null |  |
| `withdrawnAt` | Date |  | null |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ jobPostId: 1, candidateId: 1 }` — unique
- `{ candidateId: 1, submittedAt: -1 }`
- `{ companyId: 1, status: 1, submittedAt: -1 }`
- `{ companyId: 1, jobPostId: 1, submittedAt: -1 }`

### Booking

Collection `bookings` · `backend/src/models/Booking.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `mentorId` | ObjectId | ✔ |  | ref → Mentor |
| `mentorshipRequestId` | ObjectId |  |  | ref → MentorshipRequest |
| `learningPathId` | ObjectId |  |  | ref → LearningPath |
| `learningPathSessionId` | ObjectId |  |  | ref → LearningPathSession |
| `date` | String | ✔ |  |  |
| `timeSlot` | String | ✔ |  |  |
| `durationMinutes` | Number | ✔ |  |  |
| `timezone` | String |  | "Asia/Ho_Chi_Minh" |  |
| `sessionType` | String | ✔ |  | enum: mock_interview \| cv_review \| career_consulting \| custom \| assessment |
| `notes` | String |  | "" |  |
| `cvFileName` | String |  | "" |  |
| `jdFileName` | String |  | "" |  |
| `cvFileUrl` | String |  | "" |  |
| `jdFileUrl` | String |  | "" |  |
| `meetingLink` | String |  | "" |  |
| `status` | String |  | "pending" | enum: pending \| confirmed \| in_progress \| completed \| cancelled \| rescheduled \| no_show |
| `price` | Number | ✔ |  |  |
| `platformFeeRate` | Number |  | 0.3 |  |
| `platformFee` | Number | ✔ |  |  |
| `vat` | Number | ✔ |  |  |
| `totalAmount` | Number | ✔ |  |  |
| `discountRate` | Number |  | 0 |  |
| `discountAmount` | Number |  | 0 |  |
| `couponCode` | String |  | "" |  |
| `couponDiscountAmount` | Number |  | 0 |  |
| `paymentStatus` | String |  | "pending" | enum: pending \| paid \| refund_pending \| refunded \| partial_refund \| failed |
| `paymentMethod` | String |  | "" | enum: momo \| zalopay \| vnpay \| card \| transfer \| learning_path \| "" |
| `paymentRef` | String |  | "" |  |
| `paymentExpiresAt` | Date |  |  |  |
| `transferSubmittedAt` | Date |  |  |  |
| `transferConfirmedAt` | Date |  |  |  |
| `transferConfirmedBy` | ObjectId |  |  | ref → User |
| `transferForceConfirm` | Boolean |  | false |  |
| `transferForceNote` | String |  | "" |  |
| `paidAt` | Date |  |  |  |
| `rescheduleHistory` | Array<Subdocument> |  |  |  |
| `rescheduleHistory[].oldDate` | String |  |  |  |
| `rescheduleHistory[].oldTimeSlot` | String |  |  |  |
| `rescheduleHistory[].newDate` | String |  |  |  |
| `rescheduleHistory[].newTimeSlot` | String |  |  |  |
| `rescheduleHistory[].reason` | String |  |  |  |
| `rescheduleHistory[].changedBy` | String |  |  | enum: user \| mentor |
| `rescheduleHistory[].changedAt` | Date |  | Date.now |  |
| `cancelledBy` | String |  | "" | enum: user \| mentor \| system \| "" |
| `cancelReason` | String |  | "" |  |
| `cancelledAt` | Date |  |  |  |
| `mentorCancelResolution` | String |  | "" | enum: "" \| awaiting_user \| late_cancel_refund \| no_show_refund \| reschedule \| change_mentor \| refund |
| `mentorCancelResolutionAt` | Date |  |  |  |
| `rebookCreditVnd` | Number |  |  |  |
| `rebookCreditStatus` | String |  | "" | enum: "" \| available \| consumed |
| `rebookCreditUsedOnBookingId` | ObjectId |  |  | ref → Booking |
| `rebookCreditRemainderVnd` | Number |  |  |  |
| `creditSourceBookingId` | ObjectId |  |  | ref → Booking |
| `cancelRefundAmountVnd` | Number |  |  |  |
| `cancelRetainedAmountVnd` | Number |  |  |  |
| `cancelRefundPercent` | Number |  |  |  |
| `refundReceiveBankName` | String |  | "" | trim |
| `refundReceiveAccountNumber` | String |  | "" | trim |
| `refundReceiveAccountHolder` | String |  | "" | trim |
| `refundCompletedAt` | Date |  |  |  |
| `refundCompletedBy` | ObjectId |  |  | ref → User |
| `mentorNotes` | String |  | "" |  |
| `reviewId` | ObjectId |  |  | ref → Review |
| `completedAt` | Date |  |  |  |
| `earningsClearAt` | Date |  |  |  |
| `earningsClearedAt` | Date |  |  |  |
| `earningsClearFailedAt` | Date |  |  |  |
| `earningsNetAmount` | Number |  |  |  |
| `mentorEarningsCreditedAt` | Date |  |  |  |
| `mentorCheckInImageUrl` | String |  | "" |  |
| `mentorCheckInAt` | Date |  |  |  |
| `mentorCheckInUserId` | ObjectId |  |  | ref → User |
| `staleFlaggedAt` | Date |  |  |  |
| `mentorSessionCapture.transcript` | String |  | "" |  |
| `mentorSessionCapture.questionsAsked` | Array<String> |  |  | trim |
| `mentorSessionCapture.commonMistakes` | Array<String> |  |  | trim |
| `mentorSessionCapture.keyInsights` | Array<String> |  |  | trim |
| `mentorSessionCapture.updatedAt` | Date |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1, status: 1 }`
- `{ learningPathId: 1, createdAt: 1 }` — partial {"learningPathId":{"$type":"objectId"}}
- `{ mentorshipRequestId: 1 }` — unique, partial {"mentorshipRequestId":{"$type":"objectId"},"status":{"$in":["pending","confirmed","in_progress","completed","rescheduled"]},"sessionType":{"$in":["mock_interview","cv_review","career_consulting","custom"]}}
- `{ mentorId: 1, date: 1 }`
- `{ status: 1 }`
- `{ mentorId: 1, date: 1, timeSlot: 1 }` — unique, partial {"status":{"$in":["pending","confirmed","in_progress"]}}
- `{ paymentRef: 1 }` — unique, partial {"paymentRef":{"$gt":""},"paymentStatus":"pending"}

### CandidateProfile

Collection `candidateprofiles` · `backend/src/models/CandidateProfile.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User; unique; index |
| `headline` | String |  | "" | maxlength 200; trim |
| `targetRole` | String |  | "" | maxlength 120; trim |
| `targetRoles` | Array<String> |  | [] |  |
| `summary` | String |  | "" | maxlength 3000; trim |
| `yearsOfExperience` | Number |  | 0 | min 0 |
| `defaultCvId` | ObjectId |  | null | ref → CVDocument |
| `competencies` | Array<Subdocument> |  | [] |  |
| `competencies[].key` | String | ✔ |  |  |
| `competencies[].name` | String |  | "" |  |
| `competencies[].category` | String |  | "" |  |
| `competencies[].level` | Number |  | null | min 0; max 5 |
| `competencies[].score` | Number |  | 0 | min 0; max 100 |
| `competencies[].evidenceCount` | Number |  | 0 |  |
| `competencies[].sources` | Array<Subdocument> |  | [] |  |
| `competencies[].sources[].type` | String | ✔ |  | enum: ai_interview \| mentor_session \| course \| company_practice |
| `competencies[].sources[].refId` | ObjectId |  | null |  |
| `competencies[].sources[].title` | String |  | "" |  |
| `competencies[].sources[].level` | Number |  | null | min 0; max 5 |
| `competencies[].sources[].score` | Number |  | null | min 0; max 100 |
| `competencies[].sources[].at` | Date |  | Date.now |  |
| `competenciesVersion` | String |  | "" |  |
| `competenciesComputedAt` | Date |  | null |  |
| `isVerified` | Boolean |  | false |  |
| `verifiedAt` | Date |  | null |  |
| `recentJobViews` | Array<Subdocument> |  | [] |  |
| `recentJobViews[].jobPostId` | ObjectId | ✔ |  | ref → JobPost |
| `recentJobViews[].viewedAt` | Date |  | Date.now |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }` — unique

### Cart

Collection `carts` · `backend/src/models/Cart.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User; unique |
| `courseIds` | Array<ObjectId> |  |  | ref → Course |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }` — unique

### CartOrder

Collection `cart_orders` · `backend/src/models/CartOrder.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `orderRef` | String | ✔ |  | unique |
| `items` | Array<Subdocument> | ✔ |  |  |
| `items[].courseId` | ObjectId | ✔ |  | ref → Course |
| `items[].enrollmentId` | ObjectId | ✔ |  | ref → Enrollment |
| `items[].title` | String | ✔ |  |  |
| `items[].thumbnail` | String |  | "" |  |
| `items[].originalPrice` | Number | ✔ |  |  |
| `items[].price` | Number | ✔ |  |  |
| `items[].discountRate` | Number |  | 0 |  |
| `items[].discountAmount` | Number |  | 0 |  |
| `items[].couponDiscountAmount` | Number |  | 0 |  |
| `items[].platformFeeRate` | Number | ✔ |  |  |
| `items[].platformFee` | Number | ✔ |  |  |
| `totalAmount` | Number | ✔ |  |  |
| `couponCode` | String |  | "" |  |
| `status` | String |  | "preparing" | enum: preparing \| pending \| paid \| expired |
| `active` | Boolean |  | true |  |
| `paymentExpiresAt` | Date | ✔ |  |  |
| `paidAt` | Date |  |  |  |
| `invoiceSnapshot` | Mixed |  |  |  |
| `fulfilledAt` | Date |  |  |  |
| `fulfillmentLockUntil` | Date |  |  |  |
| `paymentNote` | String |  |  |  |
| `confirmedBy` | ObjectId |  |  | ref → User |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ orderRef: 1 }` — unique
- `{ userId: 1 }` — unique, partial {"active":true}

### Company

Collection `companies` · `backend/src/models/Company.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `name` | String | ✔ |  | trim |
| `slug` | String | ✔ |  | unique; lowercase; trim |
| `logo` | String |  | "" |  |
| `website` | String |  | "" | trim |
| `industry` | String |  | "" | trim |
| `size` | String |  | "" |  |
| `description` | String |  | "" |  |
| `address` | String |  | "" |  |
| `taxCode` | String |  | "" |  |
| `status` | String |  | "active" | enum: active \| suspended; index |
| `rubricSharingConsent.acceptedAt` | Date |  | null |  |
| `rubricSharingConsent.acceptedBy` | ObjectId |  | null | ref → User |
| `rubricSharingConsent.termsVersion` | String |  | "" |  |
| `practiceFeeRate` | Number |  | 0.3 | min 0; max 1 |
| `payoutAccount.bankName` | String |  | "" | trim |
| `payoutAccount.accountNumber` | String |  | "" | trim |
| `payoutAccount.accountName` | String |  | "" | trim |
| `finance.availableBalance` | Number |  | 0 |  |
| `finance.clearingBalance` | Number |  | 0 |  |
| `finance.pendingBalance` | Number |  | 0 |  |
| `finance.totalEarned` | Number |  | 0 |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ slug: 1 }` — unique
- `{ status: 1 }`
- `{ name: 1 }`

### CompanyInvite

Collection `companyinvites` · `backend/src/models/CompanyInvite.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `companyId` | ObjectId | ✔ |  | ref → Company; index |
| `email` | String | ✔ |  | index; lowercase; trim |
| `tokenHash` | String | ✔ |  | index |
| `status` | String |  | "pending" | enum: pending \| accepted \| revoked \| expired; index |
| `expiresAt` | Date | ✔ |  | index |
| `acceptedAt` | Date |  | null |  |
| `rubricTermsAcceptedAt` | Date |  | null |  |
| `rubricTermsVersion` | String |  | "" |  |
| `invitedBy` | ObjectId |  | null | ref → User |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ companyId: 1 }`
- `{ email: 1 }`
- `{ tokenHash: 1 }`
- `{ status: 1 }`
- `{ expiresAt: 1 }`
- `{ email: 1, status: 1 }`

### CompanyPractice

Collection `company_practices` · `backend/src/models/CompanyPractice.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `candidateId` | ObjectId | ✔ |  | ref → User |
| `companyId` | ObjectId | ✔ |  | ref → Company |
| `jobPostId` | ObjectId | ✔ |  | ref → JobPost |
| `cvId` | ObjectId | ✔ |  | ref → CVDocument |
| `consent` | Subdocument | ✔ |  |  |
| `consent.given` | Boolean | ✔ |  |  |
| `consent.at` | Date | ✔ |  |  |
| `consent.scope` | Array<String> |  | fn() |  |
| `consent.version` | String |  | "v1" |  |
| `jobTitle` | String |  | "" | trim |
| `roundsSnapshot` | Array<Subdocument> | ✔ |  |  |
| `roundsSnapshot[].order` | Number | ✔ |  | min 1 |
| `roundsSnapshot[].name` | String | ✔ |  | maxlength 120; trim |
| `roundsSnapshot[].durationMinutes` | Number | ✔ | 60 | min 15; max 240 |
| `roundsSnapshot[].description` | String |  | "" | maxlength 2000; trim |
| `roundsSnapshot[].rubricId` | ObjectId |  | null | ref → CompanyRubric |
| `totalAmount` | Number | ✔ |  | min 0 |
| `platformFeeRate` | Number |  | 0.3 | min 0; max 1 |
| `paymentRef` | String |  | "" | trim |
| `status` | String |  | "pending_payment" | enum: pending_payment \| active \| completed \| cancelled |
| `paidAt` | Date |  |  |  |
| `completedAt` | Date |  |  |  |
| `cancelledAt` | Date |  |  |  |
| `cancelReason` | String |  | "" | maxlength 1000; trim |
| `cancelledBy` | ObjectId |  | null | ref → User |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ candidateId: 1, jobPostId: 1 }` — unique, partial {"status":{"$in":["pending_payment","active"]}}
- `{ companyId: 1, status: 1, createdAt: -1 }`
- `{ candidateId: 1, createdAt: -1 }`
- `{ paymentRef: 1 }` — unique, partial {"paymentRef":{"$gt":""},"status":"pending_payment"}

### CompanyPracticeRound

Collection `company_practice_rounds` · `backend/src/models/CompanyPracticeRound.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `practiceId` | ObjectId | ✔ |  | ref → CompanyPractice |
| `candidateId` | ObjectId | ✔ |  | ref → User |
| `companyId` | ObjectId | ✔ |  | ref → Company |
| `jobPostId` | ObjectId | ✔ |  | ref → JobPost |
| `order` | Number | ✔ |  | min 1 |
| `name` | String | ✔ |  | maxlength 120; trim |
| `durationMinutes` | Number | ✔ |  | min 15; max 240 |
| `description` | String |  | "" | maxlength 2000; trim |
| `rubricId` | ObjectId |  | null | ref → CompanyRubric |
| `status` | String |  | "locked" | enum: locked \| open \| scheduled \| done \| cancelled |
| `date` | String |  | "" | trim |
| `timeSlot` | String |  | "" | trim |
| `scheduledAt` | Date |  |  |  |
| `reminderSentAt` | Date |  | null |  |
| `outcome` | String |  | null | enum: passed \| not_passed \| null |
| `rubricScores` | Array<Subdocument> |  | [] |  |
| `rubricScores[].criterionKey` | String | ✔ |  |  |
| `rubricScores[].criterionName` | String |  | "" |  |
| `rubricScores[].shrmKey` | String |  | "" |  |
| `rubricScores[].weight` | Number |  | 0 |  |
| `rubricScores[].score` | Number | ✔ |  | min 0; max 5 |
| `rubricScores[].note` | String |  | "" | maxlength 1000; trim |
| `feedback` | Subdocument |  | () => ({}) |  |
| `feedback.summary` | String |  | "" | maxlength 4000; trim |
| `feedback.strengths` | Array<String> |  |  | maxlength 1000; trim |
| `feedback.improvements` | Array<String> |  |  | maxlength 1000; trim |
| `interviewerName` | String |  | "" | maxlength 120; trim |
| `outcomeRecordedBy` | ObjectId |  | null | ref → User |
| `doneAt` | Date |  |  |  |
| `noShowBy` | String |  | null | enum: null \| company \| candidate |
| `noShowAt` | Date |  | null |  |
| `companyNoShowCount` | Number |  | 0 | min 0 |
| `shareAmount` | Number |  | 0 | min 0 |
| `platformFee` | Number |  | 0 | min 0 |
| `staleFlaggedAt` | Date |  | null |  |
| `guestLink` | Subdocument |  | () => ({}) |  |
| `guestLink.tokenHash` | String |  | "" |  |
| `guestLink.expiresAt` | Date |  | null |  |
| `guestLink.issuedAt` | Date |  | null |  |
| `guestLink.issuedBy` | ObjectId |  | null | ref → User |
| `companyEarningsCreditedAt` | Date |  |  |  |
| `earningsNetAmount` | Number |  |  |  |
| `earningsClearAt` | Date |  |  |  |
| `earningsClearedAt` | Date |  |  |  |
| `earningsClearFailedAt` | Date |  |  |  |
| `cancelledAt` | Date |  |  |  |
| `cancelReason` | String |  | "" | maxlength 1000; trim |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ practiceId: 1, order: 1 }` — unique
- `{ jobPostId: 1, date: 1, timeSlot: 1 }` — unique, partial {"status":"scheduled"}
- `{ candidateId: 1, status: 1, date: 1 }`
- `{ status: 1, date: 1 }`
- `{ guestLink.tokenHash: 1 }` — unique, partial {"guestLink.tokenHash":{"$gt":""}}

### CompanyRubric

Collection `companyrubrics` · `backend/src/models/CompanyRubric.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `companyId` | ObjectId | ✔ |  | ref → Company; index |
| `roleCategory` | String | ✔ |  | index; trim |
| `title` | String | ✔ |  | trim |
| `description` | String |  | "" |  |
| `version` | Number |  | 1 |  |
| `status` | String |  | "draft" | enum: draft \| pending_review \| approved \| rejected \| archived; index |
| `criteria` | Array<Subdocument> |  | [] |  |
| `criteria[].name` | String | ✔ |  | trim |
| `criteria[].shrmKey` | String | ✔ |  | trim |
| `criteria[].weight` | Number | ✔ |  | min 1; max 100 |
| `criteria[].description` | String |  | "" |  |
| `criteria[].levels` | Map |  | () => ({}) | Map of String |
| `criteria[].levels.$*` | String |  |  |  |
| `criteria[].questionIds` | Array<ObjectId> |  |  | ref → QuestionBank |
| `criteria[]._id` | ObjectId |  |  |  |
| `submittedAt` | Date |  | null |  |
| `moderationNote` | Subdocument |  | () => ({}) |  |
| `moderationNote.reviewedBy` | ObjectId |  | null | ref → User |
| `moderationNote.reviewedAt` | Date |  | null |  |
| `moderationNote.comment` | String |  | "" |  |
| `aiReview` | Subdocument |  | () => ({}) |  |
| `aiReview.status` | String |  | null | enum: pending \| done \| failed |
| `aiReview.summary` | String |  | "" |  |
| `aiReview.flags` | Array<Subdocument> |  | [] |  |
| `aiReview.flags[].code` | String | ✔ |  |  |
| `aiReview.flags[].severity` | String |  | "warning" | enum: info \| warning \| critical |
| `aiReview.flags[].criterionIndex` | Number |  | null |  |
| `aiReview.flags[].message` | String |  | "" |  |
| `aiReview.flags[].evidence` | String |  | "" |  |
| `aiReview.flags[].suggestedShrmKey` | String |  | "" |  |
| `aiReview.flags[].source` | String |  | "rule" | enum: rule \| ai |
| `aiReview.model` | String |  | "" |  |
| `aiReview.promptVersion` | String |  | "" |  |
| `aiReview.contentHash` | String |  | "" |  |
| `aiReview.error` | String |  | "" |  |
| `aiReview.at` | Date |  | null |  |
| `createdBy` | ObjectId |  | null | ref → User |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ companyId: 1 }`
- `{ roleCategory: 1 }`
- `{ status: 1 }`
- `{ companyId: 1, roleCategory: 1, status: 1 }`

### CostEvent

Collection `costevents` · `backend/src/models/CostEvent.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `kind` | String | ✔ |  | enum: llm_call \| tts_elevenlabs \| avatar_video_did \| avatar_video_elevenlabs \| rubric_scoring \| course_prescreen; index |
| `tags` | Array<String> |  | [] | index |
| `userId` | String |  | null |  |
| `model` | String |  | null |  |
| `costUsd` | Number |  | 0 |  |
| `costVnd` | Number |  | 0 |  |
| `fromCache` | Boolean |  | false |  |
| `metadata` | Mixed |  | function() { return {}; } |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ kind: 1 }`
- `{ tags: 1 }`
- `{ createdAt: 1 }`
- `{ kind: 1, createdAt: 1 }`

### Coupon

Collection `coupons` · `backend/src/models/Coupon.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `code` | String | ✔ |  | unique; uppercase; trim |
| `discountType` | String |  | "percent" | enum: percent \| fixed |
| `discountValue` | Number | ✔ |  | min 0 |
| `applicableTo` | Array<String> |  | ["all"] | enum: all \| booking \| enrollment \| subscription |
| `expiresAt` | Date |  |  |  |
| `isActive` | Boolean |  | true |  |
| `usedBy` | Array<Subdocument> |  |  |  |
| `usedBy[].userId` | ObjectId | ✔ |  | ref → User |
| `usedBy[].usedAt` | Date |  | Date.now |  |
| `usedBy[].referenceModel` | String |  |  | enum: Booking \| Enrollment \| Subscription |
| `usedBy[].referenceId` | ObjectId |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ code: 1 }` — unique

### Course

Collection `courses` · `backend/src/models/Course.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `mentorId` | ObjectId | ✔ |  | ref → Mentor |
| `title` | String | ✔ |  |  |
| `description` | String |  | "" |  |
| `shortDescription` | String |  | "" | maxlength 500 |
| `thumbnail` | String |  | "" |  |
| `level` | String | ✔ |  | enum: basic \| intermediate \| advanced |
| `tags` | Array<String> |  |  |  |
| `topics` | Array<String> |  |  | enum: Technical \| Behavioral \| Resume \| Negotiation \| Other |
| `language` | String |  | "vi" |  |
| `whatYoullLearn` | Array<String> |  |  |  |
| `requirements` | Array<String> |  |  |  |
| `modules` | Array<Subdocument> |  |  |  |
| `modules[].title` | String |  |  |  |
| `modules[].order` | Number |  |  |  |
| `modules[].lessons` | Array<Subdocument> |  |  |  |
| `modules[].lessons[].title` | String |  |  |  |
| `modules[].lessons[].type` | String |  |  | enum: video \| document \| quiz |
| `modules[].lessons[].videoUrl` | String |  | "" |  |
| `modules[].lessons[].documentUrl` | String |  | "" |  |
| `modules[].lessons[].durationMinutes` | Number |  | 0 |  |
| `modules[].lessons[].description` | String |  | "" |  |
| `modules[].lessons[].transcript` | String |  | "" |  |
| `modules[].lessons[].resources` | Array<Subdocument> |  |  |  |
| `modules[].lessons[].resources[].name` | String |  |  |  |
| `modules[].lessons[].resources[].url` | String |  |  |  |
| `modules[].lessons[].resources[]._id` | ObjectId |  |  |  |
| `modules[].lessons[].order` | Number |  |  |  |
| `modules[].lessons[].isFree` | Boolean |  | false |  |
| `modules[].lessons[]._id` | ObjectId |  |  |  |
| `modules[]._id` | ObjectId |  |  |  |
| `settings.autoEnroll` | Boolean |  | true |  |
| `settings.certificateEnabled` | Boolean |  | true |  |
| `settings.qaEnabled` | Boolean |  | true |  |
| `isFree` | Boolean |  | false |  |
| `price` | Number |  | 0 |  |
| `discountPrice` | Number |  | 0 |  |
| `discountEndsAt` | Date |  |  |  |
| `stats.enrollmentCount` | Number |  | 0 |  |
| `stats.rating` | Number |  | 0 |  |
| `stats.reviewCount` | Number |  | 0 |  |
| `stats.completionRate` | Number |  | 0 |  |
| `stats.totalRevenue` | Number |  | 0 |  |
| `status` | String |  | "draft" | enum: draft \| pending_review \| pending_update \| published \| archived |
| `pendingUpdate` | Mixed |  | null |  |
| `adminReview.reason` | String |  | "" |  |
| `adminReview.reviewedAt` | Date |  |  |  |
| `adminReview.reviewedBy` | ObjectId |  |  | ref → User |
| `adminReview.lastAction` | String |  | "" | enum: reject \| archive \| "" |
| `publishedAt` | Date |  |  |  |
| `aiPrescreen` | Subdocument |  | null |  |
| `aiPrescreen.status` | String |  | "pending" | enum: pending \| done \| failed |
| `aiPrescreen.score` | Number |  | null | min 0; max 100 |
| `aiPrescreen.summary` | String |  | "" |  |
| `aiPrescreen.flags` | Array<Subdocument> |  |  |  |
| `aiPrescreen.flags[].code` | String | ✔ |  |  |
| `aiPrescreen.flags[].severity` | String |  | "warning" | enum: info \| warning \| critical |
| `aiPrescreen.flags[].message` | String |  | "" |  |
| `aiPrescreen.flags[].evidence` | String |  | "" |  |
| `aiPrescreen.flags[].source` | String |  | "rule" | enum: rule \| ai |
| `aiPrescreen.target` | String |  | "course" | enum: course \| pending_update |
| `aiPrescreen.model` | String |  | "" |  |
| `aiPrescreen.promptVersion` | String |  | "" |  |
| `aiPrescreen.contentHash` | String |  | "" |  |
| `aiPrescreen.error` | String |  | "" |  |
| `aiPrescreen.at` | Date |  | null |  |
| `totalLessons` | Number |  | 0 |  |
| `totalDurationMinutes` | Number |  | 0 |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ mentorId: 1 }`
- `{ status: 1, level: 1 }`
- `{ tags: 1 }`
- `{ modules.lessons._id: 1 }`

hook: `pre("save")`

### CourseQA

Collection `courseqas` · `backend/src/models/CourseQA.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `courseId` | ObjectId | ✔ |  | ref → Course |
| `lessonId` | ObjectId | ✔ |  |  |
| `userId` | ObjectId | ✔ |  | ref → User |
| `question` | String | ✔ |  |  |
| `isAnswered` | Boolean |  | false |  |
| `answers` | Array<Subdocument> |  |  |  |
| `answers[].userId` | ObjectId |  |  | ref → User |
| `answers[].isMentor` | Boolean |  | false |  |
| `answers[].content` | String | ✔ |  |  |
| `answers[].upvotes` | Number |  | 0 |  |
| `answers[].createdAt` | Date |  | Date.now |  |
| `answers[]._id` | ObjectId |  |  |  |
| `upvotes` | Number |  | 0 |  |
| `isPinned` | Boolean |  | false |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ courseId: 1, lessonId: 1, createdAt: -1 }`
- `{ userId: 1 }`

### CVAnalysis

Collection `cv_analyses` · `backend/src/models/CVAnalysis.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User; index |
| `cvText` | String |  |  |  |
| `cvFileName` | String | ✔ |  |  |
| `cvFileId` | String |  |  |  |
| `cvFileUrl` | String |  |  |  |
| `jdText` | String |  |  |  |
| `jdFileName` | String |  |  |  |
| `jdFileId` | String |  |  |  |
| `jdFileUrl` | String |  |  |  |
| `field` | String |  |  |  |
| `position` | String |  |  |  |
| `mode` | String | ✔ |  | enum: jd \| field; index |
| `tier` | String | ✔ |  | enum: suggestions \| full \| basic |
| `result` | Subdocument |  |  |  |
| `result.skills` | Subdocument |  | () => ({}) |  |
| `result.skills.cv` | Array<Subdocument> |  | [] |  |
| `result.skills.cv[].name` | String | ✔ |  | trim |
| `result.skills.cv[].category` | String |  |  | trim |
| `result.skills.cv[].aliases` | Array<String> |  | [] |  |
| `result.skills.cv[].confidence` | Number |  | 1 | min 0; max 1 |
| `result.skills.jd` | Array<Subdocument> |  | [] |  |
| `result.skills.jd[].name` | String | ✔ |  | trim |
| `result.skills.jd[].category` | String |  |  | trim |
| `result.skills.jd[].aliases` | Array<String> |  | [] |  |
| `result.skills.jd[].confidence` | Number |  | 1 | min 0; max 1 |
| `result.skills.matched` | Array<String> |  | [] |  |
| `result.skills.missing` | Array<String> |  | [] |  |
| `result.match` | Subdocument | ✔ |  |  |
| `result.match.score` | Number | ✔ |  | min 0; max 100 |
| `result.match.matchedKeywords` | Array<String> |  | [] |  |
| `result.match.missingKeywords` | Array<String> |  | [] |  |
| `result.scores` | Subdocument |  |  |  |
| `result.scores.clarity` | Number | ✔ |  | min 0; max 5 |
| `result.scores.structure` | Number | ✔ |  | min 0; max 5 |
| `result.scores.relevance` | Number | ✔ |  | min 0; max 5 |
| `result.scores.credibility` | Number | ✔ |  | min 0; max 5 |
| `result.suggestions` | Subdocument |  |  |  |
| `result.suggestions.rewrittenBullets` | Array<Subdocument> |  | [] |  |
| `result.suggestions.rewrittenBullets[].original` | String | ✔ |  |  |
| `result.suggestions.rewrittenBullets[].rewritten` | String | ✔ |  |  |
| `result.suggestions.rewrittenBullets[].reasoning` | String |  | "" |  |
| `result.suggestions.rewrittenBullets[].starElements.situation` | Boolean |  | false |  |
| `result.suggestions.rewrittenBullets[].starElements.task` | Boolean |  | false |  |
| `result.suggestions.rewrittenBullets[].starElements.action` | Boolean |  | false |  |
| `result.suggestions.rewrittenBullets[].starElements.result` | Boolean |  | false |  |
| `result.suggestions.missingSkillSuggestions` | Array<Subdocument> |  | [] |  |
| `result.suggestions.missingSkillSuggestions[].skill` | String | ✔ |  |  |
| `result.suggestions.missingSkillSuggestions[].priority` | String |  | "medium" | enum: high \| medium \| low |
| `result.suggestions.missingSkillSuggestions[].reason` | String |  | "" |  |
| `result.suggestions.missingSkillSuggestions[].resources` | Array<String> |  | [] |  |
| `result.suggestions.missingSkillSuggestions[].estimatedTimeWeeks` | Number |  |  | min 0 |
| `result.suggestions.executiveSummary` | String |  | "" |  |
| `result._ui` | Mixed |  |  |  |
| `status` | String | ✔ | "processing" | enum: processing \| completed \| failed \| legacy_mock; index |
| `error` | String |  |  |  |
| `quotaCharged` | Boolean |  | false |  |
| `planAtTime` | String |  | "free" | enum: free \| pro \| enterprise |
| `meta` | Subdocument |  | () => ({}) |  |
| `meta.pythonServiceVersion` | String |  |  |  |
| `meta.llmModel` | String |  |  |  |
| `meta.llmProvider` | String |  | "unknown" | enum: groq \| gemini \| openai \| ollama \| deepseek \| glm \| unknown \| mock |
| `meta.processingTimeMs` | Number |  |  |  |
| `meta.fallbackTriggered` | Boolean |  | false |  |
| `meta.fallbackReason` | String |  |  |  |
| `meta.pythonEndpoint` | String |  |  | enum: /analyze \| /analyze/full \| /analyze/suggestions \| /analyze/field |
| `feedback.rating` | String |  | null | enum: helpful \| not_helpful |
| `feedback.submittedAt` | Date |  |  |  |
| `completedAt` | Date |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }`
- `{ mode: 1 }`
- `{ status: 1 }`
- `{ userId: 1, createdAt: -1 }`
- `{ userId: 1, status: 1 }`
- `{ userId: 1, mode: 1, createdAt: -1 }`
- `{ status: 1, createdAt: 1 }`

virtual: `matchLevel` · static: `getStatsForUser` · method: `looksLikeMock`

### CVDocument

Collection `cvdocuments` · `backend/src/models/CVDocument.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User; index |
| `title` | String | ✔ | "CV mặc định" | trim |
| `targetRole` | String |  | "" | trim |
| `fileName` | String |  | "cv.pdf" | trim |
| `fileUrl` | String |  | "" | trim |
| `fileKey` | String |  | "" | trim |
| `fileSize` | Number |  | 0 | min 0 |
| `mimeType` | String |  | "application/pdf" | trim |
| `content` | Subdocument |  | () => ({}) |  |
| `content.personalInfo.fullName` | String |  | "" |  |
| `content.personalInfo.email` | String |  | "" |  |
| `content.personalInfo.phone` | String |  | "" |  |
| `content.personalInfo.location` | String |  | "" |  |
| `content.personalInfo.website` | String |  | "" |  |
| `content.personalInfo.linkedin` | String |  | "" |  |
| `content.personalInfo.github` | String |  | "" |  |
| `content.summary` | String |  | "" |  |
| `content.experiences` | Array<Subdocument> |  |  |  |
| `content.experiences[].company` | String |  | "" |  |
| `content.experiences[].position` | String |  | "" |  |
| `content.experiences[].startDate` | String |  | "" |  |
| `content.experiences[].endDate` | String |  | "" |  |
| `content.experiences[].isCurrent` | Boolean |  | false |  |
| `content.experiences[].description` | String |  | "" |  |
| `content.experiences[].bullets` | Array<String> |  | [] |  |
| `content.educations` | Array<Subdocument> |  |  |  |
| `content.educations[].institution` | String |  | "" |  |
| `content.educations[].degree` | String |  | "" |  |
| `content.educations[].fieldOfStudy` | String |  | "" |  |
| `content.educations[].startDate` | String |  | "" |  |
| `content.educations[].endDate` | String |  | "" |  |
| `content.educations[].gpa` | String |  | "" |  |
| `content.skills` | Array<String> |  | [] |  |
| `content.projects` | Array<Subdocument> |  |  |  |
| `content.projects[].name` | String |  | "" |  |
| `content.projects[].role` | String |  | "" |  |
| `content.projects[].link` | String |  | "" |  |
| `content.projects[].description` | String |  | "" |  |
| `content.projects[].technologies` | Array<String> |  | [] |  |
| `content.certifications` | Array<Subdocument> |  |  |  |
| `content.certifications[].name` | String |  | "" |  |
| `content.certifications[].issuer` | String |  | "" |  |
| `content.certifications[].issueDate` | String |  | "" |  |
| `skills` | Array<String> |  | [] |  |
| `version` | Number |  | 1 | min 1 |
| `parentCvId` | ObjectId |  | null | ref → CVDocument |
| `isDefault` | Boolean |  | false | index |
| `isValidCv` | Boolean |  | true |  |
| `validationNotes` | String |  | "" |  |
| `lastAnalysisId` | ObjectId |  | null | ref → CVAnalysis |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }`
- `{ isDefault: 1 }`
- `{ userId: 1, isDefault: 1 }`
- `{ userId: 1, updatedAt: -1 }`

### Enrollment

Collection `enrollments` · `backend/src/models/Enrollment.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `courseId` | ObjectId | ✔ |  | ref → Course |
| `cartOrderId` | ObjectId |  |  | ref → CartOrder |
| `completedLessons` | Array<ObjectId> |  |  |  |
| `lastLessonId` | ObjectId |  |  |  |
| `progressPercent` | Number |  | 0 | min 0; max 100 |
| `lastAccessedAt` | Date |  |  |  |
| `lessonNotes` | Array<Subdocument> |  |  |  |
| `lessonNotes[].lessonId` | ObjectId | ✔ |  |  |
| `lessonNotes[].content` | String |  | "" |  |
| `lessonNotes[].updatedAt` | Date |  | Date.now |  |
| `lessonNotes[]._id` | ObjectId |  |  |  |
| `isCompleted` | Boolean |  | false |  |
| `completedAt` | Date |  |  |  |
| `certificateUrl` | String |  | "" |  |
| `certificateIssuedAt` | Date |  |  |  |
| `pricePaid` | Number |  | 0 |  |
| `platformFeeRate` | Number |  | null |  |
| `platformFee` | Number |  | null |  |
| `discountRate` | Number |  | 0 |  |
| `discountAmount` | Number |  | 0 |  |
| `couponCode` | String |  | "" |  |
| `couponDiscountAmount` | Number |  | 0 |  |
| `paymentRef` | String |  | "" |  |
| `paymentExpiresAt` | Date |  |  |  |
| `paymentStatus` | String |  |  | enum: pending \| paid |
| `paymentMethod` | String |  | "" |  |
| `transferSubmittedAt` | Date |  |  |  |
| `transferConfirmedAt` | Date |  |  |  |
| `transferConfirmedBy` | ObjectId |  |  | ref → User |
| `transferForceConfirm` | Boolean |  | false |  |
| `transferForceNote` | String |  | "" |  |
| `paidAt` | Date |  |  |  |
| `earningsClearAt` | Date |  |  |  |
| `earningsClearedAt` | Date |  |  |  |
| `earningsClearFailedAt` | Date |  |  |  |
| `earningsNetAmount` | Number |  |  |  |
| `mentorEarningsCreditedAt` | Date |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1, courseId: 1 }` — unique
- `{ paymentRef: 1 }` — unique, partial {"paymentRef":{"$gt":""},"paymentStatus":"pending"}

### InterviewSession

Collection `interview_sessions` · `backend/src/models/InterviewSession.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `hrGender` | String | ✔ |  | enum: male \| female |
| `planAtTime` | String |  |  |  |
| `questionsAllowed` | Number |  | 3 |  |
| `questions` | Array<Subdocument> |  |  |  |
| `questions[].id` | String |  |  |  |
| `questions[].layer` | String |  |  | enum: theory \| project \| behavior |
| `questions[].seniority` | String |  |  | enum: intern \| junior \| middle \| senior |
| `questions[].competencyId` | String |  | "" |  |
| `questions[].competencyName` | String |  | "" |  |
| `questions[].ddiKeyActionTargeted` | String |  | "" |  |
| `questions[].shrmRubricExcellent` | String |  | "" |  |
| `questions[].question` | String |  |  |  |
| `questions[].starGuidance.situation` | Array<String> |  |  |  |
| `questions[].starGuidance.task` | Array<String> |  |  |  |
| `questions[].starGuidance.action` | Array<String> |  |  |  |
| `questions[].starGuidance.result` | Array<String> |  |  |  |
| `questions[].expectedKeywords` | Array<String> |  |  |  |
| `questions[].deepDive` | Array<String> |  |  |  |
| `questions[].questionBankId` | ObjectId |  | null | ref → QuestionBank |
| `questions[].promptVersion` | String |  | "" |  |
| `questions[].source` | String |  | "" | enum: "" \| baseline \| company \| llm_followup |
| `questions[]._id` | ObjectId |  |  |  |
| `companyQuestions` | Array<Subdocument> |  | [] |  |
| `companyQuestions[].questionId` | ObjectId | ✔ |  | ref → QuestionBank |
| `companyQuestions[].companyId` | ObjectId | ✔ |  | ref → Company |
| `companyQuestions[].jobPostId` | ObjectId |  | null | ref → JobPost |
| `companyQuestions[].rubricId` | ObjectId |  | null | ref → CompanyRubric |
| `inferredRole` | String |  | "" |  |
| `inferredSeniority` | String |  | "" |  |
| `coverageScore.keywordScore` | Number |  | 0 |  |
| `coverageScore.skillScore` | Number |  | 0 |  |
| `competencyProfile.roleCategory` | String |  | "" |  |
| `competencyProfile.competencyIds` | Array<String> |  |  |  |
| `competencyProfile.competencyCoverage` | Array<String> |  |  |  |
| `competencyProfile.detectedFromText` | Array<String> |  |  |  |
| `competencyProfile.generatedAt` | String |  | "" |  |
| `answers` | Array<Subdocument> |  |  |  |
| `answers[].questionIndex` | Number |  |  |  |
| `answers[].questionText` | String |  |  |  |
| `answers[].transcript` | String |  | "" |  |
| `answers[].wordCount` | Number |  | 0 |  |
| `answers[].durationSeconds` | Number |  | 0 |  |
| `answers[].recordedAt` | Date |  |  |  |
| `answers[].questionBankId` | ObjectId |  | null | ref → QuestionBank |
| `answers[].evaluationIncomplete` | Boolean |  | false |  |
| `answers[].incompleteFields` | Array<String> |  |  |  |
| `answers[].rubricScores` | Array<Subdocument> |  |  |  |
| `answers[].rubricScores[].criterionKey` | String | ✔ |  |  |
| `answers[].rubricScores[].criterionName` | String |  | "" |  |
| `answers[].rubricScores[].shrmKey` | String |  | "" |  |
| `answers[].rubricScores[].weight` | Number |  | 0 |  |
| `answers[].rubricScores[].score` | Number | ✔ |  | min 0; max 5 |
| `answers[].rubricScores[].evidenceQuote` | String |  | "" |  |
| `answers[].rubricScoring` | Subdocument |  | null |  |
| `answers[].rubricScoring.status` | String | ✔ |  | enum: scored \| no_answer \| failed |
| `answers[].rubricScoring.rubricId` | ObjectId |  | null | ref → CompanyRubric |
| `answers[].rubricScoring.companyId` | ObjectId |  | null | ref → Company |
| `answers[].rubricScoring.promptVersion` | String |  | "" |  |
| `answers[].rubricScoring.model` | String |  | "" |  |
| `answers[].rubricScoring.scoredAt` | Date |  | null |  |
| `answers[].rubricScoring.error` | String |  | "" |  |
| `answers[].moderatorOverride` | Subdocument |  | null |  |
| `answers[].moderatorOverride.scores.clarity` | Number |  |  | min 0; max 5 |
| `answers[].moderatorOverride.scores.structure` | Number |  |  | min 0; max 5 |
| `answers[].moderatorOverride.scores.relevance` | Number |  |  | min 0; max 5 |
| `answers[].moderatorOverride.scores.credibility` | Number |  |  | min 0; max 5 |
| `answers[].moderatorOverride.overall` | Number |  |  | min 0; max 5 |
| `answers[].moderatorOverride.shrmLevel` | String |  |  | enum: excellent \| proficient \| developing |
| `answers[].moderatorOverride.note` | String |  | "" |  |
| `answers[].moderatorOverride.by` | ObjectId |  |  | ref → User |
| `answers[].moderatorOverride.at` | Date |  |  |  |
| `answers[].redFlags` | Array<Subdocument> |  |  |  |
| `answers[].redFlags[].categoryId` | String |  |  |  |
| `answers[].redFlags[].label` | String |  |  |  |
| `answers[].redFlags[].severity` | String |  |  | enum: medium \| high |
| `answers[].redFlags[].matchedKeyword` | String |  |  |  |
| `answers[].redFlags[]._id` | ObjectId |  |  |  |
| `answers[].behavioralData.responseLatencyMs` | Number |  | 0 |  |
| `answers[].behavioralData.silenceRatio` | Number |  | 0 |  |
| `answers[].behavioralData.silenceEvents` | Number |  | 0 |  |
| `answers[].behavioralData.avgAmplitude` | Number |  | 0 |  |
| `answers[].behavioralData.amplitudeVariance` | Number |  | 0 |  |
| `answers[].behavioralData.hedgeWordCount` | Number |  | 0 |  |
| `answers[].behavioralData.hedgeWords` | Array<String> |  |  |  |
| `answers[].behavioralData.vocabularyDiversity` | Number |  | 0 |  |
| `answers[].behavioralData.eyeContactScore` | Number |  | 0 |  |
| `answers[].behavioralData.headStabilityScore` | Number |  | 0 |  |
| `answers[].behavioralData.facePresenceRatio` | Number |  | 0 |  |
| `answers[].behavioralData.distractionEvents` | Number |  | 0 |  |
| `answers[].behavioralData.emotion.joy` | Number |  | 0 |  |
| `answers[].behavioralData.emotion.sorrow` | Number |  | 0 |  |
| `answers[].behavioralData.emotion.anger` | Number |  | 0 |  |
| `answers[].behavioralData.emotion.surprise` | Number |  | 0 |  |
| `answers[].behavioralData.emotion.headPanAngle` | Number |  | 0 |  |
| `answers[].behavioralData.emotion.headTiltAngle` | Number |  | 0 |  |
| `answers[].behavioralData.emotion.lightingOk` | Boolean |  | true |  |
| `answers[]._id` | ObjectId |  |  |  |
| `behavioralSummary.avgResponseLatencyMs` | Number |  | 0 |  |
| `behavioralSummary.avgSilenceRatio` | Number |  | 0 |  |
| `behavioralSummary.avgEyeContactScore` | Number |  | 0 |  |
| `behavioralSummary.avgHeadStabilityScore` | Number |  | 0 |  |
| `behavioralSummary.totalHedgeWords` | Number |  | 0 |  |
| `behavioralSummary.avgVocabularyDiversity` | Number |  | 0 |  |
| `behavioralSummary.avgAmplitudeVariance` | Number |  | 0 |  |
| `behavioralSummary.overallConfidenceScore` | Number |  | 0 |  |
| `behavioralSummary.dominantEmotion` | String |  | "" |  |
| `feedback.overallScore` | Number |  |  | min 0; max 100 |
| `feedback.communication` | Number |  |  | min 0; max 100 |
| `feedback.confidence` | Number |  |  | min 0; max 100 |
| `feedback.structure` | Number |  |  | min 0; max 100 |
| `feedback.content` | Number |  |  | min 0; max 100 |
| `feedback.timing` | Number |  |  | min 0; max 100 |
| `feedback.generalComment` | String |  |  |  |
| `feedback.perQuestion` | Array<Subdocument> |  |  |  |
| `feedback.perQuestion[].questionIndex` | Number |  |  |  |
| `feedback.perQuestion[].score` | Number |  |  |  |
| `feedback.perQuestion[].badge` | String |  |  | enum: Xuất sắc \| Tốt \| Cần cải thiện |
| `feedback.perQuestion[].strengths` | Array<String> |  |  |  |
| `feedback.perQuestion[].improvements` | Array<String> |  |  |  |
| `feedback.perQuestion[].scores.clarity` | Number |  | 0 |  |
| `feedback.perQuestion[].scores.structure` | Number |  | 0 |  |
| `feedback.perQuestion[].scores.relevance` | Number |  | 0 |  |
| `feedback.perQuestion[].scores.credibility` | Number |  | 0 |  |
| `feedback.perQuestion[].shrmLevel` | String |  | "" |  |
| `feedback.perQuestion[].suggestion` | String |  | "" |  |
| `feedback.perQuestion[].overall5` | Number |  | 0 |  |
| `feedback.perQuestion[]._id` | ObjectId |  |  |  |
| `feedback.isLockedForFree` | Boolean |  | false |  |
| `feedback.promptVersion` | String |  | "" |  |
| `status` | String |  | "in_progress" | enum: in_progress \| completed \| abandoned |
| `totalDurationSeconds` | Number |  | 0 |  |
| `completedAt` | Date |  |  |  |
| `abandonedAt` | Date |  |  |  |
| `quotaCharge` | Subdocument |  |  |  |
| `quotaCharge.resetAt` | Date |  | null |  |
| `quotaCharge.refundedAt` | Date |  | null |  |
| `quotaCharge.refundSkipped` | String |  | "" | enum: "" \| period_changed \| nothing_used |
| `feedbackGeneratedAt` | Date |  |  |  |
| `rubricScoringClaimedAt` | Date |  | null |  |
| `reportPdfUrl` | String |  | "" |  |
| `shareToken` | String |  | "" | index |
| `shareTokenExpiresAt` | Date |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ shareToken: 1 }`
- `{ userId: 1, createdAt: -1 }`
- `{ status: 1 }`
- `{ competencyProfile.roleCategory: 1, status: 1, createdAt: -1 }`
- `{ competencyProfile.competencyIds: 1, status: 1 }`

### JobPost

Collection `job_posts` · `backend/src/models/JobPost.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `companyId` | ObjectId | ✔ |  | ref → Company |
| `title` | String | ✔ |  | maxlength 150; trim |
| `roleCategory` | String | ✔ |  | maxlength 60; lowercase; trim |
| `level` | String | ✔ |  | enum: intern \| fresher \| junior \| middle \| senior \| lead |
| `employmentType` | String |  | "full_time" | enum: full_time \| part_time \| contract \| internship |
| `workMode` | String |  | "onsite" | enum: onsite \| hybrid \| remote |
| `location` | String |  | "" | maxlength 200; trim |
| `salaryRange` | String |  | "" | maxlength 100; trim |
| `description` | String |  | "" | maxlength 10000; trim |
| `requiredCompetencies` | Array<Subdocument> |  | [] |  |
| `requiredCompetencies[].shrmKey` | String | ✔ |  | trim |
| `requiredCompetencies[].minLevel` | Number | ✔ |  | min 1; max 5 |
| `requiredSkills` | Array<String> |  | [] | maxlength 60; trim |
| `rubricId` | ObjectId |  | null | ref → CompanyRubric |
| `status` | String |  | "draft" | enum: draft \| published \| closed \| hidden |
| `closesAt` | Date |  | null |  |
| `publishedAt` | Date |  | null |  |
| `closedAt` | Date |  | null |  |
| `closedReason` | String |  | "" | enum: "" \| company \| expired |
| `hiddenAt` | Date |  | null |  |
| `hiddenBy` | ObjectId |  | null | ref → User |
| `hiddenReason` | String |  | "" | maxlength 1000; trim |
| `createdBy` | ObjectId |  | null | ref → User |
| `updatedBy` | ObjectId |  | null | ref → User |
| `practiceProgram` | Subdocument |  | () => ({}) |  |
| `practiceProgram.enabled` | Boolean |  | false |  |
| `practiceProgram.price` | Number |  | 0 | min 0 |
| `practiceProgram.rounds` | Array<Subdocument> |  | [] |  |
| `practiceProgram.rounds[].order` | Number | ✔ |  | min 1 |
| `practiceProgram.rounds[].name` | String | ✔ |  | maxlength 120; trim |
| `practiceProgram.rounds[].durationMinutes` | Number | ✔ | 60 | min 15; max 240 |
| `practiceProgram.rounds[].description` | String |  | "" | maxlength 2000; trim |
| `practiceProgram.rounds[].rubricId` | ObjectId |  | null | ref → CompanyRubric |
| `practiceProgram.availableSlots` | Map |  |  | Map of Array |
| `practiceProgram.availableSlots.$*` | Array<String> |  |  |  |
| `practiceProgram.blockedDates` | Array<String> |  |  | trim |
| `practiceProgram.recurringSchedule` | Array<Subdocument> |  | [] |  |
| `practiceProgram.recurringSchedule[].dayOfWeek` | Number |  |  | min 0; max 6 |
| `practiceProgram.recurringSchedule[].slots` | Array<String> |  |  | trim |
| `practiceProgram.updatedAt` | Date |  | null |  |
| `practiceProgram.updatedBy` | ObjectId |  | null | ref → User |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ companyId: 1, status: 1, updatedAt: -1 }`
- `{ status: 1, roleCategory: 1, level: 1, publishedAt: -1 }`
- `{ status: 1, closesAt: 1 }` — partial {"closesAt":{"$type":"date"}}

### LearningPath

Collection `learning_paths` · `backend/src/models/LearningPath.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `candidateId` | ObjectId | ✔ |  | ref → User |
| `mentorId` | ObjectId | ✔ |  | ref → Mentor |
| `mentorshipRequestId` | ObjectId | ✔ |  | ref → MentorshipRequest |
| `jobPostId` | ObjectId |  | null | ref → JobPost |
| `jobSnapshot` | Subdocument |  | null |  |
| `jobSnapshot.title` | String |  | "" |  |
| `jobSnapshot.companyName` | String |  | "" |  |
| `jobSnapshot.companySlug` | String |  | "" |  |
| `jobSnapshot.roleCategory` | String |  | "" |  |
| `jobSnapshot.level` | String |  | "" |  |
| `jobSnapshot.requiredCompetencies` | Array<Subdocument> |  | [] |  |
| `jobSnapshot.requiredCompetencies[].shrmKey` | String |  |  |  |
| `jobSnapshot.requiredCompetencies[].minLevel` | Number |  |  |  |
| `jobSnapshot.requiredCompetencies[].name` | String |  |  |  |
| `jobSnapshot.requiredSkills` | Array<String> |  | [] |  |
| `jobSnapshot.capturedAt` | Date |  | null |  |
| `assessmentBookingId` | ObjectId |  | null | ref → Booking |
| `goal` | String |  | "" | maxlength 2000; trim |
| `status` | String |  | "draft" | enum: draft \| proposed \| revision_requested \| pending_payment \| active \| completed \| cancelled |
| `version` | Number |  | 1 | min 1 |
| `revisionNote` | String |  | "" | maxlength 2000; trim |
| `totalAmount` | Number |  | 0 | min 0 |
| `platformFeeRate` | Number |  | 0 | min 0; max 1 |
| `paymentRef` | String |  | "" | trim |
| `proposedAt` | Date |  |  |  |
| `acceptedAt` | Date |  |  |  |
| `paidAt` | Date |  |  |  |
| `completedAt` | Date |  |  |  |
| `cancelledAt` | Date |  |  |  |
| `cancelReason` | String |  | "" | maxlength 1000; trim |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ candidateId: 1, createdAt: -1 }`
- `{ mentorId: 1, status: 1, createdAt: -1 }`
- `{ mentorshipRequestId: 1 }` — unique, partial {"status":{"$in":["draft","proposed","revision_requested","pending_payment","active","completed"]}}
- `{ paymentRef: 1 }` — unique, partial {"paymentRef":{"$gt":""},"status":"pending_payment"}

### LearningPathSession

Collection `learning_path_sessions` · `backend/src/models/LearningPathSession.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `pathId` | ObjectId | ✔ |  | ref → LearningPath |
| `order` | Number | ✔ |  | min 1 |
| `title` | String | ✔ |  | maxlength 200; trim |
| `objectives` | Array<String> |  |  | maxlength 500; trim |
| `shrmKeys` | Array<String> |  | [] |  |
| `shareAmount` | Number |  | 0 | min 0 |
| `status` | String |  | "planned" | enum: planned \| pending_payment \| scheduled \| done \| cancelled |
| `bookingId` | ObjectId |  | null | ref → Booking |
| `attempt` | Number |  | 1 | min 1 |
| `retakeOf` | ObjectId |  | null | ref → LearningPathSession |
| `outcome` | String |  | null | enum: passed \| not_passed \| null |
| `feedback` | Subdocument |  | () => ({}) |  |
| `feedback.summary` | String |  | "" | maxlength 4000; trim |
| `feedback.strengths` | Array<String> |  |  | maxlength 1000; trim |
| `feedback.improvements` | Array<String> |  |  | maxlength 1000; trim |
| `feedback.scores` | Array<Subdocument> |  | [] |  |
| `feedback.scores[].shrmKey` | String | ✔ |  | trim |
| `feedback.scores[].score` | Number |  | null | min 0; max 5 |
| `feedback.scores[].note` | String |  | "" | maxlength 1000; trim |
| `feedback.frameworkVersion` | String |  | "" | trim |
| `feedback.suggestedOutcome` | String |  | null | enum: passed \| not_passed \| null |
| `doneAt` | Date |  |  |  |
| `supplementaryNote` | String |  | "" | maxlength 2000; trim |
| `proposedAt` | Date |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ pathId: 1, order: 1, attempt: 1 }` — unique
- `{ bookingId: 1 }` — unique, partial {"bookingId":{"$type":"objectId"}}
- `{ retakeOf: 1 }` — partial {"retakeOf":{"$type":"objectId"}}

### Mentor

Collection `mentors` · `backend/src/models/Mentor.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId |  |  | ref → User; unique (sparse) |
| `publicId` | String |  |  | unique (sparse); index; trim |
| `name` | String | ✔ |  |  |
| `title` | String | ✔ |  |  |
| `company` | String | ✔ |  |  |
| `avatar` | String |  | "" |  |
| `bio` | String |  | "" |  |
| `specialties` | Array<String> |  |  |  |
| `fields` | Array<String> |  |  |  |
| `companies` | Array<String> |  |  |  |
| `linkedinUrl` | String |  | "" |  |
| `portfolioUrl` | String |  | "" |  |
| `profileEducation` | String |  | "" |  |
| `profileWorkExperience` | String |  | "" |  |
| `profileExtracurricular` | String |  | "" |  |
| `profileAwards` | String |  | "" |  |
| `experienceYears` | Number |  | 0 |  |
| `pricePerHour` | Number | ✔ |  |  |
| `pendingPricePerHour` | Number |  | null |  |
| `sessionTypes` | Array<Subdocument> |  |  |  |
| `sessionTypes[].type` | String |  |  | enum: mock_interview \| cv_review \| career_consulting \| custom |
| `sessionTypes[].durationMinutes` | Number |  |  |  |
| `sessionTypes[].price` | Number |  |  |  |
| `available` | Boolean |  | true |  |
| `responseTime` | String |  | "< 24 giờ" |  |
| `timezone` | String |  | "Asia/Ho_Chi_Minh" |  |
| `availableSlots` | Map |  |  | Map of Array |
| `availableSlots.$*` | Array<String> |  |  |  |
| `blockedDates` | Array<String> |  |  |  |
| `recurringSchedule` | Array<Subdocument> |  |  |  |
| `recurringSchedule[].dayOfWeek` | Number |  |  |  |
| `recurringSchedule[].slots` | Array<String> |  |  |  |
| `stats.rating` | Number |  | 0 | min 0; max 5 |
| `stats.reviewCount` | Number |  | 0 |  |
| `stats.sessionCount` | Number |  | 0 |  |
| `stats.totalStudents` | Number |  | 0 |  |
| `stats.totalRevenue` | Number |  | 0 |  |
| `stats.completionRate` | Number |  | 100 |  |
| `stats.profileViews` | Number |  | 0 |  |
| `stats.acceptanceRate` | Number |  | 100 |  |
| `stats.rebookingRate` | Number |  | 0 |  |
| `stats.noShowCount` | Number |  | 0 |  |
| `finance.availableBalance` | Number |  | 0 |  |
| `finance.clearingBalance` | Number |  | 0 |  |
| `finance.pendingBalance` | Number |  | 0 |  |
| `finance.totalEarned` | Number |  | 0 |  |
| `finance.bankAccount.bankName` | String |  | "" |  |
| `finance.bankAccount.accountNumber` | String |  | "" |  |
| `finance.bankAccount.accountName` | String |  | "" |  |
| `finance.momoPhone` | String |  | "" |  |
| `finance.zalopayPhone` | String |  | "" |  |
| `finance.autoPayoutThreshold` | Number |  | 500000 |  |
| `isVerified` | Boolean |  | false |  |
| `isActive` | Boolean |  | true |  |
| `status` | String |  | "active" | enum: active \| suspended \| closed |
| `closedAt` | Date |  |  |  |
| `closedBy` | ObjectId |  |  | ref → User |
| `verifiedAt` | Date |  |  |  |
| `adminReview.status` | String |  | "pending" | enum: pending \| approved \| rejected |
| `adminReview.reason` | String |  | "" |  |
| `adminReview.reviewedAt` | Date |  | null |  |
| `adminReview.reviewedBy` | ObjectId |  | null | ref → User |
| `pricing.mentorActivatedAt` | Date |  | null |  |
| `pricing.platformFeeRate` | Number |  | null |  |
| `pricing.coursePlatformFeeRate` | Number |  | null |  |
| `pricing.isEarlyMentor` | Boolean |  | false |  |
| `pricing.earlyMentorRank` | Number |  | null |  |
| `pricing.earlyMentorExpiresAt` | Date |  | null |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }` — unique, sparse
- `{ publicId: 1 }` — unique, sparse
- `{ fields: 1 }`
- `{ stats.rating: -1 }`
- `{ pricePerHour: 1 }`
- `{ available: 1 }`

### MentorKnowledge

Collection `mentor_knowledge` · `backend/src/models/MentorKnowledge.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `bookingId` | ObjectId | ✔ |  | ref → Booking; unique |
| `mentorId` | ObjectId | ✔ |  | ref → Mentor |
| `mentorUserId` | ObjectId | ✔ |  | ref → User |
| `menteeRole` | String |  | "" | trim |
| `field` | String |  | "" | trim |
| `questionsAsked` | Array<String> |  |  | trim |
| `commonMistakes` | Array<String> |  |  | trim |
| `keyInsights` | Array<String> |  |  | trim |
| `fullAdvice` | String |  | "" | trim |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ bookingId: 1 }` — unique
- `{ mentorId: 1, createdAt: -1 }`
- `{ field: 1 }`
- `{ menteeRole: 1 }`

### MentorshipRequest

Collection `mentorship_requests` · `backend/src/models/MentorshipRequest.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `title` | String | ✔ |  | maxlength 160 |
| `position` | String | ✔ |  | maxlength 160 |
| `description` | String | ✔ |  | maxlength 4000 |
| `sessionType` | String | ✔ |  | enum: mock_interview \| cv_review \| career_consulting |
| `availability` | String |  | "" | maxlength 500 |
| `budget` | Number |  | null | min 0; max 100000000 |
| `status` | String |  | "open" | enum: open \| selected \| assessing \| path_proposed \| closed |
| `jobPostId` | ObjectId |  | null | ref → JobPost |
| `assessmentBookingId` | ObjectId |  | null | ref → Booking |
| `selectedOfferId` | ObjectId |  |  |  |
| `selectedMentorId` | ObjectId |  |  | ref → Mentor |
| `cvName` | String | ✔ |  |  |
| `jdName` | String | ✔ |  |  |
| `cvData` | Buffer | ✔ |  | select: false |
| `jdData` | Buffer | ✔ |  | select: false |
| `offers` | Array<Subdocument> |  | [] |  |
| `offers[].mentorId` | ObjectId | ✔ |  | ref → Mentor |
| `offers[].message` | String | ✔ |  | maxlength 3000 |
| `offers[].availability` | String | ✔ |  | maxlength 500 |
| `offers[].priceEstimate` | Number | ✔ |  | min 0 |
| `offers[].status` | String |  | "pending" | enum: pending \| withdrawn |
| `offers[]._id` | ObjectId |  |  |  |
| `offers[].createdAt` | Date |  |  |  |
| `offers[].updatedAt` | Date |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1, createdAt: -1 }`
- `{ status: 1, createdAt: -1 }`
- `{ offers.mentorId: 1, createdAt: -1 }`

### ModerationItem

Collection `moderation_items` · `backend/src/models/ModerationItem.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `type` | String | ✔ |  | enum: question_report \| evaluation_report \| evaluation_incomplete \| course_prescreen \| job_post_report |
| `status` | String |  | "open" | enum: open \| in_review \| resolved \| dismissed |
| `priority` | String |  | "normal" | enum: low \| normal \| high |
| `priorityRank` | Number |  | 2 |  |
| `refs.sessionId` | ObjectId |  | null | ref → InterviewSession |
| `refs.questionIndex` | Number |  | null |  |
| `refs.questionBankId` | ObjectId |  | null | ref → QuestionBank |
| `refs.reportId` | ObjectId |  | null | ref → Report |
| `refs.courseId` | ObjectId |  | null | ref → Course |
| `refs.userId` | ObjectId |  | null | ref → User |
| `refs.jobPostId` | ObjectId |  | null | ref → JobPost |
| `refs.companyId` | ObjectId |  | null | ref → Company |
| `snapshot.courseTitle` | String |  | "" |  |
| `snapshot.aiPrescreen` | Mixed |  | null |  |
| `snapshot.questionText` | String |  | "" |  |
| `snapshot.transcript` | String |  | "" |  |
| `snapshot.aiEvaluation` | Mixed |  | null |  |
| `snapshot.jobTitle` | String |  | "" |  |
| `snapshot.companyName` | String |  | "" |  |
| `assignee` | ObjectId |  | null | ref → User |
| `resolution.action` | String |  | null | enum: dismiss \| deprecate_question \| edit_question \| override_score \| hide_job \| null |
| `resolution.note` | String |  | "" |  |
| `resolution.by` | ObjectId |  | null | ref → User |
| `resolution.at` | Date |  | null |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ status: 1, createdAt: 1 }`
- `{ status: 1, priorityRank: -1, createdAt: 1 }`
- `{ refs.reportId: 1 }` — unique, partial {"refs.reportId":{"$type":"objectId"}}
- `{ refs.jobPostId: 1, status: 1 }` — partial {"type":"job_post_report"}
- `{ type: 1, refs.sessionId: 1, refs.questionIndex: 1 }` — unique, partial {"type":"evaluation_incomplete"}
- `{ type: 1, refs.courseId: 1 }` — unique, partial {"type":"course_prescreen"}

hook: `pre("validate") syncPriorityRank`

### Notification

Collection `notifications` · `backend/src/models/Notification.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `type` | String | ✔ |  | enum: booking_confirmed \| booking_cancelled \| booking_reminder \| booking_completed \| new_booking_request \| payment_success \| payment_failed \| plan_upgraded \| plan_expiring \| course_enrolled \| course_completed \| certificate_ready \| new_review \| feedback \| system \| learning_path_proposed \| learning_path_accepted \| learning_path_revision_requested \| learning_path_paid \| learning_path_session_result \| learning_path_cancelled \| application_submitted \| application_status_changed \| company_invite \| rubric_approved \| rubric_rejected \| job_post_hidden \| ai_improvement_proposed \| mentor_application_submitted \| payout_requested \| company_practice_purchased \| company_practice_paid \| company_practice_round_scheduled \| company_practice_round_reminder \| company_practice_round_result \| company_practice_round_flagged \| company_practice_cancelled \| company_practice_payout |
| `title` | String | ✔ |  |  |
| `body` | String | ✔ |  |  |
| `isRead` | Boolean |  | false |  |
| `readAt` | Date |  |  |  |
| `metadata.bookingId` | ObjectId |  |  | ref → Booking |
| `metadata.mentorId` | ObjectId |  |  | ref → Mentor |
| `metadata.courseId` | ObjectId |  |  | ref → Course |
| `metadata.learningPathId` | ObjectId |  |  | ref → LearningPath |
| `metadata.learningPathSessionId` | ObjectId |  |  | ref → LearningPathSession |
| `metadata.jobPostId` | ObjectId |  |  | ref → JobPost |
| `metadata.applicationId` | ObjectId |  |  | ref → Application |
| `metadata.companyId` | ObjectId |  |  | ref → Company |
| `metadata.rubricId` | ObjectId |  |  | ref → CompanyRubric |
| `metadata.proposalId` | ObjectId |  |  | ref → AIImprovementProposal |
| `metadata.payoutRequestId` | ObjectId |  |  | ref → PayoutRequest |
| `metadata.companyPracticeId` | ObjectId |  |  | ref → CompanyPractice |
| `metadata.companyPracticeRoundId` | ObjectId |  |  | ref → CompanyPracticeRound |
| `metadata.actionUrl` | String |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1, isRead: 1, createdAt: -1 }`

### Payment

Collection `payments` · `backend/src/models/Payment.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `type` | String | ✔ |  | enum: booking \| subscription \| course \| learning_path \| company_practice |
| `referenceId` | ObjectId | ✔ |  |  |
| `referenceModel` | String |  |  | enum: Booking \| Subscription \| Enrollment \| LearningPath \| CompanyPractice |
| `amount` | Number | ✔ |  |  |
| `currency` | String |  | "VND" |  |
| `provider` | String | ✔ |  | enum: momo \| zalopay \| vnpay \| card \| transfer |
| `providerRef` | String |  | "" |  |
| `providerResponse` | Mixed |  |  |  |
| `status` | String |  | "pending" | enum: pending \| success \| failed \| refund_pending \| refunded \| partial_refund \| cancelled \| held_inactive_account |
| `paymentExpiresAt` | Date |  |  |  |
| `paidAt` | Date |  |  |  |
| `heldAt` | Date |  |  |  |
| `heldReason` | String |  |  |  |
| `refundedAt` | Date |  |  |  |
| `refundAmount` | Number |  | 0 |  |
| `failureReason` | String |  | "" |  |
| `invoiceEmail` | String |  | "" |  |
| `invoiceSnapshot` | Mixed |  |  |  |
| `invoiceName` | String |  | "" |  |
| `invoiceAddress` | String |  | "" |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }`
- `{ referenceId: 1 }`
- `{ providerRef: 1 }` — unique, sparse
- `{ provider: 1, type: 1, referenceId: 1 }` — unique, sparse

### PayoutRequest

Collection `payout_requests` · `backend/src/models/PayoutRequest.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `mentorId` | ObjectId |  | null | ref → Mentor; index |
| `companyId` | ObjectId |  | null | ref → Company |
| `requestedBy` | ObjectId |  | null | ref → User |
| `amount` | Number | ✔ |  | min 1 |
| `status` | String |  | "pending" | enum: pending \| approved \| rejected \| processing \| paid; index |
| `payoutAccount.bankName` | String | ✔ |  |  |
| `payoutAccount.accountNumber` | String | ✔ |  |  |
| `payoutAccount.accountName` | String | ✔ |  |  |
| `requestedAt` | Date |  | Date.now | index |
| `reviewedAt` | Date |  | null |  |
| `reviewedBy` | ObjectId |  | null | ref → User |
| `createdByAdmin` | ObjectId |  |  | ref → User |
| `adminReason` | String |  | "" |  |
| `rejectReason` | String |  | "" |  |
| `paidAt` | Date |  | null |  |
| `transferRef` | String |  | "" |  |
| `provider` | String |  | "manual" |  |
| `providerRef` | String |  | "" |  |
| `note` | String |  | "" |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ mentorId: 1 }`
- `{ status: 1 }`
- `{ requestedAt: 1 }`
- `{ mentorId: 1, status: 1, createdAt: -1 }`
- `{ companyId: 1, status: 1, createdAt: -1 }` — partial {"companyId":{"$type":"objectId"}}

hook: `pre("validate") oneRecipient`

### PromptVersion

Collection `prompt_versions` · `backend/src/models/PromptVersion.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `key` | String | ✔ |  | trim |
| `version` | String | ✔ |  | trim |
| `template` | Mixed |  | null |  |
| `fewShotExamples` | Array<Subdocument> |  | [] |  |
| `fewShotExamples[].input` | String |  | "" |  |
| `fewShotExamples[].output` | String |  | "" |  |
| `fewShotExamples[].note` | String |  | "" |  |
| `active` | Boolean |  | false |  |
| `legacy` | Boolean |  | false |  |
| `activatedAt` | Date |  | null |  |
| `activatedBy` | ObjectId |  | null | ref → User |
| `activations` | Array<Subdocument> |  | [] |  |
| `activations[].at` | Date | ✔ |  |  |
| `activations[].by` | ObjectId |  | null | ref → User |
| `activations[].previousVersion` | String |  | "" |  |
| `activations[].note` | String |  | "" |  |
| `note` | String |  | "" |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ key: 1, version: 1 }` — unique
- `{ version: 1 }` — unique
- `{ key: 1 }` — unique, partial {"active":true}

hook: `pre("validate") checkVersionName`

### QuestionBank

Collection `question_bank` · `backend/src/models/QuestionBank.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `text` | String | ✔ |  | trim; alias: question |
| `originalText` | String |  | "" |  |
| `language` | String |  | "vi" | enum: vi \| en |
| `layer` | String |  |  | enum: theory \| project \| behavior |
| `seniority` | String |  |  | enum: intern \| junior \| middle \| senior |
| `competencyId` | String |  | "" | index |
| `competencyName` | String |  | "" |  |
| `ddiKeyActionTargeted` | String |  | "" |  |
| `shrmRubricExcellent` | String |  | "" |  |
| `starGuidance` | Subdocument |  | () => ({}) |  |
| `starGuidance.situation` | Array<String> |  |  |  |
| `starGuidance.task` | Array<String> |  |  |  |
| `starGuidance.action` | Array<String> |  |  |  |
| `starGuidance.result` | Array<String> |  |  |  |
| `expectedKeywords` | Array<String> |  |  |  |
| `deepDive` | Array<String> |  |  |  |
| `roleCategory` | String |  | "" | index |
| `source` | String | ✔ |  | enum: baseline \| llm_followup \| moderator \| org_template \| ai_generated \| moderator_authored \| enterprise_template; index |
| `orgId` | ObjectId |  | null | ref → Company; index |
| `jobPostId` | ObjectId |  | null | ref → JobPost |
| `status` | String | ✔ | "pending_review" | enum: draft \| pending_review \| pending_platform_review \| approved \| rejected \| deprecated; index |
| `moderation` | Subdocument |  | () => ({}) |  |
| `moderation.reviewedBy` | ObjectId |  | null | ref → User |
| `moderation.reviewedAt` | Date |  | null |  |
| `moderation.reason` | String |  | "" |  |
| `moderation.lastAction` | String |  | "" | enum: "" \| approve \| reject \| edit \| deprecate \| restore |
| `history` | Array<Subdocument> |  | [] |  |
| `history[].action` | String | ✔ |  | enum: create \| approve \| reject \| edit \| deprecate \| restore |
| `history[].actorId` | ObjectId |  | null | ref → User |
| `history[].reason` | String |  | "" |  |
| `history[].previousQuestion` | String |  | "" |  |
| `history[].at` | Date |  | Date.now |  |
| `revisions` | Array<Subdocument> |  | [] |  |
| `revisions[].text` | String | ✔ |  |  |
| `revisions[].competencyId` | String |  | "" |  |
| `revisions[].editedBy` | ObjectId |  | null | ref → User |
| `revisions[].editedAt` | Date |  | Date.now |  |
| `revisions[].reason` | String |  | "" |  |
| `review` | Subdocument |  | () => ({}) |  |
| `review.by` | ObjectId |  | null | ref → User |
| `review.at` | Date |  | null |  |
| `review.note` | String |  | "" |  |
| `deprecation` | Subdocument |  | () => ({}) |  |
| `deprecation.by` | ObjectId |  | null | ref → User |
| `deprecation.at` | Date |  | null |  |
| `deprecation.reason` | String |  | "" |  |
| `provenance` | Subdocument |  | () => ({}) |  |
| `provenance.originSessionId` | ObjectId |  | null | ref → InterviewSession |
| `provenance.llmModel` | String |  | "" |  |
| `provenance.llmProvider` | String |  | "" |  |
| `provenance.promptVersion` | String |  | "" |  |
| `provenance.generatedAt` | Date |  | null |  |
| `generatedBy.model` | String |  | "" |  |
| `generatedBy.promptVersion` | String |  | "" |  |
| `stats` | Subdocument |  | () => ({}) |  |
| `stats.timesServed` | Number |  | 0 |  |
| `stats.avgAnswerScore` | Number |  | null |  |
| `stats.answersScored` | Number |  | 0 |  |
| `stats.flagCount` | Number |  | 0 |  |
| `stats.lastServedAt` | Date |  | null |  |
| `usageCount` | Number |  | 0 |  |
| `flagCount` | Number |  | 0 |  |
| `lastUsedAt` | Date |  | null |  |
| `sampleSessionIds` | Array<ObjectId> |  |  | ref → InterviewSession |
| `textHash` | String | ✔ |  | index |
| `createdBy` | ObjectId |  | null | ref → User |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ competencyId: 1 }`
- `{ roleCategory: 1 }`
- `{ source: 1 }`
- `{ orgId: 1 }`
- `{ status: 1 }`
- `{ textHash: 1 }`
- `{ status: 1, createdAt: 1 }`
- `{ status: 1, competencyId: 1, updatedAt: -1 }`
- `{ status: 1, orgId: 1, roleCategory: 1, competencyId: 1 }`
- `{ textHash: 1, orgId: 1 }` — unique
- `{ orgId: 1, jobPostId: 1, status: 1 }`
- `{ flagCount: -1 }`

virtual: `question`

### Report

Collection `reports` · `backend/src/models/Report.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `reportedBy` | ObjectId | ✔ |  | ref → User |
| `targetType` | String | ✔ |  | enum: mentor \| booking \| review \| course \| interview_question \| interview_evaluation \| job_post |
| `targetId` | ObjectId | ✔ |  |  |
| `questionIndex` | Number |  | null |  |
| `reason` | String | có điều kiện |  | enum: late \| unprofessional \| inappropriate \| no_show \| fraud \| other \| misleading \| discriminatory |
| `reasonCode` | String | có điều kiện | null | enum: irrelevant \| inaccurate_scoring \| hallucination \| offensive \| other \| null |
| `description` | String | có điều kiện | "" |  |
| `evidenceUrls` | Array<String> |  |  |  |
| `status` | String |  | "pending" | enum: pending \| reviewing \| resolved \| dismissed |
| `resolvedBy` | ObjectId |  |  | ref → User |
| `resolution` | String |  | "" |  |
| `resolvedAt` | Date |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ reportedBy: 1, targetType: 1, targetId: 1, questionIndex: 1 }` — unique, partial {"questionIndex":{"$type":"number"}}
- `{ reportedBy: 1, targetId: 1 }` — unique, partial {"targetType":"job_post","status":"pending"}

### Review

Collection `reviews` · `backend/src/models/Review.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User |
| `targetType` | String | ✔ |  | enum: mentor \| course |
| `targetId` | ObjectId | ✔ |  |  |
| `bookingId` | ObjectId |  |  | ref → Booking |
| `rating` | Number | ✔ |  | min 1; max 5 |
| `comment` | String |  | "" |  |
| `tags` | Array<String> |  |  |  |
| `attachments` | Array<Subdocument> |  |  |  |
| `attachments[].name` | String |  |  |  |
| `attachments[].url` | String |  |  |  |
| `attachments[]._id` | ObjectId |  |  |  |
| `reply.content` | String |  | "" |  |
| `reply.repliedAt` | Date |  |  |  |
| `isVerified` | Boolean |  | false |  |
| `isVisible` | Boolean |  | true |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ targetType: 1, targetId: 1 }`
- `{ userId: 1, targetType: 1, targetId: 1 }` — unique

hook: `post("save")`, `post("findOneAndDelete")`, `post("findOneAndUpdate")` · static: `calculateStats`

### SecurityLog

Collection `securitylogs` · `backend/src/models/SecurityLog.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId |  |  | ref → User; index |
| `sessionId` | String |  |  | index |
| `type` | String | ✔ |  | enum: prompt_injection_attempt \| rate_limit_hit \| suspicious_output \| admin_action \| moderator_action \| company_moderator_action \| mentor_action |
| `details` | Mixed |  | function() { return {}; } |  |
| `ipAddress` | String |  |  |  |
| `userAgent` | String |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }`
- `{ sessionId: 1 }`
- `{ createdAt: -1 }`
- `{ userId: 1, type: 1, createdAt: -1 }`

### SepayWebhookEvent

Collection `sepaywebhookevents` · `backend/src/models/SepayWebhookEvent.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `sepayId` | String | ✔ |  | unique; index |
| `transferType` | String |  | "" |  |
| `transferAmount` | Number |  | 0 |  |
| `orderRef` | String |  | "" |  |
| `status` | String |  | "received" | enum: received \| processed \| ignored \| unmatched \| failed \| held_inactive_account |
| `entityType` | String |  | "" | enum: "" \| cart \| booking \| booking_group \| course \| subscription \| learning_path \| company_practice |
| `entityId` | String |  | "" |  |
| `resultMessage` | String |  | "" |  |
| `rawPayload` | Mixed |  |  |  |
| `receivedAt` | Date |  |  |  |
| `processedAt` | Date |  |  |  |
| `processingMs` | Number |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ sepayId: 1 }` — unique

### Subscription

Collection `subscriptions` · `backend/src/models/Subscription.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User; unique |
| `plan` | String |  | "free" | enum: free \| starter_pro \| elite_pro |
| `billingCycle` | String |  | "" | enum: monthly \| yearly \| "" |
| `startedAt` | Date |  |  |  |
| `expiresAt` | Date |  |  |  |
| `cancelledAt` | Date |  |  |  |
| `history` | Array<Subdocument> |  |  |  |
| `history[].plan` | String |  |  |  |
| `history[].billingCycle` | String |  |  |  |
| `history[].startedAt` | Date |  |  |  |
| `history[].expiresAt` | Date |  |  |  |
| `history[].paymentRef` | String |  |  |  |
| `history[].amount` | Number |  |  |  |
| `discountCode` | String |  | "" |  |
| `discountPercent` | Number |  | 0 |  |
| `isAutoRenew` | Boolean |  | false |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }` — unique

### User

Collection `users` · `backend/src/models/User.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `supabaseId` | String |  |  | unique (sparse) |
| `googleId` | String |  |  | unique (sparse); trim |
| `googleSub` | String |  |  | unique (sparse); trim; select: false |
| `name` | String | ✔ |  | trim |
| `email` | String | ✔ |  | unique; lowercase; trim |
| `passwordHash` | String |  |  | select: false |
| `avatar` | String |  | "" |  |
| `role` | String |  | "customer" | enum: customer \| mentor \| admin \| moderator \| company_moderator |
| `companyId` | ObjectId |  | null | ref → Company; index |
| `plan` | String |  | "free" | enum: free \| starter_pro \| elite_pro \| professional \| pro \| basic \| premium |
| `planExpiresAt` | Date |  | null |  |
| `quota.cvAnalysisUsed` | Number |  | 0 |  |
| `quota.cvAnalysisLimit` | Number |  | 3 |  |
| `quota.interviewUsed` | Number |  | 0 |  |
| `quota.interviewLimit` | Number |  | 1 |  |
| `quota.interviewQuestionsAllowed` | Number |  | 3 |  |
| `quota.resetAt` | Date |  | Date.now |  |
| `phone` | String |  | "" |  |
| `dob` | String |  | "" |  |
| `gender` | String |  | "" | enum: male \| female \| other \| "" |
| `desiredPosition` | String |  | "" |  |
| `position` | String |  | "" |  |
| `experience` | Number |  | 0 |  |
| `currentCompany` | String |  | "" |  |
| `skills` | Array<String> |  |  |  |
| `expertise` | Array<String> |  |  |  |
| `school` | String |  | "" |  |
| `bio` | String |  | "" |  |
| `profileWorkExperience` | String |  | "" |  |
| `profileEducation` | String |  | "" |  |
| `profileExtracurricular` | String |  | "" |  |
| `profileAwards` | String |  | "" |  |
| `hourlyRate` | Number |  |  |  |
| `settings.emailNotifications` | Boolean |  | true |  |
| `settings.profileVisibility` | String |  | "public" | enum: public \| private |
| `settings.shareInterviewResults` | Boolean |  | false |  |
| `settings.notificationPrefs` | Mixed |  | () => ({}) |  |
| `consent.camera.acceptedAt` | Date |  | null |  |
| `consent.camera.version` | String |  | null |  |
| `integrations.googleCalendar.connected` | Boolean |  | false |  |
| `integrations.googleCalendar.accessToken` | String |  | "" |  |
| `integrations.googleCalendar.refreshToken` | String |  | "" |  |
| `integrations.googleCalendar.connectedAt` | Date |  |  |  |
| `integrations.linkedin.connected` | Boolean |  | false |  |
| `integrations.linkedin.profileUrl` | String |  | "" |  |
| `integrations.linkedin.connectedAt` | Date |  |  |  |
| `journeyProgress.uploadedCV` | Boolean |  | false |  |
| `journeyProgress.analyzedCVJD` | Boolean |  | false |  |
| `journeyProgress.completedInterview` | Boolean |  | false |  |
| `journeyProgress.bookedMentor` | Boolean |  | false |  |
| `journeyProgress.receivedOffer` | Boolean |  | false |  |
| `isEmailVerified` | Boolean |  | false |  |
| `isActive` | Boolean |  | true |  |
| `accountClosedAt` | Date |  |  |  |
| `lastLoginAt` | Date |  |  |  |
| `lastSeenAt` | Date |  | null |  |
| `tokenVersion` | Number |  | 0 |  |
| `failedLoginAttempts` | Number |  | 0 |  |
| `lockUntil` | Date |  | null |  |
| `resetPasswordTokenHash` | String |  | "" | select: false |
| `resetPasswordExpiresAt` | Date |  | null | select: false |
| `emailVerificationTokenHash` | String |  | "" | select: false |
| `emailVerificationExpiresAt` | Date |  | null | select: false |
| `authSessions` | Array<Subdocument> |  | [] |  |
| `authSessions[].tokenHash` | String | ✔ |  |  |
| `authSessions[].expiresAt` | Date | ✔ |  |  |
| `authSessions[].createdAt` | Date |  | Date.now |  |
| `authSessions[].lastUsedAt` | Date |  | Date.now |  |
| `authSessions[].userAgent` | String |  | "" |  |
| `authSessions[].ip` | String |  | "" |  |
| `authSessions[].fingerprint` | String |  | "" |  |
| `authSessions[]._id` | ObjectId |  |  |  |
| `revokedAccessJtis` | Array<Subdocument> |  | [] |  |
| `revokedAccessJtis[].jti` | String | ✔ |  |  |
| `revokedAccessJtis[].expAt` | Date | ✔ |  |  |
| `revokedAccessJtis[]._id` | ObjectId |  |  |  |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ supabaseId: 1 }` — unique, sparse
- `{ googleId: 1 }` — unique, sparse
- `{ googleSub: 1 }` — unique, sparse
- `{ email: 1 }` — unique
- `{ companyId: 1 }`
- `{ role: 1 }`
- `{ plan: 1 }`

hook: `post("save") userPostSaveMentorSync`

### UserEvent

Collection `user_events` · `backend/src/models/UserEvent.js` · timestamps: có

| Trường | Kiểu | Bắt buộc | Mặc định | Ràng buộc |
|:--|:--|:-:|:--|:--|
| `userId` | ObjectId | ✔ |  | ref → User; index |
| `type` | String | ✔ |  | enum: page_view \| action |
| `route` | String | ✔ |  | maxlength 256; trim |
| `action` | String |  | "" | maxlength 64; trim |
| `durationMs` | Number |  | 0 | min 0 |
| `metadata` | Mixed |  | function() { return {}; } |  |
| `clientSessionId` | String |  | "" | maxlength 64; trim |
| `_id` | ObjectId |  |  |  |
| `createdAt` | Date |  |  |  |
| `updatedAt` | Date |  |  |  |

**Index**

- `{ userId: 1 }`
- `{ userId: 1, createdAt: -1 }`
- `{ type: 1, route: 1, createdAt: -1 }`
- `{ createdAt: -1 }`

## 2. API backend (Express)

Tổng **378 endpoint** trong 36 mount (+ 3 route khai báo thẳng trong `app.js`).

Phân bố quyền: đăng nhập 172 · admin 75 · public 40 · mentor 39 · moderator 33 · customer 17 · tùy chọn 1 · ...COMPETENCY_READER_ROLES 1.

Cột **Quyền** suy ra từ middleware: `requireAdmin/Mentor/Moderator/Enterprise/requireRole` > `authJwt` (đăng nhập) > `optionalAuth` (tùy chọn) > không có (public). Middleware gắn bằng `router.use(...)` được tính cho các route khai báo sau nó.

**Route trong `app.js`:** `GET /api/test-email`, `GET /`, `GET /api/health`

### `/api/auth` — `backend/src/routes/auth.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| POST | `/api/auth/register` | public | (inline) → authWriteLimiter | AuthController.register | 20 |
| GET | `/api/auth/verify-email` | public | (inline) | AuthController.verifyEmail | 21 |
| POST | `/api/auth/resend-verification` | public | (inline) → authWriteLimiter | AuthController.resendVerification | 22 |
| POST | `/api/auth/login` | public | (inline) → authWriteLimiter | AuthController.login | 23 |
| POST | `/api/auth/google` | public | (inline) → authWriteLimiter | AuthController.google | 24 |
| POST | `/api/auth/forgot-password` | public | (inline) → authWriteLimiter | AuthController.forgotPassword | 25 |
| POST | `/api/auth/reset-password` | public | (inline) → authWriteLimiter | AuthController.resetPassword | 26 |
| POST | `/api/auth/refresh` | public | (inline) → refreshLimiter | AuthController.refresh | 27 |
| GET | `/api/auth/me/closure-impact` | đăng nhập | (inline) → authJwt | (inline) | 28 |
| GET | `/api/auth/me` | đăng nhập | (inline) → authJwt | AuthController.me | 29 |
| POST | `/api/auth/presence` | đăng nhập | (inline) → authJwt | AuthController.presence | 30 |
| PATCH | `/api/auth/me` | đăng nhập | (inline) → authJwt | AuthController.patchMe | 31 |
| DELETE | `/api/auth/me` | đăng nhập | (inline) → authJwt | AuthController.deleteMe | 32 |
| POST | `/api/auth/logout` | public | (inline) → authWriteLimiter | AuthController.logout | 33 |
| GET | `/api/auth/sessions` | đăng nhập | (inline) → authJwt | AuthController.sessions | 34 |
| DELETE | `/api/auth/sessions/:sessionId` | đăng nhập | (inline) → authJwt | AuthController.revokeSession | 35 |

### `/api/mentors` — `backend/src/routes/mentors.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/mentors` | public |  | MentorsController.list | 10 |
| POST | `/api/mentors/apply` | đăng nhập | authJwt | MentorsController.apply | 11 |
| GET | `/api/mentors/me` | đăng nhập | authJwt | MentorMeController.getMe | 13 |
| PATCH | `/api/mentors/me` | mentor | authJwt → requireMentor | MentorMeController.patchMe | 14 |
| PATCH | `/api/mentors/me/availability` | mentor | authJwt → requireMentor | MentorMeController.patchAvailability | 15 |
| PATCH | `/api/mentors/me/availability/block` | mentor | authJwt → requireMentor | MentorMeController.blockDates | 16 |
| GET | `/api/mentors/:id/availability` | public |  | MentorsController.getAvailability | 17 |
| GET | `/api/mentors/:id/reviews` | public |  | MentorsController.getReviews | 18 |
| GET | `/api/mentors/:id` | public |  | MentorsController.getById | 19 |

### `/api/bookings` — `backend/src/routes/bookings.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/bookings` | đăng nhập | authJwt | BookingsController.list | 11 |
| POST | `/api/bookings` | đăng nhập | authJwt → requireVerifiedEmail() | BookingsController.create | 12 |
| GET | `/api/bookings/mentor/list` | mentor | authJwt → requireMentor | BookingsController.listForMentor | 13 |
| GET | `/api/bookings/mentor/:id` | mentor | authJwt → requireMentor | BookingsController.getByIdForMentor | 14 |
| PATCH | `/api/bookings/mentor/:id/start` | mentor | authJwt → requireMentor | BookingsController.startMeetingForMentor | 15 |
| PATCH | `/api/bookings/mentor/:id/check-in` | mentor | authJwt → requireMentor | BookingsController.checkInForMentor | 16 |
| PATCH | `/api/bookings/mentor/:id/session-capture` | mentor | authJwt → requireMentor | BookingsController.saveSessionCaptureForMentor | 17 |
| PATCH | `/api/bookings/mentor/:id/reschedule` | mentor | authJwt → requireMentor | BookingsController.rescheduleForMentor | 18 |
| PATCH | `/api/bookings/mentor/:id/cancel` | mentor | authJwt → requireMentor | BookingsController.cancelForMentor | 19 |
| PATCH | `/api/bookings/:id/submit-transfer` | đăng nhập | authJwt | BookingsController.submitTransfer | 20 |
| PATCH | `/api/bookings/:id/confirm` | mentor | authJwt → requireMentor | BookingsController.confirmForMentor | 21 |
| PATCH | `/api/bookings/:id/start` | đăng nhập | authJwt | BookingsController.startMeeting | 22 |
| PATCH | `/api/bookings/:id/complete` | mentor | authJwt → requireMentor | BookingsController.completeForMentor | 23 |
| PATCH | `/api/bookings/:id/notes` | mentor | authJwt → requireMentor | BookingsController.updateNotesForMentor | 24 |
| PATCH | `/api/bookings/:id/reschedule` | đăng nhập | authJwt | BookingsController.reschedule | 25 |
| PATCH | `/api/bookings/:id/refund-destination` | đăng nhập | authJwt | BookingsController.updateRefundDestination | 26 |
| PATCH | `/api/bookings/:id/mentor-cancel-resolution` | đăng nhập | authJwt | BookingsController.resolveMentorCancel | 27 |
| POST | `/api/bookings/:id/report-no-show` | đăng nhập | authJwt | BookingsController.reportNoShow | 28 |
| GET | `/api/bookings/:id/rebook-credit` | đăng nhập | authJwt | BookingsController.getRebookCredit | 29 |
| POST | `/api/bookings/:id/review` | đăng nhập | authJwt | BookingsController.createReviewForBooking | 30 |
| POST | `/api/bookings/:id/mentor-knowledge` | mentor | authJwt → requireMentor | BookingsController.saveMentorKnowledge | 31 |
| GET | `/api/bookings/:id` | đăng nhập | authJwt | BookingsController.getById | 32 |
| DELETE | `/api/bookings/:id` | đăng nhập | authJwt | BookingsController.cancel | 33 |
| GET | `/api/bookings/mentor/:id/booked-slots` | public |  | BookingsController.getBookedSlots | 34 |
| GET | `/api/bookings/:id/invoice` | đăng nhập | authJwt | invoiceHandler("booking") | 36 |

### `/api/mentorship-requests` — `backend/src/routes/mentorshipRequests.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/mentorship-requests` | đăng nhập | authJwt → (inline) | (inline) | 19 |
| POST | `/api/mentorship-requests` | đăng nhập | authJwt → (inline) → mutationLimit → requireVerifiedEmail("mentor_request") → uploadFiles | (inline) | 20 |
| GET | `/api/mentorship-requests/documents` | đăng nhập | authJwt → (inline) | (inline) | 21 |
| GET | `/api/mentorship-requests/:id` | đăng nhập | authJwt → (inline) | (inline) | 25 |
| POST | `/api/mentorship-requests/:id/offers` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 26 |
| POST | `/api/mentorship-requests/:id/offers/:offerId/select` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 27 |
| POST | `/api/mentorship-requests/:id/offers/:offerId/withdraw` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 28 |
| POST | `/api/mentorship-requests/:id/accept-assessment` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 30 |
| POST | `/api/mentorship-requests/:id/close` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 31 |
| GET | `/api/mentorship-requests/:id/files/:kind` | đăng nhập | authJwt → (inline) | (inline) | 32 |

### `/api/learning-paths` — `backend/src/routes/learningPaths.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/learning-paths` | đăng nhập | authJwt → (inline) | (inline) | 42 |
| POST | `/api/learning-paths` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 46 |
| GET | `/api/learning-paths/:id` | đăng nhập | authJwt → (inline) | (inline) | 50 |
| GET | `/api/learning-paths/:id/competency-hints` | đăng nhập | authJwt → (inline) | (inline) | 55 |
| PATCH | `/api/learning-paths/:id` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 59 |
| POST | `/api/learning-paths/:id/propose` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 63 |
| POST | `/api/learning-paths/:id/accept` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 68 |
| POST | `/api/learning-paths/:id/request-revision` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 72 |
| POST | `/api/learning-paths/:id/checkout` | đăng nhập | authJwt → (inline) → mutationLimit → requireVerifiedEmail() | (inline) | 77 |
| PATCH | `/api/learning-paths/:id/submit-transfer` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 82 |
| POST | `/api/learning-paths/:id/sessions/:sid/schedule` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 88 |
| PATCH | `/api/learning-paths/:id/sessions/:sid/outcome` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 94 |
| POST | `/api/learning-paths/:id/sessions/:sid/supplementary` | đăng nhập | authJwt → (inline) → mutationLimit | (inline) | 100 |

### `/api/company-practices` — `backend/src/routes/companyPractices.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/company-practices/guest-meeting` | public | guestLimit | (inline) | 33 |
| GET | `/api/company-practices/me` | customer | authJwt → requireRole("customer") | (inline) | 49 |
| GET | `/api/company-practices/:id` | customer | authJwt → requireRole("customer") | (inline) | 53 |
| POST | `/api/company-practices/:id/checkout` | customer | authJwt → requireRole("customer") → mutationLimit → requireVerifiedEmail() | (inline) | 57 |
| PATCH | `/api/company-practices/:id/submit-transfer` | customer | authJwt → requireRole("customer") → mutationLimit | (inline) | 62 |
| POST | `/api/company-practices/:id/cancel` | customer | authJwt → requireRole("customer") → mutationLimit | (inline) | 67 |
| GET | `/api/company-practices/:id/rounds/:rid/slots` | customer | authJwt → requireRole("customer") | (inline) | 72 |
| POST | `/api/company-practices/:id/rounds/:rid/schedule` | customer | authJwt → requireRole("customer") → mutationLimit | (inline) | 76 |
| GET | `/api/company-practices/:id/rounds/:rid/meeting` | customer | authJwt → requireRole("customer") | (inline) | 80 |

### `/api/plans` — `backend/src/routes/plans.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/plans/catalog` | public |  | PlansController.catalog | 9 |
| GET | `/api/plans/current` | đăng nhập | authJwt | PlansController.current | 10 |
| POST | `/api/plans/activate` | admin | authJwt → requireAdmin | PlansController.activate | 12 |
| POST | `/api/plans/cancel` | đăng nhập | authJwt | PlansController.cancel | 13 |

### `/api/payments` — `backend/src/routes/payments.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| POST | `/api/payments/initiate` | đăng nhập | authJwt → requireVerifiedEmail() | PaymentsController.initiate | 10 |
| POST | `/api/payments/subscription/transfer-pending` | đăng nhập | authJwt → requireVerifiedEmail() | PaymentsController.subscriptionTransferPending | 11 |
| PATCH | `/api/payments/subscription/:paymentId/submit-transfer` | đăng nhập | authJwt | PaymentsController.subscriptionSubmitTransfer | 12 |
| GET | `/api/payments/history` | đăng nhập | authJwt | PaymentsController.history | 17 |
| POST | `/api/payments/webhook/momo` | public |  | PaymentsController.webhookMomo | 18 |
| POST | `/api/payments/webhook/zalopay` | public |  | PaymentsController.webhookZalopay | 19 |
| POST | `/api/payments/webhook/sepay` | public |  | PaymentsController.webhookSepay | 20 |
| GET | `/api/payments/transfer-status` | đăng nhập | authJwt | PaymentsController.transferStatus | 21 |
| GET | `/api/payments/vnpay/ipn` | public |  | PaymentsController.vnpayIpn | 22 |
| GET | `/api/payments/vnpay/vnpay-return` | public |  | PaymentsController.vnpayReturn | 23 |
| GET | `/api/payments/:id/invoice` | đăng nhập | authJwt | invoiceHandler("payment") | 25 |

### `/api/users` — `backend/src/routes/users.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/users/dashboard-stats` | đăng nhập | authJwt | UsersController.dashboardStats | 10 |
| PUT | `/api/users/me/consent/camera` | đăng nhập | authJwt | UsersController.setCameraConsent | 11 |
| PATCH | `/api/users/:id/role` | admin | authJwt → requireAdmin → adminAuditLog | UsersController.patchUserRole | 13 |

### `/api/courses` — `backend/src/routes/courses.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/courses` | public |  | CoursesController.list | 19 |
| GET | `/api/courses/me` | mentor | authJwt → requireMentor | CoursesController.listMine | 21 |
| GET | `/api/courses/:id/mentor/students` | mentor | authJwt → requireMentor | CoursesController.mentorStudents | 23 |
| GET | `/api/courses/:id/mentor/qa` | mentor | authJwt → requireMentor | CoursesController.mentorQA | 35 |
| POST | `/api/courses/:id/mentor/qa/:qaId/answers` | mentor | authJwt → requireMentor | CoursesController.mentorAnswerQA | 37 |
| GET | `/api/courses/:id/mentor/reviews` | mentor | authJwt → requireMentor | CoursesController.mentorReviews | 49 |
| GET | `/api/courses/:id/mentor/analytics` | mentor | authJwt → requireMentor | CoursesController.mentorAnalytics | 61 |
| GET | `/api/courses/:id` | public |  | CoursesController.getById | 73 |
| GET | `/api/courses/:id/lessons/:lessonId` | đăng nhập | authJwt | CoursesController.getLessonContent | 75 |
| GET | `/api/courses/:id/lessons/:lessonId/qa` | đăng nhập | authJwt | CoursesController.studentLessonQA | 77 |
| POST | `/api/courses/:id/lessons/:lessonId/qa` | đăng nhập | authJwt | CoursesController.studentCreateLessonQA | 83 |
| GET | `/api/courses/:id/lessons/:lessonId/notes` | đăng nhập | authJwt | CoursesController.studentLessonNotes | 89 |
| PUT | `/api/courses/:id/lessons/:lessonId/notes` | đăng nhập | authJwt | CoursesController.studentSaveLessonNotes | 95 |
| POST | `/api/courses/:id/enroll` | đăng nhập | authJwt | EnrollmentController.enroll | 105 |
| POST | `/api/courses` | mentor | authJwt → requireMentor | CoursesController.create | 111 |
| POST | `/api/courses/prescreen-preview` | mentor | authJwt → requireMentor | CoursesController.prescreenPreview | 114 |
| PUT | `/api/courses/:id` | mentor | authJwt → requireMentor | CoursesController.update | 116 |
| PATCH | `/api/courses/:id/publish` | mentor | authJwt → requireMentor | CoursesController.publish | 118 |
| GET | `/api/courses/:id/archive-eligibility` | mentor | authJwt → requireMentor | CoursesController.archiveEligibility | 120 |
| DELETE | `/api/courses/:id` | mentor | authJwt → requireMentor | CoursesController.archive | 127 |

### `/api/reviews` — `backend/src/routes/reviews.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/reviews` | public |  | ReviewsController.list | 9 |
| GET | `/api/reviews/mine` | đăng nhập | authJwt | ReviewsController.mine | 10 |
| POST | `/api/reviews` | đăng nhập | authJwt | ReviewsController.create | 11 |
| PATCH | `/api/reviews/:id/reply` | mentor | authJwt → requireMentor | ReviewsController.reply | 12 |
| DELETE | `/api/reviews/:id` | đăng nhập | authJwt | ReviewsController.remove | 13 |

### `/api/reports` — `backend/src/routes/reports.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| POST | `/api/reports` | đăng nhập | authJwt | ReportsController.create | 8 |

### `/api/mentor` — `backend/src/routes/mentor.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/mentor/dashboard` | mentor | authJwt → requireMentor | MentorController.dashboard | 10 |
| GET | `/api/mentor/finance` | mentor | authJwt → requireMentor | MentorController.finance | 11 |
| GET | `/api/mentor/analytics` | mentor | authJwt → requireMentor | MentorController.analytics | 12 |
| GET | `/api/mentor/reviews` | mentor | authJwt → requireMentor | MentorController.reviews | 13 |
| POST | `/api/mentor/payout` | mentor | authJwt → requireMentor → mentorAuditLog | MentorController.payout | 15 |
| GET | `/api/mentor/payouts` | mentor | authJwt → requireMentor | MentorController.payoutHistory | 16 |
| PATCH | `/api/mentor/payout-account` | mentor | authJwt → requireMentor → mentorAuditLog | MentorController.payoutAccount | 17 |
| POST | `/api/mentor/request-price-change` | mentor | authJwt → requireMentor → mentorAuditLog | MentorController.requestPriceChange | 18 |

### `/api/notifications` — `backend/src/routes/notifications.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/notifications` | đăng nhập | authJwt | NotificationsController.list | 8 |
| GET | `/api/notifications/unread-count` | đăng nhập | authJwt | NotificationsController.getUnreadCount | 9 |
| PATCH | `/api/notifications/:id/read` | đăng nhập | authJwt | NotificationsController.markAsRead | 10 |
| POST | `/api/notifications/read-all` | đăng nhập | authJwt | NotificationsController.markAllRead | 11 |
| DELETE | `/api/notifications/:id` | đăng nhập | authJwt | NotificationsController.delete | 12 |

### `/api/admin` — `backend/src/routes/admin.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/admin/audit-log` | admin | authJwt → requireAdmin → adminAuditLog | AdminAuditController.getAuditLog | 22 |
| GET | `/api/admin/users/:id/impact` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.impact | 23 |
| POST | `/api/admin/users/:id/close` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.close | 24 |
| POST | `/api/admin/mentors/:id/payouts` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.payout | 25 |
| GET | `/api/admin/finance/reconciliation` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.reconciliation | 26 |
| POST | `/api/admin/finance/release-earnings` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.release | 27 |
| GET | `/api/admin/payments/held` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.held | 28 |
| PATCH | `/api/admin/payments/:id/refund-held` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.refundHeld | 29 |
| POST | `/api/admin/cart-orders/:id/confirm-transfer` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 30 |
| GET | `/api/admin/stats` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getStats | 38 |
| GET | `/api/admin/cost-dashboard` | admin | authJwt → requireAdmin → adminAuditLog | AdminCostDashboardController.getCostDashboard | 39 |
| GET | `/api/admin/cost-dashboard/cache-metrics` | admin | authJwt → requireAdmin → adminAuditLog | AdminCostDashboardController.getCacheMetrics | 40 |
| GET | `/api/admin/reports` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getReports | 41 |
| PATCH | `/api/admin/reports/:id` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.updateReport | 42 |
| GET | `/api/admin/reviews` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getReviews | 43 |
| PATCH | `/api/admin/reviews/:id/visibility` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.setReviewVisibility | 44 |
| GET | `/api/admin/mentors` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getAllMentors | 45 |
| GET | `/api/admin/mentors/:id` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getMentorById | 46 |
| PATCH | `/api/admin/mentors/:id/status` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.toggleMentorStatus | 47 |
| PATCH | `/api/admin/mentors/:id/reject` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.rejectMentorApplication | 48 |
| PATCH | `/api/admin/mentors/:id/commission` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.updateMentorCommission | 49 |
| POST | `/api/admin/mentors/:id/approve-price` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.approveMentorPrice | 50 |
| POST | `/api/admin/mentors/:id/reject-price` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.rejectMentorPrice | 51 |
| GET | `/api/admin/users` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getAllUsers | 54 |
| GET | `/api/admin/users/:id` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getUserById | 55 |
| PATCH | `/api/admin/users/:id/status` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.toggleUserStatus | 56 |
| GET | `/api/admin/bookings` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getAllBookings | 59 |
| GET | `/api/admin/bookings/:id` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getBookingById | 60 |
| GET | `/api/admin/system/transaction-support` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getTransactionSupport | 61 |
| GET | `/api/admin/system/overview` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getSystemOverview | 62 |
| GET | `/api/admin/content/stats` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getContentStats | 63 |
| GET | `/api/admin/content/interview-sessions` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getRecentInterviewSessions | 64 |
| GET | `/api/admin/content/course-media` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getCourseMediaOverview | 65 |
| GET | `/api/admin/finance/courses` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getCourseFinanceSummary | 66 |
| GET | `/api/admin/finance/subscriptions` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getSubscriptionFinanceSummary | 67 |
| GET | `/api/admin/finance/platform-summary` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getPlatformFinanceSummary | 68 |
| PATCH | `/api/admin/bookings/:id/confirm-transfer-payment` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.confirmBookingTransferPayment | 69 |
| PATCH | `/api/admin/bookings/:id/confirm-refund` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.confirmBookingRefund | 73 |
| GET | `/api/admin/enrollments/pending-transfer` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getPendingEnrollmentTransfers | 74 |
| GET | `/api/admin/enrollments/course-payments` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getCoursePaymentEnrollments | 75 |
| PATCH | `/api/admin/enrollments/:id/confirm-transfer-payment` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.confirmEnrollmentTransferPayment | 76 |
| POST | `/api/admin/payments/normalize-transfer-refs` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.normalizeTransferReferences | 80 |
| GET | `/api/admin/payments/subscription-pending` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getPendingSubscriptionPayments | 81 |
| PATCH | `/api/admin/payments/:id/confirm-subscription-transfer` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.confirmSubscriptionTransferPayment | 82 |
| GET | `/api/admin/payments/company-practice-transfers` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 87 |
| PATCH | `/api/admin/payments/:id/confirm-company-practice-transfer` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 91 |
| GET | `/api/admin/company-practices` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 102 |
| GET | `/api/admin/company-practices/:id` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 106 |
| POST | `/api/admin/company-practices/:id/cancel` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 109 |
| POST | `/api/admin/company-practices/:id/rounds/:rid/resolve` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 113 |
| PATCH | `/api/admin/payments/:id/confirm-company-practice-refund` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 119 |
| GET | `/api/admin/payments/learning-path-transfers` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 123 |
| PATCH | `/api/admin/payments/:id/confirm-learning-path-transfer` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 127 |
| GET | `/api/admin/learning-paths/:id/cancel-preview` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 143 |
| POST | `/api/admin/learning-paths/:id/cancel` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 144 |
| PATCH | `/api/admin/payments/:id/confirm-learning-path-refund` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 146 |
| PATCH | `/api/admin/bookings/:id/status` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.updateBookingStatus | 148 |
| GET | `/api/admin/payouts` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getPayoutRequests | 149 |
| PATCH | `/api/admin/payouts/:id/approve` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.approve | 150 |
| PATCH | `/api/admin/payouts/:id/mark-paid` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.paid | 151 |
| PATCH | `/api/admin/payouts/:id/reject` | admin | authJwt → requireAdmin → adminAuditLog | AdminAccountController.reject | 152 |
| GET | `/api/admin/interview-metrics` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getInterviewMetrics | 155 |
| GET | `/api/admin/analytics/user-behavior` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getPlatformBehavior | 156 |
| GET | `/api/admin/analytics/users/:id/journey` | admin | authJwt → requireAdmin → adminAuditLog | AdminController.getUserJourney | 157 |
| GET | `/api/admin/analytics/revenue` | admin | authJwt → requireAdmin → adminAuditLog | (inline) | 159 |
| GET | `/api/admin/companies` | admin | authJwt → requireAdmin → adminAuditLog | AdminCompanyController.list | 166 |
| POST | `/api/admin/companies` | admin | authJwt → requireAdmin → adminAuditLog | AdminCompanyController.create | 167 |
| GET | `/api/admin/companies/:id` | admin | authJwt → requireAdmin → adminAuditLog | AdminCompanyController.getById | 168 |
| PATCH | `/api/admin/companies/:id` | admin | authJwt → requireAdmin → adminAuditLog | AdminCompanyController.update | 169 |
| PATCH | `/api/admin/companies/:id/status` | admin | authJwt → requireAdmin → adminAuditLog | AdminCompanyController.toggleStatus | 170 |
| POST | `/api/admin/companies/:id/invites` | admin | authJwt → requireAdmin → adminAuditLog | AdminCompanyController.inviteModerator | 171 |
| GET | `/api/admin/companies/:id/invites` | admin | authJwt → requireAdmin → adminAuditLog | AdminCompanyController.listInvites | 172 |
| POST | `/api/admin/companies/:id/invites/:inviteId/revoke` | admin | authJwt → requireAdmin → adminAuditLog | AdminCompanyController.revokeInvite | 173 |

### `/api/moderator` — `backend/src/routes/moderator.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/moderator/content/stats` | moderator | authJwt → requireModerator → moderatorAuditLog | AdminController.getContentStats | 27 |
| GET | `/api/moderator/courses/pending` | moderator | authJwt → requireModerator → moderatorAuditLog | AdminController.getPendingCourses | 30 |
| GET | `/api/moderator/courses/published` | moderator | authJwt → requireModerator → moderatorAuditLog | AdminController.getPublishedCourses | 31 |
| PATCH | `/api/moderator/courses/:id/approve` | moderator | authJwt → requireModerator → moderatorAuditLog | AdminController.approveCourse | 32 |
| PATCH | `/api/moderator/courses/:id/reject` | moderator | authJwt → requireModerator → moderatorAuditLog | AdminController.rejectCourse | 33 |
| PATCH | `/api/moderator/courses/:id/archive` | moderator | authJwt → requireModerator → moderatorAuditLog | AdminController.archiveCourse | 34 |
| GET | `/api/moderator/questions` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.listQuestions | 38 |
| POST | `/api/moderator/questions/bulk` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.bulkQuestions | 39 |
| POST | `/api/moderator/questions` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.createQuestion | 40 |
| GET | `/api/moderator/questions/:id` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.getQuestion | 41 |
| PATCH | `/api/moderator/questions/:id` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.editQuestion | 42 |
| PATCH | `/api/moderator/questions/:id/approve` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.approveQuestion | 43 |
| PATCH | `/api/moderator/questions/:id/deprecate` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.deprecateQuestion | 44 |
| GET | `/api/moderator/queue` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.listQueue | 47 |
| GET | `/api/moderator/queue/:id` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.getQueueItem | 48 |
| PATCH | `/api/moderator/queue/:id/claim` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.claimQueueItem | 49 |
| PATCH | `/api/moderator/queue/:id/resolve` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.resolveQueueItem | 50 |
| GET | `/api/moderator/jobs` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.listJobs | 55 |
| PATCH | `/api/moderator/jobs/:id/visibility` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.setJobVisibility | 56 |
| GET | `/api/moderator/quality/stats` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.qualityStats | 59 |
| GET | `/api/moderator/ai-improvements` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.listAiImprovements | 62 |
| GET | `/api/moderator/ai-improvements/:id` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.getAiImprovement | 63 |
| PATCH | `/api/moderator/ai-improvements/:id` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.reviewAiImprovement | 64 |
| POST | `/api/moderator/ai-improvements/:id/backtest` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorController.backtestAiImprovement | 65 |
| GET | `/api/moderator/company-questions` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorCompanyQuestionController.list | 69 |
| POST | `/api/moderator/company-questions/bulk` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorCompanyQuestionController.bulk | 70 |
| POST | `/api/moderator/company-questions/:id/approve` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorCompanyQuestionController.approve | 71 |
| POST | `/api/moderator/company-questions/:id/reject` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorCompanyQuestionController.reject | 72 |
| GET | `/api/moderator/rubrics` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorRubricController.list | 74 |
| GET | `/api/moderator/rubrics/:id` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorRubricController.getById | 75 |
| POST | `/api/moderator/rubrics/:id/approve` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorRubricController.approve | 76 |
| POST | `/api/moderator/rubrics/:id/reject` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorRubricController.reject | 77 |
| POST | `/api/moderator/rubrics/:id/ai-review` | moderator | authJwt → requireModerator → moderatorAuditLog | ModeratorRubricController.aiReview | 78 |

### `/api/company` — `backend/src/routes/company.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/company/profile` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.getProfile | 27 |
| GET | `/api/company/dashboard` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.getDashboardStats | 28 |
| GET | `/api/company/questions` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.listQuestions | 31 |
| POST | `/api/company/questions` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.createQuestion | 32 |
| POST | `/api/company/questions/generate` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog → companyQuestionGenLimiter | CompanyWorkspaceController.generateQuestions | 33 |
| POST | `/api/company/questions/upload` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.uploadQuestions | 34 |
| POST | `/api/company/questions/batch-approve` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.batchApproveQuestions | 35 |
| POST | `/api/company/questions/batch-reject` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.batchRejectQuestions | 36 |
| PATCH | `/api/company/questions/:id` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.editQuestion | 37 |
| POST | `/api/company/questions/:id/approve` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.approveQuestion | 38 |
| POST | `/api/company/questions/:id/reject` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.rejectQuestion | 39 |
| GET | `/api/company/rubrics` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.listRubrics | 42 |
| POST | `/api/company/rubrics` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.createRubric | 43 |
| GET | `/api/company/rubrics/:id` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.getRubricById | 44 |
| PATCH | `/api/company/rubrics/:id` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.updateRubric | 45 |
| POST | `/api/company/rubrics/:id/submit` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyWorkspaceController.submitRubric | 46 |
| GET | `/api/company/jobs` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyJobsController.list | 49 |
| POST | `/api/company/jobs` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyJobsController.create | 50 |
| GET | `/api/company/jobs/:id` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyJobsController.get | 51 |
| PATCH | `/api/company/jobs/:id` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyJobsController.update | 52 |
| PATCH | `/api/company/jobs/:id/status` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | CompanyJobsController.changeStatus | 53 |
| GET | `/api/company/jobs/:id/practice-program` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 56 |
| PUT | `/api/company/jobs/:id/practice-program` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 59 |
| POST | `/api/company/jobs/:id/practice-program/copy` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 62 |
| GET | `/api/company/practices` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 67 |
| GET | `/api/company/practices/:id` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 71 |
| PATCH | `/api/company/practices/:id/rounds/:rid/outcome` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 74 |
| POST | `/api/company/practices/:id/rounds/:rid/no-show` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 77 |
| GET | `/api/company/practice-finance` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 82 |
| PUT | `/api/company/practice-finance/payout-account` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 85 |
| POST | `/api/company/practice-finance/payouts` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 88 |
| GET | `/api/company/practices/:id/rounds/:rid/meeting` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 93 |
| POST | `/api/company/practices/:id/rounds/:rid/guest-link` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 98 |
| GET | `/api/company/applications` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 103 |
| GET | `/api/company/applications/:id` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 107 |
| PATCH | `/api/company/applications/:id/status` | đăng nhập | authJwt → requireCompanyModerator → companyModeratorAuditLog | (inline) | 110 |

### `/api/company-invites` — `backend/src/routes/companyInvites.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/company-invites/verify/:token` | public |  | CompanyInviteController.verify | 8 |
| POST | `/api/company-invites/accept` | public |  | CompanyInviteController.accept | 11 |

### `/api/jobs` — `backend/src/routes/jobs.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/jobs` | public |  | (inline) | 22 |
| GET | `/api/jobs/recent` | customer | authJwt → requireRole("customer") | (inline) | 28 |
| GET | `/api/jobs/:id` | tùy chọn | optionalAuth | (inline) | 32 |
| GET | `/api/jobs/:id/gap` | customer | authJwt → requireRole("customer") | (inline) | 44 |
| POST | `/api/jobs/:id/practice` | customer | authJwt → requireRole("customer") → requireVerifiedEmail() | (inline) | 52 |
| POST | `/api/jobs/:id/apply` | customer | authJwt → requireRole("customer") | (inline) | 57 |

### `/api/applications` — `backend/src/routes/applications.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/applications/me` | customer | authJwt → requireRole("customer") | (inline) | 15 |
| PATCH | `/api/applications/:id/withdraw` | customer | authJwt → requireRole("customer") | (inline) | 19 |

### `/api/recommendations` — `backend/src/routes/recommendations.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/recommendations/me` | customer | authJwt → requireRole("customer") | (inline) | 15 |

### `/api/role-categories` — `backend/src/routes/roleCategories.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/role-categories` | public |  | (inline) | 10 |

### `/api/profile` — `backend/src/routes/profile.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/profile/me` | đăng nhập | authJwt | CandidateProfileController.getProfile | 14 |
| PATCH | `/api/profile/me` | đăng nhập | authJwt | CandidateProfileController.updateProfile | 15 |
| GET | `/api/profile/me/competencies` | đăng nhập | authJwt | CandidateProfileController.getCompetencies | 18 |
| GET | `/api/profile/me/company-metrics` | customer | authJwt → requireRole("customer") | (inline) | 22 |
| GET | `/api/profile/me/company-metrics/:companyId` | customer | authJwt → requireRole("customer") | (inline) | 25 |

### `/api/cvs` — `backend/src/routes/cvs.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/cvs` | đăng nhập | authJwt | CVDocumentController.listCvs | 19 |
| POST | `/api/cvs` | đăng nhập | authJwt → upload.single("file") | CVDocumentController.createCv | 20 |
| GET | `/api/cvs/:id` | đăng nhập | authJwt | CVDocumentController.getCv | 25 |
| PATCH | `/api/cvs/:id` | đăng nhập | authJwt | CVDocumentController.updateCv | 26 |
| POST | `/api/cvs/:id/duplicate` | đăng nhập | authJwt | CVDocumentController.duplicateCv | 27 |
| POST | `/api/cvs/:id/set-default` | đăng nhập | authJwt | CVDocumentController.setDefaultCv | 28 |
| PATCH | `/api/cvs/:id/default` | đăng nhập | authJwt | CVDocumentController.setDefaultCv | 29 |
| DELETE | `/api/cvs/:id` | đăng nhập | authJwt | CVDocumentController.deleteCv | 30 |
| POST | `/api/cvs/:id/export-pdf` | đăng nhập | authJwt | CVDocumentController.exportPdf | 33 |
| GET | `/api/cvs/:id/export-pdf` | đăng nhập | authJwt | CVDocumentController.exportPdf | 34 |
| POST | `/api/cvs/:id/extract-content` | đăng nhập | authJwt → cvAnalyzeLimiter | CVDocumentController.extractContent | 37 |

### `/api/enrollments` — `backend/src/routes/enrollments.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/enrollments/my` | đăng nhập | authJwt | EnrollmentController.getMyEnrollments | 11 |
| PATCH | `/api/enrollments/:id/submit-transfer` | đăng nhập | authJwt | EnrollmentController.submitTransfer | 12 |
| GET | `/api/enrollments/:id/certificate` | đăng nhập | authJwt | EnrollmentController.getCertificate | 13 |
| PATCH | `/api/enrollments/:id/progress` | đăng nhập | authJwt | EnrollmentController.updateProgress | 14 |
| GET | `/api/enrollments/:id/invoice` | đăng nhập | authJwt → authJwt | invoiceHandler("course") | 16 |

### `/api/cv` — `backend/src/routes/cv.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/cv/quota` | đăng nhập | authJwt | CVController.getQuota | 7 |
| POST | `/api/cv/analyses` | đăng nhập | authJwt | CVController.createAnalysis | 8 |
| GET | `/api/cv/analyses` | đăng nhập | authJwt | CVController.list | 9 |
| GET | `/api/cv/analyses/:id` | đăng nhập | authJwt | CVController.getAnalysis | 10 |
| DELETE | `/api/cv/analyses/:id` | đăng nhập | authJwt | CVController.deleteAnalysis | 11 |
| PATCH | `/api/cv/analyses/:id/feedback` | đăng nhập | authJwt | CVController.submitFeedback | 12 |

### `/api/cv` — `backend/src/routes/cvMatch.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| POST | `/api/cv/analyze` | đăng nhập | authJwt → cvAnalyzeLimiter → requireCvAnalysisQuota → upload.fields([{ name: "resume", maxCount: 1 }, { name: "… | (inline) | 133 |
| POST | `/api/cv/analyze/full` | đăng nhập | authJwt → cvAnalyzeLimiter → requireCvAnalysisQuota → upload.fields([{ name: "resume", maxCount: 1 }, { name: "… | (inline) | 148 |
| POST | `/api/cv/analyze/suggestions` | đăng nhập | authJwt → cvAnalyzeLimiter → requireCvAnalysisQuota → upload.fields([{ name: "resume", maxCount: 1 }, { name: "… | (inline) | 163 |
| POST | `/api/cv/analyze/field` | đăng nhập | authJwt → cvAnalyzeLimiter → requireCvAnalysisQuota → upload.fields([{ name: "resume", maxCount: 1 }]) | (inline) | 178 |
| POST | `/api/cv/best-fit` | đăng nhập | authJwt → cvAnalyzeLimiter → requireCvAnalysisQuota | (inline) | 194 |

### `/api/interviews` — `backend/src/routes/interviews.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/interviews/baseline-questions` | public |  | InterviewsController.getBaselineQuestions | 14 |
| POST | `/api/interviews/sessions` | đăng nhập | authJwt | InterviewsController.createSession | 17 |
| PATCH | `/api/interviews/sessions/:id` | đăng nhập | authJwt | InterviewsController.updateAnswer | 18 |
| POST | `/api/interviews/sessions/:id/complete` | đăng nhập | authJwt | InterviewsController.completeSession | 19 |
| POST | `/api/interviews/sessions/:id/evaluate` | đăng nhập | authJwt | InterviewsController.evaluateSession | 20 |
| GET | `/api/interviews/sessions` | đăng nhập | authJwt | InterviewsController.list | 21 |
| GET | `/api/interviews/sessions/:id` | đăng nhập | authJwt | InterviewsController.getById | 22 |
| POST | `/api/interviews/sessions/:id/analyze-face` | đăng nhập | authJwt → analyzeFaceLimiter → validateFaceImage | InterviewsController.analyzeFace | 33 |
| POST | `/api/interviews/generate-questions` | đăng nhập | authJwt → injectionRateLimit | InterviewsController.generateQuestions | 43 |
| POST | `/api/interviews/sessions/:id/generate-followup-questions` | đăng nhập | authJwt → injectionRateLimit | InterviewsController.generateFollowUpQuestions | 51 |
| POST | `/api/interviews/extract-cv-text` | đăng nhập | authJwt → upload.single("file") | InterviewsController.extractCvText | 57 |

### `/api/upload` — `backend/src/routes/upload.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| POST | `/api/upload/sign-video` | mentor | authJwt → requireMentor | UploadController.signCourseVideoUpload | 33 |
| POST | `/api/upload/avatar` | đăng nhập | authJwt → handleMulterError(upload.single("file")) | UploadController.uploadAvatar | 35 |
| POST | `/api/upload/cv` | đăng nhập | authJwt → handleMulterError(upload.single("file")) | UploadController.uploadCV | 36 |
| POST | `/api/upload/jd` | đăng nhập | authJwt → handleMulterError(upload.single("file")) | UploadController.uploadJD | 37 |
| POST | `/api/upload/course-thumbnail` | mentor | authJwt → requireMentor → handleMulterError(upload.single("file")) | UploadController.uploadCourseThumbnail | 38 |
| POST | `/api/upload/course-video` | mentor | authJwt → requireMentor → handleMulterError(upload.single("file")) | UploadController.uploadCourseVideo | 39 |
| POST | `/api/upload/meeting-checkin` | mentor | authJwt → requireMentor → handleMulterError(upload.single("file")) | UploadController.uploadMeetingCheckIn | 40 |

### `/api/mock` — `backend/src/routes/mockCourses.js` (chỉ khi NODE_ENV ≠ production)

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/mock/courses` | public |  | MockCoursesController.listCourses | 6 |
| GET | `/api/mock/courses/:id` | public |  | MockCoursesController.getCourseById | 7 |
| GET | `/api/mock/courses/:id/lessons/:lessonId` | public |  | MockCoursesController.getLessonContent | 8 |
| POST | `/api/mock/courses/:id/enroll` | public |  | MockCoursesController.enrollCourse | 9 |
| GET | `/api/mock/enrollments/my` | public |  | MockCoursesController.getMyEnrollments | 11 |
| PATCH | `/api/mock/enrollments/:id/progress` | public |  | MockCoursesController.updateProgress | 12 |
| GET | `/api/mock/enrollments/:id/certificate` | public |  | MockCoursesController.getCertificate | 13 |

### `/api/ai` — `backend/src/routes/aiProviders.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/ai/config` | public |  | AIProvidersController.getConfig | 16 |
| POST | `/api/ai/transcribe` | đăng nhập | authJwt → upload.single("audio") | AIProvidersController.transcribe | 19 |
| POST | `/api/ai/tts` | đăng nhập | authJwt | AIProvidersController.tts | 27 |
| GET | `/api/ai/tts/voices` | đăng nhập | authJwt | AIProvidersController.listVoices | 28 |
| POST | `/api/ai/emotion` | đăng nhập | authJwt → upload.single("audio") | AIProvidersController.analyzeEmotion | 31 |
| GET | `/api/ai/avatar/presenters` | đăng nhập | authJwt | AIProvidersController.listPresenters | 39 |
| GET | `/api/ai/avatar/usage` | đăng nhập | authJwt | AIProvidersController.getAvatarUsage | 40 |
| POST | `/api/ai/interview/pregenerate` | đăng nhập | authJwt | AIProvidersController.pregenerateSync | 44 |
| POST | `/api/ai/interview/pregen-baseline` | public | baselineTrialLimiter | AIProvidersController.pregenerateBaseline | 51 |
| POST | `/api/ai/interview/pregen/start` | đăng nhập | authJwt | AIProvidersController.startPregenJob | 58 |
| GET | `/api/ai/interview/pregen/:jobId` | đăng nhập | authJwt | AIProvidersController.getPregenStatus | 63 |
| POST | `/api/ai/did/streams` | đăng nhập | authJwt | didProxyHandler | 73 |
| POST | `/api/ai/did/streams/:id/sdp` | đăng nhập | authJwt | didProxyHandler | 74 |
| POST | `/api/ai/did/streams/:id/ice` | đăng nhập | authJwt | didProxyHandler | 75 |
| POST | `/api/ai/did/streams/:id` | đăng nhập | authJwt | didProxyHandler | 76 |
| DELETE | `/api/ai/did/streams/:id` | đăng nhập | authJwt | didProxyHandler | 77 |

### `/api/analytics` — `backend/src/routes/analytics.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| POST | `/api/analytics/events` | đăng nhập | authJwt → analyticsEventsLimiter | AnalyticsController.recordEvents | 10 |

### `/api/public` — `backend/src/routes/public.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/public/home-data` | public |  | PublicController.getHomeData | 7 |
| GET | `/api/public/seed` | public |  | PublicController.seedDemo | 8 |

### `/api/coupons` — `backend/src/routes/coupons.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| POST | `/api/coupons/validate` | đăng nhập | authJwt | CouponsController.validate | 8 |

### `/api/cart` — `backend/src/routes/cart.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/cart` | đăng nhập | authJwt | (inline) | 10 |
| POST | `/api/cart/items` | đăng nhập | authJwt | (inline) | 11 |
| DELETE | `/api/cart/items/:courseId` | đăng nhập | authJwt | (inline) | 12 |
| POST | `/api/cart/checkout` | đăng nhập | authJwt → requireVerifiedEmail() | (inline) | 13 |
| GET | `/api/cart/orders/:id` | đăng nhập | authJwt | (inline) | 14 |
| DELETE | `/api/cart/orders/:id` | đăng nhập | authJwt | (inline) | 15 |
| GET | `/api/cart/orders/:id/invoice` | đăng nhập | authJwt → authJwt | invoiceHandler("cart") | 20 |

### `/api/competencies` — `backend/src/routes/competencies.js`

| Method | Path | Quyền | Middleware | Handler | Dòng |
|:--|:--|:--|:--|:--|--:|
| GET | `/api/competencies` | ...COMPETENCY_READER_ROLES | authJwt → requireRole(...COMPETENCY_READER_ROLES) | CompetenciesController.getFramework | 20 |

## 3. Route frontend

Nguồn `frontend/src/app/routes.js` · router: `createBrowserRouter` · 140 route.

**Loader riêng** chạy cho chính route; **guard kế thừa** là loader của các route cha (chạy trước, chặn cả nhánh con). Redirect = các `redirect(...)` trong loader của route đó.

| Path | Component | Loader riêng | Guard kế thừa | Redirect | Dòng |
|:--|:--|:--|:--|:--|--:|
| `/` | AppLayout |  |  |  | 137 |
| `/ (index)` | Home | roleHomeLoader |  |  | 141 |
| `/mentors` | Mentors |  |  |  | 142 |
| `/mentors/:id` | MentorProfile |  |  |  | 143 |
| `/courses` | Courses |  |  |  | 144 |
| `/jobs` | Jobs |  |  |  | 145 |
| `/jobs/:id` | JobDetail |  |  |  | 146 |
| `/courses/:id` | CourseDetail |  |  |  | 147 |
| `/pricing` | Pricing |  |  |  | 148 |
| `/about` | About |  |  |  | 149 |
| `/achievements` |  | (inline) |  | / | 150 |
| `/achievements/:id` |  | (inline) |  | / | 151 |
| `/blog` | Blog |  |  |  | 152 |
| `/terms` | Terms |  |  |  | 153 |
| `/privacy` | Privacy |  |  |  | 154 |
| `/cv-analysis` | CVAnalysisHub |  |  |  | 155 |
| `/cv-analysis/jd/history` | CVAnalysisHistoryHub |  |  |  | 156 |
| `/cv-analysis/jd/result/:analysisId` | CVAnalysisResult |  |  |  | 157 |
| `/cv-analysis/jd/result` | CVAnalysisResult |  |  |  | 158 |
| `/cv-analysis/jd` | CVAnalysis |  |  |  | 159 |
| `/cv-analysis/field/history` | CVAnalysisHistoryHub |  |  |  | 160 |
| `/cv-analysis/field/result/:analysisId` | CVAnalysisResult |  |  |  | 161 |
| `/cv-analysis/field/result` | CVAnalysisResult |  |  |  | 162 |
| `/cv-analysis/field` | CVAnalysis |  |  |  | 163 |
| `/cv-analysis/history` | CVAnalysisHistoryHub |  |  |  | 164 |
| `/interview` | Interview |  |  |  | 165 |
| `/interview/gender` | AIGenderSelection | requireCustomerAuthLoader |  |  | 166 |
| `/interview/room` | InterviewRoom | requireCustomerAuthLoader |  |  | 167 |
| `/interview/feedback` | InterviewFeedback | requireCustomerAuthLoader |  |  | 168 |
| `/interview/trial` | InterviewTrial | requireCustomerAuthLoader |  |  | 169 |
| `/interview/trial/done` | InterviewTrialDone | requireCustomerAuthLoader |  |  | 170 |
| `/ (layout, không path)` | ProtectedOutlet | requireAuthLoader |  |  | 171 |
| `/dashboard` | Dashboard | (inline) | requireAuthLoader | /admin, /mentor/dashboard, /company | 175 |
| `/my-bookings` | MyBookings |  | requireAuthLoader |  | 186 |
| `/mentor-requests` | MentorshipRequests | requireCustomerAuthLoader | requireAuthLoader |  | 187 |
| `/mentor-requests/:requestId` | MentorshipRequests | requireCustomerAuthLoader | requireAuthLoader |  | 188 |
| `/learning-paths` | LearningPaths | requireCustomerAuthLoader | requireAuthLoader |  | 190 |
| `/learning-paths/:id` | LearningPathDetail | requireCustomerAuthLoader | requireAuthLoader |  | 192 |
| `/cvs` | CvVault | requireCustomerAuthLoader | requireAuthLoader |  | 194 |
| `/my-applications` | MyApplications | requireCustomerAuthLoader | requireAuthLoader |  | 195 |
| `/company-practices` | MyPractices | requireCustomerAuthLoader | requireAuthLoader |  | 197 |
| `/company-practices/:id` | PracticeDetail | requireCustomerAuthLoader | requireAuthLoader |  | 198 |
| `/cv-analysis/best-fit` | CvBestFit | requireCustomerAuthLoader | requireAuthLoader |  | 199 |
| `/cvs/:id/edit` | CvEditor | requireCustomerAuthLoader | requireAuthLoader |  | 200 |
| `/my-courses` | MyCourses |  | requireAuthLoader |  | 201 |
| `/payment-history` | PaymentHistory | requireAuthLoader | requireAuthLoader |  | 202 |
| `/cart` | Cart | requireCustomerAuthLoader | requireAuthLoader |  | 203 |
| `/booking/:id` | Booking |  | requireAuthLoader |  | 204 |
| `/booking` | Booking |  | requireAuthLoader |  | 205 |
| `/session/:id` | SessionDetail |  | requireAuthLoader |  | 206 |
| `/review/:sessionId` | MentorReview |  | requireAuthLoader |  | 207 |
| `/profile` | Profile |  | requireAuthLoader |  | 208 |
| `/settings` | Settings |  | requireAuthLoader |  | 209 |
| `/mentor` | MentorArea |  | requireAuthLoader |  | 210 |
| `/mentor/dashboard` | MentorDashboard |  | requireAuthLoader |  | 214 |
| `/mentor/schedule` | MentorSchedule |  | requireAuthLoader |  | 215 |
| `/mentor/requests` | MentorshipRequests |  | requireAuthLoader |  | 216 |
| `/mentor/requests/:requestId` | MentorshipRequests |  | requireAuthLoader |  | 217 |
| `/mentor/learning-paths` | MentorLearningPaths |  | requireAuthLoader |  | 219 |
| `/mentor/learning-paths/new` | MentorLearningPathEditor |  | requireAuthLoader |  | 220 |
| `/mentor/learning-paths/:pathId/edit` | MentorLearningPathEditor |  | requireAuthLoader |  | 221 |
| `/mentor/learning-paths/:pathId` |  | (inline) | requireAuthLoader | /mentor/learning-paths/${params.pathId}/edit | 222 |
| `/mentor/finance` | MentorFinance |  | requireAuthLoader |  | 223 |
| `/mentor/analytics` | MentorAnalytics |  | requireAuthLoader |  | 224 |
| `/mentor/reviews` | MentorReviews |  | requireAuthLoader |  | 225 |
| `/mentor/meeting-detail/:sessionId` | MentorMeetingDetail |  | requireAuthLoader |  | 226 |
| `/mentor/courses` | MentorCourseManagement |  | requireAuthLoader |  | 227 |
| `/mentor/courses/:id/edit` | MentorCourseEdit |  | requireAuthLoader |  | 228 |
| `/mentor/meeting/:sessionId` |  | (inline) | requireAuthLoader | /meeting/${params.sessionId} | 229 |
| `/mentor/session-feedback/:sessionId` | MentorSessionFeedback |  | requireAuthLoader |  | 232 |
| `/login` | Login |  |  |  | 237 |
| `/register` | Register |  |  |  | 238 |
| `/forgot-password` | ForgotPassword |  |  |  | 239 |
| `/reset-password` | ResetPassword |  |  |  | 240 |
| `/verify-email` | VerifyEmail |  |  |  | 241 |
| `/checkout` | Checkout | requireCustomerAuthLoader |  |  | 242 |
| `/payment-return` | PaymentReturn |  |  |  | 243 |
| `/payment-success` | SuccessPage |  |  |  | 244 |
| `/payment-failure` | FailurePage |  |  |  | 245 |
| `/avatar-demo` | AvatarDemo |  |  |  | 246 |
| `/courses/:id/learn` | CourseLearning | requireAuthLoader |  |  | 247 |
| `/meeting/:sessionId` | MeetingRoom | requireAuthLoader |  |  | 248 |
| `/practice-meeting/guest` | PracticeMeetingGuest |  |  |  | 250 |
| `/practice-meeting/:practiceId/:roundId` | PracticeMeetingCandidate | requireCustomerAuthLoader |  |  | 251 |
| `/company/practices/:practiceId/rounds/:roundId/meeting` | PracticeMeetingCompany | companyLoader |  |  | 252 |
| `/admin` | AdminLayout | adminLoader |  |  | 253 |
| `/admin (index)` | AdminDashboard |  | adminLoader |  | 258 |
| `/admin/analytics` | AdminAnalytics |  | adminLoader |  | 259 |
| `/admin/users` | AdminUsers |  | adminLoader |  | 260 |
| `/admin/users/:id` | AdminUserDetail |  | adminLoader |  | 261 |
| `/admin/companies` | AdminCompanies |  | adminLoader |  | 262 |
| `/admin/companies/:id` | AdminCompanies |  | adminLoader |  | 263 |
| `/admin/mentors/pending` | AdminMentorsPending |  | adminLoader |  | 264 |
| `/admin/mentors/:id` | AdminMentorDetail |  | adminLoader |  | 265 |
| `/admin/mentors` | AdminMentors |  | adminLoader |  | 266 |
| `/admin/finance` | AdminFinance |  | adminLoader |  | 267 |
| `/admin/transactions` | AdminTransactions |  | adminLoader |  | 268 |
| `/admin/finance/operations` | AdminFinanceOperations |  | adminLoader |  | 269 |
| `/admin/audit-log` | AdminAuditLog |  | adminLoader |  | 270 |
| `/admin/payouts` | AdminPayouts |  | adminLoader |  | 271 |
| `/admin/bookings` | AdminBookings |  | adminLoader |  | 272 |
| `/admin/bookings/check-ins` | AdminBookingCheckIns |  | adminLoader |  | 273 |
| `/admin/bookings/:id` | AdminBookingDetail |  | adminLoader |  | 274 |
| `/admin/course-payments` | AdminCoursePayments |  | adminLoader |  | 275 |
| `/admin/subscription-payments` | AdminSubscriptionPayments |  | adminLoader |  | 276 |
| `/admin/learning-path-payments` | AdminLearningPathPayments |  | adminLoader |  | 277 |
| `/admin/company-practices` | AdminCompanyPractices |  | adminLoader |  | 279 |
| `/admin/content/questions` | AdminContentQuestions |  | adminLoader |  | 280 |
| `/admin/content/videos` |  | (inline) | adminLoader | /moderator/courses?view=incomplete | 282 |
| `/admin/content/courses` |  | (inline) | adminLoader | /moderator/courses | 286 |
| `/admin/settings` | AdminSystemSettings |  | adminLoader |  | 287 |
| `/admin/reviews` | AdminReviews |  | adminLoader |  | 288 |
| `/admin/support` | AdminSupport |  | adminLoader |  | 289 |
| `/admin/achievements` |  | (inline) | adminLoader | /admin | 290 |
| `/admin/interview-metrics` |  | (inline) | adminLoader | /admin/content/questions | 291 |
| `/moderator` | ModeratorLayout | moderatorLoader |  |  | 294 |
| `/moderator (index)` |  | (inline) | moderatorLoader | /moderator/queue | 299 |
| `/moderator/courses` | AdminContentCourses |  | moderatorLoader |  | 300 |
| `/moderator/questions` | ModeratorQuestions |  | moderatorLoader |  | 301 |
| `/moderator/company-questions` | ModeratorCompanyQuestions |  | moderatorLoader |  | 302 |
| `/moderator/job-reports` | ModeratorJobReports |  | moderatorLoader |  | 303 |
| `/moderator/rubrics` | ModeratorRubrics |  | moderatorLoader |  | 304 |
| `/moderator/queue` | ModeratorQueue |  | moderatorLoader |  | 305 |
| `/moderator/queue/:id` | ModeratorQueueItem |  | moderatorLoader |  | 306 |
| `/moderator/quality` | ModeratorQuality |  | moderatorLoader |  | 307 |
| `/moderator/ai-improvements` | ModeratorAiImprovements |  | moderatorLoader |  | 308 |
| `/company-invite/:token` | CompanyInviteAccept |  |  |  | 311 |
| `/company` | CompanyLayout | companyLoader |  |  | 312 |
| `/company (index)` |  | (inline) | companyLoader | /company/overview | 317 |
| `/company/overview` | CompanyDashboard |  | companyLoader |  | 318 |
| `/company/questions` | CompanyQuestions |  | companyLoader |  | 319 |
| `/company/rubrics` | CompanyRubrics |  | companyLoader |  | 320 |
| `/company/jobs` | CompanyJobs |  | companyLoader |  | 321 |
| `/company/jobs/:id/practice` | CompanyPracticeProgram |  | companyLoader |  | 323 |
| `/company/practices` | CompanyPractices |  | companyLoader |  | 324 |
| `/company/practices/:id` | CompanyPracticeDetail |  | companyLoader |  | 325 |
| `/company/practice-finance` | CompanyPracticeFinance |  | companyLoader |  | 326 |
| `/company/applications` | CompanyApplications |  | companyLoader |  | 327 |
| `/company/applications/:id` | CompanyApplicationDetail |  | companyLoader |  | 328 |
| `/*` |  | (inline) |  | / | 331 |

## 4. Biến môi trường

### Backend (`process.env`) — 117 biến

| Biến | Dùng ở |
|:--|:--|
| `ADMIN_INVITE_CODE` | `backend/src/services/authService.js` |
| `AI_IMPROVEMENT_MIN_EVIDENCE` | `backend/src/services/aiImprovementMinerService.js` |
| `ANTHROPIC_API_KEY` | `backend/src/controllers/aiProvidersController.js`, `backend/src/services/interviewQuestionService.js`, `backend/src/test_helpers/llmPromptCapture.js` |
| `ANTHROPIC_EVAL_MODEL` | `backend/src/services/interviewQuestionService.js` |
| `ANTHROPIC_PRESCREEN_MODEL` | `backend/src/services/interviewQuestionService.js` |
| `ANTHROPIC_QGEN_MODEL` | `backend/src/services/interviewQuestionService.js` |
| `ASSEMBLYAI_API_KEY` | `backend/src/services/sttService.js` |
| `AUTH_STRICT_SESSION_FINGERPRINT` | `backend/src/controllers/adminController.js`, `backend/src/utils/securityGuards.js` |
| `AVATAR_PIPELINE_VERSION` | `backend/src/services/avatarService.js` |
| `AVATAR_PROVIDER` | `backend/src/services/avatarProviders/index.js` |
| `BACKEND_URL` | `backend/src/scripts/fixBrokenThumbnails.js`, `backend/src/utils/publicBaseUrl.js`, `backend/src/utils/resolveStoredUploadUrl.js` |
| `BOOKING_PLATFORM_FEE_RATE` | `backend/src/services/mentorCommissionService.js`, `backend/src/services/revenueAnalyticsService.js` |
| `BOOKING_PLATFORM_FEE_RATE_EARLY_MENTOR` | `backend/src/services/mentorCommissionService.js` |
| `BOOKING_VAT_RATE` | `backend/src/services/bookingsService.js` |
| `CLOUDINARY_API_KEY` | `backend/src/controllers/uploadController.js`, `backend/src/utils/cloudinaryUpload.js` |
| `CLOUDINARY_API_SECRET` | `backend/src/utils/cloudinaryUpload.js` |
| `CLOUDINARY_CLOUD_NAME` | `backend/src/controllers/uploadController.js`, `backend/src/services/mentorshipDocumentsService.js`, `backend/src/utils/cloudinaryUpload.js` |
| `CONFIRM_RESET` | `backend/src/scripts/resetPreLaunchData.js` |
| `CORS_ORIGIN` | `backend/src/app.js`, `backend/src/server.js`, `backend/src/services/authService.js` |
| `COUPON_APPLICABLE_TO` | `backend/src/scripts/seedCoupon.js` |
| `COUPON_CODE` | `backend/src/scripts/seedCoupon.js` |
| `COUPON_DISCOUNT_TYPE` | `backend/src/scripts/seedCoupon.js` |
| `COUPON_DISCOUNT_VALUE` | `backend/src/scripts/seedCoupon.js` |
| `COUPON_EXPIRES_AT` | `backend/src/scripts/seedCoupon.js` |
| `COURSE_PLATFORM_FEE_RATE` | `backend/src/services/mentorCommissionService.js`, `backend/src/services/mentorEarningsService.js`, `backend/src/services/revenueAnalyticsService.js` |
| `COURSE_PLATFORM_FEE_RATE_EARLY_MENTOR` | `backend/src/services/mentorCommissionService.js` |
| `CV_ANALYZER_URL` | `backend/src/controllers/adminController.js`, `backend/src/routes/cvMatch.js`, `backend/src/services/cvBestFitService.js` +3 |
| `D_ID_API_KEY` | `backend/src/controllers/aiProvidersController.js`, `backend/src/services/avatarProviders/didProvider.js` |
| `DID_COST_PER_VIDEO_USD` | `backend/src/services/costCalculator.js` |
| `DRY_RUN` | `backend/src/scripts/markGoogleEmailsVerified.js`, `backend/src/scripts/migrateEnterpriseRole.js`, `backend/src/scripts/migrateLearningPathShrmKeys.js` +3 |
| `E2E_API_URL` | `backend/src/scripts/runAudit.js` |
| `EARLY_MENTOR_DURATION_YEARS` | `backend/src/services/mentorCommissionService.js` |
| `EARLY_MENTOR_LIMIT` | `backend/src/services/mentorCommissionService.js` |
| `ELEVENLABS_API_BASE` | `backend/src/services/avatarProviders/elevenLabsVideoProvider.js` |
| `ELEVENLABS_API_KEY` | `backend/src/services/avatarProviders/elevenLabsVideoProvider.js`, `backend/src/services/ttsService.js` |
| `ELEVENLABS_COST_PER_1K_CHARS_USD` | `backend/src/services/costCalculator.js` |
| `ELEVENLABS_MODEL_ID` | `backend/src/services/ttsService.js` |
| `ELEVENLABS_VIDEO_MODEL` | `backend/src/scripts/trialElevenLabsVideo.js`, `backend/src/services/avatarProviders/elevenLabsVideoProvider.js` |
| `ELEVENLABS_VIDEO_POLL_MS` | `backend/src/services/avatarProviders/elevenLabsVideoProvider.js` |
| `ELEVENLABS_VIDEO_RESOLUTION` | `backend/src/scripts/trialElevenLabsVideo.js`, `backend/src/services/avatarProviders/elevenLabsVideoProvider.js` |
| `ELEVENLABS_VIDEO_TIMEOUT_MS` | `backend/src/services/avatarProviders/elevenLabsVideoProvider.js` |
| `ELEVENLABS_VOICE_ID` | `backend/src/services/ttsService.js` |
| `ELEVENLABS_VOICE_ID_FEMALE` | `backend/src/services/ttsService.js` |
| `ELEVENLABS_VOICE_ID_MALE` | `backend/src/services/ttsService.js` |
| `EMAIL_PASS` | `backend/src/services/emailService.js` |
| `EMAIL_USER` | `backend/src/services/emailService.js` |
| `EMOTION_PROVIDER` | `backend/src/services/emotionService.js` |
| `FRONTEND_URL` | `backend/src/controllers/adminCompanyController.js`, `backend/src/services/companyPracticeRoundsService.js`, `backend/src/services/emailService.js` +1 |
| `GOOGLE_CLIENT_ID` | `backend/src/services/authService.js` |
| `GOOGLE_VISION_API_KEY` | `backend/src/controllers/aiProvidersController.js`, `backend/src/controllers/interviewsController.js`, `backend/src/services/emotionService.js` |
| `HR_AVATAR_IMAGE_URL` | `backend/src/scripts/trialElevenLabsVideo.js`, `backend/src/services/avatarService.js` |
| `HR_AVATAR_MALE_URL` | `backend/src/scripts/trialElevenLabsVideo.js`, `backend/src/services/avatarService.js` |
| `HUME_API_KEY` | `backend/src/services/emotionService.js` |
| `HUME_SECRET_KEY` | `backend/src/services/emotionService.js` |
| `INVOICE_SELLER_ADDRESS` | `backend/src/services/invoiceService.js` |
| `INVOICE_SELLER_EMAIL` | `backend/src/services/invoiceService.js` |
| `INVOICE_SELLER_NAME` | `backend/src/services/invoiceService.js` |
| `INVOICE_SELLER_WEBSITE` | `backend/src/services/invoiceService.js` |
| `JAAS_API_KEY_ID` | `backend/src/scripts/verifyJaas.js`, `backend/src/services/jaasService.js` |
| `JAAS_APP_ID` | `backend/src/scripts/verifyJaas.js`, `backend/src/services/jaasService.js` |
| `JAAS_DOMAIN` | `backend/src/services/jaasService.js` |
| `JAAS_JWT_TTL_SEC` | `backend/src/services/jaasService.js` |
| `JAAS_PRIVATE_KEY` | `backend/src/scripts/verifyJaas.js`, `backend/src/services/jaasService.js` |
| `JAAS_PRIVATE_KEY_BASE64` | `backend/src/services/jaasService.js` |
| `JAAS_PRIVATE_KEY_PATH` | `backend/src/scripts/encodeJaasPrivateKey.js`, `backend/src/scripts/verifyJaas.js`, `backend/src/services/jaasService.js` |
| `JWT_ACCESS_EXPIRES_IN` | `backend/src/controllers/adminController.js`, `backend/src/services/authService.js` |
| `JWT_EXPIRES_IN` | `backend/src/controllers/adminController.js`, `backend/src/services/authService.js` |
| `JWT_SECRET` | `backend/src/middleware/authJwt.js`, `backend/src/middleware/optionalAuth.js`, `backend/src/server.js` +2 |
| `LANGFUSE_HOST` | `backend/src/services/langfuseService.js` |
| `LANGFUSE_PUBLIC_KEY` | `backend/src/controllers/aiProvidersController.js`, `backend/src/services/langfuseService.js` |
| `LANGFUSE_SECRET_KEY` | `backend/src/controllers/aiProvidersController.js`, `backend/src/services/langfuseService.js` |
| `LLM_API_KEY` | `backend/src/controllers/adminController.js`, `backend/src/services/interviewQuestionService.js` |
| `LLM_BASE_URL` | `backend/src/controllers/aiProvidersController.js`, `backend/src/services/interviewQuestionService.js` |
| `LLM_MODEL` | `backend/src/controllers/aiProvidersController.js`, `backend/src/services/interviewQuestionService.js` |
| `LLM_PRESCREEN_MODEL` | `backend/src/services/interviewQuestionService.js` |
| `LLM_PROVIDER` | `backend/src/controllers/aiProvidersController.js`, `backend/src/services/interviewQuestionService.js`, `backend/src/test_helpers/llmPromptCapture.js` |
| `LLM_REASONING_EFFORT` | `backend/src/services/interviewQuestionService.js` |
| `LOAD_TEST` | `backend/src/app.js`, `backend/src/middleware/rateLimiters.js` |
| `MAIL_FROM` | `backend/src/services/emailService.js` |
| `MAIL_HOST` | `backend/src/services/emailService.js` |
| `MAIL_PASS` | `backend/src/app.js`, `backend/src/services/emailService.js` |
| `MAIL_PORT` | `backend/src/services/emailService.js` |
| `MAIL_USER` | `backend/src/app.js`, `backend/src/services/emailService.js` |
| `MENTOR_EMAIL` | `backend/src/scripts/seedMentorCoursesUIDemo.js` |
| `MOCK_AI` | `backend/src/services/avatarService.js`, `backend/src/services/companyQuestionVideoService.js`, `backend/src/services/costLedgerService.js` +3 |
| `MOCK_AI_SERVICES` | `backend/src/app.js`, `backend/src/middleware/rateLimiters.js`, `backend/src/services/avatarService.js` +5 |
| `MONGO_ATLAS_HOST` | `backend/src/config/loadEnv.js` |
| `MONGO_ATLAS_PASSWORD` | `backend/src/config/loadEnv.js` |
| `MONGO_ATLAS_USER` | `backend/src/config/loadEnv.js` |
| `MONGO_URI` | `backend/src/config/loadEnv.js`, `backend/src/scripts/activatePromptVersion.js`, `backend/src/scripts/auditPastBookings.js` +40 |
| `MONGODB_URI` | `backend/src/scripts/seedDemoData.js`, `backend/src/scripts/seedStagingDemo.js` |
| `NODE_ENV` | `backend/src/app.js`, `backend/src/config/sentry.js`, `backend/src/controllers/authController.js` +10 |
| `PAYMENT_WEBHOOK_SECRET` | `backend/src/services/paymentsService.js` |
| `PORT` | `backend/src/server.js`, `backend/src/utils/publicBaseUrl.js`, `backend/src/utils/resolveStoredUploadUrl.js` |
| `REFRESH_TOKEN_DAYS` | `backend/src/controllers/adminController.js`, `backend/src/services/authService.js` |
| `SAMPLE_SIZE` | `backend/src/scripts/measureSepayReconcile.js` |
| `SENTRY_DSN` | `backend/src/config/sentry.js` |
| `SENTRY_TRACES_SAMPLE_RATE` | `backend/src/config/sentry.js` |
| `SEPAY_API_KEY` | `backend/src/app.js`, `backend/src/services/sepayWebhookService.js` |
| `SEPAY_RECONCILE_TARGET_MS` | `backend/src/scripts/measureSepayReconcile.js` |
| `SEPAY_WEBHOOK_API_KEY` | `backend/src/app.js`, `backend/src/services/sepayWebhookService.js` |
| `SINCE` | `backend/src/scripts/measureSepayReconcile.js` |
| `SLACK_ALERT_WEBHOOK_URL` | `backend/src/services/alertService.js` |
| `STT_PROVIDER` | `backend/src/services/sttService.js` |
| `TARGET_MONGO_URI` | `backend/src/scripts/activatePromptVersion.js`, `backend/src/scripts/backtestAiProposal.js`, `backend/src/scripts/markGoogleEmailsVerified.js` +10 |
| `TRANSFER_PAYMENT_TIMEOUT_MINUTES` | `backend/src/utils/transferPaymentExpiry.js` |
| `TTS_PROVIDER` | `backend/src/services/ttsService.js` |
| `TZ` | `backend/src/config/timezone.js` |
| `UPLOAD_MAX_MB` | `backend/src/middleware/upload.js`, `backend/src/routes/upload.js` |
| `UPSTASH_REDIS_REST_TOKEN` | `backend/src/server.js`, `backend/src/services/cacheService.js` |
| `UPSTASH_REDIS_REST_URL` | `backend/src/controllers/aiProvidersController.js`, `backend/src/server.js`, `backend/src/services/cacheService.js` |
| `USD_TO_VND_RATE` | `backend/src/services/costCalculator.js` |
| `VNP_HASH_SECRET` | `backend/src/services/paymentsService.js` |
| `VNP_RETURN_URL` | `backend/src/services/paymentsService.js` |
| `VNP_TMN_CODE` | `backend/src/services/paymentsService.js` |
| `VNP_URL` | `backend/src/services/paymentsService.js` |
| `WRITE` | `backend/src/scripts/measureSepayReconcile.js` |

### Frontend (`import.meta.env`) — 9 biến

| Biến | Dùng ở |
|:--|:--|
| `DEV` | `frontend/src/app/pages/auth/ForgotPassword.jsx` |
| `VITE_BANK_TRANSFER_ACCOUNT` | `frontend/src/app/utils/shared/bankTransfer.js` |
| `VITE_BANK_TRANSFER_DISPLAY_NAME` | `frontend/src/app/utils/shared/bankTransfer.js` |
| `VITE_BANK_TRANSFER_NAME` | `frontend/src/app/utils/shared/bankTransfer.js` |
| `VITE_BANK_TRANSFER_OWNER` | `frontend/src/app/utils/shared/bankTransfer.js` |
| `VITE_DID_API_KEY` | `frontend/src/app/pages/interview/InterviewRoom.jsx` |
| `VITE_FRONTEND_URL` | `frontend/src/app/utils/shared/meetingLinks.js` |
| `VITE_GOOGLE_CLIENT_ID` | `frontend/src/app/components/auth/GoogleSignInBlock.jsx` |
| `VITE_VIETQR_BANK_ID` | `frontend/src/app/utils/shared/bankTransfer.js` |

### CV/JD Matcher (Python) — 6 biến

| Biến | Dùng ở |
|:--|:--|
| `LLM_API_KEY` | `cv_jd_matching/llm_client.py` |
| `LLM_BASE_URL` | `cv_jd_matching/llm_client.py` |
| `LLM_MODEL` | `cv_jd_matching/llm_client.py` |
| `VISION_LLM_API_KEY` | `cv_jd_matching/llm_client.py` |
| `VISION_LLM_BASE_URL` | `cv_jd_matching/llm_client.py` |
| `VISION_LLM_MODEL` | `cv_jd_matching/llm_client.py` |

## 5. Job nền (`backend/src/jobs`)

| Job | Hàm khởi động | Gọi trong `server.js` | Lịch / chu kỳ (trích nguyên văn) |
|:--|:--|:-:|:--|
| `backend/src/jobs/aiImprovementMinerJob.js` | `startAiImprovementMinerJob` | ✔ | `const DAY_MS = 24 * 60 * 60 * 1000;`<br/>`const FIRST_RUN_DELAY_MS = 10 * 60 * 1000;`<br/>`timer = setTimeout(tick, DAY_MS);`<br/>`timer = setTimeout(tick, FIRST_RUN_DELAY_MS);` |
| `backend/src/jobs/bookingReminderJob.js` | `startBookingReminderJob` | ✔ | `const WINDOW_MS_MIN = 50 * 60 * 1000;`<br/>`const WINDOW_MS_MAX = 70 * 60 * 1000;`<br/>`const since = new Date(Date.now() - DEDUP_HOURS * 60 * 60 * 1000);`<br/>`intervalHandle = setInterval(tick, 5 * 60 * 1000);` |
| `backend/src/jobs/bookingStaleSweepJob.js` | `startBookingStaleSweepJob` | ✔ | `export const STALE_GRACE_MS = 60 * 60 * 1000;`<br/>`const INTERVAL_MS = 20 * 60 * 1000;`<br/>`timer = setTimeout(tick, INTERVAL_MS);` |
| `backend/src/jobs/earningsClearanceJob.js` | `startEarningsClearanceJob` | ✔ | `if (running) { timer = setTimeout(tick, 3600000); timer.unref?.(); }` |
| `backend/src/jobs/ttsCleanupJob.js` | `startTtsCleanupJob` | ✔ | `const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;`<br/>`const RUN_INTERVAL_MS = 24 * 60 * 60 * 1000;`<br/>`intervalHandle = setInterval(tick, RUN_INTERVAL_MS);` |

## 6. Host dịch vụ ngoài được gọi trong code

### 6a. Tích hợp lúc chạy (backend + Python, trừ seed script)

Đây là các hệ thống ngoài mà server gọi tới bằng URL viết cứng — dùng cho Context / Deployment diagram. **Không có trong bảng vì URL lấy từ env** (xem mục 4): Upstash Redis, SMTP, LLM endpoint (`LLM_BASE_URL`), Python CV analyzer (`CV_ANALYZER_URL`), JaaS. **SePay** là chiều ngược lại — gọi vào `POST /api/payments/webhook/sepay`.

| Host | Dùng ở |
|:--|:--|
| `api.anthropic.com` | `backend/src/services/interviewQuestionService.js` |
| `api.assemblyai.com` | `backend/src/services/sttService.js` |
| `api.d-id.com` | `backend/src/controllers/aiProvidersController.js`, `backend/src/services/avatarProviders/didProvider.js` |
| `api.elevenlabs.io` | `backend/src/services/avatarProviders/elevenLabsVideoProvider.js`, `backend/src/services/ttsService.js` |
| `api.groq.com` | `backend/src/controllers/aiProvidersController.js`, `cv_jd_matching/llm_client.py` |
| `api.hume.ai` | `backend/src/services/emotionService.js` |
| `api.openai.com` | `backend/src/services/interviewQuestionService.js` |
| `cdn.test` | `backend/src/test_helpers/companyPracticeFixtures.js` |
| `cloud.langfuse.com` | `backend/src/services/langfuseService.js` |
| `generativelanguage.googleapis.com` | `cv_jd_matching/llm_client.py` |
| `i.pravatar.cc` | `backend/src/controllers/mockCoursesController.js` |
| `mock.prointerview.vn` | `backend/src/controllers/mockCoursesController.js` |
| `pro-interview-mu.vercel.app` | `backend/src/app.js` |
| `prointerview.ai` | `backend/src/app.js` |
| `prointerview.vn` | `backend/src/controllers/enrollmentController.js` |
| `res.cloudinary.com` | `backend/src/services/avatarService.js` |
| `sandbox.vnpayment.vn` | `backend/src/services/paymentsService.js` |
| `schemas.openxmlformats.org` | `cv_jd_matching/tests/fixtures/cv_content/build_samples.py`, `cv_jd_matching/tests/fixtures/cv_validation/build_samples.py` |
| `vision.googleapis.com` | `backend/src/controllers/interviewsController.js` |

### 6b. Frontend (SDK, asset, link mạng xã hội)

Trình duyệt tải trực tiếp; phần lớn là ảnh/link, chỉ Google Identity, Cloudinary upload, VietQR, MediaPipe (jsdelivr/storage.googleapis) là tích hợp chức năng.

| Host | Dùng ở |
|:--|:--|
| `accounts.google.com` | `frontend/src/app/components/auth/GoogleSignInBlock.jsx` |
| `aistudio.google.com` | `frontend/src/app/pages/cv/CVAnalysis.jsx` |
| `api.cloudinary.com` | `frontend/src/app/api/uploadApi.js` |
| `api.dicebear.com` | `frontend/src/app/pages/courses/CourseLearning.jsx`, `frontend/src/app/pages/mentor/MentorCourseEdit.jsx`, `frontend/src/app/utils/shared/mediaUrl.js` |
| `calendar.google.com` | `frontend/src/app/utils/shared/meetingLinks.js` |
| `cdn.jsdelivr.net` | `frontend/src/app/components/interview/BehavioralCamera.jsx`, `frontend/src/app/hooks/useFaceAnalysis.js` |
| `company.com` | `frontend/src/app/pages/admin/AdminCompanies.jsx` |
| `console.cloud.google.com` | `frontend/src/app/pages/cv/CVAnalysis.jsx` |
| `docs.google.com` | `frontend/src/app/components/home/EventPromoModal.jsx` |
| `images.higgs.ai` | `frontend/src/app/components/home/FeatureStackSection.jsx` |
| `images.unsplash.com` | `frontend/src/app/data/homeLandingDemo.js`, `frontend/src/app/pages/booking/Checkout.jsx`, `frontend/src/app/utils/shared/mediaUrl.js` |
| `img.vietqr.io` | `frontend/src/app/utils/shared/bankTransfer.js` |
| `linkedin.com` | `frontend/src/app/pages/account/Profile.jsx` |
| `meet.jit.si` | `frontend/src/app/components/practice/PracticeMeetingFrame.jsx`, `frontend/src/app/utils/shared/meetingLinks.js` |
| `res.cloudinary.com` | `frontend/src/app/components/home/HeroInterviewVideoCard.jsx`, `frontend/src/app/components/home/InterviewPreview.jsx`, `frontend/src/app/components/interview/AvatarVideoPlayer.jsx` +5 |
| `storage.googleapis.com` | `frontend/src/app/components/interview/BehavioralCamera.jsx` |
| `ui-avatars.com` | `frontend/src/app/components/mentor/MentorListCard.jsx`, `frontend/src/app/pages/courses/Courses.jsx` |
| `www.facebook.com` | `frontend/src/app/components/layout/Footer.jsx` |
| `www.instagram.com` | `frontend/src/app/components/layout/Footer.jsx` |
| `www.linkedin.com` | `frontend/src/app/components/layout/Footer.jsx` |
| `www.tiktok.com` | `frontend/src/app/components/layout/Footer.jsx` |
| `www.youtube.com` | `frontend/src/app/components/admin/AdminLessonVideoPlayer.jsx`, `frontend/src/app/components/courses/CourseDetailSections.jsx` |
