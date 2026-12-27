// The film's rules: a camera never dips below the ground or into a house, subtitles can be read,
// every episode opens a question and leaves one open.
import { expect, test } from 'bun:test';
import { poseAt } from '../film/path';
import { SERIES } from '../film/series';
import { within } from '../city/outlines';
import { ground, outlines } from './read';

const shots = SERIES.flatMap((e) => e.shots);

test('the camera stays out of the ground and out of the houses', () => {
	const height = ground();
	const { list } = outlines();
	const hits: string[] = [];
	for (const shot of shots)
		for (let t = 0; t <= shot.lasts; t += 0.5) {
			const [x, h, z] = poseAt(shot, t).eye;
			if (h < 1.4) hits.push(`${shot.id}@${t}: ${h.toFixed(1)} m over the ground`);
			const y = h + height(x, z);
			const inside = list.find(
				(o) => y > o.base + o.bottom - 1 && y < o.base + o.top + 1 && within(o.ring, x, z)
			);
			if (inside) hits.push(`${shot.id}@${t}: inside building ${inside.i}`);
		}
	expect(hits).toEqual([]);
});

test('subtitles are readable, in order and inside their shot', () => {
	for (const shot of shots) {
		let free = 0;
		for (const cue of shot.cues) {
			expect([cue.id, cue.at >= free]).toEqual([cue.id, true]);
			expect([cue.id, cue.at + cue.lasts <= shot.lasts]).toEqual([cue.id, true]);
			expect([cue.id, cue.text.length / cue.lasts <= 18]).toEqual([cue.id, true]);
			free = cue.at + cue.lasts;
		}
	}
	const ids = shots.flatMap((s) => [s.id, ...s.cues.map((c) => c.id)]);
	expect(new Set(ids).size).toBe(ids.length);
});

test('every episode asks a question and ends on an open one', () => {
	for (const e of SERIES) {
		expect(e.hook.endsWith('?')).toBe(true);
		expect(e.cliffhanger.length).toBeGreaterThan(20);
	}
});
