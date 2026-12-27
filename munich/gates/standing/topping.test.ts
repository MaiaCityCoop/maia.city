// The rules by which a house gets its storeys, the ends of its walls and a roof that covers it.
import { expect, test } from 'bun:test';
import { onBank, sizeOf, storeysUnder } from '../../bake/apart';
import type { Shell } from '../../bake/buildings';
import { area, combine, toPath, toRing } from '../../bake/clip';
import { styleOf } from '../../bake/colours';
import { Neighbours } from '../../bake/neighbours';
import { pitchedRoof } from '../../bake/roof';
import { plain } from '../../bake/roofing';
import { openUnder } from '../../bake/topping';
import type { Pt } from '../../city/geo';
import { toWall } from './plan';
import { turnedOver } from './roofs';

const square = (x0: number, z0: number, x1: number, z1: number): Pt[] => [
	[x0, z0],
	[x1, z0],
	[x1, z1],
	[x0, z1]
];
function house(id: string, rings: Pt[][], top: number, bottom = 0, dice = id): Shell {
	const paths = rings.map(toPath).map((r, i) => (area(r) > 0 === !i ? r : [...r].reverse()));
	const [size, centre] = [sizeOf(paths), rings[0]![0]!];
	const row = { id: dice } as Shell['row'];
	const rest = { core: true, part: dice !== id, guessed: false };
	return { id, dice, row, rings: paths, centre, size, bottom, top, ...rest };
}
const ones = (rings: Shell['rings']) => rings.map((r) => r.map(() => 1));

test('a wall that bends a little at each of many corners keeps its bend under the roof', () => {
	const bow = Array.from({ length: 25 }, (_, i): Pt => {
		const a = (i / 24) * (Math.PI / 4);
		return [80 * Math.sin(a), 80 - 80 * Math.cos(a)];
	});
	const rings = [toPath([...bow, [0, bow.at(-1)![1]]])];
	const roof = toRing(plain(rings, [rings[0]!.map(() => 0)]).rings[0]!);
	expect(roof.length).toBeLessThan(bow.length / 2);
	expect(Math.max(...bow.map(([x, z]) => toWall({ ring: roof }, x, z)))).toBeLessThan(0.31);
	// A straight wall drawn with a corner too many is still one wall.
	const straight = [
		toPath([
			[0, 0],
			[9, 0.1],
			[20, 0],
			[20, 10],
			[0, 10]
		])
	];
	expect(plain(straight, ones(straight)).rings[0]!.length).toBe(4);
});

test('a roof over too small an outline is seen to leave the house open', () => {
	const rings = [toPath(square(0, 0, 20, 12))];
	const over = (x: number) => {
		const own = [toPath(square(0, 0, x, 12))];
		return openUnder(pitchedRoof(own, ones(own), { slope: 0.9, maxHeight: 8 }), rings);
	};
	expect(over(20)).toBeLessThan(0.01);
	// The hand's width along a wall lies under the gutter.
	expect(over(19.75)).toBeLessThan(0.01);
	expect(over(19)).toBeCloseTo(0.7 * 11.4, 0);
});

test('the eaves of a sharp corner do not run off over the street', () => {
	// Under forty degrees the tip would hang a metre and a half out.
	const [c, s] = [Math.cos(0.66), Math.sin(0.66)];
	const ring: Pt[] = [
		[0, 0],
		[30, 0],
		[30 * c, 30 * s]
	];
	const rings = [toPath(ring)];
	const { xz } = pitchedRoof(rings, ones(rings), { slope: 0.8, maxHeight: 8, eaves: 0.5 });
	expect(Math.min(...xz.filter((_, i) => i % 2 === 0))).toBeGreaterThan(-1.41);
});

test('a wall is hidden up to where the neighbour ends, not to the next half metre', () => {
	const own = house('own', [square(0, 0, 13.48, 6)], 8);
	const [a, b] = [own.rings[0]![0]!, own.rings[0]![1]!];
	for (const ends of [7.3, 7.45, 7.6, 7.7]) {
		const near = new Neighbours([own, house('next', [square(0, -6, ends, 0)], 9)]);
		const [run] = near.along(own, a, b, 0, 1);
		expect(run!.other?.id).toBe('next');
		expect(run!.end * 13.48).toBeLessThan(ends + 0.001);
		expect(run!.end * 13.48).toBeGreaterThan(ends - 0.03);
	}
	// A slit between two neighbours that is narrower than a step stays a wall.
	const [left, right] = [square(0, -6, 7.3, 0), square(7.6, -6, 13.48, 0)];
	const near = new Neighbours([own, house('left', [left], 9), house('right', [right], 9)]);
	const runs = near.along(own, a, b, 0, 1);
	expect(runs.map((r) => r.other?.id ?? 'nobody')).toEqual(['left', 'nobody', 'right']);
});

test('what stands on a roof nobody drew says how high the wing below it is', () => {
	const yard = [square(0, 0, 60, 60), square(15, 15, 45, 45)];
	const whole = { ...house('ring', yard, 18.7), part: false };
	const floor = house('floor', yard, 3.5, 0, 'ring');
	const wing = house('wing', [square(0, 0, 60, 15)], 17.5, 3.5, 'ring');
	const lift = house('lift', [square(5, 50, 12, 56)], 21, 17.5, 'ring');
	const made = storeysUnder([whole], [floor, wing, lift]);
	expect(made.map((s) => [s.bottom, s.top, Math.round(s.size)])).toEqual([[3.5, 17.5, 1800]]);
	expect(sizeOf(combine('and', made[0]!.rings, lift.rings))).toBeCloseTo(42);
	// With its wing under it, or as a roof on posts over open ground, it says nothing.
	const near = house('near', [square(5, 5, 12, 11)], 21, 17.5, 'ring');
	expect(storeysUnder([whole], [floor, wing, near])).toEqual([]);
	expect(storeysUnder([whole], [lift])).toEqual([]);
});

test('a hut on a steep bank is built as high as a house and dressed like one', () => {
	const hut = house('hut', [square(0, 0, 30, 15)], 3.2);
	hut.row = { ...hut.row, class: 'roof' } as Shell['row'];
	expect(styleOf(hut)).toBe('shed');
	expect(styleOf(hut, onBank(3.2, 1))).toBe('shed');
	expect(styleOf(hut, onBank(3.2, 3.9))).not.toBe('shed');
});

test('a plane is inside out when it faces down, not when a gable leans by a centimetre', () => {
	const slope = [
		[0, 0, 0],
		[0, 3, 4],
		[10, 0, 0]
	] as const;
	expect(turnedOver(slope)).toBe(0);
	expect(turnedOver([slope[0], slope[2], slope[1]])).toBeCloseTo(20);
	expect(
		turnedOver([
			[0, 0, 0],
			[98, 0, 0],
			[96, 7.2, -0.01]
		])
	).toBe(0);
	expect(
		turnedOver([
			[0, 0, 0],
			[96, 7.2, -0.01],
			[98, 0, 0]
		])
	).toBe(0);
});
