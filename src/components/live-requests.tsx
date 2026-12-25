"use client";

import type { ServerStatus } from "@/types";
import { useRequestRates } from "@/hooks/use-request-rates";
import { modelName, shortName } from "@/lib/server-config";
import { Panel } from "./panel";
import { PriorityChip, RequestList, type RequestRowData, requestKey, requestKind } from "./request-progress";

/**
 * Every live request on every Splash server in one list, each with its
 * server, phase and progress, in server order and then submission order so
 * rows keep their place between polls.
 */
export function LiveRequests({ servers, timestamp }: { servers: ServerStatus[]; timestamp?: number }) {
  const live = servers.flatMap((server) =>
    (server.online ? server.splash?.active_requests ?? [] : []).map((request) => ({
      key: requestKey(server.config.id, request.id),
      request,
      server: { name: shortName(server.config), color: server.config.color },
    })),
  );
  const rates = useRequestRates(live.map((r) => ({ key: r.key, processed: r.request.prompt_processed })), timestamp);
  const rows: RequestRowData[] = live.map((r) => ({ ...r, rate: rates.get(r.key) ?? 0 }));
  const phase = (p: string) => rows.filter((r) => r.request.phase === p).length;
  const waiting = rows.length - phase("prefill") - phase("decode");
  const decisions = rows.filter((r) => requestKind(r.request) === "decision").length;
  const priorities = ["foreground", "normal", "background"]
    .map((p) => [p, rows.filter((r) => r.request.priority === p).length] as const)
    .filter(([, n]) => n > 0);
  const unreported = servers.filter((s) => s.config.framework === "splash" && s.online && s.splash && s.splash.active_requests == null);

  return (
    <Panel
      title="Live requests"
      aside={rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
          <span>{phase("prefill")} encoding</span>
          <span>{phase("decode")} decoding</span>
          <span className={waiting ? "text-warm" : ""}>{waiting} waiting</span>
          {decisions > 0 && <span>{decisions} {decisions === 1 ? "decision" : "decisions"}</span>}
          <span className="flex gap-1.5">{priorities.map(([p, n]) => <PriorityChip key={p} priority={p} count={n} />)}</span>
        </div>
      )}
    >
      <RequestList rows={rows} />
      {unreported.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {unreported.map((s) => modelName(s.config)).join(", ")} runs a Splash build that does not list its requests.
        </p>
      )}
    </Panel>
  );
}
