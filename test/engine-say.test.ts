// The words over a film's picture: the film says who says what and when, a program of type say
// decides how it looks, and the viewer draws only what it has checked.
import { expect, test } from 'bun:test';
import type { Shot } from '../src/lib/engine/film';
import { open } from '../src/lib/engine/program';
import { styleOf, wordsOf } from '../src/lib/engine/say';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-say');
const keys: Shot['keys'] = [{ id: 'a', t: 0, eye: [0, 1, 4], look: [0, 0, 0], fov: 30 }];
const lines = [{ id: 'one', at: 0.5, seconds: 1.5, voice: 'white', text: 'Mine.\tAll\nof it.' }];
const shot = { id: 'a', title: 'a', seconds: 4, from: 7, speed: 0.5, fade: 0, keys };
const white = { name: 'The white king', color: '#f3dfb8' };

test("a program reads the film as a table, in the film's own seconds", () => {
	const film = {
		shots: [
			{ ...shot, id: 'before' },
			{ ...shot, lines }
		],
		voices: { white }
	};
	expect(wordsOf(film).split('\n')).toEqual([
		'voice\twhite\tf3dfb8\tThe white king',
		'shot\tbefore\t0\t4\ta',
		'shot\ta\t4\t4\ta',
		'line\twhite\t4.5\t1.5\tMine. All of it.'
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
	await film('film-said', { white });
	const { data } = await run('engine.read', { id: 'film-said' });
	expect([data.voices.white, data.shots[0].lines[0].id]).toEqual([white, 'one']);
	await expect(film('film-nobody', { white }, 'ghost')).rejects.toThrow('ghost');
	const url = { ...white, color: 'red;background:url(//x)' };
	await expect(film('film-colour', { white: url })).rejects.toThrow('color');
});

test('a film brings the programs that say its words', async () => {
	await run('engine.create', {
		...{ id: 'words-a', kind: 'program', title: 'Words', files: { 'src/lib.rs': '// a' } },
		data: { type: 'say', params: {} }
	});
	const says = [{ id: 'words', program: { doc: 'words-a', at: 'main' } }];
	const world = { doc: 'words-a', at: 'main' }; // any document that is there
	await run('engine.create', {
		...{ id: 'film-says', kind: 'timeline', title: 'x' },
		data: { world, says, shots: [shot] }
	});
	const { docs } = await run('engine.load', { id: 'film-says' });
	expect(Object.keys(docs)).toContain('words-a@main');
});

/** A program that answers one text, 'Mine', with these fifteen numbers. */
function saying(numbers: number[], many = 1) {
	const name = (s: string) => [s.length, ...new TextEncoder().encode(s)];
	const long = (n: number) => [(n & 127) | 128, n >> 7];
	const section = (id: number, bytes: number[]) => [id, ...long(bytes.length), ...bytes];
	// The head at 0: kind 4, how many, where the numbers are, then each text and who says it.
	const head = new Uint32Array([4, many, 32, 92, 4, 92, 0, 0]);
	const data = [head, new Float32Array(numbers)].flatMap((a) => [...new Uint8Array(a.buffer)]);
	const all = [...data, ...new TextEncoder().encode('Mine')];
	return new Uint8Array([
		...[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
		...section(1, [2, 0x60, 1, 0x7f, 1, 0x7f, 0x60, 0, 1, 0x7f]), // (i32) -> i32, () -> i32
		...section(3, [3, 0, 0, 1]),
		...section(5, [1, 0, 1]),
		...section(7, [
			...[4, ...name('memory'), 2, 0, ...name('door'), 0, 0],
			...[...name('run'), 0, 1, ...name('why'), 0, 2]
		]),
		// door: room at 1024; run and why: the head
		...section(10, [3, 5, 0, 0x41, 0x80, 0x08, 0x0b, 4, 0, 0x41, 0, 0x0b, 4, 0, 0x41, 0, 0x0b]),
		...section(11, [1, 0, 0x41, 0, 0x0b, ...long(all.length), ...all])
	]);
}
const input = { seed: 1, tick: 0, params: {}, text: '' };
//                place     anchor  size  wide colour         shade weight lean spacing face
const good = [0.5, 0.75, 0.5, 1, 0.125, 0.5, 1, 0.5, 0, 0.5, 1, 600, 1, 0, 1];

test('what a program says is read, and drawn as text that stays in the picture', async () => {
	const answer = (await open(saying(good)))(input);
	if (!('says' in answer)) throw new Error('it says nothing');
	const [said] = answer.says;
	expect(said).toMatchObject({ text: 'Mine', by: '', place: [0.5, 0.75], size: 0.125 });
	expect(styleOf(said, 400)).toEqual({
		...{ left: '50%', top: '75%', transform: 'translate(-50%, -100%)' },
		...{ 'font-size': '50px', 'max-width': '50%', color: 'color(srgb 1 0.5 0)', opacity: '0.5' },
		'text-shadow': ['0 0 0.12em', '0 0 0.3em', '0 0.05em 0.5em']
			.map((far) => `${far} color-mix(in srgb, black 100%, transparent)`)
			.join(', '),
		...{ 'font-weight': '600', 'font-style': 'italic' },
		...{ 'letter-spacing': '0em', 'font-family': 'serif' }
	});
	// Larger than the picture, of no weight there is: taken back to what can be.
	const wild = { ...said, size: 40, weight: 9e9, wide: -3, place: [7, -2] as [number, number] };
	expect(styleOf(wild, 400)).toMatchObject({
		...{ 'font-size': '200px', 'font-weight': '900', 'max-width': '0%', left: '100%', top: '0%' }
	});
});

test('a number that is none, or more texts than anybody reads, is refused', async () => {
	const odd = await open(saying([Number.NaN, ...good.slice(1)]));
	expect(() => odd(input)).toThrow('not a number');
	const flood = await open(saying(good, 5000));
	expect(() => flood(input)).toThrow('at most 64');
});
