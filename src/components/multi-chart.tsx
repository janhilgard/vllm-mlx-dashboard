"use client";

import { ComposedChart, Area, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TimeSeriesPoint } from "@/types";
import { axis, Keys } from "./chart-frame";

export interface Series {
  key: string;
  name: string;
  color: string;
}

/** Small chart over the page's own last two minutes. A single series is filled; several get keys. */
export function MultiChart({ data, series, title, unit, height = 96, average = false }: {
  data: TimeSeriesPoint[];
  series: Series[];
  title: string;
  unit?: string;
  height?: number;
  /** Show the mean of each series over the visible window (incl. idle). */
  average?: boolean;
}) {
  const recent = data.slice(-60);
  const mean = (key: string) => {
    const v = recent.map((p) => Number((p as unknown as Record<string, unknown>)[key])).filter((x) => Number.isFinite(x));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  };
  return (
    <figure className="min-w-0 space-y-1.5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-medium">{title}</span>
        {average
          ? <span className="narrow text-xs text-muted-foreground">average {Math.round(mean(series[0].key)).toLocaleString("en-US")} {unit}</span>
          : series.length > 1 && <Keys keys={series} />}
      </figcaption>
      {recent.length < 2 ? (
        <div className="grid place-items-center rounded-md bg-muted/40 text-xs text-muted-foreground" style={{ height }}>Fills in from the second reading</div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <ComposedChart data={recent} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="#373e48" vertical={false} />
            <XAxis dataKey="label" {...axis} height={18} interval="preserveStartEnd" minTickGap={60} />
            <YAxis {...axis} width={40} tickCount={3} allowDecimals={false} />
            <Tooltip contentStyle={{ backgroundColor: "#2b3038", border: "1px solid #434b57", borderRadius: 6, fontSize: 12, padding: "6px 10px" }}
                     labelStyle={{ color: "#a6afbb" }} itemStyle={{ padding: 0 }} cursor={{ stroke: "#667080" }} />
            {series.length === 1 && (
              <Area type="monotone" dataKey={series[0].key} tooltipType="none" stroke="none" fill={series[0].color} fillOpacity={0.18} isAnimationActive={false} connectNulls />
            )}
            {series.map((x) => (
              <Line key={x.key} type="monotone" dataKey={x.key} name={x.name} stroke={x.color} strokeWidth={1.75} dot={false} isAnimationActive={false} connectNulls />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </figure>
  );
}
