// A simple robot that plays rooftop football through the door, for the gate and for tuning: it picks
// the ball up in the street, carries it up, runs after it, and shoots when it is near the goal.
import { MOST, OPS, PLAYER, START, STEP } from '../../modules/door/contract';
import { Porter } from '../../modules/door/porter';
import { direct, game } from '../../modules/hostile/bench';

export const NAME = 'rooftop-football';
type Spot = { x: number; y: number; z: number };
type Man = Spot & { yaw: number; plays: boolean };
const DT = 1 / 60;
/** The street lies this far under the roof. */
export const DOWN = 22.15;

/** A flat roof with a street around it, as the door hands it in; houses stand across the street. */
export function ground(seed: number): Float64Array {
	const { size, around = 0, below = 0 } = game(NAME).manifest.place;
	const [n, mx, mz] = [4, 42, 45];
	const m = new Float64Array(START + n * n * 2 + 4 + mx * mz * 2);
	m.set([1, seed, 60, ...size, n, n]);
	const land = START + n * n * 2;
	m.set([around, below, mx, mz], land);
	for (let k = 0; k < mz; k++)
		for (let i = 0; i < mx; i++) {
			const x = ((i + 0.5) / mx - 0.5) * (size[0] + around * 2);
			const z = ((k + 0.5) / mz - 0.5) * (size[2] + around * 2);
			m[land + 4 + k * mx + i] = -DOWN;
			const house = (Math.abs(x) < 4.9 && Math.abs(z) < 6.7) || z > 26;
			m[land + 4 + mx * mz + k * mx + i] = house ? 6 : 0;
		}
	return m;
}

const letters = (row: Float64Array) => String.fromCodePoint(...row);
const near = (a: { x: number; z: number }, b: { x: number; z: number }) =>
	Math.hypot(a.x - b.x, a.z - b.z);

export class Match {
	readonly man: Man = { x: 9, y: -DOWN, z: 12, yaw: 0, plays: false };
	readonly ball: Spot = { x: 0, y: 0, z: 0 };
	readonly people = new Map<number, Spot>();
	readonly told: string[] = [];
	readonly sounds: number[] = [];
	readonly out: Float64Array[] = [];
	offer = '';
	score: [number, number] = [0, 0];
	gifts = 0;
	ended = false;
	bound: Spot | null = null;
	/** The most requests in one step, the most numbers, and what the porter did not let pass. */
	readonly most = { requests: 0, numbers: 0, broken: 0, milliseconds: 0 };
	step = 0;
	private key = 0;
	private held = 0;

	private constructor(
		private readonly runner: Awaited<ReturnType<typeof direct>>,
		readonly porter: Porter
	) {}

	static async open(seed: number): Promise<Match> {
		const { script, manifest } = game(NAME);
		const { size, around, below } = manifest.place;
		const it = new Match(await direct(script), new Porter('play', size, around, below));
		it.hears(it.runner.start(ground(seed)), true);
		return it;
	}

	/** One step; `here` says whether anybody stands where the module is told of them. */
	next(here = true): void {
		const { man } = this;
		const m = new Float64Array(STEP + (here ? PLAYER : 0));
		m.set([this.step++, Number(here)]);
		const { x, y, z, yaw, plays } = man;
		if (here) m.set([1, Number(plays), x, y, z, yaw, -0.2, 0, 0, 0, this.key, 1.7], STEP);
		const began = performance.now();
		const answer = this.runner.step(m);
		this.most.milliseconds = Math.max(this.most.milliseconds, performance.now() - began);
		this.hears(answer);
	}

	private hears(answer: Float64Array, first = false): void {
		const { out, broken } = this.porter.pass(answer, first);
		this.most.broken += broken;
		this.most.numbers = Math.max(this.most.numbers, first ? 0 : answer.length);
		this.out.push(answer);
		let asked = 0;
		for (let at = 0; at < out.length; at += 2 + out[at + 1]!, asked++) {
			const row = out.subarray(at + 2, at + 2 + out[at + 1]!);
			this.does(out[at]!, row);
		}
		if (!first) this.most.requests = Math.max(this.most.requests, asked);
	}

	private does(op: number, row: Float64Array): void {
		const [a, x, y, z] = row as unknown as [number, number, number, number];
		if (op === OPS.move && a === 0) Object.assign(this.ball, { x, y, z });
		else if (op === OPS.stand) this.people.set(a, { x, y, z });
		else if (op === OPS.say) this.told.push(letters(row.subarray(1)));
		else if (op === OPS.offer) this.offer = letters(row.subarray(1));
		else if (op === OPS.score) this.score = [a, x];
		else if (op === OPS.sound) this.sounds.push(a);
		else if (op === OPS.gift) this.gifts++;
		else if (op === OPS.out) this.ended = true;
		else if (op === OPS.bind) this.bound = { x, y: 0, z: y };
		else if (op === OPS.free) this.bound = null;
	}

	private goes(to: { x: number; z: number }, pace: number): void {
		const { man } = this;
		const far = near(to, man);
		const share = far > 0 ? Math.min((pace * DT) / far, 1) : 0;
		man.x += (to.x - man.x) * share;
		man.z += (to.z - man.z) * share;
		if (man.y < -1) return;
		man.x = Math.min(Math.max(man.x, -4.4), 4.4);
		const most = Math.abs(man.x) < 1.55 ? 5.2 : 6.2;
		man.z = Math.min(Math.max(man.z, -most), most);
	}

	/** Runs after the ball and shoots; without `shoots` it only stands about. */
	plays(shoots = true): void {
		const { man, ball, bound } = this;
		this.key = 0;
		if (bound) Object.assign(man, { x: bound.x, z: bound.z, yaw: 0 });
		else if (shoots && this.offer.startsWith('Hold')) {
			const goal = { x: ball.x > 0 ? -0.7 : 0.7, z: -5.6 };
			// Nobody aims like a machine: a hand's breadth or two off, now to this side, now to that.
			const off = Math.sin(this.step * 0.37) * 0.22;
			man.yaw = Math.atan2(goal.x - ball.x, ball.z - goal.z) + off;
			this.goes(goal, 2.8);
			if (near(goal, man) < 5) this.key = ++this.held < 30 ? 0.5 : 0;
			if (this.held >= 30) this.held = 0;
		} else if (shoots) {
			man.yaw = Math.atan2(ball.x - man.x, man.z - ball.z);
			this.goes(ball, 4);
			if (this.offer.startsWith('Take') && this.step % 25 === 0) this.key = 1;
		}
		this.next();
	}

	/** Waits in the street, picks the ball up and carries it to the pitch. False if none came. */
	brings(seconds = 160): boolean {
		const { man, ball } = this;
		for (let i = 0; i < seconds * 60 && !man.plays; i++) {
			if (ball.y < -15) this.goes(ball, 1.5);
			this.next();
			if (this.offer !== 'Pick up the ball') continue;
			[man.plays, this.key] = [true, 0];
		}
		if (!man.plays) return false;
		for (let i = 0; i < 60; i++) this.next();
		Object.assign(man, { x: -4, y: 0, z: -7.5 });
		for (let i = 0; i < 30; i++) this.next();
		Object.assign(man, { x: -4, z: -5 });
		this.next();
		return true;
	}
}
export const LIMITS = MOST;
