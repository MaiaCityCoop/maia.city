// When every foot comes down. A foot that is on the ground stays where it is, so each step is laid
// down beforehand from how fast somebody moves and turns; the legs then only follow (gait.ts).
import { RATE, type Tape } from '../play/tape';

/** Metres of two steps at a speed: strolling 1.5, jogging 2.2, sprinting 4.4. */
export const strideAt = (speed: number): number => 0.88 + 0.42 * speed;

export class Steps {
	/** Rounds of two steps done so far, five times a second. */
	readonly phase: Float32Array[] = [];
	/** The second at which step k has the body right over it; even steps are the left foot's. */
	readonly times: Float32Array[] = [];
	/** 0 walking to 1 running, five times a second: nobody falls from the one into the other. */
	readonly jog: Float32Array[] = [];
	constructor(readonly start: number) {}

	phaseAt(id: number, second: number): number {
		return this.read(this.phase[id]!, second);
	}
	jogAt(id: number, second: number): number {
		return this.read(this.jog[id]!, second);
	}
	private read(list: Float32Array, second: number): number {
		const s = Math.min(Math.max((second - this.start) * RATE, 0), list.length - 1.001);
		const i = Math.floor(s);
		return list[i]! + (list[i + 1]! - list[i]!) * (s - i);
	}
	timeOf(id: number, step: number): number {
		const list = this.times[id]!;
		return list[Math.min(Math.max(step, 0), list.length - 1)]!;
	}
}

/** Those that came over from the worker, where only their numbers travel. */
export const asSteps = (plain: Steps): Steps => Object.setPrototypeOf(plain, Steps.prototype);

/** Metres a second at which people begin to run, and at which they surely do. */
const [WALKS, RUNS] = [1.8, 2.35];
/** Whether somebody runs, blurred over a bit more than a second. */
function jogging(speeds: Float32Array): Float32Array {
	const own = speeds.map((v) => {
		const t = Math.min(Math.max((v - WALKS) / (RUNS - WALKS), 0), 1);
		return t * t * (3 - 2 * t);
	});
	const last = own.length - 1;
	return own.map((_, i) => {
		let sum = 0;
		for (let k = -3; k <= 3; k++)
			sum += own[Math.min(Math.max(i + k, 0), last)]! * (4 - Math.abs(k));
		return sum / 16;
	});
}

export function* stepsOf(tape: Tape): Generator<void, Steps> {
	const { at, face, people, count, start } = tape;
	const out = new Steps(start);
	const row = people * 2;
	for (let id = 0; id < people; id++) {
		const phase = new Float32Array(count + 1);
		const speeds = new Float32Array(count + 1);
		const times: number[] = [];
		let p = 1.25 + (id % 7) * 0.5;
		let next = Math.ceil(p * 2);
		// Steps from before the clock began: both feet stand.
		for (let k = 0; k < next; k++) times.push(start);
		for (let i = 0; i <= count; i++) {
			phase[i] = p;
			const [o, q] = [Math.max(i - 1, 0) * row + id * 2, Math.min(i + 1, count) * row + id * 2];
			const speed = (Math.hypot(at[q]! - at[o]!, at[q + 1]! - at[o + 1]!) / 400) * RATE;
			speeds[i] = speed;
			const turned = Math.abs(face[o]! * face[q + 1]! - face[o + 1]! * face[q]!) / (127 * 127);
			let more = speed > 0.1 ? Math.max(speed / strideAt(speed), 0.55) : 0;
			if (turned > 0.07) more = Math.max(more, 0.45 + turned * 0.7);
			more /= RATE;
			if (!more) {
				// Comes to rest with both feet down: halfway between two steps.
				const rest = Math.ceil(p * 2 - 0.5 - 1e-6) / 2 + 0.25;
				more = Math.min(rest - p, 0.9 / RATE);
			}
			while (next / 2 <= p + more && more > 0) {
				times.push(start + (i + (next / 2 - p) / more) / RATE);
				next++;
			}
			p += more;
		}
		out.phase.push(phase);
		out.times.push(Float32Array.from(times));
		out.jog.push(jogging(speeds));
		yield;
	}
	return out;
}
