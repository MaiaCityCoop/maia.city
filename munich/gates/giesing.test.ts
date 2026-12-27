// The south of the city beyond the old edge: the viaduct at Candidplatz stands clear of the streets
// below it, the pitch of the stadium is level, and no street of Giesing lies in the river.
import { expect, test } from 'bun:test';
import { Matrix4, type Mesh, PerspectiveCamera } from 'three';
import { kindsAt } from '../bake/lies';
import { overlaps } from '../bake/clip';
import { inBox, type Pt } from '../city/geo';
import { viaduct } from '../engine/giesing/form';
import {
	APART,
	at,
	CLEAR,
	COLUMNS,
	DEEP,
	HALF,
	LINE,
	LONG,
	level,
	MOUTH,
	RAMP,
	THICK
} from '../engine/giesing/plan';
import { railsOn, STADIUM } from '../engine/giesing/rails';
import { drawn } from '../engine/ground/facets';
import { kindOf, KINDS } from '../engine/ground/kinds';
import { Clay } from '../engine/landmarks/kit/clay';
import { buildStreets } from '../engine/guest/streets';
import { tramsOf } from '../engine/riverside';
import type { Frame } from '../engine/part';
import type { Baked, Kit } from '../engine/parts';
import { toCity } from '../engine/stadium/plan/frame';
import { poseOf, VANS, watched } from '../engine/stadium/plan/guard';
import { atStadium, stadiumLand } from '../engine/stadium/seam';
import { buildPlan } from '../engine/traffic/network/plan';
import { even } from '../engine/traffic/network/line';
import { inGiesing, readStreets } from '../engine/traffic/network/streets';
import { allTracks } from '../engine/traffic/network/tracks';
import { placesToPark } from '../engine/traffic/parked';
import { layWires } from '../engine/traffic/wires';
import { Walls } from '../city/outlines';
import { asset, ground, outlines } from './read';

const land = ground();
const kind = kindsAt(asset('ground').arrays);
const surface = (x: number, z: number) => KINDS[kind(x, z)]?.surface;

test('the ramp begins on the street and the road climbs no steeper than seven in a hundred', () => {
	expect(Math.abs(level(land, 0) - land(...at(0, 0)))).toBeLessThan(0.05);
	for (let s = 0; s < LONG; s += 2)
		expect(Math.abs(level(land, s + 2) - level(land, s)) / 2, `${s} m`).toBeLessThan(0.075);
});

test('trucks pass below it wherever it stands on columns', () => {
	for (const { s } of LINE) {
		// Close to the bank the ground rises to meet the road, and no street runs there.
		if (s < RAMP + 16 || s > LONG - MOUTH.deep - 24) continue;
		for (let v = -HALF; v <= HALF; v += HALF / 4) {
			const [x, z] = at(s, v);
			if (surface(x, z) !== 'asphalt') continue;
			expect(level(land, s) - DEEP - land(x, z), `${s} m, ${v}`).toBeGreaterThan(CLEAR);
		}
	}
});

test('no column stands on a road and no ramp lies across one', () => {
	const wrong: string[] = [];
	for (const s of COLUMNS)
		for (const v of [-APART, APART])
			for (const [ds, dv] of [
				[0, 0],
				[THICK, 0],
				[-THICK, 0],
				[0, THICK],
				[0, -THICK]
			] as const) {
				const [x, z] = at(s + ds, v + dv);
				if (['asphalt', 'water'].includes(surface(x, z) ?? ''))
					wrong.push(`${s} ${v}: ${kind(x, z)}`);
			}
	expect(wrong).toEqual([]);
});

test('no house stands in its way', () => {
	const hit = outlines().list.filter(({ ring }) =>
		ring.some(([x, z]) =>
			LINE.some((p) => {
				const [dx, dz] = [x - p.x, z - p.z];
				return Math.abs(dx * p.ux + dz * p.uz) < 2 && Math.abs(dz * p.ux - dx * p.uz) < HALF;
			})
		)
	);
	expect(hit.map((o) => o.ring[0])).toEqual([]);
});

test('its mesh is small enough for a phone', () => {
	const clay = new Clay(1);
	viaduct(clay, land);
	expect(clay.triangles).toBeGreaterThan(2000);
	expect(clay.triangles).toBeLessThan(16_000);
});

/** Corners and middle of the stadium's pitch, from the map. */
const PITCH: readonly Pt[] = [
	[-116.7, 2888.2],
	[-16.6, 2919.5],
	[-36.7, 2984],
	[-136.8, 2952.7],
	[-76.7, 2936.1]
];
test('the pitch of the stadium in Giesing lies level on the high bank', () => {
	const high = PITCH.map(([x, z]) => land(x, z));
	expect(Math.max(...high) - Math.min(...high)).toBeLessThan(1);
	expect(Math.min(...high)).toBeGreaterThan(11);
	// And the valley with the river lies some fifteen metres lower.
	expect(land(-420, 2900)).toBeLessThan(0);
});

test('the rails around the stadium lie on the ground as it is drawn, and cost little', () => {
	const [baked, tracks] = [asset('ground'), tramsOf(asset('streets'))];
	const began = performance.now();
	const rails = railsOn(tracks, baked.arrays, land);
	expect(performance.now() - began, 'milliseconds').toBeLessThan(600);
	expect(rails.index!.count / 3).toBeGreaterThan(4000);
	expect(rails.index!.count / 3).toBeLessThan(16_000);
	const [x, z] = STADIUM;
	const box = { minX: x - 150, minZ: z - 150, maxX: x + 150, maxZ: z + 260 };
	const height = drawn(baked.arrays, land, (cell) => overlaps(cell, box));
	const at = rails.attributes.position!;
	let near = 0;
	for (let i = 0; i < at.count; i += 5) {
		if (!inBox(at.getX(i), at.getZ(i), box)) continue;
		near++;
		const over = at.getY(i) - height(at.getX(i), at.getZ(i));
		expect(over).toBeGreaterThan(0.005);
		expect(over).toBeLessThan(0.03);
		expect(surface(at.getX(i), at.getZ(i))).not.toBe('water');
	}
	expect(near).toBeGreaterThan(300);
});

test('cars stand at the kerbs of Giesing, on streets, out of walls and off the stadium', () => {
	const walls = new Walls(outlines().list);
	const blocked = (x: number, z: number, r: number) => walls.blocks(x, z, r);
	const names = ['streets', 'props', 'lines'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	const all = placesToPark(buildPlan(baked, land, blocked), land, blocked);
	const here = all.filter(({ x, z }) => inGiesing([x, z]));
	expect(here.length).toBeWithin(120, 900);
	expect(here.filter(({ x, z }) => blocked(x, z, 0.9))).toEqual([]);
	expect(here.filter(({ x, z }) => atStadium(x, z, 5))).toEqual([]);
	// The map's kerbs are good to a hand's breadth: hardly one stands with its middle off the road.
	const off = here.filter(({ x, z }) => surface(x, z) !== 'asphalt');
	expect(off.length / here.length).toBeLessThan(0.06);
}, 60_000);

/** Share of the open ground in a box of the stadium's own metres that is slabs and nothing else. */
function slabs(x0: number, x1: number, z0: number, z1: number): number {
	let [bare, open] = [0, 0];
	for (let x = x0; x < x1; x += 3)
		for (let z = z0; z < z1; z += 3) {
			const p = toCity(x, z);
			if (houses.roof(...p) !== null) continue;
			open++;
			if (KINDS[kind(...p)]?.name === 'pavement') bare++;
		}
	return bare / open;
}
const houses = new Walls(outlines().list);
test('the plots round the stadium are gardens and yards, not one grey slab', () => {
	expect(slabs(-60, 80, 72, 240)).toBeLessThan(0.4);
	expect(slabs(110, 300, -120, 240)).toBeLessThan(0.4);
	expect(slabs(-40, 80, -300, -120)).toBeLessThan(0.4);
});

test('the trams in Giesing have their wire, and no mast stands on the road or in the stadium', () => {
	const names = ['streets', 'props', 'lines'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	const blocked = (x: number, z: number, r: number) => houses.blocks(x, z, r);
	const tracks = allTracks(readStreets(baked));
	const { wires, masts } = layWires(buildPlan(baked, land, blocked), tracks, land, houses);
	const rail = tracks.flat().filter((p) => inGiesing(p));
	expect(rail.length).toBeGreaterThan(20);
	const hung = wires.flat().filter(([x, , z]) => inGiesing([x, z]));
	const bare = rail.filter(([x, z]) => !hung.some((w) => Math.hypot(w[0] - x, w[2] - z) < 9));
	expect(bare.length / rail.length).toBeLessThan(0.05);
	// No wire crosses the city from the centre to here.
	for (const w of wires)
		for (let i = 1; i < w.length; i++)
			expect(Math.hypot(w[i]![0] - w[i - 1]![0], w[i]![2] - w[i - 1]![2])).toBeLessThan(60);
	const here = masts.filter(([x, , z]) => inGiesing([x, z]));
	expect(here.length).toBeGreaterThan(20);
	expect(here.filter(([x, , z]) => atStadium(x, z))).toEqual([]);
	const road = here.filter(
		([x, , z]) => surface(x, z) === 'asphalt' && kind(x, z) === kindOf('road')
	);
	expect(road.length / here.length).toBeLessThan(0.1);
}, 60_000);

test('the vans of the police stand at the kerb during the derby only, clear of the rails', () => {
	const rails = tramsOf(asset('streets'));
	for (const van of VANS) {
		const p = poseOf(van);
		for (const k of [-2.7, 0, 2.7])
			for (const side of [-0.95, 0.95]) {
				const [x, z] = [p.x + p.fx * k + p.fz * side, p.z + p.fz * k - p.fx * side];
				expect(surface(x, z), `${van.x} ${van.z}`).toBe('asphalt');
				expect(Math.abs(stadiumLand(land)(x, z) - p.y)).toBeLessThan(0.12);
			}
		const near = rails.flatMap((r) => even(r, 1)).map(([x, z]) => Math.hypot(x - p.x, z - p.z));
		expect(Math.min(...near)).toBeGreaterThan(3.2);
	}
	expect(watched(11, 0)).toBe(false);
	expect(watched(14, 900)).toBe(true);
});

test('the city itself draws those vans, in the streets it is built with', () => {
	const names = ['ground', 'streets', 'props', 'lines', 'buildings'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	const streets = buildStreets({ baked, height: land, walls: houses } as unknown as Kit);
	const fleet = streets.object.children[0] as Mesh & {
		getMatrixAt(i: number, m: Matrix4): Matrix4;
		getVisibleAt(i: number): boolean;
		instanceCount: number;
	};
	const camera = new PerspectiveCamera(60, 1.8, 0.1, 9000);
	const first = poseOf(VANS[0]!);
	camera.position.set(first.x + 30, first.y + 8, first.z);
	camera.updateMatrixWorld();
	const standing = (hour: number, time: number): number => {
		const air = { hour, night: 0, rain: 0, fog: 0, cover: 0 };
		const frame = { air, camera, time, sun: { altitude: 40 }, above: 8, dt: 0, quality: 'high' };
		streets.update(frame as unknown as Frame);
		const m = new Matrix4();
		const { x, z } = first;
		let many = 0;
		for (let i = 0; i < fleet.instanceCount; i++)
			if (fleet.getVisibleAt(i) && fleet.getMatrixAt(i, m))
				many += Number(Math.hypot(m.elements[12]! - x, m.elements[14]! - z) < 0.1);
		return many;
	};
	expect(standing(13.5, 300)).toBe(1);
	expect(standing(11, 0)).toBe(0);
	streets.dispose?.();
}, 90_000);
