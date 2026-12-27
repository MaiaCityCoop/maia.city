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
import { LIFT } from '../engine/yards/court/floor';
import { Axes } from '../engine/yards/gate/frame';
import { furnish } from '../engine/yards/gate/furniture';
import { rimOf } from '../engine/yards/gate/opening';
import { pipeRun } from '../engine/yards/gate/overhead';
import { shell } from '../engine/yards/gate/shell';
import { wings } from '../engine/yards/gate/wings';
import { ceilingAt, floorAt, onWay, placeIn, type WayIn, waysIn } from '../engine/yards/plan';
import { asset, ground } from './read';

const MINUTES = 120_000;
const height = ground();
const { arrays } = asset('buildings');
const houses = settled(readHouses(arrays), arrays, height);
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

test('a shut gate fills its opening from side to side', () => {
	for (const way of some) {
		const across = corners(way, (soup) => wings(soup, way, 0)).map(([, s]) => s);
		expect(Math.min(...across)).toBeLessThan(-way.wide / 2 + 0.08);
		expect(Math.max(...across)).toBeGreaterThan(way.wide / 2 - 0.08);
	}
});

test('neither rain nor snow reaches the middle of a gateway', () => {
	const value = new Texture();
	const material = facesMaterial({ uGrain: { value }, uSigns: { value }, uHour: { value: 12 } });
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
			const [near, far] = [0, 1].map((end) => new Axes(way, (i) => by.get(i)).end(end as 0 | 1, 0));
			// The yard's own floor lies 2.5 cm high and reaches half a metre into the mouth.
			const least = LIFT + 0.004;
			for (let t = near! + 0.1; t < far! + 0.26; t += 0.45)
				for (const s of [-0.42, 0, 0.42]) {
					const up = under(mesh, way, t, s * way.wide);
					if (up < least || up > 0.3) torn.push(`${name(way)}: ${up.toFixed(3)} m, ${t} m in`);
				}
			mesh.geometry.dispose();
		}
		expect(torn).toEqual([]);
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
					if (w.k !== 1 || !taken(f.foot, w.u - w.hx, w.u + w.hx, sill)) continue;
					if (Math.max(...crowns) < sill - 0.15) wrong.push(`house ${i}: a window without need`);
				}
			});
		}
	}
	expect([...new Set(wrong)]).toEqual([]);
});
