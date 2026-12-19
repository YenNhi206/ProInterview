# Lộ trình phát triển ProInterview (BE theo FE)

**Base URL API:** `/api` · **Auth:** `Authorization: Bearer <jwt>` (JWT Express), trừ route ghi rõ public/webhook.

## Nền RBAC — role `moderator` và `enterprise` (đã có)

- ✅ BE: `User.role` mở rộng thành `customer | mentor | admin | moderator | enterprise`; middleware `requireRole(...roles)` + `requireModerator` / `requireEnterprise` trong `backend/src/middleware/requireRole.js`.
- ✅ BE: router `/api/moderator` (`routes/moderator.js`), gắn `moderatorAuditLog` (`moderator_action`) nên thao tác moderator hiện ở `/admin/audit-log`, lọc riêng bằng `?actor=moderator`.
- ✅ BE: **duyệt khóa học chuyển từ admin sang moderator** — `/api/admin/courses/*` đã bỏ, thay bằng `/api/moderator/courses/*`. Cổng moderator cố ý KHÔNG cho admin đi vòng.
- ✅ BE: model `QuestionBank` (`models/QuestionBank.js`) — substrate dùng chung cho kiểm duyệt ngân hàng câu hỏi (Moderator) và interview template của tổ chức (Enterprise, qua `orgId`).
- ✅ BE: `setRoleByAdmin` gán được `moderator` / `enterprise` (`ASSIGNABLE_ROLES`); không gán được `admin` qua API.
- ✅ FE: khu vực `/moderator` (`pages/moderator/ModeratorLayout.jsx`) + `createRoleLoader` trong `utils/auth/roleLoader.js`; `/admin/content/courses` redirect sang `/moderator/courses`.
- ✅ Test: `src/integration/rbacRoles.integration.test.js` khóa ma trận quyền; `courseUpdateApproval` xác nhận admin nhận 403.
- 📋 Còn lại cho package Moderator: `ModerationFlag` (review queue), API ngân hàng câu hỏi, audit CV–JD matching, quality dashboard.
- 📋 Còn lại cho package Enterprise: model `Organization` + `CreditWallet` (credit là **trục riêng**, không phải giá trị của `plan`), cohort, candidate pipeline, talent pool.

---

## Tích hợp BookingMentorPlatform — giỏ hàng và rà soát booking

- ✅ BE + FE: giỏ khóa học lưu MongoDB, thêm/xóa từ trang khóa học, huy hiệu trên navbar và trang `/cart`.
- ✅ BE + FE: checkout nhiều khóa bằng một QR, áp dụng ưu đãi gói/coupon; khôi phục đơn sau reload, tự hết hạn, xác nhận SePay hoặc admin cho toàn đơn.
- ✅ BE: `CartOrder` lưu tổng tiền và danh sách cố định, ledger từng khóa, chống tạo trùng/ghi có trùng; mở tiếp quyền học khi có gián đoạn sau nhận tiền.
- ✅ BE + FE: job rà soát booking mỗi 20 phút, thời gian đệm 60 phút sau giờ kết thúc, thông báo một lần và bộ lọc/cảnh báo admin.
- Contract: `GET /api/cart`, `POST /api/cart/items`, `DELETE /api/cart/items/:courseId`, `POST /api/cart/checkout`, `GET /api/cart/orders/:id`, `POST /api/admin/cart-orders/:id/confirm-transfer` — xem [`API_INDEX.md`](./API_INDEX.md).
- Không áp dụng các thay đổi khác của repo nguồn (gói Student/Professional, bỏ AI interview, app mobile, giữ tiền mentor).

Nguyên tắc: **đối chiếu từng màn** trong `frontend/src/app/pages/` *(nhóm theo thư mục: `auth/`, `booking/`, `mentor/`, …)* → implement endpoint dưới đây rồi nối `fetch` trong FE.

### Đồng bộ với `API_INDEX.md`

Hai file dùng **cùng contract**: mọi endpoint 📋 trong các bảng phase bên dưới đều có bản tổng hợp phẳng trong **[`API_INDEX.md`](./API_INDEX.md) — Phần C** (C.1–C.13). Ngược lại, mọi dòng Phần C đều được gán phase ở đây (hoặc mục *Bổ sung auth / mentor*).

| | `ROADMAP.md` | `API_INDEX.md` |
|:--|:-------------|:---------------|
| **Roadmap** | Bảng theo **phase + màn FE** | **Phần C** — cùng path/method |
| **Đã chạy** | Bảng “API đã có” | **Phần A** |
| **Ngoài Express** | Ghi nhắc Supabase / D-ID | **Phần B** |

Khi merge xong một route: cập nhật **Phần A** trong `API_INDEX`, đổi **📋 → ✅** ở đây.

---

## Ký hiệu

| Ký hiệu | Ý nghĩa |
|:--------|:--------|
| ✅ | Đã có route trong Express (chi tiết `API_INDEX.md` Phần A / file `routes/`) |
| 📋 | Chưa có route — cần code backend |
| 🔧 FE | Backend ✅ nhưng FE chưa nối đầy đủ hoặc còn fallback mock/Supabase |
| ✅ FE | FE đã gọi API Express cho luồng chính |
| `[AUTH]` | Cần đăng nhập |
| `[MENTOR]` | `role === "mentor"` |
| `[ADMIN]` | `role === "admin"` |
| `[MODERATOR]` | `role === "moderator"` — admin KHÔNG đi vòng được |
| `[ENTERPRISE]` | `role === "enterprise"` |

**Lưu ý:** Cột **Trạng thái** trong Phase 1–4 = **backend**. Tiến độ tích hợp FE: xem [Trạng thái Frontend](#trạng-thái-frontend-theo-domain).

---

## API đã có (Express) — tóm tắt nhanh

| Method | Endpoint | Ghi chú |
|:-------|:-----------|:--------|
| POST | `/api/auth/register` | |
| POST | `/api/auth/login` | |
| POST | `/api/auth/google` | |
| POST | `/api/auth/refresh` | |
| GET | `/api/auth/me` | `[AUTH]` |
| PATCH | `/api/auth/me` | `[AUTH]` — profile + đổi mật khẩu |
| POST | `/api/auth/logout` | `[AUTH]` |
| DELETE | `/api/auth/me` | `[AUTH]` |
| GET | `/api/auth/sessions` | `[AUTH]` |
| DELETE | `/api/auth/sessions/:sessionId` | `[AUTH]` |
| GET | `/api/mentors` | Public |
| GET | `/api/mentors/:id` | Public |
| GET | `/api/health` | |
| GET | `/api/users/dashboard-stats` | `[AUTH]` |
| PUT | `/api/users/me/consent/camera` | `[AUTH]` — đồng ý/rút lại camera phỏng vấn AI |
| PATCH | `/api/users/:id/role` | `[ADMIN]` — gán role (vd. mentor) |
| GET | `/api/admin/stats` | `[ADMIN]` |
| GET | `/api/admin/users` | `[ADMIN]` |
| GET | `/api/admin/users/:id` | `[ADMIN]` — chi tiết user + stats |
| GET | `/api/admin/bookings` | `[ADMIN]` |
| GET | `/api/admin/bookings/:id` | `[ADMIN]` — chi tiết booking |
| GET | `/api/admin/mentors` | `[ADMIN]` |
| GET | `/api/admin/mentors/:id` | `[ADMIN]` — chi tiết mentor |
| GET | `/api/admin/reports` | `[ADMIN]` |
| PATCH | `/api/admin/reports/:id` | `[ADMIN]` — cập nhật trạng thái báo cáo |
| PATCH | `/api/admin/users/:id/status` | `[ADMIN]` |
| PATCH | `/api/admin/mentors/:id/status` | `[ADMIN]` |
| POST | `/api/auth/presence` | `[AUTH]` — heartbeat trạng thái online |
| POST | `/api/analytics/events` | `[AUTH]` — ghi page view / hành động |
| GET | `/api/admin/analytics/user-behavior` | `[ADMIN]` — funnel / hành vi nền tảng |
| GET | `/api/admin/analytics/users/:id/journey` | `[ADMIN]` — hành trình từng user |
| GET | `/api/admin/analytics/revenue` | `[ADMIN]` ✅ — doanh thu theo nguồn: booking, khóa, gói, lộ trình (N-08) |
| PATCH | `/api/bookings/mentor/:id/check-in` | `[AUTH][MENTOR]` — webcam trước phòng họp |

Các nhóm endpoint theo phase (bookings, payments, plans, courses, enrollments, mentor, reviews, reports, notifications, …): xem **bảng Phase 1–4** bên dưới — cột **Trạng thái (BE)** đã đồng bộ với code hiện tại.

**Mở rộng sau Phase 4:** auth email, booking/payment CK, admin finance, `/api/ai/*`, **user presence**, **platform analytics** — xem [Phase 5 — Mở rộng](#phase-5--mở-rộng-đã-có-trong-code).

**Ngoài Express:** Avatar — D-ID qua FE (`useDIDStream`) và/hoặc proxy `/api/ai/*` (`API_INDEX.md` phần B). **CV:** Express `/api/cv/analyses` + proxy `/api/cv/analyze*` → Python `cv_jd_matching` (FE: `cvApi.js`, `CVAnalysis.jsx`).

---

## Phase 1 — Booking + thanh toán + dashboard (ưu tiên khách hàng)

**FE cần nối:** `Booking.jsx`, `SessionDetail.jsx`, `Checkout.jsx`, `Dashboard.jsx`

| Trạng thái (BE) | Method | Endpoint | Auth | Mô tả ngắn |
|:----------------|:-------|:---------|:-----|:-----------|
| ✅ | POST | `/api/bookings` | `[AUTH]` | Tạo lịch: `mentorId`, `date`, `timeSlot`, `sessionType`, `notes`, `price`… (khớp `Booking.jsx`) |
| ✅ | GET | `/api/bookings` | `[AUTH]` | Danh sách booking của user hiện tại |
| ✅ | GET | `/api/bookings/:id` | `[AUTH]` | Chi tiết 1 booking (session detail) |
| ✅ | DELETE | `/api/bookings/:id` | `[AUTH]` | Hủy — cập nhật `status` (vd. `cancelled`), giữ bản ghi nếu cần lịch sử |
| ✅ | PATCH | `/api/bookings/:id/reschedule` | `[AUTH]` | Dời lịch — body khớp reschedule trong schema `Booking` |
| ✅ | POST | `/api/payments/initiate` | `[AUTH]` | Tạo đơn MoMo/ZaloPay sandbox → trả `qr` / `payUrl` cho `Checkout.jsx` |
| ✅ | POST | `/api/payments/webhook/momo` | *(server secret / IP whitelist)* | Xác nhận thanh toán — **stub, trả 400 ở production** |
| ✅ | POST | `/api/payments/webhook/zalopay` | *(tương tự)* | Stub, trả 400 ở production |
| ✅ | POST | `/api/payments/webhook/sepay` | `Authorization: Apikey SEPAY_WEBHOOK_API_KEY` | Webhook tiền vào TPBank — tự xác nhận đơn `PI…` |
| ✅ | GET | `/api/payments/transfer-status` | Bearer JWT | Poll trạng thái CK (checkout SePay) |
| ✅ | GET | `/api/payments/history` | `[AUTH]` | *(tuỳ chọn)* Lịch sử giao dịch |
| ✅ | GET | `/api/plans/current` | `[AUTH]` | Plan + quota — khớp `Pricing` / hiển thị sau checkout |
| ✅ | POST | `/api/plans/activate` | `[AUTH]` | Kích hoạt plan sau payment (hoặc gộp vào webhook) |
| ✅ | POST | `/api/plans/cancel` | `[AUTH]` | Hủy / downgrade plan (khớp C.11) |
| ✅ | GET | `/api/users/dashboard-stats` | `[AUTH]` | Số liệu tổng hợp cho `Dashboard.jsx` (thay `mockData`) |

**Gợi ý model:** `backend/src/models/Booking.js`, `Payment.js`, `User.plan` (đã có field trên User).

---

## Phase 2 — Mentor vận hành + review + báo cáo

**FE cần nối:** `MentorDashboard`, `MentorSchedule`, `MentorMeetingDetail`, `MeetingRoom`, `MentorFinance`, `MentorAnalytics`, `MentorReviews`, `ReportMentorModal`

| Trạng thái (BE) | Method | Endpoint | Auth | Mô tả ngắn |
|:----------------|:-------|:---------|:-----|:-----------|
| ✅ | GET | `/api/bookings/mentor/list` | `[AUTH][MENTOR]` | Booking của mentor đăng nhập |
| ✅ | PATCH | `/api/bookings/:id/confirm` | `[AUTH][MENTOR]` | Xác nhận |
| ✅ | PATCH | `/api/bookings/:id/complete` | `[AUTH][MENTOR]` | Hoàn thành |
| ✅ | PATCH | `/api/bookings/:id/notes` | `[AUTH][MENTOR]` | Ghi chú sau buổi |
| ✅ | POST | `/api/bookings/:id/review` | `[AUTH]` | Alias gửi review theo booking — body `{ rating, comment?, tags? }` |
| ✅ | GET | `/api/mentors/:id/availability` | Public hoặc `[AUTH]` | Lịch rảnh (khớp C.2) |
| ✅ | GET | `/api/mentors/:id/reviews` | Public | Review theo mentor (khớp C.2) |
| ✅ | PATCH | `/api/mentors/me` | `[AUTH][MENTOR]` | Profile mentor (khớp C.2) |
| ✅ | PATCH | `/api/mentors/me/availability` | `[AUTH][MENTOR]` | Lịch rảnh (khớp C.2) |
| ✅ | PATCH | `/api/mentors/me/availability/block` | `[AUTH][MENTOR]` | Chặn ngày (khớp C.2) |
| ✅ | GET | `/api/mentor/dashboard` | `[AUTH][MENTOR]` | KPI — thay `mentorMockData` dashboard |
| ✅ | GET | `/api/mentor/finance` | `[AUTH][MENTOR]` | Thu nhập — thay `MentorFinance` mock |
| ✅ | GET | `/api/mentor/analytics` | `[AUTH][MENTOR]` | *(tuỳ chọn)* Biểu đồ |
| ✅ | POST | `/api/mentor/payout` | `[AUTH][MENTOR]` | Yêu cầu chi trả (khớp C.12) |
| ✅ | GET | `/api/reviews` | Public hoặc `[AUTH]` | Query: `?targetType=mentor&targetId=` — list review |
| ✅ | GET | `/api/reviews/mine` | `[AUTH]` | Đánh giá của user cho `targetType` + `targetId` |
| ✅ | POST | `/api/reviews` | `[AUTH]` | Tạo review sau session — thay `saveReview` local |
| ✅ | PATCH | `/api/reviews/:id/reply` | `[AUTH][MENTOR]` | Mentor trả lời |
| ✅ | DELETE | `/api/reviews/:id` | `[AUTH]` | Xóa review (owner / policy) |
| ✅ | GET | `/api/admin/reviews` | `[AUTH][ADMIN]` | Moderation — `?targetType`, `?visible`, `?limit` |
| ✅ | PATCH | `/api/admin/reviews/:id/visibility` | `[AUTH][ADMIN]` | Ẩn/hiện + recalc stats |
| ✅ | POST | `/api/reports` | `[AUTH]` | Báo cáo mentor — modal report; chỉ người có buổi hẹn / lộ trình / khóa học với mentor, 1 báo cáo đang mở mỗi mentor (409), báo admin |
| ✅ | GET | `/api/reports/mentor-eligibility/:mentorId` | `[AUTH]` | Có được báo cáo mentor không (ẩn nút trên hồ sơ) |

---

## Phase 3 — Khóa học + ghi danh + tiến độ

**FE cần nối:** `Courses.jsx`, `CourseDetail.jsx`, `CourseLearning.jsx`, `MentorCourseManagement`, `MentorCourseEdit`

| Trạng thái (BE) | Method | Endpoint | Auth | Mô tả ngắn |
|:----------------|:-------|:---------|:-----|:-----------|
| ✅ | GET | `/api/courses` | Public | List + filter (khớp `Courses.jsx`) |
| ✅ | GET | `/api/courses/:id` | Public | Chi tiết — thay `getCourseById` tĩnh |
| ✅ | POST | `/api/courses/:id/enroll` | `[AUTH]` | Ghi danh — thay `localStorage` enroll |
| ✅ | GET | `/api/enrollments/my` | `[AUTH]` | Khóa học của tôi |
| ✅ | PATCH | `/api/enrollments/:id/progress` | `[AUTH]` | Cập nhật bài học đã xem — thay `PROGRESS_KEY` |
| ✅ | GET | `/api/enrollments/:id/certificate` | `[AUTH]` | URL / metadata chứng chỉ (khớp C.7) |
| ✅ | GET | `/api/courses/:id/lessons/:lessonId` | `[AUTH]` | *(tuỳ thiết kế)* Nội dung bài |
| ✅ | GET | `/api/courses/:id/lessons/:lessonId/qa` | `[AUTH]` | Danh sách Q&A bài học (học viên) |
| ✅ | POST | `/api/courses/:id/lessons/:lessonId/qa` | `[AUTH]` | Gửi câu hỏi — thay `localStorage` Q&A |
| ✅ | GET | `/api/courses/:id/lessons/:lessonId/notes` | `[AUTH]` | Ghi chú bài học (học viên) |
| ✅ | PUT | `/api/courses/:id/lessons/:lessonId/notes` | `[AUTH]` | Lưu ghi chú `{ content }` |
| ✅ | POST | `/api/courses` | `[AUTH][MENTOR]` | Tạo khóa |
| ✅ | PUT | `/api/courses/:id` | `[AUTH][MENTOR]` | Sửa khóa |
| ✅ | PATCH | `/api/courses/:id/publish` | `[AUTH][MENTOR]` | Xuất bản |
| ✅ | DELETE | `/api/courses/:id` | `[AUTH][MENTOR]` | Archive / xóa mềm |

**Gợi ý model:** `Course.js`, `Enrollment.js` (đã có file trong `backend/src/models/`).

---

## Phase 4 — CV trên BE + interview session + thông báo + upload

**FE cần nối:** `CVAnalysis.jsx` (migrate), `Interview*`, `AnalysisHistory`, `Settings`

| Trạng thái (BE) | Method | Endpoint | Auth | Mô tả ngắn |
|:----------------|:-------|:---------|:-----|:-----------|
| ✅ | POST | `/api/cv/analyses` | `[AUTH]` | Lưu kết quả phân tích (sau Python/Edge) |
| ✅ | GET | `/api/cv/analyses` | `[AUTH]` | Lịch sử |
| ✅ | GET | `/api/cv/analyses/:id` | `[AUTH]` | Chi tiết |
| ✅ | DELETE | `/api/cv/analyses/:id` | `[AUTH]` | Xóa |
| ✅ | GET | `/api/cv/quota` | `[AUTH]` | Quota còn — đồng bộ với `User.quota` |
| ✅ | GET | `/api/interviews/roles` | `[AUTH]` | Vị trí có kịch bản phỏng vấn đã duyệt + mốc lương (IV-08) |
| ✅ | POST | `/api/interviews/sessions/plan-preview` | `[AUTH]` | Xem trước kế hoạch buổi: kỹ năng sẽ được hỏi kèm lý do, không trừ lượt (IV-08) |
| ✅ | POST | `/api/interviews/sessions` | `[AUTH]` | Tạo session phỏng vấn AI. IV-08: có `roleCategory` → câu theo kịch bản đã duyệt; không nhận câu hỏi từ body |
| ✅ | PATCH | `/api/interviews/sessions/:id` | `[AUTH]` | Cập nhật câu trả lời / transcript |
| ✅ | POST | `/api/interviews/sessions/:id/complete` | `[AUTH]` | Kết thúc + feedback |
| ✅ | GET | `/api/interviews/sessions` | `[AUTH]` | Lịch sử (bỏ buổi `abandoned`, chỉ trường hiển thị; khối lịch sử trên `/dashboard`, C-09) |
| ✅ | GET | `/api/interviews/sessions/:id` | `[AUTH]` | Chi tiết một session (khớp C.5) |
| ✅ | GET | `/api/notifications` | `[AUTH]` | Danh sách thông báo |
| ✅ | PATCH | `/api/notifications/:id/read` | `[AUTH]` | Đã đọc |
| ✅ | POST | `/api/notifications/read-all` | `[AUTH]` | Đánh dấu tất cả đã đọc *(trong code là `POST`, không phải `PATCH`)* |
| ✅ | DELETE | `/api/notifications/:id` | `[AUTH]` | Xóa thông báo |
| ✅ | GET | `/api/notifications/unread-count` | `[AUTH]` | Badge |
| ✅ | POST | `/api/upload/avatar` | `[AUTH]` | Upload ảnh → URL lưu `PATCH /me` `avatar` |
| ✅ | POST | `/api/upload/cv` | `[AUTH]` | Upload CV (nếu chuyển từ Edge) |
| ✅ | POST | `/api/upload/course-thumbnail` | `[AUTH][MENTOR]` | Ảnh bìa khóa học |

---

## Bổ sung auth — khớp API_INDEX C.1

**FE liên quan:** đăng xuất server-side (`tokenVersion` + refresh), xóa tài khoản (Settings / tương lai).

| Trạng thái (BE) | Method | Endpoint | Auth | Mô tả ngắn |
|:----------------|:-------|:---------|:-----|:-----------|
| ✅ | POST | `/api/auth/logout` | `[AUTH]` | Blacklist jti access + xóa refresh sessions |
| ✅ | POST | `/api/auth/refresh` | — (+ Bearer khuyến nghị) | Làm mới access; blacklist jti access cũ |
| ✅ | GET / DELETE | `/api/auth/sessions`, `/api/auth/sessions/:id` | `[AUTH]` | Phiên + fingerprint; `?currentSessionId=` |
| ✅ | DELETE | `/api/auth/me` | `[AUTH]` | Xóa tài khoản (Settings → Vùng nguy hiểm) |

*Ghi chú:* `change-password` không dùng — đã gộp `PATCH /api/auth/me` (xem Phần A trong `API_INDEX.md`).

**Auth bổ sung (có route, chưa liệt kê ở bảng trên):** `GET /api/auth/verify-email`, `POST /api/auth/resend-verification`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/presence`.

---

## Phase 5 — Mở rộng (đã có trong code)

Các endpoint triển khai sau Phase 1–4 gốc. Chi tiết contract: [`API_INDEX.md`](./API_INDEX.md) Phần A.

### Auth & mentors

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | GET | `/api/auth/verify-email` | — |
| ✅ | POST | `/api/auth/resend-verification` | — |
| ✅ | POST | `/api/auth/forgot-password` | — |
| ✅ | POST | `/api/auth/reset-password` | — |
| ✅ | POST | `/api/auth/presence` | `[AUTH]` |
| ✅ | POST | `/api/mentors/apply` | `[AUTH]` |
| ✅ | GET | `/api/mentors/me` | `[AUTH]` |

### CV proxy Python (`cvMatch.js`)

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | POST | `/api/cv/analyze` | `[AUTH]` |
| ✅ | POST | `/api/cv/analyze/full` | `[AUTH]` |
| ✅ | POST | `/api/cv/analyze/suggestions` | `[AUTH]` |
| ✅ | POST | `/api/cv/analyze/field` | `[AUTH]` |
| ✅ | POST | `/api/cv/best-fit` — xếp hạng 2–5 CV trong kho với một JD hoặc job, kèm lý do (PR-05; Python `POST /best-fit`) | `[AUTH]` |
| ✅ | POST | `/api/cvs/:id/extract-content` — tách tệp CV đã tải lên thành `content` JSON cho editor, không ghi DB (PR-08; Python `POST /extract-content`) | `[AUTH]` |

### Payments & enrollments (chuyển khoản)

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | POST | `/api/payments/subscription/transfer-pending` | `[AUTH]` |
| ✅ | PATCH | `/api/payments/subscription/:paymentId/submit-transfer` | `[AUTH]` |
| ✅ | GET | `/api/payments/vnpay/ipn` | — |
| ✅ | GET | `/api/payments/vnpay/vnpay-return` | — |
| ✅ | PATCH | `/api/enrollments/:id/submit-transfer` | `[AUTH]` |

### Coupons — mã giảm giá tại Checkout

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | POST | `/api/coupons/validate` | `[AUTH]` — preview mã trước khi tạo đơn |

Áp dụng trực tiếp trong `createBooking`, `EnrollmentController.enroll`, `createSubscriptionTransferPending` qua field `couponCode` trong body — server tự tính lại `totalAmount`/`pricePaid`/`amount` sau giảm giá (không tin số tiền client gửi). Mỗi user dùng 1 lần/mã (`Coupon.usedBy`). Tạo mã: `npm run seed:coupon`. Chi tiết: **API_INDEX.md A.15**.

### Tin tuyển dụng — Company Moderator (JB-01)

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | GET | `/api/company/jobs` | `[AUTH][COMPANY_MOD]` danh sách job của công ty, lọc trạng thái, `counts` |
| ✅ | POST | `/api/company/jobs` | `[AUTH][COMPANY_MOD]` tạo bản nháp |
| ✅ | GET | `/api/company/jobs/:id` | `[AUTH][COMPANY_MOD]` chi tiết (job công ty khác → 404) |
| ✅ | PATCH | `/api/company/jobs/:id` | `[AUTH][COMPANY_MOD]` sửa khi `draft` / `published` |
| ✅ | PATCH | `/api/company/jobs/:id/status` | `[AUTH][COMPANY_MOD]` `published` (đăng) / `closed` (đóng) |
| ✅ | GET | `/api/jobs` · `/api/jobs/:id` | Công khai — chỉ job đang mở, lọc vị trí / cấp độ / công ty / từ khóa (JB-03); `/:id` ghi lượt xem của ứng viên (JB-20) |
| ✅ | GET | `/api/jobs/recent` | `[AUTH][CUSTOMER]` tối đa 5 job xem gần đây, chỉ job đang mở có câu doanh nghiệp hợp lệ (JB-20) |
| ✅ | GET | `/api/jobs/:id/gap` | `[AUTH][customer]` khoảng thiếu: hồ sơ năng lực so với `requiredCompetencies`, CV mặc định so với `requiredSkills`, kèm mức độ và gợi ý bước tiếp (JB-05) |
| ✅ | GET | `/api/role-categories` | Công khai — danh sách nhóm vị trí dùng chung (`config/roleCategories.json`) |
| ✅ | POST | `/api/jobs/:id/apply` | `[AUTH][CUSTOMER]` nộp đơn `{ cvId, consent: true }`, snapshot hồ sơ + CV + chỉ số JB-19; mỗi job mỗi người 1 đơn (JB-08) |
| ✅ | GET | `/api/applications/me` · PATCH `/api/applications/:id/withdraw` | `[AUTH][CUSTOMER]` đơn của tôi; rút đơn xóa snapshot (JB-08) |
| ✅ | GET | `/api/company/applications` · `/api/company/applications/:id` · PATCH `/:id/status` | `[AUTH][COMPANY_MOD]` xem đơn có đồng ý của công ty mình, `viewed` / `shortlisted` / `rejected`, thông báo ứng viên (JB-09) |
| ✅ | GET | `/api/profile/me/company-metrics` · `/api/profile/me/company-metrics/:companyId` | `[AUTH][CUSTOMER]` chỉ số của ứng viên với từng doanh nghiệp: số câu đã trả lời, điểm trung bình từng tiêu chí rubric, ngày gần nhất, danh sách buổi (JB-19) |

### Company Interview Practice (GĐ 7, đơn V4: C-11, CM-05, CM-06, A-06)

| | Method | Path | Mô tả |
|:--|:-------|:-----|:------|
| ✅ | POST | `/api/jobs/:id/practice` | `[AUTH][CUSTOMER]` mua gói luyện `{ cvId, consent: true }` → gói `pending_payment` + vòng `locked` (CP-05) |
| ✅ | GET | `/api/jobs/:id` (khối `practice`) | Công khai — giá, số vòng, các vòng của gói luyện (CP-05) |
| ✅ | GET · PUT | `/api/company/jobs/:id/practice-program` | `[AUTH][COMPANY_MOD]` đọc / lưu quy trình luyện (vòng, giá); bật bán cần giá > 0, ≥ 1 vòng (CP-04; lịch không còn bắt buộc, đề xuất (av)) |
| ✅ | POST | `/api/company/jobs/:id/practice-program/copy` | `[AUTH][COMPANY_MOD]` chép quy trình từ job khác cùng công ty (CP-04) |
| ✅ | GET | `/api/company-practices/me` · `/:id` | `[AUTH][CUSTOMER]` gói luyện của tôi, chi tiết từng vòng (CP-06) |
| ✅ | POST · PATCH | `/api/company-practices/:id/checkout` · `/submit-transfer` | `[AUTH][CUSTOMER]` thanh toán trọn gói qua CK + SePay (CP-06) |
| ✅ | POST | `/api/company-practices/:id/cancel` | `[AUTH][CUSTOMER]` bỏ gói chưa thanh toán (CP-06) |
| ✅ | GET · PATCH | `/api/admin/payments/company-practice-transfers` · `/:id/confirm-company-practice-transfer` | `[AUTH][ADMIN]` đối soát tay CK gói luyện (CP-06) |
| ✅ | POST · POST | `/api/company/practices/:id/rounds/:rid/schedule` · `/api/company-practices/:id/rounds/:rid/respond` | `[AUTH][COMPANY_MOD]` HR xếp / đổi lịch vòng; `[AUTH][CUSTOMER]` xác nhận hoặc báo không tham gia kèm lý do (CP-07, đề xuất (av)) |
| ✅ | GET | `/api/company-practices/:id/rounds/:rid/meeting` · `/api/company/practices/:id/rounds/:rid/meeting` | Vào phòng JaaS của vòng (ứng viên / Company Moderator) (CP-07) |
| ✅ | POST · GET | `/api/company/practices/:id/rounds/:rid/guest-link` · `/api/company-practices/guest-meeting` | Link khách có token theo vòng, hết hạn 2 giờ sau giờ kết thúc (CP-07, Q19) |
| ✅ | GET | `/api/company/practices` · `/:id` | `[AUTH][COMPANY_MOD]` gói luyện của công ty, ứng viên + CV đã chọn (CP-08) |
| ✅ | PATCH · POST | `/api/company/practices/:id/rounds/:rid/outcome` · `/no-show` | `[AUTH][COMPANY_MOD]` ghi kết quả vòng / vắng mặt; ghi có công ty, mở vòng kế (CP-08) |
| ✅ | GET · PUT · POST | `/api/company/practice-finance` · `/payout-account` · `/payouts` | `[AUTH][COMPANY_MOD]` số dư gói luyện, tài khoản nhận, yêu cầu rút (CP-09a) |
| ✅ | GET · POST | `/api/admin/company-practices` · `/:id/cancel` · `/:id/rounds/:rid/resolve` | `[AUTH][ADMIN]` gói luyện công ty: huỷ + hoàn, xử lý vòng gắn cờ Q17 (CP-09b) |
| ✅ | PATCH | `/api/admin/payments/:id/confirm-company-practice-refund` | `[AUTH][ADMIN]` xác nhận đã chuyển khoản hoàn gói luyện (CP-09b) |
<!-- /company-practice -->

### Câu hỏi công ty — AI sinh bộ câu nháp (CO-04)

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | POST | `/api/company/questions/generate` | `[AUTH][COMPANY_MOD]` AI sinh 8–12 câu `draft` theo `roleCategory`, chống trùng `textHash`, ghi `provenance.promptVersion` (prompt `company_question_gen`) |
| ✅ | GET | `/api/company/questions` | `[AUTH][COMPANY_MOD]` lọc `status`, `roleCategory`, `jobPostId` (CO-05) |
| ✅ | POST | `/api/company/questions` | `[AUTH][COMPANY_MOD]` tự thêm câu, gắn `jobPostId` tùy chọn → `pending_platform_review` (CO-05) |
| ✅ | POST | `/api/company/questions/upload` | `[AUTH][COMPANY_MOD]` tải lên hàng loạt ≤ 50 câu theo job, bỏ câu trùng `textHash` → `pending_platform_review` (CO-05) |
| ✅ | PATCH | `/api/company/questions/:id` | `[AUTH][COMPANY_MOD]` sửa câu, ghi `history`; đổi chữ câu `approved` → duyệt lại (CO-05) |
| ✅ | POST | `/api/company/questions/:id/approve` · `/reject` · `batch-approve` · `batch-reject` | `[AUTH][COMPANY_MOD]` duyệt → `pending_platform_review` chờ Platform Mod (quyết định CO-16) |
| ✅ | GET | `/api/moderator/company-questions` | `[AUTH][MODERATOR]` câu doanh nghiệp theo tab chờ duyệt / đã duyệt / từ chối, kèm công ty và job (CO-16) |
| ✅ | POST | `/api/moderator/company-questions/:id/approve` · `/:id/reject` · `/bulk` | `[AUTH][MODERATOR]` duyệt → `approved` + render video avatar; từ chối bắt buộc lý do (CO-16) |
| ✅ | POST | `/api/moderator/rubrics/:id/ai-review` | `[AUTH][MODERATOR]` AI kiểm tra rubric công ty: map SHRM, thang mơ hồ / chồng lấn / trùng lặp; chạy nền khi công ty gửi duyệt, cảnh báo hiện trong `/moderator/rubrics` (CO-09) |

Chi tiết: **API_INDEX.md A.18 (CO-04, CO-05)**. FE `/company/questions`: nút "Sinh bộ câu bằng AI", "Tải câu theo job" (CO-13), lọc theo job, trạng thái "Chờ Platform Mod"; FE Platform Mod: `/moderator/company-questions` (CO-16).

Job quá `closesAt` tự đóng trong nhịp 20 phút của `bookingStaleSweepJob` (JB-02). Chi tiết: **API_INDEX.md A.18, A.19**. FE `/company/jobs` ở JB-15, `/jobs` ở JB-11.

### Lộ trình học — Mentor soạn và gửi (LP-07)

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | GET | `/api/learning-paths` · `/api/learning-paths/:id` | `[AUTH]` Mentor / mentee (mentee không thấy bản nháp) |
| ✅ | POST | `/api/learning-paths` | `[AUTH][MENTOR]` Mentor được chọn — tạo bản nháp |
| ✅ | PATCH | `/api/learning-paths/:id` | `[AUTH][MENTOR]` sửa bản nháp / sau yêu cầu sửa |
| ✅ | POST | `/api/learning-paths/:id/propose` | `[AUTH][MENTOR]` gửi đề xuất (≥ 1 buổi, có giá, buổi 0đ đã hoàn thành) |
| ✅ | POST | `/api/learning-paths/:id/accept` | `[AUTH]` mentee — `proposed → pending_payment` (LP-08) |
| ✅ | POST | `/api/learning-paths/:id/request-revision` | `[AUTH]` mentee — kèm ghi chú, `proposed → revision_requested` (LP-08) |
| ✅ | POST | `/api/learning-paths/:id/checkout` | `[AUTH]` mentee — mã CK `PI…` trọn gói, Payment `learning_path` pending (LP-10) |
| ✅ | PATCH | `/api/learning-paths/:id/submit-transfer` | `[AUTH]` mentee — báo đã chuyển khoản (LP-10) |
| ✅ | POST | `/api/learning-paths/:id/sessions/:sid/schedule` | `[AUTH]` mentee — đặt lịch buổi đang mở (buổi trước `passed`), tạo Booking lộ trình (LP-12) |
| ✅ | PATCH | `/api/learning-paths/:id/sessions/:sid/outcome` | `[AUTH][MENTOR]` ghi đạt / chưa đạt + feedback theo LP-01; chưa đạt lần đầu tạo buổi học lại 0đ; buổi cuối đạt → lộ trình `completed` (LP-13) |
| ✅ | POST | `/api/learning-paths/:id/sessions/:sid/supplementary` | `[AUTH][MENTOR]` đề xuất buổi bổ sung có phí sau khi buổi học lại vẫn chưa đạt (`pending_payment`, LP-13) |
| ✅ | GET | `/api/admin/payments/learning-path-transfers` | `[AUTH][ADMIN]` đối soát CK lộ trình: chờ / hết hạn / đã nhận (LP-11) |
| ✅ | PATCH | `/api/admin/payments/:id/confirm-learning-path-transfer` | `[AUTH][ADMIN]` xác nhận tay; tiền đến muộn sau khi mã hết hạn → xác nhận ngoại lệ (LP-11) |
| ✅ | GET | `/api/learning-paths/:id/cancel-preview` · POST `/api/learning-paths/:id/cancel-request` | `[AUTH]` mentee — xem trước tiền hoàn, xin dừng lộ trình đang học (đề xuất bh) |
| ✅ | GET | `/api/admin/learning-paths/attention` | `[AUTH][ADMIN]` lộ trình cần xử lý: xin dừng, khiếu nại buổi bổ sung, mentor không ghi kết quả (đề xuất bh) |
| ✅ | POST | `/api/admin/learning-paths/:id/cancel-request/reject` | `[AUTH][ADMIN]` từ chối yêu cầu dừng (đề xuất bh) |
| ✅ | POST | `/api/admin/learning-paths/:id/sessions/:sid/dispute/resolve` | `[AUTH][ADMIN]` khiếu nại buổi bổ sung: miễn phí / giữ đề xuất (đề xuất bh) |

FE (LP-11): ✅ `/admin/learning-path-payments` (sidebar admin, nhóm «Đối soát SePay»).

FE (LP-20): ✅ `/mentor/learning-paths` (danh sách, lọc theo trạng thái, yêu cầu sẵn sàng soạn), ✅ `/mentor/learning-paths/new?requestId=` và `/mentor/learning-paths/:id/edit` (trình soạn: mục tiêu, giá trọn gói, thêm / sắp xếp / xóa buổi, mục tiêu buổi, năng lực SHRM, hồ sơ mentee, checklist và gửi). Lối vào từ trang `/mentor/requests/:id` và mục "Lộ trình học" trên sidebar mentor. Chi tiết: **API_INDEX.md A.17**.

✅ M-02 / LP-21: `PUT /api/learning-paths/:id/assessment` + mục "Đánh giá đầu vào" trong trình soạn (mentor chấm 1–10 năng lực LP-01 mức 0–5 sau buổi 0đ, điền sẵn năng lực gợi ý LP-23; lưu `LearningPath.assessment`).

✅ LP-23: `GET /api/learning-paths/:id/competency-hints` + mục "Năng lực nên rèn" trong trình soạn (năng lực job yêu cầu và năng lực ứng viên còn thiếu; nút "Thêm buổi" điền sẵn buổi, mentor vẫn sửa tự do).

### Yêu cầu mentor và buổi đánh giá 0đ (LP-05)

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | POST | `/api/mentorship-requests` | `[AUTH]` mentee — thêm `jobPostId` tùy chọn (phải là job đang mở, từ JB-03) |
| ✅ | POST | `/api/mentorship-requests/:id/accept-assessment` | `[AUTH][MENTOR]` Mentor được chọn — tạo buổi đánh giá 0đ, request → `assessing` |

FE: trang `/mentor/requests/:id` có form "Tạo buổi đánh giá 0đ" cho Mentor được chọn; mentee thấy khối "Buổi đánh giá 0đ" trên `/mentor-requests/:id`. Chi tiết: **API_INDEX.md A.16**.

### Bookings mở rộng (một số tiêu biểu)

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | PATCH | `/api/bookings/:id/submit-transfer` | `[AUTH]` |
| ✅ | PATCH | `/api/bookings/:id/start` | `[AUTH]` |
| ✅ | PATCH | `/api/bookings/mentor/:id/start` | `[AUTH][MENTOR]` |
| ✅ | PATCH | `/api/bookings/mentor/:id/check-in` | `[AUTH][MENTOR]` — body `{ imageUrl }` |
| ✅ | PATCH | `/api/bookings/mentor/:id/session-capture` | `[AUTH][MENTOR]` |
| ✅ | GET | `/api/bookings/mentor/:id` | `[AUTH][MENTOR]` |
| ✅ | GET | `/api/bookings/mentor/:id/booked-slots` | Public / mentor |
| ✅ | PATCH | `/api/bookings/mentor/:id/reschedule` | `[AUTH][MENTOR]` |
| ✅ | PATCH | `/api/bookings/mentor/:id/cancel` | `[AUTH][MENTOR]` |
| ✅ | PATCH | `/api/bookings/:id/refund-destination` | `[AUTH]` |
| ✅ | PATCH | `/api/bookings/:id/mentor-cancel-resolution` | `[AUTH]` |
| ✅ | POST | `/api/bookings/:id/report-no-show` | `[AUTH]` |
| ✅ | GET | `/api/bookings/:id/rebook-credit` | `[AUTH]` |
| ✅ | POST | `/api/bookings/:id/mentor-knowledge` | `[AUTH][MENTOR]` |

*Xem đầy đủ:* `backend/src/routes/bookings.js`.

### User presence & platform analytics

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | POST | `/api/auth/presence` | `[AUTH]` — heartbeat; cập nhật `User.lastSeenAt` |
| ✅ | POST | `/api/analytics/events` | `[AUTH]` — batch `{ events: [{ type, route, action?, durationMs?, metadata? }] }` |
| ✅ | GET | `/api/admin/analytics/user-behavior` | `[ADMIN]` — query `?days=` funnel / top routes / actions |
| ✅ | GET | `/api/admin/analytics/users/:id/journey` | `[ADMIN]` — timeline hành trình user |

**Model:** `UserEvent.js` · **Service:** `analyticsService.js` · **FE:** `usePageAnalytics`, `useUserPresence`, `trackAction`, `AdminAnalytics`, `UserJourneyPanel`.

Admin list user/mentor trả thêm `isOnline`, `lastSeenAt` (cửa sổ 3 phút qua `userPresence.js`).

### Achievements (tin tức & hoạt động)

Đã gỡ ngày 25/11/2026 (không có trong REGISTRATION_V4): `/api/achievements`, `POST /api/upload/achievement-image`, trang `/achievements`, `/achievements/:id`, `/admin/achievements` (nay chỉ redirect). File `models/Achievement.js` còn nhưng không route/service nào dùng.

### Interviews & AI providers

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | GET/POST | `/api/moderator/session-reviews`, `/session-reviews/:id`, `/session-reviews/:id/finalize` — IV-12: Platform Moderator duyệt, chốt kết quả buổi; thông báo `interview_feedback_ready` | `[MODERATOR]` |
| ✅ | POST | `/api/interviews/sessions/:id/evaluate` — IV-11: buổi theo kịch bản chỉ trả kết quả moderator đã chốt; chưa chốt trả `evaluationStatus: pending_review`, AI chấm nháp nền khi `/complete` (item `session_review`) | `[AUTH]` |
| ✅ | GET | `/api/interviews/sessions/:id/room-config` — ngưỡng im lặng của buổi + câu nhắc đã duyệt + link video câu nhắc, lời dẫn từng câu, câu đào sâu đã warmup (`promptVideos`, `transitionVideos`, `probeVideos`); `PATCH /sessions/:id` nhận `responseStatus`, `interactionEvents` (IV-10) | `[AUTH]` |
| ✅ | POST/PATCH | `/api/interviews/sessions/:id/probe` — chọn câu đào sâu đã duyệt cho câu vừa trả lời (gói Pro) / lưu câu trả lời đào sâu (IV-15) | `[AUTH]` |
| ✅ | POST | `/api/interviews/sessions/:id/analyze-face` | `[AUTH]` |
| ⛔ | POST | `/api/interviews/generate-questions`, `/api/interviews/sessions/:id/generate-followup-questions` — trả 410 từ IV-09 | `[AUTH]` |
| ✅ | POST | `/api/interviews/extract-cv-text` | `[AUTH]` |
| ✅ | GET | `/api/ai/config` | — |
| ✅ | POST | `/api/ai/transcribe`, `/api/ai/tts`, `/api/ai/emotion` | `[AUTH]` |
| ✅ | GET | `/api/ai/tts/voices`, `/api/ai/avatar/presenters`, `/api/ai/avatar/usage` | `[AUTH]` |
| ✅ | POST | `/api/ai/interview/pregenerate`, `/api/ai/interview/pregen/start` | `[AUTH]` |
| ✅ | GET | `/api/ai/interview/pregen/:jobId` | `[AUTH]` |
| ✅ | GET | `/api/competencies` — bộ tiêu chí SHRM/DDI, thang 0–5 (LP-01) | `[AUTH]` mọi role |
| ✅ | GET | `/api/recommendations/me` — gợi ý mentor, khóa học, job kèm một dòng lý do (AI-10) | `[AUTH]` customer |
| ✅ | GET | `/api/moderator/ai-improvements` · `/:id` — đề xuất cải tiến AI kèm backtest trước/sau trên bộ AI-01 (AI-04, AI-05) | `[AUTH][MODERATOR]` |
| ✅ | PATCH | `/api/moderator/ai-improvements/:id` — `approve` bật PromptVersion mới, `reject`, `rollback` bật lại bản trước, `rebase` (AI-05) | `[AUTH][MODERATOR]` |
| ✅ | POST | `/api/moderator/ai-improvements/:id/backtest` — chạy lại backtest ở nền, 202 (AI-05) | `[AUTH][MODERATOR]` |
| ✅ | GET | `/api/moderator/ai-control` — mọi điểm AI, cổng con người, bản prompt, lượt, chi phí, việc chờ người, tỉ lệ bị sửa (đề xuất bd) | `[AUTH][MODERATOR]` |
| ✅ | GET | `/api/moderator/prompts` — lịch sử bật / rollback từng prompt, đánh dấu bật ngoài luồng duyệt (đề xuất bd) | `[AUTH][MODERATOR]` |
| ✅ | GET | `/api/moderator/prompts/:key/examples` — ví dụ dạy AI kèm nguồn và người duyệt (đề xuất bd) | `[AUTH][MODERATOR]` |
| ✅ | POST | `/api/moderator/prompts/:key/examples/remove` — gỡ ví dụ thành đề xuất `example_removal` chờ duyệt (đề xuất bd) | `[AUTH][MODERATOR]` |
| ✅ | GET | `/api/moderator/ai-benchmark` — bộ chuẩn AI-01 và kết quả backtest (đề xuất bd) | `[AUTH][MODERATOR]` |
| ✅ | POST | `/api/reports` `targetType: cv_analysis` — ứng viên báo sai phân tích CV → hàng đợi `cv_analysis_report` (đề xuất bd) | `[AUTH]` |
| ✅ | GET · PATCH | `/api/moderator/questions` · `/:id` — lọc và sửa field câu có cấu trúc (`stage`, `questionType`, `difficulty`, `skillKeys`, `answerGuide`, `answerTimeSec`, `scored`, `scoreWeight`); 78 câu seed fresher `platform_seed` (IV-02) | `[AUTH][MODERATOR]` |
| ✅ | POST | `/api/moderator/questions/generate` — AI sinh câu nháp mở rộng theo kỹ năng ngoài phiên phỏng vấn, chờ duyệt (IV-03) | `[AUTH][MODERATOR]` |
| ✅ | GET | `/api/moderator/questions/overview` — câu xếp theo kịch bản của một vai trò, độ phủ theo phần; `GET /questions` lọc câu đã áp dụng, sắp theo thời điểm duyệt / lần dùng cuối (tổ chức lại ngân hàng câu, IV-02/IV-05) | `[AUTH][MODERATOR]` |
| ✅ | GET | `/api/moderator/skills` — danh mục kỹ năng (IV-01) cho bộ lọc câu hỏi (IV-02) | `[AUTH][MODERATOR]` |
| ✅ | GET · POST · PATCH | `/api/moderator/interview-scripts` · `/:id` — kịch bản phỏng vấn AI theo vai trò, soạn / sửa bản nháp (IV-04) | `[AUTH][MODERATOR]` |
| ✅ | GET | `/api/moderator/interview-scripts/question-gaps` — thiếu câu theo skill, gom từ `plan.questionGaps` (IV-05); FE `/moderator/interview-scripts` | `[AUTH][MODERATOR]` |
| ✅ | POST | `/api/moderator/interview-scripts/:id/submit` · `/approve` · `/return` · `/archive` — duyệt bản mới thì bản cũ `archived`; chỉ bản `approved` tạo buổi được (IV-04) | `[AUTH][MODERATOR]` |

### Upload, mentor, courses, admin

| BE | Method | Endpoint | Auth |
|:---|:-------|:---------|:-----|
| ✅ | POST | `/api/upload/jd` | `[AUTH]` |
| ✅ | POST | `/api/upload/course-video` | `[AUTH][MENTOR]` |
| ✅ | GET | `/api/mentor/payouts`, `PATCH /api/mentor/payout-account` | `[AUTH][MENTOR]` |
| ✅ | GET | `/api/courses/me`, mentor QA routes | `[AUTH][MENTOR]` |
| ✅ | PATCH | `/api/admin/mentors/:id/reject` | `[ADMIN]` — từ chối hồ sơ mentor |
| ✅ | PATCH | `/api/admin/mentors/:id/commission` | `[ADMIN]` |
| ✅ | GET | `/api/admin/system/overview` | `[ADMIN]` |
| ✅ | GET · PATCH | `/api/admin/settings` — ngưỡng im lặng phòng phỏng vấn AI, áp dụng cho buổi tạo sau (IV-18) | `[ADMIN]` |
| ✅ | GET | `/api/admin/content/stats` | `[ADMIN]` |
| ✅ | GET | `/api/admin/finance/courses`, `/api/admin/finance/platform-summary` | `[ADMIN]` |
| ✅ | GET | `/api/admin/analytics/user-behavior`, `/api/admin/analytics/users/:id/journey` | `[ADMIN]` |
| ✅ | *Nhiều route* | `/api/admin/*` (finance CK, payouts, enrollments CK, course approve/reject/archive, …) | `[ADMIN]` |

*Admin đầy đủ:* `backend/src/routes/admin.js`, [`API_INDEX.md`](./API_INDEX.md) A.10.

---

## Trạng thái Frontend (theo domain)

Đối chiếu `frontend/src/app/pages/` — **không** thay cho cột BE ✅ ở trên.

| Domain | FE | Ghi chú |
|:-------|:---|:--------|
| Auth (login/register/Google/reset/verify) | ✅ FE | `auth.js`; Settings gửi lại xác minh email + xóa tài khoản + phiên đăng nhập |
| Dashboard | ✅ FE | Route `/dashboard` → `Dashboard.jsx` + `dashboardApi.js` |
| Mentors + booking + checkout CK | ✅ FE | SePay/transfer; ưu tiên CK thật |
| My bookings (`/my-bookings`) | ✅ FE | `MyBookings.jsx` + `bookingsApi.js` |
| Session detail | 🔧 FE | Chủ yếu `GET /api/bookings/:id`; một số UI demo |
| CV Analysis | 🔧 FE | Phân tích: Express `/api/cv/analyze*`; lịch sử: `cvApi.js` (không còn demo/localStorage) |
| Analysis history | ✅ FE | `/api/cv/analyses` |
| Interview AI | 🔧 FE | Session CRUD + `/api/ai/*`; lịch sử qua API (không localStorage) |
| Courses + enrollment | ✅ FE | |
| Mentor dashboard/schedule/finance | ✅ FE | |
| Mentor meeting room | 🔧 FE | Check-in webcam API + phòng họp; một phần state local |
| User presence (online) | ✅ FE | `useUserPresence` heartbeat; admin cột **Trực tuyến** (users/mentors) |
| Platform analytics (tracking) | ✅ FE | `usePageAnalytics`, `trackAction` (CV, interview, checkout, courses, pricing) |
| Admin list (users/mentors/bookings/content) | ✅ FE | `adminApi.js` |
| Admin detail & vận hành | ✅ FE | User/mentor/booking detail, finance, transactions, payouts, CK khóa/gói, support, reviews — trong `AdminPlaceholders.jsx` (tên file legacy) + các trang riêng |
| Admin analytics | ✅ FE | `/admin/analytics` — stats + funnel `getUserBehavior` |
| Admin user journey | ✅ FE | `UserJourneyPanel` trên `/admin/users/:id` |
| Admin mentor pending | ✅ FE | `/admin/mentors/pending` — duyệt/từ chối hồ sơ |
| Admin booking check-ins | ✅ FE | `/admin/bookings/check-ins` — ảnh webcam mentor |
| Admin content (courses/questions) | ✅ FE | `/admin/content/courses`, `/admin/content/questions` → chuyển về moderator / `/admin` (nội dung phỏng vấn AI thuộc Platform Moderator, đề xuất (bg)) |
| Admin system settings | ✅ FE | `/admin/settings` — `getSystemOverview` (read-only) |
| Notifications | ✅ FE | `GET /api/notifications/unread-count` + danh sách khi mở dropdown |
| Upload | ✅ FE | `uploadApi.js` — avatar, CV/JD, course media, check-in |
| Static pages (Terms/Privacy/About) | ✅ FE | Không cần API |

**Còn thiếu / mỏng:** một số luồng Session detail demo, avatar D-ID prod hardening, vài màn admin chỉ read-only (settings).

---

## Query chung (khi làm list API)

| Tham số | Ví dụ |
|:--------|:------|
| Phân trang | `?page=1&limit=10` |
| Sắp xếp | `?sortBy=createdAt&order=desc` |
| Lọc | `?status=pending` |

Chi tiết response lỗi / thành công: tham chiếu `API_INDEX.md` (phần định dạng).

---

## Cách làm việc mỗi sprint

1. Chọn **một nhóm endpoint** trong bảng (vd. chỉ `POST/GET /api/bookings`).
2. Đối chiếu **object mock** trong FE (`mockData`, `bookings.js`).
3. Implement **route → controller → service** (theo pattern hiện có).
4. Thay **`fetch(apiUrl(...))`** trong đúng trang — giữ mock làm fallback nếu cần.

---

## Postman — gom endpoint theo folder (test API)

**Base URL dev:** `http://localhost:5000`. **`{{token}}` / `{{refresh_token}}`:** biến trong **Postman Environment** (không phải file `.env` backend). Sau `POST /api/auth/login`, copy `token` và `refreshToken` vào env → các request dùng `Authorization: Bearer {{token}}`.

### Folder Auth — đăng ký / đăng nhập / làm mới token

*(Không dùng `{{token}}` trước khi có access token; `refresh` dùng body `refreshToken`.)*

| Endpoint | Mục đích |
|:---------|:---------|
| `POST /api/auth/register` | Tạo tài khoản |
| `POST /api/auth/login` | Đăng nhập → lưu `token`, `refreshToken` vào env Postman |
| `POST /api/auth/google` | Đăng nhập Google *(Postman khó test — cần `credential` từ web)* |
| `POST /api/auth/refresh` | Body `{ "refreshToken": "..." }` → nhận access + refresh mới |

### Folder Public — không gửi `Authorization`

| Endpoint | Mục đích |
|:---------|:---------|
| `GET /` | Thông tin API |
| `GET /api/health` | Health + trạng thái DB |
| `GET /api/mentors` | Danh sách mentor |
| `GET /api/mentors/:id` | Chi tiết mentor |
| `GET /api/mentors/:id/availability` | Lịch rảnh |
| `GET /api/mentors/:id/reviews` | Review theo mentor |
| `GET /api/courses` | Danh sách khóa học |
| `GET /api/courses/:id` | Chi tiết khóa học |
| `GET /api/reviews` | Danh sách review *(query nếu API hỗ trợ)* |
| `POST /api/payments/webhook/momo` | Webhook MoMo *(gateway/server gọi, không phải JWT user)* |
| `POST /api/payments/webhook/zalopay` | Webhook ZaloPay |

### Folder Authed — `Authorization: Bearer {{token}}`

*(User đã đăng nhập; không yêu cầu role mentor/admin.)*

| Endpoint | Mục đích |
|:---------|:---------|
| `GET /api/auth/me` | Profile |
| `PATCH /api/auth/me` | Cập nhật profile / đổi mật khẩu |
| `POST /api/auth/logout` | Đăng xuất |
| `GET /api/auth/sessions` | Danh sách phiên (thiết bị) |
| `DELETE /api/auth/sessions/:sessionId` | Thu hồi một phiên |
| `GET /api/bookings` | Booking của tôi |
| `POST /api/bookings` | Tạo booking |
| `PATCH /api/bookings/:id/reschedule` | Đổi lịch (học viên) |
| `GET /api/bookings/:id` | Chi tiết booking |
| `DELETE /api/bookings/:id` | Hủy booking |
| `GET /api/plans/current` | Plan hiện tại |
| `POST /api/plans/activate` | Kích hoạt plan |
| `POST /api/plans/cancel` | Hủy plan |
| `POST /api/payments/initiate` | Khởi tạo thanh toán |
| `GET /api/payments/history` | Lịch sử thanh toán |
| `GET /api/users/dashboard-stats` | Thống kê dashboard |
| `POST /api/courses/:id/enroll` | Ghi danh khóa |
| `POST /api/reviews` | Tạo review |
| `DELETE /api/reviews/:id` | Xóa review *(theo policy API)* |
| `POST /api/reports` | Gửi báo cáo |
| `GET /api/notifications` | Thông báo |
| `GET /api/notifications/unread-count` | Badge chưa đọc |
| `PATCH /api/notifications/:id/read` | Đánh dấu đã đọc |
| `POST /api/notifications/read-all` | Đọc hết |
| `POST /api/auth/presence` | Heartbeat online |
| `POST /api/analytics/events` | Ghi page view / action |
| `GET /api/enrollments/my` | Khóa đã ghi danh |
| `PATCH /api/enrollments/:id/progress` | Cập nhật tiến độ bài học |

### Folder Mentor — Bearer `{{token}}`, user có `role: mentor`

| Endpoint | Mục đích |
|:---------|:---------|
| `PATCH /api/mentors/me` | Sửa hồ sơ mentor |
| `PATCH /api/mentors/me/availability` | Lịch rảnh |
| `PATCH /api/mentors/me/availability/block` | Chặn ngày |
| `GET /api/bookings/mentor/list` | Booking phía mentor |
| `PATCH /api/bookings/:id/confirm` | Xác nhận booking |
| `PATCH /api/bookings/:id/complete` | Hoàn thành session |
| `PATCH /api/bookings/:id/notes` | Ghi chú booking |
| `PATCH /api/bookings/mentor/:id/check-in` | Check-in webcam trước phòng họp |
| `PATCH /api/reviews/:id/reply` | Trả lời review |
| `GET /api/mentor/dashboard` | Dashboard mentor |
| `GET /api/mentor/finance` | Tài chính |
| `GET /api/mentor/analytics` | Thống kê |
| `POST /api/mentor/payout` | Rút tiền / payout |

### Folder Admin — Bearer `{{token}}`, user có `role: admin`

| Endpoint | Mục đích |
|:---------|:---------|
| `PATCH /api/users/:id/role` | Đổi role *(vd. cấp mentor)* |
| `GET /api/admin/stats` | Thống kê admin |
| `GET /api/admin/users` | Danh sách user |
| `GET /api/admin/users/:id` | Chi tiết user (+ bookings/enrollments count) |
| `PATCH /api/admin/users/:id/status` | Khóa / mở user |
| `GET /api/admin/mentors` | Danh sách mentor |
| `GET /api/admin/mentors/:id` | Chi tiết mentor (+ sessions count) |
| `PATCH /api/admin/mentors/:id/status` | Bật / tắt mentor |
| `GET /api/admin/bookings` | Tất cả booking |
| `GET /api/admin/bookings/:id` | Chi tiết booking (user + mentor populate) |
| `GET /api/admin/reports` | Danh sách báo cáo mentor |
| `PATCH /api/admin/reports/:id` | Cập nhật trạng thái (`reviewing` / `resolved` / `dismissed`) |
| `GET /api/admin/analytics/user-behavior` | Funnel / hành vi nền tảng (`?days=`) |
| `GET /api/admin/analytics/users/:id/journey` | Hành trình user |
| `GET /api/admin/finance/platform-summary` | Tài chính nền tảng |
| `GET /api/admin/payments/course-transfers` | ✅ A-04: CK khóa học theo lần trả (đơn giỏ hàng một dòng), bỏ dữ liệu mẫu khỏi số đã nhận |
| `GET /api/admin/payments/subscription-transfers` | ✅ A-04: CK gói Pro/Elite theo chờ / hết hạn / đã nhận; xác nhận đơn hết hạn cần lý do |
| `GET /api/admin/payments/:id/sepay-events` · `GET /api/admin/sepay-events?ref=` | ✅ A-04: xem sao kê SePay theo giao dịch hoặc mã PI (cả khoản cùng mã không khớp), ở 4 trang xác nhận chuyển khoản |
| `GET /api/admin/overview` | ✅ A-01: trang tổng quan admin, việc đang chờ xử lý + quy mô nền tảng |
| `GET /api/admin/transactions` | ✅ A-01: sổ giao dịch (tiền vào từ Payment, tiền ra từ PayoutRequest), lọc loại / trạng thái / thời gian / tìm kiếm |
| `GET /api/admin/payouts` | Yêu cầu rút tiền mentor |
| `PATCH /api/admin/mentors/:id/reject` | Từ chối hồ sơ mentor |

---

## Tài liệu liên quan

| File | Nội dung |
|:-----|:---------|
| [API_INDEX.md](./API_INDEX.md) | API đang chạy + Supabase + D-ID |
| [backend/DATABASE.md](./backend/DATABASE.md) | Collection / field MongoDB |

---

## Bổ sung vận hành tài chính — 2026-09-18

- ✅ Trang `/payment-history`: phân trang/lọc và PDF tiếng Việt từng giao dịch/toàn đơn giỏ.
- ✅ Giữ thu nhập mới 3 ngày; job giải phóng, chặn report mở; phân biệt số dư khả dụng/đang giữ/chờ rút.
- ✅ `/admin/finance/operations`: đối soát số dư, quét giải phóng và ghi nhận hoàn tiền đang giữ.
- ✅ `/admin/audit-log`: nhật ký thao tác admin thành công/thất bại, che trường bí mật.
- ✅ Nhật ký thao tác tiền của mentor (rút tiền, đổi tài khoản nhận tiền, yêu cầu đổi giá): `SecurityLog` `mentor_action`, số tài khoản chỉ giữ 4 số cuối, lọc `?actor=mentor` ở `/admin/audit-log`.
- ✅ Nhật ký Company Moderator: mọi thao tác ghi trên `/api/company/*` (câu hỏi, rubric, tin tuyển dụng) ghi `company_moderator_action`, lọc `?actor=company_moderator`, kèm tên công ty.
- ✅ Chi tiết người dùng: xem tác động, giải ngân số dư còn tồn và đóng mềm qua cổng kiểm tra nghĩa vụ.
- ✅ Tự đóng tài khoản dùng cùng cổng kiểm tra; giữ chứng từ và vô hiệu phiên.

Chi tiết triển khai, tương thích dữ liệu cũ và cấu hình PDF: [FINANCE_OPERATIONS_PORT.md](docs/FINANCE_OPERATIONS_PORT.md).

## S0 — Hardening production (2026-10-23)

| # | Hạng mục | Trạng thái | Ghi chú |
|:--|:--|:--|:--|
| 0.1 | Chặn seed ở production | ✅ | Mọi `scripts/seed*.js` + `forceSeedDev.js` import `_devOnlyGuard.js` → exit(1); `server.js` không gọi `seedDemoData()` khi `NODE_ENV=production` |
| 0.2 | Env bắt buộc ở production | ✅ | `JWT_SECRET`, `REFRESH_TOKEN_PEPPER` (`config/validateEnv.js`); pepper không còn fallback `"dev"` ở prod |
| 0.3 | `/api/mock` | ✅ | Chỉ mount ngoài production |
| 0.4 | Thanh toán mock | ✅ | `POST /api/payments/initiate` trả 400 "Phương thức thanh toán chưa hỗ trợ" cho cổng chưa cấu hình (MoMo/ZaloPay/card luôn; VNPay khi thiếu `VNP_*`); webhook MoMo/ZaloPay stub trả 400 ở prod |
| 0.5 | Sentry | ✅ | `beforeSend` xoá `request.data` cho `/analyze-face`, `/extract-cv-text`, `/cv/analyze`, `/auth/` |
| 0.6 | Consent camera | ✅ | `PUT /api/users/me/consent/camera`; `/interview` hỏi trước khi vào room; room không gọi `getUserMedia({video})` khi chưa đồng ý; BE `analyze-face` bỏ qua Vision |
| 0.7 | Booking trả phí thiếu JaaS | ✅ | `createBooking` trả 503 ở production khi thiếu `JAAS_*` |
| 0.8 | Body limit `analyze-face` | ✅ | `express.json` 1.5mb riêng cho route này |

### AI-09: cờ sàng lọc khóa học trên giao diện

✅ `/moderator/courses`: nhãn kết quả AI sàng lọc trên thẻ khóa chờ duyệt (tối đa 3 cờ nặng nhất) và khối đầy đủ (điểm, tóm tắt, mọi cờ) trong hộp thoại chi tiết. ✅ Mentor: bước "Xem lại & Gửi duyệt" khi tạo khóa hiện cờ theo luật; sửa khóa bấm "Lưu & gửi duyệt" mà còn cờ nghiêm trọng / cảnh báo thì hỏi lại (không chặn). API `POST /api/courses/prescreen-preview`.

### PR-12: chọn CV hợp nhất cho JD (giao diện)

✅ `/cv-analysis/best-fit` (lối vào từ `/cv-analysis`): chọn 2–5 CV trong kho, dán JD, xếp hạng qua `POST /api/cv/best-fit` (PR-05) với lý do, điểm mạnh, khoảng thiếu, kỹ năng khớp / thiếu; nút "Phân tích chi tiết CV này" mở `/cv-analysis/jd` với CV và JD điền sẵn.
