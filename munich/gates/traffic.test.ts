// Holds the traffic to the city: vehicles of real size on real tracks, to the right, never two in
// one place, never through a wall or a red light, and the same second always the same picture.
// An empty street fails every one of these.
import { beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { Box3, DoubleSide, type Mesh, type ShaderMaterial, Vector3 } from 'three';
import { inBox, WORLD } from '../city/geo';
import { Walls } from '../city/outlines';
import type { Baked } from '../engine/parts';
import { Shine } from '../engine/traffic/look/shine';
import { buildModels, MODELS } from '../engine/traffic/models/library';
import { MORE, type More } from '../engine/traffic/models/more';
import { CAR } from '../engine/traffic/network/lanes';
import { lengthOf } from '../engine/traffic/network/line';
import { buildPlan, type Plan } from '../engine/traffic/network/plan';
import { RED } from '../engine/traffic/network/signals';
import { readStreets } from '../engine/traffic/network/streets';
import { allTracks } from '../engine/traffic/network/tracks';
import { type Place, placesToPark } from '../engine/traffic/parked';
import { STEP } from '../engine/traffic/sim/cars';
import { SIZE, TRAM } from '../engine/traffic/sim/kinds';
import { carPose, newPose, tramPose } from '../engine/traffic/sim/pose';
import { TRAMS, VEHICLES } from '../engine/traffic/sim/state';
import { density, World } from '../engine/traffic/sim/world';
import { standsBeside } from '../engine/traffic/stand';
import { layWires } from '../engine/traffic/wires';
import { asset, ground, outlines } from './read';

// Minutes of traffic are driven here, which takes a while on a busy machine.
setDefaultTimeout(120000);
const height = ground();
let plan: Plan;
let world: World;
let walls: Walls;
let baked: Baked;
let parked: Place[];

beforeAll(() => {
	walls = new Walls(outlines().list);
	baked = { streets: asset('streets'), props: asset('props'), lines: asset('lines') } as Baked;
	const blocked = (x: number, z: number, r: number) => walls.blocks(x, z, r);
	plan = buildPlan(baked, height, blocked);
	world = new World(plan);
	parked = placesToPark(plan, height, blocked);
});

type Body = { id: string; x: number; y: number; z: number; fx: number; fz: number } & {
	l: number;
	w: number;
	hidden: boolean;
};
const pose = newPose();

/** Under the ground or beyond the drawn world, where nobody can see it. */
function hidden(i: number): boolean {
	const { now } = world;
	const link = (p: number) => (p >= plan.lanes ? plan.net.links[p - plan.lanes]! : null);
	if ((link(now.path[i]!)?.junction ?? 0) < 0) return true;
	return (link(now.past[i]!)?.junction ?? 0) < 0 && now.s[i]! < 8;
}

/** Metres a bus may be below the streets: 6 in an underpass such as Paul-Heyse, else none. */
function deep(id: string): number {
	const i = id.startsWith('bus ') ? Number.parseInt(id.slice(4), 10) : -1;
	const [line, s] = [world.buses.lineOf(i), world.now.s[i]!];
	return line?.gaps.some((g) => g.tunnel && s > g.from && s < g.to + SIZE.bus.length) ? 6 : 0;
}

/** Everything that drives right now, as boxes on the ground. */
function bodies(): Body[] {
	const out: Body[] = [];
	for (let i = 0; i < VEHICLES; i++) {
		if (world.now.path[i] === -1) continue;
		const kind = world.kinds[i]!;
		const { x, y, z, fx, fz } = carPose(world, i, kind, pose);
		const { length: l, width: w } = SIZE[kind];
		// A bus tells its line and the street corner, so that a fault can be found on the map.
		const bus = world.buses.lineOf(i);
		const on = bus ? ` ${bus.line} to ${bus.sign} at ${Math.round(x)},${Math.round(z)}` : '';
		out.push({ id: `${kind} ${i}${on}`, x, y, z, fx, fz, l, w, hidden: hidden(i) });
	}
	for (let t = 0; t < TRAMS; t++) {
		const [s, r] = [world.now.tramS[t]!, world.now.tramRoute[t]!];
		if (r === -1) continue;
		for (let k = 0; k < world.trams.sections[t]!; k++) {
			const at = s - k * TRAM.section;
			const gone = at < 0 || at > plan.paths.length[plan.rails + r]!;
			const { x, y, z, fx, fz } = tramPose(world, t, k, TRAM.section, pose);
			const id = `tram ${t}/${k}`;
			out.push({ id, x, y, z, fx, fz, l: TRAM.section, w: TRAM.width, hidden: gone });
		}
	}
	return out;
}

function touch(a: Body, b: Body): boolean {
	const [dx, dz] = [b.x - a.x, b.z - a.z];
	if (Math.hypot(dx, dz) > (a.l + b.l) / 2 + 2) return false;
	const half = (q: Body, x: number, z: number) =>
		Math.abs(q.fx * x + q.fz * z) * (q.l / 2) + Math.abs(-q.fz * x + q.fx * z) * (q.w / 2);
	return [a, b].every((q) =>
		[
			[q.fx, q.fz],
			[-q.fz, q.fx]
		].every(([x, z]) => Math.abs(dx * x! + dz * z!) < half(a, x!, z!) + half(b, x!, z!) - 0.02)
	);
}

function touching(list: Body[]): string[] {
	const cells = new Map<string, Body[]>();
	const key = (x: number, z: number) => `${x},${z}`;
	const found: string[] = [];
	const cell = (v: number) => Math.floor(v / 16);
	for (const b of list) {
		// Beyond the edge of the city no house and no street is drawn, only lines run on.
		if (b.hidden || !inBox(b.x, b.z, WORLD)) continue;
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++)
				for (const a of cells.get(key(cell(b.x) + i, cell(b.z) + j)) ?? []) {
					// The sections of one tram are joined.
					const tram = a.id.startsWith('tram') && a.id.split('/')[0] === b.id.split('/')[0];
					if (!tram && touch(a, b)) found.push(`${a.id} and ${b.id}`);
				}
		const own = key(cell(b.x), cell(b.z));
		cells.set(own, [...(cells.get(own) ?? []), b]);
	}
	return found;
}

/** What is left at the kerb: a bicycle, a rented electric scooter, a motor scooter. */
const LEFT = {
	'bike left': SIZE.bike,
	kick: { length: 1.14, width: 0.48, height: 1.18 },
	scooter: { length: 1.83, width: 0.7, height: 1.32 }
};

test('every model has the size of the real vehicle', () => {
	const box = new Box3();
	const size = new Vector3();
	const models = buildModels();
	expect(models.size).toBe(MODELS.length);
	for (const [model, list] of models) {
		const kind = model in MORE ? MORE[model as More].kind : model;
		const real =
			{ ...SIZE, ...LEFT }[kind as keyof typeof SIZE | keyof typeof LEFT] ??
			({ length: TRAM.section, width: TRAM.width, height: TRAM.height } as const);
		const g = list[0]!;
		expect(g.index!.count / 3).toBeGreaterThan(1000);
		g.computeBoundingBox();
		box.copy(g.boundingBox!).getSize(size);
		// The mirrors of a bus hang out in front of it.
		expect(Math.abs(size.z - real.length)).toBeLessThan(model === 'bus' ? 0.2 : 0.05);
		// Mirrors, handlebars and doors stand out a little; nothing is narrower than the body.
		expect(size.x).toBeGreaterThan(real.width - 0.12);
		expect(size.x).toBeLessThan(real.width + 0.62);
		// The feet of a cyclist are put on the pedals while drawing.
		if (model !== 'bike' && model !== 'cargo') expect(Math.abs(box.min.y)).toBeLessThan(0.05);
	}
	// Standard gauge, and the train lengths of Munich's Avenio.
	expect(TRAM.gauge).toBe(1.435);
	for (let t = 0; t < TRAMS; t++) {
		expect(world.trams.length[t]).toBeGreaterThan(27);
		expect(world.trams.length[t]).toBeLessThan(38);
	}
});

test('bicycles and scooters stand on the pavement, off the road and out of the houses', () => {
	const stands = standsBeside(parked, walls);
	expect(stands.length).toBeGreaterThan(200);
	for (const s of stands) {
		expect(walls.blocks(s.x, s.z, 0.1)).toBe(false);
		for (const p of parked) {
			const [dx, dz] = [s.x - p.x, s.z - p.z];
			if (Math.abs(dx) + Math.abs(dz) > 6) continue;
			const [ahead, across] = [dx * p.fx + dz * p.fz, dx * p.fz - dz * p.fx];
			const { length, width } = SIZE[p.kind];
			expect(Math.abs(ahead) < length / 2 && Math.abs(across) < width / 2 + 0.2).toBe(false);
		}
	}
});

test('trams run across the whole centre on mapped tracks', () => {
	const tracks = readStreets(baked).filter((s) => s.kind === 'rail-tram');
	expect(tracks.length).toBeGreaterThan(20);
	const cells = new Map<string, [number, number][]>();
	for (const { line } of tracks)
		for (const [i, b] of line.entries()) {
			const a = line[i - 1] ?? b;
			const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
			for (let k = 0; k <= n; k++) {
				const t = k / Math.max(n, 1);
				const p: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
				const key = `${Math.round(p[0] / 4)},${Math.round(p[1] / 4)}`;
				cells.set(key, [...(cells.get(key) ?? []), p]);
			}
		}
	const near = (x: number, z: number) =>
		[-1, 0, 1].some((i) =>
			[-1, 0, 1].some((j) =>
				cells
					.get(`${Math.round(x / 4) + i},${Math.round(z / 4) + j}`)
					?.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.3)
			)
		);
	expect(plan.routes.length).toBeGreaterThanOrEqual(8);
	expect(plan.routes.filter((r) => lengthOf(r.line) > 5500).length).toBeGreaterThanOrEqual(8);
	for (const { number, route } of plan.runs) {
		const { line, dark } = plan.routes[route]!;
		// The 12 only cuts a corner of the drawn world; most others cross all of it.
		expect(lengthOf(line)).toBeGreaterThan(1100);
		let [off, s] = [0, 0];
		for (const [i, p] of line.entries()) {
			const a = line[i - 1];
			// No jump from one track to another.
			if (a) expect(Math.hypot(p[0] - a[0], p[1] - a[1])).toBeLessThan(60);
			if (a) s += Math.hypot(p[0] - a[0], p[1] - a[1]);
			// The tunnel under the Ostbahnhof is missing in the map of the ground.
			if (!near(p[0], p[1]) && !dark.some(([from, to]) => s > from - 5 && s < to + 5)) off++;
		}
		expect(`${number}: ${off / line.length < 0.03}`).toBe(`${number}: true`);
	}
});

test('cars stay off pedestrian streets and out of the houses', () => {
	const quiet = new Set(['Kaufingerstraße', 'Neuhauser Straße', 'Marienplatz', 'Weinstraße']);
	const cars = plan.net.lanes.filter((l) => l.use & CAR);
	expect(cars.length).toBeGreaterThan(400);
	expect(cars.filter((l) => quiet.has(l.name))).toEqual([]);
	for (const time of [0, 60, 180]) {
		world.to(time, 12);
		const inside = bodies().filter((b) => !b.hidden && walls.blocks(b.x, b.z, 0.3));
		expect(inside.map((b) => b.id)).toEqual([]);
	}
	expect(parked.filter((p) => walls.blocks(p.x, p.z, 0.5))).toEqual([]);
});

test('everybody keeps to the right of the middle of the street', () => {
	let seen = 0;
	const bad: string[] = [];
	for (const lane of plan.net.lanes) {
		const edge = plan.net.graph.edges.find((e) => e.id === lane.edge)!;
		if (edge.oneway || edge.width < 5) continue;
		const [a, b] = lane.line.slice(Math.floor(lane.line.length / 2) - 1) as [number, number][];
		if (!a || !b || Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) < 0.01) continue;
		const [x, z] = [(a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2];
		let best = { d: 99, side: 0 };
		edge.line.forEach((q, i) => {
			const p = edge.line[i - 1];
			if (!p) return;
			const [ex, ez] = [q[0] - p[0], q[1] - p[1]];
			const n = ex * ex + ez * ez || 1;
			const t = Math.min(Math.max(((x - p[0]) * ex + (z - p[1]) * ez) / n, 0), 1);
			const [ox, oz] = [x - p[0] - ex * t, z - p[1] - ez * t];
			const d = Math.hypot(ox, oz);
			// Right of the way forward is (-dz, dx) with z to the south.
			if (d < best.d) best = { d, side: ox * -(b[1]! - a[1]!) + oz * (b[0]! - a[0]!) };
		});
		seen++;
		if (best.side < 0 && best.d > 0.6) bad.push(`${lane.name} ${lane.id}`);
	}
	expect(seen).toBeGreaterThan(200);
	expect(bad).toEqual([]);
});

test.each([3, 6, 8, 12, 22])(
	'at %i o clock no two vehicles touch, nobody runs a red light or speeds',
	(hour) => {
		const found: string[] = [];
		world.to(0, hour);
		const before = world.cars.ran;
		let most = 0;
		for (let t = 0; t < 240; t++) {
			world.to(t, hour);
			const { now } = world;
			for (const pair of touching(bodies())) found.push(`second ${t}: ${pair}`);
			for (let i = 0; i < VEHICLES; i++) {
				const path = now.path[i]!;
				if (path === -1) continue;
				const limit = path < plan.lanes ? plan.net.lanes[path]!.limit : 50 / 3.6;
				most = Math.max(most, now.v[i]!);
				if (now.s[i]! > 40 && now.v[i]! > limit + 0.6) found.push(`${i} too fast`);
			}
		}
		if (world.cars.ran > before) found.push('somebody crossed a line without leave');
		expect(most * 3.6).toBeGreaterThan(35);
		expect(most * 3.6).toBeLessThanOrEqual(50.5);
		expect(found).toEqual([]);
	}
);

test('at a red light the first car stands behind its line', () => {
	let waits = 0;
	for (let t = 0; t < 200; t += 7) {
		world.to(t, 8);
		const { now } = world;
		for (const lane of plan.net.lanes) {
			const i = now.first[lane.id]!;
			if (i === -1 || now.granted[i] || plan.signals.ofLane(lane.id, t) !== RED) continue;
			const over = now.s[i]! - plan.stop[lane.id]!;
			if (now.v[i]! > 0.1 || over < -6) continue;
			waits++;
			expect(over).toBeLessThan(0.6);
		}
	}
	expect(waits).toBeGreaterThan(100);
});

test('the same second shows the same traffic, whichever way one gets there', () => {
	const shot = (w: World, time: number, hour: number) => {
		w.to(time, hour);
		const out: number[] = [];
		for (let i = 0; i < VEHICLES; i++) {
			if (w.now.path[i] === -1) continue;
			carPose(w, i, w.kinds[i]!, pose);
			out.push(pose.x, pose.y, pose.z, pose.fx);
		}
		return out;
	};
	const other = new World(plan);
	const straight = shot(other, 90.35, 17);
	shot(world, 200, 17);
	shot(world, 3, 6);
	expect(shot(world, 90.35, 17)).toEqual(straight);
	expect(straight.length).toBeGreaterThan(800);
	// Something moved in a second.
	expect(shot(world, 91.35, 17)).not.toEqual(straight);
});

test('the streets are as full as the hour', () => {
	const count = (hour: number) => {
		world.to(30, hour);
		return world.now.path.filter((p) => p !== -1).length;
	};
	expect(count(3)).toBeGreaterThan(30);
	expect(count(12)).toBeGreaterThan(count(3) * 5);
	expect(count(8)).toBeGreaterThan(400);
	expect(density(8)).toBeGreaterThan(density(23));
});

test('wheels stand on the ground', () => {
	world.to(47, 12);
	const all = bodies().filter((b) => !b.hidden);
	expect(all.length).toBeGreaterThan(300);
	for (const b of all) {
		const up = b.y - (height(b.x, b.z) - 0.1);
		expect(up).toBeLessThan(0.45);
		expect(-up).toBeLessThan(0.45 + deep(b.id));
	}
	for (const p of parked) expect(Math.abs(p.y - (height(p.x, p.z) - 0.1))).toBeLessThan(0.45);
});

test('parked cars fill the side streets and leave the lanes free', () => {
	expect(parked.length).toBeGreaterThan(1000);
	const still = parked.map((p, i): Body => {
		const { length: l, width: w } = SIZE[p.kind];
		return { ...p, id: `parked ${i}`, l, w, hidden: false };
	});
	expect(touching(still)).toEqual([]);
	const found: string[] = [];
	for (let t = 0; t < 240; t += 6) {
		world.to(t, 8);
		found.push(...touching([...still, ...bodies()]));
	}
	expect(found).toEqual([]);
});

test('the contact wire hangs over every track and its masts stand off the road', () => {
	const { wires, masts } = layWires(plan, allTracks(readStreets(baked)), height, walls);
	const total = wires.reduce((n, w) => n + lengthOf(w.map(([x, , z]) => [x, z])), 0);
	expect(total).toBeGreaterThan(10000);
	expect(masts.length).toBeGreaterThan(50);
	for (const [x, , z] of masts) {
		expect(walls.blocks(x, z, 0.2)).toBe(false);
		// Nor through the roof of a parked car.
		for (const p of parked) {
			const [dx, dz] = [x - p.x, z - p.z];
			const { length, width } = SIZE[p.kind];
			const inside =
				Math.abs(dx * p.fx + dz * p.fz) < length / 2 && Math.abs(dx * p.fz - dz * p.fx) < width / 2;
			if (inside) throw new Error(`a mast stands in a car at ${x.toFixed(0)}, ${z.toFixed(0)}`);
		}
	}
	for (const line of wires)
		for (const [x, y, z] of line) expect(y - height(x, z)).toBeGreaterThan(4.7);
});

test('light and shade on the road can be seen from above', () => {
	// Both are quads the shader lays flat with their back up; one-sided they were never drawn.
	const [shade, beam] = new Shine(1).object.children as Mesh[];
	for (const flat of [shade!, beam!])
		expect((flat.material as ShaderMaterial).side).toBe(DoubleSide);
});

test('a step costs little', () => {
	world.to(0, 8);
	const start = performance.now();
	world.to(100, 8);
	// Five steps a second: at sixty pictures a second that is one step in twelve pictures.
	expect((performance.now() - start) / (100 / STEP)).toBeLessThan(2);
});
