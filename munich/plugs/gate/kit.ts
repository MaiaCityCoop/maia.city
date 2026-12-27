// What the gates of the plugs share: a plug made up on the spot, and a slot to try it in.
import { type Files, Plugs } from '../index';
import { files } from '../find';
import type { Facts, Slot } from '../slot';
import { whole } from '../slots/parts';

export const all = files();

export const facts = (thing: unknown, more: Partial<Facts> = {}): Facts => ({
	fits: 1,
	by: 'gate',
	at: '2026-12-26T21:00Z',
	says: 'Made for this gate.',
	licence: 'CC0-1.0',
	rests: [],
	thing,
	...more
});
export const file = (one: Facts) => async () => ({ default: one });

/** All plugs there are and some more, and whatever trouble they told of. */
export const plugs = (more: Files = {}, how: ConstructorParameters<typeof Plugs>[1] = {}) => {
	const told: string[] = [];
	const made = new Plugs({ ...all, ...whole(), ...more }, { say: (t) => told.push(t), ...how });
	return Object.assign(made, { told });
};

/** The name of a kept plug by its word. */
export const kept = (place: string, word: string) => {
	const path = Object.keys(all).find((p) => p.startsWith(`${place}/${word}-`))!;
	return path.slice(place.length + 1, -'.json'.length);
};

export const box: Slot<{ wide: number }> = {
	name: 'gate.box',
	version: 1,
	says: 'A box.',
	own: { a: { wide: 1 }, b: { wide: 1 } },
	more: true,
	limits: { wide: [0, 9] }
};
/** Boxes of other widths, by their names. */
export const boxes = (widths: Record<string, number>): Files =>
	Object.fromEntries(
		Object.entries(widths).map(([path, wide]) => [`gate.box.${path}.json`, file(facts({ wide }))])
	);
