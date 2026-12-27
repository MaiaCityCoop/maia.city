// Shops and the relief of the walls: what a walker sees from five to sixty metres. Neighbours must
// differ, a name belongs to one shop, and the modelled pieces must stay a small share of a frame.
import { expect, test } from 'bun:test';
import { MeshStandardMaterial } from 'three';
import { buried } from '../engine/facades/buried';
import { ENDS, NAMES, SHOWS } from '../engine/facades/goods/names';
import { SHOP } from '../engine/facades/glsl/shop';
import { type House, readHouses, type Stretch } from '../engine/facades/houses';
import { frontsOf } from '../engine/facades/layout';
import { AROUND, Near } from '../engine/facades/near';
import { GATE, gateOf, SLIVER, shopsOf } from '../engine/facades/shops';
import { asset } from './read';

const houses = readHouses(asset('buildings').arrays);
const rows = houses
	.filter((h) => h.core)
	.flatMap((h) => frontsOf(h).map((f) => ({ h, f, shops: shopsOf(h, f) })))
	.filter(({ shops }) => shops.length);

test('the names are sorted by what their windows show, as the shader counts them', () => {
	expect(NAMES.length).toBe(48);
	NAMES.forEach(({ show }, i) => expect(SHOWS[ENDS.findIndex((end) => i < end)]).toBe(show));
	expect(new Set(NAMES.map((n) => n.name)).size).toBe(NAMES.length);
});

test('a stall on the market sells what one can eat, drink or put in a vase', () => {
	const stalls = rows.filter(({ h }) => h.style === 'shed').flatMap(({ shops }) => shops);
	expect(stalls.length).toBeGreaterThan(20);
	for (const s of stalls) {
		expect(['bread', 'bottles', 'flowers']).toContain(s.show);
		expect(NAMES[s.sells]!.name).not.toMatch(/Drogerie|Apotheke|Parfümerie/);
	}
	expect(new Set(stalls.map((s) => s.sells)).size).toBeGreaterThan(5);
});

test('one shop is one name over its whole width, and its neighbour sells something else', () => {
	expect(rows.length).toBeGreaterThan(500);
	for (const { h, f, shops } of rows) {
		// Shops and the way up to the flats fill the front from end to end.
		const gate = gateOf(h, f);
		const [before, after] = gate ? (gate.first ? [GATE, 0] : [0, GATE]) : [0, 0];
		expect(shops[0]!.from).toBeCloseTo(0.3 + before, 6);
		expect(shops.at(-1)!.to).toBeCloseTo(Math.floor(f.length * 100) / 100 - 0.3 - after, 1);
		shops.forEach((s, i) => {
			if (!i) return;
			expect(s.from).toBeCloseTo(shops[i - 1]!.to, 6);
			expect(s.sells).not.toBe(shops[i - 1]!.sells);
		});
	}
	const all = rows.flatMap((r) => r.shops);
	// Most shops have one to three windows; no trade and no way to build rules the city.
	const wide = all.map((s) => s.to - s.from).sort((a, b) => a - b);
	expect(wide[all.length >> 1]!).toBeLessThan(11);
	const most = (list: (string | number)[]) =>
		Math.max(
			...Map.groupBy(list, (v) => v)
				.values()
				.map((l) => l.length)
		) / list.length;
	expect(most(all.map((s) => s.sells))).toBeLessThan(0.08);
	expect(most(all.map((s) => s.show))).toBeLessThan(0.4);
	expect(most(all.map((s) => s.make))).toBeLessThan(0.5);
});

test('a house with shops keeps a door to its flats and stands on walls of its own', () => {
	let doors = 0;
	for (const { h, f, shops } of rows) {
		const gate = gateOf(h, f);
		if (f.length > 8 && f.grid.storeys > 1 && h.style !== 'glass' && h.style !== 'solemn')
			expect(gate).not.toBeNull();
		if (gate) doors++;
		for (const s of shops) {
			// The door lies beside every shop, never behind its glass.
			if (gate)
				expect(gate.u + GATE / 2 <= s.from + 1e-6 || gate.u - GATE / 2 >= s.to - 1e-6).toBe(true);
			// Between the house's edge and the first pane of an old house stands half a metre of wall.
			if (h.style === 'rich' || h.style === 'plain') expect(0.3 + s.stand).toBeGreaterThan(0.5);
			expect(s.to - s.from - 2 * s.stand).toBeGreaterThan(1.5);
		}
	}
	expect(doors / rows.length).toBeGreaterThan(0.5);
});

test('the shader keeps the same strip for the door as the modelled parts', () => {
	expect(SHOP).toContain(`? ${GATE.toFixed(1)} : 0.0`);
	expect(SHOP).toContain('bool first = house.y < 0.5;');
	expect(SHOP).toContain(`if (len < ${SLIVER}) return;`);
	expect(SHOP).toContain('vKind.x < 1.5 ? 0.26 : gateWide() > 0.0 ? 0.13 : 0.0');
});

test('a wall inside another house pushes nothing out through the wall before it', () => {
	// A tower half sunk into its block, as the map has them: one side free, one inside.
	const house = (x0: number, x1: number): House => {
		const corners = [
			[x0, 0],
			[x1, 0],
			[x1, 10],
			[x0, 10]
		] as const;
		const ring = corners.map(([ax, az], i): Stretch => {
			const [bx, bz] = corners[(i + 1) % 4]!;
			const length = Math.hypot(bx - ax, bz - az);
			return { ax, az, bx, bz, length, cover: 0, facing: 'street' };
		});
		return { ...houses[0]!, base: 0, bottom: 0, eaves: 18, rings: [ring] };
	};
	const [block, tower] = [house(0, 20), house(15, 30)];
	const sides = tower.rings[0]!.map((s) => buried(tower, s, [block, tower]));
	expect(sides.filter(Boolean).length).toBe(1);
	expect(sides[3]).toBe(true);
	// In the city that is rare: nearly every wall keeps its mouldings.
	const near = houses.filter(
		(h) => h.core && Math.hypot(h.rings[0]![0]!.ax, h.rings[0]![0]!.az) < 300
	);
	const all = near
		.flatMap((h) => h.rings.flat().map((s) => ({ h, s })))
		.filter(({ s }) => s.length > 1);
	const hidden = all.filter(({ h, s }) => s.facing !== 'joined' && buried(h, s, near));
	expect(hidden.length / all.length).toBeLessThan(0.05);
});

test('the relief around the eye is one small mesh that follows it', () => {
	const near = new Near(houses, new MeshStandardMaterial());
	const count = () => near.mesh.geometry.index!.count / 3;
	expect(count()).toBe(0);
	for (const [x, z] of [
		[-90, 8],
		[0, 10],
		[-300, -60],
		[200, -100]
	] as const) {
		near.update(x, z, 2);
		// After a jump it is whole in the very first picture.
		expect(count()).toBeGreaterThan(5000);
		expect(count()).toBeLessThan(90_000);
		const { center, radius } = near.mesh.geometry.boundingSphere!;
		expect(Math.hypot(center.x - x, center.z - z)).toBeLessThan(AROUND);
		expect(radius).toBeLessThan(AROUND * 2.5);
	}
	const before = near.mesh.geometry;
	near.update(203, -100, 2);
	expect(near.mesh.geometry).toBe(before);
	// A walk goes on for a few frames before the next one is ready, and never without one.
	for (let i = 0; i < 4000 && near.mesh.geometry === before; i++) near.update(220, -100, 2);
	expect(near.mesh.geometry).not.toBe(before);
	near.update(220, -100, 80);
	expect(near.mesh.visible).toBe(false);
}, 20_000);
