# Hướng dẫn sử dụng: Luyện quy trình phỏng vấn với doanh nghiệp

> CP-18 (đơn V4: C-11, CM-05, CM-06, A-06). Bản chữ để chép vào User Manual (TESTING_RELEASE.md mục VI.3). Ảnh chụp màn hình bổ sung ở DOC-06 sau khi chạy trên staging.

Doanh nghiệp đối tác mở bán quy trình phỏng vấn thật của một tin tuyển dụng (ví dụ 3 vòng: HR, kỹ thuật, quản lý). Ứng viên trả một lần cho cả gói và luyện lần lượt từng vòng qua video với người của doanh nghiệp. Đây là buổi luyện tập, không phải vòng tuyển dụng.

## 1. Company Moderator

### 1.1 Mở bán quy trình cho một tin tuyển dụng
1. Vào **Tin tuyển dụng**, bấm **Quy trình luyện** ở dòng của tin.
2. Bấm **Thêm vòng**, nhập tên vòng, thời lượng (15–240 phút), mô tả; chọn rubric đã duyệt nếu muốn chấm theo rubric. Đổi thứ tự bằng nút lên / xuống (tối đa 10 vòng).
3. Nhập **giá trọn gói**. Nền tảng không thu phí gói luyện: công ty nhận đủ giá gói, chia theo từng vòng. Tiền của mỗi vòng vào số dư công ty sau khi vòng có kết quả và rút được sau 3 ngày.
4. Mở **lịch**: thêm giờ cho từng thứ trong tuần, thêm khung giờ theo ngày cụ thể hoặc ngày nghỉ. Mỗi khung giờ chỉ một ứng viên đặt.
5. Bấm **Lưu và mở bán**. Có thể **Chép quy trình từ tin khác** rồi chỉnh lại (bản chép luôn chưa mở bán).

### 1.2 Phỏng vấn và chấm vòng
1. Vào **Gói luyện phỏng vấn**. Tab theo trạng thái; dòng cần xử lý hiện "Cần ghi kết quả" hoặc "Quá 48 giờ chưa ghi kết quả".
2. Mở gói: xem tên, email và CV ứng viên đã chọn.
3. Với vòng đã đặt lịch:
   - **Tạo link khách** và gửi cho người phỏng vấn nội bộ (link hết hạn 2 giờ sau giờ kết thúc; tạo lại thì link cũ hết hiệu lực).
   - **Vào phòng** từ 15 phút trước giờ bắt đầu.
   - Sau buổi: **Ghi kết quả** (Đạt / Chưa đạt, tên người phỏng vấn, nhận xét, điểm rubric 0–5 nếu có).
   - Nếu công ty không phỏng vấn được: **Công ty vắng** (vòng mở lại cho ứng viên đặt giờ khác). Ứng viên không vào: **Ứng viên vắng** (vòng tính Chưa đạt).
4. Vòng quá 48 giờ không có kết quả sẽ bị gắn cờ và Admin xử lý.

### 1.3 Số dư và rút tiền
1. Vào **Số dư gói luyện**. Tiền mỗi vòng có kết quả chờ 3 ngày rồi vào **khả dụng**.
2. Lưu **tài khoản nhận tiền**, nhập số tiền (tối thiểu 100.000đ), bấm **Gửi yêu cầu rút**. Admin duyệt và chuyển khoản; bị từ chối thì tiền trở lại số dư khả dụng.

## 2. Ứng viên

1. Mở một tin tuyển dụng có khối **Luyện quy trình phỏng vấn**, xem các vòng và giá.
2. Bấm **Mua gói luyện**, chọn CV gửi doanh nghiệp, tích đồng ý chia sẻ (tên, email, CV, kết quả các vòng), bấm **Mua gói và thanh toán**.
3. Ở trang gói, bấm **Lấy mã chuyển khoản**, quét QR, chuyển đúng số tiền và nội dung mã PI trong 15 phút. Bấm **Tôi đã chuyển khoản**. Trang tự chuyển sang "Đang luyện" khi tiền về. Chưa trả có thể **Bỏ gói chưa thanh toán**.
4. Ở vòng đang mở, bấm **Chọn giờ cho vòng này**, chọn khung giờ, bấm **Đặt lịch**. Vòng sau chỉ mở khi vòng trước có kết quả.
5. Tới giờ, bấm **Vào phòng phỏng vấn** (mở từ 15 phút trước).
6. Xem **kết quả, nhận xét, điểm rubric** của từng vòng ở trang gói. Kết quả là nguồn tham khảo trong hồ sơ năng lực và chỉ đến doanh nghiệp trong đơn ứng tuyển khi bạn ứng tuyển và đồng ý.
7. Danh sách gói: menu tài khoản > **Gói luyện với doanh nghiệp**.

## 3. Người phỏng vấn nội bộ (khách)

1. Mở link Company Moderator gửi.
2. Nhập tên hiển thị, bấm **Vào phòng**. Link chỉ vào được đúng phòng của vòng đó, trong khung giờ của vòng.

## 4. Admin

1. Vào **Gói luyện công ty**:
   - **Chờ đối soát**: xác nhận gói ứng viên đã báo chuyển; **Xác nhận ngoại lệ** khi chưa báo hoặc **Hết hạn** (tiền đến muộn) kèm lý do sau khi đối chiếu sao kê.
   - **Gói luyện**: lọc "Chỉ gói có vòng bị gắn cờ"; với vòng gắn cờ chọn **Mở lại** (coi là công ty vắng) hoặc **Huỷ vòng, hoàn tiền**; **Huỷ gói** hiện trước số tiền hoàn (giá trừ phần các vòng đã xong).
   - **Hoàn tiền**: chuyển khoản hoàn cho ứng viên rồi **Đã chuyển khoản hoàn** với mã giao dịch.
2. **Rút tiền**: dòng "Công ty: …" là yêu cầu rút tiền gói luyện; duyệt, đánh dấu đã chi hoặc từ chối như rút tiền mentor.
3. Khoá công ty ở **Công ty** sẽ huỷ mọi gói đang chạy của công ty và tạo khoản hoàn.
4. **Phân tích** > doanh thu theo nguồn có dòng "Gói luyện công ty".
