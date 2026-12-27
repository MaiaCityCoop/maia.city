// What stands on the roof of a train that runs under a wire: grey boxes, a cable, and the arm that
// takes the current. The trains in the tunnels need none of it, nobody sees them from above.
import type { BufferGeometry } from 'three';
import { Form, type P3, type Stuff } from '../../under/form';
import { CONTACT } from '../field/overhead';

const BOX: Stuff = { colour: [0.2, 0.2, 0.19], rough: 0.75 };
const RIB: Stuff = { colour: [0.12, 0.12, 0.115], rough: 0.8 };
const ARM: Stuff = { colour: [0.16, 0.05, 0.035], rough: 0.5 };
const INSULATOR: Stuff = { colour: [0.2, 0.09, 0.05], rough: 0.25 };

export function roofOf(look: 's-head' | 's-middle'): BufferGeometry {
	const f = new Form();
	const top = 3.68;
	const boxes: [number, number][] =
		look === 's-head'
			? [
					[-6.6, -4.2],
					[-3.6, 0.2],
					[1, 3.4]
				]
			: [
					[-6.4, -3.4],
					[-2.6, 0.6]
				];
	for (const [a, b] of boxes) {
		f.of(BOX).box([-0.86, top - 0.16, a], [0.86, top + 0.24, b]);
		f.of(RIB);
		for (let z = a + 0.15; z < b - 0.1; z += 0.22)
			f.box([-0.7, top + 0.24, z], [0.7, top + 0.262, z + 0.09]);
	}
	f.of(RIB).bar(
		[
			[1.02, top - 0.05, -7],
			[1.02, top - 0.05, 6.4]
		],
		0.03,
		5
	);
	if (look === 's-middle') arm(f, top);
	return f.build();
}

/** One elbow up to the wire, with two strips across that slide along it. */
function arm(f: Form, top: number): void {
	const [foot, knee, head]: [P3, P3, P3] = [
		[0, top + 0.28, 5.4],
		[0, top + 0.72, 3.7],
		[0, CONTACT - 0.05, 5.0]
	];
	f.of(INSULATOR);
	for (const x of [-0.55, 0.55])
		for (const z of [4.4, 5.6])
			f.bar(
				[
					[x, top - 0.05, z],
					[x, top + 0.24, z]
				],
				0.06,
				7
			);
	f.of(ARM);
	for (const x of [-0.55, 0.55]) f.box([x - 0.03, top + 0.22, 4.2], [x + 0.03, top + 0.28, 5.8]);
	f.box([-0.55, top + 0.22, 5.35], [0.55, top + 0.28, 5.45]);
	f.bar([foot, knee], 0.045, 6);
	f.bar([knee, head], 0.03, 6);
	for (const z of [4.82, 5.18])
		f.bar(
			[
				[-0.95, CONTACT - 0.2, z],
				[-0.72, CONTACT - 0.02, z],
				[0.72, CONTACT - 0.02, z],
				[0.95, CONTACT - 0.2, z]
			],
			0.022,
			5
		);
}
