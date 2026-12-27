// The gateways into the yards as they are drawn: the walls are open where the plan leads through,
// nothing stands in the way, and doors and shops of a front lie on the pavement before them.
import { expect, test } from 'bun:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, ShaderLib, Texture, Vector3 } from 'three';
import { settled } from '../engine/facades/blocks';
import { bodies } from '../engine/facades/bodies';
import { openingsOf, pavementAt, pieceAt } from '../engine/facades/foot';
import { CELL } from '../engine/facades/goods/atlas';
import { NAMES, YARDS } from '../engine/facades/goods/names';
import { type Baked, readHouses } from '../engine/facades/houses';
import { frontsOf } from '../engine/facades/layout';
import { facesMaterial } from '../engine/facades/material';
import { holesOf } from '../engine/facades/rhythm';
import { shopsOf } from '../engine/facades/shops';
import { Soup } from '../engine/facades/soup';
import { furnish } from '../engine/yards/gate/furniture';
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
