import React from "react";
import { useRevealOnce } from "./landing/useRevealOnce";

const LABELS = ["Phân tích CV", "Phỏng vấn AI", "Lịch hẹn Mentor", "Khóa học"];

/** Glass feature windows adapted from Uiverse.io by Fcodingx. */
export function FeatureShowcaseStack({ children, heading }) {
  const gridRef = useRevealOnce({ amount: 0.15 });
  return (
    <div className="feature-showcase-stage">
      {heading}
      <div ref={gridRef} data-reveal="windows" className="feature-window-grid feature-window-grid--horizontal">
        {React.Children.toArray(children).map((child, index) => (
          <div key={index} className="feature-window-slot" style={{ "--reveal-i": index }}>
          <article className="feature-window liquid-glass-strong" tabIndex={0} aria-label={LABELS[index]}>
            {child}
          </article>
          </div>
        ))}
      </div>
    </div>
  );
}
