# Slide: Luồng phỏng vấn AI (bản 12/2026)

Dùng cho phần trình bày tính năng phỏng vấn AI và để mở lại khi hội đồng hỏi "AI làm gì, ai quyết định điểm, dùng dịch vụ ngoài nào". Khớp code nhánh IV-03 đến IV-19 (TASKS.md GĐ 8). Sơ đồ chi tiết: `docs/ACTIVITY_DIAGRAMS.md` mục 1, `docs/report/SDD.md` mục 3.4.10 đến 3.4.14.

---

## Slide 1. Ba nguyên tắc

1. **Câu hỏi luôn là câu đã duyệt.** Kế hoạch buổi lấy từ kịch bản và ngân hàng câu đã được Platform Moderator duyệt. CV/JD chỉ quyết định hỏi kỹ năng nào. Trong buổi không có lời gọi LLM nào sinh câu hỏi.
2. **AI chỉ hỗ trợ.** AI chọn một câu đào sâu trong bộ 5 câu đã duyệt (gói Pro), chấm nháp sau buổi và soạn câu nháp cho ngân hàng ngoài phiên.
3. **Con người chốt kết quả.** Ứng viên, mentor và doanh nghiệp chỉ thấy kết quả sau khi Platform Moderator chốt.

---

## Slide 2. Sơ đồ luồng

```mermaid
flowchart LR
    A["Ứng viên chọn vị trí,<br/>mức lương, CV/JD"] --> B["Kế hoạch buổi<br/>từ kịch bản + câu đã duyệt"]
    B --> C["Phòng phỏng vấn<br/>avatar đọc câu (video đã render sẵn)"]
    C --> D{"Im lặng?"}
    D -- Có --> D1["Câu nhắc đã duyệt,<br/>đọc lại câu, rồi sang câu"]
    D -- Không --> E["Ghi câu trả lời<br/>(nhận giọng trên trình duyệt)"]
    E --> F{"Pro, cần đào sâu?"}
    F -- Có --> F1["AI chọn 1 câu<br/>trong bộ 5 câu đã duyệt"]
    F -- Không --> G
    F1 --> G["Hết câu → hoàn thành"]
    D1 --> G
    G --> H["AI chấm nháp<br/>(chỉ moderator xem)"]
    H --> I["Platform Moderator<br/>duyệt và chốt"]
    I --> J["Ứng viên nhận thông báo,<br/>xem kết quả đã duyệt"]
```

---

## Slide 3. Ai làm gì

| Bước | Ứng viên | Hệ thống | AI (LLM) | Platform Moderator |
|:-----|:---------|:---------|:---------|:-------------------|
| Chuẩn bị ngân hàng câu | | Đồng bộ 78 câu seed fresher | Soạn câu nháp theo kỹ năng (IV-03) | Duyệt câu, duyệt kịch bản |
| Tạo buổi | Chọn vị trí, lương, CV/JD | Khớp kỹ năng, chọn câu đã duyệt, trừ lượt | Không | |
| Trong buổi | Trả lời bằng giọng nói | Xử lý im lặng, hết giờ, lưu câu trả lời | Chọn câu đào sâu (chỉ chọn, không viết) | |
| Sau buổi | Chờ kết quả | Gộp câu trả lời đào sâu, tạo việc duyệt | Chấm nháp từng câu, chấm rubric câu doanh nghiệp | Nhận buổi, chấm 0–5 từng câu, nhận xét, chốt |
| Kết quả | Xem kết quả đã duyệt | Gửi thông báo, cập nhật hồ sơ năng lực | | |

---

## Slide 4. Dịch vụ bên thứ ba

| Dịch vụ | Dùng để | Khi nào gọi | Nếu lỗi hoặc không có |
|:--------|:--------|:------------|:----------------------|
| LLM (OpenAI-compatible, Anthropic hoặc Gemini; cấu hình `LLM_BASE_URL`) | Chấm nháp, chấm rubric, chọn câu đào sâu, soạn câu nháp ngân hàng | Sau buổi; trong buổi chỉ để chọn câu đào sâu | Chấm nháp thử lại sau; không đào sâu, buổi đi tiếp kế hoạch gốc |
| ElevenLabs (TTS, và video nếu `AVATAR_PROVIDER=elevenlabs`) | Giọng đọc câu hỏi theo giới tính HR | Lúc render video (warmup trước buổi) | D-ID dùng Azure TTS; cuối cùng là giọng trình duyệt |
| D-ID | Video avatar nhép môi theo audio | Lúc render video | Circuit breaker sau 3 lỗi; phòng dùng ảnh tĩnh + giọng trình duyệt |
| Cloudinary | Lưu audio và video đã render (link không hết hạn) | Sau mỗi lần render | Lưu `public/uploads`; link D-ID gốc chỉ cache 1 giờ |
| Upstash Redis | Cache video theo chữ câu + giọng + ảnh | Mỗi lần cần video | Bắt buộc ở production (server không khởi động nếu thiếu) |
| Google Vision | Cảm xúc khuôn mặt từ ảnh chụp camera | Mỗi câu, chỉ khi ứng viên đồng ý camera | Bỏ qua chỉ số cảm xúc |
| Web Speech API (trình duyệt) | Nhận giọng nói thành chữ; giọng đọc lời dẫn và câu nhắc | Trong buổi | Ô gõ câu trả lời |
| Langfuse, Sentry, Slack | Theo dõi lời gọi LLM, lỗi, cảnh báo chi phí | Nền | Chỉ ghi log |

Chi phí: mỗi video ghi `CostEvent` kèm `videoScope`. Chạy `npm run warmup:interview-videos:dry` để xem số video cần render và chi phí ước tính trước khi chạy thật.

---

## Slide 5. Câu hỏi hội đồng hay hỏi

- **AI có tự đặt câu hỏi không?** Không. Câu trong buổi là câu đã duyệt. Câu đào sâu là 1 trong 5 câu cố định; AI chỉ chọn key, key lạ bị bỏ và lý do chọn được ghi log.
- **Điểm do ai quyết định?** Platform Moderator. AI chấm nháp để moderator tham khảo; chế độ "manual" bỏ hẳn điểm AI.
- **AI chấm sai thì sao?** Câu moderator đổi điểm so với AI được miner (AI-03, IV-14) gom thành đề xuất sửa prompt, chạy backtest (AI-04) trước khi moderator bật bản mới.
- **Ứng viên im lặng?** Hệ thống nhắc theo câu đã duyệt, đọc lại câu, rồi ghi "không trả lời" (0 điểm mặc định, moderator xem được sự kiện im lặng).
- **Buổi cũ?** Buổi trước 12/2026 giữ điểm chấm tự động, có nhãn "Chấm tự động (trước 12/2026)".
