// The cover of a film: one still moment of its world with a few words over it, seen while the film
// stands at its beginning.
import { expect, test } from 'bun:test';
import { covering, Halves } from '../src/lib/engine/cover';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-cover');
const cover = {
	...{ from: 72.35, eye: [0.5, 0.36, 0.05], look: [0.6, 0.5, 1.25], fov: 46 },
	light: { look: { sun: 2 }, sun: { height: 22, turn: 160 }, sky: { strength: 0.5 } },
	lines: [
		[{ text: 'Success is just', size: 6, color: '#ffffff' }],
		[
			{ text: '1', size: 15, color: '#ffd21f' },
			{ text: 'decision', size: 8, color: '#ffffff' }
		]
	]
};

test('a cover is a moment like any other of the film', () => {
	expect(covering(cover)).toEqual({
		shot: null,
		second: 72.35,
		camera: [0.5, 0.36, 0.05, 0.6, 0.5, 1.25, 46, 1],
		light: { 'look.sun': 2, 'sun.height': 22, 'sun.turn': 160, 'sky.strength': 0.5 }
	});
	expect(covering({ ...cover, light: undefined }).light).toEqual({});
});

test('a film may have a cover, and a broken one is refused', async () => {
	const film = (id: string, cover: object) =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: id },
			data: { world: { doc: 'w', at: 'main' }, shots: [], cover }
		});
	await film('covered', cover);
	expect((await run('engine.read', { id: 'covered' })).data).toMatchObject({ cover });
	const { lines, ...right } = cover;
	const two = { ...cover, beside: { ...right, lines, cut: [0.6, 0.4] } };
	await film('covered-two', two);
	expect((await run('engine.read', { id: 'covered-two' })).data).toMatchObject({ cover: two });
	const wrong = { ...cover, beside: { ...right, lines, cut: [0.6, 4] } };
	await expect(film('covered-d', wrong)).rejects.toThrow('cover.beside.cut');
	await expect(film('covered-b', { ...cover, eye: [1] })).rejects.toThrow('cover.eye');
	await expect(
		film('covered-c', { ...cover, lines: [[{ text: 'a', size: 6, color: 'red' }]] })
	).rejects.toThrow('cover.lines');
});

test('a cut-out stands before a cover: a kept picture, where and how high', async () => {
	const film = (id: string, cutout: object) =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: id },
			data: { world: { doc: 'w', at: 'main' }, shots: [], cover: { ...cover, cutout } }
		});
	const cutout = { picture: 'a'.repeat(64), title: 'Maia, surprised', at: 0.5, high: 0.72 };
	await film('cut-out', cutout);
	expect((await run('engine.read', { id: 'cut-out' })).data).toMatchObject({ cover: { cutout } });
	await expect(film('cut-out-b', { ...cutout, picture: 'maia.png' })).rejects.toThrow('picture');
	await expect(film('cut-out-c', { ...cutout, high: 3 })).rejects.toThrow('cutout.high');
});

test('a film may have a thumbnail, a kept picture', async () => {
	const film = (id: string, thumbnail: string) =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: id },
			data: { world: { doc: 'w', at: 'main' }, shots: [], thumbnail }
		});
	await film('thumbnail', 'c'.repeat(64));
	await expect(film('thumbnail-b', 'cover.png')).rejects.toThrow('thumbnail');
});

test('a world may have a thumbnail too, its card in the Playground', async () => {
	const world = (id: string, thumbnail: string) =>
		run('engine.create', {
			...{ id, kind: 'world', title: id },
			data: {
				...{ thumbnail, assets: {}, nodes: [], steps: [], sky: { strength: 1 } },
				sun: { height: 44, turn: 38, strength: 3, warmth: 0.3 },
				floor: { shader: { doc: 'w', at: 'main' } }
			}
		});
	const thumbnail = 'd'.repeat(64);
	await world('world-thumbnail', thumbnail);
	expect((await run('engine.read', { id: 'world-thumbnail' })).data).toMatchObject({ thumbnail });
	await expect(world('world-thumbnail-b', 'dome.png')).rejects.toThrow('thumbnail');
});

const plate = () => ({
	took: 0,
	shown: 0,
	take() {
		this.took++;
	},
	show() {
		this.shown++;
	}
});
const seen = (width: number) => ({ width, height: width / 2 });

test('a cover of two moments: the left one is drawn first and kept, then the right one stays', () => {
	const two = { ...cover, beside: { ...cover, from: 90.5, cut: [0.6, 0.4] as [number, number] } };
	const [halves, on] = [new Halves(), plate()];
	// Nowhere to keep the left one yet: the right one is all there is.
	expect(halves.next(two, 'a').second).toBe(90.5);
	halves.holds(on);
	const left = halves.next(two, 'a');
	expect(left.second).toBe(72.35);
	halves.drawn(seen(100), left);
	expect([on.took, on.shown]).toEqual([1, 0]);
	const right = halves.next(two, 'a');
	expect(right.second).toBe(90.5);
	halves.drawn(seen(100), right);
	expect([on.took, on.shown]).toEqual([1, 1]);
	expect(halves.next(two, 'a')).toBe(right);
	// The film's own pictures are none of its business.
	halves.drawn(seen(100), { second: 1, camera: [] });
	expect(halves.next(two, 'a')).toBe(right);
	// Another size, another version, another place to keep it: the left one is drawn anew.
	halves.drawn(seen(200), right);
	expect(halves.next(two, 'a').second).toBe(72.35);
	halves.drawn(seen(200), halves.next(two, 'a'));
	expect(halves.next(two, 'b').second).toBe(72.35);
	halves.drawn(seen(200), halves.next(two, 'b'));
	expect(halves.next(two, 'b').second).toBe(90.5);
	halves.forget();
	expect(halves.next(two, 'b').second).toBe(72.35);
	halves.drawn(seen(200), halves.next(two, 'b'));
	halves.holds(plate());
	expect(halves.next(two, 'b').second).toBe(72.35);
});

test('a cover of one moment is that moment, always', () => {
	const [halves, on] = [new Halves(), plate()];
	halves.holds(on);
	halves.drawn(seen(100), halves.next(cover, 'a'));
	expect(halves.next(cover, 'a')).toEqual(covering(cover));
	expect(on.took).toBe(0);
});

test('a cover that is a drawn scene has its words and its cut-out before it', async () => {
	const [cover, viewer] = await Promise.all(
		['Cover', 'TimelineViewer'].map((n) => Bun.file(`src/lib/engine/${n}.svelte`).text())
	);
	const drawn = /\{:else if cover\.scene\}([\s\S]*?)\{:else\}/.exec(cover)?.[1] ?? '';
	expect(drawn).toContain('{@render somebody()}');
	expect(drawn).toContain('{@render words(cover)}');
	expect(viewer).toMatch(/\{#if cut && cover\}\s*<Cover /);
});

test('the shelf shows a whole cover: its shape is measured with the room round its words', async () => {
	const page = await Bun.file('src/lib/engine/Poster.svelte').text();
	expect(/\.poster \{([^}]*)\}/.exec(page)?.[1]).toContain('box-sizing: border-box');
});
