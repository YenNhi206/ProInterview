import React, { useEffect } from "react";

export function LegalSection({ title, children }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-bold text-white [html[data-workspace-theme=light]_&]:text-slate-900">{title}</h2>
      <div className="flex flex-col gap-3 text-sm leading-[1.75] text-slate-300 sm:text-[15px] [&_strong]:text-white [html[data-workspace-theme=light]_&]:text-slate-600 [html[data-workspace-theme=light]_&_strong]:text-slate-900">
        {children}
      </div>
    </section>
  );
}

/** Dòng định nghĩa: **Thuật ngữ:** nội dung */
export function LegalDef({ term, children }) {
  return (
    <p>
      <strong className="font-semibold text-white [html[data-workspace-theme=light]_&]:text-slate-900">{term}</strong> {children}
    </p>
  );
}

export function LegalDocumentLayout({ title, subtitle, lastUpdated, intro, children }) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  return (
    <div className="min-h-full bg-transparent px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <article className="mx-auto max-w-4xl rounded-[24px] border border-white/10 bg-[#18113c]/80 px-6 py-10 shadow-[0_20px_50px_rgba(4,2,18,0.45)] backdrop-blur-2xl sm:px-10 sm:py-12 lg:px-14 lg:py-14 [html[data-workspace-theme=light]_&]:border-[#ddd3f5] [html[data-workspace-theme=light]_&]:bg-white/95 [html[data-workspace-theme=light]_&]:shadow-sm">
        <header className="mb-6 text-center">
          <h1 className="text-xl font-black uppercase leading-snug tracking-wide text-[#93f72b] sm:text-2xl [html[data-workspace-theme=light]_&]:text-[#8037f4]">
            {title}
          </h1>
          {subtitle ? (
            <p className="mx-auto mt-4 max-w-2xl text-xs font-bold uppercase leading-relaxed tracking-wide text-white sm:text-sm [html[data-workspace-theme=light]_&]:text-slate-900">
              {subtitle}
            </p>
          ) : null}
        </header>

        {lastUpdated ? (
          <p className="mb-8 text-left text-sm text-slate-400 [html[data-workspace-theme=light]_&]:text-slate-500">
            Cập nhật lần cuối: <span className="text-slate-200 [html[data-workspace-theme=light]_&]:text-slate-700">{lastUpdated}</span>
          </p>
        ) : null}

        {intro ? (
          <p className="mb-8 text-sm leading-relaxed text-slate-300 sm:text-[15px] [html[data-workspace-theme=light]_&]:text-slate-600">
            {intro}
          </p>
        ) : null}

        <div className="flex flex-col gap-8">{children}</div>

        <p className="mt-12 border-t border-white/10 pt-6 text-center text-xs text-slate-400 [html[data-workspace-theme=light]_&]:border-slate-200 [html[data-workspace-theme=light]_&]:text-slate-500">
          © {new Date().getFullYear()} ProInterview. All rights reserved.
        </p>
      </article>
    </div>
  );
}
