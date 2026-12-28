// The models of measured people are three times the work of the grown ones. The page has them made
// beside itself: they are the very same as those made here, and whoever opens a wardrobe finds all
// of them ready. Without that script nothing is missing, it only takes longer.
import './folk/measured';
import { beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { sleeves } from '../engine/lake/sleeves';
import { Folded } from '../engine/people/folded';
import { Library, type Packed, pack } from '../engine/people/library';
import { lay, listen, made } from '../engine/people/made';
import { givePeople, openPeople, peopleMade } from '../engine/people/measured';
import { makeAside } from '../engine/aside';
import { read } from '../engine/people/measured/file';
import type { Word } from '../engine/maker';
import { armsOf, legsOf, trunkOf } from '../engine/people/models/body';
import { hairOf, headOf } from '../engine/people/models/head';
import type { Shape } from '../engine/people/models/shape';
import { smallLegs } from '../engine/people/models/small';
import { makerScript, pageScripts } from '../page/build';

const plain = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
const bytes = () =>
	plain.buffer.slice(plain.byteOffset, plain.byteOffset + plain.byteLength) as ArrayBuffer;
const words: Word[] = [];
const models = new Map<string, Packed>();

beforeAll(async () => {
	const worker = new Worker(new URL('../engine/maker.ts', import.meta.url).href);
	await new Promise<void>((done, fail) => {
		worker.onerror = (e) => fail(new Error(e.message));
		worker.onmessage = ({ data }: MessageEvent<Word>) => {
			words.push(data);
			if (typeof data !== 'string') models.set(data[0], Folded.again(data[1]));
			else if (data === 'done') done();
		};
		worker.postMessage(read(bytes()));
	});
	worker.terminate();
}, 100_000);

describe('people made beside the page', () => {
	test('are corner by corner those made here', () => {
		const here: Record<string, () => Shape> = {
			'jacket closest': () => trunkOf('jacket', 'closest', 'man'),
			'dress-w true': () => trunkOf('dress', true, 'woman'),
			'trousers false': () => legsOf('trousers', false, 'man'),
			'long-w closest': () => armsOf('long', 'closest', 'woman'),
			'hair-short true': () => hairOf('short', true),
			'hair-long closest': () => hairOf('long', 'closest'),
			'head-3 closest': () => headOf('closest', 3),
			'small trousers true': () => smallLegs('trousers', 'man')
		};
		for (const [name, make] of Object.entries(here)) {
			const { triangles, data } = pack(make());
			const theirs = models.get(name)!;
			expect([name, theirs.triangles]).toEqual([name, triangles]);
			expect([
				name,
				Buffer.compare(Buffer.from(theirs.data.buffer), Buffer.from(data.buffer))
			]).toEqual([name, 0]);
		}
	});

	test('come with the city first, then what the water, the fair and the stadium add', () => {
		const names = words.map((word) => (typeof word === 'string' ? word : word[0]));
		const city = names.slice(0, names.indexOf('dressed'));
		const special = /^(rowing|fair|fan) /;
		expect(city.length).toBeGreaterThan(400);
		expect(city.filter((name) => special.test(name))).toEqual([]);
		const later = names.slice(city.length + 1).map((name) => special.exec(name)?.[1] ?? name);
		expect([...new Set(later)]).toEqual(['rowing', 'fair', 'fan', 'done']);
	});
});

describe('the page', () => {
	test('finds nothing left to make when it opens a wardrobe', async () => {
		for (const [name, model] of models) lay(name, model);
		const own: string[] = [];
		listen((name, model) => void (models.get(name) === model || own.push(name)));
		const { Wardrobe } = await import('../engine/people/wardrobe');
		const { FairWardrobe } = await import('../engine/wiesn/crowd/clothes');
		const { FanWardrobe } = await import('../engine/stadium/crowd/things');
		sleeves();
		for (const Opened of [Wardrobe, FairWardrobe, FanWardrobe]) new Opened(new Library());
		listen(() => {});
		expect(own).toEqual([]);
	});

	test('makes them itself where nobody else can, and keeps no late one', async () => {
		const own = { triangles: 1, data: new Float32Array(8) };
		expect(made('a hat nobody sent', () => own)).toBe(own);
		lay('a hat nobody sent', { triangles: 2, data: new Float32Array(8) });
		expect(made('a hat nobody sent', () => own)).toBe(own);
		const [{ Worker: kept }, { warn }] = [globalThis, console];
		const said: string[] = [];
		console.warn = (...all) => void said.push(all.join(' '));
		try {
			Object.assign(globalThis, { Worker: undefined });
			await makeAside(read(bytes()));
		} finally {
			Object.assign(globalThis, { Worker: kept });
			console.warn = warn;
		}
		expect(said.join()).toContain('people are made on the page');
	});

	test('waits before it dresses somebody, but not before it lays the ground', async () => {
		givePeople(null);
		let ready = () => {};
		await openPeople(() => new Promise((done) => (ready = done)));
		let waits = true;
		const all = peopleMade().then(() => (waits = false));
		await new Promise((next) => setTimeout(next));
		expect(waits).toBe(true);
		ready();
		await all;
		expect(waits).toBe(false);
	});

	test('has a second script for it, which does not call for itself', async () => {
		const [{ all }, maker] = await Promise.all([pageScripts(), makerScript()]);
		const page = Object.values(all).join('\n');
		expect(page).toContain('"assets/people-maker.js"');
		expect(page + maker).not.toContain('./maker.ts');
		expect(Bun.gzipSync(maker).length).toBeLessThan(180_000);
	}, 60_000);
});
