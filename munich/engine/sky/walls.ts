// What comes back from the houses. A street sees only a strip of the sky; the rest of what lies over
// it is walls, and walls in the sun send on light that is warm. Here that light is worked out against
// the light of the open sky, so whoever knows how much sky a point has lost can put it back.
import { Color } from 'three';

type Three = readonly [number, number, number];
/** The painted houses of the inner city on average, less a quarter for their windows. */
const WALL: Three = [0.47, 0.41, 0.34];
const PAVING: Three = [0.18, 0.17, 0.155];
const SNOW: Three = [0.75, 0.77, 0.8];
/** How much of the open sky the middle of a wall sees over the houses across the street. */
const SEES = 0.6;
/** A street's width over the height of its houses. */
const WIDE = 0.9;
/** Light goes to and fro between two rows of houses: how much of what a wall sends comes back. */
const AGAIN = 0.5;
/** At night it is the walls that light a street, warm from lamps and shop windows: a share of the
 * open sky's glow. Any less, and the paving a few steps from a lamp is black, which it never is. */
export const NIGHT: Three = [0.52, 0.44, 0.35];
/** How much stronger lamplight between the houses is than the picture of the sky knows. What a lamp
 * sends off the paving under it up the nearest walls is its own business (people/lamplight.ts). */
export const LAMPS = 1.6;

/**
 * Light of the walls against light of the sky, colour by colour. `sun` is sunlight square to the sun,
 * `sky` what the whole sky sheds on level ground, `up` the sine of the sun's height.
 */
export function wallsAgainstSky(
	sun: Color,
	sky: Color,
	up: number,
	snow: number,
	night: number,
	out: Color
): Color {
	const high = Math.max(up, 0);
	const flat = Math.sqrt(1 - high * high);
	// The houses across shade the foot of a wall; what stands free is lit at every angle there is.
	const free = Math.min((WIDE * high) / Math.max(flat, 1e-4), 1);
	const lit = (flat / Math.PI) * free;
	const one = (s: number, k: number, c: 0 | 1 | 2) => {
		const ground = PAVING[c] + (SNOW[c] - PAVING[c]) * snow;
		const comes = s * lit + 0.5 * SEES * k + 0.5 * ground * (s * high + k);
		const sent = (WALL[c] * comes) / (1 - AGAIN * WALL[c]);
		return Math.min(sent / Math.max(k, 1e-4), 3) * (1 - night) + NIGHT[c] * night;
	};
	return out.setRGB(one(sun.r, sky.r, 0), one(sun.g, sky.g, 1), one(sun.b, sky.b, 2));
}

/** Of the sky's light, what clouds take the place of at full cover while blue shows between them. */
const HIDES = 0.7;
/** What a lit cloud sheds: a share of the sun at its foot and of the blue around it. */
const CLOUD = { sun: 0.36, sky: 0.45 };

/**
 * A blue sky with clouds in it is a good deal whiter than the blue alone: `low` is sunlight at the
 * clouds' foot, `cover` how much of the sky they fill. Measured against the picture of the sky that
 * lights the city (environment.ts); without it all shade between houses turns brown.
 */
export function whitened(blue: Color, low: Color, cover: number, out: Color): Color {
	const hides = HIDES * cover;
	return out
		.copy(blue)
		.multiplyScalar(1 - hides * (1 - CLOUD.sky))
		.add(CLOUDS.copy(low).multiplyScalar(hides * CLOUD.sun));
}
const CLOUDS = new Color();
