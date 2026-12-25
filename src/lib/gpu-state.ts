import type { GpuMetrics, ThermalSample } from "@/types";

/** macOS thermal pressure levels (com.apple.system.thermalpressurelevel). Nominal has no colour: colour means heat. */
export const LEVELS = [
  { name: "Nominal", color: "var(--foreground)" },
  { name: "Moderate", color: "var(--warm)" },
  { name: "Heavy", color: "var(--hot)" },
  { name: "Trapping", color: "var(--destructive)" },
  { name: "Sleeping", color: "var(--destructive)" },
];
export const level = (p: number | null | undefined) => (p == null ? null : LEVELS[Math.min(4, Math.max(0, p))]);

export interface GpuState {
  /** The state in words, as the overview's headline. */
  title: string;
  /** What it means, or what to do about it. */
  detail: string;
  color: string;
}

/**
 * Is the GPU running as fast as it can? Heat shows as a clock below the one its driver asks for;
 * macOS's pressure level says why. From 20 to 25 December 2026 a clogged grille held it at half
 * speed unnoticed, so this is the first thing the page says.
 */
export function gpuState(gpu: GpuMetrics | undefined, th: ThermalSample | null | undefined): GpuState {
  const mhz = gpu?.gpu_mhz ?? null, max = gpu?.gpu_max_mhz ?? th?.mhz_max ?? null, asked = gpu?.gpu_requested_mhz ?? null;
  const p = th?.p ?? 0;
  if (!gpu || gpu.gpu_utilization_percent == null) return { title: "No GPU reading", detail: "powermetrics has not answered yet.", color: "var(--muted-foreground)" };
  if (mhz == null || gpu.gpu_utilization_percent < 10) {
    return { title: "GPU idle", detail: p > 0 ? "Cooling down after a load." : "Ready for the next request.", color: "var(--foreground)" };
  }
  const share = max ? Math.round((mhz / max) * 100) : null;
  if (p > 0 && asked && mhz < asked * 0.95) {
    return {
      title: share ? `GPU slowed to ${share}%` : "GPU slowed by heat",
      detail: "macOS is holding the clock down because of heat. If it stays, check the vents.",
      color: p > 1 ? "var(--hot)" : "var(--warm)",
    };
  }
  if (p > 0) return { title: "GPU running warm", detail: "Under thermal pressure, clock still where the driver wants it.", color: "var(--warm)" };
  if (share != null && share >= 90) return { title: "GPU at full speed", detail: "No thermal limit.", color: "var(--foreground)" };
  return { title: "GPU lightly loaded", detail: `${share ? `Clock at ${share}%, nothing needs more. ` : ""}No thermal limit.`, color: "var(--foreground)" };
}
