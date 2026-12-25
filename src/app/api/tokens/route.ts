import { NextResponse } from "next/server";
import { firstHour, readHours } from "@/lib/tokens";
import { SERVERS } from "@/lib/server-config";
import type { TokenBucket, TokenRow, TokensResponse } from "@/types";

export const dynamic = "force-dynamic";

const HOUR = 3_600_000;
const DAYS: Record<string, number> = { today: 1, "7d": 7, "30d": 30 };
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" });
const dayLabel = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "numeric" });
const hourLabel = new Intl.DateTimeFormat("cs-CZ", { timeZone: "Europe/Prague", hour: "2-digit", minute: "2-digit" });

/** The first hour of the day `t` falls on, by the clock in Prague. */
function dayStart(t: number): number {
  let h = Math.floor(t / HOUR) * HOUR;
  while (day.format(h - HOUR) === day.format(t)) h -= HOUR;
  return h;
}

/** Tokens by model: today hour by hour, longer ranges day by day. */
export async function GET(req: Request) {
  const range = new URL(req.url).searchParams.get("range") ?? "today";
  const days = DAYS[range] ?? 1;   // only known ranges, nothing from the query reaches the fs
  const starts = [dayStart(Date.now())];
  while (starts.length < days) starts.unshift(dayStart(starts[0] - HOUR));
  const hours = await readHours(starts[0]);

  const buckets: TokenBucket[] = [];
  if (days === 1) {
    for (let t = starts[0]; day.format(t) === day.format(starts[0]); t += HOUR) buckets.push({ t, label: hourLabel.format(t), engines: hours[t] ?? {} });
  } else {
    const byDay = new Map(starts.map((t) => [day.format(t), { t, label: dayLabel.format(t), engines: {} } as TokenBucket]));
    for (const [h, engines] of Object.entries(hours)) {
      const b = byDay.get(day.format(Number(h)));
      if (b) for (const [id, row] of Object.entries(engines)) b.engines[id] = add(b.engines[id], row);
    }
    // Days before the counting started are unknown, not zero.
    const first = dayStart((await firstHour()) ?? Date.now());
    buckets.push(...[...byDay.values()].filter((b) => b.t >= first));
  }
  const totals: Record<string, TokenRow> = {};
  for (const { id } of SERVERS) totals[id] = buckets.reduce<TokenRow>((a, b) => add(a, b.engines[id]), [0, 0, 0]);
  return NextResponse.json({ buckets, totals } satisfies TokensResponse);
}

function add(a: TokenRow = [0, 0, 0], b: TokenRow = [0, 0, 0]): TokenRow {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
