// The stone of a small city against the whole city's: every building that lies in a file is the one
// that is moulded there, corner by corner, and stops people in the same places. The files are read
// from their folder as a phone gets them, so whoever changes a bridge has to bake again.
import { expect, setDefaultTimeout, test } from 'bun:test';
import type { BufferGeometry } from 'three';
import { type Block, fileOf, SETS } from '../bake/tiles/stone';
import { wet } from '../bake/tiles/stone/riverside';
import { type Body, isPost } from '../engine/body';
import { newTouch, solidsOf } from '../engine/move/solids';
import { tramsOf } from '../engine/riverside';
import { bareOf } from '../engine/riverside/decks';
import { uponShapes } from '../engine/riverside/upon';
import { type Carved, carvedOf, heldBy, openedOf } from '../engine/stream/stone/carver';
import type { FarMeta, NearMeta, Piece } from '../engine/stream/stone/data';
import { type PlainMeta, plainOf } from '../engine/stream/stone/plain';
import { revived } from '../engine/stream/stone/revived';
import { type Sheet, weightOf } from '../engine/stream/contract';
import { once } from './standing/town';
import { asset } from './read';
import { whole } from './stream-ground/map';

setDefaultTimeout(200_000);
const NAMES = Object.keys(SETS);
const blocks = Object.fromEntries(NAMES.map((name) => [name, once(() => SETS[name]!())]));
const far = (set: string) => openedOf(asset<FarMeta>(`tiles/stone/${set}/far`));
const near = (set: string, { name }: Pick<Block, 'name'>) =>
	carvedOf(asset<NearMeta>(`tiles/stone/${set}/${fileOf(name)}`));

/** What a corner tells the shader, read as the card reads it. */
type Corner = { at: number[]; way: number[]; skin: number[]; step: number; tint: number[] };
function* cornersOf(sheets: readonly Sheet[], pieces: readonly Piece[]): Generator<Corner> {
	for (const [k, { rows, index }] of sheets.entries()) {
		const { from, grain } = pieces[k]!;
		const [at, way, skin, tint] = rows.map(({ array }) => array);
		const wide = rows[0]!.size;
		const four = (list: typeof at, v: number) => [...list!.subarray(v * 4, v * 4 + 4)];
		for (const v of index) {
			const [u, w, layer, step] = four(skin, v) as [number, number, number, number];
			yield {
				at: from.map((m, c) => m + at![v * wide + c]! * grain),
				...{ way: four(way, v).slice(0, 3), skin: [u / step, w / step, layer], step },
				tint: four(tint, v)
			};
		}
	}
}
/** Metres a corner lies off at most, close by and from afar: sixty metres away four millimetres are a
 * tenth of a dot of a phone. */
const OFF = { near: 0.0011, far: 0.004 };
/** What differs between a shape and what a file makes of it. */
function compared({ attributes: a, index }: BufferGeometry, own: Generator<Corner>, most: number) {
	const three = (name: string, v: number, many = 3) =>
		[...a[name]!.array.subarray(v * a[name]!.itemSize, v * a[name]!.itemSize + many)] as number[];
	const wrong = { at: 0, way: 0, picture: 0, layer: 0, tint: 0, many: index!.count };
	let first: number[] = [];
	let turns = [0, 0];
	for (let i = 0; i < index!.count; i++) {
		const v = index!.getX(i);
		const { value } = own.next() as { value?: Corner };
		if (!value) return { ...wrong, many: i - index!.count };
		if (three('position', v).some((m, k) => Math.abs(m - value.at[k]!) > most)) wrong.at++;
		if (three('normal', v).some((m, k) => m !== value.way[k])) wrong.way++;
		if (three('aTint', v, 4).some((m, k) => m !== value.tint[k])) wrong.tint++;
		const skin = three('aSkin', v);
		if (skin[2] !== value.skin[2]) wrong.layer++;
		// A triangle may lie whole repeats away in the picture, but all of it.
		if (i % 3 === 0) {
			first = skin;
			turns = [0, 1].map((k) => Math.round(value.skin[k]! - first[k]!));
		}
		const off = [0, 1].map((k) => value.skin[k]! - turns[k]! - skin[k]!);
		if (off.some((m) => Math.abs(m) > 0.51 / value.step)) wrong.picture++;
	}
	if (!own.next().done) wrong.many = -1;
	return wrong;
}

for (const set of NAMES) {
	test(`${set}: from afar every building is the one of the whole city, corner by corner`, () => {
		const { sheets, pieces, each, places } = far(set);
		expect(places.map(({ name }) => name)).toEqual(blocks[set]!().map(({ name }) => name));
		let first = 0;
		blocks[set]!().forEach((block, k) => {
			const [own, told] = [sheets, pieces].map((it) => it.slice(first, first + each[k]!)) as [
				Sheet[],
				Piece[]
			];
			first += each[k]!;
			const shape = block.shape(0);
			expect([block.name, compared(shape, cornersOf(own, told), OFF.far)]).toEqual([
				block.name,
				{ at: 0, way: 0, picture: 0, layer: 0, tint: 0, many: shape.index!.count }
			]);
		});
		expect(first).toBe(sheets.length);
	});

	test(`${set}: so is every one close by, in pieces of a megabyte at most`, () => {
		for (const block of blocks[set]!()) {
			const { sheets, pieces } = near(set, block);
			const shape = block.shape(1);
			expect([block.name, compared(shape, cornersOf(sheets, pieces), OFF.near)]).toEqual([
				block.name,
				{ at: 0, way: 0, picture: 0, layer: 0, tint: 0, many: shape.index!.count }
			]);
			for (const it of sheets) expect(weightOf(it), block.name).toBeLessThan(1.3e6);
		}
	});

	test(`${set}: each stops people where the whole city's does`, () => {
		for (const block of blocks[set]!()) {
			const lots = block.bodies();
			const own = near(set, block);
			expect(own.lots).toEqual([...lots].map(([name, all]) => ({ name, many: all.length })));
			expect([block.name, unlike([...lots.values()].flat(), own)]).toEqual([block.name, []]);
		}
	});

	test(`${set}: what each weighs is what its place says`, () => {
		const { places } = far(set);
		blocks[set]!().forEach((block, k) => {
			const file = asset<NearMeta>(`tiles/stone/${set}/${fileOf(block.name)}`);
			expect([block.name, places[k]!.bytes]).toEqual([block.name, heldBy(file)]);
		});
	});
}

/** Places round some bodies where they and those of a file do not agree. */
function unlike(bodies: readonly Body[], { solids }: Carved): string[] {
	if (!bodies.length) return solids ? ['too many'] : [];
	const whole = solidsOf(bodies);
	// As it comes out of a worker: lists alone.
	const own = revived(structuredClone(solids!));
	const [a, b] = [newTouch(), newTouch()];
	const out: string[] = [];
	for (const [k, body] of bodies.entries()) {
		if (isPost(body) || k % 7) continue;
		const [[x, z]] = body.rings[0] as [[number, number]];
		// Heights are told in millimetres: whoever asks just where a body ends hears one or the other.
		const y = (body.low + body.high) / 2 + 0.0137;
		for (const [dx, dz] of [
			[0.1, 0.05],
			[-0.3, 0.2],
			[0.2, -0.45]
		] as const) {
			const ask = [x + dx, z + dz, 0.25, y - 0.3, y + 0.3] as const;
			const same = whole.stands(...ask, a) === own.stands(...ask, b);
			if (!same && Math.max(a.depth, b.depth) > 0.003) out.push(`${ask[0]}, ${ask[1]}`);
			else if (Math.abs(a.depth - b.depth) > 0.003) out.push(`${ask[0]}, ${ask[1]} is deeper`);
			const ball = whole.holds(x + dx, y, z + dz, 0.2, a) === own.holds(x + dx, y, z + dz, 0.2, b);
			if (!ball && Math.max(a.depth, b.depth) > 0.003) out.push(`${x + dx}, ${z + dz} in the air`);
		}
	}
	return out;
}

test("streets on bridges, the water on the weir and the hill of the temple are the whole city's", () => {
	const { baked, height } = whole();
	const shapes = wet(whole())(() => uponShapes(bareOf(height), tramsOf(baked.streets)));
	const own = plainOf(asset<PlainMeta>('tiles/stone/riverside/upon'));
	expect(own.length).toBe(shapes.length);
	for (const [i, { attributes, index }] of shapes.entries()) {
		const { rows, index: words } = own[i]!;
		expect(rows.map(({ name, size }) => [name, size])).toEqual(
			Object.entries(attributes).map(([name, { itemSize }]) => [name, itemSize])
		);
		expect(Buffer.from(Uint32Array.from(words).buffer)).toEqual(
			Buffer.from(Uint32Array.from(index!.array).buffer)
		);
		for (const { name, array } of rows) {
			const real = attributes[name]!.array;
			let worst = 0;
			for (let k = 0; k < real.length; k++) worst = Math.max(worst, Math.abs(array[k]! - real[k]!));
			expect([i, name, array.length, worst < 0.0004]).toEqual([i, name, real.length, true]);
		}
	}
});
