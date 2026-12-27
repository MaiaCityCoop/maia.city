// The chain carousel, whose seats fly out as it turns, and the swing boats, which two people drive
// by going to their knees at the right moment.
import { Color, Matrix4, Vector3 } from 'three';
import { Clay, type V2, type V3 } from '../look/clay';
import { arc, garland, lampBand, ribbon } from '../look/dress';
import { hoarding, type RideKit, rider, rideSign } from './kit';

const CROWN = { r: 6.6, y: 9.4 } as const;
const CHAIN = 5.2;
const round = (r: number, y: number, n = 32): V3[] =>
	Array.from(
		{ length: n + 1 },
		(_, i): V3 => [Math.cos((i / n) * Math.PI * 2) * r, y, Math.sin((i / n) * Math.PI * 2) * r]
	);

/** The painted crown that turns: a skirt of panels, lamps round it, a striped roof. */
function crown(): Clay {
	const c = new Clay();
	const { r, y } = CROWN;
	const n = 18;
	for (let i = 0; i < n; i++) {
		const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
		const p = (t: number, by: number, h: number): V3 => [Math.cos(t) * by, y + h, Math.sin(t) * by];
		c.of(i % 2 ? 0xb8322a : 0xf0e6cc, 'ornament').pane(
			p(b, r, -0.9),
			p(a, r, -0.9),
			p(a, r + 0.35, 0.5),
			p(b, r + 0.35, 0.5),
			[0, 0],
			[2.6, 1.3]
		);
		c.of(i % 2 ? 0xb8322a : 0xefe7d3, 'canvas').quad(
			p(b, r + 0.35, 0.5),
			p(a, r + 0.35, 0.5),
			p(a, 0.7, 2.9),
			p(b, 0.7, 2.9)
		);
		c.of(0x6b2a20, 'paint').quad(p(a, r, -0.9), p(b, r, -0.9), p(b, 1, -0.3), p(a, 1, -0.3));
		ribbon(
			c.of(0xffc46a, 'bulbs'),
			[p(a, 1.3, -0.36), p(a, r - 0.1, -0.94)],
			[-Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24]
		);
	}
	ribbon(c.of(0xffc46a, 'bulbs'), round(r + 0.4, y + 0.56), [0, 0.3, 0]);
	ribbon(c.of(0xffc46a, 'bulbs'), round(r + 0.05, y - 0.98), [0, 0.26, 0]);
	c.of(0xe8c25a, 'metal').turned(
		[0, y + 2.8, 0],
		[
			[0.8, 0],
			[0.95, 0.5],
			[0.3, 1.1],
			[0.05, 2]
		],
		12
	);
	return c;
}
/** The column with its painted fields and mirrors, and the round floor. */
function column(): Clay {
	const c = new Clay();
	c.of(0xb0a894, 'planks').turned(
		[0, 0, 0],
		[
			[9, 0],
			[9, 0.35],
			[0.1, 0.36]
		],
		28,
		true
	);
	c.of(0xf0e6cc, 'ornament').turned(
		[0, 0.35, 0],
		[
			[1.9, 0],
			[1.9, 2.6]
		],
		12
	);
	c.of(0xb8322a).turned(
		[0, 2.95, 0],
		[
			[2.1, 0],
			[2.1, 0.3],
			[1.2, 0.5]
		],
		12
	);
	c.of(0xe8c25a, 'metal').turned(
		[0, 3.4, 0],
		[
			[1, 0],
			[0.8, 3],
			[1, 6]
		],
		12
	);
	ribbon(c.of(0xffc46a, 'bulbs'), round(2.14, 3.1, 24), [0, 0.24, 0]);
	hoarding(c, [13, 13], 0xb8322a, 0xf0e6cc, 5);
	rideSign(c, 'Kettenflieger', [0, 4.4, 13.1], 8, 0x8c241d, 0xe8c25a);
	for (const x of [-3.8, 3.8]) c.of(0xe8c25a).box([x, 2.2, 13], [0.26, 4.4, 0.26]);
	return c;
}
/** A seat below its two chains, from the ring down; people hang in most of them. */
function seat(taken: boolean): Clay {
	const c = new Clay();
	c.of(0x8e8c86, 'metal');
	for (const s of [-1, 1]) {
		c.tube(
			[
				[s * 0.05, 0, 0],
				[s * 0.26, -CHAIN + 0.9, 0]
			],
			0.012,
			3
		);
		c.tube(
			[
				[s * 0.26, -CHAIN + 0.9, 0],
				[s * 0.26, -CHAIN, 0.22]
			],
			0.012,
			3
		);
		c.tube(
			[
				[s * 0.26, -CHAIN + 0.9, 0],
				[s * 0.26, -CHAIN, -0.2]
			],
			0.012,
			3
		);
	}
	c.of(0xffffff, 'planks', true)
		.box([0, -CHAIN, 0], [0.54, 0.05, 0.42])
		.box([0, -CHAIN + 0.24, -0.2], [0.54, 0.4, 0.04]);
	if (taken) rider(c, [0, -CHAIN + 0.03, -0.04], 3 + CHAIN);
	return c;
}

/** How fast it goes, 0 to 1: a ride of seventy seconds and a rest of thirty. */
const lapse = (t: number, start: number, run: number, stop: number): number => {
	const f = Math.min(Math.max(Math.min((t - start) / 12, (stop - t) / 12), 0), 1);
	void run;
	return f * f * (3 - 2 * f);
};
const spin = (time: number): { fast: number; angle: number } => {
	const t = time % 100;
	const fast = lapse(t, 4, 70, 78);
	// The angle is the sum of the speed: worked out in closed form for slow in, even, slow out.
	const part = (u: number) => u ** 3 - u ** 4 / 2;
	const into = 12 * part(Math.min(Math.max((t - 4) / 12, 0), 1));
	const even = Math.min(Math.max(t - 16, 0), 50);
	const out = 6 - 12 * part(Math.min(Math.max((78 - t) / 12, 0), 1));
	return { fast, angle: (into + even + out) * 0.95 + Math.floor(time / 100) * 62 * 0.95 };
};

export function chains({ yard, still, move }: RideKit): void {
	still(column());
	const top = yard.kind({ shape: crown(), until: 1e6 });
	move(top, (time, m) => m.makeRotationY(-spin(time).angle));
	const seats = [
		yard.kind({ shape: seat(true), until: 220 }),
		yard.kind({ shape: seat(false), until: 220 })
	];
	const [side, up, out] = [new Vector3(), new Vector3(), new Vector3()];
	const hues = [new Color(0xb8322a), new Color(0xe8c25a), new Color(0x2c5f94)];
	for (let i = 0; i < 48; i++) {
		const [r, own] = [i % 3 === 2 ? 4.4 : 6.1, (i / 48) * Math.PI * 2];
		const at = (time: number, m: Matrix4) => {
			const { fast, angle } = spin(time);
			const a = own + angle;
			const lean = fast * (0.78 + 0.05 * Math.sin(i * 5.1)) + 0.02 * Math.sin(time * 1.7 + i);
			out.set(Math.cos(a), 0, Math.sin(a));
			up.set(-out.x * Math.sin(lean), Math.cos(lean), -out.z * Math.sin(lean));
			// They look where they fly: along the circle.
			side.crossVectors(up, new Vector3(-out.z, 0, out.x)).normalize();
			const ahead = new Vector3().crossVectors(side, up);
			return m.makeBasis(side, up, ahead).setPosition(out.x * r, CROWN.y - 0.75, out.z * r);
		};
		move(seats[(i * 7) % 5 === 0 ? 1 : 0]!, at, hues[i % 3]);
	}
}

const PIVOT = 6.2;
function boat(): Clay {
	const c = new Clay();
	const y = -PIVOT + 1.1;
	const rim: V2[] = [
		[-1.9, 0.85],
		[-1.5, 0.25],
		[-0.7, 0],
		[0.7, 0],
		[1.5, 0.25],
		[1.9, 0.85]
	];
	for (const s of [-1, 1]) {
		c.of(0xffffff, 'paint', true);
		for (let i = 1; i < rim.length; i++) {
			const [[x0, y0], [x1, y1]] = [rim[i - 1]!, rim[i]!];
			c.leaf(
				[s * 0.35, y + y0, x0],
				[s * 0.35, y + y1, x1],
				[s * 0.42, y + Math.max(y1 + 0.55, 0.8), x1],
				[s * 0.42, y + Math.max(y0 + 0.55, 0.8), x0]
			);
			if (s > 0)
				c.leaf([-0.35, y + y0, x0], [0.35, y + y0, x0], [0.35, y + y1, x1], [-0.35, y + y1, x1]);
		}
		for (const z of [-1.2, 1.2])
			c.of(0xe8e4d8, 'metal').tube(
				[
					[s * 0.38, y + 0.7, z],
					[0, -0.1, z * 0.1]
				],
				0.03,
				4
			);
	}
	rider(c, [0, y + 0.72, -1.05], 5, true);
	const other = rider(new Clay(), [0, y + 0.72, -1.05], 11, true);
	c.join(other, new Matrix4().makeRotationY(Math.PI));
	return c;
}
function boatHouse(): Clay {
	const c = new Clay();
	c.of(0x9b8d74, 'planks').box([0, 0.25, 0], [27, 0.5, 11]);
	for (let k = 0; k <= 7; k++) {
		const x = -11.2 + k * 3.2;
		c.of(0x2f6a48).tube(
			[
				[x, 0.4, -2.6],
				[x, PIVOT, 0],
				[x, 0.4, 2.6]
			],
			0.11,
			5
		);
	}
	c.tube(
		[
			[-11.2, PIVOT, 0],
			[11.2, PIVOT, 0]
		],
		0.13,
		6
	);
	c.of(0xe9dfc4, 'ornament').pane(
		[-13, 0.5, -4.8],
		[13, 0.5, -4.8],
		[13, 7.6, -4.8],
		[-13, 7.6, -4.8],
		[0, 0],
		[26, 7.8]
	);
	c.of(0x2f6a48).plate(
		[[-13.4, 7], ...arc([-13.4, 7], [13.4, 7], 2.6, 14), [13.4, 7], [13.4, 6.2], [-13.4, 6.2]],
		5,
		0.25
	);
	lampBand(c, arc([-13.4, 7], [13.4, 7], 2.6, 14), 5.05, 0xf0ead8, 0xffc46a);
	lampBand(
		c,
		[
			[-13.4, 6.25],
			[13.4, 6.25]
		],
		5.05,
		0xf0ead8
	);
	rideSign(c, 'Schiffschaukel', [0, 8, 5.3], 8, 0x2f6a48, 0xe8c25a);
	c.of(0xe9e2cf, 'canvas').quad([-13.4, 7, 5], [13.4, 7, 5], [13.4, 7.7, -5], [-13.4, 7.7, -5]);
	for (const x of [-13.2, 13.2]) c.of(0xf0ead8).box([x, 3.4, 4.9], [0.4, 6.8, 0.4]);
	garland(c, [-13, 6.1], [13, 6.1], 5.1, 10, 0.5);
	return c;
}
export function boats({ yard, still, move }: RideKit): void {
	still(boatHouse());
	const one = yard.kind({ shape: boat(), until: 220 });
	const hues = [0xb8322a, 0x2c5f94, 0xe0a92c, 0x2f7a4a, 0xa8506e, 0xe6dcc0];
	for (let k = 0; k < 7; k++) {
		const high = [0.95, 0.5, 1.15, 0, 0.8, 0.3, 1.05][k]!;
		const at = (time: number, m: Matrix4) =>
			m.makeRotationX(high * Math.sin(time * 1.28 + k * 2.1)).setPosition(-9.6 + k * 3.2, PIVOT, 0);
		move(one, at, new Color(hues[k % 6]));
	}
}
