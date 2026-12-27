// The instruments, each built round the hands of whoever plays it (poses.ts) and worn like a piece
// of clothing: they hang on the chest and go along with it. Metres over the ground, -z is ahead.
import { B } from '../../../../people/motion/bones';
import { PAINT } from '../../../../people/models/paint';
import { Shape, type V3 } from '../../../../people/models/shape';

const CHEST = [B.chest, 0, 0] as const;
const HEAD = [B.head, 0, 0] as const;
const BRASS = PAINT.accent;
/** A bell opens slowly, then all at once. */
function bell(s: Shape, from: V3, to: V3, thin: number, wide: number, sides: number): void {
	const n = 7;
	const path = Array.from({ length: n + 1 }, (_, i): V3 => {
		const t = i / n;
		return [0, 1, 2].map((k) => from[k]! + (to[k]! - from[k]!) * t) as unknown as V3;
	});
	s.tube(
		path,
		path.map((_, i) => thin + (wide - thin) * (i / n) ** 4),
		sides,
		false
	);
}

const MAKE: Record<string, (s: Shape) => void> = {
	trumpet(s) {
		s.with(BRASS, CHEST).tube(
			[
				[0, 1.58, -0.135],
				[0, 1.575, -0.42]
			],
			0.0062,
			6
		);
		s.tube(
			[
				[0, 1.575, -0.42],
				[0, 1.545, -0.45],
				[0, 1.515, -0.42],
				[0, 1.515, -0.27]
			],
			0.0062,
			6
		);
		s.tube(
			[
				[0, 1.515, -0.27],
				[0.0, 1.545, -0.24],
				[0, 1.56, -0.27]
			],
			0.0062,
			6
		);
		bell(s, [0, 1.56, -0.27], [0, 1.553, -0.62], 0.007, 0.062, 14);
		for (const k of [0, 1, 2])
			s.tube(
				[
					[0, 1.485, -0.315 - k * 0.022],
					[0, 1.6, -0.315 - k * 0.022]
				],
				0.0095,
				7
			);
	},
	trombone(s) {
		s.with(BRASS, CHEST).tube(
			[
				[0.02, 1.565, -0.135],
				[0.02, 1.4, -0.85]
			],
			0.0065,
			6
		);
		s.tube(
			[
				[0.02, 1.4, -0.85],
				[0.02, 1.33, -0.87],
				[0.02, 1.33, -0.8]
			],
			0.0065,
			6
		);
		s.tube(
			[
				[0.02, 1.33, -0.8],
				[0.02, 1.47, -0.2],
				[-0.05, 1.56, 0.12]
			],
			0.0065,
			6
		);
		bell(s, [-0.09, 1.62, 0.1], [-0.12, 1.52, -0.5], 0.009, 0.105, 16);
		s.tube(
			[
				[-0.05, 1.56, 0.12],
				[-0.08, 1.61, 0.17],
				[-0.09, 1.62, 0.1]
			],
			0.008,
			6
		);
	},
	clarinet(s) {
		s.with(PAINT.black, CHEST).tube(
			[
				[0, 1.57, -0.12],
				[0, 1.02, -0.4]
			],
			[0.009, 0.013],
			8
		);
		bell(s, [0, 1.02, -0.4], [0, 0.95, -0.436], 0.014, 0.032, 10);
		for (let k = 0; k < 9; k++) {
			const y = 1.5 - k * 0.05;
			s.with(PAINT.steel, CHEST).box([0, y + 0.006, -0.17 - k * 0.0255], [0.012, 0.012, 0.012]);
		}
	},
	tuba(s) {
		const bow = Array.from({ length: 17 }, (_, i): V3 => {
			const a = (i / 16) * Math.PI * 2;
			return [-0.03 + Math.sin(a) * 0.17, 1.1 + Math.cos(a) * 0.27, -0.27];
		});
		s.with(BRASS, CHEST).tube(
			bow,
			bow.map((_, i) => 0.022 + 0.0018 * i),
			9,
			false
		);
		bell(s, [-0.2, 1.05, -0.27], [-0.26, 1.88, -0.25], 0.05, 0.2, 20);
		s.tube(
			[
				[0.0, 1.58, -0.13],
				[0.06, 1.55, -0.24],
				[0.12, 1.4, -0.27]
			],
			0.0075,
			6
		);
		for (const k of [0, 1, 2, 3])
			s.tube(
				[
					[0.03 + k * 0.03, 1.08, -0.31],
					[0.03 + k * 0.03, 1.27, -0.31]
				],
				0.013,
				7
			);
	},
	accordion(s) {
		s.with(PAINT.top, CHEST).box([0.15, 1.17, -0.24], [0.07, 0.38, 0.19]);
		s.box([-0.2, 1.17, -0.24], [0.07, 0.36, 0.19]);
		for (let k = 0; k < 11; k++)
			s.with(k % 2 ? PAINT.black : PAINT.top, CHEST).box(
				[-0.15 + k * 0.0265, 1.17, -0.24],
				[0.027, k % 2 ? 0.31 : 0.34, k % 2 ? 0.15 : 0.175]
			);
		s.with(PAINT.white, CHEST).box([0.205, 1.17, -0.3], [0.045, 0.37, 0.035]);
		for (let k = 0; k < 10; k++)
			s.with(PAINT.black, CHEST).box([0.215, 1.01 + k * 0.035, -0.32], [0.03, 0.013, 0.02]);
	},
	guitar(s) {
		s.with(PAINT.bottom, CHEST);
		const body = [
			[0.09, 0.15],
			[0.0, 0.112],
			[-0.085, 0.122]
		] as const;
		for (const [x, r] of body) s.join(disc(r), [x + 0.06, 1.08 + (0.1 - x) * 0.18, -0.22]);
		s.with(PAINT.black, CHEST).tube(
			[
				[0, 1.1, -0.262],
				[-0.56, 1.25, -0.27]
			],
			0.019,
			6
		);
	},
	drums(s) {
		// Stands on the floor before him: the big one with its cymbal, two small ones.
		const still = [B.prop, 0, 0] as const;
		const drum = (x: number, z: number, r: number, y: number, high: number) => {
			s.with(PAINT.top, still).turned(
				[x, y, z],
				[
					[r, 0],
					[r, high]
				],
				18
			);
			s.with(PAINT.white, still).turned(
				[x, y + high, z],
				[
					[r, 0],
					[0.001, 0.004]
				],
				18
			);
			for (const at of [0, high - 0.02])
				s.with(PAINT.steel, still).turned(
					[x, y + at, z],
					[
						[r + 0.008, 0],
						[r + 0.008, 0.02]
					],
					18
				);
		};
		drum(-0.02, -0.42, 0.18, 0.72, 0.16);
		drum(-0.38, -0.55, 0.16, 0.7, 0.22);
		drum(0.36, -0.5, 0.2, 0.3, 0.42);
		drum(0, -0.75, 0.29, 0.03, 0.42);
		for (const x of [-0.55, 0.5]) {
			s.with(BRASS, still).turned(
				[x, 1.18, -0.62],
				[
					[0.21, 0],
					[0.03, 0.02],
					[0.001, 0.03]
				],
				20
			);
			s.with(PAINT.steel, still).tube(
				[
					[x, 0, -0.62],
					[x, 1.19, -0.62]
				],
				0.009,
				5
			);
		}
		for (const [bone, x] of [
			[B.handR, 0.182],
			[B.handL, -0.182]
		] as const)
			s.with(PAINT.white, [bone, 0, 0]).tube(
				[
					[x, 0.8, 0.03],
					[x * 0.9, 0.76, -0.33]
				],
				0.007,
				5
			);
	},
	conduct(s) {
		s.with(PAINT.white, [B.handR, 0, 0]).tube(
			[
				[0.18, 0.8, -0.02],
				[0.17, 0.74, -0.36]
			],
			[0.005, 0.002],
			5
		);
	},
	singer(s) {
		s.with(PAINT.black, HEAD).tube(
			[
				[0.012, 1.42, -0.2],
				[0.004, 1.545, -0.165]
			],
			[0.012, 0.016],
			8
		);
		s.with(PAINT.steel, HEAD).turned(
			[0.002, 1.55, -0.16],
			[
				[0.02, 0],
				[0.026, 0.02],
				[0.018, 0.044],
				[0.001, 0.05]
			],
			10
		);
	}
};
/** A flat round box standing upright, as deep as a guitar. */
function disc(r: number): Shape {
	const s = new Shape();
	s.with(PAINT.bottom, CHEST);
	const ring = (z: number, k: number): V3[] =>
		Array.from({ length: 18 }, (_, i): V3 => {
			const a = -(i / 18) * Math.PI * 2;
			return [Math.cos(a) * r * k, Math.sin(a) * r * k, z];
		});
	return s.loft([
		{ points: ring(0.045, 0.01) },
		{ points: ring(0.045, 1) },
		{ points: ring(-0.045, 1) },
		{ points: ring(-0.045, 0.01) }
	]);
}
export const INSTRUMENTS = Object.keys(MAKE);
export function instrument(name: string): Shape {
	const s = new Shape();
	MAKE[name]!(s);
	return s;
}
