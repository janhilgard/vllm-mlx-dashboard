"use client";

import { useServersData, useGpuData } from "@/hooks/use-dashboard-data";
import { useTimeSeries } from "@/hooks/use-time-series";
import { useRealtimeThroughput } from "@/hooks/use-realtime-throughput";
import { Overview } from "./overview";
import { ServerCard } from "./server-card";
import { SplashCard } from "./splash-card";
import { OmlxCard } from "./omlx-card";
import { SystemCard } from "./system-card";
import { LoadHistory } from "./load-history";
import { ThermalHistory } from "./thermal-history";
import { LiveRequests } from "./live-requests";
import { TokenUsage } from "./token-usage";
import { Skeleton } from "@/components/ui/skeleton";

export function Dashboard() {
  const { data: serversData, isLoading: serversLoading } = useServersData();
  const { data: gpuData } = useGpuData();
  const timeSeries = useTimeSeries(serversData, gpuData);
  const realtimeThroughput = useRealtimeThroughput(serversData);

  if (serversLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="h-56" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  const servers = serversData?.servers ?? [];
  return (
    <div className="space-y-5">
      <div className="pb-3">
        <Overview servers={servers} gpu={gpuData?.gpu} system={gpuData?.system} throughput={realtimeThroughput} />
      </div>

      <LiveRequests servers={servers} timestamp={serversData?.timestamp} />

      <TokenUsage />

      {/* One history card for the whole server. The former live "GPU load" and
          "Throughput" cards showed the same series over the last few minutes
          only while the page was open — the 1h range here covers that. */}
      <LoadHistory />

      <ThermalHistory />

      <SystemCard system={gpuData?.system} gpu={gpuData?.gpu} />

      <div className="grid grid-cols-1 gap-5">
        {servers.map((server) =>
          server.config.framework === "splash" ? (
            <SplashCard key={server.config.id} server={server} history={timeSeries} timestamp={serversData?.timestamp} />
          ) : server.config.framework === "omlx" ? (
            <OmlxCard key={server.config.id} server={server} throughput={realtimeThroughput[server.config.id]} history={timeSeries} />
          ) : (
            <ServerCard
              key={server.config.id}
              server={server}
              throughput={realtimeThroughput[server.config.id]}
              history={timeSeries}
            />
          )
        )}
      </div>
    </div>
  );
}
