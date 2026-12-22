// Brand motion: short scenes in which small actors, drawn in the brand's dots from above, act on
// what they see around them until a picture appears. Each scene is a plain simulation of a seed,
// so the same seed plays the same take, and this file plays every one of them to its end.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { APPS } from '../src/lib/apps';
import { H, STEP, W, type Sim } from '../src/lib/motion/engine';
import { lineAt, play, SCENES } from '../src/lib/motion/scenes';
import { STAR } from '../src/lib/motion/star';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SEEDS = [1, 7, 42];
const picture = (sim: Sim) =>
	JSON.stringify(sim.frame().people.map((p) => [Math.round(p.x), Math.round(p.y), p.holds]));
const scene = (id: string) => SCENES.find((s) => s.id === id)!;
const last = (id: string, seed: number) => play(scene(id), seed, scene(id).seconds).frame();

test('a few ideas, each named, told in one line and 5 to 20 seconds long', () => {
	expect(SCENES.length).toBeGreaterThanOrEqual(6);
	expect(new Set(SCENES.map((s) => s.id)).size).toBe(SCENES.length);
	for (const s of SCENES) {
		expect(s.seconds, s.id).toBeGreaterThanOrEqual(5);
		expect(s.seconds, s.id).toBeLessThanOrEqual(20);
		expect(s.title.length, s.id).toBeGreaterThan(3);
		expect(s.idea.length, s.id).toBeGreaterThan(20);
	}
});

for (const s of SCENES)
	test(`${s.title}: moves, stays drawable, and a seed is a take`, () => {
		for (const seed of SEEDS) {
			const sim = s.create(seed);
			const first = picture(sim);
			for (let t = 0; t < s.seconds; t += STEP) {
				sim.step(t);
				// ten looks a second
				if (Math.round(t / STEP) % 6) continue;
				for (const p of sim.frame().people) {
					expect(Number.isFinite(p.x + p.y + p.face)).toBe(true);
					expect(Math.abs(p.x - W / 2)).toBeLessThan(W / 2 + 120);
					expect(Math.abs(p.y - H / 2)).toBeLessThan(H / 2 + 120);
				}
			}
			expect(picture(sim)).not.toBe(first);
		}
		expect(picture(play(s, 1, 6))).toBe(picture(play(s, 1, 6)));
		expect(picture(play(s, 1, 3))).not.toBe(picture(play(s, 2, 3)));
	});

test('the gathering ends as the logo: the star of mark.svg, one actor per dot', () => {
	const dots = [
		...read('src/lib/assets/mark.svg').matchAll(/cx="([\d.]+)" cy="([\d.]+)" r="(\d+)"/g)
	]
		.map((m) => [Number(m[1]) - 399.5, Number(m[2]) - 400.5, Number(m[3])])
		.slice(1);
	const near = (a: readonly number[], b: readonly number[]) =>
		a.every((v, i) => Math.abs(v - b[i]!) < 0.2);
	expect(STAR).toHaveLength(dots.length);
	for (const d of dots) expect(STAR.some((s) => near(s, d))).toBe(true);
	for (const seed of SEEDS) {
		const { people } = last('gathering', seed);
		for (const [x, y] of STAR)
			expect(people.some((p) => Math.hypot(p.x - W / 2 - x, p.y - H / 2 - y) < 3)).toBe(true);
		expect(people.every((p) => p.ink === 'sun')).toBe(true);
	}
});

test('the spark reaches everyone, the houses get finished, the table seats all', () => {
	for (const seed of SEEDS) {
		const spark = play(scene('spark'), seed, 0);
		const crowd = spark.frame().people.length;
		expect(spark.frame().people.filter((p) => p.holds === 'sun')).toHaveLength(1);
		expect(last('spark', seed).over.filter((d) => d.ink === 'sun')).toHaveLength(crowd);
		expect(last('raising', seed).people.every((p) => p.holds === null)).toBe(true);
		expect(last('raising', seed).under.some((d) => d.ink === 'pale')).toBe(false);
		const table = last('table', seed);
		expect(table.under.filter((d) => d.ink === 'sun')).toHaveLength(table.people.length);
	}
});

test('the voice: short lines in order, each with time to be read, spoken from their second', () => {
	for (const s of SCENES) {
		expect(s.lines.length, s.id).toBeGreaterThanOrEqual(3);
		expect(lineAt(s, 0), s.id).toBe('');
		s.lines.forEach((l, i) => {
			const until = s.lines[i + 1]?.at ?? s.seconds;
			// at most 20 characters a second, the usual limit for subtitles
			expect(l.text.length / (until - l.at), l.text).toBeLessThanOrEqual(20);
			expect(lineAt(s, l.at), s.id).toBe(l.text);
		});
	}
});

test('it is an app of the dashboard, and motion only starts by itself where it is welcome', () => {
	expect(APPS.find((a) => a.view === 'motion')).toMatchObject({
		title: 'Brand motion',
		who: 'admin'
	});
	expect(read('src/routes/+page.svelte')).toContain("import('#lib/BrandMotion.svelte')");
	expect(read('src/lib/motion/Stage.svelte')).toContain('prefers-reduced-motion: reduce');
	expect(read('src/lib/motion/Stage.svelte')).toContain('cancelAnimationFrame');
});
