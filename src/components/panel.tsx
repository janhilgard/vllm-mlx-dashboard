"use client";

import type { ReactNode } from "react";
import { RANGES } from "@/hooks/use-thermal";

/** A titled block of the page. */
export function Panel({ id, title, aside, children }: { id?: string; title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-lg bg-card px-4 py-4 sm:px-6 sm:py-5">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="text-lg leading-tight font-semibold">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** A small heading inside a panel. */
export function Group({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">{title}</h3>
        {aside && <span className="narrow text-xs text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** One labelled figure. */
export function Figure({ label, value, unit, note, alert }: {
  label: string; value: ReactNode; unit?: string; note?: ReactNode; alert?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="narrow truncate text-xs text-muted-foreground">{label}</dt>
      <dd className={`whitespace-nowrap text-sm font-medium ${alert ? "text-hot" : ""}`}>
        {value}
        {unit && <span className="narrow ml-1 text-xs font-normal text-muted-foreground">{unit}</span>}
        {note && <span className="narrow ml-1.5 text-xs font-normal text-muted-foreground">{note}</span>}
      </dd>
    </div>
  );
}

const HOURS = RANGES.map((r) => ({ value: r, label: r as string }));

export function RangeSwitch<R extends string = (typeof RANGES)[number]>({ value, onChange, label, options }: {
  value: R; onChange: (r: R) => void; label: string; options?: readonly { value: R; label: string }[];
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md bg-muted p-0.5">
      {(options ?? (HOURS as unknown as { value: R; label: string }[])).map(({ value: r, label: text }) => (
        <button key={r} type="button" aria-pressed={r === value} onClick={() => onChange(r)}
                className={`rounded-[5px] px-2.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  r === value ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}
