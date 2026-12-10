import type { ProcessMetric } from "electron";
import type { PerfMetrics } from "../shared/types";

/** The fields of `app.getAppMetrics()` entries that the monitor reads. */
export type MetricSample = Pick<ProcessMetric, "type"> & {
  cpu: Pick<ProcessMetric["cpu"], "percentCPUUsage">;
  memory: Pick<ProcessMetric["memory"], "workingSetSize">;
};

const KB_PER_MB = 1024;

/** Pure: sums CPU and working set (KB) over every process, and reports the GPU process's working set on its own. */
export function summariseMetrics(metrics: readonly MetricSample[]): PerfMetrics {
  let cpu = 0;
  let kb = 0;
  let gpuKb: number | null = null;
  for (const m of metrics) {
    cpu += m.cpu.percentCPUUsage;
    kb += m.memory.workingSetSize;
    if (m.type === "GPU") gpuKb = (gpuKb ?? 0) + m.memory.workingSetSize;
  }
  return { cpuPercent: cpu, ramMb: kb / KB_PER_MB, gpuRamMb: gpuKb === null ? null : gpuKb / KB_PER_MB };
}
