// What stands on the roof and beside it, piece by piece: the cage of steel and nets with its lamps,
// two small goals and a basket, the terrace with its bench, what players put down, and the stairs in
// the yard. The pieces are the ones games are made of, so one drawing serves both.
import { MATERIALS, type Material, type PieceName, PIECES } from '../../../modules/door/contract';
import { BENCH, CAGE, DOOR, GOAL, ROOF, STAIRS, TERRACE } from './plan';

type V3 = readonly [number, number, number];
export type Bit = {
	kind: PieceName;
	size: V3;
	at?: V3;
	turn?: V3;
	material: Material;
	colour?: number;
	round?: number;
	list?: readonly number[];
};
const QUARTER = Math.PI / 2;
const [IRON, ZINC, WHITE, CORD] = [0x3a4043, 0x8d9497, 0xe9e8e2, 0x27352f];

/** The row of numbers in which the door writes a shape. */
export function rowOf(bits: readonly Bit[]): Float64Array {
	const flat = (b: Bit) => {
		const { at = [0, 0, 0], turn = [0, 0, 0], list = [], round = 0, colour = -1 } = b;
		const head = [PIECES.indexOf(b.kind), MATERIALS.indexOf(b.material), colour, round];
		return [...head, ...b.size, ...at, ...turn, list.length, ...list];
	};
	return Float64Array.from([0, bits.length, ...bits.flatMap(flat)]);
}

const box = (
	size: V3,
	at: V3,
	material: Material,
	colour?: number,
	more: Partial<Bit> = {}
): Bit => ({
	...{ kind: 'box', size, at, material, colour },
	...more
});
const tube = (
	thick: number,
	list: readonly number[],
	material: Material,
	colour?: number
): Bit => ({
	...{ kind: 'tube', size: [thick, 0, 0], list, material, colour }
});
/** A sheet of net from one corner to another, both at the same foot. */
function sheet(
	[x0, z0, x1, z1]: readonly [number, number, number, number],
	low: number,
	high: number,
	mesh: number,
	cord: number,
	colour: number,
	material: Material = 'rope'
): Bit {
	const long = Math.hypot(x1 - x0, z1 - z0);
	return {
		...{ kind: 'net', size: [long, high - low, 0], material, colour, list: [mesh, cord] },
		at: [(x0 + x1) / 2, (low + high) / 2, (z0 + z1) / 2],
		turn: [Math.atan2(z1 - z0, x1 - x0), 0, 0]
	};
}

function cage(): Bit[] {
	const { x, z, high, bars } = CAGE;
	const out: Bit[] = [];
	const post = (px: number, pz: number, tall = high) =>
		out.push(box([0.08, tall + 0.3, 0.08], [px, tall / 2 - 0.15, pz], 'paint', IRON));
	for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) post(s * x, -z + (i * z) / 3);
	for (const s of [-1, 1]) for (const px of [-2.4, 0, 2.4]) post(px, s * z);
	for (const px of [DOOR.from, DOOR.to]) post(px, -z);
	const rail = (y: number, thick: number) => {
		for (const s of [-1, 1]) {
			out.push(box([thick, thick, z * 2], [s * x, y, 0], 'paint', IRON));
			if (s > 0 || y > DOOR.high)
				out.push(box([x * 2, thick, thick], [0, y, s * z], 'paint', IRON));
			else out.push(box([x - DOOR.to, thick, thick], [(x + DOOR.to) / 2, y, -z], 'paint', IRON));
		}
	};
	rail(high, 0.06);
	rail(bars, 0.045);
	rail(0.06, 0.045);
	const sides = [
		[-x, -z, -x, z],
		[x, -z, x, z],
		[-x, z, x, z],
		[DOOR.to, -z, x, -z]
	] as const;
	for (const side of sides) {
		out.push(sheet(side, 0.06, bars, 0.05, 0.006, IRON, 'paint'));
		out.push(sheet(side, bars, high, 0.11, 0.0045, CORD));
	}
	out.push(sheet([DOOR.from, -z, DOOR.to, -z], DOOR.high, high, 0.11, 0.0045, CORD));
	out.push(box([DOOR.to - DOOR.from, 0.06, 0.06], [-4.05, DOOR.high, -z], 'paint', IRON));
	// The gate itself stands open to the terrace.
	const [gx, gz] = [DOOR.from, -z - 1.05];
	out.push(sheet([gx, gz, gx, -z], 0.1, DOOR.high - 0.05, 0.05, 0.006, IRON, 'paint'));
	for (const y of [0.1, 1.05, DOOR.high - 0.05])
		out.push(box([0.04, 0.04, 1.05], [gx, y, gz + 0.52], 'paint', IRON));
	out.push(box([0.04, 2, 0.04], [gx, 1.05, gz], 'paint', IRON));
	return out;
}

/** Four flat lamps on the posts of the long sides, tipped at the pitch. */
export const LAMPS: readonly V3[] = [-1, 1].flatMap((s) =>
	[-1, 1].map((e): V3 => [s * (CAGE.x + 0.02), 5.5, (e * CAGE.z * 2) / 3])
);
/** Small ones on the stairs: over which flight. */
export const STEPS_LIT = [2, 5, 8] as const;

function lamps(): Bit[] {
	return LAMPS.flatMap(([x, y, z]) => {
		const s = Math.sign(x);
		const tip: V3 = [0, 0, s * 0.5];
		return [
			box([0.07, y - CAGE.high, 0.07], [x, (y + CAGE.high) / 2, z], 'paint', IRON),
			box([0.34, 0.05, 0.42], [x - s * 0.12, y, z], 'paint', 0x24282a, { turn: tip, round: 0.01 }),
			box([0.28, 0.01, 0.36], [x - s * 0.135, y - 0.03, z], 'glass', 0xdfe4e4, { turn: tip })
		];
	});
}
/** What of the lamps shines after dark: a thing of its own, for by day it is not there. */
export function lenses(): Bit[] {
	return LAMPS.map(([x, y, z]) => {
		const s = Math.sign(x);
		const at: V3 = [x - s * 0.14, y - 0.038, z];
		return box([0.27, 0.01, 0.35], at, 'glow', 0xfff0d8, { turn: [0, 0, s * 0.5] });
	});
}

function goal(s: number): Bit[] {
	const { z, wide, high } = GOAL;
	const [front, back] = [s * z, s * (CAGE.z - 0.14)];
	const frame = [-wide, 0.02, front, -wide, high, front, wide, high, front, wide, 0.02, front];
	const net = (line: readonly [number, number, number, number]) =>
		sheet(line, 0.02, high, 0.1, 0.005, WHITE);
	return [
		tube(0.09, frame, 'paint', WHITE),
		...[-wide, wide].flatMap((x) => [
			net([x, front, x, back]),
			tube(0.04, [x, 0.03, front, x, 0.03, back, x, high, back, x, high, front], 'steel')
		]),
		net([-wide, back, wide, back]),
		{
			...{ kind: 'net', material: 'rope', colour: WHITE, list: [0.1, 0.005] },
			...{ size: [wide * 2, Math.abs(back - front), 0], at: [0, high, (front + back) / 2] },
			turn: [0, QUARTER, 0]
		} as Bit
	];
}

function basket(): Bit[] {
	const [z, y] = [CAGE.z - 0.42, 3.05];
	const out: Bit[] = [
		box([1.2, 0.9, 0.03], [0, y + 0.3, z], 'plastic', 0xf0efea, { round: 0.008 }),
		box([0.62, 0.03, 0.012], [0, y + 0.52, z - 0.02], 'paint', 0xb5442c),
		box([0.62, 0.03, 0.012], [0, y + 0.1, z - 0.02], 'paint', 0xb5442c),
		...[-0.31, 0.31].map((x) =>
			box([0.03, 0.45, 0.012], [x, y + 0.31, z - 0.02], 'paint', 0xb5442c)
		),
		box([0.1, 0.1, 0.4], [0, y + 0.3, z + 0.2], 'paint', IRON),
		{
			...{ kind: 'ring', size: [0.47, 0.02, 0.47], at: [0, y, z - 0.27], material: 'paint' },
			colour: 0xc2532c
		}
	];
	for (let i = 0; i < 10; i++) {
		const a = (i / 10) * Math.PI * 2;
		const [b, c] = [a + 0.31, a - 0.31];
		const p = (t: number, r: number, h: number) => [
			Math.cos(t) * r,
			y - h,
			z - 0.27 + Math.sin(t) * r
		];
		out.push(
			tube(0.006, [...p(a, 0.225, 0), ...p(b, 0.16, 0.22), ...p(a, 0.13, 0.42)], 'rope', WHITE)
		);
		out.push(
			tube(0.006, [...p(a, 0.225, 0), ...p(c, 0.16, 0.22), ...p(a, 0.13, 0.42)], 'rope', WHITE)
		);
	}
	return out;
}

/** A jacket thrown over the lower bars. */
function jacket(x: number, z: number, yaw: number, colour: number, hood = false): Bit[] {
	const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
	const put = (u: number, y: number, w: number): V3 => [x + u * c - w * s, y, z + u * s + w * c];
	const cloth = (size: V3, at: V3, roll = 0): Bit =>
		box(size, at, 'cloth', colour, { turn: [yaw, 0, roll], round: 0.03 });
	return [
		cloth([0.5, 0.52, 0.06], put(0, 0.88, 0.06), 0.03),
		cloth([0.46, 0.3, 0.06], put(0.01, 0.98, -0.07), -0.05),
		cloth([0.13, 0.56, 0.07], put(-0.27, 0.83, 0.07), -0.16),
		cloth([0.13, 0.5, 0.07], put(0.29, 0.85, 0.08), 0.22),
		...(hood ? [cloth([0.26, 0.2, 0.12], put(0, 1.14, -0.02), 0.1)] : [])
	];
}

function terrace(): Bit[] {
	const { left, right, back, rail } = TERRACE;
	const { x, z, long, deep, high } = BENCH;
	const out: Bit[] = [];
	const bars = (x0: number, z0: number, x1: number, z1: number) => {
		out.push(sheet([x0, z0, x1, z1], 0.08, rail - 0.03, 0.06, 0.006, IRON, 'paint'));
		out.push(tube(0.045, [x0, rail, z0, x1, rail, z1], 'paint', IRON));
		const n = Math.max(Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5), 1);
		for (let i = 0; i <= n; i++)
			out.push(
				box(
					[0.04, rail, 0.04],
					[x0 + ((x1 - x0) * i) / n, rail / 2, z0 + ((z1 - z0) * i) / n],
					'paint',
					IRON
				)
			);
	};
	bars(left + 0.06, back + 0.06, left + 0.06, ROOF.back - 0.1);
	bars(left + 0.06, back + 0.06, STAIRS.x, back + 0.06);
	bars(STAIRS.x + STAIRS.landing, back + 0.06, right - 0.06, back + 0.06);
	bars(right - 0.06, back + 0.06, right - 0.06, ROOF.back - 0.1);
	for (const i of [-1, 0, 1])
		out.push(box([long, 0.035, 0.11], [x, high, z + i * 0.14], 'oak', 0x9a7a55, { round: 0.006 }));
	for (const s of [-1, 1])
		out.push(
			box([0.05, high - 0.02, deep], [x + s * (long / 2 - 0.25), high / 2, z], 'paint', IRON)
		);
	for (const [bx, colour] of [
		[0.62, 0x4d86a8],
		[0.72, 0xb9c4c6],
		[1.96, 0x6f9a63]
	] as const)
		out.push({
			...{ kind: 'cylinder', size: [0.068, 0.23, 0.068], round: 0.02, material: 'plastic', colour },
			at: [bx, high + 0.13, z + 0.06]
		});
	out.push(...jacket(1.35, z - 0.02, 0.2, 0x5a6650).map((b) => lower(b)));
	for (const [bx, bz, colour] of [
		[3.1, -7.02, 0xe4ddcf],
		[3.34, -7.05, 0xd8a21c],
		[3.2, -7.25, 0xc9cfd2]
	] as const)
		out.push({
			...{ kind: 'ball', size: [0.22, 0.22, 0.22], material: 'leather', colour },
			at: [bx, 0.11, bz]
		});
	return out;
}
/** The jacket on the bench lies there in a heap. */
const lower = (b: Bit): Bit => {
	const [x, y, z] = b.at!;
	return { ...b, at: [x, BENCH.high + 0.05 + (y - 0.8) * 0.18, z], turn: [b.turn![0], QUARTER, 0] };
};

function edges(): Bit[] {
	const { x, front, back } = ROOF;
	const { left, right } = TERRACE;
	const [low, mid] = [0.46, -0.24];
	return [
		box([x * 2, low, 0.05], [0, mid, front], 'zinc', ZINC),
		box([0.05, low, front - TERRACE.back], [-x, mid, (front + TERRACE.back) / 2], 'zinc', ZINC),
		box([0.05, low, front - back], [x, mid, (front + back) / 2], 'zinc', ZINC),
		box([0.05, low, back - TERRACE.back], [right, mid, (back + TERRACE.back) / 2], 'zinc', ZINC),
		box([right - left, low, 0.05], [(left + right) / 2, mid, TERRACE.back], 'zinc', ZINC),
		box([right - x, low, 0.05], [(right + x) / 2, mid, back], 'zinc', ZINC),
		...[-1, 1].map((s) =>
			box([0.24, 0.03, front - back], [s * (x - 0.1), 0, (front + back) / 2], 'zinc', ZINC)
		),
		box([x * 2, 0.03, 0.26], [0, 0, front - 0.12], 'zinc', ZINC),
		box([x * 2, 0.03, 0.2], [0, 0, back], 'zinc', ZINC)
	];
}

/** The stairs as steel: `rise` metres from the yard up to the roof. */
export function stairs(rise: number): Bit[] {
	const { x, z, long, wide, landing, flights, treads } = STAIRS;
	const [each, half, run] = [rise / flights, wide / 2, long - landing * 2];
	const out: Bit[] = [];
	const steep = Math.atan2(each, run);
	const slope = Math.hypot(each, run);
	for (let k = 0; k < flights; k++) {
		const back = k % 2 === 1;
		const low = -rise + k * each;
		const mid = z + (back ? half * 1.5 : half * 0.5);
		for (let i = 1; i < treads; i++) {
			const t = (i - 0.5) / treads + 0.5 / treads;
			const px = x + landing + (back ? 1 - t : t) * run;
			out.push(
				box([0.27, 0.035, half - 0.12], [px, low + t * each - 0.02, mid], 'steel', 0x90969a)
			);
		}
		for (const side of [-1, 1]) {
			const pz = mid + side * (half / 2 - 0.05);
			const tilt: V3 = [0, 0, back ? steep : -steep];
			const at: V3 = [x + long / 2, low + each / 2 - 0.06, pz];
			out.push(box([slope, 0.2, 0.012], at, 'paint', IRON, { turn: tilt }));
			out.push(box([slope, 0.04, 0.04], [at[0], at[1] + 1.02, pz], 'paint', IRON, { turn: tilt }));
		}
		// The landing this flight ends on.
		const end = back ? x + landing / 2 : x + long - landing / 2;
		out.push(
			box([landing, 0.05, wide - 0.06], [end, low + each - 0.025, z + half], 'steel', 0x90969a)
		);
	}
	for (const px of [x + 0.04, x + landing, x + long - landing, x + long - 0.04])
		for (const pz of [z + 0.04, z + wide - 0.04])
			out.push(box([0.09, rise + 1.1, 0.09], [px, (1.1 - rise) / 2, pz], 'paint', IRON));
	const skin = (line: readonly [number, number, number, number], low: number) =>
		out.push(sheet(line, low, 1.1, 0.07, 0.006, IRON, 'paint'));
	skin([x, z, x + long, z], -rise + 0.05);
	skin([x + long, z, x + long, z + wide], -rise + 0.05);
	skin([x, z, x, z + wide], -rise + 2.25);
	// The gate at the foot stands open, day and evening.
	out.push(sheet([x, z - 1.1, x, z], -rise + 0.08, -rise + 2.1, 0.05, 0.007, IRON, 'paint'));
	for (const y of [0.08, 1.05, 2.1])
		out.push(box([0.045, 0.045, 1.1], [x, y - rise, z - 0.55], 'paint', IRON));
	return out;
}

export const bits = (rise: number): Bit[] => [
	...edges(),
	...cage(),
	...lamps(),
	...goal(1),
	...goal(-1),
	...basket(),
	...terrace(),
	...jacket(-CAGE.x, -3.1, QUARTER, 0x2f4058, true),
	...jacket(-CAGE.x, -2.2, QUARTER, 0x8c2f2a),
	...jacket(CAGE.x, 1.2, -QUARTER, 0x3f4a3c),
	...jacket(2.9, -CAGE.z, 0, 0x6d7276, true),
	...stairs(rise)
];
