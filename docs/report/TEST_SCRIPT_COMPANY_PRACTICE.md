# Kịch bản test: Luyện phỏng vấn cùng doanh nghiệp (Company Interview Practice)

> Phạm vi: CP-04 → CP-14 (REQ C-11, CM-05, CM-06, A-06). Soạn 01/12/2026 theo `main` commit `49aa7ba`.
> Đặc tả: `docs/plan/SPEC_COMPANY_PRACTICE.md`. Ghi lỗi theo quy ước QA-06: issue có tiêu đề bắt đầu bằng mã task (ví dụ `CP-13a: …`).

## 0. Chuẩn bị

| Việc | Chi tiết |
|:-----|:---------|
| Dữ liệu | `npm run seed:demo-staging` (CP-16). Job **Senior Frontend Engineer (React/TypeScript)** của FPT và **Fullstack Product Engineer (Node.js/React)** của VNG đã bật gói luyện: 900.000đ, 3 vòng, lịch T2–T6 lúc 19:00 và 20:00. Ứng viên demo đã có 1 gói FPT: vòng 1 đạt, vòng 2 đang mở, vòng 3 khóa |
| Mật khẩu | `Password123!` |
| Ứng viên | `candidate.demo@prointerview.vn` (đã có gói FPT). Muốn test mua từ đầu thì đăng ký thêm 1 tài khoản ứng viên mới, tải 1 CV vào `/cvs` |
| Company Moderator | `hr.fpt@prointerview.vn` (FPT), `hr.vng@prointerview.vn` (VNG), `hr.lumen@prointerview.vn` (Lumen, chưa bật gói) |
| Admin | Tài khoản admin của môi trường |
| Trình duyệt | Mỗi vai trò một cửa sổ ẩn danh hoặc một Chrome profile riêng |

### Ràng buộc thời gian trong code (phải biết trước khi test)

| Quy tắc | Giá trị | Ảnh hưởng tới test |
|:--------|:--------|:-------------------|
| Đặt vòng trước giờ bắt đầu | ≥ **60 phút** | Không đặt được giờ trong 1 tiếng tới |
| Ghi kết quả / ghi vắng mặt | Chỉ **sau giờ bắt đầu** vòng | Muốn chấm ngay thì "tua giờ" (mục 6) |
| Vào phòng | Từ 15 phút trước giờ bắt đầu tới 60 phút sau giờ kết thúc | |
| Link khách | Hết hạn **2 giờ** sau giờ kết thúc vòng | |
| Mã chuyển khoản | Hết hạn **15 phút** | |
| Gắn cờ vòng quá hạn (Q17) | **48 giờ** sau giờ kết thúc mà chưa có kết quả; job quét 20 phút/lần | |
| Tiền công ty clearing → available | **3 ngày** | |
| Lịch công ty | Chỉ khung giờ đã khai báo mới đặt được (không khai báo = không mở giờ nào) | |

---

## 1. Company Moderator khai báo quy trình (CM-05, CP-04, CP-12a)

Tài khoản: `hr.vng@prointerview.vn` (hoặc `hr.lumen` để làm từ đầu). Màn hình: `/company/jobs` → chọn tin → **Quy trình luyện phỏng vấn** (`/company/jobs/:id/practice`).

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 1.1 | Mở quy trình của một tin chưa có gói | "Chưa có vòng nào.", trạng thái **Chưa mở bán** | |
| 1.2 | Bật mở bán khi chưa có vòng | Báo "Thêm ít nhất 1 vòng phỏng vấn trước khi mở bán." | |
| 1.3 | **Thêm vòng** ×3: "Vòng HR" 30', "Vòng kỹ thuật" 60', "Vòng quản lý" 45'; dùng nút Lên/Xuống đổi thứ tự | Thứ tự lưu đúng sau khi tải lại | |
| 1.4 | Giá = 0 → bật mở bán | Báo "Nhập giá trọn gói lớn hơn 0 trước khi mở bán." | |
| 1.5 | Giá 900.000, chưa khai báo lịch → bật mở bán | Báo "Khai báo lịch (khung giờ theo ngày hoặc theo tuần) trước khi mở bán." | |
| 1.6 | Khung giờ nhập `7h` | Báo khung giờ phải dạng HH:mm | |
| 1.7 | Lịch theo tuần T2–T6 `19:00`, `20:00`; thêm 1 **Ngày nghỉ** | Lưu được | |
| 1.8 | **Rubric chấm vòng** cho vòng kỹ thuật: chọn rubric đã duyệt cùng vị trí | Lưu được. Rubric chưa duyệt / khác vị trí không chọn được (API báo "Chỉ gắn được rubric đã được Platform Moderator duyệt." / "Rubric phải cùng nhóm vị trí…") | |
| 1.9 | Bật mở bán | Trạng thái **Đang mở bán**; tin hiện khối gói luyện trên `/jobs/:id` | |
| 1.10 | **Chép quy trình từ tin khác…** sang tin thứ hai của cùng công ty | Vòng, giá, lịch được chép; chép từ chính tin đó bị chặn | |
| 1.11 | Đóng tin (hoặc Platform Mod ẩn tin) rồi mở quy trình | "Tin đã đóng hoặc bị ẩn nên không mở bán được."; trang job không còn nút mua | |
| 1.12 | `hr.lumen` gọi quy trình tin của VNG (đổi id trên URL) | Bị chặn (403 / không tìm thấy) | |

## 2. Ứng viên mua gói và thanh toán (C-11, CP-05, CP-06, CP-13a)

Tài khoản: ứng viên mới (hoặc `candidate.demo` với job VNG). Màn hình: `/jobs/:id` → khối **Mua gói luyện phỏng vấn**.

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 2.1 | Chưa đăng nhập, mở job | Khối gói hiện các vòng, giá **trọn gói**, nút **Đăng nhập để mua gói** | |
| 2.2 | Đăng nhập, kho CV trống | Có nút **Tải CV vào kho**; không mua được khi chưa chọn CV | |
| 2.3 | Chọn CV, **không** tick đồng ý → Mua | Bị chặn: "Bạn cần đồng ý chia sẻ tên, email, CV đã chọn và kết quả các vòng…" | |
| 2.4 | Tick đồng ý → **Mua gói luyện** | Chuyển sang chi tiết gói, trạng thái **Chờ thanh toán**, hiện QR + mã `PI…` + số tiền 900.000 | |
| 2.5 | Quay lại job, mua lần nữa | "Bạn đang có gói luyện chưa hoàn tất cho tin này." | |
| 2.6 | Bấm **Tôi đã chuyển khoản** (không chuyển thật) | Gói vẫn chờ; giao dịch hiện ở Admin → tab **Chờ đối soát** | |
| 2.7 | *(Nếu có SePay)* chuyển đúng 900.000đ, nội dung đúng mã `PI…` | Trong ~1 phút gói sang **active**, vòng 1 **Đặt lịch được**, có thông báo "Đã nhận thanh toán gói luyện"; Company Mod nhận thông báo "Có ứng viên đăng ký gói luyện" | |
| 2.8 | *(Nếu có SePay)* chuyển **lệch** số tiền | Không tự kích hoạt; giao dịch cần đối soát tay | |
| 2.9 | Gói khác chưa trả: **Bỏ gói chưa thanh toán** | Gói bị huỷ, mua lại được | |
| 2.10 | Đợi > 15 phút rồi thanh toán lại | "Mã chuyển khoản đã hết hạn. Bấm thanh toán lại để lấy mã mới." → lấy được mã mới | |
| 2.11 | `/company-practices` | Danh sách **Gói luyện với doanh nghiệp** có gói vừa mua | |

### Admin xác nhận tay (A-06, CP-14)
Màn hình: `/admin/company-practices`.

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 2.12 | Tab **Chờ đối soát** → **Xác nhận đã nhận** giao dịch ở bước 2.6 | Gói ứng viên sang **active**; xác nhận lần 2 bị chặn | |
| 2.13 | Tab **Hết hạn (tiền đến muộn)** → **Xác nhận ngoại lệ**, lý do < 3 ký tự | Bị chặn; nhập đủ lý do thì gói active | |
| 2.14 | `/admin/analytics` | Doanh thu nguồn **gói luyện công ty** tăng 900.000, không cộng trùng | |

## 3. Đặt lịch và vào phòng (C-11, CP-03, CP-07, CP-13b)

Tài khoản: ứng viên có gói active. Màn hình: `/company-practices/:id`.

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 3.1 | Xem **Các vòng phỏng vấn** | Vòng 1 mở; vòng 2, 3 khóa | |
| 3.2 | Đặt lịch vòng 2 (gọi API trực tiếp hoặc sửa URL) | "Vòng này chưa mở. Hoàn thành vòng trước để đặt lịch." | |
| 3.3 | **Chọn giờ cho vòng này** | Chỉ hiện khung giờ công ty khai báo trong 3 tuần tới, không có ngày nghỉ, không có giờ trong 60 phút tới | |
| 3.4 | Chọn giờ → xác nhận | Vòng **Đã đặt lịch**; Company Mod thấy giờ ở `/company/practices/:id` | |
| 3.5 | Ứng viên thứ hai đặt đúng khung giờ đó (cùng job) | Khung đã bị chiếm không hiện, hoặc báo "Khung giờ này vừa có ứng viên khác đặt." | |
| 3.6 | **Chống trùng với mentor:** ứng viên có vòng 19:00, đặt mentor 19:30 cùng ngày | Bị chặn (thông báo trùng lịch của ứng viên) | |
| 3.7 | Ngoài khung 15 phút trước giờ bắt đầu: bấm **Vào phòng phỏng vấn** | Nút khóa, ghi "Nút vào phòng mở từ 15 phút trước giờ bắt đầu." | |
| 3.8 | Trong khung giờ (dùng mục 6 để tua): vào phòng | Mở `/practice-meeting/:practiceId/:roundId`, phòng Jitsi/JaaS | |
| 3.9 | Company Mod → **Vào phòng** cùng vòng | Vào cùng phòng với vai **company** (người điều khiển phòng) | |
| 3.10 | Company Mod → **tạo link khách** → mở link ở cửa sổ chưa đăng nhập | Vào được đúng phòng (`/practice-meeting/guest?...`) không cần tài khoản | |
| 3.11 | Tạo lại link khách → mở link cũ | "Link vào phòng không hợp lệ hoặc đã được tạo lại." | |
| 3.12 | Sửa 1 ký tự trong token | "Link vào phòng không hợp lệ." | |
| 3.13 | Link khách sau giờ kết thúc + 2 giờ | "Link vào phòng đã hết hạn." | |

## 4. Company Moderator ghi kết quả, vắng mặt (CM-06, CP-08, CP-12b)

Tài khoản: Company Mod của công ty có gói. Màn hình: `/company/practices` → mở gói. Cần giờ bắt đầu vòng đã qua (tua giờ ở mục 6).

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 4.1 | Trước giờ bắt đầu → **Ghi kết quả** | "Chưa tới giờ bắt đầu vòng, chưa ghi kết quả được." | |
| 4.2 | Ghi kết quả: không chọn Đạt/Chưa đạt; nhận xét < 10 ký tự; bỏ trống **Tên người phỏng vấn** | Từng lỗi được báo đúng | |
| 4.3 | Vòng có rubric: chấm thiếu 1 tiêu chí / điểm 6 | "Chấm đủ mọi tiêu chí của rubric." / "Điểm mỗi tiêu chí phải từ 0 đến 5." | |
| 4.4 | Ghi đủ: **Đạt**, nhận xét, điểm mạnh, cần cải thiện, tên người phỏng vấn | Vòng **Đã có kết quả**; vòng sau mở; ứng viên nhận thông báo "Đã có kết quả vòng luyện" và xem được nhận xét (**Điểm mạnh:** / **Cần cải thiện:**) | |
| 4.5 | Ghi kết quả lần 2 cho vòng đã chấm | "Chỉ ghi kết quả cho vòng đã đặt lịch và chưa có kết quả." | |
| 4.6 | Vòng khác: **Công ty vắng** | Vòng mở lại cho ứng viên đặt giờ khác, ứng viên nhận thông báo "Doanh nghiệp vắng mặt ở vòng luyện"; công ty không được ghi có | |
| 4.7 | Vòng khác: **Ứng viên vắng** | Vòng **xong, Chưa đạt**; vòng sau mở; công ty vẫn được ghi có vòng này | |
| 4.8 | **Chưa đạt** ở vòng 2 | Vòng 3 vẫn mở (không học lại, không bị chặn) | |
| 4.9 | Chấm xong vòng cuối | Gói **Đã hoàn thành** ở cả 3 màn hình (ứng viên, công ty, admin) | |
| 4.10 | `hr.vng` mở gói của FPT bằng URL | Bị chặn | |
| 4.11 | Ứng viên → `/profile` → thẻ năng lực | Gói luyện hiện là **nguồn tham khảo**, mức năng lực **không đổi** (CP-10) | |
| 4.12 | Ứng viên ứng tuyển job đó (tick đồng ý) → Company Mod mở đơn | Đơn có kết quả các vòng; công ty khác không thấy; ứng viên rút đơn thì kết quả ẩn | |

## 5. Tiền của công ty, payout, huỷ và hoàn (CM-06, A-06, CP-09a, CP-09b, CP-14)

### 5.1 Số dư và rút tiền
Màn hình Company Mod: `/company/practice-finance` (**Số dư gói luyện**).

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 5.1.1 | Sau vòng 1 đạt (giá 900.000, 3 vòng, phí 30%) | **Tiền từ các vòng**: vòng 1 share 300.000, phí 90.000 → clearing **210.000** | |
| 5.1.2 | Rút tiền khi available = 0 | Bị chặn (số dư không đủ) | |
| 5.1.3 | Tua clearing (mục 6.3) → tải lại | 210.000 chuyển sang available | |
| 5.1.4 | **Tài khoản nhận tiền**: Ngân hàng, Số tài khoản, Tên chủ tài khoản → **Lưu tài khoản** | Lưu được | |
| 5.1.5 | **Rút tiền** 210.000 | **Lịch sử rút tiền** có yêu cầu chờ; available giảm, pending tăng; Admin nhận thông báo "Công ty gửi yêu cầu rút tiền" | |
| 5.1.6 | Admin `/admin/payouts` → duyệt → đánh dấu đã chuyển | Trạng thái `pending → approved → paid`; công ty nhận thông báo "Đã chuyển tiền rút" | |
| 5.1.7 | Yêu cầu khác → Admin từ chối | Tiền trả lại available; thông báo "Yêu cầu rút tiền bị từ chối" | |
| 5.1.8 | Payout mentor (`mentor.tu`) vẫn chạy như cũ | Không ảnh hưởng | |

### 5.2 Admin huỷ gói và hoàn tiền
Màn hình: `/admin/company-practices`.

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 5.2.1 | Gói active, vòng 1 đã xong → **Huỷ**, lý do < 5 ký tự | Bị chặn ("Lý do huỷ (ít nhất 5 ký tự)") | |
| 5.2.2 | Huỷ với lý do đủ | Hoàn = 900.000 − 300.000 = **600.000**; gói **đã huỷ**; vòng chưa xong huỷ; ứng viên nhận thông báo "Gói luyện đã bị huỷ" | |
| 5.2.3 | Tab **Hoàn tiền** → **Đã chuyển khoản hoàn**, nhập mã giao dịch | Giao dịch hoàn xong; doanh thu trừ đúng | |
| 5.2.4 | Ứng viên tự huỷ gói đã thanh toán | "Chỉ bỏ được gói chưa thanh toán. Gói đã thanh toán cần liên hệ hỗ trợ để huỷ." | |

### 5.3 Vòng quá 48 giờ chưa có kết quả (Q17)

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 5.3.1 | Tua vòng `scheduled` về > 48 giờ trước (mục 6.2), đợi job quét (≤ 20 phút) | Company Mod thấy "Quá 48 giờ chưa ghi kết quả — Admin đã được báo."; thông báo "Vòng luyện công ty bị gắn cờ" | |
| 5.3.2 | Admin bật **Chỉ gói có vòng bị gắn cờ (Q17)** → **Mở lại** | Coi như công ty vắng: vòng mở lại cho ứng viên đặt giờ | |
| 5.3.3 | Vòng gắn cờ khác → **Huỷ** vòng | Hoàn `shareAmount` vòng đó; vòng sau mở; công ty không nhận tiền vòng huỷ | |

### 5.4 Công ty bị tạm khoá (Q20)

| # | Thao tác | Mong đợi | KQ |
|:--|:---------|:---------|:---|
| 5.4.1 | Admin `/admin/companies/:id` → tạm khoá công ty | Job của công ty không mua được gói ("Công ty bị tạm khoá trên nền tảng"); Admin huỷ được các gói đang chạy | |

---

## 6. Tua giờ để test nhanh (chỉ staging / DB test, **không** dùng trên production thật)

Chạy trong `mongosh "<chuỗi kết nối>"`. Lấy `practiceId` từ URL `/company-practices/<practiceId>`.

### 6.1 Cho vòng đang `scheduled` bắt đầu cách đây 5 phút (để vào phòng / ghi kết quả ngay)
```js
const pid = ObjectId("<practiceId>");
const d = new Date(Date.now() - 5 * 60000);
const pad = (n) => String(n).padStart(2, "0");
db.company_practice_rounds.updateOne(
  { practiceId: pid, status: "scheduled" },
  { $set: { date: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, timeSlot: `${pad(d.getHours())}:${pad(d.getMinutes())}` } }
);
```
> `date` + `timeSlot` được server đọc theo giờ địa phương (Render đặt `TZ=Asia/Ho_Chi_Minh`). Chạy mongosh trên máy đặt giờ Việt Nam thì khớp; máy khác múi giờ thì cộng/trừ cho đúng giờ Việt Nam.

### 6.2 Cho vòng kết thúc cách đây 3 ngày (test gắn cờ Q17)
Như 6.1 nhưng `const d = new Date(Date.now() - 3 * 86400000);`. Đợi `bookingStaleSweepJob` (20 phút) hoặc khởi động lại backend.

### 6.3 Cho tiền clearing đến hạn (test payout)
```js
db.company_practice_rounds.updateMany(
  { companyId: db.companies.findOne({ slug: "fpt-software" })._id, earningsClearAt: { $ne: null }, earningsClearedAt: null },
  { $set: { earningsClearAt: new Date(Date.now() - 60000) } }
);
```
> Sau đó đợi `earningsClearanceJob` chạy hoặc khởi động lại backend. Đổi `slug` sang `vng-corporation` nếu test với gói VNG.

---

## 7. Luồng ngắn để demo trước hội đồng (~5 phút, dùng dữ liệu seed)

1. `hr.fpt` → `/company/jobs` → Senior Frontend → **Quy trình luyện phỏng vấn**: 3 vòng, 900.000đ, lịch.
2. `candidate.demo` → `/company-practices` → gói FPT: vòng 1 đạt có nhận xét; vòng 2 **Chọn giờ cho vòng này** → đặt giờ hợp lệ gần nhất.
3. `hr.fpt` → `/company/practices` → gói → vòng 2 có lịch → tạo link khách; `/company/practice-finance` → số dư 210.000 của vòng 1.
4. `candidate.demo` → job VNG → **Mua gói luyện** (chọn CV, tick đồng ý) → QR `PI…` → **Tôi đã chuyển khoản**.
5. Admin → `/admin/company-practices` → **Chờ đối soát** → **Xác nhận đã nhận** → ứng viên tải lại: gói VNG active.

Ghi kết quả vòng không làm live được (phải sau giờ bắt đầu). Nếu cần, chạy mục 6.1 trước buổi demo cho một vòng đã đặt giờ, rồi demo bước 4.4.
