// The rules of the bakers that put parts of a building on each other and roofs on posts, so that no
// house stands in another one and nobody drives through a wall that is none.
import { expect, test } from 'bun:test';
import { type Lane, Lanes, onPosts, passable } from '../../bake/aloft';
import type { Shell } from '../../bake/buildings';
import { area, combine, toPath } from '../../bake/clip';
import { hollowed, propped, seated } from '../../bake/stacked';
import type { Pt } from '../../city/geo';

const square = (x0: number, z0: number, x1: number, z1: number): Pt[] => [
	[x0, z0],
	[x1, z0],
	[x1, z1],
	[x0, z1]
];
function house(id: string, ring: Pt[], top: number, bottom = 0, row: object = {}): Shell {
	const rings = [toPath(ring)];
	return {
		...{ id, dice: 'one', row: { id, ...row } as Shell['row'], rings, centre: ring[0]! },
		...{ size: area(rings[0]!), core: true, part: false, bottom, top, guessed: false }
	};
}
const NONE = new Set<Shell>();
const sizeOf = (s: Shell) => Math.round(s.rings.reduce((sum, ring) => sum + area(ring), 0));

test('a podium leaves out the ground of its tower, a slab in the air that of what rises through it', () => {
	const tower = house('tower', square(10, 10, 20, 20), 40);
	const parts = [
		house('podium', square(0, 0, 40, 40), 8),
		house('slab', square(5, 5, 35, 35), 14, 11),
		tower
	];
	const [podium, slab, own] = hollowed(parts, NONE);
	expect([podium, slab, own].map((s) => sizeOf(s!))).toEqual([1500, 800, 100]);
	expect(combine('and', podium!.rings, tower.rings)).toEqual([]);
	// The middle stays where it was, for the city finds its models by it.
	expect(podium!.centre).toEqual([20, 20]);
	// What a model stands in for stays whole, and so does a house that only touches a higher one.
	expect(sizeOf(hollowed(parts, new Set([parts[0]!]))[0]!)).toBe(1600);
	const beside = house('beside', square(40, 0, 60, 40), 30);
	expect(hollowed([parts[0]!, beside], NONE).map(sizeOf)).toEqual([1600, 800]);
});

test('a part that begins inside a roof begins on it', () => {
	const stands = (s: Shell, roof = 0, ground = 3) => ({
		...{ s, ground, eaves: s.top - roof, roof: { top: roof } }
	});
	const hall = stands(house('hall', square(0, 0, 40, 40), 9));
	const deck = stands(house('deck', square(5, 5, 30, 30), 13, 7.65));
	const top = stands(house('top', square(8, 8, 20, 20), 20, 11));
	const bridge = stands(house('bridge', square(30, 0, 90, 10), 13, 7));
	seated([top, bridge, deck, hall], NONE);
	expect([hall, deck, top, bridge].map((h) => h.s.bottom)).toEqual([0, 9, 13, 7]);
});

const lane = (a: Pt, b: Pt, half: number, high: number): Lane => ({ a, b, half, high });

test('what the map calls a roof stands on posts beside the way under it', () => {
	const lanes = new Lanes([lane([-20, 5], [80, 5], 3, 4.7)]);
	const roof = house('roof', square(0, 0, 60, 14), 3.2, 0, { class: 'roof' });
	const [slab, ...posts] = onPosts(roof, lanes, () => false);
	expect([slab!.bottom, sizeOf(slab!)]).toEqual([4.7, 840]);
	expect(slab!.top - slab!.bottom).toBeLessThan(0.6);
	expect(posts.length).toBeGreaterThan(5);
	for (const { rings, bottom, top } of posts) {
		expect([bottom, top]).toEqual([0, 4.7]);
		for (const p of rings[0]!) {
			expect(Math.abs(p.Y / 1000 - 5)).toBeGreaterThan(3.1);
			expect(p.X > 0 && p.X < 60000 && p.Y > 0 && p.Y < 14000).toBe(true);
		}
	}
	// So does one that lies a storey up over a kiosk of its own building, but not the kiosk.
	const over = { ...house('over', square(0, 0, 60, 14), 4.1, 0, { class: 'roof', level: 1 }) };
	expect(onPosts({ ...over, part: true }, lanes, () => false)[0]!.bottom).toBe(4.7);
	const kiosk = { ...house('kiosk', square(0, 0, 8, 5), 4.1, 0, { class: 'roof' }), part: true };
	expect(onPosts(kiosk, lanes, () => false)).toEqual([kiosk]);
	// Walls stay walls, and a roof without room for a post keeps them too.
	const shop = house('shop', square(0, 0, 60, 14), 4);
	expect(onPosts(shop, lanes, () => false)).toEqual([shop]);
	expect(onPosts(roof, lanes, () => true)).toEqual([roof]);
});

test('a street runs on under the part of a house that begins on the second floor', () => {
	const rest = { ...house('rest', square(0, 0, 40, 20), 16), dice: 'one' };
	const over = house('over', square(15, 0, 25, 20), 16, 7.65);
	const lanes = new Lanes([lane([20, -30], [20, 60], 3, 4.7)]);
	expect(passable([rest], [over], lanes).map(sizeOf)).toEqual([300, 300]);
	expect(passable([rest], [over], new Lanes([]))).toEqual([rest]);
});

test('a house on level one is lifted off the rails it bridges, not off a street through it', () => {
	const arch = house('arch', square(0, 0, 12, 8), 5, 0, { level: 1 });
	const rails = new Lanes([{ ...lane([6, -20], [6, 30], 1.75, 4.6), rail: true }]);
	const [bridge, ...posts] = onPosts(arch, rails, () => false);
	expect([bridge!.bottom, bridge!.top]).toEqual([4.6, 9.6]);
	expect(posts.length).toBeGreaterThan(1);
	const street = new Lanes([lane([6, -20], [6, 30], 3, 4.7)]);
	expect(onPosts(arch, street, () => false)).toEqual([arch]);
});

test('a part a hand deep in several flat roofs lies on them, a post ends at its roof', () => {
	const stands = (s: Shell, roof = 0, ground = 3) => ({
		...{ s, ground, eaves: s.top, roof: { top: roof } }
	});
	const west = stands(house('west', square(0, 0, 20, 20), 8.5), 0.1);
	const east = stands(house('east', square(20, 0, 40, 20), 8.5), 0.1, 3.05);
	const floor = stands(house('floor', square(2, 2, 38, 18), 18, 8.5));
	seated([floor, west, east], NONE);
	expect(floor.s.bottom).toBeCloseTo(8.65, 5);
	const roof = stands(house('roof', square(0, 50, 20, 60), 5.2, 4.7), 0, 2);
	const posts = [0, 1].map((k) =>
		stands(house(`roof/post${k}`, square(1, 51, 2, 52), 4.7), 0, 2 + k)
	);
	propped([roof, ...posts]);
	expect(posts.map((h) => h.ground + h.eaves)).toEqual([6.7, 6.7]);
});

test('what a higher block hides is cut away, and a podium ends under a tower that hangs over it', () => {
	// Half of the balcony storey lies inside the block, which has a flat roof.
	const block = house('block', square(0, 0, 20, 20), 19, 0, { roof_shape: 'flat' });
	const storey = house('storey', square(10, 0, 30, 20), 18, 12);
	expect(hollowed([block, storey], NONE).map(sizeOf)).toEqual([400, 200]);
	// Under a pitched roof it may look out, unless the block is a good deal higher.
	const pitched = house('pitched', square(0, 0, 20, 20), 19, 0, { roof_shape: 'gabled' });
	expect(hollowed([pitched, storey], NONE).map(sizeOf)).toEqual([400, 400]);
	const podium = house('podium', square(0, 0, 40, 20), 16);
	const tower = house('tower', square(20, 0, 60, 20), 77, 10);
	const all = hollowed([podium, tower], NONE);
	expect(all.map((s) => [sizeOf(s), s.bottom, s.top])).toEqual([
		[400, 0, 16],
		[400, 0, 10],
		[800, 10, 77]
	]);
});
