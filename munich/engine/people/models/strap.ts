// Straps of bags. They lie on the very clothes their owner wears, so a jacket never swallows one.
import type { Sex } from './grow/anatomy';
import { PAINT } from './paint';
import { cross, type Hold, type Shape, sub, unit, type V3 } from './shape';
import { type Cut, trunkOf } from './trunk';

/** What is under a strap: thin clothes, an open jacket or coat, or a padded one. */
export type Under = 'light' | 'over' | 'padded';
export type Wearer = { sex: Sex; under: Under };
export const PLAINLY: Wearer = { sex: 'man', under: 'light' };
/** The widest of each kind: what clears a shirt clears a dress. */
const CUTS: Record<Under, Cut> = { light: 'shirt', over: 'coat', padded: 'puffer' };
/** Air under a strap, in metres. */
const AIR = 0.005;

type Face = [V3, V3, V3];
/** Sorted into upright strips this wide, so that looking up one place does not go through all. */
const STRIP = 0.02;
const strip = (x: number) => Math.min(Math.max(Math.floor(x / STRIP) + 20, 0), 39);
const kept = new Map<string, Face[][]>();

/** The chest and shoulders of what somebody wears, as plain triangles. */
function cloth({ sex, under }: Wearer): Face[][] {
	const key = sex + under;
	if (!kept.has(key)) {
		const faces: Face[][] = Array.from({ length: 40 }, () => []);
		const put = (face: Face) => {
			const xs = face.map((p) => p[0]);
			const last = strip(Math.max(...xs) + 0.001);
			for (let k = strip(Math.min(...xs) - 0.001); k <= last; k++) faces[k]!.push(face);
		};
		// The cloth close to the eye has finer folds than that further off, and lies elsewhere.
		for (const fine of ['closest', true] as const) {
			const { corners } = trunkOf(CUTS[under], fine, sex);
			// It runs under a collar that falls over, not across it.
			const fell = (i: number) => under === 'over' && corners[i]!.paint === PAINT.top;
			for (let i = 0; i < corners.length; i += 3)
				if (!fell(i)) put([corners[i]!.p, corners[i + 1]!.p, corners[i + 2]!.p]);
		}
		kept.set(key, faces);
	}
	return kept.get(key)!;
}

/** How far the clothes reach along `axis` (1 up, 2 back) at a place seen along it. */
export function standsOff(who: Wearer, u: number, v: number, axis: 1 | 2, way: 1 | -1): number {
	const other = axis === 1 ? 2 : 1;
	let far = Number.NEGATIVE_INFINITY;
	for (const [a, b, c] of cloth(who)[strip(u)]!) {
		const [bu, bv, cu, cv] = [b[0] - a[0], b[other] - a[other], c[0] - a[0], c[other] - a[other]];
		const area = bu * cv - bv * cu;
		if (Math.abs(area) < 1e-9) continue;
		const s = ((u - a[0]) * cv - (v - a[other]) * cu) / area;
		const t = ((v - a[other]) * bu - (u - a[0]) * bv) / area;
		if (s < -0.001 || t < -0.001 || s + t > 1.002) continue;
		far = Math.max(far, way * (a[axis] + s * (b[axis] - a[axis]) + t * (c[axis] - a[axis])));
	}
	return far;
}

/** How far the clothes reach to the right at a height and a depth, over the breadth of a strap. */
export function standsAside(who: Wearer, y: number, z: number, wide: number): number {
	let far = 0;
	for (const [a, b, c] of cloth(who).slice(strip(0.08)).flat())
		for (const v of [y - wide, y, y + wide]) {
			const [by, bz, cy, cz] = [b[1] - a[1], b[2] - a[2], c[1] - a[1], c[2] - a[2]];
			const area = by * cz - bz * cy;
			if (Math.abs(area) < 1e-9) continue;
			const s = ((v - a[1]) * cz - (z - a[2]) * cy) / area;
			const t = ((z - a[2]) * by - (v - a[1]) * bz) / area;
			if (s < 0 || t < 0 || s + t > 1) continue;
			far = Math.max(far, a[0] + s * (b[0] - a[0]) + t * (c[0] - a[0]));
		}
	return far;
}

/** How far off the clothes stand over the whole breadth of a strap. */
const over = (who: Wearer, x: number, v: number, wide: number, axis: 1 | 2, way: 1 | -1) =>
	Math.max(...[-1, -0.3, 0.3, 1].map((k) => standsOff(who, x + k * wide, v, axis, way)));

/** From one point over the shoulder to another: x, height, and whether it is in front. */
export type Way = readonly (readonly [number, number, boolean])[];

type Laid = { p: V3; out: V3 };
/** The middle of the strap. Pulled tight it crosses every hollow. */
function middle(at: Way, wide: number, who: Wearer, steps: number): { p: V3; out: V3 }[] {
	const path: { p: V3; out: V3 }[] = [];
	at.forEach(([x, y, front], i) => {
		const [u, v, same] = at[i + 1] ?? [x, y, front];
		const way = front ? -1 : 1;
		if ((at[i - 1]?.[2] ?? front) !== front || same !== front) {
			// On top of the shoulder.
			const z = 0.012 + way * 0.028;
			// It lies as steep as the shoulder slopes, or its outer edge would stand in the air.
			const [neck, far] = [-1, 1].map((k) => standsOff(who, x + k * wide, z, 1, 1)) as [
				number,
				number
			];
			const steep = Number.isFinite(neck + far) ? (neck - far) / (2 * wide) : 0;
			const on = Math.max((neck + far) / 2, standsOff(who, x, z, 1, 1));
			const p: V3 = [x, (steep ? on : over(who, x, z, wide, 1, 1)) + AIR, z];
			path.push({ p, out: [steep, 1, way * 0.35] });
			if (same !== front) return;
		}
		const first = path.length && path[path.length - 1]!.out[1] ? 1 : 0;
		for (let k = first; k < (i + 1 < at.length ? steps : 1); k++) {
			const [px, py] = [x + ((u - x) * k) / steps, y + ((v - y) * k) / steps];
			const far = over(who, px, py, wide, 2, way) + AIR;
			path.push({ p: [px, py, way * far], out: [0, 0, way] });
		}
	});
	for (let round = 0; round < 3; round++)
		for (let i = 1; i + 1 < path.length; i++) {
			const [a, { p, out }, c] = [path[i - 1]!, path[i]!, path[i + 1]!];
			if (out[1] || a.out[1] || c.out[1]) continue;
			const tight = out[2] * Math.max(out[2] * p[2], (out[2] * (a.p[2] + c.p[2])) / 2);
			path[i]!.p = [p[0], p[1], tight];
		}
	return path;
}

/**
 * A flat band along the way: nobody sees the side that lies on the cloth. `ends` are the two rings
 * of a bag it is sewn to; `holds` lets it move with the cloth under it instead of all of a piece;
 * `steps` are the pieces between two points of the way, `head` is where it comes from before the
 * first and `tail` where it goes on after the last.
 */
export function strap(
	s: Shape,
	at: Way,
	wide: number,
	who: Wearer,
	{
		ends,
		head = [],
		tail = [],
		holds,
		steps = 4
	}: {
		ends?: readonly [V3, V3];
		head?: readonly Laid[];
		tail?: readonly Laid[];
		holds?: (p: V3) => Hold;
		steps?: number;
	} = {}
): void {
	const path = [...head, ...middle(at, wide, who, steps), ...tail];
	if (ends) {
		path.unshift({ p: ends[0], out: [-0.8, 0, -0.6] });
		path.push({ p: ends[1], out: [-0.8, 0, 0.6] });
	}
	const rims = path.map(({ p, out }, i): [V3, V3] => {
		const [a, b] = [path[Math.max(i - 1, 0)]!.p, path[Math.min(i + 1, path.length - 1)]!.p];
		const side = unit(cross(sub(b, a), out));
		const rim = (k: number): V3 => {
			const far = wide * k;
			return [p[0] + side[0] * far, p[1] + side[1] * far, p[2] + side[2] * far];
		};
		return [rim(1), rim(-1)];
	});
	s.loft(
		rims.map(([a, b]) => ({ points: [b, a], ...(holds && { holds: [holds(b), holds(a)] }) })),
		false
	);
}
