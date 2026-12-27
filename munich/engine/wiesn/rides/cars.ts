// The hall of the bumper cars: a floor of steel under a flat roof full of lamps, and cars that
// wander about in it and never leave.
import { Color, type Matrix4 } from 'three';
import { Clay } from '../look/clay';
import { garland, lampBand } from '../look/dress';
import { type RideKit, rider, rideSign } from './kit';

const [W, D] = [19.5, 13.5];
function hallOf(): Clay {
	const c = new Clay();
	c.of(0xb8b0a0, 'planks').box([0, 0.2, 0], [W * 2 + 2, 0.5, D * 2 + 2]);
	c.of(0x6f7276, 'metal').box([0, 0.47, 0], [W * 2 - 1, 0.06, D * 2 - 1]);
	c.of(0x1d1d20)
		.box([0, 0.62, D - 0.5], [W * 2 - 1, 0.3, 0.2])
		.box([0, 0.62, -D + 0.5], [W * 2 - 1, 0.3, 0.2]);
	c.of(0xd9d6cc, 'metal').box([0, 5.1, 0], [W * 2 + 2, 0.25, D * 2 + 2]);
	for (let x = -W; x <= W; x += W / 2)
		for (const z of [-D, D]) c.of(0xf0ead8, 'metal').box([x, 2.6, z], [0.3, 5, 0.3]);
	// Rows of lamps under the ceiling.
	for (let z = -D + 2; z < D; z += 3) {
		c.of(0xff6ad0, 'glow').box([0, 4.92, z], [W * 2 - 2, 0.05, 0.14]);
		c.of(0x5ab8ff, 'glow').box([0, 4.92, z + 1.5], [W * 2 - 2, 0.05, 0.14]);
	}
	c.of(0x8c2a5a, 'ornament').pane(
		[-W - 1, 0.45, -D - 0.9],
		[W + 1, 0.45, -D - 0.9],
		[W + 1, 5, -D - 0.9],
		[-W - 1, 5, -D - 0.9],
		[0, 0],
		[40.3, 5.2]
	);
	const front: [number, number][] = [
		[-W - 1, 5],
		[W + 1, 5],
		[W + 1, 6.1],
		[W * 0.4, 6.4],
		[0, 8.4],
		[-W * 0.4, 6.4],
		[-W - 1, 6.1]
	];
	c.of(0x8c2a5a).plate(front, D + 1.1, 0.25);
	lampBand(c, [...front.slice(2)], D + 1.15, 0xf0c542, 0xffc46a);
	lampBand(
		c,
		[
			[-W - 1, 5.1],
			[W + 1, 5.1]
		],
		D + 1.15,
		0xf0c542
	);
	rideSign(c, 'Selbstfahrer', [0, 6.5, D + 1.4], 9, 0x5a1a3c, 0xf0c542);
	return garland(c, [-W, 4.9], [W, 4.9], D + 1.2, 14, 0.4, 0.12);
}
function bumper(): Clay {
	const c = new Clay();
	c.of(0x1d1d20).box([0, 0.2, 0], [1.24, 0.24, 1.9]);
	c.of(0xffffff, 'metal', true)
		.box([0, 0.46, 0.35], [1.02, 0.36, 1.1])
		.box([0, 0.62, -0.7], [1.02, 0.66, 0.3]);
	c.of(0xd9d6cc, 'metal').tube(
		[
			[0, 0.7, -0.85],
			[0, 4.3, -0.95]
		],
		0.025,
		4
	);
	rider(c, [-0.24, 0.42, -0.38], 3);
	return rider(c, [0.24, 0.42, -0.38], 8);
}
/** Slow loops of different lengths, each car on its own. */
const way = (t: number, k: number): readonly [number, number] => [
	(W - 1.7) * Math.sin(t * (0.21 + k * 0.013) + k * 2.4),
	(D - 1.7) * Math.sin(t * (0.29 + k * 0.011) + k * 1.3)
];
export function cars({ yard, still, move }: RideKit): void {
	still(hallOf());
	const one = yard.kind({ shape: bumper(), until: 160 });
	const hues = [0xb8322a, 0x2c5f94, 0xe0a92c, 0x2f7a4a, 0xa8306e, 0x1f8a94];
	for (let k = 0; k < 11; k++) {
		const at = (time: number, m: Matrix4) => {
			const [[x, z], [u, v]] = [way(time, k), way(time + 0.15, k)];
			return m.makeRotationY(Math.atan2(u - x, v - z)).setPosition(x, 0.5, z);
		};
		move(one, at, new Color(hues[k % 6]));
	}
}
