// The drop tower with its ring of seats, whose bows come down over one's shoulders.
import { Matrix4 } from 'three';
import { Clay, type V3 } from '../../look/clay';
import { ribbon } from '../../look/dress';
import { type RideKit, rideSign } from '../../rides/kit';
import { CHAIR, chairAt, DROP, dropHeight, facing, lifted, TOWER } from '../drop';
import type { Riding } from '../kinds';
import { TAU } from '../pace';
import { lampRing, railing, ringOf, shell, steps, till, yardWall } from './parts';

/** One side of the mast: struts, the rail the ring runs on, and a band of light at either edge. */
function sideOf(h: number, bay: number, fine: boolean): Clay {
	const face = new Clay().of(0xe9e8e4, 'metal');
	for (let y = 0.4; y < DROP - 1; y += bay) {
		face.tube(
			[
				[-h, y, h],
				[h, y + bay, h]
			],
			0.05,
			fine ? 5 : 3
		);
		face.tube(
			[
				[h, y, h],
				[-h, y + bay, h]
			],
			0.04,
			fine ? 5 : 3
		);
		face.tube(
			[
				[-h, y + bay, h],
				[h, y + bay, h]
			],
			0.05,
			fine ? 5 : 3
		);
	}
	// The rail the ring runs on, and fins of copper where the magnets catch it.
	face.of(0x6f7276, 'metal').box([0, DROP / 2, h + 0.1], [0.16, DROP, 0.1]);
	face.of(0xb87333, 'metal').box([0, 9, h + 0.2], [0.03, 16, 0.16]);
	for (const [x, hue] of [
		[-1, 0x9a4cff],
		[1, 0x36a8ff]
	] as const)
		ribbon(
			face.of(hue, 'bulbs'),
			[
				[x * (h + 0.1) - 0.15, 5, h + 0.16],
				[x * (h + 0.1) - 0.15, DROP, h + 0.16]
			],
			[0.3, 0, 0],
			false
		);
	return face;
}
function mastOf(fine: boolean): Clay {
	const c = new Clay();
	const [h, bay] = [1.05, fine ? 2 : 4];
	c.of(0xe9e8e4, 'metal');
	for (const [x, z] of [
		[-h, -h],
		[h, -h],
		[h, h],
		[-h, h]
	] as const)
		c.tube(
			[
				[x, -0.2, z],
				[x, DROP, z]
			],
			0.13,
			fine ? 8 : 3
		);
	const face = sideOf(h, bay, fine);
	for (let k = 0; k < 4; k++) c.join(face, new Matrix4().makeRotationY((k * Math.PI) / 2));
	c.of(0x5a2f8c, 'metal').turned(
		[0, DROP, 0],
		[
			[1.7, 0],
			[2.6, 0.8],
			[2.6, 2.2],
			[1.2, 3],
			[0.06, 5.5]
		],
		16
	);
	lampRing(c, 2.68, DROP + 1.5, 0xffc46a, 1);
	c.of(0x6d6480, 'metal').turned(
		[0, 0, 0],
		[
			[5.4, 0],
			[5.4, TOWER.deck],
			[1.4, TOWER.deck + 0.004]
		],
		32,
		true
	);
	steps(c, [-1.8, 1.8], [7.4, 5.3], [0, TOWER.deck], 0x6f7276);
	const from = Math.PI / 2 - 0.36;
	railing(c, ringOf(5.3, TOWER.deck, 24, from, from - TAU + 0.72), 0xe9e8e4);
	yardWall(c, [8.4, 8.4], [-2, 2], 0x5a2f8c, 0xe9e8e4);
	till(c, [3.4, 0, 7.4], 0x5a2f8c, 0xf0c542);
	rideSign(c, 'Freier Fall', [0, 4.2, 8.62], 7, 0x3a2a55, 0xd9c2ff);
	for (const x of [-3.3, 3.3]) c.of(0xe9e8e4, 'metal').box([x, 2.1, 8.4], [0.25, 4.2, 0.25]);
	return c;
}
/** The ring: its foot at nought, all seats in it, every one looking out. */
function gondola(fine: boolean): Clay {
	const c = new Clay();
	c.of(0xf0c542, 'metal').turned(
		[0, 0.25, 0],
		[
			[1.62, 0],
			[2.12, 0.08],
			[2.12, 1.9],
			[1.62, 2.1]
		],
		fine ? 32 : 16
	);
	c.of(0x4a4458, 'metal').turned(
		[0, 0.2, 0],
		[
			[1.6, 0],
			[2.3, 0.02],
			[2.3, 0.12]
		],
		fine ? 32 : 16
	);
	const seat = new Clay();
	const { up, out } = CHAIR;
	shell(seat, [0, up, out], 0.5, 0x2c2a34);
	if (fine) {
		seat.of(0xf0c542, 'metal').box([0, up - 0.2, out - 0.14], [0.12, 0.2, 0.3]);
		for (const s of [-1, 1])
			seat.of(0x1d1c22).box([s * 0.245, up + 0.13, out + 0.06], [0.05, 0.06, 0.34]);
	}
	for (let k = 0; k < TOWER.seats; k++)
		c.join(seat, new Matrix4().makeRotationY((k / TOWER.seats) * TAU));
	lampRing(c, 2.18, 2.02, 0xff5ad0, 0.26);
	return c;
}
/** The bow over the shoulders, told from its hinge behind the head. */
function bow(): Clay {
	const c = new Clay();
	for (const s of [-1, 1]) {
		// Over the shoulders, not beside the ears: one looks out between them.
		const way: V3[] = [
			[s * 0.12, 0, 0],
			[s * 0.195, -0.03, 0.12],
			[s * 0.2, -0.13, 0.28],
			[s * 0.17, -0.34, 0.38],
			[s * 0.13, -0.56, 0.42]
		];
		c.of(0x1d1c22, 'paint').tube(way, [0.036, 0.044, 0.047, 0.045, 0.036], 10);
		c.of(0xf0c542, 'metal').tube(
			[
				[s * 0.13, -0.5, 0.42],
				[s * 0.13, -0.44, 0.47],
				[s * 0.13, -0.3, 0.45],
				[s * 0.14, -0.24, 0.37]
			],
			0.016,
			8
		);
	}
	c.of(0x1d1c22).box([0, -0.52, 0.42], [0.3, 0.13, 0.08]);
	return c.of(0xf0c542, 'metal').box([0, -0.6, 0.4], [0.07, 0.12, 0.05]);
}
export function drop({ yard, still, move }: RideKit, _: Riding): void {
	still(mastOf(true), mastOf(false), 200);
	const ring = yard.kind(
		{ shape: gondola(true), until: 40 },
		{ shape: gondola(false), until: 1e6 }
	);
	move(ring, (time, m) => m.makeRotationY(facing(time)).setPosition(0, dropHeight(time), 0));
	const over = yard.kind({ shape: bow(), until: 70 });
	const own = new Matrix4();
	for (let k = 0; k < TOWER.seats; k++) {
		const at = chairAt(k);
		move(over, (time, m) => {
			own.makeRotationX(-1.75 * lifted(time)).setPosition(0, 0.76, -0.2);
			return at(time, m).multiply(own);
		});
	}
}
