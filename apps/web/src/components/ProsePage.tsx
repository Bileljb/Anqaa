import type { ReactNode } from 'react';

export interface ProseSection {
  title: string;
  body: readonly string[];
}

/** Long-form static page (privacy, terms, about, how to play): server-rendered, no JS needed. */
export function ProsePage({
  title,
  intro,
  updated,
  sections,
  children,
}: {
  title: string;
  intro?: string;
  updated?: string;
  sections: readonly ProseSection[];
  children?: ReactNode;
}) {
  return (
    <article className="flex flex-col gap-6 leading-relaxed">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        {updated && <p className="text-sm text-ink-soft">{updated}</p>}
        {intro && <p>{intro}</p>}
      </header>
      {sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">{s.title}</h2>
          {s.body.map((p) => (
            <p key={p} className="text-ink-soft">
              {p}
            </p>
          ))}
        </section>
      ))}
      {children}
    </article>
  );
}
