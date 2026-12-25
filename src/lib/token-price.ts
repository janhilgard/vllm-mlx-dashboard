import type { TokenPrice, TokenRow } from "@/types";

/** When the rates in server-config were read from OpenRouter. */
export const PRICES_READ = "25 Dec 2026";

/** The rate of each kind of token in a row: a prompt costs the same whether or not our cache had it. */
export const rates = (price: TokenPrice): TokenRow => [price.input, price.input, price.output];

/** What a row's computed prompts, cached prompts and generated tokens would each cost, in dollars. */
export const costs = (row: TokenRow, price: TokenPrice): TokenRow =>
  rates(price).map((r, i) => (row[i] * r) / 1_000_000) as TokenRow;

export const cost = (row: TokenRow, price?: TokenPrice): number => (price ? costs(row, price).reduce((a, b) => a + b, 0) : 0);

export function money(v: number): string {
  if (v > 0 && v < 0.01) return "<$0.01";
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: v >= 1000 ? 0 : 2, minimumFractionDigits: v >= 1000 ? 0 : 2 });
}

/** A rate per million tokens: $0.30, $0.003. */
export const rate = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;

/** 1.2B, 346M, 12.3K. */
export function count(n: number): string {
  // From 999.5 on, a number rounds up into the next unit.
  for (const [size, unit] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]] as const) if (n >= size * 0.9995) return `${(n / size).toFixed(n / size >= 99.95 ? 0 : 1)}${unit}`;
  return String(Math.round(n));
}
