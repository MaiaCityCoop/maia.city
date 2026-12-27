// The ways of people are laid clear of bodies when they are planned: a small street of its own with
// a post, a bench and a wall of tables in it, and two walks that cross. The whole city is counted
// by gates/solid.test.ts and gates/solid-moving.test.ts.
import { expect, test } from 'bun:test';
import { guests as shoreGuests, LANES } from '../engine/lake/life/folk/cast';
import { clearOf, Posts } from '../engine/lake/life/folk/clear';
import { smoothRound, waysOf } from '../engine/lake/life/folk/round';
import { type Outline, Walls } from '../city/outlines';
import type { Arrays } from '../city/pack';
import type { Chain } from '../engine/people/chains';
import { fillLoops } from '../engine/people/crowd';
import { Floor } from '../engine/people/floor';
import type { Ways } from '../engine/people/loops';
import { Bodies } from '../engine/people/plan/bodies';
import { Courtesy } from '../engine/people/plan/courtesy';
import { layLoops } from '../engine/people/plan/lay';
import { apart, keepTime, Places } from '../engine/people/plan/meet';
import { inBlocks, People } from '../engine/people/table';
import type { Frame } from '../engine/part';

const bare = {
	pieces: new Int32Array(),
	xz: new Uint16Array(),
	index: new Uint32Array()
} as unknown as Arrays;
const house = (x0: number, z0: number, x1: number, z1: number): Outline =>
	({
		ring: [
			[x0, z0],
			[x1, z0],
			[x1, z1],
			[x0, z1]
		],
		base: 0,
		bottom: 0,
		top: 12
	}) as unknown as Outline;
/** Two crossing streets, six metres wide, between four blocks. */
const blocks = [
	house(-80, -40, -3, -3),
	house(3, -40, 80, -3),
	house(-80, 3, -3, 40),
	house(3, 3, 80, 40)
];
const street = (ax: number, az: number, bx: number, bz: number): Chain => ({
	line: Array.from({ length: 21 }, (_, i) => [
		ax + ((bx - ax) * i) / 20,
		az + ((bz - az) * i) / 20
	]),
	place: 'old',
	name: `${ax}`,
	busy: 3
});
const chains = [street(-70, 0, 70, 0), street(0, -36, 0, 36)];

function lay(bodies: Bodies): Ways {
	const floor = new Floor(bare, new Walls(blocks));
	return layLoops(chains, { floor, bodies, signals: [], height: () => 0 });
}
/** A lap of 120 m, out and back 1.2 m apart, through the middle of the street and turned by `way`. */
function oval(ways: Ways, way: number): void {
	const count = 150;
	const start = ways.at.length / 4;
	const [c, s] = [Math.cos(way), Math.sin(way)];
	const round = (k: number) => {
		const t = ((k % count) / count) * Math.PI * 2;
		const [u, v] = [30 * Math.asin(Math.sin(t)) * (2 / Math.PI), Math.cos(t) > 0 ? 0.6 : -0.6];
		return [u * c - v * s, u * s + v * c] as const;
	};
	for (let k = 0; k < count; k++) {
		const [a, b] = [round(k + count - 1), round(k + 1)];
		const [x, z] = round(k);
		ways.at.push(x, 0, z, Math.atan2(b[0] - a[0], -(b[1] - a[1])));
	}
	ways.loops.push({
		...{ start, count, step: 0.8, pace: 1.3 + way * 0.05, place: 'old', name: `${way}`, busy: 5 },
		...{ gates: [], pairs: false, minX: -31, minZ: -31, maxX: 31, maxZ: 31 }
	});
}
const nearest = ({ at }: Ways, bodies: Bodies): number => {
	let least = Infinity;
	for (let i = 0; i < at.length; i += 4) least = Math.min(least, bodies.gap(at[i]!, at[i + 2]!));
	return least;
};

test('ways lead round a post, a bench and a turned table, and end at what fills the street', () => {
	const none = new Bodies();
	const free = lay(none);
	const bodies = new Bodies();
	// Right where people went before anything stood there.
	for (const s of [0.2, 0.45, 0.7]) {
		const i = Math.floor((free.loops[0]!.count / 2) * s) * 4;
		const [x, z] = [free.at[i]!, free.at[i + 2]!];
		if (s < 0.3) bodies.post(x, z, 0.12);
		else if (s < 0.5) bodies.box(x, z, 0.95, 0.35, 0.4);
		else bodies.box(x, z, 0.9, 0.9, 0.8);
	}
	expect(nearest(free, bodies)).toBeLessThan(0);
	const round = lay(bodies);
	expect(nearest(round, bodies)).toBeGreaterThan(0.24);
	expect(round.loops.length).toBeGreaterThanOrEqual(free.loops.length - 1);
	bodies.box(40, 0, 0.5, 3.2, 0);
	const shut = lay(bodies);
	expect(nearest(shut, bodies)).toBeGreaterThan(0.24);
	const beyond = shut.loops.filter(({ minX, maxX }) => minX < 39 && maxX > 41);
	expect(beyond).toEqual([]);
});

test('where two walks cross nobody walks into anybody, in half an hour', () => {
	const ways: Ways = { at: [], loops: [] };
	oval(ways, 0);
	oval(ways, Math.PI / 2);
	const all = fillLoops(ways);
	const places = new Places(ways);
	const meetings = places.meetings();
	expect(meetings.flat().length).toBeGreaterThan(0);
	keepTime(ways.loops, meetings);
	const met = (list: typeof all): number => {
		const people = new People(inBlocks(list), ways, () => 0);
		const at = { x: 0, y: 0, z: 0, heading: 0 };
		let count = 0;
		for (let t = 0; t < 1800; t += 0.7) {
			const xz = list.map((_, i) => {
				people.whereIs(i, t, at);
				return [at.x, at.z] as const;
			});
			for (let i = 0; i < xz.length; i++)
				for (let j = 0; j < i; j++)
					if (Math.hypot(xz[i]![0] - xz[j]![0], xz[i]![1] - xz[j]![1]) < 0.28) count++;
		}
		return count;
	};
	const before = met(all);
	const out = apart(all, ways, meetings);
	expect(out.length).toBeGreaterThan(all.length * 0.9);
	const after = met(out);
	console.log(
		`${all.length} people, ${out.length} let out, ${before} touches before, ${after} after`
	);
	expect(before).toBeGreaterThan(5);
	expect(after).toBe(0);
}, 30000);

test('people step aside for the one who walks among them, and go back to their lane', () => {
	const bodies = new Bodies();
	const ways = lay(bodies);
	const floor = new Floor(bare, new Walls(blocks));
	const meetings = new Places(ways).meetings();
	keepTime(ways.loops, meetings);
	const list = inBlocks(apart(fillLoops(ways), ways, meetings));
	const people = new People(list, ways, () => 0);
	const planned = list.map((_, i) => people.side(i));
	const courtesy = new Courtesy(people, { floor, bodies });
	const at = { x: 0, y: 0, z: 0, heading: 0 };
	/** Seconds in which somebody is in the one who strolls up and down the street. */
	const met = (kind: boolean): number => {
		let count = 0;
		for (let t = 0; t < 300; t += 1 / 30) {
			const [x, z] = [30 * Math.sin(t / 30), 0.9 * Math.sin(t / 7)];
			const camera = { position: { x, y: 1.7, z } } as unknown as Frame['camera'];
			if (kind) courtesy.update({ camera, above: 1.7, time: t, dt: 1 / 30 });
			for (let i = 0; i < list.length; i++) {
				people.whereIs(i, t, at);
				if (Math.hypot(at.x - x, at.z - z) < 0.4) count += 1 / 30;
			}
		}
		return count;
	};
	const [before, after] = [met(false), met(true)];
	console.log(
		`five minutes among them: ${before.toFixed(1)} s in somebody before, ${after.toFixed(1)} now`
	);
	expect(before).toBeGreaterThan(5);
	expect(after).toBeLessThan(before / 10);
	const camera = { position: { x: 900, y: 1.7, z: 900 } } as unknown as Frame['camera'];
	for (let k = 0; k < 60; k++)
		courtesy.update({ camera, above: 1.7, time: 300 + k / 30, dt: 1 / 30 });
	expect(list.map((_, i) => people.side(i))).toEqual(planned);
}, 30000);

test('a round by the water is led past trunks and benches, and nobody on it walks through anybody', () => {
	const posts = new Posts();
	const oval = Array.from({ length: 90 }, (_, i) => {
		const a = (i / 90) * Math.PI * 2;
		return [Math.cos(a) * 70, Math.sin(a) * 40] as const;
	});
	const round = smoothRound(oval, 1);
	const stands = [round[20]!, round[60]!, [round[61]![0], round[61]![1] + 2.1] as const];
	for (const [x, z] of stands) posts.add(x, z, 0.3);
	const nearest = (line: readonly (readonly [number, number])[]) =>
		Math.min(...line.flatMap(([x, z]) => stands.map(([a, b]) => Math.hypot(a - x, b - z) - 0.3)));
	expect(nearest(round)).toBeLessThan(0);
	const line = clearOf(round, posts.near);
	expect(nearest(line)).toBeGreaterThan(1.05);
	// It bends, but nobody turns on the spot there.
	line.forEach((p, i) => {
		const [a, b] = [line.at(i - 1)!, line[(i + 1) % line.length]!];
		const turn = [p[0] - a[0], p[1] - a[1], b[0] - p[0], b[1] - p[1]] as const;
		const cos = turn[0] * turn[2] + turn[1] * turn[3];
		expect(cos, `${i}`).toBeGreaterThan(0);
	});
	const { loops } = waysOf(line, LANES, () => 0);
	const all = shoreGuests({ toBank: () => 9, benches: [{ x: 0, z: 0, turn: 0 }] }, loops)
		.map((g) => g.person)
		.filter((p) => p.loop);
	expect(all.length).toBeGreaterThan(40);
	for (const a of all)
		for (const b of all) {
			if (a === b || a.loop!.start !== b.loop!.start || Math.abs(a.side! - b.side!) > 0.35)
				continue;
			const long = a.loop!.count * a.loop!.step;
			const off = Math.abs(a.start! - b.start!) % long;
			expect(a.loop!.pace, 'one lane goes at one pace').toBe(b.loop!.pace);
			expect(Math.min(off, long - off)).toBeGreaterThan(0.5);
		}
}, 30000);
