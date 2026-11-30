import { useEffect, useRef, useState } from "react";
import { mountJaasMeeting } from "../../utils/shared/jaasMeeting.js";

/**
 * CP-07: nhúng phòng họp của một vòng luyện. `meeting` là kết quả API:
 *   - `{ provider: "jaas", domain, appId, roomName, fullRoomName, jwt }` → JaaS External API (JWT chỉ cho đúng phòng, SEC-01);
 *   - `{ provider: "jitsi_public", roomName }` → meet.jit.si (môi trường chưa cấu hình JaaS).
 */
export function PracticeMeetingFrame({ meeting, displayName, onError }) {
  const ref = useRef(null);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    if (meeting?.provider !== "jaas" || !ref.current) return undefined;
    let api = null;
    let active = true;
    mountJaasMeeting(ref.current, meeting, { displayName })
      .then((instance) => {
        if (!active) instance.dispose();
        else api = instance;
      })
      .catch((err) => {
        const msg = err?.message || "Không tải được phòng họp.";
        setFailed(msg);
        onError?.(msg);
      });
    return () => {
      active = false;
      api?.dispose();
    };
  }, [meeting, displayName, onError]);

  if (!meeting) return null;
  if (failed) {
    return <div className="flex h-full items-center justify-center p-6 text-center text-sm text-red-300" role="alert">{failed}</div>;
  }
  if (meeting.provider === "jaas") return <div ref={ref} className="absolute inset-0 h-full w-full" />;
  const name = encodeURIComponent(displayName || "Khách");
  return (
    <iframe
      title="Phòng luyện phỏng vấn"
      allow="camera; microphone; display-capture; autoplay; clipboard-write"
      src={`https://meet.jit.si/${encodeURIComponent(meeting.roomName)}#userInfo.displayName="${name}"&config.prejoinPageEnabled=false`}
      className="absolute inset-0 h-full w-full border-0"
    />
  );
}
