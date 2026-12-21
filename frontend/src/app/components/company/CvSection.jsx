import { ExternalLink, FileText } from "lucide-react";
import { cvSections } from "../../utils/company/applicationReview.js";

const cardCls = "rounded-2xl border border-slate-800 bg-[#120c22]/60 p-5 backdrop-blur-xl";

export function Section({ icon: Icon, title, children, aside }) {
  return (
    <section className={cardCls}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-white">
          <Icon className="size-4 text-violet-400" />
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }) {
  return <p className="text-xs text-slate-500">{children}</p>;
}

/** CV ứng viên đã chia sẻ: nút mở tệp gốc và nội dung soạn trên web. Dùng ở đơn ứng tuyển và gói luyện. */
export function CvSection({ cv, emptyText = "Đơn không kèm CV." }) {
  const data = cvSections(cv);
  if (!data) return <Section icon={FileText} title="CV"><Empty>{emptyText}</Empty></Section>;
  return (
    <Section
      icon={FileText}
      title={`CV · ${data.title}`}
      aside={data.fileUrl ? (
        <a href={data.fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800">
          <ExternalLink className="size-3.5" /> Mở file CV
        </a>
      ) : null}
    >
      <div className="space-y-4 text-xs text-slate-300">
        {!data.summary && !data.skills.length && !data.experiences.length && !data.projects.length && !data.educations.length && (
          <Empty>
            {data.fileUrl
              ? `CV ở dạng tệp${data.fileName ? ` (${data.fileName})` : ""}. Bấm "Mở file CV" để xem.`
              : "CV này không có tệp đính kèm và chưa có nội dung soạn trên hệ thống."}
          </Empty>
        )}
        {data.targetRole && <p><span className="text-slate-500">Vị trí mong muốn:</span> {data.targetRole}</p>}
        {data.summary && <p className="whitespace-pre-line leading-relaxed">{data.summary}</p>}
        {data.skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {data.skills.map((s) => <span key={s} className="rounded-md border border-slate-700 bg-slate-800/50 px-2 py-0.5 text-[11px]">{s}</span>)}
          </div>
        )}
        {data.experiences.length > 0 && (
          <div>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Kinh nghiệm</h3>
            <ul className="space-y-2.5">
              {data.experiences.map((e, i) => (
                <li key={i}>
                  <p className="font-semibold text-white">{e.title}</p>
                  {e.period && <p className="text-[11px] text-slate-500">{e.period}</p>}
                  {e.description && <p className="mt-1 whitespace-pre-line">{e.description}</p>}
                  {e.bullets.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-4">{e.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {data.projects.length > 0 && (
          <div>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Dự án</h3>
            <ul className="space-y-2.5">
              {data.projects.map((p, i) => (
                <li key={i}>
                  <p className="font-semibold text-white">
                    {p.name}{p.role ? <span className="font-normal text-slate-400"> · {p.role}</span> : null}
                    {p.link && <a href={p.link} target="_blank" rel="noopener noreferrer" className="ml-2 text-violet-300 hover:underline">Link</a>}
                  </p>
                  {p.description && <p className="mt-1 whitespace-pre-line">{p.description}</p>}
                  {p.technologies.length > 0 && <p className="mt-1 text-[11px] text-slate-500">{p.technologies.join(", ")}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {data.educations.length > 0 && (
          <div>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Học vấn</h3>
            <ul className="space-y-1.5">
              {data.educations.map((e, i) => (
                <li key={i}><span className="font-semibold text-white">{e.institution}</span>{e.title ? ` · ${e.title}` : ""}{e.period ? <span className="text-slate-500"> ({e.period})</span> : null}</li>
              ))}
            </ul>
          </div>
        )}
        {data.certifications.length > 0 && (
          <div>
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Chứng chỉ</h3>
            <ul className="space-y-1">{data.certifications.map((c, i) => <li key={i}>{c.name}{c.issuer ? <span className="text-slate-500"> · {c.issuer}</span> : null}</li>)}</ul>
          </div>
        )}
      </div>
    </Section>
  );
}
