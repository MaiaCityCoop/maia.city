// A few sliders from a thing's limits, and a die. Which ones, is a rule and no list by hand: what
// lies nearest to the surface of the thing comes first.
import type { Limits } from '../../plugs/limits';

export type Knob = { path: string; name: string } & (
	| { kind: 'number'; low: number; high: number; whole: boolean }
	| { kind: 'colour' }
	| { kind: 'words'; words: readonly string[] }
);

type Fields = Record<string, unknown>;

export const read = (thing: unknown, path: string): unknown =>
	path.split('.').reduce<unknown>((at, key) => (at as Fields | undefined)?.[key], thing);

/** A copy with one place changed; the thing itself stays, because others may stand on it. */
export function write<T>(thing: T, path: string, value: unknown): T {
	const [key, ...rest] = path.split('.') as [string, ...string[]];
	const copy = (Array.isArray(thing) ? [...thing] : { ...thing }) as Fields;
	copy[key] = rest.length ? write(copy[key], rest.join('.'), value) : value;
	return copy as T;
}

/** 'barkColour' and 'joints.1' as people would say them. */
export function say(path: string): string {
	const words = path
		.split('.')
		.map((part) => (/^\d+$/.test(part) ? String(Number(part) + 1) : part))
		.join(' ')
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.toLowerCase();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

function under(limits: Limits, own: unknown, path: string): Knob[] {
	// A row may leave out what it does not have, and then there is nothing to turn.
	if (own === undefined) return [];
	const knob = { path, name: say(path) };
	if (limits === 'colour') return [{ ...knob, kind: 'colour' }];
	if (limits === 'line') return [];
	if (Array.isArray(limits)) {
		const [low, high] = limits as [number, number];
		// A number that is whole today and counts further than a few is a count: 12 limbs, not 12.4.
		const whole = high - low >= 3 && [low, high, own].every((v) => Number.isInteger(v)) && high > 3;
		return [{ ...knob, kind: 'number', low, high, whole }];
	}
	const join = (key: string | number) => (path ? `${path}.${key}` : String(key));
	if ('words' in limits)
		return [{ ...knob, kind: 'words', words: limits.words as readonly string[] }];
	if ('list' in limits) {
		const list = (Array.isArray(own) ? own : []) as unknown[];
		// A long list is an outline or a leaf: nobody draws one with sliders.
		if (list.length > 3) return [];
		return list.flatMap((one, i) => under(limits.list as Limits, one, join(i)));
	}
	return Object.entries(limits as Record<string, Limits>).flatMap(([key, inner]) =>
		under(inner, (own as Fields | undefined)?.[key], join(key))
	);
}

/** All knobs of a thing, the plainest first. */
export function knobsOf(limits: Limits, own: unknown): Knob[] {
	const deep = (k: Knob) => k.path.split('.').length;
	return under(limits, own, '').sort((a, b) => deep(a) - deep(b));
}

/**
 * A slider's way from 0 to 1. Limits are wide, so that nothing sensible is refused; the bend puts
 * today's value near the middle, where a small push does a little.
 */
export function bend(knob: { low: number; high: number }, own: number) {
	const { low, high } = knob;
	const share = Math.min(Math.max((own - low) / (high - low || 1), 0.02), 0.98);
	const power = Math.log(share) / Math.log(0.5);
	return {
		value: (t: number) => low + (high - low) * t ** power,
		at: (value: number) =>
			Math.min(Math.max((value - low) / (high - low || 1), 0), 1) ** (1 / power)
	};
}

export function shownAs(value: number, whole: boolean): string {
	if (whole) return String(Math.round(value));
	return Math.abs(value) >= 10 ? value.toFixed(1) : value.toFixed(2);
}

/** The die: always another number, and after the same number always the same one. */
export function rolled(seed: number): number {
	let n = Math.imul((seed + 0x9e3779b9) ^ (seed >>> 15), 0x85ebca6b);
	n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35);
	const next = ((n ^ (n >>> 16)) >>> 0) % 9999;
	return next + 1 === seed ? (next % 9998) + 2 : next + 1;
}
