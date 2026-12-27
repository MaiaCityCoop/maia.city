// What the city sounds like. engine/sound makes it from noise, tones and rows of numbers, never from
// a recording; nobody can hear one of them alone yet, so this slot waits.
import type { Family } from '../families';
import { NOTHING } from '../slot';

export type Sound = {
	/** Share of noise against tone, the middle of its band in hertz, and how wide that is. */
	noise: number;
	pitch: number;
	wide: number;
	/** Beats a second, and how uneven they come. */
	beat: number;
	uneven: number;
	/** Metres at which it is half as loud. */
	near: number;
};

export const sounds: Family<Sound> = {
	name: 'sound.source',
	version: 1,
	about: {
		family: 'sounds',
		grown: 'part',
		from: 'joints and depth of seven grounds, four shoes, the loudness of 22 sources one metre away (engine/sound/rows.ts), rooms that answer by their size (echo.ts), drops, steps and gusts by the second',
		lacks:
			'the voices are still being written (engine/sound/voices/), and the city itself does not play them yet: its engine/parts.ts names no sound',
		waits:
			'engine/sound/render.ts needs an export `soundOf(kind: Heard, row: Sound, seed: number, seconds: number): Taken` that plays one source alone one metre away; and Shown needs a second field beside what one sees, `heard?(): Taken`'
	},
	says: 'In: noise, pitch, rhythm, reach. Out: something one hears at a place. Waiting for a way to play one alone.',
	own: {},
	limits: {
		...{ noise: [0, 1], pitch: [20, 12_000], wide: [0.05, 6] },
		...{ beat: [0, 30], uneven: [0, 1], near: [0.5, 400] }
	},
	most: { calls: 0, triangles: 0, mb: 4 },
	cost: () => NOTHING
};
