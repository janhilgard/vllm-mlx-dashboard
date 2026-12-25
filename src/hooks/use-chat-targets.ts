"use client";

import useSWR from "swr";
import type { ChatTarget } from "@/lib/chat-targets";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

/** The models the chat can talk to, with what each one reads. Empty until loaded. */
export function useChatTargets(): ChatTarget[] {
  const { data } = useSWR<{ targets: ChatTarget[] }>("/api/models", fetcher, {
    refreshInterval: 30_000,
    revalidateOnFocus: false,
  });
  return data?.targets ?? [];
}
