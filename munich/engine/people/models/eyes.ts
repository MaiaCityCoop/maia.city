// Eyes before the eye: the wet edge of the lids, the lashes on it, and the ball between them.
import { B } from '../motion/bones';
import { BALL, EYE } from './grow/face';
import { soft } from './grow/field';
import { CORNERS_AT, type Laid } from './grow/mask';
import { FACE_MARK, MARKS, PAINT } from './paint';
import { type Hold, oval, type Ring, type Shape, unit, type V3 } from './shape';

const OWN: Hold = [B.head, 0, 0];
const [IN, OUT] = CORNERS_AT;
export const inEye = (deg: number) => Math.abs(deg) > IN - 0.01 && Math.abs(deg) < OUT + 0.01;

type Put = (p: V3, n: V3, shade: number, mark: number) => void;
const putter =
	(s: Shape): Put =>
	(p, n, shade, mark) =>
		s.corners.push({ p, n, shade, mark: mark / MARKS, paint: s.paint, hold: OWN });

const outOf = ([x, y, z]: V3, side: number): V3 =>
	unit([x - EYE[0] * side, y - EYE[1], z - EYE[2]]);

/** Towards the middle of the ball, down to its surface: the breadth of a lid's edge. */
function inward([x, y, z]: V3, side: number): V3 {
	const c: V3 = [EYE[0] * side, EYE[1], EYE[2]];
	const way = unit([x - c[0], y - c[1], z - c[2]]);
	const r = BALL - 0.0004;
	return [c[0] + way[0] * r, c[1] + way[1] * r, c[2] + way[2] * r];
}

/**
 * Beside the ball both lids meet in one line, or one would look between them into the head. They
 * go a little past each other, for lids move and no two faces are pulled alike.
 */
function meeting(own: V3, other: V3, side: number, isUp: boolean): V3 {
	const t = soft(0.0095, 0.0118, Math.abs((own[0] + other[0]) / 2 - EYE[0] * side));
	const [x, y, z] = own.map((v, k) => v + ((v + other[k]!) / 2 - v) * t) as unknown as V3;
	return [x, y - (isUp ? 0.0016 : -0.0016) * t, z];
}

/** The edges both lids turn to the ball, and the lashes that stand on them. */
export function lids(s: Shape, low: Laid, up: Laid, code: number, long: number): void {
	const put = putter(s);
	s.with(PAINT.skin, OWN);
	for (const side of [1, -1]) {
		const list = low.degrees
			.map((deg, i) => ({ deg, i }))
			.filter(({ deg }) => inEye(deg) && Math.sign(deg) === side)
			.sort((a, b) => a.deg - b.deg);
		for (let k = 0; k + 1 < list.length; k++) {
			const [i, j] = [list[k]!.i, list[k + 1]!.i];
			for (const [ring, isUp] of [
				[low, false],
				[up, true]
			] as const) {
				const [a, b] = [ring.points[i]!, ring.points[j]!];
				const facing = isUp ? low : up;
				const [c, d] = [i, j].map((n) =>
					meeting(inward(ring.points[n]!, side), inward(facing.points[n]!, side), side, isUp)
				) as [V3, V3];
				const n: V3 = unit([0, isUp ? -0.35 : 0.2, -0.93]);
				const mark = code + FACE_MARK.edge + (isUp ? FACE_MARK.lid : 0);
				const [dark, deep] = isUp ? [0.45, 0.25] : [0.95, 0.7];
				// Deep in the corners the white of the eye goes on, turned like the ball itself.
				const four: [V3, number, V3][] = [
					[a, dark, n],
					[b, dark, n],
					[d, deep, outOf(d, side)],
					[c, deep, outOf(c, side)]
				];
				// Both are wound so that they face whoever looks into the eye.
				if (!isUp) four.reverse();
				for (const at of [0, 1, 2, 0, 2, 3]) {
					const [p, shade, way] = four[at]!;
					put(p, way, shade, mark);
				}
				lash(put, side, a, b, isUp, code, long, [k, k + 1, list.length - 1]);
			}
		}
	}
}

/** Lashes stand off the edge and curve away from it, longer to the outer corner. */
function lash(
	put: Put,
	side: number,
	a: V3,
	b: V3,
	isUp: boolean,
	code: number,
	long: number,
	[k, l, all]: [number, number, number]
): void {
	const tip = (p: V3, i: number): V3 => {
		const t = i / all;
		const far =
			long * (isUp ? 1 : 0.45) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(t * 0.85 + 0.12, 1)));
		const way = unit([side * (t - 0.42) * 1.1, isUp ? 0.22 : -0.55, -0.85]);
		return [p[0] + way[0] * far, p[1] + way[1] * far, p[2] + way[2] * far];
	};
	const root = ([x, y, z]: V3): V3 => [x, y - (isUp ? 0.0002 : 0), z - 0.0003];
	const mark = code + FACE_MARK.lash + (isUp ? FACE_MARK.lid : 0);
	const n: V3 = [0, isUp ? 0.5 : -0.2, -0.86];
	const four = [root(a), root(b), tip(b, l), tip(a, k)];
	// Its shade says how far along the hair a corner lies.
	const along = [1, 1, 0, 0];
	for (const at of [0, 1, 2, 0, 2, 3]) put(four[at]!, n, along[at]!, mark);
}

/** The front of an eyeball. */
export function ball(s: Shape, side: number, close: boolean, size = BALL): void {
	const [sides, rows] = close ? [12, 5] : [7, 3];
	const at: V3 = [side * EYE[0], EYE[1], EYE[2]];
	const mark = s.mark;
	s.with(PAINT.eye, OWN).marked((side > 0 ? 1 : 0) / MARKS);
	s.loft(
		Array.from({ length: rows + 1 }, (_, k): Ring => {
			// Rings from the rim to the pupil, close together at the front.
			const a = (0.12 + 0.88 * (k / rows)) * Math.PI * 0.5;
			const [out, ahead] = [Math.cos(a) * size, Math.sin(a) * size];
			const points = oval([0, 0, 0], out, out, sides, 2).map(
				([x, , z]): V3 => [at[0] + x, at[1] + z, at[2] - ahead]
			);
			return {
				points,
				normals: points.map(([x, y, z]): V3 => unit([x - at[0], y - at[1], z - at[2]]))
			};
		})
	);
	s.with(PAINT.skin).marked(mark);
}
