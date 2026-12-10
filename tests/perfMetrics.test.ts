import { describe, expect, it } from "vitest";
import { summariseMetrics, type MetricSample } from "../electron/perfMetrics";

const proc = (type: string, cpu: number, kb: number): MetricSample =>
  ({ type: type as MetricSample["type"], cpu: { percentCPUUsage: cpu }, memory: { workingSetSize: kb } });

describe("summariseMetrics", () => {
  it("sums CPU and RAM over every process and converts KB to MB", () => {
    const m = summariseMetrics([proc("Browser", 5, 102400), proc("Tab", 20.5, 204800), proc("GPU", 10, 51200)]);
    expect(m.cpuPercent).toBeCloseTo(35.5);
    expect(m.ramMb).toBe(350);
    expect(m.gpuRamMb).toBe(50);
  });
  it("reports no GPU RAM without a GPU process", () => {
    expect(summariseMetrics([proc("Browser", 1, 1024)]).gpuRamMb).toBeNull();
  });
  it("is zero for no processes", () => {
    expect(summariseMetrics([])).toEqual({ cpuPercent: 0, ramMb: 0, gpuRamMb: null });
  });
});
