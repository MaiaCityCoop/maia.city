// The template of an episode: a filled form becomes an episode the player can play, every scene of
// it becomes an upright short, and what is missing is said in a sentence a writer understands.
import { expect, test } from 'bun:test';
import { farBlur, fovOf } from '../engine/lens/optics';
import { check } from '../film/frame/check';
import { lake } from '../film/frame/forms/lake';
import { FRAMES, frameOf, keyOf, nameOf } from '../film/frame/frames';
import lock from '../film/frame/frames/lock.json';
import { make } from '../film/frame/make';
import { short } from '../film/frame/short';
import type { Form, V3 } from '../film/frame/types';
import { turned, uprightFov } from '../film/frame/upright';
import { poseAt } from '../film/path';
import { SERIES } from '../film/series';
import type { Episode, Key } from '../film/types';

const RAD = Math.PI / 180;
const film = make(lake);
const long = (e: Episode) => e.shots.reduce((n, s) => n + s.lasts, 0);

/** The lake's form with one thing changed, and the rules it then breaks. */
function broken(change: (form: Form) => void): string[] {
	const form = structuredClone(lake) as Form;
	change(form);
	return [...new Set(check(form).map((p) => p.rule))];
}
const scene = (form: Form, id: string) => form.scenes.find((s) => s.id === id)!;

test('the filled form of the lake is a whole film, is a draft and is not in the series', () => {
	expect(check(lake).map((p) => `${p.where}: ${p.says}`)).toEqual([]);
	expect(lake.draft).toBe(true);
	expect(SERIES.map((e) => e.id)).not.toContain(lake.id);
	expect(long(film)).toBeGreaterThanOrEqual(600);
});

test('form and frame make the episode of film/types.ts, the same one every time', () => {
	const episode: Episode = film;
	expect(make(lake)).toEqual(film);
	expect(episode.hook.endsWith('?')).toBe(true);
	expect(episode.cliffhanger.length).toBeGreaterThan(20);
	expect(episode.stake.length).toBeGreaterThan(20);
	const cues = episode.shots.flatMap((s) => s.cues.map((c) => c.id));
	const ids = [...episode.shots.map((s) => s.id), ...cues];
	expect(new Set(ids).size).toBe(ids.length);
	for (const loop of episode.loops) {
		expect(cues).toContain(loop.opens);
		if (loop.closes) expect(cues.indexOf(loop.closes)).toBeGreaterThan(cues.indexOf(loop.opens));
	}
	// Only the cliffhanger is carried into the next episode.
	expect(episode.loops.filter((l) => !l.closes).map((l) => l.id)).toEqual(['lake-next']);
	for (const shot of episode.shots) {
		let free = 0;
		for (const cue of shot.cues) {
			expect([cue.id, cue.at >= free]).toEqual([cue.id, true]);
			expect([cue.id, cue.text.length / cue.lasts <= 18]).toEqual([cue.id, true]);
			free = cue.at + cue.lasts;
		}
		expect([shot.id, free <= shot.lasts]).toEqual([shot.id, true]);
	}
});

test('the film opens on before, after, before from one camera and ends in one unbroken shot', () => {
	const [before, after, again] = film.shots;
	expect([before!.part, after!.part, again!.part]).toEqual(Array(3).fill('before-after'));
	expect(before!.keys).toMatchObject([{ eye: lake.fixed.eye, look: lake.fixed.look }]);
	expect(after!.keys).toEqual(before!.keys);
	expect(again!.layers).toEqual(before!.layers);
	expect(after!.layers).not.toEqual(before!.layers);
	const last = film.shots.at(-1)!;
	expect(film.shots.filter((s) => s.part === 'final')).toEqual([last]);
	expect(last.lasts).toBeGreaterThanOrEqual(25);
});

/** Where a point falls in a picture so many pixels large: right of and above its middle. */
function seen(key: Key, at: V3, [wide, high]: [number, number]): [number, number] {
	const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
	const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	const way = sub(key.look, key.eye);
	const far = Math.hypot(...way);
	const ahead = way.map((v) => v / far) as V3;
	const flat = Math.hypot(ahead[0], ahead[2]);
	const right: V3 = [-ahead[2] / flat, 0, ahead[0] / flat];
	const up: V3 = [-ahead[1] * (ahead[0] / flat), flat, -ahead[1] * (ahead[2] / flat)];
	const to = sub(at, key.eye);
	const pixels = high / 2 / Math.tan((key.fov! / 2) * RAD) / dot(to, ahead);
	expect(wide).toBeGreaterThan(0);
	return [dot(to, right) * pixels, dot(to, up) * pixels];
}

test('turned upright, what the shot looks at stays in the middle and as large as before', () => {
	// tan(21 degrees) is 0.38386; times 16/9 it is the tangent of 34.31 degrees, half of 68.62.
	expect(uprightFov(42, [9, 16])).toBeCloseTo(68.62, 2);
	const key: Key = { eye: [0, 1.5, 0], look: [0, 1.5, -10], fov: 42 };
	const [up] = turned([key], [9, 16]);
	expect(seen(up!, key.look, [1080, 1920])).toEqual([0, 0]);
	// Two metres tall, ten metres away: 281 pixels in the wide picture and 281 in the upright one.
	const size = (k: Key, of: [number, number]) =>
		seen(k, [0, 2.5, -10], of)[1] - seen(k, [0, 0.5, -10], of)[1];
	expect(size(key, [1920, 1080])).toBeCloseTo(281.35, 1);
	expect(size(up!, [1080, 1920])).toBeCloseTo(size(key, [1920, 1080]), 6);
	// A subject beside the middle is brought into it.
	const beside: V3 = [3, 1.2, -9];
	const [moved] = turned([key], [9, 16], beside);
	const [x, y] = seen(moved!, beside, [1080, 1920]);
	expect(Math.hypot(x, y)).toBeCloseTo(0, 6);
});

test('a lens turned upright keeps its angle across the narrow side and its blur', () => {
	const at = film.shots.findIndex((s) => s.take?.lens?.mm !== undefined);
	const wide = film.shots[at]!;
	const from = film.scenes.find((s) => s.id === wide.scene)!;
	const tall = short(film, from.id).shots[at - from.first]!;
	const [a, b] = [wide.take!.lens!, tall.take!.lens!];
	const [mm, wideMm] = [b.mm as number, a.mm as number];
	expect(fovOf(mm)).toBeCloseTo(uprightFov(fovOf(wideMm), [9, 16]), 6);
	const blur = (m: number, stop: number, high: number) => farBlur(m, stop, 1000) * high;
	expect(blur(mm, b.stop as number, 1920) / blur(wideMm, a.stop as number, 1080)).toBeCloseTo(1, 2);
});

test('every scene is a short of its own: upright, from nought, with its own first and last line', () => {
	for (const s of film.scenes) {
		const own = short(film, s.id);
		const same = film.shots.slice(s.first, s.first + own.shots.length);
		expect(own.title).toBe(s.title);
		expect(own.title).not.toBe(film.title);
		expect(own.shape).toEqual([9, 16]);
		expect(long(own)).toBeCloseTo(s.to - s.from, 6);
		expect(long(own)).toBeLessThanOrEqual(80);
		const cues = own.shots.flatMap((shot) => shot.cues);
		expect(cues[0]!.text).toBe(s.short.first.text);
		expect(own.shots[0]!.cues[0]!.at).toBeLessThanOrEqual(2);
		expect(cues.at(-1)!.text).toBe(s.short.last.text);
		// The same city: versions, weather and the second at which everybody stands where they stand.
		expect(own.shots.map((x) => [x.layers, x.mix, x.changes, x.world, x.from])).toEqual(
			same.map((x) => [x.layers, x.mix, x.changes, x.world, x.from])
		);
		for (const shot of own.shots)
			for (const layer of shot.layers) expect(shot.mix).toHaveProperty(layer);
		const { top, bottom } = own.subtitles!;
		expect(top + bottom).toBeLessThan(1);
		expect(bottom).toBeGreaterThan(0.2);
		const ids = cues.map((c) => c.id);
		expect(ids.filter((id) => film.shots.some((x) => x.cues.some((c) => c.id === id)))).toEqual([]);
		for (const loop of own.loops) expect(ids).toContain(loop.opens);
	}
});

test('a shot may bring its own upright camera; it is used as it is, widened like the others', () => {
	const form = structuredClone(lake) as Form;
	const shot = scene(form, 'the-goose').shots[0]!;
	shot.upright = [{ eye: [1, 2, 3], look: [4, 5, 6], fov: 30 }];
	const own = short(make(form), 'the-goose').shots[0]!;
	expect(own.keys).toEqual([{ eye: [1, 2, 3], look: [4, 5, 6], fov: uprightFov(30, [9, 16]) }]);
	expect(poseAt(own, 1).eye).toEqual([1, 2, 3]);
});

test('a frame is data with a version, and one that was used is never changed', () => {
	expect(FRAMES.map(nameOf)).toContain(lake.frame);
	// Do not renew a line of the lock: write the better frame as a new file with the next version.
	expect(Object.fromEntries(FRAMES.map((f) => [nameOf(f), keyOf(f)]))).toEqual(lock);
	const frame = frameOf(lake.frame);
	const slower = { ...frame, version: 99, opening: { before: 5, after: 2, again: 1 } };
	expect(
		make(lake, slower)
			.shots.slice(0, 3)
			.map((s) => s.lasts)
	).toEqual([5, 2, 1]);
	expect(film.shots.slice(0, 3).map((s) => s.lasts)).toEqual(Object.values(frame.opening));
	expect(() => frameOf('scenes@0')).toThrow('no frame named scenes@0');
});

test('the film: before, final scene, cliffhanger and promise', () => {
	expect(broken((f) => Reflect.deleteProperty(f, 'before'))).toContain('no-before');
	expect(broken((f) => (f.before = { ...f.after, evidence: 'x' }))).toContain('no-before');
	expect(broken((f) => (f.final.lasts = 14))).toContain('final-length');
	expect(broken((f) => (f.final.lasts = 40))).toEqual(['final-length']);
	expect(broken((f) => (scene(f, 'the-shore').shots[1]!.part = 'final'))).toContain('final-cut');
	expect(broken((f) => (f.final.keys.at(-1)!.eye = [1500, 90, -2400]))).toEqual(['final-end']);
	expect(broken((f) => (f.next.wrong = ''))).toEqual(['no-cliffhanger']);
	expect(broken((f) => (f.next.place = ''))).toEqual(['no-cliffhanger']);
	expect(broken((f) => (f.promises = []))).toEqual(['promise']);
	expect(broken((f) => (f.promises[0]!.shot = 'nowhere'))).toEqual(['promise']);
	expect(broken((f) => (f.title = 'A Quiet Evening'))).toEqual(['promise']);
});

test('the film: words, cuts, questions and minutes in which nothing changes', () => {
	const crowd = 'word '.repeat(60).trim();
	expect(broken((f) => (scene(f, 'the-goose').shots[0]!.lines![0]![1] = crowd))).toContain('words');
	expect(
		broken((f) => {
			const { shots } = scene(f, 'the-goose');
			shots[1]!.keys = structuredClone(shots[0]!.keys);
		})
	).toEqual(['same-cut']);
	expect(
		broken((f) => Reflect.deleteProperty(f.questions.find((q) => q.kind === 'small')!, 'closes'))
	).toEqual(['left-open']);
	expect(broken((f) => (f.questions.find((q) => q.kind === 'film')!.closes = 'points'))).toEqual([
		'great-question'
	]);
	expect(
		broken((f) => {
			const [a, b] = [scene(f, 'the-line'), scene(f, 'the-sky')];
			[b.place, b.light] = [a.place, a.light];
		})
	).toEqual(['same-scene']);
	expect(
		broken((f) => {
			const s = scene(f, 'the-dark');
			[s.turn, s.question.closes] = [s.question.opens, s.question.opens];
		})
	).toContain('still-minute');
	expect(broken((f) => (scene(f, 'the-goose').joined = 'and then' as 'but'))).toEqual(['joined']);
	expect(broken((f) => (f.facts = []))).toEqual(['fact']);
	// At eight in the evening in July the sun stands in the west-north-west: this looks away from it.
	const away: Key[] = [{ eye: [1605, 1.2, -2460], look: [1612, 1.1, -2456] }];
	expect(broken((f) => (scene(f, 'the-goose').shots.at(-1)!.keys = away))).toEqual(['flat-light']);
});

test('a scene stands alone: its own question, first line, end and length', () => {
	const goose = (change: (s: Form['scenes'][number]) => void) =>
		broken((f) => change(scene(f, 'the-goose')));
	expect(goose((s) => (s.question.closes = 'points'))).toEqual(['scene-question']);
	expect(goose((s) => (s.short.first.text = 'Then it cried out.'))).toEqual(['scene-first']);
	expect(goose((s) => (s.short.first.text = 'A goose, as we saw, is loud.'))).toEqual([
		'scene-first'
	]);
	expect(goose((s) => (s.short.last.text = ''))).toEqual(['scene-end']);
	expect(goose((s) => (s.answer = ''))).toEqual(['scene-end']);
	expect(goose((s) => (s.shots.at(-1)!.lasts += 30))).toContain('scene-length');
	expect(goose((s) => (s.fresh.evidence = ''))).toEqual(['scene-fresh']);
	expect(goose((s) => (s.shots[0]!.take = { lens: { mm: 12 } }))).toEqual(['too-wide']);
	expect(goose((s) => (s.shots[0]!.keys[0]!.fov = 80))).toEqual(['lens']);
	const says = check({ ...lake, scenes: lake.scenes.slice(1) }).map((p) => p.says);
	expect(says.every((s) => /^[A-Z"].*[.?!]$/s.test(s))).toBe(true);
});
