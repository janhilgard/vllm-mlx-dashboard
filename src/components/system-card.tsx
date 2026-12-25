"use client";

import type { GpuMetrics, SystemMetrics } from "@/types";
import { fmtBytes } from "./engine-ui";
import { Figure, Group, Panel } from "./panel";

/** The machine under all engines: unified memory, swap, CPU load, power, processes. */
export function SystemCard({ system: s, gpu }: { system?: SystemMetrics; gpu?: GpuMetrics }) {
  if (!s) return null;
  const total = s.memory_total_bytes || 1;
  const other = Math.max(0, s.memory_used_bytes - s.memory_wired_bytes - s.memory_compressed_bytes);
  const parts = [
    { name: "Wired, mostly models", bytes: s.memory_wired_bytes, color: "#dfe4ea" },
    { name: "Other apps", bytes: other, color: "#98a3b1" },
    { name: "Compressed", bytes: s.memory_compressed_bytes, color: "var(--warm)" },
    { name: "File cache", bytes: s.memory_cached_bytes, color: "#5b6675" },
  ].filter((p) => p.bytes > 0);
  const free = Math.max(0, total - parts.reduce((a, p) => a + p.bytes, 0));
  const used = (s.memory_used_bytes / total) * 100;
  return (
    <Panel title="Machine">
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Group title="Memory" aside={<span className={used >= 95 ? "text-hot" : used >= 85 ? "text-warm" : ""}>{fmtBytes(s.memory_used_bytes)} of {fmtBytes(total)} used</span>}>
            <div className="flex h-3 gap-px overflow-hidden rounded-[4px] bg-muted">
              {parts.map((p) => <div key={p.name} style={{ width: `${(p.bytes / total) * 100}%`, backgroundColor: p.color }} />)}
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
              {[...parts, { name: "Free", bytes: free, color: "var(--muted)" }].map((p) => (
                <li key={p.name} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: p.color }} />
                  <span className="text-muted-foreground">{p.name}</span> {fmtBytes(p.bytes)}
                </li>
              ))}
            </ul>
          </Group>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            <Figure label="Swap" value={fmtBytes(s.swap_used_bytes)} alert={s.swap_used_bytes > 1024 ** 3} />
            <Figure label={`CPU load, ${s.cpu_count} cores`} value={s.load[0].toFixed(1)} note={`${s.load[1].toFixed(1)} and ${s.load[2].toFixed(1)}`} />
            <Figure label="CPU power" value={gpu?.cpu_power_watts != null ? gpu.cpu_power_watts.toFixed(0) : "—"} unit="W" />
            <Figure label="Neural Engine" value={gpu?.ane_power_watts != null ? gpu.ane_power_watts.toFixed(0) : "—"} unit="W" />
          </dl>
        </div>
        <Group title="Engine processes" aside="resident memory, without the models">
          {s.processes.length === 0 ? (
            <p className="text-sm text-muted-foreground">No engine process is running.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="narrow text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="pb-1 text-left font-normal">Process</th>
                  <th scope="col" className="pb-1 text-right font-normal">PID</th>
                  <th scope="col" className="pb-1 text-right font-normal">CPU</th>
                  <th scope="col" className="pb-1 text-right font-normal">Memory</th>
                </tr>
              </thead>
              <tbody>
                {s.processes.map((p) => (
                  <tr key={p.pid} className="border-t">
                    <td className="py-1.5">{p.name}</td>
                    <td className="text-right text-muted-foreground">{p.pid}</td>
                    <td className="text-right">{p.cpu_percent.toFixed(0)}%</td>
                    <td className="text-right">{fmtBytes(p.rss_bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Group>
      </div>
    </Panel>
  );
}
