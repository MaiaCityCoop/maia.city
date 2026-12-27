// What rolls into a yard: bicycles, a cargo bike, motor scooters. Each stands along z, its front to
// -z, with its middle at the origin, and is made once.
import type { V3 } from '../../lake/seehaus/mould';
import { type Heap, SKIN } from './heap';
import { once, put } from './kit';

const FRAMES = [0x1d3a5c, 0x7a1f1c, 0x26302b, 0xb9bcb8, 0x2f6b52, 0xc79a2e, 0x111214, 0x6d8fa8];

function wheel(h: Heap, z: number, r: number): void {
	const ring = (k: number, by: number): V3 => {
		const a = (k / 18) * Math.PI * 2;
		return [0, r + 0.015 + Math.sin(a) * by, z + Math.cos(a) * by];
	};
	const round = (by: number) => Array.from({ length: 19 }, (_, k) => ring(k, by));
	h.of(SKIN.rubber, 0x17181a).tube(round(r), 0.019, 5);
	h.of(SKIN.steel, 0xa9acae).tube(round(r - 0.03), 0.009, 4);
	for (let k = 0; k < 9; k++) {
		const a = (k / 9) * Math.PI;
		const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
		h.tube(
			[
				[0, r + 0.015 + s, z + c],
				[0, r + 0.015 - s, z - c]
			],
			0.0018,
			3
		);
	}
}

/** Handlebar, saddle, carrier, pedals and lamps. */
function gear(h: Heap, [f, b]: readonly [number, number], neck: V3, seat: V3): void {
	h.of(SKIN.steel, 0xb8bbbd);
	const top = neck[1] + 0.2;
	h.tube([neck, [0, top, neck[2] + 0.03]], 0.012, 6);
	h.tube(
		[
			[-0.28, top, f + 0.42],
			[-0.24, top + 0.03, f + 0.26],
			[0, top, f + 0.2],
			[0.24, top + 0.03, f + 0.26],
			[0.28, top, f + 0.42]
		],
		0.011,
		6
	);
	h.tube([seat, [0, seat[1] + 0.14, seat[2] + 0.03]], 0.013, 6);
	h.box([0, 0.72, b], [0.12, 0.012, 0.34]);
	h.tube(
		[
			[0, 0.3, 0.06],
			[-0.14, 0.02, 0.2]
		],
		0.008,
		4
	);
	h.of(SKIN.rubber, 0x1b1a19);
	h.slab([0, seat[1] + 0.17, seat[2] + 0.06], 0.15, 0.05, 0.25, 0.06, 0.015);
	for (const x of [-0.28, 0.28])
		h.tube(
			[
				[x, top, f + 0.42],
				[x, top - 0.01, f + 0.53]
			],
			0.016,
			6
		);
	h.box([0.09, 0.2, 0.06], [0.08, 0.02, 0.05]).box([-0.09, 0.4, 0.06], [0.08, 0.02, 0.05]);
	h.of(SKIN.glaze, 0xd9dcdc).turned(
		[0, top - 0.17, f + 0.1],
		[
			[0.001, 0],
			[0.04, 0.02],
			[0.035, 0.07],
			[0.001, 0.09]
		],
		8
	);
	h.of(SKIN.paint, 0x8c1410).box([0, 0.69, b + 0.18], [0.06, 0.04, 0.02]);
}

/** The front wheel's two blades. */
function fork(h: Heap, neck: V3, f: number, r: number): void {
	for (const x of [-0.05, 0.05])
		h.tube(
			[
				[0, neck[1] - 0.05, neck[2]],
				[x, r + 0.06, f],
				[x, r + 0.015, f]
			],
			0.011,
			5
		);
}

/** A city bicycle along z, with mudguards, lamp, stand and now and then a basket; `rear` is all
 * of it but the front wheel. */
export const bicycle = (n: number, rear = false): Heap =>
	once(`bike${n % 8}${rear}`, (h) => {
		const small = n % 8 === 5;
		const r = small ? 0.24 : 0.335;
		const [f, b] = [small ? -0.42 : -0.56, small ? 0.38 : 0.5];
		if (!rear) wheel(h, f, r);
		wheel(h, b, r);
		const [crank, neck]: V3[] = [
			[0, 0.3, 0.06],
			[0, small ? 0.6 : 0.8, f + 0.19]
		];
		const low = n % 3 === 1;
		const seat: V3 = [0, small ? 0.52 : 0.72, 0.22];
		h.of(SKIN.paint, FRAMES[n % 8]!);
		h.tube([crank!, seat], 0.016, 6).tube([crank!, neck!], 0.019, 6);
		h.tube(low ? [[0, 0.46, 0.14], neck!] : [seat, neck!], 0.016, 6);
		for (const x of [-0.05, 0.05])
			h.tube([crank!, [x, r + 0.015, b]], 0.009, 5).tube([seat, [x, r + 0.015, b]], 0.008, 5);
		if (!rear) fork(h, neck!, f, r);
		const guard = (z: number, from: number, to: number) =>
			h.tube(
				Array.from({ length: 9 }, (_, k): V3 => {
					const a = from + ((to - from) * k) / 8;
					return [0, r + 0.015 + Math.sin(a) * (r + 0.035), z + Math.cos(a) * (r + 0.035)];
				}),
				0.02,
				4
			);
		h.of(SKIN.paint, n % 2 ? 0x17181a : 0xb4b7b6);
		if (!rear) guard(f, 0.7, 2.6);
		guard(b, 0.15, 2.4);
		gear(h, [f, b], neck!, seat);
		if (n % 3 || rear) return;
		// A basket on the carrier.
		h.of(SKIN.wood, 0x8a6a45);
		h.box([0, 0.75, b], [0.3, 0.012, 0.34]);
		for (let y = 0; y < 4; y++) {
			const [wide, long, up] = [0.32 + y * 0.018, 0.36 + y * 0.018, 0.775 + y * 0.052];
			for (const x of [-1, 1]) h.box([(x * wide) / 2, up, b], [0.012, 0.042, long]);
			for (const z of [-1, 1]) h.box([0, up, b + (z * long) / 2], [wide, 0.042, 0.012]);
		}
	});

/** A motor scooter along z. */
export const scooter = (n: number): Heap =>
	once(`scooter${n % 3}`, (h) => {
		for (const z of [-0.6, 0.55]) {
			const ring = (by: number, x = 0) =>
				Array.from({ length: 15 }, (_, k): V3 => {
					const a = (k / 14) * Math.PI * 2;
					return [x, 0.22 + Math.sin(a) * by, z + Math.cos(a) * by];
				});
			h.of(SKIN.rubber, 0x141516).tube(ring(0.165), 0.052, 7);
			for (const x of [-0.02, 0.02]) {
				const rim = ring(0.12, x);
				h.of(SKIN.steel, 0xa2a5a7);
				for (let k = 0; k < 14; k++) {
					const [p, q] = [rim[k]!, rim[k + 1]!];
					h.tri(...((x > 0 ? [[x, 0.22, z], q, p] : [[x, 0.22, z], p, q]) as [V3, V3, V3]));
				}
			}
		}
		h.of([-1, 0.25, 0, 0], [0x9fb8ac, 0x7c1b1e, 0xe2ddcf][n % 3]!);
		h.slab([0, 0.29, -0.06], 0.3, 0.07, 0.62, 0.06, 0.02);
		h.slab([0, 0.52, 0.45], 0.34, 0.36, 0.8, 0.13, 0.05);
		h.tube(
			[
				[0, 0.3, -0.36],
				[0, 0.6, -0.45],
				[0, 0.92, -0.4]
			],
			[0.12, 0.16, 0.07],
			8
		);
		h.slab([0, 0.42, -0.6], 0.16, 0.06, 0.4, 0.06, 0.02);
		h.of(SKIN.rubber, 0x1c1815).slab([0, 0.75, 0.4], 0.28, 0.1, 0.68, 0.1, 0.03);
		h.of(SKIN.steel, 0xb5b8ba);
		h.tube(
			[
				[-0.32, 0.97, -0.28],
				[-0.1, 1.0, -0.38],
				[0.1, 1.0, -0.38],
				[0.32, 0.97, -0.28]
			],
			0.014,
			6
		);
		for (const x of [-1, 1]) {
			h.tube(
				[
					[x * 0.2, 1.0, -0.38],
					[x * 0.3, 1.2, -0.36]
				],
				0.006,
				4
			);
			h.turned(
				[x * 0.31, 1.17, -0.36],
				[
					[0.001, 0],
					[0.05, 0.03],
					[0.05, 0.05],
					[0.001, 0.07]
				],
				8
			);
		}
		h.of(SKIN.glaze, 0xdfe3e2).tube(
			[
				[0, 0.86, -0.5],
				[0, 0.86, -0.42]
			],
			0.075,
			10
		);
		h.of(SKIN.matt, 0xd8d6cc).box([0, 0.42, 0.88], [0.2, 0.16, 0.01]);
	});

/** A cargo bicycle with a wooden box before the rider. */
export const cargo = () =>
	once('cargo', (h) => {
		h.join(bicycle(6, true), put(0, 0, 0.5));
		h.of(SKIN.wood, 0xb08a58);
		for (const x of [-0.3, 0.3]) h.box([x, 0.5, -0.75], [0.02, 0.44, 0.9]);
		for (const z of [-1.19, -0.31]) h.box([0, 0.5, z], [0.6, 0.44, 0.02]);
		h.box([0, 0.29, -0.75], [0.6, 0.02, 0.9]);
		h.of(SKIN.steel, 0x2a2c2d).tube(
			[
				[0, 0.74, 0.12],
				[0, 0.3, -0.2],
				[0, 0.24, -0.8],
				[0, 0.27, -1.24],
				[0, 0.62, -1.34]
			],
			0.024,
			6
		);
		fork(h, [0, 0.66, -1.34], -1.45, 0.24);
		wheel(h, -1.45, 0.24);
		h.of(SKIN.matt, 0x5f3a2c).box([0, 0.66, -0.7], [0.5, 0.09, 0.6]);
	});
