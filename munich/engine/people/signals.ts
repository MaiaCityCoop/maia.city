// The traffic lights: where they stand, which way they face and what they show at a second. Cars,
// trams, people and the lamps themselves all read this one plan, so they cannot disagree.
import type { Pt } from '../../city/geo';
import { made, pause } from '../render/queue';
import { drives, isBig, type Spot, type Street } from './streets';

/** Seconds of a round: the main road's green, the side road's green, and what lies between. */
export const CYCLE = 80;
export const MAIN = 40;
export const SIDE = 27;
export const AMBER = 3;
/** After one road stops, the junction empties before the other starts. */
export const CLEAR = 3.5;
/** Where only one road has lights, its red belongs to people on foot and it is green for longer. */
export const ALONE = 12;
/** Seconds somebody on foot needs to be over the widest road. */
export const CROSS = 13;

export type Aspect = 'red' | 'redamber' | 'green' | 'amber';
/** The two roads of a junction take turns: 0 is the wider one. */
export type Turn = 0 | 1;
export type Junction = { shift: number; alone: boolean };
export type Signal = Junction & {
	/** The stop line on the carriageway, as mapped. */
	x: number;
	z: number;
	/** The way the traffic drives that must obey it. */
	dx: number;
	dz: number;
	junction: number;
	turn: Turn;
	width: number;
};

const mod = (v: number, n: number) => ((v % n) + n) % n;

/** The shift of a junction against the clock: a steady 45 km/h along the ring meets green after green. */
export const shiftAt = (x: number, z: number) => mod((x - z) / 12.5, CYCLE);

/** What one road of a junction shows at a second. */
export function aspectAt(turn: Turn, { shift, alone }: Junction, time: number): Aspect {
	const t = mod(time + shift, CYCLE);
	const start = turn ? MAIN + AMBER + CLEAR : 0;
	const green = turn ? SIDE : alone ? MAIN + ALONE : MAIN;
	if (t >= start && t < start + green) return 'green';
	if (t >= start + green && t < start + green + AMBER) return 'amber';
	return mod(start - t, CYCLE) <= 1 ? 'redamber' : 'red';
}
export const aspect = (s: Signal, time: number) => aspectAt(s.turn, s, time);

/** People may start to cross a road while its cars wait and there is time to reach the other side. */
export function walks(turn: Turn, { shift, alone }: Junction, time: number): boolean {
	const t = mod(time + shift, CYCLE);
	const free = turn ? 0 : MAIN + (alone ? ALONE : 0) + AMBER;
	const until = turn ? MAIN + AMBER + CLEAR : CYCLE;
	return t > free + 1 && t < until - CROSS;
}

type Near = { street: Street; at: number; far: number };
function nearest(streets: Street[], x: number, z: number): Near | null {
	let best: Near | null = null;
	for (const street of streets)
		for (let i = 1; i < street.line.length; i++) {
			const [ax, az] = street.line[i - 1]!;
			const [bx, bz] = street.line[i]!;
			const [ex, ez] = [bx - ax, bz - az];
			const t = Math.min(
				Math.max(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0),
				1
			);
			const far = Math.hypot(ax + ex * t - x, az + ez * t - z);
			if (!best || far < best.far) best = { street, at: i, far };
		}
	return best;
}

const key = ([x, z]: Pt) => `${Math.round(x * 100)},${Math.round(z * 100)}`;

/** Points where three or more arms of driven streets meet. */
export function junctions(streets: Street[]): Set<string> {
	const arms = new Map<string, number>();
	for (const s of streets)
		s.line.forEach((p, i) => {
			const k = key(p);
			const ends = i === 0 || i === s.line.length - 1;
			arms.set(k, (arms.get(k) ?? 0) + (ends ? 1 : 2));
		});
	return new Set([...arms].filter(([, n]) => n > 2).map(([k]) => k));
}

/** Metres along the line to the first junction, one way or the other. */
function toJunction(line: Pt[], from: number, step: 1 | -1, crossings: Set<string>): number {
	let far = 0;
	for (let i = step > 0 ? from : from - 1; i >= 0 && i < line.length; i += step) {
		const before = line[i - step];
		if (before && i !== (step > 0 ? from : from - 1))
			far += Math.hypot(line[i]![0] - before[0], line[i]![1] - before[1]);
		if (crossings.has(key(line[i]!))) return far;
	}
	return far + 60;
}

/** Signals within this distance belong to one junction. */
const TOGETHER = 38;

function group(list: { x: number; z: number }[]): number[] {
	const id = list.map((_, i) => i);
	const root = (i: number): number => (id[i] === i ? i : root(id[i]!));
	list.forEach((a, i) =>
		list.forEach((b, j) => {
			if (j > i && Math.hypot(a.x - b.x, a.z - b.z) < TOGETHER) id[root(j)] = root(i);
		})
	);
	return list.map((_, i) => root(i));
}

/** Every mapped traffic light with the traffic it governs. */
export const readSignals = (all: Street[], spots: Spot[]): Signal[] => made(signalling(all, spots));

/** The same step by step: each light is held against every street. */
export function* signalling(all: Street[], spots: Spot[]): Generator<void, Signal[]> {
	const streets = all.filter(drives);
	const crossings = yield* pause(junctions(streets));
	const lights = spots.filter((s) => s.kind === 'signal');
	const parts = group(lights);
	const found: (Omit<Signal, 'turn' | keyof Junction> & { big: boolean })[] = [];
	for (const [i, spot] of lights.entries()) {
		if (i % 4 === 3) yield;
		const near = nearest(streets, spot.x, spot.z);
		const [a, b] = near
			? [near.street.line[near.at - 1]!, near.street.line[near.at]!]
			: [[0, 0] as Pt, [1, 0] as Pt];
		const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		let way: 1 | -1 = 1;
		if (near && !near.street.oneway) {
			const ahead = toJunction(near.street.line, near.at, 1, crossings);
			const back = toJunction(near.street.line, near.at, -1, crossings);
			way = ahead <= back ? 1 : -1;
		}
		found.push({
			x: spot.x,
			z: spot.z,
			dx: ((b[0] - a[0]) / size) * way,
			dz: ((b[1] - a[1]) / size) * way,
			junction: parts[i]!,
			width: near?.street.width ?? 6,
			big: near ? isBig(near.street) : false
		});
	}
	yield;
	return found.map(({ big: _, ...s }) => {
		const mates = found.filter((f) => f.junction === s.junction);
		// The widest road of a junction is its main one.
		const main = mates.reduce((a, b) =>
			b.width + (b.big ? 9 : 0) > a.width + (a.big ? 9 : 0) ? b : a
		);
		const along = (m: { dx: number; dz: number }) =>
			Math.abs(m.dx * main.dx + m.dz * main.dz) > 0.7;
		const middle = (k: 'x' | 'z') => mates.reduce((sum, m) => sum + m[k], 0) / mates.length;
		return {
			...s,
			turn: along(s) ? 0 : 1,
			shift: shiftAt(middle('x'), middle('z')),
			alone: mates.every(along)
		};
	});
}
