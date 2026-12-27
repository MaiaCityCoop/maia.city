// The old wooden carousel beside the beer garden: a round pavilion open between its posts, painted
// panels under a shingle roof, and on the turning floor horses, deer and a sledge in two rows.
import { Group, type Material, Mesh } from 'three';
import type { HeightAt } from '../../../city/height';
import { Mould, type V3 } from '../../lake/seehaus/mould';
import { built, lamplit, painted } from '../../lake/seehaus/skins';
import { chance } from '../../people/random';
import type { Frame } from '../../part';
import { CAROUSEL } from '../site';

const SIDES = 12;
const GILT: V3 = [0.62, 0.45, 0.16];
const [WALL, OVER, EAVES, TOP, FLOOR] = [6.3, 7.5, 3.5, 6.9, 0.42] as const;
const point = (r: number, y: number, k: number): V3 => {
	const a = (k / SIDES) * Math.PI * 2;
	return [Math.cos(a) * r, y, Math.sin(a) * r];
};

function roof(m: Mould): void {
	const rows = 26;
	const at = (i: number, k: number): V3 => {
		const t = i / rows;
		return point(OVER * (1 - t) + 0.5 * t, EAVES + (TOP - EAVES) * t ** 0.85, k);
	};
	const lift = ([x, y, z]: V3): V3 => [x, y + 0.04, z];
	for (let k = 0; k < SIDES; k++)
		for (let i = 0; i < rows; i++) {
			// Shingles: every course lies over the one below it.
			const tone = 0.82 + ((i * 5 + k * 3) % 7) * 0.05;
			m.shift = [((i * 7 + k) % 9) * 0.31, i * 0.57];
			m.tint = [tone, tone, tone];
			m.quad(
				...([lift(at(i, k + 1)), lift(at(i, k)), at(i + 1, k), at(i + 1, k + 1)] as const),
				[1, 1, 0.7, 0.7]
			);
			m.tint = [0.5, 0.5, 0.5];
			m.quad(at(i, k + 1), at(i, k), lift(at(i, k)), lift(at(i, k + 1)));
		}
	m.tint = [0.6, 0.45, 0.2];
	m.turned(
		[0, TOP - 0.05, 0],
		[
			[0.52, 0],
			[0.3, 0.25],
			[0.36, 0.5],
			[0.1, 0.75],
			[0.02, 1.2]
		],
		10
	);
}

/** Posts, the boards above them with their pictures, the underside of the roof, two steps. */
function pavilion(wood: Mould, paint: Mould): void {
	const hues: V3[] = [
		[0.36, 0.09, 0.06],
		[0.07, 0.17, 0.2],
		[0.5, 0.36, 0.1],
		[0.1, 0.2, 0.09]
	];
	for (let k = 0; k < SIDES; k++) {
		const [x, , z] = point(WALL, 0, k);
		wood.tint = [0.74, 0.64, 0.54];
		wood.box([x, EAVES / 2, z], [0.22, EAVES + 0.2, 0.22], -(k / SIDES) * Math.PI * 2);
		wood.tint = [0.45, 0.36, 0.28];
		wood.quad(
			...([point(OVER, EAVES - 0.02, k), point(OVER, EAVES - 0.02, k + 1)] as const),
			...([point(1, EAVES + 0.9, k + 1), point(1, EAVES + 0.9, k)] as const)
		);
		wood.quad(
			...([point(OVER, EAVES - 0.2, k + 1), point(OVER, EAVES - 0.2, k)] as const),
			...([point(OVER, EAVES + 0.02, k), point(OVER, EAVES + 0.02, k + 1)] as const)
		);
		const panel = (r: number, y0: number, y1: number, a: number, b: number, tint: V3) => {
			paint.tint = tint;
			paint.quad(
				point(r, y0, k + b),
				point(r, y0, k + a),
				point(r, y1, k + a),
				point(r, y1, k + b)
			);
		};
		panel(WALL + 0.12, EAVES - 0.75, EAVES + 0.05, 0.03, 0.97, [0.62, 0.52, 0.34]);
		// Corners of a flat side stand further out than its middle, so the picture lies before it.
		panel(WALL + 0.14, EAVES - 0.68, EAVES - 0.02, 0.1, 0.9, hues[k % 4]!);
		// An oval with a gilt frame in the middle, a gilt diamond on either side of it.
		const oval = (r: number, at: number, w: number, h: number, n: number, tint: V3) => {
			paint.tint = tint;
			const spot = (i: number): V3 => {
				const a = (i / n) * Math.PI * 2;
				return point(r, EAVES - 0.35 + Math.sin(a) * h, k + at - Math.cos(a) * w);
			};
			const middle = point(r, EAVES - 0.35, k + at);
			for (let i = 0; i < n; i++) paint.tri(middle, spot(i), spot(i + 1));
		};
		oval(WALL + 0.155, 0.5, 0.17, 0.29, 18, GILT);
		oval(WALL + 0.165, 0.5, 0.15, 0.25, 18, [0.32, 0.4, 0.42]);
		oval(WALL + 0.17, 0.5 + 0.02 * ((k % 3) - 1), 0.1, 0.12, 9, [0.1, 0.15, 0.07]);
		for (const at of [0.24, 0.76]) oval(WALL + 0.16, at, 0.045, 0.2, 4, GILT);
	}
	wood.tint = [0.62, 0.55, 0.48];
	for (const [r, y] of [
		[WALL + 0.45, 0.16],
		[WALL + 0.1, 0.32]
	] as const)
		wood.turned(
			[0, -0.2, 0],
			[
				[r, 0],
				[r, y + 0.2],
				[0.01, y + 0.2]
			],
			24,
			true
		);
}

/** A carved beast on its pole, looking along -z. */
function beast(m: Mould, at: V3, turn: number, kind: number, seed: number): void {
	const [c, s] = [Math.cos(turn), Math.sin(turn)];
	const p = (x: number, y: number, z: number): V3 => [
		at[0] + x * c - z * s,
		at[1] + y,
		at[2] + x * s + z * c
	];
	const coats: V3[] = [
		[0.62, 0.58, 0.5],
		[0.05, 0.04, 0.04],
		[0.32, 0.15, 0.06],
		[0.45, 0.4, 0.36]
	];
	m.tint = coats[Math.floor(chance(seed, 1) * 4)]!;
	m.tube(
		[p(0, 0.98, 0.52), p(0, 1.02, 0.4), p(0, 0.99, 0), p(0, 1.02, -0.36), p(0, 1.05, -0.5)],
		[0.05, 0.19, 0.185, 0.2, 0.08],
		9
	);
	// An arched neck, its chin drawn in, the head hanging from it.
	m.tube(
		[p(0, 0.98, -0.3), p(0, 1.18, -0.5), p(0, 1.38, -0.6), p(0, 1.5, -0.68)],
		[0.2, 0.17, 0.125, 0.09],
		9
	);
	m.tube(
		[p(0, 1.53, -0.62), p(0, 1.49, -0.72), p(0, 1.36, -0.8), p(0, 1.2, -0.86)],
		[0.07, 0.105, 0.085, 0.055],
		9
	);
	for (const x of [-1, 1])
		m.tube([p(0.05 * x, 1.56, -0.64), p(0.065 * x, 1.66, -0.65)], [0.03, 0.006], 5);
	const lift = [0.12, -0.1, 0.18, -0.16];
	for (const [n, [x, z]] of (
		[
			[-0.1, -0.34],
			[0.1, -0.34],
			[-0.1, 0.36],
			[0.1, 0.36]
		] as const
	).entries()) {
		const out = lift[n]!;
		m.tube(
			[p(x, 0.92, z), p(x, 0.6, z - out - 0.05), p(x, 0.27, z - out * 0.4 + 0.08)],
			[0.075, 0.045, 0.03],
			6
		);
	}
	if (kind === 1)
		for (const x of [-1, 1]) {
			m.tube(
				[p(0.03 * x, 1.58, -0.58), p(0.14 * x, 1.84, -0.5), p(0.24 * x, 2.02, -0.6)],
				0.014,
				4
			);
			m.tube([p(0.14 * x, 1.84, -0.5), p(0.1 * x, 2, -0.66)], 0.011, 4);
		}
	else {
		m.tint = [0.12, 0.08, 0.05];
		m.tube([p(0, 1.05, 0.52), p(0, 0.95, 0.68), p(0, 0.6, 0.72)], [0.05, 0.06, 0.015], 6);
		m.tube([p(0, 1.6, -0.62), p(0, 1.44, -0.48), p(0, 1.2, -0.32)], [0.035, 0.055, 0.03], 6);
	}
	m.tint = [0.42, 0.05, 0.04];
	m.tube([p(0, 1.05, 0.2), p(0, 1.07, 0), p(0, 1.06, -0.2)], [0.15, 0.17, 0.15], 9);
	m.tint = [0.6, 0.45, 0.15];
	m.tube([p(0, 0, -0.06), p(0, EAVES - FLOOR + 0.3, -0.06)], 0.02, 6);
}

function round(): Mould {
	const m = new Mould();
	m.tint = [0.2, 0.14, 0.09];
	m.turned(
		[0, 0, 0],
		[
			[5.3, -0.12],
			[5.3, 0],
			[0.9, 0]
		],
		32,
		true
	);
	// The works in the middle hide behind painted boards, red and cream in turn.
	for (let k = 0; k < SIDES; k++) {
		const board = (low: number, high: number, r: number, tint: V3) => {
			m.tint = tint;
			m.quad(point(r, low, k + 1), point(r, low, k), point(r, high, k), point(r, high, k + 1));
		};
		board(0, 0.9, 1, [0.2, 0.05, 0.04]);
		board(0.9, 1, 1.05, GILT);
		board(1, 2.9, 0.95, k % 2 ? [0.55, 0.49, 0.37] : [0.33, 0.07, 0.05]);
		board(2.9, 3.05, 1, GILT);
	}
	for (const [r, n] of [
		[3.1, 8],
		[4.5, 12]
	] as const)
		for (let k = 0; k < n; k++) {
			const a = (k / n) * Math.PI * 2;
			beast(m, [Math.cos(a) * r, 0, Math.sin(a) * r], a + Math.PI, k % 4 === 2 ? 1 : 0, n * 32 + k);
		}
	return m;
}

export class Carousel {
	readonly object = new Group();
	private readonly turning: Mesh;
	private readonly meshes: Mesh[];

	constructor(height: HeightAt) {
		const [tiles, wood, paint, lamp] = [new Mould(), new Mould(), new Mould(), new Mould()];
		roof(tiles);
		pavilion(wood, paint);
		for (let k = 0; k < SIDES; k++) {
			const [x, y, z] = point(WALL - 0.5, EAVES - 0.1, k + 0.5);
			lamp.turned(
				[x, y, z],
				[
					[0.001, -0.07],
					[0.07, 0],
					[0.001, 0.07]
				],
				8
			);
		}
		const mesh = (m: Mould, skin: Material) => {
			const it = new Mesh(m.geometry(), skin);
			it.castShadow = it.receiveShadow = true;
			return it;
		};
		const lacquer = painted(0xffffff, 0.5);
		this.turning = mesh(round(), lacquer);
		this.turning.position.y = FLOOR;
		this.meshes = [
			mesh(tiles, built('oak', 0x8a8076, 0.95)),
			mesh(wood, built('oak', 0x9a7a58)),
			mesh(paint, lacquer),
			mesh(lamp, lamplit(9)),
			this.turning
		];
		this.object.position.set(CAROUSEL.x, height(CAROUSEL.x, CAROUSEL.z) + 0.03, CAROUSEL.z);
		this.object.add(...this.meshes);
	}

	/** One round in half a minute, from ten in the morning until six, never in the rain. */
	update({ time, air }: Frame): void {
		const runs = air.hour > 10 && air.hour < 18.2 && air.rain < 0.2 && air.season !== 'winter';
		if (runs) this.turning.rotation.y = -(time * Math.PI * 2) / 30;
	}

	dispose(): void {
		for (const mesh of this.meshes) mesh.geometry.dispose();
	}
}
