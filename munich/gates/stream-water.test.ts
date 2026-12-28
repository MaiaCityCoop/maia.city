// The rivers in tiles are the rivers of the whole map: every dot of their pictures, every wall, every
// stone, and every answer to whoever swims, rows or stands at the shore.
import { expect, test } from 'bun:test';
import { DataUtils } from 'three';
import { apart } from '../engine/eisbach/seam';
import { wholeWalls } from '../bake/tiles/water/walls';
import { DOTS, GRAIN, SIDE, toHalf } from '../engine/stream/water/data';
import { thingsIn } from '../engine/stream/water/things';
import { TILE } from '../engine/water/file';
import { ACROSS } from '../engine/water/sheet';
import { lyingOn } from '../engine/water/stones';
import { poured, said, sheet, tile } from './stream-water/map';

const ids = () => said().tiles.map(({ id }) => id);
const drawn = (x: number, z: number) => !apart.holds(x, z);
/** Half a millimetre of the file, and one step of the card's own numbers, which grow with them. */
const near = (a: number, b: number) => {
	const [v, w] = [DataUtils.fromHalfFloat(a), DataUtils.fromHalfFloat(b)];
	const step = 2 ** (Math.floor(Math.log2(Math.max(Math.abs(v), Math.abs(w), 1e-3))) - 10);
	return Math.abs(v - w) <= 0.0006 + step;
};

test('a half of a float is the one three.js would write', () => {
	for (let v = -13; v < 13; v += 0.0137) expect(toHalf(v)).toBe(DataUtils.toHalfFloat(v));
	for (const v of [0, 1e-9, -3e-6, 6.1e-5, 0.0005, -0.0005])
		expect(toHalf(v)).toBe(DataUtils.toHalfFloat(v));
});

test('every square lies in one tile, and its pictures are the whole ones dot by dot', () => {
	const { flow, bed } = sheet().textures(drawn);
	const [bytes, halves] = [
		flow.image.data as never as Uint8Array,
		bed.image.data as never as Uint16Array
	];
	const wide = flow.image.width as number;
	const seen = new Map<number, number>();
	const wrong = { flow: 0, level: 0, bed: 0, edge: 0, swing: 0 };
	for (const id of ids()) {
		const own = poured(id, apart.holds);
		own.at.forEach((t, k) => {
			seen.set(t, (seen.get(t) ?? 0) + 1);
			const slot = sheet().slots[t]!;
			expect(own.base[k]).toBe(sheet().bases[slot]!);
			const from = (Math.floor(slot / ACROSS) * wide + (slot % ACROSS)) * SIDE;
			for (let d = 0; d < DOTS; d++) {
				const [a, b] = [(k * DOTS + d) * 4, (from + Math.floor(d / SIDE) * wide + (d % SIDE)) * 4];
				for (let c = 0; c < 4; c++) if (own.flow[a + c] !== bytes[b + c]) wrong.flow++;
				if (!near(own.bed[a]!, halves[b]!)) wrong.level++;
				if (!near(own.bed[a + 1]!, halves[b + 1]!)) wrong.bed++;
				if (!near(own.bed[a + 2]!, halves[b + 2]!)) wrong.edge++;
				if (!near(own.bed[a + 3]!, halves[b + 3]!)) wrong.swing++;
			}
		});
	}
	expect(wrong).toEqual({ flow: 0, level: 0, bed: 0, edge: 0, swing: 0 });
	expect([seen.size, Math.max(...seen.values())]).toEqual([sheet().tiles.length, 1]);
}, 120_000);

test('a tile says where its water is, not how large it is: a pond in its far corner is far away', () => {
	const { minX, minZ, wide } = sheet().meta;
	for (const { id, box } of said().tiles) {
		const at = [...tile(id).at];
		if (!at.length) continue;
		const [xs, zs] = [
			at.map((t) => minX + (t % wide) * TILE),
			at.map((t) => minZ + Math.floor(t / wide) * TILE)
		];
		expect([box.minX, box.minZ]).toEqual([Math.min(...xs), Math.min(...zs)]);
		expect([box.maxX, box.maxZ]).toEqual([Math.max(...xs) + TILE, Math.max(...zs) + TILE]);
	}
});

/** Triangles by the middle of their corners, in steps of a hand's breadth. */
type Wall = { at: number[]; stone: number[]; up: number[] };
const nameOf = ([x, y, z]: number[]) => [x!, y!, z!].map((v) => Math.floor(v * 5)).join();
function* beside([x, y, z]: number[]): Generator<string> {
	for (const a of [-0.01, 0.01])
		for (const b of [-0.01, 0.01])
			for (const c of [-0.01, 0.01]) yield nameOf([x! + a, y! + b, z! + c]);
}

test('every wall stands in one tile, where it stood, and those the Eisbach wave brings are told apart', () => {
	const all = wholeWalls(sheet(), drawn);
	const [at, stone, up] = ['position', 'aStone', 'normal'].map(
		(name) => all.getAttribute(name).array
	);
	const index = all.index!.array;
	const three = (list: ArrayLike<number>, i: number, times = 1) =>
		[0, 1, 2].flatMap((n) => [0, 1, 2].map((k) => list[index[i + n]! * 3 + k]! * times));
	const middle = (nine: number[]) =>
		[0, 1, 2].map((k) => (nine[k]! + nine[k + 3]! + nine[k + 6]!) / 3);
	const known = new Map<string, Wall[]>();
	for (let i = 0; i < index.length; i += 3) {
		const wall = { at: three(at!, i), stone: three(stone!, i), up: three(up!, i) };
		const name = nameOf(middle(wall.at));
		known.set(name, [...(known.get(name) ?? []), wall]);
	}
	const close = (a: number[], b: number[], by: number) =>
		a.every((v, i) => Math.abs(v - b[i]!) <= by);
	let [found, aside] = [0, 0];
	for (const id of ids()) {
		const { sheets, from, always } = poured(id, apart.holds);
		const [own] = sheets;
		if (!own) continue;
		const [place, way, stones] = own.rows.map(({ array }) => array);
		aside += own.index.length - always;
		for (let i = 0; i < always; i += 3) {
			const corners = [...own.index.subarray(i, i + 3)];
			const wall = {
				at: corners.flatMap((n) => [0, 1, 2].map((k) => from[k]! + place![n * 4 + k]! * GRAIN)),
				stone: corners.flatMap((n) => [0, 1, 2].map((k) => stones![n * 3 + k]!)),
				up: corners.flatMap((n) => [0, 1, 2].map((k) => way![n * 4 + k]! / 127))
			};
			for (const name of new Set(beside(middle(wall.at)))) {
				const list = known.get(name) ?? [];
				const same = list.findIndex(
					(it) =>
						close(it.at, wall.at, 0.003) &&
						close(it.stone, wall.stone, 0.003) &&
						close(it.up, wall.up, 0.005)
				);
				if (same < 0) continue;
				list.splice(same, 1);
				found++;
				break;
			}
		}
	}
	expect([found, aside > 0]).toEqual([index.length / 3, true]);
}, 120_000);

test('what lies on the gravel lies in one tile each', () => {
	const own = ids().flatMap((id) => thingsIn(tile(id).things));
	const whole = lyingOn(sheet(), () => true);
	const at = (x: number, z: number) => `${Math.floor(x)},${Math.floor(z)}`;
	const known = new Map<string, typeof own>();
	for (const it of whole) known.set(at(it.x, it.z), [...(known.get(at(it.x, it.z)) ?? []), it]);
	expect(own.length).toBeGreaterThan(100);
	expect(own.length).toBe(whole.length);
	const names = ['x', 'y', 'z', 'size', 'roll', 'wet'] as const;
	const lost = own.filter((it) => {
		// A thousandth of a metre may lie beyond the line between two squares.
		for (const key of new Set(
			[-0.001, 0.001].flatMap((a) => [at(it.x + a, it.z + a), at(it.x + a, it.z - a)])
		)) {
			const list = known.get(key) ?? [];
			const same = list.findIndex(
				(one) =>
					one.kind === it.kind && names.every((name) => Math.abs(one[name] - it[name]) < 0.001)
			);
			if (same >= 0) return !list.splice(same, 1);
		}
		return true;
	});
	expect(lost).toEqual([]);
});
