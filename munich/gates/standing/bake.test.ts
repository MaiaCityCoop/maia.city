// The rules of the bakers that keep houses apart, walls closed, trees on earth and ways outdoors.
import { expect, test } from 'bun:test';
import { apart, onBank, restOf, settle } from '../../bake/apart';
import type { Shell } from '../../bake/buildings';
import { area, toPath } from '../../bake/clip';
import { drownedOf, rooted, type SurfaceAt } from '../../bake/lies';
import { outdoors } from '../../bake/indoors';
import { Neighbours } from '../../bake/neighbours';
import type { Pt } from '../../city/geo';

const square = (x0: number, z0: number, x1: number, z1: number): Pt[] => [
	[x0, z0],
	[x1, z0],
	[x1, z1],
	[x0, z1]
];
function house(id: string, ring: Pt[], top: number, bottom = 0): Shell {
	const rings = [toPath(ring)];
	const [size, centre] = [area(rings[0]!), ring[0]!];
	const row = {} as Shell['row'];
	return {
		id,
		dice: id,
		row,
		rings,
		centre,
		size,
		core: true,
		part: false,
		bottom,
		top,
		guessed: false
	};
}
const sizes = (list: Shell[]) => list.map((s) => [s.id, Math.round(s.size), s.top]);

test('the lower of two houses ends at the wall of the higher one', () => {
	const [low, high] = [
		house('low', square(0, 0, 20, 10), 9),
		house('high', square(15, 0, 30, 10), 20)
	];
	expect(sizes(apart([low, high]))).toEqual([
		['low', 150, 9],
		['high', 150, 20]
	]);
});

test('a house drawn twice stands once, and one cut in two becomes two', () => {
	const twice = [house('a', square(0, 0, 20, 10), 15), house('b', square(0.3, 0.2, 20, 10), 12)];
	expect(sizes(apart(twice))).toEqual([['a', 200, 15]]);
	const cut = [house('long', square(0, 0, 40, 10), 8), house('tall', square(15, -5, 25, 15), 20)];
	expect(sizes(apart(cut)).map(([, size]) => size)).toEqual([150, 150, 200]);
});

test('a tower may rise from its podium, and what hangs over a house ends its height', () => {
	const tower = [
		house('podium', square(0, 0, 40, 40), 8),
		house('tower', square(10, 10, 20, 20), 40)
	];
	expect(sizes(apart(tower))).toEqual(sizes(tower));
	const hung = [
		house('shop', square(0, 0, 10, 10), 9),
		house('over', square(-2, 0, 12, 10), 20, 6)
	];
	expect(sizes(apart(hung))[0]).toEqual(['shop', 100, 6]);
});

test('two halves of a ring over one hall end its height together', () => {
	const ring = [
		house('left', square(0, 0, 14, 40), 24, 7),
		house('right', square(26, 0, 40, 40), 24, 7),
		house('hall', square(0, 0, 40, 40), 22)
	];
	expect(sizes(apart(ring)).at(-1)).toEqual(['hall', 1600, 7]);
	const attic = house('attic', square(2, 2, 12, 30), 28, 24);
	expect(sizes(apart([attic, ...ring])).at(-1)).toEqual(['hall', 1600, 7]);
	// Unless somebody else stands on that hall.
	const hut = house('hut', square(17, 17, 23, 23), 26, 22);
	expect(sizes(apart([hut, ...ring])).at(-1)).toEqual(['hall', 1600, 22]);
});

test('a house on a steep bank is as high as the map says over the ground behind it', () => {
	expect(onBank(9, 1)).toBe(9);
	expect(onBank(12, 4)).toBe(12);
	expect(onBank(4.3, 4)).toBeCloseTo(8.4);
	expect(onBank(8.6, 6.2)).toBeCloseTo(14.8);
});

test('a building of which only the tower is drawn keeps the rest of its walls', () => {
	const hall = { ...house('hall', square(0, 0, 60, 40), 12), row: { id: 'hall' } as Shell['row'] };
	const tower = { ...house('tower', square(0, 0, 10, 10), 40), dice: 'hall', part: true };
	expect(sizes(restOf([hall], [tower]))).toEqual([['hall', 2300, 12]]);
	// Parts that cover it all leave nothing over.
	const whole = { ...house('all', square(0, 0, 60, 39.8), 12), dice: 'hall', part: true };
	expect(restOf([hall], [whole])).toEqual([]);
});

test('of a building with a model only the ground under the model is kept', () => {
	// Both lie where the cathedral stands, whose model takes every body with its middle there.
	const row = { id: 'hall' } as Shell['row'];
	const tower = { ...house('tower', square(-150, -140, -140, -130), 90), dice: 'hall', part: true };
	const nave = { ...house('hall', square(-190, -150, -90, -115), 30), row };
	expect(sizes(restOf([nave], [tower]))).toEqual([['hall', 3400, 30]]);
	const street = { ...house('hall', square(-150, -140, 250, -130), 30), row };
	expect(restOf([street], [tower])).toEqual([]);
	// A court of the town hall, which the map fills and the model leaves open to walk in.
	const wing = { ...house('wing', square(-20, -14, 0, -6), 85), dice: 'hall', part: true };
	const court = { ...house('hall', square(27, -77, 37, -67), 11), row };
	expect(restOf([court], [wing])).toEqual([]);
});

test('what stands on a part of its own house is measured from the same ground', () => {
	const stands = (s: Shell, ground: number) => ({ s: { ...s, dice: 'one' }, ground });
	const hall = stands(house('hall', square(0, 0, 40, 40), 15), 3);
	const [deck, far] = [
		stands(house('deck', square(10, 10, 20, 20), 18, 15), 5),
		stands(house('far', square(90, 0, 99, 9), 18, 15), 5)
	];
	const shed = stands(house('shed', square(30, 0, 39, 9), 3), 5);
	settle([hall, deck, far, shed]);
	expect([hall, deck, far, shed].map((h) => h.ground)).toEqual([3, 3, 5, 5]);
});

test('a slit between two neighbours keeps its wall, a crack beside a free wall does not count', () => {
	const own = house('own', square(0, 0, 10, 10), 15);
	const near = new Neighbours([
		own,
		house('left', square(0, -8, 5, 0), 15),
		house('right', square(5.6, -8, 10, 0), 15)
	]);
	const [a, b] = [own.rings[0]![0]!, own.rings[0]![1]!];
	// Its northern wall, seen from the north: the slit is where nobody stands.
	const runs = near.along(own, a, b, 0, 1);
	expect(runs.map((r) => r.other?.id ?? 'nobody')).toEqual(['left', 'nobody', 'right']);
	const alone = new Neighbours([own, house('post', square(4, -8, 4.6, 0), 15)]);
	expect(alone.along(own, a, b, 0, 1).map((r) => r.other?.id ?? 'nobody')).toEqual(['nobody']);
});

test('a wall is left out only where a neighbour touches it from the ground up', () => {
	const own = house('own', square(0, 0, 10, 10), 15);
	const [a, b] = [own.rings[0]![0]!, own.rings[0]![1]!];
	const hidden = (other: Shell) => new Neighbours([own, other]).hides(own, other, a, b, 0.5, 0, 1);
	expect(hidden(house('close', square(0, -8, 10, 0), 15))).toBe(true);
	expect(hidden(house('slit', square(0, -8, 10, -0.3), 15))).toBe(false);
	expect(hidden(house('over a gateway', square(0, -8, 10, 0), 15, 2.2))).toBe(false);
});

test('trunks step out of water and off roads, or are given up', () => {
	const at: SurfaceAt = (x) => (x < 0 ? 'water' : x < 4 ? 'grass' : 'asphalt');
	expect(rooted(at, [2, 0])).toEqual([2, 0]);
	expect(rooted(at, [-1, 0])![0]).toBeGreaterThan(0.3);
	expect(rooted(at, [4.5, 0])![0]).toBeLessThan(3.7);
	expect(rooted(at, [-9, 0])).toBeNull();
	expect(drownedOf(at, square(-5, 0, 1, 2))).toBe(false);
	expect(drownedOf(at, square(-5, 0, -1, 2))).toBe(true);
	// A hedge is a wall: with two of its five corners on the road it is in the way.
	const two: Pt[] = [
		[-5, 0],
		[-5, 2],
		[1, 2],
		[2, 1],
		[1, 0]
	];
	expect([drownedOf(at, two), drownedOf(at, two, true)]).toEqual([false, true]);
});

test('a way ends at the wall of a house and goes on behind it, a tram keeps its rails', () => {
	const way = {
		line: [
			[0, 0],
			[30, 0]
		] as Pt[],
		width: 2,
		oneway: false,
		name: ''
	};
	const within = (from: number, to: number) => (x: number) => x > from && x < to;
	const cut = outdoors([{ ...way, kind: 'footway' }], within(10, 20)).map((s) => s.line);
	expect(cut.length).toBe(2);
	expect(cut[0]!.at(-1)![0]).toBeCloseTo(10, 0);
	expect(cut[1]![0]![0]).toBeCloseTo(20, 0);
	// A corner that is only touched changes nothing, and what is left of a way must be worth a step.
	expect(outdoors([{ ...way, kind: 'footway' }], within(10, 11))[0]!.line).toEqual(way.line);
	expect(outdoors([{ ...way, kind: 'service' }], within(1, 40))).toEqual([]);
	expect(outdoors([{ ...way, kind: 'rail-tram' }], within(10, 20))[0]!.line).toEqual(way.line);
});
