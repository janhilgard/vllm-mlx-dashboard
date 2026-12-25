import useSWR from "swr";
import type { ThermalHistoryResponse } from "@/types";

export const RANGES = ["1h", "6h", "24h", "7d"] as const;
export type Range = (typeof RANGES)[number];

const fetcher = (url: string) => fetch(url).then((r) => r.json());

/** Temperatures, fans and GPU clocks from the server-side sampler (every 10 s). */
export function useThermal(range: Range) {
  return useSWR<ThermalHistoryResponse>(`/api/thermal?range=${range}`, fetcher, {
    refreshInterval: range === "1h" ? 10_000 : 60_000,
    keepPreviousData: true,
    revalidateOnFocus: false,
  });
}
