"use client";

import type { SplashActiveRequest } from "@/types";
import { formatNumber } from "./metric-value";
import { fmtDuration } from "./engine-ui";

/** A token count: whole below a thousand, then 1.2K / 3.4M. */
const tok = (n: number) => (n >= 1_000 ? formatNumber(n) : String(Math.round(n)));

/** What each engine phase is called on the page; the waits are the ones to notice. */
const PHASES: Record<string, { name: string; wait?: boolean }> = {
  prefill: { name: "encoding" },
  decode: { name: "decoding" },
  queued: { name: "queued", wait: true },
  waiting_resources: { name: "waits for memory", wait: true },
  waiting_prefix: { name: "waits for prefix", wait: true },
  waiting_mask: { name: "waits for mask", wait: true },
};

const chip = "narrow inline-block rounded-[4px] px-1.5 py-0.5 text-xs leading-none";

/** Priority by weight, not hue: foreground is solid, normal raised, background only outlined. */
const PRIORITY_STYLE: Record<string, string> = {
  foreground: "bg-foreground font-semibold text-background",
  normal: "bg-input text-foreground",
  background: "text-muted-foreground ring-1 ring-inset ring-input",
};

export function PriorityChip({ priority, count }: { priority: string | null; count?: number }) {
  return (
    <span className={`${chip} ${priority ? PRIORITY_STYLE[priority] ?? "bg-input" : "text-muted-foreground"}`}
          title={priority ? `Request priority: ${priority}` : "This Splash build does not report priorities"}>
      {priority ?? "no priority"}{count != null && ` ${count}`}
    </span>
  );
}

/**
 * What a request is: a decision (a prefill-only score request, POST /v1/score or
 * /v1/decisions) or a text request that generates. The server's own kind wins; a score
 * request is the only one with no output budget.
 */
export function requestKind(r: SplashActiveRequest): string {
  return r.kind ?? (r.max_new_tokens === 0 ? "decision" : "text");
}

/** The key of a request in rate maps: request ids repeat across servers. */
export const requestKey = (serverId: string, id: number) => `${serverId}:${id}`;

export interface RequestRowData {
  key: string;
  request: SplashActiveRequest;
  /** Encoding rate in prompt tokens per second, 0 when unknown. */
  rate: number;
  server: { name: string; color: string };
}

const GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 md:grid-cols-[11rem_7.5rem_4.5rem_5.5rem_minmax(0,1fr)_9rem_4.5rem]";

/**
 * One live request. While it encodes, the bar is its prompt (prefix-cache hits count as encoded)
 * with the rate and the time left at that rate; once encoded, the generated tokens take over.
 */
function RequestRow({ row }: { row: RequestRowData }) {
  const { request: r, rate, server } = row;
  const kind = requestKind(r);
  const pct = r.prompt_tokens ? Math.min(100, (r.prompt_processed / r.prompt_tokens) * 100) : 0;
  const encoding = r.prompt_processed < r.prompt_tokens;
  const left = encoding && rate > 0 ? (r.prompt_tokens - r.prompt_processed) / rate : null;
  const phase = PHASES[r.phase] ?? { name: r.phase.replaceAll("_", " ") };
  return (
    <li className={`${GRID} border-t py-2 text-sm first:border-t-0`}>
      <span className="flex min-w-0 items-center gap-2">
        <span className="h-4 w-1 shrink-0 rounded-full" style={{ backgroundColor: server.color }} />
        <span className="truncate font-medium">{server.name}</span>
        <span className="narrow text-xs text-muted-foreground">{r.id}</span>
      </span>
      <span className={`text-right md:text-left ${phase.wait ? "text-warm" : ""}`}>{phase.name}</span>
      <span className="hidden text-muted-foreground md:block">{kind}</span>
      <span className="hidden md:block"><PriorityChip priority={r.priority} /></span>
      <span className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
        <span className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: server.color, opacity: encoding ? 1 : 0.35 }} />
        </span>
        <span className="narrow shrink-0 text-xs whitespace-nowrap text-muted-foreground md:w-56">
          {encoding
            ? <><span className="text-foreground">{tok(r.prompt_processed)} of {tok(r.prompt_tokens)}</span>{rate > 0 && ` at ${Math.round(rate)} tok/s, ${fmtDuration(left)} left`}</>
            : `${tok(r.prompt_tokens)} encoded`}
        </span>
      </span>
      <span className="hidden text-right whitespace-nowrap md:block">
        {kind === "decision" ? <span className="text-muted-foreground">score only</span> : (
          <>{tok(r.generated_tokens)}<span className="narrow ml-1 text-xs text-muted-foreground">of max {tok(r.max_new_tokens)}</span></>
        )}
      </span>
      <span className="hidden text-right whitespace-nowrap text-muted-foreground md:block">{fmtDuration(r.age_ms / 1000)}</span>
    </li>
  );
}

/** The list keeps room for a few rows and scrolls past ten, so the page below does not jump with every request. */
export function RequestList({ rows }: { rows: RequestRowData[] }) {
  return (
    <div className="min-h-32">
      <div className={`${GRID} narrow hidden pb-2 text-xs text-muted-foreground md:grid`}>
        <span>Model and request</span><span>Phase</span><span>Kind</span><span>Priority</span><span>Prompt</span>
        <span className="text-right">Generated</span><span className="text-right">Age</span>
      </div>
      {rows.length ? (
        <ul className="max-h-[26rem] overflow-y-auto border-t">
          {rows.map((row) => <RequestRow key={row.key} row={row} />)}
        </ul>
      ) : (
        <p className="border-t py-3 text-sm text-muted-foreground">Nothing is running. New requests appear here within two seconds.</p>
      )}
    </div>
  );
}
