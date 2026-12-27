// What fills the space between a train's floor and the rails by daylight: solid wheels, the frames
// they turn in, brakes, and a row of closed boxes. In the tunnels nobody looks under a train, so
// the carriage itself (engine/under/trains) only hints at them.
import type { BufferGeometry } from 'three';
import { Form, type P3, type Stuff } from '../../under/form';
import { MAKES } from '../../under/trains/makes';

const DUST: Stuff = { colour: [0.1, 0.078, 0.06], rough: 0.85 };
const FRAME: Stuff = { colour: [0.07, 0.06, 0.052], rough: 0.7 };
const STEEL: Stuff = { colour: [0.26, 0.24, 0.215], rough: 0.4, metal: 1 };
const BOXES: Stuff[] = [
	{ colour: [0.13, 0.125, 0.115], rough: 0.65 },
	{ colour: [0.075, 0.07, 0.066], rough: 0.75 },
	{ colour: [0.17, 0.155, 0.135], rough: 0.7 }
];
/** Half the wheels' height, half the way between the two of an axle, and between two axles. */
export const WHEEL = { r: 0.425, x: 0.7535, axle: 1.05 } as const;

/** Where the middles of the two bogies are, the same as in the carriage. */
export function bogies(look: 's-head' | 's-middle'): [number, number] {
	const { long, cab } = MAKES[look];
	return cab ? [-long / 2 + 3.4, long / 2 - 4] : [-6.2, 6.2];
}

/** A flat round face square to the axle. */
function disc(f: Form, x: number, y: number, z: number, r: number, way: number): void {
	const rim = (i: number): P3 => {
		const a = (i / 16) * Math.PI * 2 * way;
		return [x, y + Math.sin(a) * r, z - Math.cos(a) * r];
	};
	for (let i = 0; i < 16; i++) f.tri([x, y, z], rim(i), rim(i + 1));
}

function bogie(f: Form, z: number): void {
	for (const s of [-1, 1]) {
		for (const w of [z - WHEEL.axle, z + WHEEL.axle]) {
			// The tread is bright, the web of the wheel brown.
			f.of(STEEL);
			for (const [x, way] of [
				[WHEEL.x + 0.066, s],
				[WHEEL.x - 0.066, -s]
			] as const)
				disc(f, s * x, WHEEL.r, w, WHEEL.r, way);
			f.of(DUST);
			disc(f, s * (WHEEL.x + 0.07), WHEEL.r, w, WHEEL.r - 0.055, s);
			// The box its axle turns in, with a spring over it.
			f.of(FRAME).box(
				[Math.min(s * 0.9, s * 1.16), 0.27, w - 0.19],
				[Math.max(s * 0.9, s * 1.16), 0.58, w + 0.19]
			);
			f.of(DUST).bar(
				[
					[s * 1.17, WHEEL.r, w],
					[s * 1.22, WHEEL.r, w]
				],
				0.12,
				10
			);
			disc(f, s * 1.22, WHEEL.r, w, 0.12, s);
		}
		// The side of the frame dips between the wheels; under it hangs the brake that grips the rail.
		f.of(FRAME).box(
			[Math.min(s * 0.92, s * 1.12), 0.36, z - 0.88],
			[Math.max(s * 0.92, s * 1.12), 0.64, z + 0.88]
		);
		f.of(DUST).box(
			[Math.min(s * 0.68, s * 0.84), 0.05, z - 0.5],
			[Math.max(s * 0.68, s * 0.84), 0.19, z + 0.5]
		);
	}
	f.of(FRAME).box([-0.68, 0.2, z - 0.35], [0.68, 0.5, z + 0.35]);
}

/** The boxes hang from one bogie to the other, each a little deeper or shorter than the next. */
export function underOf(look: 's-head' | 's-middle'): BufferGeometry {
	const f = new Form();
	const [back, front] = bogies(look);
	bogie(f, back);
	bogie(f, front);
	const [from, to] = [back + 1.75, front - 1.75];
	const deep = [0.17, 0.24, 0.15, 0.2, 0.27, 0.16];
	const share = [0, 0.19, 0.33, 0.56, 0.7, 0.86, 1];
	for (let i = 0; i + 1 < share.length; i++) {
		const [a, b] = [share[i]!, share[i + 1]!].map((u) => from + (to - from) * u) as [
			number,
			number
		];
		f.of(BOXES[i % 3]!).box([-1.3, deep[i]!, a + 0.05], [1.3, 0.56, b - 0.05]);
		// Lids with a handle's shadow between them.
		f.of(FRAME);
		for (const s of [-1, 1])
			f.box(
				[Math.min(s * 1.3, s * 1.312), deep[i]! + 0.05, (a + b) / 2 - 0.015],
				[Math.max(s * 1.3, s * 1.312), 0.4, (a + b) / 2 + 0.015]
			);
	}
	return f.build();
}
