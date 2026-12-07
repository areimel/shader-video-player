/** Corner panel for Shift+D. Decorative like the OSD: the numbers are for a person watching frame times, not for assistive tech. */
export function PerfReadout({ lines }: { lines: string[] }) {
  return (
    <div className="perf vcr-panel vcr-text" aria-hidden="true">
      {lines.map((l, i) => <div key={i}>{l}</div>)}
    </div>
  );
}
