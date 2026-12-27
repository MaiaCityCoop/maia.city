// Sheds and garages stand with their back against a wall, as nobody would put one in the middle of
// his yard, and look into the yard with their doors. The bake has scattered them near the walls
// (bake/yards.ts); here each finds its wall, or goes where it would leave too little way beside it.
import type { Pt } from '../../city/geo';
import type { Body } from './town';
import { Bins, type Town } from './town';

/** Metres from its first place in which a shed looks for a wall, and the gap it keeps to it. */
export const [SEEKS, GAP] = [9, 0.08] as const;
/** Metres that stay free before it: enough for two to pass, or to turn a car into a garage. */
export const BEFORE = { shed: 1.6, garage: 3.2 } as const;
/** Metres to both sides that it may move along a wall, where a door or a tree is in its way. */
const ASIDE = [0, 1, -1, 2, -2, 3.5, -3.5, 5, -5] as const;
/** A wall with windows on its ground floor is worth this many metres of looking farther. */
const WINDOWS = 4;
/** Metres between two sheds, and from a tree's middle. */
const [APART, TREE] = [0.9, 0.7] as const;
/** Metres that a shed keeps from the middle of the place before a back door. */
const DOOR = 0.75;
/** Numbers per shed in the file: place and height, turn, sizes, kind (bake/buildings.ts). */
export const WORDS = 8;
const GARAGE = 1;

type Box = { at: Pt; n: Pt; half: Pt };
type Shed = Box & { high: number; kind: number };
type Wall = { a: Pt; t: Pt; n: Pt; long: number; blind: boolean };

/** All stretches of wall that look into the open, near a place. */
function wallsBy(town: Town, bodies: readonly Body[], [x, z]: Pt): Wall[] {
	const out: Wall[] = [];
	for (const { h } of bodies)
		for (const s of h.rings.flat()) {
			if (s.length < 2.4) continue;
			const t: Pt = [(s.bx - s.ax) / s.length, (s.bz - s.az) / s.length];
			const n: Pt = [t[1], -t[0]];
			const deep = (x - s.ax) * n[0] + (z - s.az) * n[1];
			if (deep < 0 || deep > SEEKS) continue;
			const middle: Pt = [s.ax + t[0] * s.length * 0.5, s.az + t[1] * s.length * 0.5];
			if (town.who(middle[0] + n[0] * 0.5, middle[1] + n[1] * 0.5)) continue;
			out.push({ a: [s.ax, s.az], t, n, long: s.length, blind: s.facing === 'joined' });
		}
	return out;
}

/** Points over a box that reaches `front` metres farther out than the shed, half a metre apart. */
export function* over({ at, n, half }: Box, front = 0, side = 0): Generator<Pt> {
	const [u, v] = [Math.ceil((half[0] + side) * 4), Math.ceil(half[1] * 4 + front * 2)];
	for (let i = 0; i <= u; i++)
		for (let j = 0; j <= v; j++) {
			const [a, b] = [
				(i / u - 0.5) * 2 * (half[0] + side),
				-half[1] + (j / v) * (half[1] * 2 + front)
			];
			yield [at[0] - n[1] * a + n[0] * b, at[1] + n[0] * a + n[1] * b];
		}
}

/** Whether a point lies in a box with so much room round it. */
export function inside({ at, n, half }: Box, [x, z]: Pt, room = 0): boolean {
	const [dx, dz] = [x - at[0], z - at[1]];
	return (
		Math.abs(dz * n[0] - dx * n[1]) < half[0] + room &&
		Math.abs(dx * n[0] + dz * n[1]) < half[1] + room
	);
}

/** Puts every shed to a wall, beside the back doors; those that find none are left out. */
export function settled(
	list: ArrayLike<number>,
	trees: ArrayLike<number>,
	town: Town,
	doors: readonly Pt[],
	blocked: (x: number, z: number, r: number) => boolean
): Int32Array {
	const near = new Bins<Body>();
	for (const body of town.bodies) {
		const [xs, zs] = [0, 1].map((k) => body.rings[0]!.map((p) => p[k]!)) as [number[], number[]];
		near.put(body, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
	}
	const stems = new Bins<Pt>();
	for (let i = 0; i < trees.length; i += 2) {
		const at: Pt = [trees[i]! / 100, trees[i + 1]! / 100];
		stems.put(at, ...at);
	}
	const steps = new Bins<Pt>();
	for (const at of doors) steps.put(at, ...at);
	const stand = new Bins<Shed>();
	const out: number[] = [];
	const fits = (s: Shed) => {
		const front = s.kind === GARAGE ? BEFORE.garage : BEFORE.shed;
		for (const p of over(s, front, 0.06)) if (town.who(...p)) return false;
		for (const p of over(s)) if (blocked(...p, 0.3)) return false;
		if (stems.near(...s.at, 6).some((t) => inside(s, t, TREE))) return false;
		if (steps.near(...s.at, 6).some((t) => inside(s, t, DOOR))) return false;
		return !stand
			.near(...s.at, 14)
			.some(
				(o) =>
					[...over(s, front, APART)].some((p) => inside(o, p)) ||
					[...over(o, o.kind === GARAGE ? BEFORE.garage : BEFORE.shed)].some((p) => inside(s, p))
			);
	};
	for (let i = 0; i < list.length; i += WORDS) {
		const n = (k: number) => list[i + k]! / 100;
		const from: Pt = [n(0), n(1)];
		const half: Pt = [n(4) / 2, n(5) / 2];
		const own = { half, high: n(6), kind: list[i + 7]! };
		const tries = wallsBy(town, near.near(...from, SEEKS), from).flatMap((w) => {
			const room = w.long / 2 - half[0] - 0.15;
			if (room < 0) return [];
			const u = (from[0] - w.a[0]) * w.t[0] + (from[1] - w.a[1]) * w.t[1];
			const deep = half[1] + GAP;
			return ASIDE.map((by) => {
				const on = Math.min(Math.max(u + by, w.long / 2 - room), w.long / 2 + room);
				const at: Pt = [w.a[0] + w.t[0] * on + w.n[0] * deep, w.a[1] + w.t[1] * on + w.n[1] * deep];
				const far = Math.hypot(at[0] - from[0], at[1] - from[1]);
				return { shed: { ...own, at, n: w.n }, cost: far + (w.blind ? 0 : WINDOWS) };
			});
		});
		tries.sort((a, b) => a.cost - b.cost);
		const found = tries.find(({ cost, shed }) => cost < SEEKS + WINDOWS && fits(shed))?.shed;
		if (!found) continue;
		stand.put(found, ...found.at);
		const [x, z] = found.at;
		// Its own z axis, on which the doors lie, is the way out of the wall.
		const turn = Math.atan2(-found.n[0], found.n[1]);
		out.push(...[x, z, town.height(x, z)].map((v) => Math.round(v * 100)), Math.round(turn * 1000));
		out.push(list[i + 4]!, list[i + 5]!, list[i + 6]!, own.kind);
	}
	return new Int32Array(out);
}
