// What stands along the water against the world outside it: every bridge meets its street, no pier
// stands in somebody's way, a boat fits below, houses keep to their outlines, and all of it costs
// no more than its share of a frame.
import { expect, test } from 'bun:test';
import { type BufferGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import type { Pt } from '../city/geo';
import { type Outline, within } from '../city/outlines';
import { KERB } from '../engine/ground/kinds';
import { Clay } from '../engine/landmarks/kit/clay';
import { BRIDGES } from '../engine/riverside/bridges';
import { mould, siteOf, streetOf } from '../engine/riverside/bridges/raise';
import { bareOf, bridged, DECKS, deckOf, onMapAt } from '../engine/riverside/decks';
import { HILL } from '../engine/riverside/hill';
import { HOUSES } from '../engine/riverside/houses';
import { OUTLINE } from '../engine/riverside/houses/volksbad';
import { tramsOf } from '../engine/riverside/index';
import { BODIES, bodiesOf, replacedHere } from '../engine/riverside/replaced';
import { solidsOf } from '../engine/riverside/solids';
import { whenWet } from '../engine/riverside/wet';
import { answers } from '../engine/water/answer';
import type { WaterMeta } from '../engine/water/file';
import { Sheet } from '../engine/water/sheet';
import { answer, still } from '../engine/water/surface';
import { calm } from '../engine/water/tide';
import { Wakes } from '../engine/water/wakes';
import { asset, ground, outlines } from './read';

const land = ground();
const height = bridged(land);
const { list } = outlines();
const streets = asset<{ kinds: string[] }>('streets');
const trams = tramsOf(streets);
// Bridges ask the river how high it stands, so the real one answers here as it does in the city.
const river = asset<WaterMeta>('water');
answer(answers(new Sheet(river.meta, river.arrays, land), calm(), new Wakes()));
const sites = BRIDGES.map((bridge) => ({ bridge, site: siteOf(bridge, land) }));
const triangles = (g: BufferGeometry) => g.index!.count / 3;
const houses = new Map(
	HOUSES.map((house) => {
		const shape = (detail: 0 | 1) => {
			const clay = new Clay(detail);
			house.make(clay, land);
			return clay.geometry();
		};
		return [house.name, { near: shape(1), far: shape(0) }];
	})
);

/** Metres from a point to the nearest of some outlines; nothing when it lies in one. */
function off(bodies: readonly Pick<Outline, 'ring'>[], x: number, z: number): number {
	let best = Infinity;
	for (const { ring } of bodies) {
		if (within(ring, x, z)) return 0;
		ring.forEach(([ax, az], i) => {
			const [bx, bz] = ring[(i + 1) % ring.length]!;
			const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
			const t = Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, 0), 1);
			best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
		});
	}
	return best;
}

test('every deck of the map has its bridge', () => {
	expect(BRIDGES.map((b) => b.name).sort()).toEqual(DECKS.map((d) => d.name).sort());
});

test('every bridge meets its street within 5 cm at both ends', () => {
	for (const { bridge, site } of sites) {
		const deck = deckOf(bridge.name);
		for (const [end, way] of [
			[0, -1],
			[site.long, 1]
		] as const)
			for (const v of [-0.48, -0.25, 0, 0.25, 0.48]) {
				const [on, before] = [
					height(...onMapAt(deck, end - way * 0.01, v * deck.wide)),
					height(...onMapAt(deck, end + way * 0.01, v * deck.wide))
				];
				expect(Math.abs(on - before), `${bridge.name} at ${end.toFixed(0)}`).toBeLessThan(0.05);
			}
	}
});

test('the street drawn on a bridge lies where cars, trams and people are', () => {
	for (const { bridge, site } of sites) {
		const g = streetOf(bridge, site, trams);
		const at = g.attributes.position!;
		for (let i = 0; i < at.count; i += 7) {
			const over = at.getY(i) - height(at.getX(i), at.getZ(i));
			expect(over, bridge.name).toBeGreaterThan(-KERB - 0.02);
			expect(over, bridge.name).toBeLessThan(0.04);
		}
	}
});

test('trams have rails on every bridge the map sends them over', () => {
	const rails = (name: string) => {
		const { bridge, site } = sites.find((s) => s.bridge.name === name)!;
		return triangles(streetOf(bridge, site, trams)) - triangles(streetOf(bridge, site, []));
	};
	for (const name of ['Innere Ludwigsbrücke', 'Äußere Ludwigsbrücke', 'Maximiliansbrücke'])
		expect(rails(name), name).toBeGreaterThan(0);
	expect(rails('Kabelsteg')).toBe(0);
});

/** Every mapped street, path and track as pieces from point to point. */
function* pieces(): Generator<[Pt, Pt]> {
	const { info, points } = streets.arrays as { info: Uint16Array; points: Int32Array };
	for (let i = 0, at = 0; i < info.length; i += 5) {
		const n = info[i + 4]!;
		const p = (k: number): Pt => [points[(at + k) * 2]! / 100, points[(at + k) * 2 + 1]! / 100];
		for (let k = 1; k < n; k++) yield [p(k - 1), p(k)];
		at += n;
	}
}

test('no pier stands in a street', () => {
	const all = [...pieces()];
	const hits: string[] = [];
	for (const { bridge, site } of sites) {
		const { laid } = site;
		const [mx, mz] = onMapAt(laid.deck, site.long / 2, 0);
		for (const [a, b] of all) {
			const reach = site.long / 2 + 20 + Math.hypot(b[0] - a[0], b[1] - a[1]);
			if (Math.abs(a[0] - mx) > reach || Math.abs(a[1] - mz) > reach) continue;
			const [s0, v0, s1, v1] = [
				laid.along(...a),
				laid.across(...a),
				laid.along(...b),
				laid.across(...b)
			];
			// What runs along the bridge runs on top of it.
			if (Math.abs(v1 - v0) < Math.abs(s1 - s0) * 1.2) continue;
			for (const { from, to } of bridge.piers)
				for (let k = 0; k <= 8; k++) {
					const [s, v] = [s0 + ((s1 - s0) * k) / 8, v0 + ((v1 - v0) * k) / 8];
					if (s > from && s < to && Math.abs(v) < site.wide / 2 + 1)
						hits.push(`${bridge.name}, pier at ${from}`);
				}
		}
	}
	expect(hits).toEqual([]);
});

test('every arch clears the water, and none cuts through the street above', () => {
	const through: string[] = [];
	for (const { bridge, site } of sites) {
		const g = mould(bridge, site, 1);
		const [at, nor] = [g.attributes.position!, g.attributes.normal!];
		const middle = site.laid.level(site.long / 2, 0);
		expect(middle - site.water, bridge.name).toBeGreaterThan(1.5);
		let highest = -Infinity;
		for (let i = 0; i < at.count; i++) {
			const [s, v] = [
				site.laid.along(at.getX(i), at.getZ(i)),
				site.laid.across(at.getX(i), at.getZ(i))
			];
			// Lamps and figures stand further out than this.
			const inside = s > 1 && s < site.long - 1 && Math.abs(v) < site.wide * 0.3;
			if (!inside || nor.getY(i) > -0.7) continue;
			const top = site.laid.level(s, v);
			if (at.getY(i) > top - 0.08)
				through.push(`${bridge.name} at ${s.toFixed(0)}, ${v.toFixed(0)}`);
			highest = Math.max(highest, at.getY(i));
		}
		// Under its highest place there is room for whoever drifts by.
		if (highest > -Infinity) expect(highest - site.water, bridge.name).toBeGreaterThan(0.9);
	}
	expect(through).toEqual([]);
});

test('no roof stands out over its outline by more than a metre', () => {
	for (const [name, { near }] of houses) {
		const bodies: Pick<Outline, 'ring' | 'base'>[] = bodiesOf(name, list);
		// The plain bodies of the Volksbad leave out its lower ranges; its whole outline does not.
		if (name === 'Müllersches Volksbad') bodies.push({ ring: OUTLINE, base: bodies[0]!.base });
		const at = near.attributes.position!;
		const base = Math.min(...bodies.map((b) => b.base));
		let worst = 0;
		let where = '';
		const seen = new Set<number>();
		for (let i = 0; i < at.count; i++) {
			if (at.getY(i) < base + 3) continue;
			// Many corners share a place to within 20 cm; one of them is enough.
			const place = Math.round(at.getX(i) * 5) * 1e6 + Math.round(at.getZ(i) * 5);
			if (seen.has(place)) continue;
			seen.add(place);
			const far = off(bodies, at.getX(i), at.getZ(i));
			if (far <= worst) continue;
			worst = far;
			where = `${name} ${at.getX(i).toFixed(1)}, ${at.getY(i).toFixed(1)}, ${at.getZ(i).toFixed(1)}`;
		}
		expect(worst, where).toBeLessThan(1);
	}
});

/** Heights above the ground at the door: the map's, or published. */
const TIPS: [name: string, metres: number, within: number][] = [
	// The map's 65 metres of concrete, and a mast measured against them in a photograph.
	['Deutsches Museum', 79.5, 1.5],
	['Müllersches Volksbad', 50, 4],
	['Maximilianeum', 30, 3],
	['Chinesischer Turm', 25, 0.6]
];
test('towers are as high as they are', () => {
	for (const [name, metres, slack] of TIPS) {
		const { near } = houses.get(name)!;
		const house = HOUSES.find((h) => h.name === name)!;
		near.computeBoundingBox();
		const high = near.boundingBox!.max.y - land(...(house.at as Pt));
		expect(Math.abs(high - metres), `${name} is ${high.toFixed(1)}`).toBeLessThan(slack);
	}
});

/** The highest corner of a model over one plain body, and how far apart its corners are there. */
function over(name: string, [x, z]: Pt, reach: number, from: number, to: number) {
	const at = houses.get(name)!.near.attributes.position!;
	const all = { n: 0, top: -Infinity, wide: 0 };
	for (let i = 0; i < at.count; i++) {
		const [dx, y, dz] = [at.getX(i) - x, at.getY(i), at.getZ(i) - z];
		if (Math.hypot(dx, dz) > reach || y < from || y > to) continue;
		all.n++;
		all.top = Math.max(all.top, y);
		all.wide = Math.max(all.wide, Math.hypot(dx, dz) * 2);
	}
	return all;
}

test('the museum tower goes up square to its flat top, as broad as the map has it', () => {
	const base = land(587, 834.7);
	// From corner to corner the map's 11.5 by 12.3 metres.
	const crown = over('Deutsches Museum', [484.6, 850.8], 12, base + 64, base + 65.4);
	expect(Math.abs(crown.wide - 16.8)).toBeLessThan(1);
});

/** Metres over the museum's ground, from a photograph whose place six corners of the map give. */
const SEEN: [what: string, x: number, z: number, reach: number, top: number][] = [
	['western observatory', -51.4, 8.5, 5.9, 38.5],
	['hood over the Ehrensaal', 0, 0, 6.4, 53],
	// A ridge has corners only where it ends.
	['ridge of the southern range', 39.4, 83.6, 1, 31.5]
];
test('the museum rises over the river as high as a photograph shows it', () => {
	const base = land(587, 834.7);
	const turn = Math.atan2(0.797, 0.604);
	for (const [what, x, z, reach, top] of SEEN) {
		const at: Pt = [
			587 + x * Math.cos(turn) - z * Math.sin(turn),
			834.7 + x * Math.sin(turn) + z * Math.cos(turn)
		];
		const high = over('Deutsches Museum', at, reach, base + 5, base + 60).top - base;
		expect(Math.abs(high - top), `${what} is ${high.toFixed(1)}`).toBeLessThan(2);
	}
});

test('the glass entrance and the gatehouse stand where they were plain boxes', () => {
	const base = land(587, 834.7);
	const glass = over('Deutsches Museum', [407.5, 898.4], 8, base + 5, base + 30);
	// Its river side only, for the tower's corner is a step away from its middle.
	const gate = over('Deutsches Museum', [476.6, 840.6], 5, base + 5, base + 30);
	expect(Math.abs(glass.top - base - 12)).toBeLessThan(1.6);
	// The map's 15.4 metres are its barrel roof with half of the rider on it.
	expect(gate.top - base).toBeGreaterThan(13.4);
	expect(gate.top - base).toBeLessThan(18.2);
});

test('the houses find the plain bodies they stand in for', () => {
	for (const [name, bodies] of Object.entries(BODIES))
		expect(bodiesOf(name, list).length, name).toBe(bodies.length);
	expect(replacedHere(list).size).toBe(Object.values(BODIES).flat().length);
});

test('the Monopteros stands on its hill, and one can walk up to it', () => {
	const [x, z] = HILL.at;
	expect(height(x, z) - land(x, z)).toBeCloseTo(HILL.high, 1);
	expect(bareOf(height)).toBe(land);
	for (let r = 0; r < 60; r += 1)
		for (let a = 0; a < 6.28; a += 0.4) {
			const at = (q: number) => height(x + Math.cos(a) * q, z + Math.sin(a) * q);
			expect(Math.abs(at(r + 1) - at(r))).toBeLessThan(0.75);
		}
});

test('the riverside keeps to its share of the frame', () => {
	let [near, far] = [0, 0];
	for (const { bridge, site } of sites) {
		near = Math.max(near, triangles(mould(bridge, site, 1)));
		far += triangles(mould(bridge, site, 0));
	}
	for (const one of houses.values()) {
		near = Math.max(near, triangles(one.near));
		far += triangles(one.far);
	}
	expect(near, 'the heaviest thing seen from close by').toBeLessThan(160_000);
	expect(far, 'everything seen from far away').toBeLessThan(90_000);
});

test('nobody walks through a parapet, and the way over the bridge is free', () => {
	const blocks = solidsOf(land);
	for (const { bridge, site } of sites) {
		const { laid } = site;
		const inside = (across: number) => {
			const [x, z] = onMapAt(laid.deck, site.long / 2 + 0.3, across);
			const y = laid.level(site.long / 2, across) + 0.5;
			return blocks.some((b) => y > b.low && y < b.high && within(b.rings[0]!, x, z));
		};
		expect(inside(site.wide / 2 - 0.2), bridge.name).toBe(true);
		expect(inside(0.2 - site.wide / 2), bridge.name).toBe(true);
		for (const v of [-0.3, 0, 0.3]) expect(inside(v * site.wide), bridge.name).toBe(false);
	}
});

test('the arches of the Maximilianeum are open, with glass deep behind them', () => {
	const mesh = new Mesh(houses.get('Maximilianeum')!.near, new MeshBasicMaterial());
	const [cos, sin] = [-0.281, 0.96];
	const y = land(1378, 109);
	// Metres along the front from its middle, and how far out the wall stands there.
	for (const [x, front] of [
		[-60, 12.3],
		[-0.65, 9.9],
		[54, 11.7]
	] as const) {
		let deepest = 0;
		for (let s = -2.4; s <= 2.4; s += 0.4) {
			const from = new Vector3(
				1391 + (x + s) * cos - 40 * sin,
				y + 3,
				113 + (x + s) * sin + 40 * cos
			);
			const ray = new Raycaster(from, new Vector3(sin, 0, -cos).normalize());
			deepest = Math.max(deepest, (ray.intersectObject(mesh)[0]?.distance ?? 0) - (40 - front));
		}
		expect(deepest, `${x} m from the middle`).toBeGreaterThan(0.6);
	}
});

test('bridges raised before the river came are moulded again, once, when it does', () => {
	let made = 0;
	answer(null);
	const look = whenWet(() => made++);
	look();
	expect(made).toBe(0);
	answer((_x, _z, _time, out = still()) => out);
	look();
	look();
	expect(made).toBe(1);
	// Raised after the river, nothing has to be made twice.
	const late = whenWet(() => made++);
	late();
	expect(made).toBe(1);
	answer(null);
});

/** Square metres of a shape whose faces look one way and are lit as if they looked the other. */
function insideOut(g: BufferGeometry): number {
	const { position, normal } = g.attributes;
	const [a, b, c, lit, one] = Array.from({ length: 5 }, () => new Vector3()) as Vector3[];
	let area = 0;
	for (let i = 0; i < g.index!.count; i += 3) {
		const at = [0, 1, 2].map((k) => g.index!.getX(i + k));
		[a!, b!, c!].forEach((v, k) => v.fromBufferAttribute(position!, at[k]!));
		lit!.set(0, 0, 0);
		for (const k of at) lit!.add(one!.fromBufferAttribute(normal!, k));
		const face = b!.sub(a!).cross(c!.sub(a!));
		if (face.dot(lit!) < 0) area += face.length() / 2;
	}
	return area;
}

test('no roof or wall is turned inside out', () => {
	for (const [name, { near, far }] of houses)
		for (const g of [near, far]) expect(insideOut(g), `${name}, square metres`).toBeLessThan(1);
	for (const { bridge, site } of sites)
		expect(insideOut(mould(bridge, site, 1)), `${bridge.name}, square metres`).toBeLessThan(1);
});
