// What a module could take without asking, tried once and kept: memory that nobody counts, shapes
// without end, and work for the page itself, which no watch on the module's own step can see.
import { expect, test } from 'bun:test';
import { PerspectiveCamera } from 'three';
import { MOST, OPS } from '../modules/door/contract';
import { Link, type Line } from '../modules/door/link';
import type { Done } from '../modules/door/player';
import { listen, type Over } from '../modules/door/player';
import { Porter } from '../modules/door/porter';
import { wrongWith } from '../modules/door/reader';
import { game, SIZE, wordFor } from '../modules/hostile/bench';
import { places, wasm } from '../modules/hostile/wasm';
import { GAMES } from '../modules/list';
import type { Firm } from '../modules/play/firm';
import { Patience } from '../modules/play/patience';
import { Room } from '../modules/play/room';

const ARRAY = [0x5e, 0x7e, 1];

test('memory beside the counted one is refused before any of it is taken', () => {
	expect(wrongWith(wasm({}))).toEqual([]);
	// What a compiler makes of a few functions that are called by their place.
	expect(wrongWith(wasm({ tables: [places(40, 40)] }))).toEqual([]);
	const says = (tables: number[][]) => wrongWith(wasm({ tables })).join();
	// 142 bytes that held 672 MB, and 6 kB that would have held 80 GB.
	expect(says([places(10_000_000)])).toMatch(/places/);
	expect(says([places(10_000_000, 10_000_000)])).toMatch(/places/);
	expect(says(Array.from({ length: 1000 }, () => places(10_000_000)))).toMatch(/places/);
	// Small at first, but free to grow; or small, but many.
	expect(says([places(1)])).toMatch(/places/);
	expect(says([places(1, MOST.places + 1)])).toMatch(/places/);
	expect(says([places(1, MOST.places), places(1, 1)])).toMatch(/places/);
	// Arrays and exceptions live outside its memory and can hang on each other without end.
	expect(wrongWith(wasm({ types: [ARRAY] })).join()).toMatch(/things of its own/);
	expect(wrongWith(wasm({ types: [[0x5f, 1, 0x7f, 0]] })).join()).toMatch(/things of its own/);
	expect(wrongWith(wasm({ types: [[0x4e, 1, ...ARRAY]] })).join()).toMatch(/things of its own/);
	expect(wrongWith(wasm({ types: [[0x60, 1, 0x7f, 0]], tags: [[0, 2]] })).length).toBe(1);
});

const BOARD = [6, 24, -1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 3, 64, 64, 0];
/** A shape of so many boards of 4096 triangles each. */
const shape = (id: number, boards: number) => {
	const row = [id, boards, ...Array.from({ length: boards }, () => BOARD).flat()];
	return [OPS.shape, row.length, ...row];
};

test('all shapes together have a most, and there are none after the start', () => {
	const porter = new Porter('play', SIZE);
	const each = 4;
	const fit = Math.floor(MOST.library / (each * 4096));
	const many = Array.from({ length: 60 }, (_, i) => shape(i, each)).flat();
	const { out, broken } = porter.pass(Float64Array.from(many), true);
	expect(broken).toBe(60 - fit);
	expect(out.length).toBe((many.length / 60) * fit);
	expect(porter.told.join()).toMatch(/too many triangles/);
	const late = new Porter('play', SIZE).pass(Float64Array.from(shape(0, 1)));
	expect([late.out.length, late.broken]).toEqual([0, 1]);
});

test('nobody keeps the page busy with things and people who come and go in every step', () => {
	const porter = new Porter('play', SIZE);
	const box = [0, 24, -1, 0, 1, 1, 1, 0, 0.5, 0, 0, 0, 0, 0];
	// At the start all that ever will be there may come at once.
	const crowd = Array.from({ length: MOST.people }, (_, i) => [OPS.person, 5, i, 1, -1, -1, -1]);
	const all = Array.from({ length: MOST.things }, (_, i) => [OPS.thing, 3, i, 0, -1]);
	const start = [OPS.shape, 16, 0, 1, ...box, ...crowd.flat(), ...all.flat()];
	expect(porter.pass(Float64Array.from(start), true).broken).toBe(0);
	const away = [OPS.leave, 1, 0, OPS.gone, 1, 0];
	expect(porter.pass(Float64Array.from(away)).broken).toBe(0);
	const churn = (what: number[], gone: number[], times: number) =>
		porter.pass(Float64Array.from(Array.from({ length: times }, () => [...what, ...gone]).flat()));
	const people = churn([OPS.person, 5, 900, 1, -1, -1, -1], [OPS.leave, 1, 900], 190);
	expect(people.broken).toBeGreaterThan(MOST.broken);
	expect(people.out.length).toBe(MOST.newPeople * 10);
	const things = churn([OPS.thing, 3, 900, 0, -1], [OPS.gone, 1, 900], 290);
	expect(things.broken).toBeGreaterThan(MOST.broken);
	expect(things.out.length).toBe(MOST.newThings * 8);
});

/** What a script answers to its start, as the page gets it. */
async function first(script: string | Uint8Array<ArrayBuffer>): Promise<Done> {
	const all: (Done | Over)[] = [];
	await listen((word) => void all.push(word))(await wordFor(script));
	if ('over' in all[0]!) throw new Error(all[0].over);
	return all[0] as Done;
}

test('the worker lays all shapes in one table, so the page has nothing to build', async () => {
	const { table, shapes } = await first(`play({ start() {
		city.shape('a', [{ kind: 'box', size: [1, 1, 1] }]); city.shape('b', [{ kind: 'ball', size: [1, 1, 1] }]);
		city.thing('b'); } });`);
	expect(shapes.map(({ id }) => id)).toEqual([0, 1]);
	expect(shapes[0]!.first).toBe(0);
	expect(shapes[1]!.first).toBe(shapes[0]!.chunks);
	const chunks = shapes[0]!.chunks + shapes[1]!.chunks;
	// Whole rows of the picture the card reads it from: 32 triangles, 24 numbers each, 4 a row.
	expect(table!.length).toBe(Math.ceil(chunks / 4) * 4 * 32 * 24);
	expect(table!.some(Number.isNaN)).toBe(false);
});

test('our own games stay far below what all shapes may be', async () => {
	for (const { name, runs } of GAMES) {
		if (runs !== 'script') continue;
		const { shapes } = await first(game(name).script);
		const sum = shapes.reduce((all, { triangles }) => all + triangles, 0);
		expect(sum).toBeLessThan(MOST.library / 2);
	}
});

test('a game that keeps the page busy loses its patience, a slow computer alone does not', () => {
	const pictures = (cost: number, long: number) => {
		const patience = new Patience();
		for (let i = 1; i <= 4000; i++) if (!patience.bears(cost, long)) return i;
		return 0;
	};
	expect(pictures(1, 16.7)).toBe(0);
	// Everything ten times slower, the game and the city alike.
	expect(pictures(10, 167)).toBe(0);
	// Crowded, and with nothing else to draw: the page on which a game is tried alone.
	expect(pictures(6, 16.7)).toBe(0);
	// What it was like with people who came and went 190 times a step, and with solid things whose
	// names were kept for ever.
	expect(pictures(167, 184)).toBeWithin(1, 30);
	expect(pictures(36, 53)).toBeWithin(1, 160);
	// One long hitch is nothing.
	const patience = new Patience();
	expect(patience.bears(9000, 9020)).toBe(true);
	for (let i = 0; i < 300; i++) expect(patience.bears(1, 16.7)).toBe(true);
	expect(patience.bears(900, 920)).toBe(true);
});

/** A room whose module is this test. */
function room() {
	const line = { postMessage() {}, terminate() {}, onmessage: null, onerror: null } as Line;
	const link = new Link(line, 60);
	const help = { voice() {}, ready: async () => {}, heard() {}, gives() {} };
	const it = new Room(game('bell').manifest, link, () => 0, 'summer', help);
	let at = -1;
	const says = (...out: number[]) => {
		const more = { shapes: [], broken: 0, took: 0, told: [] };
		line.onmessage!({ data: { step: at++, out: Float64Array.from(out), ...more } });
		for (let i = 0; i < 4; i++) it.update(1 / 60, new PerspectiveCamera());
	};
	return { it, link, says };
}

test('a room whose pictures cost too much is ended by the page', () => {
	const { it, link, says } = room();
	says();
	expect(link.over).toBe(false);
	// The pictures of the city wait for this one: forty milliseconds each, in every one of them.
	const busy = { matrixWorldInverse: 0 } as never as PerspectiveCamera;
	Object.defineProperty(busy, 'projectionMatrix', {
		get() {
			for (const until = performance.now() + 40; performance.now() < until; );
			return new PerspectiveCamera().projectionMatrix;
		}
	});
	Object.assign(busy, { matrixWorldInverse: new PerspectiveCamera().matrixWorldInverse });
	let pictures = 0;
	while (it.update(1 / 60, busy) && pictures < 400) pictures++;
	expect(pictures).toBeLessThan(200);
	expect(link.why).toMatch(/page/);
});

test('what is gone is no longer solid, whether anybody walks there or not', () => {
	const { it, says } = room();
	const { firm } = it as unknown as { firm: Firm };
	const box = [0, 24, -1, 0, 1, 1, 1, 0, 0.5, 0, 0, 0, 0, 0];
	says(OPS.shape, 16, 0, 1, ...box);
	for (let i = 0; i < 20; i++)
		says(...[OPS.solid, 4, 0, i, 1, 1], ...[OPS.gone, 1, i], ...[OPS.solid, 4, 1, i, 1, 1]);
	expect(firm.size).toBe(20);
	for (let i = 0; i < 20; i++) says(OPS.leave, 1, i);
	expect(firm.size).toBe(0);
});
