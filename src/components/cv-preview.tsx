import type { CvDoc } from "@/lib/optimize";

function H({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-2 mt-5 border-b border-[#4a2e9e]/40 pb-1 text-xs font-bold uppercase tracking-wider text-[#4a2e9e]">
      {children}
    </h3>
  );
}

function Entry({ head, meta, description, bullets }: { head: string; meta: string; description?: string; bullets: string[] }) {
  return (
    <div className="mb-3">
      <p className="font-semibold">{head}</p>
      {meta && <p className="text-xs text-[#595966]">{meta}</p>}
      {description && <p className="mt-1">{description}</p>}
      {bullets.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          {bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** On-screen preview that mirrors the PDF/DOCX layout. */
export function CvPreview({ cv }: { cv: CvDoc }) {
  return (
    <article className="rounded-xl border border-border bg-white p-6 text-[13px] leading-relaxed text-[#1a1a1f] shadow-sm sm:p-8 dark:bg-[#f4f3f8]">
      <h2 className="text-2xl font-bold">{cv.name}</h2>
      {cv.headline && <p className="text-[15px] text-[#4a2e9e]">{cv.headline}</p>}
      {cv.contact.length > 0 && <p className="mt-1 text-xs text-[#595966]">{cv.contact.join("  |  ")}</p>}
      {cv.summary && (
        <>
          <H>Professional summary</H>
          <p>{cv.summary}</p>
        </>
      )}
      {cv.skills.length > 0 && (
        <>
          <H>Skills</H>
          {cv.skills.map((g, i) => (
            <p key={i}>
              {g.category && <strong>{g.category}: </strong>}
              {g.items.join(", ")}
            </p>
          ))}
        </>
      )}
      {cv.experience.length > 0 && (
        <>
          <H>Experience</H>
          {cv.experience.map((e, i) => (
            <Entry key={i} head={[e.title, e.organization].filter(Boolean).join(", ")} meta={[e.location, e.dates].filter(Boolean).join("  |  ")} bullets={e.bullets} />
          ))}
        </>
      )}
      {cv.projects.length > 0 && (
        <>
          <H>Projects</H>
          {cv.projects.map((p, i) => (
            <Entry key={i} head={[p.name, p.link].filter(Boolean).join("  |  ")} meta="" description={p.description} bullets={p.bullets} />
          ))}
        </>
      )}
      {cv.education.length > 0 && (
        <>
          <H>Education</H>
          {cv.education.map((e, i) => (
            <Entry key={i} head={[e.degree, e.institution].filter(Boolean).join(", ")} meta={[e.location, e.dates].filter(Boolean).join("  |  ")} bullets={e.details} />
          ))}
        </>
      )}
      {cv.certifications.length > 0 && (
        <>
          <H>Certifications</H>
          <ul className="list-disc pl-5">{cv.certifications.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </>
      )}
      {cv.languages.length > 0 && (
        <>
          <H>Languages</H>
          <p>{cv.languages.join(", ")}</p>
        </>
      )}
      {cv.other_sections.map((o, i) =>
        o.items.length ? (
          <div key={i}>
            <H>{o.title || "Other"}</H>
            <ul className="list-disc pl-5">{o.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
          </div>
        ) : null,
      )}
    </article>
  );
}
