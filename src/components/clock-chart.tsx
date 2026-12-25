"use client";

import { useId } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ThermalPoint } from "@/types";
import { level } from "@/lib/gpu-state";
import { axis, type Key, Keys } from "./chart-frame";

const clock = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });
const MINUTE = 60_000, QUARTER = 15 * MINUTE;

/** One line per state, so that the colour says where heat held the clock down. */
const BANDS = [
  { key: "cool", name: "no limit", color: "#dfe4ea", fill: 0.1 },
  { key: "warm", name: "moderate heat", color: "var(--warm)", fill: 0.2 },
  { key: "hot", name: "heavy heat", color: "var(--hot)", fill: 0.3 },
] as const;
const band = (p: number) => Math.min(p, 2);

interface Minute {
  t: number;
  /** Mean clock; null while the GPU idles, which leaves it without one. */
  mhz: number | null;
  /** Worst thermal pressure; null when the Mac was off and nobody read it. */
  p: number | null;
  cool: number | null; warm: number | null; hot: number | null;
  /** Bridge over idle minutes, between the clocks around them. */
  idle: number | null;
}

/** The sampler's readings by the minute, with the minutes it missed. */
function perMinute(points: ThermalPoint[]): Minute[] {
  const groups = new Map<number, ThermalPoint[]>();
  for (const x of points) {
    const m = Math.floor(x.t / MINUTE);
    const g = groups.get(m);
    if (g) g.push(x); else groups.set(m, [x]);
  }
  if (!groups.size) return [];
  const rows: Minute[] = [];
  for (let m = Math.min(...groups.keys()); m <= Math.max(...groups.keys()); m++) {
    const g = groups.get(m);
    const mhz = (g ?? []).map((x) => x.mhz).filter((x): x is number => x != null);
    rows.push({
      t: m * MINUTE,
      mhz: mhz.length ? Math.round(mhz.reduce((a, b) => a + b, 0) / mhz.length) : null,
      p: g ? Math.max(...g.map((x) => x.p ?? 0)) : null,
      cool: null, warm: null, hot: null, idle: null,
    });
  }
  rows.forEach((r, i) => {
    if (r.mhz == null) return;
    r[BANDS[band(r.p ?? 0)].key] = r.mhz;
    // The next minute closes the stretch, so that lines of two colours meet.
    const next = rows[i + 1];
    if (next?.mhz != null) next[BANDS[band(r.p ?? 0)].key] = next.mhz;
    let j = i + 1;
    while (rows[j]?.p != null && rows[j].mhz == null) j++;
    const end = rows[j]?.mhz;
    if (j > i + 1 && end != null) for (let k = i; k <= j; k++) rows[k].idle = r.mhz + ((end - r.mhz) * (k - i)) / (j - i);
  });
  return rows;
}

/** The fill's colours as hard stops across the busy part of the hour. */
function stops(rows: Minute[]): { at: number; band: number }[] {
  const busy = rows.filter((r) => r.mhz != null);
  const from = busy[0]?.t ?? 0, span = (busy[busy.length - 1]?.t ?? 0) - from || 1;
  return busy.flatMap((r, i) => {
    const b = band(r.p ?? 0), before = i ? band(busy[i - 1].p ?? 0) : b, at = (r.t - from) / span;
    return i === 0 || i === busy.length - 1 ? [{ at, band: before }] : before === b ? [] : [{ at, band: before }, { at, band: b }];
  });
}

/** The GPU clock over the last hour. A healthy hour is a flat line along the top. */
export function ClockChart({ points, max }: { points: ThermalPoint[]; max: number | null }) {
  const id = useId();
  const data = perMinute(points);
  const heat = BANDS.slice(1).filter((b) => data.some((r) => r[b.key] != null));
  const keys: Key[] = heat.map((b) => ({ name: b.name, color: b.color }));
  const from = data[0]?.t ?? 0, to = data[data.length - 1]?.t ?? 0;
  const ticks: number[] = [];
  for (let t = Math.ceil(from / QUARTER) * QUARTER; t <= to; t += QUARTER) ticks.push(t);

  return (
    <figure className="mt-auto space-y-2">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-xs text-muted-foreground">Clock over the last hour, MHz</span>
        {keys.length > 0 && <Keys keys={keys} />}
      </figcaption>
      {data.length < 2 ? (
        <div className="h-24" />
      ) : (
        <div role="img" aria-label={`GPU clock over the last hour, ${heat.length ? "with stretches slowed by heat" : "never slowed by heat"}`}>
          <ResponsiveContainer width="100%" height={96}>
            <ComposedChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#373e48" vertical={false} />
              <XAxis dataKey="t" type="number" scale="time" domain={[from, to]} ticks={ticks} tickFormatter={(t: number) => clock.format(t)} {...axis} height={18} />
              <YAxis orientation="right" domain={[0, max ?? "auto"]} ticks={max ? [0, max / 2, max] : undefined} tickFormatter={(v: number) => v.toLocaleString("en-US")} {...axis} width={40} />
              <Tooltip content={<Reading />} cursor={{ stroke: "#667080" }} />
              <defs>
                <linearGradient id={id}>
                  {stops(data).map((x, i) => <stop key={i} offset={x.at} stopColor={BANDS[x.band].color} stopOpacity={BANDS[x.band].fill} />)}
                </linearGradient>
              </defs>
              <Area dataKey={(r: Minute) => r.mhz ?? r.idle} stroke="none" fill={`url(#${id})`} fillOpacity={1} dot={false} activeDot={false} isAnimationActive={false} />
              <Line dataKey="idle" stroke="#667080" strokeWidth={1.25} strokeDasharray="2 3" dot={false} activeDot={false} isAnimationActive={false} />
              {BANDS.map((b) => (
                <Line key={b.key} dataKey={b.key} stroke={b.color} strokeWidth={1.75} dot={false} activeDot={false} isAnimationActive={false} />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}

function Reading({ active, payload }: { active?: boolean; payload?: readonly { payload?: Minute }[] }) {
  const r = payload?.[0]?.payload;
  if (!active || !r) return null;
  return (
    <div className="rounded-md border border-input bg-popover px-2.5 py-1.5 text-xs">
      <div className="text-muted-foreground">{clock.format(r.t)}</div>
      <div>{r.p == null ? "No reading, the Mac was off" : r.mhz == null ? "GPU idle" : `${r.mhz.toLocaleString("en-US")} MHz`}</div>
      {r.p != null && r.p > 0 && <div style={{ color: level(r.p)?.color }}>{level(r.p)?.name} thermal pressure</div>}
    </div>
  );
}
