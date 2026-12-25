"use client";

import { useState } from "react";
import { Bar, YAxis } from "recharts";
import { TOKEN_RANGES, type TokenRange, useTokens } from "@/hooks/use-tokens";
import { modelName, SERVERS, shortName } from "@/lib/server-config";
import { cost, costs, count, money, PRICES_READ, rate, rates } from "@/lib/token-price";
import type { ServerConfig, TokenBucket, TokenRow } from "@/types";
import { axis, ChartFrame } from "./chart-frame";
import { Panel, RangeSwitch } from "./panel";

const sum = (row: TokenRow) => row[0] + row[1] + row[2];
const NONE: TokenRow = [0, 0, 0];

/** How many tokens each model went through, and what the same tokens would cost from an API. */
export function TokenUsage() {
  const [range, setRange] = useState<TokenRange>("today");
  const { data } = useTokens(range);
  const used = SERVERS.filter((s) => sum(data?.totals[s.id] ?? NONE) > 0);
  const each = range === "today" ? "hour" : "day";
  const substitutes = SERVERS.filter((s) => s.price?.as);

  return (
    <Panel id="tokens" title="Tokens and their API price"
           aside={<RangeSwitch value={range} onChange={setRange} label="Range of the token counts" options={TOKEN_RANGES} />}>
      {!data || !used.length ? (
        <p className="py-6 text-sm text-muted-foreground">{data ? "No tokens in this range yet." : "Loading the token counts."}</p>
      ) : (
        <div className="space-y-7">
          <Ledger servers={used} totals={data.totals} />
          <div className="grid gap-x-10 gap-y-7 lg:grid-cols-2">
            <Columns title={`Tokens per ${each}`} servers={used} buckets={data.buckets} value={(row) => sum(row)} format={count} />
            <Columns title={`API price per ${each}`} servers={used} buckets={data.buckets} value={(row, s) => cost(row, s.price)} format={money} />
          </div>
          <p className="max-w-[80ch] text-xs text-muted-foreground">
            The price is what a hosting provider would charge for the same tokens, prompts from cache at the full rate. Rates are from OpenRouter, {PRICES_READ}
            {substitutes.map((s) => `. ${shortName(s)} is counted as ${s.price!.as}, its hosted version`)}.
          </p>
        </div>
      )}
    </Panel>
  );
}

/** One line per model: each kind of token with its price under it, and the total. */
function Ledger({ servers, totals }: { servers: ServerConfig[]; totals: Record<string, TokenRow> }) {
  const head = "narrow pb-2 pl-2 text-right sm:pl-4 text-xs font-normal text-muted-foreground";
  const cell = "py-2.5 pl-2 text-right sm:pl-4 align-top whitespace-nowrap";
  const total = "py-3 pl-2 text-right leading-tight font-semibold whitespace-nowrap sm:pl-4 sm:text-lg sm:[font-stretch:125%]";
  const all = servers.reduce<TokenRow>((a, s) => a.map((v, i) => v + totals[s.id][i]) as TokenRow, NONE);
  const price = servers.reduce((a, s) => a + cost(totals[s.id], s.price), 0);
  return (
    <table className="w-full text-sm">
      <thead>
        <tr>
          <th scope="col" className="narrow pb-2 text-left text-xs font-normal text-muted-foreground">Model</th>
          <th scope="col" className={head}><span className="sm:hidden">Computed</span><span className="hidden sm:inline">Prompts, computed</span></th>
          <th scope="col" className={head}><span className="sm:hidden">Cached</span><span className="hidden sm:inline">Prompts, from cache</span></th>
          <th scope="col" className={head}>Generated</th>
          <th scope="col" className={head}><span className="sm:hidden">Price</span><span className="hidden sm:inline">API price</span></th>
        </tr>
      </thead>
      <tbody>
        {servers.map((s) => {
          const row = totals[s.id], paid = s.price && costs(row, s.price);
          const each = s.price && rates(s.price);
          return (
            <tr key={s.id} className="border-t">
              <th scope="row" className="py-2.5 text-left align-top font-medium">
                <span className="flex items-center gap-2 leading-tight sm:gap-2.5">
                  <span className="h-7 w-1 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                  <span className="hidden sm:inline">{modelName(s)}</span>
                  <span className="sm:hidden">{shortName(s)}</span>
                </span>
              </th>
              {row.map((n, i) => (
                <td key={i} className={cell}>
                  {count(n)}
                  {paid && each && (
                    <span className="narrow block text-xs text-muted-foreground">
                      {money(paid[i])}<span className="hidden md:inline"> at {rate(each[i])} per million</span>
                    </span>
                  )}
                </td>
              ))}
              <td className={`${cell} font-semibold`}>{s.price ? money(cost(row, s.price)) : "No rate"}</td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="border-t border-input">
          <th scope="row" className="py-3 text-left font-normal text-muted-foreground">Together</th>
          {all.map((n, i) => <td key={i} className={total}>{count(n)}</td>)}
          <td className={total}>{money(price)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

type Column = { label: string } & Record<string, number | string>;

/** Columns over time, stacked by model. */
function Columns({ title, servers, buckets, value, format }: {
  title: string; servers: ServerConfig[]; buckets: TokenBucket[];
  value: (row: TokenRow, s: ServerConfig) => number; format: (v: number) => string;
}) {
  const data: Column[] = buckets.map((b) => ({
    label: b.label, ...Object.fromEntries(servers.map((s) => [s.id, value(b.engines[s.id] ?? NONE, s)])),
  }));
  return (
    <ChartFrame title={title} data={data} keys={servers.map((s) => ({ name: shortName(s), color: s.color, column: true }))}
                tooltip={<Reading servers={servers} format={format} />}>
      <YAxis {...axis} width={46} tickFormatter={format} />
      {servers.map((s, i) => (
        <Bar key={s.id} dataKey={s.id} name={shortName(s)} stackId="models" fill={s.color} maxBarSize={24} isAnimationActive={false}
             shape={(p: BarShape) => <Segment {...p} raised={i > 0} last={servers.slice(i + 1).every((x) => !p.payload?.[x.id])} />} />
      ))}
    </ChartFrame>
  );
}

interface BarShape { x?: number; y?: number; width?: number; height?: number; fill?: string; payload?: Column }

/** One model's part of a column: a gap under it, and rounded corners where the column ends. */
function Segment({ x = 0, y = 0, width = 0, height = 0, fill, raised, last }: BarShape & { raised: boolean; last: boolean }) {
  const h = raised && height > 3 ? height - 1.5 : height;
  if (h <= 0 || width <= 0) return null;
  const r = last ? Math.min(3, h, width / 2) : 0;
  return <path fill={fill} d={`M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + h}Z`} />;
}

function Reading({ active, label, payload, servers, format }: {
  active?: boolean; label?: string; payload?: readonly { payload?: Column }[]; servers: ServerConfig[]; format: (v: number) => string;
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const values = servers.map((s) => ({ s, v: Number(row[s.id]) })).filter((x) => x.v > 0);
  return (
    <div className="min-w-40 rounded-md border border-input bg-popover px-2.5 py-1.5 text-xs">
      <div className="mb-1 text-muted-foreground">{label}</div>
      {values.length ? values.map(({ s, v }) => (
        <div key={s.id} className="flex items-center gap-2">
          <span className="size-2 rounded-[2px]" style={{ backgroundColor: s.color }} />
          <span className="flex-1">{shortName(s)}</span>
          <span>{format(v)}</span>
        </div>
      )) : <div>Nothing</div>}
      {values.length > 1 && (
        <div className="mt-1 flex justify-between border-t border-input pt-1 font-medium">
          <span>Together</span><span>{format(values.reduce((a, x) => a + x.v, 0))}</span>
        </div>
      )}
    </div>
  );
}
