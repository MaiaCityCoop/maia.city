// A phone that is too weak for the city gets the same one in other numbers: first less sharp, then
// under a smaller lid and with a shorter reach. It is told in one quiet line, and no card asks.
import { expect, test } from 'bun:test';
import { Governor } from '../engine/governor';
import { coming, LADDER, lidOf, POT, SITES, STEPS, streams } from '../engine/stream/budget';
import { type Eye, type Part, type TileNote, under } from '../engine/stream/contract';
import { Keeper, limitsOf } from '../engine/stream/keeper';
import { wishesOf } from '../engine/stream/wishes';
import { needed } from '../engine/pocket';
import { PARTS } from '../engine/parts';
import { boxOf, tilesIn } from '../city/tile';
import { below, type Kept, type Mark, opens, type Weight, weightOf } from '../ui/stay/ladder';
import { carried } from '../ui/stay/picked';

const mark = (rung: Weight): Mark => ({
	...{ rung, when: 'while building trees', screen: '402 × 714 at 3x', after: 9, late: 0 }
});

test('sharpness gives way before the lid does, and nothing ever grows on the way down', () => {
	expect(LADDER).toEqual(['pocket', 'soft', 'bare', 'plain']);
	const steps = LADDER.map((name) => STEPS[name]);
	for (const [i, now] of steps.entries()) {
		const last = steps[i - 1];
		if (!last) continue;
		for (const what of ['lid', 'reach', 'sharp'] as const)
			expect(now[what]).toBeLessThanOrEqual(last[what]);
		// Whoever has to do with less room has had the coarser picture before.
		if (now.lid < last.lid) expect(steps[i - 1]!.sharp).toBeLessThan(steps[0]!.sharp);
	}
	expect(steps[1]!.sharp).toBeLessThan(steps[0]!.sharp);
	expect([steps[1]!.lid, steps[1]!.reach, steps[1]!.rung]).toEqual([1, 1, 'pocket']);
	expect(lidOf('pocket')).toEqual(POT);
});

test('the smallest city is the same one: whatever comes by itself comes there, under a smaller lid', () => {
	const files = { rung: 'bare', tiles: {} } as const;
	expect(streams(files)).toBe(true);
	for (const name of Object.keys(SITES)) expect(coming(files).has(name as never)).toBe(true);
	expect(coming(files)).toEqual(coming({ ...files, rung: 'pocket' }));
	const lid = lidOf('bare');
	expect(lid.card).toBeLessThan(POT.card);
	// And no place is so heavy that it could never come.
	for (const weight of Object.values(SITES)) expect(under(weight, lid)).toBe(true);
});

test('with a shorter reach fewer tiles are asked for, and the lid of its step is the lid', () => {
	const tiles: TileNote[] = tilesIn().map((id) => ({ id, box: boxOf(id), bytes: { body: 1e6 } }));
	const part = {
		...{ name: 'paper', tiles, kinds: [{ name: 'body', reach: () => 900 }] },
		...{ build: () => new Promise(() => {}), gone: () => {}, shown: () => {} }
	} as unknown as Part;
	const eye = { x: 0, z: 0, above: 2, speed: [0, 0], ahead: [0, -1] } as unknown as Eye;
	const [far, near] = [wishesOf([part], eye), wishesOf([part], eye, () => false, 0.7)];
	expect(near.length).toBeGreaterThan(0);
	expect(near.length).toBeLessThan(far.length * 0.8);
	const { card, reach } = limitsOf('bare');
	expect([card, reach]).toEqual([lidOf('bare').card, STEPS.bare.reach]);
	const keeper = new Keeper([part], () => [][Symbol.iterator](), limitsOf('bare'));
	keeper.update(eye, 0);
	expect(keeper.taken.card).toBeGreaterThan(0);
	expect(keeper.taken.card).toBeLessThanOrEqual(card);
});

test('the smallest city has the same land and houses, but nobody in its streets', () => {
	// Passers-by, cars and stops are 63 MB on the card that no lid holds: with them it weighs 161 MB
	// even under half the lid (weight.test.ts lets it have 160), and two pages have closed before it.
	const names = (rung: 'pocket' | 'bare') =>
		needed(PARTS, { x: 0, z: 0 }, rung).map(({ name }) => name);
	for (const name of ['people', 'traffic', 'stops'] as const) {
		expect(names('pocket')).toContain(name);
		expect(names('bare')).not.toContain(name);
	}
	for (const name of names('bare')) expect(names('pocket')).toContain(name);
});

test('a step with less sharpness is drawn with fewer pixels from its first frame on', () => {
	const at = (sharp?: number) => Governor.as('auto', 3, true, 402 * 714, sharp);
	expect(at(STEPS.soft.sharp).ratio).toBeLessThanOrEqual(STEPS.soft.sharp);
	const [full, soft] = [at(), at(STEPS.soft.sharp)];
	// A fast phone would go up to its best: that is what the step takes away.
	for (let i = 0; i < 4000; i++) for (const it of [full, soft]) it.frame(8);
	expect(full.ratio).toBeCloseTo(STEPS.pocket.sharp);
	expect(soft.ratio).toBeLessThanOrEqual(STEPS.soft.sharp);
	// What is gathered for the screen takes room as well, and most of it.
	expect(soft.screen).toBeLessThan(0.85 * full.screen);
});

/** What opens one after the other if every page is closed, `more` says when. */
function falls(from: Weight, more: Partial<Mark> = {}): Weight[] {
	let [kept, last]: [Kept, Mark | null] = [{}, null];
	const seen: Weight[] = [];
	while (seen.at(-1) !== 'none' && seen.length < 9) {
		const now = opens(from, kept, last);
		kept = now.kept;
		seen.push(now.rung);
		last = { ...mark(now.rung), ...more };
	}
	return seen;
}

test('a page that stood and was closed again is less sharp, one that never stood is smaller too', () => {
	// While it opens a phone draws few pixels anyway: with fewer it would only fall once more, and
	// after the second fall in a row Safari shows a page of its own.
	expect(falls('full')).toEqual(['full', 'pocket', 'bare', 'plain', 'none']);
	const late = { stood: true, late: 1 };
	expect(falls('pocket', late)).toEqual(['pocket', 'soft', 'bare', 'plain', 'none']);
	expect([below('pocket'), below('pocket', true)]).toEqual(['bare', 'soft']);
	expect(weightOf('lite', 'phone')).toBe('bare');
	const files = { terrain: 'a', lake: 'b' } as never as Parameters<typeof carried>[0];
	const rungs = LADDER.map((step) => carried(files, step, 'auto', true).rung);
	expect(rungs).toEqual(['pocket', 'pocket', 'bare', 'bare']);
});
