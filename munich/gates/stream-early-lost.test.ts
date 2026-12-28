// A tab that stays open longer than a release lasts asks for tiles that no longer exist. It keeps
// the coarse houses there, asks no second time, and somebody can still walk and is still stopped.
import { afterAll, expect, test } from 'bun:test';
import { Object3D } from 'three';
import type { TileNote } from '../engine/stream/contract';
import type { Eye, Part } from '../engine/stream/contract';
import { Keeper } from '../engine/stream/keeper';
import { isLost, Tries } from '../engine/stream/lost';
import { type Addresses, Mason } from '../engine/stream/houses/mason';
import { TILES } from '../page/files';

const eye: Eye = { x: 0, z: 0, above: 2, ahead: [0, -1], speed: [0, 0] };
const breath = () => new Promise((done) => setTimeout(done));

/** Three tiles, one of which answers with an error. */
function town(error: Error) {
	const asked: string[] = [];
	const box = (x: number) => ({ minX: x, maxX: x + 10, minZ: 0, maxZ: 10 });
	const tiles: TileNote[] = ['a', 'b', 'c'].map((id, i) => ({
		...{ id, box: box(i * 20) },
		bytes: { body: 100, trim: 10 }
	}));
	const part: Part = {
		...{ name: 'town', tiles },
		kinds: [
			{ name: 'body', reach: () => 900 },
			{ name: 'trim', reach: () => 900, on: 'body' }
		],
		async build(id, kind) {
			asked.push(`${id} ${kind}`);
			if (id === 'b') throw error;
			return [];
		},
		dress: () => new Object3D(),
		shown() {},
		gone() {}
	};
	return { part, asked };
}
function* sent(): Generator<number> {}

test('what is gone for good is asked for once, and all the rest still comes', async () => {
	const { part, asked } = town(new Error('Error: tiles/b.7f3a.bin answered 404'));
	const keeper = new Keeper([part], sent);
	for (let time = 0; time < 600_000; time += 500) {
		keeper.update(eye, time);
		await breath();
	}
	// Its trim was asked for together with it, before either could answer.
	expect(asked.filter((it) => it.startsWith('b'))).toEqual(['b body', 'b trim']);
	for (const it of ['a', 'c'])
		for (const kind of ['body', 'trim']) expect(keeper.shows(`${it} town ${kind}`)).toBe(true);
	expect(keeper.lost).toBe(2);
	// Nothing is on its way and nothing is waited for: whoever asks hears that all has come.
	expect(keeper.settled(eye)).toBe(true);
	expect(keeper.taken).toEqual({ card: 220, page: 0 });
});

test('a net that drops is tried again, seldomer and seldomer, and at once when it is back', async () => {
	const { part, asked } = town(new Error('TypeError: Failed to fetch'));
	const keeper = new Keeper([part], sent);
	const run = async (from: number, to: number) => {
		for (let time = from; time < to; time += 500) {
			keeper.update(eye, time);
			await breath();
		}
		return asked.filter((it) => it.startsWith('b')).length;
	};
	expect(await run(0, 30_000)).toBeGreaterThan(2);
	const before = asked.length;
	await run(30_000, 630_000);
	// Its body and its trim, about once a minute each.
	expect(asked.length - before).toBeLessThan(22);
	expect(keeper.lost).toBe(0);
	const last = asked.length;
	keeper.tries.forget();
	await run(630_000, 631_000);
	expect(asked.length).toBeGreaterThan(last);
});

test('a lost file is told from a dropped line', () => {
	expect(isLost('Error: https://x/a.bin answered 404')).toBe(true);
	expect(isLost(new Error('a.bin answered 410'))).toBe(true);
	expect(isLost(new Error('this is no file of the city'))).toBe(true);
	expect(isLost(new Error('a.bin answered 503'))).toBe(false);
	expect(isLost(new TypeError('Failed to fetch'))).toBe(false);
	const tries = new Tries();
	tries.missed('a', new Error('a.bin answered 404'), 0);
	expect(tries.may('a', 1e12)).toBe(false);
});

const folder = new URL('../assets/tiles/', import.meta.url);
const [first, second] = TILES.filter((id) => id !== 'far');
const host = Bun.serve({
	port: 0,
	fetch: ({ url }) => {
		const name = url.split('/').pop()!;
		if (name === `${first}.bin`) return new Response('gone', { status: 404 });
		return new Response(Bun.file(new URL(name, folder)));
	}
});
afterAll(() => host.stop(true));

test('the houses of a lost tile still stand as walls, and no relief is missing beside it', async () => {
	const mason = new Mason();
	const files = Object.fromEntries(TILES.map((id) => [id, `${host.url}${id}.bin`])) as Addresses;
	const { tiles } = await mason.open(files);
	expect((await mason.standing(first!)).many.length).toBeGreaterThan(3);
	expect((await mason.standing(second!)).many.length).toBeGreaterThan(3);
	expect(mason.build(first!, 'body')).rejects.toThrow('404');
	const { box } = tiles.find(({ id }) => id === first)!;
	const sheets = await mason.relief(box.maxX - 5, (box.minZ + box.maxZ) / 2, 4e6, []);
	expect(Array.isArray(sheets)).toBe(true);
});
