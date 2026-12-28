// What lies around the neck of a measured top: a collar that stands and rolls over, a stand of
// knitted ribs, or a hood that has slipped down the back. All of it lies on the cloth below.
import type { Fine } from '../models/paint';
import { PAINT } from '../models/paint';
import type { Hold, Ring, Shape, V3 } from '../models/shape';
import { soft } from '../models/grow/field';
import { trunkHold } from '../models/grow/holds';
import { noise } from '../models/grow/wrap';

/** The neck at the height of a collar's edge, with a finger's breadth of air, from its middle. */
const MIDDLE = 0.008;
const NECK = { side: 0.07, front: 0.064, back: 0.062 } as const;

export type Neck = 'collar' | 'stand' | 'hood';

/** The place this far down the cloth from its upper edge, and off it. */
function downFrom(rings: readonly Ring[], i: number, way: number, off: number): V3 {
	let left = way;
	for (let r = rings.length - 1; r > 0; r--) {
		const [a, b, n] = [rings[r]!.points[i]!, rings[r - 1]!.points[i]!, rings[r]!.normals![i]!];
		const long = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1e-6;
		if (left > long && r > 1) {
			left -= long;
			continue;
		}
		const t = left / long;
		return [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * t + n[k]! * off) as unknown as V3;
	}
	return rings[0]!.points[i]!;
}

/** From one side of the throat round the nape to the other: the points of the neckline's ring. */
function around(rings: readonly Ring[], open: number) {
	const top = rings[rings.length - 1]!;
	const n = top.points.length;
	const gap = Math.max(Math.round(n * open), 1);
	const pick = Array.from(
		{ length: n + 1 - 2 * gap },
		(_, i) => (i + Math.floor(n / 2) + gap) % n
	).reverse();
	const last = pick.length - 1;
	// `end` is 0 along the neck and 1 at both ends in front, `back` is 1 at the nape.
	const ring = (shade: number, at: (i: number, end: number, back: number) => V3): Ring => ({
		points: pick.map((i, k) => {
			const side = Math.abs((k / last) * 2 - 1);
			return at(i, soft(0.7, 1, side), soft(0.62, 0.1, side));
		}),
		holds: pick.map((i) => trunkHold([0, top.points[i]![1], 0]) as Hold),
		shades: pick.map(() => shade)
	});
	/** Up from the neckline and in towards the neck, which `near` 1 touches; then out by `out`. */
	const over = (i: number, out: number, up: number, near = 0): V3 => {
		const [x, y, z] = top.points[i]!;
		const own = Math.hypot(x, z - MIDDLE) || 1;
		const [sx, sz] = [x / own, (z - MIDDLE) / own];
		const deep = sz > 0 ? NECK.back : NECK.front;
		const skin = 1 / Math.hypot(sx / NECK.side, sz / deep);
		const reach = own + (Math.min(skin, own) - own) * near + out;
		return [sx * reach, y + up, MIDDLE + sz * reach];
	};
	return { ring, over };
}

/** A collar: it stands around the neck, rolls over softly and falls on the cloth, longer in front. */
export function collarOn(s: Shape, rings: readonly Ring[], high: number, fine: Fine, open: number) {
	const { ring, over } = around(rings, open);
	const close = fine === 'closest';
	// It stands up to the neck, a little less where it is open in front, and rolls over a thumb's
	// breadth; what falls outside covers the seam and ends in two points.
	const stand = (shade: number, out: number, share: number) =>
		ring(shade, (i, end) =>
			over(i, out, high * share * (1 - 0.35 * end), soft(0, 0.8, share) * (0.95 - 0.45 * end))
		);
	const wave = (i: number, amount: number) => amount * (noise(i * 0.9, high * 90) - 0.5);
	const leaf = (share: number, off: number, shade: number) =>
		ring(shade, (i, end, back) =>
			downFrom(rings, i, high * share * (0.5 + 0.95 * end + 0.1 * back) + wave(i, 0.003), off)
		);
	const layers = close
		? [
				...[stand(0.3, -0.004, -0.3), stand(0.7, -0.003, 0.45), stand(0.95, -0.002, 0.86)],
				...[stand(1, 0.003, 0.98), stand(1, 0.0095, 0.8)],
				...[leaf(0.2, 0.0105, 1), leaf(1, 0.006, 0.95), leaf(0.97, 0.0015, 0.3)]
			]
		: fine
			? [stand(0.5, -0.003, -0.3), stand(1, 0.002, 0.95), leaf(1, 0.007, 0.95)]
			: [stand(1, 0, 0.95), leaf(1, 0.008, 0.95)];
	s.with(PAINT.top).loft(layers, false);
}

/** A stand of knitted ribs, thick and rolled at its upper edge. */
export function standOn(s: Shape, rings: readonly Ring[], high: number, fine: Fine, open: number) {
	const { ring, over } = around(rings, open);
	const at = (shade: number, out: number, share: number) =>
		ring(shade, (i, end, back) =>
			over(i, out, high * share * (0.8 - 0.25 * end + 0.2 * back), 0.75 * share * (1 - 0.6 * end))
		);
	const outer = [at(1, 0, 0), at(1, -0.001, 0.55), at(1, -0.004, 0.94)];
	const inner = [at(0.9, -0.0065, 1), at(0.6, -0.009, 0.85), at(0.35, -0.008, 0.1)];
	const layers =
		fine === 'closest'
			? [...outer, ...inner]
			: [outer[0]!, outer[2]!, ...(fine ? [inner[2]!] : [])];
	s.with(PAINT.top).loft(layers.reverse(), false);
}

/** A hood lies behind the neck like a bag that has fallen in: a soft edge, a fold, its point. */
export function hoodOn(s: Shape, rings: readonly Ring[], fine: Fine, open: number): void {
	const { ring, over } = around(rings, open);
	const long = 0.16;
	const lies = (shade: number, share: number, off: number) =>
		ring(shade, (i, end, back) => {
			const fold = 0.007 * back * (noise(i * 0.8 + 3, share * 5) - 0.4);
			const way = share * (0.026 + (long - 0.026) * back ** 1.5) * (1 - 0.4 * end);
			return downFrom(rings, i, way, off * (0.3 + 0.7 * back) + fold);
		});
	const edge = (shade: number, out: number, up: number) =>
		ring(shade, (i, end, back) =>
			over(i, out + 0.004 * back, up * (1 - 0.5 * end) + 0.012 * back, 0.5 * back)
		);
	const layers =
		fine === 'closest'
			? [
					...[edge(0.25, -0.006, -0.01), edge(0.5, -0.008, 0.014), edge(1, 0.002, 0.022)],
					...[edge(0.9, 0.013, 0.008), lies(0.7, 0.18, 0.03), lies(1, 0.42, 0.045)],
					...[lies(1, 0.72, 0.042), lies(0.9, 0.96, 0.02), lies(0.4, 1, 0.002)]
				]
			: fine
				? [
						edge(0.3, -0.006, -0.01),
						edge(1, 0.004, 0.02),
						lies(1, 0.42, 0.045),
						lies(0.5, 1, 0.004)
					]
				: [edge(1, 0.002, 0.02), lies(0.8, 0.85, 0.035)];
	s.with(PAINT.top).loft(layers, false);
}
