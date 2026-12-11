# Activity Diagrams — ProInterview

> Cập nhật: 2026-12-10 · nguồn: `backend/src/controllers`, `services`, `jobs` và các trang FE tương ứng.
> Trạng thái của từng thực thể trong các luồng này: [STATE_MACHINES.md](STATE_MACHINES.md).

Mỗi sơ đồ chia **làn (swimlane)** theo tác nhân bằng `subgraph`. Hình thoi = rẽ nhánh; nhánh lỗi ghi mã HTTP trả về.

| # | Luồng | Tác nhân chính |
|:-:|:------|:---------------|
| 1 | [Phỏng vấn AI end-to-end](#1-phỏng-vấn-ai-end-to-end) | Ứng viên · Backend · LLM · Platform Moderator |
| 2 | [Sinh video avatar (pregen)](#2-sinh-video-avatar-pregen) | Backend · ElevenLabs · D-ID · Cloudinary · Redis |
| 3 | [Phân tích CV/JD](#3-phân-tích-cvjd) | Ứng viên · Backend · Python |
| 4 | [Đặt lịch mentor + chuyển khoản](#4-đặt-lịch-mentor--thanh-toán-chuyển-khoản) | Ứng viên · Backend · SePay · Admin · Mentor |
| 5 | [Mua khóa học qua giỏ hàng](#5-mua-khóa-học-qua-giỏ-hàng) | Ứng viên · Backend · SePay/Admin |
| 6 | [Soạn & duyệt khóa học](#6-mentor-soạn-khóa-học--moderator-duyệt) | Mentor · Moderator |
| 7 | [Xử lý hàng đợi kiểm định HITL](#7-moderator-xử-lý-hàng-đợi-kiểm-định-hitl) | Moderator · Backend |
| 8 | [Thu nhập & rút tiền mentor](#8-thu-nhập--rút-tiền-mentor) | Job · Mentor · Admin |
| 9 | [Đăng nhập & làm mới phiên](#9-đăng-nhập--làm-mới-phiên) | Người dùng · Backend |
| 10 | [Lộ trình học với mentor](#10-lộ-trình-học-với-mentor-learning-path) | Mentor · Ứng viên · SePay/Admin |
| 11 | [Gói luyện quy trình công ty](#11-gói-luyện-quy-trình-công-ty-company-practice) | Company Moderator · Ứng viên · SePay/Admin · Job |
| 12 | [Tin tuyển dụng và ứng tuyển](#12-tin-tuyển-dụng-và-ứng-tuyển) | Company Moderator · Ứng viên · Platform Moderator · Job |

---

## 1. Phỏng vấn AI end-to-end

Luồng theo kịch bản đã duyệt (IV-08 đến IV-15, thay luồng "3 baseline + 2 follow-up LLM" từ 12/2026). Trong buổi không có lời gọi LLM nào sinh câu hỏi; AI chỉ chọn câu đào sâu trong bộ đã duyệt (Pro) và chấm nháp sau buổi. Kết quả ứng viên thấy là bản do Platform Moderator chốt.

```mermaid
flowchart TD
    subgraph UV["Ứng viên — /interview"]
        A0([Bắt đầu]) --> A1["Chọn vị trí (roleCategory), mức lương, CV/JD"]
        A1 --> A2["POST /sessions/plan-preview<br/>xem kỹ năng sẽ được hỏi, không trừ lượt"]
        A2 --> A3[Chọn giọng HR, đồng ý camera]
    end

    subgraph BE["Backend — POST /api/interviews/sessions"]
        B1{"Còn lượt phỏng vấn?"}
        B1 -- Không --> B1x[/403 Hết lượt/]
        B1 -- Có --> B2{"Vị trí có kịch bản approved<br/>và hồ sơ kỹ năng?"}
        B2 -- Không --> B2x[/409/]
        B2 -- Có --> B3["buildInterviewPlan: chọn câu approved theo phần,<br/>kỹ năng khớp CV/JD, độ khó theo lương<br/>Free 5+1 câu, Pro 7+1 câu, + câu doanh nghiệp (JB-06)<br/>thiếu câu → plan.questionGaps"]
        B3 --> B4["Lưu InterviewSession in_progress<br/>evaluationStatus = awaiting_ai<br/>plan.silence, plan.probesEnabled (Pro)"]
    end

    A3 --> B1
    B4 --> P1["POST /api/ai/interview/pregenerate theo sessionId<br/>video đã warmup → trúng cache (sơ đồ 2, IV-19)"]
    P1 --> P2["GET /sessions/:id/room-config<br/>ngưỡng im lặng, câu nhắc, câu đào sâu"]

    subgraph ROOM["Phòng phỏng vấn — /interview/room"]
        P2 --> R1["Đọc lời dẫn (nếu đầu phần) → avatar đọc câu i"]
        R1 --> R2{"Ứng viên nói trong ngưỡng?"}
        R2 -- Có --> R3["Ghi transcript (STT trình duyệt), analyze-face"]
        R2 -- Không --> S1["Nhắc 'Bạn có nghe rõ…', đọc lại câu<br/>tối đa maxReprompts lần"]
        S1 --> S2{"Có nói sau khi nhắc?"}
        S2 -- Có --> R3
        S2 -- Không --> S3["responseStatus = no_response<br/>'Chúng ta sang câu tiếp theo'"]
        R3 --> R4["PATCH /sessions/:id<br/>responseStatus, interactionEvents"]
        S3 --> R4
        R4 --> Q1{"Pro + câu thuộc cv_experience / technical / behavioral<br/>+ đã trả lời ≥ 8 từ + chưa đào sâu?"}
        Q1 -- Không --> R6
        Q1 -- Có --> Q2["POST /sessions/:id/probe<br/>LLM chỉ chọn key trong bộ 5 câu đã duyệt hoặc none<br/>log interview_probe_selected + lý do"]
        Q2 --> Q3{"Có câu đào sâu?"}
        Q3 -- Không --> R6
        Q3 -- Có --> Q4["Đọc câu đào sâu, nghe trả lời (≤ 120 giây)<br/>PATCH /sessions/:id/probe"]
        Q4 --> R6{"Còn câu?"}
        R6 -- Còn --> R1
        R6 -- Hết --> R7["POST /sessions/:id/complete"]
    end

    subgraph AI["Chấm nháp nền — runDraftEvaluation (IV-11)"]
        R7 --> E1["Gộp câu trả lời đào sâu vào câu chính<br/>LLM chấm từng câu + rubric câu doanh nghiệp (JB-07)"]
        E1 --> E2{"LLM lỗi?"}
        E2 -- Có --> E3["Giữ awaiting_ai, nhả khóa<br/>/complete hoặc /evaluate gọi lại"]
        E2 -- Không --> E4["Ghi aiDraftEvaluation (chỉ moderator xem)<br/>evaluationStatus = pending_review<br/>tạo 1 ModerationItem session_review"]
    end

    subgraph MOD["Platform Moderator — /moderator/session-reviews (IV-12)"]
        E4 --> M1["Nhận buổi (claim)"]
        M1 --> M2["Xem transcript, câu đào sâu + lý do AI,<br/>sự kiện im lặng, điểm nháp AI, gợi ý chấm, rubric"]
        M2 --> M3["Chốt: mỗi câu điểm 0–5 + nhận xét<br/>chế độ ai_assisted hoặc manual"]
        M3 --> M4["finalEvaluation, evaluationStatus = finalized<br/>đóng item finalize_session<br/>thông báo interview_feedback_ready<br/>gộp lại hồ sơ năng lực (PR-06)"]
    end

    subgraph FB["Ứng viên — /interview/feedback (IV-13)"]
        R7 --> G0["Trước khi chốt: 'Chờ chuyên gia đánh giá'<br/>không có điểm"]
        M4 --> G1["Kết quả đã duyệt: điểm, nhận xét chuyên gia<br/>nhãn 'Đã được chuyên gia duyệt'"]
        G1 --> G2([Kết thúc])
    end
```

Buổi cũ (`evaluationStatus` null) giữ luồng chấm ngay bằng `POST /sessions/:id/evaluate` và hiện nhãn "Chấm tự động (trước 12/2026)". Nút "Báo sai" và `moderatorOverride` (S1, N-10) vẫn áp dụng cho buổi cũ. Hai endpoint sinh câu bằng LLM (`/generate-questions`, `/generate-followup-questions`) trả 410 từ IV-09.

**Câu hỏi vào ngân hàng ngoài phiên (IV-03):** Platform Moderator bấm "Sinh câu nháp bằng AI" ở `/moderator/questions` → LLM soạn câu kỹ thuật nháp cho một kỹ năng → câu `pending_review` → moderator duyệt → câu mới vào được kế hoạch buổi. Câu chưa duyệt không bao giờ vào buổi.

---

## 2. Sinh video avatar (pregen)

```mermaid
flowchart TD
    S([Yêu cầu video cho câu hỏi]) --> C1{"Redis có cache?"}
    C1 -- Có --> OUT[Trả result_url]
    C1 -- Không --> C2{"Circuit breaker D-ID mở?<br/>≥ 3 lỗi liên tiếp, reset sau 5 phút"}
    C2 -- Mở --> NUL[Trả null → FE dùng<br/>Web Speech + ảnh tĩnh]
    C2 -- Đóng --> T1{"Có ElevenLabs?"}
    T1 -- Có --> T2[ElevenLabs TTS theo giới tính<br/>→ upload audio Cloudinary]
    T1 -- Không --> T3[D-ID dùng Azure TTS<br/>từ text]
    T2 --> D1[D-ID /talks lipsync]
    T3 --> D1
    D1 --> D2[Poll tới status=done]
    D2 --> D3{"Lỗi?"}
    D3 -- Có --> D4[Tăng bộ đếm lỗi breaker] --> NUL
    D3 -- Không --> K1{"persistVideo=true?<br/>baseline, câu công ty, ngân hàng fresher, câu của buổi"}
    K1 -- Không --> OUT
    K1 -- Có --> M1[Mirror sang Cloudinary<br/>prointerview/avatar-videos/]
    M1 --> M2{"Mirror thành công?"}
    M2 -- Có --> M3[Cache 180 ngày<br/>key dùng chung toàn hệ thống] --> OUT
    M2 -- Không --> M4[Cache link D-ID gốc chỉ 1h<br/>vì presigned S3 tự hết hạn] --> OUT
```

Mỗi lần trả video (cache hoặc render) ghi `CostEvent` có `metadata.videoScope` (`baseline` · `company_question` · `interview_bank` · `session`, IV-19); cảnh báo "render baseline > 6 / tháng" chỉ đếm `baseline`. Chạy `npm run warmup:interview-videos` trước demo để buổi theo kịch bản không phải render câu nào lúc vào phòng.

Khi pregen nhiều câu, `pregenerateVideos` gọi câu đầu trước làm phép thử; chỉ khi thành công mới chạy song song các câu còn lại — D-ID đang lỗi thì không tốn credit cho cả loạt.

Sơ đồ trên là provider mặc định `AVATAR_PROVIDER=did`. Với `AVATAR_PROVIDER=elevenlabs` (AI-15, `services/avatarProviders/elevenLabsVideoProvider.js`), bước D-ID thay bằng ElevenLabs video (`POST /v1/flows/video`, nhận ảnh + audio), không có Azure TTS dự phòng, link gốc chỉ cache 30 phút; mỗi provider có circuit breaker riêng (`avatarProviders/circuitBreaker.js`).

---

## 3. Phân tích CV/JD

```mermaid
flowchart TD
    subgraph UV["Ứng viên — /cv-analysis"]
        A1([Bắt đầu]) --> A2[GET /api/cv/quota]
        A2 --> A3{"Còn lượt?"}
        A3 -- Không --> A4[/Gợi ý nâng gói Pro/]
        A3 -- Có --> A5[Upload CV PDF<br/>+ JD hoặc chọn lĩnh vực]
    end
    subgraph BE["Backend — cvMatch.js (proxy)"]
        A5 --> B1{"mode"}
        B1 -- jd --> B2["/analyze/suggestions → /analyze/full<br/>→ /analyze theo tier của gói<br/>(FE thử bậc thấp hơn khi lỗi)"]
        B1 -- field --> B3["/analyze/field"]
        B2 --> B4[startAnalysisRun<br/>CVAnalysis status=processing<br/>dùng lại analysisId nếu FE gửi]
        B3 --> B4
    end
    subgraph PY["Python FastAPI"]
        B4 --> P1[Trích text PDF · trích kỹ năng<br/>chấm khớp · LLM gợi ý]
        P1 --> P2{"Python/LLM phản hồi 2xx?"}
    end
    P2 -- Không --> P3[finishAnalysisRun: status=failed + error<br/>trả 503 / 502 kèm analysisId]
    P2 -- Có --> P4{"Trừ được 1 lượt quota?"}
    P4 -- Không --> P5[/status=failed · 403 quota_exceeded/]
    P4 -- Có --> P6[finishAnalysisRun: status=completed<br/>quotaCharged=true, trả analysisId]
    P6 --> F1[FE hiển thị: điểm khớp,<br/>kỹ năng thiếu, bullet viết lại]
    F1 --> F2[POST /api/cv/analyses với analysisId<br/>ghi kết quả đầy đủ vào cùng bản ghi]
    F2 --> F3[Xem lại ở /cv-analysis/history]
    F3 --> F4([Kết thúc])
```

N-11: mỗi lần phân tích là **một** bản ghi `CVAnalysis`. `startAnalysisRun` (`services/cvAnalysisRunService.js`) mở bản ghi `processing` trước khi gọi Python; `finishAnalysisRun` ghi `completed` (trừ 1 lượt, `quotaCharged`) hoặc `failed` (kèm `error`, `meta.processingTimeMs`). FE gửi lại `analysisId` khi thử bậc thấp hơn và khi `POST /api/cv/analyses`. Chế độ theo lĩnh vực rơi về dữ liệu dự phòng khi API lỗi (`fallbackTriggered`) và vẫn lưu vào bản ghi đó. Bản ghi `processing` / `failed` không hiện trong lịch sử và không tính thống kê (`CV_ANALYSIS_DONE_FILTER`). Chuyển trạng thái: [STATE_MACHINES.md §17](STATE_MACHINES.md#17-phân-tích-cv--cvanalysisstatus-n-11).

---

## 4. Đặt lịch mentor + thanh toán chuyển khoản

```mermaid
flowchart TD
    subgraph UV["Ứng viên"]
        U1([Bắt đầu]) --> U2[Chọn mentor /mentors/:publicId]
        U2 --> U3[Chọn loại buổi + slot trống]
        U3 --> U4[Áp coupon / rebook credit]
        U4 --> U5[POST /api/bookings]
    end
    subgraph BE["Backend"]
        U5 --> B1{"Slot còn trống?<br/>unique mentorId+date+timeSlot<br/>+ ứng viên không trùng giờ<br/>findCandidateBookingConflict"}
        B1 -- Không --> B1x[/409 Khung giờ đã có người đặt<br/>hoặc ứng viên đã có lịch khác/]
        B1 -- Có --> B2{"Rebook credit đủ?"}
        B2 -- Có --> B3[status=confirmed<br/>paymentStatus=paid]
        B2 -- Không --> B4[status=pending<br/>tạo paymentRef + Payment pending]
    end
    B4 --> U6[Checkout: hiện STK + nội dung CK]
    U6 --> U7[Chuyển khoản ngân hàng]
    U7 --> U8[PATCH /:id/submit-transfer]
    U8 --> W0

    subgraph PAY["Xác nhận thanh toán"]
        W0{"SePay webhook khớp<br/>paymentRef + số tiền?"}
        W0 -- Có --> W1[Ghi SepayWebhookEvent<br/>sepayId unique]
        W0 -- Không / chưa tới --> W2[Admin đối chiếu sao kê<br/>confirm-transfer-payment]
        W1 --> W3[confirmBankTransferPaymentByAdmin]
        W2 --> W3
        W3 --> W4[paymentStatus=paid · status=confirmed<br/>Payment success · thông báo 2 bên]
    end

    J1[[Job stale sweep]] -. "chưa trả & qua giờ bắt đầu" .-> J2[cancelled + failed]
    B4 -.-> J1

    subgraph MT["Mentor & buổi họp"]
        W4 --> M1[Mentor check-in ảnh]
        B3 --> M1
        M1 --> M2[Vào phòng Jitsi/JaaS<br/>status=in_progress]
        M2 --> M3[Mentor ghi session capture<br/>→ MentorKnowledge]
        M3 --> M4[Kết thúc buổi: completed<br/>thu nhập vào clearingBalance]
    end
    M4 --> U9[Ứng viên đánh giá<br/>POST /:id/review]
    U9 --> U10([Kết thúc])
```

Nhánh hủy/vắng mặt/đổi mentor: xem bảng chuyển trạng thái Booking trong [STATE_MACHINES.md §1](STATE_MACHINES.md#1-booking--bookingstatus).

---

## 5. Mua khóa học qua giỏ hàng

```mermaid
flowchart TD
    A([Bắt đầu]) --> B[POST /api/cart/items<br/>khóa phải published]
    B --> C{"Thêm khóa khác?"}
    C -- Có --> B
    C -- Không --> D[POST /api/cart/checkout]
    D --> E{"Đã có đơn active?"}
    E -- Có --> E1[Trả đơn đang mở]
    E -- Không --> F[CartOrder preparing<br/>tạo Enrollment pending + Payment<br/>cho từng khóa]
    F --> G{"Khóa nào đổi giá /<br/>ngừng bán trong lúc tạo?"}
    G -- Có --> G1[/409 + đơn expired, rollback/]
    G -- Không --> H[CartOrder pending<br/>hiện orderRef để CK]
    E1 --> H
    H --> I{"Thanh toán trước<br/>paymentExpiresAt?"}
    I -- Không / hủy --> I1[expired · active=false<br/>Payment cancelled]
    I -- Có --> J[SePay khớp orderRef<br/>hoặc admin xác nhận]
    J --> K[CartOrder paid<br/>mọi Enrollment paid<br/>xóa khóa khỏi Cart]
    K --> L[Học /courses/:id/learn<br/>cập nhật completedLessons]
    L --> M{"progressPercent = 100<br/>& certificateEnabled?"}
    M -- Có --> N[Cấp chứng chỉ<br/>certificateUrl]
    M -- Không --> L
    N --> O([Kết thúc])
    I1 --> O
```

Khóa miễn phí (`isFree`) ghi danh thẳng qua `POST /api/courses/:id/enroll`, không qua giỏ.

---

## 6. Mentor soạn khóa học → Moderator duyệt

```mermaid
flowchart TD
    subgraph MT["Mentor — /mentor/courses"]
        A([Bắt đầu]) --> B[Tạo khóa: draft]
        B --> C[Soạn module/lesson<br/>upload video Cloudinary]
        C --> D[PATCH /:id/publish]
        D --> D1{"Có title & ≥ 1 module?"}
        D1 -- Không --> D2[/400 thiếu nội dung/] --> C
    end
    D1 -- Có --> E{"Khóa đang published?"}
    E -- Không --> F[status=pending_review]
    E -- Có --> G[Lưu vào pendingUpdate<br/>status=pending_update<br/>bản cũ vẫn bán]

    subgraph MO["Moderator — /moderator/courses"]
        F --> H[Xem hàng chờ<br/>GET /courses/pending]
        G --> H
        H --> I{"Đạt chuẩn?"}
        I -- Đạt --> J[approve]
        I -- Không --> K[reject + lý do bắt buộc]
    end
    J --> J1{"Là bản cập nhật?"}
    J1 -- Có --> J2[Áp pendingUpdate → published]
    J1 -- Không --> J3[published · publishedAt]
    K --> K1{"Là bản cập nhật?"}
    K1 -- Có --> K2[Bỏ pendingUpdate<br/>giữ bản published cũ]
    K1 -- Không --> K3[Về draft] --> C
    J2 --> Z[Thông báo mentor<br/>ghi adminAuditLog]
    J3 --> Z
    K2 --> Z
    Z --> END([Kết thúc])
```

---

## 7. Moderator xử lý hàng đợi kiểm định (HITL)

```mermaid
flowchart TD
    subgraph SRC["Nguồn tạo mục"]
        S1[Ứng viên báo sai câu hỏi<br/>question_report]
        S2[Ứng viên báo sai điểm<br/>evaluation_report]
        S3[LLM chấm thiếu sau retry<br/>evaluation_incomplete · high]
    end
    S1 --> Q[ModerationItem open<br/>snapshot câu hỏi + transcript + AI eval]
    S2 --> Q
    S3 --> Q

    subgraph MO["Moderator — /moderator/queue"]
        Q --> L[GET /queue<br/>ưu tiên cao trước, cũ trước]
        L --> C[PATCH /queue/:id/claim]
        C --> C1{"Người khác đang giữ?"}
        C1 -- Có --> C2[/409/] --> L
        C1 -- Không --> V[in_review · xem chi tiết]
        V --> D{"Quyết định"}
        D -- Báo cáo không đúng --> R1[dismiss]
        D -- Điểm AI sai / thiếu --> R2[override_score<br/>chấm 4 tiêu chí 0–5 + SHRM level]
        D -- Câu hỏi diễn đạt kém --> R3[edit_question<br/>ghi revision]
        D -- Câu hỏi không dùng được --> R4[deprecate_question]
    end

    R1 --> X[dismissed]
    R2 --> Y1[answers i .moderatorOverride] --> Y[resolved]
    R3 --> Y2[QuestionBank sửa text<br/>giữ approved] --> Y
    R4 --> Y3[QuestionBank deprecated<br/>không phục vụ lại] --> Y
    X --> N[Report liên kết đồng bộ trạng thái<br/>+ Notification cho người báo]
    Y --> N
    N --> K[KPI /quality/stats:<br/>tỉ lệ duyệt/sửa câu AI, thời gian xử lý]
    K --> END([Kết thúc])
```

---

## 8. Thu nhập & rút tiền mentor

```mermaid
flowchart TD
    A([Buổi completed / khóa paid]) --> B[Tính net = giá − phí nền tảng<br/>theo platformFeeRate của mentor]
    B --> C[clearingBalance += net<br/>đặt earningsClearAt]
    C --> D[[earningsClearanceJob]]
    D --> E{"Tới earningsClearAt<br/>& không có Report mở?"}
    E -- Chưa --> D
    E -- Rồi --> F{"clearingBalance ≥ net?"}
    F -- Không --> F1[earningsClearFailedAt<br/>log đối soát lệch]
    F -- Có --> G[clearingBalance −= net<br/>availableBalance += net]

    G --> H[Mentor: POST /api/mentor/payout]
    H --> I{"amount ≤ availableBalance<br/>& có tài khoản ngân hàng?"}
    I -- Không --> I1[/400/]
    I -- Có --> J[PayoutRequest pending<br/>availableBalance −= amount<br/>pendingBalance += amount]
    J --> K{"Admin duyệt?"}
    K -- Từ chối --> K1[rejected + lý do<br/>pendingBalance → availableBalance]
    K -- Duyệt --> L[approved]
    L --> M[Admin chuyển khoản thủ công]
    M --> N[Xác nhận paid<br/>transferRef ≥ 3 ký tự<br/>pendingBalance −= amount]
    N --> END([Kết thúc])
```

---

## 9. Đăng nhập & làm mới phiên

```mermaid
flowchart TD
    A([Bắt đầu]) --> B{"Phương thức"}
    B -- Email --> C[POST /api/auth/login]
    B -- Google --> G[POST /api/auth/google<br/>verify ID token]
    C --> C1{"Đang bị khóa?<br/>lockUntil > now"}
    C1 -- Có --> C2[/429 tài khoản tạm khóa/]
    C1 -- Không --> C3{"Mật khẩu đúng?"}
    C3 -- Sai --> C4[failedLoginAttempts++<br/>vượt ngưỡng → lockUntil] --> C5[/401 sai email hoặc mật khẩu/]
    C3 -- Đúng --> T
    G --> T[Phát access JWT 15m claim tv<br/>+ refresh token sessionId:secret<br/>lưu hash vào authSessions ≤ 10]
    T --> U[FE lưu localStorage<br/>gọi API kèm Bearer]
    U --> V{"401 access hết hạn?"}
    V -- Không --> U
    V -- Có --> W[POST /api/auth/refresh]
    W --> W1{"Refresh hợp lệ<br/>& chưa hết 30 ngày?"}
    W1 -- Có --> T
    W1 -- Không --> X[Xóa phiên FE → /login]
    U --> Y[Logout / đổi mật khẩu]
    Y --> Z[tokenVersion++<br/>xóa toàn bộ authSessions<br/>mọi access token cũ mất hiệu lực]
    Z --> END([Kết thúc])
    X --> END
```

---

## 10. Lộ trình học với mentor (Learning Path)

```mermaid
flowchart TD
    subgraph MT["Mentor"]
        A1([Bắt đầu: buổi đánh giá 0đ đã completed]) --> A2[Soạn lộ trình: buổi, năng lực, giá T<br/>POST /api/learning-paths]
        A2 --> A3[POST /:id/propose]
        A3 --> A4{"Đủ buổi, có giá?"}
        A4 -- Không --> A4x[/400/] --> A2
    end
    subgraph UV["Ứng viên"]
        A4 -- Có --> U1{"Đồng ý lộ trình?"}
        U1 -- Yêu cầu sửa --> U2[POST /:id/request-revision] --> A2
        U1 -- Chấp nhận --> U3[POST /:id/accept<br/>pending_payment]
        U3 --> U4[POST /:id/checkout → chuyển khoản<br/>PATCH /:id/submit-transfer]
    end
    subgraph PAY["Xác nhận thanh toán"]
        U4 --> W1{"SePay webhook khớp mã PI?"}
        W1 -- Có --> W3[LearningPath active]
        W1 -- Không --> W2[Admin xác nhận<br/>confirm-learning-path-transfer] --> W3
    end
    subgraph SS["Từng buổi"]
        W3 --> S1[Ứng viên đặt buổi<br/>POST /:id/sessions/:sid/schedule]
        S1 --> S2{"Buổi trước đạt, giờ trống?"}
        S2 -- Không --> S2x[/400 · 409/]
        S2 -- Có --> S3[Học buổi → mentor ghi kết quả<br/>PATCH /:id/sessions/:sid/outcome]
        S3 --> S4{"outcome"}
        S4 -- "passed, còn buổi" --> S1
        S4 -- "not_passed" --> S5[Học lại 0đ / buổi bổ sung có phí] --> S1
        S4 -- "passed, buổi cuối" --> END([completed])
    end
    W3 -. "Admin hủy (LP-15)" .-> X1[POST /api/admin/learning-paths/:id/cancel<br/>hoàn phần chưa học] --> END
```

Hủy hoặc vắng một buổi đưa buổi về `planned`, không hoàn tiền từng buổi (LP-22). Chi tiết: [STATE_MACHINES.md §13, §14](STATE_MACHINES.md#13-lộ-trình-học--learningpathstatus-capstone-fa26).

---

## 11. Gói luyện quy trình công ty (Company Practice)

```mermaid
flowchart TD
    subgraph CM["Company Moderator"]
        C1([Bắt đầu]) --> C2[Khai báo vòng, giá, lịch, rubric<br/>PUT /api/company/jobs/:id/practice-program]
        C2 --> C3{"Hợp lệ?"}
        C3 -- Không --> C3x[/400/] --> C2
    end
    subgraph UV["Ứng viên"]
        C3 -- Có --> U1[Mua gói: chọn CV + consent<br/>POST /api/jobs/:id/practice]
        U1 --> U2{"Hợp lệ?"}
        U2 -- Không --> U2x[/400 · 404 · 409/]
        U2 -- Có --> U3[Gói pending_payment<br/>checkout → chuyển khoản]
    end
    subgraph PAY["Xác nhận thanh toán"]
        U3 --> W1{"SePay webhook khớp mã PI?"}
        W1 -- Có --> W3[Gói active · vòng 1 open]
        W1 -- Không --> W2[Admin xác nhận<br/>confirm-company-practice-transfer] --> W3
    end
    subgraph RD["Từng vòng"]
        W3 --> R1[Ứng viên đặt lịch vòng<br/>POST .../rounds/:rid/schedule]
        R1 --> R2{"Company Mod ghi"}
        R2 -- "Kết quả / ứng viên vắng" --> R3[Vòng done · ghi có công ty<br/>vòng kế open]
        R2 -- "Công ty vắng" --> R1
        R3 --> R4{"Còn vòng?"}
        R4 -- Còn --> R1
        R4 -- Hết --> END([completed])
    end
    W3 -. "Admin hủy / khóa công ty" .-> X1[Gói cancelled<br/>hoàn T − phần vòng đã xong] --> END
```

Vòng quá 48 giờ chưa có kết quả bị `bookingStaleSweepJob` gắn cờ để Admin xử lý. Không dùng `Booking` (quyết định F1). Chi tiết: [STATE_MACHINES.md §19, §20](STATE_MACHINES.md#19-gói-luyện-quy-trình-công-ty--companypracticestatus-cp-02-đơn-v4).

---

## 12. Tin tuyển dụng và ứng tuyển

```mermaid
flowchart TD
    subgraph CM["Company Moderator"]
        C1([Bắt đầu]) --> C2[Soạn tin draft<br/>POST /api/company/jobs]
        C2 --> C3{"Đăng tin hợp lệ?<br/>PATCH /:id/status"}
        C3 -- Không --> C3x[/400/] --> C2
        C3 -- Có --> C4[published]
    end
    subgraph UV["Ứng viên"]
        C4 --> U1[Xem tin<br/>GET /api/jobs/:id]
        U1 --> U2{"Chọn"}
        U2 -- Ứng tuyển --> U3[POST /api/jobs/:id/apply]
        U3 --> U4{"Hợp lệ?"}
        U4 -- Không --> U4x[/400 · 404 · 409/]
        U4 -- Có --> U5[Application submitted]
        U5 -. "Rút đơn" .-> U6[PATCH /api/applications/:id/withdraw]
        U2 -- Báo cáo tin --> P1[POST /api/reports]
    end
    subgraph CA["Company Moderator — xử lý đơn"]
        U5 --> A1[Xem đơn → viewed]
        A1 --> A2[shortlisted / rejected<br/>báo ứng viên]
    end
    subgraph PM["Platform Moderator"]
        P1 --> P2[ModerationItem job_post_report]
        P2 --> P3{"Quyết định"}
        P3 -- dismiss --> END([Kết thúc])
        P3 -- hide_job --> P4[Tin hidden · báo công ty] --> END
    end
    J1[[bookingStaleSweepJob]] -. "quá closesAt" .-> J2[Tin closed]
    A2 --> END
    U6 --> END
```

Tin bị ẩn hoặc đóng chỉ chặn đơn mới; đơn đã nộp vẫn được xử lý và rút được. Chi tiết: [STATE_MACHINES.md §15, §18](STATE_MACHINES.md#15-tin-tuyển-dụng--jobpoststatus-capstone-fa26).
