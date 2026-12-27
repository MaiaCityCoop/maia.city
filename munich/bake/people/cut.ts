// What of the body goes into the file: skin where clothes leave it bare, the right half of it, and
// what each point knows of its place. Everything else of the body stays in the source.
import type { Field, SkinName } from '../../engine/people/measured/contract';
import { ballOf, BODY, joint, type Part, PARTS, type Source } from './source';

/** The lowest neckline, the highest hem of grown people and that of children, a hand under it. */
export const COLLAR = 1.385;
export const HEM = 0.74;
export const HEM_CHILD = 0.6;
/** Where a bare arm ends under the edge of a dress without sleeves. */
export const SLEEVE = 1.425;

const N = PARTS.length;
const soft = (a: number, b: number, x: number) => {
	const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
export const share = (s: Source, i: number, parts: readonly Part[]) =>
	parts.reduce((sum, name) => sum + s.held[i * N + PARTS.indexOf(name)]!, 0);

/** Whether a point of the standing mean body is bare on somebody in this city. */
export function bareAt(s: Source, p: Float64Array, name: SkinName, i: number): boolean {
	const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
	if (name === 'head') {
		if (y < COLLAR || share(s, i, ['head', 'neck', 'chest']) < 0.6) return false;
		// Below the throat only what a collar or a neckline leaves open.
		return share(s, i, ['head']) > 0.5 || Math.hypot(x, 0.6 * (z - 0.012)) < 0.112;
	}
	if (name === 'arm') return share(s, i, ['upperR', 'foreR', 'handR']) > 0.4 && y < SLEEVE;
	return share(s, i, ['thighR', 'shinR', 'footR']) > 0.5 && y < HEM;
}

/** Quads of the right half whose corners are all bare. */
export function quadsOf(s: Source, p: Float64Array, name: SkinName): number[][] {
	return s.quads.filter((q) =>
		q.every((i) => i < BODY && (p[i * 3]! > 0 || s.mirror[i] === i) && bareAt(s, p, name, i))
	);
}

/** How far a shape file moves a point, as a share of the most it moves any. */
function moves(s: Source, paths: readonly string[]): (i: number) => number {
	const files = paths.map((path) => s.target(path));
	const at = (i: number) =>
		Math.max(...files.map((d) => Math.hypot(d[i * 3]!, d[i * 3 + 1]!, d[i * 3 + 2]!)));
	const most = Math.max(...Array.from({ length: BODY }, (_, i) => at(i)));
	return (i) => at(i) / most;
}

/** Height of the line where hair begins, by the angle from the face round to the nape. */
const HAIRLINE = [
	...([
		[0, 1.727],
		[0.35, 1.7275],
		[0.62, 1.7235],
		[0.85, 1.7125],
		[1.02, 1.694],
		[1.2, 1.675]
	] as const),
	...([
		[1.36, 1.66],
		[1.52, 1.643],
		[1.66, 1.645],
		[1.95, 1.652],
		[2.2, 1.625],
		[2.6, 1.582]
	] as const),
	[3.15, 1.572]
] as const;
function hairline(x: number, z: number): number {
	const a = Math.atan2(Math.abs(x), -(z - 0.012));
	const k = Math.max(
		HAIRLINE.findIndex(([b]) => b >= a),
		1
	);
	const [[a0, y0], [a1, y1]] = [HAIRLINE[k - 1]!, HAIRLINE[k]!];
	return y0 + (y1 - y0) * soft(a0, a1, a);
}

/** Metres over the skin to a line that `side` changes its sign on, below it negative. */
function over(p: Float64Array, tris: readonly number[][], side: (i: number) => number) {
	const next = new Map<number, Map<number, number>>();
	for (const t of tris)
		for (const [k, i] of t.entries())
			for (const j of [t[(k + 1) % 3]!, t[(k + 2) % 3]!]) {
				if (!next.has(i)) next.set(i, new Map());
				const far = Math.hypot(...[0, 1, 2].map((c) => p[i * 3 + c]! - p[j * 3 + c]!));
				next.get(i)!.set(j, far);
			}
	const far = new Map<number, number>();
	for (const [i, near] of next)
		for (const [j, long] of near) {
			const [a, b] = [side(i), side(j)];
			if (a * b <= 0 && a !== b)
				far.set(i, Math.min(far.get(i) ?? 9, (long * Math.abs(a)) / Math.abs(a - b)));
		}
	const open = new Set(far.keys());
	while (open.size) {
		const i = [...open].reduce((a, b) => (far.get(b)! < far.get(a)! ? b : a));
		open.delete(i);
		for (const [j, long] of next.get(i)!) {
			const way = far.get(i)! + long;
			if (way < (far.get(j) ?? 9)) {
				far.set(j, way);
				open.add(j);
			}
		}
	}
	return (i: number) => (far.get(i) ?? 9) * Math.sign(side(i));
}

/** Points on the open edge of a net. */
export function rim(tris: readonly number[][]): Set<number> {
	const edges = new Map<string, readonly [number, number]>();
	for (const t of tris)
		for (const [k, i] of t.entries()) {
			const j = t[(k + 1) % 3]!;
			const key = i < j ? `${i},${j}` : `${j},${i}`;
			if (edges.has(key)) edges.delete(key);
			else edges.set(key, [i, j]);
		}
	return new Set([...edges.values()].flat());
}

type Ask = {
	points: Float64Array;
	normals: Float64Array;
	triangles: readonly number[][];
	shade: Map<number, number>;
};
export type Fields = Record<Field, (i: number) => number>;
const nothing = () => 0;

export function headFields(s: Source, { points: p, triangles, shade }: Ask): Fields {
	const mouth = 'mpfb2/targets/mouth/mouth-';
	const lips = moves(s, [
		`${mouth}upperlip-volume-incr.target.gz`,
		`${mouth}lowerlip-volume-incr.target.gz`
	]);
	const unit = (n: string) => `faceunits01/targets/faceunits/${n}.target`;
	const shut = moves(s, [unit('eyeBlinkRight')]);
	// The upper lid falls and the lower one rises, also in the corner to the nose, where both are low.
	const blink = s.target(unit('eyeBlinkRight'));
	const falls = (i: number) => blink[i * 3 + 1]! < 0 && shut(i) > 0.12;
	const brows = moves(s, ['mpfb2/targets/eyebrows/eyebrows-trans-up.target.gz']);
	const ears = moves(s, ['mpfb2/targets/ears/r-ear-trans-up.target.gz']);
	const jaws = moves(s, [unit('jawOpen')]);
	const eye = ballOf(s, p).at;
	const edge = rim(triangles);
	const fromEye = (i: number) => Math.hypot(...eye.map((c, k) => p[i * 3 + k]! - c));
	const lashes = (i: number) => (edge.has(i) && fromEye(i) < 0.022 ? 1 : 0);
	const lipsAt = joint(s, p, 'mouth')[1];
	// The line in which the lips meet is the only other opening in the front of a face.
	const between = (i: number) =>
		edge.has(i) &&
		(s.mirror[i] !== i || lips(i) > 0.1 || shade.get(i)! < 0.1) &&
		p[i * 3 + 2]! < -0.05 &&
		fromEye(i) > 0.03 &&
		Math.abs(p[i * 3 + 1]! - lipsAt) < 0.05;
	const hair = over(p, triangles, (i) => p[i * 3 + 1]! - hairline(p[i * 3]!, p[i * 3 + 2]!));
	const isEar = (i: number) => soft(0.6, 0.97, ears(i));
	return {
		shade: (i) => shade.get(i) ?? 1,
		// It rises slowly to the middle of a lip, so that its edge is a curve and not a row of corners.
		lip: (i) => (between(i) ? 1 : soft(0.06, 0.8, lips(i))),
		lash: lashes,
		lid: (i) =>
			p[i * 3 + 1]! > eye[1] || (edge.has(i) && falls(i))
				? Math.max(soft(0.05, 0.6, shut(i)), falls(i) && edge.has(i) ? 0.8 : 0)
				: 0.5 * soft(0.021, 0.015, fromEye(i)),
		brow: (i) => soft(0.35, 0.85, brows(i)),
		ear: isEar,
		scalp: (i) => Math.min(Math.max(0.5 + (isEar(i) > 0.5 ? -0.06 : hair(i)) / 0.12, 0), 1),
		jaw: jaws,
		nail: nothing,
		tip: nothing
	};
}

/**
 * Where a point lies on the last joint of its finger: across its back, and along it from the joint
 * to the end. Both run evenly, so a nail painted by them has straight sides on the coarsest net.
 */
function tips(
	s: Source,
	p: Float64Array
): { nail: (i: number) => number; tip: (i: number) => number } {
	const fingers = [1, 2, 3, 4, 5].map((f) => {
		const at = [1, 2, 3, 4].map((k) => joint(s, p, `r-finger-${f}-${k}`));
		const [a, b, c, d] = at as unknown as [number[], number[], number[], number[]];
		const back = [0, 1, 2].map((k) => (b[k]! + c[k]! - a[k]! - d[k]!) / 2);
		const way = [0, 1, 2].map((k) => d[k]! - c[k]!);
		const long = way.reduce((sum, v) => sum + v * v, 0);
		const much = back.reduce((sum, v, k) => sum + v * way[k]!, 0) / long;
		const up = back.map((v, k) => v - way[k]! * much);
		const size = Math.hypot(...up) || 1;
		return { held: s.bone(`finger${f}-3.R`), c, way, long, up: up.map((v) => v / size) };
	});
	const own = (i: number) => fingers.find(({ held }) => (held.get(i) ?? 0) > 0.3);
	type Finger = (typeof fingers)[number];
	const off = ({ c, up, way, long }: Finger, i: number) => {
		const d = c.map((v, k) => p[i * 3 + k]! - v);
		const dot = (v: number[]) => v.reduce((sum, x, k) => sum + x * d[k]!, 0);
		const across = [0, 1, 2].map(
			(k) =>
				(up[(k + 1) % 3]! * way[(k + 2) % 3]! - up[(k + 2) % 3]! * way[(k + 1) % 3]!) / long ** 0.5
		);
		return { along: dot(way) / long, high: dot(up), across: dot(across) };
	};
	/** How broad the end of each finger is, half of it. */
	const broad = new Map(
		fingers.map((f) => {
			const ends = [...f.held.keys()].map((i) => off(f, i)).filter(({ along }) => along > 0.3);
			return [f, Math.max(...ends.map(({ across }) => Math.abs(across)))];
		})
	);
	return {
		nail(i) {
			const f = own(i);
			if (!f) return 0;
			const { high, across } = off(f, i);
			return high < -0.0015 ? 0 : 0.5 + (0.45 * across) / broad.get(f)!;
		},
		tip(i) {
			const f = own(i);
			return f ? Math.min(Math.max(off(f, i).along, 0), 1.2) / 1.2 : 0;
		}
	};
}

export function limbFields(s: Source, name: SkinName, { points, shade }: Ask): Fields {
	const { nail, tip } = name === 'arm' ? tips(s, points) : { nail: nothing, tip: nothing };
	const none = { lip: nothing, lash: nothing, lid: nothing, brow: nothing, ear: nothing };
	return { ...none, shade: (i) => shade.get(i) ?? 1, scalp: nothing, jaw: nothing, nail, tip };
}
