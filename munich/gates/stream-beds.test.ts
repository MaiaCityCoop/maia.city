// Hedges and flower beds cut into tiles, held against the whole map plot by plot: their bodies,
// their twigs and flowers, and what stops whoever walks. A tile knows no map of heights, so the land
// under every corner is compared as well.
import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { bakeGreen, GREEN } from '../bake/tiles/green';
import { readGreen } from '../bake/tiles/green/map';
import { Walls } from '../city/outlines';
import type { Block } from '../engine/body';
import { cap, tuftsOf } from '../engine/plants/beds';
import { hedgeMoulds } from '../engine/plants/hedges';
import { raised, readPlots, type Tuft, tuftsOn } from '../engine/plants/plots';
import { weightOf } from '../engine/stream/contract';
import {
	AROUND,
	Gardener,
	type GreenKind,
	KINDS,
	type NotesMeta,
	sheetsOf,
	TUFT,
	TUFTS
} from '../engine/stream/green/gardener';
import { type PlotsFile, readPlotsOf, tuftsIn } from '../engine/stream/green/plots';
import { asset } from './read';

setDefaultTimeout(240_000);
const green = readGreen();
const { height, outlines } = green;
const plots = readPlots(green.baked.props.arrays);
const notes = asset<NotesMeta>('green/plots').meta.tiles;
const tiles = new Map(
	notes.map(({ id }) => [id, readPlotsOf(asset<PlotsFile['meta']>(`green/${id}`) as PlotsFile)])
);
/** The largest difference between two lists of the same length. */
const apart = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
	expect(a.length).toBe(b.length);
	let most = 0;
	for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i]! - b[i]!));
	return most;
};

describe('hedges and beds, tile by tile', () => {
	test('the files are the ones the bake makes of the map', () => {
		for (const [name, { arrays, meta }] of bakeGreen(green)) {
			const file = asset(`green/${name}`);
			expect(file.meta).toEqual(meta as never);
			for (const [key, list] of Object.entries(arrays))
				expect(Bun.hash(file.arrays[key]!)).toBe(Bun.hash(list));
		}
	});

	test('every plot of the map lies in one tile', () => {
		const all = [...tiles.values()].flatMap(({ numbers }) => [...numbers]).sort((a, b) => a - b);
		expect(all).toEqual(plots.map((_, i) => i));
	});

	test('the bodies are those of the whole city, to a few millimetres', () => {
		for (const { id, box, bytes } of notes) {
			const tile = tiles.get(id)!;
			const own = [...tile.numbers].map((i) => plots[i]!);
			for (const kind of KINDS) {
				const [sheet] = sheetsOf(tile, kind as GreenKind);
				const all = raised(own, kind === 'hedges', { height, cap }, (i) => tile.numbers[i]! * 3);
				expect(!!sheet).toBe(all.index.length > 0);
				expect(bytes[kind]).toBe(sheet ? weightOf(sheet) : 0);
				if (!sheet) continue;
				const [position, normal, leaf] = sheet.rows.map(({ array }) => array);
				expect(apart(position!, all.pos)).toBeLessThan(0.003);
				expect(apart(leaf!, all.leaf)).toBeLessThan(0.002);
				expect([...sheet.index]).toEqual(all.index);
				for (let v = 0; v < all.pos.length / 3; v++) {
					const n = all.normal.slice(v * 3, v * 3 + 3);
					const long = Math.hypot(...n) * 127;
					const off = n.map((c, k) => Math.abs((c * 127 * 127) / long - normal![v * 4 + k]!));
					expect(Math.max(...off)).toBeLessThan(0.51);
					expect(all.pos[v * 3]! >= box.minX && all.pos[v * 3]! <= box.maxX).toBeTrue();
					expect(all.pos[v * 3 + 2]! >= box.minZ && all.pos[v * 3 + 2]! <= box.maxZ).toBeTrue();
				}
			}
		}
	});

	test('so are the twigs and the flowers', () => {
		const words = ({ x, y, z, kind, size, lean, patch }: Tuft) => [
			...[x, y, z, kind, size, ...lean, patch]
		];
		for (const { list, numbers } of tiles.values()) expect(list.length).toBe(numbers.length);
		for (const tile of tiles.values())
			for (const [k, i] of tile.numbers.entries()) {
				const mine = tuftsIn(tile, k).flatMap(words);
				expect(apart(mine, tuftsOn(plots[i]!, i, height).flatMap(words))).toBeLessThan(0.003);
			}
	});

	test('and what stops whoever walks', () => {
		const walls = new Walls(outlines);
		const blocks = (hedgeMoulds(plots, height, walls).flatMap((m) => [...m.bodies!()]) as Block[])
			.map(({ low, high, rings }) => ({ low, high, rings }))
			.sort(order);
		const mine = [...tiles.values()].flatMap(({ hedges }) => hedges).sort(order);
		expect(mine.length).toBe(blocks.length);
		expect(blocks.length).toBeGreaterThan(500);
		mine.forEach(({ low, high, rings }, i) => {
			expect(apart([low, high], [blocks[i]!.low, blocks[i]!.high])).toBeLessThan(0.002);
			expect(apart(rings.flat(2), blocks[i]!.rings.flat(2))).toBeLessThan(0.001);
		});
	});
});

type Low = { low: number; rings: (readonly (readonly [number, number])[])[] };
const order = (a: Low, b: Low): number => {
	const [p, q] = [a.rings[0]![0]!, b.rings[0]![0]!];
	return Math.round((p[0] - q[0]) * 50) || Math.round((p[1] - q[1]) * 50) || a.low - b.low;
};

test('around the eye there are all twigs and flowers that can be seen, and room for them', async () => {
	const files = Object.fromEntries(
		['trees', 'plots', ...tiles.keys()].map((id) => [id, `file://${GREEN}${id}.bin`])
	);
	const gardener = new Gardener();
	await gardener.open(files, 'summer');
	const all = tuftsOf(plots, height);
	const squares = Map.groupBy(all, ({ x, z }) => `${Math.floor(x / 24)},${Math.floor(z / 24)}`);
	const fullest = [...squares.values()].sort((a, b) => b.length - a.length);
	let most = 0;
	for (const [{ x, z }] of [...fullest.slice(0, 12), ...fullest.slice(200, 204)] as {
		x: number;
		z: number;
	}[][]) {
		const [sheet] = await gardener.around(x!, z!);
		const near = all.filter((t) => Math.hypot(t.x - x!, t.z - z!) < AROUND);
		most = Math.max(most, near.length);
		expect(Math.abs(sheet!.copies! - Math.min(near.length, TUFTS))).toBeLessThan(3);
		expect(sheet!.rows[0]!.array.length).toBe(sheet!.copies! * TUFT);
	}
	// Else the last ones would be missing where the most stand.
	expect(most).toBeLessThan(TUFTS);
});
