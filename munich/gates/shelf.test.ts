// The bodies and clothes of the city, the river, the fair and its tents are the same: they lie on
// the graphics card once, whoever dresses people from them.
import { expect, test } from 'bun:test';
import { DataTexture } from 'three';
import { Library, type Packed, SHELF } from '../engine/people/library';
import { Shelf } from '../engine/render/shelf';

const model = (chunks: number, value: number): Packed => ({
	triangles: chunks * 32,
	data: new Float32Array(chunks * 96 * 8).fill(value)
});

test('two chests of clothes have one table, and each finds its own in it', () => {
	const [coat, hat, stein] = [model(3, 1), model(1, 2), model(2, 3)];
	const [city, fair] = [new Library(SHELF), new Library(SHELF)];
	for (const it of [coat, hat]) city.add(it);
	const table = city.texture();
	const read = (library: Library, id: number) =>
		(table.image.data as unknown as Float32Array)[library.pieces[id]!.first * 96 * 8];
	expect([read(city, 0), read(city, 1)]).toEqual([1, 2]);
	const before = city.pieces.map((piece) => piece.first);
	for (const it of [hat, stein, coat]) fair.add(it);
	const version = table.version;
	expect(fair.texture()).toBe(table);
	expect(table.version, 'the longer table goes to the card').toBeGreaterThan(version);
	expect([0, 1, 2].map((id) => read(fair, id))).toEqual([2, 3, 1]);
	expect([read(city, 0), read(city, 1)]).toEqual([1, 2]);
	expect(city.pieces.map((piece) => piece.first)).toEqual(before);
	// What both have lies there once.
	expect(fair.pieces[0]!.first).toBe(city.pieces[1]!.first);
	expect(fair.pieces[2]!.first).toBe(city.pieces[0]!.first);
	for (const library of [city, fair]) expect(library.pieces.every((p) => p.chunks > 0)).toBe(true);
	table.dispose();
	table.dispose();
});

test('the table leaves the card when the last chest is closed, and not before', () => {
	const shelf = new Shelf(8, (data, width, height) => new DataTexture(data, width, height));
	shelf.put(new Float32Array(40).fill(4));
	const table = shelf.texture();
	let gone = 0;
	table.addEventListener('dispose', () => gone++);
	expect(shelf.texture()).toBe(table);
	table.dispose();
	expect(gone).toBe(0);
	table.dispose();
	expect(gone).toBe(1);
	const next = shelf.texture();
	expect(next).not.toBe(table);
	expect((next.image.data as unknown as Float32Array)[39]).toBe(4);
});

test('a library of its own keeps to itself', () => {
	const own = new Library();
	own.add(model(2, 5));
	expect(own.pieces[0]!.first).toBe(0);
	expect(own.texture()).not.toBe(new Library().texture());
});
