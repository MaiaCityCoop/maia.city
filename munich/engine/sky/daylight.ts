// From the sun's height to light in the city's own units. Real light falls by a factor of a million
// from noon to night and no screen can; an eye adapts, so here the light itself is lifted as it
// fades, all of it by the same gain. The balance of sun, sky and clouds stays the real one, and the
// lamps can keep one brightness all day.
import { type Rgb, skyRadiance, sunThrough } from './atmosphere';

const RAD = Math.PI / 180;
const LOW = -18;
const HIGH = 68;
const STEP = 0.5;
const COUNT = (HIGH - LOW) / STEP + 1;
/** Numbers per row: sun on the ground, sun at the clouds' foot and top, sky from above, gain. */
const ROW = 13;

/** The gain at a high summer sun, and how much of the real fall in light survives the eye. */
const NOON = 10;
const KEEPS = 0.36;
/** A high sun's sky looks brighter to the eye than a camera set for the walls would show it. */
const LIFT = 2.8;
/**
 * And its sun is held back. In photographs of Munich's pedestrian street, sun and shade on the same
 * paving lie 1.2 stops apart; the bare light with the film's curve would set them 2.7 apart.
 */
const HOLD = 0.48;
/** Below this the sun no longer counts; the moon and the city's own glow take over. */
const DARK = -13;

export type Day = {
	/** Sunlight square to the sun on the ground, at 1000 m and at 2600 m. */
	sun: Rgb;
	low: Rgb;
	high: Rgb;
	/** What the clear sky sheds on level ground. */
	sky: Rgb;
	/** City units per unit of sunlight above the air, for what the sun hits and for the sky. */
	gain: number;
	skyGain: Rgb;
	/** The share of the sun's light that arrives on the ground once a camera has held it back. */
	hold: number;
};
/**
 * Three colours cannot carry ozone's narrow bands, and a twilight summed in them comes out violet.
 * This puts back the blue an eye sees overhead once the sun is down.
 */
const TWILIGHT: Rgb = [0.4, 1, 1.08];
export const newDay = (): Day => ({
	sun: [0, 0, 0],
	low: [0, 0, 0],
	high: [0, 0, 0],
	sky: [0, 0, 0],
	gain: 0,
	skyGain: [0, 0, 0],
	hold: 1
});

const luma = (c: ArrayLike<number>, at = 0) =>
	0.2126 * c[at]! + 0.7152 * c[at + 1]! + 0.0722 * c[at + 2]!;

let table: Float64Array | undefined;

function skyOnGround(altitude: number, out: Rgb): void {
	const sun: Rgb = [Math.cos(altitude * RAD), Math.sin(altitude * RAD), 0];
	const dir: Rgb = [0, 0, 0];
	const part: Rgb = [0, 0, 0];
	const [rings, around] = [5, 6];
	out[0] = out[1] = out[2] = 0;
	for (let i = 0; i < rings; i++)
		for (let j = 0; j < around; j++) {
			// Rings of equal weight on level ground; the sky mirrors itself left and right of the sun.
			const up = Math.sqrt((i + 0.5) / rings);
			const flat = Math.sqrt(1 - up * up);
			const angle = ((j + 0.5) / around) * Math.PI;
			dir[0] = flat * Math.cos(angle);
			dir[1] = up;
			dir[2] = flat * Math.sin(angle);
			skyRadiance(dir, sun, part, 12);
			for (let c = 0; c < 3; c++) out[c]! += (part[c]! * Math.PI) / (rings * around);
		}
}

function build(): Float64Array {
	const rows = new Float64Array(COUNT * ROW);
	const c: Rgb = [0, 0, 0];
	let noon = 0;
	for (let i = COUNT - 1; i >= 0; i--) {
		const altitude = LOW + i * STEP;
		const sine = Math.sin(altitude * RAD);
		const at = i * ROW;
		[0, 1000, 2600].forEach((height, n) => {
			sunThrough(height || 560, sine, c);
			rows.set(c, at + n * 3);
		});
		skyOnGround(altitude, c);
		rows.set(c, at + 9);
		const all = 0.6 * luma(rows, at) + luma(rows, at + 9);
		noon ||= all;
		const fade = Math.min(Math.max((altitude - DARK) / 5, 0), 1);
		rows[at + 12] = NOON * (all / noon) ** (KEEPS - 1) * fade * fade * (3 - 2 * fade);
	}
	return rows;
}

/** Skylight on level ground lies on the row of daylight colours: the bluer, the less red, by this
 * power. Around sunrise the sum in three colours has too little green for that, which is violet. */
const ROW_OF_DAYLIGHT = 0.62;
const TRUE = 0.85;
function unviolet(sky: Rgb, gain: Rgb): void {
	if (!sky[1]) return;
	const [r, b] = [sky[0] / sky[1], sky[2] / sky[1]];
	const off = Math.max(r * b ** ROW_OF_DAYLIGHT, 1) ** (TRUE / (2 + ROW_OF_DAYLIGHT));
	const before = luma(sky);
	const turned: Rgb = [sky[0] / off, sky[1] * off, sky[2]];
	// Only the colour turns; the light stays as strong as it was.
	const as = before / luma(turned);
	const by: Rgb = [as / off, as * off, as];
	for (let c = 0; c < 3; c++) {
		sky[c]! *= by[c]!;
		gain[c]! *= by[c]!;
	}
}

/** Reads the light for a sun height in degrees, already in the city's units. */
export function dayAt(altitude: number, out: Day): Day {
	table ??= build();
	const x = Math.min(Math.max((altitude - LOW) / STEP, 0), COUNT - 1.001);
	const i = Math.floor(x);
	const f = x - i;
	const at = i * ROW;
	// Around sunrise light doubles with every degree: between two rows it runs along a curve, and a
	// straight line there would make the morning brighten in bumps.
	const value = (n: number): number => {
		const [low, high] = [table![at + n]!, table![at + ROW + n]!];
		return low > 0 && high > 0 ? low ** (1 - f) * high ** f : low * (1 - f) + high * f;
	};
	const gain = value(12);
	const high = Math.min(Math.max(altitude / 25, 0), 1);
	const noon = high * high * (3 - 2 * high);
	const lift = 1 + (LIFT - 1) * noon;
	out.gain = gain;
	out.hold = 1 - (1 - HOLD) * noon;
	const late = Math.min(Math.max((1 - altitude) / 7, 0), 1);
	for (let c = 0; c < 3; c++) {
		out.sun[c] = value(c) * gain * out.hold;
		out.low[c] = value(3 + c) * gain;
		out.high[c] = value(6 + c) * gain;
		out.skyGain[c] = gain * lift * (1 + (TWILIGHT[c]! - 1) * late);
		out.sky[c] = value(9 + c) * out.skyGain[c]!;
	}
	unviolet(out.sky, out.skyGain);
	return out;
}
