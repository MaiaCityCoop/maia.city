// The map draws the lake with straight strokes of ten to thirty metres. A bank has no straight
// edge, so each ring is rounded through its mapped corners and then wobbles by a hand or two.
import type { Pt } from '../../city/geo';

/** Metres between two points of a finished ring. */
const STEP = 1.2;

/** A steady wobble in -1..1 along a line; `salt` gives every ring its own. */
export function wobble(s: number, salt: number): number {
	const at = (i: number) => {
		const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
		return (v - Math.floor(v)) * 2 - 1;
	};
	const i = Math.floor(s);
	const f = s - i;
	const t = f * f * (3 - 2 * f);
	return at(i) * (1 - t) + at(i + 1) * t;
}

/** A closed curve through all points (Catmull-Rom, centripetal, so it never overshoots a corner). */
export function rounded(ring: readonly Pt[], step = STEP): Pt[] {
	const n = ring.length;
	const out: Pt[] = [];
	for (let i = 0; i < n; i++) {
		const [a, b, c, d] = [ring[(i + n - 1) % n]!, ring[i]!, ring[(i + 1) % n]!, ring[(i + 2) % n]!];
		const gap = (p: Pt, q: Pt) => Math.max(Math.sqrt(Math.hypot(p[0] - q[0], p[1] - q[1])), 0.05);
		const t1 = gap(a, b);
		const t2 = t1 + gap(b, c);
		const t3 = t2 + gap(c, d);
		const parts = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
		for (let k = 0; k < parts; k++) {
			const t = t1 + ((t2 - t1) * k) / parts;
			const mix = (p: Pt, q: Pt, from: number, to: number): Pt => {
				const f = (t - from) / (to - from);
				return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
			};
			const ab = mix(a, b, 0, t1);
			const bc = mix(b, c, t1, t2);
			const cd = mix(c, d, t2, t3);
			out.push(mix(mix(ab, bc, 0, t2), mix(bc, cd, t1, t3), t1, t2));
		}
	}
	return out;
}

/** The bank as it lies: rounded, with bays of a few metres and bites of a few hands. */
export function bank(ring: readonly Pt[], salt: number, reach = 1): Pt[] {
	const smooth = rounded(ring);
	const n = smooth.length;
	return smooth.map((p, i) => {
		const [a, b] = [smooth[(i + n - 2) % n]!, smooth[(i + 2) % n]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		const s = i * STEP;
		const off = reach * (0.34 * wobble(s / 7.3, salt) + 0.2 * wobble(s / 2.6, salt + 5));
		return [p[0] - ((b[1] - a[1]) / long) * off, p[1] + ((b[0] - a[0]) / long) * off];
	});
}
