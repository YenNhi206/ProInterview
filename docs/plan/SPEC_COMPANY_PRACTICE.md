# Đặc tả nháp: Luyện quy trình phỏng vấn trực tiếp với doanh nghiệp

> Trạng thái: **ĐÃ CHỐT Q1–Q17, Q19, Q20 và phương án F1 (30/11/2026)**. Fact check CP-01 xong (mục 9). Chờ GVHD đồng ý đơn V4. Task CP-02..CP-18 nằm ở TASKS.md mục "Đề xuất thay đổi kế hoạch", chưa lên bảng chính.
> Tên đề xuất: **Company Interview Practice** (UI: "Luyện phỏng vấn cùng doanh nghiệp"). Module báo cáo dự kiến: **3.29**.

---

## 1. Mô tả nghiệp vụ

Doanh nghiệp đối tác mô tả **đầy đủ các vòng phỏng vấn** của một vị trí (job post). Mọi Candidate có thể **trả tiền** để luyện lần lượt từng vòng, được chính người của doanh nghiệp phỏng vấn và nhận xét. Nhờ vậy ứng viên hiểu quy trình thật của công ty trước khi ứng tuyển.

- Company Moderator là đầu mối duy nhất trên hệ thống: tạo quy trình, mở lịch, ghi kết quả. Ai trong công ty ngồi phỏng vấn là việc nội bộ của doanh nghiệp, **không thêm actor mới**.
- Đây là **luyện tập**, không phải vòng tuyển dụng thật. Kết quả không tự động thành đơn ứng tuyển.

**User story chính**
1. Company Moderator khai báo quy trình cho job: các vòng theo thứ tự, tên vòng, thời lượng, mô tả, giá trọn gói.
2. Candidate xem quy trình trên trang job, mua gói, chuyển khoản (SePay tự xác nhận).
3. Candidate đặt lịch từng vòng theo khung giờ công ty mở.
4. Ở mọi vòng, người của công ty phỏng vấn trực tiếp ứng viên qua Jitsi (1-1). Company Moderator ghi kết quả, điểm rubric và nhận xét.
5. Xong vòng cuối thì gói hoàn thành. Ứng viên xem tổng kết, có thể ứng tuyển job đó.

---

## 2. Đã chốt (theo trả lời của nhóm 30/11)

| # | Nội dung |
|:--|:--|
| K1 | Mô phỏng **đủ các vòng** phỏng vấn của công ty, ứng viên luyện trực tiếp |
| K2 | **Có thu phí** ứng viên, dùng lại đường ray chuyển khoản (không thêm cổng thanh toán) |
| K3 | **Mọi Candidate** đăng ký được, không cần ứng tuyển trước |
| K4 | Gắn vào **Company Moderator hiện có**, công ty tự phân người nội bộ, không thêm actor |
| K5 | Đưa **đủ vào SRS/SDD** (use case, spec, diagram, test) |
| K6 | **Mọi vòng là buổi gặp live 1-1 qua Jitsi với người của doanh nghiệp**; không có vòng AI hay vòng làm bài (chốt Q2) |

---

## 3. Các câu đã chốt (30/11/2026)

Nhóm đồng ý toàn bộ phương án dưới đây (Q2 theo góp ý: mọi vòng là live với doanh nghiệp).

| # | Câu hỏi | Đã chốt | Lý do |
|:--|:--|:--|:--|
| Q1 | Quy trình gắn với gì? | Mỗi **job post** có tối đa 1 quy trình; sao chép được từ job khác của cùng công ty | Ứng viên luyện đúng vị trí; khớp job gap và câu hỏi theo job (CO-16) |
| Q2 | Có những loại vòng nào? | **Đã chốt (30/11):** mọi vòng đều là buổi gặp **live 1-1 qua Jitsi với người của doanh nghiệp**. Không có vòng AI hay vòng làm bài. Các vòng chỉ khác nhau ở tên và nội dung (vd: HR, Kỹ thuật, Quản lý trực tiếp), do Company Moderator đặt | Đây là buổi phỏng vấn với doanh nghiệp mà ứng viên trả phí, nên mọi vòng phải do doanh nghiệp thực hiện |
| Q3 | Trả tiền thế nào? | **Trọn gói** cả quy trình, 1 `paymentRef` | Giống quyết định 1 của Learning Path |
| Q4 | Chia tiền từng vòng? | Như LP-09: `share_i = floor(T/n)`, vòng cuối nhận phần dư; phí nền tảng `round(share × rate)` | Dùng lại hàm chia tiền có sẵn |
| Q5 | Doanh nghiệp có nhận tiền không? | **Có**: phần còn lại sau phí vào số dư của công ty (clearing 3 ngày rồi available); Company Moderator gửi yêu cầu rút, Admin duyệt và chuyển | Doanh nghiệp có động lực mở lịch; dùng lại luồng payout |
| Q6 | Phí nền tảng? | ~~Field `Company.practiceFeeRate`, mặc định **30%** như booking, Admin chỉnh được~~ → **thay ngày 17/12/2026: không thu phí, công ty nhận 100%** (DECISIONS.md) | Không thêm cấu hình mới ngoài 1 field |
| Q7 | Ai đặt giá, có duyệt trước không? | Company Moderator đặt giá; **không duyệt trước**, Platform Moderator hậu kiểm khi bị báo cáo | Giống quyết định 8 (job post) |
| Q8 | Vòng sau mở khi nào? | Khi vòng trước **có kết quả** (đạt hoặc không đạt). Không có học lại | Mục tiêu là trải nghiệm đủ quy trình; chặn khi trượt sẽ làm ứng viên mất tiền các vòng sau |
| Q9 | Kết quả mỗi vòng gồm gì? | `passed`/`not_passed`, điểm theo **rubric đã duyệt của job** (nếu có), nhận xét, tên người phỏng vấn (text, không phải tài khoản) | Dùng lại `CompanyRubric`, không thêm actor |
| Q10 | Kết quả đi đâu? | Hiện trong Candidate Profile như **nguồn tham khảo** (không đổi level, giống khoá học); cộng vào chỉ số ứng viên–công ty. Công ty chỉ thấy lại ở đơn ứng tuyển khi ứng viên apply kèm đồng ý | Giữ quyết định 14 và NFR-06; tránh công ty "chấm điểm thay" hồ sơ năng lực |
| Q11 | Công ty thấy gì về ứng viên khi luyện? | Tên, email, CV ứng viên chọn đính kèm khi mua, kết quả các vòng của gói đó. Ứng viên **đồng ý** điều này lúc mua | Công ty cần CV để phỏng vấn sát thực tế |
| Q12 | Lịch đặt thế nào? | Company Moderator mở khung giờ theo job (giống availability mentor). Ứng viên chọn slot, 1-1 | Đơn giản, dùng lại logic chống trùng lịch |
| Q13 | Vắng mặt, huỷ, hoàn tiền? | Công ty vắng: ứng viên đặt lại, không tính. Ứng viên vắng: vòng tính là xong, `not_passed`. Huỷ gói (Admin): hoàn = T − tổng share các vòng đã xong | Giống LP và quyết định 13 |
| Q14 | Giới hạn mua? | Mỗi ứng viên 1 gói đang chạy cho mỗi job | Tránh mua trùng |
| Q15 | Gói Pro/Elite có giảm giá? | **Không** trong MVP | Giảm do nền tảng chịu, sẽ đụng phần chia tiền cho công ty |
| Q16 | Mã yêu cầu mới | C-11 (mua và luyện quy trình), CM-05 (khai báo quy trình và lịch), CM-06 (chấm vòng và rút tiền), A-06 (doanh thu và payout doanh nghiệp). Lập **đơn V4** | Đã chọn đưa đủ vào SRS/SDD, nên cần nằm trong đơn hội đồng chấm |

---

## 4. Thiết kế nháp (chờ Q1–Q16 và fact check)

### 4.1 Dữ liệu

> Bảng dưới là bản nháp trước fact check. Bản đúng sau quyết định F1 (model riêng, không sửa Booking) ở mục 9.2.

| Model | Loại | Nội dung chính |
|:--|:--|:--|
| `JobPost.practiceProgram` | Sửa (nhúng) | `enabled`, `price`, `rounds[] {order, name, durationMin, description, rubricId?}` (mọi vòng là live), `slots[]` hoặc tham chiếu lịch |
| `CompanyPractice` ★ | Mới | `candidateId`, `companyId`, `jobPostId`, `cvId`, `consentAt`, `roundsSnapshot`, `totalAmount`, `paymentRef`, `status` |
| `CompanyPracticeRound` ★ | Mới | `practiceId`, `order`, `name`, `status`, `bookingId`, `meetingRoom`, `outcome`, `rubricScores[]`, `feedback`, `interviewerName`, `shareAmount`, `platformFee` |
| `Booking` | Sửa (chờ fact check F1) | `companyId`, `companyPracticeRoundId`, `sessionType: company_practice` |
| `Company` | Sửa | `practiceFeeRate`, số dư `clearingBalance` / `availableBalance` |
| `PayoutRequest` | Sửa (chờ F4) | Thêm `companyId` (người nhận là công ty) |
| `Payment`, `SepayWebhookEvent` | Sửa | `type` / `entityType` thêm `company_practice` |

Số collection: 40 → **42** (sai: code có 39 model, sau khi thêm là 41; xem mục 9.5).

### 4.2 Trạng thái

- `CompanyPractice`: `pending_payment → active → completed`, hoặc `cancelled`.
- `CompanyPracticeRound`: `locked → open → scheduled → done`, hoặc `cancelled`; `outcome passed | not_passed`.

### 4.3 API dự kiến (mở rộng router có sẵn)

| Ai | API |
|:--|:--|
| Company Moderator | `PUT /api/company/jobs/:id/practice-program`; `GET /api/company/practices`; `PATCH /api/company/practices/:id/rounds/:rid/outcome`; payout qua router payout có sẵn |
| Candidate | `GET /api/jobs/:id` (trả kèm quy trình); `POST /api/jobs/:id/practice` (mua, có CV + consent); `POST /api/company-practices/:id/checkout`; `POST /api/company-practices/:id/rounds/:rid/schedule`; `GET /api/company-practices/me` |
| Admin | Xác nhận tay chuyển khoản, huỷ gói và hoàn tiền, duyệt payout công ty, doanh thu nguồn `company_practice` |

---

## 5. Fact check gửi Claude Code (trước khi chốt thiết kế)

```
FACT CHECK:
F1. Booking.mentorId có bắt buộc không? Liệt kê mọi chỗ (service, job, finance, reminder, no-show, invoice) giả định booking luôn có mentor.
F2. Phòng Jitsi/JaaS: người không có tài khoản có vào bằng link được không? Tạo phòng ở đâu?
F3. Availability của mentor nằm ở model nào? Có tách ra dùng cho công ty được không?
F4. PayoutRequest gắn cứng với Mentor không? Mở rộng cho Company tốn bao nhiêu chỗ sửa?
F5. Hàm chia tiền LP-09 và tryCreditMentorForCompletedBooking có tách được cho người nhận khác mentor không?
F6. Thêm target thanh toán mới vào sepayWebhookService.findPendingTargets cần sửa những file nào?
```

---

## 6. Tác động

**Báo cáo**
- I.5, I.6: thêm vào trụ cột 5 (Enterprise).
- III.2: thêm khoảng 7 UC (Khai báo quy trình, Mở lịch, Mua gói, Đặt lịch vòng, Vào phòng phỏng vấn, Chấm vòng, Rút tiền doanh nghiệp, Huỷ/hoàn gói).
- III.3: module 3.30 (SRS); III.5: thêm khoảng 8 BR.
- IV.2: ERD thêm 2 collection.
- IV.3.29: khoảng 6 chức năng × (class + sequence).
- State machine: thêm 2.
- V: test case; VI: workflow trong User Manual.

**Code** (ước lượng thô, chờ fact check): khoảng 10–12 task backend và 6–8 task frontend. Phụ thuộc vào JB (job post), CO (rubric) và LP (chia tiền, chuyển khoản) đã Done.

**Rủi ro**
- Tăng khối lượng đúng lúc báo cáo còn thiếu SRS 3.4–3.28, SDD 3.9–3.28, V và VI, và NFR-01..04 chưa đo.
- Cần lập đơn V4 và được GVHD đồng ý.
- Chuyển tiền cho doanh nghiệp là luồng tài chính mới (Q5).

---

## 7. Bước tiếp theo

1. ~~Nhóm chốt Q1–Q16~~ (xong 30/11).
2. Chạy **CP-01** (prompt ở §8.4): fact check F1–F6, chép tài liệu vào repo.
3. Janet hỏi GVHD về đơn V4 (song song với bước 2).
4. Có kết quả 2 và 3: chạy Prompt E để đưa CP-02..CP-18 lên bảng chính.

---

## 8. Gói thực hiện (dán vào repo)

### 8.1 Dòng nhật ký cho `DECISIONS.md`

| Ngày | Task | Quyết định | Ai chốt |
| --- | --- | --- | --- |
| 30/11/2026 | CP-01 | Thêm chức năng Company Interview Practice: doanh nghiệp khai báo đủ các vòng phỏng vấn của một job; mọi Candidate trả phí trọn gói để luyện lần lượt từng vòng. **Mọi vòng là buổi gặp live 1-1 qua Jitsi với người của doanh nghiệp**; Company Moderator là đầu mối, tự phân người nội bộ, không thêm actor | Nhóm |
| 30/11/2026 | CP-01 | Tiền của gói: trọn gói 1 `paymentRef`, chia đều theo LP-09, phí nền tảng `Company.practiceFeeRate` (mặc định 30%), phần còn lại vào số dư công ty (clearing 3 ngày) và rút qua payout do Admin duyệt. Không giảm giá theo gói Pro/Elite | Nhóm |
| 30/11/2026 | CP-01 | Vòng sau mở khi vòng trước có kết quả (đạt hay không đạt); không học lại. Công ty vắng: đặt lại. Ứng viên vắng: vòng xong, `not_passed`. Huỷ gói (Admin): hoàn T − tổng share các vòng đã xong. Mỗi ứng viên 1 gói đang chạy mỗi job | Nhóm |
| 30/11/2026 | CP-01 | Ứng viên đồng ý chia sẻ tên, email, CV đã chọn khi mua gói. Kết quả các vòng là nguồn tham khảo trong Candidate Profile (không đổi level), cộng vào chỉ số ứng viên–công ty; công ty chỉ xem lại trong đơn ứng tuyển khi ứng viên apply kèm đồng ý (giữ quyết định 14, NFR-06) | Nhóm |
| 30/11/2026 | CP-01 | Phạm vi mở rộng thành đơn V4: thêm C-11, CM-05, CM-06, A-06. Giá do công ty đặt, không duyệt trước, Platform Moderator hậu kiểm khi bị báo cáo (như quyết định 8) | Nhóm |

### 8.2 Dòng mới cho `REQUIREMENTS.md`

| Mã REQ | Dòng trong đơn (V4) | Diễn giải | Đạt khi | Phủ |
| --- | --- | --- | --- | --- |
| C-11 | Buy and practice a company's full interview process | Ứng viên mua gói, đặt lịch và tham gia lần lượt các vòng phỏng vấn live với doanh nghiệp | Trên staging, ứng viên mua gói 3 vòng, SePay xác nhận, đặt lịch và vào phòng từng vòng, xem kết quả từng vòng (nháp) | Có task |
| CM-05 | Define interview rounds and open practice slots per job post | Company Moderator khai báo các vòng, giá trọn gói, khung giờ | Company Moderator tạo quy trình 3 vòng cho job, ứng viên thấy trên trang job (nháp) | Có task |
| CM-06 | Evaluate practice rounds and request company payout | Ghi kết quả, điểm rubric, nhận xét từng vòng; rút tiền | Company Moderator chấm vòng, ứng viên nhận thông báo; số dư công ty tăng đúng `share − fee` sau 3 ngày, gửi được yêu cầu rút (nháp) | Có task |
| A-06 | Manage company practice payments, refunds and company payouts | Admin xác nhận tay, huỷ gói và hoàn, duyệt payout công ty, xem doanh thu nguồn `company_practice` | Admin huỷ gói sau vòng 1 thì hoàn đúng T − share vòng 1; doanh thu không cộng trùng (nháp) | Có task |

### 8.3 Task đề xuất (đưa lên bảng qua Prompt E sau CP-01)

Phân công theo quyết định chia nhóm 22/11: Trầm làm riêng phần tiền và booking; Văn cặp Nhi; Janet làm tài liệu và đơn.

| Mã | Task | REQ | Người | Cần xong trước | Xong khi | Mức |
| --- | --- | --- | --- | --- | --- | --- |
| CP-01 | Fact check F1–F6, chốt phương án Booking (mở rộng hay model riêng); chép spec vào `docs/plan/` | NEN (C-11) | Janet | | Có câu trả lời F1–F6 kèm file; dòng DECISIONS.md về phương án Booking | P0 |
| CP-02 | Model `JobPost.practiceProgram`, `CompanyPractice`, `CompanyPracticeRound`; `Company.practiceFeeRate`, số dư; index (1 gói đang chạy / ứng viên / job) | CM-05, C-11 | Văn | CP-01 | Export ở `models/index.js`; test index chặn mua trùng | P0 |
| CP-03 | Booking cho vòng công ty (theo kết quả F1) + chặn các luồng hủy, no-show, refund cũ như LP-22 | C-11 | Trầm | CP-01, CP-02 | Test từng hàm cũ không sinh refund/credit cho booking công ty; booking mentor giữ nguyên | P0 |
| CP-04 | API Company Moderator: `PUT /api/company/jobs/:id/practice-program`, khung giờ, sao chép từ job khác | CM-05 | Văn | CP-02 | Test 403 khác công ty; job `closed` không mở bán | P0 |
| CP-05 | API mua gói: CV + consent, chia tiền LP-09, `pending_payment` | C-11 | Trầm | CP-02 | Test tổng share = T; thiếu consent bị chặn; mua trùng bị chặn | P0 |
| CP-06 | Đường ray chuyển khoản `company_practice`: Payment, SePay target, xác nhận tay, hết hạn 15 phút, sang `active` | C-11, A-06 | Trầm | CP-05 | SePay tự xác nhận trên staging; hết hạn đúng; không cộng trùng doanh thu | P0 |
| CP-07 | Đặt lịch vòng: mở tuần tự, chống trùng lịch ứng viên, tạo phòng Jitsi, nhắc lịch | C-11 | Trầm | CP-03, CP-04, CP-06 | Test vòng 2 bị chặn khi vòng 1 chưa có kết quả; người ngoài vào phòng bằng link (theo F2) | P0 |
| CP-08 | Ghi kết quả vòng (outcome, rubric, nhận xét, `interviewerName`), vắng mặt, hoàn thành gói, ghi clearing cho công ty | CM-06 | Trầm | CP-07 | Test công ty vắng, ứng viên vắng; số dư clearing đúng `share − fee` | P0 |
| CP-09 | Payout công ty (dùng lại PayoutRequest theo F4) + clearance job; Admin huỷ gói và hoàn tiền | CM-06, A-06 | Trầm | CP-08 | Test hoàn = T − share đã xong; payout `pending → paid` | P0 |
| CP-10 | Tích hợp hồ sơ: nguồn "company practice" trong competency profile (không đổi level), chỉ số ứng viên–công ty, snapshot đơn ứng tuyển | C-11 | Văn | CP-08 | Test level không đổi; công ty khác không thấy; rút đơn thì ẩn | P1 |
| CP-11 | Thông báo các mốc + doanh thu Admin nguồn `company_practice` | A-06 | Văn | CP-06, CP-09 | Mỗi mốc có thông báo; báo cáo doanh thu tách nguồn | P1 |
| CP-12 | FE Company: editor quy trình + khung giờ, danh sách gói, form chấm vòng, số dư và rút tiền | CM-05, CM-06 | Văn | CP-04, CP-08, CP-09 | Chạy được trên staging với `enterprise@dev.local` | P0 |
| CP-13 | FE Candidate: khối quy trình trên trang job, mua gói (CV + consent), QR, "Gói luyện của tôi", đặt lịch, vào phòng, xem kết quả | C-11 | Nhi | CP-05, CP-06, CP-07, CP-08 | Chạy hết luồng 3 vòng trên staging | P0 |
| CP-14 | FE Admin: xác nhận tay, huỷ và hoàn gói, duyệt payout công ty, doanh thu | A-06 | Nhi | CP-09, CP-11 | Admin làm được 4 thao tác trên staging | P1 |
| CP-15 | Integration test toàn luồng: mua → trả → 3 vòng → xong → payout; cross-company 403 | C-11, CM-05, CM-06, A-06 | Trầm | CP-09 | Test pass trong `npm test` | P0 |
| CP-16 | Seed demo staging + bước B8 trong kịch bản demo | NEN (C-11) | Văn | CP-15 | `seed:demo-staging` tạo được gói mẫu | P1 |
| CP-17 | Đơn V4 (dòng mới + dòng sửa ở thành phần 5) | NEN (*) | Janet | CP-01 | GVHD đồng ý | P0 |
| CP-18 | Báo cáo: UC, SRS 3.30, SDD 3.29 (6 chức năng), ERD 42 collection, 2 state machine, BR, test case, User Manual | C-11, CM-05, CM-06, A-06 | Janet, Nhi | CP-01 | Không còn mục 3.29 trống; diagram khớp legend | P0 |

Đường găng: CP-01 → CP-02 → CP-05 → CP-06 → CP-07 → CP-08 → CP-09 → CP-15.

### 8.4 Prompt cho Claude Code: CP-01

```
Task CP-01 (chưa có trong TASKS.md, Janet đã duyệt chạy). KHÔNG sửa code.

1. Đọc docs/plan/DECISIONS.md, docs/plan/DESIGN.md (mục 7 "Bẫy trong code"), CLAUDE.md
   và file đặc tả tôi dán ở cuối prompt (SPEC_COMPANY_PRACTICE.md).
2. Chép đặc tả vào docs/plan/SPEC_COMPANY_PRACTICE.md (nguyên văn).
3. Trả lời từng câu F1–F6 ở mục 5 của đặc tả. Mỗi câu: kết luận 1 câu,
   file và dòng làm bằng chứng, số chỗ phải sửa nếu làm theo thiết kế nháp mục 4.
4. Riêng F1: so sánh 2 phương án cho buổi gặp của vòng công ty
   (a) mở rộng Booking với companyId, mentorId không bắt buộc;
   (b) dùng model riêng, chỉ tái dùng phòng Jitsi và đường ray chuyển khoản.
   Liệt kê mọi hàm, job, báo cáo tài chính, hóa đơn, nhắc lịch, no-show
   giả định booking có mentor. Đề xuất 1 phương án kèm lý do.
5. Đối chiếu bảng task CP-02..CP-18 ở mục 8.3 với code: task nào sai mô tả,
   thiếu phụ thuộc, hoặc cột "Xong khi" chưa đo được thì ghi đề xuất sửa.
6. Ghi các dòng ở mục 8.1 vào DECISIONS.md "Nhật ký quyết định mới"
   và thêm 1 dòng về phương án Booking sau khi tôi chọn.
7. Ghi CP-02..CP-18 vào TASKS.md mục "Đề xuất thay đổi kế hoạch"
   (Loại: chi-tiet, REQ theo bảng, Trạng thái: chờ V4). Chưa đưa lên bảng chính.
8. Thêm 4 dòng REQ ở mục 8.2 vào REQUIREMENTS.md, ghi chú "chờ V4".

Gửi tôi kết quả bước 3–5 trước, dừng chờ tôi chọn phương án F1,
rồi mới làm bước 6–8. Mở PR "CP-01 docs: company interview practice plan".
```

---

## 9. Kết quả CP-01 và quyết định bổ sung (30/11/2026)

### 9.1 Fact check F1–F6 (tóm tắt, bằng chứng trong PR CP-01)

| # | Kết luận | Bằng chứng chính |
|:--|:--|:--|
| F1 | `Booking.mentorId` bắt buộc; khoảng 23 file backend và 19 file frontend giả định booking có mentor. Mở rộng Booking gặp 2 bẫy: index unique `mentorId + date + timeSlot` chặn chéo giữa các công ty khi `mentorId` rỗng; `tryCreditMentorForCompletedBooking` không kiểm số bản ghi sửa nên mất tiền âm thầm | `models/Booking.js:21, 191-195`; `services/mentorEarningsService.js:72-90` |
| F2 | Phòng không tạo trên server, tên phòng `ProInterview-<id>`; JWT JaaS chỉ ký cho người đăng nhập (ứng viên hoặc mentor); chưa có cơ chế cho khách vào bằng link. JWT đang ký `room: "*"` (lỗi bảo mật, tách thành SEC-01) | `services/jaasService.js:88, 123, 151`; `routes/bookings.js:14, 21`; FE `routes.js:240` |
| F3 | Lịch nằm nhúng trong `Mentor` (`availableSlots`, `blockedDates`, `recurringSchedule`); logic là hàm thuần, tách sang `utils/availability.js` được. Mentor chưa khai báo lịch thì mọi giờ là mở: công ty phải bắt buộc khai báo | `models/Mentor.js:56-58`; `services/bookingsService.js:457-509` |
| F4 | `PayoutRequest.mentorId` bắt buộc; mở rộng cho công ty khoảng 7 chỗ. `Company` chưa có tài khoản nhận tiền và bộ số dư. `approvePayoutRequest`/`rejectPayoutRequest` trong `adminController` không còn route gọi | `models/PayoutRequest.js:7`; `services/payoutService.js`; `routes/admin.js:111-114` |
| F5 | Hàm chia tiền LP-09 là hàm thuần, dùng nguyên được; hàm ghi có gắn cứng Booking + Mentor, cần hàm mới cho công ty và nhánh mới trong job clearance | `utils/learningPathMoney.js`; `services/mentorEarningsService.js:51, 229` |
| F6 | Khoảng 10 file backend theo mẫu `learningPathPaymentService.js` | `models/Payment.js:5`, `models/SepayWebhookEvent.js:3`, `services/paymentsService.js:28, 859`, `services/sepayWebhookService.js:186, 235`, `services/transferPaymentExpiryService.js`, `services/revenueAnalyticsService.js` |

### 9.2 Phương án buổi gặp (F1): model riêng

Chọn **(b)**: `CompanyPracticeRound` giữ giờ hẹn, trạng thái, kết quả và tiền; **không sửa `Booking`**. Thay bảng 4.1:

| Model | Loại | Nội dung chính |
|:--|:--|:--|
| `JobPost.practiceProgram` | Sửa (nhúng) | `enabled`, `price`, `rounds[] {order, name, durationMin, description, rubricId?}`, lịch cùng dạng `availableSlots` / `blockedDates` / `recurringSchedule` của Mentor |
| `CompanyPractice` ★ | Mới | `candidateId`, `companyId`, `jobPostId`, `cvId`, `consentAt`, `roundsSnapshot`, `totalAmount`, `paymentRef`, `status` |
| `CompanyPracticeRound` ★ | Mới | `practiceId`, `order`, `name`, `status`, `date`, `timeSlot`, `durationMinutes`, `outcome`, `rubricScores[]`, `feedback`, `interviewerName`, `shareAmount`, `platformFee`, `staleFlaggedAt`, token link khách (hash + hạn), mốc ghi có / clearance |
| `Company` | Sửa | `practiceFeeRate`, `payoutAccount`, `finance {availableBalance, clearingBalance, pendingBalance, totalEarned}` |
| `PayoutRequest` | Sửa | thêm `companyId`; đúng một người nhận (mentor hoặc công ty) |
| `Payment`, `SepayWebhookEvent` | Sửa | `type` / `entityType` thêm `company_practice` |
| `CandidateProfile` | Sửa | `sources.type` thêm `company_practice` (`level: null`) |

Tái dùng: `buildJaasMeetingLaunch` (truyền id vòng), hàm chia tiền LP-09, đường ray chuyển khoản + SePay, logic khung giờ (tách hàm thuần). Phải sửa code cũ ở 2 chỗ: `findCandidateBookingConflict` xét cả vòng công ty; `bookingReminderJob` / `bookingStaleSweepJob` thêm nhánh cho vòng.

### 9.3 Quyết định bổ sung

| # | Đã chốt |
|:--|:--|
| Q17 | Vòng quá **48 giờ** sau giờ kết thúc chưa có kết quả: `bookingStaleSweepJob` gắn `staleFlaggedAt`, nhắc Company Moderator, báo Admin. Admin chọn (1) coi là công ty vắng, mở lại vòng để đặt lịch lại; hoặc (2) huỷ vòng, hoàn `shareAmount` vòng đó, mở vòng sau; công ty không nhận tiền vòng huỷ |
| Q19 | Company Moderator vào phòng bằng tài khoản (vai thứ ba `company` trong MeetingRoom, là moderator phòng). Người nội bộ vào bằng **link khách có token ký theo vòng**, hết hạn 2 giờ sau giờ kết thúc; Company Moderator tạo lại được (link cũ mất hiệu lực) |
| Q20 | Job `closed` hoặc công ty `suspended`: ngừng bán gói mới. Job `closed`: gói đang chạy tiếp tục. Công ty `suspended`: Admin huỷ gói đang chạy, hoàn T − tổng share các vòng đã xong |

(Không có Q18 trong lần chốt này.)

### 9.4 Thay đổi bảng task 8.3

- CP-03 đổi thành "Chống trùng lịch ứng viên giữa Booking và vòng công ty" (không còn Booking cho vòng công ty).
- CP-07 thêm vai `company`, link khách (Q19), phụ thuộc thêm SEC-01.
- CP-08 thêm Q17 (gắn cờ) và hàm ghi có riêng cho công ty.
- CP-09 tách thành **CP-09a** (payout công ty, clearance) và **CP-09b** (huỷ gói, hoàn tiền, xử lý Q17, Q20).
- CP-02, CP-04, CP-10, CP-11, CP-12, CP-14, CP-18 bổ sung theo đối chiếu code. Bản đầy đủ: TASKS.md mục "Đề xuất thay đổi kế hoạch".
- **SEC-01** (bat-buoc, P0, Trầm): ký JWT JaaS theo đúng phòng thay cho `room: "*"`. Không thuộc CP.

### 9.5 Số collection

Code có **39** model ở `backend/src/models/`, mỗi model một collection; không có collection nào tạo ngoài thư mục này. Bảng mục 6 của `docs/report/REPORT_BRIEF_FOR_CHAT.md` liệt kê đúng 39 tên đó (4 + 5 + 5 + 4 + 9 + 5 + 7), nhưng tiêu đề và dòng 60, 575 ghi "40": đếm sai, không có collection nào bị thiếu. Sau chức năng này: **41**.
