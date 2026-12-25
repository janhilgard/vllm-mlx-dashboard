"use client";

import type { ReactNode } from "react";
import { CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";

export const axis = {
  tick: { fontSize: 11, fill: "#8d97a4" },
  tickLine: false,
  axisLine: false,
} as const;

/** What a line stands for, drawn like the line itself. */
export interface Key { name: string; color: string; dashed?: boolean; band?: boolean }

export function Keys({ keys }: { keys: Key[] }) {
  return (
    <ul className="narrow flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
      {keys.map((k) => (
        <li key={k.name} className="flex items-center gap-1.5">
          <svg width="14" height="8" aria-hidden="true">
            {k.band
              ? <rect width="14" height="8" rx="1.5" fill={k.color} opacity="0.35" />
              : <line x1="0" x2="14" y1="4" y2="4" stroke={k.color} strokeWidth="2" strokeDasharray={k.dashed ? "3 2.5" : undefined} />}
          </svg>
          {k.name}
        </li>
      ))}
    </ul>
  );
}

/** A time chart with its title and keys above it, so the plot keeps the full width and height. */
export function ChartFrame<T extends { label: string }>({ title, keys, data, height = 180, children }: {
  title: string; keys: Key[]; data: T[]; height?: number; children: ReactNode;
}) {
  return (
    <figure className="min-w-0 space-y-2">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-medium">{title}</span>
        <Keys keys={keys} />
      </figcaption>
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={data} margin={{ top: 6, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#373e48" vertical={false} />
          <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={48} />
          <Tooltip
            contentStyle={{ backgroundColor: "#2b3038", border: "1px solid #434b57", borderRadius: 6, fontSize: 12, padding: "6px 10px" }}
            labelStyle={{ color: "#a6afbb" }} itemStyle={{ padding: 0 }}
            cursor={{ stroke: "#667080" }}
          />
          {children}
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  );
}
