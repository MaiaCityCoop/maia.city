// Somebody who walks into the stadium, for gates/stadium-visit.test.ts: finds a way through the
// streets, follows it with the wishes a hand on the keys would have, and is watched in every step by
// rules that ask the plan and the map, and not the walker's own code.
import { Walls } from '../city/outlines';
import { airFor } from '../engine/air';
import { Trial } from '../engine/guest/trial';
import type { Town } from '../engine/guest/travel';
import { type Indoors, Space } from '../engine/move/space';
import { swing } from '../engine/move/wish';
import type { Baked } from '../engine/parts';
import { type FanAt, gather } from '../engine/stadium/crowd/folk';
import { fullOf } from '../engine/stadium/crowd/when';
import { CENTRE, LEVEL, toCity, toStadium } from '../engine/stadium/plan/frame';
import { walls as wallsOfPlan } from '../engine/stadium/plan/walk';
import { bodiesAtStadium, clearOfStadium, stadiumLand, stadiumRooms } from '../engine/stadium/seam';
import { stadiumSeats } from '../engine/stadium/sit';
import { DAY, sunAt } from '../engine/sun';
import { asset, ground, outlines } from './read';

export type Dot = { x: number; y: number; z: number };

const height = stadiumLand(ground());
const { list } = outlines();
const props = asset('props') as { meta: unknown; arrays: never };
const baked = {
	props: { ...props, arrays: clearOfStadium(props.arrays) },
	streets: asset('streets'),
	buildings: asset('buildings')
} as unknown as Baked;
export const space = new Space(height, list, baked);
space.rooms.push(stadiumRooms as Indoors);
const gone = bodiesAtStadium(list);
/** The houses round about, without the map's own idea of the stadium. */
const houses = new Walls(list.filter((o) => !gone.has(o.i)));

/** The city round the stadium at an hour. */
export function townAt(hour: number): Town {
	const air = airFor('summer', 'clear', hour, sunAt(DAY.summer, hour));
	const walls = new Walls(list);
	const yards = [stadiumSeats.throng] as unknown as Town['yards'];
	return { space, walls, air, yards, offers: [stadiumSeats] } as unknown as Town;
}

const STEP = 0.5;
/** A way on foot, on pavements wherever there are some: the shortest over a net of half metres. */
export function street(from: Dot, to: Dot): Dot[] {
	const minX = Math.min(from.x, to.x) - 70;
	const minZ = Math.min(from.z, to.z) - 70;
	const wide = Math.ceil((Math.max(from.x, to.x) + 70 - minX) / STEP);
	const deep = Math.ceil((Math.max(from.z, to.z) + 70 - minZ) / STEP);
	const cost = new Float32Array(wide * deep).fill(Infinity);
	const back = new Int32Array(wide * deep).fill(-1);
	const price = new Float32Array(wide * deep);
	const cell = ({ x, z }: Dot) =>
		Math.round((x - minX) / STEP) + Math.round((z - minZ) / STEP) * wide;
	const dot = (i: number): Dot => {
		const [x, z] = [minX + (i % wide) * STEP, minZ + Math.floor(i / wide) * STEP];
		return { x, y: height(x, z), z };
	};
	/** What a step onto a spot costs: a carriageway ten times as much, a wall more than all. */
	const priceOf = (i: number): number => {
		if (price[i]) return price[i]!;
		const { x, y, z } = dot(i);
		const free = space.free(x, y, z, 0.45, 1.8);
		return (price[i] = free ? (space.driven(x, z) ? 10 : 1) : Infinity);
	};
	const [start, end] = [cell(from), cell(to)];
	const goal = dot(end);
	// Spots to look at next, in rings of equal length: a queue of buckets needs no sorting.
	const rings: number[][] = [[start]];
	cost[start] = 0;
	const guess = (i: number) => {
		const { x, z } = dot(i);
		return Math.hypot(x - goal.x, z - goal.z);
	};
	const base = guess(start);
	for (let ring = 0; ring < rings.length; ring++)
		for (const i of rings[ring] ?? []) {
			if (i === end) return follow(back, end, dot);
			for (const [dx, dz] of AROUND) {
				const [x, z] = [(i % wide) + dx, Math.floor(i / wide) + dz];
				if (x < 0 || z < 0 || x >= wide || z >= deep) continue;
				const j = x + z * wide;
				const c = cost[i]! + priceOf(j) * STEP * Math.hypot(dx, dz);
				if (c >= cost[j]! - 1e-4) continue;
				cost[j] = c;
				back[j] = i;
				const at = Math.max(Math.floor((c + guess(j) - base) * 2), ring);
				(rings[at] ??= []).push(j);
			}
		}
	throw new Error('no way on foot');
}
const AROUND = [-1, 0, 1].flatMap((x) =>
	[-1, 0, 1].filter((z) => x || z).map((z) => [x, z] as const)
);
function follow(back: Int32Array, end: number, dot: (i: number) => Dot): Dot[] {
	const out: Dot[] = [];
	for (let i = end; i >= 0; i = back[i]!) out.push(dot(i));
	return out.reverse().filter((_, i, all) => i % 3 === 0 || i === all.length - 1);
}

const CELL = 2;
let folk: Map<string, FanAt[]> | null = null;
/** Everybody of the crowd round a spot of the stadium. */
function folkAt(x: number, z: number): FanAt[] {
	if (!folk) {
		folk = new Map();
		for (const f of gather().list) {
			const key = `${Math.floor(f.x / CELL)} ${Math.floor(f.z / CELL)}`;
			const all = folk.get(key);
			if (all) all.push(f);
			else folk.set(key, [f]);
		}
	}
	const out: FanAt[] = [];
	for (let i = -1; i <= 1; i++)
		for (let j = -1; j <= 1; j++)
			out.push(...(folk.get(`${Math.floor(x / CELL) + i} ${Math.floor(z / CELL) + j}`) ?? []));
	return out;
}

export class Visit {
	readonly trial: Trial;
	readonly wrong: string[] = [];
	/** The nearest somebody ever came to the middle of a person, metres. */
	nearest = Infinity;
	private readonly hour: number;

	constructor(at: Dot & { yaw: number }, hour: number, time: number) {
		this.hour = hour;
		this.trial = new Trial(townAt(hour), time, at);
	}

	get feet(): Dot {
		return this.trial.t.m.walker;
	}
	private say(what: string): void {
		const { x, y, z } = this.feet;
		const [a, b] = toStadium(x, z);
		if (this.wrong.length < 8) this.wrong.push(`${what} at ${[a, y - LEVEL, b].map(r2).join(' ')}`);
	}

	/** One step, and everything that must be so after it. */
	step(wish: Parameters<Trial['step']>[0] = {}): void {
		const { trial } = this;
		const was = { ...this.feet };
		const rode = !!trial.t.on;
		trial.step(wish);
		if (trial.t.on || rode) return;
		const { x, y, z } = this.feet;
		const went = Math.hypot(x - was.x, z - was.z);
		if (went > 5.2 * trial.dt + 0.02) this.say(`a jump of ${r2(went)}`);
		if (Math.abs(y - was.y) > 0.381 * Math.max(1, went / 0.15)) this.say('a leap');
		if (houses.blocks(x, z, 0.15) && y < LEVEL + 1) this.say('in a house');
		if (Math.hypot(x - CENTRE[0], z - CENTRE[1]) < 140) this.among(x, y - LEVEL, z);
	}

	private among(x: number, y: number, z: number): void {
		const [a, b] = toStadium(x, z);
		for (const w of wallsOfPlan()) {
			if (y + 1.6 < w.low || y + 0.4 > w.high || w.kind === 'rail') continue;
			const [ex, ez] = [w.to[0] - w.from[0], w.to[1] - w.from[1]];
			const t = ((a - w.from[0]) * ex + (b - w.from[1]) * ez) / (ex * ex + ez * ez);
			const k = Math.min(Math.max(t, 0), 1);
			const far = Math.hypot(a - w.from[0] - ex * k, b - w.from[1] - ez * k);
			if (far < 0.2 + w.thick / 2) this.say(`in a ${w.kind} of ${w.name}`);
		}
		const full = fullOf(this.hour, this.trial.time);
		for (const f of folkAt(a, b)) {
			if (Math.abs(f.y - y) > 0.24 || (f.job === 'queue' ? 0 : full) <= f.turn) continue;
			const far = Math.hypot(f.x - a, f.z - b);
			this.nearest = Math.min(this.nearest, far);
			if (far < 0.28) this.say(`through a ${f.job}`);
		}
	}

	/** Walks to one spot after the other; false when it does not get on. */
	follow(way: readonly Dot[], fast = 0): boolean {
		for (const [i, to] of way.entries()) {
			const last = i === way.length - 1;
			let left = 90 + (Math.hypot(to.x - this.feet.x, to.z - this.feet.z) / 1.2) * 30;
			for (;;) {
				const { x, z } = this.feet;
				const [dx, dz] = [to.x - x, to.z - z];
				const far = Math.hypot(dx, dz);
				if (far < (last ? 0.16 : 0.3)) break;
				if (left-- < 0) {
					this.say(`stuck ${r2(far)} m before spot ${i} of ${way.length}`);
					return false;
				}
				const off = swing(this.trial.t.m.walker.yaw, Math.atan2(dx, -dz));
				const ahead = Math.abs(off) < 0.5 ? Math.min(far * 3, 1) : 0;
				const turn = Math.min(Math.max(off, -0.2), 0.2);
				this.step({ turn, ahead, fast: far > 2 && fast ? 1 : 0 });
			}
		}
		this.rest(0.4);
		return true;
	}

	rest(seconds: number, wish: Parameters<Trial['step']>[0] = {}): void {
		for (let i = 0; i < seconds * 30; i++) this.step(wish);
	}

	/** Presses the one key. */
	press(): void {
		this.step({ act: true });
	}
}
const r2 = (v: number) => Math.round(v * 100) / 100;

/** A spot of the stadium in the city. */
export const inCity = ({ x, y, z }: Dot): Dot => {
	const [a, b] = toCity(x, z);
	return { x: a, y: y + LEVEL, z: b };
};
