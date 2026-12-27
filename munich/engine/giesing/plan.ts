// The viaduct on which the middle ring road crosses the valley at Candidplatz and climbs to its
// tunnel under the high bank of the Isar. Its line lies midway between the map's two carriageways;
// how it climbs and where its columns stand is by eye, clear of the streets below.
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';

/** From the foot of the ramp in the west to the mouth of the tunnel. */
const POINTS: readonly Pt[] = [
	[-652, 2729.5],
	[-630, 2734],
	[-609.5, 2739],
	[-587.5, 2745.5],
	[-565, 2753],
	[-546, 2760.5],
	[-532, 2768],
	[-511.5, 2780],
	[-494, 2790.5],
	[-479.5, 2800.5],
	[-461.5, 2811],
	[-439.5, 2822],
	[-424.5, 2827.5],
	[-408.5, 2833.5],
	[-392.5, 2838],
	[-377.5, 2841],
	[-353, 2845],
	[-330, 2847],
	[-305, 2847.5],
	[-280, 2846],
	[-252, 2843],
	[-201, 2836],
	[-172, 2832.5]
];
/** Metres from the middle to the outside of the parapets, and to the edge of the asphalt. */
export const [HALF, ROAD] = [9.4, 8.7];
/** How thick the slab is in its middle, and the metres of deck a truck below needs over it. */
export const [DEEP, CLEAR] = [1.3, 4.5];
/** Metres from the foot of the ramp to where the road stands on columns, and has done climbing. */
export const [RAMP, UP] = [98, 125];
/** Height of the road over the valley, metres from Marienplatz as all heights are. */
const HIGH = 3.9;
/** What stands over the road where it goes into the bank. */
export const MOUTH = { deep: 9, high: 4.9, roof: 0.6 } as const;
/** Two columns stand side by side at each of these, metres along, `APART` from the middle. */
export const COLUMNS: readonly number[] = [
	112, 134, 156, 179, 202, 240, 263, 287, 311, 350, 388, 417, 447, 472
];
export const [APART, THICK] = [6, 0.75];

/** A place on the middle line, the way it runs there, and how far along it lies. */
export type Post = { x: number; z: number; ux: number; uz: number; s: number };
/** Metres between two of them. */
export const STEP = 4;

function posts(): Post[] {
	const even: Pt[] = [];
	let left = 0;
	for (let i = 1; i < POINTS.length; i++) {
		const [a, b] = [POINTS[i - 1]!, POINTS[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		for (; left < long; left += STEP)
			even.push([a[0] + ((b[0] - a[0]) * left) / long, a[1] + ((b[1] - a[1]) * left) / long]);
		left -= long;
	}
	return even.map(([x, z], i) => {
		// Told over 24 metres, so the corners of the line above become one bend.
		const [a, b] = [even[Math.max(i - 3, 0)]!, even[Math.min(i + 3, even.length - 1)]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		return { x, z, ux: (b[0] - a[0]) / long, uz: (b[1] - a[1]) / long, s: i * STEP };
	});
}
export const LINE: readonly Post[] = posts();
export const LONG = LINE.at(-1)!.s;

/** A place `s` metres along and `v` to the right of the middle. */
export function at(s: number, v: number): Pt {
	const u = Math.min(Math.max(s / STEP, 0), LINE.length - 1.001);
	const i = Math.floor(u);
	const [a, b, f] = [LINE[i]!, LINE[i + 1]!, u - i];
	const mix = (p: number, q: number) => p + (q - p) * f;
	return [mix(a.x, b.x) - mix(a.uz, b.uz) * v, mix(a.z, b.z) + mix(a.ux, b.ux) * v];
}

/** Height of the road `s` metres along: it leaves the street, climbs, and stays up. */
export function level(land: HeightAt, s: number): number {
	const foot = land(...at(0, 0)) + 0.03;
	const t = Math.min(Math.max(s / UP, 0), 1);
	// Straight for the most part, and round at both ends.
	const climb =
		t < 0.2 ? (t * t) / 0.32 : t > 0.8 ? 1 - ((1 - t) * (1 - t)) / 0.32 : 0.125 + (t - 0.2) * 1.25;
	return foot + (HIGH - foot) * climb;
}

/** Whether the viaduct, or a strip of `more` metres beside it, lies over a place: no tree grows
 * there. */
export const covered = (x: number, z: number, more = 0): boolean =>
	Math.abs(x + 412) < 260 &&
	Math.abs(z - 2785) < 90 &&
	LINE.some((p) => {
		const [dx, dz] = [x - p.x, z - p.z];
		return Math.abs(dx * p.ux + dz * p.uz) <= STEP && Math.abs(dz * p.ux - dx * p.uz) < HALF + more;
	});
