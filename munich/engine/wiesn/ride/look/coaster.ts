// The coaster: blue rails on white posts with three loops in a row, its station and its trains.
import { Color, Matrix4 } from 'three';
import { Clay, type V3 } from '../../look/clay';
import { ribbon } from '../../look/dress';
import { type RideKit, rideSign } from '../../rides/kit';
import { STATION } from '../coaster';
import type { Riding } from '../kinds';
import { soft } from '../pace';
import type { Rails } from '../rails';
import { CAR_SEATS, carAt, coasterLine, sinceStop } from '../trains';
import { beside, girder, pillars, railing, shell, steps, till, track, yardWall } from './parts';

const ident = new Matrix4();
const [BLUE, WHITE] = [0x2f6fb0, 0xf0eee6];
const RINGS = [0xff4a2a, 0xffc23a, 0x36a8ff];

/** Each loop hangs between two masts outside of it and carries lamps along its rails. */
function loops(rails: Rails): Clay {
	const c = new Clay();
	const { spots } = rails;
	// A loop's top is where the rails lie on their head.
	const tops = spots.flatMap((s, i) => {
		const before = spots[(i + spots.length - 1) % spots.length]!;
		return s.way.y <= 0 && before.way.y > 0 && s.up.y < -0.5 ? [i] : [];
	});
	tops.forEach((at, k) => {
		const top = spots[at]!;
		const reach = Math.round((top.p.y * 1.75) / rails.step);
		for (const s of [-1, 1]) {
			const mast: V3 = [top.p.x, 0, top.p.z + s * 3.4];
			c.of(WHITE, 'metal').tube(
				[
					[mast[0] + 0.01, -0.2, mast[2] + s * 1.6],
					[top.p.x, top.p.y + 0.9, top.p.z + s * 0.75]
				],
				0.17,
				8
			);
			c.of(0x8a8a86, 'rust').box([mast[0], 0.1, mast[2] + s * 1.6], [1.1, 0.4, 1.1]);
			for (let i = at - reach + 1; i <= at + reach; i++) {
				const [a, b] = [spots[i - 1]!, spots[i]!];
				if (b.up.y > 0.93) continue;
				const over = b.up;
				ribbon(
					c.of(RINGS[k % 3]!, 'bulbs'),
					[beside(a, s * 0.7, -0.42), beside(b, s * 0.7, -0.42)],
					[over.x * 0.3, over.y * 0.3, over.z * 0.3]
				);
			}
		}
		c.of(WHITE, 'metal').tube(
			[
				[top.p.x, top.p.y + 0.9, top.p.z - 0.75],
				[top.p.x, top.p.y + 0.9, top.p.z + 0.75]
			],
			0.13,
			8
		);
	});
	return c;
}
function station(c: Clay): Clay {
	const { x, z, long, y } = STATION;
	const [w, e, high] = [x - long / 2, x + long / 2 + 1.5, y + 0.2];
	const mid = (w + e) / 2;
	c.of(0xb9a888, 'planks').box([mid, high - 0.1, z - 2.66], [e - w, 0.2, 3.88]);
	c.of(0x23486f, 'planks').box([mid, (high - 0.2) / 2, z - 4.5], [e - w, high - 0.2, 0.1]);
	c.of(0xf0c542).box([mid, high + 0.006, z - 0.84], [e - w, 0.014, 0.12]);
	c.of(0xb9a888, 'planks').box([mid, high - 0.1, z + 1.35], [e - w, 0.2, 1.1]);
	for (let k = 0; k <= 4; k++) {
		const at = w + 0.4 + ((e - w - 0.8) * k) / 4;
		for (const d of [-4.4, 1.7])
			c.of(WHITE, 'metal').tube(
				[
					[at, 0, z + d],
					[at, 5.3, z + d]
				],
				0.09,
				8
			);
		girder(c, [at, 5.1, z - 4.4], [at, 5.1, z + 1.7], 0.45, WHITE, 0.035);
		c.of(0xffd9a0, 'glow').box([at + 1.6, 5.02, z - 1.6], [1.5, 0.05, 0.14]);
	}
	c.of(BLUE, 'metal').box([mid, 5.72, z - 1.35], [e - w + 1, 0.14, 7.2]);
	ribbon(
		c.of(0xffc46a, 'bulbs'),
		[
			[w - 0.5, 5.5, z + 2.28],
			[e + 0.5, 5.5, z + 2.28]
		],
		[0, 0.3, 0]
	);
	railing(
		c,
		[
			[w, high, z - 0.9],
			[w, high, z - 4.5],
			[e, high, z - 4.5]
		],
		WHITE
	);
	railing(
		c,
		[
			[w, high, z + 1.85],
			[e, high, z + 1.85]
		],
		WHITE
	);
	return c;
}
/** The steps up to it lie along x: made along z and turned. */
function turnedSteps(): Clay {
	const c = new Clay();
	const { x, z, long, y } = STATION;
	const [e, high] = [x + long / 2 + 1.5, y + 0.2];
	const side = new Clay();
	steps(side, [-1.2, 1.2], [5, 0], [0, high]);
	for (const s of [-1.2, 1.2])
		railing(
			side,
			[
				[s, 0, 5],
				[s, high, 0]
			],
			WHITE
		);
	return c.join(side, new Matrix4().makeRotationY(Math.PI / 2).setPosition(e, 0, z - 3.4));
}
/** The way in, at the end of the front: a gate with the name, a till, and boards between two rails
 * that lead under the last bend to the steps of the station behind. */
const back = STATION.z - 3.4;
const onWay = (x: number, z: number) =>
	(x > 41 && x < 44.6) || (x > 30 && Math.abs(z - back) < 1.7);
function wayIn(c: Clay): void {
	for (const x of [41, 44.6]) c.of(BLUE, 'metal').box([x, 1.85, 27], [0.28, 3.7, 0.28]);
	rideSign(c, 'Wilder Föhn', [42.8, 3.9, 27.2], 3.6, 0x23486f, 0xf0c542);
	till(c, [39.7, 0, 26], BLUE, 0xf0ead8);
	const foot = STATION.x + STATION.long / 2 + 6.5;
	c.of(0x9b8d74, 'planks')
		.box([42.9, 0.02, (27 + back - 1.2) / 2], [2.4, 0.05, 28.2 - back])
		.box([(41.7 + foot) / 2, 0.02, back], [41.7 - foot, 0.05, 2.4]);
	railing(
		c,
		[
			[41.6, 0, 26.6],
			[41.6, 0, back + 1.3],
			[foot, 0, back + 1.3]
		],
		WHITE
	);
	railing(
		c,
		[
			[44.2, 0, 26.6],
			[44.2, 0, back - 1.3],
			[foot, 0, back - 1.3]
		],
		WHITE
	);
	for (let z = 22; z > back; z -= 6)
		for (const x of [41.6, 44.2])
			c.of(0xffc46a, 'glow').turned(
				[x, 1.1, z],
				[
					[0.02, 0],
					[0.1, 0.06],
					[0.1, 0.2],
					[0.02, 0.26]
				],
				8
			);
}
export function* coaster({ yard, still, move }: RideKit, _: Riding): Generator<void> {
	const line = coasterLine();
	const { rails } = line;
	yield;
	const near = track(new Clay(), rails, BLUE, 0x3d86c6, 2);
	yield;
	pillars(near, rails, WHITE, 17, 2.4, onWay).join(loops(rails), ident);
	yield;
	// Between the rails of the lift runs the chain, beside it a walk for whoever greases it.
	const lift = rails.spots.filter((s, i) => i * rails.step < 62 && s.way.y > 0.3);
	near.of(0x3a3a3c, 'metal').tube(
		lift.map((s) => beside(s, 0, -0.03)),
		0.035,
		5
	);
	near.of(0x8a8a86, 'metal');
	for (let i = 1; i < lift.length; i++) {
		const [a, b] = [lift[i - 1]!, lift[i]!];
		near.leaf(
			beside(a, -0.8, -0.1),
			beside(a, -1.35, -0.1),
			beside(b, -1.35, -0.1),
			beside(b, -0.8, -0.1)
		);
	}
	near.of(WHITE, 'metal').tube(
		lift.map((s) => beside(s, -1.4, 0.9)),
		0.025,
		6
	);
	lift.forEach((s, i) => {
		if (i % 5 === 0) near.tube([beside(s, -1.38, -0.1), beside(s, -1.4, 0.9)], 0.02, 5);
	});
	const { x, long } = STATION;
	station(near).join(turnedSteps(), ident);
	yardWall(near, [44.6, 27], [41, 44.6], BLUE, 0xf0ead8);
	rideSign(near, 'Wilder Föhn', [0, 5.6, 27.2], 12, 0x23486f, 0xf0c542);
	for (const s of [-5.6, 5.6]) near.of(WHITE, 'metal').box([s, 2.6, 27], [0.3, 5.2, 0.3]);
	wayIn(near);
	yield;
	const far = track(new Clay(), rails, BLUE, 0x3d86c6, 5);
	yield;
	pillars(far, rails, WHITE, 34, 2.4, onWay).join(loops(rails), ident);
	far.of(BLUE, 'metal').box([x, 5.7, STATION.z - 1.3], [long + 2, 0.2, 7]);
	yield;
	still(near, far, 130);
	yield;
	trainsOf({ yard, still, move });
}

/** The first car has a nose; bars lie over the laps and stand up in the station. */
function car(first: boolean): Clay {
	const c = new Clay();
	c.of(0x2a2c30, 'metal').box([0, 0.12, 0], [0.8, 0.12, 2.3]);
	for (const z of [-0.85, 0.85])
		for (const s of [-1, 1]) {
			c.of(0x1c1c1e).tube(
				[
					[s * 0.4, 0.11, z],
					[s * 0.5, 0.11, z]
				],
				0.11,
				12
			);
			c.of(0x9a9890, 'metal').box([s * 0.56, 0.06, z], [0.05, 0.3, 0.26]);
		}
	c.of(0xffffff, 'metal', true).box([0, 0.24, -0.02], [1.24, 0.12, 2.24]);
	for (const s of [-1, 1]) {
		// The side sweeps up behind every row.
		const low = 0.3;
		const top: [number, number][] = [
			[-1.14, 0.92],
			[-0.95, 0.94],
			[-0.6, 0.62],
			[-0.2, 0.6],
			[0.02, 0.92],
			[0.2, 0.94],
			[0.5, 0.62],
			[1.1, 0.6]
		];
		for (let i = 1; i < top.length; i++) {
			const [[z0, y0], [z1, y1]] = [top[i - 1]!, top[i]!];
			c.of(0xffffff, 'metal', true).leaf(
				[s * 0.62, low, z0],
				[s * 0.62, low, z1],
				[s * 0.64, y1, z1],
				[s * 0.64, y0, z0]
			);
			c.of(0xf0ead8, 'metal').tube(
				[
					[s * 0.64, y0, z0],
					[s * 0.64, y1, z1]
				],
				0.022,
				6
			);
		}
	}
	for (const [x, y, z] of CAR_SEATS) shell(c, [x, y, z], 0.52, 0x26262c);
	// The board before every row has a rail to hold on to.
	for (const z of [1.08, 0.06]) c.of(0x1c1c20).box([0, 0.46, z], [1.2, 0.36, 0.06]);
	if (!first) return c.of(0xffffff, 'metal', true).box([0, 0.46, 1.14], [1.24, 0.34, 0.06]);
	const nose: V3[][] = [0, 0.35, 0.7, 0.95].map((t) => {
		const [w, h, l] = [0.62 * (1 - t * t * 0.75), 0.6 - 0.24 * t * t, 0.24 + 0.1 * t];
		return [
			[-w, l, 1.1 + t],
			[w, l, 1.1 + t],
			[w * 0.8, h, 1.1 + t],
			[-w * 0.8, h, 1.1 + t]
		];
	});
	c.of(0xffffff, 'metal', true);
	for (let i = 1; i < nose.length; i++)
		for (let k = 0; k < 4; k++) {
			const [a, b] = [nose[i - 1]!, nose[i]!];
			c.leaf(a[k]!, a[(k + 1) % 4]!, b[(k + 1) % 4]!, b[k]!);
		}
	const end = nose[3]!;
	c.leaf(end[0]!, end[1]!, end[2]!, end[3]!);
	for (const s of [-1, 1]) c.of(0xffd9a0, 'glow').box([s * 0.2, 0.4, 2.04], [0.12, 0.08, 0.05]);
	return c;
}
/** The bar over the laps of two, told from its hinge at the floor before them. */
function bar(): Clay {
	const c = new Clay().of(0xd9d4c6, 'metal');
	for (const s of [-1, 1])
		c.tube(
			[
				[s * 0.5, 0, 0],
				[s * 0.5, 0.3, -0.03],
				[s * 0.42, 0.42, -0.1],
				[s * 0.05, 0.42, -0.1]
			],
			0.018,
			8
		);
	for (const s of [-1, 1])
		c.of(0x1c1c20).tube(
			[
				[s * 0.42, 0.42, -0.1],
				[s * 0.1, 0.42, -0.1]
			],
			0.028,
			10
		);
	return c;
}
function trainsOf({ yard, move }: RideKit): void {
	const line = coasterLine();
	const [head, rest] = [true, false].map((first) => yard.kind({ shape: car(first), until: 320 }));
	const over = yard.kind({ shape: bar(), until: 60 });
	const hues = [new Color(0xd0342a), new Color(0xe9b02c)];
	const own = new Matrix4();
	for (let t = 0; t < line.trains; t++)
		for (let k = 0; k < line.cars; k++) {
			const at = carAt(line, t, k);
			move(k ? rest! : head!, at, hues[t]);
			for (const z of [0.92, -0.12])
				move(over, (time, m) => {
					const s = sinceStop(line, t, time);
					const up = Math.min(soft((s - 0.2) / 0.8), soft((line.stands - 3 - s) / 1));
					own.makeRotationX(0.75 * up).setPosition(0, 0.36, z);
					return at(time, m).multiply(own);
				});
		}
}
