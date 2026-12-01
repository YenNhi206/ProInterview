# Test case: Company Interview Practice (đơn V4)

> CP-18. Chép vào Report5 (Unit Test / Test Report). Cột "Tự động" chỉ file test integration chạy trong `npm test` (backend) hoặc `npm test` (frontend). Ca "Staging" cần chạy tay trên môi trường có JaaS và SePay thật.
> REQ: C-11 (ứng viên), CM-05, CM-06 (Company Moderator), A-06 (Admin). Business rule: SRS 5.1 BR-46 → BR-57.

## 1. Khai báo quy trình (CM-05)

| ID | Tiền điều kiện | Thao tác | Kết quả mong đợi | Tự động |
| --- | --- | --- | --- | --- |
| TC-CP-01 | Company Mod, job `draft` của công ty | Lưu quy trình 3 vòng, giá 1.200.000, lịch tuần + theo ngày, bật bán | 200; vòng đánh số 1..3; ngày chuẩn hoá dd/mm/yyyy; trang job công khai có 3 vòng | `companyPracticeProgram.integration.test.js` |
| TC-CP-02 | như trên | Bật bán khi giá 0 / không vòng / không lịch | 400 từng trường hợp; tắt bán thì lưu nháp được | như trên |
| TC-CP-03 | Job `closed`, `hidden` | Bật bán | 400 "Tin đã đóng hoặc đang bị ẩn"; tắt bán vẫn được | như trên |
| TC-CP-04 | Company Mod công ty khác | Đọc / ghi / chép quy trình | 404 | như trên |
| TC-CP-05 | Công ty `suspended` | Ghi quy trình | 403 | như trên |
| TC-CP-06 | Rubric `draft`, khác nhóm vị trí, công ty khác | Gắn vào vòng | 400 | như trên |
| TC-CP-07 | Đã có gói bán | Sửa quy trình còn 1 vòng | Gói đã bán giữ 3 vòng, giá cũ | như trên |

## 2. Mua và thanh toán (C-11, A-06)

| ID | Tiền điều kiện | Thao tác | Kết quả mong đợi | Tự động |
| --- | --- | --- | --- | --- |
| TC-CP-10 | Job bán 1.000.000, 3 vòng, phí 25% | Mua với CV + consent | 201, gói `pending_payment`; share 333.333 / 333.333 / 333.334; phí 83.333 / 83.333 / 83.334 | `companyPracticePurchase.integration.test.js` |
| TC-CP-11 | | Thiếu consent / thiếu CV / CV người khác | 400 / 400 / 404; không tạo gói | như trên |
| TC-CP-12 | Đang có gói `pending_payment` hoặc `active` | Mua lại; 3 request cùng lúc | 409; chỉ 1 gói được tạo | như trên |
| TC-CP-13 | Job `closed`, `hidden`, quá hạn, công ty `suspended` | Mua | 404 | như trên |
| TC-CP-14 | Gói `pending_payment` | Lấy mã, bấm lại | Mã PI, hạn 15 phút; bấm lại đúng mã cũ | `companyPracticePayment.integration.test.js` |
| TC-CP-15 | Đã lấy mã | SePay gửi đúng tiền | Gói `active`, vòng 1 `open`, thông báo ứng viên + công ty | như trên |
| TC-CP-16 | | SePay sai tiền; gửi lại 2 lần | Không khớp; xác nhận đúng 1 lần | như trên |
| TC-CP-17 | Mã quá hạn | Webhook mã cũ; lấy mã lại | Không khớp; mã mới | như trên |
| TC-CP-18 | Admin | Xác nhận khi chưa báo chuyển; sau khi báo; tiền đến muộn không / có lý do | 400; 200; 409 / 200 | như trên |
| TC-CP-19 | Gói chưa trả | Ứng viên bỏ gói, mua lại | Gói + vòng + giao dịch huỷ; mua lại 201 | như trên |
| TC-CP-20 | | Doanh thu nguồn `company_practice` | gross = T, phí = tổng phí vòng, tổng các nguồn khớp | như trên |
| TC-CP-21 | Staging có SePay | Chuyển khoản thật đúng mã | Gói `active` trong vài giây | Staging |

## 3. Đặt lịch và vào phòng (C-11)

| ID | Tiền điều kiện | Thao tác | Kết quả mong đợi | Tự động |
| --- | --- | --- | --- | --- |
| TC-CP-30 | Gói `active` | Đặt vòng 2 khi vòng 1 chưa có kết quả | 409 "chưa mở" | `companyPracticeRounds.integration.test.js` |
| TC-CP-31 | | Giờ ngoài lịch / ngày không mở / < 60 phút | 400 | như trên |
| TC-CP-32 | Ứng viên khác đã đặt 19:00 | Đặt 19:00 | 409; 19:00 không có trong danh sách trống | như trên |
| TC-CP-33 | Ứng viên có booking mentor 09:30–10:30 | Đặt vòng 10:00 | 409 trùng lịch | như trên + `bookingConflict.integration.test.js` |
| TC-CP-34 | Vòng `scheduled` đang trong giờ | Ứng viên vào phòng | JWT `room` = phòng của vòng, `moderator: false`; ngoài giờ 403 | như trên |
| TC-CP-35 | | Company Mod vào phòng; công ty khác | `moderator: true`; 404 | như trên |
| TC-CP-36 | | Link khách: đúng / sai / tạo lại / hết hạn | 200 đúng phòng; 403 / 403 / 403 | như trên |
| TC-CP-37 | Vòng bắt đầu sau ~1 giờ | Job nhắc lịch chạy 2 lần | Nhắc ứng viên + công ty đúng 1 lần | như trên |
| TC-CP-38 | Staging có JaaS | Người không có tài khoản mở link khách | Vào đúng phòng của vòng | Staging |

## 4. Ghi kết quả, tiền công ty (CM-06)

| ID | Tiền điều kiện | Thao tác | Kết quả mong đợi | Tự động |
| --- | --- | --- | --- | --- |
| TC-CP-40 | Vòng đã qua giờ bắt đầu | Ghi Đạt | Vòng `done`, vòng kế `open`, clearing công ty = share − phí, ứng viên nhận thông báo | `companyPracticeOutcome.integration.test.js` |
| TC-CP-41 | | Chưa tới giờ / thiếu kết quả / nhận xét ngắn | 409 / 400 / 400 | như trên |
| TC-CP-42 | Vòng có rubric 2 tiêu chí | Chấm thiếu / điểm 6 / tiêu chí lạ / đủ | 400 / 400 / 400 / 200 | như trên |
| TC-CP-43 | | Vòng cuối có kết quả | Gói `completed` | như trên |
| TC-CP-44 | | Công ty vắng | Vòng `open`, xoá giờ, không ghi có | như trên |
| TC-CP-45 | | Ứng viên vắng | `done` + `not_passed`, công ty được ghi có | như trên |
| TC-CP-46 | | Ghi có gọi 3 lần song song | Cộng đúng 1 lần | như trên |
| TC-CP-47 | Vòng quá 48 giờ / mới 10 giờ | Job quét 2 lần | Gắn cờ 1 lần, báo Company Mod + Admin / không gắn | như trên |
| TC-CP-48 | | Hồ sơ năng lực sau vòng có rubric | Nguồn `company_practice`, `level` null, mức không đổi | `companyPracticeProfile.integration.test.js` |
| TC-CP-49 | | Chỉ số ứng viên với công ty A / B; ứng tuyển rồi rút đơn | A có kết quả, B không; đơn có kết quả, rút thì ẩn | như trên |

## 5. Rút tiền, huỷ và hoàn (CM-06, A-06)

| ID | Tiền điều kiện | Thao tác | Kết quả mong đợi | Tự động |
| --- | --- | --- | --- | --- |
| TC-CP-50 | Vòng ghi có quá 3 ngày | Job clearance chạy 2 lần | clearing → available đúng 1 lần | `companyPracticePayout.integration.test.js` |
| TC-CP-51 | Chưa có tài khoản nhận; vượt số dư; < 100.000 | Gửi yêu cầu rút | 400; 409; 400 | như trên |
| TC-CP-52 | | Rút → Admin duyệt → chi | pending → approved → paid, số dư chờ rút về 0, công ty được báo | như trên |
| TC-CP-53 | | Admin từ chối | Trả lại số dư khả dụng | như trên |
| TC-CP-54 | | Payout mentor | Không đổi hành vi | như trên |
| TC-CP-55 | Gói `active`, vòng 1 xong | Admin huỷ gói | Hoàn 666.667 (T − share vòng 1), vòng 2–3 huỷ, tiền công ty giữ nguyên; xác nhận hoàn → `partial_refund` | `companyPracticeCancel.integration.test.js` |
| TC-CP-56 | Vòng bị gắn cờ | Admin mở lại vòng | Vòng `open`, không hoàn | như trên |
| TC-CP-57 | Vòng bị gắn cờ | Admin huỷ vòng; sau đó huỷ gói | Hoàn share vòng đó, mở vòng sau; huỷ gói không hoàn trùng | như trên |
| TC-CP-58 | Công ty có 2 gói đang chạy, 1 gói xong | Admin khoá công ty | 2 gói huỷ, hoàn đúng; gói xong giữ nguyên | như trên |

## 6. Toàn luồng (CP-15)

| ID | Thao tác | Kết quả mong đợi | Tự động |
| --- | --- | --- | --- |
| TC-CP-60 | Khai báo 3 vòng → mua → SePay → 3 vòng có kết quả → clearing → rút, Admin chi | Gói `completed`, số dư công ty = T − phí − đã rút | `companyPracticeFlow.integration.test.js` |
| TC-CP-61 | Truy cập chéo công ty trên 9 API, role khác | 404 / 403 | như trên |
| TC-CP-62 | Q17 và Q20 trên cùng luồng | Như TC-CP-57, TC-CP-58 | như trên |

## 7. Giao diện (frontend)

| ID | Thao tác | Kết quả mong đợi | Tự động |
| --- | --- | --- | --- |
| TC-CP-70 | Hàm thuần: cửa sổ vào phòng, bước tiếp theo, tiến độ, kiểm form quy trình | Đúng quy tắc backend | `frontend/src/app/utils/practice/practiceView.test.js` |
| TC-CP-71 | Loại thông báo `company_practice_*` | Nhãn "Luyện với doanh nghiệp", huỷ / gắn cờ tông coral | `notificationKind.test.js` |
| TC-CP-72 | Ứng viên mua → QR → đặt 3 vòng → vào phòng → xem kết quả | Chạy hết trên staging | Staging (CP-13b) |
| TC-CP-73 | Company Mod soạn quy trình 3 vòng, chấm vòng, tạo link khách, rút tiền | Chạy trên staging với `enterprise@dev.local` | Staging (CP-12a, CP-12b) |
| TC-CP-74 | Admin: xác nhận CK, huỷ + hoàn, xử lý vòng gắn cờ, duyệt payout công ty, xem doanh thu | 5 thao tác thành công | Staging (CP-14) |
