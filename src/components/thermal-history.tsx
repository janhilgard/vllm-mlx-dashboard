"use client";

import { useState } from "react";
import { Area, Line, YAxis } from "recharts";
import { type Range, useThermal } from "@/hooks/use-thermal";
import { level, LEVELS } from "@/lib/gpu-state";
import { shortNameOf } from "@/lib/server-config";
import type { ThermalEpisode } from "@/types";
import { axis, ChartFrame } from "./chart-frame";
import { Figure, Group, Panel, RangeSwitch } from "./panel";

const time = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const clock = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });

function duration(ms: number): string {
  const m = Math.round(ms / 60_000);
  return m < 1 ? `${Math.round(ms / 1000)} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/**
 * Temperatures, fans and GPU throttling over time, from the server-side
 * sampler (every 10 s). macOS lowers the GPU clock under thermal pressure:
 * the GPU then runs below the clock its driver asks for, which is what the
 * clock chart shows. The episodes list every stretch under pressure with what
 * ran during it, to see what heats the Mac and when.
 */
export function ThermalHistory() {
  const [range, setRange] = useState<Range>("24h");
  const { data } = useThermal(range);
  const pts = data?.points ?? [];
  const now = data?.current;
  const pressed = data ? data.pressure_share.slice(1).reduce((a, b) => a + b, 0) : 0;
  const n = (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toLocaleString("en-US"));
  const line = { dot: false, isAnimationActive: false, connectNulls: true } as const;
  const pressure = <Area yAxisId="p" dataKey="p" name="pressure level" type="stepAfter" stroke="none" fill="var(--hot)" fillOpacity={0.15} isAnimationActive={false} />;

  return (
    <Panel
      title="Heat and GPU clock"
      aside={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {data && <span className="narrow text-xs text-muted-foreground">Under thermal pressure {pressed.toFixed(pressed < 10 ? 1 : 0)}% of this range</span>}
          <RangeSwitch value={range} onChange={setRange} label="Range of the heat charts" />
        </div>
      }
    >
      <div className="space-y-7">
        {now && (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
            <Figure label="Thermal pressure" value={<span style={{ color: level(now.p)?.color }}>{level(now.p)?.name ?? "—"}</span>} />
            <Figure label="GPU clock" value={now.mhz == null ? "idle" : n(now.mhz)} unit={now.mhz == null ? undefined : "MHz"} note={now.mhz == null ? undefined : `asked ${n(now.mhz_req)}`} />
            <Figure label="Chip, hottest" value={n(now.die)} unit="°C" note={`mean ${n(now.die_avg)}`} />
            <Figure label="GPU sensors" value={n(now.fam?.Tg)} unit="°C" note={now.top ? `${now.top[0]} ${n(now.top[1])}` : undefined} />
            <Figure label="Fans" value={n(now.fan)} unit="rpm" note={`max ${n(now.fan_max)}`} />
            <Figure label="GPU power" value={n(now.gpu_w)} unit="W" note={`CPU ${n(now.cpu_w)}`} />
          </dl>
        )}

        {pts.length < 2 ? (
          <p className="py-6 text-sm text-muted-foreground">The sampler reads the sensors every 10 seconds. The charts start with its second reading.</p>
        ) : (
          <div className="grid gap-x-10 gap-y-7 lg:grid-cols-2">
            <ChartFrame title="GPU clock, MHz" data={pts} keys={[
              { name: "granted", color: "#dfe4ea" }, { name: "asked by the driver", color: "#7d8a9a", dashed: true },
              { name: "GPU load, % (right)", color: "#7d8a9a" }, { name: "thermal pressure", color: "var(--hot)", band: true },
            ]}>
              <YAxis yAxisId="mhz" domain={[0, now?.mhz_max ?? "auto"]} {...axis} width={42} />
              <YAxis yAxisId="pct" orientation="right" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} {...axis} width={34} />
              <YAxis yAxisId="p" hide domain={[0, 3]} />
              {pressure}
              <Line yAxisId="pct" dataKey="gpu" name="GPU load, %" stroke="#7d8a9a" strokeWidth={1} {...line} />
              <Line yAxisId="mhz" dataKey="mhz_req" name="asked, MHz" stroke="#7d8a9a" strokeWidth={1.25} strokeDasharray="4 3" {...line} />
              <Line yAxisId="mhz" dataKey="mhz_min" name="lowest, MHz" stroke="#dfe4ea" strokeOpacity={0.35} strokeWidth={1} {...line} />
              <Line yAxisId="mhz" dataKey="mhz" name="granted, MHz" stroke="#dfe4ea" strokeWidth={1.75} {...line} />
            </ChartFrame>

            <ChartFrame title="Temperature, °C" data={pts} keys={[
              { name: "chip", color: "var(--hot)" }, { name: "GPU sensors", color: "var(--warm)" }, { name: "CPU sensors", color: "#dfe4ea" },
              { name: "fans, rpm (right)", color: "#7d8a9a", dashed: true }, { name: "thermal pressure", color: "var(--hot)", band: true },
            ]}>
              <YAxis yAxisId="c" domain={[20, 100]} ticks={[20, 40, 60, 80, 100]} allowDataOverflow {...axis} width={42} />
              <YAxis yAxisId="rpm" orientation="right" domain={[0, now?.fan_max ?? "auto"]} {...axis} width={34} />
              <YAxis yAxisId="p" hide domain={[0, 3]} />
              {pressure}
              <Line yAxisId="rpm" dataKey="fan" name="fans, rpm" stroke="#7d8a9a" strokeWidth={1.25} strokeDasharray="4 3" {...line} />
              <Line yAxisId="c" dataKey="tp" name="CPU sensors" stroke="#dfe4ea" strokeWidth={1.25} {...line} />
              <Line yAxisId="c" dataKey="tg" name="GPU sensors" stroke="var(--warm)" strokeWidth={1.5} {...line} />
              <Line yAxisId="c" dataKey="die_peak" name="chip, peak" stroke="var(--hot)" strokeOpacity={0.45} strokeWidth={1} {...line} />
              <Line yAxisId="c" dataKey="die" name="chip" stroke="var(--hot)" strokeWidth={1.75} {...line} />
            </ChartFrame>
          </div>
        )}

        {data && <Episodes episodes={data.episodes} share={data.pressure_share} />}
      </div>
    </Panel>
  );
}

function Episodes({ episodes, share }: { episodes: ThermalEpisode[]; share: number[] }) {
  return (
    <Group title="When heat slowed the GPU" aside={
      <span className="flex gap-3">{LEVELS.slice(0, 3).map((l, i) => <span key={l.name}>{l.name} {(share[i] ?? 0).toFixed(0)}%</span>)}</span>
    }>
      {episodes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Not once in this range.</p>
      ) : (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 narrow bg-card text-xs text-muted-foreground">
              <tr className="text-left">
                <th className="py-1 pr-3 font-normal">When</th>
                <th className="pr-3 text-right font-normal">Lasted</th>
                <th className="pr-3 font-normal">Worst</th>
                <th className="pr-3 text-right font-normal">Chip max</th>
                <th className="pr-3 text-right font-normal">GPU sensors max</th>
                <th className="pr-3 text-right font-normal">Fans max</th>
                <th className="pr-3 text-right font-normal">GPU clock</th>
                <th className="pr-3 text-right font-normal">GPU load</th>
                <th className="font-normal">Decoding and encoding, tok/s</th>
              </tr>
            </thead>
            <tbody>
              {episodes.map((e) => {
                const l = level(e.peak);
                // The clock sits at or above what the driver asks unless pressure caps it.
                const capped = e.clock_ratio != null && e.clock_ratio < 0.95;
                return (
                  <tr key={e.from} className="border-t">
                    <td className="py-1.5 pr-3 whitespace-nowrap">{time.format(new Date(e.from))}–{clock.format(new Date(e.to))}</td>
                    <td className="pr-3 text-right whitespace-nowrap">{duration(e.to - e.from)}</td>
                    <td className="pr-3" style={{ color: l?.color }}>{l?.name}</td>
                    <td className="pr-3 text-right whitespace-nowrap">{e.die_max ?? "—"} °C</td>
                    <td className="pr-3 text-right whitespace-nowrap">{e.tg_max ?? "—"} °C</td>
                    <td className="pr-3 text-right whitespace-nowrap">{e.fan_max != null ? e.fan_max.toLocaleString("en-US") : "—"} rpm</td>
                    <td className="pr-3 text-right whitespace-nowrap">
                      {e.mhz_avg ?? "—"} MHz
                      {capped && <span className="narrow ml-1.5 text-xs text-hot" title="Mean granted clock against the clock the driver asked for">{Math.round(e.clock_ratio! * 100)}% of asked</span>}
                      <span className="narrow ml-1.5 text-xs text-muted-foreground">low {e.mhz_min ?? "—"}</span>
                    </td>
                    <td className="pr-3 text-right whitespace-nowrap">{e.gpu_avg ?? "—"}%</td>
                    <td className="whitespace-nowrap">
                      {e.engines.length ? (
                        e.engines.map((x, i) => (
                          <span key={x.id}>
                            {i > 0 && <span className="text-muted-foreground">, </span>}
                            {shortNameOf(x.id)} {x.gen}
                            <span className="text-muted-foreground"> and {x.prompt}</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-muted-foreground">idle</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Group>
  );
}
