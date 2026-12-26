// Nothing that was built, or that broke, drops out of the story.
import { expect, test } from 'bun:test';
import { LOG } from '../film/log';
import { mixesOf } from '../film/screen';
import { SERIES } from '../film/series';
import { KEPT } from '../versions';

const kept = Object.entries(KEPT).flatMap(([part, of]) =>
	Object.keys(of ?? {}).map((name) => `${part}/${name}`)
);
const shownIn = (id: string) =>
	new Set(
		(SERIES.find((e) => e.id === id)?.shots ?? []).flatMap((shot) =>
			mixesOf(shot).flatMap((mix) => Object.entries(mix).map(([part, name]) => `${part}/${name}`))
		)
	);

test('every kept version has a place in the story log', () => {
	const logged = new Set(LOG.flatMap((e) => e.versions ?? []));
	expect(kept.filter((v) => !logged.has(v))).toEqual([]);
	expect([...logged].filter((v) => !kept.includes(v))).toEqual([]);
});

test('every kept version that was broken has its failure in the log', () => {
	const failures = new Set(LOG.filter((e) => e.broke).flatMap((e) => e.versions ?? []));
	const broken = Object.entries(KEPT).flatMap(([part, of]) =>
		Object.entries(of ?? {}).flatMap(([name, k]) => (k.broke ? [`${part}/${name}`] : []))
	);
	expect(broken.length).toBeGreaterThan(0);
	expect(broken.filter((v) => !failures.has(v))).toEqual([]);
});

test('a step counts as told only when its episode shows it', () => {
	for (const e of LOG.filter((x) => x.episode)) {
		expect([e.id, SERIES.some((s) => s.id === e.episode)]).toEqual([e.id, true]);
		const shown = shownIn(e.episode!);
		expect([e.id, (e.versions ?? []).filter((v) => !shown.has(v))]).toEqual([e.id, []]);
	}
});

test('every episode tells at least one logged step, and every entry says how it went', () => {
	for (const s of SERIES) expect([s.id, LOG.some((e) => e.episode === s.id)]).toEqual([s.id, true]);
	for (const e of LOG) expect([e.id, Boolean(e.broke ?? e.worked)]).toEqual([e.id, true]);
	expect(new Set(LOG.map((e) => e.id)).size).toBe(LOG.length);
});
