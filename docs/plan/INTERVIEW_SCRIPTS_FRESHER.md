# Kịch bản phỏng vấn AI có cấu trúc cho Fresher (InterviewScript v1)

> Trạng thái: **bản đề xuất 09/12/2026, chờ Janet duyệt nội dung**. Sau khi duyệt, đây là dữ liệu seed cho IV-01 (Skill, RoleSkillProfile), IV-02/IV-03 (QuestionBank), IV-04 (InterviewScript) và IV-10 (InterviewPromptLine).
> File này **thay mục 3.1** của `SPEC_AI_INTERVIEW_REVAMP.md` và **bổ sung field** cho mục 4 (xem mục 10 ở dưới).
> Phạm vi: chỉ **fresher**, 3 vai trò: Frontend Developer, Backend Developer, Software Tester (QA).
> Mọi câu chữ trong file (câu hỏi, lời dẫn của avatar) là nội dung **đã duyệt** khi Janet duyệt file. Agent seed **nguyên văn**, không tự sửa câu chữ, không thêm placeholder kiểu `{tên}` vào câu hỏi (câu có biến không cache video được).

---

## 1. Cơ sở thực tế và quyết định thiết kế

| # | Thực tế (nguồn ở mục 13) | Quyết định cho ProInterview |
| --- | --- | --- |
| R1 | Phỏng vấn có cấu trúc: mọi ứng viên cùng vị trí được hỏi bộ câu chuẩn bị trước, cùng thứ tự, chấm bằng cùng một thang có mô tả sẵn câu trả lời chấp nhận được (Criteria, OPM, SHRM) | Mỗi vai trò 1 kịch bản cố định thứ tự phần; mỗi câu có `answerGuide` và thang chấm 0 đến 5 có mô tả mức (mục 4) |
| R2 | Phân tích tổng hợp Sackett và cộng sự (2022): phỏng vấn có cấu trúc là phương pháp dự báo hiệu quả công việc tốt nhất, khoảng 0,42, gấp đôi phỏng vấn không cấu trúc (0,19) | Lý do nên làm kịch bản thay vì để AI hỏi tự do; dùng làm luận điểm khi bảo vệ |
| R3 | Phỏng vấn có cấu trúc gồm câu chính và **câu đào sâu (probe) chuẩn bị trước**; người phỏng vấn được hướng dẫn hỏi rõ khi ứng viên nói "chúng em đã làm" hoặc trả lời mơ hồ | Có bộ **câu đào sâu chung đã duyệt** (mục 3.3). AI chỉ chọn câu nào để hỏi, không sinh câu mới. Thay cho follow-up LLM |
| R4 | Buổi phỏng vấn chuẩn có 3 phần: mở đầu (chào, giới thiệu thể thức, thời lượng, cho biết cuối buổi được hỏi), thân bài (câu đã chuẩn bị), kết thúc (ứng viên đặt câu hỏi, cảm ơn, báo bước tiếp theo) | Lời dẫn của avatar (mục 3) làm đủ các việc này |
| R5 | DDI Targeted Selection dùng câu hỏi hành vi theo năng lực và phương pháp STAR (Tình huống/Nhiệm vụ, Hành động, Kết quả) | Phần hành vi chấm theo mức đầy đủ của STAR (mục 4.2) |
| R6 | Fresher ít kinh nghiệm làm việc: nên kết hợp câu **tình huống giả định** ("nếu... bạn sẽ làm gì") với câu hành vi; ví dụ được phép lấy từ đồ án, hoạt động sinh viên, thực tập | Ngân hàng hành vi có cả `behavioral` và `situational`; mọi câu ghi rõ được lấy ví dụ từ đồ án |
| R7 | Tuyển IT ở Việt Nam thường 2 đến 3 vòng: HR sàng lọc, phỏng vấn kỹ thuật, rồi coding test hoặc bài tập về nhà. Vòng kỹ thuật là nơi fresher rớt nhiều nhất | Buổi AI gộp ý của vòng HR và vòng kỹ thuật. **Không có viết code trực tiếp** (phỏng vấn bằng giọng nói); câu kỹ thuật hỏi khái niệm, cách xử lý tình huống, kinh nghiệm dự án |
| R8 | Trọng tâm kỹ thuật fresher: Backend (thiết kế RESTful API, index, caching, concurrency); Frontend (lifecycle component, Virtual DOM, state, hiệu năng); QA (thiết kế test case, automation, báo bug). Công ty outsource hỏi nhiều SQL, API, debug thực tế | Danh sách skill và câu hỏi ở mục 6 đến 8 theo đúng các trọng tâm này |
| R9 | Lương fresher 2026 (CareerLink): Frontend 9 đến 16 triệu, Backend 10 đến 18 triệu, QA/Tester 8 đến 14 triệu | Khoảng lương và độ khó tính riêng theo vai trò (mục 5) |
| R10 | Với vị trí entry level, chuyện lương thường được bàn khi có offer, không phải câu hỏi chấm điểm | Mức lương mong muốn là **thông tin nhập ở màn cài đặt**, dùng để chọn độ khó; avatar không hỏi lương trong buổi |
| R11 | Dự án cá nhân hoàn chỉnh, có mô tả vấn đề, stack, vai trò và kết quả được nhà tuyển dụng coi là bằng chứng mạnh nhất của fresher | Phần CV hỏi đúng 4 ý: vấn đề, phần việc của bạn, công nghệ, kết quả |

---

## 2. Khung kịch bản chung

### 2.1 Các phần và số câu

| Thứ tự | Stage | Mục đích | Free | Pro | Chấm điểm | Thời gian trả lời mỗi câu |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `opening` | Làm quen, nghe ứng viên tự giới thiệu và động lực | 1 | 1 | Có, trọng số 0,5 (chỉ giao tiếp và động lực) | 120 giây |
| 2 | `cv_experience` | Kiểm chứng kinh nghiệm thật trong CV | 1 | 1 | Có | 180 giây |
| 3 | `technical` | Kiến thức chuyên môn theo skill khớp CV/JD | 2 | 3 | Có | 150 giây |
| 4 | `behavioral` | Năng lực làm việc (DDI/SHRM), hành vi và tình huống | 1 | 2 | Có | 180 giây |
| 5 | `company` | Câu doanh nghiệp (JB-06, JB-07) | 0 đến 2 | 0 đến 2 | Có, thêm rubric doanh nghiệp | 180 giây |
| 6 | `closing` | Ứng viên tập đặt câu hỏi cho nhà tuyển dụng | 1 | 1 | Không chấm điểm; moderator nhận xét ngắn | 90 giây |

- Câu chấm điểm (không tính câu doanh nghiệp): **Free 5, Pro 7**.
- Thời lượng ước tính: Free khoảng 18 đến 22 phút, Pro khoảng 25 đến 30 phút (gồm lời dẫn của avatar).
- Hết giờ trả lời: avatar đọc `time_up` rồi sang câu kế. Còn 30 giây: hiện đồng hồ trên màn hình, avatar không nói gì.
- Phần `closing`: avatar **không trả lời** câu hỏi của ứng viên (không được sinh chữ trong phiên). Câu hỏi được đổi thành bài tập: ứng viên nêu 1 đến 2 câu sẽ hỏi nhà tuyển dụng. Moderator nhận xét câu hỏi đó có hay không trong feedback.

### 2.2 Luật chọn câu theo độ khó (dùng trong plan builder)

| Khoảng lương (mục 5) | `technical` Free | `technical` Pro (thêm) | `behavioral` Free | `behavioral` Pro (thêm) |
| --- | --- | --- | --- | --- |
| `basic` | basic, standard | standard | basic | standard |
| `standard` | standard, standard | advanced | standard | situational standard |
| `advanced` | standard, advanced | advanced | standard | situational advanced |

- Câu kỹ thuật đầu tiên luôn dễ hơn hoặc bằng câu sau (tăng dần, giúp ứng viên ổn định tâm lý).
- Hai câu kỹ thuật trong một buổi **không cùng skill**, trừ khi vai trò chỉ khớp được 1 skill.
- Ưu tiên skill theo nhóm A (có trong CV và JD), B (JD yêu cầu, CV không có), C (trong CV và thuộc vai trò). Không có JD thì dùng nhóm C, rồi skill `isCore` có trọng số cao nhất.
- Phần `behavioral` chọn năng lực có trọng số cao nhất của vai trò mà ứng viên chưa gặp trong 3 buổi gần nhất.

---

## 3. Lời dẫn của avatar (`InterviewPromptLine`)

Xưng "tôi", gọi "bạn". Giọng trung tính, không khen chê câu trả lời trong buổi (giữ khách quan như phỏng vấn có cấu trúc). Mỗi dòng là 1 video cache cho từng avatar.

### 3.1 Lời dẫn theo phần

| Key | Lúc phát | Câu chữ |
| --- | --- | --- |
| `greeting` | Mở phòng | Xin chào, tôi là người phỏng vấn ảo của ProInterview. Cảm ơn bạn đã tham gia buổi luyện phỏng vấn hôm nay. |
| `format_intro` | Sau `greeting` | Buổi phỏng vấn gồm các phần: giới thiệu bản thân, trao đổi về CV, câu hỏi chuyên môn và câu hỏi về cách bạn làm việc. Mỗi câu bạn có khoảng hai đến ba phút để trả lời, thời gian còn lại hiện trên màn hình. Nếu cần nghe lại câu hỏi, bạn chỉ cần nói: nhắc lại giúp tôi. Chúng ta bắt đầu nhé. |
| `to_cv` | Trước `cv_experience` | Cảm ơn bạn. Bây giờ chúng ta sẽ trao đổi về những gì bạn đã ghi trong CV. |
| `to_technical` | Trước `technical` | Tiếp theo là phần câu hỏi chuyên môn. Bạn hãy giải thích bằng lời của mình, và lấy ví dụ từ dự án bạn đã làm nếu có. |
| `to_behavioral` | Trước `behavioral` | Phần tiếp theo giúp tôi hiểu cách bạn làm việc. Với câu hỏi về trải nghiệm, bạn hãy kể một tình huống cụ thể: bối cảnh lúc đó, việc chính bạn đã làm, và kết quả ra sao. Bạn có thể lấy ví dụ từ đồ án, thực tập hay hoạt động ở trường. |
| `to_company` | Trước `company` | Câu hỏi tiếp theo do doanh nghiệp đối tác của ProInterview cung cấp cho vị trí này. |
| `to_closing` | Trước `closing` | Chúng ta đã đi qua các phần chính của buổi phỏng vấn. |
| `closing_thanks` | Sau câu `closing` | Cảm ơn bạn đã dành thời gian cho buổi phỏng vấn hôm nay. Câu trả lời của bạn sẽ được chuyên gia của ProInterview xem xét, và bạn sẽ nhận thông báo khi có kết quả. Chúc bạn một ngày tốt lành. |
| `next_question` | Giữa hai câu trong cùng phần | Cảm ơn bạn. Chúng ta sang câu tiếp theo. |
| `time_up` | Hết giờ trả lời | Thời gian cho câu này đã hết. Chúng ta sang câu tiếp theo nhé. |

### 3.2 Lời nhắc khi im lặng (dùng cho mục 6 của SPEC)

| Key | Câu chữ |
| --- | --- |
| `silence_check` | Bạn có nghe rõ câu hỏi của tôi không? |
| `repeat_intro` | Tôi xin nhắc lại câu hỏi. |
| `move_next` | Không sao, chúng ta sẽ chuyển sang câu tiếp theo. |
| `mic_issue` | (chỉ hiện chữ trên màn hình, không phát video) Hệ thống chưa nhận được âm thanh từ micro. Bạn hãy kiểm tra quyền micro của trình duyệt. |

### 3.3 Câu đào sâu chung đã duyệt (P1, IV-15)

Mỗi câu chính hỏi tối đa **1** câu đào sâu, chỉ ở phần `cv_experience`, `technical`, `behavioral`. AI chỉ được **chọn key** dưới đây dựa trên câu trả lời (ví dụ thiếu kết quả thì chọn `probe_result`), không sinh câu mới. Câu đào sâu không có điểm riêng; nội dung được gộp vào câu chính khi chấm.

| Key | Dùng khi | Câu chữ |
| --- | --- | --- |
| `probe_own_role` | Ứng viên chỉ nói "nhóm em", "chúng em" | Trong phần đó, việc nào là do chính bạn làm? |
| `probe_result` | Thiếu kết quả | Kết quả cuối cùng ra sao, và bạn rút ra được điều gì? |
| `probe_example` | Trả lời lý thuyết, không có ví dụ | Bạn có thể cho một ví dụ cụ thể từ dự án bạn đã làm không? |
| `probe_why` | Nêu cách làm nhưng không có lý do | Vì sao bạn chọn cách làm đó? |
| `probe_alternative` | Câu kỹ thuật đã đúng ý chính | Nếu làm lại, bạn có cách nào tốt hơn không, và đánh đổi là gì? |

---

## 4. Thang chấm 0 đến 5 có mô tả mức

Mức **3 là đạt yêu cầu fresher**. Câu `no_response` mặc định 0, moderator có quyền giữ hay sửa. Thang này chấm trên từng câu; khi ghi vào năng lực thì quy đổi theo bộ tiêu chí LP-01 và hiệu chỉnh AI-01 đang có (không đổi công thức quy đổi).

### 4.1 Câu kỹ thuật (`technical_concept`, `technical_scenario`)

| Điểm | Mô tả |
| --- | --- |
| 0 | Không trả lời, hoặc lạc đề hoàn toàn |
| 1 | Hiểu sai khái niệm cốt lõi |
| 2 | Nêu được định nghĩa nhưng thiếu ý quan trọng hoặc có chỗ sai |
| 3 | Đúng các ý chính trong `answerGuide.keyPoints`, giải thích rõ, có ví dụ đơn giản |
| 4 | Như mức 3, có ví dụ từ dự án thật và nêu được lỗi hay gặp hoặc lưu ý khi dùng |
| 5 | Như mức 4, nêu được đánh đổi hoặc so sánh cách làm khác, lập luận chặt |

### 4.2 Câu hành vi (`behavioral`, theo STAR)

| Điểm | Mô tả |
| --- | --- |
| 0 | Không trả lời, hoặc không đưa ra tình huống nào |
| 1 | Nói chung chung ("em thường...", "em luôn..."), không có tình huống cụ thể |
| 2 | Có tình huống nhưng thiếu hành động của chính ứng viên hoặc thiếu kết quả |
| 3 | Đủ tình huống, hành động của bản thân, kết quả; hành động hợp lý |
| 4 | Như mức 3, hành động thể hiện rõ năng lực được hỏi, kết quả cụ thể (con số, mốc thời gian, phản hồi) |
| 5 | Như mức 4, có bài học rút ra và cho thấy đã áp dụng lại |

### 4.3 Câu tình huống (`situational`)

| Điểm | Mô tả |
| --- | --- |
| 0 | Không trả lời |
| 1 | Cách xử lý gây hại (che giấu lỗi, đổ lỗi, bỏ mặc) |
| 2 | Có hướng xử lý nhưng thiếu bước quan trọng (không trao đổi với ai, không kiểm tra lại) |
| 3 | Xử lý hợp lý, có trao đổi với người liên quan, có bước tiếp theo rõ |
| 4 | Như mức 3, cân nhắc được ảnh hưởng tới nhóm, người dùng, tiến độ |
| 5 | Như mức 4, nêu được phương án dự phòng và cách tránh lặp lại |

### 4.4 Câu mở đầu và phần CV

| Điểm | Mở đầu (`opening`) | Phần CV (`cv_experience`) |
| --- | --- | --- |
| 0 | Không trả lời | Không trả lời |
| 1 | Rời rạc, kể lại thông tin cá nhân không liên quan | Không nói được mình làm gì trong dự án |
| 2 | Có nội dung nhưng dài dòng, không có ý chính | Kể dự án nhưng mơ hồ về phần việc của mình |
| 3 | Mạch lạc: học gì, kỹ năng nổi bật, vì sao chọn vị trí | Nói rõ bài toán, phần việc của mình, công nghệ, kết quả |
| 4 | Như mức 3, gắn được kỹ năng với yêu cầu vị trí | Như mức 3, giải thích được quyết định kỹ thuật và khó khăn đã vượt qua |
| 5 | Như mức 4, ngắn gọn trong thời gian cho phép, thể hiện định hướng rõ | Như mức 4, đánh giá được điểm chưa tốt và cách cải thiện |

---

## 5. Khoảng lương và độ khó theo vai trò

Ứng viên chọn mức lương mong muốn ở màn cài đặt (không hỏi trong buổi). Mốc chia dựa trên dải lương fresher ở R9, chia làm 3 đoạn gần đều.

| Vai trò | `basic` | `standard` | `advanced` | Ngoài phạm vi fresher |
| --- | --- | --- | --- | --- |
| Frontend Developer | dưới 11 triệu | 11 đến 14 triệu | trên 14 đến 20 triệu | trên 20 triệu |
| Backend Developer | dưới 12 triệu | 12 đến 15 triệu | trên 15 đến 22 triệu | trên 22 triệu |
| Software Tester | dưới 10 triệu | 10 đến 12 triệu | trên 12 đến 18 triệu | trên 18 triệu |

- "Ngoài phạm vi fresher": vẫn tạo buổi với độ khó `advanced`, màn cài đặt hiện "Mức lương này thường dành cho vị trí có kinh nghiệm. ProInterview hiện hỗ trợ luyện phỏng vấn cho fresher, buổi phỏng vấn sẽ dùng bộ câu khó nhất."
- Mốc lương lưu trong `RoleSkillProfile.salaryBands` để admin sửa khi thị trường đổi, không viết cứng trong code.

---

## 6. Ngân hàng câu dùng chung cho mọi vai trò

Cột "Loại": `opening`, `cv`, `behavioral`, `situational`, `closing`. Cột "Năng lực": key năng lực (mục 6.4).

### 6.1 Mở đầu (`opening`)

| ID | Câu hỏi | Ý chính mong đợi | Dấu hiệu yếu |
| --- | --- | --- | --- |
| OP-01 | Bạn hãy giới thiệu ngắn gọn về bản thân trong khoảng hai phút: quá trình học, kỹ năng nổi bật nhất, và lý do bạn ứng tuyển vị trí này. | Ngành học và trường; 1 đến 2 kỹ năng hoặc dự án nổi bật; lý do chọn vị trí gắn với kỹ năng | Đọc lại CV; kể chuyện gia đình, sở thích không liên quan; không nêu lý do |
| OP-02 | Vì sao bạn chọn theo đuổi vị trí này, và bạn đã chuẩn bị những gì để sẵn sàng cho nó? | Động lực cụ thể; việc đã làm để chuẩn bị (học, dự án, thực tập, chứng chỉ) | Chỉ nói "vì lương cao", "vì dễ xin việc"; không có hành động chuẩn bị |

OP-02 dùng khi ứng viên đã gặp OP-01 trong 3 buổi gần nhất.

### 6.2 Phần CV chung (`cv_experience`)

| ID | Câu hỏi | Dùng khi | Ý chính mong đợi | Dấu hiệu yếu |
| --- | --- | --- | --- | --- |
| CV-GEN-01 | Trong CV, dự án nào bạn tâm đắc nhất? Bạn hãy nói rõ dự án giải quyết vấn đề gì, phần việc do chính bạn làm, công nghệ bạn dùng, và kết quả đạt được. | Không có skill nào khớp nhóm A hoặc C có câu CV riêng | Đủ 4 ý: vấn đề, phần việc của mình, công nghệ, kết quả | Chỉ nói "nhóm em làm"; không nói được kết quả |
| CV-GEN-02 | Trong quá trình làm dự án bạn vừa nhắc tới, khó khăn kỹ thuật lớn nhất bạn gặp là gì, và bạn đã xử lý nó như thế nào? | Dự phòng khi CV-GEN-01 đã dùng gần đây | Mô tả lỗi hoặc vấn đề cụ thể; cách tìm nguyên nhân; cách xử lý; kết quả | "Không gặp khó khăn gì"; chỉ nói "lên mạng tìm" |

Câu CV gắn skill riêng của từng vai trò nằm ở mục 7.2, 8.2, 9.2.

### 6.3 Phần hành vi và tình huống (`behavioral`)

| ID | Loại | Năng lực | Độ khó | Câu hỏi | Ý chính mong đợi | Dấu hiệu yếu |
| --- | --- | --- | --- | --- | --- | --- |
| BH-01 | behavioral | `learning_agility` | basic | Hãy kể về một lần bạn phải tự học một công nghệ hoặc công cụ mới trong thời gian ngắn để kịp làm một việc. Bạn đã học như thế nào? | Bối cảnh và hạn chót; cách học có kế hoạch (tài liệu chính thức, làm thử, hỏi người khác); áp dụng được vào việc thật | Không có ví dụ; chỉ "xem video trên mạng" mà không có kết quả |
| BH-02 | behavioral | `planning_organizing` | basic | Hãy kể về một lần bạn phải xử lý nhiều hạn chót cùng lúc, ví dụ đồ án, bài thi và việc làm thêm. Bạn sắp xếp công việc ra sao? | Liệt kê việc; ưu tiên theo hạn và mức quan trọng; chia nhỏ việc; báo sớm khi có rủi ro; kết quả | Thức đêm làm dồn, không có cách ưu tiên; trễ hạn mà không báo |
| BH-03 | behavioral | `learning_agility` | basic | Hãy kể về một lần bạn nhận góp ý thẳng thắn, thậm chí là bị chê, từ giảng viên, mentor hoặc trưởng nhóm. Bạn đã phản ứng và làm gì sau đó? | Tiếp nhận bình tĩnh; hỏi rõ điểm chưa tốt; sửa cụ thể; kết quả sau khi sửa | Đổ lỗi cho người góp ý; không thay đổi gì |
| BH-04 | behavioral | `collaboration` | standard | Hãy kể về một lần trong đồ án nhóm có thành viên không hoàn thành phần việc đúng hạn. Bạn đã làm gì? | Tìm hiểu nguyên nhân; trao đổi trực tiếp, tôn trọng; điều chỉnh phân công hoặc hỗ trợ; báo người phụ trách khi cần; kết quả cho nhóm | Tự làm thay hết trong im lặng; nói xấu sau lưng; mặc kệ |
| BH-05 | behavioral | `problem_solving` | standard | Hãy kể về lỗi hoặc vấn đề khó nhất bạn từng gặp khi làm dự án. Bạn đã tìm ra nguyên nhân bằng cách nào? | Mô tả triệu chứng; cách khoanh vùng (log, debug, tái hiện, thử từng phần); nguyên nhân thật; cách sửa và phòng lặp lại | Sửa thử may rủi; không biết nguyên nhân vẫn cho là xong |
| BH-06 | behavioral | `ownership` | standard | Hãy kể về một lần bạn chủ động làm một việc không ai giao cho bạn, vì thấy nó cần thiết cho nhóm hoặc dự án. | Nhận ra vấn đề; chủ động đề xuất hoặc làm; trao đổi với nhóm; kết quả tạo ra | Không có ví dụ; việc làm thêm không liên quan tới mục tiêu chung |
| BH-07 | behavioral | `communication` | standard | Hãy kể về một lần bạn phải giải thích một vấn đề kỹ thuật cho người không chuyên, ví dụ khách hàng, giảng viên khác ngành hoặc bạn trong nhóm làm nội dung. Bạn đã làm thế nào để họ hiểu? | Xác định người nghe biết gì; dùng ví dụ, hình ảnh; kiểm tra lại người nghe đã hiểu; kết quả | Dùng toàn thuật ngữ; cho rằng người nghe "không hiểu là do họ" |
| BH-08 | behavioral | `ownership` | advanced | Hãy kể về một lần bạn mắc lỗi ảnh hưởng tới nhóm hoặc người khác. Bạn đã xử lý và rút ra điều gì? | Nhận lỗi rõ ràng; báo sớm; khắc phục; thay đổi cách làm để không lặp lại | Không nhận lỗi; kể lỗi "giả" như "em quá cầu toàn" |
| SI-01 | situational | `quality_orientation` | standard | Giả sử sắp tới hạn bàn giao, bạn phát hiện tính năng mình làm còn một lỗi nhỏ mà chưa ai biết. Bạn sẽ làm gì? | Báo trưởng nhóm ngay, nói rõ mức ảnh hưởng; đề xuất phương án (sửa nhanh, bàn giao kèm ghi chú, dời); không che giấu | Im lặng bàn giao; tự ý dời hạn không báo |
| SI-02 | situational | `learning_agility` | standard | Giả sử bạn được giao một task dùng công nghệ bạn chưa từng dùng, hạn là ba ngày. Bạn sẽ lên kế hoạch như thế nào? | Ước lượng và chia nhỏ; học phần tối thiểu cần dùng; làm bản thử sớm; báo tiến độ và rủi ro sớm; biết hỏi người có kinh nghiệm | Học lý thuyết hết rồi mới làm; ngày cuối mới báo không kịp |
| SI-03 | situational | `collaboration` | advanced | Giả sử bạn không đồng ý với cách làm mà trưởng nhóm hoặc anh chị senior đã chọn. Bạn sẽ xử lý ra sao? | Tìm hiểu lý do của họ; trình bày quan điểm bằng dữ liệu, ví dụ; tôn trọng quyết định cuối; vẫn làm tốt phần việc | Làm theo ý mình; tranh cãi gay gắt; im lặng rồi làm qua loa |
| SI-04 | situational | `communication` | advanced | Giả sử khách hàng hoặc người dùng phản ánh tính năng bạn làm "không dùng được", nhưng bạn kiểm tra thấy chạy đúng theo yêu cầu. Bạn sẽ làm gì? | Lắng nghe, hỏi rõ bối cảnh; tái hiện theo cách người dùng làm; phân biệt lỗi và hiểu lầm yêu cầu; báo người phụ trách; cập nhật yêu cầu hoặc hướng dẫn | Khẳng định "lỗi do người dùng"; bỏ qua phản ánh |

### 6.4 Năng lực dùng trong kịch bản

Agent ánh xạ key dưới đây sang key có sẵn trong bộ tiêu chí LP-01 (`config/`). Key nào LP-01 chưa có thì ghi vào "Đề xuất thay đổi kế hoạch", không tự thêm vào LP-01.

| Key | Tên hiển thị | Gợi ý ánh xạ SHRM/DDI |
| --- | --- | --- |
| `communication` | Giao tiếp | Communication |
| `collaboration` | Hợp tác làm việc nhóm | Relationship Management, Collaboration |
| `problem_solving` | Giải quyết vấn đề | Critical Evaluation, Decision Making |
| `learning_agility` | Tự học và thích nghi | Learning Agility, Adaptability |
| `ownership` | Chủ động và trách nhiệm | Initiating Action, Ethical Practice |
| `quality_orientation` | Chú trọng chất lượng | Quality Orientation |
| `planning_organizing` | Lập kế hoạch và quản lý thời gian | Planning and Organizing |

### 6.5 Kết thúc (`closing`)

| ID | Câu hỏi | Moderator nhận xét theo |
| --- | --- | --- |
| CL-01 | Trước khi kết thúc, giả sử đây là buổi phỏng vấn thật với nhà tuyển dụng, bạn sẽ hỏi họ một đến hai câu gì về vị trí hoặc công việc? | Câu hỏi có cho thấy ứng viên tìm hiểu công việc không (quy trình làm việc, công nghệ, cách đánh giá thử việc, lộ trình học). Tránh hỏi ngay lương thưởng hay ngày nghỉ ở câu đầu tiên |

---

## 7. Vai trò Frontend Developer (fresher)

### 7.1 `RoleSkillProfile`

| Skill key | Tên | Loại | Trọng số | Lõi | Alias gợi ý (để khớp CV/JD) |
| --- | --- | --- | --- | --- | --- |
| `fe_html_css` | HTML, CSS và responsive | technical | 0,15 | Có | html, html5, css, css3, scss, sass, tailwind, bootstrap, responsive, flexbox, grid |
| `js_core` | JavaScript cốt lõi | technical | 0,25 | Có | javascript, js, es6, ecmascript, typescript, ts |
| `fe_react` | React | technical | 0,25 | Có | react, reactjs, react.js, hooks, redux, next.js, nextjs |
| `web_http_api` | HTTP và gọi API | technical | 0,15 | Có | rest, restful, api, axios, fetch, http, json |
| `fe_performance` | Trình duyệt và hiệu năng web | technical | 0,10 | Không | performance, lighthouse, lazy load, seo, web vitals |
| `git` | Git và làm việc nhóm | technical | 0,10 | Không | git, github, gitlab, bitbucket |
| Năng lực ưu tiên | `problem_solving`, `communication`, `learning_agility` | competency | | | |

### 7.2 Câu CV theo skill (`cv_experience`)

| ID | Skill | Câu hỏi |
| --- | --- | --- |
| CV-FE-01 | `fe_react` | Trong CV bạn có ghi đã làm việc với React. Hãy kể về một màn hình hoặc tính năng bạn đã tự làm bằng React: nó làm gì, bạn quản lý dữ liệu và trạng thái ra sao, và bạn gặp khó khăn gì? |
| CV-FE-02 | `fe_html_css` | Trong CV bạn có ghi kỹ năng HTML và CSS. Hãy kể về một giao diện bạn đã dựng từ bản thiết kế: bạn chia bố cục thế nào và làm cho nó hiển thị tốt trên điện thoại ra sao? |
| CV-FE-03 | `web_http_api` | Trong CV bạn có ghi đã làm việc với API. Hãy kể về một tính năng bạn đã nối frontend với backend: bạn gọi API thế nào, xử lý lúc đang tải và lúc lỗi ra sao? |

Ý chính mong đợi chung cho câu CV: theo mục 4.4 cột "Phần CV".

### 7.3 Ngân hàng kỹ thuật

| ID | Skill | Độ khó | Câu hỏi | Ý chính mong đợi | Dấu hiệu yếu |
| --- | --- | --- | --- | --- | --- |
| FE-HC-01 | `fe_html_css` | basic | Semantic HTML là gì? Vì sao nên dùng các thẻ như header, nav, main, button thay vì dùng div cho mọi thứ? | Thẻ mang ý nghĩa nội dung; hỗ trợ trình đọc màn hình (accessibility); tốt cho SEO; thẻ button có sẵn hành vi bàn phím và focus | Chỉ nói "cho code đẹp"; không biết accessibility |
| FE-HC-02 | `fe_html_css` | standard | Flexbox và Grid khác nhau thế nào, khi nào bạn dùng cái nào? Bạn làm một trang hiển thị tốt trên cả điện thoại và máy tính bằng cách nào? | Flexbox bố cục một chiều, Grid hai chiều; media query; làm từ màn hình nhỏ lên (mobile first); đơn vị tương đối (%, rem, vw) | Dùng px cố định mọi nơi; không biết media query |
| FE-HC-03 | `fe_html_css` | advanced | Trong dự án lớn, CSS hay bị ghi đè lẫn nhau. Bạn hiểu độ ưu tiên của CSS thế nào và làm gì để tránh xung đột? | Thứ tự ưu tiên inline, id, class, thẻ; hạn chế !important; đặt tên theo quy ước như BEM, hoặc CSS Modules, Tailwind để giới hạn phạm vi | Dùng !important để sửa mọi lỗi |
| FE-JS-01 | `js_core` | basic | Bạn hãy phân biệt var, let và const trong JavaScript, và cho biết toán tử == khác === ở điểm nào. | var theo phạm vi hàm, let và const theo khối; hoisting; const không gán lại được nhưng nội dung object vẫn đổi được; === so sánh không ép kiểu | Cho rằng const làm object không đổi được; không biết ép kiểu |
| FE-JS-02 | `js_core` | standard | Closure trong JavaScript là gì? Hãy cho một ví dụ bạn dùng closure trong thực tế. | Hàm nhớ được biến ở phạm vi bên ngoài nơi nó được tạo; ví dụ bộ đếm, debounce, giữ biến riêng tư, hàm trong event handler | Nhầm closure với callback; không có ví dụ |
| FE-JS-03 | `js_core` | standard | Promise và async await dùng để làm gì? Khi gọi API bằng async await, bạn xử lý lỗi như thế nào? | Xử lý bất đồng bộ; trạng thái pending, fulfilled, rejected; await chỉ dùng trong hàm async; try catch; Promise.all chạy song song nhiều yêu cầu | Không xử lý lỗi; nghĩ await làm trình duyệt bị đứng |
| FE-JS-04 | `js_core` | advanced | Vì sao một hàm đặt trong setTimeout với thời gian 0 vẫn chạy sau đoạn code đồng bộ phía dưới nó? Hãy giải thích event loop ở mức bạn hiểu. | Call stack chạy hết code đồng bộ; callback vào hàng đợi; microtask (Promise) chạy trước macrotask (setTimeout); JavaScript chạy một luồng chính | Cho rằng setTimeout 0 chạy ngay lập tức |
| FE-RE-01 | `fe_react` | basic | Trong React, props và state khác nhau thế nào? | Props do component cha truyền xuống, component con chỉ đọc; state là dữ liệu nội bộ, đổi state làm component render lại; không sửa state trực tiếp mà dùng hàm set | Sửa props trong component con; gán trực tiếp vào state |
| FE-RE-02 | `fe_react` | standard | useEffect dùng để làm gì? Mảng phụ thuộc của useEffect ảnh hưởng ra sao, và bạn từng gặp lỗi gì với nó? | Chạy tác vụ phụ sau khi render (gọi API, đăng ký sự kiện); mảng rỗng chạy một lần; chạy lại khi phụ thuộc đổi; hàm dọn dẹp; lỗi vòng lặp vô hạn khi set state không đúng phụ thuộc | Không biết hàm dọn dẹp; bỏ mảng phụ thuộc tùy ý |
| FE-RE-03 | `fe_react` | standard | Vì sao khi render một danh sách trong React cần có key? Dùng chỉ số index làm key có vấn đề gì? | Key giúp React nhận diện phần tử khi so sánh và cập nhật; dùng index gây lỗi khi thêm, xóa, sắp xếp (trạng thái bị gán nhầm phần tử); nên dùng id ổn định | Chỉ nói "để hết cảnh báo" |
| FE-RE-04 | `fe_react` | advanced | Một trang React bị chậm vì render lại quá nhiều. Bạn tìm nguyên nhân và xử lý như thế nào? | Đo bằng React DevTools Profiler; đặt state đúng chỗ, tách component; dùng memo, useMemo, useCallback khi đã đo; ảo hóa danh sách dài; tải chậm (lazy) component | Bọc memo khắp nơi mà không đo |
| FE-AP-01 | `web_http_api` | basic | Bạn hãy kể các phương thức HTTP thường dùng và ý nghĩa của các mã trạng thái 200, 201, 400, 401, 403, 404 và 500. | GET, POST, PUT hoặc PATCH, DELETE; 200 thành công, 201 đã tạo, 400 yêu cầu sai, 401 chưa xác thực, 403 không có quyền, 404 không tìm thấy, 500 lỗi máy chủ | Nhầm 401 và 403; dùng GET để xóa dữ liệu |
| FE-AP-02 | `web_http_api` | standard | Lỗi CORS là gì, vì sao nó xảy ra và ai là người sửa? | Trình duyệt chặn yêu cầu khác nguồn (origin); máy chủ phải trả header cho phép (Access-Control-Allow-Origin); phía frontend không tự tắt được; khi phát triển có thể dùng proxy | Cho rằng sửa ở frontend là xong; tắt bảo mật trình duyệt |
| FE-AP-03 | `web_http_api` | advanced | Sau khi đăng nhập, bạn lưu access token ở localStorage hay trong cookie? Mỗi cách có ưu và nhược điểm gì? | localStorage dễ dùng nhưng bị mã độc XSS đọc được; cookie HttpOnly chống XSS đọc token nhưng cần chống CSRF (SameSite, token CSRF); token ngắn hạn kèm refresh token | Không biết XSS, CSRF; lưu mật khẩu trên trình duyệt |
| FE-PF-01 | `fe_performance` | standard | Một trang web tải rất chậm. Bạn sẽ kiểm tra những gì để tìm nguyên nhân? | Tab Network và Lighthouse của DevTools; ảnh quá nặng (nén, định dạng mới, tải chậm); file JS lớn (chia nhỏ, tải theo trang); cache, CDN; quá nhiều yêu cầu API | Đoán mò, không dùng công cụ đo |
| FE-PF-02 | `fe_performance` | advanced | Từ lúc bạn gõ một địa chỉ web vào trình duyệt đến lúc trang hiện ra, điều gì xảy ra? Hãy kể theo các bước chính. | Phân giải DNS; kết nối TCP và TLS; gửi yêu cầu HTTP; nhận HTML; dựng DOM và CSSOM; chạy JavaScript; bố cục và vẽ lên màn hình | Bỏ qua phía mạng hoặc phía trình duyệt |
| GIT-01 | `git` | basic | Khi làm việc nhóm với Git, bạn thường làm theo quy trình nào: tạo nhánh, commit, đưa code lên và gộp vào nhánh chính ra sao? | Mỗi tính năng một nhánh; commit nhỏ, thông điệp rõ; kéo code mới trước khi đẩy lên; tạo pull request để được review rồi mới gộp | Làm thẳng trên nhánh chính; commit một lần cho cả tuần |
| GIT-02 | `git` | standard | Bạn xử lý xung đột khi gộp code (merge conflict) như thế nào? Merge và rebase khác nhau ở điểm nào? | Đọc kỹ hai phía, hỏi người cùng sửa; chạy lại và kiểm thử sau khi gộp; merge giữ lịch sử và tạo commit gộp; rebase viết lại lịch sử cho gọn; không rebase nhánh dùng chung | Xóa code của người khác để hết xung đột |

---

## 8. Vai trò Backend Developer (fresher)

### 8.1 `RoleSkillProfile`

| Skill key | Tên | Loại | Trọng số | Lõi | Alias gợi ý |
| --- | --- | --- | --- | --- | --- |
| `be_oop` | Lập trình hướng đối tượng | technical | 0,15 | Có | oop, java, c#, .net, design pattern, solid |
| `be_rest_api` | Thiết kế RESTful API | technical | 0,25 | Có | rest, restful, api, express, spring boot, asp.net, nestjs, fastapi |
| `be_database` | Cơ sở dữ liệu và SQL | technical | 0,25 | Có | sql, mysql, postgresql, sql server, mongodb, nosql, database, orm, redis |
| `be_auth_security` | Xác thực và bảo mật cơ bản | technical | 0,15 | Có | jwt, oauth, authentication, authorization, bcrypt, security |
| `be_framework` | Cấu trúc ứng dụng backend | technical | 0,10 | Không | node.js, nodejs, express, spring, middleware, mvc |
| `git` | Git và làm việc nhóm | technical | 0,10 | Không | git, github, gitlab |
| Năng lực ưu tiên | `problem_solving`, `quality_orientation`, `learning_agility` | competency | | | |

### 8.2 Câu CV theo skill

| ID | Skill | Câu hỏi |
| --- | --- | --- |
| CV-BE-01 | `be_rest_api` | Trong CV bạn có ghi đã xây dựng API. Hãy kể về một nhóm API bạn đã tự làm: nó phục vụ chức năng gì, bạn thiết kế các endpoint ra sao và kiểm thử chúng bằng cách nào? |
| CV-BE-02 | `be_database` | Trong CV bạn có ghi kỹ năng về cơ sở dữ liệu. Hãy kể về một cơ sở dữ liệu bạn đã thiết kế cho dự án: có những bảng hoặc collection chính nào, quan hệ giữa chúng ra sao, và vì sao bạn thiết kế như vậy? |
| CV-BE-03 | `be_auth_security` | Trong CV bạn có ghi đã làm chức năng đăng nhập hoặc phân quyền. Hãy kể bạn đã làm phần đó như thế nào, từ lúc người dùng đăng nhập đến lúc hệ thống kiểm tra quyền? |

### 8.3 Ngân hàng kỹ thuật

| ID | Skill | Độ khó | Câu hỏi | Ý chính mong đợi | Dấu hiệu yếu |
| --- | --- | --- | --- | --- | --- |
| BE-OO-01 | `be_oop` | basic | Bạn hãy nêu bốn tính chất của lập trình hướng đối tượng và cho một ví dụ ở dự án bạn đã làm. | Đóng gói, kế thừa, đa hình, trừu tượng; ví dụ gắn với lớp thật trong dự án | Chỉ đọc định nghĩa, không có ví dụ |
| BE-OO-02 | `be_oop` | standard | Interface và abstract class khác nhau thế nào, khi nào bạn chọn cái nào? | Interface mô tả hành vi phải có, một lớp hiện thực nhiều interface; abstract class có thể có code dùng chung và trạng thái, chỉ kế thừa một lớp; chọn theo mục đích | Cho rằng hai cái giống hệt nhau |
| BE-OO-03 | `be_oop` | advanced | Bạn đã áp dụng nguyên tắc SOLID nào trong dự án, ví dụ đơn trách nhiệm hay đảo ngược phụ thuộc? Nó giúp gì cho code của bạn? | Nêu đúng một nguyên tắc; ví dụ cụ thể (tách service, tiêm phụ thuộc); lợi ích dễ sửa, dễ test | Kể tên cả năm mà không giải thích được nguyên tắc nào |
| BE-RA-01 | `be_rest_api` | basic | RESTful API là gì? Nếu cần làm API quản lý sản phẩm với thêm, xem, sửa, xóa, bạn sẽ đặt các endpoint như thế nào? | Tài nguyên là danh từ số nhiều; GET /products, GET /products/{id}, POST /products, PUT hoặc PATCH /products/{id}, DELETE /products/{id}; trả mã trạng thái đúng | Đặt URL theo động từ như /getProduct, /deleteProduct |
| BE-RA-02 | `be_rest_api` | standard | PUT và PATCH khác nhau thế nào? Idempotent nghĩa là gì, và phương thức nào là idempotent? | PUT thay toàn bộ, PATCH sửa một phần; idempotent là gọi nhiều lần cho cùng kết quả; GET, PUT, DELETE idempotent, POST thì không | Không biết khái niệm idempotent |
| BE-RA-03 | `be_rest_api` | standard | Một API trả về danh sách rất nhiều bản ghi. Bạn thiết kế phân trang, lọc và sắp xếp ra sao? | Tham số page và limit hoặc cursor; tham số lọc và sắp xếp qua query string; trả kèm tổng số hoặc trang kế; giới hạn số bản ghi tối đa; index cho cột lọc | Trả toàn bộ dữ liệu cho frontend tự xử lý |
| BE-RA-04 | `be_rest_api` | advanced | Bạn xử lý kiểm tra dữ liệu đầu vào và trả lỗi thống nhất cho toàn bộ API như thế nào? | Kiểm tra dữ liệu ở lớp đầu vào (schema validation); middleware xử lý lỗi tập trung; định dạng lỗi chung; không lộ chi tiết lỗi máy chủ ra ngoài; ghi log | Mỗi hàm tự bắt lỗi kiểu khác nhau; trả nguyên stack trace |
| BE-DB-01 | `be_database` | basic | Khóa chính và khóa ngoại là gì? INNER JOIN và LEFT JOIN khác nhau thế nào? | Khóa chính định danh duy nhất; khóa ngoại tham chiếu bảng khác, giữ toàn vẹn dữ liệu; INNER JOIN lấy phần khớp hai bảng; LEFT JOIN lấy hết bảng trái, phần không khớp là null | Nhầm INNER và LEFT |
| BE-DB-02 | `be_database` | standard | Index trong cơ sở dữ liệu là gì? Khi nào nên tạo index và nó có nhược điểm gì? | Cấu trúc giúp tìm nhanh theo cột; tạo cho cột hay dùng để lọc, nối bảng, sắp xếp; tốn bộ nhớ và làm chậm ghi; không đánh index mọi cột; xem kế hoạch truy vấn (EXPLAIN) | Nghĩ index càng nhiều càng tốt |
| BE-DB-03 | `be_database` | standard | Transaction là gì? Hãy giải thích ACID qua ví dụ chuyển tiền giữa hai tài khoản. | Nhóm thao tác chạy trọn vẹn hoặc không chạy gì; nguyên tử, nhất quán, cô lập, bền vững; trừ tiền và cộng tiền phải cùng thành công hoặc cùng hoàn tác | Không biết hoàn tác (rollback) |
| BE-DB-04 | `be_database` | advanced | Cơ sở dữ liệu SQL và NoSQL khác nhau ở điểm nào? Ở dự án của bạn, bạn chọn loại nào và vì sao? | SQL có lược đồ cố định, quan hệ, giao dịch mạnh; NoSQL lược đồ linh hoạt, dễ mở rộng ngang; lựa chọn gắn với dữ liệu thật của dự án và đánh đổi | Chọn theo thói quen, không nêu được lý do |
| BE-DB-05 | `be_database` | advanced | Một API bị chậm vì mỗi lần gọi phải truy vấn cơ sở dữ liệu rất nhiều lần. Bạn sẽ tìm nguyên nhân và cải thiện như thế nào? | Đo và xem log truy vấn; lỗi N+1 thì gom truy vấn hoặc nối bảng; thêm index; cache bằng Redis có thời hạn (TTL) và cách làm mới cache | Tăng cấu hình máy chủ mà không tìm nguyên nhân |
| BE-AS-01 | `be_auth_security` | basic | Xác thực (authentication) và phân quyền (authorization) khác nhau thế nào? Cho ví dụ. | Xác thực là kiểm tra bạn là ai (đăng nhập); phân quyền là kiểm tra bạn được làm gì (vai trò); ví dụ người dùng thường không vào được trang quản trị | Dùng hai từ như nhau |
| BE-AS-02 | `be_auth_security` | standard | JWT hoạt động như thế nào? Bạn lưu mật khẩu người dùng trong cơ sở dữ liệu ra sao? | JWT gồm header, payload, chữ ký; máy chủ ký bằng khóa bí mật và kiểm tra chữ ký; có thời hạn; không để thông tin nhạy cảm trong payload; mật khẩu băm bằng bcrypt có salt, không lưu dạng thường hay mã hóa hai chiều | Lưu mật khẩu dạng chữ thường; nghĩ payload JWT được mã hóa |
| BE-AS-03 | `be_auth_security` | advanced | SQL injection là gì? Bạn phòng tránh nó như thế nào? | Kẻ tấn công chèn câu lệnh qua dữ liệu đầu vào khi code nối chuỗi SQL; dùng truy vấn có tham số hoặc ORM; kiểm tra đầu vào; tài khoản cơ sở dữ liệu ít quyền nhất | Chỉ lọc ký tự đặc biệt bằng tay |
| BE-FW-01 | `be_framework` | standard | Middleware là gì? Hãy kể vài middleware bạn đã dùng trong framework của mình. | Hàm chạy giữa lúc nhận yêu cầu và lúc xử lý chính; ví dụ xác thực token, ghi log, đọc body, giới hạn tần suất, xử lý lỗi; thứ tự đăng ký quan trọng | Không phân biệt được middleware và controller |
| BE-FW-02 | `be_framework` | advanced | Vì sao nhiều dự án tách code thành các lớp như controller, service và repository? Bạn đã làm như vậy chưa? | Mỗi lớp một trách nhiệm: nhận yêu cầu, xử lý nghiệp vụ, truy cập dữ liệu; dễ test, dễ thay đổi, tái sử dụng; ví dụ từ dự án | Viết toàn bộ logic trong route |
| GIT-01 | `git` | basic | (dùng chung, xem mục 7.3) | | |
| GIT-02 | `git` | standard | (dùng chung, xem mục 7.3) | | |

---

## 9. Vai trò Software Tester (fresher)

### 9.1 `RoleSkillProfile`

| Skill key | Tên | Loại | Trọng số | Lõi | Alias gợi ý |
| --- | --- | --- | --- | --- | --- |
| `qa_fundamentals` | Kiến thức kiểm thử | technical | 0,20 | Có | testing, istqb, manual test, test level, stlc |
| `qa_test_design` | Thiết kế test case | technical | 0,25 | Có | test case, test scenario, test plan, boundary, equivalence |
| `qa_bug_report` | Báo lỗi và vòng đời lỗi | technical | 0,20 | Có | bug, defect, jira, bug report, redmine |
| `qa_api_testing` | Kiểm thử API | technical | 0,10 | Không | postman, api testing, swagger, rest |
| `qa_sql` | SQL cho kiểm thử | technical | 0,10 | Không | sql, mysql, database |
| `qa_automation` | Kiểm thử tự động cơ bản | technical | 0,10 | Không | selenium, playwright, cypress, automation, appium, katalon |
| `qa_agile` | Quy trình Agile và Scrum | technical | 0,05 | Không | agile, scrum, sprint, kanban |
| Năng lực ưu tiên | `quality_orientation`, `communication`, `problem_solving` | competency | | | |

### 9.2 Câu CV theo skill

| ID | Skill | Câu hỏi |
| --- | --- | --- |
| CV-QA-01 | `qa_test_design` | Trong CV bạn có ghi kinh nghiệm viết test case. Hãy kể về một chức năng bạn đã kiểm thử: bạn đọc yêu cầu, chọn trường hợp kiểm thử và ghi lại kết quả như thế nào? |
| CV-QA-02 | `qa_bug_report` | Trong CV bạn có ghi đã báo lỗi bằng công cụ quản lý lỗi. Hãy kể về một lỗi đáng nhớ bạn tìm được: bạn phát hiện nó ra sao, báo lỗi thế nào và lỗi được xử lý đến đâu? |
| CV-QA-03 | `qa_automation` | Trong CV bạn có ghi đã làm kiểm thử tự động. Hãy kể bạn đã tự động hóa phần nào, bằng công cụ gì, và kết quả mang lại cho dự án là gì? |

### 9.3 Ngân hàng kỹ thuật

| ID | Skill | Độ khó | Câu hỏi | Ý chính mong đợi | Dấu hiệu yếu |
| --- | --- | --- | --- | --- | --- |
| QA-FU-01 | `qa_fundamentals` | basic | Bạn hãy kể các cấp độ kiểm thử phần mềm và cho biết ai thường thực hiện mỗi cấp. | Unit (lập trình viên), integration (lập trình viên hoặc tester), system (tester), acceptance (khách hàng hoặc người dùng) | Không phân biệt được các cấp |
| QA-FU-02 | `qa_fundamentals` | basic | Kiểm thử chức năng và kiểm thử phi chức năng khác nhau thế nào? Cho mỗi loại một ví dụ. | Chức năng kiểm tra hệ thống làm đúng yêu cầu (đăng nhập, thanh toán); phi chức năng kiểm tra chất lượng như hiệu năng, bảo mật, khả năng dùng | Chỉ kể được kiểm thử chức năng |
| QA-FU-03 | `qa_fundamentals` | standard | Retest và regression test khác nhau thế nào? Khi nào cần làm regression test? | Retest kiểm tra lại đúng lỗi đã sửa; regression kiểm tra phần khác không bị ảnh hưởng; làm khi sửa lỗi, thêm tính năng, đổi cấu hình, trước khi phát hành | Dùng hai khái niệm như nhau |
| QA-FU-04 | `qa_fundamentals` | standard | Kiểm thử hộp đen và hộp trắng khác nhau ra sao? Tester thường làm loại nào? | Hộp đen dựa trên yêu cầu, không xem code; hộp trắng dựa trên cấu trúc code; tester thủ công chủ yếu làm hộp đen | Nhầm định nghĩa |
| QA-TD-01 | `qa_test_design` | basic | Một test case tốt cần có những thông tin gì? | Mã, tiêu đề, điều kiện trước, các bước, dữ liệu kiểm thử, kết quả mong đợi, kết quả thực tế, trạng thái; mỗi test case kiểm một ý | Thiếu kết quả mong đợi |
| QA-TD-02 | `qa_test_design` | standard | Một ô nhập tuổi chỉ chấp nhận giá trị từ 18 đến 60. Dùng phân vùng tương đương và giá trị biên, bạn sẽ chọn những giá trị nào để kiểm thử? | Ba vùng: nhỏ hơn 18, từ 18 đến 60, lớn hơn 60; biên 17, 18, 60, 61 (thêm 19, 59 nếu kiểm hai phía); thêm ô trống, chữ, số âm, số thập phân | Chỉ thử một giá trị hợp lệ |
| QA-TD-03 | `qa_test_design` | standard | Bạn sẽ kiểm thử chức năng đăng nhập như thế nào? Hãy kể các nhóm trường hợp chính. | Đúng thông tin; sai mật khẩu, sai email, để trống; khóa tài khoản sau nhiều lần sai; ẩn mật khẩu; ghi nhớ đăng nhập; đăng xuất và hết phiên; bảo mật cơ bản; giao diện trên nhiều trình duyệt | Chỉ thử đăng nhập đúng |
| QA-TD-04 | `qa_test_design` | advanced | Dự án không có tài liệu yêu cầu, chỉ có sản phẩm đang chạy. Bạn sẽ kiểm thử như thế nào? | Kiểm thử thăm dò có ghi chép; hỏi PO hoặc lập trình viên; so với sản phẩm tương tự và thói quen người dùng; ghi lại giả định để xác nhận; lập checklist | Từ chối kiểm thử vì "không có tài liệu" |
| QA-BG-01 | `qa_bug_report` | basic | Một bug report cần có những thông tin gì để lập trình viên sửa được nhanh? | Tiêu đề rõ; môi trường (trình duyệt, phiên bản); các bước tái hiện; kết quả mong đợi và thực tế; ảnh hoặc video, log; mức độ nghiêm trọng và ưu tiên | Chỉ ghi "chức năng X bị lỗi" |
| QA-BG-02 | `qa_bug_report` | standard | Severity và priority khác nhau thế nào? Hãy cho ví dụ một lỗi severity cao nhưng priority thấp, và ngược lại. | Severity là mức ảnh hưởng kỹ thuật, priority là mức cần sửa gấp theo kinh doanh; ví dụ ứng dụng lỗi nặng ở chức năng rất ít dùng; sai tên hoặc logo công ty trên trang chủ thì nhẹ về kỹ thuật nhưng cần sửa gấp | Nghĩ hai khái niệm luôn đi cùng nhau |
| QA-BG-03 | `qa_bug_report` | standard | Bạn hãy mô tả vòng đời của một lỗi từ lúc được báo đến lúc đóng. | Mới, đã giao, đang sửa, đã sửa, kiểm tra lại, đóng; nhánh mở lại, từ chối, trùng, hoãn | Không biết bước kiểm tra lại |
| QA-BG-04 | `qa_bug_report` | advanced | Lập trình viên trả lời lỗi bạn báo là "không tái hiện được" hoặc "đây không phải lỗi". Bạn sẽ xử lý thế nào? | Kiểm tra lại môi trường, dữ liệu, các bước; bổ sung video, log; đối chiếu yêu cầu; trao đổi trực tiếp, mời PO quyết định khi chưa rõ; giữ thái độ khách quan | Tranh cãi cảm tính; đóng lỗi cho xong |
| QA-AP-01 | `qa_api_testing` | standard | Khi kiểm thử một API đăng nhập bằng Postman, bạn kiểm tra những gì? | Mã trạng thái; nội dung và cấu trúc phản hồi; token trả về; trường hợp sai (thiếu trường, sai kiểu, sai mật khẩu); thời gian phản hồi; header xác thực ở API cần đăng nhập | Chỉ xem API có trả về hay không |
| QA-SQ-01 | `qa_sql` | basic | Sau khi tạo một đơn hàng trên giao diện, bạn dùng SQL để kiểm tra dữ liệu đã lưu đúng chưa như thế nào? Hãy mô tả câu truy vấn bạn sẽ viết. | SELECT có điều kiện WHERE theo mã đơn hoặc email; nối bảng đơn hàng với bảng khách hàng hoặc chi tiết đơn; so từng trường với dữ liệu đã nhập | Không biết WHERE, JOIN |
| QA-AU-01 | `qa_automation` | standard | Khi nào nên tự động hóa kiểm thử và khi nào không nên? | Nên: regression lặp lại nhiều lần, chức năng ổn định, nhiều bộ dữ liệu; không nên: giao diện đổi liên tục, kiểm thử một lần, kiểm thử thăm dò hay trải nghiệm người dùng | Muốn tự động hóa tất cả |
| QA-AU-02 | `qa_automation` | advanced | Kiểm thử tự động của bạn lúc chạy đúng lúc chạy sai dù code không đổi. Nguyên nhân thường là gì và bạn xử lý ra sao? | Chờ phần tử chưa đúng cách (dùng chờ có điều kiện thay vì chờ cứng); locator không ổn định (ưu tiên id hoặc data-testid); dữ liệu test phụ thuộc nhau; môi trường không ổn định | Thêm thời gian chờ cố định thật lâu |
| QA-AG-01 | `qa_agile` | standard | Trong một sprint Scrum, tester tham gia vào những việc gì? | Tham gia lập kế hoạch sprint và làm rõ tiêu chí chấp nhận; viết test case sớm; kiểm thử khi tính năng xong; báo lỗi; regression trước khi kết thúc sprint; tham gia họp hằng ngày và họp cải tiến | Nghĩ tester chỉ làm ở cuối sprint |

---

## 10. Thay đổi so với `SPEC_AI_INTERVIEW_REVAMP.md`

### 10.1 Thay mục 3.1

Mục 3.1 của SPEC thay bằng mục 2 của file này. Điểm khác:
- `opening` có chấm điểm với trọng số 0,5 (chỉ giao tiếp và động lực).
- `closing` đổi thành bài tập "bạn sẽ hỏi nhà tuyển dụng câu gì", không chấm điểm, moderator nhận xét.
- Có luật độ khó theo khoảng lương (mục 2.2) và mốc lương theo vai trò (mục 5).

### 10.2 Field bổ sung cho mục 4 của SPEC

| Model | Field thêm |
| --- | --- |
| `QuestionBank` | `questionType` technical_concept \| technical_scenario \| behavioral \| situational \| opening \| cv \| closing; `competencyKeys[]`; `answerTimeSec`; `scored` (bool); `scoreWeight` (mặc định 1, `opening` là 0,5); `seedId` (ví dụ `FE-JS-02`, unique, để seed chạy lại không trùng) |
| `InterviewScript.stages[]` | `transitionLineKey` (ví dụ `to_technical`), `answerTimeSec`, `scored`, `difficultyRule` (bảng mục 2.2) |
| `RoleSkillProfile` | `salaryBands` {basicMax, standardMax, advancedMax} (triệu đồng), `priorityCompetencies[]` |
| `InterviewPromptLine` | Thêm các key ở mục 3.1 và 3.3 |

### 10.3 Ảnh hưởng tới task

| Task | Thay đổi |
| --- | --- |
| IV-01 | Seed 3 `RoleSkillProfile` và skill theo mục 7.1, 8.1, 9.1 (alias lấy từ bảng; bổ sung từ từ điển của `cv_jd_matching` nếu có) |
| IV-02 | Thêm field mục 10.2; seed **nguyên văn** câu ở mục 6 đến 9 với `status: approved`, `seedId`, `source: platform_seed`. Câu đã được Janet duyệt khi duyệt file này |
| IV-03 | Đổi trọng tâm: bộ câu nền đã có từ file này (tổng 78 câu). AI sinh nháp chỉ để **mở rộng thêm** sau khi seed, vẫn qua Platform Moderator duyệt |
| IV-04 | Seed 3 `InterviewScript` theo mục 2 với `status: approved` |
| IV-10 | Seed `InterviewPromptLine` theo mục 3; pregen video cho cả 2 avatar |
| IV-15 | Câu đào sâu dùng bộ chung ở mục 3.3, không cần câu con riêng cho từng câu |

### 10.4 Định dạng seed

Đặt dữ liệu ở `backend/src/data/interview/fresher/` (agent xác nhận thư mục seed thật ở IV-00):

```json
// roles.json
{ "roleCategory": "<giá trị roleCategory có sẵn cho Frontend>", "level": "fresher",
  "salaryBands": { "basicMax": 11, "standardMax": 14, "advancedMax": 20 },
  "priorityCompetencies": ["problem_solving", "communication", "learning_agility"],
  "skills": [ { "skillKey": "fe_react", "weight": 0.25, "isCore": true } ] }

// questions.json (một phần tử)
{ "seedId": "FE-JS-02", "stage": "technical", "questionType": "technical_concept",
  "roleCategories": ["<frontend>"], "skillKeys": ["js_core"], "competencyKeys": ["problem_solving"],
  "difficulty": "standard", "level": "fresher", "answerTimeSec": 150, "scored": true, "scoreWeight": 1,
  "text": "Closure trong JavaScript là gì? Hãy cho một ví dụ bạn dùng closure trong thực tế.",
  "answerGuide": {
    "keyPoints": ["Hàm nhớ được biến ở phạm vi bên ngoài nơi nó được tạo", "Ví dụ: bộ đếm, debounce, biến riêng tư, event handler"],
    "redFlags": ["Nhầm closure với callback", "Không có ví dụ"] },
  "status": "approved", "source": "platform_seed" }

// scripts.json (một phần tử)
{ "roleCategory": "<frontend>", "level": "fresher", "version": 1, "status": "approved",
  "stages": [
    { "stage": "opening", "order": 1, "questionCount": { "free": 1, "pro": 1 }, "scored": true, "answerTimeSec": 120, "transitionLineKey": "format_intro" },
    { "stage": "cv_experience", "order": 2, "questionCount": { "free": 1, "pro": 1 }, "scored": true, "answerTimeSec": 180, "transitionLineKey": "to_cv" },
    { "stage": "technical", "order": 3, "questionCount": { "free": 2, "pro": 3 }, "scored": true, "answerTimeSec": 150, "transitionLineKey": "to_technical" },
    { "stage": "behavioral", "order": 4, "questionCount": { "free": 1, "pro": 2 }, "scored": true, "answerTimeSec": 180, "transitionLineKey": "to_behavioral" },
    { "stage": "company", "order": 5, "questionCount": { "free": 2, "pro": 2 }, "scored": true, "answerTimeSec": 180, "transitionLineKey": "to_company" },
    { "stage": "closing", "order": 6, "questionCount": { "free": 1, "pro": 1 }, "scored": false, "answerTimeSec": 90, "transitionLineKey": "to_closing" } ] }
```

`company.questionCount` là số tối đa; không có câu doanh nghiệp phù hợp thì bỏ qua phần này và lời dẫn `to_company`.

### 10.5 Số lượng câu trong file

| Nhóm | Số câu |
| --- | --- |
| Mở đầu, CV chung, kết thúc (dùng chung) | 5 |
| Hành vi và tình huống (dùng chung) | 12 |
| Git (dùng chung Frontend và Backend) | 2 |
| Frontend riêng (CV 3, kỹ thuật 16) | 19 |
| Backend riêng (CV 3, kỹ thuật 17) | 20 |
| Tester riêng (CV 3, kỹ thuật 17) | 20 |
| **Tổng câu** | **78** |
| Lời dẫn và lời nhắc của avatar | 19 dòng (18 có video, `mic_issue` chỉ hiện chữ) |

Mỗi vai trò có ít nhất 3 câu kỹ thuật `advanced` ở các skill khác nhau, đủ cho buổi Pro ở khoảng lương `advanced`. Skill chỉ có câu ở một mức (ví dụ `qa_sql`) thì plan builder lùi hoặc tiến một mức theo mục 5 của SPEC.

---

## 11. Ví dụ một buổi hoàn chỉnh

Ứng viên: Backend Developer, gói Free, lương mong muốn 13 triệu (`standard`). CV có Node.js, Express, MongoDB, JWT. JD yêu cầu REST API, SQL, Docker.
Skill khớp: A = `be_rest_api`, `be_database` (JD ghi SQL, CV ghi MongoDB, cả hai cùng thuộc skill `be_database`); C = `be_auth_security`, `be_framework`. "Docker" không thuộc `RoleSkillProfile` của Backend fresher nên bỏ qua.

| # | Lời avatar | Mã | Ghi chú |
| --- | --- | --- | --- |
| 1 | `greeting`, `format_intro` | | |
| 2 | Bạn hãy giới thiệu ngắn gọn về bản thân trong khoảng hai phút... | OP-01 | 120 giây, trọng số 0,5 |
| 3 | `to_cv` → Trong CV bạn có ghi đã xây dựng API... | CV-BE-01 | Skill nhóm A có trọng số cao nhất |
| 4 | `to_technical` → PUT và PATCH khác nhau thế nào?... | BE-RA-02 | `standard`, skill A |
| 5 | `next_question` → Index trong cơ sở dữ liệu là gì?... | BE-DB-02 | `standard`, skill khác câu trước |
| 6 | `to_behavioral` → Hãy kể về lỗi hoặc vấn đề khó nhất... | BH-05 | Năng lực ưu tiên của Backend |
| 7 | (không có câu doanh nghiệp, bỏ phần 5) | | |
| 8 | `to_closing` → Trước khi kết thúc, giả sử đây là buổi phỏng vấn thật... | CL-01 | Không chấm |
| 9 | `closing_thanks` | | Trang feedback: "Đang chờ chuyên gia đánh giá" |

Nếu cùng ứng viên chọn 17 triệu (`advanced`): câu kỹ thuật thứ hai đổi thành BE-DB-05 hoặc BE-RA-04.

---

## 12. Câu cần chốt riêng cho file này

| # | Câu hỏi | Mặc định đề xuất |
| --- | --- | --- |
| K1 | Câu mở đầu có chấm điểm không? | Có, trọng số 0,5, chỉ chấm giao tiếp và động lực |
| K2 | Ánh xạ 7 key năng lực ở mục 6.4 sang key LP-01 | IV-00 đối chiếu với file cấu hình LP-01 và đề xuất bảng ánh xạ; Janet duyệt |
| K3 | Giữ thuật ngữ tiếng Anh trong câu hỏi (useEffect, JOIN, severity...)? | Giữ, vì đúng cách nói trong công việc thật; avatar đọc theo cách đọc tiếng Anh của provider |
| K4 | Có thêm vai trò thứ tư (Business Analyst hoặc Data Analyst)? | Không trong capstone; cấu trúc dữ liệu đã cho phép thêm vai trò mới bằng seed |
| K5 | Mốc lương ở mục 5 lấy theo nguồn nào khi bảo vệ? | Theo CareerLink 2026 (R9); ghi nguồn trong báo cáo SRS |

---

## 13. Nguồn tham khảo

- Criteria Corp, The Complete Guide to Structured Interviews: https://www.criteriacorp.com/node/1351
- U.S. OPM, Structured Interviews: https://opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews
- SHRM, Build Consistent Hiring Decisions with Job Interview Rating Scales (2026): https://www.shrm.org/topics-tools/news/talent-acquisition/build-consistent-hiring-decisions-with-job-interview-rating-scal
- Sackett và cộng sự (2022), tóm tắt trong SIOP TIP: https://www.siop.org/tip-article/is-cognitive-ability-the-best-predictor-of-job-performance ; Huffcutt, Structured interviews: moving beyond mean validity (Cambridge)
- DDI, Targeted Selection và phương pháp STAR: https://ddiworld.com/solutions/targeted-selection
- Workable, How to conduct a structured interview (câu chính và câu đào sâu): https://resources.workable.com/tutorial/conduct-structured-
- Idaho DHR, Structured Interview (hỏi rõ khi ứng viên nói "chúng tôi"): https://inghro.idaho.gov/hr/pocs/eds/Structured-Interview-PP.pdf
- University of Bristol, Interview technique: the structured interview: https://bristol.ac.uk/hr/resourcing/practicalguidance/selection/interviewtechnique.html
- Workable, Entry-level interview questions: https://resources.workable.com/entry-level-interview-questions
- Northeastern University, Behavioral and Situational interviews: https://careers.northeastern.edu/article/interview-type-behavioral-and-situational
- CareerLink, Xin việc ngành CNTT cho fresher và junior (lương fresher, vòng phỏng vấn, trọng tâm kỹ thuật): https://www.careerlink.vn/cam-nang-viec-lam/tu-van-nghe-nghiep/xin-viec-nganh-cong-nghe-thong-tin
- Michael Page, Common job interview questions for fresh grads: https://www.michaelpage.com.au/advice/career-advice/interview/common-job-interview-questions-fresh-grads
