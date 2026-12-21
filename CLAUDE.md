# CLAUDE.md

Hướng dẫn cho Claude Code khi làm việc trong repo này. Tài liệu sản phẩm (README, ROADMAP, API_INDEX, DATABASE) và giao diện người dùng viết bằng **tiếng Việt**.

Cập nhật: 18/11/2026, khớp code nhánh `feat/mentor-workspace-polish-course-archive`. Khi tài liệu và code mâu thuẫn, tin code và sửa lại file này.

---

## Tổng quan dự án

**ProInterview** — nền tảng luyện phỏng vấn xin việc ứng dụng AI (capstone FA26, mã GFA26SE160). Monorepo 3 service:

| Thư mục | Stack | Port dev |
|:--------|:------|:---------|
| `frontend/` | Vite 6 + React 18 + Tailwind CSS v4 + shadcn/ui, React Router 7 (`createBrowserRouter`) | 5173 |
| `backend/` | Express 5 (ESM) + MongoDB (Mongoose 9) + JWT, Node 22 | 5000 |
| `cv_jd_matching/` | Python FastAPI + Uvicorn | 8000 |

**Tài liệu contract API:** `ROADMAP.md` + `API_INDEX.md` — cập nhật cả hai khi thêm/sửa route.
**Công việc đang làm:** xem mục [Capstone FA26](#capstone-fa26-gfa26se160--kế-hoạch-và-quy-ước).

---

## Lệnh phát triển

Trên Windows chạy 3 terminal riêng (`npm run dev:full` hard-code đường dẫn macOS, sẽ sửa ở task N-14).

### Backend (`backend/`)

```bash
npm run dev                    # nodemon → src/server.js (port 5000)
npm start                      # node src/server.js (production)
npm run seed:all               # users dev (chỉ khi collection rỗng) + hồ sơ mentor
npm run seed:samples           # mentor + khóa học mẫu
npm run seed:demo-staging      # QA-05: dữ liệu kịch bản demo 8 bước (3 công ty, rubric, câu doanh nghiệp, ứng viên, 5 lượt chấm lại; CP-16: gói luyện công ty FPT/VNG; IV-16: 1 buổi phỏng vấn AI chờ duyệt + 1 buổi đã chốt; 4 đơn ứng tuyển job FPT Senior Frontend của ứng viên phụ `applicant.*@prointerview.vn` ở các trạng thái đã xem / shortlist / từ chối / đã rút, ứng viên demo chính chưa nộp để B6 nộp trực tiếp; demo lộ trình: duyệt 3 mentor mẫu, 6 mentee mẫu `lpdemo.*@demo.prointerview.vn` mật khẩu `Password123!` của `mentor.tu@prointerview.vn` ở đủ trạng thái, chạy lại thì tạo lại từ đầu); chạy lại được; staging: đặt TARGET_MONGO_URI
npm run seed:meeting-test      # buổi mentor + vòng doanh nghiệp FPT cùng 08:00–09:00 để test phòng họp (gọi seed:demo-staging trước; MEETING_DATE=DD/MM/YYYY, MEETING_TIME=HH:mm; mặc định hôm nay nếu chưa tới 08:00, ngược lại ngày mai); chạy lại được
node src/scripts/seedMentorLearningPathDemo.js --mentor-email <email> [--apply | --remove] [--candidate-password <mk>]   # 6 ứng viên mẫu + lộ trình đủ trạng thái cho 1 mentor có thật (mặc định chỉ xem trước; --apply xóa bản cũ rồi tạo lại; không tạo Payment, không ghi có ví); production: đặt TARGET_MONGO_URI
npm run sync:mentor-profiles   # đồng bộ Mentor với User role mentor
npm run db:prune-fake-mentors  # xóa Mentor không có User tương ứng
npm run warmup:baseline-videos # làm nóng cache video 3 câu baseline
npm run warmup:company-videos:dry  # đếm câu công ty đã duyệt cần render video (CO-06, không render)
npm run warmup:company-videos      # render video câu công ty đã duyệt × 2 giới tính; chạy lại sau khi đổi provider video (AI-15)
npm run warmup:interview-videos:dry  # IV-19: đếm video câu ngân hàng fresher đã duyệt + lời dẫn + câu đào sâu chưa có cache, chi phí ước tính (không render)
npm run warmup:interview-videos      # IV-19: render các video đó × 2 giới tính (`videoScope: interview_bank`); chạy lại sau khi duyệt thêm câu, sửa lời dẫn, đổi provider
npm run db:sync-booking-indexes:dry  # xem trước thay đổi index Booking (không ghi DB)
npm run db:sync-booking-indexes      # drop index cũ mentorshipRequestId_1, tạo index mới (LP-02)
npm run db:migrate-lp-shrm-keys:dry  # xem trước đổi key năng lực tạm của LP-20 sang bộ tiêu chí LP-01 (không ghi DB)
npm run db:migrate-lp-shrm-keys      # đổi thật (PR #204); chạy 1 lần trên production sau khi merge
npm run db:migrate-enterprise-role:dry  # N-03: đếm user role cũ `enterprise` (không ghi DB); production: đặt TARGET_MONGO_URI
npm run db:migrate-enterprise-role      # N-03: đổi `enterprise` → `company_moderator`; chạy lại được
npm run admin:grant:dry                 # A-04: xem trước cấp quyền admin cho ADMIN_EMAIL (không ghi DB); production: đặt TARGET_MONGO_URI
npm run admin:grant                     # A-04: cấp role admin cho tài khoản có sẵn (ADMIN_EMAIL), thu hồi phiên, ghi SecurityLog; production không cho đăng ký admin qua web
npm run db:mark-google-verified:dry     # N-01 (BR-01): đếm tài khoản Google chưa đánh dấu `isEmailVerified` (không ghi DB)
npm run db:mark-google-verified         # ghi `isEmailVerified: true` cho tài khoản có `googleId`; chạy 1 lần trên production sau khi merge
npm run db:repair-upload-filenames:dry  # đếm tên tệp có dấu bị vỡ ("LeÌ Phuì…") do multer đọc latin1: CV trong kho, bản chụp CV của đơn ứng tuyển, CV/JD gửi mentor (không ghi DB)
npm run db:repair-upload-filenames      # sửa các tên đó; chạy lại được; chạy 1 lần trên production sau khi merge (TARGET_MONGO_URI). Tạo `multer({...})` mới thì trải `UPLOAD_MULTER_CHARSET` (`utils/uploadFileName.js`)
npm run db:sync-prompt-versions:dry  # xem trước đồng bộ bảng PromptVersion (AI-02, không ghi DB)
npm run db:sync-prompt-versions      # tạo eval-v1/followup-v1/companyq-v1/prescreen-v1/rubric-v1/rubricreview-v1/anchor-v1 + chuỗi cũ legacy; chạy lại được (chạy lại sau khi merge CO-04, AI-08, JB-07, CO-09, AI-18, IV-15 `probe-v1`, IV-03 `bankq-v1`)
npm run db:sync-interview-skills:dry  # IV-01, IV-02, IV-04: kiểm và xem trước đồng bộ Skill/RoleSkillProfile + 78 câu seed QuestionBank + 3 InterviewScript từ data/interview/fresher/ (không ghi DB)
npm run db:sync-interview-skills      # skill/hồ sơ: upsert theo file; câu seed: chỉ thêm câu chưa có theo seedId, không ghi đè câu moderator đã sửa; kịch bản: chỉ tạo bản 1 approved cho vai trò chưa có; chạy lại được; staging/production: đặt TARGET_MONGO_URI
npm run interview:skill-coverage      # IV-01: đo recall/precision của bộ khớp alias trên 10 CV mẫu (không cần DB)
node src/scripts/activatePromptVersion.js <key> <version> --by <email moderator> --note "..."   # đổi bản prompt active, không cần deploy; bắt buộc người + lý do, hiện là "bật ngoài luồng duyệt" ở /moderator/ai-control (đường thường: duyệt đề xuất ở /moderator/ai-improvements)
npm run db:recompute-competency-profiles:dry  # đếm hồ sơ năng lực cần gộp lại (PR-06, không ghi DB)
npm run db:recompute-competency-profiles      # gộp lại hồ sơ năng lực theo cách PR-06; chạy 1 lần trên staging/production sau khi merge
npm run db:backfill-question-usage:dry  # đếm câu ngân hàng cần gộp lại số lần áp dụng từ các buổi đã tạo (không ghi DB)
npm run db:backfill-question-usage      # ghi `usageCount` / `lastUsedAt` / `sampleSessionIds`; chỉ tăng, chạy lại được; chạy 1 lần trên staging/production sau khi merge
npm run db:backfill-payment-ledger:dry  # đếm booking / ghi danh khóa học đã thu tiền mà thiếu Payment (không hiện ở /admin/transactions), không ghi DB
npm run db:backfill-payment-ledger      # tạo Payment cho các khoản đó (`providerResponse.backfilled`); chạy lại được; staging/production: đặt TARGET_MONGO_URI
npm run ai01:sheet / ai01:aggregate           # AI-01: sinh phiếu chấm 20 câu chuẩn / tổng hợp điểm chuẩn từ grades/*.csv
node src/scripts/backtestAiProposal.js <proposalId|--pending>   # AI-04: chấm bản prompt trước/sau trên AI-01 + 10 câu cũ (gọi LLM thật); job miner tự chạy cho đề xuất mới
npm run qa:sepay-reconcile           # QA-04: p50/p95 đối soát SePay trên 20 webhook `processed` mới nhất (chỉ đọc); đặt TARGET_MONGO_URI, SINCE, SAMPLE_SIZE
npm run qa:sepay-reconcile:write     # như trên, ghi mục QA-04 vào docs/report/nfr-results.md (chỉ thay mục giữa marker)
npm test                       # node:test + jest DTO + unittest Python
```

`test:node` chạy mọi file `src/**/*.test.js` (glob, N-05), file test mới tự được chạy. Test integration dùng `mongodb-memory-server` (`src/test_helpers/mongoTestHarness.js`), không cần MongoDB thật. Thư mục tạm của test (dữ liệu MongoDB trong bộ nhớ) nằm ở `backend/.tmp-test`, cùng ổ với repo (`src/test_helpers/testTmpDir.js`, nạp bằng `--import`); đổi bằng `TEST_TMP_DIR`. Chạy lẻ một file mà ổ hệ thống gần đầy thì thêm `--import ./src/test_helpers/testTmpDir.js`.

### Frontend (`frontend/`)

```bash
npm run dev       # Vite dev server (5173); proxy /api → http://localhost:5000
npm run build     # production build → dist/
npm test          # node:test cho utils
```

### CV/JD Matcher (`cv_jd_matching/`)

```bash
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000   # docs: /docs
```

### Tài khoản dev (sau `seed:all`)

Mật khẩu: **`Dev123456`**

| Email | Role |
|:------|:-----|
| `customer@dev.local` | customer, plan free |
| `mentor@dev.local` | mentor |
| `admin@dev.local` | admin |
| `moderator@dev.local` | moderator (→ `/moderator/queue`) |
| `enterprise@dev.local` | company_moderator (→ `/company`) |

---

## Cấu hình môi trường

Repo không commit file `.env.example`. Biến tối thiểu:

### Backend `backend/.env`

```env
# Bắt buộc — thiếu thì server exit(1)
MONGO_URI=mongodb://127.0.0.1:27017/prointerview
LLM_API_KEY=<key>
LLM_BASE_URL=https://api.openai.com/v1      # OpenAI-compatible / Anthropic / Gemini / Ollama, tự nhận diện
# Nên có
JWT_SECRET=<chuỗi ngẫu nhiên ≥ 32 ký tự>
CORS_ORIGIN=http://localhost:5173
JWT_ACCESS_EXPIRES_IN=15m
REFRESH_TOKEN_DAYS=30
GOOGLE_CLIENT_ID=<từ GCP>
LLM_MODEL=gpt-4o-mini
CV_ANALYZER_URL=http://localhost:8000
CV_ANALYZER_KEY=<chuỗi ngẫu nhiên>         # đặt giống nhau ở backend và dịch vụ Python; thiếu ở dịch vụ Python → ai cũng gọi được
# Tùy chọn — thiếu thì tính năng degrade
ELEVENLABS_API_KEY=<sk_...>  ELEVENLABS_VOICE_ID_MALE=<id>  ELEVENLABS_VOICE_ID_FEMALE=<id>
D_ID_API_KEY=<key>
AVATAR_PROVIDER=did                         # did | elevenlabs (AI-15); elevenlabs cần ELEVENLABS_API_KEY gói Pro + giọng
DID_DRIVER_URL=bank://lively  DID_EXPRESSION=happy  DID_EXPRESSION_INTENSITY=0.4   # D-ID: chuyển động đầu + biểu cảm (mặc định như bên trái); `none` để tắt; đổi thì chạy lại warmup video
ELEVENLABS_VIDEO_MODEL=creatify-aurora  ELEVENLABS_VIDEO_RESOLUTION=720p  ELEVENLABS_VIDEO_POLL_MS=10000
ELEVENLABS_VIDEO_CREDITS_PER_SECOND=     # AI-16: lấy từ `npm run trial:elevenlabs-video -- --yes` (AI-14); trống → CostEvent 0 USD, `priceUnconfigured`
GOOGLE_VISION_API_KEY=<key>
CLOUDINARY_URL=<cloudinary://...>           # thiếu → lưu public/uploads
UPSTASH_REDIS_REST_URL=<https://...>  UPSTASH_REDIS_REST_TOKEN=<token>   # bắt buộc ở production
JAAS_APP_ID=  JAAS_API_KEY_ID=  JAAS_PRIVATE_KEY=   # thiếu → meet.jit.si
SEPAY_WEBHOOK_API_KEY=<key>
SENTRY_DSN=  MAIL_USER=  MAIL_PASS=
SLACK_ALERT_WEBHOOK_URL=<https://hooks.slack.com/...>   # thiếu → alert chỉ ghi log
# Ngưỡng Slack theo ngày (UTC) cho CostEvent rubric_scoring / course_prescreen (AI-12); mặc định $2·300 lần / $1·50 lần
COST_ALERT_RUBRIC_SCORING_DAILY_USD=  COST_ALERT_RUBRIC_SCORING_DAILY_COUNT=
COST_ALERT_COURSE_PRESCREEN_DAILY_USD=  COST_ALERT_COURSE_PRESCREEN_DAILY_COUNT=
LLM_PRESCREEN_MODEL=  ANTHROPIC_PRESCREEN_MODEL=   # model rẻ cho AI sàng lọc khóa học (AI-08); trống → LLM_MODEL / claude-haiku-4-5
AI_IMPROVEMENT_MIN_EVIDENCE=   # số lượt kiểm duyệt cùng nhóm để miner tạo đề xuất cải tiến AI (AI-03), mặc định 5
INTERVIEW_PROBES_ENABLED=      # IV-15: `false` tắt câu đào sâu đã duyệt cho buổi Pro mới (mặc định bật)
GUEST_LINK_SECRET=             # khoá mã hoá token link khách vòng luyện công ty (`utils/secretBox.js`); trống → dùng JWT_SECRET. Đổi khoá thì HR phải tạo lại link
```

Lời gọi LLM cho chấm rubric (JB-07) hoặc sàng lọc khóa (AI-08) truyền `costKind: COST_EVENT_KIND.RUBRIC_SCORING` / `COURSE_PRESCREEN` vào `logGeneration()` (`constants/costEventKinds.js`). Kind không có trong danh sách bị ledger bỏ qua (log `cost_ledger_unknown_kind`).

Production cần thêm `REFRESH_TOKEN_PEPPER` (server exit nếu thiếu).

### Frontend `frontend/.env.local`

```env
VITE_GOOGLE_CLIENT_ID=<giống backend>
# VITE_API_URL: để trống ở dev (Vite proxy) và trên Vercel (vercel.json rewrite /api → Render)
# VITE_INTERVIEW_PREGEN_LIMIT: CHỈ dev (`npm run dev`) — số câu đầu buổi được tạo video avatar trước khi vào phòng,
#   câu sau đọc bằng giọng trình duyệt (tiết kiệm credit D-ID/ElevenLabs khi test). Trống = 3; `0` / `all` = đủ câu.
#   Bản build production bỏ qua biến này, luôn tạo đủ câu; không đặt biến này trên Vercel.
```

`API_BASE_URL` và `apiUrl()` nằm ở `frontend/src/app/api/http.js`.

---

## Kiến trúc Backend (`backend/src/`)

### Entry points

- **`server.js`** — load env → kiểm tra env bắt buộc → Sentry → kết nối MongoDB → tự seed demo (chỉ dev) → bật 5 job → `listen(PORT)`.
- **`app.js`** — `createApp()`: helmet, hpp, `sanitizeObjectKeys`, rate limit `/api`, CORS, `GET /api/health`, mount router.

### Pattern

```
Route → Controller → Service → Mongoose Model
```

Domain nhiều logic có service (auth, bookings, payments, plans, cart, mentor dashboard/earnings/payout, reviews, reports, question bank, moderation queue, AI/avatar). Notifications, courses, enrollments, CV CRUD, upload cho controller gọi model trực tiếp.

### Router mount trong `app.js`

| Nhóm | Prefix |
|:-----|:-------|
| Tài khoản | `/api/auth`, `/api/users`, `/api/notifications`, `/api/analytics` |
| Mentor & đặt lịch | `/api/mentors`, `/api/mentor` (khu vực mentor), `/api/bookings`, `/api/mentorship-requests`, `/api/learning-paths` (capstone), `/api/reviews`, `/api/reports` |
| Công ty & tuyển dụng (capstone) | `/api/company` (Company Mod: câu hỏi, rubric, `jobs`, `applications` JB-09), `/api/company-invites`, `/api/jobs` (công khai, JB-03; `POST /:id/apply` JB-08), `/api/applications` (đơn của ứng viên, JB-08), `/api/role-categories` (nhóm vị trí từ `config/roleCategories.json`), `/api/profile`, `/api/cvs` |
| Khóa học & bán hàng | `/api/courses`, `/api/enrollments`, `/api/cart`, `/api/coupons`, `/api/plans`, `/api/payments` |
| AI | `/api/cv` (`cv.js` CRUD/quota + `cvMatch.js` proxy Python), `/api/interviews`, `/api/ai`, `/api/competencies` (bộ tiêu chí SHRM/DDI từ `config/competencies.json`, LP-01), `/api/recommendations` (gợi ý mentor/khóa/job, AI-10) |
| Vận hành | `/api/admin`, `/api/moderator`, `/api/upload`, `/api/public` |
| Chỉ dev | `/api/mock` (không mount khi `NODE_ENV=production`) |

`/api/moderator` (`requireModerator` + `adminAuditLog`): duyệt khóa học (`/courses/*`), ngân hàng câu chung (`/questions/*`, chỉ `orgId: null`), duyệt tầng hai câu doanh nghiệp (`/company-questions/*`, CO-16), rubric (`/rubrics/*`), đề xuất cải tiến AI (`/ai-improvements/*`, AI-05), kiểm soát AI (`/ai-control`, `/prompts/*`, `/ai-benchmark`, đề xuất bd; danh mục điểm AI ở `config/aiTouchpoints.js`: thêm luồng gọi AI mới thì thêm một dòng), hàng đợi kiểm định (`/queue/*`), duyệt và chốt buổi phỏng vấn AI (`/session-reviews/*`, IV-12), KPI chất lượng (`/quality/stats`), `/content/stats`.

### Models (`models/`) — 44 schema

`User`, `Mentor`, `Booking`, `MentorshipRequest`, `MentorKnowledge`, `Payment`, `PayoutRequest`, `Subscription`, `Coupon`, `SepayWebhookEvent`, `Course`, `Enrollment`, `Cart`, `CartOrder`, `CourseQA`, `Review`, `Report`, `CVAnalysis`, `InterviewSession`, `QuestionBank`, `ModerationItem`, `Notification`, `Activity`, `UserEvent`, `SecurityLog`, `CostEvent`, `Achievement` (di sản: không route/service nào dùng từ khi gỡ `/api/achievements` ngày 25/11/2026), `LearningPath`, `LearningPathSession`, `PromptVersion`, `Company`, `CompanyInvite`, `CompanyRubric`, `CandidateProfile`, `CVDocument`, `JobPost`, `Application`, `AIImprovementProposal`, `CompanyPractice`, `CompanyPracticeRound` (CP-02), `Skill`, `RoleSkillProfile` (IV-01), `InterviewScript` (IV-04), `SystemSetting` (IV-18). Export qua `models/index.js`. Chi tiết field: `docs/LOGICAL_ERD.md`, `backend/DATABASE.md`.

Plan và quota lưu trên `User` (`plan`, `planExpiresAt`, quota `cvAnalysisUsed`, `interviewUsed`, …).

### Jobs (`jobs/`)

`bookingReminderJob` (nhắc lịch) · `bookingStaleSweepJob` (20 phút: hủy booking `pending` chưa trả đã qua giờ bắt đầu; gắn `staleFlaggedAt` booking đã trả quá giờ kết thúc + 60 phút; tự chốt `completed` booking đã trả, mentor đã check-in, không tranh chấp, quá giờ kết thúc 24 giờ (A-03); đóng job quá hạn (JB-02); đánh `abandoned` buổi phỏng vấn AI `in_progress` quá 24h (N-07)) · `earningsClearanceJob` (`clearingBalance` → `availableBalance`) · `ttsCleanupJob` · `aiImprovementMinerJob` (mỗi ngày: gom ModerationItem đã xử lý thành đề xuất cải tiến AI + PromptVersion chưa bật, AI-03; ví dụ neo từ rubric ≥ 3 công ty đã đồng ý CO-02 cùng `shrmKey`, AI-18; rồi backtest đề xuất chưa có kết quả trên bộ AI-01, AI-04).

### Middleware

- `authJwt` — verify Bearer JWT, gắn `req.user` / `req.userId`; `optionalAuth`.
- `requireRole(...roles)`, `requireModerator`, `requireEnterprise` (`requireRole.js`), `requireMentor`, `requireAdmin`. **Admin không đi vòng cổng moderator** (cố ý tách vận hành khỏi kiểm định nội dung).
- `rateLimiters`, `injectionRateLimit` (chặn prompt injection), `adminAuditLog`, `asyncHandler`, `errorHandler`, `upload` (multer).
- `User.role`: `customer | mentor | admin | moderator | company_moderator`. Admin gán qua `PATCH /api/users/:id/role` (`ASSIGNABLE_ROLES` không có `admin`).

### Response shape

```js
{ success: true, <key>: data }        // key: user, mentors, bookings, ...
{ success: false, error: "thông báo tiếng Việt" }
```

### Auth & tokens

- Access JWT 15 phút; claim `tv` phải khớp `User.tokenVersion`.
- Refresh token opaque `sessionObjectId:secret`, lưu hash trong `User.authSessions` (tối đa 10 phiên), sống 30 ngày.
- Logout / đổi mật khẩu (`PATCH /api/auth/me`) → `tokenVersion++`, xóa mọi refresh session.
- Sai mật khẩu nhiều lần → `lockUntil`.

---

## Kiến trúc Frontend (`frontend/src/app/`)

```
routes.js     createBrowserRouter (URL thường, không dùng #)
api/          http.js (apiUrl, API_BASE_URL) + module *Api.js theo domain (bookingsApi, cvApi,
              interviewsApi, moderatorApi, adminApi, cartApi, mentorshipRequestsApi, ...)
pages/        auth, home, account, booking, mentors, courses, cv, interview, mentor,
              mentorship, payment, admin, moderator
components/   ui (shadcn), layout, auth, interview, cv, courses, mentor, admin, booking,
              account, profile, reviews, modals, shared, home, brand, decor, legal
hooks/        useAuthSession, useCart, useDIDStream, useFaceAnalysis, useMeetingLiveCapture,
              useNavbarNotifications, usePageAnalytics, useUserPresence, ...
utils/        theo domain: auth/ (auth.js — authFetch, token; requireAuthLoader; roleLoader),
              booking/, course/, cv/, interview/, mentor/, moderator/, plans/, shared/, ...
```

**Auth state:** `localStorage` `prointerview_access_token`, `prointerview_auth`; khôi phục qua `GET /api/auth/me`. `authFetch()` tự gắn Bearer và refresh khi 401.

### Routes chính (`routes.js`)

| Nhóm | Đường dẫn | Bảo vệ |
|:-----|:----------|:-------|
| Công khai (`AppLayout`) | `/`, `/mentors`, `/mentors/:id`, `/courses`, `/courses/:id`, `/pricing`, `/about`, `/blog`, `/terms`, `/privacy`, `/cv-analysis/*` (gồm `best-fit`), `/interview`, `/jobs`, `/jobs/:id` (JB-03), `/company-invite/:token` (nhận lời mời Company Moderator), `/avatar-demo` | `/` chuyển mentor/admin/moderator về khu vực riêng (`roleHomeLoader`); `/achievements`, `/achievements/:id` chỉ còn redirect về `/` |
| Phỏng vấn | `/interview/gender`, `/interview/room`, `/interview/feedback`, `/interview/trial`, `/interview/trial/done` | `requireCustomerAuthLoader` |
| Ứng viên | `/dashboard`, `/my-bookings`, `/mentor-requests`, `/mentor-requests/:requestId`, `/learning-paths`, `/learning-paths/:id` (LP-19), `/my-courses`, `/payment-history`, `/cart`, `/booking`, `/booking/:id`, `/session/:id`, `/review/:sessionId`, `/profile`, `/settings`, `/cvs` (PR-11), `/cvs/:id/edit` (PR-13), `/my-applications` (JB-08), `/company-practices`, `/company-practices/:id` (CP-13) | `requireAuthLoader` + `ProtectedOutlet` |
| Mentor (`MentorArea`) | `/mentor/dashboard`, `schedule`, `requests`, `requests/:requestId`, `learning-paths`, `learning-paths/new`, `learning-paths/:pathId/edit` (`learning-paths/:pathId` chuyển về trang sửa), `finance`, `analytics`, `reviews`, `courses`, `courses/:id/edit`, `meeting-detail/:id`; `/mentor/session-feedback/:sessionId` | như trên |
| Toàn màn hình | `/checkout`, `/courses/:id/learn`, `/meeting/:sessionId`, `/practice-meeting/:practiceId/:roundId`, `/practice-meeting/guest` (công khai, CP-07), `/company/practices/:practiceId/rounds/:roundId/meeting`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/payment-*` | tùy trang |
| Admin | `/admin`, `users`, `users/:id`, `companies`, `companies/:id`, `mentors`, `mentors/pending`, `mentors/:id`, `bookings`, `bookings/check-ins`, `bookings/:id`, `finance/operations`, `transactions`, `payouts`, `course-payments`, `subscription-payments`, `learning-path-payments`, `company-practices` (CP-14), `audit-log`, `analytics`, `reviews`, `support`, `settings` (`/admin/finance` chuyển về `/admin/transactions`; `/admin/achievements`, `/admin/content/questions`, `/admin/interview-metrics` chỉ còn redirect về `/admin`; `content/videos`, `content/courses` redirect sang `/moderator/courses`; nội dung phỏng vấn AI xem ở khu moderator) | `adminLoader` |
| Moderator | `/moderator/queue`, `queue/:id`, `session-reviews`, `session-reviews/:id` (IV-12), `questions`, `interview-scripts` (IV-05), `company-questions` (CO-16), `job-reports` (JB-17), `rubrics`, `quality`, `ai-improvements` (AI-06), `ai-control`, `ai-training-data` (đề xuất bd), `courses` | `createRoleLoader("moderator")` |
| Company Moderator (`CompanyLayout`) | `/company` (`overview`), `questions`, `rubrics`, `jobs`, `jobs/:id/practice` (CP-02), `practices`, `practices/:id`, `practice-finance`, `applications`, `applications/:id` (JB-09) | `createRoleLoader(COMPANY_ROLES)` |

Các trang admin trong `AdminPlaceholders.jsx` (`payouts`, `settings`; `transactions` chỉ re-export từ `AdminTransactions.jsx`) đều gọi API thật; tên file là di sản cũ. Sidebar admin (`components/layout/AdminWorkspaceNav.jsx`): nhóm Tài chính (Giao dịch, Rút tiền, Giải ngân & đối soát) và nhóm Xác nhận chuyển khoản (4 trang xác nhận / hoàn tay theo sản phẩm khi SePay không tự khớp).

Các trang admin `/admin/analytics`, `/admin/users`, `/admin/users/:id` và `UserJourneyPanel.jsx` hiển thị đúng số từ API (N-09 đã gỡ lớp bơm số liệu giả `utils/analytics/mock*.js`). `/admin/analytics` có mục doanh thu theo nguồn (`GET /api/admin/analytics/revenue`, N-08).

---

## Tích hợp bên ngoài

### CV Analysis — Express + Python

- Lịch sử/quota: `api/cvApi.js` → `GET/POST/DELETE /api/cv/analyses`, `GET /api/cv/quota`.
- Phân tích: `POST /api/cv/analyze`, `/analyze/full`, `/analyze/suggestions`, `/analyze/field` (`cvMatch.js` proxy sang Python qua `CV_ANALYZER_URL`). Thiếu/sai → `503`.
- Chế độ "theo lĩnh vực" không còn dữ liệu mẫu: dịch vụ hoặc LLM lỗi (`fallback: true`) → 503, không trừ lượt, không lưu kết quả.
- Gọi Python qua `analyzerFetch` (`services/cvAnalyzerWake.js`), không `fetch` thẳng: hàm này gắn khóa `X-Analyzer-Key`.
- So sánh CV và phân tích chi tiết dùng bản sửa trên web khi đã đủ mục, ngược lại dùng tệp gốc (`utils/cvAnalysisSource.js`).
- Prompt Python chưa có bảng phiên bản: `cv_jd_matching/prompt_versions.py` băm các module có gọi LLM thành `cvp-<hex>`, gửi trong header `X-Prompt-Version`; backend ghi `CVAnalysis.meta.promptVersion`. Thêm module Python gọi LLM thì thêm tên vào `PROMPT_MODULES`. Ứng viên báo sai kết quả → Report `cv_analysis` → ModerationItem `cv_analysis_report` (`services/cvAnalysisReportService.js`).
- Một lần phân tích = một bản ghi `CVAnalysis` (N-11): `/api/cv/analyze*` mở bản ghi `processing` trước khi gọi Python, ghi `completed` (trừ 1 lượt, `quotaCharged`) hoặc `failed`, trả `analysisId`; FE gửi lại `analysisId` ở bậc thử sau và khi `POST /api/cv/analyses`. Đếm hoặc liệt kê phân tích thì trải `CV_ANALYSIS_DONE_FILTER` (`models/CVAnalysis.js`) để bỏ bản ghi đang chạy hoặc lỗi.

### D-ID / ElevenLabs / Cloudinary — Avatar phỏng vấn

Pipeline pre-generated: ElevenLabs TTS (giọng theo gender) → upload audio Cloudinary → D-ID `/talks` lipsync → poll `status=done` → `result_url`. Thiếu ElevenLabs thì D-ID dùng Azure TTS.

- **Baseline (3 câu cố định, `config/baselineQuestions.js`):** `persistVideo: true`, mirror về Cloudinary (`prointerview/avatar-videos/`), cache Redis dùng chung toàn hệ thống.
- **Câu theo kế hoạch (IV-08):** `POST /api/ai/interview/pregenerate` theo `sessionId` + chỉ số câu. Không còn câu follow-up sinh bằng LLM (IV-09).
- ⚠️ `result_url` của D-ID là presigned S3 URL hết hạn ~24h. Chỉ link đã mirror Cloudinary mới cache dài (180 ngày); link gốc chỉ cache 1h (`RAW_DID_URL_FALLBACK_TTL`). Không bao giờ cache link tự hết hạn với TTL dài.
- **Circuit breaker** (`avatarService.js`): mở sau 3 lỗi D-ID liên tiếp, reset sau 5 phút; pregen luôn thử câu đầu trước khi chạy song song.
- Fallback cuối: Web Speech API (TTS trình duyệt) + ảnh tĩnh.
- Trạng thái tổng hợp: `GET /api/ai/config`.
- **Lớp provider (AI-15):** `services/avatarProviders/` (`didProvider`, `elevenLabsVideoProvider`, circuit breaker riêng từng provider), chọn bằng `AVATAR_PROVIDER`. ElevenLabs (`POST /v1/flows/video`, model `creatify-aurora`) nhận ảnh + audio base64, không có Azure TTS dự phòng; `content_url` hết hạn ~1h nên link gốc chỉ cache 30 phút. Cache key có provider + model (D-ID giữ key cũ `did:v3:`); đổi provider thì chạy lại `warmup:baseline-videos`, `warmup:company-videos` và `warmup:interview-videos`. CostEvent video ElevenLabs có kind `avatar_video_elevenlabs`. CostEvent video ghi `metadata.videoScope` (`baseline` · `company_question` · `interview_bank` · `session`, IV-19); cảnh báo render baseline > 6 / tháng chỉ đếm `baseline`, gọi `generateVideoForQuestion` mới thì truyền `videoScope`. Bước trong log `avatar_video_timing` đổi tên `videoCreateMs` / `videoRenderMs`, thêm `provider`, `model`.
- Luồng phỏng vấn (IV-08): `GET /api/interviews/roles` → `POST /sessions/plan-preview` (kỹ năng sẽ được hỏi, không trừ lượt) → `POST /api/interviews/sessions` có `roleCategory` (câu theo kịch bản đã duyệt, lưu `plan`) → `POST /api/ai/interview/pregenerate` theo `sessionId` + chỉ số câu (không nhận chữ tự do; video chỉ chứa câu, lời dẫn `transitionLine` phát riêng bằng video warmup `transitionVideos`, câu đào sâu bằng `probeVideos`, thiếu video mới đọc bằng giọng trình duyệt) → `GET /sessions/:id/room-config` (ngưỡng im lặng + câu nhắc, IV-10) → `PATCH /sessions/:id` mỗi câu (kèm `responseStatus`, `interactionEvents`; xử lý im lặng ở `utils/interview/silenceFlow.js`) + `analyze-face` → `complete` → `evaluate`. Không bao giờ lưu câu hỏi client gửi lên. `roleCategory` bắt buộc (IV-09); không có lời gọi LLM sinh câu hỏi nào từ lúc tạo tới lúc kết thúc buổi. Đánh giá thiếu trường sau 1 lần retry → `ModerationItem` `evaluation_incomplete`. `POST /api/interviews/generate-questions` và `/sessions/:id/generate-followup-questions` trả 410 (IV-09); `generateQuestionsFromText` giữ cho IV-03.

### Thanh toán

Kênh chính thức là **chuyển khoản ngân hàng**: `recordTransferPending` → user `submit-transfer` → SePay webhook (`POST /api/payments/webhook/sepay`) khớp mã `PI…` **hoặc** admin xác nhận → `recordAdminTransferSuccess`. Dùng cho booking, khóa học, giỏ hàng (`CartOrder`, 1 QR cho cả đơn), gói Pro và lộ trình học (Payment `learning_path`, `POST /api/learning-paths/:id/checkout`, LP-10). MoMo/ZaloPay/VNPay chỉ là stub, trả 400 ở production. Thêm khoản thu mới thì tái dùng đường ray này.

### Google Identity

ID token → `POST /api/auth/google`. Vercel cần header `Cross-Origin-Opener-Policy: same-origin-allow-popups` (đã có trong `vercel.json`).

### Jitsi / JaaS

Phòng họp mentor (`/meeting/:sessionId`). Thiếu `JAAS_*` → `meet.jit.si` (giới hạn ~5 phút).

---

## Khái niệm domain chính

### Plans & Quota

| Plan key | Tên | Giá | Ưu đãi booking/khóa |
|:---------|:----|:----|:--------------------|
| `free` | Free | 0 | — |
| `starter_pro` | Pro | 99.000đ/tháng | 5% |
| `elite_pro` | Elite | 199.000đ/tháng | 10% |

Nguồn sự thật: `backend/src/constants/planCatalog.js`.

### Mentor

- User `role=mentor` phải có document `Mentor` (`userId`); hook `User.post("save")` tự tạo. Lệch thì chạy `sync:mentor-profiles`.
- URL công khai dùng `publicId`, không dùng `_id`.
- Thu nhập: `clearingBalance` → (`earningsClearanceJob`, giữ `EARNINGS_HOLD_DAYS` = 7 ngày) → `availableBalance` → payout → `pendingBalance`.
- Giá: booking tính theo `sessionTypes[].price` trước `pricePerHour`, hai chỗ phải khớp (`utils/mentorPricing.js`). Mentor đã duyệt chỉ đổi giá qua `POST /api/mentor/request-price-change` + admin `approve-price`. `PATCH /api/mentors/me`, nộp lại hồ sơ đã duyệt và đồng bộ User → Mentor (`syncMentorProfileFromUser`, chạy cả lúc đăng nhập) không được ghi giá (`mentorPriceApproval.integration.test.js`).

### Bookings

- `status`: `pending → confirmed → in_progress → completed`; ngoài ra `cancelled`, `no_show` (`rescheduled` còn trong enum nhưng không hàm nào ghi).
- `paymentStatus`: `pending | paid | refund_pending | refunded | partial_refund | failed`.
- Ứng viên hủy: `DELETE /api/bookings/:id` (không tạo `PATCH .../cancel`); ứng viên không tự dời lịch.
- Chi tiết mọi chuyển trạng thái: `docs/STATE_MACHINES.md`.

---

## Deployment

| Service | Nơi | Ghi chú |
|:--------|:----|:--------|
| Backend | Render (`render.yaml`, region singapore, `rootDir: backend`) | Health check `/api/health` |
| Frontend | Vercel (`frontend/vercel.json`) | Rewrite `/api/*` và `/uploads/*` → `https://prointerview-backend.onrender.com`; không cần `VITE_API_URL` |
| CV service | Render/Heroku (`Procfile`, `runtime.txt`) | Set `CV_ANALYZER_URL` cho backend |

⚠️ Nhập biến môi trường trên Render **không kèm dấu ngoặc kép** (Render lưu nguyên văn, không strip như dotenv). Đã gặp: `UPSTASH_REDIS_REST_URL` dính dấu `"` → Redis lỗi → toàn bộ avatar pregen trả `null`.

### Quyết định kiến trúc vận hành (V5, 21/06/2026)

1. Trial chỉ 3 câu baseline, chấm điểm nhẹ.
2. MVP chỉ dùng chuyển khoản + SePay, không tích hợp cổng thanh toán.
3. Câu hỏi: ~~3 baseline cố định (free) + 2 follow-up sinh giữa buổi (Pro)~~ — thay bằng kịch bản đã duyệt từ IV-08/IV-09: Free 5 câu chấm + 1 kết thúc, Pro 7 + 1.
4. Redis bắt buộc ở production (`cacheService.js` throw, server fail-fast khi thiếu); Sentry + Slack alert + cost ledger (`CostEvent`).

---

## Capstone FA26 (GFA26SE160) — kế hoạch và quy ước

Công việc hiện tại bám theo đơn đăng ký capstone V4 (`docs/plan/REGISTRATION_V4.md`, GVHD duyệt 30/11/2026). Trước khi code một tính năng mới, đọc:

- **[docs/capstone/TASKS.md](docs/capstone/TASKS.md)**: 107 task, người phụ trách, phụ thuộc, điều kiện "Xong khi", cổng giai đoạn, Definition of Done.
- **[docs/capstone/DECISIONS.md](docs/capstone/DECISIONS.md)**: 14 quyết định đã chốt, công thức chia tiền lộ trình, state machine mới, ánh xạ tên role.
- **[docs/capstone/DESIGN.md](docs/capstone/DESIGN.md)**: thiết kế tham khảo — 11 model mới, 12 model cần sửa, API/màn hình, mục 7 "Bẫy trong code" (đọc trước khi sửa vùng liên quan).

### Quy ước

- **Mã task**: `N` nền tảng · `LP` Learning Path · `CO` Company/Rubric · `PR` Profile/CV · `JB` Job Post/Ứng tuyển · `AI` vòng AI · `QA` · `DOC`. Nhánh `feat/<mã>-<tên-ngắn>`, tên PR mở đầu bằng mã task.
- **Tên role**: code giữ `customer` và `moderator`; UI hiển thị Candidate, Platform Moderator, Company Moderator qua `roleLabel()` trong `frontend/src/app/utils/auth/roleLabels.js` (N-13); không in thẳng `user.role` ra giao diện. Role `enterprise` được đổi thành `company_moderator` (task N-02). Chữ `enterprise` trong `CVAnalysis.planAtTime` là **giá trị gói**, không phải role, không đổi.
- **Tái dùng, không dựng song song**: Booking cho mọi buổi gặp; đường ray chuyển khoản + SePay cho mọi khoản thu; mở rộng router có sẵn (`/api/mentorship-requests`, không tạo `/api/mentor-requests`).
- Thêm loại thông báo mới thì thêm vào `NOTIFICATION_TYPE_GROUPS` (`models/Notification.js`) trước, nếu không Mongoose từ chối bản ghi và `deliverNotification` chỉ log lỗi. Ref mới trong `metadata` cũng phải khai báo (sub-document strict). FE chọn icon theo tiền tố trong `utils/shared/notificationKind.js`. Thông báo người dùng tắt được thì truyền khóa theo role người nhận (`customerPrefKey`, `mentorPrefKey`, `moderatorPrefKey`, `companyPrefKey`, `adminPrefKey`) vào `deliverNotification`; khóa khai báo ở `constants/notificationPrefs.js` và `frontend/src/app/pages/account/notificationPrefsConfig.js` (trang Cài đặt chỉ hiện thông báo của role đó).

### Bẫy trong code (đã kiểm tra 18/11/2026)

| Chỗ | Bẫy | Cách xử lý |
|:----|:----|:-----------|
| `backend/src/models/Booking.js` (index `mentorshipRequestId_regular_unique`) | Đã sửa ở LP-02: chỉ chặn trùng booking thường (`REQUEST_UNIQUE_SESSION_TYPES`), buổi `assessment` không bị chặn; booking lộ trình không gắn `mentorshipRequestId` | Đổi index trên Booking thì phải chạy `npm run db:sync-booking-indexes` trên DB thật (production đã chạy 18/11/2026). Chạy DB khác `.env` dùng `TARGET_MONGO_URI` (`loadEnv` ghi đè `MONGO_URI`); trên PowerShell dùng lệnh `:dry`, không dùng `-- --dry-run` |
| `services/mentorEarningsService.js:21` | `mentorNetFromBooking` = `totalAmount − platformFee`, không đọc `platformFeeRate` | Booking nào không qua checkout thường phải ghi sẵn `platformFee`: booking lộ trình / buổi 0đ dùng `learningPathBookingMoney()` / `assessmentBookingMoney()` trong `utils/learningPathBookingMoney.js` (LP-04) |
| `controllers/adminController.js` `getPlatformFinanceSummary` | Cộng mọi booking `paid` vào doanh thu | Đã loại booking lộ trình và buổi 0đ bằng `EXCLUDE_LEARNING_PATH_BOOKINGS` (LP-04); báo cáo doanh thu booking mới cũng phải loại như vậy |
| `jobs/bookingStaleSweepJob.js` | Hủy mọi booking `pending` chưa trả tiền đã qua giờ bắt đầu | Booking không cần thanh toán riêng phải tạo với `paymentStatus: "paid"` |
| `services/bookingsService.js` (`cancelMyBooking`, `cancelMentorBooking`, `processBookingNoShow`, `resolveMentorCancelBooking`) | Booking `paid` bị hoàn tiền / sinh rebook credit theo từng buổi | Đã chặn ở LP-22: `isLearningPathOrAssessmentBooking()` → `closeLearningPathOrAssessmentBooking()` (không hoàn tiền, không credit, buổi lộ trình quay về `planned`). Luồng hủy/hoàn tiền mới cũng phải kiểm tra hàm này |
| `LearningPathSession` + Booking lộ trình (LP-12) | Tạo Booking lộ trình bằng tay (seed, task khác) dễ quên gắn `learningPathSessionId`, quên giữ buổi, hoặc mở buổi khi buổi trước chưa đạt | Đặt lịch qua `scheduleLearningPathSession` (`services/learningPathSessionsService.js`); buổi nào đang mở tính bằng `findSchedulableSession` (`utils/learningPathSchedule.js`). Buổi `planned` tạo ra (học lại) **mở đặt lịch ngay** nếu là lần học mới nhất của `order` đó; buổi bổ sung có phí phải tạo ở `pending_payment` (LP-13). Ghi kết quả buổi qua `recordLearningPathSessionOutcome`, không sửa `outcome` bằng tay |
| Booking của ứng viên (mọi luồng tạo / dời giờ) | Unique index `mentorId + date + timeSlot` chỉ chặn trùng **cùng mentor, cùng giờ bắt đầu**; ứng viên vẫn đặt được 2 mentor chồng giờ, hoặc 19:00 và 19:30 | Gọi `findCandidateBookingConflict` (`services/bookingConflictService.js`) trước khi tạo hoặc đổi giờ booking; trả `candidateConflictMessage` cho ứng viên, `MENTEE_BUSY_MESSAGE` cho mentor (không lộ lịch). Luồng tạo booking mới cũng phải gọi. Hàm này xét cả vòng luyện công ty `proposed` và `scheduled` (`CompanyPracticeRound`, CP-03); HR xếp vòng / ứng viên xác nhận thì truyền `excludeRoundId`. Lịch mentor và lịch gói công ty dùng chung `utils/availability.js` (`dayOfWeek` 0 = Thứ Hai); công ty chưa khai báo lịch thì không giờ nào mở (`openWhenUndeclared: false`). Test tạo nhiều buổi cho cùng ứng viên phải cách nhau ≥ thời lượng buổi |
| `services/sepayWebhookService.js` | `findPendingTargets` chỉ nhận cart, booking, booking_group, course, subscription, learning_path (LP-10), company_practice (CP-06); `parsePiOrderFromText` chỉ nhận mã `PI…` | Loại thanh toán mới cần target riêng, thêm vào `TRANSFER_REFERENCE_MODELS` (`paymentsService.js`), `PAYMENT_TYPES` (`Payment.js`), `SEPAY_ENTITY_TYPES` (`SepayWebhookEvent.js`), và sinh mã bằng `generatePiOrderRef()` (`utils/orderRef.js`). Mẫu đầy đủ: `services/learningPathPaymentService.js` (bản thứ hai: `companyPracticePaymentService.js`) |
| `services/mentorshipRequestsService.js` `resolveRequestBooking` | Trước LP-05 chỉ cho tạo booking khi `request.status === "selected"` | Đã sửa ở LP-05: dùng `REQUEST_MENTOR_CHOSEN_STATUSES` (`selected`, `assessing`, `path_proposed`). Thêm status mới sau khi chọn mentor thì thêm vào hằng số này |
| `InterviewSession.questions` (phiên cũ và mới) | Phiên trước IV-08 có `source` `baseline` / `llm_followup` / `company` theo vị trí "3 baseline + 2 follow-up"; phiên mới có `source` `plan` / `company`, số câu theo kịch bản. IV-09 đã gỡ `generateFollowUpQuestions` | Đọc câu theo `questions[].source`, không theo vị trí; số câu free xem được dùng `freeQuestionCountOf` |
| `services/moderationQueueService.js` (`createItemForReport`, `listQueue`, `getQueueItem`, `claimItem`, `resolveItem`) | Đã sửa ở JB-04: `createItemForReport` chỉ nhận report AI (loại khác ném lỗi, trước đây thành `evaluation_report`). Hàng đợi mặc định và KPI hàng đợi chỉ lấy `HITL_QUEUE_TYPES` (3 loại phỏng vấn, AI-08; thêm `cv_analysis_report`, đề xuất bd); xem / nhận / xử lý và lọc `type` rõ ràng dùng `QUEUE_ITEM_TYPES` (thêm `job_post_report`, JB-04); `course_prescreen` (AI-08) không đi qua hàng đợi | Loại item mới tạo ở service riêng (mẫu: `jobPostModerationService.js`), thêm vào `MODERATION_ITEM_TYPES`, và quyết định có thêm vào `QUEUE_ITEM_TYPES` không; trang support admin lọc theo `MODERATOR_REPORT_TARGET_TYPES` |
| `models/QuestionBank.js` | `orgId` đang `ref: "Organization"` (model không tồn tại); `status` đã có `draft`, `rejected`; `roleCategory` đã có index | Đổi ref sang `"Company"`; dùng lại field có sẵn, không thêm field mới |
| `config/roleCategories.json` | Trước 22/11/2026 mỗi nơi tự đặt `roleCategory` (phỏng vấn AI dùng key của `ROLE_COMPETENCY_MAP`, khu công ty dùng danh sách riêng ở FE) nên câu hỏi, rubric, job không khớp nhau | BE kiểm bằng `isValidRoleCategory` (`services/roleCategories.js`), FE đọc `GET /api/role-categories` (hook `useRoleCategories`). Map sang phỏng vấn AI qua `interviewRole`. Không đặt danh sách vị trí riêng trong code |
| `config/competencies.json` (LP-01) | Đặt danh sách năng lực riêng, hoặc chỉ kiểm key bằng regex, thì lưu được key không có trong bộ tiêu chí: chấm điểm, `suggestOutcome` và hồ sơ năng lực không tra được | Backend kiểm bằng `isValidCompetencyKey`; frontend đọc `GET /api/competencies`. Quy tắc đầy đủ: DECISIONS.md mục "Bộ tiêu chí năng lực SHRM/DDI (LP-01)" |
| `CandidateProfile.competencies` (PR-06) | Ghi tay năng lực (seed, service khác) hoặc dùng key ngoài LP-01 (`technical_mastery`) thì lần gộp sau xóa mất, hoặc JB-05 / AI-10 / LP-23 đọc sai. `evidenceCount = 0` hoặc `level = null` nghĩa là "Chưa đủ dữ liệu", không phải mức thấp | Ghi qua `recomputeCompetencyProfile` / `scheduleCompetencyRecompute` (`services/competencyProfileService.js`) sau sự kiện tạo nguồn mới; đọc thì kiểm `evidenceCount > 0` trước khi dùng `level` |
| `CompanyPracticeRound.events` | Lịch sử vòng luyện (ai làm gì, lúc nào, cả việc của ứng viên và việc vào phòng) dùng để chặn ghi vắng sai và xử lý tranh chấp; nhật ký thao tác `adminAuditLog` không thay được vì chỉ ghi người nội bộ / đối tác và bỏ GET | Thêm thao tác mới trên vòng luyện thì gọi `logRoundEvent` (`services/companyPracticeRoundEvents.js`); không `$set` thẳng `events` |
| `InterviewSession` | Câu baseline 1, 2 có `competencyId` (`communication`, `problem_solving`) từ PR-06, câu 3 để trống; session cũ có `competencyId = ""` thì tra theo nội dung bằng `baselineQuestionByText`; `moderatorOverride` và `evaluationIncomplete` nằm trên `answers[i]`, không nằm trên `feedback.perQuestion[i]`; `shrmLevel` rỗng (`""`) khi LLM trả mức lạ hoặc thiếu (AI-13 đã bỏ fallback `"proficient"`); `feedback.perQuestion[i].badge` khi đó cũng trống | Quy đổi điểm AI sang mức bằng `aiAnswerToLevel(item, { answer })`, không đọc `shrmLevel`; FE hiện mức rỗng là "Chưa đủ dữ liệu" (`shrmLevelCounts`, `SHRM_NO_DATA_LABEL`) |
| `backend/src/prompts/*.js` (AI-02) | Sửa thẳng chữ prompt trong code: production vẫn chạy bản trong DB, Quality Dashboard không tách được version | Tạo `PromptVersion` mới rồi `activate`; `db:sync-prompt-versions` cảnh báo khi template trong DB khác code ở cùng version. Loader lỗi thì dùng bản mặc định, `promptVersion` ghi theo bản thực sự chạy |
| `Skill.aliases` / `RoleSkillProfile` (IV-01) | Cùng một alias (`api`, `sql`, `rest`, `express`) thuộc nhiều skill ở nhiều vai trò; tra alias trên toàn bảng `skills` thì CV Backend khớp cả skill QA/Frontend. Sửa skill trực tiếp trong DB thì lần đồng bộ sau ghi đè | Khớp CV/JD cho buổi phỏng vấn qua `matchSkillsForInterview` / `matchCvJdSkills` (`services/interviewSkillMatchingService.js`, IV-06: ưu tiên A/B/C kèm bằng chứng), dựng trên `buildRoleAliasIndex(profile, skills)` (`utils/skillAliasMatcher.js`), chỉ trong kỹ năng của hồ sơ vai trò. Sửa dữ liệu ở `data/interview/fresher/*.json` rồi chạy `db:sync-interview-skills`; đổi alias thì chạy lại `interview:skill-coverage`. Chọn câu cho buổi qua `planInterviewSession` / `buildInterviewPlan` (`services/interviewPlanService.js`, IV-07): hàm thuần nhận `rng` (`utils/seededRng.js`), chỉ câu `approved`, thiếu câu thì ghi `questionGaps`, không tự chọn câu ở nơi khác |
| `InterviewSession.feedback` / `aiDraftEvaluation` / `finalEvaluation` (IV-11) | Buổi theo kịch bản (`evaluationStatus` khác null) không có `feedback`; AI chấm nháp vào `aiDraftEvaluation` (chỉ moderator xem), kết quả hiện cho ứng viên / mentor / doanh nghiệp là `finalEvaluation` sau khi moderator chốt. Đọc thẳng `feedback.perQuestion` thì bỏ sót buổi mới, đọc `aiDraftEvaluation` thì lộ bản nháp | Đọc kết quả qua `visibleEvaluation(session)` / `VISIBLE_EVALUATION_FILTER` (`utils/sessionEvaluation.js`); trả buổi cho ứng viên qua `candidateSessionView`. Chấm nháp qua `runDraftEvaluation` / `startDraftEvaluation` (`services/interviewEvaluationService.js`); test đợi bằng `settleDraftEvaluations` |
| `CVDocument.fileUrl`, `cvFileUrl` / `jdFileUrl` (Booking, CVAnalysis) | Cloudinary chặn giao PDF qua link công khai (401 "deny or ACL failure"): tải hoặc trả thẳng link trong DB thì CV không đọc / không mở được | Đọc hoặc trả FE qua `utils/cloudinaryRawFile.js` (`cvVaultFileUrl`, `cvAttachmentFileUrl`, `signedRawFileUrl`): link có chữ ký, hạn 6 giờ. DB chỉ lưu link gốc. Link do client gửi không được ký thư mục kho CV `prointerview/cv` |
| Script trong `src/scripts/` được test import | `import "../config/loadEnv.js"` ở đầu file nạp `.env` với `override: true`, ghi đè `JWT_SECRET` và biến của môi trường test → test HTTP lỗi 401 | Nạp `loadEnv` trong `main()` (xem `syncPromptVersions.js`) |

---

## Quy tắc phát triển

### Khi thêm API mới

1. Model (export ở `models/index.js`) → service (nếu có logic) → controller → route gắn `authJwt` + `requireRole(...)`.
2. Mount router trong `backend/src/app.js` nếu là prefix mới; ưu tiên mở rộng router có sẵn.
3. Test integration trong `backend/src/integration/` (`test:node` tự nhận theo glob).
4. Cập nhật `API_INDEX.md` (Phần A) và `ROADMAP.md`. Model mới → `docs/LOGICAL_ERD.md`, `backend/DATABASE.md`, `docs/database/prointerview_schema.mongodb.js`. Enum `status` mới → `docs/STATE_MACHINES.md`, và kiểm tra các job trong `backend/src/jobs` có lọc theo status đó không.

### Khi nối FE với API

1. Thêm/sửa hàm trong `frontend/src/app/api/*Api.js` tương ứng.
2. Dùng `apiUrl(path)` từ `api/http.js`, không hardcode URL.
3. Route cần đăng nhập dùng `authFetch()` từ `utils/auth/auth.js`.
4. Không đưa dữ liệu giả hay state demo vào màn hình.
5. Giao diện theo `docs/UI_STYLE_GUIDE.md` (màu, cỡ chữ, bo góc, nút, form, sáng/tối); xong thì chạy danh sách kiểm mục 18.

### Conventions

- Response `{ success: true, <key> }` / `{ success: false, error }`, thông báo lỗi tiếng Việt.
- Mentor public URL dùng `publicId`.
- Hủy booking: `DELETE /api/bookings/:id`. Đổi mật khẩu: `PATCH /api/auth/me`.
- Script seed/reset nguy hiểm dùng `scripts/_devOnlyGuard.js` để chặn production.

---

## Tài liệu liên quan

| File | Nội dung |
|:-----|:---------|
| `docs/capstone/TASKS.md` | Kế hoạch 107 task capstone FA26, phân công, cổng giai đoạn |
| `docs/capstone/DECISIONS.md` | 14 quyết định thiết kế capstone, chia tiền lộ trình, state machine mới |
| `docs/capstone/DESIGN.md` | Thiết kế tham khảo capstone: model mới/sửa, API và màn hình, bẫy trong code |
| `ROADMAP.md` | Endpoint theo phase, trạng thái ✅/📋 |
| `API_INDEX.md` | Contract đầy đủ: Phần A (đang chạy), B (ngoài Express), C (roadmap) |
| `backend/DATABASE.md` | Schema MongoDB chi tiết từng field |
| `docs/SYSTEM_OVERVIEW.md` | Sơ đồ kiến trúc tổng quan |
| `docs/LOGICAL_ERD.md` | Logical ERD các collection + ràng buộc/unique index |
| `docs/database/prointerview_schema.mongodb.js` | Script mongosh tạo collection + validator + index |
| `docs/STATE_MACHINES.md` | State machine các field `status` + hàm/endpoint gây chuyển trạng thái |
| `docs/ACTIVITY_DIAGRAMS.md` | Activity diagram 9 luồng nghiệp vụ chính |
| `docs/report/` | SRS, SDD, đăng ký capstone, kiểm thử |
| `POSTMAN_TESTING.md` | Hướng dẫn test API với Postman |


## Kế hoạch capstone (docs/plan/)

- Phạm vi đã đăng ký: docs/plan/REGISTRATION_V4.md (V4, GVHD duyệt 30/11/2026, thay V3; V3 và V2 giữ để đối chiếu). Mã REQ: docs/plan/REQUIREMENTS.md.
- Tiến độ và task: docs/plan/TASKS.md (nguồn đúng duy nhất). Quyết định: docs/plan/DECISIONS.md. Thiết kế và bẫy: docs/plan/DESIGN.md.
- Thứ tự đọc trước mỗi task: REQUIREMENTS.md → TASKS.md → DECISIONS.md → DESIGN.md.
- Mỗi task gắn ít nhất một mã REQ. Task không có REQ: dừng và báo.
- Việc phát sinh: phân loại bat-buoc / chi-tiet / ngoai-don / no-ky-thuat (START_HERE.md mục "Luật task phát sinh"). Không tự thêm task vào bảng chính; ghi vào "Đề xuất thay đổi kế hoạch".
- Chỉ làm đủ cột "Xong khi". Không mở rộng sang REQ khác trong cùng PR.
- Tài liệu và code mâu thuẫn: tin code, ghi đề xuất, không tự đổi phạm vi.
- Tên role: code customer / mentor / admin / moderator / company_moderator; báo cáo Candidate / Mentor / Admin / Platform Moderator / Company Moderator.
- Repo có 2 agent (Claude Code và Gemini trong Antigravity). Luật cho Gemini nằm ở AGENTS.md; sửa luật kế hoạch thì sửa cả hai file.
- Một task chỉ một agent làm: task đang Doing hoặc Review thì dừng và báo.
- Sửa TASKS.md, REQUIREMENTS.md, DECISIONS.md: pull nhánh chính trước, chỉ sửa dòng của task mình và thêm dòng mới vào cuối bảng, không định dạng lại bảng.
- Mô tả PR có 2 dòng: "REQ: <mã, mã>" và "Agent: Claude".