import useSWR from "swr";
import type { LoadHistoryResponse } from "@/types";
import type { Range } from "./use-thermal";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

/** CPU, GPU, memory, requests and token rates from the server-side sampler (every 10 s). */
export function useLoadHistory(range: Range) {
  return useSWR<LoadHistoryResponse>(`/api/history?range=${range}`, fetcher, {
    refreshInterval: range === "1h" ? 10_000 : 60_000,
    keepPreviousData: true,
    revalidateOnFocus: false,
  });
}
