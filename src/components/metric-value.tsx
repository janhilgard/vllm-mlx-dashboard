"use client";

interface MetricValueProps {
  label: string;
  value: string | number;
  suffix?: string;
  highlight?: boolean;
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return Number.isInteger(n) || n >= 100 ? String(Math.round(n)) : n.toFixed(1);
}

export function MetricValue({ label, value, suffix, highlight }: MetricValueProps) {
  const displayValue = typeof value === "number" ? formatNumber(value) : value;

  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={`text-sm font-medium ${
          highlight ? "text-hot" : ""
        }`}
      >
        {displayValue}
        {suffix && <span className="text-xs text-muted-foreground ml-0.5">{suffix}</span>}
      </span>
    </div>
  );
}

export { formatNumber };
