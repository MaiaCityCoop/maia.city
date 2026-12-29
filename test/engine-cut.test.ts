// What cuts a film: programs, one after the other, each reading the whole film and what those
// before it answered. The page only hands on rows and looks up what holds at a second.
import { expect, test } from 'bun:test';
import { cutBy, rowsOf } from '../src/lib/engine/cut';
import { open } from '../src/lib/engine/program';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-cut');
const NONE = { names: [], track: new Float32Array() };
const said = (rows: string[]) => async () => ({ rows: rows.join('\n'), ...NONE });
const tabs = (row: string) => row.split(' ').join('\t');

test('a film is read as rows: every value by its path, things by their id, on one line', () => {
	const film = {
		shots: [{ id: 'a', title: 'It\tis\nhere', keys: [{ id: 'k0', eye: [0, 1.5, 4] }], lines: [] }],
		voices: { king: { name: 'The king' } },
		none: undefined
	};
	expect(rowsOf(film)).toEqual([
		'shots\ta\tid\ta',
		'shots\ta\ttitle\tIt is here',
		'shots\ta\tkeys\tk0\tid\tk0',
		'shots\ta\tkeys\tk0\teye\t0 1.5 4',
		'shots\ta\tlines\t',
		'voices\tking\tname\tThe king'
	]);
});

test('each program reads what those before it said, and may say it otherwise', async () => {
	const read: string[] = [];
	const first = said(['cut sounds hum at 2', 'cut sounds hum volume 1'].map(tabs));
	const second = async (text: string) => {
		read.push(text);
		return { rows: tabs('cut sounds hum volume 0.25'), ...NONE };
	};
	const cut = await cutBy(['shots\ta\tseconds\t4'], [first, second]);
	expect(read[0].split('\n')).toEqual([
		'shots\ta\tseconds\t4',
		...['cut sounds hum at 2', 'cut sounds hum volume 1'].map(tabs)
	]);
	expect(cut.cues).toMatchObject([{ at: 2, volume: 0.25, skip: 0 }]);
});

test('lanes, sounds and words are as the programs say, and in their order', async () => {
	const rows = [
		'cut\tseconds\t9',
		'cut\tlanes\tz\tname\tVoices',
		'cut\tlanes\tz\tkind\tsound',
		'cut\tlanes\ta\tname\tLight',
		'cut\tlanes\ta\tclips\tdusk\tat\t1.5',
		'cut\tlanes\ta\tclips\tdusk\tseconds\t3',
		'cut\tlanes\ta\tclips\tdusk\ttext\tlamps 1 → 2',
		'cut\tlanes\ta\tclips\tdusk\tgoes\t',
		'cut\tsay\t0\tvoice|king|f3dfb8|The king',
		'cut\tsay\t1\tline|king|0.5|2|No.'
	];
	const cut = await cutBy([], [said(rows)]);
	expect([cut.seconds, cut.lanes.map((l) => l.name)]).toEqual([9, ['Voices', 'Light']]);
	expect(cut.lanes[1].clips).toEqual([
		{ id: 'dusk', at: 1.5, seconds: 3, text: 'lamps 1 → 2', color: undefined, goes: null }
	]);
	expect(cut.words).toBe('voice\tking\tf3dfb8\tThe king\nline\tking\t0.5\t2\tNo.');
});

/** Two shots of two moments each and one more: the world goes 6 a second, then stands at 9. */
const moving = async () => {
	const names = ['shot', 'world.second', 'camera.eye_x', 'light.look.rim'];
	const track = [0, 1, 0, 2, 0, 1.1, 1, 2, 1, 9, 50, Number.NaN, 1, 9, 50, Number.NaN];
	const rows = [`cut\tseconds\t${3 / 60}`, 'cut\tshots\ta\tat\t0', 'cut\tshots\tb\tat\t0.03'];
	return cutBy(
		[],
		[async () => ({ rows: rows.join('\n'), names, track: new Float32Array(track) })]
	);
};

test('between two moments it goes evenly, and over a cut not at all', async () => {
	const cut = await moving();
	const at = (tick: number) => cut.at(tick / 60);
	expect(at(0.5).second).toBeCloseTo(1.05, 5);
	expect(at(0.5)).toMatchObject({ shot: 'a', light: { 'look.rim': 2 } });
	// Into the cut the first shot goes on as it went; the second is not there before its time.
	expect(at(1.5).camera[0]).toBeCloseTo(1.5, 5);
	expect(at(1.5).shot).toBe('a');
	expect(at(2)).toMatchObject({ shot: 'b', second: 9, light: {} });
	// Past the end it stays at the last moment, and what no program said has a plain answer.
	expect(at(99).camera).toEqual([50, 3, 6, 0, 0, 0, 35, 1]);
	expect((await cutBy([], [said([])])).at(3)).toMatchObject({ shot: null, second: 0, light: {} });
});

test('numbers that belong to no name are refused', async () => {
	const odd = async () => ({ rows: '', names: ['a', 'b'], track: new Float32Array(3) });
	await expect(cutBy([], [odd])).rejects.toThrow('belong to no name');
});

/** A module that answers one cut: these rows, the names `a` and `b`, and four numbers. */
function cutting(rows: string) {
	const name = (s: string) => [s.length, ...new TextEncoder().encode(s)];
	const long = (n: number) => [(n & 127) | 128, n >> 7];
	const section = (id: number, bytes: number[]) => [id, ...long(bytes.length), ...bytes];
	const text = new TextEncoder().encode(`a\tb ${rows}`);
	// The head at 0: kind 5, then where rows, names and numbers are and how many; numbers at 28.
	const head = new Uint32Array([5, 48, text.length - 4, 44, 3, 28, 4]);
	const data = [head, new Float32Array([1, 2, 3, 4])].flatMap((a) => [...new Uint8Array(a.buffer)]);
	const all = [...data, ...text];
	return new Uint8Array([
		...[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
		...section(1, [2, 0x60, 1, 0x7f, 1, 0x7f, 0x60, 0, 1, 0x7f]),
		...section(3, [3, 0, 0, 1]),
		...section(5, [1, 0, 1]),
		...section(7, [
			...[4, ...name('memory'), 2, 0, ...name('door'), 0, 0],
			...[...name('run'), 0, 1, ...name('why'), 0, 2]
		]),
		...section(10, [3, 5, 0, 0x41, 0x80, 0x08, 0x0b, 4, 0, 0x41, 0, 0x0b, 4, 0, 0x41, 0, 0x0b]),
		...section(11, [1, 0, 0x41, 0, 0x0b, ...long(all.length), ...all])
	]);
}

test('what a cut program answers is read out of its memory', async () => {
	const program = await open(cutting('cut\tseconds\t2'));
	const answer = program({ seed: 1, tick: 0, params: {}, text: '' });
	const track = new Float32Array([1, 2, 3, 4]);
	expect(answer).toEqual({ cut: { rows: 'cut\tseconds\t2', names: ['a', 'b'], track } });
});

test('a film brings the programs that cut it, and what a clip goes with is theirs to know', async () => {
	await run('engine.create', {
		...{ id: 'place-a', kind: 'program', title: 'Place', files: { 'src/lib.rs': '// a' } },
		data: { type: 'cut' }
	});
	const program = { doc: 'place-a', at: 'main' };
	const hum = { id: 'hum', lane: 'music', sound: 'a'.repeat(64), title: 'Hum', seconds: 2 };
	const film = (id: string, to: unknown) =>
		run('engine.create', {
			...{ id, kind: 'timeline', title: 'x' },
			data: {
				...{ world: program, cuts: [{ id: 'place', program }], shots: [] },
				sounds: [{ ...hum, to }]
			}
		});
	await film('film-cut', { beat: 4 });
	const { docs } = await run('engine.load', { id: 'film-cut' });
	expect(Object.keys(docs)).toContain('place-a@main');
	expect(docs['film-cut@main'].data.sounds[0].to).toEqual({ beat: 4 });
	await expect(film('film-odd', 'the shot')).rejects.toThrow('sounds.0.to');
});
