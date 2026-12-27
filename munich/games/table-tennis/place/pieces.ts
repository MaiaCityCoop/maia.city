// The tables and benches piece by piece, as parks all over Germany have them: a slab of polished
// concrete on two feet with an iron edge, a net of punched steel that no weather and no football
// takes away, and seats of brown planks. The pieces are the ones games are made of.
import { MATERIALS, type Material, type PieceName, PIECES } from '../../../modules/door/contract';
import { BENCH, TABLE } from './plan';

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
const [IRON, STEEL, LINE] = [0x4c4f4d, 0x8f9493, 0xc9c8bf];
const [CONCRETE, FOOT] = [0x8b918a, 0x9c988d];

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

/** One table; its zero is the ground under its middle, and the slab lies level. */
export function table(): Bit[] {
	const { long, wide, high, net } = TABLE;
	const [slab, edge] = [0.07, 0.014];
	const y = high - slab / 2;
	const out: Bit[] = [
		box([long - 0.02, slab, wide - 0.02], [0, y, 0], 'granite', CONCRETE, { round: 0.004 })
	];
	for (const s of [-1, 1]) {
		const [x, z] = [s * (long / 2 - edge / 2), s * (wide / 2 - edge / 2)];
		out.push(box([long, slab - 0.012, edge], [0, y - 0.004, z], 'paint', IRON, { round: 0.004 }));
		out.push(box([edge, slab - 0.012, wide], [x, y - 0.004, 0], 'paint', IRON, { round: 0.004 }));
		// Lines of paint, thin where most balls have come down.
		out.push(box([long - 0.06, 0.004, 0.018], [0, high, z - s * 0.022], 'chalk', LINE));
		out.push(box([0.018, 0.004, wide - 0.06], [x - s * 0.022, high, 0], 'chalk', LINE));
		out.push(box([long / 2 - 0.05, 0.003, 0.006], [(s * long) / 4, high, 0], 'chalk', LINE));
		// The feet: a plate of rough concrete each, broad at the ground.
		out.push(box([0.13, 0.62, 1.02], [s * 0.82, 0.4, 0], 'plaster', FOOT, { round: 0.02 }));
		out.push(box([0.3, 0.4, 1.16], [s * 0.82, -0.09, 0], 'plaster', FOOT, { round: 0.03 }));
		out.push(box([0.42, 0.05, 1.24], [s * 0.82, high - slab - 0.024, 0], 'plaster', FOOT));
	}
	const half = wide / 2;
	const frame = [0, high, -half, 0, high + net, -half, 0, high + net, half, 0, high, half];
	out.push(
		{ ...{ kind: 'tube', size: [0.016, 0, 0], list: frame }, material: 'steel', colour: STEEL },
		{
			...{ kind: 'net', size: [wide, net, 0], at: [0, high + net / 2, 0], turn: [QUARTER, 0, 0] },
			...{ material: 'steel', colour: STEEL, list: [0.026, 0.0115] }
		}
	);
	for (const z of [-0.62, 0, 0.62])
		out.push(box([0.07, 0.012, 0.09], [0, high + 0.006, z], 'steel', STEEL, { round: 0.003 }));
	return out;
}

/** What lies on a table after a night of snow: a cushion on each half, sunk at its rims. */
export function cushion(): Bit[] {
	const { long, wide, high } = TABLE;
	const half = (s: number): Bit[] => [
		box(
			[long / 2 - 0.05, 0.075, wide - 0.05],
			[s * (long / 4 + 0.005), high + 0.03, 0],
			'chalk',
			0xf1f4f8,
			{ round: 0.034 }
		),
		box(
			[long / 2 - 0.3, 0.05, wide - 0.3],
			[s * (long / 4 + 0.02), high + 0.055, 0.03 * s],
			'chalk',
			0xf4f6fa,
			{ round: 0.024 }
		)
	];
	return [...half(-1), ...half(1)];
}

/** The same on a bench: on its seat and along the upper rims of its back. */
export function cushioned(): Bit[] {
	const { long, seat } = BENCH;
	const pad = (size: V3, at: V3, round: number) => box(size, at, 'chalk', 0xf1f4f8, { round });
	return [
		pad([0.4, 0.07, long - 0.03], [-0.07, seat + 0.012, 0], 0.032),
		pad([0.07, 0.045, long - 0.04], [0.262, seat + 0.405, 0], 0.02),
		pad([0.05, 0.03, long - 0.04], [0.215, seat + 0.26, 0], 0.013)
	];
}

/** Planks of old plastic bottles on feet of concrete; it looks to -x. */
export function bench(): Bit[] {
	const { long, seat } = BENCH;
	const plank = (x: number, y: number, tip: number, colour: number): Bit =>
		box([0.115, 0.04, long], [x, y, 0], 'plastic', colour, { turn: [0, 0, tip], round: 0.008 });
	const out = [
		plank(-0.2, seat - 0.026, 0.05, 0x54443a),
		plank(-0.07, seat - 0.03, 0.03, 0x5a4a3e),
		plank(0.06, seat - 0.034, 0.03, 0x503f35),
		plank(0.2, seat + 0.19, 1.36, 0x574639),
		plank(0.235, seat + 0.34, 1.36, 0x4f4037)
	];
	for (const s of [-1, 1]) {
		const z = s * (long / 2 - 0.28);
		out.push(
			box([0.4, seat - 0.05, 0.09], [-0.07, (seat - 0.05) / 2 - 0.03, z], 'plaster', FOOT, {
				round: 0.015
			})
		);
		const iron = [0.02, seat - 0.05, z, 0.16, seat, z, 0.275, seat + 0.42, z];
		out.push({
			...{ kind: 'tube', size: [0.035, 0, 0], list: iron },
			material: 'paint',
			colour: IRON
		});
	}
	return out;
}

export const ball = (): Bit[] => [
	{ kind: 'ball', size: [0.04, 0.04, 0.04], material: 'plastic', colour: 0xe9822b }
];
