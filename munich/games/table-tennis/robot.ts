// A simple robot that plays table tennis through the door, for the gate and for tuning. It sees
// what a visitor sees: the words on the key, where the ball is and how fast it goes. How early or
// late it strikes, and how well it looks where the ball shall go, is up to whoever starts it.
import { CLIPS, OPS, PLAYER, START, STEP } from '../../modules/door/contract';
import { Porter } from '../../modules/door/porter';
import { direct, game } from '../../modules/hostile/bench';

export const NAME = 'table-tennis';
type Spot = { x: number; y: number; z: number };
export type Somebody = Spot & { yaw: number; clip: string };
/** Seconds the key comes early or late, and how far off the gaze is, both as a bell. */
export type Hands = { late: number; off: number; seed: number };
const DT = 1 / 60;

/** The place as the door hands it in: the ground rises two centimetres a metre to the east. */
export function slope(seed: number): Float64Array {
	const { size } = game(NAME).manifest.place;
	const [nx, nz] = [44, 48];
	const m = new Float64Array(START + nx * nz * 2);
	m.set([1, seed, 60, ...size, nx, nz]);
	for (let k = 0; k < nz; k++)
		for (let i = 0; i < nx; i++) m[START + k * nx + i] = ((i + 0.5) / nx - 0.5) * size[0] * 0.02;
	return m;
}
const letters = (row: Float64Array) => String.fromCodePoint(...row);

export class Visit {
	/** The visitor: feet, gaze, and whether they have taken the bat. */
	readonly me = { x: 3.45, z: 3.6, yaw: 0, pitch: -0.25, plays: false, near: false };
	readonly people = new Map<number, Somebody>();
	readonly balls = new Map<number, Spot & { vx: number; vy: number; vz: number }>();
	/** Everything that was said, with its second, and everything asked, for whoever compares. */
	readonly told: [number, string][] = [];
	readonly scores: [number, number][] = [];
	readonly out: Float64Array[] = [];
	readonly most = { requests: 0, numbers: 0, broken: 0 };
	readonly sounds = new Map<number, number>();
	offer = '';
	bound = false;
	gifts = 0;
	step = 0;
	/** What the visitor does with the round: how often they have struck. */
	strokes = 0;
	private key = 0;
	private press = -1;
	private seed: number;
	private landed = false;

	private constructor(
		private readonly runner: Awaited<ReturnType<typeof direct>>,
		readonly porter: Porter,
		private readonly hands: Hands
	) {
		this.seed = hands.seed;
	}

	static async open(seed: number, hands?: Partial<Hands>, land = slope(seed)): Promise<Visit> {
		const { script, manifest } = game(NAME);
		const own = { late: 0, off: 0, seed: seed + 1, ...hands };
		const it = new Visit(await direct(script), new Porter('play', manifest.place.size), own);
		it.hears(it.runner.start(land), true);
		return it;
	}

	get seconds(): number {
		return this.step * DT;
	}
	private luck(): number {
		let sum = 0;
		for (let i = 0; i < 6; i++) {
			this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
			sum += this.seed / 2 ** 32;
		}
		return (sum - 3) * 1.41;
	}

	next(): void {
		const { me } = this;
		const m = new Float64Array(STEP + (me.near ? PLAYER : 0));
		m.set([this.step++, Number(me.near)]);
		if (me.near) m.set([1, Number(me.plays), me.x, 0.07, me.z, me.yaw, me.pitch], STEP);
		if (me.near) m.set([this.key, 1.68], STEP + 10);
		this.key = 0;
		this.hears(this.runner.step(m));
	}

	private hears(answer: Float64Array, first = false): void {
		const { out, broken } = this.porter.pass(answer, first);
		this.most.broken += broken;
		this.out.push(answer);
		let asked = 0;
		for (let at = 0; at < out.length; at += 2 + out[at + 1]!, asked++)
			this.does(out[at]!, out.subarray(at + 2, at + 2 + out[at + 1]!));
		if (first) return;
		this.most.requests = Math.max(this.most.requests, asked);
		this.most.numbers = Math.max(this.most.numbers, answer.length);
	}

	private does(op: number, row: Float64Array): void {
		const [a, b, c, d, e] = row as unknown as [number, number, number, number, number];
		if (op === OPS.stand)
			this.people.set(a, { clip: 'stand', ...this.people.get(a), x: b, y: c, z: d, yaw: e });
		else if (op === OPS.act) {
			const who = this.people.get(a);
			if (who) who.clip = CLIPS[b] ?? '';
		} else if (op === OPS.move) {
			const was = this.balls.get(a) ?? { x: b, y: c, z: d };
			const [vx, vy, vz] = [(b - was.x) / DT, (c - was.y) / DT, (d - was.z) / DT];
			this.balls.set(a, { x: b, y: c, z: d, vx, vy, vz });
		} else if (op === OPS.say) this.told.push([this.seconds, letters(row.subarray(1))]);
		else if (op === OPS.score) this.scores.push([a, b]);
		else if (op === OPS.offer) this.offer = letters(row.subarray(1));
		else if (op === OPS.sound) this.sounds.set(a, (this.sounds.get(a) ?? 0) + 1);
		else if (op === OPS.gift) this.gifts++;
		else if (op === OPS.bind) Object.assign(this.me, { x: b, z: c, yaw: d }, { near: true });
		if (op === OPS.bind) this.bound = true;
		else if (op === OPS.free) this.bound = false;
	}

	/** Takes the free bat and goes to those who play, or to the one who waits at the last table. */
	takes(alone = false): void {
		Object.assign(this.me, { near: true, plays: true }, alone ? { x: 0, z: 7.6 } : {});
		for (let i = 0; i < 20; i++) this.next();
		this.key = 1;
		this.next();
	}
	leaves(): void {
		this.me.plays = false;
		this.bound = false;
		this.next();
	}

	/** One step of somebody who strikes when the ball has come up from the table and is theirs. */
	plays(): void {
		const { me, offer } = this;
		if (this.press === this.step) this.key = 1;
		if (offer === 'Serve' && this.press < this.step) this.press = this.step + 40;
		if (offer !== 'Strike') this.landed = false;
		const side = me.x > 0 ? 1 : -1;
		for (const b of this.balls.values()) {
			if (offer !== 'Strike' || this.press >= this.step) continue;
			if (Math.hypot(b.x - me.x, b.z - me.z) > 3 || b.vx * side < 0.3) continue;
			if (b.x * side > 0.1 && b.y < 0.95 && b.vy > 0) this.landed = true;
			// The bat needs three steps to the ball, and a hand knows a tenth of a second before.
			const [out, up] = [(b.x + b.vx * 0.15) * side, b.vy - 1.5];
			const ripe = out > 1.95 || (out > 1.2 && up < 0.5) || (out > 0.8 && up < -1.1);
			if (!this.landed || !ripe) continue;
			this.press = this.step + Math.max(Math.round((this.luck() * this.hands.late) / DT) + 6, 1);
			me.yaw += this.luck() * this.hands.off;
			this.strokes++;
			this.landed = false;
		}
		this.next();
	}
	/** Plays until a word is said or the time is up; true if it was said. */
	until(word: string, seconds: number): boolean {
		const from = this.told.length;
		for (let i = 0; i < seconds * 60; i++) {
			this.plays();
			if (this.told.slice(from).some(([, text]) => text.includes(word))) return true;
		}
		return false;
	}
}
