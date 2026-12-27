// All generators in the order they need each other. Here they are put together in place; text.ts
// writes the same list out for the sound thread, so there is only one truth.
import { covers, loudness, type Mix, mixer, seams, strikers } from './mixer';
import { GROUNDS, KINDS, ROWS } from './rows';
import { AT, WIDE } from './scene';
import { rings, slots, ways } from './slots';
import { dice, filters, listening, sketches } from './tools';
import { bells, bronze } from './voices/bells';
import { beaks, birds, largeThroats, singers, smallBirds } from './voices/birds';
import { cases, shells } from './voices/case';
import { crowd, throats } from './voices/crowd';
import { life, posts, tables } from './voices/life';
import { fields, rail, running, signals, tracks } from './voices/rail';
import { landings, rain, streams } from './voices/rain';
import { cranks, motors, road } from './voices/road';
import { crumbs, soles, steps } from './voices/steps';
import { claps, thunder } from './voices/thunder';
import { bubbles, shores, water, weirs } from './voices/water';
import { foliage, wind } from './voices/wind';

export const MAKERS = [
	...[dice, filters, sketches, listening],
	...[landings, streams, rain, foliage, wind, soles, crumbs, steps, shells, cases],
	...[
		cranks,
		motors,
		road,
		tracks,
		signals,
		fields,
		running,
		rail,
		bubbles,
		weirs,
		shores,
		water,
		throats,
		crowd
	],
	...[beaks, smallBirds, singers, largeThroats, birds],
	...[tables, posts, life, bronze, bells, claps, thunder],
	...[voices, rings, ways, slots, covers, loudness, strikers, seams, mixer]
] as readonly ((kit: never) => object)[];

/** Which generator lasts for which kind of source. */
function voices(k: Record<string, unknown>) {
	const { newCase, road, rail, lasting, murmur, thunder, newBell } = k as Record<string, never>;
	return {
		voices: Object.assign({ case: newCase, murmur, thunder, bell: newBell }, road, rail, lasting)
	};
}

export const DATA = {
	rows: ROWS,
	grounds: GROUNDS,
	kinds: KINDS,
	layout: { wide: WIDE, at: AT }
};

export function newMix(rate: number): Mix {
	const kit: Record<string, unknown> = { rate, ...DATA };
	for (const make of MAKERS) Object.assign(kit, make(kit as never));
	return kit.mix as Mix;
}
