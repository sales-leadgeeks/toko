import type { ReactNode } from 'react';

interface InfoPageProps {
  title: string;
  intro: string;
  children: ReactNode;
}

/** Layout of the plain-text pages: policies, FAQ, contact, about. */
export function InfoPage({ title, intro, children }: InfoPageProps) {
  return (
    <article className="mx-auto max-w-3xl space-y-10">
      <header className="space-y-3">
        <h1 className="font-display text-4xl leading-tight sm:text-5xl">{title}</h1>
        <p className="max-w-prose text-lg text-muted-foreground">{intro}</p>
      </header>
      {children}
    </article>
  );
}

export function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="max-w-prose space-y-3 leading-7 text-foreground/90 [&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4">
        {children}
      </div>
    </section>
  );
}
