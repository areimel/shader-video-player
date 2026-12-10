import type { PerfLines } from "../utils/perfStats";

/**
 * The performance monitor (control-bar button or Shift+D): a VCR menu panel with the at-a-glance numbers as aligned
 * label/value rows, a rule, then the render and decode details in small type. Decorative like the OSD: the numbers are
 * for a person watching the picture, not for assistive tech.
 */
export function PerfReadout({ lines }: { lines: PerfLines }) {
  return (
    <div className="perf vcr-panel vcr-text" aria-hidden="true">
      <div className="perf-title vcr-rule">PERF</div>
      <dl className="perf-head vcr-text-md">
        {lines.head.map(([k, v]) => (
          <div key={k} className="perf-row"><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="perf-rule vcr-rule" />
      <div className="perf-detail">
        {lines.detail.map((l, i) => <div key={i}>{l}</div>)}
      </div>
    </div>
  );
}
