// Timelines: every film on its shelf, longform, short or snippet, and in the shape it says it has.
import { expect, test } from 'bun:test';
import { inShape } from '../src/lib/engine/shape';
import type { Form } from '../src/lib/engine/film';
import { filmShelves } from '../src/lib/engine/shelves';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-timelines');

test('a film is longform unless it says it is a short, and an empty shelf is still there', () => {
	const film = (title: string, form?: Form) => ({ title, form });
	const names = (films: ReturnType<typeof film>[]) =>
		filmShelves(films).map((s) => [s.name, s.films.map((f) => f.title)]);
	expect(names([film('Chess')])).toEqual([
		['Longform', ['Chess']],
		['Shorts', []],
		['Snippets', []]
	]);
	expect(
		names([
			film('Sun', 'short'),
			film('Chess', 'longform'),
			film('Air', 'short'),
			film('Outro', 'snippet')
		])
	).toEqual([
		['Longform', ['Chess']],
		['Shorts', ['Air', 'Sun']],
		['Snippets', ['Outro']]
	]);
});

test('a film may say its form and its shape, and only one there is', async () => {
	const film = (id: string, more: object) =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: id },
			data: { world: { doc: 'w', at: 'main' }, shots: [], ...more }
		});
	const short = { form: 'short', shape: '9:16' };
	await film('a-short', short);
	expect((await run('engine.read', { id: 'a-short' })).data).toMatchObject(short);
	await expect(film('bad-form', { form: 'tiny' })).rejects.toThrow('data.form');
	await expect(film('bad-shape', { shape: '1:1' })).rejects.toThrow('data.shape');
});

test('an upright film has as many pixels as a wide one, the other way round', () => {
	expect(inShape([1920, 1080], '9:16')).toEqual([1080, 1920]);
	expect(inShape([1920, 1080], '16:9')).toEqual([1920, 1080]);
	expect(inShape([1920, 1080])).toEqual([1920, 1080]);
});
