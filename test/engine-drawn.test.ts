// Films that are drawn: what their documents say, what a draw program answers, and how its strokes
// become a picture.
import { expect, test } from 'bun:test';
import { crateOf } from '../api/engine';
import { covering } from '../src/lib/engine/cover';
import { rowsOf, Timetable } from '../src/lib/engine/cut';
import { Copies } from '../src/lib/engine/copies';
import { asksFor, clipsIn, filling, layered, play, seenBy } from '../src/lib/engine/drawing';
import { open } from '../src/lib/engine/program';
import { momentAt, openedBy } from '../src/lib/engine/film';
import { useLocal } from './helpers/local';
import { answering } from './helpers/program';

const { run } = useLocal('engine-drawn');
const link = (doc: string) => ({ doc, at: 'main' });
const shot = { id: 'a', title: 'A', seconds: 2, from: 0 };
const draws = [{ id: 'story', program: link('story') }];

test('a film without a world names a scene for each shot, and one with a world where it is seen from', async () => {
	const put = (id: string, data: object) =>
		run('engine.create', { id, kind: 'timeline', title: 'Film', data });
	await put('drawn', { draws, shots: [{ ...shot, scene: 'sand/begin' }] });
	await expect(put('blind', { draws, shots: [shot] })).rejects.toThrow('shot a needs a scene');
	const world = link('yard');
	await expect(put('still', { world, shots: [shot] })).rejects.toThrow(
		'shot a needs at least one key'
	);
	const film = await run('engine.read', { id: 'drawn' });
	expect(film.data.draws[0].program).toEqual(link('story'));
});

test('the cover of a drawn film needs no place it is seen from; that of a world does', async () => {
	const cover = { from: 3, lines: [[{ text: 'Sand', size: 9, color: '#ffffff' }]] };
	const put = (id: string, data: object) =>
		run('engine.create', { id, kind: 'timeline', title: 'Film', data: { cover, ...data } });
	await put('covered', { draws, shots: [{ ...shot, scene: 'sand/begin' }] });
	const keys = [{ id: 'k', t: 0, eye: [0, 1, 4], look: [0, 0, 0], fov: 35 }];
	const seen = put('unseen', { world: link('yard'), shots: [{ ...shot, keys }] });
	await expect(seen).rejects.toThrow('data.cover');
});

test('a program is compiled with the Rust it uses, each under its own name', () => {
	const kit = { 'src/lib.rs': 'pub mod pen;', 'src/pen.rs': '// pen', 'README.md': 'x' };
	const own = { 'src/lib.rs': 'mod kit;', 'surface.wgsl': 'x' };
	expect(crateOf(own, [{ id: 'kit', files: kit }])).toEqual({
		'src/lib.rs': 'mod kit;',
		'src/kit/mod.rs': 'pub mod pen;',
		'src/kit/pen.rs': '// pen'
	});
});

test('what a program uses belongs to its build: its source changes with it, and code alone has none', async () => {
	const create = (id: string, type: string, text: string, uses: object[] = []) =>
		run('engine.create', {
			...{ id, kind: 'program', title: id, data: { type, uses } },
			files: { 'src/lib.rs': text }
		});
	await create('kit', 'code', 'pub fn one() {}');
	await create('tale', 'draw', 'mod kit;', [{ id: 'kit', program: link('kit') }]);
	const source = async () =>
		(await run('engine.load', { id: 'tale' })).docs['tale@main'].build.source;
	const before = await source();
	expect((await run('engine.load', { id: 'kit' })).docs['kit@main'].build).toBeUndefined();
	await run('engine.edit', {
		id: 'kit',
		message: 'two',
		files: { 'src/lib.rs': 'pub fn two() {}' }
	});
	expect(await source()).not.toBe(before);
});

test('a drawing comes out of the program as it went in', async () => {
	const strokes = new Float32Array([28, 0, 14, 1, 2, 3, 4]);
	const texts = new TextEncoder().encode('one\nthree');
	const after = new Uint8Array([...new Uint8Array(strokes.buffer), ...texts]);
	const wasm = answering([6, strokes.length, 20, 20 + strokes.byteLength, texts.length], after);
	const answer = (await open(wasm))({ seed: 1, tick: 0, params: {}, text: '' });
	expect(answer).toEqual({ drawing: { strokes, texts: ['one', 'three'] } });
});

/** A pen that writes down what is asked of it. */
function noted() {
	const all: string[] = [];
	const pen = new Proxy({} as Record<string, unknown>, {
		get:
			(_, name) =>
			(...n: unknown[]) =>
				void all.push([name, ...n].join(' ')),
		set: (_, name, v) => !!all.push(`${String(name)}=${v}`)
	});
	return { all, pen: pen as unknown as CanvasRenderingContext2D };
}
const FONT = { font: 'Plain' };

test('layers of all programs lie over each other by their height, each with a pen of its own', () => {
	const one = { strokes: new Float32Array([28, 5, 4, 2, 28, 0, 5]), texts: [] };
	const two = { strokes: new Float32Array([28, 1, 0, 15]), texts: [] };
	const layers = layered([one, two]);
	expect(layers.map((l) => l.z)).toEqual([0, 1, 5]);
	const { all, pen } = noted();
	play(pen, layers, FONT);
	const own = (...inside: string[]) => ['save', ...inside, 'restore'];
	expect(all).toEqual([...own('beginPath'), ...own('save', 'fill', 'restore'), ...own('rotate 2')]);
});

test('a stroke nobody knows, or one cut off, is said', () => {
	const drawn =
		(...n: number[]) =>
		() =>
			layered([{ strokes: new Float32Array(n), texts: [] }]);
	expect(drawn(28, 0, 99)).toThrow('a stroke nobody knows (99 at 2)');
	expect(drawn(28, 0, 14, 1)).toThrow('a stroke nobody knows');
});

test('a clip fills its place, and what is too much of it is cut off at both sides', () => {
	expect(filling([1920, 1080], [540, 960])).toEqual([656.25, 0, 607.5, 1080]);
	expect(filling([1080, 1920], [1080, 1920])).toEqual([0, 0, 1080, 1920]);
});

test('a video is asked for its picture once, however often a drawing has it', () => {
	const made: { size: string; all: string[]; canvas: { width: number } }[] = [];
	const copies = new Copies((width, height) => {
		const { all, pen } = noted();
		const canvas = { width, height, toString: () => 'copy' };
		made.push({ size: `${width}x${height}`, all, canvas });
		return new Proxy(pen, {
			get: (of, name, me) => (name === 'canvas' ? canvas : Reflect.get(of, name, me))
		});
	});
	const video = { toString: () => 'video' } as unknown as CanvasImageSource;
	const clip = { picture: video, size: [1080, 1920] as const };
	const at = [0, 0, 1080, 1920];
	const plain = layered([{ strokes: new Float32Array([28, 0, 29, ...at]), texts: [] }]);
	expect(copies.of(clip, clipsIn(plain))).toBe(clip);
	const soft = [30, ...at, 28];
	const glass = layered([
		{ strokes: new Float32Array([28, 0, 29, ...at, ...soft, ...soft]), texts: [] }
	]);
	for (let picture = 0; picture < 2; picture++) {
		const { all, pen } = noted();
		play(pen, glass, { ...FONT, clip: copies.of(clip, clipsIn(glass)) });
		expect(all.filter((s) => s.startsWith('drawImage'))).toEqual([
			'drawImage copy 0 0 1080 1920 0 0 1080 1920',
			...Array(2).fill('drawImage copy 0 0 288 512 0 0 1080 1920')
		]);
	}
	expect(made.map((m) => m.size)).toEqual(['1080x1920', '288x512', '288x512']);
	const asked = made.flatMap((m) => m.all.filter((s) => s.includes('video')));
	expect(asked).toEqual(Array(2).fill('drawImage video 0 0 1080 1920'));
	copies.close();
	expect(made.map((m) => m.canvas.width)).toEqual([0, 0, 0]);
});

test('draw programs read the film and what its cut says of it', () => {
	const film = rowsOf({ shots: [{ id: 'a', scene: 'sand/begin', times: [0, 1, 2, 3] }] });
	const cut = new Timetable('cut\tseconds\t2', [], film);
	expect(cut.rows.split('\n')).toEqual([
		...['shots\ta\tid\ta', 'shots\ta\tscene\tsand/begin', 'shots\ta\ttimes\t0 1 2 3'],
		'cut\tseconds\t2'
	]);
});

test('a drawn film goes by its own time, one with a world by the time of its world', () => {
	const cut = new Timetable('cut\tseconds\t9', []);
	expect(momentAt({ draws: [] }, cut, 4).second).toBe(4);
	expect(momentAt({ world: link('yard') }, cut, 4).second).toBe(0);
});

test('a drawn film without a camera is seen whole, and a world without one from its plain place', () => {
	const bare = new Timetable('cut\tseconds\t9', []);
	expect(momentAt({ draws: [] }, bare, 4).camera).toEqual([]);
	expect(momentAt({ world: link('yard') }, bare, 4).camera).toHaveLength(8);
	const answer = { rows: '', names: ['camera.fov'], track: new Float32Array([50]) };
	const seen = new Timetable('cut\tseconds\t9', [answer as never]);
	expect(momentAt({ draws: [] }, seen, 4).camera[6]).toBe(50);
});

test('the cover of a drawn film may be a scene of its own, which no shot shows', async () => {
	const lines = [[{ text: 'the sun', size: 9, color: '#ffffff' }]];
	const cover = { from: 0, scene: 'sand/cover', lines };
	const data = { draws, cover, shots: [{ ...shot, scene: 'sand/begin' }] };
	await run('engine.create', { id: 'drawn-cover', kind: 'timeline', title: 'Film', data });
	expect(covering(cover)).toMatchObject({ second: 0, cover: true });
	expect(covering({ from: 3, lines }).cover).toBeUndefined();
	expect(asksFor('shots\ta', 3.5)).toEqual({ tick: 210, text: 'shots\ta' });
	expect(asksFor('shots\ta', 0, true)).toEqual({ tick: 0, text: 'shots\ta\ncover\tshown\ttrue' });
	const wrong = { ...data, cover: { ...cover, scene: 4 } };
	const put = run('engine.create', {
		id: 'drawn-bad',
		kind: 'timeline',
		title: 'Film',
		data: wrong
	});
	await expect(put).rejects.toThrow('cover.scene');
});

test('a film read anew without a change stays on what it is shown on', () => {
	// The page asks every few seconds and gets a new answer each time. It opens another stage for
	// another way to open one, so for films of one kind that is always the very same.
	const opens = openedBy(
		() => 'stage',
		() => 'paper'
	);
	const world = link('yard');
	expect(opens({ world })).toBe(opens({ world: { ...world } }));
	expect(opens({})).toBe(opens({ draws: [] }));
	expect([opens({ world })(), opens({})()]).toEqual(['stage', 'paper']);
});

test('a drawn film has the camera of a built one: before the paper, as near as it stands', () => {
	const units = [1920, 1080] as const;
	// 540 high to each side of the middle at 45 degrees: the whole sheet.
	const whole = [960, 540, -540, 960, 540, 0, 90, 1];
	const near = seenBy(whole, units);
	expect([near?.middle, near?.scale.toFixed(6)]).toEqual([[960, 540], '1.000000']);
	expect(seenBy([400, 300, 270, 400, 300, 0, 90, 1], units)?.scale).toBeCloseTo(2);
	// Without a camera, or from no distance at all, it is the sheet as it is.
	expect(seenBy([], units)).toBeNull();
	expect(seenBy([1, 1, 0, 1, 1, 0, 90, 1], units)).toBeNull();
});

test('the camera moves the scenes, and the words over the picture stay where they are', () => {
	const layers = layered([{ strokes: new Float32Array([28, 0, 15, 28, 9, 16]), texts: [] }]);
	const { all, pen } = noted();
	play(pen, layers, { ...FONT, view: { middle: [400, 300], scale: 2, units: [1920, 1080] } });
	const moved = ['translate 960 540', 'scale 2 2', 'translate -400 -300'];
	expect(all).toEqual(['save', ...moved, 'fill', 'restore', 'save', 'stroke', 'restore']);
});
