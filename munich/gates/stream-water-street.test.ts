// At the end of a bridge the bank of the river lies across the carriageway, because the map knows of
// both. Nothing may grow or lie there: it would stand in the middle of the street.
import { expect, test } from 'bun:test';
import { streetsOf } from '../bake/tiles/water/streets';
import { WORDS } from '../engine/ground/facets';
import { type Kind, KINDS, kindOf, LOWER } from '../engine/ground/kinds';
import { SIDE, STEPS, type WaterTile } from '../engine/stream/water/data';
import { Lists } from '../engine/stream/water/lists';
import { layersOf, toldOf } from '../engine/stream/water/pour';
import { CELLS, TILE } from '../engine/water/file';
import { strew, type Strewn, type Thing } from '../engine/water/strewn';
import { whole } from './stream-ground/map';
import { said, sheet, tile } from './stream-water/map';

/** One square of water, and on the western half of it, up to ten metres south, some ground. */
const small = (kind: Kind, zone: number) => ({
	ground: {
		pieces: Int32Array.of(0, zone, 0, 0, TILE, 0, 4, 0, 6),
		xz: Uint16Array.of(0, 0, 32768, 0, 32768, 20480, 0, 20480),
		index: Uint16Array.of(0, 1, 2, 0, 2, 3),
		kinds: Uint8Array.of(kindOf(kind))
	},
	water: {
		meta: { minX: 0, minZ: 0 },
		fields: { level: new Float32Array(CELLS) },
		index: (c: number, r: number) => (c < 0 || r < 0 || c >= TILE || r >= TILE ? -1 : r * TILE + c)
	}
});
const marked = (kind: Kind, zone = 0) => {
	const { ground, water } = small(kind, zone);
	return streetsOf(ground, water as never);
};

test('a cell is street when its middle lies on a carriageway', () => {
	expect(WORDS).toBe(9);
	const road = marked('road');
	const own = Array.from(road, (v, i) => (v ? i : -1)).filter((i) => i >= 0);
	expect(own.length).toBe(16 * 10);
	expect(own.every((i) => i % TILE < 16 && i < 10 * TILE)).toBe(true);
	expect(marked('trambed').some(Boolean)).toBe(true);
	for (const soft of ['grass', 'gravel', 'river', 'pavement'] as const)
		expect(marked(soft).some(Boolean)).toBe(false);
	// The centre lies in the map twice; the ground without kerbs is all over the city.
	expect(marked('road', 1).some(Boolean)).toBe(false);
});

test('what a tile marks as street is dressed stone for whoever strews', () => {
	const dots = SIDE * SIDE;
	const none = new Uint8Array(dots);
	const [level, bed, edge] = [0, 1, 2].map(() => new Int16Array(dots));
	const one = { at: Uint16Array.of(0), fine: { level, bed, edge }, bank: none, swing: none };
	const flow = new Uint8Array(4 * dots);
	const { stony } = layersOf({ ...one, flow, street: Uint32Array.of(5, 40) } as never as WaterTile);
	expect(Array.from(stony, (v, i) => (v ? [i, v] : [])).flat()).toEqual([5, 255, 40, 255]);
	expect(STEPS.bed).toBe(1000);
});

/** Where the bank of the Isar runs across a street: the eastern end of the Reichenbachbrücke. */
const EYE = [124, 1144] as const;
/** The kind of ground the map lays under a place, found triangle by triangle. */
function groundAt(x: number, z: number): number {
	const { pieces, xz, index, kinds } = whole().baked.ground.arrays as Record<string, Int32Array>;
	for (let p = 0; p < pieces!.length; p += WORDS) {
		const [, zone, x0, z0, size, v0, , i0, n] = pieces!.subarray(p, p + WORDS) as never as number[];
		if (zone === 1 || x < x0! || x > x0! + size! || z < z0! || z > z0! + size!) continue;
		for (let i = i0!; i < i0! + n!; i += 3) {
			const [a, b, c] = [0, 1, 2].map((k) => {
				const v = (v0! + index![i + k]!) * 2;
				return [x0! + (xz![v]! / 65535) * size!, z0! + (xz![v + 1]! / 65535) * size!];
			}) as [number[], number[], number[]];
			const side = (u: number[], v: number[]) =>
				Math.sign((v[0]! - u[0]!) * (z - u[1]!) - (v[1]! - u[1]!) * (x - u[0]!));
			const sides = [side(a, b), side(b, c), side(c, a)];
			if (!(sides.includes(1) && sides.includes(-1))) return kinds![p / WORDS]!;
		}
	}
	return -1;
}

test('no grass grows on the street at the end of a bridge, and beside it all of it', () => {
	const { height } = whole();
	const lists = new Lists(said().frame, said().rings, height, 420);
	for (const { id, box } of said().tiles)
		if (EYE[0] > box.minX - 60 && EYE[0] < box.maxX + 60)
			if (EYE[1] > box.minZ - 60 && EYE[1] < box.maxZ + 60) lists.add(id, toldOf(tile(id)));
	const middle = ({ x, z }: Thing) => [Math.floor(x) + 0.5, Math.floor(z) + 0.5] as const;
	const [grass, before] = [lists as Strewn, sheet() as Strewn].map((water) => {
		const out: Thing[] = [];
		strew(
			water,
			...EYE,
			() => true,
			(it) => {
				if (it.kind === 'tuft' && Math.hypot(it.x - EYE[0], it.z - EYE[1]) < 16) out.push(it);
			}
		);
		return out;
	}) as [Thing[], Thing[]];
	const onStreet = (it: Thing) =>
		groundAt(...middle(it)) < LOWER.length &&
		groundAt(...middle(it)) >= 0 &&
		it.y > height(it.x, it.z) - 1;
	expect(before.filter(onStreet).length).toBeGreaterThan(50);
	expect(grass.filter(onStreet).map((it) => KINDS[groundAt(...middle(it))]!.name)).toEqual([]);
	expect(grass.length).toBeGreaterThan(100);
}, 120_000);
