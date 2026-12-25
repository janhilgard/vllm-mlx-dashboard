"use client";

import type { ReactNode } from "react";
import { AlignLeft, FileText, Film, Image as ImageIcon, type LucideIcon } from "lucide-react";
import type { ServerStatus, SplashStatus, TimeSeriesPoint } from "@/types";
import { useWindowRate } from "@/hooks/use-window-rate";
import { modelName } from "@/lib/server-config";
import { formatNumber } from "./metric-value";
import { MultiChart } from "./multi-chart";
import { fmtBytes, fmtDuration } from "./engine-ui";
import { Figure, Group } from "./panel";

const INPUTS: Record<string, { name: string; icon: LucideIcon }> = {
  text: { name: "text", icon: AlignLeft },
  image: { name: "images", icon: ImageIcon },
  pdf: { name: "PDF", icon: FileText },
  video: { name: "video", icon: Film },
};

/** What the model reads, straight from the server, so it cannot go stale with a model change. */
function Inputs({ inputs }: { inputs: string[] }) {
  return (
    <ul aria-label="Inputs the model reads" className="mt-2 flex flex-wrap gap-1.5">
      {inputs.map((key) => {
        const { name, icon: Icon } = INPUTS[key] ?? { name: key, icon: FileText };
        return (
          <li key={key} className="narrow inline-flex items-center gap-1.5 rounded bg-input px-2 py-0.5 text-xs">
            <Icon className="size-3.5" aria-hidden="true" />{name}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * One Splash server (DFlash2 speculative decoding) in three columns: what it is doing now, the
 * last two minutes, and how it has been doing since it started. The requests themselves are in
 * the live list above, for all servers together.
 *
 * Two tok/s per phase, because they answer different questions:
 * - delivered: tokens per second of wall-clock time, what the server gives its clients;
 * - while computing: tokens per second of time the GPU actually spent in that phase,
 *   how fast it works when it works. The gap is idle time.
 */
export function SplashCard({ server, history, timestamp }: {
  server: ServerStatus;
  history: TimeSeriesPoint[];
  timestamp?: number;
}) {
  const { config, online, splash: s, error } = server;
  const rate = useWindowRate(
    s ? {
      pt: s.prefill_input_tokens, pw: s.prefill_wall_ms,
      dt: s.decode_output_tokens, dw: s.decode_wall_ms,
      done: s.requests.completed,
    } : null,
    timestamp,
  );
  const up = online && !!s?.ready;
  const state = !online ? "Offline" : !s ? "No data" : !s.ready ? "Starting" : s.stages.prefilling + s.stages.decoding > 0 ? "Computing" : "Idle";

  return (
    <section id={config.id} className="scroll-mt-4 rounded-lg bg-card px-4 py-4 sm:px-6 sm:py-5">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="flex min-w-0 gap-3">
          <span className="mt-0.5 w-1 shrink-0 rounded-full" style={{ backgroundColor: up ? config.color : "var(--input)" }} />
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-baseline gap-x-3 text-lg leading-tight font-semibold">
              {modelName(config)}
              <span className={`text-sm font-normal ${up ? "text-muted-foreground" : "text-hot"}`}>{state}</span>
            </h2>
            {config.role && <p className="mt-0.5 text-sm text-muted-foreground" lang="cs">{config.role}</p>}
            {s && s.inputs.length > 0 && <Inputs inputs={s.inputs} />}
          </div>
        </div>
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <Figure label="Port" value={config.port} />
          <Figure label="Draft" value={config.draft ?? "DFlash2"} />
          {s && <Figure label="Context" value={formatNumber(s.max_context)} unit="tokens" />}
          {s?.started_at && timestamp && <Figure label="Up for" value={fmtDuration(timestamp / 1000 - s.started_at)} />}
        </dl>
      </header>

      {!online || !s ? (
        <p className="text-sm text-muted-foreground">
          {online ? error ?? "Waiting for the first status." : `Nothing answers on port ${config.port}. The last requests are in the load history.`}
        </p>
      ) : (
        <div className="grid gap-x-10 gap-y-7 lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_minmax(0,4fr)]">
          <div className="space-y-7">
            <Group title="Requests by stage"><Pipeline s={s} color={config.color} /></Group>
            <Group title="Speed" aside={rate ? "last 20 s" : "measuring"}>
              <table className="w-full text-sm">
                <thead className="narrow text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="pb-1 text-left font-normal">Phase</th>
                    <th scope="col" className="pb-1 text-right font-normal">Delivered</th>
                    <th scope="col" className="pb-1 text-right font-normal">While computing</th>
                    <th scope="col" className="pb-1 text-right font-normal">In the batch</th>
                  </tr>
                </thead>
                <tbody>
                  <SpeedRow name="Encoding" rate={rate?.pt} busy={rate?.pw} tokens={s.prefill_input_tokens} wall={s.prefill_wall_ms} batch={s.current_prefill} />
                  <SpeedRow name="Decoding" rate={rate?.dt} busy={rate?.dw} tokens={s.decode_output_tokens} wall={s.decode_wall_ms} batch={s.current_decode} />
                </tbody>
              </table>
              <dl className="grid grid-cols-2 gap-x-6 border-t pt-2.5">
                <Figure label="Finished requests" value={rate ? formatNumber(rate.done * 60) : "—"} unit="per minute" />
                <Figure label="Time spent computing" value={rate ? Math.min(100, (rate.pw + rate.dw) / 10).toFixed(0) : "—"} unit="%" />
              </dl>
            </Group>
            <Group title="Latency">
              <table className="w-full text-sm">
                <thead className="narrow text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="pb-1 text-left font-normal">Wait for</th>
                    <th scope="col" className="pb-1 text-right font-normal">Median</th>
                    <th scope="col" className="pb-1 text-right font-normal">Slowest 5%</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t"><td className="py-1.5">First token</td><td className="text-right">{ms(s.ttft_p50_ms)}</td><td className="text-right">{ms(s.ttft_p95_ms)}</td></tr>
                  <tr className="border-t"><td className="py-1.5">Each next token</td><td className="text-right">{ms(s.itl_p50_ms)}</td><td className="text-right">{ms(s.itl_p95_ms)}</td></tr>
                </tbody>
              </table>
            </Group>
          </div>

          {/* Encoding and decoding differ by an order of magnitude: on one axis the decoding
              line is flat, so each has its own chart and scale. */}
          <div className="space-y-5">
            <MultiChart data={history} title="Encoding" unit="tok/s" average series={[{ key: `${config.id}_prompt`, name: "encoding", color: config.color }]} />
            <MultiChart data={history} title="Decoding" unit="tok/s" average series={[{ key: config.id, name: "decoding", color: config.color }]} />
            <MultiChart data={history} title="Requests" series={[
              { key: `${config.id}_requests`, name: "running", color: config.color },
              { key: `${config.id}_waiting`, name: "waiting", color: "var(--warm)" },
            ]} />
          </div>

          <div className="space-y-7 lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-x-10 lg:gap-y-7 lg:space-y-0 xl:col-span-1 xl:block xl:space-y-7">
            <Group title="Memory" aside={s.memory_pressure === "normal" ? undefined : <span className="text-warm">{s.memory_pressure} pressure</span>}>
              <Meter value={s.memory_budget_bytes ? s.memory_current_bytes / s.memory_budget_bytes : 0} color={s.memory_pressure === "normal" ? "#c3cad3" : "var(--warm)"} />
              <p className="text-sm">{fmtBytes(s.memory_current_bytes)}<span className="text-muted-foreground"> of its {fmtBytes(s.memory_budget_bytes)} limit</span></p>
            </Group>
            <Group title="Prompt cache">
              <Meter value={s.cache.hit_rate} color="#c3cad3" />
              <p className="text-sm">
                {(s.cache.hit_rate * 100).toFixed(0)}%<span className="text-muted-foreground"> of requests hit, {formatNumber(s.cache.reused_tokens)} tokens reused, {s.kv.pages_active} pages active</span>
              </p>
            </Group>
            <Group title="Drafted tokens">
              <Meter value={s.draft_acceptance ?? 0} color="#c3cad3" />
              <p className="text-sm">
                {((s.draft_acceptance ?? 0) * 100).toFixed(0)}%<span className="text-muted-foreground"> accepted, {formatNumber(s.accepted_draft_tokens)} of {formatNumber(s.drafted_tokens)}</span>
              </p>
            </Group>
            <DecodeWidths widths={s.decode_width} color={config.color} />
            <Group title="Since start">
              <dl className="grid grid-cols-3 gap-x-4">
                <Figure label="Completed" value={formatNumber(s.requests.completed)} />
                <Figure label="Cancelled" value={formatNumber(s.requests.cancelled)} />
                <Figure label="Failed" value={formatNumber(s.requests.failed)} alert={s.requests.failed > 0} />
              </dl>
              {s.capacity_failures + s.metal_failures > 0 && (
                <p className="text-sm text-hot">{s.capacity_failures} ran out of memory, {s.metal_failures} failed on the GPU</p>
              )}
            </Group>
          </div>
        </div>
      )}
    </section>
  );
}

const ms = (v: number | null) => (v == null ? "—" : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v.toFixed(0)} ms`);

function Meter({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%`, backgroundColor: color }} />
    </div>
  );
}

function SpeedRow({ name, rate, busy, tokens, wall, batch }: {
  name: string; rate?: number; busy?: number; tokens: number; wall: number; batch: SplashStatus["current_prefill"];
}) {
  // Until the window has work in this phase, the speed since the engine started.
  const kernel = rate != null && busy != null && busy > 0 ? rate / (busy / 1000) : wall ? tokens / (wall / 1000) : 0;
  const cell = "py-1.5 text-right whitespace-nowrap";
  const unit: ReactNode = <span className="narrow ml-1 text-xs text-muted-foreground">tok/s</span>;
  return (
    <tr className="border-t">
      <th scope="row" className="py-1.5 text-left font-normal">{name}</th>
      <td className={`${cell} ${rate ? "font-semibold" : "text-muted-foreground"}`}>{rate == null ? "—" : formatNumber(rate)}{unit}</td>
      <td className={cell}>{formatNumber(kernel)}{unit}</td>
      <td className={`${cell} ${batch ? "" : "text-muted-foreground"}`}>{batch ? `${batch.width} ${batch.width === 1 ? "request" : "requests"}` : "none"}</td>
    </tr>
  );
}

/** The stages a request passes, in order. A wait appears only when something is in it. */
function Pipeline({ s, color }: { s: SplashStatus; color: string }) {
  const st = s.stages;
  const steps: { name: string; n: number; kind: "pass" | "wait" | "work" }[] = [
    { name: "Received", n: st.http_active, kind: "pass" },
    { name: "Preparing", n: st.preparing + st.preparing_waiting, kind: "pass" },
    { name: "Queued", n: st.queued + st.admission_waiting, kind: "wait" },
    ...[
      { name: "Needs memory", n: st.waiting_memory, kind: "wait" as const },
      { name: "Needs prefix", n: st.waiting_prefix, kind: "wait" as const },
      { name: "Needs mask", n: st.waiting_mask, kind: "wait" as const },
    ].filter((x) => x.n > 0),
    { name: "Encoding", n: st.prefilling, kind: "work" },
    { name: "Decoding", n: st.decoding, kind: "work" },
  ];
  return (
    <ol className="flex flex-wrap gap-px overflow-hidden rounded-md">
      {steps.map(({ name, n, kind }) => (
        <li key={name} className="min-w-[3.75rem] flex-1 bg-muted/60 px-2 py-2 sm:px-2.5"
            style={n > 0 && kind === "work" ? { backgroundColor: `color-mix(in oklab, ${color} 24%, var(--card))` } : undefined}>
          <span className={`block text-lg leading-tight font-semibold ${n === 0 ? "text-muted-foreground" : kind === "wait" ? "text-warm" : ""}`}>{n}</span>
          <span className="narrow block text-xs whitespace-nowrap text-muted-foreground">{name}</span>
        </li>
      ))}
    </ol>
  );
}

/** How many requests each decode step carried, as shares of all steps since the start. */
function DecodeWidths({ widths, color }: { widths: Record<string, number>; color: string }) {
  const entries = Object.entries(widths).map(([k, v]) => [Number(k.replace(/\D/g, "")), v] as const).sort(([a], [b]) => a - b);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (!total) return null;
  const top = Math.max(...entries.map(([, v]) => v));
  return (
    <Group title="Requests per decode step" aside="share of steps">
      <ol className="flex gap-1">
        {entries.map(([w, v]) => (
          <li key={w} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-xs" title={`${v.toLocaleString("en-US")} steps with ${w}`}>
            <span className={`narrow ${v ? "" : "text-muted-foreground"}`}>{v ? `${Math.max(1, Math.round((v / total) * 100))}%` : "0"}</span>
            <span className="flex h-10 w-full items-end rounded-[3px] bg-muted/60">
              <span className="w-full rounded-[3px]" style={{ height: `${(v / top) * 100}%`, backgroundColor: color, opacity: 0.8 }} />
            </span>
            <span className="text-muted-foreground">{w}</span>
          </li>
        ))}
      </ol>
    </Group>
  );
}
