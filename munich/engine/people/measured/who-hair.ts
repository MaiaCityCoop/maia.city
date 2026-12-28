// Who wears which hair among the measured people: by age and sex, as one sees it in the
// Kaufingerstrasse. Numbers count through models/styles.ts and, after those, EXTRA in hair-more.ts.
import type { Hair } from '../models/hair';
import { pick, weigh } from '../random';
import { stylesOf } from '../models/styles';
import { EXTRA, thinNumber } from './hair-more';

type Kind = 'short' | 'long' | 'bun' | 'fringe';
const numbers = (kind: Kind, names: readonly string[]) => {
	const all = [...stylesOf(kind), ...(EXTRA[kind] ?? [])];
	return names.map((name) => all.indexOf(name));
};
const SHORT = {
	young: numbers('short', [
		...['side', 'crop', 'crop', 'swept', 'curls', 'grown', 'fade', 'fade', 'fade'],
		...['messy', 'messy', 'shorn']
	]),
	middle: numbers('short', [
		...['side', 'side', 'crop', 'crop', 'swept', 'grown', 'fade', 'messy'],
		...['receding', 'receding', 'wreath', 'shaved', 'shorn']
	]),
	old: numbers('short', [
		...['side', 'crop', 'wreath', 'wreath', 'wreath', 'receding', 'receding', 'shaved', 'shorn']
	]),
	/** Of men and children whose hair is tightly curled. */
	tight: numbers('short', ['tight', 'tight', 'tight', 'fade', 'shorn']),
	woman: numbers('short', ['short', 'pixie']),
	oldWoman: numbers('short', ['perm', 'perm', 'perm', 'short', 'pixie']),
	child: numbers('short', ['bowl', 'bowl', 'mop', 'mop', 'messy', 'crop'])
};
const LONG = numbers('long', [
	'centre',
	'falls',
	'waves',
	'bob',
	'centre',
	'falls',
	'waves',
	'behind'
]);
const CHIN = numbers('long', ['chin', 'chin', 'bob']);

export type Wearer = {
	woman: boolean;
	child: boolean;
	/** From 0, just grown up, to 1; from 0.84 on somebody is old. */
	age: number;
	/** Of dark skin. */
	dark: boolean;
	/** In a padded jacket whose collar stands up: it would cut through hair that hangs over it. */
	padded?: boolean;
};

const [BALD = 0] = numbers('short', ['shaved']);
/** The number of thin hair a style of short hair stands for, or 0. */
export const thinOf = (style: number) =>
	thinNumber([...stylesOf('short'), ...EXTRA.short!][style] ?? '');
type Own = { hair: Hair; style: number; thin: number };

/** Turns the kind of hair or hat somebody was given into the one that suits them, and its style. */
export function hairFor(kind: Hair, who: Wearer, a: number, b: number): Own {
	const own = chosen(kind, who, a, b);
	if (own.hair === 'bald') return { hair: 'short', style: BALD, thin: thinNumber('shaved') };
	return { ...own, thin: own.hair === 'short' ? thinOf(own.style) : 0 };
}
function chosen(kind: Hair, who: Wearer, a: number, b: number): { hair: Hair; style: number } {
	const { woman, child, age, dark, padded } = who;
	const old = age > 0.84 && !child;
	if (kind === 'cap')
		return { hair: kind, style: !child && b < (old ? 0.75 : age > 0.45 ? 0.2 : 0.04) ? 1 : 0 };
	if (kind === 'beanie')
		return { hair: kind, style: (woman && !padded ? 2 : 0) + (b < 0.45 ? 1 : 0) };
	if (kind === 'hood') return { hair: kind, style: woman ? 1 : 0 };
	if (kind === 'bald' || kind === 'sunhat') return { hair: kind, style: 0 };
	let hair: Kind = kind;
	if (old && woman)
		hair = weigh(
			[
				['short', 6],
				['long', 2.2],
				['bun', 1.6],
				['fringe', 0.5]
			] as const,
			b
		);
	// Boys and men wear no women's fringes.
	if (!woman && !(kind === 'short')) hair = 'short';
	// Under such a collar one pins it up.
	if (hair === 'fringe' && padded) hair = 'bun';
	if (hair === 'fringe') return { hair, style: child ? 1 : 0 };
	if (hair === 'bun') return { hair, style: child ? 0 : Math.floor(a * 3) };
	if (hair === 'long') {
		const isShort = padded || old || (age > 0.62 && a < 0.35 && !child);
		return { hair, style: pick(isShort ? CHIN : LONG, b) };
	}
	const list = woman
		? child
			? SHORT.child
			: old
				? SHORT.oldWoman
				: SHORT.woman
		: dark
			? SHORT.tight
			: child
				? SHORT.child
				: SHORT[old ? 'old' : age > 0.45 ? 'middle' : 'young'];
	return { hair, style: pick(list, a) };
}

/** Most children here are fairer than they will be later. */
export function fairer(hue: number, much: number): number {
	const straw = [0xb8, 0x9a, 0x6e];
	return [hue >> 16, (hue >> 8) & 255, hue & 255].reduce(
		(sum, v, i) => sum * 256 + Math.round(v + (straw[i]! - v) * much),
		0
	);
}
