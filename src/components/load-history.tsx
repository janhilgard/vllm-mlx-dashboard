"use client";

import { useState } from "react";
import { Area, Line, YAxis } from "recharts";
import { SERVERS, shortName } from "@/lib/server-config";
import { useLoadHistory } from "@/hooks/use-load-history";
import { type Range } from "@/hooks/use-thermal";
import type { LoadPoint } from "@/types";
import { axis, ChartFrame } from "./chart-frame";
import { Panel, RangeSwitch } from "./panel";

/**
 * Server load over time, from the server-side sampler (every 10 s, kept
 * 14 days) — unlike the live charts it does not depend on the page being
 * open. Each point is a bucket: the line is the average, the faint band the
 * peak, so a short spike does not vanish in the mean.
 */
export function LoadHistory() {
  const [range, setRange] = useState<Range>("6h");
  const { data } = useLoadHistory(range);
  const pts: LoadPoint[] = data?.points ?? [];
  // Only engines that did something in this range: an idle fallback (oMLX)
  // would draw two flat zero lines and two legend entries for nothing.
  const active = SERVERS.filter((s) =>
    pts.some((p) => Number(p[`${s.id}_prompt` as keyof LoadPoint]) > 0 || Number(p[`${s.id}_gen` as keyof LoadPoint]) > 0));

  const total = data?.mem_total_gb ?? null;
  const line = { dot: false, isAnimationActive: false, connectNulls: true } as const;

  return (
    <Panel
      title="Load over time"
      aside={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {data && <span className="narrow text-xs text-muted-foreground">Lines are averages over {data.bucket_s >= 60 ? `${data.bucket_s / 60} min` : `${data.bucket_s} s`}, bands are peaks</span>}
          <RangeSwitch value={range} onChange={setRange} label="Range of the load charts" />
        </div>
      }
    >
      {pts.length < 2 ? (
        <p className="py-6 text-sm text-muted-foreground">The sampler reads the machine every 10 seconds. The charts start with its second reading.</p>
      ) : (
        <div className="grid gap-x-10 gap-y-7 lg:grid-cols-2">
          <ChartFrame title="Tokens per second" data={pts} keys={[
            ...active.map((s) => ({ name: shortName(s), color: s.color })),
            { name: "encoding", color: "#a6afbb" }, { name: "decoding", color: "#a6afbb", dashed: true },
          ]}>
            <YAxis {...axis} width={42} />
            {active.map((s) => (
              <Line key={`${s.id}_prompt`} dataKey={`${s.id}_prompt`} name={`${shortName(s)} encoding`} stroke={s.color} strokeWidth={1.5} {...line} />
            ))}
            {active.map((s) => (
              <Line key={`${s.id}_gen`} dataKey={`${s.id}_gen`} name={`${shortName(s)} decoding`} stroke={s.color} strokeWidth={1.5} strokeDasharray="4 3" {...line} />
            ))}
          </ChartFrame>

          <ChartFrame title="Requests, all models" data={pts} keys={[{ name: "running", color: "#dfe4ea" }, { name: "waiting", color: "var(--warm)" }]}>
            <YAxis {...axis} width={42} allowDecimals={false} />
            <Area dataKey="waiting_max" name="waiting, peak" stroke="none" fill="var(--warm)" fillOpacity={0.16} isAnimationActive={false} />
            <Area dataKey="running_max" name="running, peak" stroke="none" fill="#dfe4ea" fillOpacity={0.12} isAnimationActive={false} />
            <Line dataKey="running" name="running" stroke="#dfe4ea" strokeWidth={1.5} {...line} />
            <Line dataKey="waiting" name="waiting" stroke="var(--warm)" strokeWidth={1.5} {...line} />
          </ChartFrame>

          <ChartFrame title="GPU and CPU" data={pts} keys={[
            { name: "GPU %", color: "#dfe4ea" }, { name: "CPU %", color: "#7d8a9a" }, { name: "GPU power, W (right)", color: "var(--warm)", dashed: true },
          ]}>
            <YAxis yAxisId="pct" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} {...axis} width={42} />
            <YAxis yAxisId="w" orientation="right" {...axis} width={34} />
            <Area yAxisId="pct" dataKey="gpu" name="GPU %" stroke="#dfe4ea" strokeWidth={1.5} fill="#dfe4ea" fillOpacity={0.07} {...line} />
            <Area yAxisId="pct" dataKey="cpu_max" name="CPU %, peak" stroke="none" fill="#7d8a9a" fillOpacity={0.2} isAnimationActive={false} />
            <Line yAxisId="pct" dataKey="cpu" name="CPU %" stroke="#7d8a9a" strokeWidth={1.5} {...line} />
            <Line yAxisId="w" dataKey="gpu_w" name="GPU power, W" stroke="var(--warm)" strokeWidth={1.25} strokeDasharray="3 3" {...line} />
          </ChartFrame>

          <ChartFrame title={total ? `Memory, GB of ${total}` : "Memory, GB"} data={pts} keys={[
            { name: "used", color: "#dfe4ea" }, { name: "swap", color: "var(--hot)" }, { name: "CPU load (right)", color: "#7d8a9a", dashed: true },
          ]}>
            <YAxis yAxisId="gb" domain={[0, total ?? "auto"]} ticks={total ? [0, 1, 2, 3, 4].map((x) => (x * total) / 4) : undefined} {...axis} width={42} />
            <YAxis yAxisId="load" orientation="right" {...axis} width={34} />
            <Area yAxisId="gb" dataKey="mem_gb" name="used, GB" stroke="#dfe4ea" fill="#dfe4ea" fillOpacity={0.1} strokeWidth={1.5} {...line} />
            <Line yAxisId="gb" dataKey="swap_gb" name="swap, GB" stroke="var(--hot)" strokeWidth={1.5} {...line} />
            <Line yAxisId="load" dataKey="load1" name="CPU load, 1 min" stroke="#7d8a9a" strokeWidth={1.25} strokeDasharray="3 3" {...line} />
          </ChartFrame>
        </div>
      )}
    </Panel>
  );
}
