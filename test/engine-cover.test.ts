// The cover of a film: one still moment of its world with a few words over it, seen while the film
// stands at its beginning.
import { expect, test } from 'bun:test';
import { covering } from '../src/lib/engine/cover';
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
	await expect(film('covered-b', { ...cover, eye: [1] })).rejects.toThrow('cover.eye');
	await expect(
		film('covered-c', { ...cover, lines: [[{ text: 'a', size: 6, color: 'red' }]] })
	).rejects.toThrow('cover.lines');
});
