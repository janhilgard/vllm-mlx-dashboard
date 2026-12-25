"use client";

import type { ReactNode } from "react";
import { AlignLeft, ListChecks } from "lucide-react";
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

/** Told apart by icon and weight, like the priorities: a decision only picks an answer, a text request writes one. */
export function KindChip({ kind, count }: { kind: string; count?: number }) {
  const decision = kind === "decision";
  const Icon = decision ? ListChecks : AlignLeft;
  return (
    <span className={`${chip} inline-flex items-center gap-1 ${decision ? "bg-foreground font-semibold text-background" : "bg-input text-foreground"}`}
          title={decision ? "Decision: scores the given answers, writes no text" : "Text: writes an answer"}>
      <Icon className="size-3" aria-hidden="true" />
      {kind}{count != null && ` ${count}`}
    </span>
  );
}

/** The key of a request in rate maps: request ids repeat across servers. */
export const requestKey = (serverId: string, id: number) => `${serverId}:${id}`;

export interface RequestRowData {
  key: string;
  request: SplashActiveRequest;
  /** Prompt tokens encoded and answer tokens generated per second, 0 when unknown. */
  promptRate: number;
  answerRate: number;
  server: { name: string; color: string };
}

const GRID = "xl:grid xl:grid-cols-[11rem_7.5rem_5.5rem_6rem_minmax(0,1fr)_minmax(0,1fr)_4.5rem] xl:items-center xl:gap-x-4";

/** One phase as a horizontal bar with its figures inside: bright while it runs, dim once done. */
function Track({ label, share, color, active, children, aside }: {
  label: string; share: number; color: string; active: boolean; children: ReactNode; aside?: ReactNode;
}) {
  const pct = Math.min(100, Math.max(0, share * 100));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(pct)}
         className="relative h-7 min-w-0 overflow-hidden rounded-md bg-muted">
      {/* The page polls every two seconds: the fill glides to the new value for as long. */}
      <div className="absolute inset-y-0 left-0 transition-[width] duration-[2000ms] ease-linear"
           style={{
             width: `${pct}%`,
             backgroundColor: `color-mix(in oklab, ${color} ${active ? 48 : 20}%, var(--card))`,
             borderRight: active && pct > 0 ? `2px solid ${color}` : undefined,
           }} />
      <div className="relative flex h-full items-center justify-between gap-3 px-2.5 text-xs whitespace-nowrap">
        <span className="truncate">{children}</span>
        {aside && <span className="narrow shrink-0">{aside}</span>}
      </div>
    </div>
  );
}

/**
 * One live request with its two phases side by side: the prompt being encoded (prefix-cache hits
 * count as encoded), then the answer against the most it may generate.
 */
function RequestRow({ row }: { row: RequestRowData }) {
  const { request: r, promptRate, answerRate, server } = row;
  const share = r.prompt_tokens ? r.prompt_processed / r.prompt_tokens : 0;
  const encoded = r.prompt_processed >= r.prompt_tokens;
  const left = !encoded && promptRate > 0 ? (r.prompt_tokens - r.prompt_processed) / promptRate : null;
  const phase = PHASES[r.phase] ?? { name: r.phase.replaceAll("_", " ") };
  const muted = "text-muted-foreground";
  return (
    <li className={`${GRID} space-y-2 border-t py-2 text-sm first:border-t-0 xl:space-y-0`}>
      <div className="flex items-center gap-x-4 xl:contents">
        <span className="flex min-w-0 items-center gap-2">
          <span className="h-4 w-1 shrink-0 rounded-full" style={{ backgroundColor: server.color }} />
          <span className="truncate font-medium">{server.name}</span>
          <span className="narrow text-xs text-muted-foreground">{r.id}</span>
        </span>
        <span className={`whitespace-nowrap ${phase.wait ? "text-warm" : ""}`}>{phase.name}</span>
        <span className="flex"><KindChip kind={requestKind(r)} /></span>
        <span className="hidden sm:block"><PriorityChip priority={r.priority} /></span>
        <span className="ml-auto text-right whitespace-nowrap text-muted-foreground xl:order-last">{fmtDuration(r.age_ms / 1000)}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:contents">
        <Track label="Prompt encoded" share={share} color={server.color} active={!encoded && !phase.wait}
               aside={r.phase === "prefill" && promptRate > 0 && !encoded ? `${Math.round(promptRate).toLocaleString("en-US")} tok/s, ${fmtDuration(left)} left` : undefined}>
          {encoded
            ? <span className={muted}>{tok(r.prompt_tokens)} encoded</span>
            : <><span className="mr-2 text-sm font-semibold">{Math.floor(share * 100)}%</span>{tok(r.prompt_processed)} of {tok(r.prompt_tokens)}</>}
        </Track>
        {requestKind(r) === "decision" ? (
          <Track label="Answer" share={0} color={server.color} active={false}><span className={muted}>no text to write</span></Track>
        ) : (
          <Track label="Answer, share of the most it may generate" share={r.max_new_tokens ? r.generated_tokens / r.max_new_tokens : 0} color={server.color} active={r.phase === "decode"}
                 aside={r.phase === "decode" && answerRate > 0 ? `${answerRate >= 10 ? Math.round(answerRate) : answerRate.toFixed(1)} tok/s` : undefined}>
            {r.generated_tokens > 0
              ? <><span className="mr-2 text-sm font-semibold">{tok(r.generated_tokens)}</span>of max {tok(r.max_new_tokens)}</>
              : <span className={muted}>up to {tok(r.max_new_tokens)} tokens</span>}
          </Track>
        )}
      </div>
    </li>
  );
}

/** The list keeps room for three rows and scrolls past ten, so the page below does not jump with every request. */
export function RequestList({ rows }: { rows: RequestRowData[] }) {
  return (
    <div className="min-h-40">
      <div className={`${GRID} narrow hidden pb-2 text-xs text-muted-foreground`}>
        <span>Model and request</span><span>Phase</span><span>Kind</span><span>Priority</span><span>Prompt</span><span>Answer</span><span className="text-right">Age</span>
      </div>
      {rows.length ? (
        <ul className="max-h-[28rem] overflow-y-auto border-t">
          {rows.map((row) => <RequestRow key={row.key} row={row} />)}
        </ul>
      ) : (
        <p className="border-t py-3 text-sm text-muted-foreground">Nothing is running. New requests appear here within two seconds.</p>
      )}
    </div>
  );
}
