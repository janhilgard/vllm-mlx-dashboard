"use client";

import { useState } from "react";
import type { ThermalPoint } from "@/types";
import { type Key, Keys } from "./chart-frame";

const clock = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });
const MINUTE = 60_000, MINUTES = 60;

const SPEED = {
  full: { name: "full speed", color: "#a9b4c1" },
  warm: { name: "slowed by heat", color: "var(--warm)" },
  hot: { name: "slowed by heavy heat", color: "var(--hot)" },
} as const;

interface Minute {
  t: number;
  /** Mean load in percent; null when nobody read it. */
  load: number | null;
  /** Mean clock while the GPU worked; null when it idled. */
  mhz: number | null;
  speed: keyof typeof SPEED;
}

const mean = (xs: Array<number | null>) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

function lastHour(points: ThermalPoint[]): Minute[] {
  if (!points.length) return [];
  const groups = Map.groupBy(points, (p) => Math.floor(p.t / MINUTE));
  const end = Math.floor(points[points.length - 1].t / MINUTE);
  return Array.from({ length: MINUTES }, (_, i) => {
    const m = end - MINUTES + 1 + i, g = groups.get(m) ?? [];
    const mhz = mean(g.map((p) => p.mhz));
    // Heat shows as a clock below the one the driver asks for, under macOS's thermal pressure.
    const asked = mean(g.map((p) => (p.mhz == null ? null : p.mhz_req)));
    const p = Math.max(0, ...g.map((x) => x.p ?? 0));
    const slowed = p > 0 && mhz != null && asked != null && mhz < asked * 0.95;
    return { t: m * MINUTE, load: mean(g.map((x) => x.gpu)), mhz, speed: !slowed ? "full" : p > 1 ? "hot" : "warm" };
  });
}

const whole = (v: number) => Math.round(v).toLocaleString("en-US");

/** The GPU's last hour, one column a minute: its height is the load, its colour says whether heat slowed the clock. */
export function GpuHour({ points, max }: { points: ThermalPoint[]; max: number | null }) {
  const [at, setAt] = useState<number | null>(null);
  const minutes = lastHour(points);
  const clocks = minutes.map((m) => m.mhz).filter((x): x is number => x != null);
  const slowed = minutes.filter((m) => m.speed !== "full").length;
  const low = Math.min(...clocks), high = Math.max(...clocks);
  const summary = !clocks.length ? "Idle all hour"
    : slowed ? `Slowed by heat for ${slowed} of ${MINUTES} minutes`
    : max && low >= max * 0.95 ? `Full clock, ${whole(max)} MHz, whenever it worked`
    : `Clock ${whole(low)} to ${whole(high)} MHz while it worked`;
  const keys: Key[] = slowed ? (["full", "warm", "hot"] as const).filter((k) => minutes.some((m) => m.speed === k && m.mhz != null)).map((k) => ({ ...SPEED[k], column: true })) : [];
  const shown = at == null ? null : minutes[at];

  return (
    <figure className="mt-auto space-y-2">
      <figcaption className="flex min-h-4 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>GPU load over the last hour</span>
        {keys.length > 0 ? <Keys keys={keys} /> : minutes.length > 0 && <span className="narrow">{summary}</span>}
      </figcaption>
      {!minutes.length ? <div className="h-[6.25rem]" /> : (
        <div role="img" aria-label={`GPU load by the minute over the last hour. ${summary}.`}>
          <div className="relative flex h-20 border-b border-input" onMouseLeave={() => setAt(null)}>
            <div className="pointer-events-none absolute inset-x-0 top-0 border-t" />
            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t" />
            {minutes.map((m, i) => (
              // The whole height reacts, not only the column.
              <div key={m.t} className="group relative flex h-full min-w-0 flex-1 items-end px-px" onMouseEnter={() => setAt(i)}>
                {m.load != null && (
                  <div className="w-full rounded-t-[2px]"
                       style={{ height: `max(2px, ${m.load}%)`, backgroundColor: m.load < 3 ? "var(--input)" : SPEED[m.speed].color, filter: at === i ? "brightness(1.25)" : undefined }} />
                )}
              </div>
            ))}
            {shown && (
              <div className="pointer-events-none absolute bottom-full z-10 mb-1.5 -translate-x-1/2 rounded-md border border-input bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap"
                   style={{ left: `clamp(4.5rem, ${((at! + 0.5) / MINUTES) * 100}%, calc(100% - 4.5rem))` }}>
                <div className="text-muted-foreground">{clock.format(shown.t)}</div>
                <div>{shown.load == null ? "No reading, the Mac was off" : shown.mhz == null ? `Idle, load ${whole(shown.load)}%` : `Load ${whole(shown.load)}%, clock ${whole(shown.mhz)} MHz`}</div>
                {shown.speed !== "full" && <div style={{ color: SPEED[shown.speed].color }}>{max ? `Slowed to ${whole((shown.mhz! / max) * 100)}% by heat` : "Slowed by heat"}</div>}
              </div>
            )}
          </div>
          <div className="relative mt-1.5 h-4 text-[11px] text-muted-foreground">
            {minutes.map((m, i) => (m.t % (15 * MINUTE) === 0 && i > 2 && i < MINUTES - 2) && (
              <span key={m.t} className="absolute -translate-x-1/2" style={{ left: `${((i + 0.5) / MINUTES) * 100}%` }}>{clock.format(m.t)}</span>
            ))}
          </div>
        </div>
      )}
    </figure>
  );
}
