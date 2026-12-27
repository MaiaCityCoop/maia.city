// An ear as a shell of its own: from the bowl over the inner ridge and the groove to the rolled
// rim, around the lobe, and back to the head.
import { B } from '../motion/bones';
import { FACE_MARK, type Fine, MARKS, PAINT } from './paint';
import { type Hold, type Ring, type Shape, unit, type V3 } from './shape';

/** Where it grows from the head: in the middle of its bowl, on the right side. */
const ROOT: V3 = [0.0725, 1.6405, 0.0105];
/** Its own axes: out of its face, up along it (leaning back), and to its rear edge. */
const OUT: V3 = unit([0.9, 0.02, -0.44]);
const UP: V3 = unit([0.05, 0.975, 0.2]);
const REAR: V3 = unit([0.33, -0.2, 0.92]);

/** Half its length and breadth towards an angle: 0 up, a quarter to the rear, a half the lobe. */
function outline(a: number): [up: number, rear: number] {
	const [c, s] = [Math.cos(a), Math.sin(a)];
	const high = c > 0 ? 0.0312 : 0.0286;
	// Broad above, narrow at the lobe, nearly straight in front.
	const wide = s > 0 ? 0.0182 - 0.006 * Math.max(-c, 0) ** 1.5 : 0.0118 - 0.002 * Math.abs(c);
	return [c * high, s * wide];
}

/** From the bowl to the rim: share of the way out, metres it stands off, and light it gets. */
const PROFILE = [
	[0.12, -0.0075, 0.3],
	[0.4, -0.0062, 0.4],
	[0.54, 0.0012, 0.95],
	[0.66, 0.0022, 1],
	[0.79, -0.0008, 0.66],
	[0.9, 0.0034, 1],
	[1, 0.0028, 0.95],
	[1.03, -0.0008, 0.8]
] as const;

export function ear(s: Shape, side: number, fine: Fine): void {
	const sides = fine === 'closest' ? 14 : fine ? 6 : 4;
	const pick = fine === 'closest' ? [0, 1, 2, 3, 4, 5, 6, 7] : fine ? [1, 3, 4, 6] : [6];
	const own: Hold = [B.head, 0, 0];
	const at = (up: number, rear: number, out: number): V3 =>
		[0, 1, 2].map((k) => ROOT[k]! + UP[k]! * up + REAR[k]! * rear + OUT[k]! * out) as unknown as V3;
	const ring = (share: number, off: number, shade: number): Ring => ({
		points: Array.from({ length: sides }, (_, i): V3 => {
			const a = (i / sides) * Math.PI * 2;
			const [up, rear] = outline(a);
			const front = Math.max(-Math.sin(a), 0);
			const lobe = Math.max(-Math.cos(a) - 0.55, 0) * 2.2;
			// In front the shell runs into the cheek; the lobe is one soft cushion.
			const flat = off * (1 - 0.8 * lobe) * (1 - 0.7 * front) - 0.0035 * front * share;
			return at(
				up * share,
				rear * share,
				flat + 0.0045 + 0.0075 * Math.max(Math.sin(a), 0) * share
			);
		}),
		shade,
		hold: own
	});
	const rings = pick.map((k) => {
		const [share, off, shade] = PROFILE[k]!;
		return ring(share, off, shade);
	});
	// The back of the shell goes in to the head.
	const rear = fine ? [ring(0.86, -0.0055, 0.6)] : [];
	const all = [...rings, ...rear, ring(0.62, -0.017, 0.35)];
	if (side < 0) for (const r of all) r.points = r.points.map(([x, y, z]): V3 => [-x, y, z]);
	// Seen from outside its rings run the one way on the right and the other way on the left.
	if (side > 0) for (const r of all) r.points.reverse();
	const mark = s.mark;
	s.with(PAINT.skin, own)
		.marked(mark + FACE_MARK.ear / MARKS)
		.loft(all);
	const bowl = rings[0]!;
	const middle: V3 = [0, 1, 2].map(
		(k) => bowl.points.reduce((sum, p) => sum + p[k]!, 0) / sides
	) as unknown as V3;
	for (let i = 0; i < sides; i++) {
		s.face(middle, bowl.points[(i + 1) % sides]!, bowl.points[i]!);
		for (const c of s.corners.slice(-3)) c.shade = 0.24;
	}
	s.marked(mark);
}
