// The stadium as it is drawn: every tread lies where the plan lets a foot stand, nothing floats or
// sinks, goals and boards have the size of the real ones, a walker gets from the street to a seat
// in the city's own metres, and all of it stays within its cost.
import { describe, expect, test } from 'bun:test';
import type { Mesh } from 'three';
import { Building } from '../engine/stadium/build';
import { Board, BOARD_AT, wallClock } from '../engine/stadium/build/board';
import { fences, goals, netShape } from '../engine/stadium/build/fences';
import { flood, floodAt } from '../engine/stadium/build/flood';
import { cross, Form, KINDS, type V3 } from '../engine/stadium/build/form';
import { headOf, masts } from '../engine/stadium/build/masts';
import { beyond } from '../engine/stadium/build/outline';
import { boards } from '../engine/stadium/build/pitchside';
import { cardOf, FIRMS } from '../engine/stadium/build/print';
import { roof } from '../engine/stadium/build/roofs';
import { names, ribs } from '../engine/stadium/build/shell';
import { boardLines, free } from '../engine/stadium/build/solid';
import { rows, walk } from '../engine/stadium/build/steps';
import { street } from '../engine/stadium/build/street';
import { newPose } from '../engine/move/ride';
import { doorAt, newFound } from '../engine/guest/doors';
import { CENTRE, LEVEL, looks, PITCH, toCity } from '../engine/stadium/plan/frame';
import { everyPlace, lot, standOf } from '../engine/stadium/plan/places';
import { STANDS } from '../engine/stadium/plan/stands';
import { MASTS, ROOFS } from '../engine/stadium/plan/things';
import { floor, FOOT, wayTo } from '../engine/stadium/plan/walk';
import { atStadium, stadiumLand, stadiumRooms } from '../engine/stadium/seam';
import { stadiumSeats } from '../engine/stadium/sit';
import { matchSecond, minuteAt } from '../engine/stadium/match/clock';
import { ground } from './read';

type Quad = { x: number; y: number; z: number; up: number; out: number; kind: string };
/** Every quad of a mould: its middle, how far it looks up, what it is made of. */
function quads(make: (f: Form) => void): Quad[] {
	const f = new Form();
	make(f);
	const g = f.build();
	const [at, normal, face] = ['position', 'normal', 'aFace'].map((n) => g.getAttribute(n)!);
	const out: Quad[] = [];
	for (let i = 0; i < at!.count; i += 4) {
		const mid = (of: 'getX' | 'getY' | 'getZ') =>
			(at![of](i) + at![of](i + 1) + at![of](i + 2) + at![of](i + 3)) / 4;
		const kind = KINDS[Math.round(face!.getW(i))]!;
		const [x, z] = [mid('getX'), mid('getZ')];
		// More than nothing: it looks away from the middle of the pitch.
		const away = normal!.getX(i) * x + normal!.getZ(i) * z;
		out.push({ x, y: mid('getY'), z, up: normal!.getY(i), out: away, kind });
	}
	return out;
}
const lowest = (make: (f: Form) => void): number => {
	const f = new Form();
	make(f);
	const g = f.build();
	return g.boundingBox!.min.y;
};

/** What a closed body holds: less than nothing when its faces show their backs. */
function volume(make: (f: Form) => void): number {
	const f = new Form();
	make(f);
	const g = f.build();
	const [p, index] = [g.getAttribute('position'), g.index!];
	const v = (i: number): V3 => {
		const n = index.getX(i);
		return [p.getX(n), p.getY(n), p.getZ(n)];
	};
	let sum = 0;
	for (let i = 0; i < index.count; i += 3) {
		const [a, b, c] = [v(i), v(i + 1), v(i + 2)];
		const n = cross(b, c);
		sum += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
	}
	return sum;
}

describe('the faces', () => {
	test('a body shows its outside, however it was told', () => {
		const [o, x, z]: V3[] = [
			[0, 0, 0],
			[2, 0, 0],
			[0, 0, 1]
		];
		expect(volume((f) => f.block(o, x, z, 1, ''))).toBeCloseTo(2, 5);
		expect(volume((f) => f.block(o, z, x, 1, ''))).toBeCloseTo(2, 5);
		expect(volume((f) => f.bar(o, [0, 2, 0], [1, 0, 0], 1, 1))).toBeCloseTo(2, 5);
		expect(volume((f) => f.rod([o, x], 0.5, 12))).toBeGreaterThan(0.9);
	});

	test('firms and blocks are read from the pitch, the back of the curve from the street', () => {
		for (const make of [names, boards]) {
			const cards = quads(make).filter((q) => q.kind === 'print');
			expect(cards.length).toBeGreaterThan(10);
			expect(cards.filter((q) => q.out > 0)).toEqual([]);
		}
		const painted = quads(ribs).filter((q) => q.kind === 'paint' || q.kind === 'plaster');
		expect(painted.length).toBeGreaterThan(20);
		expect(painted.filter((q) => q.out < 0)).toEqual([]);
	});
});

describe('the rows', () => {
	for (const stand of STANDS)
		test(`${stand.name}: every tread is where the plan lets a foot stand`, () => {
			const treads = quads((f) => {
				rows(f, stand, 0, stand.rows);
				walk(f, stand);
			}).filter((q) => q.up > 0.9);
			expect(treads.length).toBeGreaterThan(20);
			const wrong = treads.filter((q) => {
				const h = floor(q.x, q.z, q.y);
				// Where the curve's crest is ragged the last row may end a hand's breadth early.
				const crest = q.y > 9 ? stand.rise : 0;
				return h === null || Math.abs(h - q.y) > 0.03 + crest;
			});
			expect(wrong.slice(0, 3)).toEqual([]);
		});

	test('nobody stands or sits over a gap: under every place there is a tread', () => {
		const cell = (x: number, z: number) => `${Math.floor(x / 3)} ${Math.floor(z / 3)}`;
		const near = new Map<string, Quad[]>();
		for (const stand of STANDS)
			for (const q of quads((f) => rows(f, stand, 0, stand.rows))) {
				if (q.up < 0.9) continue;
				const c = cell(q.x, q.z);
				near.set(c, [...(near.get(c) ?? []), q]);
			}
		const heights = (x: number, z: number) =>
			[-3, 0, 3].flatMap((a) => [-3, 0, 3].flatMap((b) => near.get(cell(x + a, z + b)) ?? []));
		for (const p of everyPlace().filter((_, i) => i % 97 === 0)) {
			if (standOf(p.stand).edge.pieces.length === 1 && p.stand !== 'east') continue;
			expect(heights(p.x, p.z).some((q) => Math.abs(q.y - p.y) < 0.02)).toBe(true);
		}
	});
});

describe('what stands in it', () => {
	test('goals of 7.32 by 2.44 m stand on the goal lines and their nets behind them', () => {
		const [veil, poles] = [new Form(), new Form()];
		goals(veil, poles);
		const [net, bars] = [veil.build().boundingBox!, poles.build().boundingBox!];
		expect(bars.max.y).toBeGreaterThan(PITCH.goal.high + 0.08);
		expect(bars.max.y).toBeLessThan(PITCH.goal.high + 0.14);
		expect(bars.max.z - bars.min.z).toBeGreaterThan(7.32 + 0.2);
		expect(bars.max.z - bars.min.z).toBeLessThan(7.32 + 0.4);
		expect(net.max.x).toBeLessThan(PITCH.long / 2 + 2.6);
		expect(net.min.y).toBeGreaterThan(0);
	});

	test('masts of 52 m stand on their feet and look at the grass', () => {
		expect(lowest((f) => masts(f, false))).toBeLessThan(0);
		for (const m of MASTS) {
			const { at, look } = headOf(m);
			expect(at[1]).toBeGreaterThan(46);
			// Where the middle of the light meets the ground.
			const t = at[1] / -look[1];
			const [x, z] = [at[0] + look[0] * t, at[2] + look[2] * t];
			expect(Math.abs(x)).toBeLessThan(PITCH.long / 2 + 15);
			expect(Math.abs(z)).toBeLessThan(PITCH.wide / 2 + 15);
		}
	});

	test('roofs hang over the heads of the last row, and their columns reach the ground', () => {
		for (const r of ROOFS) {
			const f = new Form();
			for (const _ of roof(f, r));
			const box = f.build().boundingBox!;
			expect(box.min.y).toBeLessThan(0.05);
			const stand = standOf(r.stand);
			const last = everyPlace().filter((p) => p.stand === stand.name && p.row === stand.rows - 1);
			expect(Math.min(r.low.front, r.low.back)).toBeGreaterThan(last[0]!.y + 1.9);
		}
	});

	test('nothing along the street floats or stands in the way of a gate', () => {
		const all = quads((f) => {
			for (const _ of street(f));
		});
		expect(Math.min(...all.map((q) => q.y))).toBeLessThan(0.1);
		expect(lowest((f) => fences(new Form(), f))).toBeLessThan(0.05);
	});

	test('boards leave the pitch free and carry invented firms only', () => {
		for (const [a, b] of boardLines())
			for (const [x, z] of [a, b])
				expect(Math.abs(x) > PITCH.long / 2 + 1 || Math.abs(z) > PITCH.wide / 2 + 1).toBe(true);
		for (const firm of FIRMS)
			expect(
				cardOf(firm)
					.flat()
					.every((v) => v >= 0 && v <= 1)
			).toBe(true);
		expect(BOARD_AT.y).toBeGreaterThan(10);
		expect(Board).toBeDefined();
	});
});

describe('what somebody close by looks at', () => {
	test('the clock on the scoreboard goes with the minute under it', () => {
		// A quarter of an hour after two o'clock was set: a quarter past, and the 16th minute.
		expect(wallClock(14, 900)).toBeCloseTo(14.25, 9);
		expect(minuteAt(matchSecond(14, 900)!)).toBe(16);
		// After an hour without a change the hour is played again, on the clock too.
		expect(wallClock(14, 3600 + 60)).toBeCloseTo(14 + 1 / 60, 9);
	});

	test('nothing of the net stands over the bar', () => {
		const { high, post, deep } = PITCH.goal;
		for (let t = 0; t <= 1.0001; t += 0.01) {
			const [out, y] = netShape(t);
			expect(y).toBeLessThan(high + post / 2);
			// It hangs behind the bar and not before it.
			expect(out).toBeGreaterThanOrEqual(post / 2);
			expect(out).toBeLessThanOrEqual(deep + 1e-9);
		}
		expect(netShape(1)[1]).toBeCloseTo(0, 9);
	});
});

describe('in the city', () => {
	const land = stadiumLand(() => 3);

	test('the ground is level inside and climbs back to the land without a step', () => {
		for (const [x, z] of [
			[0, 0],
			[80, 60],
			[-60, 0],
			[50, -65]
		] as const)
			expect(land(...toCity(x, z))).toBeCloseTo(LEVEL, 3);
		expect(land(CENTRE[0], CENTRE[1] + 300)).toBe(3);
		let last = land(...toCity(0, 0));
		for (let x = 0; x > -180; x -= 0.5) {
			const h = land(...toCity(x, 5));
			expect(Math.abs(h - last)).toBeLessThan(0.5);
			last = h;
		}
	});

	test('stands on the baked land without a cliff around it', () => {
		const raw = ground();
		const city = stadiumLand(raw);
		let steep = 0;
		for (let x = -170; x <= 170; x += 1)
			for (let z = -150; z <= 150; z += 1) {
				const h = city(...toCity(x, z));
				const next = [city(...toCity(x + 0.5, z)), city(...toCity(x, z + 0.5))];
				steep = Math.max(steep, ...next.map((n) => Math.abs(n - h) / 0.5));
				// The city's own land is left alone wherever the stadium does not lie.
				if (beyond(x, z) > 20) expect(h).toBe(raw(...toCity(x, z)));
			}
		expect(steep).toBeLessThan(0.75);
	});

	test('one walks from the pavement to a seat of every stand', () => {
		for (const stand of STANDS) {
			const mine = everyPlace().filter((p) => p.stand === stand.name);
			const p = mine[Math.floor(mine.length * 0.6)]!;
			const legs = wayTo(p);
			let y = legs[0]!.y;
			for (const leg of legs.slice(0, -1)) {
				const [x, z] = toCity(leg.x, leg.z);
				expect(atStadium(x, z, 6)).toBe(true);
				// The walker's space adds the step a foot takes before it asks.
				const h = stadiumRooms.floor(x, LEVEL + Math.max(leg.y, y) + FOOT, z);
				expect(h).not.toBeNull();
				expect(stadiumRooms.free(x, LEVEL + leg.y, z)).toBe(true);
				y = leg.y;
			}
		}
		// A post of the goal, a board and the fence stop a body.
		expect(free(PITCH.long / 2 + 1, 0, 3.66)).toBe(false);
		expect(free(0, 0, -45.7)).toBe(false);
		expect(free(0, 0, 0)).toBe(true);
	});

	test('a free seat lets a walker in who stands before it, and out again', () => {
		const p = everyPlace().find((q) => q.stand === 'main' && q.row === 6 && lot(q, 1) >= 0.93)!;
		const [ahead, side] = [0.35, 0];
		const [fx, fz] = looks(p.face);
		const [x, z] = toCity(p.x + fx * ahead + fz * side, p.z + fz * ahead);
		const found = newFound();
		expect(doorAt([stadiumSeats], 0, { x, y: LEVEL + p.y, z }, 1.2, found)).toBe(true);
		expect(found.ride!.id).toBe(`seat main ${p.row} ${p.n}`);
		const pose = newPose();
		found.ride!.pose(0, 0, pose);
		expect(pose.y).toBeCloseTo(LEVEL + p.y, 5);
		// It looks at the pitch: the middle of the grass lies ahead.
		expect((CENTRE[0] - pose.x) * pose.fx + (CENTRE[1] - pose.z) * pose.fz).toBeGreaterThan(20);
		expect(doorAt([stadiumSeats], 0, { x: 0, y: 0, z: 0 }, 1.2, found)).toBe(false);
	});

	test('the masts burn from dusk and never by day', () => {
		expect(floodAt(0)).toBe(0);
		expect(floodAt(1)).toBe(1);
		expect(flood.uFlood.value).toBe(0);
	});
});

test('the building keeps to its cost', () => {
	const building = new Building(null as never);
	for (const _ of building.raise());
	let [near, far, calls] = [0, 0, 0];
	building.object.traverse((o) => {
		const mesh = o as Mesh & { count?: number };
		if (!mesh.geometry) return;
		calls++;
		const n = (mesh.geometry.index!.count / 3) * (mesh.count ?? 1);
		if (mesh.name === 'stadium from afar') far += n;
		else near += n;
	});
	expect(calls).toBeLessThanOrEqual(10);
	expect(near).toBeLessThan(260_000);
	expect(far).toBeLessThan(60_000);
	building.dispose();
});
