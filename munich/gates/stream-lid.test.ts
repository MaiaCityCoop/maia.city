// Whoever decides what streams (engine/stream/keeper.ts) keeps under its lid at every moment, never
// leaves a hole where something goes or comes, and has nothing left when it is put away.
import { expect, test } from 'bun:test';
import { Object3D } from 'three';
import { boxOf, tilesIn } from '../city/tile';
import {
	type Around,
	type Eye,
	type Kind,
	NOTHING,
	type Part,
	type Sheet,
	type TileNote,
	type Weight
} from '../engine/stream/contract';
import { BUILT, GREEN, GROUND, POT, RIVERSIDE, WATER } from '../engine/stream/budget';
import { Keeper, type Limits } from '../engine/stream/keeper';
import { Rows } from '../engine/stream/rows';
import { fitting, wishesOf } from '../engine/stream/wishes';

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const KINDS: Kind[] = [
	{ name: 'body', reach: () => 900, first: 200 },
	{ name: 'trim', reach: () => 420, on: 'body' }
];
const sheet = (bytes: number): Sheet => ({
	rows: [{ name: 'position', array: new Uint8Array(bytes), size: 1 }],
	index: new Uint16Array(0),
	ball: [0, 0, 0, 1]
});

/** A part of paper: it knows what is seen of every tile, and what lies on its card. */
class Paper implements Part {
	readonly name = 'paper';
	readonly kinds = KINDS;
	readonly tiles: TileNote[];
	readonly seen = new Map<string, Set<string>>();
	card = 0;
	peak = 0;
	sheets = 0;
	/** How often the thing around the eye was asked for. */
	asked = 0;
	breaks = false;
	constructor() {
		const next = dice(3);
		this.tiles = tilesIn().map((id) => ({
			...{ id, box: boxOf(id) },
			bytes: { body: Math.round(2e5 + next() * 1.6e6), trim: Math.round(next() * 1.2e6) }
		}));
	}
	async build(tile: string, kind: string): Promise<Sheet[]> {
		await new Promise((done) => setTimeout(done));
		if (this.breaks) throw new Error('no net');
		return [sheet(this.tiles.find(({ id }) => id === tile)!.bytes[kind]! as number)];
	}
	dress(_: string, sheets: Sheet[]): Object3D {
		const object = new Object3D();
		object.userData.bytes = sheets[0]!.rows[0]!.array.byteLength;
		return object;
	}
	/** Something that is only there around the eye, of another weight wherever one stands. */
	readonly around: Around = {
		...{ above: 45, step: 14, most: 2e6 },
		build: async (x, z) => {
			await new Promise((done) => setTimeout(done));
			this.asked++;
			if (this.breaks) throw new Error('no net');
			return [sheet(Math.round(1e6 + 1e6 * Math.sin(x * 0.05 + z * 0.03)))];
		},
		dress: (sheets) => this.dress('', sheets),
		weight: ({ userData }) => userData.bytes,
		shown: () => {},
		gone: ({ userData }) => void (this.card -= userData.sent ? userData.bytes : 0),
		refused: () => {}
	};
	*send({ userData }: Object3D): Generator<number, void> {
		userData.sent = true;
		this.card += userData.bytes;
		this.sheets++;
		this.peak = Math.max(this.peak, this.card);
		yield userData.bytes;
	}
	shown(tile: string, kind: string): void {
		const kinds = this.seen.get(tile) ?? new Set();
		this.seen.set(tile, kinds.add(kind));
		// A gutter without a wall would hang in the air.
		if (kind === 'trim') expect(kinds.has('body')).toBe(true);
	}
	gone(tile: string, kind: string, { userData }: Object3D, seen: boolean): void {
		this.card -= userData.sent ? userData.bytes : 0;
		if (!seen) return;
		this.seen.get(tile)!.delete(kind);
		if (kind === 'body') expect(this.seen.get(tile)!.size).toBe(0);
	}
}
const eye = (x: number, z: number, speed: Eye['speed'] = [0, 0], above = 2): Eye => ({
	...{ x, z, above, speed },
	ahead: [0, -1]
});
const breath = () => new Promise<void>((done) => setTimeout(done));
const CARD = 9e6;
const kept = (limits: Partial<Limits> = {}) => {
	const part = new Paper();
	const all = { card: CARD, page: 0, asked: 2, bytes: 1e6, spare: 1000, ...limits };
	return { part, keeper: new Keeper([part], (it) => part.send(it), all) };
};
/** Stands there until all that is wanted has come. */
async function settles(keeper: Keeper, at: Eye, time: { now: number }): Promise<void> {
	for (let k = 0; k < 400; k++) {
		keeper.update(at, (time.now += 500));
		await breath();
		if (k > 3 && keeper.settled(at)) return;
	}
	throw new Error('it never came to rest');
}

test('the lid holds through a walk, a flight and jumps, and the nearest comes first', async () => {
	const { part, keeper } = kept();
	const next = dice(5);
	const time = { now: 0 };
	let [x, z] = [0, 0];
	for (let k = 0; k < 3000; k++) {
		if (next() < 0.01) [x, z] = [(next() - 0.5) * 5000, (next() - 0.5) * 5000];
		const speed = k % 1000 < 500 ? 4 : 40;
		z -= speed / 4;
		if (z < -2500) z = 2500;
		// Up over the roofs and down again: there the relief goes, and here it wants its room back.
		const above = k % 40 < 30 ? 2 : 60;
		keeper.update(eye(x, z, [0, -speed], above), (time.now += 30));
		expect(keeper.worst.card).toBeLessThanOrEqual(CARD);
		await breath();
		expect(part.card).toBeLessThanOrEqual(CARD);
	}
	expect(part.peak).toBeLessThanOrEqual(CARD);
	expect(part.peak).toBeGreaterThan(CARD * 0.7);
	await settles(keeper, eye(300, 300), time);
	const here = tilesIn({ minX: 300, minZ: 300, maxX: 300, maxZ: 300 })[0]!;
	expect([...part.seen.get(here)!].sort()).toEqual(['body', 'trim']);
});

test('coming home leaves nothing behind, and nothing stays when it is put away', async () => {
	const { part, keeper } = kept();
	const time = { now: 0 };
	await settles(keeper, eye(0, 40), time);
	const [card, seen] = [part.card, [...part.seen].filter(([, kinds]) => kinds.size).length];
	await settles(keeper, eye(800, -1950), time);
	await settles(keeper, eye(0, 40), time);
	expect(part.card).toBe(card);
	expect([...part.seen].filter(([, kinds]) => kinds.size).length).toBe(seen);
	expect(keeper.waiting).toBe(0);
	keeper.update(eye(2000, 2000), (time.now += 500));
	keeper.dispose();
	await breath();
	await breath();
	expect([part.card, keeper.taken, keeper.waiting]).toEqual([0, NOTHING, 0]);
});

test('what did not come is asked for again after a while', async () => {
	const { part, keeper } = kept();
	part.breaks = true;
	const time = { now: 0 };
	for (let k = 0; k < 6; k++) {
		keeper.update(eye(0, 0), (time.now += 500));
		await breath();
		await breath();
	}
	expect([part.card, part.seen.size]).toEqual([0, 0]);
	// Three seconds without a net are no reason to ask in every frame.
	expect(part.asked).toBe(1);
	part.breaks = false;
	time.now += 5000;
	await settles(keeper, eye(0, 0), time);
	expect(part.card).toBeGreaterThan(CARD * 0.5);
	expect(keeper.taken.card).toBeLessThanOrEqual(CARD);
});

test('a frame that has sent enough leaves the rest to the next one', async () => {
	const { part, keeper } = kept({ bytes: 1 });
	const time = { now: 0 };
	let last = 0;
	for (let k = 0; k < 60; k++) {
		keeper.update(eye(0, 0), (time.now += 500));
		await breath();
		expect(part.sheets - last).toBeLessThanOrEqual(1);
		last = part.sheets;
	}
	expect(last).toBeGreaterThan(4);
});

test('rows that are given back are given out again, side by side as one', () => {
	const rows = new Rows(10);
	const [a, b, c] = [rows.take(3), rows.take(4), rows.take(3)];
	expect(() => rows.take(1)).toThrow('no 1 rows left');
	rows.give(a, 3);
	rows.give(c, 3);
	expect(() => rows.take(4)).toThrow();
	rows.give(b, 4);
	expect([rows.take(10), rows.used]).toEqual([0, 10]);
});

/** A place as the page builds it: it takes a while, and is told if nobody wants it any more. */
class Place implements Part {
	readonly here = true;
	readonly kinds: Kind[] = [{ name: 'place', reach: () => 500 }];
	readonly tiles: TileNote[];
	readonly done: (() => void)[] = [];
	readonly told: string[] = [];
	constructor(
		readonly name: string,
		[x, z]: readonly [number, number],
		weight: Weight
	) {
		const box = { minX: x - 9, maxX: x + 9, minZ: z - 9, maxZ: z + 9 };
		this.tiles = [{ id: name, box, spots: [[x, z]], bytes: { place: weight } }];
	}
	async build(_: string, __: string, still: () => boolean): Promise<Object3D> {
		this.told.push('asked');
		await new Promise<void>((done) => this.done.push(done));
		if (!still()) this.told.push('cleared');
		return new Object3D();
	}
	shown = () => void this.told.push('shown');
	gone = () => void this.told.push('gone');
}
const send = function* (): Generator<number, void> {};

test('the page builds one place at a time, and arrays count as the card does', async () => {
	const [near, far] = [
		new Place('near', [0, 0], { card: 2, page: 6 }),
		new Place('far', [90, 0], { card: 2, page: 6 })
	];
	const limits = { card: 9, page: 9, asked: 2, bytes: 1e6, spare: 1000 };
	const keeper = new Keeper([far, near], send, limits);
	keeper.update(eye(0, 0), 0);
	expect([near.told, far.told, keeper.taken]).toEqual([['asked'], [], { card: 2, page: 6 }]);
	near.done[0]!();
	await breath();
	keeper.update(eye(0, 0), 500);
	keeper.update(eye(0, 0), 1000);
	// There is room on the card for both and none in the page.
	expect([near.told, far.told]).toEqual([['asked', 'shown'], []]);
	keeper.limits.page = 12;
	keeper.update(eye(0, 0), 1500);
	expect(far.told).toEqual(['asked']);
	expect(keeper.worst.page).toBe(12);
});

test('a place given up while it is being built is cleared by its builder, and begun anew', async () => {
	const place = new Place('here', [0, 0], { card: 2, page: 2 });
	const limits = { card: 9, page: 9, asked: 2, bytes: 1e6, spare: 1000 };
	const keeper = new Keeper([place], send, limits);
	keeper.update(eye(0, 0), 0);
	keeper.update(eye(900, 0), 500);
	// Back before it was done: half of it is no longer wanted by anybody, all of it is.
	keeper.update(eye(0, 0), 1000);
	expect(place.told).toEqual(['asked']);
	place.done[0]!();
	await breath();
	expect([place.told, keeper.taken]).toEqual([['asked', 'cleared'], NOTHING]);
	keeper.update(eye(0, 0), 1500);
	place.done[1]!();
	await breath();
	keeper.update(eye(0, 0), 2000);
	expect(place.told).toEqual(['asked', 'cleared', 'asked', 'shown']);
	keeper.update(eye(900, 0), 2500);
	expect([place.told.at(-1), keeper.taken]).toEqual(['gone', NOTHING]);
});

test('a part keeps to its own share, and leaves the others theirs', () => {
	const mine = new Paper();
	const most = { card: 3e6, page: 0 };
	const own = Object.assign(new Paper(), { name: 'other', most });
	const list = fitting(wishesOf([mine, own], eye(0, 0)), { card: 9e6, page: 0 });
	const of = (part: Part) =>
		list.filter((it) => it.part === part).reduce((sum, it) => sum + it.weight.card, 0);
	expect(of(own)).toBeLessThanOrEqual(most.card);
	expect(of(own)).toBeGreaterThan(0);
	expect(of(mine)).toBeGreaterThan(most.card);
	expect(of(mine) + of(own)).toBeLessThanOrEqual(9e6);
	// What a part holds besides, as the relief of the walls, comes out of the same share.
	const aside = new Map<Part, Weight>([[own, { card: 2.9e6, page: 0 }]]);
	const less = fitting(wishesOf([own], eye(0, 0)), { card: 9e6, page: 0 }, aside);
	expect(less.reduce((sum, it) => sum + it.weight.card, 0)).toBeLessThanOrEqual(0.1e6);
});

test('the lid is the sum of the lines of its table, each of them counted once', () => {
	const lines = [BUILT, GREEN, GROUND, WATER, RIVERSIDE];
	const sum = (of: keyof Weight) => lines.reduce((all, line) => all + line[of], 0);
	expect([POT.card, POT.page]).toEqual([sum('card'), sum('page')]);
});
