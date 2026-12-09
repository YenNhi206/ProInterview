# Đặc tả: Làm lại luồng Phỏng vấn AI theo góp ý hội đồng

> Trạng thái: **Janet đã duyệt hướng làm (09/12/2026)**. Các ô ghi `CẦN CHỐT` ở mục 10 phải được trả lời trước khi làm task có liên quan.
> Nguồn: góp ý của hội đồng ở buổi review ngày 06/12/2026 (ghi âm và ghi chú của nhóm).
> Mã task mới: tiền tố **IV** (Interview). Giai đoạn mới: **GĐ 7: Làm lại phỏng vấn AI**.
> Khi tài liệu này mâu thuẫn với code: tin code, ghi lệch vào "Đề xuất thay đổi kế hoạch" của `TASKS.md`, không tự đổi phạm vi.

---

## 0. Cách agent dùng file này

1. Chép file vào `docs/plan/SPEC_AI_INTERVIEW_REVAMP.md` (task IV-00).
2. Thứ tự đọc trước mỗi task IV: file này (mục liên quan) → `REQUIREMENTS.md` → `TASKS.md` → `DECISIONS.md` → `DESIGN.md` (mục 7 "Bẫy trong code") → `CLAUDE.md`.
3. Mỗi phiên làm **một task IV** theo Prompt A trong `START_HERE.md`. Không gộp cả giai đoạn vào một phiên.
4. Mục 2 (nguyên tắc bất biến) có giá trị cao hơn mọi chi tiết khác trong file. Thấy một thiết kế ở dưới vi phạm mục 2 thì dừng và báo Janet.
5. Không tự trả lời các câu `CẦN CHỐT`. Gặp chỗ phụ thuộc vào câu chưa chốt thì dùng giá trị "Mặc định đề xuất" ở mục 10, ghi rõ trong PR là đang dùng mặc định.

---

## 1. Góp ý của hội đồng (06/12/2026) và cách xử lý

| # | Góp ý | Ý nghĩa với hệ thống | Xử lý ở mục |
| --- | --- | --- | --- |
| G1 | Phải có **kịch bản phỏng vấn có cấu trúc**, các câu sinh ra phải phù hợp với cấu trúc buổi | Buổi phỏng vấn đi theo các phần cố định, không hỏi lung tung | 3.1, 4 |
| G2 | **Phải có phần phỏng vấn kỹ thuật** | Hiện chỉ có câu chung (giới thiệu bản thân, điểm mạnh, khó khăn...) | 3.1, 4 |
| G3 | **Ngân hàng câu hỏi gắn với skill**, dữ liệu có cấu trúc Job, Skill, Câu hỏi; **chỉ làm cho fresher** | Cần taxonomy skill và bảng vai trò ↔ skill | 3.2, 4 |
| G4 | Đưa nhiệm vụ trong CV/JD vào để **matching** ra skill rồi **chọn** câu cần hỏi | Câu hỏi được chọn theo skill khớp, không do AI tự nghĩ ra | 3.3, 5 |
| G5 | **Câu hỏi phải theo mức lương** ứng viên mong muốn (12 triệu khác 35 triệu) | Độ khó bộ câu thay đổi theo khoảng lương | 3.3, 5 |
| G6 | Hệ thống đang **một chiều**, chưa có phối hợp giữa người và AI | Thêm bước người duyệt ở cả trước và sau buổi | 3.5, 7 |
| G7 | **Toàn bộ nội dung trước khi phỏng vấn ứng viên phải được duyệt** | Câu hỏi AI sinh giữa buổi (follow-up LLM) là nội dung chưa duyệt | 2, 6 |
| G8 | Ứng viên nghe xong mà không trả lời: AI phải tương tác lại ("Bạn có nghe thấy câu hỏi của tôi không?") rồi mới sang câu tiếp | Thêm xử lý im lặng trong phòng | 3.4, 6 |
| G9 | **Feedback cuối buổi phải được moderator duyệt**, có thể để moderator chấm thay vì AI tự sinh | AI chỉ chấm nháp, Platform Moderator chốt | 3.5, 7 |
| G10 | Thời gian chờ (ví dụ 15 phút) nên là **tham số cấu hình**, do admin chỉnh | Áp dụng cho ngưỡng im lặng trong phòng | 6.3 |

Góp ý khác của hội đồng (test report, unit test, sơ đồ, slide, demo) **không thuộc file này**, xem mục 12.

---

## 2. Nguyên tắc bất biến (agent không được vi phạm)

1. **Không có nội dung nào chưa duyệt được hiển thị hoặc đọc cho ứng viên trong buổi phỏng vấn.** Câu hỏi, câu nối tiếp, câu nhắc khi im lặng, câu mở đầu và kết thúc đều phải lấy từ dữ liệu có trạng thái đã duyệt.
2. **Không gọi LLM để sinh chữ mới trong vòng đời một buổi phỏng vấn** (từ lúc tạo buổi đến lúc ứng viên rời phòng). LLM chỉ được dùng để:
   - sinh **câu nháp vào ngân hàng ngoài phiên**, rồi chờ moderator duyệt;
   - **phân loại hoặc chọn** (ví dụ chọn câu nối tiếp trong danh sách đã duyệt), kết quả là ID của dữ liệu đã duyệt, không phải văn bản mới;
   - **chấm nháp** sau buổi, chỉ moderator thấy.
3. **Ứng viên không thấy điểm hay nhận xét do AI tạo khi moderator chưa chốt.** Chỉ số đo được (giọng, ánh mắt, cảm xúc từ AIS-03) và transcript không phải nhận xét, được hiện ngay.
4. **Phạm vi dữ liệu: fresher.** Không seed câu, skill hay kịch bản cho level khác.
5. Giữ các quyết định đã chốt trong `DECISIONS.md`, trừ những dòng mục 9 ghi rõ là thay thế.
6. Giữ nguyên tắc chung của repo: tái dùng model và router có sẵn (`QuestionBank`, `ModerationItem`, `/api/moderator/*`, `/api/interviews/*`), response `{ success, <key> }`, lỗi tiếng Việt, không tạo prefix song song.

---

## 3. Luồng mới tổng thể

```
[Ngoài phiên, có người duyệt]
  AI sinh câu nháp theo skill ──> Platform Mod duyệt ──> QuestionBank (approved)
  Platform Mod soạn kịch bản  ──> duyệt              ──> InterviewScript (approved)
  Câu nhắc khi im lặng        ──> duyệt + cache video avatar

[Trước buổi]  Ứng viên chọn CV + dán JD hoặc chọn job + chọn vai trò + chọn khoảng lương
      │
      ▼
  Matching CV/JD ──> danh sách skill (kèm bằng chứng) ──> hiện "Kỹ năng sẽ được hỏi"
      │
      ▼
  Plan builder: kịch bản + skill + khoảng lương + gói + câu doanh nghiệp (JB-06)
      ──> kế hoạch buổi chỉ gồm ID câu đã duyệt (không gọi LLM)

[Trong buổi]  Hỏi từng câu theo kế hoạch
      ├─ có trả lời        ──> (P1) chọn câu nối tiếp đã duyệt nếu có ──> câu kế
      └─ im lặng / "nhắc lại" ──> câu nhắc đã duyệt ──> nhắc lại câu hỏi ──> vẫn im lặng thì ghi `no_response` ──> câu kế

[Sau buổi]   AI chấm nháp (ẩn) ──> hàng đợi Platform Mod ──> sửa / chấm lại ──> chốt
      ──> ứng viên nhận thông báo, thấy feedback "Đã được chuyên gia duyệt"
      ──> chênh lệch AI nháp và điểm chốt nuôi vòng cải tiến AI (AI-03)
```

### 3.1 Kịch bản phỏng vấn có cấu trúc (G1, G2)

> **Đã thay bằng `INTERVIEW_SCRIPTS_FRESHER.md` (09/12/2026)**: khung kịch bản, lời dẫn của avatar, thang chấm, khoảng lương theo vai trò và toàn bộ 78 câu seed cho 3 vai trò. Bảng dưới đây chỉ giữ để tham khảo; khi lệch thì theo file mới.

Mỗi vai trò fresher có một kịch bản đã duyệt. Kịch bản là danh sách **phần (stage)** theo thứ tự:

| Thứ tự | Stage | Mục đích | Số câu mặc định (Free / Pro) | Nguồn câu |
| --- | --- | --- | --- | --- |
| 1 | `opening` | Mở đầu, giới thiệu bản thân | 1 / 1 | Câu chung đã duyệt (thay một phần baseline hiện tại) |
| 2 | `cv_experience` | Hỏi về dự án, kinh nghiệm trong CV | 1 / 1 | Câu gắn skill khớp từ CV |
| 3 | `technical` | **Phỏng vấn kỹ thuật** | 2 / 3 | Câu gắn skill kỹ thuật khớp CV/JD, độ khó theo khoảng lương |
| 4 | `behavioral` | Tình huống, hành vi theo SHRM/DDI | 1 / 2 | Câu gắn năng lực SHRM |
| 5 | `company` | Câu doanh nghiệp (giữ quyết định JB-06, JB-07) | 0 đến 2 / 0 đến 2 | Câu doanh nghiệp đã qua 2 tầng duyệt |
| 6 | `closing` | Kết thúc, mời ứng viên đặt câu hỏi | 1 / 1 | Câu chung đã duyệt, không chấm điểm |

Số câu chấm điểm mặc định: Free 5, Pro 7, chưa tính câu doanh nghiệp. Đây là mặc định đề xuất, xem `CẦN CHỐT` Q1.

### 3.2 Dữ liệu có cấu trúc Job, Skill, Câu hỏi (G3)

```
RoleSkillProfile (vai trò fresher) ──n──> Skill ──n──> QuestionBank (approved, theo stage và độ khó)
JobPost.requiredSkills (job doanh nghiệp) ─────────> Skill
```

- `Skill`: một kỹ năng, kỹ thuật (`technical`, ví dụ "REST API", "SQL cơ bản") hoặc năng lực SHRM (`competency`, dùng key trong bộ tiêu chí LP-01). Có `aliases[]` để khớp chữ trong CV/JD.
- `RoleSkillProfile`: một vai trò fresher (ví dụ Frontend Developer fresher) gồm danh sách skill kèm trọng số.
- `QuestionBank`: mỗi câu gắn `skillKeys[]`, `stage`, `difficulty`, `answerGuide` (ý chính mong đợi, dùng cho moderator chấm).

### 3.3 Matching CV/JD và chọn câu (G4, G5)

1. Trích skill từ CV (dùng bộ trích skill sẵn có trong `cv_jd_matching/`) và từ JD (văn bản dán vào hoặc `JobPost.requiredSkills`).
2. Chuẩn hóa về `Skill.key` qua `aliases`.
3. Xếp ưu tiên:
   - **A**: skill có trong JD **và** CV, để kiểm chứng điều ứng viên ghi trong CV;
   - **B**: skill JD yêu cầu mà CV không có, để thăm dò khoảng thiếu;
   - **C**: skill chỉ có trong CV và thuộc `RoleSkillProfile` của vai trò.
4. Khoảng lương → độ khó (`basic`, `standard`, `advanced`). Khác khoảng lương thì ra bộ câu khác (G5).
5. Plan builder chọn câu theo từng stage của kịch bản. Thuật toán ở mục 5.

### 3.4 Tương tác hai chiều khi ứng viên im lặng (G8)

Ứng viên **không được chuyển sang câu tiếp** khi chưa qua bước hỏi lại. Chi tiết state machine ở mục 6.

### 3.5 Người duyệt ở cả hai đầu (G6, G7, G9)

- **Trước buổi**: mọi nội dung đọc cho ứng viên đều đã duyệt ở cấp dữ liệu (câu hỏi, kịch bản, câu nhắc). Không cần duyệt từng buổi, vì kế hoạch buổi chỉ gồm ID đã duyệt (xem `CẦN CHỐT` Q5).
- **Sau buổi**: AI chấm nháp, Platform Moderator duyệt, sửa hoặc chấm lại, rồi mới chốt cho ứng viên. Chi tiết ở mục 7.

---

## 4. Thay đổi dữ liệu

Agent kiểm tra tên field thật trong code ở IV-00 trước khi thêm. Có field tương đương thì dùng lại.

### 4.1 Model mới

| Model | Field chính | Ghi chú |
| --- | --- | --- |
| `Skill` | `key` (unique), `name`, `type` technical \| competency, `aliases[]`, `roleCategories[]`, `status` active \| archived | `competency` dùng đúng key của bộ tiêu chí LP-01 |
| `RoleSkillProfile` | `roleCategory` (dùng lại giá trị `roleCategory` đang có trong code), `level: "fresher"`, `skills[]` {skillKey, weight, isCore}, `status` | Unique {roleCategory, level} |
| `InterviewScript` | `roleCategory`, `level: "fresher"`, `version`, `status` draft \| pending_review \| approved \| archived, `stages[]` {stage, order, questionCount {free, pro}, scored (bool), timeLimitSec}, `reviewNote`, `approvedBy`, `approvedAt` | Mỗi roleCategory chỉ có 1 bản `approved`; bản mới duyệt thì bản cũ `archived` (giống CO-08) |
| `InterviewPromptLine` | `key` (ví dụ `silence_check`, `repeat_intro`, `move_next`, `opening_greeting`), `text`, `status` draft \| approved, `videoByAvatar` {sarah, david} (URL Cloudinary đã cache) | Câu nhắc cố định, duyệt một lần, cache video như câu baseline. Có thể là file config nếu IV-00 thấy gọn hơn, nhưng vẫn phải có trạng thái duyệt |

### 4.2 Model có sẵn cần sửa

| Model | Thay đổi |
| --- | --- |
| `QuestionBank` | Thêm `skillKeys[]`, `stage`, `difficulty` basic \| standard \| advanced, `level: "fresher"`, `answerGuide` {keyPoints[], redFlags[]}. (P1, IV-15) thêm `parentQuestionId`, `followUpTrigger` weak \| strong \| off_topic. Dùng lại `status`, `roleCategory`, `source`, `promptVersion`. Câu `llm_followup` cũ giữ trong DB để tra cứu, **không bao giờ được chọn vào buổi mới** |
| `InterviewSession` | Thêm `plan` {scriptId, scriptVersion, salaryBand, difficulty, matchedSkills[] {skillKey, priority A \| B \| C, source cv \| jd \| job, evidence}, questionGaps[] {stage, skillKey, reason}}; mỗi answer thêm `responseStatus` answered \| no_response, `interactionEvents[]` {type, at}; thêm `evaluationStatus`, `aiDraftEvaluation` (ẩn với ứng viên), `finalEvaluation` {perQuestion[], overall, summary, strengths[], improvements[], reviewedBy, reviewedAt, mode ai_assisted \| manual}. Dùng lại field `moderatorOverride` nếu IV-00 xác nhận phù hợp |
| `ModerationItem` | `type` thêm `session_review`. Hàng đợi HITL hiện lọc theo loại (bẫy `moderationQueueService.js:83`): cập nhật bộ lọc để loại mới hiện đúng chỗ, không lẫn vào loại khác |
| `Notification` | `type` thêm `interview_feedback_ready` (theo mẫu N-06) |
| Cấu hình hệ thống | Ngưỡng im lặng: `silenceCheckAfterSec`, `repromptWaitSec`, `maxReprompts`. Dùng cơ chế settings admin có sẵn (IV-00 xác minh); chưa có thì đề xuất cách tối thiểu |

### 4.3 State machine mới (ghi vào `docs/STATE_MACHINES.md`)

| Đối tượng | Trạng thái |
| --- | --- |
| `InterviewScript` | `draft` → `pending_review` → `approved` \| `draft` (bị trả lại kèm ghi chú); `approved` → `archived` khi bản mới được duyệt |
| `InterviewSession.evaluationStatus` | `not_started` → `ai_drafting` → `pending_review` → `in_review` (moderator nhận) → `finalized`. AI chấm lỗi: `ai_drafting` → `pending_review` với `aiDraftEvaluation = null`, moderator chấm tay |
| Answer `responseStatus` | `answered` \| `no_response` (xem mục 6) |

---

## 5. Plan builder: chọn câu cho một buổi

Hàm thuần, có seed để test lặp lại được. **Không gọi LLM.**

**Đầu vào:** `roleCategory`, `salaryBand`, gói (free/pro), `matchedSkills` (mục 3.3), `jobPostId` tùy chọn, lịch sử câu đã hỏi của ứng viên.

**Các bước:**
1. Lấy `InterviewScript` `approved` của `roleCategory`. Không có thì trả lỗi tiếng Việt "Vai trò này chưa có kịch bản phỏng vấn được duyệt".
2. `salaryBand` → `difficulty` theo bảng ở `CẦN CHỐT` Q2.
3. Với từng stage theo thứ tự, chọn đủ `questionCount` của gói:
   - Lọc `QuestionBank`: `status: approved`, `orgId: null`, `level: fresher`, đúng `stage`, đúng `roleCategory` (hoặc câu chung của stage).
   - Stage `technical` và `cv_experience`: ưu tiên skill nhóm A, rồi B, rồi C; trong mỗi skill ưu tiên đúng `difficulty`, thiếu thì lùi một mức.
   - Stage `behavioral`: ưu tiên năng lực SHRM có trọng số cao trong `RoleSkillProfile`.
   - Không lấy câu ứng viên đã gặp trong 3 buổi gần nhất, trừ khi không còn câu khác.
   - Ưu tiên câu đã có video avatar cache (giảm chi phí, giữ NFR-02).
4. Stage `company`: dùng nguyên logic chèn câu doanh nghiệp của JB-06 (tối đa 2 câu, cùng một doanh nghiệp, câu thuộc rubric đã duyệt và job đang mở).
5. Thiếu câu: lấy câu chung đã duyệt của stage đó, ghi `questionGaps[]`. Không bao giờ sinh câu mới để bù.
6. Kiểm tra cuối (bắt buộc, có test): mọi ID trong kế hoạch có `status: approved` tại thời điểm tạo buổi; script `approved`.

**Đầu ra:** `plan` lưu vào `InterviewSession` và danh sách câu theo thứ tự. Màn cài đặt hiện cho ứng viên "Kỹ năng sẽ được hỏi" (tên skill + lý do: "có trong CV và JD", "JD yêu cầu").

`questionGaps` được gom lên màn Platform Moderator (IV-05) để biết cần bổ sung câu cho skill nào.

---

## 6. Trong phòng phỏng vấn: xử lý im lặng (G8)

### 6.1 Trạng thái mỗi câu (frontend)

```
ASKING (avatar đang nói)
  └─ video/TTS kết thúc ──> WAITING_ANSWER (bắt đầu đếm T1)
        ├─ phát hiện giọng nói ──> ANSWERING ──> kết thúc câu trả lời ──> ANSWERED ──> câu kế
        ├─ transcript có "nhắc lại", "lặp lại", "chưa nghe rõ", "nói lại" ──> REPEAT (đọc lại câu hỏi) ──> WAITING_ANSWER
        └─ hết T1 không có giọng ──> REPROMPT_1: phát câu `silence_check` ("Bạn có nghe rõ câu hỏi của tôi không?")
              ├─ có giọng ──> nếu là yêu cầu nhắc lại thì REPEAT, ngược lại ANSWERING
              └─ hết T2 ──> REPROMPT_2: phát `repeat_intro` ("Tôi xin nhắc lại câu hỏi") + đọc lại câu hỏi ──> WAITING_ANSWER (đếm T2)
                    ├─ có giọng ──> ANSWERING
                    └─ hết T2 ──> phát `move_next` ("Chúng ta sẽ chuyển sang câu tiếp theo") ──> NO_RESPONSE ──> câu kế
```

- Phát hiện giọng nói: dùng Web Audio đang có (biên độ vượt ngưỡng liên tục trên 500 ms) kết hợp kết quả Web Speech. Không thêm thư viện mới nếu không cần.
- Mọi câu nhắc lấy từ `InterviewPromptLine` đã duyệt, phát bằng video đã cache. Không có video thì dùng giọng trình duyệt + ảnh tĩnh như fallback hiện tại.
- Nút "Bỏ qua câu này" (nếu đang có) vẫn giữ, nhưng ghi `interactionEvents` loại `skipped_by_candidate`.
- Lỗi micro (không có quyền, không có thiết bị) là lỗi kỹ thuật, không tính là im lặng: hiện hướng dẫn bật micro, không đếm T1.

### 6.2 Dữ liệu ghi lại

Mỗi answer: `responseStatus`, `interactionEvents[]` (ví dụ `silence_check_played`, `repeat_requested`, `question_repeated`, `moved_next_no_response`, kèm thời điểm). Câu `no_response` vẫn có trong trang feedback, ghi "Ứng viên không trả lời", điểm do moderator quyết định (mặc định 0).

### 6.3 Ngưỡng cấu hình (G10)

| Tham số | Mặc định đề xuất | Ai chỉnh |
| --- | --- | --- |
| `silenceCheckAfterSec` (T1) | 10 giây | Admin |
| `repromptWaitSec` (T2) | 8 giây | Admin |
| `maxReprompts` | 2 | Admin |

Đổi ngưỡng có hiệu lực từ buổi tạo sau đó. Buổi đang chạy giữ ngưỡng lúc tạo (lưu vào `plan`).

### 6.4 Kịch bản kiểm thử bắt buộc (IV-10)

| # | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| S1 | Trả lời ngay sau câu hỏi | Không có câu nhắc; `answered` |
| S2 | Im lặng 10 giây rồi trả lời sau câu nhắc thứ nhất | 1 lần `silence_check_played`; `answered` |
| S3 | Im lặng suốt | Đủ `silence_check`, `repeat_intro` + đọc lại, `move_next`; `no_response`; sang câu kế |
| S4 | Nói "nhắc lại giúp tôi" | Avatar đọc lại câu hỏi; không tính là câu trả lời |
| S5 | Tắt quyền micro | Hiện hướng dẫn bật micro; không chạy bộ đếm im lặng |

---

## 7. Sau buổi: moderator duyệt và chốt feedback (G9)

### 7.1 Luồng

1. Ứng viên kết thúc buổi → `/evaluate` chạy như hiện tại nhưng ghi kết quả vào `aiDraftEvaluation` (gồm cả điểm rubric doanh nghiệp của JB-07), `evaluationStatus: pending_review`, tạo `ModerationItem` loại `session_review`.
2. API phía ứng viên **không trả** `aiDraftEvaluation`. Trang feedback hiện: transcript, chỉ số hành vi, nhãn "Đang chờ chuyên gia đánh giá".
3. Platform Moderator nhận buổi (claim, một buổi chỉ một người giữ), mở màn duyệt:
   - từng câu: câu hỏi, `answerGuide`, transcript, chỉ số hành vi, điểm AI nháp kèm trích dẫn bằng chứng, `responseStatus`;
   - sửa điểm từng tiêu chí, sửa hoặc viết nhận xét từng câu;
   - viết hoặc sửa nhận xét tổng (điểm mạnh, điểm cần cải thiện);
   - chế độ `manual`: ẩn điểm AI, moderator chấm từ đầu (xem `CẦN CHỐT` Q3).
4. Moderator bấm "Chốt đánh giá" → ghi `finalEvaluation`, `evaluationStatus: finalized`, gửi Notification `interview_feedback_ready`.
5. Ứng viên thấy feedback cuối, có nhãn "Đã được chuyên gia duyệt".
6. Hồ sơ năng lực (PR-06) và chỉ số ứng viên với doanh nghiệp (JB-19) **chỉ đọc `finalEvaluation`**, không đọc bản nháp.

### 7.2 Nối vào vòng cải tiến AI

Chênh lệch giữa `aiDraftEvaluation` và `finalEvaluation` là tín hiệu cho `aiImprovementMinerJob` (AI-03), giống lượt `override_score` hiện có. Như vậy mỗi buổi được duyệt đều là dữ liệu cho AIS-06, và Quality Dashboard (AI-07) đo được tỉ lệ AI bị sửa theo `promptVersion`.

### 7.3 Ảnh hưởng tới luồng "Báo sai" (N-10)

Feedback đã được người duyệt nên nút "Báo sai" vẫn giữ, nhưng báo cáo đi vào hàng đợi như một lượt khiếu nại (`evaluation_report`), không đổi.

---

## 8. Gỡ follow-up LLM trong phiên (G7)

Agent liệt kê đủ ở IV-00 (F2), rồi gỡ ở IV-09. Các chỗ đã biết:

- `POST /api/interviews/sessions/:id/generate-followup-questions` và hàm sinh follow-up trong `backend/src/services/interviewQuestionService.js`.
- Lời gọi từ `frontend/src/app/pages/interview/InterviewRoom.jsx`.
- Bẫy `interviewsController.js:476` (`alreadyGenerated` khi ≥ 5 câu, `questionsAllowed` lấy theo quota): số câu giờ lấy theo kịch bản.
- Chữ "câu hỏi follow-up" trong `backend/src/constants/planCatalog.js` và trang giá: đổi quyền lợi Pro theo `CẦN CHỐT` Q1.
- Luồng thu câu `llm_followup` vào `QuestionBank` `pending_review`: dừng tạo mới.
- CostEvent và pregen video cho câu follow-up; cảnh báo chi phí video (đề xuất (t) / AI-16).

Endpoint cũ trả `410` với lỗi "Chức năng này đã ngừng sử dụng". Dữ liệu cũ giữ nguyên.

**Giữ đúng đơn đăng ký:** đơn ghi module AI "adjusts follow-up questions based on the candidate's CV, the target job and previous answers". Sau khi gỡ, phần này được đáp ứng bằng:
- CV và job: plan builder chọn câu theo skill khớp (mục 5);
- câu trả lời trước: **câu nối tiếp đã duyệt** (IV-15, P1). Mỗi câu có thể có câu con đã duyệt gắn `followUpTrigger`. Sau khi ứng viên trả lời, AI chỉ **phân loại** câu trả lời (yếu, tốt, lạc đề) để chọn câu con đã duyệt. AI không sinh chữ mới.

---

## 9. Quyết định mới (ghi vào `DECISIONS.md`, mục "Nhật ký quyết định mới")

| Ngày | Task | Quyết định | Ai chốt |
| --- | --- | --- | --- |
| 09/12/2026 | IV-00 | Phỏng vấn AI đi theo `InterviewScript` đã duyệt theo vai trò, gồm các phần mở đầu, CV, kỹ thuật, hành vi, câu doanh nghiệp, kết thúc. Bắt buộc có phần kỹ thuật. Dữ liệu chỉ cho fresher | Janet |
| 09/12/2026 | IV-00 | Không sinh chữ mới bằng LLM trong vòng đời buổi phỏng vấn. Gỡ follow-up LLM. Câu hỏi được chọn từ `QuestionBank` đã duyệt theo skill khớp CV/JD và khoảng lương. LLM chỉ sinh câu nháp ngoài phiên (chờ duyệt), phân loại để chọn câu đã duyệt, và chấm nháp. **Thay phần "Pro thêm 2 câu follow-up LLM" của quyết định 12 và JB-06** | Janet |
| 09/12/2026 | IV-00 | Duyệt "toàn bộ nội dung trước khi phỏng vấn" ở cấp dữ liệu (câu hỏi, kịch bản, câu nhắc), không duyệt từng buổi | Janet (chờ Q5) |
| 09/12/2026 | IV-00 | Kết quả phỏng vấn AI do Platform Moderator chốt. AI chấm nháp, ẩn với ứng viên cho tới khi chốt. Hồ sơ năng lực và chỉ số doanh nghiệp chỉ đọc kết quả đã chốt | Janet |
| 09/12/2026 | IV-00 | Ứng viên im lặng: hỏi lại bằng câu nhắc đã duyệt, đọc lại câu hỏi, rồi mới chuyển câu và ghi `no_response`. Ngưỡng thời gian do Admin cấu hình | Janet |

---

## 10. Câu cần chốt

Agent dùng "Mặc định đề xuất" khi chưa có câu trả lời và ghi rõ trong PR.

| # | Câu hỏi | Mặc định đề xuất |
| --- | --- | --- |
| Q1 | Số câu mỗi buổi và quyền lợi Pro thay cho follow-up LLM? | Free 5 câu chấm điểm, Pro 7 (thêm 1 câu kỹ thuật, 1 câu hành vi); Pro có câu nối tiếp đã duyệt (IV-15) |
| Q2 | Khoảng lương và mức độ khó cho fresher? | **Đã thay bằng mục 5 của `INTERVIEW_SCRIPTS_FRESHER.md`** (mốc riêng từng vai trò theo lương fresher 2026). Ngoài mốc fresher thì hiện thông báo, vẫn dùng `advanced` |
| Q3 | Moderator chấm theo chế độ nào? | Mặc định `ai_assisted` (thấy điểm AI nháp, sửa rồi chốt); có nút chuyển `manual` cho từng buổi |
| Q4 | Ứng viên chờ feedback bao lâu? Có hạn duyệt? | Không đặt hạn cứng trong MVP; trang feedback ghi "thường trong 24 giờ"; Quality Dashboard hiện số buổi chờ quá 24 giờ |
| Q5 | Có cần duyệt từng buổi trước khi ứng viên vào phòng không? | Không. Duyệt ở cấp dữ liệu (mục 3.5). Cần GVHD xác nhận cách hiểu này |
| Q6 | Danh sách vai trò fresher để seed? | Frontend Developer, Backend Developer, Software Tester; dùng giá trị `roleCategory` có sẵn trong code. Demo cần ít nhất 2 vai trò đầy đủ |
| Q7 | Câu doanh nghiệp: ai chốt điểm rubric? | Platform Moderator chốt cả điểm rubric trong cùng màn duyệt; doanh nghiệp chỉ thấy điểm đã chốt (giữ NFR-06) |
| Q8 | Có cần sửa đơn đăng ký (V5)? | Không sửa tên 43 chức năng. Sửa ô "Diễn giải" và "Đạt khi" của C-03, AIS-01, AIS-02, PM-01, PM-03 trong `REQUIREMENTS.md`. Janet hỏi GVHD có cần ghi vào đơn không |

---

## 11. Task GĐ 7

Người phụ trách là đề xuất theo cách chia nhóm 22/11 (phần AI do Janet; Trầm làm riêng; Văn cặp Nhi). Janet chỉnh khi đưa lên bảng.

| Mã | Task | REQ | Người | Cần xong trước | Xong khi | Mức |
| --- | --- | --- | --- | --- | --- | --- |
| IV-00 | Fact check F1 đến F9 (mục 13); chép file này vào `docs/plan/`; ghi quyết định mục 9; đưa IV-01 đến IV-17 vào `TASKS.md` | NEN (C-03) | Janet | | F1 đến F9 có câu trả lời kèm file và dòng; bảng task đã điều chỉnh theo code | P0 |
| IV-01 | Model `Skill`, `RoleSkillProfile`; seed fresher cho các vai trò ở Q6 (alias lấy từ từ điển skill của `cv_jd_matching` nếu có) | AIS-01 (+AIS-05) | Văn | IV-00 | Seed chạy lại không trùng; mỗi vai trò ≥ 6 skill kỹ thuật và ≥ 3 năng lực SHRM; ≥ 80% skill trích từ 10 CV mẫu khớp được `Skill.key` (ghi số đo) | P0 |
| IV-02 | `QuestionBank` thêm `skillKeys`, `stage`, `difficulty`, `level`, `answerGuide`; script migrate câu baseline sang `opening`/`behavioral`; trang `/moderator/questions` sửa được field mới | AIS-01 (+PM-01) | Văn | IV-00 | Migrate chạy lại được; test lọc theo stage và skill | P0 |
| IV-03 | Bộ câu kỹ thuật fresher: API Platform Mod sinh câu nháp theo skill ngoài phiên (theo mẫu CO-04, `orgId: null`, `status: pending_review`), duyệt trên UI | AIS-01 (+PM-01) | Janet | IV-01, IV-02 | 2 vai trò demo có ≥ 3 câu `approved` mỗi skill lõi ở 2 mức độ khó, câu nào cũng có `answerGuide` | P0 |
| IV-04 | Model `InterviewScript` + API Platform Mod (soạn, gửi duyệt, duyệt, trả lại, archive) + seed kịch bản mục 3.1 | PM-01 (+C-03) | Văn | IV-02 | Mỗi vai trò có 1 script `approved`; script `draft` không dùng để tạo buổi được (test) | P0 |
| IV-05 | FE Platform Mod: `/moderator/interview-scripts`; khối "Thiếu câu theo skill" từ `questionGaps` | PM-01 | Văn | IV-04, IV-07 | Soạn và duyệt script trên UI; thấy danh sách skill thiếu câu | P0 |
| IV-06 | Dịch vụ matching CV/JD → skill (ưu tiên A, B, C, kèm bằng chứng) | AIS-05 (+AIS-01) | Janet | IV-01 | Test 5 cặp CV/JD mẫu: mỗi skill khớp có `evidence` là đoạn có thật trong CV hoặc JD; thời gian không làm NFR-01 vượt 60 giây | P0 |
| IV-07 | Plan builder (mục 5) | AIS-01 (+C-03) | Janet | IV-03, IV-04, IV-06 | Unit test: cùng input và seed ra cùng kế hoạch; không có câu chưa duyệt; khoảng lương khác ra bộ câu khác; thiếu câu thì ghi `questionGaps`; câu doanh nghiệp theo đúng JB-06 | P0 |
| IV-08 | Tạo buổi theo kế hoạch: `POST /api/interviews/sessions` nhận `cvId`, `jdText` hoặc `jobPostId`, `roleCategory`, `salaryBand`; pregen video câu được chọn; FE màn cài đặt với khối "Kỹ năng sẽ được hỏi" | C-03 (+C-05) | Trầm (BE), Nhi (FE) | IV-07 | Ứng viên tạo buổi trên staging, thấy skill kèm lý do; buổi có đúng số câu của gói | P0 |
| IV-09 | Gỡ follow-up LLM trong phiên (mục 8); đổi quyền lợi Pro theo Q1 | C-03 (+AIS-01) | Janet | IV-08 | Grep và test: không còn lời gọi LLM sinh câu từ lúc tạo buổi đến lúc kết thúc; endpoint cũ trả 410; buổi Free và Pro đủ câu theo kịch bản | P0 |
| IV-10 | Xử lý im lặng trong phòng (mục 6); `InterviewPromptLine` đã duyệt + cache video; ghi `responseStatus`, `interactionEvents`; ngưỡng trong settings admin | C-03 (+AIS-03, AIS-04) | Nhi (FE), Trầm (BE) | IV-00 | Đạt S1 đến S5 (mục 6.4) trên staging; admin đổi ngưỡng thì buổi sau áp dụng | P0 |
| IV-11 | Chấm nháp ẩn: `/evaluate` ghi `aiDraftEvaluation`, tạo `ModerationItem` `session_review`, `evaluationStatus`; API ứng viên không trả bản nháp; PR-06 và JB-19 chỉ đọc `finalEvaluation` | AIS-02 (+PM-03) | Janet | IV-09 | Test: sau evaluate, API ứng viên không có điểm hay nhận xét AI; item vào hàng đợi đúng loại; hồ sơ năng lực không đổi khi chưa chốt | P0 |
| IV-12 | API và màn Platform Mod duyệt buổi (mục 7.1): claim, sửa từng câu, nhận xét tổng, chế độ `manual`, chốt, Notification `interview_feedback_ready` | PM-03 (+AIS-02, C-03) | Văn | IV-11 | Chốt trên staging thì ứng viên nhận thông báo; 2 moderator không giữ cùng một buổi (test) | P0 |
| IV-13 | FE trang feedback ứng viên: trạng thái chờ, feedback đã chốt có nhãn, câu `no_response`; bỏ UI follow-up | C-03 | Nhi | IV-11, IV-12 | Hiện đúng 3 trạng thái: đang chờ, đã chốt, có câu không trả lời | P0 |
| IV-14 | Nối miner AI-03 với chênh lệch nháp và chốt; Quality Dashboard đếm buổi chờ duyệt | AIS-06 (+PM-06) | Janet | IV-12 | Test: 5 buổi bị sửa cùng tiêu chí thì miner tạo 1 đề xuất | P1 |
| IV-15 | Câu nối tiếp đã duyệt: `parentQuestionId`, `followUpTrigger`; AI chỉ phân loại để chọn câu con; tắt được bằng cờ | AIS-01 (+C-03) | Janet | IV-07, IV-09 | Câu con luôn là câu `approved`; log lý do chọn; tắt cờ thì buổi chạy đúng kế hoạch gốc | P1 |
| IV-16 | Test integration trọn luồng (tạo buổi → im lặng → chấm nháp → duyệt → chốt); seed demo staging; cập nhật `API_INDEX.md`, `docs/LOGICAL_ERD.md`, `backend/DATABASE.md`, `docs/STATE_MACHINES.md`; sửa C-03, AIS-01, AIS-02, PM-01, PM-03 trong `REQUIREMENTS.md` | C-03 (+AIS-01, AIS-02, PM-01, PM-03) | Trầm (test), Văn (seed), Janet (tài liệu) | IV-13 | Một file test chạy cả luồng xanh; `seed:demo-staging` có 1 buổi chờ duyệt và 1 buổi đã chốt | P0 |
| IV-17 | Báo cáo: use case, SRS, SDD sequence và activity diagram cho luồng mới; slide luồng phỏng vấn AI có ghi rõ dịch vụ bên thứ ba (LLM, ElevenLabs/D-ID, Google Vision, Cloudinary) | NEN (*) (+C-03) | Janet | IV-16 | Sequence khớp code; slide có sơ đồ luồng để quay lại khi hội đồng hỏi | P0 |

**Đường găng:** IV-00 → IV-01 → IV-03 → IV-07 → IV-08 → IV-09 → IV-11 → IV-12 → IV-13 → IV-16 → IV-17.
IV-10 làm song song ngay sau IV-00.

### Bước demo cho hội đồng (thay bước 3 phần phỏng vấn trong kịch bản demo)

1. Platform Mod mở kịch bản đã duyệt của Backend Developer fresher, chỉ ra phần kỹ thuật và ngân hàng câu theo skill.
2. Ứng viên chọn CV, dán JD, chọn khoảng lương; màn cài đặt hiện "Kỹ năng sẽ được hỏi" kèm lý do.
3. Đổi khoảng lương, tạo buổi khác: bộ câu kỹ thuật khó hơn.
4. Trong phòng, ứng viên im lặng ở một câu: avatar hỏi "Bạn có nghe rõ câu hỏi của tôi không?", đọc lại câu hỏi, rồi chuyển câu.
5. Kết thúc: trang feedback "Đang chờ chuyên gia đánh giá".
6. Platform Mod mở buổi, sửa một điểm AI, viết nhận xét, chốt.
7. Ứng viên nhận thông báo, thấy feedback "Đã được chuyên gia duyệt"; hồ sơ năng lực cập nhật.

---

## 12. Ngoài phạm vi file này (không làm trong task IV)

Góp ý cùng buổi review, xử lý ở task khác:
- Test report đang ghi test xong trong 1 ngày: phân bổ lại theo nhiều ngày và các vòng test, retest.
- Unit test sai: rà lại test case, dữ liệu đầu vào, kết quả mong đợi.
- Sơ đồ: nhãn DFD là danh từ dữ liệu; sequence đi từ actor → UI → xử lý → repository/DB; class diagram đủ 5 loại quan hệ.
- Slide theo format của khoa; luồng demo rõ ràng; nói rõ phần dùng dịch vụ bên thứ ba.
- Cảnh báo dùng AI viết tài liệu (bị trừ 10% điểm nếu bị phát hiện).
- Mentor: chốt luồng và mô hình thu phí; thời gian chờ hủy phòng mentor thành tham số admin.

---

## 13. Prompt cho agent: IV-00

```
Task IV-00 (Janet đã duyệt chạy, chưa có trong TASKS.md). KHÔNG sửa code.

1. Đọc docs/plan/DECISIONS.md, docs/plan/DESIGN.md (mục 7 "Bẫy trong code"),
   docs/plan/REQUIREMENTS.md (C-03, AIS-01, AIS-02, AIS-05, PM-01, PM-03), CLAUDE.md
   và file đặc tả tôi dán ở cuối prompt (SPEC_AI_INTERVIEW_REVAMP.md).
2. Chép đặc tả vào docs/plan/SPEC_AI_INTERVIEW_REVAMP.md (nguyên văn).
3. Trả lời từng câu F1 đến F9. Mỗi câu: kết luận 1 câu, file và dòng làm bằng chứng,
   số chỗ phải sửa nếu làm theo đặc tả.
   F1. Buổi phỏng vấn được tạo ở đâu; danh sách câu lưu thế nào trong InterviewSession;
       questionsAllowed tính ở đâu; 3 câu baseline lấy từ đâu.
   F2. Liệt kê MỌI chỗ sinh hoặc gọi follow-up LLM: route, controller, service, FE,
       planCatalog, CostEvent, pregen video, cảnh báo chi phí, test.
   F3. Schema QuestionBank hiện tại: enum status, enum source, các giá trị roleCategory,
       field nào dùng lại được cho stage, skillKeys, difficulty, answerGuide.
   F4. cv_jd_matching trích skill ra định dạng gì; có từ điển skill hoặc alias không;
       dùng lại được cho Skill.aliases không.
   F5. InterviewRoom.jsx: vòng đời một câu (avatar nói xong, bắt đầu nghe, kết thúc câu
       trả lời) nằm ở đâu; Web Audio và Web Speech đang đo gì; chỗ nào gắn được bộ đếm im lặng.
   F6. /evaluate ghi kết quả vào field nào; trang feedback đọc field nào; moderatorOverride
       có cấu trúc gì; ModerationItem có những type nào; hàng đợi lọc type ở đâu.
   F7. Đã có cơ chế settings do Admin chỉnh (model hoặc collection cấu hình) chưa.
   F8. Logic chèn câu doanh nghiệp JB-06 và chấm rubric JB-07 nằm ở đâu; cần đổi gì
       để chạy như stage "company" trong plan builder.
   F9. aiImprovementMinerJob (AI-03) đọc dữ liệu nào từ ModerationItem; cần gì để
       tín hiệu "nháp khác chốt" của session_review được tính.
4. Đối chiếu mục 4 (dữ liệu) và bảng task mục 11 với code: field nào đã có, task nào
   sai mô tả, thiếu phụ thuộc, hoặc cột "Xong khi" chưa đo được. Ghi đề xuất sửa.
5. Liệt kê các câu CẦN CHỐT (mục 10) mà code làm cho phương án mặc định không khả thi.

Gửi tôi kết quả bước 3 đến 5, rồi DỪNG chờ tôi duyệt.

Sau khi tôi duyệt:
6. Ghi các dòng mục 9 vào DECISIONS.md "Nhật ký quyết định mới" (sửa theo câu trả lời của tôi).
7. Thêm "GĐ 7: Làm lại phỏng vấn AI" vào TASKS.md với bảng IV-01 đến IV-17 (đã sửa theo bước 4),
   cột REQ ngay sau cột Mã, trạng thái Todo. Cổng GĐ 7: chạy được 7 bước demo ở mục 11 trên staging.
8. Sửa ô "Diễn giải" và "Đạt khi" của C-03, AIS-01, AIS-02, PM-01, PM-03 trong REQUIREMENTS.md
   theo đặc tả, giữ chữ "(nháp)".
Mở PR "IV-00 docs: AI interview revamp plan".
```

Sau IV-00, mỗi task IV-01 đến IV-17 chạy bằng Prompt A trong `START_HERE.md`, mỗi phiên một task.

---

## 14. Kết quả IV-00 (09/12/2026)

Fact check trên `main` ngày 09/12/2026. Quyết định đã ghi vào `DECISIONS.md` (các dòng IV-00). Bảng task đã chỉnh nằm ở `TASKS.md` mục **GĐ 8** (spec ghi "GĐ 7" nhưng số này đã dùng cho Company Interview Practice). Khi mục này khác các mục trên, theo mục này.

### 14.1 Fact check F1–F9

| # | Kết luận | Bằng chứng | Chỗ phải sửa |
| --- | --- | --- | --- |
| F1 | Buổi tạo ở `createSession`; câu lưu dạng bản sao chữ trong `session.questions[]` (kèm `questionBankId`, `source`); `questionsAllowed` = 5/7 nếu có câu doanh nghiệp, ngược lại theo `quota.interviewQuestionsAllowed` (Free 3, Pro 5); FE lấy 3 câu baseline rồi gửi lại trong body. **Câu không khớp baseline do client gửi được lưu nguyên** | `routes/interviews.js:17`; `controllers/interviewsController.js:187-300`, `:235-240`, `:259-261`; `models/InterviewSession.js:14-38`; `config/baselineQuestions.js:17`; `models/User.js:47`; `services/plansService.js:76`; `services/paymentsService.js:987`; `utils/planGuard.js:8`; FE `Interview.jsx:563`, `:587` | ~8 |
| F2 | Khoảng 20 chỗ. Ngoài các chỗ spec đã biết: route `/generate-questions` cũ cũng gọi LLM; `POST /api/ai/interview/pregenerate` nhận chữ tự do; `planCatalog.js` không có chữ follow-up | Route `interviews.js:43-55`; controller `:486-557`, `:568-679`, `:66`, `:77`, `:98`; `services/interviewQuestionService.js:476` (giữ cho IV-03); `services/questionBankService.js:75`, `:192`; `config/fallbackQuestions.js`; `routes/aiProviders.js:44-48`; FE `interviewsApi.js:49`, `:81`, `InterviewRoom.jsx:568-630`, `:1215`, `:1286-1296`; `Pricing.jsx:162`, `:176`; CostEvent chỉ ghi `llm_call` (`interviewQuestionService.js:254`), đề xuất (t) `videoScope` chưa làm; `moderationQualityService.js:91`; 8 file test integration (`aiImprovementMiner`, `aiReports`, `companyQuestionsInInterview`, `moderationSchema`, `moderatorApi`, `moderatorQuality`, `moderatorQualityAi07`, `questionBankHarvest`) | ~20 |
| F3 | `status`: draft, pending_review, pending_platform_review, approved, rejected, deprecated. `source`: baseline, llm_followup, moderator, org_template (+3 giá trị cũ). `roleCategory` một chuỗi. Dùng lại được `competencyId`, `seniority` (thêm `fresher`), `generatedBy.promptVersion`; `layer` chỉ 3 giá trị nên không thay `stage`; `expectedKeywords`/`starGuidance` chỉ thay một phần `answerGuide` | `models/QuestionBank.js:123`, `:126`, `:143-159`, `:196-200` | 5 |
| F4 | `extract_skills` trả `{skills[], by_category, raw_matches[{skill, method, score}], total}`, không có vị trí trong văn bản; `skills_db.json` có 235 skill nhưng chỉ 14 alias viết tắt, thiếu selenium, cypress, playwright, jwt, oop, rest api, node.js, test case, redux, tailwind. Matching làm trong Node từ `CVDocument` và `Skill.aliases` | `cv_jd_matching/skill_extractor.py:60`; `skills_db.json`; `skill_taxonomy.py:296`; `models/CVDocument.js:38`, `:45`; `models/JobPost.js:93` | 0 ở Python, 1 service Node |
| F5 | Avatar nói xong → `startListening`; **kết thúc câu trả lời chỉ bằng nút "Câu tiếp theo"**; đồng hồ trả lời chỉ tô màu. Web Audio đo RMS mỗi 100 ms, ngưỡng tự hiệu chỉnh, đếm khoảng lặng > 2 giây (chỉ làm chỉ số hành vi); Web Speech ra transcript và độ trễ câu nói đầu; lỗi `not-allowed` bắt được (S5). Ứng viên tự tắt mic được | `InterviewRoom.jsx:277`, `:270`, `:735`, `:780-826`, `:838`, `:845`, `:997-1036`, `:1028`, `:1041`, `:1277` | ~5 |
| F6 | `/evaluate` ghi `session.feedback` + `answers[].evaluationIncomplete` + `answers[].rubricScores`; trang feedback tự gọi `/evaluate`. `moderatorOverride` trên `answers[i]`: `{scores {clarity, structure, relevance, credibility}, overall, shrmLevel (3 mức), note, by, at}`. Loại `ModerationItem`: question_report, evaluation_report, evaluation_incomplete, course_prescreen, job_post_report; lọc ở `listQueue` và `get/claim/resolve` (bẫy "dòng 83" đã cũ). Bản nháp AI lộ ở 7 chỗ | `interviewsController.js:454-472`, `:709-894`; `InterviewSession.js:120-134`; `ModerationItem.js:22-27`; `moderationQueueService.js:96`, `:114`, `:132`, `:187`; `dashboardStatsService.js:30`; `mentorDashboardService.js:780`; `competencyProfileService.js:56`; `companyMetricsService.js:189`; FE `InterviewFeedback.jsx:423`, `InterviewHistoryPanel.jsx` | 7 chỗ đọc + 3 chỗ ghi |
| F7 | Chưa có cơ chế cấu hình do Admin chỉnh; `/admin/settings` chỉ đọc số liệu tổng quan | `models/` không có model cấu hình; FE `AdminPlaceholders.jsx:1732` | Task mới IV-18 |
| F8 | JB-06 chọn câu bằng hàm nhận `rng` (test lặp lại được); JB-07 dò câu theo `questionBankId`, không theo vị trí, nên chạy đúng khi câu doanh nghiệp đứng trước `closing`. Cần truyền `roleCategory` ứng viên chọn thay giá trị đoán từ chữ, và cho JB-19 đọc điểm rubric đã chốt | `services/companyInterviewQuestionService.js:84`; `services/rubricScoringService.js:162`, `:176`; `interviewsController.js:246` | 2–3 |
| F9 | Miner đọc item `resolved` có `resolution.action = override_score`, mỗi item một câu (`refs.questionIndex`), cần `answer.moderatorOverride.scores` và `snapshot.aiEvaluation.overall`, đánh dấu đã dùng theo `_id` item. `session_review` (1 item / buổi) cần tách theo câu, đánh dấu theo (item, câu), chỉ tính câu có điểm chốt khác điểm AI | `services/aiImprovementMinerService.js:56-100` | 2 |

### 14.2 Thay đổi so với mục 4 và mục 8

- `InterviewPromptLine`: không làm model; lời dẫn và câu nhắc ở file config đã duyệt, video chọn theo `hrGender` (code không có avatar `sarah`/`david`), cache Redis theo chữ.
- `QuestionBank`: giữ `roleCategory` một chuỗi, câu dùng chung để `""`; thêm `platform_seed`; field mới theo `INTERVIEW_SCRIPTS_FRESHER.md` mục 10.2.
- `ModerationItem` `session_review`: 1 item mỗi buổi (`refs.questionIndex: null`), unique partial index {`type`, `refs.sessionId`}, action `finalize_session`.
- `Notification`: hiện dùng chung type `feedback`; thêm `interview_feedback_ready`.
- Mục 5 bỏ luật "ưu tiên câu đã có video" (không có field nào biết câu đã có video); thay bằng warmup toàn ngân hàng (IV-19, khoảng 192 video).
- Mục 8: thêm `/generate-questions` vào danh sách trả 410; bỏ `planCatalog.js`, thay bằng `Pricing.jsx` và quota `interviewQuestionsAllowed`.

### 14.3 Trả lời câu cần chốt

| # | Chốt | Ghi chú |
| --- | --- | --- |
| Q1 | Theo mặc định | Free 5 + kết thúc, Pro 7 + kết thúc |
| Q2 | Thay bằng `INTERVIEW_SCRIPTS_FRESHER.md` mục 5 | Lưu `RoleSkillProfile.salaryBands`, MVP sửa qua seed |
| Q3, Q4, Q6, Q8 | Theo mặc định | Q6 dùng `frontend`, `backend`, `qa_tester` |
| Q5 | Theo mặc định, kèm điều kiện server không nhận chữ câu hỏi từ client | Chờ GVHD xác nhận |
| Q7 | Theo mặc định | JB-19 phải đọc điểm rubric đã chốt |
| K2 | Ánh xạ sang LP-01 ở `DECISIONS.md` | `quality_orientation` → `results_orientation` tạm, chờ Janet |
| N1 (mới) | Buổi cũ giữ kết quả, nhãn "Chấm tự động (trước 12/2026)" | |
| N2 (mới) | AI giữ 4 tiêu chí; moderator chốt `overall` 0–5 theo mô tả mức | Không phải hiệu chỉnh lại AI-01 |
| N3 (mới) | Ứng viên tự tắt mic thì dừng đếm, ghi `mic_muted_by_candidate` | |
