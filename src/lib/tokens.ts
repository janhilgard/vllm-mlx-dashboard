import { mkdir, readFile, readdir, rename, writeFile } from "fs/promises";
import path from "path";
import { counters } from "@/lib/counters";
import type { ServerStatus, TokenRow } from "@/types";

/**
 * TOKENS PER HOUR AND MODEL, kept for good. The engines count tokens only since their own start,
 * so every restart would zero the totals; this adds up what their counters gain instead. One small
 * file per UTC day, `data/tokens-YYYY-MM-DD.json`: { hour start in ms: { server id: TokenRow } }.
 * `data/tokens-last.json` holds the counters last seen, so what an engine does while this app
 * restarts is counted too.
 */
const DATA_DIR = path.join(process.cwd(), "data");
const HOUR = 3_600_000;
const FLUSH_MS = 60_000;

export type Hours = Record<string, Record<string, TokenRow>>;
interface State { hours: Hours; last: Record<string, TokenRow>; loaded?: Promise<void>; flushed: number }
const g = globalThis as unknown as { __tokens?: State };
const state = (): State => (g.__tokens ??= { hours: {}, last: {}, flushed: 0 });

const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const fileFor = (day: string) => path.join(DATA_DIR, `tokens-${day}.json`);

async function readJson<T>(file: string): Promise<T | null> {
  try { return JSON.parse(await readFile(file, "utf8")) as T; } catch { return null; }
}

/** Written beside and renamed, so that a crash never leaves half a file. */
async function writeJson(file: string, value: unknown): Promise<void> {
  await writeFile(`${file}.tmp`, JSON.stringify(value));
  await rename(`${file}.tmp`, file);
}

async function flush(s: State, t: number): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  const today = dayOf(t);
  for (const day of new Set(Object.keys(s.hours).map((h) => dayOf(Number(h))))) {
    await writeJson(fileFor(day), Object.fromEntries(Object.entries(s.hours).filter(([h]) => dayOf(Number(h)) === day)));
    if (day !== today) for (const h of Object.keys(s.hours)) if (dayOf(Number(h)) === day) delete s.hours[h];
  }
  await writeJson(path.join(DATA_DIR, "tokens-last.json"), s.last);
  s.flushed = t;
}

/** Adds what each engine's counters gained since the last call. Called by the sampler. */
export async function countTokens(servers: ServerStatus[], t: number): Promise<void> {
  const s = state();
  await (s.loaded ??= (async () => {
    s.hours = (await readJson<Hours>(fileFor(dayOf(t)))) ?? {};
    s.last = (await readJson<Record<string, TokenRow>>(path.join(DATA_DIR, "tokens-last.json"))) ?? {};
  })());
  const hour = (s.hours[Math.floor(t / HOUR) * HOUR] ??= {});
  for (const server of servers) {
    const c = server.online ? counters(server) : null;
    if (!c) continue;
    const id = server.config.id, now: TokenRow = [c.prompt, c.cached, c.gen], before = s.last[id];
    s.last[id] = now;
    if (!before) continue;   // first time seen: nothing says when its counters started
    // A counter below its last value means the engine restarted and counts from zero.
    const restarted = now.some((v, i) => v < before[i]);
    const row = (hour[id] ??= [0, 0, 0]);
    now.forEach((v, i) => { row[i] += restarted ? v : v - before[i]; });
  }
  if (t - s.flushed >= FLUSH_MS) await flush(s, t);
}

/** Every counted hour from `from` on, the running one included. */
export async function readHours(from: number): Promise<Hours> {
  const out: Hours = {};
  for (let d = Date.parse(dayOf(from)); d <= Date.now(); d += 24 * HOUR) Object.assign(out, await readJson<Hours>(fileFor(dayOf(d))));
  Object.assign(out, state().hours);
  for (const h of Object.keys(out)) if (Number(h) < from) delete out[h];
  return out;
}

/** The first hour ever counted, in ms. */
export async function firstHour(): Promise<number | null> {
  try {
    const days = (await readdir(DATA_DIR)).map((f) => f.match(/^tokens-(\d{4}-\d{2}-\d{2})\.json$/)?.[1]).filter((d): d is string => !!d).sort();
    const hours = days.length ? Object.keys((await readJson<Hours>(fileFor(days[0]))) ?? {}).map(Number) : [];
    return hours.length ? Math.min(...hours) : null;
  } catch { return null; }
}
