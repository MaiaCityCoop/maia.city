// The houses out of their tiles are the houses of the whole map: every corner of every wall, roof
// and gateway in the same place, with the same skin, though no tile knows the land or the others.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { type BufferAttribute, type BufferGeometry, Vector3 } from 'three';
import { cutHouses, homeOf } from '../bake/tiles/cut';
import { farFile } from '../bake/tiles/far';
import { noteOf } from '../bake/tiles/index';
import { readTown } from '../bake/tiles/town';
import { pack, unpack } from '../city/pack';
import { tileAt } from '../city/tile';
import { piles } from '../engine/facades/blocks';
import { crown } from '../engine/facades/dormers';
import type { Baked, House } from '../engine/facades/houses';
import { Rooftop } from '../engine/facades/rooftop';
import { Soup } from '../engine/facades/soup';
import { trim } from '../engine/facades/trim';
import type { FarMeta } from '../engine/stream/houses/mason';
import { type HouseMeta, readTile } from '../engine/stream/houses/data';
import { unwound, wound } from '../engine/stream/wire';
import { once } from './standing/town';

const town = once(readTown);
const tiles = once(() => cutHouses(town()));
const opened = (id: string) => {
	const { arrays, meta } = tiles().get(id)!;
	return readTile(unpack<HouseMeta>(pack(arrays, meta).buffer as ArrayBuffer));
};

test('steps are written and read without loss', () => {
	const list = [5, -3, 70000, 70001, -900000, 0, 1, 2];
	for (const apart of [1, 2])
		expect([...unwound(wound(list, apart), Int32Array, apart)]).toEqual(list);
});

test('every house lies in exactly one tile, the one of its middle or the one beside it', () => {
	const seen = new Map<number, string>();
	for (const [id, { arrays, meta }] of tiles()) {
		expect(id).toMatch(/^\d{16}(-\d+)?$/);
		for (const i of arrays.ids!.subarray(0, meta.own)) {
			expect(seen.has(i)).toBeFalse();
			seen.set(i, id);
		}
	}
	expect(seen.size).toBe(town().houses.length);
	for (const h of town().houses.slice(0, 500)) expect(seen.get(h.i)).toBe(homeOf(h, town().taken));
});

const LISTS = ['position', 'normal', 'color', 'aAt', 'aSize', 'aRows', 'aPane', 'aKind'] as const;
const shapesOf = (h: House, c: Baked): Soup[] => {
	const out = piles([h], c);
	if (!h.core) return out;
	const [roof, one, two] = [new Rooftop(h, c), new Soup(), new Soup()];
	trim(one, h, roof);
	crown(two, h, roof, true);
	return [...out, one, two];
};
/** Square metres of a pile. */
function areaOf(g: BufferGeometry): number {
	const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
	const { index } = g;
	let sum = 0;
	for (let t = 0; t < index!.count; t += 3) {
		const [i, j, k] = [index!.getX(t), index!.getX(t + 1), index!.getX(t + 2)];
		a.fromBufferAttribute(g.attributes.position as BufferAttribute, i);
		b.fromBufferAttribute(g.attributes.position as BufferAttribute, j).sub(a);
		c.fromBufferAttribute(g.attributes.position as BufferAttribute, k).sub(a);
		sum += b.cross(c).length() / 2;
	}
	return sum;
}
/** How many corners of two piles are not the same to a millimetre and one step of every colour. */
function unlike(a: BufferGeometry, b: BufferGeometry): number {
	const many = a.attributes.position!.count;
	if (b.attributes.position!.count !== many) return many;
	const off = new Set<number>();
	for (const name of LISTS) {
		const [p, q] = [a.attributes[name]!, b.attributes[name]!];
		const most = name === 'position' ? 0.0011 : 1;
		for (let i = 0; i < p.array.length; i++)
			if (Math.abs(p.array[i]! - q.array[i]!) > most) off.add(Math.floor(i / p.itemSize));
	}
	return off.size;
}

test('a house from its tile has the shapes it has in the whole map', () => {
	const whole = new Map(town().houses.map((h) => [h.i, h]));
	const c = town().arrays as unknown as Baked;
	let [corners, off] = [0, 0];
	// The centre, a slope with gateways, and the edge of the map.
	const some = [tileAt(0, 0), tileAt(-300, -100), tileAt(900, 900), [...tiles().keys()][0]!];
	for (const id of some) {
		const tile = opened(id);
		tile.houses.forEach((h, k) => {
			const theirs = shapesOf(whole.get(tile.known.ids[k]!)!, c);
			shapesOf(h, tile.baked).forEach((soup, n) => {
				const [a, b] = [soup.geometry(), theirs[n]!.geometry()];
				// Where a floor ends within a hair of a wall, the same wall may be cut in another order.
				expect(Math.abs(areaOf(a) - areaOf(b))).toBeLessThan(0.02);
				off += unlike(a, b);
				corners += soup.corners;
			});
		});
	}
	expect(corners).toBeGreaterThan(150_000);
	expect(off / corners).toBeLessThan(0.02);
});

const stored = (name: string): Uint8Array<ArrayBuffer> =>
	new Uint8Array(gunzipSync(readFileSync(new URL(`../assets/tiles/${name}.bin`, import.meta.url))));
test('the files in the repo are what the bake cuts today', () => {
	const old = [...tiles()].filter(
		([id, { arrays, meta }]) => !Buffer.from(stored(id)).equals(Buffer.from(pack(arrays, meta)))
	);
	// Bake them anew if this is not empty: bun munich/bake/tiles/index.ts
	expect(old.map(([id]) => id)).toEqual([]);
	const { arrays, meta } = unpack<FarMeta>(stored('far').buffer);
	const fresh = farFile(town(), [...tiles().keys()]);
	expect(Object.keys(arrays)).toEqual(Object.keys(fresh.arrays));
	for (const [name, list] of Object.entries(fresh.arrays))
		expect(Buffer.from(list!.buffer).equals(Buffer.from(arrays[name]!.slice().buffer))).toBe(true);
	expect(meta.tiles.map(({ id }) => id)).toEqual([...tiles().keys()]);
	// The lid counts with these bytes before anything is built; all of them take half a minute.
	for (const note of meta.tiles.filter((_, k) => k % 12 === 0))
		expect(note).toEqual(noteOf(note.id, tiles().get(note.id)!));
}, 200_000);
