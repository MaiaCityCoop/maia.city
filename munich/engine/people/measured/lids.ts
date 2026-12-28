// The eyes of a measured head: how far each point of a lid turns when it shuts, the wet edge by
// which a lid lies on the ball, the lashes on it, and what the ball knows of the lids over it.
import { ball } from '../models/eyes';
import { FACE_MARK, MARKS, PAINT } from '../models/paint';
import { type Hold, type Shape, unit, type V3 } from '../models/shape';
import { B } from '../motion/bones';
import type { Eyes, Skin } from './contract';
import { eyesOf, type PeopleFile, skinOf } from './file';
import { curve, edges, pointOf, wayOf } from './rims';
import type { Head } from './who';

const OWN: Hold = [B.head, 0, 0];
/** Metres that stand for 1 in what a corner of the ball is told. */
export const OVER_BALL = 0.0127;

const isLash = (skin: Skin) => (i: number) => skin.fields.lash[i]! > 0.5;
const middle = ({ at }: Eyes, side: number): V3 => [at[0] * side, at[1], at[2]];
/** How high a point stands over the middle of the ball, as an angle seen from there. */
const angle = (p: V3, c: V3) => Math.atan2(p[1] - c[1], c[2] - p[2]);

/** The rim of the right eye, the part that moves and the part that stays, corners with the latter. */
function rimOf(skin: Skin): { up: number[]; low: number[] } {
	const half = skin.points.length / 6;
	const own = [...new Set(edges(skin, isLash(skin)).flat())].filter((i) => i < half);
	const isUp = (i: number) => skin.fields.lid[i]! > 0.75;
	return { up: own.filter(isUp), low: own.filter((i) => !isUp(i)) };
}

/**
 * How far this one has to open their eyes to look awake: the mean of the source looks out from under
 * lids that hang down to the pupil. An upper lid covers the top of the iris and no more, with old
 * people a little further down, and with children hardly at all. A share of the blink, below 0.
 */
export function awake(file: PeopleFile, { kind, shares }: Head): number {
	const skin = skinOf(file, 'head', kind, shares, 'closest');
	const eyes = eyesOf(file, kind);
	const { up } = rimOf(skin);
	const top = up.reduce((a, b) => (skin.points[a * 3 + 1]! > skin.points[b * 3 + 1]! ? a : b));
	const high = kind.endsWith('old') ? 0.15 : /boy|girl/.test(kind) ? 0.26 : 0.205;
	const wanted = eyes.at[1] + eyes.r * high * (1 + 0.5 * (shares.eyeOpen ?? 0));
	const way = wayOf(file, 'blink')(top)[1];
	return Math.min(Math.max((wanted - skin.points[top * 3 + 1]!) / way, -0.45), 0.1);
}

/**
 * The ball is that of the mean of a kind; the lids of one head may lie up to four millimetres within
 * it, where their edge is not seen. Such points come out to its surface, straight ahead of the ball.
 */
export function onBalls({ points }: Skin, { at, r }: Eyes): void {
	for (let i = 0; i < points.length; i += 3) {
		const side = Math.sign(points[i]!) || 1;
		const way = [points[i]! - at[0] * side, points[i + 1]! - at[1], points[i + 2]! - at[2]];
		const far = Math.hypot(...way);
		if (far > r + 0.0004 || way[2]! > 0) continue;
		for (const k of [0, 1, 2]) points[i + k] = points[i + k]! + way[k]! * ((r + 0.0004) / far - 1);
	}
}

/**
 * Radians by which every point of the upper lid turns about the ball until the eye is shut, 0 for
 * all others. The measured blink says how the lid moves along; how far, the rim of this very eye.
 */
export function closing(file: PeopleFile, skin: Skin, eyes: Eyes): Float32Array {
	const half = skin.points.length / 6;
	const out = new Float32Array(half * 2);
	const c = middle(eyes, 1);
	const way = wayOf(file, 'blink');
	const falls = (i: number) => {
		const [p, d] = [pointOf(skin, i), way(i)];
		return angle(p, c) - angle([p[0], p[1] + d[1], p[2] + d[2]], c);
	};
	const { up, low } = rimOf(skin);
	const below = curve(low.map((i) => [skin.points[i * 3]!, angle(pointOf(skin, i), c)]));
	const much = curve(
		up.map((i) => {
			const p = pointOf(skin, i);
			// A little past the lower lid, so that no line of light stays between them.
			const need = angle(p, c) - below(p[0]) + 0.03;
			return [p[0], Math.min(Math.max(need / Math.max(falls(i), 0.05), 0), 4)];
		})
	);
	for (let i = 0; i < half; i++) {
		const { lid, brow } = skin.fields;
		const p = pointOf(skin, i);
		if (lid[i]! < 0.02 || brow[i]! > 0.2 || p[1] > c[1] + 0.024) continue;
		if (!up.includes(i) && angle(p, c) < below(p[0]) + 0.05) continue;
		out[i] = out[i + half] = Math.min(Math.max(falls(i) * much(p[0]), 0), 1);
	}
	return out;
}

/** The edge of both lids, two millimetres thick, from the skin inward to the ball. */
export function wetRims(s: Shape, skin: Skin, eyes: Eyes, code: number, shut: Float32Array): void {
	for (const [i, j] of edges(skin, isLash(skin))) {
		const [a, b] = [pointOf(skin, i), pointOf(skin, j)];
		const c = middle(eyes, Math.sign(a[0] + b[0]));
		const isUp = shut[i]! > 0 || shut[j]! > 0;
		const mark = (code + FACE_MARK.edge + (isUp ? FACE_MARK.lid : 0)) / MARKS;
		const out = (p: V3) => unit([p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
		const inn = (p: V3): V3 => {
			const [x, y, z] = out(p);
			const r = eyes.r - 0.0004;
			return [c[0] + x * r, c[1] + y * r, c[2] + z * r];
		};
		const n = unit([0, isUp ? -0.5 : 0.45, -0.85]);
		const four = [
			{ p: b, n, shade: 1, told: [shut[j]!, 0] as const },
			{ p: a, n, shade: 1, told: [shut[i]!, 0] as const },
			{ p: inn(a), n: out(a), shade: 0, told: [shut[i]!, 0] as const },
			{ p: inn(b), n: out(b), shade: 0, told: [shut[j]!, 0] as const }
		];
		for (const k of [0, 1, 2, 0, 2, 3])
			s.corners.push({ ...four[k]!, paint: PAINT.skin, hold: OWN, mark });
	}
}

type Line = { from: number; to: number; y: (x: number) => number; z: (x: number) => number };
/** The front edge of a right lid, where its skin turns inward to the ball: lashes grow on it. */
function frontOf(skin: Skin, eyes: Eyes, isUp: boolean): Line {
	const { triangles, fields } = skin;
	const rim = new Set(Object.values(rimOf(skin)).flat());
	const own = new Set<number>();
	for (let t = 0; t < triangles.length / 2; t += 3) {
		const three = [triangles[t]!, triangles[t + 1]!, triangles[t + 2]!];
		if (three.some((i) => rim.has(i))) for (const i of three) if (!rim.has(i)) own.add(i);
	}
	const line = [...own]
		.map((i) => pointOf(skin, i))
		// Deep in the corners it is no edge any more but the fold to the nose.
		.filter((_, k) => fields.shade[[...own][k]!]! > (isUp ? 0.55 : 0.25))
		.filter((p) => p[1] > eyes.at[1] - 0.0022 === isUp && Math.abs(p[0] - eyes.at[0]) < 0.0165);
	const at = (k: 1 | 2) => curve(line.map((p) => [p[0], p[k]]));
	const xs = line.map((p) => p[0]);
	return { from: Math.min(...xs), to: Math.max(...xs), y: at(1), z: at(2) };
}

/**
 * Lashes leave the front edge of a lid forward and then curve away from the eye: longer above and
 * to the outer corner, hardly any at the nose. Their shade says how far along a corner lies.
 */
export function lashes(
	s: Shape,
	skin: Skin,
	eyes: Eyes,
	{ code, long, steps }: { code: number; long: number; steps: number },
	shut: Float32Array
): void {
	const { up } = rimOf(skin);
	const turns = curve(up.map((i) => [skin.points[i * 3]!, shut[i]!]));
	for (const isUp of [true, false]) {
		const { from, to, y, z } = frontOf(skin, eyes, isUp);
		const mark = (code + FACE_MARK.lash + (isUp ? FACE_MARK.lid : 0)) / MARKS;
		const n: V3 = [0, isUp ? 0.5 : -0.2, -0.86];
		/** Where the lash `k` steps out from the nose is after a share of its length. */
		const at = (side: number, k: number, t: number) => {
			const x = from + ((to - from) * k) / steps;
			const over = (x - eyes.at[0]) / 0.013;
			const far = long * Math.min(Math.max(0.62 + 0.42 * over, 0.22), 1) * (isUp ? 1 : 0.42);
			const lift = isUp ? 0.05 * t + 0.6 * t * t : -0.5 * t;
			const p: V3 = [
				side * (x + over * 0.4 * far * t),
				y(x) - 0.0002 + far * lift,
				z(x) - 0.0004 - far * 0.85 * t
			];
			// Beside the ball both lids meet, and the upper one has nowhere to go.
			const told = [isUp && Math.abs(over) < 0.95 ? turns(x) : 0, 0] as const;
			return { p, n, paint: PAINT.skin, hold: OWN, mark, shade: 1 - t, told };
		};
		const rows = isUp ? [0, 0.5, 1] : [0, 1];
		for (const side of [1, -1])
			for (let k = 0; k < steps; k++)
				for (let r = 0; r + 1 < rows.length; r++) {
					const four = [
						[k, r] as const,
						[k + 1, r] as const,
						[k + 1, r + 1] as const,
						[k, r + 1] as const
					];
					for (const c of [0, 1, 2, 0, 2, 3])
						s.corners.push(at(side, four[c]![0], rows[four[c]![1]]!));
				}
	}
}

/** Both balls. Each corner knows how far it lies below the upper lid and above the lower one. */
export function balls(s: Shape, skin: Skin, eyes: Eyes, close: boolean): void {
	const from = s.corners.length;
	for (const side of [1, -1]) ball(s, side, close, eyes.r - 0.0002);
	const { up, low } = rimOf(skin);
	const height = (list: number[]) =>
		curve(list.map((i) => [pointOf(skin, i)[0], pointOf(skin, i)[1]]));
	const xs = low.map((i) => skin.points[i * 3]!);
	const ends = low.filter((i) => [Math.min(...xs), Math.max(...xs)].includes(skin.points[i * 3]!));
	const [above, below] = [height([...up, ...ends]), height(low)];
	const share = (v: number) => Math.min(Math.max(v / OVER_BALL, 0), 1);
	for (const corner of s.corners.slice(from)) {
		const [x, y] = [Math.abs(corner.p[0]), corner.p[1]];
		corner.mark = (corner.mark ?? 0) + FACE_MARK.measured / MARKS;
		corner.told = [share(above(x) - y), share(y - below(x))];
	}
}
