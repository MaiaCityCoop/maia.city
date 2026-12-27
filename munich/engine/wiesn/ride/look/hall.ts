// The hall of the bumper cars: a steel floor under a net that brings the current, lamps in rows,
// and round cars in rubber rings that two sit in.
import { Color } from 'three';
import { Clay } from '../../look/clay';
import { garland, lampBand } from '../../look/dress';
import { hoarding, type RideKit, rideSign } from '../../rides/kit';
import { bumperAt, CAR_SEAT, CARS, HALL, WHEEL } from '../cars';
import type { Riding } from '../kinds';
import { TAU } from '../pace';
import { railing, steps } from './parts';

const { w: W, d: D, floor: Y } = HALL;
function hallOf(): Clay {
	const c = new Clay();
	c.of(0xb8b0a0, 'planks').box([0, Y / 2 - 0.02, 0], [W * 2 + 2, Y, D * 2 + 2]);
	c.of(0x6f7276, 'metal').box([0, Y - 0.01, 0], [W * 2 - 1.2, 0.04, D * 2 - 1.2]);
	// Plates of steel, joined by dark seams.
	for (let x = -W + 1.6; x < W - 1; x += 2)
		c.of(0x55585c, 'metal').box([x, Y + 0.012, 0], [0.02, 0.004, D * 2 - 1.2]);
	for (const s of [-1, 1]) {
		c.of(0x1d1d20).box([0, Y + 0.12, s * (D - 0.5)], [W * 2 - 1, 0.24, 0.2]);
		c.box([s * (W - 0.5), Y + 0.12, 0], [0.2, 0.24, D * 2 - 1]);
		c.of(0xc9c4b6, 'metal').box([0, Y + 0.13, s * (D - 0.61)], [W * 2 - 1.2, 0.1, 0.03]);
	}
	c.of(0xd9d6cc, 'metal').box([0, 5.2, 0], [W * 2 + 2, 0.25, D * 2 + 2]);
	// The net the poles run on.
	c.of(0x8a8c90, 'metal');
	for (let x = -W; x <= W; x += 1.5) c.box([x, 4.72, 0], [0.02, 0.02, D * 2]);
	for (let z = -D; z <= D; z += 1.5) c.box([0, 4.72, z], [W * 2, 0.02, 0.02]);
	for (let x = -W; x <= W; x += W / 2)
		for (const z of [-D, D]) {
			c.of(0xf0ead8, 'metal').box([x, 2.8, z], [0.28, 4.7, 0.28]);
			c.of(0xff6ad0, 'glow').box([x, 2.9, z - Math.sign(z) * 0.16], [0.08, 3, 0.03]);
		}
	for (let z = -D + 2; z < D; z += 3) {
		c.of(0xff6ad0, 'glow').box([0, 5.03, z], [W * 2 - 2, 0.05, 0.12]);
		c.of(0x5ab8ff, 'glow').box([0, 5.03, z + 1.5], [W * 2 - 2, 0.05, 0.12]);
	}
	c.of(0x8c2a5a, 'ornament').pane(
		[-W - 1, Y, -D - 0.9],
		[W + 1, Y, -D - 0.9],
		[W + 1, 5.1, -D - 0.9],
		[-W - 1, 5.1, -D - 0.9],
		[0, 0],
		[40.3, 5.2]
	);
	const front: [number, number][] = [
		[-W - 1, 5.1],
		[W + 1, 5.1],
		[W + 1, 6.1],
		[W * 0.4, 6.4],
		[0, 8.4],
		[-W * 0.4, 6.4],
		[-W - 1, 6.1]
	];
	c.of(0x8c2a5a).plate(front, D + 1.1, 0.25);
	lampBand(c, front.slice(2), D + 1.15, 0xf0c542, 0xffc46a);
	lampBand(
		c,
		[
			[-W - 1, 5.2],
			[W + 1, 5.2]
		],
		D + 1.15,
		0xf0c542
	);
	rideSign(c, 'Selbstfahrer', [0, 6.5, D + 1.4], 9, 0x5a1a3c, 0xf0c542);
	steps(c, [-W, W], [D + 2.4, D + 1], [0, Y]);
	for (const s of [-1, 1])
		railing(
			c,
			[
				[s * (W + 0.9), Y, D + 0.8],
				[s * (W + 0.9), Y, -D - 0.7]
			],
			0xf0ead8
		);
	return garland(c, [-W, 5], [W, 5], D + 1.2, 14, 0.4, 0.12);
}
/** The outline of a car seen from above: long in the middle, round at both ends. */
const outline = (k: number, y: number, n = 20): [number, number, number][] =>
	Array.from({ length: n + 1 }, (_, i) => {
		const a = (i / n) * TAU;
		const [x, z] = [Math.cos(a), Math.sin(a)];
		const round = (Math.abs(x) ** 3.2 + Math.abs(z) ** 3.2) ** (-1 / 3.2);
		return [(CARS.wide / 2) * k * x * round, y, (CARS.long / 2) * k * z * round];
	});
function bumper(fine: boolean): Clay {
	const c = new Clay();
	const n = fine ? 28 : 12;
	c.of(0x1b1b1e, 'paint').tube(outline(0.93, 0.2, n), 0.085, fine ? 8 : 4);
	const skirt = [outline(0.9, 0.27, n), outline(0.86, 0.5, n), outline(0.76, 0.58, n)];
	for (let k = 1; k < skirt.length; k++)
		for (let i = 0; i < n; i++) {
			const [a, b] = [skirt[k - 1]!, skirt[k]!];
			// Low at the sides, where one climbs in.
			const dip = (p: readonly [number, number, number]): [number, number, number] => [
				p[0],
				p[1] - (k > 0 && Math.abs(p[2] + 0.12) < 0.4 && p[1] > 0.4 ? 0.16 : 0),
				p[2]
			];
			c.of(0xffffff, 'metal', true).leaf(dip(a[i + 1]!), dip(a[i]!), dip(b[i]!), dip(b[i + 1]!));
		}
	c.of(0x2a2a2e, 'metal').box([0, 0.06, 0], [0.95, 0.06, 1.55]);
	// The hood with two lamps and a number plate of nothing.
	c.of(0xffffff, 'metal', true).box([0, 0.5, 0.68], [0.8, 0.16, 0.34]);
	for (const s of [-1, 1]) c.of(0xffe6b8, 'glow').box([s * 0.27, 0.47, 0.88], [0.14, 0.1, 0.04]);
	c.of(0xd9d4c6, 'metal').box([0, 0.6, 0.68], [0.06, 0.03, 0.34]);
	const { up, back } = CAR_SEAT;
	c.of(0x23232a, 'paint').box([0, up - 0.07, back + 0.02], [0.98, 0.13, 0.44]);
	c.box([0, up + 0.26, back - 0.25], [0.98, 0.56, 0.1]);
	c.of(0xffffff, 'metal', true).box([0, up + 0.27, back - 0.34], [1.02, 0.62, 0.07]);
	c.of(0xc9c4b6, 'metal').tube(
		[
			[0, 0.5, -0.78],
			[0, 4.55, -0.9]
		],
		0.02,
		6
	);
	c.box([0, 4.6, -0.9], [0.06, 0.06, 0.3]);
	if (!fine) return c;
	// The dash, a wheel before the driver, a rail before the guest.
	c.of(0x23232a).box([0, 0.5, 0.45], [0.92, 0.09, 0.16]);
	c.of(0xc9c4b6, 'metal').box([0, 0.55, 0.45], [0.9, 0.012, 0.13]);
	const [x, y, z] = [CAR_SEAT.side, up + WHEEL.up, back + WHEEL.ahead];
	const [high, deep] = [Math.sin(WHEEL.lean), Math.cos(WHEEL.lean)];
	const ring = Array.from({ length: 33 }, (_, i): [number, number, number] => {
		const a = (i / 32) * TAU;
		const s = Math.sin(a) * WHEEL.r;
		// Its upper rim is the one farther from the eyes.
		return [x + Math.cos(a) * WHEEL.r, y + s * high, z + s * deep];
	});
	c.of(0x151518).tube(ring, 0.015, 8);
	const hub: [number, number, number] = [x, y - 0.03 * deep, z + 0.03 * high];
	for (const k of [0, 16, 24]) c.of(0xc9c4b6, 'metal').tube([ring[k]!, hub], 0.011, 5);
	c.of(0x23232a).turned(
		[x, y - 0.05, z + 0.02],
		[
			[0.045, 0],
			[0.05, 0.04],
			[0.001, 0.055]
		],
		10
	);
	c.of(0xc9c4b6, 'metal').tube([hub, [x, 0.5, back + WHEEL.ahead + 0.24]], 0.022, 6);
	return c.of(0xc9c4b6, 'metal').tube(
		[
			[-0.47, 0.54, 0.12],
			[-0.45, 0.6, 0.12],
			[-0.05, 0.6, 0.12],
			[-0.03, 0.54, 0.12]
		],
		0.018,
		8
	);
}
export function cars({ yard, still, move }: RideKit, _: Riding): void {
	const c = hallOf();
	hoarding(c, [20.6, 14.6], 0x5a1a3c, 0xf0c542, 41.2);
	still(c);
	const one = yard.kind({ shape: bumper(true), until: 40 }, { shape: bumper(false), until: 170 });
	const hues = [0xb8322a, 0x2c5f94, 0xe0a92c, 0x2f7a4a, 0xa8306e, 0x1f8a94];
	for (let k = 0; k < CARS.outer + CARS.inner; k++) move(one, bumperAt(k), new Color(hues[k % 6]));
}
