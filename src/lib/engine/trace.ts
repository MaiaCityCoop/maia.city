// Measures one view's run, picture by picture, and sums it up as the engine's one kind of trace
// (api/shared/engine.ts). Plain numbers in and out, so a test can hold it without a device.
import type { Spread, Trace } from '../../../api/shared';

/** One picture: when it was begun, what it was of, each program's milliseconds, what it held. */
export type Picture = {
	now: number;
	second: number;
	programs: Record<string, number>;
	work: Trace['work'];
	level?: number;
	/** The longest from one of the browser's beats to the next since the last picture. */
	beat?: number;
};
/** What the page knows and the clock does not. */
export type About = Pick<Trace, 'docs' | 'device' | 'size' | 'sound' | 'clips'>;

/** A picture that took longer than this is late for 60 a second; a display's own beat is not exact. */
const LATE_MS = 20;
/** Longer than this the device slept. What is merely paused or hidden is told by still(). */
const PAUSE_MS = 10_000;
const WORST = 5;
const round = (n: number) => Math.round(n * 100) / 100;

export function spread(all: readonly number[]): Spread | null {
	if (!all.length) return null;
	const sorted = [...all].sort((a, b) => a - b);
	const at = (q: number) => round(sorted[Math.ceil(q * sorted.length) - 1]);
	return { p50: at(0.5), p95: at(0.95), p99: at(0.99), max: round(sorted[sorted.length - 1]) };
}
function add(to: Map<string, number[]>, took: Record<string, number>) {
	for (const [id, ms] of Object.entries(took)) {
		const all = to.get(id);
		if (all) all.push(ms);
		else to.set(id, [ms]);
	}
}
const spreads = (all: Map<string, number[]>): Record<string, Spread> =>
	Object.fromEntries([...all].flatMap(([id, took]) => [[id, spread(took)]]).filter((p) => p[1]));
const rounded = (all: Record<string, number>) =>
	Object.fromEntries(Object.entries(all).map(([name, n]) => [name, round(n)]));
const average = (all: readonly number[]) => all.reduce((n, v) => n + v, 0) / all.length;

export class Recorder {
	#last: number | null = null;
	#frames: { second: number; ms: number; beat?: number }[] = [];
	#moved = 0;
	#gpu: number[] = [];
	#programs = new Map<string, number[]>();
	#passes = new Map<string, number[]>();
	#work: Trace['work'] = { places: 0, triangles: 0 };
	#level: number | undefined;
	load = 0;
	loading: Record<string, number> | undefined;

	/** Seconds that moved since the last trace. */
	get seconds() {
		return this.#moved / 1000;
	}
	/** Answers how long it is since the last one, 0 when nothing moved before it. */
	picture({ now, second, programs, work, level, beat }: Picture): number {
		const ms = this.#last === null ? 0 : now - this.#last;
		this.#last = now;
		if (ms > 0 && ms < PAUSE_MS) {
			this.#frames.push({ second, ms, beat });
			this.#moved += ms;
		}
		// Added to and not copied: measuring must not cost more the longer it goes on.
		add(this.#programs, programs);
		this.#work = work;
		this.#level = level;
		return ms < PAUSE_MS ? ms : 0;
	}
	/** Nothing moved: the time until it does again is no slow picture. */
	still() {
		this.#last = null;
	}
	gpu(ms: number) {
		this.#gpu.push(ms);
	}
	/** What the GPU says of its passes, one by one. */
	passes(took: Record<string, number>) {
		add(this.#passes, took);
	}

	/** The trace so far; the next one begins empty. */
	take(about: About, ended: Trace['ended'] = 'left', error?: string): Trace {
		const all = this.#frames.map((f) => f.ms);
		const quarter = Math.floor(all.length / 4);
		const trace: Trace = {
			v: 1,
			...about,
			ended,
			...(error ? { error: error.slice(0, 2_000) } : {}),
			load: round(this.load),
			...(this.loading ? { loading: rounded(this.loading) } : {}),
			seconds: round(this.seconds),
			frames: all.length,
			frame: spread(all),
			late: all.length ? round(all.filter((ms) => ms > LATE_MS).length / all.length) : 0,
			// Under a minute's quarter or so it is the pictures that differ and not the device.
			heat:
				quarter >= 300
					? round(average(all.slice(-quarter)) / average(all.slice(0, quarter)))
					: null,
			gpu: spread(this.#gpu),
			...(this.#passes.size ? { passes: spreads(this.#passes) } : {}),
			programs: spreads(this.#programs),
			work: this.#work,
			...(this.#level === undefined ? {} : { level: this.#level }),
			worst: this.#frames
				.toSorted((a, b) => b.ms - a.ms)
				.slice(0, WORST)
				.map(({ second, ms, beat }) => ({
					...{ second: round(second), ms: round(ms) },
					...(beat === undefined ? {} : { beat: round(beat) })
				}))
		};
		this.#frames = [];
		this.#moved = 0;
		this.#gpu = [];
		this.#programs.clear();
		this.#passes.clear();
		return trace;
	}
}

type Agent = { userAgent: string; maxTouchPoints: number };
/** Which kind of device and browser this is: enough to compare runs, too little to know anyone. */
export function deviceOf({ userAgent: ua, maxTouchPoints }: Agent) {
	const is = (word: string) => ua.includes(word);
	const kind = is('iPhone')
		? 'iphone'
		: is('iPad') || (is('Macintosh') && maxTouchPoints > 1)
			? 'ipad'
			: (['Android', 'Macintosh', 'Windows', 'Linux'].find(is)?.toLowerCase() ?? 'other');
	const version = (name: string) => ua.match(new RegExp(`${name}/(\\d+(?:\\.\\d+)?)`))?.[1];
	const named = [
		['Edge', version('Edg')],
		['Firefox', version('Firefox')],
		['Chrome', version('(?:Chrome|CriOS)')],
		['Safari', version('Version')]
	].find(([, v]) => v);
	return { kind: kind === 'macintosh' ? 'mac' : kind, browser: named?.join(' ') ?? 'other' };
}
