# Kịch bản demo ProInterview — 01/12/2026, 10:00

Môi trường: **production** — FE `https://<domain Vercel>` · BE `https://prointerview-backend.onrender.com`.
Dữ liệu: `seed:demo-staging` (QA-05 + CP-16), mật khẩu chung **`Password123!`**. Đã chạy thử trên DB local riêng lúc 9:15: đủ 8 tài khoản, 3 công ty, 3 job, lộ trình, gói luyện, 5 lượt chấm lại.

---

## 0. Chuẩn bị (9:30 → 9:55)

| Giờ | Việc | Kiểm |
|:----|:-----|:-----|
| 9:30 | Chạy seed lên production (lệnh ở mục 6) | Log kết thúc bằng `🎉 Hoàn tất` |
| 9:35 | Đăng nhập thử từng tài khoản ở mục 1, mỗi vai trò **một cửa sổ ẩn danh / một Chrome profile** | Vào đúng trang chủ của vai trò |
| 9:40 | Admin: nâng `candidate.demo@prointerview.vn` lên **Pro** (`/admin/users` → mở user) để có 2 câu follow-up | Badge Pro trên navbar ứng viên |
| 9:45 | Mở sẵn tab theo thứ tự mục 2; zoom trình duyệt 110–125% | |
| 9:50 | Gọi `/api/health` để đánh thức Render (tránh cold start 30–60 s) | `"database":"connected"` |
| 9:50 | Ứng viên: vào `/interview` chạy thử 1 câu rồi thoát (làm nóng cache video avatar) | Avatar nói được |
| 9:55 | Tắt thông báo máy, đóng tab không liên quan, sạc pin, kiểm micro/camera | |

## 1. Tài khoản

| Vai trò (hiển thị) | Email | Dùng ở bước |
|:-------------------|:------|:------------|
| Candidate | `candidate.demo@prointerview.vn` | 1, 3, 4, 5, 6, 7 |
| Company Moderator (FPT) | `hr.fpt@prointerview.vn` | 2, 5, 6 |
| Company Moderator (VNG) | `hr.vng@prointerview.vn` | kiểm cô lập dữ liệu |
| Platform Moderator | `moderator@dev.local` | 2, 7 |
| Mentor | `mentor.tu@prointerview.vn` (cũng có `mentor.minh@…`, `mentor.hang@…`) | 4 |
| Admin | tài khoản admin production hiện có (seed **không** tạo admin) | 0, 5, 8 |

## 2. Dữ liệu seed có sẵn trên màn hình

- 3 công ty: FPT Software, VNG Corporation, Lumen Tech — cả 3 đã đồng ý điều khoản chia sẻ rubric (CO-02), có rubric đã duyệt chung tiêu chí `problem_solving`.
- 3 job `published`: **Senior Frontend Engineer (React/TypeScript)** — FPT, có 2 câu doanh nghiệp đã duyệt, **bật gói luyện 900.000đ / 3 vòng**; **Backend Golang Specialist** — FPT, không có câu doanh nghiệp; **Fullstack Product Engineer (Node.js/React)** — VNG, có câu doanh nghiệp, bật gói luyện.
- Ứng viên: 2 CV trong kho (`CV Frontend React - ATS Standard`, `CV Fullstack Product General`), 1 buổi phỏng vấn AI có câu FPT đã chấm rubric, hồ sơ năng lực đã gộp.
- Lộ trình với mentor Tú (đang `active`): Buổi 1 **đạt** → Buổi 2 **không đạt** → Buổi 2 học lại 0đ **đạt** → Buổi 3 **đã đặt lịch**.
- Gói luyện FPT của ứng viên: đã thanh toán, Vòng 1 (HR) **đạt** có nhận xét, Vòng 2 (kỹ thuật) **đang mở đặt lịch**, Vòng 3 khóa. Công ty FPT đã có số dư clearing của Vòng 1.
- 5 lượt Platform Moderator chấm lại câu `problem_solving` → nguyên liệu cho đề xuất cải tiến AI.

---

## 3. Kịch bản trình bày (~25 phút, 8 bước)

> Mỗi bước: **câu dẫn** (nói) → **thao tác** (làm) → **điểm nhấn** (chỉ vào màn hình). Thiếu thời gian thì bỏ các bước đánh dấu *(tùy chọn)*.

### Mở đầu (1 phút)
**Câu dẫn:** "ProInterview giúp ứng viên luyện phỏng vấn bằng AI, được mentor kèm theo lộ trình, và luyện trực tiếp với doanh nghiệp tuyển dụng. Năm vai trò: Ứng viên, Mentor, Company Moderator, Platform Moderator, Admin. Hôm nay đi theo hành trình một ứng viên ứng tuyển Senior Frontend ở FPT."

### Bước 1 — Admin quản lý công ty & mời Company Moderator (2 phút) — A-02
1. Admin → `/admin/companies` → mở **FPT Software**: trạng thái, Company Moderator, điều khoản CO-02 đã đồng ý.
2. *(tùy chọn)* Bấm mời Company Moderator bằng một email thật của nhóm (mục 5.1) → cho xem email và trang `/company-invite/:token` có điều khoản, nút Hoàn tất khóa khi chưa tick.
- **Điểm nhấn:** chỉ Admin tạo công ty; Company Moderator vào qua lời mời, phải đồng ý điều khoản rubric ẩn danh.

### Bước 2 — Company Moderator: câu hỏi, rubric, job; Platform Moderator duyệt (4 phút) — CM-01, CM-02, PM-01, PM-02, CM-03
1. `hr.fpt` → `/company/questions` → lọc job Senior Frontend: 2 câu **Đang dùng**.
2. **Tải câu theo job**: dán 5 dòng ở mục 5.2 (dòng 5 trùng) → báo tải 4, bỏ 1 trùng; câu ở **Chờ Platform Mod**.
3. `/company/rubrics` → mở rubric Frontend (3 tiêu chí, tổng 100%, 6 mức mô tả).
4. Chuyển cửa sổ `moderator@dev.local` → `/moderator/company-questions` → **duyệt 1 câu, từ chối 1 câu** (lý do ở mục 5.2).
5. Quay lại `hr.fpt` tải lại: câu duyệt thành **Đang dùng**, câu bị từ chối hiện lý do.
6. *(tùy chọn)* Cửa sổ `hr.vng` → `/company/questions`: **không** thấy câu FPT.
- **Điểm nhấn:** hai tầng kiểm duyệt; dữ liệu cô lập giữa các công ty.

### Bước 3 — Ứng viên: kho CV, job, phỏng vấn AI có câu doanh nghiệp (6 phút) — C-02, C-04, C-05, C-03
1. Ứng viên → `/cvs`: 2 CV, 1 mặc định. *(tùy chọn)* "Sửa nội dung" → Lưu → **Tải PDF**.
2. `/cv-analysis/best-fit`: chọn 2 CV, dán JD ở mục 5.3 → xếp hạng CV + khoảng thiếu.
3. `/jobs` → lọc Frontend → mở **Senior Frontend Engineer**: thông tin job, khoảng thiếu năng lực, khối gói luyện 3 vòng.
4. `/interview` → chọn job FPT Frontend → vào phòng. Trả lời câu 1 bằng mẫu ở mục 5.4 (đọc vào micro). **Không cần trả lời hết 5 câu khi demo** — sau 1–2 câu nói "để tiết kiệm thời gian, ta xem một buổi đã hoàn thành".
5. `/dashboard` → mở buổi phỏng vấn **đã chấm** của seed → trang feedback: điểm từng câu theo SHRM/DDI; câu doanh nghiệp có **tên FPT và điểm rubric**; câu baseline thì không.
- **Điểm nhấn:** 3 câu baseline + tối đa 2 câu doanh nghiệp đã duyệt; AI chấm theo rubric doanh nghiệp, có trích dẫn câu trả lời.

### Bước 4 — Mentor & lộ trình học (học lại 0đ) (4 phút) — C-06, M-02, M-03, M-04, C-07
1. Ứng viên → `/mentor-requests` → mở yêu cầu "Cần luyện phỏng vấn Senior Frontend" → mentor Tú đã đề xuất lộ trình.
2. `/learning-paths` → mở lộ trình: timeline Buổi 1 đạt → Buổi 2 **không đạt** (feedback + điểm năng lực) → **Buổi 2 học lại 0đ** → đạt → Buổi 3 đã đặt lịch.
3. Cửa sổ mentor Tú → `/mentor/learning-paths` → mở cùng lộ trình; `/mentor/finance`: buổi gốc nhận phần chia trừ phí, buổi học lại nhận 0.
4. `/profile` (ứng viên) → thẻ năng lực: bấm một năng lực để xem nguồn (phỏng vấn AI + buổi mentor).
- **Điểm nhấn:** không đạt thì học lại miễn phí; tiền chia theo buổi, phí nền tảng tách riêng.

### Bước 5 — Gói luyện phỏng vấn với doanh nghiệp (5 phút) — C-11, CM-05, CM-06, A-06 (mới, GĐ 7)
1. `hr.fpt` → `/company/jobs` → job Senior Frontend → **Quy trình luyện**: 3 vòng, giá 900.000đ, lịch T2–T6 19:00/20:00.
2. Ứng viên → `/company-practices` → mở gói FPT: Vòng 1 **đạt** có nhận xét của HR; Vòng 2 **đặt lịch** → chọn ngày T2–T6 kế tiếp, 19:00 → thành công; Vòng 3 vẫn khóa.
3. `hr.fpt` → `/company/practices` → mở gói → vòng 2 đã có lịch; bấm **tạo link khách** (cho người phỏng vấn không có tài khoản); `/company/practice-finance`: số dư clearing của vòng 1.
4. **Mua gói mới (thanh toán thật):** ứng viên → `/jobs` → job VNG Fullstack → "Mua gói luyện" → chọn CV, tick đồng ý → hiện **QR mã `PI…`**.
5. Admin → `/admin/company-practices` → giao dịch chờ → **Xác nhận tay** → ứng viên tải lại: gói VNG **active**, vòng 1 mở.
- **Điểm nhấn:** vòng mở tuần tự; tiền đi cùng đường ray chuyển khoản + SePay; công ty nhận phần chia sau 3 ngày giữ, rút qua payout.
- ⚠️ Không vào phòng họp thật trừ khi đã kiểm JaaS (mục 4).

### Bước 6 — Ứng tuyển & Company Moderator xử lý đơn (2 phút) — C-05, CM-04
1. Ứng viên → job FPT Frontend → **Ứng tuyển**: thử bấm không tick đồng ý → bị chặn; tick → gửi kèm CV Frontend.
2. `hr.fpt` → `/company/applications` → mở đơn: CV, thẻ năng lực, chỉ số với doanh nghiệp, câu trả lời kèm điểm rubric, kết quả gói luyện → **Shortlist**.
3. Ứng viên → chuông thông báo; `/my-applications` trạng thái mới.
- **Điểm nhấn:** công ty chỉ thấy hồ sơ khi ứng viên đồng ý; rút đơn thì công ty chỉ còn thấy tên.

### Bước 7 — Báo sai điểm, chấm lại, cải tiến AI (3 phút) — C-10, PM-03, PM-04
1. Ứng viên → trang feedback (buổi seed) → **Báo sai** một câu → "Đang chờ kiểm định".
2. `moderator@dev.local` → `/moderator/queue` → nhận item → chấm lại (điểm ở mục 5.5) → ứng viên tải lại thấy điểm moderator.
3. `/moderator/ai-improvements`: đề xuất cải tiến prompt kèm bằng chứng (5 lượt chấm lại) và bảng trước/sau. Nếu trống: nói "job miner chạy mỗi ngày, đề xuất hiện sau lần chạy kế tiếp" và chuyển sang `/moderator/quality`.
- **Điểm nhấn:** vòng dữ liệu human-in-the-loop, không fine-tune; mọi đổi prompt có version và rollback.

### Bước 8 — Admin: doanh thu & kiểm toán (1 phút) — A-04, A-06
1. `/admin/analytics`: doanh thu theo nguồn (booking, khóa, gói Pro, lộ trình, **gói luyện công ty**).
2. `/admin/audit-log`: thao tác của Platform Mod và Company Mod vừa làm.

### Kết (30 giây)
"Một hành trình: ứng viên luyện AI theo câu hỏi thật của doanh nghiệp → được mentor kèm đến khi đạt → luyện trực tiếp với công ty → ứng tuyển với hồ sơ năng lực có bằng chứng. Doanh nghiệp và nền tảng kiểm soát chất lượng ở cả hai đầu."

---

## 4. Dự phòng

| Sự cố | Làm gì |
|:------|:-------|
| Render ngủ, trang trắng / quay lâu | Đã đánh thức 9:50; nếu vẫn chậm, nói trong lúc chờ, không bấm lại nhiều lần |
| Avatar không nói / không có video (ElevenLabs, D-ID lỗi) | Hệ thống tự rơi về **giọng trình duyệt + ảnh tĩnh**; nói "đây là chế độ dự phòng khi nhà cung cấp video lỗi" và đi tiếp |
| Câu doanh nghiệp không hiện trong phòng | Bỏ qua phần live, mở buổi phỏng vấn đã chấm của seed (bước 3.5) |
| Không có câu follow-up | Ứng viên chưa Pro → làm bước 0 lúc 9:40 |
| SePay không tự khớp | Luôn dùng **Admin xác nhận tay** (bước 5.5), không chờ webhook |
| Phòng họp JaaS lỗi / giới hạn 5 phút của meet.jit.si | Không vào phòng; chỉ cho xem link khách và trạng thái vòng |
| Đặt lịch vòng 2 báo trùng | Chọn giờ 20:00 hoặc ngày khác (chống trùng lịch với Buổi 3 lộ trình) |
| Đề xuất cải tiến AI trống | Chuyển `/moderator/quality` |
| Đăng nhập sai bị khóa tạm (`lockUntil`) | Dùng tài khoản dự phòng (`mentor.minh`, `hr.lumen`) |

---

## 5. Dữ liệu nhập tay khi demo

### 5.1 Email mời Company Moderator (bước 1, tùy chọn)
Dùng email thật của thành viên nhóm **chưa có tài khoản** trên production. Không dùng email của ứng viên (sẽ bị từ chối "vai trò khác" — có thể demo luôn trường hợp này).

### 5.2 Câu hỏi tải theo job Senior Frontend (bước 2)
```
Kể về lần bạn tối ưu thời gian tải trang React. Bạn đo bằng công cụ gì và kết quả cải thiện bao nhiêu?
Khi code review phát hiện đồng nghiệp dùng sai hook useEffect gây render thừa, bạn góp ý thế nào?
Kể về một lần bạn phải giao tính năng gấp nhưng vẫn giữ chất lượng code. Bạn đánh đổi những gì?
Bạn đã từng hướng dẫn một bạn junior làm quen codebase chưa? Bạn làm cách nào và kết quả ra sao?
Kể về một lỗi giao diện chỉ xảy ra trên môi trường thật mà bạn từng xử lý. Bạn khoanh vùng nguyên nhân thế nào và kết quả ra sao?
```
Năng lực: dòng 1 `problem_solving`, dòng 2 `communication`, dòng 3 `adaptability`, dòng 4 `leadership`. Dòng 5 trùng câu đã có.
Lý do từ chối (Platform Mod): `Câu hỏi dẫn dắt, chưa gắn với hành vi cụ thể. Đề nghị hỏi về một tình huống đã xảy ra.`

### 5.3 JD dán vào best-fit (bước 3)
```
Senior Frontend Engineer (React/TypeScript) — Hà Nội
Trách nhiệm: xây dựng ứng dụng web quy mô lớn bằng React 18, TypeScript; tối ưu hiệu năng (Core Web Vitals, code splitting, memoization); thiết kế component dùng chung; review code và hướng dẫn thành viên junior; phối hợp với designer, backend để thống nhất API.
Yêu cầu: ≥ 4 năm kinh nghiệm frontend, thành thạo React, TypeScript, Redux Toolkit hoặc React Query; kinh nghiệm viết unit test (Jest, React Testing Library) và E2E (Playwright/Cypress); hiểu CI/CD, Git flow; tiếng Anh đọc hiểu tài liệu.
Ưu tiên: Next.js, micro-frontend, kinh nghiệm theo dõi lỗi bằng Sentry, đã từng dẫn dắt nhóm 3–5 người.
```

### 5.4 Câu trả lời mẫu (đọc vào micro, bước 3)
- **Giới thiệu bản thân:** "Em là Khôi, có 5 năm làm frontend, 3 năm gần nhất làm React và TypeScript cho sàn thương mại điện tử khoảng một triệu người dùng mỗi tháng. Em phụ trách luồng thanh toán và đã giảm thời gian tải trang từ 4 giây xuống 1,8 giây nhờ tách bundle và lazy load."
- **Giải quyết vấn đề:** "Trang thanh toán bị trắng trên Safari của khách. Em xin log Sentry, thấy lỗi do hàm structuredClone chưa được Safari cũ hỗ trợ. Em thay bằng cách sao chép thủ công, thêm test trên BrowserStack; hai tuần sau số lỗi về 0."
- **Làm việc nhóm:** "Designer muốn tải toàn bộ đơn hàng một lần, backend lo quá tải. Em làm prototype có phân trang, đo thời gian tải cho hai bên xem; cuối cùng nhóm chọn phân trang 50 dòng và vẫn giữ lọc tức thì ở giao diện."

### 5.5 Chấm lại (bước 7)
Điểm moderator: **3,75 / 5**. Ghi chú: `Câu trả lời có hành động và kết quả đo được; AI chấm thấp do không nhận ra số liệu ở cuối câu.`

### 5.6 Thanh toán (bước 5)
Gói VNG 900.000đ — **không chuyển khoản thật**, Admin xác nhận tay. Nếu muốn demo SePay thật: dùng gói Pro 99.000đ, chuyển đúng số tiền và nội dung mã `PI…`.

---

## 6. Đưa dữ liệu lên production

```bash
cd backend
# Git Bash
TARGET_MONGO_URI="<chuỗi kết nối MongoDB production>" node src/scripts/seedStagingDemo.js
```
```powershell
# PowerShell
$env:TARGET_MONGO_URI="<chuỗi kết nối MongoDB production>"; node src/scripts/seedStagingDemo.js; Remove-Item Env:TARGET_MONGO_URI
```
- Máy chạy phải có `NODE_ENV` khác `production` (guard chặn khi `NODE_ENV=production`). Không chạy từ shell Render.
- Script chạy lại được: dữ liệu đã có thì giữ nguyên, không tạo trùng.
- Script **không** đổi mật khẩu của tài khoản đã tồn tại. Nếu `moderator@dev.local` đã có trên production với mật khẩu khác, dùng mật khẩu cũ hoặc `node src/scripts/resetSingleUserPassword.js`.
- Sau seed chạy `npm run db:sync-prompt-versions` (nếu production chưa có PromptVersion mới) — không bắt buộc cho demo.

## 7. Sau demo

- Ẩn hoặc đóng 3 job demo (`/company/jobs` → Đóng) để `/jobs` công khai không còn job mẫu mang tên công ty thật.
- Hủy gói VNG vừa mua (Admin `/admin/company-practices` → Hủy và hoàn) và gói FPT của seed.
- Ghi lỗi gặp khi demo vào issue theo quy ước QA-06 (tiêu đề bắt đầu bằng mã task).
