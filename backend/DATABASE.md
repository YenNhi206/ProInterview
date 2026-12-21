# Database — MongoDB & Mongoose (ProInterview backend)

**Vị trí file:** `backend/DATABASE.md` (cùng cấp với `package.json` của backend).

Tài liệu mô tả kết nối MongoDB, các collection/model, lệnh seed, test nhanh và lưu ý migration.

**Tham chiếu API (HTTP routes, tích hợp ngoài):** xem [`../API_INDEX.md`](../API_INDEX.md) ở thư mục gốc repo.

---

## Mục lục

1. [Tham khảo nhanh](#ref-quick) — lệnh, tài khoản dev, URL test, đường dẫn file  
2. [Yêu cầu & `.env`](#ref-env)  
3. [Luồng kết nối trong code](#ref-flow)  
4. [Bảng model → collection](#ref-models)  
5. [Import model trong code](#ref-import)  
6. [Seed dữ liệu (mentor, user)](#ref-seed)  
7. [Google: `googleId` / `googleSub`](#ref-google)  
8. [Mentor: `id` cũ vs `publicId`](#ref-mentor-id)  
9. [Kiểm tra kết nối & xem dữ liệu](#ref-test)  
10. [Mở rộng (thêm model / route)](#ref-extend)

---

<a id="ref-quick"></a>

## 1. Tham khảo nhanh (dùng hàng ngày)

### Lệnh npm (chạy trong thư mục `backend/`)

| Lệnh | Khi nào dùng |
|------|----------------|
| `npm run dev` | Chạy backend có nodemon (sửa code tự restart). |
| `npm start` | Chạy backend một lần (`node src/server.js`). |
| `npm run seed` | Giống `seed:users`: nạp **user dev** từ `src/data/usersSeed.json` khi `users` trống. |
| `npm run seed:users` | Nạp **user dev** từ `src/data/usersSeed.json` — **chỉ khi** collection `users` đang trống. |
| `npm run seed:all` | Seed user dev (không còn seed mentor giả). |
| `npm run db:prune-fake-mentors` | Xóa trong MongoDB các document `mentors` **không có `userId`** (catalog cũ). |
| `npm run db:sync-booking-indexes:dry` | Xem trước thay đổi index `bookings` (LP-02), **không ghi DB**. |
| `npm run db:sync-booking-indexes` | Drop index cũ `mentorshipRequestId_1`, tạo `mentorshipRequestId_regular_unique`; chạy lại không lỗi. DB khác `.env`: đặt `TARGET_MONGO_URI`. |

### Tài khoản dev mặc định (sau `seed:users`)

Mật khẩu mặc định nằm trong `src/data/usersSeed.json` (thường là `Dev123456`).

| Email | Vai trò |
|--------|---------|
| `customer@dev.local` | customer |
| `mentor@dev.local` | mentor |
| `admin@dev.local` | admin |

### Biến môi trường tối thiểu (file `backend/.env`)

```env
MONGO_URI=mongodb://127.0.0.1:27017/prointerview
JWT_SECRET=chuoi-bi-mat-du-dai
```

`JWT_SECRET` cần khi gọi đăng ký / đăng nhập / `/api/auth/me`.

### URL test nhanh (backend mặc định `PORT=5000`)

| Mục đích | URL |
|----------|-----|
| Server + DB có nối không | `GET http://localhost:5000/api/health` — trong JSON cần `"database": "connected"`. |
| Danh sách mentor (chỉ mentor có tài khoản, `userId`) | `GET http://localhost:5000/api/mentors` |
| Đăng nhập (sau khi có user) | `POST http://localhost:5000/api/auth/login` — body JSON: `email`, `password` |

**PowerShell** (ví dụ):

```powershell
Invoke-RestMethod -Uri "http://localhost:5000/api/health"
Invoke-RestMethod -Uri "http://localhost:5000/api/mentors"
```

### File / thư mục hay cần

| Nội dung | Đường dẫn |
|----------|-----------|
| Model (schema) | `backend/src/models/*.js` |
| Export tập trung | `backend/src/models/index.js` |
| Kết nối DB | `backend/src/db/connect.js` |
| Seed user dev | `backend/src/data/usersSeed.json`, script `backend/src/scripts/seedUsers.js` |
| Xóa mentor không user | `backend/src/scripts/pruneFakeMentors.js` (`npm run db:prune-fake-mentors`) |
| Entry server | `backend/src/server.js` |

---

<a id="ref-env"></a>

## 2. Yêu cầu & `.env`

- MongoDB đang chạy (local, Atlas, Docker, …).
- **`MONGO_URI`**: connection string đầy đủ, có tên database (ví dụ `mongodb://127.0.0.1:27017/prointerview`).

Tạo **`backend/.env`** với tối thiểu:

```env
MONGO_URI=mongodb://127.0.0.1:27017/prointerview
JWT_SECRET=chuoi-bi-mat-du-dai
```

CORS, Google OAuth, … không bắt buộc chỉ để đọc/ghi DB, nhưng cần khi dùng đủ tính năng auth (Google, v.v.).

---

<a id="ref-flow"></a>

## 3. Luồng kết nối trong code

1. `src/server.js` gọi `connectDatabase(MONGO_URI)` từ `src/db/connect.js`.
2. App import **`./models/index.js`** một lần để đăng ký toàn bộ schema Mongoose.

Nếu **thiếu `MONGO_URI`**, server vẫn có thể chạy nhưng route phụ thuộc DB trả **503** (ví dụ `/api/mentors`, `/api/auth`).

---

<a id="ref-models"></a>

## 4. Bảng model → collection

Mỗi domain một file trong **`src/models/`**. Import chung: **`src/models/index.js`**.

| File model | Collection (trong MongoDB) | Ghi chú ngắn |
|------------|----------------------------|--------------|
| `User.js` | `users` | Tài khoản, plan, quota, profile… `planQueue[]` {plan `starter_pro`\|`elite_pro`, months, paymentId, addedAt}: gói đã mua chờ bắt đầu khi gói hiện tại hết hạn (A-04) `adminLock` {`reason`, `lockedAt`, `lockedBy`} (mặc định `null`): admin khóa tài khoản qua `PATCH /api/admin/users/:id/status` (bắt buộc lý do), mở khóa thì về `null` |
| `Mentor.js` | `mentors` | Hồ sơ mentor; `publicId` cho URL/seed. `lockPending` {`reason`, `requestedAt`, `requestedBy`} (mặc định `null`): admin chọn "ngừng nhận học viên mới", mentor dạy nốt rồi job tự khóa (`services/mentorLockService.js`); kiểm "còn nhận học viên mới" bằng `mentorTakesNewStudents()` |
| `Booking.js` | `bookings` | Đặt lịch với mentor |
| `CVAnalysis.js` | `cv_analyses` | Phân tích CV / JD. N-11: một lần phân tích = một bản ghi, mở `processing` trước khi gọi Python rồi `completed`/`failed`; `meta.processingTimeMs` đo ở server; `quotaCharged` (Boolean) = đã trừ 1 lượt cho bản ghi này. Đề xuất bd: `meta.promptVersion` (String, `cvp-<12 hex>`, header `X-Prompt-Version` của service Python; trống với lượt cũ) |
| `InterviewSession.js` | `interview_sessions` | Phiên phỏng vấn AI. **IV-08:** `plan` (null ở buổi cũ) `{version, seed, scriptId → InterviewScript, scriptVersion, roleCategory, level, tier free \| pro, salary, salaryBand basic \| standard \| advanced, outOfRange, hasJd, matchedSkills[] {skillKey, name, priority A \| B \| C, reason, sources[], evidence[] {source, field, text, matched}}, skillsToAsk[] {skillKey, name, reason}, questionGaps[] {stage, skillKey, difficulty, reason}, silence {silenceCheckAfterSec, repromptWaitSec, maxReprompts} (IV-18: ngưỡng im lặng chụp lúc tạo buổi)}`; `questions[].source` thêm `plan`; mỗi câu chụp lại `stage`, `questionType`, `difficulty`, `skillKeys`, `skillKey`, `skillReason`, `scored`, `scoreWeight`, `answerTimeSec`, `transitionLineKey`, `transitionLine` lúc tạo buổi. **IV-10:** `answers[].responseStatus` `answered \| no_response \| skipped \| null` (null ở buổi trước IV-10), `answers[].interactionEvents[] {type, at}` (loại ở `constants/interviewInteraction.js`). **IV-11:** `evaluationStatus` `awaiting_ai \| pending_review \| finalized \| null` (null = buổi cũ, kết quả AI ở `feedback` hiện ngay); `aiDraftEvaluation` (Mixed, AI chấm nháp: shape `feedback` + `evaluatedAt`, mỗi câu thêm `evaluationIncomplete`, `incompleteFields`, `responseStatus`, `rubricStatus`, `rubricScores[]`; chỉ moderator xem); `finalEvaluation` (Mixed, moderator chốt, IV-12; cùng shape `feedback`, mỗi câu có `rubricScores[]` bản chốt). Buổi mới không ghi `feedback`. Đọc kết quả hiện được qua `visibleEvaluation` / `VISIBLE_EVALUATION_FILTER` (`utils/sessionEvaluation.js`). Index partial `{evaluationStatus, completedAt}`. **IV-15:** `plan.probesEnabled` (Boolean, true ở buổi Pro khi `INTERVIEW_PROBES_ENABLED` khác `false`); `answers[].probe {key (trong `config/interviewProbes.js`), text, reason (lý do AI chọn), promptVersion, selectedAt, transcript, durationSeconds}` (tối đa 1 câu đào sâu / câu chính) |
| `Course.js` | `courses` | Khóa học. `aiPrescreen` (AI-08): kết quả AI sàng lọc lần gửi duyệt gần nhất `{status pending \| done \| failed, score 0–100, summary, flags[] {code, severity info \| warning \| critical, message, evidence, source rule \| ai}, target course \| pending_update, model, promptVersion, contentHash, error, at}`; chỉ là gợi ý cho Platform Moderator |
| `Enrollment.js` | `enrollments` | Ghi danh; tiến độ; CK; `lessonNotes[]` ghi chú học viên theo `lessonId` |
| `Review.js` | `reviews` | Đánh giá mentor/course |
| `Notification.js` | `notifications` | Thông báo. IV-12: `type` thêm `interview_feedback_ready` (nhóm `interview`, khóa tắt được `customer.interview_feedback_ready`) |
| `Payment.js` | `payments` | Sổ cái thanh toán. `type`: `booking`, `subscription`, `course`, `learning_path` (LP-10: trọn gói lộ trình, `referenceModel: LearningPath`, `referenceId` = id lộ trình, `providerRef` = mã `PI…` trùng `LearningPath.paymentRef`), buổi bổ sung có phí của lộ trình cũng dùng `type: learning_path` nhưng `referenceModel: LearningPathSession`, `referenceId` = id buổi (A-04), `company_practice` (CP-06: trọn gói luyện công ty, `referenceModel: CompanyPractice`, `providerRef` trùng `CompanyPractice.paymentRef`). Mỗi đối tượng tối đa 1 bản ghi CK (unique `{provider, type, referenceId}`) |
| `SepayWebhookEvent.js` | `sepaywebhookevents` | Log webhook SePay, idempotent theo `sepayId`; `entityType` ∈ `cart`, `booking`, `booking_group`, `course`, `subscription`, `learning_path`, `company_practice` (rỗng khi chưa khớp); `receivedAt`, `processedAt`, `processingMs` ghi khi `processed` để đo đối soát NFR-03 (QA-04, `npm run qa:sepay-reconcile`) |
| `Subscription.js` | `subscriptions` | Gói đăng ký |
| `Report.js` | `reports` | Báo cáo / khiếu nại. Đề xuất bd: `targetType: cv_analysis` (`targetId` = CVAnalysis), `reasonCode` thêm `wrong_score`, `missed_skills`, `bad_suggestion`, `misread_cv`; unique index `{targetType, reportedBy, targetId}` partial `{targetType: cv_analysis}` (`cv_analysis_report_unique`); xử lý qua ModerationItem `cv_analysis_report`. JB-04: `targetType: job_post` (tin tuyển dụng; `reason` thêm `misleading`, `discriminatory`) do Platform Moderator xử lý qua `ModerationItem` `job_post_report`, không hiện ở trang support admin. Unique index `{reportedBy, targetId}` partial `{targetType: job_post, status: pending}` (mỗi người 1 báo cáo đang chờ / tin); sau khi deploy chạy `npm run db:sync-moderation-indexes -- --dry-run` (Git Bash; script đọc cờ `--dry-run`) để xác nhận index đã có |
| `Activity.js` | `activities` | Feed hoạt động dashboard |
| `CourseQA.js` | `courseqas` | Q&A theo bài học |
| `JobPost.js` | `job_posts` | Tin tuyển dụng của công ty (JB-01): `companyId`, `title`, `roleCategory` (key trong `config/roleCategories.json`), `level`, `employmentType`, `workMode`, `location`, `salaryRange`, `description`, `requiredCompetencies[] {shrmKey, minLevel 1–5}`, `requiredSkills[]`, `rubricId` (rubric `approved` cùng công ty + `roleCategory`), `status` `draft \| published \| closed \| hidden`, `closesAt`, `publishedAt`, `closedAt`, `closedReason`, `hiddenAt` / `hiddenBy` / `hiddenReason` (Platform Moderator ẩn tin, JB-04). Index `{companyId, status, updatedAt}`, `{status, roleCategory, level, publishedAt}`, `{status, closesAt}` (partial). CP-02: `practiceProgram` {`enabled`, `price` (VND, số nguyên ≥ 0), `rounds[]` {`order` 1..n liên tục, tối đa 10, `name`, `durationMinutes` 15–240, `description`, `rubricId`}, `availableSlots` / `blockedDates` / `recurringSchedule` cùng dạng Mentor}; điều kiện bật bán kiểm ở API (CP-04) |
| `Application.js` | `applications` | Đơn ứng tuyển (JB-08): `jobPostId`, `companyId`, `candidateId`, `cvId`, `candidateName` (giữ sau khi rút), `jobTitle`, `consent` {given, at, scope [profile, cv, company_metrics], version `jb08-v1`}, `snapshot` (Mixed: {candidate {name, email}, profile (PR-07), cv, companyMetrics (JB-19), capturedAt}; **xóa khi rút đơn**, quyết định 14), `status` submitted \| viewed \| shortlisted \| rejected \| withdrawn, `history[]` {status, at, by, note}, `submittedAt`, `viewedAt`, `decidedAt`, `withdrawnAt`. Unique `{jobPostId, candidateId}` (mỗi job mỗi người 1 đơn); index `{candidateId, submittedAt}`, `{companyId, status, submittedAt}`, `{companyId, jobPostId, submittedAt}` |
| `CandidateProfile.js` | `candidateprofiles` | Hồ sơ ứng viên (PR-01): `userId` (unique), `headline`, `targetRole`, `targetRoles[]`, `summary`, `yearsOfExperience`, `defaultCvId` → `CVDocument`, `competencies[] {key (LP-01), name, category, level 0–5 thập phân \| null, score, evidenceCount, sources[] {type ai_interview \| mentor_session \| course, refId, title, level, score, at}}`, `competenciesVersion` (`pr06-v1`), `competenciesComputedAt`, `isVerified`, `verifiedAt`. `competencies` chỉ ghi bằng `competencyProfileService.recomputeCompetencyProfile` (PR-06, theo sự kiện); dữ liệu cũ gộp lại bằng `npm run db:recompute-competency-profiles`. CP-10: `competencies[].sources[].type` thêm `company_practice` (vòng luyện công ty có rubric, `level: null`, không tính `evidenceCount`) |
| `LearningPath.js` | `learning_paths` | Lộ trình học mentor soạn sau buổi đánh giá 0đ; giá trọn gói, `paymentRef`, `version` (LP-03); `assessment` {`scores[]` {shrmKey, score 0–5 \| null, note}, `summary`, `frameworkVersion`, `recordedAt`} = đánh giá đầu vào sau buổi 0đ, `null` khi chưa ghi (M-02 / LP-21); `reminderSentAt` = lúc nhắc mentee lộ trình đang chờ (48 giờ sau `proposedAt` / `acceptedAt`), về `null` khi mentor gửi lại hoặc mentee chấp nhận; `revisionRequestedAt` (lúc mentee yêu cầu sửa, mốc nhắc mentor 48 giờ / tự hủy 7 ngày); `cancelRequest` {`reason`, `requestedAt`, `rejectedAt`, `rejectNote`} = mentee xin dừng lộ trình đang học, `null` khi chưa xin (đề xuất bh) |
| `LearningPathSession.js` | `learning_path_sessions` | Buổi trong lộ trình: `shrmKeys`, `shareAmount`, `bookingId`, `attempt`/`retakeOf`, `outcome` (LP-03); `feedback` {summary, strengths, improvements, `scores[]` {shrmKey, score 0–5 \| null, note}, `frameworkVersion`, `suggestedOutcome`}, `status` thêm `pending_payment` cho buổi bổ sung có phí, `supplementaryNote`, `proposedAt` (LP-13); `paymentRef` (mã `PI…` của buổi bổ sung), `paidAt`, `disputeReportId` → Report (A-04); `disputeResolution` `"" \| waived \| kept`, `disputeResolvedAt` (Admin xử lý khiếu nại), `candidateAbsent` (mentor ghi mentee vắng mặt), `mentorReminderSentAt`, `adminEscalatedAt` (nhắc mentor / báo Admin khi buổi chờ mentor quá 24 / 72 giờ) (đề xuất bh) |
| `PromptVersion.js` | `prompt_versions` | Bảng đăng ký phiên bản prompt (AI-02): `key` (`evaluation`, `question_gen`, `company_question_gen` — CO-04), `version` (`eval-vN`, `followup-vN`, `companyq-vN`, duy nhất toàn bảng), `template` (object phần → chuỗi hoặc mảng chuỗi, biến `{{tên}}`; `null` khi `legacy`), `fewShotExamples[] {input, output, note}`, `active` (tối đa 1 bản mỗi key), `legacy`, `activatedAt`, `activatedBy`, `activations[] {at, by, previousVersion, note, via}` (AI-07: mỗi lần bật, kể cả bật lại khi rollback; `activate()` ghi; đề xuất bd: `via` `proposal \| rollback \| script`, `""` với bản ghi cũ), `note`. Đồng bộ bằng `npm run db:sync-prompt-versions`; đổi bản active bằng `node src/scripts/activatePromptVersion.js <key> <version> --by <email moderator> --note "…"`; tạo bản mới chưa bật bằng `promptVersionService.createVersion()` (AI-03) |
| `AIImprovementProposal.js` | `ai_improvement_proposals` | Đề xuất cải tiến AI (AI-03): `target` `question_gen \| evaluation`, `kind` `few_shot \| prompt_change \| calibration \| rubric_anchor \| example_removal` (đề xuất bd: moderator gỡ ví dụ, `groupKey` = key prompt, `requestedBy` → User), `groupKey` (năng lực của câu với `evaluation`, `roleCategory` với `question_gen`, `_general` khi trống), `status` `proposed \| approved \| rejected \| rolled_back`, `summary`, `evidence` {`moderationItemIds[]`, `overrideCount`, `avgScoreDelta`, `shrmKey`, `companyCount`, `rubricIds[]`, `roleCategories[]`, `anchorPromptVersion`, `redactedInInput`, `redactedInOutput` (AI-18: số chỗ tên / slug / tên miền công ty bị thay khi gửi và nhận LLM)}, `before` / `after` {`promptKey`, `version`, `fewShotExamples[]`} (`after.version` là PromptVersion chưa bật), `backtest` (AI-04: `status` `done \| failed \| not_applicable`, `ranAt`, `dataset` (`ai01-v1`), `beforeVersion` / `afterVersion`, `gold` {before, after} và `old` {count, withReference, before, after, meanAbsChange} với {`n`, `mae`, `bias`, `exact`, `within1`} theo mức LP-01, `maeDelta`, `verdict` `better \| worse \| same`, `items[]`, `oldAnswers[]`; ghi bởi `aiImprovementBacktestService.js`), `review` {by, at, note}. IV-14: `evidence.sessionReviewKeys[]` (`"<itemId>:<questionIndex>"`, bằng chứng từ buổi đã chốt), index unique multikey partial (`evidence_session_review_unique`). Index unique multikey `evidence.moderationItemIds` (`evidence_item_unique`), partial unique `{target, kind, groupKey}` khi `proposed` (`group_single_proposed`), `{status, createdAt}`. Sinh bởi `jobs/aiImprovementMinerJob.js` (mỗi ngày, ngưỡng `AI_IMPROVEMENT_MIN_EVIDENCE`, mặc định 5) |
| `Company.js` | `companies` | Công ty đối tác (CO-01): `name`, `slug` (unique), `status` `active \| suspended`, `rubricSharingConsent` (CO-02). CP-02: `payoutAccount` {`bankName`, `accountNumber`, `accountName`}, `finance` {`availableBalance`, `clearingBalance`, `pendingBalance`, `totalEarned`} |
| `CompanyPractice.js` | `company_practices` | Gói luyện quy trình phỏng vấn công ty (CP-02, C-11): `candidateId`, `companyId`, `jobPostId`, `cvId` (bắt buộc), `cvSnapshot` {`title`, `targetRole`, `fileName`, `fileUrl`, `skills`, `content`} (ghi khi ứng viên xóa CV khỏi kho, công ty vẫn xem được), `consent` {`given`, `at`, `scope`, `version`}, `jobTitle`, `roundsSnapshot[]` (≥ 1 vòng), `totalAmount`, `platformFeeRate` (phí chụp lúc mua; từ 17/12/2026 luôn 0, công ty nhận 100%), `paymentRef`, `status` `pending_payment \| active \| completed \| cancelled`, `paidAt`, `completedAt`, `cancelledAt`, `cancelReason`, `cancelledBy`. Index partial unique `{candidateId, jobPostId}` khi `pending_payment` / `active` (`candidate_job_open_unique`), `{companyId, status, createdAt}`, `{candidateId, createdAt}`, partial unique `paymentRef` khi `pending_payment` |
| `CompanyPracticeRound.js` | `company_practice_rounds` | Một vòng của gói (CP-02): `practiceId`, `candidateId` / `companyId` / `jobPostId` (chép từ gói), `order`, `name`, `durationMinutes`, `description`, `rubricId`, `status` `locked \| open \| proposed \| scheduled \| done \| cancelled` (`proposed`: HR đã xếp, chờ ứng viên xác nhận, đề xuất (av)), `date`, `timeSlot`, `scheduledAt` (lúc chốt), `proposedAt`, `proposedBy`, `proposalNote`, `declines[] {date, timeSlot, reason, at}`, `events[] {type, at, actorRole candidate|company|guest|admin|system, actorId, actorName, date, timeSlot, detail}` (lịch sử vòng để xử lý tranh chấp, tối đa 300 mục, ghi qua `logRoundEvent`), `outcome` `passed \| not_passed \| null`, `rubricScores[]`, `feedback`, `interviewerName`, `outcomeRecordedBy`, `shareAmount`, `platformFee`, `staleFlaggedAt` (Q17), `reminderSentAt` (CP-07), `noShowBy` `company | candidate | null`, `noShowAt`, `companyNoShowCount` (CP-08, Q13), `guestLink` {`tokenHash`, `tokenEnc` (token mã hoá AES-256-GCM để HR xem lại link, khoá `GUEST_LINK_SECRET` hoặc `JWT_SECRET`), `expiresAt`, `issuedAt`, `issuedBy`} (Q19), mốc ghi có / clearance cho công ty. Index unique `{practiceId, order}`, partial unique `{jobPostId, date, timeSlot}` khi `scheduled` (`slot_scheduled_unique`), `{candidateId, status, date}`, `{status, date}`, partial unique `guestLink.tokenHash` |
| `Skill.js` | `skills` | Kỹ năng cho phỏng vấn AI có cấu trúc (IV-01): `key` (unique, `^[a-z][a-z0-9_]*$`), `name`, `type` `technical \| competency` (competency thì `key` là key LP-01), `aliases[]` (chữ thường, NFC, khử trùng), `roleCategories[]` (key `config/roleCategories.json`), `status` `active \| archived`. Index unique `key`, `{roleCategories, status}`. Đồng bộ từ `data/interview/fresher/skills.json` (`npm run db:sync-interview-skills`); khớp alias luôn trong phạm vi vai trò |
| `RoleSkillProfile.js` | `role_skill_profiles` | Hồ sơ kỹ năng một vai trò ở một cấp (IV-01): `roleCategory`, `level` (`fresher`), `skills[] {skillKey, weight 0–1, isCore}` (tổng weight = 1, không trùng `skillKey`), `priorityCompetencies[]` (key LP-01, theo thứ tự ưu tiên), `salaryBands {basicMax, standardMax, advancedMax}` (triệu đồng/tháng, tăng dần), `status` `active \| archived`. Index unique `{roleCategory, level}`. Đồng bộ từ `data/interview/fresher/roles.json` |
| `SystemSetting.js` | `system_settings` | Cấu hình hệ thống Admin chỉnh (IV-18): `key` (unique, dạng `<nhóm>.<tên>`, ví dụ `interview.silenceCheckAfterSec`), `value`, `updatedBy → User`, timestamps. Khóa, mặc định, khoảng hợp lệ khai báo ở `config/systemSettings.js`; khóa chưa có bản ghi hoặc giá trị lỗi thì dùng mặc định. Đọc / ghi qua `services/systemSettingsService.js` |
| `InterviewScript.js` | `interview_scripts` | Kịch bản phỏng vấn AI theo vai trò (IV-04): `roleCategory`, `level` (`fresher`), `version` (tăng theo vai trò), `status` `draft \| pending_review \| approved \| archived`, `title`, `stages[] {stage, order, questionCount {free, pro}, scored, answerTimeSec, transitionLineKey, difficultyRule {basic, standard, advanced: {free[], proExtra[] {difficulty, questionType}}}}`, `reviewNote`, `createdBy`, `submittedAt`, `approvedBy`, `approvedAt`, `archivedAt`, `seedId`. Index unique `{roleCategory, level, version}`, partial unique `{roleCategory, level}` khi `approved` (`one_approved_per_role_level`), `{status, updatedAt}`, partial unique `seedId`. Chỉ bản `approved` tạo buổi được (`getApprovedScript`). Seed 3 bản bằng `npm run db:sync-interview-skills` |
| `QuestionBank.js` | `question_bank` | Ngân hàng câu hỏi phỏng vấn (S1, CO-05, CO-16). **IV-02** thêm: `stage` `opening \| cv_experience \| technical \| behavioral \| company \| closing \| null` (null = câu kiểu cũ), `questionType` `technical_concept \| technical_scenario \| behavioral \| situational \| opening \| cv \| closing`, `difficulty` `basic \| standard \| advanced \| null` (chỉ câu kỹ thuật, hành vi), `skillKeys[]` (key `Skill` technical), `answerGuide {keyPoints[], redFlags[]}`, `answerTimeSec` (30–600, null = theo kịch bản), `scored`, `scoreWeight` (0–1, mở đầu 0,5), `seedId` (ví dụ `FE-JS-02`); `seniority` thêm `fresher`; `source` thêm `platform_seed`; `roleCategory: ""` = câu dùng chung. Index partial unique `seedId` (khi là chuỗi), `{status, orgId, stage, difficulty}`, `{skillKeys, status}`. 78 câu seed đồng bộ bằng `npm run db:sync-interview-skills` (chỉ thêm câu chưa có, không ghi đè câu moderator đã sửa). Luật nhất quán phần / loại câu / độ khó: `utils/structuredQuestion.js` |

Tên collection chính xác có trong từng file (`collection: "..."` trong `Schema`).

---

<a id="ref-import"></a>

## 5. Import model trong code

```js
import { User, Booking } from "../models/index.js";
// hoặc
import { User } from "../models/User.js";

const user = await User.findById(id).lean();
await Booking.create({ /* ... */ });
```

App đã import `models/index.js` trong `src/server.js`. Script độc lập nên tự `connectDatabase`, import model, cuối cùng `mongoose.disconnect()`:

```js
import dotenv from "dotenv";
import mongoose from "mongoose";
import { connectDatabase } from "./db/connect.js";
import "./models/index.js";
import { User } from "./models/User.js";

dotenv.config();
await connectDatabase(process.env.MONGO_URI);
// ... thao tác DB ...
await mongoose.disconnect();
```

---

<a id="ref-seed"></a>

## 6. Seed dữ liệu (user dev; mentor chỉ từ tài khoản thật)

### Mentor

- **Không** còn file seed mentor giả. Document `mentors` được tạo khi user có `role: mentor` (admin cấp quyền) và hook/sync — luôn có `userId`.
- Nếu DB còn document cũ không có `userId`: chạy **`npm run db:prune-fake-mentors`** (hoặc xóa tay trong Compass).

### User mặc định (dev)

- File: **`src/data/usersSeed.json`** — email, tên, `role`, mật khẩu dạng plain (script **bcrypt** trước khi lưu).
- **`npm run seed:users`** — chỉ chạy khi collection **`users` trống** (đã có user thì bỏ qua).
- **`npm run seed:all`** — chỉ seed user (và script user sẽ đồng bộ hồ sơ mentor cho dòng `role: mentor` trong seed).

Không dùng mật khẩu seed trên môi trường thật; có thể sửa `usersSeed.json` hoặc xóa user sau khi test.

---

<a id="ref-google"></a>

## 7. Google: `googleId` / `googleSub`

- Schema dùng **`googleId`** cho `sub` từ Google.
- Bản ghi cũ có thể chỉ có **`googleSub`**.
- API đăng nhập Google tìm theo **`googleId` hoặc `googleSub`**.
- Khi liên kết Google với email đã có, server ghi **`googleId`** và xóa **`googleSub`**.

---

<a id="ref-mentor-id"></a>

## 8. Mentor: `id` cũ vs `publicId`

- Seed mới map `id` (JSON) → **`publicId`** trong MongoDB.
- Mentor rất cũ chỉ có field `id` mà không có **`publicId`** có thể khiến API lệch — trên dev: xóa collection `mentors` rồi chạy lại app hoặc **`npm run seed`**.

---

<a id="ref-test"></a>

## 9. Kiểm tra kết nối & xem dữ liệu

- **`GET /api/health`**: `database` phải là `"connected"` khi Mongoose đã nối.
- **MongoDB Compass** hoặc **`mongosh`**: kết nối cùng URI như `MONGO_URI`, xem database và từng collection.

---

<a id="ref-extend"></a>

## 10. Mở rộng (thêm model / route)

- Thêm file trong **`src/models/`**, **export** trong **`src/models/index.js`** để schema được đăng ký khi app chạy.
- Route CRUD: import đúng model, tuân validation/index trong schema.
