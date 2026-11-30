# ProInterview: Quyết định đã chốt

> Agent đọc file này trước mỗi task. Không hỏi lại những gì đã ghi ở đây.
> Quyết định mới phát sinh khi làm task: ghi vào mục "Nhật ký quyết định mới" ở cuối file, kèm mã task.
> Khi tài liệu và code mâu thuẫn: tin code, rồi ghi đề xuất sửa vào `TASKS.md` mục "Đề xuất thay đổi kế hoạch".

## 14 quyết định đã chốt (18/11/2026)

| # | Câu hỏi | Đã chốt | Lý do |
| --- | --- | --- | --- |
| 1 | Trả tiền lộ trình trọn gói hay từng buổi? | Trọn gói, một `paymentRef` cho cả lộ trình | Đơn ghi "pay for the mentor's learning path"; một QR giống giỏ hàng |
| 2 | Buổi học lại có tính phí? | Miễn phí 1 lần mỗi buổi, tính sẵn trong giá; lần 2 trở đi mentor đề xuất buổi bổ sung có phí | Giữ lời hứa "retaught before moving on" mà không để mentor dạy không giới hạn |
| 3 | Thu nhập mentor ghi khi nào? | Mỗi buổi `done` vào `clearingBalance` | Dùng lại `earningsClearanceJob`; hoàn tiền phần chưa học dễ tính |
| 4 | Phí nền tảng cho lộ trình? | Dùng `Mentor.pricing.platformFeeRate` như booking | Không thêm cấu hình mới |
| 5 | Lộ trình có bắt buộc gắn job post? | Không bắt buộc; có job thì lấy `requiredCompetencies` làm khung | Giảm phụ thuộc vào Job Post, làm Learning Path trước được |
| 6 | Tên role trong code? | `enterprise` → `company_moderator`; giữ `customer`, `moderator` trong DB, đổi nhãn UI thành Candidate, Platform Moderator | Role enterprise chỉ có tài khoản seed (`enterprise@dev.local`), đổi kèm script migrate N-03; hai role kia có dữ liệu thật nên giữ |
| 7 | Mỗi công ty mấy Company Mod? | 1 người cho MVP, model cho phép nhiều | Khớp phạm vi đã chốt 09/11 |
| 8 | Job post có cần duyệt trước khi đăng? | Không; Platform Mod hậu kiểm (ẩn khi bị báo cáo) | Đơn chỉ ghi "hide reported job posts" |
| 9 | Rubric công ty áp dụng lúc nào? | **Đã thay 23/11/2026 (dòng JB-07 ở bảng dưới).** Bản cũ: chỉ khi luyện theo job của công ty đó; luyện tự do vẫn chấm SHRM/DDI | Tránh trộn tiêu chí giữa các công ty |
| 10 | Có đặt deadline theo tuần? | Không; làm theo thứ tự task và cổng giai đoạn, cổng gắn mốc Review | Nhóm chọn lập kế hoạch theo task |
| 11 | Câu hỏi của công ty lấy từ đâu? | **Đã sửa 23/11/2026 (dòng CO-16 ở bảng dưới): thêm tải câu lên theo job, câu doanh nghiệp duyệt xong phải qua Platform Moderator.** Bản cũ: endpoint sinh bộ 8–12 câu nháp theo `roleCategory` (SHRM/DDI), `orgId = companyId`, `source: org_template`, `status: draft`; Company Mod duyệt, sửa hoặc tự thêm câu | Hiện câu hỏi chỉ sinh giữa buổi cho từng ứng viên (`llm_followup`, `orgId: null`) |
| 12 | Luyện theo job dùng câu nào, quota thế nào, user free có được luyện? | **Đã thay 23/11/2026 (dòng JB-06 ở bảng dưới): không còn "Luyện theo job" riêng.** Bản cũ: mọi gói đều luyện được. Free: 3 câu baseline + 2 câu công ty đã duyệt = 5 câu. Pro: thêm 2 câu follow-up LLM = 7 câu. Trừ 1 lượt phỏng vấn như buổi thường | User free vẫn có câu công ty nên chấm rubric có ý nghĩa; câu công ty cố định nên cache video được, chi phí thấp |
| 13 | Giới hạn buổi đánh giá 0đ? | Mỗi ứng viên tối đa 1 buổi 0đ chưa xong cùng lúc và 2 buổi trong 30 ngày; ứng viên vắng thì tính là đã dùng; mentor vắng thì không tính và được đặt lại | Chặn lạm dụng mà vẫn cho thử 2 mentor |
| 14 | Rút đơn thì công ty còn xem snapshot? Email được mời đã có tài khoản khác? | Rút đơn: công ty chỉ còn thấy tên và "Đã rút", snapshot bị ẩn. Email đã có tài khoản role khác: từ chối lời mời, admin mời bằng email công ty khác | Đúng NFR "chỉ chia sẻ khi đồng ý"; `User.role` chỉ có một giá trị nên không trộn quyền ứng viên với quyền xem ứng viên |

## Nguyên tắc thiết kế (áp dụng cho mọi task)

- **Tái dùng, không dựng song song**: Booking cho mọi buổi gặp; đường ray chuyển khoản (SePay + xác nhận tay) cho mọi khoản thu; ModerationItem cho các mục HITL của phỏng vấn. Không thêm cổng thanh toán mới.
- **Mở rộng router có sẵn**, không tạo prefix mới cho cùng domain (ví dụ dùng `/api/mentorship-requests`, không tạo `/api/mentor-requests`).
- **Dùng lại field đã có** trước khi thêm field mới (ví dụ `QuestionBank.status`, `roleCategory`, `promptVersion`).
- **Rubric công ty** dùng status riêng (`pending_review`), không đi qua ModerationItem.
- **Demo** chạy trên staging; production chỉ smoke test.
- **Tên vai trò**: code `customer` / `mentor` / `admin` / `moderator` / `company_moderator`; báo cáo gọi Candidate / Mentor / Admin / Platform Moderator / Company Moderator.

## Nhật ký quyết định mới

> Thêm dòng mới ở cuối. Một dòng một quyết định. Chỉ ghi điều có giá trị lâu dài, không ghi chi tiết tạm thời.

| Ngày | Task | Quyết định | Ai chốt |
| --- | --- | --- | --- |
| 22/11/2026 | DOC-01 | Bản chuẩn của kế hoạch là docs/plan/; docs/capstone/TASKS.md là bản cũ, giữ để tham khảo | Janet |
| 22/11/2026 | DOC-01 | Ngoài mã REQ, có nhãn NEN (*) cho việc dùng chung cả dự án (hạ tầng, quy trình, hồ sơ bắt buộc của môn) | Janet |
| 22/11/2026 | DOC-01 | Mọi task gắn ít nhất một mã REQ; task phát sinh chỉ vào bảng chính qua "Đề xuất thay đổi kế hoạch" do Janet duyệt (trừ `bat-buoc` là sửa nhỏ: người phụ trách tự duyệt, ghi trong PR); việc ngoài đơn V2 chuyển "Hướng phát triển" | Janet |
| 22/11/2026 | AI-14..AI-17, QA-08 | Video avatar chuyển từ D-ID sang ElevenLabs (`POST /v1/flows/video`). Đổi qua `AVATAR_PROVIDER` sau khi AI-14 chứng minh p95 ≤ 130 giây; gỡ D-ID (AI-17) chỉ sau khi QA-08 đo lại đạt. Giữ mirror Cloudinary, cache 180 ngày, fallback giọng trình duyệt cộng ảnh tĩnh. Chấp nhận rủi ro TTS và video cùng một nhà cung cấp | Nhóm |
| 22/11/2026 | DOC-01 | Chia nhóm: phần AI (mọi task AI-*, kể cả màn hình AI-06, AI-07, AI-09, AI-11 và đo avatar QA-08) do Janet làm trọn; Văn làm cặp với Nhi (nhận N-13, JB-11, JB-16, PR-13, QA-07 từ Nhi); Trầm làm riêng (nhận JB-17). Task của Janet và Trầm không giao cho Văn. Review chéo: Văn với Nhi, Trầm với Janet | Janet |
| 23/11/2026 | JB-06 | Thay quyết định 9 và 12: không có chức năng "Luyện theo job" riêng. Câu doanh nghiệp đã duyệt được chèn vào phỏng vấn AI chung: ngẫu nhiên theo `roleCategory`, hoặc theo job ứng viên chọn từ gợi ý "job quan tâm gần đây" trước khi vào phòng. Tối đa 2 câu doanh nghiệp mỗi buổi, cùng một doanh nghiệp, áp dụng mọi gói, trừ 1 lượt như buổi thường | Janet |
| 23/11/2026 | JB-07 | Câu doanh nghiệp chấm SHRM/DDI và thêm rubric của doanh nghiệp đó; câu khác chỉ chấm SHRM/DDI. Chỉ chèn câu nằm trong "câu áp dụng" của rubric đã duyệt và thuộc job đang mở | Janet |
| 23/11/2026 | JB-19 | Hệ thống lưu chỉ số theo từng cặp ứng viên và doanh nghiệp. Doanh nghiệp chỉ xem khi ứng viên ứng tuyển kèm đồng ý (giữ NFR-06, quyết định 14). Trang kết quả buổi ghi rõ câu nào của doanh nghiệp nào | Janet |
| 23/11/2026 | CO-16 | Sửa quyết định 11: doanh nghiệp vừa dùng bộ câu AI sinh nháp, vừa tự tải câu lên theo job. Câu doanh nghiệp đã duyệt phải qua Platform Moderator duyệt mới được dùng (`pending_platform_review`) | Janet |
| 23/11/2026 | AI-18 | Rubric công ty đã duyệt được dùng ẩn danh để thêm ví dụ neo vào prompt chấm SHRM/DDI chung, khi ≥ 3 công ty cùng có tiêu chí cho một năng lực; chỉ áp dụng sau backtest AI-01 không tăng độ lệch và Platform Moderator duyệt. Bảng 6 mức LP-01 giữ nguyên. Công ty đồng ý điều khoản này khi nhận lời mời | Janet |
| 23/11/2026 | DOC-01 | Phạm vi chính thức chuyển sang `REGISTRATION_V3.md` (đơn V3). V3 chỉ sửa nội dung 9 dòng theo các quyết định JB-06, JB-07, JB-19, CO-16, AI-18; 39 chức năng giữ nguyên số lượng và thứ tự nên mã REQ không đổi. `REGISTRATION_V2.md` giữ làm bản cũ | Janet |
| 24/11/2026 | JB-06, JB-07, JB-19, JB-08, JB-09, JB-20 | Nhóm giao lại các task đang chặn tiến độ GĐ 4 cho Văn (trước là Janet và Trầm), bỏ quy ước "task của Janet và Trầm không giao cho Văn" cho các task này. Văn nhận lần lượt, tối đa 2 task `Doing` cùng lúc: JB-06, JB-20 trước | Nhóm |
| 24/11/2026 | JB-17, LP-15, LP-16, LP-17 | Nhóm giao lại cho Văn (trước là Trầm) để đẩy tiến độ; Văn nhận lần lượt, tối đa 2 task `Doing` cùng lúc: JB-17, LP-17 trước. JB-04 (PR #250) và LP-14 (PR #243) đã merge nên chuyển `Done` | Nhóm |
| 24/11/2026 | PR-06 | Câu baseline 1 gắn `communication`, câu 2 gắn `problem_solving`; câu 3 (động lực, mức phù hợp với vị trí) không gắn năng lực nào và không cộng vào hồ sơ, vì không đo năng lực trong bộ LP-01 (chi tiết hóa đề xuất e) | Janet |
| 24/11/2026 | PR-06 | Mức năng lực trên hồ sơ = trung bình có trọng số của 5 điểm AI và 3 điểm mentor gần nhất, điểm mentor hệ số 2; điểm AI quy đổi bằng `aiAnswerToLevel` (dùng điểm moderator nếu đã chấm lại) | Janet |
| 24/11/2026 | PR-06 | Khóa học hoàn thành chỉ được ghi vào danh sách nguồn của năng lực khớp theo từ khóa, không đổi mức, không tính vào số bằng chứng; năng lực chỉ có nguồn khóa học hiện "Chưa đủ dữ liệu" | Janet |
| 24/11/2026 | JB-07 | Nhi nhận JB-07 (trước giao Văn ở dòng 24/11/2026 phía trên) vì Văn đang giữ đủ 2 task `Doing` (JB-17, LP-17) và JB-07 chặn JB-14, JB-19, JB-08. Task dừng ở `Review` cho tới khi có bộ AI-01 để chạy điều kiện "Xong khi" | Nhi |
| 24/11/2026 | QA-05 | Nhi nhận QA-05 (trước giao Văn) vì Văn đang giữ QA-02, QA-03 và QA-05 chặn QA-06, DOC-06. Bổ sung vào `seedStagingDemo.js` sẵn có của Văn, không viết script mới. Task dừng ở `Review` cho tới khi có AI-18 để chạy ý "miner tạo được đề xuất `rubric_anchor`" | Nhi |
| 24/11/2026 | QA-05 | Chuyển QA-05 sang `Done` (thay dòng QA-05 phía trên ghi "dừng ở Review"): seed đã đủ dữ liệu cho AI-18 (3 công ty đồng ý CO-02, rubric đã duyệt chung `problem_solving`) và miner AI-03 tạo được đề xuất từ dữ liệu seed (có test). Ý "miner AI-18 tạo được đề xuất `rubric_anchor`" kiểm lại khi AI-18 xong | Nhi |
| 30/11/2026 | CP-01 | Thêm chức năng Company Interview Practice: doanh nghiệp khai báo đủ các vòng phỏng vấn của một job; mọi Candidate trả phí trọn gói để luyện lần lượt từng vòng. **Mọi vòng là buổi gặp live 1-1 qua Jitsi với người của doanh nghiệp**; Company Moderator là đầu mối, tự phân người nội bộ, không thêm actor | Nhóm |
| 30/11/2026 | CP-01 | Tiền của gói: trọn gói 1 `paymentRef`, chia đều theo LP-09, phí nền tảng `Company.practiceFeeRate` (mặc định 30%), phần còn lại vào số dư công ty (clearing 3 ngày) và rút qua payout do Admin duyệt. Không giảm giá theo gói Pro/Elite | Nhóm |
| 30/11/2026 | CP-01 | Vòng sau mở khi vòng trước có kết quả (đạt hay không đạt); không học lại. Công ty vắng: đặt lại. Ứng viên vắng: vòng xong, `not_passed`. Huỷ gói (Admin): hoàn T − tổng share các vòng đã xong. Mỗi ứng viên 1 gói đang chạy mỗi job | Nhóm |
| 30/11/2026 | CP-01 | Ứng viên đồng ý chia sẻ tên, email, CV đã chọn khi mua gói. Kết quả các vòng là nguồn tham khảo trong Candidate Profile (không đổi level), cộng vào chỉ số ứng viên–công ty; công ty chỉ xem lại trong đơn ứng tuyển khi ứng viên apply kèm đồng ý (giữ quyết định 14, NFR-06) | Nhóm |
| 30/11/2026 | CP-01 | Phạm vi mở rộng thành đơn V4: thêm C-11, CM-05, CM-06, A-06. Giá do công ty đặt, không duyệt trước, Platform Moderator hậu kiểm khi bị báo cáo (như quyết định 8) | Nhóm |
| 30/11/2026 | CP-01 | Phương án buổi gặp (F1): dùng **model riêng `CompanyPracticeRound`** (giờ hẹn, trạng thái, kết quả, tiền nằm trên vòng), **không sửa `Booking`**. Lý do: `Booking.mentorId` bắt buộc, index unique `mentorId + date + timeSlot` sẽ chặn chéo giữa các công ty khi `mentorId` rỗng, `tryCreditMentorForCompletedBooking` không kiểm số bản ghi sửa nên mất tiền âm thầm, khoảng 23 file backend và 19 file frontend giả định có mentor. Chỉ tái dùng: phòng JaaS (`buildJaasMeetingLaunch` với id vòng), hàm chia tiền LP-09, đường ray chuyển khoản + SePay, logic khung giờ của mentor (tách thành hàm thuần). Chống trùng lịch ứng viên phải xét cả Booking lẫn vòng công ty | Nhóm |
| 30/11/2026 | CP-01 | Q17: vòng quá 48 giờ sau giờ kết thúc chưa có kết quả thì `bookingStaleSweepJob` gắn `staleFlaggedAt`, nhắc Company Moderator và báo Admin. Admin chọn (1) coi là công ty vắng, mở lại vòng để ứng viên đặt lịch lại; hoặc (2) huỷ vòng, hoàn `shareAmount` của vòng đó cho ứng viên, mở vòng sau; công ty không nhận tiền vòng huỷ | Nhóm |
| 30/11/2026 | CP-01 | Q19: Company Moderator vào phòng bằng tài khoản (vai thứ ba `company` trong MeetingRoom, là moderator phòng). Người nội bộ của công ty vào bằng link khách có token ký theo từng vòng, hết hạn 2 giờ sau giờ kết thúc; Company Moderator tạo lại được (link cũ mất hiệu lực) | Nhóm |
| 30/11/2026 | CP-01 | Q20: job `closed` hoặc công ty `suspended` thì ngừng bán gói mới. Job `closed`: gói đang chạy tiếp tục. Công ty `suspended`: Admin huỷ các gói đang chạy, hoàn T − tổng share các vòng đã xong | Nhóm |
| 30/11/2026 | CP-17 | Phạm vi chính thức chuyển sang đơn V4 (43 chức năng + 6 NFR) | Janet |
