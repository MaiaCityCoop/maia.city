// The gateways into the yards as they are drawn: the walls are open where the plan leads through,
// nothing stands in the way, and doors and shops of a front lie on the pavement before them.
import { expect, test } from 'bun:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Texture, Vector3 } from 'three';
import { settled } from '../engine/facades/blocks';
import { bodies } from '../engine/facades/bodies';
import { openingsOf, pavementAt, pieceAt, taken } from '../engine/facades/foot';
import { CELL } from '../engine/facades/goods/atlas';
import { NAMES, YARDS } from '../engine/facades/goods/names';
import { type Baked, readHouses } from '../engine/facades/houses';
import { frontsOf } from '../engine/facades/layout';
import { facesMaterial } from '../engine/facades/material';
import { holesOf } from '../engine/facades/rhythm';
import { shopsOf } from '../engine/facades/shops';
import { Soup } from '../engine/facades/soup';
import { drawn } from '../engine/ground/facets';
import { LIFT } from '../engine/yards/court/floor';
import { Axes } from '../engine/yards/gate/frame';
import { bikesIn, furnish } from '../engine/yards/gate/furniture';
import { rimOf } from '../engine/yards/gate/opening';
import { pipeRun } from '../engine/yards/gate/overhead';
import { shell } from '../engine/yards/gate/shell';
import { wings } from '../engine/yards/gate/wings';
import { ceilingAt, floorAt, onWay, placeIn, type WayIn, waysIn } from '../engine/yards/plan';
import { asset, ground } from './read';

const MINUTES = 120_000;
const height = ground();
const { arrays } = asset('buildings');
const map = asset('ground').arrays;
const houses = settled(readHouses(arrays), arrays, height, map);
const by = new Map(houses.map((h) => [h.i, h]));
const ways = waysIn(arrays, height);
const some = ways.filter((_, i) => i % 12 === 0);
const name = (w: WayIn) => `way ${w.id} ${w.kind} at ${w.from.map(Math.round).join(' ')}`;

/** Corners of what is drawn for one way, as metres in, metres right and metres over the floor. */
function corners(way: WayIn, draw: (soup: Soup) => void): [number, number, number][] {
	const soup = new Soup();
	draw(soup);
	const at = soup.geometry().getAttribute('position');
	return Array.from({ length: at.count }, (_, i) => {
		const [t, s] = onWay(way, at.getX(i), at.getZ(i));
		return [t, s, at.getY(i) - floorAt(way, t)];
	});
}

test(
	'doors, shops and windows of the ground floor stand on the pavement, not in it',
	() => {
		let [fronts, sunk] = [0, 0];
		const off: string[] = [];
		for (const h of houses) {
			if (h.bottom > 0.5) continue;
			for (const f of frontsOf(h)) {
				if (f.facing !== 'street' && f.facing !== 'shops') continue;
				let u = 0;
				for (const s of f.stretches) {
					u += s.length;
					if (s.length < 5) continue;
					fronts++;
					const at = u - s.length / 2;
					if (pavementAt(h, f.stretches, at) - pieceAt(f.foot, at).lift > 0.35) sunk++;
				}
				for (const { from, to, lift } of shopsOf(h, f)) {
					const step = pavementAt(h, f.stretches, (from + to) / 2) - lift;
					if (Math.abs(step) > 0.4) off.push(`shop of house ${h.i}: ${step.toFixed(2)} m`);
				}
			}
		}
		expect(fronts).toBeGreaterThan(20_000);
		expect(sunk / fronts).toBeLessThan(0.01);
		expect(off).toEqual([]);
	},
	MINUTES
);

test(
	'no shop, window or door takes the place of a gateway',
	() => {
		const wrong: string[] = [];
		for (const way of ways)
			for (const i of way.houses) {
				const h = by.get(i)!;
				for (const f of frontsOf(h))
					for (const o of openingsOf(h, f.stretches)) {
						if (f.facing === 'joined') continue;
						const [from, to] = [o.from + 0.05, o.to - 0.05];
						if (f.foot.some((p) => p.role !== 'bare' && p.from < to && p.to > from))
							wrong.push(`${name(o.way)}: a piece with doors or windows`);
						if (shopsOf(h, f).some((s) => s.from < to && s.to > from))
							wrong.push(`${name(o.way)}: a shop`);
						const crown = ceilingAt(o.way, 0) - h.base - h.bottom;
						const top =
							f.foot.find((p) => p.role === 'bare' && p.from < to && p.to > from)?.top ?? 0;
						for (const w of holesOf(f.grid))
							if (w.u - w.hx < to && w.u + w.hx > from && w.y - w.hy < crown && w.y - w.hy >= top)
								wrong.push(`${name(o.way)}: a window`);
					}
			}
		expect([...new Set(wrong)]).toEqual([]);
	},
	MINUTES
);

test(
	'one looks through every gateway: neither wall nor frame crosses it',
	() => {
		const shut: string[] = [];
		for (const way of some) {
			const own = way.houses.map((i) => by.get(i)!);
			const soup = new Soup();
			shell(soup, way, (i) => by.get(i));
			const piles = [...bodies(own, arrays as unknown as Baked).values(), soup];
			const material = new MeshBasicMaterial({ side: DoubleSide });
			const meshes = piles.map((p) => new Mesh(p.geometry(), material));
			for (const s of [-way.wide / 2 + 0.25, 0, way.wide / 2 - 0.25])
				for (const y of [0.4, 1.7]) {
					const [a, b] = [-0.6, way.length + 0.6].map((t) => {
						const [x, z] = placeIn(way, t, s);
						return new Vector3(x, floorAt(way, t) + y, z);
					}) as [Vector3, Vector3];
					const far = a.distanceTo(b);
					const ray = new Raycaster(a, b.sub(a).normalize(), 0, far);
					if (ray.intersectObjects(meshes).length) shut.push(`${name(way)}: ${s.toFixed(1)} ${y}`);
				}
			for (const m of meshes) m.geometry.dispose();
		}
		expect(shut).toEqual([]);
	},
	MINUTES
);

test('open wings lie along the walls, and nobody bumps into what leans there', () => {
	for (const way of some) {
		const high = 2;
		const leaf = corners(way, (soup) => wings(soup, way, 1));
		for (const [, s] of leaf) expect(Math.abs(s)).toBeGreaterThan(way.wide / 2 - 0.2);
		const things = corners(way, (soup) => furnish(soup, way, (i) => by.get(i)));
		const near = things.filter(([, s, y]) => y < high && Math.abs(s) < 0.45);
		expect(near.length, name(way)).toBe(0);
	}
});

test(
	'bicycles stand on the floor of a gateway, neither in it nor over it',
	() => {
		const wrong: string[] = [];
		let wheels = 0;
		const down = new Vector3(0, -1, 0);
		const material = new MeshBasicMaterial({ side: DoubleSide });
		for (const way of ways) {
			const bikes = bikesIn(new Axes(way, (i) => by.get(i)));
			if (!bikes.length) continue;
			const soup = new Soup();
			shell(soup, way, (i) => by.get(i));
			const floor = new Mesh(soup.geometry(), material);
			const things = corners(way, (it) => furnish(it, way, (i) => by.get(i)));
			for (const [i, at] of bikes.entries())
				for (const t of [at, at + 1.04]) {
					const s = way.wide / 2 - 0.27 - i * 0.1;
					const [x, z] = placeIn(way, t, s);
					const y = floorAt(way, t);
					const hit = new Raycaster(new Vector3(x, y + 1, z), down).intersectObject(floor)[0];
					const wheel = things.filter(([a, b]) => Math.abs(a - t) < 0.1 && Math.abs(b - s) < 0.045);
					const gap = Math.min(...wheel.map(([, , v]) => v)) + y - (hit?.point.y ?? NaN);
					wheels++;
					if (!(Math.abs(gap) < 0.015)) wrong.push(`${name(way)}: ${(gap * 100).toFixed(1)} cm`);
				}
			floor.geometry.dispose();
		}
		expect(wheels).toBeGreaterThan(500);
		expect(wrong).toEqual([]);
	},
	MINUTES
);

test('a shut gate fills its opening from side to side', () => {
	for (const way of some) {
		const across = corners(way, (soup) => wings(soup, way, 0)).map(([, s]) => s);
		expect(Math.min(...across)).toBeLessThan(-way.wide / 2 + 0.08);
		expect(Math.max(...across)).toBeGreaterThan(way.wide / 2 - 0.08);
	}
});

test('neither rain nor snow reaches the middle of a gateway', () => {
	const value = new Texture();
	const [uHour, uBloom] = [{ value: 12 }, { value: 1 }];
	const material = facesMaterial({ uGrain: { value }, uSigns: { value }, uHour, uBloom });
	const { vertexShader, fragmentShader } = ShaderLib.standard!;
	const shader = { vertexShader, fragmentShader, uniforms: {} };
	material.onBeforeCompile(shader as never, null as never);
	expect(shader.fragmentShader).toContain('cityLying *= 1.0 - fCover;');
	expect(shader.fragmentShader).toContain('uWet * (1.0 - cityLying) * (1.0 - fCover);');
});

test('the trades in the yards have letters of their own', () => {
	// The names stand in cells over the first strip of goods, which begins at 832.
	expect(Math.ceil((NAMES.length + YARDS.length) / CELL.columns) * CELL.high).toBeLessThanOrEqual(
		832
	);
});

test('all gateways of the city are light enough to be drawn at once', () => {
	const soup = new Soup();
	for (const way of ways) shell(soup, way, (i) => by.get(i));
	expect(soup.triangles / ways.length).toBeLessThan(140);
	const near = new Soup();
	for (const way of some) furnish(near, way, (i) => by.get(i));
	expect(near.triangles / some.length).toBeLessThan(1500);
});

/** The highest face of one gateway under a point a man's height over its floor. */
function under(mesh: Mesh, way: WayIn, t: number, s: number): number {
	const [x, z] = placeIn(way, t, s);
	const from = new Vector3(x, floorAt(way, t) + 1.5, z);
	const [hit] = new Raycaster(from, new Vector3(0, -1, 0), 0, 3).intersectObject(mesh);
	return hit ? hit.point.y - height(x, z) : -Infinity;
}

test(
	'the floor of a gateway covers the ground, and a stone across the mouth ends it before the yard',
	() => {
		const torn: string[] = [];
		for (const way of some) {
			const soup = new Soup();
			shell(soup, way, (i) => by.get(i));
			const mesh = new Mesh(soup.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
			const axes = new Axes(way, (i) => by.get(i));
			for (const s of [-0.42, 0, 0.42].map((k) => k * way.wide)) {
				const [near, far] = [axes.end(0, s), axes.end(1, s)];
				for (let t = near + 0.1; t < far + 0.26; t += 0.45) {
					const up = under(mesh, way, t, s);
					// The yard's own floor lies 2.5 cm high and reaches half a metre into the mouth.
					const least = t > far - 0.5 ? LIFT + 0.004 : 0.01;
					if (up < least || up > 0.3) torn.push(`${name(way)}: ${up.toFixed(3)} m, ${t} m in`);
				}
			}
			mesh.geometry.dispose();
		}
		expect(torn).toEqual([]);
	},
	MINUTES
);

test(
	'the ground as it is drawn comes up through the floor of no gateway',
	() => {
		const cell = (x: number, z: number) => `${Math.floor(x / 128)},${Math.floor(z / 128)}`;
		const cells = new Set(ways.flatMap((w) => [cell(...w.from), cell(...w.to)]));
		const seen = drawn(map, height, (b) => cells.has(cell(b.minX + 1, b.minZ + 1)));
		const pierced: string[] = [];
		for (const way of ways) {
			const low = (t: number, s: number) => {
				const [x, z] = placeIn(way, t, s);
				return seen(x, z) - height(x, z);
			};
			const spots: [number, number][] = [];
			const axes = new Axes(way, (i) => by.get(i));
			for (const s of [-0.44, 0, 0.44].map((k) => k * way.wide))
				for (let t = axes.end(0, s) + 0.1; t < axes.end(1, s); t += 0.5) spots.push([t, s]);
			// Where the drawn ground keeps to the land the test before this one has looked already.
			const high = spots.filter(([t, s]) => low(t, s) > 0.015);
			if (!high.length) continue;
			const soup = new Soup();
			shell(soup, way, (i) => by.get(i));
			const mesh = new Mesh(soup.geometry(), new MeshBasicMaterial({ side: DoubleSide }));
			const out = high.filter(([t, s]) => under(mesh, way, t, s) < low(t, s) + 0.002);
			if (out.length) pierced.push(`${name(way)}: ${out.length} of ${spots.length}`);
			mesh.geometry.dispose();
		}
		expect(pierced).toEqual([]);
	},
	MINUTES
);

test('the pipe comes down on the wall of the passage, not in its opening', () => {
	const free: string[] = [];
	for (const way of ways) {
		const axes = new Axes(way, (i) => by.get(i));
		const [from, to] = pipeRun(axes);
		if (to - from < 1.5) continue;
		if (to > axes.end(1, -way.wide / 2) - 0.3) free.push(name(way));
	}
	expect(free).toEqual([]);
});

test(
	'no light shines through the wall round a gateway: its pieces share their corners',
	() => {
		const seams: string[] = [];
		for (const i of new Set(some.flatMap((w) => w.houses))) {
			const h = by.get(i)!;
			const soup = [...bodies([h], arrays as unknown as Baked).values()][0]!;
			const g = soup.geometry();
			const [at, n] = [g.getAttribute('position'), g.getAttribute('normal')];
			const spot = (k: number) => new Vector3().fromBufferAttribute(at, k);
			const upright = Array.from({ length: at.count }, (_, k) => k).filter(
				(k) => Math.abs(n.getY(k)) < 0.01 && at.getY(k) > h.base + h.bottom + 2
			);
			// Four corners in a row are one piece of wall.
			for (let q = 0; q < at.count; q += 4)
				for (let e = 0; e < 4; e++) {
					const [a, b] = [spot(q + e), spot(q + ((e + 1) % 4))];
					if (Math.abs(n.getY(q)) > 0.01 || a.y < h.base + h.bottom + 2) continue;
					const way = b.clone().sub(a);
					const long = way.length();
					if (Math.abs(way.y) > 0.01 || long < 0.05) continue;
					// At the eaves the gable begins, which is laid down with the roof.
					if (a.y > h.base + h.eaves - 0.05) continue;
					way.divideScalar(long);
					for (const k of upright) {
						if (n.getX(k) * n.getX(q) + n.getZ(k) * n.getZ(q) < 0.99) continue;
						const off = spot(k).sub(a);
						const on = off.dot(way);
						if (on > 0.02 && on < long - 0.02 && off.addScaledVector(way, -on).length() < 0.002)
							seams.push(`house ${i} at ${spot(k).toArray().map(Math.round).join(' ')}`);
					}
				}
			g.dispose();
		}
		expect([...new Set(seams)]).toEqual([]);
	},
	MINUTES
);

test('plinth and courses run on past a gateway, and no window goes that has room over it', () => {
	const wrong: string[] = [];
	for (const i of new Set(ways.flatMap((w) => w.houses))) {
		const h = by.get(i)!;
		for (const f of frontsOf(h)) {
			if (f.facing === 'joined') continue;
			const holes = openingsOf(h, f.stretches);
			f.foot.forEach((p, k) => {
				if (p.role !== 'bare') return;
				const beside = [f.foot[k - 1], f.foot[k + 1]].filter((it) => it && it.role !== 'bare');
				if (beside.length && !beside.some((it) => it!.lift === p.lift))
					wrong.push(`house ${i}: a step in the plinth`);
				const crowns = holes
					.filter((o) => o.from < p.to && o.to > p.from)
					.map(({ way, at }) => {
						const end = at > way.length / 2 ? 1 : 0;
						return ceilingAt(way, 0) + rimOf(h.style, way, end) - h.base - h.bottom;
					});
				for (const w of holesOf(f.grid)) {
					const sill = w.y - w.hy;
					// The window of the stairs lies half a floor higher and goes with the rest of its floor.
					if (w.k !== 1 || w.c === f.grid.rhythm.stairs) continue;
					if (!taken([p], w.u - w.hx, w.u + w.hx, sill)) continue;
					if (Math.max(...crowns) < sill - 0.15) wrong.push(`house ${i}: a window without need`);
				}
			});
		}
	}
	expect([...new Set(wrong)]).toEqual([]);
});
