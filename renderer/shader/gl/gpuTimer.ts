/** Longest queue of unread queries; past it a frame is simply not timed, so the readout can never pile work up. */
const MAX_PENDING = 4;

/**
 * GPU time per render through EXT_disjoint_timer_query_webgl2. Never blocks: a query is read on a later
 * frame once the driver says it is available, and results from a disjoint span are dropped.
 */
export class GpuTimer {
  private pending: WebGLQuery[] = [];
  private active: WebGLQuery | null = null;

  private constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number },
  ) {}

  /** null when the extension is missing. */
  static create(gl: WebGL2RenderingContext): GpuTimer | null {
    const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    return ext ? new GpuTimer(gl, ext) : null;
  }

  begin(): void {
    if (this.active || this.pending.length >= MAX_PENDING) return;
    const q = this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.active = q;
  }

  end(): void {
    if (!this.active) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.active);
    this.active = null;
  }

  /** Milliseconds of every query that finished since the last call (oldest first). */
  poll(): number[] {
    const out: number[] = [];
    const { gl } = this;
    // Reading the flag clears it: read once, so every query finished in a disjoint span is dropped, not just the first.
    const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
    while (this.pending.length) {
      const q = this.pending[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      this.pending.shift();
      if (!disjoint) out.push((gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6);
      gl.deleteQuery(q);
    }
    return out;
  }

  dispose(): void {
    if (this.active) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    for (const q of [...this.pending, ...(this.active ? [this.active] : [])]) this.gl.deleteQuery(q);
    this.pending = [];
    this.active = null;
  }
}
