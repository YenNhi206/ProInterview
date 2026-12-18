import React from "react";
import { useRevealOnce } from "./landing/useRevealOnce";
import {
  HOME_SECTION_TITLE_SIZE,
  homeSectionClasses as ty,
} from "../../constants/homeTypography";

const LINE_TONE = {
  dark: ty.sectionTitleLineDark,
  accent: ty.sectionTitleLineAccent,
  lime: ty.sectionTitleLineLime,
};

/**
 * Badge + tiêu đề + mô tả — dùng chung mọi section Home.
 * @param {{ text: string, tone?: 'dark'|'accent'|'lime' }[]} lines
 */
export function HomeSectionHeader({
  badge,
  icon: Icon,
  lines = [],
  body,
  align = "start",
  className = "",
  titleClassName = "",
  children,
}) {
  const wrapClass =
    align === "center" ? ty.sectionCopyCenter : ty.sectionCopy;
  const revealRef = useRevealOnce({ amount: 0.4 });
  // Gạch chân vẽ tay dưới dòng có màu (dòng màu cuối cùng nếu có nhiều dòng màu).
  const markIndex = lines.map((line) => line.tone && line.tone !== "dark").lastIndexOf(true);

  return (
    <div ref={revealRef} data-reveal="title" className={`${wrapClass} ${className}`.trim()}>
      {badge ? (
        <span className={ty.badge}>
          {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
          {badge}
        </span>
      ) : null}
      {lines.length > 0 ? (
        <h2
          className={`${ty.sectionTitle} ${titleClassName}`.trim()}
          style={{ fontSize: HOME_SECTION_TITLE_SIZE }}
        >
          {lines.map((line, i) => (
            <span
              key={line.text}
              className={LINE_TONE[line.tone] ?? ty.sectionTitleLineDark}
            >
              {i === markIndex ? (
                <span className="home-title-mark">
                  {line.text}
                  <svg className="home-title-underline" viewBox="0 0 200 18" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                    <path d="M3 12C48 6.5 110 4.5 197 9" pathLength="1" />
                  </svg>
                </span>
              ) : line.text}
            </span>
          ))}
        </h2>
      ) : null}
      {body ? <p className={ty.sectionBody}>{body}</p> : null}
      {children}
    </div>
  );
}
