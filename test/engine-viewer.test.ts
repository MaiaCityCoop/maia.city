// The engine's viewer without a GPU: the sample documents are ones the ops take, a program gets
// nothing but its input, and a film's camera is a function of its time.
import { expect, test } from 'bun:test';
import { TRACE } from '../api/engine';
import type { Manifest } from '../api/shared';
import { cameraAt, momentAt, type Shot } from '../src/lib/engine/film';
import { lanesOf, stepOf } from '../src/lib/engine/lanes';
import { Flight, Pace, pixels } from '../src/lib/engine/pace';
import { arrived, open } from '../src/lib/engine/program';
import { deviceOf, Recorder } from '../src/lib/engine/trace';
import { between, boxOf, dataOf, rebased, row, type WorldData } from '../src/lib/engine/scene';
import { useLocal } from './helpers/local';

const { run } = useLocal('engine-viewer');
const SAMPLE = 'test/fixtures/engine';
const ORDER = ['program', 'asset', 'world', 'timeline'];

async function sample() {
	const docs = new Map<string, Record<string, string>>();
	for (const path of new Bun.Glob('**/*.*').scanSync({ cwd: SAMPLE })) {
		const [id, ...rest] = path.split('/');
		const text = await Bun.file(`${SAMPLE}/${path}`).text();
		docs.set(id, { ...docs.get(id), [rest.join('/')]: text });
	}
	return [...docs]
		.map(([id, { 'doc.json': doc, ...files }]) => ({ id, files, ...JSON.parse(doc) }))
		.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

test('documents are published by the ops, and a film brings all it is made of', async () => {
	for (const doc of await sample()) await run('engine.create', doc);
	const film: Manifest = await run('engine.load', { id: 'sample-film' });
	const all = Object.values(film.docs).map((d) => d.id);
	expect(all.sort()).toEqual(['box', 'boxes', 'plain', 'sample-film', 'turn', 'yard']);
	const world = dataOf<WorldData>(film.docs['yard@main']);
	expect(world.steps.map((step) => step.program.doc)).toEqual(['turn']);
});

test('the lanes of a film say when each of its shots, words, speeds and lights is there', () => {
	const key = (contrast: number) => ({
		id: 'a',
		t: 0,
		eye: [1, 1, 1] as [number, number, number],
		look: [0, 0, 0] as [number, number, number],
		fov: 30,
		light: { sun: { height: 10 }, look: { contrast, lamps: 2 } }
	});
	const shot = (id: string, seconds: number, speed: number, contrast: number): Shot => ({
		...{ id, title: id, seconds, from: 0, speed, fade: 0, keys: [key(contrast)] },
		lines: [{ id: `${id}-1`, at: 0.5, seconds: 1, voice: 'king', text: `Says ${id}` }]
	});
	const hum = { id: 'hum', lane: 'music' as const, sound: 'x', at: 1, seconds: 5, title: 'Hum' };
	const lanes = lanesOf(
		{
			world: { doc: 'w', at: 'main' },
			voices: { king: { name: 'King', color: 'red' } },
			shots: [shot('a', 2, 1, 1.1), shot('b', 3, 0.2, 1.1), shot('c', 4, 0.5, 1.3)],
			sounds: [hum, { ...hum, id: 'tock', lane: 'effect', at: 0, to: { shot: 'b' } }],
			lights: [{ id: 'dusk', title: 'Dusk', at: 1, seconds: 2, light: { look: { lamps: 5 } } }]
		},
		{ lamps: 'Candles' }
	);
	const seen = Object.fromEntries(
		lanes.map((l) => [l.name, l.clips.map((c) => [c.text, c.at, c.seconds])])
	);
	expect(seen).toEqual({
		Video: [
			['a', 0, 2],
			['b', 2, 3],
			['c', 5, 4]
		],
		Subtitles: [
			['Says a', 0.5, 1],
			['Says b', 2.5, 1],
			['Says c', 5.5, 1]
		],
		Speed: [
			['0.2×', 2, 3],
			['0.5×', 5, 4]
		],
		Voices: [],
		Music: [['Hum', 1, 5]],
		Effects: [['Hum', 2, 5]],
		Sun: [['height 10', 0, 9]],
		Candles: [
			['lamps 2', 0, 9],
			['lamps 5', 1, 2]
		],
		Light: [
			['contrast 1.1', 0, 5],
			['contrast 1.3', 5, 4]
		]
	});
	expect(lanes[1].clips[0]).toMatchObject({ color: 'red', goes: 'a' });
	expect([lanes[3].clips[0].goes, lanes[4].clips[0].goes]).toEqual([null, 'b']);
	expect([stepOf(10), stepOf(60), stepOf(3)]).toEqual([10, 1, 30]);
});

test('a program whose link ran out arrives by a new one, and one that is not there says so', async () => {
	const asked: string[] = [];
	const get = async (url: string) => {
		asked.push(url);
		return new Response('wasm', { status: url === 'new' ? 200 : 403 });
	};
	const bytes = await arrived('Chess', 'old', async () => 'new', get);
	expect(new TextDecoder().decode(bytes)).toBe('wasm');
	expect(asked).toEqual(['old', 'new']);
	const never = arrived('Chess', 'old', async () => 'older', get);
	await expect(never).rejects.toThrow('Chess did not arrive (403)');
});

test('slow motion moves between two ticks, and what becomes another thing does so at once', () => {
	const thing = (part: number, x: number, y: number, z: number, turn: number[], size = 1) => [
		...[part, 2, x, y, z, ...turn, size, 7, 0]
	];
	const up = [0, 0, 0, 1];
	const half = Math.SQRT1_2;
	const a = new Float32Array([...thing(1, 0, 0, 0, up), ...thing(3, 0, 0, 0, up)]);
	const b = new Float32Array([
		...thing(1, 1, 2, 4, [0, -half, 0, -half], 2),
		...thing(4, 5, 0, 0, up)
	]);
	const now = between([a, a, b, b], 0.5);
	expect([...now.slice(0, 5)]).toEqual([1, 2, 0.5, 1, 2]);
	// The same turn with the other sign is no way round.
	expect(Math.hypot(...now.slice(5, 9))).toBeCloseTo(1, 5);
	expect(now[6]).toBeGreaterThan(0.3);
	expect(now[8]).toBeGreaterThan(0.9);
	expect(now[9]).toBeCloseTo(1.5, 5);
	// The second one is another part a tick later: it waits for that.
	expect([...now.slice(12)]).toEqual([...a.slice(12)]);
	// Another number of things: nobody knows who is who.
	expect(between([a, a, b.slice(0, 12), b], 0.5)).toBe(a);

	// What goes faster and faster does so in every picture, and not at each tick at once.
	const at = (n: number) => new Float32Array(thing(1, n * n, 0, 0, up));
	const x = (n: number) => {
		const tick = Math.floor(n);
		return between([at(tick - 1), at(tick), at(tick + 1), at(tick + 2)], n - tick)[2];
	};
	const speeds = [3.9, 3.95, 4, 4.05].map((n) => (x(n + 0.05) - x(n)) / 0.05);
	for (let i = 1; i < 4; i++) expect(Math.abs(speeds[i] - speeds[i - 1])).toBeLessThan(0.3);
	expect(x(4)).toBe(16);
	// What goes evenly still does, and what lands does not go below.
	const even = [0, 1, 2, 3].map((n) => new Float32Array(thing(1, n, 0, 0, up)));
	expect(between([even[0], even[1], even[2], even[3]], 0.25)[2]).toBeCloseTo(1.25, 5);
	expect(between([even[2], even[1], even[0], even[0]], 0.8)[2]).toBeGreaterThanOrEqual(0);
});

test('a device whose GPU is too slow leaves out passes, a busy one does not', () => {
	const run = (picture: number, gpu: number) => {
		const pace = new Pace();
		for (let n = 0; n < 200; n++) {
			if (n % 15 === 0) pace.tell('gpu', gpu);
			pace.tell('picture', picture);
		}
		return pace.level;
	};
	// The first step down is pixels, not effects.
	expect([run(17, 14), run(33, 6), run(33, 30)]).toEqual([3, 3, 2]);
	// Every fortieth picture is dropped: the middle one is on time, and it still stutters.
	const pace = new Pace();
	for (let n = 0; n < 180; n++) {
		pace.tell('gpu', 18);
		pace.tell('picture', n % 40 ? 17 : 33);
	}
	expect([pace.fine, pace.level]).toEqual([false, 3]);
});

test('one stumble, as at the start or when the phone is turned, costs no effect', () => {
	const pace = new Pace();
	const second = (late: number) => {
		for (let n = 0; n < 90; n++) {
			pace.tell('gpu', 18);
			pace.tell('picture', n < late ? 33 : 17);
		}
	};
	for (const late of [6, 0, 6, 0, 1]) second(late);
	expect([pace.fine, pace.level]).toEqual([true, 3]);
	// Late again right after it was late is no stumble.
	for (const late of [3, 3]) second(late);
	expect([pace.fine, pace.level]).toEqual([false, 3]);
	for (const late of [3, 3]) second(late);
	expect([pace.fine, pace.level]).toEqual([false, 2]);
});

test('the GPU never gets more than two pictures ahead, and waiting is not its time', () => {
	const flight = new Flight();
	const first = flight.begin(0);
	expect(flight.full).toBe(false);
	const second = flight.begin(16);
	expect(flight.full).toBe(true);
	expect([first(30), flight.full, second(60), flight.full]).toEqual([30, false, 30, false]);
	expect(flight.begin(100)(110)).toBe(10);
});

test('a picture has the pixels its screen shows, and never more than it may have', () => {
	const most = [1920, 1080] as const;
	expect(pixels([402, 226], 3, most)).toEqual([804, 452]);
	// A phone in landscape, while it keeps up: all of 1080p.
	expect(pixels([714.67, 402], 3, most, true)).toEqual([1920, 1080]);
	// Always even: a pass at half the size then lies on whole pixels.
	expect(pixels([714.67, 402], 3, most)).toEqual([1430, 804]);
	expect(pixels([402, 226], 3, most, true)).toEqual([1206, 678]);
	expect(pixels([362, 442.5], 3, undefined, true)).toEqual([724, 886]);
	expect(pixels([1600, 900], 2, most)).toEqual([1920, 1080]);
	expect(pixels([362, 442.5], 3)).toEqual([724, 886]);
	expect(pixels([0, 0], 2, most)).toEqual([2, 2]);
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
	expect(momentAt({ shots: film }, 2)).toMatchObject({ index: 0, world: 12 });
	expect(momentAt({ shots: film }, 2).camera).toEqual([4, 0, 0, 0, 0, 0, 30, 1]);
	expect(momentAt({ shots: film }, 0).camera[7]).toBe(0);
	expect(momentAt({ shots: film }, 6)).toMatchObject({ index: 1, world: 31 });
	expect(momentAt({ shots: film }, 99)).toMatchObject({ index: 1, world: 32 });
	expect(momentAt({ shots: [] }, 3).shot).toBeNull();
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

test('a run is summed up: late pictures, pauses, programs, heat, and what device it was', () => {
	const about = { docs: { game: '1' }, device: { kind: 'x', browser: '', gpu: '', screen: '' } };
	const size: [number, number] = [1920, 1080];
	const recorder = new Recorder();
	let now = 0;
	const picture = (ms: number) => {
		now += ms;
		const work = { places: 2, triangles: 10 };
		recorder.picture({ now, second: now / 1000, programs: { game: 3 }, work });
	};
	for (let i = 0; i <= 98; i++) picture(16);
	picture(50);
	picture(11_000); // the device slept
	recorder.still();
	picture(700); // and paused
	recorder.gpu(9);
	const trace = recorder.take({ ...about, size });
	expect(TRACE.parse(trace)).toEqual(trace);
	expect(trace).toMatchObject({ frames: 99, late: 0.01, heat: null, gpu: { p50: 9 } });
	expect(trace.frame).toEqual({ p50: 16, p95: 16, p99: 50, max: 50 });
	expect(trace.programs.game.p95).toBe(3);
	expect(trace.worst[0].ms).toBe(50);
	expect(recorder.take({ ...about, size }).frame).toBeNull();

	for (let i = 0; i < 2_000; i++) picture(i < 1_000 ? 16 : 32);
	expect(recorder.take({ ...about, size }).heat).toBe(2);

	const of = (userAgent: string, maxTouchPoints = 0) => deviceOf({ userAgent, maxTouchPoints });
	const safari = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1';
	expect(of(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${safari}`)).toEqual({
		kind: 'iphone',
		browser: 'Safari 26.2'
	});
	expect(of(`Mozilla/5.0 (Macintosh; Intel Mac OS X) ${safari}`, 5).kind).toBe('ipad');
	expect(of('Mozilla/5.0 (Macintosh) Chrome/140.0.0.0 Safari/537.36')).toEqual({
		kind: 'mac',
		browser: 'Chrome 140.0'
	});
});

test('a camera goes through its keys without stopping or swinging past one', () => {
	const keys = [key(0, 0), key(2, 4), key(4, 8), key(6, 8), key(8, 3)];
	const x = (t: number) => cameraAt(keys, t)[0];
	expect(keys.map((k) => x(k.t))).toEqual([0, 4, 8, 8, 3]);
	const speed = (t: number) => (x(t + 0.01) - x(t - 0.01)) / 0.02;
	expect(speed(2)).toBeGreaterThan(1.5);
	for (let t = 0; t <= 8; t += 0.05) expect(x(t)).toBeLessThanOrEqual(8.0001);
	expect(x(5)).toBeCloseTo(8);
});
