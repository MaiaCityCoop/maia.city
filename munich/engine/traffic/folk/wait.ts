// How people let a tram pass: whoever comes to the edge of its way and would not be over it in time
// stops there, those behind them line up, and all of them walk a little faster afterwards until they
// are where the plan has them. Nothing of it is chance: it follows from the traffic alone, and it is
// kept with it (sim/state.ts), so the same second shows the same people at the same edge.
import { walks } from '../../people/signals';
import type { Moment } from '.';
import type { Rounds } from './rounds';
import type { Strip } from './strips';

/** Seconds of one step of the traffic. */
const STEP = 0.2;
/** Seconds one wants to be over before whoever comes is there. */
const SPARE = 1;
/** Metres before an edge at which one looks up. */
const LOOK = 1.4;
/** Metres beyond an edge at which somebody still stands at it, for no sum is exact. */
export const SET_OUT = 0.05;
/** How somebody comes to a stand and sets off again, in metres a second each second. */
const [STOP, GO] = [1.8, 2] as const;
/** Metres between two who line up, and to whoever has to get off the rails behind them. */
const [LINE, CLOSE] = [0.9, 0.45] as const;
/** Seconds behind their plan after which nobody lets a bus or a car go first any more, and after
 * which nobody minds those of another round: so no two ever wait for each other for good. */
const [TIRED, ENOUGH] = [25, 90] as const;
/** Slower than this share of their pace somebody has come to a stand. */
const STOOD = 0.5;
/** How much faster than planned one walks to make up for it, and the fastest anybody walks. */
const [HURRY, BRISK] = [1.3, 1.85] as const;

const mod = (v: number, n: number) => v - Math.floor(v / n) * n;
/** The fastest somebody walks who has to stand so many metres further on. */
const brake = (far: number) => (far < 0.02 ? 0 : Math.min(Math.sqrt(2 * STOP * far), far / STEP));

export class Waiting {
	/** For each round, whether somebody on it is behind their plan. */
	readonly behind: Uint8Array;
	/** Seconds until somebody drives over each crossing who does not stop for those at its edge. */
	private readonly soon: Float32Array;
	/** The crossings somebody drives over, round by round. */
	private readonly head: Int32Array;
	private readonly next: Int32Array;
	private readonly asked: number[] = [];
	private second = 0;
	/** Metres behind the plan and pace of everybody before the step: the rounds go on one after the
	 * other, and whoever looks at those of another has to see all of them at the same moment. */
	private readonly late: Float32Array;
	private readonly gait: Float32Array;
	/** The parties of a round that are out, from the foremost to the last, and what they walk. */
	private readonly line: number[] = [];
	private readonly speed: number[] = [];

	constructor(
		private readonly rounds: Rounds,
		private readonly now: Moment
	) {
		const [many, all] = [rounds.long.length, rounds.edge.length];
		this.behind = new Uint8Array(many);
		this.head = new Int32Array(many).fill(-1);
		this.next = new Int32Array(all);
		this.soon = new Float32Array(all).fill(Infinity);
		this.late = new Float32Array(now.late.length);
		this.gait = new Float32Array(now.late.length);
	}

	/** Before a step: who is where, for a moment may just have been brought back. */
	look(): void {
		const { behind, rounds, now } = this;
		this.second = now.clock[0]! * STEP;
		this.late.set(now.late);
		this.gait.set(now.gait);
		behind.fill(0);
		for (let loop = 0; loop < behind.length; loop++)
			for (let i = rounds.from[loop]!; i < rounds.from[loop + 1]!; i++)
				if (now.late[i] !== 0 || now.gait[i] !== 1) behind[loop] = 1;
	}

	/** Metres of the round where the foremost of a party is. */
	spot(loop: number, i: number, late = this.now.late[i]!): number {
		const { start, pace, long } = this.rounds;
		return mod(start[i]! + pace[loop]! * this.second - late, long[loop]!);
	}

	/** Somebody will be on crossing `k` in so many seconds and has the right of way. */
	claim(k: number, soon: number): void {
		if (this.soon[k] === Infinity) {
			const loop = this.rounds.on.loop[k]!;
			if (this.head[loop] === -1) this.asked.push(loop);
			this.next[k] = this.head[loop]!;
			this.head[loop] = k;
		}
		if (soon < this.soon[k]!) this.soon[k] = soon;
	}

	/** Whether somebody at the edge of crossing `k` has waited long enough: then it is their turn. */
	tired(k: number): boolean {
		const { rounds, now } = this;
		const loop = rounds.on.loop[k]!;
		if (!this.behind[loop]) return false;
		const [long, late] = [rounds.long[loop]!, TIRED * rounds.pace[loop]!];
		for (let i = rounds.from[loop]!; i < rounds.from[loop + 1]!; i++)
			if (now.late[i]! > late && rounds.out(i))
				if (mod(rounds.edge[k]! - this.spot(loop, i) + SET_OUT, long) < LOOK) return true;
		return false;
	}

	/** After a step: everybody walks on, waits, lines up or catches up. */
	step(): void {
		const { behind, head, asked } = this;
		const stray = ({ other }: Strip) => behind[other] === 1;
		for (let loop = 0; loop < behind.length; loop++)
			if (behind[loop] || head[loop] !== -1 || this.rounds.strips[loop]!.some(stray))
				this.round(loop);
		for (const loop of asked) {
			for (let k = head[loop]!; k !== -1; k = this.next[k]!) this.soon[k] = Infinity;
			head[loop] = -1;
		}
		asked.length = 0;
	}

	private round(loop: number): void {
		const { rounds, now, line, speed } = this;
		const pace = rounds.pace[loop]!;
		line.length = 0;
		for (let i = rounds.from[loop + 1]! - 1; i >= rounds.from[loop]!; i--)
			if (rounds.out(i)) line.push(i);
			else [now.late[i], now.gait[i]] = [0, 1];
		line.forEach((i, n) => (speed[n] = this.beside(loop, i, this.wish(loop, i, pace))));
		// Twice round, for the first of the list walks behind the last of it.
		if (line.length > 1)
			for (let n = 1; n <= 2 * line.length; n++) this.follow(loop, n % line.length, pace);
		line.forEach((i, n) => {
			const late = now.late[i]! + (pace - speed[n]!) * STEP;
			now.late[i] = late < 1e-4 ? 0 : mod(late, rounds.long[loop]!);
			const gait = speed[n]! / pace;
			now.gait[i] = Math.abs(gait - 1) < 1e-4 ? 1 : gait;
		});
	}

	/** Metres a second somebody walks by themselves: as planned, faster if late, slower to an edge. */
	private wish(loop: number, i: number, pace: number): number {
		const { rounds, now } = this;
		const late = now.late[i]!;
		const hurry = Math.max(Math.min(pace * HURRY, BRISK), pace);
		const most = now.gait[i]! * pace + GO * STEP;
		let v = Math.min(late > 0 ? Math.min(hurry, pace + late / STEP) : pace, most);
		const at = this.spot(loop, i);
		const [long, tail] = [rounds.long[loop]!, rounds.tail[i]!];
		for (let k = this.head[loop]!; k !== -1; k = this.next[k]!) {
			const far = mod(rounds.edge[k]! - at + SET_OUT, long) - SET_OUT;
			if (far > LOOK) continue;
			const needs = (far + rounds.over[k]! + tail) / pace + (now.gait[i]! < STOOD ? 0.5 : 0);
			if (needs + SPARE > this.soon[k]!) v = Math.min(v, brake(far));
		}
		// Whoever keeps to the plan meets every light when it is theirs.
		if (late > 0)
			for (const { from, signal } of rounds.lights[loop]!) {
				const far = mod(from - at + SET_OUT, long) - SET_OUT;
				if (far < LOOK && !walks(signal.turn, signal, this.second)) v = Math.min(v, brake(far));
			}
		return v;
	}

	/** Where another round leads through the same narrow place, one keeps behind whoever of it is
	 * there before one, if either is behind their plan: by the plan they never meet. */
	private beside(loop: number, i: number, wish: number): number {
		const { rounds, late, gait } = this;
		const { from, long, pace, strips } = rounds;
		let v = wish;
		if (!strips[loop]!.length || late[i]! > ENOUGH * pace[loop]!) return v;
		const at = this.spot(loop, i);
		// On the rails or in the street one goes on.
		if (this.within(loop, at, rounds.tail[i]!)) return v;
		for (const strip of strips[loop]!) {
			const { other } = strip;
			const mine = mod(at - strip.from + LOOK, long[loop]!) - LOOK;
			if (mine > strip.far) continue;
			for (let j = from[other]!; j < from[other + 1]!; j++) {
				if ((late[i] === 0 && late[j] === 0) || !rounds.out(j)) continue;
				const its = mod(this.spot(other, j, late[j]) - strip.from - strip.more, long[other]!);
				const ahead = its - mine;
				if (its > strip.far || ahead > LOOK + LINE + rounds.tail[j]!) continue;
				// Of two at the same place that of the first round goes first.
				if (ahead < -1e-3 || (ahead < 1e-3 && other > loop)) continue;
				const free = ahead - rounds.tail[j]!;
				const slow = gait[j]! < STOOD;
				// Whoever walks before one may be braking already: that is seen a step later.
				const most = gait[j]! * pace[other]! - STOP * STEP + (free - CLOSE) / STEP;
				v = Math.min(v, slow ? brake(Math.max(free - LINE, 0)) : Math.max(most, 0));
			}
		}
		return v;
	}

	/** Whether somebody is on what is crossed in one go, or the last of their party still is. */
	private within(loop: number, at: number, tail: number): boolean {
		const { beds, long } = this.rounds;
		const own = beds[loop]!;
		for (let b = 0; b < own.length; b += 2) {
			const into = mod(at - own[b]! - SET_OUT, long[loop]!);
			if (into < own[b + 1]! + tail - SET_OUT) return true;
		}
		return false;
	}

	/** Metres somebody may go until they would have to line up behind those before them, once these
	 * have come up to the next one who stands. */
	private room(loop: number, n: number, pace: number): number {
		const { rounds, line, speed } = this;
		let [free, me] = [0, n];
		while (true) {
			const next = (me + line.length - 1) % line.length;
			// All the others walk.
			if (next === n) return Infinity;
			const back = this.spot(loop, line[next]!) - rounds.tail[line[next]!]!;
			const far = mod(back - this.spot(loop, line[me]!) + CLOSE, rounds.long[loop]!) - CLOSE;
			free += far - LINE;
			if (speed[next]! < pace / 2) return free;
			me = next;
		}
	}

	/** Nobody walks into whoever stands before them on the same round, and nobody goes onto rails or
	 * a street behind which there is no room for them in the line of those who stand there. */
	private follow(loop: number, n: number, pace: number): void {
		const { rounds, now, line, speed } = this;
		const ahead = (n + line.length - 1) % line.length;
		const [i, j] = [line[n]!, line[ahead]!];
		const [long, tail] = [rounds.long[loop]!, rounds.tail[i]!];
		const at = this.spot(loop, i);
		let room: number = LINE;
		const beds = rounds.beds[loop]!;
		for (let b = 0; b < beds.length; b += 2) {
			const over = beds[b + 1]! + tail;
			const far = mod(beds[b]! - at + SET_OUT, long) - SET_OUT;
			if (long - far < over) room = CLOSE;
			else if (far < LOOK && this.room(loop, n, pace) < far + over)
				speed[n] = Math.min(speed[n]!, brake(far));
		}
		// As far apart as they are planned to be, or in line. On a short round somebody may come upon
		// those who were planned to be most of a lap before them, so what counts is the way between.
		const planned = mod(rounds.start[j]! - rounds.tail[j]! - rounds.start[i]!, long);
		const between = mod(planned - now.late[j]! + now.late[i]! + CLOSE, long) - CLOSE;
		const most = speed[ahead]! + (between - Math.min(planned, room)) / STEP;
		speed[n] = Math.max(Math.min(speed[n]!, most), 0);
	}
}
