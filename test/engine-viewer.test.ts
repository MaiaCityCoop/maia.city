// The engine's viewer without a GPU: the sample documents are ones the ops take, a program gets
// nothing but its input, and pictures keep their pace.
import { expect, test } from 'bun:test';
import { checkKind, TRACE } from '../api/engine';
import type { Manifest } from '../api/shared';
import { rowsOf, stepOf } from '../src/lib/engine/lanes';
import { Flight, Pace, pixels } from '../src/lib/engine/pace';
import { arrived, open } from '../src/lib/engine/program';
import { deviceOf, Recorder } from '../src/lib/engine/trace';
import {
	between,
	boxOf,
	dataOf,
	eachOnce,
	rebased,
	row,
	standing,
	type WorldData
} from '../src/lib/engine/scene';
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

test('the marks of a ruler have room for their times', () => {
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
	const thing = (
		part: number,
		x: number,
		y: number,
		z: number,
		turn: number[],
		size = 1,
		seed = 7
	) => [part, 2, x, y, z, ...turn, size, seed, 0];
	const up = [0, 0, 0, 1];
	const half = Math.SQRT1_2;
	const a = new Float32Array([...thing(1, 0, 0, 0, up), ...thing(3, 0, 0, 0, up)]);
	const b = new Float32Array([
		...thing(1, 1, 2, 4, [0, -half, 0, -half], 2),
		...thing(4, 5, 0, 0, up, 1, 8)
	]);
	const now = between([a, a, b, b], 0.5);
	expect([...now.slice(0, 5)]).toEqual([1, 2, 0.5, 1, 2]);
	// The same turn with the other sign is no way round.
	expect(Math.hypot(...now.slice(5, 9))).toBeCloseTo(1, 5);
	expect(now[6]).toBeGreaterThan(0.3);
	expect(now[8]).toBeGreaterThan(0.9);
	expect(now[9]).toBeCloseTo(1.5, 5);
	// The second one is another thing a tick later: it waits for that.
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

test('what changes its shape while it moves goes on with what it belongs to', () => {
	// A king falls, and his robe is another part at every tick: it may not wait where he was.
	const at = (n: number) => {
		const turn = [Math.sin(n / 20), 0, 0, Math.cos(n / 20)];
		const [king, robe] = [6, 100 + n].map((part) => [part, 4, n * n, 0, 0, ...turn, 1 + n, 7, 0]);
		return new Float32Array([...king, ...robe]);
	};
	const now = between([at(1), at(2), at(3), at(4)], 0.5);
	expect([...now.slice(14, 21)]).toEqual([...now.slice(2, 9)]);
	expect(now[14]).toBeGreaterThan(5);
	// Its shape is the old one until the tick, and so is the size that goes with it.
	expect([now[12], now[21]]).toEqual([102, 3]);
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
	expect([run(17, 14), run(33, 6), run(33, 30)]).toEqual([3, 3, 0]);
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

test('a device begins where it was the last time, so a film does not stutter until it has learned', () => {
	let kept: string | null = null;
	const memory = { read: () => kept, write: (now: string) => void (kept = now) };
	const first = new Pace(memory);
	expect([first.fine, first.level]).toEqual([true, 3]);
	// Nearly all of them late: a step down after half as many pictures.
	for (let n = 0; n < 45; n++) {
		first.tell('gpu', 28);
		first.tell('picture', 33);
	}
	expect([first.fine, first.level]).toEqual([false, 3]);
	for (let n = 0; n < 45 * 2; n++) {
		first.tell('gpu', 28);
		first.tell('picture', 33);
	}
	const second = new Pace(memory);
	expect([second.fine, second.level]).toEqual([false, 1]);
	// What is kept wrongly or from another time counts as nothing.
	for (kept of ['?', '9', '-1', '1.5', '']) expect(new Pace(memory).level).toBe(3);
});

test('effects left out come back once the device keeps up, and less often each time it fails', () => {
	const pace = new Pace();
	const seconds = (n: number, late: number) => {
		for (let i = 0; i < n * 90; i++) {
			pace.tell('gpu', late ? 18 : 12);
			pace.tell('picture', i % 90 < late ? 33 : 17);
		}
	};
	// A slow start: the programs are built while it already plays.
	seconds(6, 20);
	expect([pace.fine, pace.level]).toEqual([false, 1]);
	seconds(5, 0);
	expect(pace.level).toBe(1);
	seconds(1, 0);
	expect(pace.level).toBe(2);
	// That was too much for it: twice as long until the next try.
	seconds(2, 3);
	expect(pace.level).toBe(1);
	seconds(11, 0);
	expect(pace.level).toBe(1);
	seconds(1, 0);
	expect(pace.level).toBe(2);
	seconds(200, 0);
	expect([pace.fine, pace.level]).toEqual([true, 3]);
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
	recorder.passes({ shadow: 1.5, scene: 6 });
	const trace = recorder.take({ ...about, size });
	expect(TRACE.parse(trace)).toEqual(trace);
	expect(trace).toMatchObject({ frames: 99, late: 0.01, heat: null, gpu: { p50: 9 } });
	expect(trace.passes?.scene.p50).toBe(6);
	expect(trace.frame).toEqual({ p50: 16, p95: 16, p99: 50, max: 50 });
	expect(trace.programs.game.p95).toBe(3);
	expect(trace.worst[0].ms).toBe(50);
	const empty = recorder.take({ ...about, size });
	expect([empty.frame, empty.passes]).toEqual([null, undefined]);
	const sound = { state: 'running', on: true, all: 3, here: 2, starts: 1, peak: 0.2, deaf: false };
	const loud = recorder.take({ ...about, size, sound });
	expect(TRACE.parse(loud)).toEqual(loud);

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

test('what sounds at the same time lies in rows below each other', () => {
	const clip = (id: string, at: number, seconds: number) => ({ id, at, seconds, text: id });
	const hall = [clip('a', 0, 15), clip('b', 15, 15)];
	expect(rowsOf(hall).count).toBe(1);
	const { row, count } = rowsOf([
		...hall,
		clip('step', 2, 1),
		clip('hit', 2.5, 3),
		clip('c', 14, 2)
	]);
	expect(count).toBe(3);
	expect(['a', 'b', 'step', 'hit', 'c'].map((id) => row.get(id))).toEqual([0, 0, 1, 2, 1]);
	expect(rowsOf([]).count).toBe(1);
});

test('what stands round everything says so, so that it throws no shadow', () => {
	expect(standing(3, 4, { place: [1, 2, 5] })).toEqual([3, 4, 1, 2, 5, 0, 0, 0, 1, 1, 0, 0]);
	expect(standing(3, 4, { place: [1, 2, 5], around: true }).at(-1)).toBe(1);
});

test('a late picture says whether the browser itself came late', () => {
	const recorder = new Recorder();
	const work = { places: 1, triangles: 1 };
	const one = (now: number, beat: number) =>
		recorder.picture({ now, second: now / 1000, programs: {}, work, beat });
	one(0, 0);
	one(17, 17);
	one(117, 100);
	one(217, 17);
	const about = { docs: {}, size: [1, 1] as [number, number] };
	const device = { kind: 'iphone', browser: '', gpu: '', screen: '' };
	const { worst } = recorder.take({ ...about, device });
	expect(worst.slice(0, 2)).toEqual([
		{ second: 0.12, ms: 100, beat: 100 },
		{ second: 0.22, ms: 100, beat: 17 }
	]);
});

test('a trace says what its loading was made of, and only where that is known', () => {
	const recorder = new Recorder();
	const about = {
		...{ docs: {}, size: [1920, 1080] as [number, number] },
		device: { kind: 'mac', browser: 'Safari 27.2', gpu: 'apple', screen: '1440x900@2' }
	};
	expect('loading' in recorder.take(about)).toBe(false);
	recorder.load = 900;
	recorder.loading = { grown: 400.123, kernel: 300 };
	const trace = recorder.take(about);
	expect(trace.loading).toEqual({ grown: 400.12, kernel: 300 });
	expect(TRACE.parse(trace).loading).toEqual(trace.loading);
});

test('the picture nobody sees has every part and every material a world will ever show', () => {
	const places = eachOnce([
		{ parts: [1, 2, 3, undefined], materials: [10, 11] },
		{ parts: [4], materials: [12, undefined, 13] },
		{ parts: [], materials: [14] }
	]);
	expect(places.length).toBe(5 * 12);
	const at = (n: number) => [0, 1, 2, 3, 4].map((i) => places[i * 12 + n]);
	expect(at(0)).toEqual([1, 2, 3, 4, 4]);
	expect(at(1)).toEqual([10, 11, 10, 12, 13]);
	expect(at(9)).toEqual([1, 1, 1, 1, 1]);
});

test('a thing of a world is turned and sized where it stands', () => {
	const [as, turned] = [
		standing(1, 2, { place: [3, 0, 4] }),
		standing(1, 2, { place: [3, 0, 4], turn: 90, size: 2, around: true })
	];
	expect(as).toEqual([1, 2, 3, 0, 4, 0, 0, 0, 1, 1, 0, 0]);
	expect(turned.slice(0, 5)).toEqual([1, 2, 3, 0, 4]);
	expect(turned[6]).toBeCloseTo(Math.SQRT1_2, 6);
	expect(turned[8]).toBeCloseTo(Math.SQRT1_2, 6);
	expect(turned.slice(9)).toEqual([2, 0, 1]);
});

test('what is one thing stands together, and is looked at from outside however large it is', () => {
	const boxes = [
		{ wide: 6, top: 5, low: 0.5 },
		{ wide: 1, top: 2, low: -0.5 }
	];
	expect(row(boxes, true)).toEqual({
		places: [
			[0, 0.5, 0],
			[0, 0.5, 0]
		],
		large: false,
		width: 12,
		height: 5.5
	});
});

test('a world says how its things are turned and where it is looked at from', () => {
	const say = {
		sun: { height: 40, turn: 0, strength: 3, warmth: 0 },
		sky: { strength: 1 },
		floor: { shader: { doc: 'plain', at: 'main' }, params: {} },
		assets: {},
		nodes: [{ id: 'a', asset: 'box', parts: ['box'], place: [0, 0, 0], turn: 30, size: 2 }],
		steps: [],
		views: [{ id: 'in', title: 'Inside', eye: [0, 1.6, 0], look: [0, 1.6, 1], fov: 60 }]
	};
	const files = {};
	expect(() => checkKind('world', { data: say, files })).not.toThrow();
	const wrong = (now: object) => () => checkKind('world', { data: { ...say, ...now }, files });
	expect(wrong({ nodes: [{ ...say.nodes[0], size: 0 }] })).toThrow();
	expect(wrong({ views: [{ ...say.views[0], fov: 0 }] })).toThrow();
});
