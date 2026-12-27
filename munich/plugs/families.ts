// What a library needs to know of a slot beyond its promise: which family of things it belongs to,
// how much of it grows from numbers today, and how to show one thing of it alone. Slots carry this
// in `about` and `show`; the older ones, which have neither, get theirs from slots/adopted.ts.
import type { Object3D, WebGLRenderer } from 'three';
import type { Air, Frame } from '../engine/part';
import type { Slot } from './slot';
import { ADOPTED } from './slots/adopted';

/** The hour, season and weather a place is about, and the day of the year its sun follows. */
export type Under = { air: Air; day: number };

/** What a shown thing may do besides standing there. */
type Alive = {
	/**
	 * A place has to be seen under the city's own sky, light and picture steps, in this air. Clouds,
	 * rain and fog are drawn there and nowhere else, so the place brings the numbers and not a sky.
	 */
	under?: Under;
	/** Before each picture: whatever moves, turns to the eye or needs the graphics card to be drawn. */
	update?(frame: Frame, renderer?: WebGLRenderer): void;
	dispose?(): void;
};
export type Shown = Object3D & Alive;

export type About = {
	/** One word or two, as somebody would look for it: 'cars', 'street furniture'. */
	family: string;
	/** How much of it comes from rules, a seed and numbers today. */
	grown: 'all' | 'part' | 'nothing';
	/** The numbers it grows from. */
	from: string;
	/** What is still a photograph, a picture of letters, a number buried in code, or not there. */
	lacks: string;
	/** 'place' has to be seen under the city's sky, in the air it brings, not under a stage's lamps. */
	stage?: 'thing' | 'place';
	/** True while every seed gives the same thing. The gate holds this against what it builds. */
	alike?: true;
	/** Why nothing can be shown yet: the exact change in the part that builds it. Never faked. */
	waits?: string;
};

/**
 * `show` gives the thing alone, at true size, its foot on the ground at the origin and its front
 * towards +z, animals and vehicles turned so that one knows them; or for sky, light, weather and
 * biome a small place around the origin. The same thing
 * and seed always give the same shapes. It draws nothing itself and works without a document, but
 * pictures of leaves and letters are only drawn where there is one.
 */
export type Family<T = any> = Slot<T> & {
	about: About;
	show?(thing: T, seed: number, key: string): Shown;
};

const isFamily = (slot: Slot<any>): slot is Family => !!(slot as Family).about;

/** Every slot that belongs to a family; whole parts have none, for they are versions of all of it. */
export const families = (slots: readonly Slot<any>[]): Family[] =>
	slots.map((slot) => ({ ...slot, ...ADOPTED[slot.name] })).filter(isFamily);

/** The families by their name, each with all its slots. */
export function byFamily(all: readonly Family[]): Map<string, Family[]> {
	const out = new Map<string, Family[]>();
	for (const one of all) out.set(one.about.family, [...(out.get(one.about.family) ?? []), one]);
	return new Map([...out].sort(([a], [b]) => a.localeCompare(b)));
}

const HOW = { all: 'yes', part: 'partly', nothing: 'no' } as const;
const cell = (text: string) => text.replaceAll('|', '/').replaceAll('\n', ' ');

/** The table in GROWN.md, worked out from the slots, so that it cannot say anything else. */
export function table(all: readonly Family[]): string {
	const rows = [...byFamily(all)].flatMap(([family, slots]) => {
		// Slots of one name, as the surfaces are, stand in one line together.
		const things = new Map<string, number>();
		for (const { name, own } of slots)
			things.set(name, (things.get(name) ?? 0) + Object.keys(own).length);
		return [...things].map(([name, count]) => {
			const { about } = slots.find((slot) => slot.name === name)!;
			const { grown, from, lacks, waits, alike } = about;
			const state = waits ? `**waiting**: ${waits}` : `${count} to show`;
			const seeds = waits ? '' : alike ? ', every seed alike' : '';
			return [family, `\`${name}\``, HOW[grown], from, lacks || 'nothing', `${state}${seeds}`];
		});
	});
	const head = ['Family', 'Slot', 'Grown', 'From which numbers', 'What is not', 'In the library'];
	return [head, head.map(() => '---'), ...rows]
		.map((row) => `| ${row.map(cell).join(' | ')} |`)
		.join('\n');
}
