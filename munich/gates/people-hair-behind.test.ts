// Hair from straight behind, the way a player sees those who walk ahead: calm inside, without lone
// bright specks, and with an outline and a nape that are lines and not saws. The older hair is a
// smooth skin with strands painted on it, so it is the yardstick for calm. Measured without a
// graphics card (hair-seen.ts), at a point of the picture for every 2.2 mm (2 m) and 5.5 mm (5 m).
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { paintStrands } from '../engine/people/look/strand-paint';
import { bodyShown, givePeople, measuredHair, showBody } from '../engine/people/measured';
import { type Hair, hairOf } from '../engine/people/models/hair';
import { stylesOf } from '../engine/people/models/styles';
import { roughOf, roundOf, seenFromBehind, specksOf } from './hair-seen';

const KINDS = ['short', 'long', 'bun', 'fringe'] as const satisfies readonly Hair[];
const CURLY = ['curls', 'tight'];
/** Cuts whose nape is seen; at the others hair hangs over it or is tied there. */
const NAPES = ['side', 'crop', 'swept', 'grown', 'short', 'fade', 'messy', 'pixie', 'wreath'];
const GRADES = [
	{ size: 0.0022, fine: 'closest' },
	{ size: 0.0055, fine: true }
] as const;
type Grade = (typeof GRADES)[number];
type Told = Record<'bright' | 'dark' | 'sides' | 'nape' | 'round', number> & { name: string };

const before = bodyShown();
const levels = paintStrands();
const mean = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length;
/** Rounded to hundredths, so that a failure can be read. */
const cut = (v: number) => Math.round(v * 100) / 100;

/** All that is measured of every cut, in per cent and millimetres. */
function tell(body: 'grown' | 'measured', { size, fine }: Grade): Told[] {
	showBody(body);
	const names = KINDS.flatMap((kind) => stylesOf(kind).map((name, i) => ({ kind, name, i })));
	return names.flatMap(({ kind, name, i }) => {
		const hair = body === 'grown' ? hairOf(kind, fine, i) : measuredHair(name, fine);
		if (!hair.corners.length) return [];
		const seen = seenFromBehind(hair, size, body === 'grown' ? null : levels);
		const [{ bright, dark }, { sides, nape }] = [specksOf(seen), roughOf(seen)];
		const specks = { bright: cut(bright * 100), dark: cut(dark * 100) };
		const round = cut(roundOf(seen, 0.025));
		return [{ name, ...specks, sides: cut(sides * 1000), nape: cut(nape * 1000), round }];
	});
}

let mine: Told[][] = [];
let older: Told[][] = [];
beforeAll(() => {
	const b = gunzipSync(readFileSync(new URL('../assets/people.bin', import.meta.url).pathname));
	givePeople(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
	mine = GRADES.map((grade) => tell('measured', grade));
	older = GRADES.map((grade) => tell('grown', grade));
});
afterAll(() => {
	showBody(before);
	givePeople(null);
});

describe('hair from behind', () => {
	test('straight hair is as calm as the older hair: no lone bright specks', () => {
		// Hair made of thick strips had 0.4 to 2.3 of a hundred points a fifth lighter than those
		// round about, on every short cut. The older hair has next to none.
		for (const [i, told] of mine.entries()) {
			const straight = told.filter(({ name }) => !CURLY.includes(name));
			expect(straight.length).toBeGreaterThan(12);
			// A knot is wound: between two rounds of it lies a dark line, with a light one beside it.
			const most = (name: string) => (name === 'knot' ? 0.6 : i ? 0.5 : 0.3);
			const loud = straight.filter(({ name, bright }) => bright > most(name));
			expect(loud).toEqual([]);
			const short = told.filter(({ name }) => NAPES.includes(name));
			// From five metres one single point is an eighth of a hundredth of all.
			const darkest = i ? 0.3 : 0.1;
			expect(short.filter(({ bright, dark }) => bright > 0.02 || dark > darkest)).toEqual([]);
			const extra = mean(straight.map((c) => c.bright)) - mean(older[i]!.map((c) => c.bright));
			expect(extra).toBeLessThan(0.1);
		}
	});

	test('curls may glint, but no more than one point in fifty', () => {
		for (const told of mine)
			for (const { name, bright } of told.filter((c) => CURLY.includes(c.name)))
				expect([name, bright < 2]).toEqual([name, true]);
	});

	test('its sides are a line: fine tips stand out of it by less than a third of a point', () => {
		for (const [i, { size }] of GRADES.entries()) {
			const own = mean(mine[i]!.map(({ sides }) => sides));
			const smooth = mean(older[i]!.map(({ sides }) => sides));
			expect(own - smooth).toBeLessThan(size * 1000 * 0.15);
			const most = size * 1000 * (i ? 0.45 : 0.75);
			expect(mine[i]!.filter(({ sides }) => sides > most)).toEqual([]);
		}
	});

	test('curls are one head of hair from five metres and no tufts that stand off it', () => {
		// Broad cards that stuck out by their ends made 2 mm of it, the strips before them 1.6. Their
		// closed volume alone, without one card on it, has 1.35 to 1.4 in points of this size.
		const curly = mine[1]!.filter(({ name }) => CURLY.includes(name));
		expect(curly.length).toBe(CURLY.length);
		expect(curly.filter(({ sides }) => sides > 1.45)).toEqual([]);
	});

	test('long hair falls from the crown in a bow and is not a box', () => {
		// Two and a half centimetres down it was 0.70 as broad as at its broadest, with two corners.
		const long = ['centre', 'falls', 'waves', 'bob', 'fringe'];
		const rounds = mine[0]!.filter(({ name }) => long.includes(name)).map(({ round }) => round);
		expect(rounds.length).toBe(long.length);
		expect(mean(rounds)).toBeLessThan(0.67);
	});

	test('the nape frays and does not drip', () => {
		// Strips hung from the wreath of a bald man by four and a half millimetres each.
		const napes = mine[0]!.filter(({ name }) => NAPES.includes(name));
		expect(napes.filter(({ nape }) => nape > 3)).toEqual([]);
		expect(napes.find(({ name }) => name === 'wreath')!.nape).toBeLessThan(2);
		expect(mean(napes.map(({ nape }) => nape))).toBeLessThan(2);
	});
});
