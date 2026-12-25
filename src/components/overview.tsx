"use client";

import type { GpuMetrics, ServerStatus, SystemMetrics, LoadPoint, ThermalPoint } from "@/types";
import { useLoadHistory } from "@/hooks/use-load-history";
import { useThermal } from "@/hooks/use-thermal";
import type { ServerThroughput } from "@/hooks/use-realtime-throughput";
import { counters } from "@/lib/counters";
import { gpuState, level } from "@/lib/gpu-state";
import { modelName, shortName } from "@/lib/server-config";
import { fmtBytes } from "./engine-ui";
import { formatNumber } from "./metric-value";
import { Figure } from "./panel";

/**
 * The one question the page opens with: is the Mac's GPU running as fast as it can, and which
 * model is using it? The left half answers the first, the right half the second.
 */
export function Overview({ servers, gpu, system, throughput }: {
  servers: ServerStatus[];
  gpu?: GpuMetrics;
  system?: SystemMetrics;
  throughput: Record<string, ServerThroughput>;
}) {
  const { data: thermal } = useThermal("1h");
  const th = thermal?.current;
  const state = gpuState(gpu, th);
  const max = gpu?.gpu_max_mhz ?? th?.mhz_max ?? null;
  const num = (v: number | null | undefined, digits = 0) => (v == null ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: digits }));

  return (
    <div className="space-y-6">
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section aria-labelledby="gpu-state" className="flex min-w-0 flex-col gap-4">
          <div>
            <h2 id="gpu-state" className="wide text-3xl leading-tight font-semibold tracking-tight text-balance" style={{ color: state.color }}>
              {state.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{state.detail}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-[1fr_1.5fr_1fr_1fr]">
            <Big label="Temperature" value={num(th?.die)} unit="°C" color={level(th?.p)?.color} />
            <Big label="Clock" value={num(gpu?.gpu_mhz)} unit="MHz" />
            <Big label="Power" value={num(gpu?.gpu_power_watts)} unit="W" />
            <Big label="Load" value={num(gpu?.gpu_utilization_percent)} unit="%" />
          </dl>
          <ClockStrip points={thermal?.points ?? []} max={max} />
        </section>

        <ModelLedger servers={servers} throughput={throughput} system={system} />
      </div>
      <TokenLine servers={servers} />
    </div>
  );
}

function Big({ label, value, unit, color }: { label: string; value: string; unit: string; color?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="wide whitespace-nowrap text-2xl leading-tight font-semibold" style={{ color }}>
        {value}
        <span className="ml-1 text-sm font-normal text-muted-foreground" style={{ fontStretch: "100%" }}>{unit}</span>
      </dd>
    </div>
  );
}

const COLUMNS = 120;

/**
 * The last hour as a row of columns: height is the clock's share of its maximum, colour the
 * thermal pressure. A healthy hour is a full, even row; throttling eats into it and colours it.
 */
function ClockStrip({ points, max }: { points: ThermalPoint[]; max: number | null }) {
  const size = Math.max(1, Math.ceil(points.length / COLUMNS));
  const cols: { t: number; label: string; share: number | null; p: number }[] = [];
  for (let i = 0; i < points.length; i += size) {
    const part = points.slice(i, i + size);
    const mhz = part.map((x) => x.mhz).filter((x): x is number => x != null);
    cols.push({
      t: part[0].t, label: part[0].label,
      share: mhz.length && max ? mhz.reduce((a, b) => a + b, 0) / mhz.length / max : null,
      p: Math.max(...part.map((x) => x.p ?? 0)),
    });
  }
  const heat = cols.some((c) => c.p > 0);
  return (
    <figure className="mt-auto space-y-1.5">
      <div className="flex h-16 items-end gap-px border-t border-dashed border-input" role="img"
           aria-label={`GPU clock over the last hour, ${heat ? "with stretches slowed by heat" : "without thermal pressure"}`}>
        {cols.map((c) => (
          <div key={c.t} className="min-w-0 flex-1" title={`${c.label}  ${c.share == null ? "idle" : `${Math.round(c.share * (max ?? 0))} MHz`}  ${level(c.p)?.name ?? ""}`}
               style={{
                 height: c.share == null ? 2 : `${Math.max(4, c.share * 100)}%`,
                 backgroundColor: c.p > 0 ? level(c.p)?.color : c.share == null ? "var(--input)" : "#c3cad3",
               }} />
        ))}
      </div>
      <figcaption className="flex flex-wrap justify-between gap-x-4 text-xs text-muted-foreground">
        <span>GPU clock, last hour{max ? `. Full height is ${max.toLocaleString("en-US")} MHz` : ""}</span>
        {heat && (
          <span className="flex gap-3">
            <Swatch color="var(--warm)">moderate heat</Swatch>
            <Swatch color="var(--hot)">heavy heat</Swatch>
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function Swatch({ color, children }: { color: string; children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: color }} />
      {children}
    </span>
  );
}

const rate = (v: number) => (v >= 10 ? Math.round(v).toLocaleString("en-US") : v > 0 ? v.toFixed(1) : "0");

/** Every model on one line, with the totals under them. A name leads to the model's own panel. */
function ModelLedger({ servers, throughput, system }: {
  servers: ServerStatus[]; throughput: Record<string, ServerThroughput>; system?: SystemMetrics;
}) {
  const { data: load } = useLoadHistory("1h");
  const rows = servers.map((s) => {
    const c = s.online ? counters(s) : null;
    return {
      s, up: s.online && c != null,
      gen: s.online ? throughput[s.config.id]?.generation ?? 0 : 0,
      prompt: s.online ? throughput[s.config.id]?.prompt ?? 0 : 0,
      running: c?.running ?? 0, waiting: c?.waiting ?? 0,
      mem: s.splash?.memory_current_bytes ?? 0, budget: s.splash?.memory_budget_bytes ?? 0,
    };
  });
  const sum = (k: "gen" | "prompt" | "running" | "waiting") => rows.reduce((a, r) => a + r[k], 0);
  const cell = "py-3 pl-4 text-right whitespace-nowrap";
  const head = "narrow pb-2 pl-4 text-right text-xs font-normal text-muted-foreground";
  return (
    <section aria-label="Models" className="min-w-0">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th scope="col" className="narrow pb-2 text-left text-xs font-normal text-muted-foreground">Model</th>
            <th scope="col" className={`${head} hidden xl:table-cell`}>Decoding, last hour</th>
            <th scope="col" className={head}>Decoding</th>
            <th scope="col" className={head}>Encoding</th>
            <th scope="col" className={head}>Requests</th>
            <th scope="col" className={`${head} hidden sm:table-cell`}>Memory</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ s, up, ...r }) => (
            <tr key={s.config.id} className="border-t">
              <th scope="row" className="py-3 text-left font-medium">
                <a href={`#${s.config.id}`} className="flex items-center gap-2.5 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="h-7 w-1 shrink-0 rounded-full" style={{ backgroundColor: up ? s.config.color : "var(--input)" }} />
                  <span className="hidden xl:inline">{modelName(s.config)}</span>
                  <span className="xl:hidden">{shortName(s.config)}</span>
                </a>
              </th>
              {up ? (
                <>
                  <td className="hidden py-2 pl-4 xl:table-cell">
                    <Trace values={perMinute(load?.points ?? [], s.config.id)} color={s.config.color} />
                  </td>
                  <td className={cell}><Rate v={r.gen} strong /></td>
                  <td className={cell}><Rate v={r.prompt} /></td>
                  <td className={cell}>
                    {r.running}
                    {r.waiting > 0 && <span className="narrow ml-1.5 text-xs text-warm">+{r.waiting} waiting</span>}
                  </td>
                  <td className={`${cell} hidden sm:table-cell`}>
                    {fmtBytes(r.mem)}
                    {r.budget > 0 && <span className="narrow ml-1 text-xs text-muted-foreground">of {fmtBytes(r.budget)}</span>}
                  </td>
                </>
              ) : (
                <td colSpan={5} className="py-3 pl-4 text-right text-hot">{s.online ? "Online, but no data" : "Offline"}</td>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-input">
            <th scope="row" className="py-3 text-left font-normal text-muted-foreground">Together</th>
            <td className="hidden xl:table-cell" />
            <td className={cell}><Rate v={sum("gen")} strong /></td>
            <td className={cell}><Rate v={sum("prompt")} /></td>
            <td className={cell}>
              {sum("running")}
              {sum("waiting") > 0 && <span className="narrow ml-1.5 text-xs text-warm">+{sum("waiting")} waiting</span>}
            </td>
            <td className={`${cell} hidden sm:table-cell`}>
              {system ? fmtBytes(system.memory_used_bytes) : "—"}
              {system && <span className="narrow ml-1 text-xs text-muted-foreground">of {fmtBytes(system.memory_total_bytes)}</span>}
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

function Rate({ v, strong }: { v: number; strong?: boolean }) {
  return (
    <span className={v > 0 ? (strong ? "font-semibold" : "") : "text-muted-foreground"}>
      {rate(v)}
      <span className="narrow ml-1 text-xs font-normal text-muted-foreground">tok/s</span>
    </span>
  );
}

/** One mean decoding rate per minute of the sampler's last hour. */
function perMinute(points: LoadPoint[], id: string): number[] {
  const minutes = new Map<number, number[]>();
  for (const p of points) {
    const m = Math.floor(p.t / 60_000);
    minutes.set(m, [...(minutes.get(m) ?? []), Number(p[`${id}_gen` as keyof LoadPoint] ?? 0)]);
  }
  return [...minutes.values()].map((v) => v.reduce((a, b) => a + b, 0) / v.length);
}

/** The last hour's decoding rate, filled in the model's colour, on its own scale. */
function Trace({ values, color }: { values: number[]; color: string }) {
  const w = 132, h = 28, top = Math.max(1, ...values);
  if (values.length < 2) return <div className="ml-auto" style={{ width: w, height: h }} />;
  const x = (i: number) => (i / (values.length - 1)) * w;
  const line = values.map((v, i) => `${x(i).toFixed(1)},${(h - 1 - (v / top) * (h - 3)).toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} className="ml-auto block" aria-hidden="true">
      <polygon points={`${x(0).toFixed(1)},${h} ${line} ${w},${h}`} fill={color} opacity="0.22" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Tokens since the engines started: what was generated, and how much of the prompts the cache saved. */
function TokenLine({ servers }: { servers: ServerStatus[] }) {
  const c = servers.filter((s) => s.online).map(counters).filter((x): x is NonNullable<typeof x> => x != null);
  const gen = c.reduce((a, x) => a + x.gen, 0), computed = c.reduce((a, x) => a + x.prompt, 0), cached = c.reduce((a, x) => a + x.cached, 0);
  const total = computed + cached;
  const share = total ? (cached / total) * 100 : 0;
  return (
    <section aria-label="Tokens since start" className="grid items-end gap-x-10 gap-y-3 border-t pt-4 sm:grid-cols-[auto_auto_minmax(0,1fr)]">
      <dl className="flex gap-10 sm:contents">
        <Figure label="Generated since start" value={formatNumber(gen)} unit="tokens" />
        <Figure label="Prompts since start" value={formatNumber(total)} unit="tokens" />
      </dl>
      <div className="min-w-0 space-y-1.5">
        <div className="flex justify-between gap-4 text-xs">
          <span>{formatNumber(cached)} from cache, {share.toFixed(0)}%</span>
          <span className="text-muted-foreground">{formatNumber(computed)} computed</span>
        </div>
        <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${share.toFixed(0)}% of prompt tokens came from the cache`}>
          <div className="bg-foreground" style={{ width: `${share}%` }} />
          <div className="flex-1 bg-input" />
        </div>
      </div>
    </section>
  );
}
