import { describe, expect, test } from 'bun:test';
import type { Thing as Entry } from '../catalogue';
import { load, undo, use } from './choices';
import { readVisit, landing, written } from './visit';
import { memoriesOf, mingled, sourceOf, thingsOf } from './source';
import { titlesOf, when } from './strip';
import type { Version } from './thing';

const entry = (id: string, more: Partial<Entry> = {}): Entry => ({
	...{ id, slot: id, family: 'trees', name: id, says: `${id} says`, tags: ['green'] },
	...{ seasons: [], places: [], by: 'maia', licence: '', rests: [], at: '', from: [] },
	state: 'runs',
	...more
});
const fine = entry('trees.species.lime@fine-1', {
	...{ slot: 'trees.species.lime', plug: 'fine-1', state: 'kept', at: '2026-12-26T21:49Z' }
});
const old = entry('trees.species.lime@old-1', {
	...{ slot: 'trees.species.lime', plug: 'old-1', state: 'broken', at: '2026-12-26T19:52Z' },
	broke: 'It has no leaves.'
});

describe('things from records', () => {
	test('records of one slot are one thing, and what stands in the city today comes last', () => {
		const [lime, ...rest] = thingsOf([fine, entry('trees.species.lime'), old]);
		expect(rest).toEqual([]);
		expect(lime!.versions.map((v) => v.name)).toEqual(['old-1', 'fine-1', 'own']);
		expect(lime!.versions[0]!.broke).toBe('It has no leaves.');
		expect(lime!.seen).toBe(true);
	});
	test('a kept version that somebody chose is the one of today', () => {
		const chosen = { ...fine, state: 'runs' as const };
		const [lime] = thingsOf([chosen, { ...entry('trees.species.lime'), state: 'kept' }]);
		expect(lime!.versions.map((v) => v.name)).toEqual(['own', 'fine-1']);
	});
	test('a walk along the wall meets every family once before one comes again', () => {
		const things = thingsOf([
			...['a.b.one', 'a.b.two', 'a.b.three'].map((id) => entry(id)),
			entry('ground.sand', { slot: undefined, family: 'ground' }),
			...['c.d.one', 'c.d.two'].map((id) => entry(id, { family: 'boats' }))
		]);
		const ids = mingled(things).map((t) => t.id);
		expect(ids).toEqual(['a.b.one', 'c.d.one', 'a.b.two', 'c.d.two', 'a.b.three', 'ground.sand']);
	});
	test('what the city has most of comes first', () => {
		const things = thingsOf([
			entry('a.b.rare', { often: 2 }),
			entry('a.b.common', { often: 90 }),
			entry('c.d.odd', { family: 'boats' }),
			entry('e.f.lamp', { family: 'lamps', often: 500 })
		]);
		const ids = mingled(things).map((t) => t.id);
		expect(ids).toEqual(['e.f.lamp', 'a.b.common', 'c.d.odd', 'a.b.rare']);
	});
	test('memories: each picture once, evenly picked, the first and the last among them', () => {
		const files = Array.from({ length: 30 }, (_, i) => `plants-${i}.jpg`);
		const steps = files.flatMap((picture, i) => {
			const step = { step: `s${i}`, at: `2026-12-26T20:${10 + i}Z`, by: 'maia', files: [0] };
			return [0, 1].map(() => ({ ...step, more: 1, less: 0, picture }));
		});
		const night: any = {
			files: ['engine/plants/grow.ts'],
			areas: { plants: steps.map((s) => ({ ...s, picture: { file: s.picture, off: 0 } })) },
			sheet: { wide: 240, high: 135, across: 14, files }
		};
		const lime = entry('trees.species.lime', { from: ['engine/plants/grow.ts'] });
		const past = memoriesOf(lime, night, 'night.webp');
		expect(past).toHaveLength(9);
		expect(past[0]!.print).toEqual({
			...{ sheet: 'night.webp', x: 0, y: 0, wide: 240, high: 135, all: [3360, 405] }
		});
		expect(past.at(-1)!.print).toMatchObject({ x: 240, y: 270 });
	});
	test('the real shelf opens from the text alone, and typing finds what one means', async () => {
		const file = Bun.file(`${import.meta.dir}/../../bake/library/things.jsonl`);
		if (!(await file.exists())) return;
		const never = () => Promise.reject(new Error('no code is needed for the wall'));
		const source = await sourceOf({
			slots: { '/slots/boats.ts': never },
			...{ kept: {}, baked: () => file.text(), print: 'test' }
		});
		expect(source.things.length).toBeGreaterThan(100);
		expect(source.find('boat', '')[0]!.family).toBe('Boats');
		expect(source.find('lime', 'Trees').map((t) => t.id)).toContain('trees.species.lime');
		expect(source.find(' ', '')).toEqual(source.things);
	});
});

describe('versions in words', () => {
	const of = (at: string) => ({ name: 'x', at, says: '' }) as Version;
	test('a day as people say it', () => {
		expect(when('2026-12-26T21:49Z')).toBe('26 December, 21:49');
		expect(when('2026-03-01')).toBe('1 March');
		expect(when('early on')).toBe('early on');
	});
	test('the hour is enough while all are of one day', () => {
		const [a, b, c] = ['2026-12-26T19:52Z', '2026-12-26T21:49Z', '2026-12-27T08:00Z'].map(of);
		expect(titlesOf([a!, b!, c!])).toEqual(['19:52', '21:49', 'Today']);
		expect(titlesOf([a!, c!, b!])).toEqual(['26 December, 19:52', '27 December, 08:00', 'Today']);
	});
});

describe('the city', () => {
	const shelf = () => {
		const all = new Map<string, string>();
		return {
			getItem: (key: string) => all.get(key) ?? null,
			setItem: (key: string, value: string) => void all.set(key, value)
		};
	};
	test('a choice is one row, and every one can be taken back', () => {
		const mine = shelf();
		expect(use(mine, 'trees.species.lime', 'fine-1')).toEqual({
			'all/trees.species.lime': 'fine-1'
		});
		use(mine, 'blocks', 'plain');
		expect(use(mine, 'trees.species.lime', null)).toEqual({ 'all/blocks': 'plain' });
		expect(undo(mine)).toMatchObject({ 'all/trees.species.lime': 'fine-1' });
		expect(undo(mine)).toEqual({ 'all/trees.species.lime': 'fine-1' });
		expect([undo(mine), undo(mine)]).toEqual([{}, {}]);
		expect(load(mine).before).toEqual([]);
	});
	test('whatever lies in the store, a sound row comes out', () => {
		const mine = shelf();
		mine.setItem('munich.choices', '{"now":{"all/blocks":3,"x":"y"},"before":7}');
		expect(load(mine)).toEqual({ now: {}, before: [] });
		mine.setItem('munich.choices', 'no');
		expect(load(mine)).toEqual({ now: {}, before: [] });
	});
	test('the way there is read again, and one lands in front of it, facing it', () => {
		const visit = readVisit(written({ x: 1660.7, z: -2653.2 }, 14.2))!;
		expect(visit).toEqual({ x: 1660.7, z: -2653.2, stand: 14 });
		const { x, z, yaw } = landing(visit);
		expect(Math.hypot(x - visit.x, z - visit.z)).toBeCloseTo(14, 6);
		// Going `stand` metres the way one faces ends at the thing.
		expect(x + Math.sin(yaw) * 14).toBeCloseTo(visit.x, 6);
		expect(z - Math.cos(yaw) * 14).toBeCloseTo(visit.z, 6);
		for (const bad of ['', '#at=', '#at=1', '#at=a,b', '#x']) expect(readVisit(bad)).toBeNull();
	});
});
