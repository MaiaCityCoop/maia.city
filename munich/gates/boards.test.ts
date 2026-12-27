// What the boards at the stops say, against what the traffic then does: whoever is announced comes,
// and comes when it was said.
import { beforeAll, expect, test } from 'bun:test';
import { Walls } from '../city/outlines';
import { readLines, readStands, type Stand } from '../engine/lines';
import { type Driving, Tracked } from '../engine/lines/tracked';
import type { Baked } from '../engine/parts';
import { buildPlan } from '../engine/traffic/network/plan';
import { STEP } from '../engine/traffic/sim/cars';
import { BUSES, CARS, TRAMS } from '../engine/traffic/sim/state';
import { World } from '../engine/traffic/sim/world';
import { asset, ground, outlines } from './read';

const NOON = 12;
let world: World;
let tracked: Tracked;
let stands: Stand[];

beforeAll(() => {
	const names = ['ground', 'buildings', 'props', 'streets', 'lines'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	const walls = new Walls(outlines().list);
	const plan = buildPlan(baked, ground(), (x, z, r) => walls.blocks(x, z, r));
	world = new World(plan);
	tracked = new Tracked(world);
	stands = readStands(baked.lines!).filter((s) => s.board);
	world.to(0, NOON);
}, 120_000);

const next = (s: Stand) => tracked.next(s).sort((a, b) => a.in - b.in);

test('the traffic is on the road and the boards see it', () => {
	const plain = stands.map((s) => next(s).length);
	expect(Math.min(...plain)).toBeGreaterThan(0);
	// The same second says the same.
	expect(next(stands[0]!)).toEqual(next(stands[0]!));
});

/** First seconds from now at which a vehicle of this line and sign stands at the stop. */
function arrivals(until: number): Map<string, number[]> {
	const seen = new Map<string, number[]>();
	const there = new Set<string>();
	for (let t = 0; t <= until; t += 2) {
		world.to(t, NOON);
		for (const [i, s] of stands.entries()) {
			const now = new Set(
				next(s)
					.filter((n) => n.in <= 0)
					.map((n) => `${i} ${n.kind} ${n.line} ${n.to}`)
			);
			for (const key of now)
				if (!there.has(key)) {
					seen.set(key, [...(seen.get(key) ?? []), t]);
					there.add(key);
				}
			for (const key of [...there]) if (key.startsWith(`${i} `) && !now.has(key)) there.delete(key);
		}
	}
	world.to(0, NOON);
	return seen;
}

test('who is announced within two minutes comes, and nearly all within a minute of it', () => {
	const said = stands.flatMap((s, i) =>
		next(s)
			.filter((n) => n.in > 0 && n.in < 120)
			.map((n) => ({ key: `${i} ${n.kind} ${n.line} ${n.to}`, in: n.in, stop: s.name }))
	);
	expect(said.length).toBeGreaterThan(20);
	const came = arrivals(235);
	const off = said.map((n) => ({
		...n,
		off: Math.min(...(came.get(n.key) ?? []).map((t) => Math.abs(t - n.in)), 999)
	}));
	// The board counts in minutes; a red light on the way is not foreseen.
	const late = off
		.filter((n) => n.off > 60)
		.map((n) => `${n.stop} ${n.key}: ${n.in} s, ${n.off} off`);
	const never = off.filter((n) => n.off === 999).map((n) => `${n.stop} ${n.key}`);
	expect(late.length / said.length, late.join('\n')).toBeLessThan(0.12);
	expect(never.length / said.length, never.join('\n')).toBeLessThan(0.08);
}, 120_000);

test('a bus that set out late is announced once, not a second time by the timetable', () => {
	const way = readLines(asset('lines')).find((w) => w.line === '58' && w.halts[0]!.inside)!;
	const halts = way.halts.filter((h) => h.along >= 0).map((h) => ({ ...h, at: h.along }));
	const none = () => new Array<number>(CARS + BUSES).fill(0);
	const now = { clock: [0], tramRun: new Array<number>(TRAMS).fill(-1), path: none().fill(-1) };
	const state = { ...now, served: none(), halt: none(), s: none(), turns: none() };
	const plan = { runs: [], tramStops: [], buses: [{ way, halts }], busBase: 0 };
	const told = (hour: number) => {
		const halt = way.halts.findIndex((h) => h.after > 900);
		const board = new Tracked({ plan, now: state, hour } as unknown as Driving);
		return board.next({ calls: [{ way, halt }] }).filter((n) => n.in < 3600);
	};
	const planned = told(NOON).length;
	expect(planned).toBeGreaterThan(4);
	// The last one before noon left 200 seconds after its time.
	const last = way.starts.filter((m) => m <= NOON * 60).at(-1)! * 60 - NOON * 3600;
	state.path[CARS] = 0;
	state.served[CARS] = 1;
	state.s[CARS] = halts[0]!.at + 30;
	state.turns[CARS] = Math.round((last + 200) / STEP);
	expect(told(NOON).length).toBe(planned);
});
