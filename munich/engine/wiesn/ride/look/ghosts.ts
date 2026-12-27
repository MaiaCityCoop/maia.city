// The house of the Twelve Nights: a painted mountain with a mask over the door, a gallery where the
// cars come out for a moment, and behind it dark rooms on two floors with whatever lives in them.
import { Color, Matrix4 } from 'three';
import { Clay, type V2, type V3 } from '../../look/clay';
import { ribbon } from '../../look/dress';
import { hoarding, type RideKit, rideSign } from '../../rides/kit';
import { COUPE, ghostLine, HOLD, HOUSE, STOP } from '../ghosts';
import type { Riding } from '../kinds';
import { luck, soft } from '../pace';
import type { Rails } from '../rails';
import { carAt, gone, sinceStop } from '../trains';
import { facade } from './mountain';
import { railing, shell, steps, track } from './parts';

const { w: W, front: F, back: K, high: H, upper: U } = HOUSE;
const [NIGHT, WALL] = [0x1b1a2c, 0x17151f];
/** The walls and the roof: dark is also what one sees through the doors from afar. */
function rooms(c: Clay): Clay {
	const wall = (a: V3, b: V3, d: V3, e: V3, hue = WALL) => c.of(hue, 'planks').leaf(a, b, d, e);
	wall([-W, 0, K], [W, 0, K], [W, H, K], [-W, H, K]);
	for (const s of [-1, 1]) wall([s * W, 0, K], [s * W, 0, F], [s * W, H, F], [s * W, H, K]);
	wall([-W, H, K], [W, H, K], [W, H, F], [-W, H, F], 0x100f16);
	return c;
}
/** Floors, walls and ceilings, dark, with the rails and a gallery before the front. */
function inside(rails: Rails): Clay {
	const c = rooms(new Clay());
	c.of(0x3a3630, 'planks').leaf([-W, 0.03, F], [W, 0.03, F], [W, 0.03, K], [-W, 0.03, K]);
	// The upper floor only lies where the rails do not come through it.
	for (let x = -W; x < W; x += 1)
		for (let z = K; z < F - 0.01; z += (F - K) / 14) {
			const [u, v] = [x + 0.5, z + (F - K) / 28];
			const cut = rails.spots.some(
				({ p }) => p.y > 0.7 && p.y < U - 0.05 && Math.hypot(p.x - u, p.z - v) < 1.5
			);
			if (!cut) c.of(0x2e2a26, 'planks').box([u, U - 0.12, v], [1, 0.12, (F - K) / 14]);
		}
	c.of(0x4a3a2c, 'planks').box([1.15, U - 0.12, F + 1.33], [19.9, 0.14, 2.46]);
	railing(
		c,
		[
			[-8.7, U - 0.05, F + 0.3],
			[-8.7, U - 0.05, F + 2.3],
			[11, U - 0.05, F + 2.3],
			[11, U - 0.05, F + 0.3]
		],
		0xb8322a
	);
	for (let k = 0; k <= 6; k++) {
		const x = -8.5 + k * 3.22;
		c.of(0x4a1a14).tube(
			[
				[x, 0, F + 2.44],
				[x, U - 0.15, F + 2.44]
			],
			0.08,
			8
		);
	}
	ribbon(
		c.of(0xff8a3c, 'bulbs'),
		[
			[-8.7, U - 0.32, F + 2.44],
			[11, U - 0.32, F + 2.44]
		],
		[0, 0.3, 0]
	);
	for (let k = 0; k < 6; k++)
		c.of(0xffb46a, 'glow').turned(
			[-7 + k * 2.9, U - 0.5, F + 1.5],
			[
				[0.02, 0],
				[0.13, 0.08],
				[0.1, 0.24],
				[0.02, 0.3]
			],
			8
		);
	woods(c);
	return track(c, rails, 0x55585c, 0x3a3a3c, 2, [0.13, 0.045]);
}
/** Painted woods on the walls in colours that glow in the dark: bare trunks, eyes between them. */
function woods(c: Clay): void {
	const put = (u: number, y: number, w: number, h: number, hue: number, off: number, bend = 0) => {
		// Along the back wall, then down both sides.
		const long = 2 * W;
		const at = (d: number, e: number): V3 => {
			const s = u + d;
			if (s < long) return [-W + s, y + e, K + off];
			const side = s < long + F - K ? 1 : -1;
			const z = side > 0 ? K + s - long : F - (s - long - F + K);
			return [side * (W - off), y + e, z];
		};
		// Nothing runs round a corner.
		if ([long, long + F - K].some((end) => Math.abs(u - end) < 0.8)) return;
		const ring = [at(-w, 0), at(w, 0), at(w * 0.5 + bend, h), at(-w * 0.5 + bend, h)] as const;
		c.of(hue, 'glow').leaf(...ring);
	};
	const long = 2 * W + 2 * (F - K);
	for (let k = 0; k * 0.95 < long - 1.4; k++) {
		const [u, a, b] = [0.7 + k * 0.95, luck(k, 1), luck(k, 2)];
		for (const floor of [0.05, U])
			if (luck(k, floor) < 0.72) {
				put(u, floor, 0.07 + a * 0.07, 2 + b * 0.8, k % 3 ? 0x0f2a3a : 0x241440, 0.03, a - 0.5);
				put(u, floor + 1 + b * 0.5, 0.035, 0.8, 0x15384a, 0.032, a > 0.5 ? 0.42 : -0.42);
			}
		if (a > 0.42)
			for (const s of [-1, 1])
				put(
					u + 0.45 + s * 0.09,
					(b > 0.5 ? U : 0) + 0.8 + a,
					0.05,
					0.05,
					b > 0.3 ? 0xffb02c : 0x9fe8ff,
					0.035
				);
	}
}
/** A car like an old sledge: a high round back, a bar, two lamps. */
function coupe(): Clay {
	const c = new Clay();
	c.of(0x232028, 'metal').box([0, 0.1, 0], [0.9, 0.1, 1.5]);
	const back: V2[] = Array.from(
		{ length: 11 },
		(_, i): V2 => [-0.62 + i * 0.124, 1.05 + 0.24 * Math.sin((i / 10) * Math.PI)]
	);
	c.of(0xffffff, 'paint', true).plate([[-0.62, 0.15], ...back, [0.62, 0.15]], -0.5, 0.06);
	for (const s of [-1, 1]) {
		const side: V2[] = [
			[-0.52, 1.05],
			[-0.3, 0.72],
			[0.05, 0.6],
			[0.45, 0.62],
			[0.78, 0.5]
		];
		for (let i = 1; i < side.length; i++) {
			const [[z0, y0], [z1, y1]] = [side[i - 1]!, side[i]!];
			// On the side where one gets in it is cut low.
			const dip = s > 0 && i > 1 && i < 4 ? 0.26 : 0;
			c.of(0xffffff, 'paint', true).leaf(
				[s * 0.62, 0.15, z0],
				[s * 0.62, 0.15, z1],
				[s * 0.62, y1 - dip, z1],
				[s * 0.62, y0 - dip, z0]
			);
			c.of(0xc9a45a, 'metal').tube(
				[
					[s * 0.62, y0 - dip, z0],
					[s * 0.62, y1 - dip, z1]
				],
				0.022,
				6
			);
		}
	}
	c.of(0xffffff, 'paint', true).leaf(
		[-0.62, 0.15, 0.78],
		[0.62, 0.15, 0.78],
		[0.62, 0.55, 0.82],
		[-0.62, 0.55, 0.82]
	);
	shell(c, [0, COUPE.up, COUPE.back], 1.14, 0x5a1a22, false);
	for (const s of [-1, 1]) c.of(0xffb46a, 'glow').box([s * 0.42, 0.42, 0.83], [0.13, 0.1, 0.04]);
	return c.of(0xc9a45a, 'metal').tube(
		[
			[-0.6, 0.3, 0.42],
			[-0.58, COUPE.up + HOLD.up - 0.07, COUPE.back + HOLD.ahead + 0.02],
			[-0.52, COUPE.up + HOLD.up, COUPE.back + HOLD.ahead],
			[0.52, COUPE.up + HOLD.up, COUPE.back + HOLD.ahead],
			[0.58, COUPE.up + HOLD.up - 0.07, COUPE.back + HOLD.ahead + 0.02],
			[0.6, 0.3, 0.42]
		],
		0.022,
		8
	);
}
/** What waits beside the rails: a cloth with a face, a fir with eyes, a masked one with a broom. */
function haunts(): Clay[] {
	const sheet = new Clay().of(0xaab4c4, 'canvas').turned(
		[0, 0, 0],
		[
			[0.5, 0],
			[0.42, 0.5],
			[0.34, 1.1],
			[0.3, 1.45],
			[0.2, 1.72],
			[0.02, 1.82]
		],
		11
	);
	const wild = new Clay().of(0x2e2119, 'green').turned(
		[0, 0, 0],
		[
			[0.42, 0],
			[0.46, 0.7],
			[0.4, 1.3],
			[0.24, 1.5],
			[0.02, 1.55]
		],
		10
	);
	wild.of(0x6e3a24, 'wood').turned(
		[0, 1.42, 0.06],
		[
			[0.1, 0],
			[0.2, 0.12],
			[0.2, 0.36],
			[0.04, 0.48]
		],
		10
	);
	const fir = new Clay();
	for (let k = 0; k < 4; k++)
		fir.of(0x1f3a2e, 'green').turned(
			[0, 0.2 + k * 0.4, 0],
			[
				[0.62 - k * 0.13, 0],
				[0.02, 0.62]
			],
			9
		);
	const eyes = (c: Clay, y: number, z: number, hue: number) => {
		for (const s of [-1, 1]) c.of(hue, 'glow').box([s * 0.085, y, z], [0.065, 0.045, 0.03]);
		return c;
	};
	for (const s of [-1, 1])
		wild.of(0x9c8768, 'wood').tube(
			[
				[s * 0.12, 1.84, 0.06],
				[s * 0.3, 2.02, 0.06],
				[s * 0.3, 2.28, 0.1]
			],
			[0.05, 0.04, 0.01],
			8
		);
	for (const s of [-1, 1])
		sheet.of(0xaab4c4, 'canvas').tube(
			[
				[s * 0.28, 1.3, 0],
				[s * 0.4, 1.35, 0.34],
				[s * 0.34, 1.5, 0.62]
			],
			[0.1, 0.08, 0.03],
			7
		);
	return [
		eyes(sheet, 1.56, 0.25, 0x9fe8ff),
		eyes(wild, 1.68, 0.26, 0xffb02c),
		eyes(fir, 1.1, 0.36, 0xff4a2a)
	];
}
/** The boards before the house, the hoarding beside it and the name. */
function outside(c: Clay): Clay {
	c.of(0x9b8d74, 'planks').box([0, 0.2, 8.56], [18, 0.4, 1.68]);
	steps(c, [-9, 9], [10.2, 9.4], [0, 0.4]);
	for (const s of [-1, 1])
		railing(
			c,
			[
				[s * 9, 0.4, 9.3],
				[s * 9, 0.4, STOP.z + 0.8]
			],
			0xb8322a
		);
	hoarding(c, [14.3, 8.7], NIGHT, 0x4a1a14, 28.6);
	rideSign(c, 'Rauhnacht', [-4.6, H + 1.7, F + 0.3], 6.4, 0x4a1a14, 0xe8c25a);
	return c;
}
export function* ghosts({ yard, still, move }: RideKit, _: Riding): Generator<void> {
	const line = ghostLine();
	const { rails } = line;
	// From the lane nobody sees the rooms behind the front.
	const within = inside(rails);
	yield;
	const whole = outside(facade().join(within, new Matrix4()));
	yield;
	still(whole, outside(rooms(facade())), 70);
	yield;
	const one = yard.kind({ shape: coupe(), until: 170 });
	const hues = [0x5a2f6c, 0x7a1f2b, 0x24563c, 0x23446c, 0x8a5a1c];
	for (let t = 0; t < line.trains; t++) move(one, carAt(line, t, 0), new Color(hues[t]));
	const kinds = haunts().map((shape) => yard.kind({ shape, until: 34 }));
	// Every seven metres one leans out as a car comes, and draws back when it has gone by.
	const indoors = rails.spots.map((s, i) => ({ s, i })).filter(({ s }) => s.p.z < F - 1.2);
	for (let k = 0; k * 23 < indoors.length; k++) {
		const { s, i } = indoors[k * 23]!;
		const side = k % 2 ? 1 : -1;
		const own = i * rails.step;
		move(kinds[k % 3]!, (time, m) => {
			let near = 0;
			for (let t = 0; t < line.trains; t++) {
				if (sinceStop(line, t, time) < line.stands) continue;
				const far = own - gone(line, t, time);
				near = Math.max(near, Math.min(soft((5.2 - far) / 1.6), soft((far + 1.4) / 0.8)));
			}
			const off = side * (1.74 - 0.3 * near);
			const lean = near * 0.2 + 0.03 * Math.sin(time * 2.3 + k);
			m.makeRotationY(Math.atan2(-s.side.x * side, -s.side.z * side));
			m.multiply(tip.makeRotationX(lean));
			const y = (s.p.y > U - 0.3 ? U - 0.06 : s.p.y > 0.9 ? s.p.y - 0.4 : 0.03) + near * 0.1;
			return m.setPosition(s.p.x + s.side.x * off, y, s.p.z + s.side.z * off);
		});
	}
}
const tip = new Matrix4();
