// The bodies and clothes of the city, the river, the fair and its tents are the same: they lie on
// the graphics card once, whoever dresses people from them.
import { expect, test } from 'bun:test';
import { DataTexture } from 'three';
import { Folded } from '../engine/people/folded';
import { CORNERS, Library, type Packed, SHELF } from '../engine/people/library';
import { MODELS } from '../engine/people/pieces';
import { Shelf } from '../engine/render/shelf';

const model = (chunks: number, value: number): Packed => ({
	triangles: chunks * 32,
	data: new Float32Array(chunks * 96 * 8).fill(value)
});

/** Reads a corner of a table in which models lie folded, as the graphics card does (READ_LIBRARY). */
function cornerIn(table: DataTexture, corner: number): Float32Array {
	const data = table.image.data as unknown as Float32Array;
	return data.subarray(data[corner]! * 8, data[corner]! * 8 + 8);
}

test('two chests of clothes have one table, and each finds its own in it', () => {
	const [coat, hat, stein] = [model(3, 1), model(1, 2), model(2, 3)];
	const [city, fair] = [new Library(SHELF), new Library(SHELF)];
	for (const it of [coat, hat]) city.add(it);
	const table = city.texture();
	const read = (library: Library, id: number) =>
		cornerIn(table, library.pieces[id]!.first * CORNERS)[0];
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

/** The numbers an object holds itself, in bytes. */
const holds = (it: object) =>
	Object.values(it).reduce((n, v) => n + (ArrayBuffer.isView(v) ? v.byteLength : 0), 0);

test('the page keeps the models of the people folded up, and not one bit of them is lost', () => {
	const all = MODELS.flatMap(({ make, small, closest }) => [
		...[make(true), make(false)],
		...(small ? [small()] : []),
		...(closest ? [make('closest')] : [])
	]);
	const [flat, kept] = [
		all.reduce((n, m) => n + m.data.byteLength, 0),
		all.reduce((n, m) => n + holds(m), 0)
	];
	expect(flat, 'all of them in the table').toBeGreaterThan(15e6);
	expect(kept, 'the same in the page').toBeLessThan(flat * 0.3);
	const some = Float32Array.from(
		{ length: 96 * 8 },
		(_, i) => Math.sin(Math.floor(i / 8) % 7) * (i % 8)
	);
	some[9] = -0;
	const bits = (of: Float32Array) => [...new Uint32Array(of.buffer, of.byteOffset, of.length)];
	expect(bits(new Folded(32, some).data)).toEqual(bits(some));
	const [own, table] = [new Library(), new Float32Array(2 * 96 * 8)];
	own.add(new Folded(32, some));
	own.add({ triangles: 32, data: some });
	for (const at of [0, some.length]) table.set(some, at);
	const laid = own.texture().image.data as unknown as Float32Array;
	expect(bits(laid.subarray(0, table.length))).toEqual(bits(table));
});

test('models lie folded on the card too: a third of the bytes, and every corner is the same', () => {
	const chest = new Library(SHELF);
	const all = MODELS.flatMap(({ make, closest }) =>
		[make(false), make(true)].concat(closest ? [make('closest')] : [])
	);
	for (const model of all) chest.add(model);
	const table = chest.texture();
	const flat = all.reduce((n, { data }) => n + data.byteLength, 0);
	expect((table.image.data as unknown as Float32Array).byteLength).toBeLessThan(flat * 0.4);
	const bits = (of: Float32Array) => [...new Uint32Array(of.slice().buffer)];
	for (const [id, model] of all.entries()) {
		const { data } = model;
		const { first, chunks } = chest.pieces[id]!;
		expect(chunks * CORNERS * 8).toBe(data.length);
		// Every seventh is enough: a wrong place would show at the first of them.
		for (let k = id % 7; k < chunks * CORNERS; k += 7)
			expect(bits(cornerIn(table, first * CORNERS + k))).toEqual(
				bits(data.subarray(k * 8, k * 8 + 8))
			);
	}
	table.dispose();
}, 60_000);

test('whoever comes again with the same things finds them where they lay', () => {
	const numbers = (seed: number) =>
		Float32Array.from({ length: 96 * 8 }, (_, i) => ((i * seed) % 7) + (i % 3 ? 0 : 0.5));
	const shelf = new Shelf(8, (data, width, height) => new DataTexture(data, width, height));
	const [coat, hat] = [
		shelf.put(new Folded(32, numbers(2))),
		shelf.put(new Folded(32, numbers(5)))
	];
	const table = shelf.texture();
	const { version } = table;
	// A part that is built anew makes its models anew: other objects, and the very same numbers.
	expect(shelf.put(new Folded(32, numbers(5)))).toBe(hat);
	expect(shelf.put(new Folded(32, numbers(2)))).toBe(coat);
	expect(shelf.texture(), 'nothing new lies there').toBe(table);
	expect(table.version, 'and nothing goes to the card').toBe(version);
	const almost = numbers(5);
	almost[700] = 0.25;
	expect(shelf.put(new Folded(32, almost)), 'one number is another thing').toBe(2 * 96 * 8);
});
