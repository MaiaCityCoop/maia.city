// Puts everything where site.ts says: first what stands all year, then the fair.
import { Matrix4, Vector3 } from 'three';
import type { HeightAt } from '../../city/height';
import { bigTent } from './tents/tent';
import { cast } from './hill/bavaria';
import { shapeOf } from './hill/bronze';
import { hall } from './hill/hall';
import { stairs } from './hill/stairs';
import { yew } from './hill/yew';
import type { Kit } from '../parts';
import { asked } from '../stream/asked';
import type { Level, Yard } from './look/yard';
import {
	BAVARIA,
	BOOTHS,
	type Booth,
	GATE,
	HALL,
	LANES,
	MASTS,
	SETBACK,
	TENTS,
	toCity,
	YEWS
} from './site';
import { open } from './field/plan';
import { booth, farBooth } from './stalls/booth';
import { balloons, bin, lampPost, wayPost } from './stalls/extras';
import { parcelled, yards } from './stalls/yards';
import { fence, gate, mast, STRING, string, tableSet } from './stalls/street';

/** Height at a place given in the field's own metres. */
export type FieldHeight = (a: number, b: number) => number;
export const onField =
	(height: HeightAt): FieldHeight =>
	(a, b) =>
		height(...toCity(a, b));

const up = new Vector3(0, 1, 0);
/** A thing at (a, y, b) whose front looks along `turn`: 0 is east, a quarter turn south. */
export const stand = (a: number, y: number, b: number, turn: number): Matrix4 =>
	new Matrix4().makeRotationAxis(up, Math.PI / 2 - turn).setPosition(a, y, b);

/** Near and far: out of the worker, where there is one, for she takes a second or two. */
function* bavaria(asks?: Kit['asks']): Generator<unknown, Level['shape'][]> {
	const sizes = [0.17, 0.42] as const;
	const came = yield* asked(asks?.bavaria(...sizes));
	if (came) return came.map(shapeOf);
	return [yield* cast(sizes[0]), yield* cast(sizes[1])];
}

/** What stands here all year, one step at a time so that no frame waits for the whole. */
export function* hillThings(
	yard: Yard,
	height: FieldHeight,
	asks?: Kit['asks']
): Generator<unknown> {
	const court = height(HALL.a + 4, 0);
	const [fine, plain] = [yield* hall(true), yield* hall(false)];
	yield;
	const temple = yard.kind({ shape: fine, until: 190 }, { shape: plain, until: 1e6 });
	yard.put(temple, stand(HALL.a, court, 0, 0));
	yield;
	const [near, far] = yield* bavaria(asks);
	yield;
	const lady = yard.kind({ shape: near, until: 150 }, { shape: far, until: 1e6 });
	yard.put(lady, stand(BAVARIA.a, court, 0, 0));
	yield;
	for (const [a, b, tall, wide] of YEWS.filter((y) => y[2] > 5)) {
		const crown = yard.kind(
			{ shape: yew(tall, wide, true), until: 130 },
			{ shape: yew(tall, wide, false), until: 1e6 }
		);
		yard.put(crown, stand(a, height(a, b), b, a + b));
		yield;
	}
	const steps = yard.kind({ shape: stairs(height), until: 1e6 });
	yard.put(steps, new Matrix4(), undefined, true);
}

/** Where a booth stands; whole metres of ground under it are level. */
const boothAt = (s: Booth, height: FieldHeight) => stand(s.a, height(s.a, s.b), s.b, s.turn);

function tents(yard: Yard, height: FieldHeight): (() => void)[] {
	return TENTS.map((t) => () => {
		const kind = yard.kind(
			{ shape: bigTent(t, true), until: 170 },
			{ shape: bigTent(t, false), until: 1e6 }
		);
		const front = t.side * SETBACK;
		yard.put(kind, stand(front, height(front, t.b), t.b, t.side > 0 ? Math.PI : 0));
	});
}

function* booths(yard: Yard, height: FieldHeight): Generator<void> {
	const kinds = new Map<string, number>();
	for (const s of BOOTHS) {
		const key = `${s.kind} ${s.long}`;
		if (!kinds.has(key)) {
			yield;
			kinds.set(
				key,
				yard.kind(
					{ shape: booth(s.kind, s.long, true), until: 70 },
					{ shape: booth(s.kind, s.long, false), until: 170 },
					{ shape: farBooth(s.kind, s.long), until: 1e6 }
				)
			);
		}
		yard.put(kinds.get(key)!, boothAt(s, height));
	}
}

/** Masts along the lanes and strings of bulbs from each to the next. */
function masts(yard: Yard, height: FieldHeight): void {
	const pole = yard.kind({ shape: mast(true), until: 80 }, { shape: mast(false), until: 1e6 });
	const lines = new Map<number, number>();
	const rows = [12.9, -12.9].map((a) => MASTS.filter((m) => m[0] === a));
	rows.push(...[11.4, -11.4].map((b) => MASTS.filter((m) => m[1] === b)));
	for (const row of rows)
		row.forEach(([a, b], i) => {
			const y = height(a, b);
			yard.put(pole, stand(a, y, b, Math.abs(b) === 11.4 ? 0 : Math.PI / 2));
			const next = row[i + 1];
			if (!next) return;
			const long = Math.round(Math.hypot(next[0] - a, next[1] - b));
			if (long > 40) return;
			if (!lines.has(long))
				lines.set(
					long,
					yard.kind(
						{ shape: string(long, true), until: 60 },
						{ shape: string(long, false), until: 260 }
					)
				);
			const turn = Math.atan2(next[1] - b, next[0] - a);
			const line = new Matrix4().makeRotationAxis(up, -turn).setPosition(a, y + STRING.from, b);
			yard.put(lines.get(long)!, line, undefined, true);
		});
}

export type Table = { a: number; b: number; turn: number };
/** The tables before the tents: rows between the doors and the lane, and how the fence runs. */
export function gardens(): { tables: Table[]; fences: Table[] } {
	const [tables, fences]: Table[][] = [[], []];
	for (const t of TENTS) {
		const half = t.wide / 2 - 1.5;
		for (let along = -half + 1.2; along < half - 1; along += 2.5) {
			// The ways to the three doors stay free.
			const doors = [0, t.wide * 0.16, -t.wide * 0.16].some(
				(d, i) => Math.abs(along - d) < (i ? 2.6 : 4.8)
			);
			if (doors) continue;
			for (const out of [15.4, 17.3, 19.2])
				tables!.push({ a: t.side * out, b: t.b + along, turn: 0 });
			fences!.push({ a: t.side * 14.1, b: t.b + along, turn: 0 });
		}
	}
	return { tables: tables!, fences: fences! };
}

function seats(yard: Yard, height: FieldHeight): void {
	const sets = [0, 1, 2].map((seed) =>
		yard.kind(
			{ shape: tableSet(seed, true), until: 45 },
			{ shape: tableSet(seed, false), until: 160 }
		)
	);
	const rail = yard.kind(
		{ shape: fence(true, true), until: 24 },
		{ shape: fence(true), until: 90 },
		{ shape: fence(false), until: 220 }
	);
	yards(yard, height, sets[0]!);
	const { tables, fences } = gardens();
	tables.forEach(({ a, b, turn }, i) => yard.put(sets[i % 3]!, stand(a, height(a, b), b, turn)));
	for (const { a, b, turn } of fences) yard.put(rail, stand(a, height(a, b), b, turn));
}

/** Balloon sellers, bins and way posts where a lane is wide. */
export const SELLERS: readonly (readonly [number, number])[] = [
	[9.6, -336],
	[-10.2, -228],
	[10.4, -124],
	[-9.8, -14],
	[10.2, 108],
	[143.5, -98],
	[158.6, 92]
];
function extras(yard: Yard, height: FieldHeight): void {
	const bunch = yard.kind({ shape: balloons(), until: 260 });
	for (const [a, b] of SELLERS) yard.put(bunch, stand(a, height(a, b), b, a), undefined, true);
	const lamp = yard.kind(
		{ shape: lampPost(true), until: 60 },
		{ shape: lampPost(false), until: 420 }
	);
	for (let b = -398; b < 220; b += 24)
		for (const a of [142.4, 160]) if (open(a, b, 0.4)) yard.put(lamp, stand(a, height(a, b), b, 0));
	const [tub, way] = [
		yard.kind({ shape: bin(), until: 90 }),
		yard.kind({ shape: wayPost(), until: 120 })
	];
	for (const b of [-436, -412, -311, -334, -208, -232, -107, -131, 105, 128])
		for (const a of [18, -18]) yard.put(tub, stand(a, height(a, b), b, a > 0 ? Math.PI : 0));
	for (const b of [-428, -120, -224, 14, 119])
		yard.put(way, stand(12.4, height(12.4, b), b, -Math.PI / 2));
}

export function* fairThings(yard: Yard, height: FieldHeight): Generator<void> {
	for (const put of tents(yard, height)) {
		put();
		yield;
	}
	yield* booths(yard, height);
	yield;
	masts(yard, height);
	yield* parcelled();
	yield;
	seats(yard, height);
	yield;
	extras(yard, height);
	const arch = yard.kind({ shape: gate(), until: 1e6 });
	yard.put(arch, stand(0, height(0, GATE.b), GATE.b, -Math.PI / 2));
}
export const STREETS = LANES;
