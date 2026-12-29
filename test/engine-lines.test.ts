// What the characters of a film think: lines of its shots, each in the voice of one of them.
import { expect, test } from 'bun:test';
import type { Shot } from '../src/lib/engine/film';
import { momentAt } from '../src/lib/engine/film';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-lines');
const keys: Shot['keys'] = [{ id: 'a', t: 0, eye: [0, 1, 4], look: [0, 0, 0], fov: 30 }];
const lines = [
	{ id: 'one', at: 0.5, seconds: 1.5, voice: 'white', text: 'Mine.' },
	{ id: 'two', at: 2, seconds: 1, voice: 'dark', text: 'Is it?' }
];
const shot = { id: 'a', title: 'a', seconds: 4, from: 7, speed: 0.5, fade: 0, keys };

test("a line stands from its second to its end, by the film's time and not the world's", () => {
	const shots: Shot[] = [
		{ ...shot, id: 'before' },
		{ ...shot, lines }
	];
	const said = (second: number) => momentAt(shots, second).line?.id;
	expect([0.6, 4.4, 4.5, 5.9, 6, 6.9, 7].map(said)).toEqual([
		...[undefined, undefined, 'one', 'one', 'two', 'two', undefined]
	]);
});

test('a film keeps its lines and voices; a line of nobody or a colour that is none is refused', async () => {
	const film = (id: string, voices: unknown, voice = 'white') =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: id },
			data: {
				...{ world: { doc: 'nowhere', at: 'main' }, voices },
				shots: [{ ...shot, lines: [{ ...lines[0], voice }] }]
			}
		});
	const white = { name: 'The white king', color: '#f3dfb8' };
	await film('film-said', { white });
	const { data } = await run('engine.read', { id: 'film-said' });
	expect([data.voices.white, data.shots[0].lines[0].text]).toEqual([white, 'Mine.']);
	await expect(film('film-nobody', { white }, 'ghost')).rejects.toThrow('ghost');
	const url = { ...white, color: 'red;background:url(//x)' };
	await expect(film('film-colour', { white: url })).rejects.toThrow('color');
});
