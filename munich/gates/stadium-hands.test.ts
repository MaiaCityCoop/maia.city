// Spectators at arm's length: a hand ends in fingers or in a blunt edge and has a thumb, never in a
// point; no loose strands float over a head; and a beard lets skin through.
import { describe, expect, test } from 'bun:test';
import { calmHair } from '../engine/stadium/crowd/hair';
import { armsWithHands } from '../engine/stadium/crowd/hand';
import { BEARD, shaved } from '../engine/stadium/crowd/paint.glsl';
import { B } from '../engine/people/motion/bones';
import { COMB_MARK, MARKS, PAINT } from '../engine/people/models/paint';
import { SKIN } from '../engine/people/skin';

describe('the crowd seen from a seat among them', () => {
	test('no hand ends in a point, and each has a thumb', () => {
		for (const cut of ['long', 'thick', 'short', 'none'] as const)
			for (const grade of ['fine', 'plain', 'small'] as const) {
				const { corners } = armsWithHands(cut, 'man', grade);
				const hand = corners.filter((c) => c.hold[0] === B.handR).map((c) => c.p);
				const low = Math.min(...hand.map((p) => p[1]));
				const ends = hand.filter((p) => p[1] < low + 0.004).map((p) => p[2]);
				const wide = Math.max(...ends) - Math.min(...ends);
				// One blunt finger is the longest, a hand without fingers ends as wide as four.
				expect([cut, grade, wide > (grade === 'fine' ? 0.007 : 0.04)]).toEqual([cut, grade, true]);
				const thumb = hand.some((p) => p[2] < -0.055 && p[1] > 0.77);
				expect([cut, grade, thumb]).toEqual([cut, grade, grade !== 'small']);
			}
	});
	test('fingers of the nearest are parted from each other', () => {
		const { corners } = armsWithHands('long', 'man', 'fine');
		const row = corners
			.filter((c) => c.hold[0] === B.handR && c.p[1] < 0.775 && c.p[2] > -0.05)
			.map((c) => c.p[2])
			.sort((a, b) => a - b);
		const gaps = row.filter((z, i) => i && z - row[i - 1]! > 0.002).length;
		expect(gaps).toBeGreaterThanOrEqual(3);
	});
	test('hair has no last skin of single strands', () => {
		let heads = 0;
		for (const [name, near, fine] of calmHair())
			for (const { triangles, data } of [near, fine]) {
				heads++;
				expect(triangles).toBeGreaterThan(20);
				for (let t = 0; t < triangles; t++) {
					const paint = data[t * 24 + 4]!;
					if (Math.floor(paint) !== PAINT.hair) continue;
					const level = Math.floor(Math.round((paint % 1) * MARKS) / COMB_MARK.shell) % 4;
					if (level === 3) throw new Error(`${name} keeps its tips`);
				}
			}
		expect(heads).toBeGreaterThan(20);
	});
	test('beards are softened where the city paints them', () => {
		expect(SKIN).toContain(BEARD);
		expect(shaved(SKIN)).not.toContain(BEARD);
	});
});
