import React, { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { CheckCircle2, FileText, Mic, Search, Sparkles, XCircle } from "lucide-react";
import { useCountUp } from "./landing/CountUp";
import "../../../styles/interview-preview.css";

const feedback = [
  { label: "Kiến thức chuyên môn", score: 8.5, color: "#80eaa7" },
  { label: "Tư duy & phân tích", score: 7.5, color: "#f5cf75" },
  { label: "Cách diễn đạt", score: 8, color: "#b176f5" },
  { label: "Độ tự tin", score: 8, color: "#93f72b" },
];
const waveHeights = [5, 10, 7, 18, 12, 25, 10, 32, 19, 43, 24, 15, 30, 12, 18, 7, 11, 5];
const INTERVIEW_VIDEO = "https://res.cloudinary.com/dee4bvivu/video/upload/v1774336640/Female_delxmy.mp4";
const INTERVIEW_POSTER = "https://res.cloudinary.com/dee4bvivu/video/upload/so_0/v1774336640/Female_delxmy.jpg";


const QUESTION = "Giải thích cách React cập nhật giao diện.";

/**
 * Vòng điểm chạy từ 0 tới `value` (%) khi `play` bật; số giữa vòng chạy theo (`max` = thang điểm, vd. 10 → "8.0").
 * Mở lại tab Phản hồi thì chạy lại: đây là bản minh họa, chạy lại cho thấy lại cách chấm điểm.
 */
function ScoreRing({ value, max = 100, decimals = 0, suffix = "", play = true, delay = 0 }) {
  const shown = useCountUp(value, { play, delay, duration: 1.3 });
  const final = `${((value / 100) * max).toFixed(decimals)}${suffix}`;
  return (
    <div className="ip-score-ring" style={{ "--ip-score": `${shown}%` }} role="img" aria-label={`Điểm minh họa: ${final}`}>
      <span aria-hidden="true">{((shown / 100) * max).toFixed(decimals)}{suffix}</span>
    </div>
  );
}

/** Đồng hồ buổi phỏng vấn: chạy khi đang ghi âm và khung đang trên màn hình, dừng khi tab ẩn. */
function SessionTimer({ running }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const tick = () => { if (!document.hidden) setSeconds((s) => s + 1); };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [running]);
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return <span className="tabular-nums" aria-hidden="true">{mm}:{ss}</span>;
}

// CurvedSurface renders the preview container with hardware-accelerated 3D
// perspective and crisp native vector text, eliminating the blurriness
// caused by raster SVG displacement filters.
function CurvedSurface({ children }) {
  return (
    <div className="ip-browser">
      {children}
    </div>
  );
}

export default function InterviewPreview() {
  const [tab, setTab] = useState("Phản hồi");
  // Lần đầu vòng điểm chờ phần phỏng vấn chạy xong; đổi tab rồi quay lại thì chạy ngay.
  const [tabTouched, setTabTouched] = useState(false);
  const [recording, setRecording] = useState(true);
  const interviewerVideo = useRef(null);
  const rootRef = useRef(null);
  const reduceMotion = useReducedMotion();
  // Phát một lần khi khung vào màn hình: CV được chấm → AI đặt câu hỏi → kết quả được chấm.
  const play = useInView(rootRef, { once: true, amount: 0.25 }) || reduceMotion;
  // Đồng hồ và sóng âm chỉ chạy khi khung còn trên màn hình.
  const visible = useInView(rootRef, { amount: 0.1 });
  useEffect(() => {
    const video = interviewerVideo.current;
    if (!video) return;
    if (recording && visible) video.play().catch(() => {});
    else video.pause();
  }, [recording, visible]);
  const stage = reduceMotion ? "" : play ? " ip-armed ip-play" : " ip-armed";
  return (
    <div ref={rootRef} className={`interview-preview${stage}`} aria-label="Bản xem trước minh họa ProInterview">
      <CurvedSurface>
        <div className="ip-browser-bar">
          <div className="ip-traffic" aria-hidden="true"><i /><i /><i /></div>
          <span className="ip-browser-brand">ProInterview</span>
          <div className="ip-browser-tools" aria-hidden="true"><Search size={11} /><span>○</span></div>
        </div>
        <div className="ip-workspace">
          <div className="ip-content">
            <article className="ip-cv">
              <h3>Phân tích CV / JD</h3>
              <div className="ip-cv-panel">
                <div className="ip-role"><span><FileText size={19} /></span><div><strong>Frontend Developer</strong><p>VNG Corporation</p></div></div>
                <div className="ip-skills">{["React", "TypeScript", "Next.js", "REST API"].map((skill, i) => <span key={skill} style={{ "--i": i }}>{skill}</span>)}</div>
                <div className="ip-match"><ScoreRing value={78} suffix="%" play={play} delay={0.95} /><div><h4>Mức độ phù hợp</h4><p>CV của bạn phù hợp khá tốt với yêu cầu. Hãy tăng thêm kinh nghiệm về Next.js và kỹ năng thiết kế hệ thống.</p></div></div>
                <h4>Điểm mạnh</h4>
                <ul className="ip-strengths"><li style={{ "--i": 0 }}><CheckCircle2 />Có kinh nghiệm với React</li><li style={{ "--i": 1 }}><CheckCircle2 />Kỹ năng TypeScript tốt</li></ul>
                <h4>Gợi ý cải thiện</h4>
                <ul className="ip-improvements"><li><XCircle />Bổ sung kinh nghiệm Next.js</li><li><XCircle />Làm rõ các dự án cá nhân có testing</li></ul>
              </div>
            </article>
            <article className="ip-interview">
              <h3><Sparkles size={15} />Phỏng vấn AI</h3>
              <div className="ip-session-meta"><span>Vòng kỹ thuật · Frontend</span><span><i /><SessionTimer running={play && recording && visible} /></span></div>
              <div className="ip-interviewer-video">
                <video ref={interviewerVideo} src={INTERVIEW_VIDEO} poster={INTERVIEW_POSTER} autoPlay muted loop playsInline preload="metadata" aria-label="Video minh họa người phỏng vấn AI" />
                <span className="ip-interviewer-label"><i />Người phỏng vấn AI</span>
              </div>
              <div className="ip-question ip-video-question" aria-label={QUESTION}>
                <span aria-hidden="true">{QUESTION.split(" ").map((word, i) => <span key={i} className="ip-word" style={{ "--i": i }}>{word} </span>)}</span>
              </div>
              <div className={`ip-audio ip-video-audio ${recording && visible ? "ip-audio-active" : ""}`}>
                <div className="ip-wave" aria-hidden="true">{waveHeights.map((height, i) => <i key={i} style={{ height, animationDelay: `${i * .08}s` }} />)}</div>
                <button className="ip-mic" data-button-surface="none" type="button" onClick={() => setRecording(value => !value)} aria-label={recording ? "Tạm dừng ghi âm minh họa" : "Tiếp tục ghi âm minh họa"} aria-pressed={recording}><Mic size={23} /></button>
                <div className="ip-wave" aria-hidden="true">{[...waveHeights].reverse().map((height, i) => <i key={i} style={{ height, animationDelay: `${i * .08}s` }} />)}</div>
              </div>
              <p className="ip-recording-label">{recording ? "Đang ghi âm…" : "Đã dừng phiên minh họa"}</p>
              <button className="ip-end" data-button-surface="none" type="button" onClick={() => setRecording(value => !value)}><span />{recording ? "Kết thúc" : "Luyện lại"}</button>
            </article>
            <article className="ip-feedback">
              <div className="ip-tabs" role="tablist" aria-label="Kết quả minh họa">{["Phản hồi", "Transcript", "Gợi ý học thêm"].map((label, index) => <button key={label} data-button-surface="none" type="button" role="tab" id={`ip-tab-${index}`} aria-selected={tab === label} aria-controls="ip-feedback-content" onClick={() => { setTab(label); setTabTouched(true); }}>{label}</button>)}</div>
              <div id="ip-feedback-content" role="tabpanel" aria-labelledby={`ip-tab-${["Phản hồi", "Transcript", "Gợi ý học thêm"].indexOf(tab)}`}>
                {tab === "Phản hồi" ? <>
                  <div className="ip-overview"><ScoreRing value={80} max={10} decimals={1} play={play} delay={tabTouched ? 0 : 1.75} /><div><h4>Tổng quan</h4><p>Câu trả lời rõ ràng, đúng trọng tâm và thể hiện tư duy tốt.</p></div></div>
                  <div className="ip-metrics">{feedback.map(({ label, score, color }, i) => <div key={label}><div className="ip-metric-label"><span>{label}</span><span>{score.toFixed(1)}</span></div><div className="ip-metric-track"><span style={{ width: `${score * 10}%`, background: color, "--i": i }} /></div></div>)}</div>
                  <div className="ip-detail"><h4>Nhận xét chi tiết</h4><p>Bạn đã giải thích đúng cơ chế reconciliation và vai trò của Virtual DOM. Phần ví dụ minh họa rõ ràng. Có thể bổ sung thêm về batching và tránh re-render không mong muốn.</p></div>
                </> : tab === "Transcript" ? <div className="ip-detail"><h4>Câu trả lời minh họa</h4><p>React sử dụng Virtual DOM để so sánh giao diện trước và sau khi state thay đổi. Quá trình reconciliation xác định những phần cần cập nhật trên DOM thực.</p></div> : <div className="ip-detail"><h4>Gợi ý học thêm</h4><ul><li>React reconciliation và Virtual DOM</li><li>Batching các cập nhật state</li><li>Tối ưu render với memo và useMemo</li></ul></div>}
              </div>
            </article>
          </div>
        </div>
      </CurvedSurface>
    </div>
  );
}
