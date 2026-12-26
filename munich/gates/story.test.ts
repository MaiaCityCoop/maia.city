// The story's rules: an episode is two to three minutes long, a question is open at every moment of
// it, and the last one is carried into the next episode.
import { expect, test } from 'bun:test';
import { SERIES } from '../film/series';

/** Every cue of the series with its episode and its second within that episode. */
const cues = SERIES.flatMap((e, episode) => {
	let start = 0;
	return e.shots.flatMap((shot) => {
		const from = start;
		start += shot.lasts;
		return shot.cues.map((c) => ({
			id: c.id,
			episode,
			at: from + c.at,
			ends: from + c.at + c.lasts
		}));
	});
});
const cue = (id: string) => cues.find((c) => c.id === id);
const lasts = (i: number) => SERIES[i]!.shots.reduce((n, s) => n + s.lasts, 0);
const loops = SERIES.flatMap((e, episode) => (e.loops ?? []).map((l) => ({ ...l, episode })));

test('an episode lasts two to three minutes and has something at stake', () => {
	SERIES.forEach((e, i) => {
		expect([e.id, lasts(i) >= 120 && lasts(i) <= 180]).toEqual([e.id, true]);
		expect([e.id, (e.stake ?? '').length > 20]).toEqual([e.id, true]);
	});
});

test('a loop opens on a real line and closes on a later one, at most one episode on', () => {
	for (const l of loops) {
		const opens = cue(l.opens);
		expect([l.id, opens?.episode]).toEqual([l.id, l.episode]);
		if (!l.closes) {
			expect([l.id, l.episode]).toEqual([l.id, SERIES.length - 1]);
			continue;
		}
		const closes = cue(l.closes)!;
		expect([l.id, closes !== undefined]).toEqual([l.id, true]);
		const later = closes.episode - l.episode;
		expect([l.id, later === 1 || (later === 0 && closes.at > opens!.at)]).toEqual([l.id, true]);
	}
});

test('from its first quarter minute to its end, an episode never runs without an open question', () => {
	SERIES.forEach((e, i) => {
		const spans = loops.flatMap((l) => {
			const opens = cue(l.opens)!;
			const closes = l.closes ? cue(l.closes)! : undefined;
			if (opens.episode > i || (closes && closes.episode < i) || opens.episode < i - 1) return [];
			const from = opens.episode < i ? 0 : opens.at;
			return [[from, closes && closes.episode === i ? closes.ends : lasts(i)] as const];
		});
		const empty: number[] = [];
		for (let t = 15; t < lasts(i); t++)
			if (!spans.some(([a, b]) => t >= a && t <= b)) empty.push(t);
		expect([e.id, empty]).toEqual([e.id, []]);
		expect([e.id, (e.loops ?? []).length >= 3]).toEqual([e.id, true]);
	});
});
