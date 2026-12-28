// The whole afternoon written down: where everybody was five times a second, the ball twenty times,
// and what was done with it. Any second can be read at once; between two readings a curve goes
// through its neighbours, so nobody runs in corners.
import { EMPTY, WARM_UP } from '../clock';
import { EVERYBODY, type Act, Game, type Told } from './game';
import { step } from './step';

export const RATE = 5;
export const BALL_RATE = 20;
/** The match everybody sees. Chosen because it is a good one; the gate measures it. */
export const SEED = 1909;

const COUNT = Math.round((EMPTY - WARM_UP) * RATE);
const BALLS = Math.round((EMPTY - WARM_UP) * BALL_RATE);

export type Where = { x: number; z: number; vx: number; vz: number; fx: number; fz: number };

export class Tape {
	/** Half centimetres and hundred-and-twenty-sevenths. */
	readonly at: Int16Array;
	readonly face: Int8Array;
	readonly ball: Int16Array;
	acts: readonly Act[] = [];
	told: readonly Told[] = [];
	/** Metres everybody ran while the ball was to be played. */
	run: readonly number[] = [];
	private players = 0;
	private balls = 0;

	/** How many people, how many fifths of a second, and the second of the first one. */
	constructor(
		readonly people = EVERYBODY,
		readonly count = COUNT,
		readonly start: number = WARM_UP
	) {
		this.at = new Int16Array((count + 2) * people * 2);
		this.face = new Int8Array((count + 2) * people * 2);
		this.ball = new Int16Array(people === EVERYBODY ? (BALLS + 4) * 3 : 0);
	}

	write(g: { players: readonly { id: number; x: number; z: number; fx: number; fz: number }[] }) {
		if (this.players > this.count) return;
		const o = this.players++ * this.people * 2;
		for (const p of g.players) {
			this.at[o + p.id * 2] = Math.round(p.x * 200);
			this.at[o + p.id * 2 + 1] = Math.round(p.z * 200);
			this.face[o + p.id * 2] = Math.round(p.fx * 127);
			this.face[o + p.id * 2 + 1] = Math.round(p.fz * 127);
		}
	}
	roll(g: Game): void {
		if (this.balls > BALLS) return;
		const { x, y, z } = g.ball;
		const o = this.balls++ * 3;
		this.ball[o] = Math.round(x * 200);
		this.ball[o + 1] = Math.round(y * 200);
		this.ball[o + 2] = Math.round(z * 200);
	}

	/** A place, a speed and the way the chest looks. */
	where(id: number, second: number, out: Where): Where {
		const { at, face, people, count } = this;
		const s = Math.min(Math.max((second - this.start) * RATE, 0), count - 1);
		const i = Math.floor(s);
		const f = s - i;
		const o = (i * people + id) * 2;
		const row = people * 2;
		const [a, d] = [i > 0 ? o - row : o, i < count - 1 ? o + 2 * row : o + row];
		const read = (k: 0 | 1) => {
			const [p, q] = [at[o + k]!, at[o + row + k]!];
			const [m, n] = [(q - at[a + k]!) / 2, (at[d + k]! - p) / 2];
			const c = 3 * (q - p) - 2 * m - n;
			const e = 2 * (p - q) + m + n;
			return [p + f * (m + f * (c + f * e)), (m + f * (2 * c + 3 * f * e)) * RATE];
		};
		const [[x, vx], [z, vz]] = [read(0), read(1)] as [[number, number], [number, number]];
		Object.assign(out, { x: x / 200, z: z / 200, vx: vx / 200, vz: vz / 200 });
		const g = f * f * (3 - 2 * f);
		const fx = face[o]! + (face[o + row]! - face[o]!) * g;
		const fz = face[o + 1]! + (face[o + row + 1]! - face[o + 1]!) * g;
		const size = Math.sqrt(fx * fx + fz * fz) || 1;
		out.fx = fx / size;
		out.fz = fz / size;
		return out;
	}
	/** The middle of the ball, straight from one twentieth to the next: kicks fall on them. */
	ballAt(second: number, out: { x: number; y: number; z: number }): typeof out {
		const s = Math.min(Math.max((second - WARM_UP) * BALL_RATE, 0), BALLS - 1);
		const i = Math.floor(s);
		const f = s - i;
		const o = i * 3;
		const read = (k: number) =>
			(this.ball[o + k]! + (this.ball[o + 3 + k]! - this.ball[o + k]!) * f) / 200;
		const [x, y, z] = [read(0), read(1), read(2)];
		// The ball boy's new ball is another one: it does not fly there from the old one's place.
		if (Math.abs(this.ball[o + 3]! - this.ball[o]!) > 900) return Object.assign(out, at(this, o));
		if (Math.abs(this.ball[o + 5]! - this.ball[o + 2]!) > 900)
			return Object.assign(out, at(this, o));
		return Object.assign(out, { x, y, z });
	}
}
const at = ({ ball }: Tape, o: number) => ({
	...{ x: ball[o]! / 200, y: ball[o + 1]! / 200, z: ball[o + 2]! / 200 }
});

/** A tape that came over from the worker, where only its numbers travel. */
export const asTape = (plain: Tape): Tape => Object.setPrototypeOf(plain, Tape.prototype);

/** Plays the match, a little at a time: about a second of work for a computer, spread over frames. */
export function* play(seed = SEED): Generator<void, Tape> {
	const [g, tape] = [new Game(seed), new Tape()];
	tape.write(g);
	tape.roll(g);
	const seen = () => tape.roll(g);
	const steps = Math.round((EMPTY - WARM_UP) * 10);
	for (let i = 1; i <= steps; i++) {
		step(g, seen);
		if (i % 2 === 0) tape.write(g);
		if (i % 40 === 0) yield;
	}
	tape.acts = g.acts;
	tape.told = g.told;
	tape.run = g.players.map((p) => p.run);
	return tape;
}

/** All of it at once, for gates and tools. */
export function played(seed = SEED): Tape {
	const work = play(seed);
	for (;;) {
		const { done, value } = work.next();
		if (done) return value;
	}
}
