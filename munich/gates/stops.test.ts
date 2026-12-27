// The stops as they stand in the street: every one the timetable names, on the pavement beside its
// road, with exactly the lines that call there, and a clock that agrees with the timetable.
import { afterAll, expect, test } from 'bun:test';
import { type Mesh, PerspectiveCamera } from 'three';
import { withoutSpurs } from '../bake/lines/feed';
import { Ground, FLOOR, Patch } from '../bake/lines/patch';
import type { Pt } from '../city/geo';
import { readOutlines, Walls } from '../city/outlines';
import { readLetters, readLines, readStands } from '../engine/lines';
import { live } from '../engine/lines/live';
import { Stops } from '../engine/lines/stops';
import { minutesOf } from '../engine/lines/stops/draw';
import { hoursOf, nextAt, platesOf } from '../engine/lines/stops/plates';
import type { Frame } from '../engine/part';
import { readWays } from '../engine/under/data';
import { asset, ground } from './read';

const file = asset('lines');
const stands = readStands(file);
const ways = readLines(file).filter((w) => w.kind === 'tram' || w.kind === 'bus');
const land = new Ground(
	asset('ground').arrays,
	asset('props').arrays,
	new Walls(readOutlines(asset('buildings').arrays))
);
const patches = stands.map((s) => new Patch(land, s.x, s.z));
const title = (s: { name: string; x: number; z: number }) => `${s.name} (${s.x}, ${s.z})`;

test('every stop of a tram or bus inside the box stands in the street', () => {
	const standing = new Set(stands.flatMap((s) => s.calls.map((c) => c.way.halts[c.halt]!)));
	const missing = new Set<string>();
	const known = new Set([...standing].map((h) => `${h.name} ${h.x} ${h.z}`));
	for (const w of ways)
		for (const h of w.halts)
			if (h.inside && !known.has(`${h.name} ${h.x} ${h.z}`)) missing.add(title(h));
	expect([...missing]).toEqual([]);
	expect(stands.length).toBeGreaterThan(250);
});

test('a post stands on the pavement within reach of the road, not in it, nor in a wall or tree', () => {
	const wrong: string[] = [];
	stands.forEach((s, i) => {
		const patch = patches[i]!;
		if (patch.worst(s.x, s.z, 0.12) > FLOOR.verge) wrong.push(`${title(s)}: no room`);
		// The road lies on the side it says: at most a wide cycle path and a strip away.
		const side = s.left ? 1 : -1;
		const [ox, oz] = [side * Math.cos(s.heading), side * Math.sin(s.heading)];
		const near = Array.from({ length: 34 }, (_, k) =>
			patch.at(s.x + ox * k * 0.2, s.z + oz * k * 0.2)
		);
		if (!near.includes(FLOOR.road)) wrong.push(`${title(s)}: no road beside it`);
	});
	expect(wrong.length, wrong.join('\n')).toBeLessThan(stands.length * 0.04);
	// Nor under the roof of a house, by the measure of whoever walks there.
	const inside = stands.filter((s) => land.walls.blocks(s.x, s.z, 0.1));
	expect(inside.map(title)).toEqual([]);
});

test('it stands near the surveyed point of every line that calls there', () => {
	const far = stands.flatMap((s) =>
		s.calls.map(({ way, halt }) => {
			const h = way.halts[halt]!;
			return { d: Math.hypot(h.x - s.x, h.z - s.z), what: `${title(s)} ${way.line}` };
		})
	);
	expect(far.filter((f) => f.d > 32).map((f) => `${f.what}: ${f.d.toFixed(0)} m`)).toEqual([]);
});

test('a way has no spurs on which a bus would have to turn on the spot', () => {
	const straight = [0, 0, 50, 0, 90, 0];
	const spur = [0, 0, 50, 0, 60, 12, 50, 0, 90, 0];
	const pairs = (n: number[]) => n.flatMap((x, i) => (i % 2 ? [] : [[x, n[i + 1]!] as Pt]));
	expect(withoutSpurs(pairs(spur))).toEqual(pairs(straight));
	for (const w of ways) expect(withoutSpurs(w.way).length, w.line).toBe(w.way.length);
});

test('one waits on the right hand of the vehicles, where their doors open', () => {
	expect(stands.filter((s) => s.left).map(title)).toEqual([]);
});

test('one post does for all that stop at one spot and drive the same way', () => {
	const twins = stands.flatMap((a, i) =>
		stands
			.slice(i + 1)
			.filter((b) => b.name === a.name && b.left === a.left)
			.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 8)
			.filter((b) => Math.cos(a.heading - b.heading) > 0.65)
			.map((b) => `${title(a)} and ${title(b)}`)
	);
	expect(twins).toEqual([]);
});

test('no two posts, shelters or boards stand in each other', () => {
	const all = stands.flatMap((s) => [
		{ at: [s.x, s.z] as const, r: 0.2, s },
		...(s.shelter ? [{ at: s.shelter, r: 1, s }] : []),
		...(s.board ? [{ at: s.board, r: 0.2, s }] : [])
	]);
	const wrong: string[] = [];
	for (const [i, a] of all.entries())
		for (const b of all.slice(i + 1))
			if (Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < a.r + b.r)
				wrong.push(`${title(a.s)} and ${title(b.s)}`);
	expect(wrong).toEqual([]);
	expect(stands.filter((s) => s.shelter).length).toBeGreaterThan(80);
	expect(stands.filter((s) => s.board).length).toBeGreaterThan(20);
});

test('the plates name exactly the lines that leave from there, trams and buses together', () => {
	const at = (name: string) => stands.filter((s) => s.name === name).flatMap(platesOf);
	const lines = (name: string) => new Set(at(name).map((p) => `${p.kind} ${p.line}`));
	for (const s of stands) {
		const calls = s.calls.filter((c) => c.halt < c.way.halts.length - 1);
		const want = new Set(calls.map((c) => `${c.way.kind} ${c.way.line}`));
		expect(new Set(platesOf(s).map((p) => `${p.kind} ${p.line}`)), s.name).toEqual(want);
	}
	// Known since 13 December: both cross the old town, each has the other's old branch in the east.
	expect(lines('Marienplatz (Theatinerstr.)')).toEqual(new Set(['tram 19', 'tram 21', 'tram N19']));
	expect([...lines('Flurstraße')].filter((l) => l.startsWith('tram'))).toEqual(['tram 21']);
	const east = at('Marienplatz (Theatinerstr.)').find(
		(p) => p.line === '19' && p.to[0] !== 'Pasing'
	);
	expect(east!.to[0]).toBe('St.-Veit-Straße');
});

test('the printed hours are the departures of the timetable', () => {
	for (const s of stands.slice(0, 40))
		for (const p of platesOf(s)) {
			const minutes = hoursOf(p).flatMap((h) => h.minutes);
			expect(minutes.length).toBe(p.times.length);
			const runs = s.calls.filter((c) => c.way.line === p.line && c.halt < c.way.halts.length - 1);
			expect(p.times.length).toBe(runs.reduce((n, c) => n + c.way.starts.length, 0));
		}
});

test('every station of the U-Bahn and the S-Bahn has its letter in the street', () => {
	const letters = readLetters(file);
	const { plans } = readWays(asset('under') as never);
	const drawn = plans.flatMap((p) => p.entrances.map((e) => e.ring[0]!));
	const without = new Set<string>();
	for (const w of readLines(file)) {
		if (w.kind !== 'u' && w.kind !== 's') continue;
		for (const h of w.halts) {
			if (!h.inside || drawn.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 150)) continue;
			const near = letters.some((l) => l.of === w.kind && Math.hypot(l.x - h.x, l.z - h.z) < 140);
			if (!near) without.add(`${w.kind} ${h.name}`);
		}
	}
	expect([...without]).toEqual([]);
	for (const l of letters)
		expect(new Patch(land, l.x, l.z).worst(l.x, l.z, 0.15), `${l.x} ${l.z}`).toBeLessThan(
			FLOOR.road
		);
});

const busy = stands.find((s) => s.name === 'Marienplatz (Theatinerstr.)')!;

test('the board counts down in time with the city, and the same second says the same', () => {
	const noon = 12 * 3600;
	const first = nextAt(busy, noon, 4);
	expect(first).toEqual(nextAt(busy, noon, 4));
	expect(first.map((n) => n.in)).toEqual([...first.map((n) => n.in)].sort((a, b) => a - b));
	const later = nextAt(busy, noon + 30, 4);
	const same = later.find((n) => n.line === first[1]!.line && n.to === first[1]!.to)!;
	expect(same.in).toBe(first[1]!.in - 30);
	expect(minutesOf({ ...same, in: 59 })).toBe(0);
	// Three o'clock at night: only the night tram.
	expect(new Set(nextAt(busy, 2.5 * 3600, 2).map((n) => n.line))).toEqual(new Set(['N19']));
});

test('when the traffic knows better, the board believes the traffic', () => {
	live.next = () => [{ line: '19', kind: 'tram', to: 'Pasing', in: 77 }];
	expect(nextAt(busy, 0, 4)).toEqual([{ line: '19', kind: 'tram', to: 'Pasing', in: 77 }]);
	live.next = null;
});

const part = new Stops({ baked: { lines: file }, height: ground() } as never);
afterAll(() => part.dispose());

test('at most twelve draw calls near and two far, and little work for a frame', () => {
	const camera = new PerspectiveCamera(50, 16 / 9);
	const air = { hour: 12, night: 0 };
	const look = (x: number, y: number, z: number, frames = 6) => {
		camera.position.set(x, y, z);
		for (let i = 0; i < frames; i++) part.update({ camera, air, time: i } as unknown as Frame);
		const seen = part.object.children.filter((o) => o.visible) as Mesh[];
		return { calls: seen.length, names: seen.map((o) => o.name) };
	};
	const height = ground();
	let most = 0;
	for (const s of stands)
		most = Math.max(most, look(s.x + 6, height(s.x, s.z) + 1.7, s.z + 3).calls);
	expect(most).toBeLessThanOrEqual(12);
	expect(most).toBeGreaterThan(7);
	expect(look(0, 900, 0).calls).toBe(0);
	const start = performance.now();
	for (let i = 0; i < 300; i++) look(-900 + i * 5, height(0, 0) + 1.7, 0, 1);
	expect((performance.now() - start) / 300).toBeLessThan(4);
});
