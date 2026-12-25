import useSWR from "swr";
import type { TokensResponse } from "@/types";

export const TOKEN_RANGES = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
] as const;
export type TokenRange = (typeof TOKEN_RANGES)[number]["value"];

const fetcher = (url: string) => fetch(url).then((r) => r.json());

/** Tokens by model, counted by the server-side sampler and kept across restarts. */
export function useTokens(range: TokenRange) {
  return useSWR<TokensResponse>(`/api/tokens?range=${range}`, fetcher, {
    refreshInterval: range === "today" ? 10_000 : 60_000,
    keepPreviousData: true,
    revalidateOnFocus: false,
  });
}
