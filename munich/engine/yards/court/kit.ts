// The small things of a yard: bicycles, bins, benches, a carpet frame. Each stands on the floor
// with its middle at the origin, its back to -z and its front to +z, and is made once.
import { Matrix4, Vector3, Quaternion } from 'three';
import type { V3 } from '../../lake/seehaus/mould';
import { Heap, SKIN } from './heap';

const UP = new Vector3(0, 1, 0);
const AXIS = new Vector3(0, 0, 1);
/** Where a copy goes: turned about the upright, and leaning over to its side. */
export function put(x: number, y: number, z: number, turn = 0, lean = 0, size = 1): Matrix4 {
	const q = new Quaternion().setFromAxisAngle(UP, turn);
	if (lean) q.multiply(new Quaternion().setFromAxisAngle(AXIS, lean));
	return new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(size, size, size));
}

const kept = new Map<string, Heap>();
/** The same shape again without making it twice. */
export function once(name: string, make: (h: Heap) => void): Heap {
	let h = kept.get(name);
	if (!h) {
		h = new Heap();
		make(h);
		kept.set(name, h);
	}
	return h;
}

export const hoop = () =>
	once('hoop', (h) => {
		h.of(SKIN.steel, 0x9a9d9f).tube(
			[
				[0, 0, -0.36],
				[0, 0.7, -0.36],
				[0, 0.78, -0.28],
				[0, 0.78, 0.28],
				[0, 0.7, 0.36],
				[0, 0, 0.36]
			],
			0.024,
			7
		);
	});

/** The city's bins: grey for the rest, blue for paper, brown for what rots. */
export const BINS = [0x3a3d3e, 0x1d4a86, 0x5a3b25] as const;
export const bin = (n: number): Heap =>
	once(`bin${n % 3}`, (h) => {
		const [w, d, high] = n % 3 === 1 ? [0.58, 0.72, 1.06] : [0.48, 0.55, 0.95];
		h.of([-1, 0.5, 0, 0], BINS[n % 3]!);
		const ring = (y: number, k: number): V3[] => [
			[(-w / 2) * k, y, (d / 2) * k],
			[(w / 2) * k, y, (d / 2) * k],
			[(w / 2) * k, y, (-d / 2) * k],
			[(-w / 2) * k, y, (-d / 2) * k]
		];
		const skin = (a: V3[], b: V3[], low = 1) => {
			for (let i = 0; i < 4; i++) {
				const j = (i + 1) % 4;
				h.quad(a[i]!, a[j]!, b[j]!, b[i]!, [low, low, 1, 1]);
			}
		};
		skin(ring(0.07, 0.8), ring(high - 0.12, 0.97), 0.6);
		skin(ring(high - 0.12, 1.04), ring(high - 0.07, 1.04));
		skin(ring(high - 0.07, 1.05), ring(high - 0.01, 1.0));
		const lid = ring(high - 0.01, 1.0);
		h.quad(lid[0]!, lid[1]!, lid[2]!, lid[3]!);
		h.tube(
			[
				[-w * 0.4, high - 0.04, -d / 2 - 0.07],
				[w * 0.4, high - 0.04, -d / 2 - 0.07]
			],
			0.016,
			6
		);
		for (const x of [-w * 0.4, w * 0.4]) h.box([x, high - 0.05, -d / 2 - 0.03], [0.03, 0.05, 0.09]);
		h.of(SKIN.rubber, 0x151617);
		for (const x of [-w / 2 + 0.03, w / 2 - 0.03])
			h.tube(
				[
					[x - 0.022, 0.1, -d * 0.36],
					[x + 0.022, 0.1, -d * 0.36]
				],
				0.1,
				10
			);
		h.of(SKIN.matt, 0xd9d6c8).box([0, high * 0.66, d / 2 - 0.022], [0.13, 0.09, 0.012]);
	});

/** A bench of three thick boards on two iron feet. */
export const bench = () =>
	once('bench', (h) => {
		h.of(SKIN.wood, 0x8b7355);
		for (let i = 0; i < 3; i++) h.slab([0, 0.45, -0.1 + i * 0.13], 1.7, 0.04, 0.115, 0.01);
		for (let i = 0; i < 2; i++) h.box([0, 0.66 + i * 0.15, -0.21 - i * 0.03], [1.7, 0.11, 0.03]);
		h.of(SKIN.paint, 0x2b2d2c);
		for (const x of [-0.66, 0.66]) {
			h.tube(
				[
					[x, 0, 0.17],
					[x, 0.42, 0.15],
					[x, 0.42, -0.17],
					[x, 0.9, -0.27]
				],
				0.02,
				6
			);
			h.tube(
				[
					[x, 0, -0.24],
					[x, 0.42, -0.17]
				],
				0.02,
				6
			);
		}
	});

/** A folding chair of the beer garden: slats on a flat iron frame. */
export const chair = (n: number): Heap =>
	once(`chair${n % 3}`, (h) => {
		h.of(SKIN.wood, [0xa87f4d, 0x3f6147, 0xb5b1a4][n % 3]!);
		for (let i = 0; i < 6; i++) h.box([0, 0.45, -0.17 + i * 0.068], [0.4, 0.018, 0.05]);
		for (let i = 0; i < 2; i++) h.box([0, 0.72 + i * 0.1, -0.24 - i * 0.02], [0.4, 0.06, 0.016]);
		h.of(SKIN.paint, 0x303331);
		for (const x of [-0.19, 0.19]) {
			h.tube(
				[
					[x, 0, 0.22],
					[x, 0.44, -0.12],
					[x, 0.86, -0.26]
				],
				0.011,
				5
			);
			h.tube(
				[
					[x, 0, -0.24],
					[x, 0.44, 0.17]
				],
				0.011,
				5
			);
		}
		h.tube(
			[
				[-0.19, 0.14, 0.12],
				[0.19, 0.14, 0.12]
			],
			0.008,
			4
		);
	});

/** A round café table or a square one, with a cup and a small jar; `bare` without them. */
export const table = (n: number, bare = false): Heap =>
	once(`table${n % 2}${bare}`, (h) => {
		h.of(SKIN.wood, 0x9d7a4e);
		if (n % 2) h.slab([0, 0.73, 0], 0.72, 0.028, 0.72, 0.05);
		else h.slab([0, 0.73, 0], 0.68, 0.028, 0.68, 0.339);
		h.of(SKIN.paint, 0x2a2d2c);
		h.turned(
			[0, 0, 0],
			[
				[0.2, 0],
				[0.19, 0.03],
				[0.03, 0.06],
				[0.022, 0.7],
				[0.1, 0.715]
			],
			10
		);
		if (bare) return;
		h.of(SKIN.glaze, 0xe9e7df);
		h.turned(
			[0.17, 0.744, 0.09],
			[
				[0.001, 0],
				[0.07, 0.006],
				[0.072, 0.012],
				[0.03, 0.012],
				[0.032, 0.05],
				[0.04, 0.065],
				[0.001, 0.06]
			],
			9
		);
		h.of(SKIN.glaze, 0x9fb0a6).turned(
			[-0.08, 0.744, -0.1],
			[
				[0.03, 0],
				[0.034, 0.08],
				[0.02, 0.1]
			],
			8
		);
	});

/** A candle in a glass, for the evening. */
export const candle = () =>
	once('candle', (h) => {
		h.of(SKIN.bulb, 0xffb060).turned(
			[0, 0.76, 0],
			[
				[0.03, 0],
				[0.034, 0.05],
				[0.001, 0.055]
			],
			8
		);
	});

/** The frame carpets were beaten on: every old yard has one, children turn on it. */
export const carpetBar = () =>
	once('carpet', (h) => {
		h.of(SKIN.steel, 0x6f6a60);
		for (const x of [-0.95, 0.95])
			h.tube(
				[
					[x, -0.1, 0],
					[x, 1.62, 0]
				],
				0.028,
				7
			);
		h.tube(
			[
				[-0.95, 1.62, 0],
				[0.95, 1.62, 0]
			],
			0.028,
			7
		);
		h.tube(
			[
				[-0.95, 1.0, 0],
				[0.95, 1.0, 0]
			],
			0.02,
			6
		);
	});

/** A terracotta pot; its plant comes from leaves.ts. */
export const pot = (n: number): Heap =>
	once(`pot${n % 3}`, (h) => {
		const r = 0.2 + (n % 3) * 0.05;
		h.of(SKIN.matt, [0xa5603f, 0x8d5236, 0x5d605c][n % 3]!);
		h.turned(
			[0, 0, 0],
			[
				[r * 0.72, 0],
				[r * 0.96, r * 1.7],
				[r * 1.08, r * 1.7],
				[r * 1.08, r * 1.95],
				[r * 0.95, r * 1.95],
				[r * 0.92, r * 1.75],
				[0.001, r * 1.75]
			],
			14,
			true
		);
	});

/** A child's slide with its ladder, along z. */
export const slide = () =>
	once('slide', (h) => {
		h.of(SKIN.paint, 0xb8322a);
		for (const x of [-0.22, 0.22]) {
			h.tube(
				[
					[x, 0, -1.25],
					[x, 1.5, -0.85],
					[x, 2.0, -0.72]
				],
				0.02,
				6
			);
			h.tube(
				[
					[x, 0, -0.35],
					[x, 1.35, -0.7]
				],
				0.018,
				6
			);
			h.tube(
				[
					[x, 1.5, -0.8],
					[x, 0.42, 0.95],
					[x, 0.36, 1.35]
				],
				0.024,
				6
			);
		}
		for (let i = 1; i < 6; i++)
			h.tube(
				[
					[-0.22, i * 0.25, -1.25 + i * 0.066],
					[0.22, i * 0.25, -1.25 + i * 0.066]
				],
				0.014,
				5
			);
		h.of(SKIN.steel, 0xb9bdbf);
		const line: [number, number][] = [
			[1.4, -0.95],
			[1.38, -0.7],
			[0.36, 0.92],
			[0.27, 1.15],
			[0.27, 1.42]
		];
		for (let i = 1; i < line.length; i++) {
			const [[y0, z0], [y1, z1]] = [line[i - 1]!, line[i]!];
			h.quad([-0.21, y1, z1], [0.21, y1, z1], [0.21, y0, z0], [-0.21, y0, z0]);
			h.quad(
				[0.21, y1 - 0.01, z1],
				[-0.21, y1 - 0.01, z1],
				[-0.21, y0 - 0.01, z0],
				[0.21, y0 - 0.01, z0]
			);
		}
	});

/** Sand between four thick boards, with a bucket, a spade and two cakes of sand. */
export const sandpit = () =>
	once('sandpit', (h) => {
		const w = 2.3;
		h.of(SKIN.sand, 0xcdb98e).quad(
			[-w / 2, 0.13, w / 2],
			[w / 2, 0.13, w / 2],
			[w / 2, 0.13, -w / 2],
			[-w / 2, 0.13, -w / 2]
		);
		h.turned(
			[0.3, 0.12, 0.2],
			[
				[0.5, 0],
				[0.3, 0.1],
				[0.1, 0.17],
				[0.001, 0.18]
			],
			12
		);
		for (const [x, z] of [
			[-0.5, -0.4],
			[-0.75, -0.3]
		] as const)
			h.turned(
				[x, 0.13, z],
				[
					[0.075, 0],
					[0.06, 0.1],
					[0.001, 0.1]
				],
				10,
				true
			);
		h.of(SKIN.wood, 0x9c8361);
		for (const [x, z, turn] of [
			[0, w / 2, 0],
			[0, -w / 2, 0],
			[w / 2, 0, 1],
			[-w / 2, 0, 1]
		] as const)
			h.box([x, 0.13, z], turn ? [0.16, 0.26, w + 0.16] : [w + 0.16, 0.26, 0.16]);
		h.of(SKIN.paint, 0xc4312a).turned(
			[-0.35, 0.13, 0.5],
			[
				[0.07, 0],
				[0.1, 0.17],
				[0.09, 0.17],
				[0.065, 0.02],
				[0.001, 0.02]
			],
			10
		);
		h.of(SKIN.paint, 0x2660a4).tube(
			[
				[0.7, 0.15, -0.5],
				[0.4, 0.17, -0.6]
			],
			0.014,
			5
		);
		h.box([0.33, 0.165, -0.62], [0.13, 0.012, 0.1], 0.3);
	});
