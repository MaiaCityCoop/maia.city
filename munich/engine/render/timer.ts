// Real time on the graphics card per step, where the browser allows measuring it. An answer comes a
// few frames late, so every step keeps a small ring of open questions and never waits for one.
const SMOOTH = 0.1;
const RING = 4;

type Extension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
type Slot = { query: WebGLQuery; open: boolean };

export class GpuTimer {
	/** Milliseconds per step, smoothed; empty where the browser does not measure. */
	readonly ms: Record<string, number> = {};
	private readonly ext: Extension | null;
	private readonly rings = new Map<string, Slot[]>();
	private running = false;

	constructor(private readonly gl: WebGL2RenderingContext) {
		this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Extension | null;
	}

	get works(): boolean {
		return this.ext !== null;
	}

	/** Milliseconds of all steps together. */
	get total(): number {
		let sum = 0;
		for (const name in this.ms) sum += this.ms[name]!;
		return sum;
	}

	/** Starts a step and ends the one before; the card can time only one thing at once. */
	step(name: string): void {
		this.stop();
		const { gl, ext } = this;
		if (!ext) return;
		let ring = this.rings.get(name);
		if (!ring) {
			ring = Array.from({ length: RING }, () => ({ query: gl.createQuery()!, open: false }));
			this.rings.set(name, ring);
		}
		const free = ring.find((slot) => !slot.open);
		if (!free) return;
		gl.beginQuery(ext.TIME_ELAPSED_EXT, free.query);
		free.open = true;
		this.running = true;
	}

	stop(): void {
		if (this.running && this.ext) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
		this.running = false;
	}

	/** Takes in the answers that have arrived; call once a frame, outside of any step. */
	collect(): void {
		const { gl, ext } = this;
		if (!ext) return;
		// After a power change or a tab switch the card's clock lies; those answers are thrown away.
		const lies = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
		for (const [name, ring] of this.rings)
			for (const slot of ring) {
				if (!slot.open || !gl.getQueryParameter(slot.query, gl.QUERY_RESULT_AVAILABLE)) continue;
				slot.open = false;
				if (lies) continue;
				const ms = (gl.getQueryParameter(slot.query, gl.QUERY_RESULT) as number) / 1e6;
				this.ms[name] = this.ms[name] === undefined ? ms : mix(this.ms[name], ms);
			}
	}

	dispose(): void {
		for (const ring of this.rings.values())
			for (const { query } of ring) this.gl.deleteQuery(query);
		this.rings.clear();
	}
}

const mix = (a: number, b: number) => a + (b - a) * SMOOTH;
