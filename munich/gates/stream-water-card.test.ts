// Whoever walks along a river has it around them: drawn, cut out of the ground and answering as the
// whole one does. There is room for it everywhere, and nothing is left when one has gone.
import { expect, test } from 'bun:test';
import { WORLD } from '../city/geo';
import { Material } from 'three';
import { apart } from '../engine/eisbach/seam';
import { answers } from '../engine/water/answer';
import { still } from '../engine/water/surface';
import { calm } from '../engine/water/tide';
import { wakes } from '../engine/water/wakes';
import { WATER } from '../engine/stream/budget';
import { NOTHING, weightIn } from '../engine/stream/contract';
import { Basin, ROOM } from '../engine/stream/water/basin';
import { Lists } from '../engine/stream/water/lists';
import { WaterTiles, WATER_KINDS } from '../engine/stream/water/part';
import { toldOf } from '../engine/stream/water/pour';
import { awayFrom } from '../city/tile';
import { ACROSS } from '../engine/water/sheet';
import { Paper, eyeAt, walker } from './stream-ground/paper';
import { poured, said, sheet, tile } from './stream-water/map';

function stage(wave = false) {
	const paper = new Paper();
	const basin = new Basin(paper as never, said().frame);
	const lists = new Lists(said().frame, said().rings, sheet().height, ROOM);
	const veiled = wave ? apart.holds : () => false;
	const ask = {
		drawn: async (id: string) => poured(id, veiled),
		told: async (id: string) => toldOf(tile(id))
	};
	let things = 0;
	const own = { stands: wave, holds: apart.holds };
	const lies = (all: readonly unknown[]) => void (things = all.length);
	const part = new WaterTiles(said().tiles, ask as never, new Material(), basin, lists, own, lies);
	const { keeper, goes } = walker(paper, part, () => part.pour());
	const comes = async (x: number, z: number, above?: number) => {
		await goes(x, z, above);
		while (!basin.still) part.pour();
	};
	return { paper, basin, lists, part, keeper, goes: comes, things: () => things };
}

/** Marienplatz, the English Garden, the Isar, the weir at the museum, the lake. */
const PLACES = [
	[0, 40],
	[1149, -1388],
	[100, 1111],
	[420, 820],
	[1530, -2450]
] as const;

test('water near the eye answers as the whole one, to the millimetre', async () => {
	const it = stage();
	const tide = calm();
	tide.rise = 0.3;
	const [a, b] = [answers(it.lists, tide, wakes), answers(sheet(), tide, wakes)];
	const [mine, whole] = [still(), still()];
	let wet = 0;
	for (const [x, z] of PLACES) {
		await it.goes(x, z);
		const wrong: unknown[] = [];
		for (let k = 0; k < 9000; k++) {
			const [turn, far] = [k * 2.39996, 230 * Math.sqrt(k / 9000)];
			const [px, pz] = [x + Math.cos(turn) * far, z + Math.sin(turn) * far];
			const [here, there] = [a(px, pz, 3, mine), b(px, pz, 3, whole)];
			if (!here !== !there) {
				// On the very line of the shore a tenth of a millimetre decides.
				if ((here ?? there)!.depth > 0.03) wrong.push([px, pz, !!here]);
				continue;
			}
			if (!here || !there) continue;
			wet++;
			const near = (v: number, w: number, by: number) => Math.abs(v - w) <= by;
			if (!near(here.level, there.level, 0.0012) || !near(here.depth, there.depth, 0.0016))
				wrong.push([px, pz]);
			if (!near(here.flowX, there.flowX, 0.03) || !near(here.flowZ, there.flowZ, 0.03))
				wrong.push([px, pz]);
			if (!near(it.lists.bankOf(px, pz), sheet().bankOf(px, pz), 0.026)) wrong.push([px, pz]);
		}
		expect([x, z, wrong.slice(0, 5)]).toEqual([x, z, []]);
	}
	expect(wet).toBeGreaterThan(4000);
}, 60_000);

test('the ground makes room for exactly those squares that are drawn', async () => {
	const it = stage(true);
	const { index, bed } = it.basin.pictures;
	const { wide } = said().frame;
	for (const [x, z] of PLACES.slice(1)) {
		await it.goes(x, z);
		const { data } = it.paper.of(index);
		const seen = new Map<number, number>();
		for (let i = 0; i < data.length; i += 2) if (data[i]! >= 0) seen.set(i / 2, data[i]!);
		expect(seen.size).toBe(it.basin.used);
		for (const [place, slot] of seen) {
			expect(sheet().slots[place]).toBeGreaterThanOrEqual(0);
			expect(data[place * 2 + 1]).toBe(it.basin.bases[slot]!);
		}
		// One square looked at in the picture: the middle of it is what its tile says.
		const [place, slot] = [...seen][Math.floor(seen.size / 2)]!;
		const own = said().tiles.find(({ id }) => tile(id).at.includes(place))!;
		const it_ = poured(own.id, apart.holds);
		const picture = it.paper.of(bed);
		const at = (Math.floor(slot / ACROSS) * 34 + 17) * picture.wide + (slot % ACROSS) * 34 + 17;
		const from = (it_.at.indexOf(place) * 34 * 34 + 17 * 34 + 17) * 4;
		expect([...picture.data.subarray(at * 4, at * 4 + 4)]).toEqual([
			...it_.bed.subarray(from, from + 4)
		]);
		expect(place % wide).toBeLessThan(wide);
	}
}, 60_000);

test('there is room for all that is near, wherever somebody stands', () => {
	const { tiles } = said();
	const squares = new Map(tiles.map(({ id }) => [id, tile(id).at.length]));
	const [drawn, known] = WATER_KINDS;
	const most = { squares: 0, card: 0, page: 0 };
	for (let x = WORLD.minX; x <= WORLD.maxX; x += 64)
		for (let z = WORLD.minZ; z <= WORLD.maxZ; z += 64) {
			// What stands is kept a little longer than it would be fetched.
			const near = (kind: typeof drawn) =>
				tiles.filter((it) => awayFrom(it.box, x, z) < kind!.reach(eyeAt(x, z), it.id) * 1.12);
			const sum = (all: typeof tiles, by: (it: (typeof tiles)[number]) => number) =>
				all.reduce((n, it) => n + by(it), 0);
			const [seen, told] = [near(drawn), near(known)];
			most.squares = Math.max(
				most.squares,
				sum(seen, ({ id }) => squares.get(id)!)
			);
			most.card = Math.max(
				most.card,
				sum(seen, (it) => weightIn(it, 'drawn').card)
			);
			const page = sum(seen, (it) => weightIn(it, 'drawn').page);
			most.page = Math.max(most.page, page + sum(told, (it) => weightIn(it, 'told').page));
		}
	console.log('most at a place', most);
	expect(most.squares).toBeLessThanOrEqual(ROOM);
	expect(most.card).toBeLessThanOrEqual(WATER.card);
	expect(most.page).toBeLessThanOrEqual(WATER.page);
});

test('a tile that finds no room waits, and is there when another has gone', () => {
	const basin = new Basin(new Paper() as never, said().frame);
	const all = said().tiles.filter(({ id }) => tile(id).at.length > 30);
	let many = 0;
	const [first, ...rest] = all.filter(({ id }) => {
		many += tile(id).at.length;
		return many - tile(id).at.length <= ROOM;
	});
	for (const { id } of [first!, ...rest])
		basin.add(
			id,
			poured(id, () => false)
		);
	const pour = () => {
		for (let k = 0; k < 200; k++) basin.pour();
	};
	pour();
	const last = rest.at(-1)!.id;
	expect([many > ROOM, basin.has(last), basin.still]).toEqual([true, false, false]);
	basin.delete(first!.id);
	pour();
	expect([basin.has(last), basin.still]).toEqual([true, true]);
	expect(basin.used).toBeLessThanOrEqual(ROOM);
});

test('where no river is near its pictures are not on the card', async () => {
	const it = stage();
	const read: unknown[] = [];
	it.basin.onPictures = (now) => void read.push(now.bed);
	const gone: string[] = [];
	const { flow, bed } = it.basin.pictures;
	flow.addEventListener('dispose', () => void gone.push('flow'));
	bed.addEventListener('dispose', () => void gone.push('bed'));
	await it.goes(100, 1111);
	expect([read.at(-1) === bed, gone]).toEqual([true, []]);
	await it.goes(0, 40);
	expect(gone).toEqual(['flow', 'bed']);
	const { width, height } = (read.at(-1) as typeof bed).image;
	expect([width, height]).toEqual([1, 1]);
	await it.goes(1149, -1388);
	expect(read.at(-1) === bed).toBeTrue();
}, 60_000);

test('the lid holds, and coming home leaves nothing behind', async () => {
	const it = stage();
	const held = () => [
		it.paper.card,
		it.basin.used,
		it.lists.many,
		it.part.size,
		it.part.object.children.length,
		it.things()
	];
	const round = async () => {
		for (const [x, z] of PLACES.slice(1)) {
			await it.goes(x, z);
			expect(it.keeper.worst.card).toBeLessThanOrEqual(WATER.card);
			expect(it.keeper.worst.page).toBeLessThanOrEqual(WATER.page);
			expect(it.part.object.children.every(({ visible }) => visible)).toBeTrue();
			expect(it.paper.card).toBe(it.keeper.taken.card);
			console.log(x, z, 'water', it.keeper.taken, 'squares', it.basin.used, 'walls', it.paper.card);
		}
		await it.goes(0, 40);
		return held();
	};
	const before = await round();
	expect(await round()).toEqual(before);
	it.keeper.dispose();
	expect(held()).toEqual([0, 0, 0, 0, 0, 0]);
	expect(it.keeper.taken).toEqual(NOTHING);
	expect([...it.lists.slots].every((slot) => slot < 0)).toBeTrue();
	const { data } = it.paper.of(it.basin.pictures.index);
	expect(data.filter((_, i) => i % 2 === 0).every((slot) => slot === -1)).toBeTrue();
}, 60_000);
