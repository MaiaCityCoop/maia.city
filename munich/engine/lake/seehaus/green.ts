// What is green around the tables and is no tree: clipped hedges along the terrace, bushes at the
// house, oleander in tubs. Every leaf is a small bent kite; dark bodies behind them fill the depth.
import { Vector3 } from 'three';
import { chance } from '../../people/random';
import { made } from '../../render/queue';
import { floorAt, SLABS } from './floor';
import { Mould, type V2, type V3 } from './mould';

/** One leaf of a hedge: a kite bent along its middle, a finger long. */
function leaf(m: Mould, at: V3, out: Vector3, size: number, seed: number): void {
	const side = new Vector3(chance(seed, 1) - 0.5, chance(seed, 2) - 0.5, chance(seed, 3) - 0.5)
		.cross(out)
		.normalize();
	const tip = new Vector3().crossVectors(side, out).applyAxisAngle(out, chance(seed, 4) * 6.28);
	const lift = out.clone().multiplyScalar(size * 0.4);
	const p = (a: number, b: number, c: number): V3 => [
		at[0] + (tip.x * a + side.x * b) * size + lift.x * c,
		at[1] + (tip.y * a + side.y * b) * size + lift.y * c,
		at[2] + (tip.z * a + side.z * b) * size + lift.z * c
	];
	m.quad(p(-0.5, 0, 0), p(0, -0.3, 0.5), p(0.55, 0, 0.2), p(0, 0.3, 0.6));
}

type Bush = { at: V3; half: V3; turn: number; round: boolean };
const TINTS: V3[] = [
	[0.06, 0.115, 0.02],
	[0.085, 0.14, 0.026],
	[0.12, 0.16, 0.032],
	[0.045, 0.09, 0.018]
];

/** Leaves over the faces of a clipped box or a ball, dark ones behind them. */
function foliage(m: Mould, bush: Bush, leaves: number, size: number, seed: number): void {
	const { at, half, turn, round } = bush;
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	const n = new Vector3();
	const [endFace, topFace, longFace] = [half[1] * half[2], half[0] * half[2], half[0] * half[1]];
	for (let i = 0; i < leaves; i++) {
		const k = seed + i;
		n.set(chance(k, 11) * 2 - 1, chance(k, 12) * 2 - 1, chance(k, 13) * 2 - 1);
		if (round) n.normalize();
		else {
			// Pushed out to one of the faces, by their size, so a clipped hedge keeps its edges.
			const luck = chance(k, 17) * (endFace + topFace + longFace);
			if (luck < endFace) n.x = Math.sign(n.x);
			else if (luck < endFace + topFace) n.y = 1;
			else n.z = Math.sign(n.z);
		}
		// New shoots stand out of the cut a finger long.
		const shoot = round ? 0 : 0.11 * chance(k, 18) ** 6;
		const inset = 0.3 * chance(k, 14) ** 2;
		const thin = Math.min(...half) * inset;
		const [lx, ly, lz] = [n.x * (half[0] - thin), n.y * (half[1] - thin), n.z * (half[2] - thin)];
		const p: V3 = [at[0] + lx * c - lz * s, at[1] + ly + shoot, at[2] + lx * s + lz * c];
		const out = new Vector3(lx / half[0] ** 2, ly / half[1] ** 2, lz / half[2] ** 2).normalize();
		out.set(out.x * c - out.z * s, out.y + 0.25, out.x * s + out.z * c).normalize();
		const [r, g, b] = TINTS[k % 4]!;
		const shade =
			(0.55 + 0.45 * (n.y * 0.5 + 0.5)) * (1 - inset * 1.6) * (0.8 + 0.5 * chance(k, 15));
		m.tint = [r * shade, g * shade, b * shade];
		leaf(m, p, out, size * (0.7 + 0.6 * chance(k, 16)), k);
	}
}

type Clay = { leaves: Mould; dark: Mould; pots: Mould };

/** Clipped hedges between the walk and the terrace: both ends, and a seed. */
export const HEDGES: readonly (readonly [V2, V2, number])[] = [
	[[1671.1, -2578.4], [1671.1, -2571.2], 1000],
	[[1671.1, -2568.6], [1671.1, -2562.4], 9000],
	[[1672.4, -2561.1], [1677.6, -2558.2], 20000],
	[[1680, -2556.9], [1681.9, -2555.8], 30000]
];
function* hedges({ leaves, dark }: Clay): Generator<void, void> {
	const y = SLABS - 0.02;
	for (const [from, to, seed] of HEDGES) {
		const [a, b]: V3[] = [
			[from[0], y, from[1]],
			[to[0], y, to[1]]
		];
		const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
		const long = Math.hypot(dx, dz);
		const at: V3 = [(a[0] + b[0]) / 2, a[1] + 0.52, (a[2] + b[2]) / 2];
		const turn = Math.atan2(dz, dx);
		foliage(
			leaves,
			{ at, half: [long / 2, 0.5, 0.36], turn, round: false },
			Math.round((long + 0.6) * 1400),
			0.072,
			seed
		);
		dark.tint = [0.05, 0.078, 0.022];
		dark.box(at, [long - 0.12, 0.88, 0.56], -turn);
		yield;
	}
}

/** Bushes that have grown up between the windows of the lake pavilion: place, radius, height. */
export const BUSHES: readonly (readonly [number, number, number, number])[] = [
	[1667.9, -2591.9, 1.05, 1.5],
	[1667.7, -2586.3, 0.95, 1.9],
	[1668, -2580.6, 1.3, 1.7],
	[1670.4, -2577.9, 0.8, 1.2],
	[1681.3, -2543.9, 0.7, 1.3],
	[1681.2, -2538.1, 0.8, 1.5]
];
function* thicket({ leaves, dark }: Clay): Generator<void, void> {
	for (const [i, [x, z, r, high]] of BUSHES.entries()) {
		const at: V3 = [x, floorAt(x, z) + high * 0.75, z];
		const half: V3 = [r, high * 0.85, r * 1.15];
		foliage(leaves, { at, half, turn: 0, round: true }, 1500, 0.13, 70000 + i * 4000);
		dark.tint = [0.045, 0.07, 0.02];
		const y1 = high * 0.8;
		dark.turned(
			[x, at[1] - y1, z],
			[
				[r * 0.3, 0],
				[r * 0.78, y1 * 0.5],
				[r * 0.84, y1],
				[r * 0.6, y1 * 1.6],
				[0.001, y1 * 1.85]
			],
			9
		);
		yield;
	}
}

/** Tubs with oleander on the slabs, white and red. */
export const TUBS: readonly V2[] = [
	[1671.4, -2569.4],
	[1671.4, -2570.4],
	[1678.3, -2557.4],
	[1679.4, -2556.8],
	[1682.7, -2551.5],
	[1688.8, -2551.6],
	[1688.7, -2578.2],
	[1681.4, -2536.4]
];
function oleanders({ leaves, pots }: Clay): void {
	TUBS.forEach(([x, z], i) => {
		const base = floorAt(x, z);
		pots.tint = [0.42, 0.2, 0.12];
		pots.turned(
			[x, base, z],
			[
				[0.2, 0],
				[0.27, 0.42],
				[0.3, 0.43],
				[0.3, 0.5],
				[0.26, 0.5],
				[0.25, 0.45],
				[0.001, 0.45]
			],
			14
		);
		pots.tube([[x, base + 0.44, z] as V3, [x + 0.03, base + 0.9, z]], 0.022, 5);
		foliage(
			leaves,
			{ at: [x, base + 1.12, z], half: [0.46, 0.55, 0.46], turn: 0, round: true },
			620,
			0.075,
			40000 + i * 1000
		);
		for (let k = 0; k < 26; k++) {
			const [a, b] = [chance(i * 50 + k, 1) * 6.28, chance(i * 50 + k, 2) * 1.6 - 0.4];
			leaves.tint = i % 2 ? [0.72, 0.2, 0.3] : [0.8, 0.77, 0.7];
			const out = new Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
			leaf(
				leaves,
				[x + out.x * 0.46, base + 1.12 + out.y * 0.55, z + out.z * 0.46],
				out,
				0.075,
				i * 50 + k
			);
		}
	});
}

export const greenery = (): Clay => made(growing());
/** The same hedge by hedge, for a garden somebody walks up to. */
export function* growing(): Generator<void, Clay> {
	const clay = { leaves: new Mould(), dark: new Mould(), pots: new Mould() };
	yield* hedges(clay);
	yield* thicket(clay);
	oleanders(clay);
	yield;
	return clay;
}
