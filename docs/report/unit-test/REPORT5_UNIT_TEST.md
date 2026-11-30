# Dữ liệu điền Report5_Unit_Test.xls — ProInterview

> Lập ngày 27/11/2026 từ source code nhánh `chore/cleanup-repo-junk` (HEAD `b2153ca`, trên `main` `d07832e`).
> Mọi kết quả dưới đây là **kết quả chạy thật** ngày 27/11/2026, gồm 2 lần chạy: **lần 1** trên code gốc (90 Passed, 4 Failed), **lần 2** sau khi sửa 4 defect trên nhánh `fix/auth-password-validation` (94 Passed). Cột "Kết quả" ghi `lần 1 → lần 2` ở các case từng Failed. File test:
> `docs/report/unit-test/report5.unit.test.mjs` (94 test case). Chạy lại:
>
> ```bash
> node --test --test-concurrency=1 --test-reporter=spec docs/report/unit-test/report5.unit.test.mjs
> ```

---

## PHẦN A – THÔNG TIN CHUNG

### 1. Dự án

| Mục | Nội dung |
|:--|:--|
| Tên dự án | ProInterview |
| Mã dự án | GFA26SE160 (capstone FA26) |
| Mô tả | Nền tảng luyện phỏng vấn xin việc ứng dụng AI: ứng viên phân tích CV/JD, phỏng vấn thử với avatar AI và nhận đánh giá theo bộ năng lực SHRM/DDI. Ứng viên đặt lịch mentor, mua khóa học, mua lộ trình học nhiều buổi; doanh nghiệp đăng câu hỏi, rubric và tin tuyển dụng. Thanh toán bằng chuyển khoản ngân hàng, đối soát tự động qua webhook SePay. |

### 2. Công nghệ

| Tầng | Công nghệ |
|:--|:--|
| Ngôn ngữ | JavaScript (ESM) cho backend/frontend; Python cho service so khớp CV/JD |
| Backend | Node.js 22, Express 5.2, Mongoose 9.4, JWT (`jsonwebtoken` 9), `bcrypt` 6 |
| Frontend | React 18.3.1, Vite 6.3.5, Tailwind CSS v4, shadcn/ui, React Router 7 |
| Service AI CV/JD | Python FastAPI + Uvicorn |
| Database | MongoDB (production: CHƯA RÕ version trên cloud; test: MongoDB 8.2.6 qua `mongodb-memory-server` 11) |
| Framework unit test | **`node:test`** (test runner có sẵn của Node 22) + `node:assert/strict` cho backend và frontend; **Jest 30** cho DTO (`__tests__`); **Python `unittest`** cho `cv_jd_matching/` |

### 3. Thành viên nhóm

Theo `docs/plan/TASKS.md` (mục "Nhóm làm việc") và `git log`:

| Thành viên | Tài khoản git | Phạm vi trong dự án |
|:--|:--|:--|
| Janet (Nguyễn Mai Tường Vy) | `Vynmt198` | Toàn bộ phần AI; review BE của Trầm; merge PR |
| Trầm (Trinh Bich Tram) | `tramtb` | Learning Path, Job Post, Ứng tuyển, thanh toán; tác giả code của cả 8 function trong Phần B (theo `git log -L`) |
| Văn | `phanvietvan` | Company, Profile, CV (cặp với Nhi) |
| Nhi | `YenNhi206` | Giao diện, Company, Profile, CV, giao diện job và ứng tuyển |

Phân công **viết test / chạy test** cho bộ unit test này: **CHƯA RÕ** (repo không ghi). Gợi ý điền theo phạm vi: F1–F2 (Auth) và F6–F8 (thanh toán): Trầm viết code, Janet review/test chéo theo quy ước "Trầm và Janet review chéo nhau". Nhóm tự xác nhận trước khi điền.

### 4. Môi trường test (máy đã chạy test ngày 27/11/2026)

| Mục | Giá trị |
|:--|:--|
| Hệ điều hành | Windows 11 Home Single Language 10.0.22631 |
| Runtime | Node.js v22.15.0; Python 3.13.3 |
| Database | MongoDB 8.2.6 in-memory (`mongodb-memory-server` 11.1, binary `mongod-x64-win32-8.2.6.exe`); không cần MongoDB thật |
| Trình duyệt | Không dùng (unit test chạy ở tầng service); CHƯA RÕ trình duyệt nhóm dùng cho system test |
| IDE | Visual Studio Code |

### 5. Module trong bản release

Theo router mount trong `backend/src/app.js` và `frontend/src/app/routes.js`:

1. Tài khoản & xác thực (đăng ký, đăng nhập email/Google, refresh token, khóa tài khoản)
2. Phân tích CV/JD (proxy sang service Python), kho CV, hồ sơ ứng viên
3. Phỏng vấn AI với avatar (3 câu baseline + 2 follow-up gói Pro), đánh giá theo năng lực SHRM/DDI
4. Mentor & đặt lịch (booking, yêu cầu mentor, buổi đánh giá 0đ, phòng họp Jitsi/JaaS)
5. Lộ trình học (Learning Path): đề xuất, thanh toán, chia tiền theo buổi, học lại, hủy/hoàn tiền
6. Khóa học, giỏ hàng, coupon, gói Free/Pro/Elite
7. Thanh toán chuyển khoản + đối soát SePay, ví và rút tiền mentor
8. Doanh nghiệp: câu hỏi công ty, rubric, tin tuyển dụng, ứng tuyển
9. Kiểm duyệt (Platform Moderator): hàng đợi HITL, duyệt câu hỏi/rubric/khóa học, đề xuất cải tiến AI
10. Quản trị (Admin): người dùng, tài chính, phân tích, audit log

### 6. Version và mốc thay đổi

`package.json` của backend ghi `"version": "1.0.0"` và không đổi theo bản phát hành. Repo chỉ có một git tag là `review-2`. Các mốc dưới đây lấy từ `git log` và tài liệu; cột Version (trừ `review-2`) là **CHƯA RÕ**, nhóm tự đặt tên.

| Ngày | Version | Nội dung |
|:--|:--|:--|
| 10/04/2026 | CHƯA RÕ (khởi tạo) | Initial commit, monorepo frontend + backend |
| 21/06/2026 | CHƯA RÕ (V5) | Chốt kiến trúc vận hành V5: trial 3 câu baseline, chỉ chuyển khoản + SePay, Redis bắt buộc ở production |
| 25/06/2026 | CHƯA RÕ | Merge sprint 1 V5 (PR #106–#114) |
| 20/09/2026 | CHƯA RÕ | Giỏ hàng + tài chính admin (PR #179) |
| 09/11/2026 | `review-2` (git tag) | Bản nộp Review 2 |
| 23/11/2026 | CHƯA RÕ | Đơn đăng ký capstone V3 (PR #245) |
| 25/11/2026 | CHƯA RÕ | Lớp provider avatar ElevenLabs AI-15 (PR #301); áp dụng UI style guide (PR #303) |

---

## PHẦN B – DANH SÁCH FUNCTION ĐƯỢC UNIT TEST

| No | Requirement Name | Class Name (module) | Function Name | File path | Description | Pre-Condition | LOC |
|:--|:--|:--|:--|:--|:--|:--|:--|
| 1 | Đăng ký tài khoản | `authService` | `async registerUser(body)` | `backend/src/services/authService.js` (dòng 441–519) | Kiểm tra họ tên/email/mật khẩu, chặn tự đăng ký mentor, cho đăng ký admin khi có mã mời, hash mật khẩu, tạo User và gửi email xác thực | Đã kết nối MongoDB; có `JWT_SECRET` | 79 |
| 2 | Đăng nhập | `authService` | `async loginUser(body, req)` | `backend/src/services/authService.js` (dòng 579–644) | Xác thực email + mật khẩu, đếm số lần sai, khóa 15 phút sau 5 lần sai, tạo access JWT + refresh session | Đã kết nối MongoDB; có `JWT_SECRET`; user đã tồn tại | 66 |
| 3 | Chia tiền lộ trình theo buổi | `learningPathMoney` | `splitLearningPathShares(totalAmount, sessionCount)` | `backend/src/utils/learningPathMoney.js` (dòng 29–38) | Chia tổng tiền T cho n buổi, buổi cuối nhận phần dư, tổng luôn bằng T | Không (hàm thuần) | 10 |
| 4 | Hoàn tiền khi hủy lộ trình | `learningPathMoney` | `computeLearningPathRefund(totalAmount, sessions)` | `backend/src/utils/learningPathMoney.js` (dòng 79–89) | Tiền hoàn = T trừ tổng tiền các buổi gốc đã `done` | Không (hàm thuần) | 11 |
| 5 | Giới hạn buổi đánh giá 0đ | `assessmentLimits` | `checkAssessmentLimit(bookings, now)` | `backend/src/utils/assessmentLimits.js` (dòng 35–52, kèm `countsTowardAssessmentLimit` dòng 22–27) | Tối đa 1 buổi đang mở và 2 buổi trong 30 ngày | Không (hàm thuần) | 18 (+6) |
| 6 | Tính giá gói Pro/Elite | `planCatalog` | `resolveSubscriptionAmount(planKey, billing)` | `backend/src/constants/planCatalog.js` (dòng 24–31) | Trả số tiền chuyển khoản theo gói và chu kỳ tháng/năm | Không (hàm thuần) | 8 |
| 7 | Đối soát chuyển khoản SePay | `orderRef` | `parsePiOrderFromText(...texts)` | `backend/src/utils/orderRef.js` (dòng 25–32) | Trích mã đơn `PI` + 5–12 chữ số từ nội dung chuyển khoản | Không (hàm thuần) | 8 |
| 8 | Thu nhập mentor từ booking | `mentorEarningsService` | `mentorNetFromBooking(booking)` | `backend/src/services/mentorEarningsService.js` (dòng 20–24) | Tiền mentor nhận = tổng tiền − phí nền tảng, không âm | Không (hàm thuần) | 5 |

Ghi chú: backend viết theo module ES (hàm export), không có class. Cột "Class Name" ghi tên module.

---

## PHẦN C – CHI TIẾT TỪNG FUNCTION

Ngày chạy mọi case: **27/11/2026**. Loại: **N** Normal · **B** Boundary · **A** Abnormal.

---

### Function 1: `registerUser`

**1. Chữ ký:** `async function registerUser(body: { name?: string, email?: string, password?: string, role?: string, adminInviteCode?: string } | null): Promise<{ ok: true, verifyToken: string } | { ok: false, status: number, error: string }>`

```js
export async function registerUser(body) {
  const { name, email, password, role, adminInviteCode } = body ?? {};
  const trimmedName = typeof name === "string" ? name.trim() : "";
  const trimmedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!trimmedName || !trimmedEmail || !password) {
    return { ok: false, status: 400, error: "Vui lòng nhập đủ họ tên, email và mật khẩu." };
  }
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {   // MIN_PASSWORD = 6
    return { ok: false, status: 400, error: `Mật khẩu cần ít nhất ${MIN_PASSWORD} ký tự.` };
  }
  const adminSecret = typeof process.env.ADMIN_INVITE_CODE === "string" ? process.env.ADMIN_INVITE_CODE.trim() : "";
  const invite = typeof adminInviteCode === "string" ? adminInviteCode.trim() : "";
  let userRole = "customer";
  if (role === "mentor") {
    return { ok: false, status: 403, error: "Không đăng ký trực tiếp với vai trò mentor. Đăng ký tài khoản thường; quản trị viên sẽ cấp quyền mentor (PATCH /api/users/:id/role)." };
  }
  if (role === "admin") {
    if (!adminSecret) return { ok: false, status: 503, error: "Đăng ký admin chưa bật trên server (thiếu ADMIN_INVITE_CODE trong .env)." };
    if (invite !== adminSecret) return { ok: false, status: 403, error: "Mã mời quản trị không đúng." };
    userRole = "admin";
  }
  const exists = await User.findOne({ email: trimmedEmail }).lean();
  if (exists) return { ok: false, status: 409, error: "Email này đã được đăng ký. Vui lòng đăng nhập." };
  try {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);            // SALT_ROUNDS = 10
    const verifyToken = crypto.randomBytes(32).toString("hex");
    /* ... tạo User (isEmailVerified: false, emailVerificationTokenHash, hạn 3 ngày) ... */
    await emailService.sendVerificationEmail(trimmedEmail, trimmedName, verifyUrl);
    return { ok: true, verifyToken: verifyToken };
  } catch (err) {
    if (err.code === 11000) return { ok: false, status: 409, error: "Email này đã được đăng ký. Vui lòng đăng nhập." };
    throw err;
  }
}
```

**2. Test requirement:** Chỉ tạo tài khoản khi đủ họ tên, email, mật khẩu ≥ 6 ký tự và email chưa dùng; không cho tự đăng ký role mentor, chỉ cho admin khi đúng mã mời; mật khẩu được lưu dạng hash.

**3. Precondition:** Kết nối MongoDB; collection `users` có unique index trên `email`; `JWT_SECRET` đã đặt. Không cần SMTP (thiếu `MAIL_USER`/`MAIL_PASS` thì gửi mail lỗi nhưng hàm vẫn trả `ok: true`).

**4. Tham số:**

| Tham số | Ràng buộc | Normal | Boundary | Abnormal |
|:--|:--|:--|:--|:--|
| `name` | chuỗi, sau trim không rỗng | `"Nguyễn Văn A"` | `"B"` (1 ký tự) | `"   "`, thiếu, `body = null` |
| `email` | chuỗi, sau trim không rỗng, chưa tồn tại (so sánh chữ thường) | `"a@test.com"` | `"  New@Mail.COM "` | trùng `"G@test.com"`, `"not-an-email"` |
| `password` | kiểu string, độ dài ≥ 6 | `"Dev123456"` | `"abc123"` (6), `"abc12"` (5) | `12345678` (number), thiếu |
| `role` | bỏ trống / `"admin"`; `"mentor"` bị cấm | không truyền | — | `"mentor"`, `"admin"` khi server chưa bật |
| `adminInviteCode` | khớp `ADMIN_INVITE_CODE` sau trim | `" SECRET-1 "` | — | `"x"` |

**5. Đầu ra:**
- Return: `{ ok: true, verifyToken }` (64 ký tự hex) hoặc `{ ok: false, status: 400 | 403 | 409 | 503, error }`.
- Exception: lỗi DB khác lỗi trùng khóa (`err.code !== 11000`) được ném lại (`MongoServerError`); lỗi `bcrypt.hash`.
- Message: `"Vui lòng nhập đủ họ tên, email và mật khẩu."`, `"Mật khẩu cần ít nhất 6 ký tự."`, `"Không đăng ký trực tiếp với vai trò mentor. …"`, `"Đăng ký admin chưa bật trên server (thiếu ADMIN_INVITE_CODE trong .env)."`, `"Mã mời quản trị không đúng."`, `"Email này đã được đăng ký. Vui lòng đăng nhập."`. Log khi không gửi được mail: `[emailService] sendVerificationEmail error: …`.

**6. Test case:**

| UTCID | Precondition | Input | Kết quả mong đợi | Loại | Kết quả | Ngày chạy | Defect ID |
|:--|:--|:--|:--|:--|:--|:--|:--|
| REG-01 | DB rỗng | name `"Nguyễn Văn A"`, email `"a@test.com"`, password `"Dev123456"` | `ok: true`, `verifyToken` 64 hex; user role `customer`, `isEmailVerified=false`, `passwordHash ≠ password` | N | Passed | 27/11/2026 | |
| REG-02 | DB rỗng | email `"  New@Mail.COM "` | `ok: true`, lưu email `"new@mail.com"` | B | Passed | 27/11/2026 | |
| REG-03 | DB rỗng | password `"abc123"` (6 ký tự) | `ok: true` | B | Passed | 27/11/2026 | |
| REG-04 | DB rỗng | password `"abc12"` (5 ký tự) | 400, `"Mật khẩu cần ít nhất 6 ký tự."` | B | Passed | 27/11/2026 | |
| REG-05 | DB rỗng | name `"   "` | 400, `"Vui lòng nhập đủ họ tên, email và mật khẩu."` | A | Passed | 27/11/2026 | |
| REG-06 | DB rỗng | `body = null` | 400, `"Vui lòng nhập đủ họ tên, email và mật khẩu."` | A | Passed | 27/11/2026 | |
| REG-07 | DB rỗng | password `12345678` (number) | 400, `"Mật khẩu cần ít nhất 6 ký tự."` | A | Passed | 27/11/2026 | |
| REG-08 | Đã có `g@test.com` | email `"G@test.com"` | 409, `"Email này đã được đăng ký. Vui lòng đăng nhập."` | A | Passed | 27/11/2026 | |
| REG-09 | DB rỗng | role `"mentor"` | 403, `"Không đăng ký trực tiếp với vai trò mentor. …"` | A | Passed | 27/11/2026 | |
| REG-10 | Không có `ADMIN_INVITE_CODE` | role `"admin"` | 503, `"Đăng ký admin chưa bật trên server (thiếu ADMIN_INVITE_CODE trong .env)."` | A | Passed | 27/11/2026 | |
| REG-11 | `ADMIN_INVITE_CODE=SECRET-1` | role `"admin"`, adminInviteCode `"x"` | 403, `"Mã mời quản trị không đúng."` | A | Passed | 27/11/2026 | |
| REG-12 | `ADMIN_INVITE_CODE=SECRET-1` | role `"admin"`, adminInviteCode `" SECRET-1 "` | `ok: true`, user role `admin` | N | Passed | 27/11/2026 | |
| REG-13 | DB rỗng | email `"not-an-email"` | 400, email không hợp lệ | A | **Failed → Passed** | 27/11/2026 | DF-01 |

**7. Defect:**
- **DF-01** — `registerUser` không kiểm tra định dạng email; schema `User.email` cũng không có `match`. Thực tế trả `ok: true` và tạo tài khoản `not-an-email`. Gọi thẳng API (Postman) là tạo được tài khoản rác, không nhận được email xác thực.
  **Đã sửa:** `registerUser` kiểm email bằng `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`, sai thì trả 400 `"Email không đúng định dạng."`.

---

### Function 2: `loginUser`

**1. Chữ ký:** `async function loginUser(body: { email?: string, password?: string } | undefined, req: express.Request): Promise<{ ok: true, token: string, refreshToken: string, expiresIn: number, user: object } | { ok: false, status: number, error: string }>`

```js
export async function loginUser(body, req) {
  const { email, password } = body ?? {};
  const trimmedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const plain = typeof password === "string" ? password.trim() : String(password ?? "").trim();
  if (!trimmedEmail || !plain) return { ok: false, status: 400, error: "Vui lòng nhập email và mật khẩu." };
  const user = await User.findOne({ email: trimmedEmail }).select("+passwordHash +googleSub +authSessions");
  if (!user) return { ok: false, status: 401, error: "Email hoặc mật khẩu không đúng." };
  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    return { ok: false, status: 429, error: "Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau ít phút." };
  }
  if (user.isActive === false) return { ok: false, status: 403, error: "Tài khoản đã bị khóa. Liên hệ quản trị viên." };
  if (!user.passwordHash) {
    return { ok: false, status: 401, error: "Tài khoản chưa có mật khẩu đăng nhập. Hãy đăng nhập Google hoặc đặt mật khẩu trong Cài đặt → Bảo mật." };
  }
  const passwordOk = await bcrypt.compare(plain, user.passwordHash);
  if (!passwordOk) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {                        // 5
      user.lockUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);       // 15 phút
    }
    await user.save();
    return { ok: false, status: 401, error: "Email hoặc mật khẩu không đúng." };
  }
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  /* ... lastLoginAt, lastSeenAt, pushNewSession(user, req) ... */
  await user.save();
  const access = issueAccessToken(user);
  if (!access.ok) return access;
  return { ok: true, token: access.token, refreshToken, expiresIn: accessExpiresInSeconds(access.token), user: access.user };
}
```

**2. Test requirement:** Chỉ cấp token khi email và mật khẩu đúng, tài khoản đang hoạt động và không bị khóa; sai 5 lần liên tiếp thì khóa 15 phút; đăng nhập đúng thì reset bộ đếm.

**3. Precondition:** Kết nối MongoDB; `JWT_SECRET` đã đặt; user `login@test.com` / `Dev123456` đã đăng ký bằng `registerUser`; `req` có `headers["user-agent"]` và `ip`.

**4. Tham số:**

| Tham số | Ràng buộc | Normal | Boundary | Abnormal |
|:--|:--|:--|:--|:--|
| `email` | chuỗi, so khớp sau trim + chữ thường | `"login@test.com"` | `"  LOGIN@Test.com "` | `""`, không tồn tại, object `{ $ne: null }` |
| `password` | không rỗng sau trim | `"Dev123456"` | sai 4 lần rồi đúng; sai 5 lần; 73 ký tự | `"wrong"`, `" Dev123456 "` |
| `req` | object Express | `{ headers: { "user-agent": "unit-test" }, ip: "127.0.0.1" }` | — | — |
| trạng thái user | `isActive`, `lockUntil`, `passwordHash` | hoạt động | `lockUntil` vừa hết hạn | `isActive=false`, tài khoản Google không có mật khẩu |

**5. Đầu ra:**
- Return: `{ ok: true, token, refreshToken ("<sessionId>:<secret>"), expiresIn (900 giây), user }` hoặc `{ ok: false, status: 400 | 401 | 403 | 429 | 503, error }`.
- Exception: lỗi DB khi `findOne` / `save` được ném ra (không bắt trong hàm).
- Message: `"Vui lòng nhập email và mật khẩu."`, `"Email hoặc mật khẩu không đúng."`, `"Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau ít phút."`, `"Tài khoản đã bị khóa. Liên hệ quản trị viên."`, `"Tài khoản chưa có mật khẩu đăng nhập. Hãy đăng nhập Google hoặc đặt mật khẩu trong Cài đặt → Bảo mật."`, 503 `"Server chưa cấu hình JWT_SECRET trong backend .env. …"`.

**6. Test case:**

| UTCID | Precondition | Input | Kết quả mong đợi | Loại | Kết quả | Ngày chạy | Defect ID |
|:--|:--|:--|:--|:--|:--|:--|:--|
| LOG-01 | User `login@test.com` tồn tại | email `"login@test.com"`, password `"Dev123456"` | `ok: true`, có `token`, `refreshToken` chứa `:`, `expiresIn = 900` | N | Passed | 27/11/2026 | |
| LOG-02 | như trên | email `"  LOGIN@Test.com "` | `ok: true` | B | Passed | 27/11/2026 | |
| LOG-03 | như trên | password `"wrong"` | 401 `"Email hoặc mật khẩu không đúng."`, `failedLoginAttempts = 1` | A | Passed | 27/11/2026 | |
| LOG-04 | như trên | email `"none@test.com"` | 401 `"Email hoặc mật khẩu không đúng."` | A | Passed | 27/11/2026 | |
| LOG-05 | như trên | email `""` | 400 `"Vui lòng nhập email và mật khẩu."` | B | Passed | 27/11/2026 | |
| LOG-06 | như trên | `body = undefined` | 400 | A | Passed | 27/11/2026 | |
| LOG-07 | như trên | email `{ $ne: null }` (NoSQL injection) | 400, không truy vấn DB bằng object | A | Passed | 27/11/2026 | |
| LOG-08 | như trên | sai 4 lần, lần 5 đúng | `ok: true`, `failedLoginAttempts` về 0 | B | Passed | 27/11/2026 | |
| LOG-09 | như trên | sai 5 lần, lần 6 đúng | 429 `"Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau ít phút."` | B | Passed | 27/11/2026 | |
| LOG-10 | `lockUntil` = 1 giây trước, `failedLoginAttempts = 5` | password đúng | `ok: true` | B | Passed | 27/11/2026 | |
| LOG-11 | `isActive = false` | password đúng | 403 `"Tài khoản đã bị khóa. Liên hệ quản trị viên."` | A | Passed | 27/11/2026 | |
| LOG-12 | User Google, không có `passwordHash` | email `"google@test.com"` | 401 `"Tài khoản chưa có mật khẩu đăng nhập. …"` | A | Passed | 27/11/2026 | |
| LOG-13 | Đăng ký với password `" Dev123456 "` | password `" Dev123456 "` (nhập y hệt) | `ok: true` | A | **Failed → Passed** | 27/11/2026 | DF-02 |
| LOG-14 | Đăng ký với password 72×`a` + `X` | password 72×`a` + `Y` | 401 | B | **Failed → Passed** | 27/11/2026 | DF-03 |

**7. Defect:**
- **DF-02** — `registerUser` hash mật khẩu nguyên văn (giữ khoảng trắng đầu/cuối), còn `loginUser` gọi `password.trim()` trước khi so sánh. Người đăng ký bằng mật khẩu có khoảng trắng đầu/cuối không bao giờ đăng nhập được, dù nhập đúng (thực tế trả 401). Sửa: hai hàm phải xử lý giống nhau (cùng trim hoặc cùng không trim), và kiểm lại `resetPasswordWithToken`, `patchMeUser`.
  **Đã sửa:** `registerUser` trim mật khẩu giống `loginUser`, `resetPasswordWithToken`, `patchMeUser`. Khi rà soát còn thấy luồng nhận lời mời công ty (`acceptCompanyInvite` trong `services/companyService.js`) dính cùng lỗi, đã sửa luôn. Quy tắc gom vào `backend/src/utils/passwordRules.js`. Tài khoản cũ đã đăng ký bằng mật khẩu có khoảng trắng vẫn cần dùng "Quên mật khẩu" để đặt lại.
- **DF-03** — bcrypt chỉ dùng 72 byte đầu của mật khẩu và không có giới hạn độ dài tối đa. Mật khẩu 73 ký tự sai ký tự cuối vẫn đăng nhập được (thực tế `ok: true`). Sửa: đặt độ dài tối đa (ví dụ 72 byte) ở `registerUser` / đổi mật khẩu.
  **Đã sửa:** mọi luồng đặt mật khẩu (đăng ký, đặt lại, đổi, nhận lời mời công ty) từ chối mật khẩu quá 72 byte UTF-8, trả 400 `"Mật khẩu dài tối đa 72 byte (khoảng 72 ký tự không dấu)."`. Case LOG-14 lần 2 kiểm thêm: đăng ký 73 ký tự bị 400.

---

### Function 3: `splitLearningPathShares`

**1. Chữ ký:** `function splitLearningPathShares(totalAmount: number /* VND nguyên ≥ 0 */, sessionCount: number /* nguyên ≥ 1 */): number[]` — ném `RangeError`.

```js
function assertVnd(value, name) {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} phải là số nguyên VND không âm (nhận ${value}).`);
  }
}
export function splitLearningPathShares(totalAmount, sessionCount) {
  assertVnd(totalAmount, "totalAmount");
  if (!Number.isInteger(sessionCount) || sessionCount < 1) {
    throw new RangeError(`Số buổi phải là số nguyên ≥ 1 (nhận ${sessionCount}).`);
  }
  const base = Math.floor(totalAmount / sessionCount);
  const shares = Array(sessionCount).fill(base);
  shares[sessionCount - 1] = totalAmount - base * (sessionCount - 1);
  return shares;
}
```

**2. Test requirement:** Mảng trả về có đúng n phần tử, n−1 buổi đầu bằng `floor(T/n)`, buổi cuối nhận phần dư, tổng luôn bằng T; dữ liệu sai bị từ chối bằng `RangeError`.

**3. Precondition:** Không (hàm thuần, không đụng DB).

**4. Tham số:**

| Tham số | Ràng buộc | Normal | Boundary | Abnormal |
|:--|:--|:--|:--|:--|
| `totalAmount` | số nguyên ≥ 0 | 1.000.000; 900.000 | 0; 2 (< n); `Number.MAX_SAFE_INTEGER` | −1; 1000.5; `"1000000"`; `null` |
| `sessionCount` | số nguyên ≥ 1 | 3 | 1 | 0; 2.5 |

**5. Đầu ra:**
- Return: `number[]` độ dài `sessionCount`.
- Exception: `RangeError`.
- Message: `"totalAmount phải là số nguyên VND không âm (nhận <giá trị>)."`, `"Số buổi phải là số nguyên ≥ 1 (nhận <giá trị>)."`.

**6. Test case:**

| UTCID | Precondition | Input (totalAmount, sessionCount) | Kết quả mong đợi | Loại | Kết quả | Ngày chạy | Defect ID |
|:--|:--|:--|:--|:--|:--|:--|:--|
| SPL-01 | — | 1.000.000, 3 | `[333333, 333333, 333334]` | N | Passed | 27/11/2026 | |
| SPL-02 | — | 900.000, 3 | `[300000, 300000, 300000]` | N | Passed | 27/11/2026 | |
| SPL-03 | — | 0, 3 | `[0, 0, 0]` | B | Passed | 27/11/2026 | |
| SPL-04 | — | 1.000.000, 1 | `[1000000]` | B | Passed | 27/11/2026 | |
| SPL-05 | — | 2, 3 | `[0, 0, 2]` | B | Passed | 27/11/2026 | |
| SPL-06 | — | `MAX_SAFE_INTEGER`, 7 | tổng các phần = `MAX_SAFE_INTEGER` | B | Passed | 27/11/2026 | |
| SPL-07 | — | −1, 3 | `RangeError` `"totalAmount phải là số nguyên VND không âm (nhận -1)."` | A | Passed | 27/11/2026 | |
| SPL-08 | — | 1000.5, 2 | `RangeError` | A | Passed | 27/11/2026 | |
| SPL-09 | — | 1.000.000, 0 | `RangeError` `"Số buổi phải là số nguyên ≥ 1 (nhận 0)."` | A | Passed | 27/11/2026 | |
| SPL-10 | — | `"1000000"`, 3 | `RangeError` | A | Passed | 27/11/2026 | |
| SPL-11 | — | `null`, 3 | `RangeError` | A | Passed | 27/11/2026 | |
| SPL-12 | — | 1000, 2.5 | `RangeError` | A | Passed | 27/11/2026 | |

**7. Defect:** không có.

---

### Function 4: `computeLearningPathRefund`

**1. Chữ ký:** `function computeLearningPathRefund(totalAmount: number, sessions: { attempt?: number, status: string, shareAmount: number }[] | null): { refundAmount: number, consumedAmount: number }` — ném `RangeError`.

```js
export function computeLearningPathRefund(totalAmount, sessions) {
  assertVnd(totalAmount, "totalAmount");
  const consumedAmount = (sessions || [])
    .filter((s) => (s.attempt ?? 1) === 1 && s.status === "done")
    .reduce((sum, s) => {
      assertVnd(s.shareAmount, "shareAmount");
      return sum + s.shareAmount;
    }, 0);
  const consumed = Math.min(consumedAmount, totalAmount);
  return { refundAmount: totalAmount - consumed, consumedAmount: consumed };
}
```

**2. Test requirement:** Khi hủy lộ trình, ứng viên được hoàn T trừ tiền các buổi gốc (attempt 1) đã `done`; buổi học lại và buổi bổ sung không trừ vào T; tiền hoàn không bao giờ âm.

**3. Precondition:** Không (hàm thuần). Trong hệ thống, `sessions` lấy từ `LearningPathSession` của lộ trình.

**4. Tham số:**

| Tham số | Ràng buộc | Normal | Boundary | Abnormal |
|:--|:--|:--|:--|:--|
| `totalAmount` | số nguyên ≥ 0 | 1.000.000 | — | −1 |
| `sessions` | mảng hoặc null; `shareAmount` nguyên ≥ 0 ở buổi `done` | 1/3 buổi done; có buổi attempt 2, 3 | `[]`; tất cả done; thiếu `attempt` | `null`; `shareAmount = −5`; tổng share > T; `status "DONE"` |

**5. Đầu ra:**
- Return: `{ refundAmount, consumedAmount }`, `refundAmount + consumedAmount = totalAmount`.
- Exception: `RangeError`.
- Message: `"totalAmount phải là số nguyên VND không âm (nhận …)."`, `"shareAmount phải là số nguyên VND không âm (nhận …)."`.

**6. Test case** (T = 1.000.000 trừ khi ghi khác):

| UTCID | Precondition | Input sessions | Kết quả mong đợi | Loại | Kết quả | Ngày chạy | Defect ID |
|:--|:--|:--|:--|:--|:--|:--|:--|
| REF-01 | — | 333.333 done · 333.333 planned · 333.334 planned | `{ refund: 666667, consumed: 333333 }` | N | Passed | 27/11/2026 | |
| REF-02 | — | 500.000 planned · 500.000 booked | `{ refund: 1000000, consumed: 0 }` | N | Passed | 27/11/2026 | |
| REF-03 | — | 500.000 done · 500.000 done | `{ refund: 0, consumed: 1000000 }` | B | Passed | 27/11/2026 | |
| REF-04 | — | `[]` | `{ refund: 1000000, consumed: 0 }` | B | Passed | 27/11/2026 | |
| REF-05 | — | `null` | `{ refund: 1000000, consumed: 0 }` | A | Passed | 27/11/2026 | |
| REF-06 | — | 500.000 done (att 1) · 0 done (att 2) · 200.000 done (att 3) | `{ refund: 500000, consumed: 500000 }` | N | Passed | 27/11/2026 | |
| REF-07 | — | 400.000 done, không có `attempt` | `{ refund: 600000, consumed: 400000 }` | B | Passed | 27/11/2026 | |
| REF-08 | — | 700.000 done · 700.000 done | `{ refund: 0, consumed: 1000000 }` | A | Passed | 27/11/2026 | |
| REF-09 | — | T = −1, `[]` | `RangeError` | A | Passed | 27/11/2026 | |
| REF-10 | — | −5 done | `RangeError` | A | Passed | 27/11/2026 | |
| REF-11 | — | 500.000 `"DONE"` (viết hoa) | `{ refund: 1000000, consumed: 0 }` | A | Passed | 27/11/2026 | |

**7. Defect:** không có.

---

### Function 5: `checkAssessmentLimit`

**1. Chữ ký:** `function checkAssessmentLimit(bookings: { status: string, cancelledBy?: string, createdAt: Date | string }[] | null, now?: Date = new Date()): { ok: true } | { ok: false, reason: "open" | "window", reopensAt?: Date }`

```js
export const ASSESSMENT_OPEN_STATUSES = Object.freeze(["pending", "confirmed", "in_progress", "rescheduled"]);
export const ASSESSMENT_MAX_OPEN = 1;
export const ASSESSMENT_MAX_PER_WINDOW = 2;
export const ASSESSMENT_WINDOW_DAYS = 30;

export function countsTowardAssessmentLimit(booking) {
  const status = String(booking?.status || "");
  if (ASSESSMENT_OPEN_STATUSES.includes(status) || status === "completed") return true;
  if (status === "no_show") return booking?.cancelledBy !== "mentor";
  return false;
}

export function checkAssessmentLimit(bookings, now = new Date()) {
  const rows = Array.isArray(bookings) ? bookings : [];
  const open = rows.filter((b) => ASSESSMENT_OPEN_STATUSES.includes(String(b?.status || "")));
  if (open.length >= ASSESSMENT_MAX_OPEN) return { ok: false, reason: "open" };
  const windowStart = now.getTime() - ASSESSMENT_WINDOW_DAYS * DAY_MS;
  const used = rows
    .filter((b) => countsTowardAssessmentLimit(b))
    .map((b) => new Date(b.createdAt).getTime())
    .filter((t) => Number.isFinite(t) && t > windowStart)
    .sort((a, b) => a - b);
  if (used.length >= ASSESSMENT_MAX_PER_WINDOW) {
    const pivot = used[used.length - ASSESSMENT_MAX_PER_WINDOW];
    return { ok: false, reason: "window", reopensAt: new Date(pivot + ASSESSMENT_WINDOW_DAYS * DAY_MS) };
  }
  return { ok: true };
}
```

**2. Test requirement:** Ứng viên chỉ có tối đa 1 buổi đánh giá 0đ chưa xong và 2 buổi trong 30 ngày; buổi bị hủy hoặc mentor vắng không tính lượt; khi bị chặn phải trả đúng thời điểm mở lại.

**3. Precondition:** Không (hàm thuần). Test cố định `now = 27/11/2026 00:00:00 UTC`.

**4. Tham số:**

| Tham số | Ràng buộc | Normal | Boundary | Abnormal |
|:--|:--|:--|:--|:--|
| `bookings` | mảng booking `sessionType: "assessment"` | `[]`; 1 completed; completed + cancelled; completed + no_show do mentor | buổi đúng 30 ngày trước; 30 ngày trừ 1 ms | `null`; `createdAt = "abc"`; 1 pending; 2–3 completed |
| `now` | `Date` hợp lệ | 27/11/2026 | — | — |

**5. Đầu ra:**
- Return: `{ ok: true }`, `{ ok: false, reason: "open" }`, `{ ok: false, reason: "window", reopensAt: Date }`.
- Exception: không có ném chủ động (nếu `now` không phải `Date` thì `now.getTime` lỗi `TypeError`, không test vì service luôn truyền `Date`).
- Message: không có (service gọi hàm này tự dựng thông báo).

**6. Test case:**

| UTCID | Precondition | Input bookings | Kết quả mong đợi | Loại | Kết quả | Ngày chạy | Defect ID |
|:--|:--|:--|:--|:--|:--|:--|:--|
| ASM-01 | now cố định | `[]` | `{ ok: true }` | N | Passed | 27/11/2026 | |
| ASM-02 | — | pending (1 ngày trước) | `{ ok: false, reason: "open" }` | A | Passed | 27/11/2026 | |
| ASM-03 | — | completed (10 ngày trước) | `{ ok: true }` | N | Passed | 27/11/2026 | |
| ASM-04 | — | completed 10 ngày · completed 20 ngày | `{ ok: false, reason: "window", reopensAt: (now − 20 ngày) + 30 ngày }` | A | Passed | 27/11/2026 | |
| ASM-05 | — | completed 5 ngày · no_show 6 ngày `cancelledBy: "mentor"` | `{ ok: true }` | N | Passed | 27/11/2026 | |
| ASM-06 | — | completed 5 ngày · no_show 6 ngày `cancelledBy: "customer"` | `reason: "window"` | A | Passed | 27/11/2026 | |
| ASM-07 | — | completed 5 ngày · cancelled 6 ngày | `{ ok: true }` | N | Passed | 27/11/2026 | |
| ASM-08 | — | completed đúng 30 ngày trước · completed 1 ngày | `{ ok: true }` (đúng 30 ngày nằm ngoài cửa sổ) | B | Passed | 27/11/2026 | |
| ASM-09 | — | completed 30 ngày trừ 1 ms · completed 1 ngày | `reason: "window"` | B | Passed | 27/11/2026 | |
| ASM-10 | — | `null` | `{ ok: true }` | A | Passed | 27/11/2026 | |
| ASM-11 | — | 2 completed, `createdAt` `"abc"`, `"xyz"` | `{ ok: true }` (bỏ qua ngày không hợp lệ) | A | Passed | 27/11/2026 | |
| ASM-12 | — | completed 25 · 15 · 3 ngày | `{ ok: false, reason: "window", reopensAt: (now − 15 ngày) + 30 ngày }` | B | Passed | 27/11/2026 | |

**7. Defect:** không có.

---

### Function 6: `resolveSubscriptionAmount`

**1. Chữ ký:** `function resolveSubscriptionAmount(planKey: string | null | undefined, billing?: string): number | null`

```js
export function normalizeBillingCycle(raw) {
  return String(raw ?? "monthly").toLowerCase() === "yearly" ? "yearly" : "monthly";
}
export function resolveSubscriptionAmount(planKey, billing) {
  const key = normalizePlanKey(planKey);   // nhận "starter_pro"/"starterPro", "elite_pro"/"elitePro", "free"; trim; còn lại → null
  if (!key || key === "free") return null;
  const catalog = SUBSCRIPTION_PLAN_CATALOG[key];   // starter_pro 99.000, elite_pro 199.000 (VND/tháng)
  if (!catalog) return null;
  const cycle = normalizeBillingCycle(billing);
  return cycle === "yearly" ? catalog.monthlyAmount * 12 : catalog.monthlyAmount;
}
```

**2. Test requirement:** Trả đúng số tiền phải chuyển khoản cho gói Pro (99.000đ/tháng) và Elite (199.000đ/tháng), gói năm = tháng × 12; gói free hoặc gói không tồn tại trả `null` để chặn tạo đơn.

**3. Precondition:** Không (hàm thuần, bảng giá trong `SUBSCRIPTION_PLAN_CATALOG`).

**4. Tham số:**

| Tham số | Ràng buộc | Normal | Boundary | Abnormal |
|:--|:--|:--|:--|:--|
| `planKey` | `starter_pro`, `starterPro`, `elite_pro`, `elitePro` | `"starter_pro"`, `"elite_pro"`, `"starterPro"` | `" elite_pro "` | `"free"`, `"gold"`, `null`, `"ELITE_PRO"` |
| `billing` | `"monthly"` / `"yearly"` (không phân biệt hoa thường); khác → monthly | `"monthly"`, `"yearly"` | `undefined`, `"YEARLY"` | `"weekly"` |

**5. Đầu ra:**
- Return: số nguyên VND, hoặc `null`.
- Exception: không có.
- Message: không có (controller gọi hàm tự trả lỗi khi `null`).

**6. Test case:**

| UTCID | Precondition | Input (planKey, billing) | Kết quả mong đợi | Loại | Kết quả | Ngày chạy | Defect ID |
|:--|:--|:--|:--|:--|:--|:--|:--|
| SUB-01 | — | `"starter_pro"`, `"monthly"` | 99000 | N | Passed | 27/11/2026 | |
| SUB-02 | — | `"elite_pro"`, `"yearly"` | 2388000 | N | Passed | 27/11/2026 | |
| SUB-03 | — | `"starterPro"`, `"YEARLY"` | 1188000 | N | Passed | 27/11/2026 | |
| SUB-04 | — | `"starter_pro"`, `undefined` | 99000 | B | Passed | 27/11/2026 | |
| SUB-05 | — | `"free"`, `"monthly"` | `null` | A | Passed | 27/11/2026 | |
| SUB-06 | — | `"gold"`, `"monthly"` | `null` | A | Passed | 27/11/2026 | |
| SUB-07 | — | `null`, `"monthly"` | `null` | A | Passed | 27/11/2026 | |
| SUB-08 | — | `"elite_pro"`, `"weekly"` | 199000 (quy về monthly) | A | Passed | 27/11/2026 | |
| SUB-09 | — | `" elite_pro "`, `"monthly"` | 199000 | B | Passed | 27/11/2026 | |
| SUB-10 | — | `"ELITE_PRO"`, `"monthly"` | `null` (key phân biệt hoa thường) | A | Passed | 27/11/2026 | |

**7. Defect:** không có.

---

### Function 7: `parsePiOrderFromText`

**1. Chữ ký:** `function parsePiOrderFromText(...texts: unknown[]): string` — trả mã viết hoa hoặc `""`.

```js
export function parsePiOrderFromText(...texts) {
  for (const raw of texts) {
    const s = String(raw ?? "");
    const m = s.match(/\b(PI\d{5,12})\b/i);
    if (m) return m[1].toUpperCase();
  }
  return "";
}
```

**2. Test requirement:** Từ nội dung chuyển khoản SePay gửi về, lấy đúng mã đơn `PI` + 5–12 chữ số đứng riêng (không dính chữ/số khác) để khớp thanh toán; không có mã thì trả chuỗi rỗng.

**3. Precondition:** Không (hàm thuần). Mã đơn mới sinh bằng `generatePiOrderRef()` có dạng `PI` + 12 chữ số.

**4. Tham số:**

| Tham số | Ràng buộc | Normal | Boundary | Abnormal |
|:--|:--|:--|:--|:--|
| `texts` | 0..n giá trị bất kỳ, chuyển sang chuỗi | `"CK PI123456789012 thanh toan"`, `"pi12345678"`, `(null, "code PI555555")` | `"PI12345"` (5 số), `"PI1234"` (4), `"PI1234567890123"` (13) | không tham số; `null, undefined`; `"PI12345ABC"`; `"XPI123456"`; `123456`; 2 mã |

**5. Đầu ra:**
- Return: chuỗi mã viết hoa, hoặc `""`.
- Exception: không có.
- Message: không có.

**6. Test case:**

| UTCID | Precondition | Input | Kết quả mong đợi | Loại | Kết quả | Ngày chạy | Defect ID |
|:--|:--|:--|:--|:--|:--|:--|:--|
| PI-01 | — | `"CK PI123456789012 thanh toan"` | `"PI123456789012"` | N | Passed | 27/11/2026 | |
| PI-02 | — | `"pi12345678"` | `"PI12345678"` | N | Passed | 27/11/2026 | |
| PI-03 | — | `"PI12345"` | `"PI12345"` | B | Passed | 27/11/2026 | |
| PI-04 | — | `"PI1234"` | `""` | B | Passed | 27/11/2026 | |
| PI-05 | — | `"PI1234567890123"` | `""` | B | Passed | 27/11/2026 | |
| PI-06 | — | `null`, `"code PI555555"` | `"PI555555"` | N | Passed | 27/11/2026 | |
| PI-07 | — | (không tham số) | `""` | A | Passed | 27/11/2026 | |
| PI-08 | — | `null`, `undefined` | `""` | A | Passed | 27/11/2026 | |
| PI-09 | — | `"PI12345ABC"` | `""` | A | Passed | 27/11/2026 | |
| PI-10 | — | `"XPI123456"` | `""` | A | Passed | 27/11/2026 | |
| PI-11 | — | `"PI111111-PI222222"` | `"PI111111"` (mã đầu) | N | Passed | 27/11/2026 | |
| PI-12 | — | `123456` (number) | `""` | A | Passed | 27/11/2026 | |

**7. Defect:** không có.

---

### Function 8: `mentorNetFromBooking`

**1. Chữ ký:** `function mentorNetFromBooking(booking: { totalAmount?: number, price?: number, platformFee?: number } | null): number`

```js
export function mentorNetFromBooking(booking) {
  const gross = Math.round(Number(booking?.totalAmount ?? booking?.price ?? 0));
  const platformFee = Math.round(Number(booking?.platformFee || 0));
  return Math.max(0, gross - platformFee);
}
```

**2. Test requirement:** Tiền ghi có ví mentor = tổng tiền booking (hoặc `price` khi thiếu `totalAmount`) trừ phí nền tảng, làm tròn VND và không bao giờ âm.

**3. Precondition:** Không (hàm thuần). Trong hệ thống được gọi bởi `tryCreditMentorForCompletedBooking` khi booking `completed` + `paid`.

**4. Tham số:**

| Tham số | Ràng buộc | Normal | Boundary | Abnormal |
|:--|:--|:--|:--|:--|
| `booking.totalAmount` / `price` | số ≥ 0 | 500.000; chỉ có `price` 300.000 | 0; số lẻ 100.000,6 | `"abc"`; `"250000"` (chuỗi số) |
| `booking.platformFee` | số ≥ 0, ≤ tổng | 100.000; không có | = tổng | > tổng |
| `booking` | object | — | — | `null` |

**5. Đầu ra:**
- Return: số nguyên ≥ 0.
- Exception: không có.
- Message: không có.

**6. Test case:**

| UTCID | Precondition | Input | Kết quả mong đợi | Loại | Kết quả | Ngày chạy | Defect ID |
|:--|:--|:--|:--|:--|:--|:--|:--|
| NET-01 | — | totalAmount 500.000, platformFee 100.000 | 400000 | N | Passed | 27/11/2026 | |
| NET-02 | — | price 300.000, platformFee 60.000 | 240000 | N | Passed | 27/11/2026 | |
| NET-03 | — | totalAmount 300.000 (không phí) | 300000 | N | Passed | 27/11/2026 | |
| NET-04 | — | totalAmount 0, platformFee 0 | 0 | B | Passed | 27/11/2026 | |
| NET-05 | — | totalAmount 200.000, platformFee 200.000 | 0 | B | Passed | 27/11/2026 | |
| NET-06 | — | totalAmount 100.000, platformFee 150.000 | 0 (không âm) | A | Passed | 27/11/2026 | |
| NET-07 | — | totalAmount 100.000,6, platformFee 20.000,4 | 80001 | B | Passed | 27/11/2026 | |
| NET-08 | — | `null` | 0 | A | Passed | 27/11/2026 | |
| NET-09 | — | totalAmount `"250000"`, platformFee `"50000"` | 200000 | A | Passed | 27/11/2026 | |
| NET-10 | — | totalAmount `"abc"`, platformFee 0 | 0 | A | **Failed → Passed** | 27/11/2026 | DF-04 |

**7. Defect:**
- **DF-04** — `totalAmount` không phải số thì `Number("abc")` ra `NaN` và `Math.max(0, NaN)` trả `NaN`, không phải 0. Hàm gọi nó kiểm `net <= 0` (với `NaN` là `false`) nên có thể ghi `NaN` vào ví mentor. Mức độ thấp vì schema Booking lưu `totalAmount` kiểu Number, nhưng nên chặn bằng `Number.isFinite`.
  **Đã sửa:** số tiền không đọc được (`NaN`) thì trả 0.

---

## PHẦN D – TỔNG HỢP

### Số liệu (chạy thật 27/11/2026)

| Function | Tổng | Passed | Failed | Untested | N | A | B |
|:--|--:|--:|--:|--:|--:|--:|--:|
| F1 registerUser | 13 | 12 | 1 | 0 | 2 | 8 | 3 |
| F2 loginUser | 14 | 12 | 2 | 0 | 1 | 7 | 6 |
| F3 splitLearningPathShares | 12 | 12 | 0 | 0 | 2 | 6 | 4 |
| F4 computeLearningPathRefund | 11 | 11 | 0 | 0 | 3 | 5 | 3 |
| F5 checkAssessmentLimit | 12 | 12 | 0 | 0 | 4 | 5 | 3 |
| F6 resolveSubscriptionAmount | 10 | 10 | 0 | 0 | 3 | 5 | 2 |
| F7 parsePiOrderFromText | 12 | 12 | 0 | 0 | 4 | 5 | 3 |
| F8 mentorNetFromBooking | 10 | 9 | 1 | 0 | 3 | 4 | 3 |
| **Tổng** | **94** | **90** | **4** | **0** | **22** | **45** | **27** |

Bảng trên là **lần 1** (code gốc). Output runner lần 1: `tests 94 · pass 90 · fail 4 · duration_ms ≈ 4034`.

**Lần 2** (sau khi sửa, cùng ngày 27/11/2026): `tests 94 · pass 94 · fail 0 · duration_ms ≈ 3266`. Toàn bộ test backend `npm test` cũng xanh: node:test 972/972, Jest 25/25, Python unittest 45/45.

| Lần chạy | Tổng | Passed | Failed | Untested |
|:--|--:|--:|--:|--:|
| Lần 1 – code gốc | 94 | 90 | 4 | 0 |
| Lần 2 – sau khi sửa | 94 | 94 | 0 | 0 |

Ghi chú lần 2: assertion `expiresIn` của LOG-01 được nới thành 899–900 giây. Lý do là `exp` của JWT tính theo giây, có lần đồng hồ sang giây mới giữa lúc ký và lúc tính nên ra 899. Đây là lỗi của bộ test, không phải lỗi code.

Đối chiếu thêm (chạy cùng ngày): test có sẵn của repo cho các module này (`learningPathMoney.test.js`, `orderRef.test.js`, `planCatalog.test.js`, `assessmentLimits.test.js`, `mentorEarningsService.test.js`) pass 26/26; `security.integration.test.js` (login qua HTTP, chống brute-force, NoSQL injection) pass 6/6.

### Danh sách defect

| Defect ID | Function | UTCID | Mức | Mô tả ngắn | Trạng thái |
|:--|:--|:--|:--|:--|:--|
| DF-01 | registerUser | REG-13 | Trung bình | Không kiểm định dạng email, tạo được tài khoản `not-an-email` | Đã sửa, retest Passed |
| DF-02 | registerUser / loginUser | LOG-13 | Cao | Đăng ký giữ khoảng trắng đầu/cuối của mật khẩu, đăng nhập lại trim → không đăng nhập được | Đã sửa, retest Passed |
| DF-03 | registerUser / loginUser | LOG-14 | Thấp | Không giới hạn độ dài mật khẩu; bcrypt chỉ so 72 byte đầu | Đã sửa, retest Passed |
| DF-04 | mentorNetFromBooking | NET-10 | Thấp | `totalAmount` không phải số → trả `NaN` thay vì 0 | Đã sửa, retest Passed |

### Nhận xét

- Module **Auth** có nhiều lỗi nhất (3/4 defect, cùng tập trung ở `registerUser` + `loginUser`), toàn ở phần kiểm dữ liệu vào: định dạng email, khoảng trắng mật khẩu, độ dài tối đa. Luồng chính (đăng ký, đăng nhập, khóa sau 5 lần sai, chặn role mentor/admin, chống NoSQL injection) chạy đúng.
- Các hàm tính tiền và giới hạn (F3–F7) pass hết, kể cả case biên (T < n, đúng 30 ngày, 5/12/13 chữ số).
- Cả 4 defect **đã sửa** ngày 27/11/2026 trên nhánh `fix/auth-password-validation`. Retest lần 2 pass 94/94. Test hồi quy được thêm vào bộ test của repo: `backend/src/integration/authPasswordRules.integration.test.js`, `backend/src/utils/passwordRules.test.js`, `backend/src/services/mentorEarningsService.test.js`.
