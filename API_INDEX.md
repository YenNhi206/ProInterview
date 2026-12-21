# ProInterview — Tài liệu API & tích hợp (đầy đủ)

File trong repo: `API_INDEX.md`. Cập nhật khi thêm route, đổi FE hoặc đổi provider (Supabase / thanh toán).

## Role và phân quyền

5 role: `customer`, `mentor`, `admin`, `moderator`, `enterprise` (enum trong `models/User.js`).

| Cổng | Middleware | Ghi chú |
|:--|:--|:--|
| `[AUTH]` | `authJwt` | Bearer access JWT, claim `tv` khớp `User.tokenVersion` |
| `[MENTOR]` | `requireMentor` | Thêm điều kiện `Mentor.isActive && isVerified` |
| `[ADMIN]` | `requireAdmin` | |
| `[MODERATOR]` | `requireModerator` | **Admin KHÔNG đi vòng được** — kiểm định nội dung tách khỏi vận hành |
| `[ENTERPRISE]` | `requireEnterprise` | Credit tổ chức là trục riêng, không phải giá trị của `plan` |

`requireRole(...roles)` trong `middleware/requireRole.js` là cổng dùng chung; nó gắn `req.userRole`
để handler phía sau khỏi query lại `User`.

**Duyệt khóa học đã chuyển sang moderator:** `/api/admin/courses/*` không còn tồn tại (trả 404),
thay bằng `/api/moderator/courses/*`. Router moderator vẫn gắn `adminAuditLog` nên mọi thao tác
duyệt vẫn ghi vào `SecurityLog` (`type: moderator_action`; trước 22/11/2026 là `admin_action`) và hiện ở trang `/admin/audit-log` (lọc `?actor=moderator`).

Gán role: `PATCH /api/users/:id/role` — `ASSIGNABLE_ROLES` = `customer | mentor | moderator` (hệ thống chỉ 1 Platform Moderator, quyết định #15 → 409 nếu đã có). HR công ty chỉ vào qua lời mời; tài khoản `company_moderator` không đổi role ở đây (409). Cố vấn đã duyệt đang hoạt động không hạ role ở đây (409 kèm `mentorId`): khóa ở trang Cố vấn trước (A-01). FE: nút cấp / thu hồi Platform Moderator ở `/admin/users/:id`.
Không nâng `admin` qua API (phải sửa trực tiếp DB).

---

## Giỏ hàng và thanh toán nhiều khóa học — đã tích hợp

| Method | Path | Quyền | Contract |
|:--|:--|:--|:--|
| GET | `/api/cart` | AUTH | `{ success, cart: { items, totalAmount, pendingOrder } }`; giá hiện hành từ server |
| POST | `/api/cart/items` | AUTH | Body `{ courseId }`; mỗi khóa tối đa một lần, tối đa 20 khóa |
| DELETE | `/api/cart/items/:courseId` | AUTH | Xóa khỏi giỏ; đơn đã tạo giữ nguyên danh sách và tổng tiền |
| POST | `/api/cart/checkout` | AUTH | Body `{ couponCode? }`; trả `{ success, order }`, tự dùng lại đơn đang chờ |
| GET | `/api/cart/orders/:id` | AUTH, chủ đơn | Trả `{ success, order }`; trạng thái `preparing/pending/processing/paid/expired` |
| DELETE | `/api/cart/orders/:id` | AUTH, chủ đơn | Hủy đơn, trả khóa về giỏ, nhả mã giảm giá. Đơn `pending` còn hạn mã CK hoặc đã báo chuyển khoản → **409** (tiền về sau khi hủy không khớp được đơn); đơn vừa đổi trạng thái → 409 |
| POST | `/api/admin/cart-orders/:id/confirm-transfer` | ADMIN | Body `{ force: true, forceNote, amount }`; đối soát đúng **tổng đơn** |

`order` có `id`, `orderRef`, `items`, `totalAmount`, `couponCode`, `status`, `paymentExpiresAt`.
Webhook SePay hiện có và `/api/payments/transfer-status` hỗ trợ `entityType: "cart"` (và `"learning_path"` từ LP-10, xem A.17).
Đơn giữ nguyên giá/ưu đãi sau khi tạo QR; server áp dụng Pro/Elite và coupon trên tổng tiền.
`CartOrder` quản lý mã chuyển khoản chung; `Enrollment.cartOrderId` liên kết từng khóa, giữ nguyên index mã thanh toán riêng và ledger từng enrollment.
Xác nhận từng enrollment thuộc giỏ qua endpoint cũ trả 409. Đơn quá hạn giải phóng toàn bộ ghi danh pending, giữ giỏ; tiền đã nhận được lưu trước khi mở quyền học để có thể tiếp tục khi gián đoạn.
Trang `/cart` cho phép xem giỏ, tạo đơn và mở lại `/cart?order=<id>`; sau khi đủ quyền học, trạng thái là `paid`.

Job `bookingStaleSweepJob` chạy ngay khi backend kết nối DB, rồi mỗi 20 phút:
hủy booking `pending` chưa trả tiền đã quá giờ bắt đầu; với booking đã trả tiền quá giờ kết thúc + 60 phút, ghi `staleFlaggedAt` và gửi thông báo một lần cho học viên/mentor/admin; quá giờ kết thúc 24 giờ, mentor đã check-in, không có báo vắng đang mở và không phải buổi lộ trình / đánh giá 0đ thì tự chốt `completed` và ghi thu nhập cho mentor (vẫn giữ 7 ngày, A-03).
Job không tự phạt, hoàn tiền hoặc đổi trạng thái buổi đã trả tiền. Admin có bộ lọc **Quá giờ cần rà soát**.
Chi tiết triển khai và kiểm thử: [`docs/CART_BOOKING_PORT.md`](./docs/CART_BOOKING_PORT.md).

| Phần | Nội dung |
|:-----|:---------|
| **A** | Backend Express — entrypoint `backend/src/server.js` |
| **B** | Supabase Edge (CV), D-ID — FE gọi trực tiếp |
| **C** | Tham chiếu contract (method/path); **BE/FE** xem [`ROADMAP.md`](./ROADMAP.md) Phase 1–5 |

---

## Mục lục

1. [Chú giải trạng thái](#chú-giải-trạng-thái)
2. [Biến môi trường liên quan](#biến-môi-trường-liên-quan)
3. [Base URL & xác thực](#base-url--xác-thực)
4. [Phần A — Backend Express](#phần-a--backend-express-đã-có-trong-repo)
5. [Phần B — Tích hợp ngoài](#phần-b--tích-hợp-ngoài-fe-gọi-trực-tiếp)
6. [Phần C — Roadmap API (tham chiếu)](#phần-c--roadmap-api-tham-chiếu)
7. [Query params chuẩn (dự kiến)](#query-params-chuẩn-dự-kiến)
8. [Định dạng response](#định-dạng-response)
9. [Mã lỗi gợi ý](#mã-lỗi-gợi-ý)
10. [Roadmap triển khai (gợi ý sprint)](#roadmap-triển-khai-gợi-ý-sprint)
11. [Model MongoDB](#model-mongodb)
12. [Bản đồ file trong repo](#bản-đồ-file-trong-repo)

---

## Chú giải trạng thái

| Ký hiệu | Ý nghĩa |
|:--------|:--------|
| ✅ | Đã có backend Express và đang dùng / có thể gọi từ FE. |
| 🔧 | Đã có backend nhưng FE chưa nối, hoặc chỉ một phía. |
| 📋 | Chưa có route trong Express — đặt tên theo kế hoạch / spec. |
| 🌐 | API bên thứ ba (không phải server trong repo). |
| `[AUTH]` | Cần `Authorization: Bearer <token>`. |
| `[MENTOR]` | Cần role `mentor`. |
| `[ADMIN]` | Cần role `admin`. |

---

## Biến môi trường liên quan

| Biến | Vai trò |
|:-----|:--------|
| `MONGO_URI`    | Kết nối MongoDB (backend). |
| `JWT_SECRET`   | Ký / verify JWT cho `/api/auth`. |
| `JWT_EXPIRES_IN` | Thời hạn token (mặc định `7d`). |
| `GOOGLE_CLIENT_ID` | Xác thực Google (`POST /api/auth/google`). |
| `PORT` | Cổng backend (mặc định `5000`). |
| `CORS_ORIGIN` | Danh sách origin CORS (tùy chọn). |
| `VITE_API_URL` | FE: base URL backend production (`frontend/src/app/utils/api.js`). |
| D-ID API key | FE phỏng vấn AI — `useDIDStream` / cấu hình trang Interview. |

---

## Base URL & xác thực

| Nguồn | Base URL |
|:------|:---------|
| **Express** | Dev: cùng origin, Vite proxy `/api` → `http://localhost:5000`. Prod: `VITE_API_URL` (bỏ `/` cuối) hoặc `http://localhost:5000`. |
| **Supabase Edge** | `https://<projectId>.supabase.co/functions/v1/make-server-64a0c849/` — `projectId` từ `/utils/supabase/info.js`. |
| **D-ID** | `https://api.d-id.com` |

| Nguồn | Header / auth |
|:------|:--------------|
| **Express** | `Authorization: Bearer <access_token>` từ `POST /api/auth/login` hoặc `/google`. **Không** dùng JWT Supabase cho `/api/*`. |
| **Supabase Edge** | `Authorization: Bearer <token>` khi có. Edge có thể từ chối JWT backend — FE có fallback demo. **Không** gửi `apikey` (CORS). |
| **D-ID** | `Authorization: Basic base64(<API_KEY> + ":")` và `Content-Type: application/json`. |

---

## Phần A — Backend Express (đã có trong repo)

**Entrypoint:** `backend/src/server.js`  
Routers mount: `/api/auth`, `/api/mentors`, `/api/bookings`, `/api/plans`, `/api/payments`, `/api/users`, `/api/courses`, `/api/reviews`, `/api/reports`, `/api/mentor`, `/api/notifications`, `/api/admin`, `/api/enrollments`, `/api/cv`, `/api/interviews`, `/api/upload`, `/api/ai`, `/api/analytics`, `/api/mock` *(chỉ ngoài production)*, `/api/coupons`, `/api/competencies`, `/api/mentorship-requests`, `/api/learning-paths`.

### A.1. `GET /`

| | |
|:--|:--|
| **Auth** | Không |
| **Response** | JSON giới thiệu service; gợi ý `/api/health`, `/api/auth`, `/api/mentors`. |

### A.2. `GET /api/health`

| | |
|:--|:--|
| **Auth** | Không |
| **Response** | `ok`, `service`, `database` (`connected` / `disconnected`), `timestamp` |

```json
{
  "ok": true,
  "service": "backend",
  "database": "connected",
  "timestamp": "2026-04-12T12:00:00.000Z"
}
```

`database` = `connected` khi `mongoose.connection.readyState === 1`.

---

### A.3. Module Auth — `/api/auth`

**File:** `backend/src/routes/auth.js`  
**Lưu ý:** Toàn bộ route auth cần MongoDB; nếu không → `503` `{ success: false, error: ... }`.

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| POST | `/api/auth/register` | — | Đăng ký (rate limit theo IP). `role: admin` chỉ ngoài production (cần `ADMIN_INVITE_CODE`); production → 403, cấp admin bằng `npm run admin:grant` (A-04) |
| POST | `/api/auth/login` | — | Email + mật khẩu → access + **refresh token** |
| POST | `/api/auth/google` | — | Google ID token (GIS) → access + refresh |
| POST | `/api/auth/refresh` | — (tuỳ chọn Bearer access cũ) | Body `{ refreshToken }` → access + refresh mới; **blacklist jti** access cũ nếu gửi Bearer |
| GET | `/api/auth/me` | Bearer | Profile hiện tại |
| POST | `/api/auth/logout` | Bearer | Blacklist **jti** access hiện tại + `tokenVersion++` + xóa refresh sessions |
| GET | `/api/auth/sessions` | Bearer | `?currentSessionId=` (id từ refresh token) → phiên + `security` |
| DELETE | `/api/auth/sessions/:sessionId` | Bearer | Thu hồi phiên; nếu là phiên hiện tại → blacklist jti access |
| PATCH | `/api/auth/me` | Bearer | Profile + **đặt/đổi mật khẩu** |
| DELETE | `/api/auth/me` | Bearer | Xóa tài khoản (Settings) |
| GET | `/api/auth/verify-email` | — | Xác thực email (`?token=`) |
| POST | `/api/auth/resend-verification` | — | Gửi lại email xác thực |
| POST | `/api/auth/forgot-password` | — | Yêu cầu reset mật khẩu |
| POST | `/api/auth/reset-password` | — | Đặt mật khẩu mới (`token` + `password`) |
| POST | `/api/auth/presence` | Bearer | Heartbeat online — cập nhật `User.lastSeenAt` → `{ success, lastSeenAt }` |

**Xác minh email (BR-01, N-01 đề xuất al):** tài khoản chưa xác minh dùng được mọi tính năng, trừ thanh toán và gửi yêu cầu mentor. Middleware `requireVerifiedEmail` (`middleware/requireVerifiedEmail.js`) trả **403** `{ success: false, code: "email_not_verified", error }` ở: `POST /api/cart/checkout`, `POST /api/payments/initiate`, `POST /api/payments/subscription/transfer-pending`, `POST /api/bookings`, `POST /api/learning-paths/:id/checkout`, `POST /api/company-practices/:id/checkout`, `POST /api/jobs/:id/practice`, `POST /api/mentorship-requests`; `POST /api/courses/:id/enroll` chỉ chặn khóa có phí (khóa miễn phí và khóa đã mua không chặn). Tài khoản có `googleId` coi như đã xác minh; đăng nhập Google ghi `isEmailVerified: true` khi Google trả `email_verified`. Server chưa cấu hình `MAIL_USER` / `MAIL_PASS` thì không chặn. FE: `authFetch` gặp mã này thì hiện toast có nút "Gửi lại link". Tài khoản Google cũ: chạy `npm run db:mark-google-verified` một lần.

#### Chi tiết từng endpoint

| Endpoint | Body / header | Response thành công | Lỗi thường gặp |
|:---------|:--------------|:---------------------|:---------------|
| `POST /register` | `name`, `email`, `password`, `role?` (`admin` cần `adminInviteCode`) | `201` `{ success: true }` — **không** có `token` | `400`, `403`, `409` |
| `POST /login` | `email`, `password` | `{ success, token, refreshToken, expiresIn, user }` | `401`, `429`, `503` |
| `POST /google` | `credential` | `{ success, token, refreshToken, expiresIn, user }` | `400`–`503` |
| `POST /refresh` | `{ refreshToken }` + header `Authorization: Bearer` (access cũ, khuyến nghị) | `{ success, token, refreshToken, expiresIn, user }` — access cũ bị blacklist theo **jti** | `400`, `401` |
| `GET /me` | `Authorization: Bearer` | `{ success, user }` | `401` nếu token hết hạn, `tv` lệch, hoặc **jti** đã thu hồi |
| `GET /sessions` | Bearer; query `?currentSessionId=<sessionId từ refresh>` | `{ success, sessions: [{ id, createdAt, lastUsedAt, expiresAt, userAgent, ip, fingerprint, fingerprintShort, deviceLabel, isCurrent, isSuspicious, matchesCurrentDevice }], security: { suspiciousCount, majorityFingerprintShort, currentSessionId } }` | `401` |
| `DELETE /sessions/:sessionId` | Bearer | `{ success: true }` — thu hồi refresh; phiên hiện tại → blacklist access **jti** | `400`, `401`, `404` |
| `POST /logout` | `Authorization: Bearer` | `{ success: true }` — blacklist **jti** access + `tokenVersion++` + xóa mọi refresh | `401` |
| `PATCH /me` | JSON: mật khẩu +/ hoặc profile | `{ success, user }`; **đổi mật khẩu** thêm `token`, `refreshToken`, `expiresIn` | `400`, `401`, `409` |

**Đổi mật khẩu (`PATCH /me`):** gửi `newPassword` hoặc `password`. Chưa liên kết Google → bắt buộc `currentPassword`. Đã liên kết Google → `currentPassword` tùy chọn. Đổi mật khẩu → `tokenVersion++`, xóa mọi refresh cũ, trả **access + refresh mới**.  
**Không** dùng `POST /api/auth/change-password` — gộp trong `PATCH /me`.

**Token:** Access JWT có claim `tv` khớp `User.tokenVersion` và **`jti`** (UUID). Blacklist jti lưu trên `User.revokedAccessJtis` (tự prune theo `expAt`) khi logout, refresh (xoay token), thu hồi phiên hiện tại, đổi mật khẩu. **Refresh** dạng `sessionObjectId:secret` (opaque), lưu hash trong `authSessions` (tối đa 10 phiên/user). FE gửi `Authorization: Bearer` kèm `POST /refresh` để vô hiệu access cũ ngay. Env gợi ý: `JWT_ACCESS_EXPIRES_IN` hoặc `JWT_EXPIRES_IN` (mặc định access **15m** nếu không set), `REFRESH_TOKEN_DAYS` (mặc định 30), `REFRESH_TOKEN_PEPPER` (tuỳ chọn, mặc định dùng `JWT_SECRET`), `AUTH_STRICT_SESSION_FINGERPRINT=true` (prod).

**Khóa tài khoản (admin):** `PATCH /api/admin/users/:id/status` với `isActive: false` → tăng `tokenVersion`, xóa `authSessions`, user không dùng được access/refresh.

**Profile (`PATCH /me` — một phần):** `name`, `phone`, `position`, `school`, `field`, `avatar`, `expertise`, `experience`, `hourlyRate`, `bio`, `email` (check trùng). **Không** tự đổi `role` lên mentor qua `/me` — chỉ **admin** gán qua `PATCH /api/users/:id/role` (Bearer admin).

#### `user` public (`toPublicUser`)

| Field | Mô tả |
|:------|:------|
| `id` | `_id` string |
| `email`, `name`, `role`, `avatar` | |
| `phone` | Mặc định `""` |
| `position` | `desiredPosition` / `position` |
| `school` | |
| `field` | Skill đầu (alias) |
| `expertise` | Mảng skills |
| `experience` | Chuỗi |
| `hourlyRate`, `bio` | |
| `plan`, `planExpiresAt` | |
| `hasGoogleLogin` | `true` nếu có `googleId` / `googleSub` (không rỗng) |
| `isEmailVerified` | Trạng thái xác minh email (tài khoản email/password) |
| `notificationPrefs` | Tuỳ chọn thông báo theo role, chỉ một nhánh: `customer`, `mentor`, `moderator`, `company` (company_moderator) hoặc `admin`. `PATCH /api/auth/me` nhận `{ notificationPrefs: { <nhánh của role>: { <khóa>: bool } } }`; khóa: `backend/src/constants/notificationPrefs.js` |

**FE:** `frontend/src/app/utils/auth.js`, `Settings.jsx`, …

**Logout:** `POST /api/auth/logout` (Bearer) — blacklist jti + tăng `tokenVersion`; FE `logout()` gọi API rồi xóa `localStorage` (`prointerview_auth`, `prointerview_access_token`, `prointerview_refresh_token`).

---

### A.4. Module Mentors — `/api/mentors`

**File:** `backend/src/routes/mentors.js` — cần MongoDB; danh sách chỉ gồm mentor có `userId` (tài khoản thật).

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| GET | `/api/mentors` | — | Danh sách |
| GET | `/api/mentors/me` | Bearer | Hồ sơ mentor của user đăng nhập; có `pendingPricePerHour` (giá đang chờ admin duyệt) |
| POST | `/api/mentors/apply` | Bearer | Đăng ký làm mentor. Hồ sơ đã duyệt nộp lại: giữ nguyên giá đang áp dụng (`targetRate` bị bỏ qua) |
| GET | `/api/mentors/:id/availability` | — | Lịch rảnh |
| GET | `/api/mentors/:id/reviews` | — | Review theo mentor |
| PATCH | `/api/mentors/me` | Bearer + Mentor | Sửa profile mentor. **Không đổi giá**: bỏ qua `pricePerHour` và `sessionTypes[].price` (giá từng loại buổi tính lại từ giá đang áp dụng theo thời lượng). Đổi giá qua `POST /api/mentor/request-price-change` + admin duyệt |
| PATCH | `/api/mentors/me/availability` | Bearer + Mentor | Cập nhật lịch rảnh |
| PATCH | `/api/mentors/me/availability/block` | Bearer + Mentor | Chặn ngày |
| GET | `/api/mentors/:id` | — | Chi tiết — `id` = `publicId` hoặc `_id` |

---

### A.5. Module Courses — `/api/courses`

**File:** `backend/src/routes/courses.js`

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| GET | `/api/courses` | — | Danh sách khóa học (published) |
| GET | `/api/courses/:id` | — | Chi tiết khóa học |
| GET | `/api/courses/:id/lessons/:lessonId` | Bearer | Nội dung bài học (có kiểm tra ghi danh) |
| GET | `/api/courses/:id/lessons/:lessonId/qa` | Bearer | Danh sách Q&A theo bài (học viên đã ghi danh / bài preview) |
| POST | `/api/courses/:id/lessons/:lessonId/qa` | Bearer | Gửi câu hỏi `{ question }` — lưu `CourseQA` |
| GET | `/api/courses/:id/lessons/:lessonId/notes` | Bearer | Ghi chú bài học (học viên đã ghi danh) |
| PUT | `/api/courses/:id/lessons/:lessonId/notes` | Bearer | Lưu ghi chú `{ content }` trên `Enrollment` |
| POST | `/api/courses` | Bearer + Mentor | Tạo khóa học mới |
| POST | `/api/courses/prescreen-preview` | Bearer + Mentor | **AI-09.** Xem trước cờ sàng lọc theo luật (`ruleFlags` của AI-08) trên nội dung đang soạn, body cùng dạng tạo / sửa khóa (`chapters`, `outcomes`). Trả `{ flags[] { code, severity, message, evidence, source: "rule" }, rules }`. Không gọi LLM, không ghi DB |
| PUT | `/api/courses/:id` | Bearer + Mentor | Cập nhật khóa học. Khóa `published` / `pending_update` → lưu vào `pendingUpdate` chờ duyệt; khóa `pending_review` → ghi thẳng và AI sàng lọc lại (AI-08); khóa `archived` còn học viên đã trả tiền → **409** |
| PATCH | `/api/courses/:id/publish` | Bearer + Mentor | Xuất bản khóa học |
| DELETE | `/api/courses/:id` | Bearer + Mentor | Lưu trữ / xóa mềm khóa học |

---

### A.6. Module Enrollments — `/api/enrollments`

**File:** `backend/src/routes/enrollments.js`

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| GET | `/api/enrollments/my` | Bearer | Khóa học tôi đã ghi danh |
| POST | `/api/courses/:id/enroll` | Bearer | Ghi danh khóa học (nằm trong `courses.js`) |
| PATCH | `/api/enrollments/:id/progress` | Bearer | Cập nhật tiến độ học tập |
| PATCH | `/api/enrollments/:id/submit-transfer` | Bearer | Gửi mã CK ghi danh khóa |
| GET | `/api/enrollments/:id/certificate` | Bearer | Lấy hoặc tạo chứng chỉ hoàn thành |

---

### A.7. Module CV — `/api/cv`

**File:** `backend/src/routes/cv.js`

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| GET | `/api/cv/quota` | Bearer | Kiểm tra quota phân tích CV |
| POST | `/api/cv/analyses` | Bearer | Lưu kết quả phân tích (sau khi chạy Python). N-11: gửi `analysisId` (từ `/api/cv/analyze*`) thì ghi đè vào bản ghi đó → `200`, không trừ lượt nếu đã trừ; bản ghi `failed` → `409`; không có `analysisId` → tạo mới `201` như cũ |
| GET | `/api/cv/analyses` | Bearer | Danh sách lịch sử phân tích (chỉ bản đã xong; bỏ `processing`/`failed`) |
| GET | `/api/cv/analyses/:id` | Bearer | Chi tiết bản phân tích |
| DELETE | `/api/cv/analyses/:id` | Bearer | Xóa bản phân tích |

**Proxy Python** (`backend/src/routes/cvMatch.js`, cần `CV_ANALYZER_URL`):

| Method | Path | Mô tả |
|:-------|:-----|:------|
| POST | `/api/cv/analyze` | Khớp từ khóa CV+JD (không LLM) |
| POST | `/api/cv/analyze/full` | Khớp + chấm điểm (LLM/Ollama) |
| POST | `/api/cv/analyze/suggestions` | Pipeline đầy đủ + gợi ý (JD) |
| POST | `/api/cv/analyze/field` | Phân tích theo ngành (`field` form field). AI lỗi → 503, không trừ lượt, không trả dữ liệu mẫu |
| POST | `/api/cv/best-fit` | PR-05, `cvBestFitService.js`. JSON `{ cvIds: [2–5 id CV trong kho /api/cvs, không trùng], jdText? (30–20.000 ký tự) \| jobPostId? (job đang mở) }`. Cần còn lượt phân tích CV (không trừ lượt), rate limit như `/analyze`. Node gửi file đã tải lên (PDF / DOCX / TXT) hoặc chữ soạn trong editor (`content`) sang Python `POST /best-fit` (multipart `jd_text`, `items` JSON, `files[]`). Một lượt LLM cho cả bộ; `score = 0,7 × điểm AI + 0,3 × điểm kỹ năng`; LLM lỗi hoặc thiếu CV trong kết quả → xếp theo kỹ năng (`mode: "skills"`). → `{ success, bestFit: { ranking[] { cvId, title, source file \| web (bản đã chấm: tệp gốc hay bản sửa trên web), rank, score \| null, skillScore, aiScore, reason, strengths[], gaps[], matchingSkills[], missingSkills[], error }, bestCvId, mode ai \| skills, jdSource { type text \| job, jobPostId?, title? }, elapsedMs } }`. CV không đọc được đứng cuối, `score: null`, có `error`. Lỗi: 400 đầu vào, 404 CV không thuộc user / job không mở, 403 hết lượt, 503 / 504 / 502 Python |

**Python `POST /validate` (PR-03, `cv_jd_matching/cv_validator.py`):** multipart `file` (PDF / DOCX / TXT) hoặc form `text`, `use_llm` (mặc định `true`). Luật đếm 4 nhóm mục (Kinh nghiệm, Học vấn, Kỹ năng, Liên hệ) và dấu hiệu giấy tờ khác (hóa đơn, JD, thư xin việc, hợp đồng, sao kê, bảng điểm, báo cáo, biên bản, hướng dẫn sử dụng, công thức); chỉ gọi LLM khi luật không chắc, LLM lỗi thì quyết theo điểm luật. Luôn `200` → `{ is_cv, confidence, method heuristic | llm | heuristic_fallback | file_type, doc_type, reason (tiếng Việt), signals, missing_sections[] }`; `400` khi thiếu cả file lẫn text. Ảnh → `doc_type: "image"`; định dạng khác hoặc PDF không đọc được → `"unreadable"`. Chưa có route Express gọi tới: upload CV (PR-04) đang kiểm bằng `services/cvValidator.js`.

**Tệp:** 4 route `/analyze*` nhận PDF / DOCX / TXT, tối đa 10MB mỗi tệp, sai → 400. **Khóa:** Node gửi `X-Analyzer-Key` = `CV_ANALYZER_KEY`; dịch vụ Python có đặt biến này thì từ chối (401) mọi request thiếu hoặc sai khóa, trừ `/` và `/health`.

**N-11:** cả 4 route nhận form field `analysisId` (tùy chọn) và luôn trả `analysisId` (kể cả khi lỗi). Server mở `CVAnalysis` `processing` trước khi gọi Python; Python 2xx → `completed` + `result.match` + trừ 1 lượt quota; lỗi → `failed` + `error`. Mỗi lần gọi ghi `meta.processingTimeMs` và log `cv_analysis_timing` (`durationMs`, `pythonMs`, `endpoint`, `httpStatus`). FE gửi lại `analysisId` khi thử bậc thấp hơn (suggestions → full → basic) và khi lưu.

**FE:** `cvApi.js` (lịch sử CRUD), `CVAnalysis.jsx` (phân tích qua `/api/cv/analyze*`). **Production:** Express + Python. **Supabase Edge:** chỉ khi `VITE_SUPABASE_PROJECT_ID` — fallback tùy env, không bắt buộc.

---

### A.8. Module Interviews — `/api/interviews`

**File:** `backend/src/routes/interviews.js`

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| GET | `/api/interviews/roles` | Bearer | **IV-08:** vị trí có kịch bản phỏng vấn `approved` (fresher) và hồ sơ kỹ năng `active`: `roles[] { key, name, level, salaryBands {basicMax, standardMax, advancedMax} }`. Màn cài đặt chỉ cho chọn các vị trí này |
| POST | `/api/interviews/sessions/plan-preview` | Bearer | **IV-08:** xem trước kế hoạch buổi, **không trừ lượt**. Body như tạo buổi theo kịch bản (`roleCategory`, `salary` hoặc `salaryBand`, `cvText` / `cvId`, `jdText`, `jobPostId`, `seed` tùy chọn). Trả `preview { seed, tier, salaryBand, outOfRange, hasJd, skillsToAsk[] {skillKey, name, reason}, matchedSkills[] {skillKey, name, priority A \| B \| C, reason, sources, evidence[]}, questionCount, scoredQuestionCount, companyQuestionCount }`; không trả chữ câu hỏi. Gửi lại `seed` khi tạo buổi để ra đúng bộ câu đã xem. Lỗi: vị trí sai / lương sai / `jobPostId` sai định dạng 400; vị trí chưa có kịch bản `approved` hoặc hồ sơ kỹ năng 409; `cvId` không phải của mình 404. Job đã đóng thì bỏ qua job |
| POST | `/api/interviews/sessions` | Bearer | Tạo phiên phỏng vấn thử. **IV-09:** bắt buộc `roleCategory`, thiếu → 400 "Vui lòng chọn vị trí phỏng vấn.", không trừ lượt (luồng cũ 3 câu baseline + follow-up LLM đã gỡ). **IV-08:** buổi theo kịch bản: server khớp CV/JD (IV-06), dựng kế hoạch (`planInterviewSession`, IV-07) rồi mới trừ lượt; lỗi như `plan-preview`, không trừ lượt. `questions[]` mỗi câu có `source: "plan"` (câu ngân hàng) hoặc `"company"`, `questionBankId`, `stage`, `questionType`, `difficulty`, `skillKeys`, `skillKey`, `skillReason`, `scored`, `scoreWeight`, `answerTimeSec`, `transitionLineKey`, `transitionLine` (chữ lời dẫn, `config/interviewPromptLines.js`; câu đầu buổi thêm lời chào). Free 5 câu chấm + 1 câu kết thúc, Pro 7 + 1, cộng tối đa 2 câu doanh nghiệp (JB-06); `questionsAllowed` = số câu của kế hoạch; lưu `plan` (xem DATABASE.md). **Không nhận câu hỏi từ body.** **JB-06:** body nhận `jobPostId` tùy chọn (sai định dạng → 400, không trừ lượt). Server chèn tối đa 2 câu doanh nghiệp: có `jobPostId` (job đang mở) thì câu của job đó, không có thì câu của **một** doanh nghiệp ngẫu nhiên cùng vị trí (`competencyProfile.roleCategory` → `roleCategoryKeysForInterviewRole`). Câu hợp lệ: `approved`, trong câu áp dụng của rubric `approved` gắn với job, thuộc job đó hoặc dùng chung. Session lưu `companyQuestions[] { questionId, companyId, jobPostId, rubricId }`. Phiên cũ vẫn đọc được `source` `baseline` / `llm_followup`. FE đọc `session.questions` từ response. **C-09 (đề xuất ax):** body không có `inferredRole` thì lưu `position` (đã trim, tối đa 120 ký tự) vào `inferredRole` làm tên buổi ở lịch sử |
| PATCH | `/api/interviews/sessions/:id` | Bearer | Cập nhật câu trả lời. **IV-10:** nhận thêm `responseStatus` (`answered` \| `no_response` \| `skipped`; giá trị khác → 400) và `interactionEvents[] { type, at }` (thay cả danh sách của câu; loại lạ bị bỏ, `at` sai thì lấy giờ server, tối đa 50). Loại sự kiện: `silence_check_played`, `repeat_intro_played`, `question_repeated`, `repeat_requested`, `moved_next_no_response`, `time_up`, `mic_muted_by_candidate`, `mic_unmuted_by_candidate`, `mic_unavailable`, `skipped_by_candidate` (`constants/interviewInteraction.js`). Không gửi thì giữ giá trị cũ |
| GET | `/api/interviews/sessions/:id/room-config` | Bearer | **IV-10:** cấu hình phòng phỏng vấn của buổi (chủ buổi; id sai 400, buổi người khác 404): `silence { silenceCheckAfterSec, repromptWaitSec, maxReprompts }` chụp lúc tạo buổi (IV-18; buổi cũ dùng mặc định 10 / 8 / 2) và `promptLines { silence_check, repeat_intro, move_next, mic_issue, time_up }` (chữ đã duyệt, `config/interviewPromptLines.js`). **IV-15:** thêm `probes { enabled, stages[] }` (`plan.probesEnabled`; giai đoạn được đào sâu `cv_experience`, `technical`, `behavioral`). Thêm `promptVideos { silence_check?, repeat_intro?, move_next?, time_up? }`: link video câu nhắc đã warmup (IV-19) theo `hrGender` của buổi, chỉ đọc cache (không render, không CostEvent); câu chưa có video thì không có key, phòng đọc bằng giọng trình duyệt. Thêm `transitionVideos { [chỉ số câu]: [{ key, text, url|null }] }`: lời dẫn đọc trước câu (câu đầu: `greeting` + lời dẫn phần) theo thứ tự, chỉ có câu khi ít nhất một đoạn đã có video; đoạn `url: null` phòng đọc bằng giọng trình duyệt. Thêm `probeVideos { probe_own_role?, probe_result?, probe_example?, probe_why?, probe_alternative? }` khi buổi bật câu đào sâu (IV-15) |
| POST | `/api/interviews/sessions/:id/probe` | Bearer | **IV-15:** body `{ questionIndex, transcript }`. Chọn câu đào sâu đã duyệt cho câu vừa trả lời: AI (prompt `probe_select`, `probe-v1`) chỉ trả một key trong `config/interviewProbes.js` hoặc `none`; key lạ → không hỏi. Trả `probe { key, text } \| null`. Không hỏi (không gọi LLM) khi buổi không bật `plan.probesEnabled` (gói Free hoặc `INTERVIEW_PROBES_ENABLED=false`), câu không chấm / ngoài giai đoạn, câu `responseStatus` khác `answered`, câu trả lời < 8 từ, chưa cấu hình LLM hoặc LLM lỗi. Tối đa 1 câu / câu chính: gọi lại trả câu cũ. Lưu `answers[i].probe {key, text, reason, promptVersion, selectedAt}`, ghi log `interview_probe_selected` (kèm `reason`). Buổi không `in_progress` 409, người khác 404 |
| PATCH | `/api/interviews/sessions/:id/probe` | Bearer | **IV-15:** body `{ questionIndex, transcript, durationSeconds }`. Lưu câu trả lời đào sâu vào `answers[i].probe`; câu chưa có câu đào sâu 404. Khi AI chấm nháp, câu trả lời đào sâu gộp vào câu chính (không có điểm riêng) |
| POST | `/api/interviews/sessions/:id/complete` | Bearer | Hoàn thành buổi (không trả điểm). **IV-11:** trả thêm `evaluationStatus`; buổi theo kịch bản (`awaiting_ai`) được AI chấm nháp nền ngay sau khi lưu (ghi `aiDraftEvaluation`, chuyển `pending_review`, sinh 1 ModerationItem `session_review`); gọi lại khi buổi đã `completed` mà lần chấm nháp trước lỗi thì chấm lại |
| POST | `/api/interviews/sessions/:id/evaluate` | Bearer | Chấm điểm / feedback bổ sung. **IV-08:** không nhận `questions` từ body; phiên không có câu thì dựng từ `answers[].questionText`, không có nữa → 400. **IV-11:** response có `evaluationStatus` (`null` buổi cũ, `pending_review`, `finalized`). Buổi theo kịch bản chưa chốt → 200 `{ evaluationStatus: "pending_review", evaluation: null, inferredRole, totalDurationSeconds, behavioralSummary, behavioralPerQuestion, freeQuestionCount }`, không có điểm hay nhận xét (buổi `awaiting_ai` được chấm nháp nền, `in_progress` được hoàn thành trước); đã chốt → kết quả từ `finalEvaluation`, điểm rubric câu doanh nghiệp lấy từ bản chốt; **IV-13:** kèm `review { reviewedAt, mode, strengths[], improvements[] }` (buổi cũ `review: null`), bản chốt chế độ `manual` có `perQuestion[].scores: null` (FE ẩn phần 4 tiêu chí). Buổi cũ giữ cách cũ. Mỗi `perQuestion[]` kèm trạng thái kiểm định: `evaluationIncomplete`, `incompleteFields`, `moderatorOverride` (điểm moderator chấm lại, không ghi đè điểm AI), `responseStatus` (IV-10; `no_response` → trang Feedback ghi "Ứng viên không trả lời") và `openReports` (loại báo cáo AI `interview_question` / `interview_evaluation` của chính user còn chưa xử lý; chỉ có khi phiên đã chấm trước đó). Trang Feedback dùng để hiện "Đang chờ kiểm định" và ưu tiên điểm moderator (N-10). `freeQuestionCount` (JB-06): số câu đầu buổi user free xem được kết quả (3 baseline + câu doanh nghiệp). Câu doanh nghiệp (JB-07) có thêm `company` {id, name}, `rubricStatus` (`scored` \| `no_answer` \| `failed` \| `pending`) và `rubricScores[]` {criterionKey, criterionName, shrmKey, weight, score 0–5, evidenceQuote}; câu khác không có các trường này. Chấm rubric chạy song song lần chấm đầu; đã chấm thì không chấm lại, `failed` được chấm bù ở lần gọi sau; trích dẫn luôn là đoạn có trong transcript (không khớp thì rỗng). Chi phí ghi CostEvent `rubric_scoring`. **Đề xuất ay:** buổi đã chấm thì trả kết quả đã lưu (kể cả `abandoned`); buổi `abandoned` chưa chấm → 409, không gọi LLM; buổi `in_progress` (phòng phỏng vấn chuyển sang trang kết quả khi `POST /complete` lỗi) được hoàn thành trước khi chấm như `/complete`: bù câu trả lời trong body cho câu chưa có transcript (không ghi đè), ghi `completedAt`, `totalDurationSeconds` |
| POST | `/api/interviews/sessions/:id/analyze-face` | Bearer | Vision — cảm xúc khuôn mặt (body `imageBase64`, JSON limit riêng 1.5mb). Chưa có `consent.camera` → trả `emotion: null, reason: "no_camera_consent"`, không gọi Vision |
| POST | `/api/interviews/generate-questions` | Bearer | **IV-09:** đã ngừng, luôn trả **410** `"Chức năng này đã ngừng sử dụng."` |
| POST | `/api/interviews/sessions/:id/generate-followup-questions` | Bearer | **IV-09:** đã ngừng, luôn trả **410**; không sinh câu bằng LLM trong buổi, không thu câu `llm_followup` vào ngân hàng. Dữ liệu cũ giữ nguyên |
| POST | `/api/interviews/extract-cv-text` | Bearer | Trích text từ CV upload |
| GET | `/api/interviews/sessions` | Bearer | Lịch sử phỏng vấn của chính user, mới nhất trước. **C-09 (đề xuất ax):** bỏ buổi `abandoned` (N-07); mỗi phần tử chỉ có `_id`, `status`, `inferredRole`, `hrGender`, `createdAt`, `completedAt`, `totalDurationSeconds`, `feedbackGeneratedAt`, `feedback.overallScore`, `feedback.generalComment` (câu hỏi, câu trả lời, điểm từng câu lấy ở `GET /sessions/:id`), cộng `score5` (0–5, 1 chữ số thập phân; `null` khi chưa chấm), `scoredQuestionCount`, `lockedQuestionCount`. `score5` tính như "Tổng điểm" ở trang kết quả: câu có điểm moderator chấm lại (`answers[i].moderatorOverride.overall`) dùng điểm đó, user không Pro chỉ tính số câu xem được (`freeQuestionCount`). `feedback.overallScore` (0–100, điểm AI gốc, mọi câu) giữ nguyên cho thống kê. FE: khối "Lịch sử phỏng vấn AI" trên `/dashboard`. **IV-11:** thêm `evaluationStatus`; buổi theo kịch bản chưa chốt có `score5: null`, `feedback: {}`, `feedbackGeneratedAt: null` (FE hiện "Chờ chuyên gia đánh giá"); đã chốt thì điểm tính từ `finalEvaluation` |
| GET | `/api/interviews/sessions/:id` | Bearer | Chi tiết phiên phỏng vấn. **IV-11:** không bao giờ có `aiDraftEvaluation`; buổi theo kịch bản bỏ `answers[].rubricScores`, `rubricScoring`, `evaluationIncomplete`, `incompleteFields`, `moderatorOverride`; chưa chốt thì `finalEvaluation: null`, `feedbackGeneratedAt: null` |

---

### A.9. Module Upload — `/api/upload`

**File:** `backend/src/routes/upload.js`

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| POST | `/api/upload/avatar` | Bearer | Ảnh đại diện → Cloudinary hoặc `/uploads` local |
| POST | `/api/upload/cv` | Bearer | CV (PDF/DOC) |
| POST | `/api/upload/jd` | Bearer | JD (PDF) |
| POST | `/api/upload/course-thumbnail` | Bearer + Mentor | Ảnh bìa khóa |
| POST | `/api/upload/course-video` | Bearer + Mentor | Video bài học |

### A.10. Module Admin — `/api/admin`

**File:** `backend/src/routes/admin.js` · **Auth:** `[ADMIN]`

| Method | Path | Mô tả |
|:-------|:-----|:------|
| GET | `/api/admin/stats` | Thống kê tổng quan: users, mentors, bookings, `plans`, `enrollmentsPaid`, `courses`, `reportsOpen`, `bookingsByStatus`, `recentBookings` |
| GET | `/api/admin/users` | Danh sách user (`limit` ≤ 1000, mới nhất trước) + `total`. Mỗi item có `isOnline`, `lastSeenAt`, `adminLock`, `accountClosedAt`, `company` {`_id`, `name`, `status`} (HR), `mentor` {`_id`, `status`, `isVerified`, `isActive`, `lockPending`}, `planActive` (gói trả phí còn hạn) |
| GET | `/api/admin/users/:id` | Chi tiết user + `stats.bookingsCount`, `stats.enrollmentsCount`, `isOnline`, `lastSeenAt`; như dòng danh sách: `company` (HR), `mentor` {_id, status, isVerified, isActive, lockPending}, `planActive`; thêm `hasGoogleLogin` và `roleStats` theo vai trò (`kind`: customer / mentor / company_moderator / moderator / admin; `services/adminUserRoleStats.js`) (A-01). Cố vấn cũ thiếu `status` được coi là `active` |
| PATCH | `/api/admin/users/:id/status` | Khóa / mở — body `{ isActive: boolean, reason }`; khóa bắt buộc `reason` (≤ 500, lưu `User.adminLock`, ghi nhật ký), thiếu → 400; tự khóa mình → 400; khóa tài khoản admin → 409; tài khoản đã đóng → 409 · Người dùng là cố vấn đã duyệt đang hoạt động → **409** kèm `mentorId` (khóa ở trang Cố vấn trước, `PATCH /api/admin/mentors/:id/status`); mở tài khoản không tự mở lại cố vấn đã duyệt; hồ sơ cố vấn chưa duyệt giữ `isActive: false` sau khi mở (vẫn nằm ở trang Duyệt cố vấn, A-02) |
| GET | `/api/admin/mentors` | Danh sách mentor, chỉ đọc (A-02: không còn tự bật lại `available` của cố vấn tạm ngưng nhận lịch; thiếu hồ sơ thì chạy `sync:mentor-profiles`) — `isOnline`, `lastSeenAt` (từ `userId`), `upcomingBookings` (số buổi `pending`/`confirmed`/`in_progress` chưa kết thúc) |
| GET | `/api/admin/mentors/:id` | Chi tiết mentor + `stats.sessionsCount`, `isOnline`, `lastSeenAt`, `upcomingBookings` |
| PATCH | `/api/admin/mentors/:id/status` | Bật / tắt mentor — body `{ isActive, reason, mode }`; duyệt hồ sơ mới hoặc mở lại cố vấn khi tài khoản người dùng đang bị khóa → **409**; duyệt hồ sơ của tài khoản đang là Platform / Company Moderator → **409** (duyệt sẽ ghi đè role, A-02); khóa (`isActive: false`) bắt buộc `reason` (≤ 500 ký tự, thiếu → 400), mentor nhận thông báo kèm lý do. `mode` (mặc định `immediate`, sai → 400): **`after_obligations`** ghi `Mentor.lockPending`, ngừng nhận học viên mới (ẩn khỏi `/api/mentors`, chặn đặt lịch, gửi / chọn offer, tạo lộ trình, nhận buổi đánh giá, mua khóa học qua giỏ và trực tiếp), rút offer đang chờ và mở lại yêu cầu mentor chưa trả tiền lộ trình; buổi đã đặt, lộ trình `active` / đang chờ chuyển khoản vẫn tiếp tục; `bookingStaleSweepJob` (`finalizePendingMentorLocks`) tự khóa khi hết việc; trả `locked: false`, `obligations` {`openBookings`, `activePaths`, `payingPaths`, `total`}, `releasedRequests`. **`immediate`**: 409 nếu còn lộ trình `active` hoặc đang chờ thanh toán; buổi chưa bắt đầu tự hủy (`cancelBookingsOfSuspendedMentor`): đã trả → hoàn 100% (`refund_pending`, `mentorCancelResolution: mentor_suspended_refund`), chưa trả → `failed`, ứng viên nhận thông báo; trả `cancelledBookings` (`cancelled`, `refundPending`, `refundTotalVnd`, `learningPathClosed`, `skippedStarted`, `skippedAwaitingTransfer`) và `upcomingBookings` (buổi còn lại cần xử lý tay). Mở lại mentor đã duyệt gửi thông báo "Tài khoản cố vấn đã được mở lại"; `isActive: true` khi đang chờ khóa = hủy lệnh chờ khóa (`lockPending: null`, thông báo "Đã hủy lệnh khóa tài khoản cố vấn"). `GET /api/admin/mentors` và `/:id` trả thêm `openLearningPaths` (lộ trình `active` + `pending_payment`) |
| PATCH | `/api/admin/mentors/:id/reject` | Từ chối đơn đăng ký mentor — body `{ reason }` (bắt buộc); chỉ hồ sơ đang chờ duyệt (chưa duyệt, chưa từ chối, chưa đóng), khác → **409** (khóa cố vấn đã duyệt dùng `/status`) |
| PATCH | `/api/admin/mentors/:id/commission` | Phí nền tảng riêng theo hợp đồng — `{ bookingPlatformFeeRate, coursePlatformFeeRate }` (0..1, `null` = phí chuẩn); hồ sơ đã đóng → **409**; ghi nhật ký thao tác |
| POST | `/api/admin/mentors/:id/approve-price` | Duyệt `pendingPricePerHour`: đổi `pricePerHour` **và** `sessionTypes[].price` (tỉ lệ theo thời lượng; booking tính tiền theo `sessionTypes`); không có đề xuất → **409**, mã sai → 400, hồ sơ đã đóng → 409; ghi nhật ký giá cũ → giá mới |
| POST | `/api/admin/mentors/:id/reject-price` | Từ chối yêu cầu đổi giá, giữ giá cũ — body tùy chọn `{ reason }` (gửi kèm thông báo cho cố vấn, ≤ 500 ký tự); không có đề xuất → **409** |
| GET | `/api/admin/bookings` | Tất cả booking |
| GET | `/api/admin/bookings/check-ins` | A-03: `checkIns` (buổi mentor đã chụp webcam, mới nhất trước, tối đa `limit` 200; mỗi dòng `mentor { id, name, avatar }`, `student`, `checkInAt`, `checkInImageUrl`), `total`, `missing` (buổi `confirmed` / `in_progress` đã tới giờ mà mentor chưa check-in) |
| GET | `/api/admin/bookings/:id` | Chi tiết booking (populate user/mentor) |
| GET | `/api/admin/reports` | Danh sách báo cáo (`?status`, `?open`, `?closed`, `?targetType`, `?page`, `?limit`) → `counts` (`open`, `pending` theo loại đối tượng, không theo bộ lọc trạng thái), `pagination`; `targetLabel` buổi hẹn = `Buổi <date> <timeSlot> với <mentor>`; báo vắng của buổi hẹn có `dispute { bookingId, date, timeSlot, status, amount, learningPath, mentorName, checkInAt, checkInImageUrl }` |
| PATCH | `/api/admin/reports/:id` | Cập nhật trạng thái — `{ status, resolution }`: `pending` → `reviewing` / `resolved` / `dismissed`, `reviewing` → `resolved` / `dismissed`, báo cáo đã đóng → **409**; đóng bắt buộc `resolution` ≥ 5 ký tự (400), người gửi nhận đúng nội dung này. Báo vắng của buổi hẹn (A-03): `resolved` = cố vấn vắng → `processBookingNoShow` (hoàn 100%, ghi vi phạm), `dismissed` = cố vấn có mặt → đóng báo cáo rồi chốt hoàn thành nếu buổi đã qua giờ |
| GET | `/api/admin/reviews` | Tất cả đánh giá (`?page=1`, `?limit=50` max 100, `?targetType`, `?visible`, `?rating=low\|mid\|high` (≤ 2 / 3 / ≥ 4 sao, giá trị lạ → 400), `?q` tìm theo nội dung, tên/email người đánh giá, tên cố vấn, tên khóa học trên toàn bộ dữ liệu) → `reviews` (kèm `replyContent`, `repliedAt`), `counts` (theo bộ lọc), `summary` (`total`, `mentor`, `course`, `hidden`, `visible`, `avgRating` và `lowVisible` chỉ tính đánh giá đang hiện; không theo bộ lọc), `pagination` |
| PATCH | `/api/admin/reviews/:id/visibility` | Ẩn/hiện — body `{ isVisible: boolean }`, cập nhật lại stats mentor/khóa |
| GET | `/api/reviews/mine` | `[AUTH]` Đánh giá của user cho `targetType` + `targetId` → `{ hasReview, review? }` |
| GET | `/api/admin/system/overview` | Auth, gói, dịch vụ, Mongo topology |
| GET | `/api/admin/settings` | **IV-18.** Cấu hình Admin chỉnh được → `settings { interview: { silenceCheckAfterSec, repromptWaitSec, maxReprompts } }` (chưa lưu thì mặc định 10 / 8 / 2) và `schema { interview: [{ name, label, min, max, default }] }` |
| PATCH | `/api/admin/settings` | **IV-18.** Body `{ interview: { silenceCheckAfterSec?, repromptWaitSec?, maxReprompts? } }`; khóa không gửi giữ nguyên. Số nguyên trong khoảng (`silenceCheckAfterSec`, `repromptWaitSec` 5–60, `maxReprompts` 0–3); sai, khóa lạ hoặc body rỗng → **400**, không ghi khóa nào. Ghi `updatedBy`, nhật ký `adminAuditLog`. Trả như GET. Ngưỡng chụp vào `InterviewSession.plan.silence` lúc tạo buổi: buổi đang chạy giữ ngưỡng cũ. FE: khối "Phỏng vấn AI" ở `/admin/settings` |
| GET | `/api/admin/content/stats` | Thống kê phiên AI, CV, khóa + `interviewOps` (7 ngày, few-shot) |
| GET | `/api/moderator/content/stats` | `[MODERATOR]` Bản dùng cho hàng đợi duyệt (cùng handler với `/api/admin/content/stats`) |
| GET | `/api/moderator/questions` | `[MODERATOR]` Ngân hàng câu chung (`orgId: null`). Query `status?`, `competencyId?`, `source?` (thêm `platform_seed`), `q?`, `sort?`, `page?`, `limit?`. **IV-02:** `stage?` (`opening \| cv_experience \| technical \| behavioral \| company \| closing`, hoặc `legacy` = câu không có phần), `questionType?`, `difficulty?` (`basic \| standard \| advanced`), `skillKey?`, `roleCategory?` (key `GET /api/role-categories` hoặc `shared` = câu dùng chung); giá trị sai → 400. Câu trả kèm `seedId`, `stage`, `difficulty`, `skillKeys`, `answerGuide`, `answerTimeSec`, `scored`, `scoreWeight` Thêm (ngân hàng câu theo vòng đời): `used?` (`true` = câu đã vào ít nhất 1 buổi, `usageCount > 0`), `approvedWithinDays?` / `usedWithinDays?` (1–365, lọc `review.at` / `lastUsedAt`), `sort` thêm `approvedAt \| lastUsedAt \| createdAt`. Câu trả kèm `review.by { name }`, `usageCount`, `lastUsedAt`, `deprecation` |
| GET | `/api/moderator/questions/overview` | `[MODERATOR]` Ngân hàng câu chung xếp theo kịch bản của một vai trò. Query `roleCategory` (bắt buộc), `level?` (`fresher`). Trả `{ roleCategory, level, scriptInUse, script { _id, title, version, status, approvedAt, stages[] theo order } \| null (kịch bản `approved`; chưa có thì bản nháp / chờ duyệt mới nhất), hasProfile, skills [{ skillKey, name, isCore, weight }], stageOrder, questions[] }`. `questions`: câu `orgId: null` có `stage`, thuộc pool của vai trò theo đúng điều kiện plan builder (`utils/questionRolePool.js`), mọi trạng thái, kèm `servable` (đã duyệt và đúng cấp độ = vào được buổi), `review.at`, `review.by { name }`, `usageCount`, `lastUsedAt`. Vai trò sai / thiếu → 400 |
| POST | `/api/moderator/questions/generate` | `[MODERATOR]` **IV-03.** Body `{ roleCategory, skillKey, difficulty? (basic \| standard \| advanced, null = trộn), count? 3–8 (mặc định 5) }`. AI (prompt `bank_question_gen`, `bankq-v1`) soạn câu kỹ thuật nháp cho kỹ năng; lưu `orgId: null`, `source: moderator`, `status: pending_review`, `stage: technical`, `seniority: fresher`, `questionType`, `difficulty`, `skillKeys [skillKey]`, `answerGuide {keyPoints, redFlags}`, `generatedBy.promptVersion`. Câu thiếu ý chính hoặc sai cấu trúc bị bỏ; câu trùng câu đã có (mọi trạng thái) bị bỏ, đếm ở `skippedDuplicates`. Trả 201 `{ questions, requested, skippedDuplicates, promptVersion }`. Kỹ năng không thuộc hồ sơ kỹ năng của vị trí, vị trí sai → 400; chưa cấu hình LLM 503; LLM lỗi 502. Giới hạn 10 lần / 15 phút / người (production). Câu vào kế hoạch buổi sau khi duyệt bằng `PATCH /questions/:id/approve` |
| PATCH | `/api/moderator/questions/:id` | `[MODERATOR]` Sửa câu, body bắt buộc `reason` + ít nhất một field: `text`, `competencyId` (`""` = bỏ năng lực), **IV-02:** `stage` (null = về câu kiểu cũ, xóa loại câu và độ khó), `questionType`, `difficulty`, `skillKeys` (≤ 5, phải là `Skill` technical đang dùng), `answerGuide {keyPoints?, redFlags?}` (gửi một nửa thì nửa kia giữ), `answerTimeSec` (30–600 hoặc null), `scored`, `scoreWeight` (0–1). Field không gửi giữ nguyên. Loại câu không thuộc phần, câu kỹ thuật / hành vi thiếu độ khó, câu kỹ thuật không có kỹ năng, kỹ năng lạ → **400**; chữ trùng câu khác → **409**. Đổi `text` / `competencyId` mới ghi `revisions`; mọi lần sửa ghi `history`. `seedId`, `source` không sửa được. Chỉ câu `orgId: null` (câu doanh nghiệp → **404**; hàng đợi kiểm định vẫn sửa được câu doanh nghiệp bị báo cáo). |
| GET | `/api/moderator/skills` | `[MODERATOR]` **IV-02.** Danh mục `Skill` đang dùng (`key`, `name`, `type`, `roleCategories`) cho bộ lọc và form sửa câu |
| GET | `/api/moderator/interview-scripts` | `[MODERATOR]` **IV-04.** Kịch bản phỏng vấn AI; query `status?`, `roleCategory?`, `level?` (sai → 400). Sắp theo vai trò, phiên bản mới trước → `scripts` |
| POST | `/api/moderator/interview-scripts` | `[MODERATOR]` **IV-04.** Tạo bản nháp: body `{ roleCategory, level?, title?, stages? }` hoặc `{ fromScriptId }` (chép các phần của bản đó, cùng vai trò). `version` = số lớn nhất của vai trò + 1 → **201** `script`. `stages[]`: `{ stage, order, questionCount {free, pro} (0–5), scored, answerTimeSec (30–600), transitionLineKey, difficultyRule? {basic, standard, advanced: {free[], proExtra[] {difficulty, questionType?}}} }` |
| GET | `/api/moderator/interview-scripts/question-gaps` | `[MODERATOR]` **IV-05.** "Thiếu câu theo skill": gom `plan.questionGaps` của buổi phỏng vấn theo kịch bản tạo trong `days` ngày gần nhất (1–365, mặc định 30), lọc `roleCategory?` (sai → 400). Trả `days`, `since`, `sessionCount` (số buổi có thiếu câu), `gaps[] { roleCategory, stage, skillKey, skillName, difficulty, reason, sessionCount, occurrences, lastSeenAt, approvedQuestionCount }` (tối đa 200 nhóm, nhiều buổi nhất trước). `approvedQuestionCount` = số câu chung `approved` hiện có đúng chỗ đó (vai trò hoặc dùng chung, phần, kỹ năng, độ khó). FE: `/moderator/interview-scripts` |
| GET | `/api/moderator/interview-scripts/:id` | `[MODERATOR]` **IV-04.** Chi tiết → `script` |
| PATCH | `/api/moderator/interview-scripts/:id` | `[MODERATOR]` **IV-04.** Sửa `title`, `stages` của bản `draft`; trạng thái khác → **409** |
| POST | `/api/moderator/interview-scripts/:id/submit` | `[MODERATOR]` **IV-04.** `draft → pending_review`. Kiểm: mỗi phần một lần, thứ tự liên tục từ 1, có phần `technical` ≥ 1 câu, Pro ≥ Free, phần `technical` / `behavioral` có luật độ khó cho 3 khoảng lương đúng số câu, phần khác không có luật → sai **400** (tiếng Việt); không phải `draft` → **409** |
| POST | `/api/moderator/interview-scripts/:id/approve` | `[MODERATOR]` **IV-04.** Body `{ note? }`. `pending_review → approved`; bản `approved` cũ cùng vai trò → `archived` → `script`, `archivedVersions[]`. Không phải `pending_review` → **409** |
| POST | `/api/moderator/interview-scripts/:id/return` | `[MODERATOR]` **IV-04.** Body `{ note }` (bắt buộc, 3–500). `pending_review → draft`, ghi `reviewNote` |
| POST | `/api/moderator/interview-scripts/:id/archive` | `[MODERATOR]` **IV-04.** Body `{ reason }` (bắt buộc). Mọi trạng thái trừ `archived` → `archived`; lưu trữ bản `approved` thì vai trò không tạo buổi được tới khi có bản mới được duyệt |
| GET | `/api/moderator/courses/pending` | `[MODERATOR]` Khóa chờ duyệt (`pending_review`, `pending_update`) + `stats.enrollmentCount` (đếm ghi danh `paid`) + `aiPrescreen` (AI-08) `{ status pending \| done \| failed, score, summary, flags[] { code, severity, message, evidence, source rule \| ai }, target, model, promptVersion, error, at }` hoặc `null` |
| GET | `/api/moderator/courses/published` | `[MODERATOR]` Khóa đã xuất bản (`?limit=50`, tối đa 100) + `stats` |
| PATCH | `/api/moderator/courses/:id/approve` | `[MODERATOR]` Duyệt → `status: published`, xóa `adminReview`. Chỉ khóa `pending_review` / `pending_update`; trạng thái khác → **400**. Body `{ reviewVersion? }` = `reviewVersion` của khóa trong `GET /courses/pending` (mã băm nội dung đang duyệt); mentor đổi nội dung sau đó → **409**, tải lại để xem bản mới. Báo mentor khi duyệt. |
| PATCH | `/api/moderator/courses/:id/reject` | `[MODERATOR]` Từ chối — body `{ reason }` (bắt buộc) → `draft`, lưu `adminReview`, thông báo mentor |
| PATCH | `/api/moderator/courses/:id/archive` | `[MODERATOR]` Gỡ marketplace — body `{ reason? }` → `archived`, lưu `adminReview`, thông báo mentor. Gỡ ngay: khóa ra khỏi giỏ hàng; đơn giỏ hàng / mua lẻ đang chờ thanh toán (kể cả mã CK còn hạn) bị hủy, các khóa khác của đơn giỏ trả về giỏ, người mua được báo (tiền về sau → Admin đối soát); đóng mục sàng lọc AI. Trả thêm `voidedPurchases { orders, enrollments }` |
| GET | `/api/moderator/queue` | `[MODERATOR]` Hàng đợi kiểm định. **JB-04:** không truyền `type` thì chỉ trả 3 loại phỏng vấn (`question_report`, `evaluation_report`, `evaluation_incomplete`); báo cáo tin tuyển dụng lấy bằng `?type=job_post_report` |
| PATCH | `/api/moderator/queue/:id/resolve` | `[MODERATOR]` **Đề xuất bd:** item `cv_analysis_report` chỉ nhận `confirm_ai_error` (bắt buộc `note`: AI sai ở đâu, gửi ứng viên) hoặc `dismiss`; đóng Report `cv_analysis`, báo ứng viên (link `/cv-analysis/<mode>/result/<id>`). `confirm_ai_error` cho item khác → 400. **IV-12:** item `session_review` → 400 (đóng bằng `session-reviews/:id/finalize`). **JB-04:** item `job_post_report` chỉ nhận `action` `dismiss` (giữ tin, report `dismissed`) hoặc `hide_job` (`note` = lý do ẩn ≥ 5 ký tự; ẩn tin, đóng mọi báo cáo đang mở của tin, báo người báo cáo và Company Moderator). Item phỏng vấn không nhận `hide_job`; sai loại → 400. Tin đã đóng / đã xóa sau khi bị báo cáo → `hide_job` trả 409 gợi ý `dismiss` (item vẫn mở, `dismiss` đóng được). Mục được đóng có điều kiện trước khi chạy thao tác: hai lần xử lý cùng lúc chỉ một lần thành công, lần còn lại **409**; thao tác lỗi thì mục mở lại như trước. |
| GET | `/api/moderator/session-reviews` | `[MODERATOR]` **IV-12.** Buổi phỏng vấn AI chờ duyệt (ModerationItem `session_review`, IV-11), cũ nhất trước. Query `status` (`open` \| `in_review` \| `resolved`; mặc định open + in_review), `assignee` (`me` \| `unassigned`), `page`, `limit`. Mỗi item kèm `session { id, inferredRole, roleCategory, tier, completedAt, scoredQuestionCount, companyQuestionCount, evaluationStatus }` |
| GET | `/api/moderator/session-reviews/:id` | `[MODERATOR]` **IV-12.** `:id` = id item. Trả `item`, `session { …, behavioralSummary, aiOverallComment, aiOverallScore, promptVersion, finalEvaluation }` và `questions[]` {questionIndex, question, stage, questionType, skillKeys, competencyId, scored, answerGuide, transcript, durationSeconds, responseStatus, interactionEvents, behavioralData, redFlags, probe {key, text, reason, transcript, durationSeconds} \| null (IV-15), aiDraft (câu trong `aiDraftEvaluation`, kèm trích dẫn rubric), final, company {id, name}, rubricCriteria[] {criterionKey, criterionName, shrmKey, weight, levels}}. Không có tên / email ứng viên. Nhận buổi bằng `PATCH /queue/:id/claim` (một buổi một người giữ, người khác 409) |
| POST | `/api/moderator/session-reviews/:id/finalize` | `[MODERATOR]` **IV-12.** Action `finalize_session`. Body `{ mode: ai_assisted \| manual (mặc định ai_assisted), generalComment (bắt buộc), strengths[], improvements[], note?, perQuestion[] {questionIndex, overall 0–5 số nguyên, comment?, strengths[]?, improvements[]?, rubricScores[] {criterionKey, score 0–5}} }`. Phải đủ mọi câu được chấm (`questions[].scored !== false`), không thừa câu; câu doanh nghiệp phải đủ điểm mọi tiêu chí rubric áp dụng → thiếu 400. Chưa nhận buổi / người khác giữ / đã chốt / buổi không `pending_review` → 409. Thành công: ghi `finalEvaluation` {overallScore 0–100, generalComment, strengths, improvements, perQuestion[] {questionIndex, overall5, score, aiOverall5, scores (4 tiêu chí AI, null ở manual), shrmLevel suy từ điểm, strengths, improvements, comment, suggestion, responseStatus, rubricScores[] (trích dẫn AI giữ ở ai_assisted)}, mode, promptVersion, reviewedBy, reviewedAt}, `evaluationStatus: finalized`, đóng item `resolved`, thông báo `interview_feedback_ready` cho ứng viên (`customerPrefKey: interview_feedback_ready`), gộp lại hồ sơ năng lực (PR-06) |
| GET | `/api/moderator/jobs` | `[MODERATOR]` **JB-04 (cho JB-17).** Tin `published` / `hidden`; query `status` (`published` hoặc `hidden`), `reported=true` (chỉ tin có báo cáo đang mở), `q` (tìm theo tiêu đề), `page`, `limit` → `{ jobs[] {id, title, companyId, companyName, roleCategory, level, status, publishedAt, closesAt, hiddenAt, hiddenReason, openReports}, pagination }`, tin nhiều báo cáo lên trước |
| PATCH | `/api/moderator/jobs/:id/visibility` | `[MODERATOR]` **JB-04.** Body `{ hidden: true, reason (≥ 5 ký tự) }` → `published → hidden` (ghi `hiddenAt`, `hiddenBy`, `hiddenReason`; đóng báo cáo đang mở; Notification `job_post_hidden` cho Company Moderator của công ty) · `{ hidden: false }` → `hidden → published` (xóa 3 field, Notification `system`). 409: đã ở trạng thái đó, bản nháp / đã đóng, bỏ ẩn tin đã quá `closesAt`. Tin bị ẩn không hiện ở `GET /api/jobs`; Company Mod không sửa được, vẫn đóng được |
| POST | `/api/reports` | **Đề xuất bd:** `{ targetType: "cv_analysis", targetId: <CVAnalysis id>, reasonCode: wrong_score \| missed_skills \| bad_suggestion \| misread_cv \| other, note? (≤ 500) }` → `201 { reportId, moderationItemId }` (item `cv_analysis_report` trong hàng đợi mặc định, chụp điểm, từ khóa, `promptVersion` lúc bị báo). Chỉ lượt `completed` của chính mình (khác 403, chưa xong 400); báo lại cùng lượt → 409. **JB-04:** `{ targetType: "job_post", targetId, reason: fraud \| misleading \| discriminatory \| inappropriate \| other, description (≥ 10 ký tự), evidenceUrls? }` → `201 { reportId, moderationItemId }` (item `job_post_report`; `fraud` / `discriminatory` ưu tiên cao). Chỉ tin công chúng đang thấy, cùng quy tắc `GET /api/jobs/:id` (`published`, chưa quá `closesAt`, công ty không bị khóa; khác → 404); Company Mod không báo cáo tin công ty mình (400); đang có báo cáo chờ xử lý cho cùng tin → 409, kể cả hai request cùng lúc (unique index `{reportedBy, targetId}` partial `targetType: job_post, status: pending`). **Báo cáo mentor** `{ targetType: "mentor", targetId: <_id \| publicId>, reason: late \| unprofessional \| inappropriate \| no_show \| fraud \| other, title?, description (≥ 10 ký tự) }` → `201 { reportId }`: chỉ người có buổi hẹn với mentor (đã trả tiền / đã hoàn, hoặc `confirmed` / `in_progress` / `completed` / `no_show`), lộ trình mentor đã gửi (khác `draft`) hoặc ghi danh khóa của mentor (không `pending`); khác → 403, tự báo cáo mình → 403; đã có báo cáo mentor `pending` / `reviewing` cho cùng mentor → 409. Gửi thông báo `system` cho mọi admin (khóa tắt `mentor_report_submitted`). Báo cáo chung về mentor không giữ thu nhập; chỉ báo cáo `booking` / `course` giữ tiền đúng buổi / khóa đó |
| GET | `/api/reports/mentor-eligibility/:mentorId` | `[AUTH]` Người xem có được báo cáo mentor không (`_id` hoặc `publicId`) → `{ eligibility: { canReport, reason: null \| "self" \| "no_relationship" \| "open_report" } }`; trang hồ sơ mentor ẩn nút "Báo cáo mentor" khi `canReport = false` |
| PATCH | `/api/admin/bookings/:id/confirm-transfer-payment` | Xác nhận CK booking |
| PATCH | `/api/admin/bookings/:id/confirm-refund` | Xác nhận hoàn tiền; học viên chưa khai báo tài khoản nhận hoàn → **409** |
| PATCH | `/api/admin/bookings/:id/status` | A-03: body `{ status, reason }`; chỉ `confirmed` (từ `pending`, đã trả), `completed` (`completeBookingByAdmin`: đã tới giờ, không phải buổi lộ trình / đánh giá, không có báo vắng mở; ghi thu nhập mentor), `cancelled` (`cancelBookingByAdmin`: `reason` ≥ 5 ký tự; đã trả → hoàn 100% `refund_pending`; buổi lộ trình → buổi về `planned`, không hoàn riêng; học viên đã báo chuyển khoản mà tiền chưa khớp → 409), `no_show` (`processBookingNoShow` rồi đóng báo vắng mở của buổi); trạng thái khác → 400, buổi đã kết thúc → 409 |
| GET | `/api/admin/enrollments/course-payments` | Thanh toán khóa học |
| PATCH | `/api/admin/enrollments/:id/confirm-transfer-payment` | Xác nhận CK ghi danh |
| GET | `/api/admin/payments/course-transfers` | **A-04:** CK khóa học, một dòng = một lần trả (`kind`: `single` mua lẻ \| `cart` cả đơn giỏ hàng) — `?status=pending` (chưa trả, `expired: true` nếu quá hạn mà job chưa dọn) \| `paid` (300 mới nhất) → `{ payments[], stats: { pending: { count, amount, submitted }, paid: { count, amount } } }`; mỗi dòng có `orderRef`, `amount`, `items[]` (khóa, mentor, giá), `couponCode`, `paymentExpiresAt`, `submittedAt`, `paidAt`, `confirmedVia` (sepay \| admin \| rỗng với dữ liệu cũ), `note`. Bỏ ghi danh mẫu `ui-mentor-courses-demo-…`, `COMMISSION_SAMPLE-…`. Xác nhận: mua lẻ `PATCH /enrollments/:id/confirm-transfer-payment`, giỏ hàng `POST /cart-orders/:id/confirm-transfer` |
| GET | `/api/admin/payments/subscription-transfers` | **A-04:** CK gói Pro/Elite — `?status=pending` (còn hạn) \| `expired` (hết hạn trong 7 ngày, ứng viên chưa mua gói sau đó) \| `paid` (200 mới nhất) → `{ payments[], stats: { pending: { count, amount, submitted }, expired: { count, amount, windowDays }, paid: { count, amount } } }`; mỗi dòng có `plan`, `billing`, `couponCode`, `couponDiscountAmount`, `paymentExpiresAt`, `submittedAt`, `confirmedVia` (sepay \| admin), `forceNote`, `user` (kèm gói đang dùng). Bỏ Payment demo `UIMOCK-` |
| GET | `/api/admin/payments/:id/sepay-events` | **A-04:** sao kê SePay của một Payment: webhook đã khớp vào giao dịch (`entityId`) và webhook cùng mã PI không khớp được (`orderRef`, không phân biệt hoa thường) → `{ payment: { id, providerRef, amount, status, confirmedVia, forceNote, confirmedAt }, events[]: { sepayId, status, resultMessage, gateway, accountNumber (chỉ 4 số cuối), transactionDate, content, description, referenceCode, transferType, transferAmount, receivedAt, processedAt, processingMs } }`; không trả số dư `accumulated`. Dùng ở trang Gói Pro/Elite, Lộ trình học, Gói luyện công ty |
| GET | `/api/admin/sepay-events?ref=PI…` | **A-04:** sao kê SePay theo mã PI (chuẩn hóa như webhook, mã không phải dạng PI → 400) → `{ events[] }` cùng dạng trên. Dùng ở trang Khóa học (dòng là ghi danh, đơn giỏ hàng dùng mã chung) |
| GET | `/api/admin/payments/subscription-pending` | Giữ cho client cũ: như `subscription-transfers?status=pending` |
| PATCH | `/api/admin/payments/:id/confirm-subscription-transfer` | Xác nhận CK gói. **A-04:** giao dịch hết hạn (còn `pending` quá hạn hoặc đã hủy `payment_timeout`) chỉ xác nhận được với `force` + `forceNote` ≥ 3 ký tự (tiền tới muộn) |
| GET | `/api/admin/payments/learning-path-transfers?status=` | **LP-11.** CK lộ trình: `open` (trang admin dùng: mã còn hạn + mã hết hạn mà lộ trình / buổi bổ sung vẫn chờ thanh toán, nhãn `status` trên từng dòng), `pending` (mặc định, mã còn hạn), `expired` (mã hết hạn mà lộ trình vẫn `pending_payment`, có thể tiền đến muộn), `paid` (A-04: gồm cả khoản đã thu rồi hủy và hoàn, kèm `refundAmount`), `refund` (khoản chờ hoàn lên đầu). Giao dịch buổi bổ sung có phí có `supplementary { sessionId, order, attempt, status }`. Trả `{ success, payments[] { paymentId, learningPathId, orderRef, amount, status (pending \| submitted \| expired \| paid), createdAt, paymentExpiresAt, submittedAt, paidAt, confirmedVia (sepay \| admin \| rỗng với dữ liệu cũ; theo ghi chú webhook, `utils/transferConfirmedVia.js`), forceConfirm, forceNote (bỏ ghi chú tự sinh của webhook), candidate { id, name, email }, mentor { name, publicId }, learningPath { status, totalAmount, version, paymentRef } }, stats { pending { count, amount, submitted }, expired { count, amount }, paid { count, amount }, refund { count, amount } } }`. FE `/admin/learning-path-payments` |
| PATCH | `/api/admin/payments/:id/confirm-learning-path-transfer` | **LP-11.** Body `{ force?, forceNote?, amount? }`. Không `force`: ứng viên phải đã báo «Đã chuyển» (400). `force` cần `forceNote` ≥ 3 ký tự; chỉ `force` mới xác nhận được giao dịch đã hết hạn (tiền đến muộn, khác → 409). `amount` (số tiền trên sao kê) lệch giá lộ trình → 400. Thành công: Payment `success`, lộ trình `active`, thông báo `learning_path_paid`; gọi lại → `idempotent: true`. Trả `{ success, payment, learningPath, idempotent }` |
| GET | `/api/admin/learning-paths/:id/cancel-preview` | **LP-15.** Xem trước khi hủy: `{ preview { totalAmount, learnedSessions, learnedShare, refundAmount, supplementaryRefund, openBookings, liveBookings, liveBookingTimes, hasPayment, supplementaryTransferSubmitted, cancelRequest } }`; `liveBookings` > 0 là có buổi đang diễn ra, chưa hủy được. Lộ trình không `active` → 409 |
| POST | `/api/admin/learning-paths/:id/cancel` | **LP-15.** Body `{ reason }` (≥ 5 ký tự). Chỉ lộ trình `active`. Có buổi đang diễn ra (booking `in_progress`, hoặc `confirmed` từ giờ bắt đầu tới giờ kết thúc + 30 phút) → 409, chờ buổi xong rồi hủy. Hoàn = T − tổng `shareAmount` các buổi gốc đã học (`done`, hoặc booking `completed`). Lộ trình → `cancelled` (lệnh có điều kiện, hủy 2 lần → 409); booking chưa học → `cancelled`, buổi chưa học → `cancelled`; Payment → `refund_pending` + `refundAmount` (hoàn 0 thì giữ `success`); Payment CK buổi bổ sung còn `pending` → `cancelled` (`failureReason: learning_path_cancelled`), mentee đã báo chuyển buổi bổ sung → 409; nhu cầu mentor → `closed`; thông báo `learning_path_cancelled` cho ứng viên và mentor. Mentor giữ thu nhập đã nhận |
| GET | `/api/admin/learning-paths/attention` | Lộ trình cần Admin quyết định: `{ items: [{ kind, learningPathId, totalAmount, candidate { name, email }, mentor { name, publicId }, since, reason, session { id, order, attempt, title, shareAmount, status } \| null }] }`. `kind`: `cancel_request` (mentee xin dừng, chưa xử lý), `supplementary_dispute` (khiếu nại buổi bổ sung chưa xử lý), `mentor_stalled` (đã báo Admin vì mentor không ghi kết quả / không đề xuất buổi bổ sung, hoặc hết lượt buổi bổ sung). Cũ nhất trước |
| POST | `/api/admin/learning-paths/:id/cancel-request/reject` | Body `{ note }` (≥ 5 ký tự). Từ chối yêu cầu dừng đang chờ: ghi `cancelRequest.rejectedAt`, `rejectNote`, báo mentee (`learning_path_cancelled`); lộ trình học tiếp. Không có yêu cầu đang chờ → 409. Đồng ý thì dùng `POST .../cancel` |
| POST | `/api/admin/learning-paths/:id/sessions/:sid/dispute/resolve` | Body `{ decision: "waive" \| "keep", note (≥ 5) }`. Chỉ buổi bổ sung `pending_payment` có khiếu nại chưa xử lý, lộ trình `active` (khác → 409). `waive`: buổi → `planned`, `shareAmount` 0, Payment CK `pending` → `cancelled` (`failureReason: supplementary_waived`); mentee đã báo chuyển → 409. `keep`: buổi giữ `pending_payment`. Report khiếu nại → `resolved`; ghi `disputeResolution`, `disputeResolvedAt`; báo mentee và mentor. Trả `{ learningPath }` |
| PATCH | `/api/admin/payments/:id/confirm-learning-path-refund` | **LP-15.** Body `{ transferRef }` (≥ 3 ký tự). Chỉ từ `refund_pending` (lần 2 → 409) → `refunded` (hoàn toàn bộ) hoặc `partial_refund`, ghi `refundedAt`, `providerResponse.refundTransferRef`; thông báo ứng viên. `GET .../learning-path-transfers?status=refund` liệt kê giao dịch hủy / hoàn |
| POST | `/api/admin/payments/normalize-transfer-refs` | Chuẩn hóa mã tham chiếu CK |
| GET | `/api/admin/finance/courses` | Tổng hợp doanh thu khóa |
| GET | `/api/admin/finance/platform-summary` | Tài chính nền tảng — query `?month=YYYY-MM` (tuỳ chọn). Trả `platformFinance { totals, booking, course, subscription, learningPath }`. `totals.mentorPending` / `learningPath.mentorPending`: phần của mentor cho buổi lộ trình chưa dạy (đã thu trọn gói, mentor chưa được ghi thu nhập), không cộng vào `mentorNet`; `GET /api/admin/analytics/revenue` có cùng trường ở từng nguồn và `totals`. **LP-16:** `learningPath` tính từ Payment `learning_path` đã thu (`success` / `partial_refund`, trừ phần hoàn, bỏ Payment demo), phí = phí nền tảng các buổi gốc, cùng công thức analytics N-08 (`learningPathRevenueRows`); booking lộ trình không cộng vào `booking` |
| GET | `/api/admin/overview` | **A-01:** trang tổng quan admin. `overview.todo`: `refunds`, `submittedTransfers` (đã báo chuyển, còn hạn, SePay chưa khớp), `payouts`, `held`, `unmatchedSepay` ({count, amount}); `walletMismatches`, `failedClearances`, `openReports` (trừ báo cáo của moderator), `pendingMentors`, `staleBookings`; `overview.platform`: `customers`, `mentors` (đã duyệt), `companies`, `bookings` |
| GET | `/api/admin/transactions` | **A-01:** sổ giao dịch thống nhất. Tiền vào từ `Payment` (mọi loại), tiền ra từ `PayoutRequest` (cố vấn / công ty); booking không có Payment không tính. Query `kind` (`booking` · `course` · `subscription` · `learning_path` · `company_practice` · `payout`), `stage` (`open` mặc định bỏ đã hủy · `waiting` · `done` · `refund` · `held` · `closed` · `all`), `q` (tên, email, mã thanh toán), `from` / `to` (YYYY-MM-DD, xét theo ngày nhận / hoàn / chi tiền; việc còn treo luôn hiện; chuyển khoản quá hạn thuộc `closed`), `limit` ≤ 2000. Trả `transactions[]` {kind, direction `in`/`out`, stage, status, amount, refundAmount, party, description, paymentRef, at, expiresAt, detailTo}, `total`, `truncated`, `summary` (received {count, amount = tổng tiền về kể cả khoản sau này hoàn, net = amount − tiền đã hoàn trong khoảng}, awaitingTransfer, refunds {count, pending, amount = đã hoàn}, held, paidOut, payoutWaiting; chỉ theo thời gian + tìm kiếm, tính bằng aggregate) |
| GET | `/api/admin/payouts` | Yêu cầu rút tiền cố vấn và công ty: mọi yêu cầu đang mở + 200 yêu cầu đã xong gần nhất; `summary` {pending, approved, paid, rejected} × {count, amount} tính trên toàn bộ; `closedLimit` (200); dòng có `createdByAdmin { name }`; dòng đang mở của người có ví lệch (`finance.pendingBalance` khác tổng yêu cầu đang mở) có `walletIssue { pendingBalance, openAmount }` |
| PATCH | `/api/admin/payouts/:id/approve` | Duyệt payout ở `pending`; 409 khi `finance.pendingBalance` của cố vấn / công ty nhỏ hơn số tiền (ví lệch, cần đối soát trước) |
| PATCH | `/api/admin/payouts/:id/mark-paid` | Đánh dấu đã chi; `transferRef` ≥ 3 ký tự, 409 khi mã đã dùng cho khoản rút khác |
| PATCH | `/api/admin/payouts/:id/reject` | Từ chối payout ở `pending` hoặc `approved` (chưa chi); tiền trả lại số dư khả dụng |
| GET | `/api/admin/analytics/user-behavior` | Hành vi nền tảng — query `?days=` (1–90, mặc định 7) → `{ behavior }` |
| GET | `/api/admin/analytics/users/:id/journey` | Hành trình user — query `?days=`, `?limit=` → `{ journey }` |
| GET | `/api/admin/analytics/revenue` | Doanh thu theo nguồn (N-08) — query `?days=` (1–366, mặc định 30, tính cả hôm nay) hoặc `?month=YYYY-MM` (giờ VN) → `{ revenue: { period, totals, sources[], series[] } }`. `sources[]`: `booking` (Booking `paid`/`partial_refund`, loại booking lộ trình và buổi 0đ), `course` (Enrollment `paid`, `pricePaid > 0`), `subscription` (Payment `subscription` `success`), `learning_path` (Payment `learning_path` `success`/`partial_refund`); mỗi nguồn `{ key, label, grossCollected, platformRevenue, mentorNet, companyNet, count, sharePct }` (`companyNet` chỉ khác 0 ở nguồn `company_practice`; `totals` cũng có `companyNet`), `grossCollected` đã trừ tiền hoàn; mốc thời gian `paidAt` ?? `createdAt`; bỏ Payment demo `UIMOCK-`. `series[]`: mỗi ngày `{ date, booking, course, subscription, learning_path, company_practice, total, platformRevenue }` (`platformRevenue` theo ngày dùng cho đồ thị lợi nhuận ở trang tổng quan admin, A-01) |

**Online presence:** `isOnline` = `lastSeenAt` trong cửa sổ **3 phút** (`backend/src/utils/userPresence.js`). Heartbeat FE: `POST /api/auth/presence` + `authJwt` tự touch mỗi request.

**FE:** `adminApi.js` — list + detail + finance + analytics ✅; `UserJourneyPanel` trên `/admin/users/:id`; `AdminAnalytics.jsx`.

---

### A.11. Module AI providers — `/api/ai`

**File:** `backend/src/routes/aiProviders.js` — proxy STT/TTS/emotion/avatar pregen (thay gọi key trực tiếp từ FE khi bật).

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| GET | `/api/ai/config` | — | Cấu hình provider công khai. `providers.avatar`: `provider` (`did` | `elevenlabs`, env `AVATAR_PROVIDER`, AI-15), `model`, `videoEnabled` (provider đang chạy có key và circuit chưa mở; FE dựa vào đây để gọi pregen), `did` (tên cũ của `videoEnabled`, gỡ ở AI-17), `circuitOpen` |
| POST | `/api/ai/transcribe` | Bearer | Speech-to-text |
| POST | `/api/ai/tts` | Bearer | Text-to-speech |
| GET | `/api/ai/tts/voices` | Bearer | Danh sách giọng |
| POST | `/api/ai/emotion` | Bearer | Phân tích cảm xúc audio |
| GET | `/api/ai/avatar/presenters` | Bearer | Presenter D-ID |
| GET | `/api/ai/avatar/usage` | Bearer | Usage quota avatar |
| POST | `/api/ai/interview/pregenerate` | Bearer | Pregen video câu hỏi (sync). **IV-08:** body `{ sessionId, questionIndexes?, gender?, voiceId? }`; server đọc chữ câu từ buổi `in_progress` của chính user (không nhận chữ tự do), bỏ trống `questionIndexes` = mọi câu (tối đa 15); `videoUrls[i]` ứng với `questionIndexes[i]` (response có `questionIndexes`). Video chỉ chứa chữ câu hỏi, lời dẫn phát riêng. Sai `sessionId` / chỉ số 400, buổi không phải của mình hoặc đã kết thúc 404 |
| POST | `/api/ai/interview/pregen/start` | Bearer | Pregen async → `jobId`. **IV-08:** body như `/pregenerate` (`sessionId`, `questionIndexes`) |
| GET | `/api/ai/interview/pregen/:jobId` | Bearer | Poll trạng thái pregen |

**FE:** Interview room, `interviewsApi.js`.

---

### A.12. Bookings & payments mở rộng (tham chiếu)

**File:** `backend/src/routes/bookings.js`, `payments.js` — ngoài contract Phase 1 trong `ROADMAP.md`:

| Method | Path | Auth | Ghi chú |
|:-------|:-----|:-----|:--------|
| PATCH | `/api/bookings/:id/submit-transfer` | Bearer | Gửi mã CK booking |
| PATCH | `/api/bookings/:id/start` | Bearer | Học viên bắt đầu buổi |
| PATCH | `/api/bookings/mentor/:id/start` | Bearer + Mentor | Mentor bắt đầu buổi |
| PATCH | `/api/bookings/mentor/:id/check-in` | Bearer + Mentor | Check-in webcam — body `{ imageUrl }` |
| PATCH | `/api/bookings/mentor/:id/session-capture` | Bearer + Mentor | Lưu ảnh/chụp phiên |
| GET | `/api/bookings/mentor/:id` | Bearer + Mentor | Chi tiết booking phía mentor. Booking buổi lộ trình có thêm `learningPathId`, `learningPathSessionId` (rỗng với booking thường; LP-21 dùng để mở form chấm đạt / chưa đạt) |
| GET | `/api/bookings/mentor/:id/booked-slots` | — / Mentor | Slot đã đặt |
| PATCH | `/api/bookings/mentor/:id/reschedule` | Bearer + Mentor | Dời lịch (mentor). 409 nếu mentee có buổi khác chồng giờ mới (xem C.3 "Chặn ứng viên trùng giờ") |
| PATCH | `/api/bookings/mentor/:id/cancel` | Bearer + Mentor | Hủy (mentor). Booking chờ chuyển khoản mà học viên đã báo chuyển hoặc mã CK còn hạn → **409**; booking vừa đổi trạng thái (vd. vừa được xác nhận thanh toán) → 409. Hủy booking chờ CK đã hết hạn thì giao dịch CK chờ chuyển `cancelled` |
| PATCH | `/api/bookings/:id/refund-destination` | Bearer | Cập nhật tài khoản hoàn tiền |
| PATCH | `/api/bookings/:id/mentor-cancel-resolution` | Bearer | Xử lý hủy từ mentor. Chọn `reschedule` mà giờ mới chồng buổi khác của mình → 409, lựa chọn chưa được ghi |
| POST | `/api/bookings/:id/report-no-show` | Bearer | Báo no-show. Chỉ buổi `paid` đang `confirmed`/`in_progress` (khác → **409**). Mentor đã check-in → không tự hoàn: trả `{ disputed: true, reportId, message, refundAmountVnd: 0 }`, mở báo cáo cho Admin (bấm lại không tạo trùng) (A-04) |
| GET | `/api/bookings/:id/rebook-credit` | Bearer | Credit đặt lại |
| POST | `/api/bookings/:id/mentor-knowledge` | Bearer + Mentor | Ghi chú kiến thức sau buổi |

**Payments:** `POST /api/payments/subscription/transfer-pending`, `PATCH .../submit-transfer`, VNPay return/IPN, webhook SePay.

**FE check-in:** `MentorMeetingCheckIn.jsx` → `uploadApi` + `submitMentorMeetingCheckIn` · Admin: `/admin/bookings/check-ins`.

---

### A.13. Module Analytics — `/api/analytics`

**File:** `backend/src/routes/analytics.js` · **Model:** `UserEvent` · **Service:** `analyticsService.js`

| Method | Path | Auth | Mô tả |
|:-------|:-----|:-----|:------|
| POST | `/api/analytics/events` | Bearer | Ghi sự kiện hành vi user |

**Body:** `{ events: [{ type, route, action?, durationMs?, metadata?, clientSessionId? }] }` — tối đa **30** sự kiện/request.

| `type` | Bắt buộc thêm | Ghi chú |
|:-------|:--------------|:--------|
| `page_view` | `route` | Thời gian trên trang qua `durationMs` |
| `action` | `route`, `action` | VD: `cv_analyze_start`, `interview_complete`, `checkout_start` |

**Response:** `{ success: true, inserted: number }`

**Admin read** (mount dưới `/api/admin`, xem A.10):

| Method | Path | Response key |
|:-------|:-----|:-------------|
| GET | `/api/admin/analytics/user-behavior` | `behavior` — funnel, top routes, recent actions |
| GET | `/api/admin/analytics/users/:id/journey` | `journey` — timeline, `topRoutes`, `lastStop`, `lastAction` |
| GET | `/api/admin/analytics/revenue` | `revenue` — doanh thu theo nguồn (booking, khóa, gói, lộ trình) + chuỗi theo ngày (N-08) |

**FE:** `usePageAnalytics.js`, `analyticsApi.js`, `trackAction`, `AdminAnalytics.jsx`, `UserJourneyPanel.jsx`.

---

### A.14. Module Achievements — đã gỡ

`/api/achievements` (CRUD tin tức & hoạt động) và `POST /api/upload/achievement-image` đã gỡ ngày 25/11/2026 (không có trong REGISTRATION_V4). FE: `/achievements`, `/achievements/:id` redirect về `/`; `/admin/achievements` redirect về `/admin`. File `models/Achievement.js` còn nhưng không route/service nào dùng.

---

### A.15. Module Coupons — `/api/coupons`

**File:** `backend/src/routes/coupons.js` · **Model:** `Coupon` · **Service:** `couponService.js`

| Method | Path | Auth | Ghi chú |
|:-------|:-----|:-----|:--------|
| POST | `/api/coupons/validate` | Bearer | Kiểm tra mã giảm giá — body `{ code, type: "booking"\|"enrollment"\|"subscription", amount }`, trả `{ coupon, discountAmount }`. Chỉ để preview UI ở Checkout; số tiền cuối cùng luôn tính lại ở server khi tạo đơn (booking/enrollment/subscription transfer-pending nhận thêm `couponCode` trong body). |

**Quy tắc:** mỗi user chỉ dùng được 1 lần/mã (`Coupon.usedBy`, đánh dấu atomic qua `claimCouponUsage` khi đơn được tạo thành công — không rollback khi đơn bị hủy sau đó). Hết hạn theo `expiresAt`, có thể giới hạn `applicableTo` (booking/enrollment/subscription/all). Tạo mã mới: `npm run seed:coupon` (mặc định `LAUNCH50`, 50%, hết hạn 05/08/2026 — tùy chỉnh qua env `COUPON_CODE`, `COUPON_DISCOUNT_VALUE`, `COUPON_EXPIRES_AT`, `COUPON_APPLICABLE_TO`).

### A.16. Module Yêu cầu mentor — `/api/mentorship-requests`

**File:** `backend/src/routes/mentorshipRequests.js` · **Service:** `mentorshipRequestsService.js` · **Model:** `MentorshipRequest`

Mọi route gắn `authJwt`; chỉ `customer` (mentee) và Mentor đã duyệt (`isActive`, `isVerified`) được dùng. Response `{ success, request }` hoặc `{ success, requests }`.

| Method | Path | Ai | Ghi chú |
|:-------|:-----|:---|:--------|
| GET | `/api/mentorship-requests?scope=open\|mine` | Mentee / Mentor | Mentee: yêu cầu của mình. Mentor: `open` = đang mở (bỏ yêu cầu của ứng viên bị khóa / đã đóng tài khoản, A-01), `mine` = đã gửi đề nghị |
| POST | `/api/mentorship-requests` | Mentee | multipart: `position`, `description`, `sessionType`, **`requestKind?`** (`session` = một buổi phỏng vấn trả phí \| `learning_path` = lộ trình, buổi đầu 0đ; mặc định `learning_path`), `availability?`, `budget` (**bắt buộc > 0 khi `requestKind=session`**: phí mentee trả cho buổi; thiếu → 400; lộ trình không bắt buộc), **`jobPostId?`** (LP-05; từ JB-03 phải là job **đang mở**: `published`, chưa quá `closesAt`, công ty không bị khóa, khác → 400; bỏ trống = null), `cv`/`jd` (file) hoặc `cvSource`/`jdSource` |
| GET | `/api/mentorship-requests/documents` | Mentee | CV/JD đã lưu để dùng lại |
| GET | `/api/mentorship-requests/:id` | Chủ yêu cầu / Mentor liên quan | DTO: `status`, **`requestKind`** (`session` \| `learning_path`; nhu cầu cũ không có trường này trả `learning_path`), `offers`, `bookingId` (booking thường; booking chờ chuyển khoản đã quá hạn không tính), **`bookingPaid`** (false = đã giữ giờ nhưng chưa thanh toán), **`bookingPaymentExpiresAt`**, **`jobPostId`**, **`jobPost`** (tóm tắt job gắn kèm, xem A.19 `jobPostSummary`) \| null, **`assessment`** `{ bookingId, status, date, timeSlot, durationMinutes, cancelledBy }` \| null, **`myOpenSlots`** (mentor không phải chủ xem nhu cầu `session` đang `open`: giờ trống 14 ngày tới để đề xuất), `offers[].proposedSlots[]` `{ date, timeSlot, available }` (`available` = giờ còn trống, chỉ tính khi nhu cầu `session` `open`/`selected` chưa có booking), **`learningPath`** `{ id, status }` \| null (LP-20: lộ trình chưa hủy; mentee không thấy khi còn `draft`) |
| POST | `/api/mentorship-requests/:id/offers` | Mentor | Gửi đề nghị (`message`, `availability`; nhu cầu `session`: **`proposedSlots`** `[{ date: "DD/MM/YYYY", timeSlot: "HH:mm" }]` 1–3 giờ, mỗi giờ phải nằm trong lịch mở của mentor trong 14 ngày tới, chưa qua, chưa có booking giữ chỗ (`mentorOpenSlots`), sai/thiếu → **400**; `availability` tự ghi từ các giờ đó; **`prepNote`** (không bắt buộc, ≤ 2000 ký tự) là lời dặn trước buổi, khi mentee đặt lịch từ đề nghị này thì chép sang `Booking.mentorPrepNote` / `mentorPrepNoteUpdatedAt` (DTO booking có hai trường này). Nhu cầu `learning_path`: `availability` bắt buộc ≥ 3 ký tự). Nhu cầu `session`: `budget` là phí buổi mentee đặt, mentor gửi đề nghị là đồng ý mức này; `offers[].priceEstimate` = `budget`, booking đặt từ nhu cầu (`POST /api/bookings` kèm `mentorshipRequestId`) tính `price` = `budget` (`requestSessionPrice`). Nhu cầu cũ không có `budget` và nhu cầu lộ trình dùng giá buổi của mentor. Mentee nhận thông báo `system` "Có mentor gửi đề nghị cho bạn" (tên mentor, phí tham khảo, `actionUrl` `/mentor-requests/:id`). Mỗi mentor một đề nghị trên một nhu cầu: đề nghị đã rút được gửi lại **đúng 1 lần** khi nhu cầu còn `open` (ghi đè lên đề nghị cũ, đặt `offers[].resentAt`; mentee nhận cùng thông báo như đề nghị mới); đang chờ hoặc đã dùng lượt gửi lại → 409. DTO `offers[]` có `resentAt`, `withdrawReason`, `withdrawNote`; ứng viên bị khóa → 409 (A-01) |
| POST | `/api/mentorship-requests/:id/offers/:offerId/select` | Mentee | `open → selected`. Thông báo cho mentor bước tiếp theo theo `requestKind`: `session` chờ mentee đặt lịch; `learning_path` hẹn buổi 0đ. Nhu cầu `session`: mentee đặt lịch qua `POST /api/bookings` kèm `mentorshipRequestId` (trang `/booking/:mentorPublicId?mentorshipRequestId=…`); nhu cầu `learning_path` gửi `mentorshipRequestId` ở đây bị **409** |
| POST | `/api/mentorship-requests/:id/offers/:offerId/withdraw` | Mentor | Rút đề nghị. Body `{ reason, note? }`: `reason` bắt buộc, một trong `schedule` (lịch không còn phù hợp) \| `expertise` (không đúng chuyên môn) \| `edit` (muốn sửa nội dung) \| `other` (cần `note` ≥ 3 ký tự, ≤ 300); thiếu/sai → 400. Lưu `offers[].withdrawReason` / `withdrawNote` (mentee thấy trong DTO), xóa khi gửi lại |
| POST | **`/api/mentorship-requests/:id/accept-assessment`** | Mentor được chọn | **LP-05.** Body `{ date: "DD/MM/YYYY", timeSlot: "HH:mm", durationMinutes?: 30–120 (mặc định 60), note? }`. Tạo Booking `sessionType: "assessment"` (mọi field tiền 0, `paid`, `confirmed`), request `selected\|assessing → assessing`, thông báo `booking_confirmed` cho mentee. **201** `{ success, request }`. Lỗi: 400 sai định dạng / giờ đã qua; 403 không phải Mentor được chọn; 409 nhu cầu loại `session` (một buổi, không có buổi 0đ), đang có buổi 0đ chưa diễn ra, buổi 0đ đã hoàn thành, đã `path_proposed`, trùng khung giờ của mentor, hoặc mentee đã có buổi khác chồng giờ (thông báo không lộ lịch của mentee). Hẹn lại được khi buổi trước `cancelled`/`no_show`. **Bỏ giới hạn LP-06 (19/12/2026, đề xuất (bi)):** ứng viên hẹn 0đ với nhiều mentor cùng lúc được; vẫn 409 khi nhu cầu đã có buổi đánh giá đang mở, hoặc trùng giờ với lịch khác của ứng viên |
| POST | `/api/mentorship-requests/:id/close` | Mentee | `open / selected / assessing / path_proposed → closed` (V4 C-07). Hủy kèm lộ trình chưa thanh toán và buổi 0đ chưa diễn ra, báo mentor. **409**: lộ trình đã thanh toán, đã báo chuyển khoản, mã chuyển khoản lộ trình còn hạn (đề xuất ar), buổi 0đ đang diễn ra, yêu cầu đã đóng. Không phải chủ yêu cầu → **404**; mentor → 403 |
| GET | `/api/mentorship-requests/:id/files/:kind` | Mentee / Mentor được chọn | Tải CV/JD (`kind` = `cv` \| `jd`) |

**Status:** `open → selected → assessing → path_proposed`; `open → closed`. Đặt booking thường qua `POST /api/bookings` kèm `mentorshipRequestId` được phép ở `selected`, `assessing`, `path_proposed` (`resolveRequestBooking`). `path_proposed` do LP-07 ghi.

### A.17. Module Lộ trình học — `/api/learning-paths`

**File:** `backend/src/routes/learningPaths.js` · **Service:** `learningPathsService.js`, `learningPathPaymentService.js` (LP-10), `learningPathSessionsService.js` (LP-12) · **Model:** `LearningPath`, `LearningPathSession`, `Payment` (`type: learning_path`)

Mọi route gắn `authJwt`; chỉ mentee (`customer`) và Mentor đã duyệt (dùng chung `requestActor` với A.16). Response `{ success, learningPath }` hoặc `{ success, learningPaths }`.

**DTO `learningPath`:** `id, candidateId, mentorId, mentorshipRequestId, jobPostId, jobPost (tóm tắt job, quyết định 5: `requiredCompetencies` làm khung chọn `shrmKeys`; thêm `fromSnapshot`, BR-35: đã gửi đề xuất thì đọc bản chụp `LearningPath.jobSnapshot` lúc gửi, có `capturedAt`, chỉ `isOpen` đọc từ tin hiện tại) | null, assessmentBookingId, goal, status, version, revisionNote, totalAmount, platformFeeRate, proposedAt, acceptedAt, createdAt, updatedAt, candidate { name }, request { title, position, description, sessionType, cvName, jdName } | null, assessment { bookingId, status, date, timeSlot, durationMinutes } | null, sessions[] { id, order, attempt, title, objectives[], shrmKeys[], shareAmount, status, outcome, bookingId, retakeOf, canSchedule, booking { id, status, date, timeSlot, durationMinutes } | null }`. `canSchedule` (LP-12) là `true` ở đúng một buổi khi lộ trình `active` và mọi buổi trước đã `passed`. `candidate`, `request`, `assessment` thêm ở LP-20 để Mentor xem hồ sơ mentee khi soạn.

| Method | Path | Ai | Ghi chú |
|:-------|:-----|:---|:--------|
| GET | `/api/learning-paths` | Mentor / Mentee | Mentor: lộ trình mình soạn. Mentee: lộ trình đã gửi cho mình (**không thấy bản nháp**). Mỗi lộ trình có `mentor: { name, title, avatar, publicId }` (LP-18, trang `/learning-paths` của ứng viên) |
| GET | `/api/learning-paths/:id` | Mentor soạn / Mentee của lộ trình | Mentee gọi bản nháp → 404. Lộ trình `pending_payment` có mã CK còn hạn thì trả `pendingTransfer { orderRef, paymentExpiresAt, submitted }`, ngược lại `null` (đề xuất ar) |
| GET | `/api/learning-paths/:id/competency-hints` | Mentor của lộ trình | **LP-23.** Năng lực gợi ý cho trình soạn: `{ hints: { items[], hasJob, hasEvidence, jobTitle, passThreshold } }`. Mỗi item `{ shrmKey, name, fromJob, requiredLevel, currentLevel, gap, status }`; `status` = `gap` (dưới yêu cầu job / dưới mức đạt), `unknown` (job yêu cầu, ứng viên chưa có bằng chứng), `met`. Nguồn: `requiredCompetencies` của job gắn lộ trình + hồ sơ năng lực ứng viên (PR-07); chỉ key hợp lệ LP-01. Mentor khác / mentee → 404; id sai → 400 |
| POST | `/api/learning-paths` | Mentor được chọn | **LP-07.** Body `{ mentorshipRequestId, goal?, totalAmount? (VND nguyên, 0–100.000.000), sessions?: [{ title, objectives?[], shrmKeys?[] }] (≤ 12) }`. `shrmKeys` phải là key trong bộ tiêu chí LP-01 (`GET /api/competencies`) và không `deprecated`, nếu không trả 400. Request phải ở `selected`/`assessing`. **201** bản nháp (`draft`). 409 nếu yêu cầu đã có lộ trình chưa hủy, hoặc yêu cầu loại `requestKind: session` (một buổi, không soạn lộ trình) |
| PATCH | `/api/learning-paths/:id` | Mentor soạn | **LP-07.** Body `{ goal?, totalAmount?, sessions? }`; `sessions` thay **toàn bộ** danh sách buổi. Chỉ khi `draft` hoặc `revision_requested` (khác → 409) |
| POST | `/api/learning-paths/:id/propose` | Mentor soạn | **LP-07.** `draft`/`revision_requested → proposed`. Chặn (400): chưa có buổi; giá < 10.000₫; buổi đánh giá 0đ chưa `completed`. Chụp `platformFeeRate` theo Mentor (`resolveBookingPlatformFeeRate`); gửi lại sau sửa thì `version + 1`. Yêu cầu mentor → `path_proposed`; thông báo `learning_path_proposed` cho mentee |
| PUT | `/api/learning-paths/:id/assessment` | Mentor soạn | **M-02 / LP-21.** Đánh giá đầu vào sau buổi 0đ. Body `{ scores: [{ shrmKey, score: 0–5 \| null, note? (≤ 1000) }] (1–10, key khác nhau, hợp lệ LP-01), summary? (≤ 2000) }`; ghi lại thì thay toàn bộ, lưu `LearningPath.assessment` kèm `frameworkVersion`, `recordedAt`. Chặn: buổi 0đ chưa `completed` → 400; lộ trình không ở `draft`/`revision_requested` → 409; dữ liệu sai → 400; mentor khác → 404; mentee → 403. Trả `{ learningPath }`; DTO có `assessmentResult { scores[], summary, frameworkVersion, recordedAt }` (`null` khi chưa ghi), mentee thấy khi lộ trình đã gửi. Không bắt buộc trước `propose` |
| POST | `/api/learning-paths/:id/accept` | Mentee của lộ trình | **LP-08.** Body `{ version? }`. `proposed → pending_payment`, ghi `acceptedAt`. Gửi `version` đang xem thì 409 nếu mentor đã gửi phiên bản khác. 409 khi không ở `proposed`; mentor gọi → 403; bản nháp / lộ trình của người khác → 404. Thông báo `learning_path_accepted` cho mentor |
| POST | `/api/learning-paths/:id/request-revision` | Mentee của lộ trình | **LP-08.** Body `{ note }` (5–2000 ký tự, bắt buộc). `proposed → revision_requested`, lưu `revisionNote`. Mentor sửa (`PATCH`) rồi gửi lại (`propose`) → `version + 1`. Thông báo `learning_path_revision_requested` cho mentor |
| POST | `/api/learning-paths/:id/checkout` | Mentee của lộ trình | **LP-10.** Chỉ khi `pending_payment` (khác → 409; đã `active`/`completed` → 409 "đã thanh toán"). Trả `{ success, learningPath, payment }`. Tạo Payment `type: learning_path`, `provider: transfer`, `amount = totalAmount`, `providerRef` = mã `PI` + 12 số (`generatePiOrderRef`), hết hạn sau `TRANSFER_PAYMENT_TIMEOUT_MINUTES` (mặc định 15). Gọi lại khi mã còn hạn → trả **đúng mã cũ, không gia hạn**; mã đã hết hạn → mã mới trên cùng bản ghi Payment. Hai lần bấm cùng lúc: một lần nhận 409 Production thiếu `JAAS_*` → 503 "phòng họp đang bảo trì" (`assertPaidMeetingReady`). |
| POST | `/api/learning-paths/:id/sessions/:sid/schedule` | Mentee của lộ trình | **LP-12.** Body `{ date (DD/MM/YYYY), timeSlot (HH:mm), durationMinutes? (30–120, mặc định 60), note? (≤ 1000) }`. **201** `{ success, learningPath, booking { id, status, date, timeSlot, durationMinutes, learningPathSessionId } }`. Buổi `planned → scheduled`, tạo Booking `confirmed` gắn `learningPathId` + `learningPathSessionId` (**không** gắn `mentorshipRequestId`), tiền ghi sẵn theo LP-04 (`price = totalAmount = shareAmount`, `platformFee = round(shareAmount × platformFeeRate)`, `paid`, `paymentMethod: learning_path`; buổi học lại = 0). Chỉ đặt được buổi đang mở: lộ trình `active`, đi theo `order`, mỗi `order` xét lần học mới nhất; buổi trước chưa `passed` (đang `scheduled` hoặc `not_passed`) → **409**. Khung giờ: tương lai, trong lịch mentor mở (cùng quy tắc `POST /api/bookings`), mentor chưa có lịch trùng (đơn CK hết hạn đang giữ giờ được giải phóng), mentee không có buổi khác chồng giờ (kể cả với mentor khác) → 400/409. Bấm 2 lần cùng lúc chỉ tạo 1 booking. Mentor gọi → 403; lộ trình / buổi của người khác → 404. Thông báo `booking_confirmed` cho mentor. Hủy buổi qua `DELETE /api/bookings/:id` (LP-22) → buổi về `planned`, đặt lại được |
| PATCH | `/api/learning-paths/:id/sessions/:sid/outcome` | Mentor của lộ trình | **LP-13.** Body `{ outcome: "passed" \| "not_passed", feedback: { summary (10–4000, bắt buộc), strengths?: string[], improvements?: string[] }, scores?: [{ shrmKey, score (0–5 hoặc null), note? }] }`. `scores` chỉ nhận key trong `shrmKeys` của buổi (khác hoặc trùng → 400); `not_passed` phải có ≥ 1 `improvements` (400). Điều kiện: lộ trình `active`, buổi `scheduled`, booking của buổi đã `completed` (mentor kết thúc buổi trước) → khác 409. Trả `{ success, learningPath, nextStep, suggestedOutcome }`: `nextStep` = `open_next` (mở buổi kế) \| `complete_path` (mọi buổi đạt → lộ trình `completed`, `completedAt`) \| `free_retake` (lần chưa đạt đầu: tạo buổi cùng `order`, `attempt` 2, `retakeOf`, `shareAmount` 0, `planned`) \| `supplementary_required` (học lại vẫn chưa đạt: không tự tạo buổi). `suggestedOutcome` = `suggestOutcome` của LP-01 từ `scores` (mentor vẫn quyết định). Lưu `feedback.scores`, `frameworkVersion`. Ghi 2 lần cùng lúc: một lần 409. Mentee gọi → 403; mentor khác → 404. Thông báo `learning_path_session_result` cho mentee. `candidateAbsent: true` (mentee vắng mặt): bỏ qua `outcome`/`scores`, ghi `not_passed`, `candidateAbsent`, nhận xét trống thì điền "Mentee vắng mặt buổi học.", theo luật học lại như buổi trượt; lộ trình `completed` → nhu cầu mentor `closed`  |
| POST | `/api/learning-paths/:id/sessions/:sid/supplementary` | Mentor của lộ trình | **LP-13 (quyết định 2).** Body `{ price (10.000–100.000.000, số nguyên), note? (≤ 2000) }`. Chỉ cho lần học lại mới nhất `done` + `not_passed` (`attempt ≥ 2`); lần trượt đầu hoặc đã đề xuất → 409. **201** `{ success, learningPath }`. Tạo buổi `attempt + 1`, `retakeOf`, `shareAmount = price` (thu riêng, ngoài T), `status: pending_payment`: chưa đặt lịch được (409) và chặn các buổi sau tới khi thanh toán. **A-04:** `price` không vượt giá một buổi của mentor → 400; lộ trình đã có 2 buổi bổ sung → 409. Thông báo `learning_path_session_result` cho mentee |
| POST | `/api/learning-paths/:id/sessions/:sid/checkout` | Mentee của lộ trình (email đã xác minh) | **A-04.** Tạo / lấy lại mã chuyển khoản cho buổi bổ sung `pending_payment` (lộ trình `active`). Trả `{ success, learningPath, payment { orderRef, amount, paymentExpiresAt, timeoutMinutes } }`; Payment `type: learning_path`, `referenceModel: LearningPathSession`. Poll `GET /api/payments/transfer-status?orderRef=` (trả `entityId` = id lộ trình). SePay khớp mã / admin xác nhận (`PATCH /api/admin/payments/:id/confirm-learning-path-transfer`) → buổi `planned`, `paidAt`, mở đặt lịch. FE: `/checkout?type=learning_path&pathId=&sessionId=` Production thiếu `JAAS_*` → 503 "phòng họp đang bảo trì" (`assertPaidMeetingReady`). |
| PATCH | `/api/learning-paths/:id/sessions/:sid/submit-transfer` | Mentee của lộ trình | **A-04.** Báo "Tôi đã chuyển khoản" cho mã CK buổi bổ sung (`providerResponse.submittedAt`) |
| POST | `/api/learning-paths/:id/sessions/:sid/supplementary/dispute` | Mentee của lộ trình | **A-04.** Body `{ reason (10–2000) }`. Khiếu nại buổi bổ sung `pending_payment`: tạo `Report` (`targetType: mentor`, `reason: other`) cho Admin, báo mentor; đã khiếu nại → 409. Trả `{ success, learningPath, reportId }`; DTO buổi có `disputed: true` |
| GET | `/api/learning-paths/:id/cancel-preview` | Mentee của lộ trình | Xem trước nếu Admin hủy bây giờ: `{ preview { totalAmount, learnedSessions, learnedShare, refundAmount, supplementaryRefund } }`. Lộ trình không `active` → 409 |
| POST | `/api/learning-paths/:id/cancel-request` | Mentee của lộ trình | Body `{ reason (10–2000) }`. Xin dừng lộ trình `active`: ghi `cancelRequest { reason, requestedAt }`, báo Admin và mentor. Đang có yêu cầu chờ → 409; bị từ chối thì gửi lại được. Trả `{ learningPath }` (201); DTO có `cancelRequest { reason, requestedAt, rejectedAt, rejectNote } \| null`, `cancelledAt`, `cancelReason`, `revisionRequestedAt` |
| PATCH | `/api/learning-paths/:id/submit-transfer` | Mentee của lộ trình | **LP-10.** Ứng viên báo "Tôi đã chuyển khoản": ghi `Payment.providerResponse.submittedAt` (giúp admin đối soát tay, LP-11). 404 chưa checkout; 409 mã đã hết hạn hoặc lộ trình không còn chờ thanh toán. Trả `{ success, learningPath, payment }` |

**DTO `sessions[]` (LP-13 thêm):** `feedback { summary, strengths[], improvements[], scores[] { shrmKey, score, note }, frameworkVersion, suggestedOutcome }`, `doneAt`, `supplementaryNote`. `status` có thêm `pending_payment` (buổi bổ sung chờ thanh toán, `canSchedule: false`).

**DTO `payment` (LP-10):** `paymentId, orderRef, amount, status (pending | submitted | paid | expired), submittedAt, paymentExpiresAt, expiresInMs, timeoutMinutes`. FE hiện QR theo `orderRef` + `amount` như checkout giỏ hàng, rồi poll `GET /api/payments/transfer-status?orderRef=…` (trả `entityType: "learning_path"`, `entityId` = id lộ trình, `redirectTo: /learning-paths/:id` khi `paid`).

**Xác nhận tiền lộ trình (LP-10):** SePay webhook khớp mã `PI…` của Payment `learning_path` đang chờ và **đúng** `totalAmount` → `confirmLearningPathTransfer`: Payment `success`, lộ trình `pending_payment → active` (`paidAt`), thông báo `learning_path_paid` cho mentee và mentor. Sai tiền / mã hết hạn / mã cũ → `SepayWebhookEvent.status = unmatched`, lộ trình giữ nguyên. Webhook trùng `id` → idempotent. Tài khoản ứng viên ngừng hoạt động → `held_inactive_account`, không kích hoạt. Admin xác nhận tay (LP-11): A.10 `/api/admin/payments/learning-path-transfers`, `/api/admin/payments/:id/confirm-learning-path-transfer`.

Sắp có: `cancel` (LP-15); thanh toán buổi bổ sung có phí (đề xuất (s) trong `docs/plan/TASKS.md`). `shareAmount` từng buổi gốc được chốt khi `propose` (LP-09: `splitLearningPathShares`, tổng = `totalAmount`, buổi cuối nhận phần dư); bản nháp còn 0.

---

### A.18. Tin tuyển dụng của công ty — `/api/company/jobs` (JB-01)

**File:** `backend/src/routes/company.js` · **Controller:** `companyJobsController.js` · **Service:** `jobPostsService.js` · **Model:** `JobPost`

Mọi route `/api/company/*` gắn `authJwt` + `requireCompanyModerator` (CO-03): role `company_moderator`, đã gắn `companyId`, công ty không bị `suspended` (khác → 401/403). Mọi truy vấn lọc theo công ty của người gọi: job công ty khác trả **404**. Không cần duyệt trước khi đăng (quyết định 8).

**DTO `job`:** `id, companyId, title, roleCategory, roleCategoryName, level, employmentType, workMode, location, salaryRange, description, requiredCompetencies[] { shrmKey, minLevel, name }, requiredSkills[], rubricId, rubric { id, title, version, status, roleCategory } | null, status, closesAt, publishedAt, closedAt, closedReason, createdAt, updatedAt`. `name` lấy `nameVi` từ bộ tiêu chí LP-01.

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| GET | `/api/company/jobs` | Query `status?` (`draft` \| `published` \| `closed` \| `hidden`), `roleCategory?`, `page` (mặc định 1), `limit` (1–100, mặc định 20). Trả `{ success, jobs, pagination { page, limit, total, totalPages }, counts { draft, published, closed, hidden } }` (`counts` của cả công ty, cho các tab) |
| POST | `/api/company/jobs` | Tạo **bản nháp**, **201** `{ success, job }`. Body: `title` (3–150, bắt buộc), `roleCategory` (bắt buộc, key trong `GET /api/role-categories`), `level` (`intern` \| `fresher` \| `junior` \| `middle` \| `senior` \| `lead`, bắt buộc), `employmentType?` (`full_time` mặc định \| `part_time` \| `contract` \| `internship`), `workMode?` (`onsite` mặc định \| `hybrid` \| `remote`), `location?` (≤ 200), `salaryRange?` (≤ 100, chữ tự do), `description?` (≤ 10.000), `requiredCompetencies?: [{ shrmKey, minLevel }]` (≤ 10, key hợp lệ theo `isValidCompetencyKey`, không trùng, `minLevel` nguyên 1–5), `requiredSkills?: string[]` (≤ 30, mỗi cái 1–60 ký tự; bỏ trùng không phân biệt hoa thường), `rubricId?` (null/"" để bỏ), `closesAt?` (ISO, phải ở tương lai; null = không hạn) |
| GET | `/api/company/jobs/:id` | `{ success, job }`. Id sai định dạng → 400; job công ty khác → 404 |
| PATCH | `/api/company/jobs/:id` | Body: các field như POST (ít nhất 1; `status`, `companyId` bị bỏ qua). Chỉ khi `draft` hoặc `published` (`hidden`/`closed` → 409). Job đang đăng phải vẫn đủ điều kiện đăng. Hai người sửa cùng lúc → 409 cho người sau |
| PATCH | `/api/company/jobs/:id/status` | Body `{ status: "published" \| "closed" }`. **Đăng** (`draft → published`, ghi `publishedAt`): cần mô tả ≥ 50 ký tự, ≥ 1 năng lực yêu cầu, `closesAt` (nếu có) ở tương lai, rubric (nếu có) vẫn hợp lệ. **Đóng** (`published` \| `hidden` → `closed`, `closedReason: "company"`). Đăng lại job đã đóng / bỏ ẩn / đóng bản nháp → 409 |

**Rubric gắn vào job:** chỉ rubric `approved` của **cùng công ty** và **cùng `roleCategory`** với job; khác → 400 (rubric công ty khác báo như không tồn tại). Đổi `roleCategory` khi đang gắn rubric thì phải đổi rubric theo. Rubric bị lưu trữ (có version mới được duyệt) sau khi gắn vào bản nháp → không đăng được tới khi chọn rubric mới.

**Tự đóng (JB-02):** job `published` / `hidden` có `closesAt <= now` chuyển `closed`, `closedReason: "expired"`, trong nhịp 20 phút của `bookingStaleSweepJob` (`closeExpiredJobPosts`). API công khai đã loại job quá hạn ngay lúc truy vấn.

**Kiểm tra key ở API công ty khác (đề xuất (l)):** `POST/PATCH /api/company/questions`, `POST /api/company/questions/upload` (job), `POST /api/company/rubrics` nhận `roleCategory` trong `GET /api/role-categories` (khác → 400). `competencyId` của câu hỏi và `criteria[].shrmKey` của rubric (`POST`, `PATCH`, `submit`) phải là key bộ tiêu chí LP-01 (khác → 400). `competencyId` mặc định của câu hỏi công ty là `technical_learning`.

Sắp có: ẩn/hiện của Platform Mod (JB-04), FE `/company/jobs` (JB-15).

---

### A.19. Tin tuyển dụng công khai — `/api/jobs` (JB-03) và nhóm vị trí — `/api/role-categories`

**File:** `backend/src/routes/jobs.js`, `routes/roleCategories.js` · **Service:** `publicJobsService.js`, `roleCategories.js` · **Dữ liệu nhóm vị trí:** `backend/src/config/roleCategories.json` (nguồn duy nhất)

Không cần đăng nhập (trừ `/:id/gap`). Job **đang mở** = `status: published`, `closesAt` null hoặc ở tương lai, công ty không `suspended`. Không bao giờ trả `draft`, `closed`, `hidden`.

**DTO công khai `job`:** `id, title, roleCategory, roleCategoryName, level, employmentType, workMode, location, salaryRange, summary (≤ 280 ký tự), description (chỉ ở chi tiết), requiredCompetencies[] { shrmKey, minLevel, name }, requiredSkills[], hasRubric, closesAt, publishedAt, company { id, name, slug, logo, industry, website, size, address }`. Không có `createdBy`, `rubricId`, nội dung rubric, `status`.

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| GET | `/api/jobs` | Query: `q?` (≤ 100 ký tự, tìm trong tiêu đề, kỹ năng, địa điểm, không phân biệt hoa thường), `roleCategory?`, `level?`, `employmentType?`, `workMode?`, `company?` (slug; công ty không có / bị khóa → danh sách rỗng), `page` (mặc định 1), `limit` (1–50, mặc định 12). Mới đăng trước (`publishedAt`). Trả `{ success, jobs, pagination { page, limit, total, totalPages } }`. Bộ lọc sai → 400 |
| GET | `/api/jobs/:id` | `{ success, job }` có `description` đầy đủ. Không mở → 404; id sai → 400. Có Bearer của ứng viên (`customer`) thì ghi lượt xem cho JB-20 (khách và role khác không ghi) |
| GET | `/api/jobs/recent` | Bearer, chỉ ứng viên (khác → 403). Tối đa 5 job xem gần nhất (mới nhất trước), **chỉ job đang mở và có câu doanh nghiệp hợp lệ**: câu `approved`, nằm trong câu áp dụng của rubric `approved` gắn với job, thuộc job đó hoặc dùng chung (`companyInterviewQuestionService.js`, dùng chung với JB-06). Trả `{ success, jobs: [DTO job + viewedAt, companyQuestionCount] }` (JB-20) |
| GET | `/api/jobs/:id/gap` | `[AUTH][customer]` khoảng thiếu (JB-05, `jobGapService.js`, chỉ đọc). `{ success, gap: { job { id, title, company }, competencies[], skills { cv { id, title } \| null, matched[], missing[] { skill, nextStep } }, summary { competenciesMet, competenciesTotal, competenciesNoEvidence, skillsMatched, skillsTotal } } }`. Mỗi `competencies[]`: `shrmKey, name, requiredLevel, currentLevel \| null, evidenceCount, gap \| null, status met \| below \| no_evidence, severity null \| medium (thiếu 1 bậc) \| high (≥ 2 bậc) \| unknown (chưa có bằng chứng), nextStep { type ai_interview \| mentor_request, label, actionUrl } \| null`. Năng lực có `evidenceCount = 0` trong `CandidateProfile` tính là `no_evidence`, không tính level mặc định. Kỹ năng so với CV mặc định (`defaultCvId` của hồ sơ, hoặc CV `isDefault`): `skills`, `content.skills`, `content.projects[].technologies`, so sau khi bỏ dấu, hoa/thường, ký tự đặc biệt, đuôi `js`; `nextStep.type` `course` (có CV) hoặc `update_cv` (chưa có CV). Chưa đăng nhập 401, không phải ứng viên 403, job không mở 404, id sai 400 |
| GET | `/api/role-categories` | `{ success, version, roleCategories: [{ key, nameVi, nameEn, interviewRole, suggestedCompetencies[] }] }`. `interviewRole` = key trong `ROLE_COMPETENCY_MAP` (phỏng vấn AI, JB-06); `suggestedCompetencies` = năng lực ưu tiên của vị trí (gợi ý khi soạn job). `Cache-Control: public, max-age=3600`, `ETag` theo `version` (`If-None-Match` khớp → 304). FE: `api/roleCategoriesApi.js`, hook `useRoleCategories()` |

**`jobPostSummary`** (DTO `jobPost` trong yêu cầu mentor và lộ trình): `id, title, roleCategory, roleCategoryName, level, isOpen, company { name, slug } | null, requiredCompetencies[], requiredSkills[]`. Đọc cả job đã đóng (`isOpen: false`) vì job có thể đóng sau khi gửi yêu cầu.

Sắp có trên `/api/jobs`: `/:id/apply` (JB-08). Luồng ứng viên cần job hợp lệ dùng `findPublicJob(id)` của `publicJobsService.js`.

---

### A.16. Bộ tiêu chí năng lực SHRM/DDI — `/api/competencies` (LP-01)

**File:** `backend/src/routes/competencies.js` · **Dữ liệu:** `backend/src/config/competencies.json` (nguồn duy nhất) · **Service:** `competencyFramework.js` · **FE:** `frontend/src/app/api/competenciesApi.js`

| Method | Path | Auth | Ghi chú |
|:-------|:-----|:-----|:--------|
| GET | `/api/competencies` | Bearer; role `customer`, `mentor`, `admin`, `moderator`, `enterprise` / `company_moderator` | Trả `{ success, framework }`: `version`, `scale {min, max}`, `passThreshold`, `aiCalibration {offset, maxLevel, status}`, `levels[] {score, label, descriptor}`, `nullLabel`, `competencies[] {key, nameVi, nameEn, shrm, ddi, definition, indicators, anchors {1,3,5}, deprecated, ...}`. Header `Cache-Control: private, max-age=3600`, `ETag` theo `version` (`If-None-Match` khớp → 304). Không token → 401 |

**Quy tắc:** key năng lực giữ nguyên 20 key cũ; bỏ key thì đặt `deprecated: true` (vẫn hiện tên cho dữ liệu cũ, form mentor/rubric không cho chọn). Mức `null` = "Chưa đủ dữ liệu", khác mức 0. BE dùng `isValidCompetencyKey`, `aiAnswerToLevel`, `suggestOutcome`, `toDisplayLevel` trong `competencyFramework.js`.


### A.18. AI sinh bộ câu nháp cho công ty — `POST /api/company/questions/generate` (CO-04)

| Method | Endpoint | Auth | Mô tả |
|:-------|:---------|:-----|:------|
| POST | `/api/company/questions/generate` | Company Moderator; rate limit 10 lần / 15 phút / user | Body `{ roleCategory, count? }`: `roleCategory` là key trong `GET /api/role-categories`, `count` nguyên 8–12 (mặc định 10); sai → **400**, không gọi LLM. AI sinh câu theo năng lực của vị trí (`interviewRole` → `ROLE_COMPETENCY_MAP`, chỉ key bộ tiêu chí LP-01). Lưu vào `QuestionBank`: `orgId = companyId`, `source: "org_template"`, `status: "draft"`, `provenance.promptVersion` / `generatedBy.promptVersion` = version prompt thực sự chạy (`companyq-vN`). Câu trùng `textHash` với câu đã có của công ty (mọi trạng thái) hoặc trùng nhau trong lượt bị bỏ qua. **201** `{ success, message, count, skippedDuplicates, promptVersion, questions }`. Chưa cấu hình LLM → **503**; LLM trả kết quả không dùng được sau 1 lần sửa JSON → **502** (không lưu gì) |

Prompt key `company_question_gen` (PromptVersion, tiền tố `companyq`), bản mặc định `companyq-v1` trong `prompts/companyQuestionGenPrompt.js`. Câu đã có (chưa bị từ chối) của cùng vị trí được đưa vào prompt (tối đa 30) để tránh lặp ý. Trang câu hỏi của Platform Moderator (`GET /api/moderator/questions`) chỉ đọc `orgId: null` nên không thấy các câu này.

#### Quản lý câu hỏi công ty (CO-05)

Vòng đời câu doanh nghiệp (quyết định CO-16, 23/11/2026): `draft` → `pending_platform_review` (Company Mod duyệt) → `approved` \| `rejected` (Platform Mod, CO-16); `draft` → `rejected` (Company Mod). **Chỉ câu `approved` mới vào buổi phỏng vấn.** Câu có `jobPostId` (tin tuyển dụng của chính công ty) hoặc `null` (dùng chung theo `roleCategory`).

| Method | Endpoint | Mô tả |
|:-------|:---------|:------|
| GET | `/api/company/questions` | Query `status?` (giá trị trong enum, sai → 400), `roleCategory?`, `jobPostId?` (id job, hoặc `none` = câu không gắn job; id sai → 400), `page`, `limit` (1–100, mặc định 50). Trả `{ success, questions, pagination }` |
| POST | `/api/company/questions` | Tự thêm một câu. Body `{ text, jobPostId?, roleCategory?, competencyId?, layer?, seniority?, status? }`. Có `jobPostId` thì `roleCategory` mặc định lấy của job. Mặc định `pending_platform_review`; `status: "draft"` để lưu nháp. Trùng `textHash` với câu đã có của công ty → **409**; job công ty khác → **403**; job không có → **404** |
| POST | `/api/company/questions/upload` | Tải lên hàng loạt cho một job. Body `{ jobPostId, questions: [string \| { text, competencyId?, layer?, seniority? }], status? }`, tối đa **50** câu, mỗi câu ≤ 1000 ký tự. `roleCategory` lấy của job; `seniority` lấy cấp độ job nếu thuộc thang `intern/junior/middle/senior`, không thì `middle`; `competencyId` mặc định `technical_learning`. Một dòng sai → **400** `{ errors: [{ line, error }] }`, không lưu câu nào. Câu trùng `textHash` với câu đã có của công ty (mọi trạng thái) hoặc trùng nhau trong lượt bị bỏ qua. Mặc định `pending_platform_review`; `status: "draft"` để lưu nháp. **201** `{ success, message, count, skippedDuplicates, questions }` |
| PATCH | `/api/company/questions/:id` | Sửa `text`, `roleCategory`, `competencyId`, `jobPostId` (null/"" = bỏ gắn job), kèm `reason?`. Mỗi lần sửa ghi `history` (`action: "edit"`, `previousQuestion`). Đổi chữ câu `approved` → quay về `pending_platform_review`. Đổi chữ trùng câu khác của công ty → **409** Đổi `roleCategory`, `competencyId` hoặc `difficulty` của câu `approved` cũng quay về `pending_platform_review`; chỉ đổi `jobPostId` thì giữ `approved`. Chữ câu tối đa 1000 ký tự (cả `POST /api/company/questions`). |
| POST | `/api/company/questions/:id/approve` | Chỉ từ `draft` hoặc `rejected` → `pending_platform_review`. Câu đã ở `pending_platform_review` / `approved` → **409** |
| POST | `/api/company/questions/:id/reject` | Giao diện gọi là "Ngừng dùng câu hỏi này". → `rejected`, `moderation.lastAction: "deprecate"`, `history.action: "deprecate"` (tách khỏi Platform Mod từ chối `lastAction: "reject"`); gửi duyệt lại được |
| POST | `/api/company/questions/batch-approve` | Body `{ ids, reason? }`. Chỉ chuyển câu `draft` / `rejected` của chính công ty sang `pending_platform_review`; câu khác giữ nguyên. Trả `modifiedCount`. Id sai → **400** |
| POST | `/api/company/questions/batch-reject` | Body `{ ids, reason? }` → `rejected`, `lastAction: "deprecate"` (ngừng dùng hàng loạt). Id sai → **400** |

`GET /api/company/dashboard` trả thêm `stats.questions.pendingPlatformReview`, `stats.jobs { published, draft }` (theo `JobPost.status`) và `stats.applications { total, unread }` (`total` bỏ đơn `withdrawn`, `unread` = đơn `submitted`), mọi số chỉ tính trong công ty của người gọi. Rubric công ty gắn được câu `pending_platform_review` hoặc `approved` của chính công ty.

#### Platform Moderator duyệt câu doanh nghiệp — `/api/moderator/company-questions` (CO-16)

**File:** `routes/moderator.js` (`requireModerator`, ghi `moderator_action`) · **Controller:** `moderatorCompanyQuestionController.js` · **Service:** `companyQuestionReviewService.js` · **FE:** `/moderator/company-questions` (`ModeratorCompanyQuestions.jsx`)

| Method | Endpoint | Mô tả |
|:-------|:---------|:------|
| GET | `/api/moderator/company-questions` | Query `status?` (`pending_platform_review` mặc định \| `approved` \| `rejected` — chỉ câu Platform Mod từ chối `moderation.lastAction: "reject"`, không lẫn câu công ty tự ngừng dùng; khác → 400), `companyId?`, `jobPostId?`, `roleCategory?`, `competencyId?`, `q?` (≤ 100 ký tự), `page`, `limit` (1–100, mặc định 20). Chỉ câu `orgId != null`. Tab chờ duyệt xếp cũ nhất trước. Trả `{ success, questions: [{ ..., company { _id, name, slug, logo }, jobPost { _id, title, status, level } \| null, lastEdit }], counts { pending_platform_review, approved, rejected }, companies [{ _id, name }] (mọi công ty có câu doanh nghiệp, cho ô lọc), pagination }` |
| POST | `/api/moderator/company-questions/:id/approve` | Body `{ note?, expectedUpdatedAt? }` (`updatedAt` của câu lúc tải danh sách; công ty sửa câu sau đó → **409**). Báo Company Moderator (`company_question_approved`). `pending_platform_review` → `approved`, ghi `review`, `moderation`, `history`; xếp hàng render video avatar (CO-06). Câu khác trạng thái → **409**; câu pool chung / không có → **404** |
| POST | `/api/moderator/company-questions/:id/reject` | Body `{ reason, expectedUpdatedAt? }` (`reason` bắt buộc, ≤ 500; lệch phiên bản → **409**). Báo Company Moderator kèm lý do (`company_question_rejected`). → `rejected`; lý do lưu ở `moderation.reason` (công ty xem ở `GET /api/company/questions`) |
| POST | `/api/moderator/company-questions/bulk` | Body `{ action: "approve" \| "reject", ids (≤ 100), reason? }` (`reject` bắt buộc `reason`). Thêm `versions? { id: updatedAt }`: câu công ty vừa sửa bị bỏ qua. Chỉ đổi câu đang `pending_platform_review`, câu khác bỏ qua. Trả `{ updated, skipped, changed[] }`; báo mỗi công ty một thông báo |

Route duyệt của ngân hàng câu chung (`PATCH /api/moderator/questions/:id/approve`, `POST /api/moderator/questions/bulk`) chỉ tác động câu `orgId: null`, nên không đi vòng được luồng này. Hai route này kiểm cấu trúc câu (IV-02): câu thiếu cấu trúc → **400** (duyệt từng câu) hoặc bị bỏ qua và trả trong `invalid: [{ id, error }]` (duyệt hàng loạt); duyệt câu đã `approved` → **409**; duyệt câu `deprecated` / `rejected` ghi `history.action: "restore"`. Sửa, khai tử, xem chi tiết (`/api/moderator/questions/:id*`) cũng chỉ câu `orgId: null` (câu doanh nghiệp → **404**).

Video avatar câu công ty (CO-06): chỉ render cho câu công ty `approved`, tức là lúc Platform Mod duyệt (CO-16). Company Mod duyệt không xếp hàng render. Render nền cho cả 2 giới tính (`persistVideo: true`, mirror Cloudinary), không chặn response. Cache tính theo nội dung câu, nên buổi luyện theo job gọi `POST /api/ai/interview/pregenerate` với câu này sẽ trúng cache, không gọi provider video. Backfill hoặc render lại sau khi đổi provider: `npm run warmup:company-videos`.


### A.18. Rubric công ty — `/api/company/rubrics`, `/api/moderator/rubrics` (CO-07, CO-08, CO-09, CO-14)

**File:** `backend/src/routes/company.js` (`requireCompanyModerator`, lọc theo `companyId`) · `backend/src/routes/moderator.js` · **Model:** `CompanyRubric`

| Method | Path | Auth | Ghi chú |
|:-------|:-----|:-----|:--------|
| GET | `/api/company/rubrics` | Company Moderator | Rubric của công ty mình. Query `roleCategory` tùy chọn |
| GET | `/api/company/rubrics/:id` | Company Moderator | Khác công ty → 403. Lý do từ chối ở `moderationNote.comment` |
| POST | `/api/company/rubrics` | Company Moderator | Body `{ title, roleCategory, description?, criteria?: [{ name, weight (nguyên 1–100), shrmKey, levels: {"0".."5": string ≤ 500}, questionIds?[] }] }` (≤ 10 tiêu chí). `shrmKey` phải thuộc bộ tiêu chí LP-01 và không `deprecated`; `questionIds` phải là câu `approved` của chính công ty; field ngoài model bị bỏ. **201** bản nháp (`version` tự tăng theo `roleCategory`) |
| PATCH | `/api/company/rubrics/:id` | Company Moderator | Sửa `title`, `description`, `criteria` (kiểm như POST). Chỉ khi `draft` / `rejected`; `pending_review` → 409; `approved` / `archived` → 400 |
| POST | `/api/company/rubrics/:id/submit` | Company Moderator | Chỉ từ `draft` / `rejected` (khác → 409). Cần ≥ 1 tiêu chí, tổng trọng số 100%, **mỗi tiêu chí đủ mô tả 6 mức 0–5** (thiếu → 400). Chuyển `pending_review`, không tạo ModerationItem. CO-09: chạy nền AI kiểm tra rubric, ghi `aiReview` |
| GET | `/api/moderator/rubrics` | Platform Moderator | Query `status` (vd `pending_review`) |
| POST | `/api/moderator/rubrics/:id/approve` | Platform Moderator | Duyệt; bản `approved` cũ cùng công ty + `roleCategory` → `archived`. Chỉ rubric `pending_review` (khác → **409**); báo Company Moderator (`rubric_approved`). |
| POST | `/api/moderator/rubrics/:id/reject` | Platform Moderator | Body `{ comment }` bắt buộc → `rejected`, lưu `moderationNote.comment`. Chỉ rubric `pending_review` (khác → **409**); báo Company Moderator (`rubric_rejected`). |
| POST | `/api/moderator/rubrics/:id/ai-review` | Platform Moderator | CO-09, `rubricReviewService.js`. Body `{ force? }`. Chạy (lại) AI kiểm tra rubric; nội dung không đổi và lần trước `done` thì trả kết quả cũ, trừ khi `force: true`. Chỉ là gợi ý, không đổi `status`. → `{ success, aiReview }`. 400 mã sai, 404 không có rubric |

**`aiReview` (CO-09)** có trong `GET /api/moderator/rubrics` và `/:id`: `{ status pending \| done \| failed \| null, summary, flags[] { code, severity info \| warning \| critical, criterionIndex (0-based) \| null, message, evidence, suggestedShrmKey, source rule \| ai }, model, promptVersion, contentHash, error, at }`. Cờ luật: `no_criteria`, `weight_sum`, `invalid_shrm_key`, `duplicate_shrm_key`, `duplicate_name`, `missing_level`, `duplicate_level`, `short_level` (< 15 ký tự), `copied_scale`. Cờ AI (prompt `rubric_review`, model `activeLLMModel("prescreen")`): `shrm_mismatch` (kèm `suggestedShrmKey` thuộc LP-01), `vague_scale`, `overlapping_levels`, `non_progressive_scale`, `duplicate_criteria`. LLM lỗi → `status: "failed"`, cờ luật vẫn ghi.

`questionIds` gắn được câu `pending_platform_review` hoặc `approved` của chính công ty (CO-05).

### A.18. Lời mời Company Moderator — `/api/company-invites` (CO-02)

**File:** `routes/companyInvites.js` (công khai, không cần token) · **Service:** `companyService.js` (`verifyInviteToken`, `acceptInvite`) · **Điều khoản:** `config/rubricSharingTerms.js` · **FE:** `/company-invite/:token`

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| GET | `/api/company-invites/verify/:token` | `{ success, invite { id, email, company { id, name, slug, logo, industry }, expiresAt }, terms { version, title, points[] } }`. Token sai / đã dùng / thu hồi → 400; hết hạn → 400 và lời mời chuyển `expired`; công ty bị khóa → 403 |
| POST | `/api/company-invites/accept` | Body `{ token, name, password (≥ 6), acceptRubricTerms: true, termsVersion }`. Không đồng ý điều khoản (`acceptRubricTerms` khác `true`) → **400**; `termsVersion` khác bản hiện tại → **409** (tải lại trang). Email đã có tài khoản role khác → 400 (quyết định 14). Công ty đã có Company Moderator đang hoạt động với email khác → **409** (quyết định 7, CO-01). Token dùng 1 lần, giành bằng lệnh nguyên tử (hai lần nhận cùng lúc chỉ một lần thành công). **201** `{ user, token, refreshToken }` · Tài khoản email đó đang là HR công ty khác → **409**; tài khoản đã đóng → **409**. Tài khoản HR có sẵn của cùng công ty: mở lại (`isActive: true`), tăng `tokenVersion`, xóa phiên cũ |

**Admin mời / thu hồi (quyết định 7: mỗi công ty 1 Company Moderator):**

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| GET | `/api/admin/companies` | `[ADMIN]` Query `search` (tên, lĩnh vực, website; ký tự đặc biệt được escape), `status` (`active` \| `suspended`), `page`, `limit` (≤ 100). Mỗi `items[]` kèm `moderator` {`_id`, `name`, `email`} (HR đang hoạt động hoặc `null`), `pendingInvite` {`_id`, `email`, `expiresAt`} (lời mời chờ nhận mới nhất), `openJobs` (tin `published` chưa hết hạn), `runningPractices` (gói luyện `pending_payment` / `active`). `summary` {`total`, `active`, `suspended`, `withoutModerator`} đếm trên toàn bộ công ty, không theo bộ lọc |
| POST / PATCH | `/api/admin/companies`, `/api/admin/companies/:id` | `[ADMIN]` Tạo / sửa công ty (`name`, `industry`, `size`, `website`, `address`, `taxCode`, `description`, `logo`). Website thiếu `http(s)://` được thêm `https://` |
| POST | `/api/admin/companies/:id/invites` | `[ADMIN]` `{ email }` → **201** `{ invite, inviteUrl, expiresAt, emailSent, emailError }`. Server tự gửi email chứa `inviteUrl` (`sendCompanyInviteEmail`, SMTP `MAIL_*`, link theo `FRONTEND_URL`); gửi lỗi hoặc chưa cấu hình mail vẫn tạo lời mời, `emailSent: false` để admin gửi tay. Công ty đã có Company Moderator đang hoạt động (`isActive ≠ false`) với email khác → **409**; đang có lời mời `pending` chưa hết hạn cho email khác → **409**. Mời lại cùng email: thu hồi lời mời cũ, tạo lời mời mới. Đổi người: khóa tài khoản HR cũ (`PATCH /api/admin/users/:id/status`) hoặc thu hồi lời mời trước |
| POST | `/api/admin/companies/:id/invites/:inviteId/revoke` | `[ADMIN]` Lời mời `pending` → `revoked`. Đã nhận / thu hồi / hết hạn → 409; lời mời của công ty khác → 404 |

**Điều khoản dùng rubric ẩn danh (quyết định AI-18):** khi nhận lời mời, thời điểm và version đồng ý lưu ở `CompanyInvite.rubricTermsAcceptedAt` / `rubricTermsVersion`; lần đồng ý đầu tiên của công ty lưu ở `Company.rubricSharingConsent { acceptedAt, acceptedBy, termsVersion }`. Miner AI-18 chỉ lấy rubric của công ty có `rubricSharingConsent.acceptedAt`. Đổi nội dung điều khoản thì tăng `version` trong `config/rubricSharingTerms.js`.

### A.19. Kho CV — `/api/cvs` (PR-02, PR-09; FE `/cvs` PR-11, `/cvs/:id/edit` PR-13)

**File:** `backend/src/routes/cvs.js` · **Model:** `CVDocument` · Chỉ chủ CV đọc/ghi được (lọc theo `userId`)

| Method | Path | Auth | Ghi chú |
|:-------|:-----|:-----|:--------|
| GET | `/api/cvs` | Bearer | `{ items, cvs }` (cùng dữ liệu): CV mặc định trước, rồi mới cập nhật trước. Mỗi CV có `id`, `title`, `targetRole`, `fileName`, `fileUrl`, `fileSize`, `version`, `isDefault`, `content` |
| POST | `/api/cvs` | Bearer | multipart `file` (PDF/DOCX/DOC/TXT, ≤ 5 MB, kiểm có phải CV — PR-04) + `title?`, `targetRole?`; hoặc JSON `content` để tạo CV soạn sẵn. CV đầu tiên tự là mặc định. **201** |
| GET / PATCH | `/api/cvs/:id` | Bearer | Xem / sửa (`title`, `targetRole`, `content`…) |
| POST | `/api/cvs/:id/duplicate` | Bearer | Bản sao tên `[Bản sao] …`, không mặc định. **201** |
| POST | `/api/cvs/:id/set-default` | Bearer | Đặt mặc định (bỏ mặc định CV khác, cập nhật `CandidateProfile.defaultCvId`). Alias `PATCH /:id/default` |
| DELETE | `/api/cvs/:id` | Bearer | Xóa; xóa CV mặc định thì CV mới cập nhật gần nhất thành mặc định. Gói luyện công ty đang dùng CV này (chưa huỷ) giữ bản chụp `cvSnapshot` nên công ty vẫn xem được |
| GET / POST | `/api/cvs/:id/export-pdf` | Bearer | Xuất PDF (pdfkit + DejaVu) — PR-09 |
| POST | `/api/cvs/:id/extract-content` | Bearer | PR-08, `cvContentExtractService.js`. CV phải của user và có tệp gốc PDF / DOCX / TXT; rate limit như `/api/cv/analyze`, không trừ lượt. Node gửi tệp sang Python `POST /extract-content` (multipart `file`): một lượt LLM trả đúng shape `CVDocument.content`, LLM lỗi hoặc trả rỗng thì tách theo tiêu đề mục (`method: "rules"`). **Không ghi DB**: editor điền vào bản nháp, người dùng bấm Lưu (`PATCH /api/cvs/:id`). → `{ success, extracted: { content, method llm \| rules, sections[], cvVersion } }`. Lỗi: 400 mã sai / CV không có tệp / định dạng khác / Python 400 (giữ `detail`), 404 CV không thuộc user hoặc mất tệp gốc, 503 / 504 / 502 Python |

### A.20. Gợi ý mentor, khóa học, job — `/api/recommendations` (AI-10)

**File:** `backend/src/routes/recommendations.js` · **Service:** `recommendationsService.js` · Chấm theo luật có trọng số (`RECOMMENDATION_WEIGHTS`), không gọi LLM, không ghi DB.

| Method | Path | Auth | Ghi chú |
|:-------|:-----|:-----|:--------|
| GET | `/api/recommendations/me` | `[AUTH][customer]` | Query `limit?` 1–10 (mặc định 5; sai → 400). `{ success, recommendations: { basis { gaps[] { key, name, level }, targetRoles[], passThreshold }, mentors[], courses[], jobs[] } }`. Mỗi gợi ý có `score` (0–1), `reason` (một dòng) và `actionUrl`. **Năng lực còn thiếu** = năng lực trong `CandidateProfile` có bằng chứng, key có trong bộ tiêu chí LP-01, `level < passThreshold`. **Mentor** (đã xác minh, đang hoạt động; `id` = `publicId`, `actionUrl /mentors/:id`): 0,6 × khớp năng lực thiếu (đã dạy buổi lộ trình `done` có `shrmKeys` đó = 1, khớp từ khóa năng lực trong chức danh / lĩnh vực / chuyên môn / giới thiệu = 0,7; trọng số theo độ thiếu) + 0,3 × sao + 0,1 × số lượt đánh giá. **Khóa** (`published`, `pending_update`; bỏ khóa đã ghi danh; `actionUrl /courses/:id`): như mentor, khớp từ khóa trong tiêu đề / thẻ / mô tả / "bạn sẽ học được". **Job** (đang mở; `actionUrl /jobs/:id`): 0,7 × tỉ lệ năng lực yêu cầu đã đạt + 0,3 × đúng vị trí mục tiêu của hồ sơ. Mục khớp đứng trước, thiếu thì lấp bằng mục còn lại theo điểm. Chưa có hồ sơ → gợi ý theo đánh giá / tin mới |


### A.21. Hồ sơ ứng viên — `/api/profile` (PR-01, PR-07; gộp năng lực PR-06)

**File:** `backend/src/routes/profile.js` · **Service:** `candidateProfileService.js`, `competencyProfileService.js` · **Model:** `CandidateProfile` · Mọi route cần Bearer.

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| GET | `/api/profile/me` | `{ success, profile }`; chưa có thì tạo (headline, vị trí mục tiêu lấy từ tài khoản), `competencies: []` (không tạo năng lực khung) |
| PATCH | `/api/profile/me` | `headline`, `targetRole`, `targetRoles[]`, `summary`, `yearsOfExperience`, `defaultCvId` (CV của chính user, đồng bộ `CVDocument.isDefault`) |
| GET | `/api/profile/me/competencies` | `{ success, competencies[], snapshot }`. Mỗi năng lực: `key` (LP-01), `name`, `level` 0–5 thập phân hoặc `null` (chỉ có nguồn khóa học, "Chưa đủ dữ liệu"), `score` (= level × 20), `evidenceCount` (bằng chứng có mức), `sources[] { type ai_interview \| mentor_session \| course, refId, title, level, score, at }` (mới nhất trước, tối đa 20). Gộp bằng `competencyProfileService` (PR-06): câu phỏng vấn AI theo key từng câu (`aiAnswerToLevel`, điểm moderator chấm lại nếu có), điểm mentor buổi lộ trình `done`; mức = trung bình có trọng số 5 điểm AI + 3 điểm mentor gần nhất, mentor hệ số 2; khóa học hoàn thành chỉ ghi nguồn. Hồ sơ gộp bằng cách cũ thì gộp lại khi gọi API này. `snapshot` là DTO rút gọn cho đơn ứng tuyển (JB-08) |

| GET | `/api/profile/me/company-metrics` | **JB-19** `[CUSTOMER]` `{ success, companies[] }`: mọi doanh nghiệp ứng viên đã gặp câu hỏi trong phỏng vấn AI (buổi `completed`), mỗi dòng `company` {id, name, slug}, `questionCount`, `answeredCount`, `scoredCount`, `rubricScoreAvg`, `lastAnsweredAt`, `sessionCount`; mới nhất trước |
| GET | `/api/profile/me/company-metrics/:companyId` | **JB-19** `[CUSTOMER]` `{ success, metrics }`: `company`, `questionCount`, `answeredCount` (transcript không rỗng), `scoredCount` (JB-07 `rubricScoring.status = scored`), `pendingScoringCount`, `rubricScoreAvg` (0–5), `criteria[]` {criterionKey, criterionName, shrmKey, rubricId, avgScore, count}, `lastAnsweredAt`, `sessionCount`, `sessions[]` (tối đa 20) {sessionId, date, questionCount, answeredCount, rubricScore}, `answers[]` (JB-16, tối đa 20, mới nhất trước) {sessionId, date, questionIndex, question, transcript (≤ 2000 ký tự), scoringStatus `scored` | `pending`, rubricScore, scores[] {criterionKey, criterionName, score, evidenceQuote}}, `computedAt`. Chưa trả lời câu nào → các số 0. Mã sai 400, doanh nghiệp không tồn tại 404, role khác 403. Doanh nghiệp không có API đọc chỉ số; chỉ xem bản chụp trong đơn ứng tuyển có đồng ý (JB-08) |

Hệ A cũ `/api/users/me/cvs*`, `/api/users/me/verified-competencies*` đã gỡ ở PR-06 (đề xuất k); kho CV dùng `/api/cvs`.

### A.22. Ứng tuyển — `POST /api/jobs/:id/apply`, `/api/applications`, `/api/company/applications` (JB-08, JB-09)

**File:** `backend/src/routes/jobs.js`, `routes/applications.js`, `routes/company.js` · **Service:** `applicationsService.js` · **Model:** `Application`. Trạng thái và chuyển: `docs/STATE_MACHINES.md` mục 18.

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| POST | `/api/jobs/:id/apply` | `[CUSTOMER]` body `{ cvId, consent: true }`. `consent` phải đúng `true` (thiếu / false / chuỗi → 400 "Bạn cần đồng ý chia sẻ…"); thiếu `cvId` 400; CV không phải của mình 404; CV `isValidCv: false` 400; job không mở (draft, hidden, closed, quá hạn, công ty bị khóa) 404; đã có đơn (kể cả đã rút) 409. Lưu `consent` {given, at, scope, version} và `snapshot` {candidate {name, email}, profile (DTO PR-07), cv, companyMetrics (DTO JB-19), capturedAt}; báo `application_submitted` cho Company Mod của công ty. Trả 201 `{ success, application }` |
| GET | `/api/applications/me` | `[CUSTOMER]` `{ success, applications[] }` mới nhất trước: `id`, `status`, `statusLabel`, `canWithdraw`, `submittedAt`, `viewedAt`, `decidedAt`, `withdrawnAt`, `cv` {id, title} (null sau khi rút), `job` {id, title, status, company {id, name, slug}} |
| PATCH | `/api/applications/:id/withdraw` | `[CUSTOMER]` chỉ đơn của mình ở `submitted` / `viewed` → `withdrawn`, **xóa snapshot** (quyết định 14); đã rút / đã xử lý 409; đơn người khác 404. Báo `application_status_changed` cho Company Mod |
| GET | `/api/company/applications` | `[COMPANY_MOD]` `{ success, applications[], pagination, counts }`; lọc `status`, `jobPostId`; `page`, `limit` (≤ 50). Chỉ đơn của công ty mình có `consent.given`. Mỗi dòng: `candidate` {name, email}, `contactHidden`, `cv` {id, title}, `competencyCount`, `isVerified`, `companyMetrics` {answeredCount, scoredCount, rubricScoreAvg}, `status`, mốc thời gian. Đơn đã rút chỉ có `candidateName`, `status: withdrawn`, `withdrawnAt`. **BR-43:** `candidate.email` chỉ có khi đơn `shortlisted`; trạng thái khác trả `""` và `contactHidden: true` |
| GET | `/api/company/applications/:id` | `[COMPANY_MOD]` chi tiết kèm `snapshot`, `consent`, `history[]`. `snapshot.companyMetrics.answers[]` là câu trả lời kèm điểm rubric (JB-16, cùng dạng API JB-19); danh sách không trả trường này. Đơn chưa `shortlisted`: `snapshot.candidate.email` và `snapshot.cv.content.personalInfo.email` / `phone` trả `""` (DB vẫn giữ; file CV gốc vẫn trả). FE: `/company/applications/:id` (JB-16). Đơn `submitted` mở lần đầu → `viewed` + báo ứng viên. Đơn công ty khác 404; đơn đã rút chỉ trả tên và "Đã rút" |
| PATCH | `/api/company/applications/:id/status` | `[COMPANY_MOD]` `{ status: "viewed" \| "shortlisted" \| "rejected", note? }`; trạng thái khác 400; đơn `shortlisted` / `rejected` / `withdrawn` 409. Báo `application_status_changed` cho ứng viên (từ chối kèm `note`) |

### A.24. Quality Dashboard — `GET /api/moderator/quality/stats` (spec S1 §4, bổ sung AI-07)

**Service:** `moderationQualityService.js` (cache 5 phút theo kỳ) · **FE:** `/moderator/quality` (`ModeratorQuality.jsx`)

Query `from?`, `to?` (ISO; mặc định 30 ngày gần nhất). Trả `{ success, stats, cached }`. Các trường có từ trước: `bank`, `queue`, `approvalRate`, `editRate`, `flagRate`, `incompleteEvalRate`, `aiModeratorAgreement`, `byCompetency`, `byPromptVersion`, `weeklyTrend`. AI-07 thêm:

| Trường | Nội dung |
|:-------|:---------|
| `rubrics` | `pendingReview` (hiện tại), `pendingOver7d`, `oldestPendingHours` (chờ từ `CompanyRubric.submittedAt`, rubric cũ thiếu thì từ `updatedAt`); trong kỳ theo `moderationNote.reviewedAt`: `reviewedInPeriod`, `approvedInPeriod` (gồm bản đã bị thay, `archived`), `rejectedInPeriod`, `medianReviewHours` (reviewedAt − `submittedAt`), `withoutSubmitTime` (rubric gửi trước AI-07, không tính thời gian) |
| `promptVersionChanges[]` | Tối đa 10 lần đổi version của `evaluation` / `question_gen` có thời điểm ≤ cuối kỳ, mới nhất trước: `{ promptKey, fromVersion, toVersion, activatedAt, change: "activate" \| "rollback", proposal: { _id, kind, groupKey } \| null, before, after, rateDelta }`. `before` / `after` = `{ sample, corrected, rate }` của version trước / sau, tính trên **toàn bộ dữ liệu ghi version đó** (không theo kỳ): `evaluation` = câu được moderator chấm lại / câu đã chấm (session có `feedback.promptVersion`); `question_gen` = câu bị sửa (approved có `revisions`) + khai tử / câu AI sinh đã có quyết định (`generatedBy.promptVersion`, pool chung). Bản bật trước AI-07 không có lịch sử: `fromVersion: null`, `before: null` |
| `sessionReviews` | **IV-14:** hàng đợi duyệt buổi phỏng vấn AI (`session_review`, không tính vào `queue`): `pending` (open + in_review, hiện tại), `inReview`, `overdue24h` (chờ quá 24 giờ từ lúc AI chấm xong), trong kỳ theo `resolution.at`: `finalizedInPeriod`, `medianTimeToFinalizeHours`, `changedQuestionRate` (câu có điểm chốt khác điểm AI làm tròn / câu đã trả lời trong các buổi chốt) |

### A.23. Đề xuất cải tiến AI — `/api/moderator/ai-improvements` (AI-04, AI-05)

**File:** `routes/moderator.js` (`requireModerator`, ghi `moderator_action`; admin bị chặn) · **Controller:** `moderatorController.js` · **Service:** `aiImprovementReviewService.js`, `aiImprovementBacktestService.js` · **FE:** `/moderator/ai-improvements` (AI-06)

| Method | Endpoint | Mô tả |
|:-------|:---------|:------|
| GET | `/api/moderator/ai-improvements` | Query `status?` (`proposed \| approved \| rejected \| rolled_back`), `target?` (`evaluation \| question_gen`), `page`, `limit` (1–100, mặc định 20). Mới nhất trước. Không trả `backtest.items` / `backtest.oldAnswers`. → `{ success, proposals, total, page, limit }` |
| GET | `/api/moderator/ai-improvements/:id` | → `{ success, proposal, activeVersion, actions { approve, reject, rebase, rollback } }`. `proposal.backtest` (AI-04): `gold` {before, after} và `old` {before, after, meanAbsChange} với {`n`, `mae`, `bias`, `exact`, `within1`} theo mức LP-01 so với điểm chuẩn AI-01 / điểm moderator, `maeDelta`, `verdict` (`better \| worse \| same`), điểm từng câu. Id sai 400, không có 404 |
| PATCH | `/api/moderator/ai-improvements/:id` | Body `{ action, note? }`. `approve`: `proposed` → `approved`, bật `after.version`; bản đang chạy khác `before.version` (đề xuất khác cùng key đã được duyệt) → **409**, cần `rebase`. `reject` (bắt buộc `note` ≥ 3 ký tự): → `rejected`. `rollback` (bắt buộc `note`): `approved` → `rolled_back`, bật lại `before.version`; bản đang chạy không phải `after.version` → **409**. `rebase`: dựng lại `after` = bản đang chạy + ví dụ mới của đề xuất, xóa `backtest`. Sai trạng thái **409**. → `{ success, proposal, activeVersion }` |
| POST | `/api/moderator/ai-improvements/:id/backtest` | Chạy lại backtest AI-04 ở nền (khoảng 12 lần gọi LLM). Chỉ đề xuất `proposed`; đang chạy (< 15 phút) → **409**. **202** `{ success, backtest: { status: "running", ranAt } }`; tải lại chi tiết để xem kết quả |

Đề xuất `kind: rubric_anchor` (AI-18): `groupKey` = `shrmKey`, `evidence` có `companyCount`, `rubricIds`, `roleCategories`, `redactedInInput` / `redactedInOutput`; `after.fewShotExamples` có 1 ví dụ neo `note: "rubric_anchor:<shrmKey>"` (mức 0–5, đã ẩn tên công ty). Backtest làm tăng độ lệch → tự `rejected` (`review.by: null`, `backtest.autoRejected: true`).

**IV-14:** đề xuất `evaluation` còn lấy bằng chứng từ buổi đã chốt (`session_review`, `finalize_session`): mỗi câu có điểm chốt khác điểm AI nháp (làm tròn) là một bằng chứng, bỏ câu không trả lời, nhóm theo `competencyId`; đánh dấu đã dùng theo cặp ở `evidence.sessionReviewKeys` (`"<itemId>:<questionIndex>"`). Ví dụ few-shot ghi `{ overall, shrm_level }` của bản chốt.

Job `aiImprovementMinerJob` tự backtest đề xuất mới (`backtest: null`). Chạy tay: `node src/scripts/backtestAiProposal.js <proposalId|--pending>`.

**Đề xuất bd:** `kind: example_removal` do moderator tạo ở trang Dữ liệu dạy AI (`POST /api/moderator/prompts/:key/examples/remove`): `groupKey` = key prompt, `requestedBy` = người đề xuất, `after.fewShotExamples` = bản đang chạy bỏ các ví dụ đã chọn. Duyệt / từ chối / rollback / backtest như đề xuất khác. Danh sách và chi tiết populate `requestedBy { name, email }`. Lần bật prompt khi duyệt ghi `activations[].via: "proposal"`, rollback ghi `"rollback"`.

### A.23b. Kiểm soát AI — `/api/moderator/ai-control`, `/prompts`, `/ai-benchmark` (đề xuất bd)

**File:** `routes/moderator.js` · **Controller:** `moderatorController.js` · **Service:** `aiControlService.js`, `promptGovernanceService.js` · **Danh mục điểm AI:** `config/aiTouchpoints.js` · **FE:** `/moderator/ai-control`, `/moderator/ai-training-data`

| Method | Path | Mô tả |
|:-------|:-----|:------|
| GET | `/api/moderator/ai-control` | Query `days` (`7 \| 30 \| 90`, mặc định 30; khác → 400). → `{ success, days, since, totals { runs, costUsd, pending, ungated, outsideReviewActivations }, touchpoints[] }`. Mỗi điểm AI: `key`, `name`, `does`, `gate { type: before_use \| before_visible \| bounded \| after_report \| none, text }`, `link`, `prompts[] { key, label, runningVersion, runningSource (db \| code), exampleCount, lastActivation, outsideReviewCount }`, `usage { runs, costUsd }` (CostEvent theo `metadata.name` / `kind` trong khoảng; `cv_analysis`: số lượt CVAnalysis xong, `costUsd: null`), `pending` + `pendingLabel` (việc chờ người), `correction { corrected, sample, rate } \| null` (chấm buổi: câu có điểm chốt khác nháp; câu AI sinh: bị từ chối / phải sửa; đề xuất: bị từ chối; CV: báo sai được xác nhận / số lượt). `cv_analysis` có `externalPrompt { version, seenAt, versions[] }` (dấu vân tay prompt Python) |
| GET | `/api/moderator/prompts` | Mọi key prompt: `{ success, prompts[], outsideReviewTotal }`. Mỗi key: `label`, `runningVersion`, `runningSource`, `exampleCount`, `acceptsExamples` (nhận ví dụ qua đề xuất: `evaluation`, `question_gen`), `pendingProposals`, `versions[] { version, active, legacy, createdAt, note, exampleCount, activationCount }`, `timeline[] { version, at, by { name, email } \| null, previousVersion, note, channel: proposal \| rollback \| script \| sync, outsideReview }` (mới nhất trước). Bản ghi cũ không có `via`: suy kênh từ `note` (`AI-05: …` → proposal / rollback; còn lại → script). Bản active chưa từng ghi lịch sử → `sync` (bản gốc từ mã nguồn) |
| GET | `/api/moderator/prompts/:key/examples` | Ví dụ dạy AI của bản đang chạy: `{ success, key, label, runningVersion, runningSource, acceptsExamples, examples[] { index, input, output, note, source }, pendingRemoval }`. `source`: `{ type: "proposal", proposalId, kind, groupKey, summary, approvedBy, approvedAt, evidenceCount, companyCount, backtestVerdict }` (đề xuất đã duyệt sớm nhất thêm ví dụ này) hoặc `{ type: "base" }`. Key không có → 404 |
| POST | `/api/moderator/prompts/:key/examples/remove` | Body `{ version (bản đang xem), indexes[] (1–20, không trùng), reason (10–500 ký tự) }`. Không đổi bản đang chạy: tạo PromptVersion mới chưa bật (bỏ các ví dụ đã chọn) + đề xuất `example_removal` `proposed`, rồi chạy backtest ở nền. → **201** `{ success, proposal }`. Bản đang chạy khác `version` → 409; prompt đã có đề xuất gỡ chờ duyệt → 409; chỉ số sai → 400; prompt không nhận ví dụ → 400 |
| GET | `/api/moderator/ai-benchmark` | Bộ chuẩn AI-01 và kết quả backtest: `{ success, dataset { version, itemCount, graders, stats, items[] { id, competencyId, question, transcript, gold, levels } }, evaluation { runningVersion, runningScore { fromProposalId, ranAt, mae, exact } \| null }, backtests[] (10 lần gần nhất: proposalId, kind, status, ranAt, beforeVersion, afterVersion, beforeMae, afterMae, beforeExact, afterExact, maeDelta, verdict) }` |

Script `node src/scripts/activatePromptVersion.js <key> <version> --by <email moderator> --note "lý do"`: thiếu `--by` / `--note` thì dừng; tài khoản phải có role `moderator`; ghi `activations[].via: "script"` và hiện là "bật ngoài luồng duyệt".

**Phân tích CV (service Python):** mọi phản hồi kèm header `X-Prompt-Version: cvp-<12 hex>` (SHA-256 nội dung các module có gọi LLM, `cv_jd_matching/prompt_versions.py`); `GET /prompt-versions` (Python) trả `{ fingerprint, modules }`. Backend ghi vào `CVAnalysis.meta.promptVersion` mỗi lượt (`routes/cvMatch.js` → `finishAnalysisRun`).

---

### A.25. Company Interview Practice — `/api/jobs/:id/practice`, `/api/company-practices`, `/api/company/practice*`, `/api/admin/company-practices` (GĐ 7, đơn V4)

**Service:** `companyPracticeService.js` (ứng viên), `companyPracticeCompanyService.js` (Company Moderator), `companyPracticeAdminService.js` (Admin). Model `CompanyPractice`, `CompanyPracticeRound` (CP-02), không dùng `Booking` (quyết định F1). Đặc tả: `docs/plan/SPEC_COMPANY_PRACTICE.md`.

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| POST | `/api/jobs/:id/practice` | `[CUSTOMER]` **CP-05.** Body `{ cvId, consent: true }` → `201 { practice }` (gói `pending_payment`, các vòng `locked` kèm `shareAmount` chia theo LP-09, phí nền tảng 0: công ty nhận 100%, quyết định 17/12/2026). `consent` phải đúng `true` → 400; thiếu CV → 400; CV không phải của mình → 404; CV `isValidCv: false` → 400. Job không mở (`closed`, `hidden`, quá hạn, công ty `suspended`) → 404; job chưa bán gói (`practiceProgram.enabled` false, không vòng, giá 0) → 400; đang có gói `pending_payment` / `active` cho job → 409 (index `candidate_job_open_unique`, kể cả 2 request cùng lúc). Production thiếu `JAAS_*` → 503 "phòng họp đang bảo trì" (`assertPaidMeetingReady`) · Công ty không có Company Moderator đang hoạt động → **409** (trang job trả `practice.enabled: false`) |
| GET | `/api/jobs` · `/api/jobs/:id` | **CP-05:** mỗi job có `practice`: `{ enabled: false }` hoặc `{ enabled: true, price, roundCount }`; trang chi tiết thêm `rounds[] { order, name, durationMinutes, description }`. Không trả lịch hay rubric |
| GET | `/api/company/jobs/:id/practice-program` | `[COMPANY_MOD]` **CP-04.** `{ program }`: `enabled`, `price`, `rounds[] { order, name, durationMinutes, description, rubricId }`, `availableSlots` (`dd/mm/yyyy` → `HH:mm[]`), `blockedDates`, `recurringSchedule[] { dayOfWeek 0–6, slots }`, `hasSchedule`, `canEnable` (job `draft` / `published`). Job công ty khác → 404 |
| PUT | `/api/company/jobs/:id/practice-program` | `[COMPANY_MOD]` **CP-04.** Ghi đè cả quy trình; vòng đánh số theo thứ tự gửi (tối đa 10, thời lượng 15–240 phút, giá số nguyên). Ngày nhận `dd/mm/yyyy` hoặc `yyyy-mm-dd`, lưu `dd/mm/yyyy`; giờ `HH:mm`. `enabled: true` bắt buộc `price > 0`, ≥ 1 vòng, job không `closed` / `hidden` → 400 (lịch không còn bắt buộc từ đề xuất (av): HR xếp giờ từng vòng; các field lịch vẫn nhận để tương thích). Rubric phải `approved`, cùng công ty, cùng `roleCategory` → 400. Công ty `suspended` → 403 (middleware). Gói đã bán không đổi (`roundsSnapshot`) |
| POST | `/api/company/jobs/:id/practice-program/copy` | `[COMPANY_MOD]` **CP-04.** `{ fromJobId }` chép vòng, giá, lịch từ job khác cùng công ty (Q1); bản chép luôn `enabled: false`; rubric chỉ giữ khi cùng `roleCategory`. Nguồn chưa có vòng / chính nó → 400 |
| GET | `/api/company-practices/me` · `/api/company-practices/:id` | `[CUSTOMER]` **CP-06.** Gói luyện của tôi (mới trước) / chi tiết gói kèm từng vòng (`status`, `date`, `timeSlot`, `outcome`, `rubricScores`, `feedback`, `interviewerName`). Gói người khác → 404. **Đề xuất (as):** chi tiết gói `pending_payment` có `pendingTransfer { orderRef, paymentExpiresAt, submitted }` khi mã CK còn hạn hoặc đã báo chuyển, ngược lại `null` |
| POST | `/api/company-practices/:id/checkout` | `[CUSTOMER]` **CP-06.** Gói `pending_payment` → `{ practice, payment { paymentId, orderRef (PI…), amount, status, paymentExpiresAt, expiresInMs, timeoutMinutes } }`. Còn hạn: trả lại đúng mã, không gia hạn; hết hạn (15 phút): mã mới. Đã thanh toán / không chờ thanh toán → 409 |
| PATCH | `/api/company-practices/:id/submit-transfer` | `[CUSTOMER]` **CP-06.** Báo «Đã chuyển khoản» (giúp admin đối soát). Chưa có giao dịch → 404; mã hết hạn → 409 |
| POST | `/api/company-practices/:id/cancel` | `[CUSTOMER]` **CP-06.** Bỏ gói **chưa thanh toán**: gói + vòng `cancelled`, giao dịch CK đang chờ (đã hết hạn) huỷ; mua lại được (index Q14 nhả). Gói đã thanh toán → 409. **Đề xuất (as):** mã CK còn hạn hoặc ứng viên đã báo chuyển khoản → 409 (tiền có thể đang về) |
| POST | `/api/payments/webhook/sepay` | **CP-06:** khớp thêm Payment `company_practice` (mã PI = `CompanyPractice.paymentRef`, đúng số tiền, còn hạn) → gói `active`, vòng 1 `open`, thông báo `company_practice_paid` cho ứng viên và Company Moderator. `GET /api/payments/transfer-status` trả `entityType: company_practice`, `redirectTo: /company-practices/:id` |
| GET | `/api/admin/payments/company-practice-transfers` | `[ADMIN]` **CP-06.** `?status=pending|expired|paid|refund` → `{ payments[], stats: { pending: { count, amount, submitted }, expired: { count, amount }, paid: { count, amount }, refund: { count, amount } } }` (ứng viên, công ty, gói, `confirmedVia` sepay/admin). **A-04:** `paid` gồm cả khoản đã thu rồi hủy gói và hoàn (`refund_pending`, `partial_refund`, `refunded`, kèm `refundAmount`); `refund` đưa khoản chờ hoàn lên đầu; `stats.refund` = khoản chờ hoàn (`amount` là tiền phải hoàn); `stats.expired` chỉ đếm gói vẫn chờ thanh toán |
| PATCH | `/api/admin/payments/:id/confirm-company-practice-transfer` | `[ADMIN]` **CP-06.** `{ amount?, force?, forceNote? }`. Không `force`: ứng viên phải đã báo chuyển khoản. Tiền đến sau khi mã hết hạn: bắt buộc `force` + lý do ≥ 3 ký tự. Số tiền lệch → 400 |
| GET | `/api/admin/analytics/revenue` · `/api/admin/finance/summary` | **CP-06:** thêm nguồn `company_practice` (gross = tiền thu trừ hoàn; phí nền tảng = tổng `platformFee` các vòng chưa huỷ; phần còn lại của công ty nằm ở `companyNet`, không cộng vào `mentorNet`; `finance/summary` có thêm `totals.companyNet`. Gói mua từ 17/12/2026 có phí 0) |
| POST | `/api/company-practices/:id/rounds/:rid/respond` | `[CUSTOMER]` **CP-07, đề xuất (av).** Trả lời lịch HR xếp. `{ accept: true }` → vòng `proposed → scheduled` (kiểm lại trùng lịch, CP-03). `{ accept: false, reason }` (lý do 5–500 ký tự, bắt buộc) → `proposed → open`, lý do lưu `declines[]`, HR nhận thông báo + email để xếp lại. Vòng không `proposed` / gói không `active` / đã quá giờ hẹn → 409; thiếu lý do → 400. Không trả lời tới giờ hẹn: `bookingStaleSweepJob` chuyển vòng `done` + `not_passed`, không hoàn tiền |
| POST | `/api/company/practices/:id/rounds/:rid/schedule` | `[COMPANY_MOD]` **CP-07, đề xuất (av).** `{ date: dd/mm/yyyy, timeSlot: HH:mm, note? }` → `{ round }` vòng `open | proposed → proposed` (gửi lại = đổi lịch). Giờ do công ty tự sắp, không theo khung giờ khai báo. Vòng `locked` (vòng trước chưa có kết quả, Q8) / đã chốt → 409; gói chưa `active` → 409; giờ sai định dạng hoặc < 60 phút nữa → 400; đã xếp cho ứng viên khác cùng tin đúng giờ đó → 409; ứng viên trùng lịch khác → 409 (không lộ lịch). Ứng viên nhận thông báo `company_practice_round_proposed` + email (nói rõ phải trả lời trước giờ hẹn, không trả lời thì huỷ, không hoàn tiền). Gói công ty khác → 404 **Dời lịch đã chốt:** vòng `scheduled` (trước giờ bắt đầu) → `proposed`, bắt buộc `note` ≥ 5 ký tự (lý do, gửi ứng viên), giờ mới khác giờ cũ, xoá link khách; `round.movedByCompany: true` → ứng viên không trả lời thì vòng mở lại, không bị huỷ. Đã tới giờ bắt đầu → **409**. |
| GET | `/api/company-practices/:id/rounds/:rid/meeting` | `[CUSTOMER]` **CP-07.** `{ round, meeting }`: JaaS (`provider: jaas`, `roomName` = `ProInterview-practice-<roundId>`, JWT claim `room` đúng tên phòng — SEC-01) hoặc `jitsi_public`. Chỉ khi vòng `scheduled` và trong cửa sổ 15 phút trước giờ bắt đầu → 60 phút sau giờ kết thúc, khác → 409/403 |
| GET | `/api/company-practices/guest-meeting` | **Công khai** **CP-07 (Q19).** `?token=&name=` → `{ round, meeting }` cho người nội bộ công ty (moderator phòng). Token sai, đã tạo lại hoặc hết hạn (2 giờ sau giờ kết thúc) → 403; ngoài giờ vào phòng → 403. Giới hạn 30 lần / 15 phút / IP |
| GET | `/api/company/practices/:id/rounds/:rid/meeting` | `[COMPANY_MOD]` **CP-07 (Q19).** Vào phòng với vai `company` (moderator phòng). Gói công ty khác → 404 |
| POST | `/api/company/practices/:id/rounds/:rid/guest-link` | `[COMPANY_MOD]` **CP-07 (Q19).** Tạo / tạo lại link khách → `{ guestLink { url, token, expiresAt, issuedAt } }`; lưu hash token (tra khi khách vào) và bản mã hoá (`tokenEnc`, để Company Moderator xem lại link: `GET /api/company/practices/:id` trả `rounds[].guestLink { url, expiresAt, issuedAt }` hoặc `null`), tạo lại thì link cũ hết hiệu lực. Vòng chưa `scheduled` → 409 |
| GET | `/api/company/practices` · `/api/company/practices/:id` | `[COMPANY_MOD]` **CP-08.** Danh sách gói của công ty (`?status=&jobId=&page=&limit=`, mặc định bỏ gói đã huỷ; `counts` theo trạng thái; `nextAction` gợi ý việc cần làm) / chi tiết: ứng viên (tên, email), CV đã chọn khi mua (Q11), từng vòng kèm `companyNet`, `noShowBy`, rubric để chấm. Gói công ty khác → 404. `cv` gồm `fileUrl`, `skills[]`, `content` soạn trên web (không có `personalInfo`) |
| PATCH | `/api/company/practices/:id/rounds/:rid/outcome` | `[COMPANY_MOD]` **CP-08.** `{ outcome: passed|not_passed, interviewerName, feedback { summary ≥ 10 ký tự, strengths[], improvements[] }, rubricScores[] { criterionKey, score 0–5, note } }`. Vòng `scheduled` và đã tới giờ bắt đầu (khác → 409); vòng có rubric phải chấm đủ mọi tiêu chí (400). Vòng `done` → ghi có công ty `share − fee` vào `clearingBalance` (clearing 3 ngày), mở vòng kế; vòng cuối → gói `completed`; thông báo `company_practice_round_result` |
| POST | `/api/company/practices/:id/rounds/:rid/no-show` | `[COMPANY_MOD]` **CP-08 (Q13).** `{ party: company }` → vòng `scheduled → open`, xoá giờ hẹn và link khách, không ghi có, báo ứng viên, HR xếp lại; `{ party: candidate }` (sau giờ bắt đầu **≥ 5 phút**, trước đó → 409) → `done` + `not_passed`, công ty vẫn được ghi có; người của công ty (HR / khách) đã vào phòng đúng giờ hẹn → không ghi `company` được (409); ứng viên đã vào phòng đúng giờ hẹn → không ghi `candidate` được (409, nêu giờ vào). Mọi vòng trả `events[]` (lịch sử: xếp / đổi lịch, xác nhận, từ chối kèm lý do, không trả lời, nhắc lịch, link khách, vào phòng, kết quả, vắng, gắn cờ, Admin xử lý) `{ party: company }` chỉ sau giờ bắt đầu (trước đó → **409**, dùng dời lịch). |
| GET | `/api/company/practice-finance` | `[COMPANY_MOD]` **CP-09a.** `{ finance { practiceFeeRate (luôn 0 từ 17/12/2026), holdDays: 3, minPayout, balances { availableBalance, clearingBalance, pendingBalance, totalEarned }, payoutAccount, payouts[], earnings[] } }` |
| PUT | `/api/company/practice-finance/payout-account` | `[COMPANY_MOD]` **CP-09a.** `{ bankName, accountNumber (6–20 chữ số, bỏ khoảng trắng), accountName }` |
| POST | `/api/company/practice-finance/payouts` | `[COMPANY_MOD]` **CP-09a.** `{ amount ≥ 100.000 }` → PayoutRequest `pending` có `companyId` (trừ khả dụng, cộng chờ rút). Chưa có tài khoản nhận / dưới tối thiểu → 400; vượt số dư → 409. Admin nhận `company_practice_payout` |
| GET | `/api/admin/payouts` | **CP-09a:** mỗi dòng có `recipientType` `mentor` / `company` và `companyId { name, slug }`. Duyệt / chi / từ chối dùng chung `/api/admin/payouts/:id/approve · mark-paid · reject` (`transitionPayout` có nhánh công ty; từ chối trả lại `Company.finance.availableBalance`; công ty được báo khi chi / từ chối) |
| GET | `/api/admin/company-practices` · `/api/admin/company-practices/:id` | `[ADMIN]` **CP-09b.** `?status=&flagged=1&companyId=&limit=` → `{ practices[], stats { flaggedRoundCount } }`; mỗi gói có ứng viên, công ty, Payment (`refundAmount`), `cancelPreview { consumedAmount, refundAmount }` (gói `active`), `flaggedRounds`, từng vòng |
| POST | `/api/admin/company-practices/:id/cancel` | `[ADMIN]` **CP-09b.** `{ reason ≥ 5 ký tự }`. Gói `active`: hoàn = T − tổng share vòng `done` − phần đã hoàn; vòng chưa xong → `cancelled`; Payment cộng dồn `refundAmount`, → `refund_pending`. Gói `pending_payment`: huỷ, giao dịch CK chờ bị huỷ, không hoàn. Gói đã kết thúc → 409. Thông báo `company_practice_cancelled` |
| POST | `/api/admin/company-practices/:id/rounds/:rid/resolve` | `[ADMIN]` **CP-09b (Q17).** Vòng `scheduled` đang gắn cờ (khác → 409). `{ action: reopen, reason }`: coi là công ty vắng, vòng về `open`. `{ action: cancel_round, reason }`: vòng `cancelled`, hoàn `shareAmount` vòng đó, mở vòng sau (hết vòng → gói `completed`); công ty không nhận tiền vòng huỷ |
| PATCH | `/api/admin/payments/:id/confirm-company-practice-refund` | `[ADMIN]` **CP-09b.** `{ transferRef ≥ 3 ký tự }`: `refund_pending` → `refunded` (hoàn đủ) / `partial_refund` |
| PATCH | `/api/admin/companies/:id/status` | **CP-09b (Q20):** `{ status: suspended }` huỷ mọi gói `pending_payment` / `active` của công ty (hoàn như huỷ gói); trả thêm `cancelledPractices { cancelled, refundTotal }`. **A-02:** khóa bắt buộc `reason` ≥ 5 ký tự (thiếu → 400, ghi vào nhật ký thao tác); đổi sang trạng thái công ty đang có → **409** |
| GET | `/api/profile/me/company-metrics` · `/:companyId` | **CP-10:** thêm `practice { roundCount, passedCount, rubricScoreAvg, lastDoneAt, rounds[] { jobTitle, order, name, outcome, noShow, rubricScoreAvg, rubricScores, feedbackSummary, doneAt } }` — chỉ vòng luyện với đúng công ty đó; danh sách có `practiceRoundCount` và gồm cả công ty chỉ có vòng luyện. Snapshot đơn ứng tuyển (JB-08) chụp thêm `practice`, rút đơn thì xoá như phần còn lại |
<!-- /A.25 -->

---

## Phần B — Tích hợp ngoài (FE gọi trực tiếp)

### B.1. Supabase Edge — CV (fallback, không bắt buộc)

| | |
|:--|:--|
| **Luồng chính** | **A.7** — `/api/cv/analyze*` + `/api/cv/analyses` |
| **Supabase** | Chỉ khi `VITE_SUPABASE_PROJECT_ID` — `CVAnalysis.jsx` có nhánh Edge legacy |
| **Khuyến nghị prod** | Chỉ Express + `CV_ANALYZER_URL`; không set Supabase env |

---

### B.2. D-ID — streaming avatar

| | |
|:--|:--|
| **File** | `frontend/src/app/hooks/useDIDStream.js` |
| **Host** | `https://api.d-id.com` |
| **Auth** | `Authorization: Basic base64(<API_KEY> + ":")` |

| # | Method | Path | Mô tả |
|--:|:-------|:-----|:------|
| 1 | POST | `/talks/streams` | Tạo stream — ví dụ `{ "source_url": "..." }` |
| 2 | POST | `/talks/streams/{id}/ice` | ICE |
| 3 | POST | `/talks/streams/{id}/sdp` | SDP answer |
| 4 | POST | `/talks/streams/{id}` | Script (audio / text) |
| 5 | DELETE | `/talks/streams/{id}` | Đóng stream |

---

## Phần C — Roadmap API (tham chiếu)

Danh sách phẳng method/path (C.1–C.17) để tra cứu nhanh. **Đã có route Express hay chưa:** xem cột **Trạng thái** trong [`ROADMAP.md`](./ROADMAP.md) (Phase 1–5). Entrypoint: `backend/src/server.js`.

**Đồng bộ với [`ROADMAP.md`](./ROADMAP.md):** cùng method + path; `ROADMAP.md` gom theo **phase** (1–4) + mục *Bổ sung auth*. Khi đổi contract, sửa **cả hai** file.

### C.1. Auth bổ sung

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| POST | `/api/auth/logout` | Bearer — `tokenVersion++`, xóa refresh sessions |
| POST | `/api/auth/refresh` | Body `refreshToken` — access ngắn + refresh xoay vòng |
| GET | `/api/auth/sessions` | Bearer — danh sách phiên |
| DELETE | `/api/auth/sessions/:id` | Bearer — thu hồi một phiên |
| POST | `/api/auth/change-password` | **Không cần** — đã gộp `PATCH /api/auth/me` |
| DELETE | `/api/auth/me` | Xóa tài khoản |
| GET | `/api/auth/verify-email` | Xác thực email |
| POST | `/api/auth/resend-verification` | Gửi lại email xác thực |
| POST | `/api/auth/forgot-password` | Quên mật khẩu |
| POST | `/api/auth/reset-password` | Reset mật khẩu |
| POST | `/api/auth/presence` | Heartbeat online (`lastSeenAt`) |

### C.2. Mentors mở rộng

| Method | Path | Ghi chú |
|:-------|:-----|:--------|
| GET | `/api/mentors/:id/availability` | Lịch rảnh |
| GET | `/api/mentors/:id/reviews` | Review |
| PATCH | `/api/mentors/me` | `[AUTH][MENTOR]` Profile mentor |
| PATCH | `/api/mentors/me/availability` | `[AUTH][MENTOR]` Lịch rảnh |
| PATCH | `/api/mentors/me/availability/block` | `[AUTH][MENTOR]` Chặn ngày |
| POST | `/api/mentors/apply` | `[AUTH]` Đăng ký mentor |
| GET | `/api/mentors/me` | `[AUTH]` Profile mentor của user |

### C.3. Bookings — `/api/bookings`

**POST `/api/bookings` `[AUTH]`** — tạo lịch mentor. Body (JSON) tối thiểu:

| Field | Bắt buộc | Ghi chú |
|:------|:---------|:--------|
| `mentorId` | ✓ | `publicId` hoặc `_id` Mongo |
| `date` | ✓ | Chuỗi như Booking.jsx (vd. `Thứ 4, 01/03`) |
| `timeSlot` hoặc `time` | ✓ | `HH:mm` |
| `sessionType` | | Mặc định `mock_interview` |
| `notes` | | Hoặc gửi `position`, `note`, `cvFile`, `jdFile` để ghép `notes` |
| `price` | | So khớp giá mentor (lệch quá 5% so với giá server → 400) |
| `durationMinutes` | | **Bỏ qua.** Server lấy theo `Mentor.sessionTypes[].durationMinutes` của loại buổi (15–480, mặc định 60) vì giá là giá một buổi |
| `meetingLink`, `orderNum`, `paymentMethod` | | Checkout mock: `paymentStatus: "paid"` → `status: confirmed` |
| `timezone` | | Mặc định `Asia/Ho_Chi_Minh` |

**Chặn ứng viên trùng giờ** (`services/bookingConflictService.js`): ứng viên không được có 2 buổi chồng khoảng `[giờ bắt đầu, + durationMinutes)`, **kể cả với 2 mentor khác nhau**; buổi nối tiếp (19:00–20:00 rồi 20:00) vẫn được. Tính mọi booking của ứng viên đang `pending` / `confirmed` / `in_progress`, trừ đơn CK đã quá hạn. Áp dụng cho `POST /api/bookings`, `PATCH /api/bookings/mentor/:id/reschedule`, `PATCH /api/bookings/:id/mentor-cancel-resolution` (chọn `reschedule`), `POST /api/mentorship-requests/:id/accept-assessment` và `POST /api/learning-paths/:id/sessions/:sid/schedule`. Bị chặn → **409**: ứng viên thấy giờ của buổi đang trùng; mentor (dời lịch, hẹn buổi 0đ) chỉ thấy "Mentee đã có lịch hẹn khác trùng khung giờ này", không lộ lịch của mentee với mentor khác. Đặt lại đúng slot của mình khi tải lại trang checkout không bị coi là trùng.

| Method | Path |
|:-------|:-----|
| POST | `/api/bookings` |
| GET | `/api/bookings` |
| GET | `/api/bookings/:id` |
| DELETE | `/api/bookings/:id` |
| PATCH | `/api/bookings/:id/reschedule` |
| POST | `/api/bookings/:id/review` |
| GET | `/api/bookings/mentor/list` |
| PATCH | `/api/bookings/:id/confirm` |
| PATCH | `/api/bookings/:id/complete` (Mentor; sau giờ bắt đầu ≥ 15 phút và **đã check-in** `mentorCheckInAt`, chưa check-in → 400) |
| PATCH | `/api/bookings/:id/notes` |
| PATCH | `/api/bookings/:id/submit-transfer` |
| PATCH | `/api/bookings/:id/start` |
| PATCH | `/api/bookings/mentor/:id/start` |
| PATCH | `/api/bookings/mentor/:id/check-in` |
| PATCH | `/api/bookings/mentor/:id/session-capture` |
| GET | `/api/bookings/mentor/:id` |
| GET | `/api/bookings/mentor/:id/booked-slots` |
| PATCH | `/api/bookings/mentor/:id/reschedule` |
| PATCH | `/api/bookings/mentor/:id/cancel` |
| PATCH | `/api/bookings/:id/refund-destination` |
| PATCH | `/api/bookings/:id/mentor-cancel-resolution` |
| POST | `/api/bookings/:id/report-no-show` |
| GET | `/api/bookings/:id/rebook-credit` |
| POST | `/api/bookings/:id/mentor-knowledge` |

*Hủy booking:* chỉ dùng **`DELETE /api/bookings/:id`** (cập nhật trạng thái, vd. `cancelled` — không dùng `PATCH .../cancel` để tránh trùng contract). Booking chờ chuyển khoản (`paymentMethod: transfer`, `paymentStatus: pending`) đã báo chuyển hoặc mã CK còn hạn → **409**; ngoại lệ body `{ rollback: true }` cho buổi tạo trong 2 phút chưa báo chuyển (trang đặt nhiều buổi hủy các buổi vừa tạo khi buổi sau lỗi). Buổi lộ trình (`learningPathSessionId`): còn dưới 12 giờ tới giờ bắt đầu → **409** (`LEARNING_PATH_LATE_CANCEL_HOURS`), trừ khi lần dời lịch gần nhất do mentor; mentee không tham gia thì mentor ghi kết quả `candidateAbsent`.

### C.4. CV trên Express — `/api/cv`

| Method | Path |
|:-------|:-----|
| POST | `/api/cv/analyses` |
| GET | `/api/cv/analyses` |
| GET | `/api/cv/analyses/:id` |
| DELETE | `/api/cv/analyses/:id` |
| GET | `/api/cv/quota` |
| POST | `/api/cv/analyze` |
| POST | `/api/cv/analyze/full` |
| POST | `/api/cv/analyze/suggestions` |
| POST | `/api/cv/analyze/field` |

### C.5. Interview — `/api/interviews`

| Method | Path |
|:-------|:-----|
| POST | `/api/interviews/sessions` |
| PATCH | `/api/interviews/sessions/:id` |
| POST | `/api/interviews/sessions/:id/complete` |
| POST | `/api/interviews/sessions/:id/evaluate` |
| POST | `/api/interviews/sessions/:id/analyze-face` |
| POST | `/api/interviews/generate-questions` (410 từ IV-09) |
| POST | `/api/interviews/extract-cv-text` |
| GET | `/api/interviews/sessions` |
| GET | `/api/interviews/sessions/:id` |

### C.6. Courses — `/api/courses`

| Method | Path |
|:-------|:-----|
| GET | `/api/courses` |
| GET | `/api/courses/:id` |
| POST | `/api/courses/:id/enroll` |
| GET | `/api/courses/:id/lessons/:lessonId` |
| GET | `/api/courses/:id/lessons/:lessonId/qa` |
| POST | `/api/courses/:id/lessons/:lessonId/qa` |
| GET | `/api/courses/:id/lessons/:lessonId/notes` |
| PUT | `/api/courses/:id/lessons/:lessonId/notes` |
| POST | `/api/courses` |
| PUT | `/api/courses/:id` |
| PATCH | `/api/courses/:id/publish` |
| DELETE | `/api/courses/:id` |

### C.7. Enrollments — `/api/enrollments`

| Method | Path |
|:-------|:-----|
| GET | `/api/enrollments/my` |
| PATCH | `/api/enrollments/:id/progress` |
| PATCH | `/api/enrollments/:id/submit-transfer` |
| GET | `/api/enrollments/:id/certificate` |

### C.8. Reviews — `/api/reviews`

| Method | Path |
|:-------|:-----|
| POST | `/api/reviews` |
| GET | `/api/reviews?targetType=mentor&targetId=:id` |
| GET | `/api/reviews/mine` |
| PATCH | `/api/reviews/:id/reply` |
| DELETE | `/api/reviews/:id` |

### C.9. Notifications — `/api/notifications`

| Method | Path |
|:-------|:-----|
| GET | `/api/notifications` |
| PATCH | `/api/notifications/:id/read` |
| POST | `/api/notifications/read-all` |
| DELETE | `/api/notifications/:id` |
| GET | `/api/notifications/unread-count` |

### C.10. Payments — `/api/payments`

| Method | Path |
|:-------|:-----|
| POST | `/api/payments/initiate` |
| POST | `/api/payments/webhook/momo` |
| POST | `/api/payments/webhook/zalopay` |
| POST | `/api/payments/webhook/sepay` — header `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>`; body JSON SePay (`transferType: in`, `transferAmount`, `content` chứa mã `PI…`); trả `{ success: true }` |
| GET | `/api/payments/transfer-status?orderRef=PI…` — Bearer JWT; poll checkout (`status`: `pending` \| `submitted` \| `paid` \| `expired` \| `not_found`; `entityType`: `cart` \| `booking` \| `course` \| `subscription` \| `learning_path`) |
| GET | `/api/payments/history` |
| POST | `/api/payments/subscription/transfer-pending` |
| PATCH | `/api/payments/subscription/:paymentId/submit-transfer` |

### C.11. Plans — `/api/plans`

| Method | Path |
|:-------|:-----|
| GET | `/api/plans/current` |
| POST | `/api/plans/activate` |
| POST | `/api/plans/cancel` |

**A-04:** `current` và `activate` trả thêm `planQueue: [{ plan, months, startsAt, endsAt }]`, các gói đã mua sẽ bắt đầu khi gói hiện tại hết hạn; `cancel` xóa cả hàng chờ.

*Plan hiện có field trên `User` (Mongo) — có thể đồng bộ sau.*

### C.12. Dashboard

| Method | Path |
|:-------|:-----|
| GET | `/api/users/dashboard-stats` |
| PUT | `/api/users/me/consent/camera` — JSON `{ "accepted": true, "version": "camera-v1" }`; trả `user.consent.camera` |
| PATCH | `/api/users/:id/role` `[ADMIN]` — JSON `{ "role": "customer" | "mentor" | "moderator" }`; tài khoản đã đóng → **409** |
| GET | `/api/mentor/dashboard` |
| GET | `/api/mentor/finance` |
| GET | `/api/mentor/analytics` |
| POST | `/api/mentor/payout` |
| POST | `/api/mentor/request-price-change` — JSON `{ "newPrice": 350000 }`: số nguyên 10.000–100.000.000đ/giờ, khác giá hiện tại (sai → 400); đã có yêu cầu chờ duyệt → **409** (không ghi đè); báo Admin đang hoạt động. Admin duyệt `POST /api/admin/mentors/:id/approve-price` |

### C.13. Reports & upload

| Method | Path |
|:-------|:-----|
| POST | `/api/reports` |
| GET | `/api/admin/reports` |
| PATCH | `/api/admin/reports/:id` |
| POST | `/api/upload/avatar` |
| POST | `/api/upload/cv` |
| POST | `/api/upload/jd` |
| POST | `/api/upload/course-thumbnail` |
| POST | `/api/upload/course-video` |

### C.14. Admin — `/api/admin`

| Method | Path |
|:-------|:-----|
| GET | `/api/admin/stats` |
| GET | `/api/admin/users` |
| GET | `/api/admin/users/:id` |
| PATCH | `/api/admin/users/:id/status` |
| GET | `/api/admin/mentors` |
| GET | `/api/admin/mentors/:id` |
| PATCH | `/api/admin/mentors/:id/status` |
| GET | `/api/admin/bookings` |
| GET | `/api/admin/bookings/:id` |
| PATCH | `/api/admin/bookings/:id/status` |
| PATCH | `/api/admin/bookings/:id/confirm-transfer-payment` |
| PATCH | `/api/admin/bookings/:id/confirm-refund` |
| PATCH | `/api/admin/mentors/:id/reject` |
| PATCH | `/api/admin/mentors/:id/commission` |
| GET | `/api/admin/payouts` |
| GET | `/api/admin/finance/platform-summary` |
| GET | `/api/admin/finance/courses` |
| GET | `/api/admin/enrollments/course-payments` |
| PATCH | `/api/admin/enrollments/:id/confirm-transfer-payment` |
| GET | `/api/admin/payments/course-transfers` |
| GET | `/api/admin/payments/subscription-transfers` |
| GET | `/api/admin/payments/:id/sepay-events` |
| GET | `/api/admin/sepay-events` |
| GET | `/api/admin/payments/subscription-pending` |
| PATCH | `/api/admin/payments/:id/confirm-subscription-transfer` |
| POST | `/api/admin/payments/normalize-transfer-refs` |
| GET | `/api/moderator/courses/pending` |
| GET | `/api/moderator/courses/published` |
| PATCH | `/api/moderator/courses/:id/approve` |
| PATCH | `/api/moderator/courses/:id/reject` |
| PATCH | `/api/moderator/courses/:id/archive` |
| GET | `/api/moderator/content/stats` |
| GET | `/api/admin/content/stats` |
| GET | `/api/admin/system/overview` |
| GET | `/api/admin/reviews` |
| PATCH | `/api/admin/reviews/:id/visibility` |
| GET | `/api/admin/analytics/user-behavior` |
| GET | `/api/admin/analytics/users/:id/journey` |
| GET | `/api/admin/analytics/revenue` |

### C.15. AI providers — `/api/ai`

| Method | Path |
|:-------|:-----|
| GET | `/api/ai/config` |
| POST | `/api/ai/transcribe` |
| POST | `/api/ai/tts` |
| GET | `/api/ai/tts/voices` |
| POST | `/api/ai/emotion` |
| GET | `/api/ai/avatar/presenters` |
| GET | `/api/ai/avatar/usage` |
| POST | `/api/ai/interview/pregenerate` |
| POST | `/api/ai/interview/pregen/start` |
| GET | `/api/ai/interview/pregen/:jobId` |

### C.16. Analytics — `/api/analytics` & admin read

| Method | Path | Auth |
|:-------|:-----|:-----|
| POST | `/api/analytics/events` | Bearer |
| GET | `/api/admin/analytics/user-behavior` | Admin — `?days=` |
| GET | `/api/admin/analytics/users/:id/journey` | Admin — `?days=`, `?limit=` |
| GET | `/api/admin/analytics/revenue` | Admin — `?days=` hoặc `?month=YYYY-MM` |

### C.17. Achievements — đã gỡ

Đã gỡ ngày 25/11/2026, xem A.14.

---

## Query params chuẩn (dự kiến)

| Mục đích | Ví dụ |
|:---------|:------|
| Phân trang | `?page=1&limit=10` |
| Sắp xếp | `?sortBy=createdAt&order=desc` |
| Khoảng ngày | `?from=2026-01-01&to=2026-02-01` |
| Lọc | `?status=confirmed&field=IT` |

---

## Định dạng response

### Thực tế (Express auth & mentors)

- Thành công: `{ "success": true, ... }` — key trực tiếp `user`, `token`, `mentors`, `mentor` (không bắt buộc bọc `data`).
- Lỗi: `{ "success": false, "error": "..." }`.

### Chuẩn dự kiến (thống nhất sau này)

**Một object:**

```json
{ "success": true, "data": { } }
```

**Danh sách + phân trang:**

```json
{
  "success": true,
  "data": {
    "items": [],
    "pagination": { "total": 100, "page": 1, "limit": 10, "totalPages": 10 }
  }
}
```

**Lỗi:**

```json
{
  "success": false,
  "error": {
    "code": "QUOTA_EXCEEDED",
    "message": "Bạn đã hết lượt phân tích CV.",
    "statusCode": 403
  }
}
```

---

## Mã lỗi gợi ý

| Code | HTTP | Ý nghĩa |
|:-----|:-----|:--------|
| `UNAUTHORIZED` | 401 | Token hết hạn / không hợp lệ |
| `FORBIDDEN` | 403 | Không đủ quyền |
| `QUOTA_EXCEEDED` | 403 | Hết quota theo plan |
| `NOT_FOUND` | 404 | Không tìm thấy |
| `VALIDATION_ERROR` | 422 | Dữ liệu không hợp lệ |
| `BOOKING_CONFLICT` | 409 | Trùng slot |
| `PAYMENT_REQUIRED` / `PAYMENT_FAILED` | 402 | Thanh toán |
| `AI_SERVICE_ERROR` | 503 | Lỗi dịch vụ AI |
| `UPLOAD_FAILED` | 500 | Lỗi upload |

---

## Roadmap triển khai (gợi ý sprint)

Chi tiết endpoint theo phase và màn FE: **[`ROADMAP.md`](./ROADMAP.md)** (Phase 1–4 + *Bổ sung auth*).

| Sprint | Nội dung gợi ý *(khớp phase trong `ROADMAP.md`)* |
|:-------|:---------------|
| **1** | Phase 1 — booking + payments + plans + `dashboard-stats` |
| **2** | Phase 2 — mentor vận hành, reviews, reports, availability mentor |
| **3** | Phase 3 — courses, enrollments, certificate |
| **4** | Phase 4 — CV Express, interview sessions, notifications, upload |
| **5** | Mở rộng — auth email, CK admin, `/api/ai`, booking/payment mở rộng (xem `ROADMAP.md` Phase 5) |

*(Điều chỉnh theo ưu tiên sản phẩm.)*

---

## Model MongoDB

Chi tiết collection và field: [`backend/DATABASE.md`](./backend/DATABASE.md).

**Bổ sung (ngoài 17 schema gốc):**

| Collection | Model | Ghi chú |
|:-----------|:------|:--------|
| `user_events` | `UserEvent.js` | Page view / action tracking — analytics |
| `achievements` | `Achievement.js` | Di sản: tin tức & hoạt động; API đã gỡ (A.14), không route/service nào dùng |
| `coupons` | `Coupon.js` | Mã giảm giá Checkout (booking/enrollment/subscription), 1 lần/user |

Field presence trên `User`: `lastSeenAt` (heartbeat `/api/auth/presence` + `authJwt`).

---

## Bản đồ file trong repo

| Nội dung | Đường dẫn |
|:---------|:----------|
| `apiUrl`, proxy dev | `frontend/src/app/utils/api.js` |
| Auth client | `frontend/src/app/utils/auth/auth.js` |
| Admin client | `frontend/src/app/api/adminApi.js` |
| Analytics client | `frontend/src/app/utils/analytics/analyticsApi.js`, `hooks/usePageAnalytics.js` |
| Presence heartbeat | `frontend/src/app/hooks/useUserPresence.js` |
| Notifications client | `frontend/src/app/api/notificationApi.js` |
| Upload client | `frontend/src/app/api/uploadApi.js` |
| Mentor client | `frontend/src/app/utils/mentorApi.js` |
| CV (Express + Python) | `frontend/src/app/utils/cv/cvApi.js`, `pages/cv/CVAnalysis.jsx` |
| D-ID stream | `frontend/src/app/hooks/useDIDStream.js` |
| AI proxy routes | `backend/src/routes/aiProviders.js` |
| Analytics routes | `backend/src/routes/analytics.js` |
| User presence util | `backend/src/utils/userPresence.js` |
| Analytics service | `backend/src/services/analyticsService.js` |
| Entry server | `backend/src/server.js` |
| Auth controller | `backend/src/controllers/authController.js` |
| Mentors controller | `backend/src/controllers/mentorsController.js` |
| Auth service (logic) | `backend/src/services/authService.js` |
| Mentors service (logic) | `backend/src/services/mentorsService.js` |
| Auth routes | `backend/src/routes/auth.js` |
| Mentors routes | `backend/src/routes/mentors.js` |
| JWT middleware | `backend/src/middleware/authJwt.js` |
| User public JSON | `backend/src/models/User.js` |

---

## Lịch sử, hóa đơn và vận hành tài chính (2026-09-18)

| Method | Endpoint | Quyền / nội dung |
|---|---|---|
| GET | `/api/payments/history?page=&limit=&type=&status=` | Chủ tài khoản; trả `payments`, `pagination`; khóa trong giỏ có `cartOrderId`, `cartTotalAmount`. Mỗi dòng có `orderRef` (mã PI của đơn giỏ / ghi danh / booking để chuyển khoản lại) và `paymentExpiresAt`; `providerRef` nội bộ `trf-…` được thay bằng `orderRef` khi hiển thị (DB giữ nguyên) |
| GET | `/api/payments/:id/invoice` | Chủ giao dịch hoặc admin; PDF của payment thành công |
| GET | `/api/bookings/:id/invoice` | Chủ giao dịch hoặc admin; PDF booking đã thanh toán |
| GET | `/api/enrollments/:id/invoice` | Chủ giao dịch hoặc admin; PDF học phí |
| GET | `/api/cart/orders/:id/invoice` | Chủ đơn hoặc admin; PDF toàn đơn đã hoàn tất |
| GET | `/api/admin/audit-log` | Admin; phân trang, lọc `actor` (`admin`, `moderator` = Platform Moderator (`moderator_action`, kèm dòng `admin_action` cũ trên `/api/moderator/*`), `company_moderator` = Company Moderator (`company_moderator_action`, ghi ở mọi thao tác ghi trên `/api/company/*`; `userId.companyId.name` cho biết công ty), `mentor` = thao tác tiền của mentor; bỏ trống = tất cả, giá trị khác → 400), `adminId`, `method`, `success`, `from`, `to`. Mentor ghi `SecurityLog` `type: mentor_action` ở `POST /api/mentor/payout`, `PATCH /api/mentor/payout-account`, `POST /api/mentor/request-price-change`; `accountNumber` chỉ giữ 4 số cuối (`****1234`) **A-01 (17/12/2026):** thêm lọc `group` (`money` · `people` · `content` · `company` · `system`, nhóm lạ → 400); mỗi dòng có `target` (đối tượng bị tác động, tra tên lúc đọc theo id trong đường dẫn nên dòng cũ cũng có; tạo mới lấy từ body; rỗng khi bản ghi không còn), `details.summary` (kết quả do handler đặt qua `res.locals.auditSummary`, vd. số khoản đã giải ngân) và `details.error` (lý do thất bại lấy từ `{ error }` của response) |
| GET | `/api/admin/finance/reconciliation` | Admin; `report.mismatches` (tiền đang giữ), `payoutMismatches` (tiền chờ rút) gồm cả ví cố vấn và ví công ty (`ownerType` `mentor` · `company`, `mentorId` / `companyId`), `checked`, `checkedCompanies`, `alerts` (giải phóng lỗi > 24 giờ tính cả vòng luyện công ty); chỉ đọc |
| POST | `/api/admin/finance/release-earnings` | Admin; giải phóng khoản đủ hạn: tiền cố vấn đủ 7 ngày, không có report mở, và tiền gói luyện công ty đủ 3 ngày (giống job `earningsClearanceJob`) |
| GET | `/api/admin/users/:id/impact` | Admin; số dư, nghĩa vụ, `canClose`, `blockers`; `asStudent.activeLearningPaths` (lộ trình `active` / `pending_payment`, A-01) |
| GET | `/api/auth/me/closure-impact` | Chủ tài khoản; xem trước tác động đóng |
| POST | `/api/admin/users/:id/close` | Admin; `{confirmUserId, reason}`; 409 nếu còn ràng buộc |
| DELETE | `/api/auth/me` | Đổi sang đóng mềm qua cùng cổng kiểm tra; giữ chứng từ |
| POST | `/api/admin/mentors/:id/payouts` | Admin; `{amount, reason}`, dùng tài khoản ngân hàng mentor đã lưu |
| GET | `/api/admin/payments/held?page=` | Admin; tiền nhận lúc người trả bị khóa; mỗi dòng có `receivedAmount` (số thật trên biên nhận SePay) và `groupSize` (số khoản cùng lần chuyển) |
| PATCH | `/api/admin/payments/:id/refund-held` | Admin; `{amount, transferRef, reason}`; hoàn cả lần chuyển (mọi khoản cùng biên nhận SePay) trong một bước, `amount` phải bằng `receivedAmount`; `refundAmount` chia theo tỷ lệ, tổng đúng số đã hoàn; trả `payments`, `refundedAmount` |

Các route payout approve/reject/mark-paid giữ URL hiện tại; `mark-paid` bắt buộc `transferRef`, reject cần lý do. Giữ số dư bằng cập nhật có điều kiện và transaction khi DB hỗ trợ. `GET /api/mentor/finance` thêm `clearingBalance`, `holdDays` (bằng `EARNINGS_HOLD_DAYS`, hiện 7). Lịch sử đọc theo sổ ví (`services/mentorFinanceHistory.js`): mỗi dòng `income` có `source` (`booking` | `learning_path` | `course`), `grossAmount`, `platformFee`, `platformFeeRate`, `adjustment`, `amount` (= `earningsNetAmount` đã ghi vào ví), `credited`, `earningsStatus` (`holding` | `hold_overdue` | `available` | `not_credited`), `creditedAt`, `clearAt`, `clearedAt`, `refunded`, `counterpartyName` / `courseTitle`; dòng `withdraw` thêm `bankName`, `accountMasked`. `incomeBreakdown` chỉ cộng khoản đã ghi vào ví; `totalEarned` là số trong ví; `reconciliation` {`ledgerTotalEarned`, `creditedTotal`, `notCreditedTotal`, `notCreditedCount`, `difference`}. Job clearance chạy mỗi giờ. Xem [hướng dẫn vận hành](docs/FINANCE_OPERATIONS_PORT.md).
