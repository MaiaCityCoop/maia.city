// The engine's viewer without a GPU: the starter documents are ones the ops take, a program gets
// nothing but its input, and a film's camera is a function of its time.
import { expect, test } from 'bun:test';
import type { Manifest } from '../api/shared';
import { attempt } from '../src/lib/engine/attempt';
import { cameraAt, momentAt, type Shot } from '../src/lib/engine/film';
import { open } from '../src/lib/engine/program';
import { boxOf, dataOf, rebased, row, type WorldData } from '../src/lib/engine/scene';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-viewer');
const STARTER = 'engine/starter';
const ORDER = ['program', 'asset', 'world', 'timeline'];

async function starter() {
	const docs = new Map<string, Record<string, string>>();
	for (const path of new Bun.Glob('**/*.*').scanSync({ cwd: STARTER })) {
		const [id, ...rest] = path.split('/');
		const text = await Bun.file(`${STARTER}/${path}`).text();
		docs.set(id, { ...docs.get(id), [rest.join('/')]: text });
	}
	return [...docs]
		.map(([id, { 'doc.json': doc, ...files }]) => ({ id, files, ...JSON.parse(doc) }))
		.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

test('the starter set is published by the ops, and a film brings all it is made of', async () => {
	for (const doc of await starter()) await run('engine.create', doc);
	const film: Manifest = await run('engine.load', { id: 'first-film' });
	expect(Object.values(film.docs).map((d) => d.id)).toEqual(
		expect.arrayContaining(['playground', 'chess-pieces', 'chess-set', 'chess-game', 'wood'])
	);
	const world = dataOf<WorldData>(film.docs['playground@main']);
	expect(world.steps.map((step) => step.program.doc)).toEqual(['chess-game']);
});

test('a program that asks for anything from outside is refused', async () => {
	// (module (import "a" "b" (func)))
	const asks = [0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 2, 7, 1, 1, 97, 1, 98, 0, 0];
	expect(open(new Uint8Array(asks))).rejects.toThrow('may not import');
});

const key = (t: number, x: number) => ({
	id: `k${t}`,
	t,
	eye: [x, 0, 0] as [number, number, number],
	look: [0, 0, 0] as [number, number, number],
	fov: 30
});
const shot = (id: string, from: number, speed: number, fade = 0): Shot => ({
	...{ id, title: id, seconds: 4, from, speed, fade },
	keys: [key(0, 0), key(4, 8)]
});

test('any second of a film is one shot, one moment of the world and one camera', () => {
	const film = [shot('a', 10, 1, 1), shot('b', 30, 0.5)];
	expect(momentAt(film, 2)).toMatchObject({ index: 0, world: 12 });
	expect(momentAt(film, 2).camera).toEqual([4, 0, 0, 0, 0, 0, 30, 1]);
	expect(momentAt(film, 0).camera[7]).toBe(0);
	expect(momentAt(film, 6)).toMatchObject({ index: 1, world: 31 });
	expect(momentAt(film, 99)).toMatchObject({ index: 1, world: 32 });
	expect(momentAt([], 3).shot).toBeNull();
	expect(cameraAt([key(0, 5)], 3)[0]).toBe(5);
});

test('places get the numbers of the kernel, and pieces stand beside each other on the floor', () => {
	const place = new Float32Array([1, 0, 1, 2, 3, 0, 0, 0, 1, 1, 0, 0]);
	const moved = rebased(place, [undefined, 7], [9], [10, 0, 0]);
	expect([...moved.slice(0, 5)]).toEqual([7, 9, 11, 2, 3]);
	const box = boxOf(new Float32Array([-1, -0.5, 0, 0, 1, 0, 0, 0, 1, 2, 0, 0, 1, 0, 0, 0]));
	expect(box).toEqual({ wide: 1, top: 2, low: -0.5 });
	const { places, height } = row([box, box]);
	expect(places[0][1]).toBe(0.5);
	expect(places[1][0] - places[0][0]).toBeCloseTo(2.12);
	expect(height).toBe(2.5);
});

test('a page that died while compiling says so once, and does not die again at once', async () => {
	const kept = new Map<string, string>();
	const marks = {
		getItem: (k: string) => kept.get(k) ?? null,
		setItem: (k: string, v: string) => void kept.set(k, v),
		removeItem: (k: string) => void kept.delete(k)
	};
	const page = new EventTarget();
	expect(await attempt(marks, page, async () => kept.size)).toBe(1);
	expect(kept.size).toBe(0);
	await expect(attempt(marks, page, () => Promise.reject(new Error('no')))).rejects.toThrow('no');
	expect(kept.size).toBe(0);

	void attempt(marks, page, () => new Promise(() => {})); // the page dies here
	let tried = 0;
	const again = async () => ++tried;
	await expect(attempt(marks, new EventTarget(), again)).rejects.toThrow('ran out of memory');
	expect(tried).toBe(0);
	expect(await attempt(marks, new EventTarget(), again)).toBe(1);

	void attempt(marks, page, () => new Promise(() => {}));
	page.dispatchEvent(new Event('pagehide'));
	expect(kept.size).toBe(0);
});
