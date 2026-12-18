import { useEffect, useState } from "react";
import { updateMentorPrepNote } from "../../api/bookingsApi.js";
import { toastApiError, toastApiSuccess } from "../../utils/shared/apiToast.js";
import "../../../styles/prep-note.css";

const MAX = 2000;

/** Mentor viết lời dặn cho mentee trước buổi (hiện ở trang buổi hẹn của mentee). */
export function MentorPrepNoteCard({ bookingId, initialNote = "", updatedAt = null, onSaved }) {
  const [note, setNote] = useState(initialNote);
  const [saved, setSaved] = useState(initialNote);
  const [savedAt, setSavedAt] = useState(updatedAt);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setNote(initialNote);
    setSaved(initialNote);
    setSavedAt(updatedAt);
  }, [bookingId, initialNote, updatedAt]);

  const dirty = note.trim() !== saved.trim();

  async function save() {
    setBusy(true);
    const res = await updateMentorPrepNote(bookingId, note.trim());
    setBusy(false);
    if (!res?.success) {
      toastApiError(res?.error || "Không lưu được lời dặn.");
      return;
    }
    const next = res.booking?.mentorPrepNote ?? note.trim();
    setNote(next);
    setSaved(next);
    setSavedAt(res.booking?.mentorPrepNoteUpdatedAt || null);
    toastApiSuccess(next ? "Đã gửi lời dặn cho mentee." : "Đã xóa lời dặn.");
    onSaved?.(next);
  }

  return (
    <section className="pn-card">
      <h2 className="pn-title">Lời dặn cho mentee trước buổi</h2>
      <p className="pn-hint">
        Mentee thấy lời dặn này ở trang buổi hẹn và nhận thông báo khi bạn gửi. Ví dụ: cần chuẩn bị gì, đọc trước tài liệu nào, câu hỏi nào sẽ hỏi.
      </p>
      <textarea
        className="pn-input"
        rows={5}
        maxLength={MAX}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Ví dụ: Em ôn lại dự án gần nhất theo STAR, chuẩn bị 1 câu hỏi về quy trình tuyển dụng ở công ty anh/chị…"
      />
      <div className="pn-footer">
        <span className="pn-meta">
          {note.length}/{MAX}
          {savedAt && saved ? ` · Đã gửi lúc ${new Date(savedAt).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}` : ""}
        </span>
        <button type="button" className="pn-btn" disabled={busy || !dirty} onClick={() => void save()}>
          {busy ? "Đang lưu…" : saved && !note.trim() ? "Xóa lời dặn" : saved ? "Cập nhật lời dặn" : "Gửi lời dặn"}
        </button>
      </div>
    </section>
  );
}
